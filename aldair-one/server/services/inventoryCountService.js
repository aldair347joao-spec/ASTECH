
import mongoose from "mongoose";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import InventoryCount from "../models/InventoryCount.js";
import InventoryProduct from "../models/InventoryProduct.js";
import InventoryBalance from "../models/InventoryBalance.js";
import InventoryMovement from "../models/InventoryMovement.js";
import InventoryAlert from "../models/InventoryAlert.js";

import { writeAuditLog } from "./auditService.js";

const MAX_QUANTITY = 1000000000;
const MAX_ITEMS = 5000;

class InventoryCountError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "InventoryCountError";
    this.statusCode = statusCode;
  }
}

function fail(message, statusCode = 400) {
  throw new InventoryCountError(message, statusCode);
}

function validateId(value, fieldName) {
  if (!mongoose.isValidObjectId(value)) {
    fail(`${fieldName} inválido.`);
  }

  return new mongoose.Types.ObjectId(value);
}

function validateQuantity(value, fieldName) {
  const quantity = Number(value);

  if (
    !Number.isFinite(quantity) ||
    quantity < 0 ||
    quantity > MAX_QUANTITY
  ) {
    fail(`${fieldName} deve ser um número válido igual ou superior a zero.`);
  }

  return Math.round(quantity * 1000000) / 1000000;
}

function validateText(value, fieldName, maxLength) {
  if (value === undefined || value === null) {
    return "";
  }

  if (typeof value !== "string") {
    fail(`${fieldName} inválido.`);
  }

  const text = value.trim();

  if (text.length > maxLength) {
    fail(`${fieldName} ultrapassa o limite permitido.`);
  }

  return text;
}

function roundCost(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1000000) / 1000000;
}

function calculateTotals(items) {
  const differences = items.map(item =>
    Number(item.countedQuantity) - Number(item.systemQuantity)
  );

  return {
    totalProducts: items.length,

    productsWithDifference: differences.filter(
      difference => difference !== 0
    ).length,

    totalPositiveDifference: differences
      .filter(difference => difference > 0)
      .reduce((total, difference) => total + difference, 0),

    totalNegativeDifference: differences
      .filter(difference => difference < 0)
      .reduce((total, difference) => total + Math.abs(difference), 0)
  };
}

async function validateContext({
  companyId,
  actorId,
  locationId,
  session
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validLocationId = validateId(locationId, "Filial");

  const [company, location] = await Promise.all([
    Company.findOne({
      _id: validCompanyId,
      status: "active"
    }).session(session),

    CompanyLocation.findOne({
      _id: validLocationId,
      companyId: validCompanyId,
      isActive: true
    }).session(session)
  ]);

  if (!company) {
    fail("Empresa não encontrada ou inativa.", 404);
  }

  if (!location) {
    fail("Filial não encontrada ou inativa.", 404);
  }

  return {
    companyId: validCompanyId,
    actorId: validActorId,
    locationId: validLocationId
  };
}

function validateProductLocation(product, locationId) {
  if (
    product.locationIds?.length > 0 &&
    !product.locationIds.some(
      id => String(id) === String(locationId)
    )
  ) {
    fail(
      `O produto "${product.name}" não está autorizado nesta filial.`,
      403
    );
  }
}

async function refreshInventoryAlert({
  companyId,
  locationId,
  product,
  quantity,
  session
}) {
  const conditions = [];

  if (quantity <= 0) {
    conditions.push({
      type: "out_of_stock",
      severity: "critical",
      title: "Produto sem stock",
      message: `${product.name} está sem stock nesta filial.`
    });
  } else if (
    product.minimumStock > 0 &&
    quantity <= product.minimumStock
  ) {
    conditions.push({
      type: "low_stock",
      severity: "warning",
      title: "Stock baixo",
      message: `${product.name} atingiu o nível mínimo de stock.`
    });
  }

  if (
    product.maximumStock !== null &&
    product.maximumStock !== undefined &&
    quantity > product.maximumStock
  ) {
    conditions.push({
      type: "overstock",
      severity: "info",
      title: "Stock acima do máximo",
      message: `${product.name} ultrapassou o stock máximo recomendado.`
    });
  }

  const activeTypes = conditions.map(item => item.type);

  await InventoryAlert.updateMany(
    {
      companyId,
      locationId,
      productId: product._id,
      status: {
        $in: ["active", "acknowledged"]
      },
      type: {
        $nin: activeTypes
      }
    },
    {
      $set: {
        status: "resolved",
        resolvedAt: new Date(),
        resolvedBy: null
      }
    },
    { session }
  );

  for (const condition of conditions) {
    await InventoryAlert.findOneAndUpdate(
      {
        companyId,
        locationId,
        productId: product._id,
        type: condition.type,
        status: "active"
      },
      {
        $set: {
          severity: condition.severity,
          title: condition.title,
          message: condition.message,
          currentQuantity: quantity,
          minimumStock: product.minimumStock,
          maximumStock: product.maximumStock,
          lastTriggeredAt: new Date()
        },
        $setOnInsert: {
          occurrenceCount: 0
        },
        $inc: {
          occurrenceCount: 1
        }
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
        session
      }
    );
  }
}

function calculateDifference(item) {
  return Math.round(
    (Number(item.countedQuantity) - Number(item.systemQuantity)) * 1000000
  ) / 1000000;
}

/**
 * Inicia uma contagem física.
 *
 * Cada item deve incluir:
 * - productId
 * - countedQuantity
 * - reason (opcional)
 *
 * O sistema guarda automaticamente a quantidade
 * existente no momento do início da contagem.
 */
export async function startInventoryCount({
  companyId,
  actorId,
  locationId,
  countNumber,
  items,
  notes = ""
}) {
  const validCountNumber = validateText(
    countNumber,
    "Número da contagem",
    80
  ).toUpperCase();

  if (!validCountNumber) {
    fail("O número da contagem é obrigatório.");
  }

  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > MAX_ITEMS
  ) {
    fail("Indica pelo menos um produto para a contagem.");
  }

  const validNotes = validateText(notes, "Observações", 2000);

  const normalizedItems = items.map(item => {
    if (!item || typeof item !== "object") {
      fail("Existe um item de contagem inválido.");
    }

    return {
      productId: validateId(item.productId, "Produto"),
      countedQuantity: validateQuantity(
        item.countedQuantity,
        "Quantidade contada"
      ),
      reason: validateText(item.reason, "Motivo", 500)
    };
  });

  const productIds = normalizedItems.map(item =>
    String(item.productId)
  );

  if (new Set(productIds).size !== productIds.length) {
    fail("Não podes adicionar o mesmo produto duas vezes.");
  }

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const context = await validateContext({
        companyId,
        actorId,
        locationId,
        session
      });

      const products = await InventoryProduct.find({
        _id: { $in: normalizedItems.map(item => item.productId) },
        companyId: context.companyId,
        status: "active",
        trackStock: true
      }).session(session);

      if (products.length !== normalizedItems.length) {
        fail(
          "Um ou mais produtos não foram encontrados, estão inativos ou não controlam stock.",
          404
        );
      }

      const productsById = new Map(
        products.map(product => [String(product._id), product])
      );

      const balances = await InventoryBalance.find({
        companyId: context.companyId,
        locationId: context.locationId,
        productId: { $in: normalizedItems.map(item => item.productId) }
      }).session(session);

      const balancesByProduct = new Map(
        balances.map(balance => [String(balance.productId), balance])
      );

      const countItems = normalizedItems.map(item => {
        const product = productsById.get(String(item.productId));

        validateProductLocation(product, context.locationId);

        const balance = balancesByProduct.get(String(item.productId));
        const systemQuantity = balance?.quantity || 0;
        const averageCost = balance?.averageCost || 0;

        return {
          productId: item.productId,
          systemQuantity,
          countedQuantity: item.countedQuantity,
          difference: calculateDifference({
            systemQuantity,
            countedQuantity: item.countedQuantity
          }),
          averageCost,
          reason: item.reason,
          adjustmentApplied: false
        };
      });

      const startedAt = new Date();
      const totals = calculateTotals(countItems);

      const [count] = await InventoryCount.create(
        [
          {
            companyId: context.companyId,
            countNumber: validCountNumber,
            locationId: context.locationId,
            items: countItems,
            status: "in_progress",
            startedAt,
            startedBy: context.actorId,
            notes: validNotes,
            ...totals
          }
        ],
        { session }
      );

      await writeAuditLog({
        companyId: context.companyId,
        actorId: context.actorId,
        module: "inventory",
        action: "started",
        entityType: "InventoryCount",
        entityId: count._id,
        locationId: context.locationId,
        description: `Contagem física ${validCountNumber} iniciada.`,
        metadata: {
          totalProducts: countItems.length
        },
        session
      });

      result = count;
    });

    return {
      success: true,
      message: "Contagem física iniciada com sucesso.",
      count: result
    };
  } catch (error) {
    if (error instanceof InventoryCountError) {
      throw error;
    }

    if (error.code === 11000) {
      throw new InventoryCountError(
        "Já existe uma contagem com este número nesta empresa.",
        409
      );
    }

    console.error("Erro ao iniciar contagem:", error.message);

    throw new InventoryCountError(
      "Não foi possível iniciar a contagem física.",
      500
    );
  } finally {
    await session.endSession();
  }
}

/**
 * Atualiza as quantidades observadas.
 *
 * Só permite atualizar contagens em progresso.
 */
export async function updateInventoryCountItems({
  companyId,
  actorId,
  countId,
  items
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validCountId = validateId(countId, "Contagem");

  if (!Array.isArray(items) || items.length === 0) {
    fail("Indica os produtos e as quantidades contadas.");
  }

  const updates = items.map(item => ({
    itemId: validateId(item.itemId, "Item da contagem"),
    countedQuantity: validateQuantity(
      item.countedQuantity,
      "Quantidade contada"
    ),
    reason: validateText(item.reason, "Motivo", 500)
  }));

  const ids = updates.map(item => String(item.itemId));

  if (new Set(ids).size !== ids.length) {
    fail("Não podes atualizar o mesmo item duas vezes.");
  }

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const count = await InventoryCount.findOne({
        _id: validCountId,
        companyId: validCompanyId
      }).session(session);

      if (!count) {
        fail("Contagem não encontrada.", 404);
      }

      if (count.status !== "in_progress") {
        fail("Só podes atualizar uma contagem em progresso.", 409);
      }

      for (const update of updates) {
        const countItem = count.items.id(update.itemId);

        if (!countItem) {
          fail("Um dos produtos não pertence a esta contagem.", 404);
        }

        countItem.countedQuantity = update.countedQuantity;
        countItem.difference = calculateDifference(countItem);

        if (update.reason) {
          countItem.reason = update.reason;
        }
      }

      const totals = calculateTotals(count.items);

      count.totalProducts = totals.totalProducts;
      count.productsWithDifference = totals.productsWithDifference;
      count.totalPositiveDifference = totals.totalPositiveDifference;
      count.totalNegativeDifference = totals.totalNegativeDifference;

      await count.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "inventory",
        action: "updated",
        entityType: "InventoryCount",
        entityId: count._id,
        locationId: count.locationId,
        description: `Quantidades atualizadas na contagem ${count.countNumber}.`,
        metadata: {
          updatedItems: updates.length,
          productsWithDifference: count.productsWithDifference
        },
        session
      });

      result = count;
    });

    return {
      success: true,
      message: "Quantidades atualizadas com sucesso.",
      count: result
    };
  } catch (error) {
    if (error instanceof InventoryCountError) {
      throw error;
    }

    console.error("Erro ao atualizar contagem:", error.message);

    throw new InventoryCountError(
      "Não foi possível atualizar a contagem.",
      500
    );
  } finally {
    await session.endSession();
  }
}

/**
 * Conclui a contagem e envia-a para aprovação.
 * Ainda não altera o stock.
 */
export async function completeInventoryCount({
  companyId,
  actorId,
  countId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validCountId = validateId(countId, "Contagem");

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const count = await InventoryCount.findOne({
        _id: validCountId,
        companyId: validCompanyId
      }).session(session);

      if (!count) {
        fail("Contagem não encontrada.", 404);
      }

      if (count.status !== "in_progress") {
        fail("A contagem não está em progresso.", 409);
      }

      if (!count.items.length) {
        fail("A contagem não possui produtos.");
      }

      for (const item of count.items) {
        item.difference = calculateDifference(item);
      }

      const totals = calculateTotals(count.items);

      count.totalProducts = totals.totalProducts;
      count.productsWithDifference = totals.productsWithDifference;
      count.totalPositiveDifference = totals.totalPositiveDifference;
      count.totalNegativeDifference = totals.totalNegativeDifference;

      count.status = "completed";
      count.completedAt = new Date();
      count.completedBy = validActorId;

      await count.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "inventory",
        action: "counted",
        entityType: "InventoryCount",
        entityId: count._id,
        locationId: count.locationId,
        description: `Contagem ${count.countNumber} concluída e enviada para aprovação.`,
        metadata: {
          totalProducts: count.totalProducts,
          productsWithDifference: count.productsWithDifference,
          totalPositiveDifference: count.totalPositiveDifference,
          totalNegativeDifference: count.totalNegativeDifference
        },
        session
      });

      result = count;
    });

    return {
      success: true,
      message: "Contagem concluída e enviada para aprovação.",
      count: result
    };
  } catch (error) {
    if (error instanceof InventoryCountError) {
      throw error;
    }

    console.error("Erro ao concluir contagem:", error.message);

    throw new InventoryCountError(
      "Não foi possível concluir a contagem.",
      500
    );
  } finally {
    await session.endSession();
  }
}

/**
 * Aprova uma contagem e aplica as diferenças ao stock.
 *
 * Todos os saldos, movimentos, alertas e auditorias
 * são atualizados numa única transação.
 */
export async function approveInventoryCount({
  companyId,
  actorId,
  countId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validCountId = validateId(countId, "Contagem");

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const count = await InventoryCount.findOne({
        _id: validCountId,
        companyId: validCompanyId
      }).session(session);

      if (!count) {
        fail("Contagem não encontrada.", 404);
      }

      if (count.status !== "completed") {
        fail("A contagem precisa estar concluída antes da aprovação.", 409);
      }

      const company = await Company.findOne({
        _id: validCompanyId,
        status: "active"
      }).session(session);

      if (!company) {
        fail("Empresa não encontrada ou inativa.", 404);
      }

      const location = await CompanyLocation.findOne({
        _id: count.locationId,
        companyId: validCompanyId,
        isActive: true
      }).session(session);

      if (!location) {
        fail("A filial desta contagem já não está ativa.", 409);
      }

      const productIds = count.items.map(item => item.productId);

      const products = await InventoryProduct.find({
        _id: { $in: productIds },
        companyId: validCompanyId
      }).session(session);

      if (products.length !== count.items.length) {
        fail("Um ou mais produtos da contagem já não existem.", 409);
      }

      const productsById = new Map(
        products.map(product => [String(product._id), product])
      );

      for (const item of count.items) {
        if (item.adjustmentApplied) {
          fail("Esta contagem já contém ajustes aplicados.", 409);
        }

        const product = productsById.get(String(item.productId));

        validateProductLocation(product, count.locationId);

        const balance = await InventoryBalance.findOne({
          companyId: validCompanyId,
          productId: item.productId,
          locationId: count.locationId
        }).session(session);

        const currentQuantity = balance?.quantity || 0;
        const currentReserved = balance?.reservedQuantity || 0;

        // Impede aprovar se o stock mudou depois do início.
        if (
          balance &&
          balance.lastMovementAt &&
          balance.lastMovementAt > count.startedAt
        ) {
          fail(
            `O produto "${product.name}" teve movimentos depois do início da contagem. É necessário fazer uma nova contagem.`,
            409
          );
        }

        // Segunda verificação de segurança do saldo.
        if (currentQuantity !== item.systemQuantity) {
          fail(
            `O saldo do produto "${product.name}" foi alterado. A contagem precisa ser refeita.`,
            409
          );
        }

        if (item.countedQuantity < currentReserved) {
          fail(
            `A quantidade contada de "${product.name}" é inferior ao stock reservado. Resolve as reservas antes de aprovar.`,
            409
          );
        }

        const difference = calculateDifference(item);

        item.difference = difference;

        if (difference === 0) {
          item.adjustmentApplied = true;

          if (balance) {
            balance.lastCountedAt = new Date();
            balance.updatedBy = validActorId;
            await balance.save({ session });
          }

          continue;
        }

        let currentBalance = balance;

        if (!currentBalance) {
          currentBalance = new InventoryBalance({
            companyId: validCompanyId,
            productId: item.productId,
            locationId: count.locationId,
            quantity: 0,
            reservedQuantity: 0,
            averageCost: item.averageCost || 0
          });
        }

        const quantityBefore = currentBalance.quantity;
        const quantityAfter = item.countedQuantity;
        const movementQuantity = Math.abs(difference);
        const unitCost = roundCost(currentBalance.averageCost || item.averageCost || 0);

        const movementType = difference > 0
          ? "adjustment_in"
          : "adjustment_out";

        currentBalance.quantity = quantityAfter;
        currentBalance.lastCountedAt = new Date();
        currentBalance.lastMovementAt = new Date();
        currentBalance.updatedBy = validActorId;

        await currentBalance.save({ session });

        const operationId =
          `count-${count._id}-${item._id}`;

        const reason = item.reason ||
          `Ajuste resultante da contagem física ${count.countNumber}.`;

        const [movement] = await InventoryMovement.create(
          [
            {
              companyId: validCompanyId,
              productId: item.productId,
              locationId: count.locationId,
              type: movementType,
              quantity: movementQuantity,
              quantityBefore,
              quantityAfter,
              unitCost,
              totalCost: roundCost(movementQuantity * unitCost),
              referenceType: "adjustment",
              referenceId: count._id,
              operationId,
              reason,
              notes: `Contagem física ${count.countNumber}.`,
              createdBy: validActorId
            }
          ],
          { session }
        );

        await refreshInventoryAlert({
          companyId: validCompanyId,
          locationId: count.locationId,
          product,
          quantity: quantityAfter,
          session
        });

        await writeAuditLog({
          companyId: validCompanyId,
          actorId: validActorId,
          module: "inventory",
          action: "adjusted",
          entityType: "InventoryMovement",
          entityId: movement._id,
          locationId: count.locationId,
          description: reason,
          metadata: {
            countId: count._id,
            countNumber: count.countNumber,
            productId: item.productId,
            productName: product.name,
            movementType,
            quantity: movementQuantity,
            quantityBefore,
            quantityAfter,
            difference,
            unitCost,
            totalCost: roundCost(movementQuantity * unitCost)
          },
          session
        });

        item.adjustmentApplied = true;
      }

      count.status = "approved";
      count.approvedAt = new Date();
      count.approvedBy = validActorId;

      await count.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "inventory",
        action: "approved",
        entityType: "InventoryCount",
        entityId: count._id,
        locationId: count.locationId,
        description: `Contagem ${count.countNumber} aprovada e ajustada.`,
        metadata: {
          totalProducts: count.totalProducts,
          productsWithDifference: count.productsWithDifference
        },
        session
      });

      result = count;
    });

    return {
      success: true,
      message: "Contagem aprovada e stock atualizado com sucesso.",
      count: result
    };
  } catch (error) {
    if (error instanceof InventoryCountError) {
      throw error;
    }

    if (error.code === 11000) {
      throw new InventoryCountError(
        "Foi detetado um movimento duplicado. Verifica o histórico antes de tentar novamente.",
        409
      );
    }

    console.error("Erro ao aprovar contagem:", error.message);

    throw new InventoryCountError(
      "Não foi possível aprovar a contagem física.",
      500
    );
  } finally {
    await session.endSession();
  }
}

/**
 * Cancela uma contagem ainda não aprovada.
 */
export async function cancelInventoryCount({
  companyId,
  actorId,
  countId,
  reason = ""
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validCountId = validateId(countId, "Contagem");
  const validReason = validateText(reason, "Motivo", 500);

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const count = await InventoryCount.findOne({
        _id: validCountId,
        companyId: validCompanyId
      }).session(session);

      if (!count) {
        fail("Contagem não encontrada.", 404);
      }

      if (
        !["draft", "in_progress", "completed"].includes(count.status)
      ) {
        fail("Esta contagem não pode ser cancelada.", 409);
      }

      count.status = "cancelled";

      await count.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "inventory",
        action: "cancelled",
        entityType: "InventoryCount",
        entityId: count._id,
        locationId: count.locationId,
        description: `Contagem ${count.countNumber} cancelada.`,
        metadata: {
          reason: validReason
        },
        session
      });

      result = count;
    });

    return {
      success: true,
      message: "Contagem cancelada.",
      count: result
    };
  } catch (error) {
    if (error instanceof InventoryCountError) {
      throw error;
    }

    console.error("Erro ao cancelar contagem:", error.message);

    throw new InventoryCountError(
      "Não foi possível cancelar a contagem.",
      500
    );
  } finally {
    await session.endSession();
  }
}

/**
 * Consulta uma contagem específica.
 */
export async function getInventoryCount({
  companyId,
  countId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validCountId = validateId(countId, "Contagem");

  const count = await InventoryCount.findOne({
    _id: validCountId,
    companyId: validCompanyId
  })
    .populate("items.productId", "name sku barcode unit")
    .populate("startedBy", "name email")
    .populate("completedBy", "name email")
    .populate("approvedBy", "name email")
    .lean();

  if (!count) {
    fail("Contagem não encontrada.", 404);
  }

  return {
    success: true,
    count
  };
}

/**
 * Lista contagens de uma empresa ou filial.
 */
export async function listInventoryCounts({
  companyId,
  locationId = null,
  status = null,
  page = 1,
  limit = 20
}) {
  const validCompanyId = validateId(companyId, "Empresa");

  const validPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const validLimit = Math.min(
    100,
    Math.max(1, Number.parseInt(limit, 10) || 20)
  );

  const filter = {
    companyId: validCompanyId
  };

  if (locationId) {
    filter.locationId = validateId(locationId, "Filial");
  }

  if (status) {
    const allowedStatuses = [
      "draft",
      "in_progress",
      "completed",
      "approved",
      "cancelled"
    ];

    if (!allowedStatuses.includes(status)) {
      fail("Estado da contagem inválido.");
    }

    filter.status = status;
  }

  const [counts, total] = await Promise.all([
    InventoryCount.find(filter)
      .sort({ createdAt: -1 })
      .skip((validPage - 1) * validLimit)
      .limit(validLimit)
      .populate("startedBy", "name email")
      .populate("approvedBy", "name email")
      .lean(),

    InventoryCount.countDocuments(filter)
  ]);

  return {
    success: true,
    counts,
    pagination: {
      total,
      page: validPage,
      limit: validLimit,
      totalPages: Math.ceil(total / validLimit)
    }
  };
}

export {
  InventoryCountError
};
