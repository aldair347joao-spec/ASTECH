import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import Supplier from "../models/Supplier.js";

import InventoryProduct from "../models/InventoryProduct.js";
import InventoryBalance from "../models/InventoryBalance.js";
import InventoryMovement from "../models/InventoryMovement.js";
import InventoryAlert from "../models/InventoryAlert.js";

import { writeAuditLog } from "./auditService.js";

const INCOMING_TYPES = [
  "initial_stock",
  "purchase",
  "sale_return",
  "adjustment_in"
];

const OUTGOING_TYPES = [
  "sale",
  "purchase_return",
  "adjustment_out",
  "damaged",
  "lost",
  "consumption"
];

const ALL_ALLOWED_TYPES = [
  ...INCOMING_TYPES,
  ...OUTGOING_TYPES
];

const MAX_QUANTITY = 1000000000;
const MAX_UNIT_COST = 1000000000;

class InventoryError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "InventoryError";
    this.statusCode = statusCode;
  }
}

function fail(message, statusCode = 400) {
  throw new InventoryError(message, statusCode);
}

function validateId(value, fieldName) {
  if (!mongoose.isValidObjectId(value)) {
    fail(`${fieldName} inválido.`);
  }

  return new mongoose.Types.ObjectId(value);
}

function roundQuantity(value) {
  return Math.round((value + Number.EPSILON) * 1000000) / 1000000;
}

function roundCost(value) {
  return Math.round((value + Number.EPSILON) * 1000000) / 1000000;
}

function validatePositiveNumber(value, fieldName) {
  const number = Number(value);

  if (
    !Number.isFinite(number) ||
    number <= 0 ||
    number > MAX_QUANTITY
  ) {
    fail(`${fieldName} deve ser um número positivo válido.`);
  }

  return roundQuantity(number);
}

function validateCost(value, fieldName = "Custo unitário") {
  const number = Number(value);

  if (
    !Number.isFinite(number) ||
    number < 0 ||
    number > MAX_UNIT_COST
  ) {
    fail(`${fieldName} inválido.`);
  }

  return roundCost(number);
}

function validateReason(reason) {
  if (
    typeof reason !== "string" ||
    reason.trim().length < 3 ||
    reason.trim().length > 1000
  ) {
    fail("Indica um motivo válido para o movimento.");
  }

  return reason.trim();
}

function validateNotes(notes = "") {
  if (typeof notes !== "string") {
    fail("As observações devem ser texto.");
  }

  if (notes.length > 2000) {
    fail("As observações não podem ultrapassar 2000 caracteres.");
  }

  return notes.trim();
}

function getAuditAction(type) {
  if (
    type === "purchase" ||
    type === "sale_return"
  ) {
    return "received";
  }

  if (
    type === "sale" ||
    type === "purchase_return" ||
    type === "damaged" ||
    type === "lost" ||
    type === "consumption"
  ) {
    return "dispatched";
  }

  return "adjusted";
}

function getMovementDirection(type) {
  if (INCOMING_TYPES.includes(type)) {
    return "incoming";
  }

  if (OUTGOING_TYPES.includes(type)) {
    return "outgoing";
  }

  return null;
}

/**
 * Valida empresa, filial, produto e fornecedor.
 *
 * Todos os recursos têm de pertencer à mesma empresa.
 */
async function validateInventoryContext({
  companyId,
  actorId,
  productId,
  locationId,
  supplierId = null,
  session
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validProductId = validateId(productId, "Produto");
  const validLocationId = validateId(locationId, "Filial");

  const company = await Company.findOne({
    _id: validCompanyId,
    status: "active"
  }).session(session);

  if (!company) {
    fail("Empresa não encontrada ou indisponível.", 404);
  }

  const location = await CompanyLocation.findOne({
    _id: validLocationId,
    companyId: validCompanyId,
    isActive: true
  }).session(session);

  if (!location) {
    fail("Filial não encontrada ou inativa.", 404);
  }

  const product = await InventoryProduct.findOne({
    _id: validProductId,
    companyId: validCompanyId,
    status: "active"
  }).session(session);

  if (!product) {
    fail("Produto não encontrado ou inativo.", 404);
  }

  if (!product.trackStock) {
    fail("Este produto não está configurado para controlo de stock.");
  }

  // Uma lista vazia significa que o produto não tem
  // restrições específicas de filial.
  if (
    product.locationIds.length > 0 &&
    !product.locationIds.some(
      id => String(id) === String(validLocationId)
    )
  ) {
    fail("Este produto não está autorizado nesta filial.", 403);
  }

  let supplier = null;

  if (supplierId) {
    const validSupplierId = validateId(
      supplierId,
      "Fornecedor"
    );

    supplier = await Supplier.findOne({
      _id: validSupplierId,
      companyId: validCompanyId,
      status: "active"
    }).session(session);

    if (!supplier) {
      fail("Fornecedor não encontrado ou inativo.", 404);
    }
  }

  return {
    company,
    location,
    product,
    supplier,
    companyId: validCompanyId,
    actorId: validActorId,
    productId: validProductId,
    locationId: validLocationId,
    supplierId: supplier?._id || null
  };
}

/**
 * Atualiza os alertas automáticos de stock.
 *
 * Condições:
 * - Stock igual a zero: alerta crítico.
 * - Stock abaixo do mínimo: alerta de aviso.
 * - Stock acima do máximo: alerta informativo.
 */
async function refreshInventoryAlerts({
  companyId,
  product,
  locationId,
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
      productId: product._id,
      locationId,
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
        productId: product._id,
        locationId,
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

/**
 * Executa uma entrada ou saída de stock.
 *
 * O saldo, o movimento, o alerta e a auditoria
 * são processados dentro da mesma transação.
 */
export async function registerStockMovement({
  companyId,
  actorId,
  productId,
  locationId,
  type,
  quantity,
  unitCost,
  supplierId = null,
  referenceType = "manual",
  referenceId = null,
  operationId = null,
  reason,
  notes = ""
}) {
  if (!ALL_ALLOWED_TYPES.includes(type)) {
    fail("Tipo de movimento não permitido.");
  }

  const direction = getMovementDirection(type);

  if (!direction) {
    fail("Não foi possível determinar a direção do movimento.");
  }

  const validQuantity = validatePositiveNumber(
    quantity,
    "Quantidade"
  );

  const validReason = validateReason(reason);
  const validNotes = validateNotes(notes);

  if (
    operationId !== null &&
    (
      typeof operationId !== "string" ||
      !operationId.trim() ||
      operationId.trim().length > 120
    )
  ) {
    fail("Identificador da operação inválido.");
  }

  const validOperationId =
    operationId?.trim() || randomUUID();

  if (
    ![
      "purchase",
      "sale",
      "adjustment",
      "manual",
      "other"
    ].includes(referenceType)
  ) {
    fail("Tipo de referência inválido.");
  }

  const validReferenceId = referenceId
    ? validateId(referenceId, "Referência")
    : null;

  const session = await mongoose.startSession();

  let result = null;

  try {
    await session.withTransaction(async () => {
      const context = await validateInventoryContext({
        companyId,
        actorId,
        productId,
        locationId,
        supplierId,
        session
      });

      const {
        product,
        companyId: validCompanyId,
        actorId: validActorId,
        productId: validProductId,
        locationId: validLocationId,
        supplierId: validSupplierId
      } = context;

      // Evita repetir uma operação já registada.
      // A restrição definitiva de idempotência também
      // deverá ser assegurada por índice adequado.
      const existingMovement = await InventoryMovement.findOne({
        companyId: validCompanyId,
        productId: validProductId,
        locationId: validLocationId,
        operationId: validOperationId
      }).session(session);

      if (existingMovement) {
        fail(
          "Esta operação já foi registada anteriormente.",
          409
        );
      }

      let balance = await InventoryBalance.findOne({
        companyId: validCompanyId,
        productId: validProductId,
        locationId: validLocationId
      }).session(session);

      if (!balance) {
        balance = new InventoryBalance({
          companyId: validCompanyId,
          productId: validProductId,
          locationId: validLocationId,
          quantity: 0,
          reservedQuantity: 0,
          averageCost: 0,
          updatedBy: validActorId
        });
      }

      const quantityBefore = roundQuantity(balance.quantity);
      const reservedQuantity = roundQuantity(
        balance.reservedQuantity || 0
      );

      const availableQuantity = roundQuantity(
        quantityBefore - reservedQuantity
      );

      let quantityAfter;
      let movementUnitCost;

      if (direction === "incoming") {
        const incomingCost = validateCost(
          unitCost === undefined || unitCost === null
            ? product.purchasePrice
            : unitCost
        );

        quantityAfter = roundQuantity(
          quantityBefore + validQuantity
        );

        const previousStockValue =
          quantityBefore * balance.averageCost;

        const incomingStockValue =
          validQuantity * incomingCost;

        movementUnitCost = incomingCost;

        balance.averageCost = quantityAfter > 0
          ? roundCost(
              (
                previousStockValue +
                incomingStockValue
              ) / quantityAfter
            )
          : incomingCost;
      } else {
        if (validQuantity > availableQuantity) {
          fail(
            `Stock insuficiente. Disponível: ${availableQuantity}.`
          );
        }

        quantityAfter = roundQuantity(
          quantityBefore - validQuantity
        );

        movementUnitCost = roundCost(
          balance.averageCost || 0
        );
      }

      if (quantityAfter < 0) {
        fail("A operação não pode gerar stock negativo.");
      }

      if (reservedQuantity > quantityAfter) {
        fail(
          "A operação deixaria o stock abaixo da quantidade reservada."
        );
      }

      const totalCost = roundCost(
        validQuantity * movementUnitCost
      );

      balance.quantity = quantityAfter;
      balance.updatedBy = validActorId;
      balance.lastMovementAt = new Date();

      await balance.save({ session });

      const [movement] = await InventoryMovement.create(
        [
          {
            companyId: validCompanyId,
            productId: validProductId,
            locationId: validLocationId,
            type,
            quantity: validQuantity,
            quantityBefore,
            quantityAfter,
            unitCost: movementUnitCost,
            totalCost,
            supplierId: validSupplierId,
            referenceType,
            referenceId: validReferenceId,
            operationId: validOperationId,
            reason: validReason,
            notes: validNotes,
            createdBy: validActorId
          }
        ],
        { session }
      );

      await refreshInventoryAlerts({
        companyId: validCompanyId,
        product,
        locationId: validLocationId,
        quantity: quantityAfter,
        session
      });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "inventory",
        action: getAuditAction(type),
        entityType: "InventoryMovement",
        entityId: movement._id,
        locationId: validLocationId,
        description: validReason,
        metadata: {
          productId: validProductId,
          productName: product.name,
          movementType: type,
          quantity: validQuantity,
          quantityBefore,
          quantityAfter,
          unitCost: movementUnitCost,
          totalCost,
          operationId: validOperationId
        },
        session
      });

      result = {
        movement,
        balance,
        operationId: validOperationId
      };
    });

    return {
      success: true,
      message: "Movimento de stock registado com sucesso.",
      movement: result.movement,
      balance: result.balance,
      operationId: result.operationId
    };
  } catch (error) {
    if (error instanceof InventoryError) {
      throw error;
    }

    if (error.code === 11000) {
      throw new InventoryError(
        "Foi detetada uma operação duplicada. Atualiza os dados antes de tentar novamente.",
        409
      );
    }

    console.error(
      "Erro ao registar movimento de stock:",
      error.message
    );

    throw new InventoryError(
      "Não foi possível registar o movimento de stock.",
      500
    );
  } finally {
    await session.endSession();
  }
}

/**
 * Regista stock inicial de um produto numa filial.
 */
export async function registerInitialStock(data) {
  return registerStockMovement({
    ...data,
    type: "initial_stock",
    referenceType: "manual"
  });
}

/**
 * Regista uma entrada proveniente de compra.
 */
export async function registerPurchaseEntry(data) {
  if (!data.supplierId) {
    fail("É necessário indicar o fornecedor da compra.");
  }

  return registerStockMovement({
    ...data,
    type: "purchase",
    referenceType: "purchase"
  });
}

/**
 * Regista uma devolução de cliente.
 */
export async function registerSaleReturn(data) {
  return registerStockMovement({
    ...data,
    type: "sale_return",
    referenceType: "sale"
  });
}

/**
 * Regista uma saída de stock.
 */
export async function registerStockExit(data) {
  const allowedExitTypes = [
    "sale",
    "purchase_return",
    "adjustment_out",
    "damaged",
    "lost",
    "consumption"
  ];

  if (!allowedExitTypes.includes(data.type)) {
    fail("Tipo de saída de stock inválido.");
  }

  return registerStockMovement(data);
}

/**
 * Consulta o saldo de um produto numa filial.
 */
export async function getProductStock({
  companyId,
  productId,
  locationId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validProductId = validateId(productId, "Produto");
  const validLocationId = validateId(locationId, "Filial");

  const [product, location, balance] = await Promise.all([
    InventoryProduct.findOne({
      _id: validProductId,
      companyId: validCompanyId
    }).lean(),

    CompanyLocation.findOne({
      _id: validLocationId,
      companyId: validCompanyId,
      isActive: true
    }).lean(),

    InventoryBalance.findOne({
      companyId: validCompanyId,
      productId: validProductId,
      locationId: validLocationId
    }).lean()
  ]);

  if (!product) {
    fail("Produto não encontrado.", 404);
  }

  if (!location) {
    fail("Filial não encontrada ou inativa.", 404);
  }

  if (
    product.locationIds?.length > 0 &&
    !product.locationIds.some(
      id => String(id) === String(validLocationId)
    )
  ) {
    fail("Este produto não está autorizado nesta filial.", 403);
  }

  const quantity = balance?.quantity || 0;
  const reservedQuantity = balance?.reservedQuantity || 0;
  const averageCost = balance?.averageCost || 0;

  return {
    productId: validProductId,
    locationId: validLocationId,
    quantity,
    reservedQuantity,
    availableQuantity: Math.max(
      0,
      quantity - reservedQuantity
    ),
    averageCost,
    stockValue: roundCost(quantity * averageCost)
  };
}

export {
  InventoryError
};
