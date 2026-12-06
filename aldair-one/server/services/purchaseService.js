
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import Supplier from "../models/Supplier.js";
import Purchase from "../models/Purchase.js";
import SupplierPayment from "../models/SupplierPayment.js";

import InventoryProduct from "../models/InventoryProduct.js";
import InventoryBalance from "../models/InventoryBalance.js";
import InventoryMovement from "../models/InventoryMovement.js";
import InventoryAlert from "../models/InventoryAlert.js";

import { writeAuditLog } from "./auditService.js";

const MAX_AMOUNT = 1000000000000;
const MAX_QUANTITY = 1000000000;

const PAYMENT_METHODS = [
  "cash",
  "bank_transfer",
  "multicaixa",
  "check",
  "other"
];

class PurchaseError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "PurchaseError";
    this.statusCode = statusCode;
  }
}

function fail(message, statusCode = 400) {
  throw new PurchaseError(message, statusCode);
}

function validateId(value, fieldName) {
  if (!mongoose.isValidObjectId(value)) {
    fail(`${fieldName} inválido.`);
  }

  return new mongoose.Types.ObjectId(value);
}

function validateText(value, fieldName, maxLength = 500) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    fail(`${fieldName} inválido.`);
  }

  return value.trim();
}

function validateAmount(value, fieldName, allowZero = false) {
  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount > MAX_AMOUNT ||
    (allowZero ? amount < 0 : amount <= 0)
  ) {
    fail(`${fieldName} inválido.`);
  }

  return roundMoney(amount);
}

function validateQuantity(value) {
  const quantity = Number(value);

  if (
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    quantity > MAX_QUANTITY
  ) {
    fail("Quantidade inválida.");
  }

  return roundQuantity(quantity);
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function roundQuantity(value) {
  return Math.round((value + Number.EPSILON) * 1000000) / 1000000;
}

function generateNumber(prefix) {
  const date = new Date();
  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("");

  return `${prefix}-${datePart}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

async function validatePurchaseContext({
  companyId,
  actorId,
  supplierId,
  locationId,
  session
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validSupplierId = validateId(supplierId, "Fornecedor");
  const validLocationId = validateId(locationId, "Filial");

  const [company, supplier, location] = await Promise.all([
    Company.findOne({
      _id: validCompanyId,
      status: "active"
    }).session(session),

    Supplier.findOne({
      _id: validSupplierId,
      companyId: validCompanyId,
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

  if (!supplier) {
    fail("Fornecedor não encontrado ou inativo.", 404);
  }

  if (!location) {
    fail("Filial não encontrada ou inativa.", 404);
  }

  return {
    companyId: validCompanyId,
    actorId: validActorId,
    supplier,
    location
  };
}

async function calculatePurchaseItems({
  companyId,
  locationId,
  items,
  discount,
  session
}) {
  if (!Array.isArray(items) || items.length === 0) {
    fail("A compra deve conter pelo menos um produto.");
  }

  if (items.length > 200) {
    fail("Uma compra não pode conter mais de 200 produtos.");
  }

  const productIds = items.map(item =>
    String(item.productId || "")
  );

  if (
    productIds.some(id => !mongoose.isValidObjectId(id)) ||
    new Set(productIds).size !== productIds.length
  ) {
    fail("Existem produtos inválidos ou repetidos na compra.");
  }

  const calculatedItems = [];
  let subtotal = 0;
  let itemTaxTotal = 0;

  for (const item of items) {
    const productId = validateId(item.productId, "Produto");
    const quantityOrdered = validateQuantity(item.quantityOrdered);
    const unitCost = validateAmount(item.unitCost, "Custo unitário", true);

    const itemDiscount = validateAmount(
      item.discount ?? 0,
      "Desconto do produto",
      true
    );

    const taxRate = Number(item.taxRate ?? 0);

    if (
      !Number.isFinite(taxRate) ||
      taxRate < 0 ||
      taxRate > 100
    ) {
      fail("Taxa de imposto inválida.");
    }

    const product = await InventoryProduct.findOne({
      _id: productId,
      companyId,
      status: "active"
    }).session(session);

    if (!product) {
      fail("Um dos produtos não existe ou está inativo.", 404);
    }

    if (!product.trackStock) {
      fail(`O produto ${product.name} não permite controlo de stock.`);
    }

    if (
      product.locationIds?.length > 0 &&
      !product.locationIds.some(
        id => String(id) === String(locationId)
      )
    ) {
      fail(`${product.name} não está autorizado nesta filial.`, 403);
    }

    const gross = roundMoney(quantityOrdered * unitCost);

    if (itemDiscount > gross) {
      fail(`O desconto de ${product.name} ultrapassa o valor do produto.`);
    }

    const taxableAmount = roundMoney(gross - itemDiscount);
    const tax = roundMoney(taxableAmount * taxRate / 100);
    const total = roundMoney(taxableAmount + tax);

    subtotal += gross;
    itemTaxTotal += tax;

    calculatedItems.push({
      productId,
      description: product.name,
      quantityOrdered,
      quantityReceived: 0,
      unitCost,
      discount: itemDiscount,
      taxRate,
      total
    });
  }

  subtotal = roundMoney(subtotal);
  itemTaxTotal = roundMoney(itemTaxTotal);

  const validDiscount = validateAmount(
    discount ?? 0,
    "Desconto geral",
    true
  );

  if (validDiscount > subtotal) {
    fail("O desconto geral não pode ultrapassar o subtotal.");
  }

  const taxTotal = roundMoney(
    calculatedItems.reduce((sum, item) => {
      const gross = item.quantityOrdered * item.unitCost;
      const taxable = gross - item.discount;
      return sum + taxable * item.taxRate / 100;
    }, 0)
  );

  const total = roundMoney(
    subtotal - validDiscount + taxTotal
  );

  return {
    items: calculatedItems,
    subtotal,
    discount: validDiscount,
    taxTotal,
    total
  };
}

/**
 * Cria uma compra.
 *
 * Os valores são sempre calculados no servidor.
 */
export async function createPurchase({
  companyId,
  actorId,
  supplierId,
  locationId,
  items,
  discount = 0,
  expectedDeliveryDate = null,
  notes = "",
  status = "draft",
  purchaseNumber = null
}) {
  if (!["draft", "ordered"].includes(status)) {
    fail("Estado inicial da compra inválido.");
  }

  if (typeof notes !== "string" || notes.length > 2000) {
    fail("Observações inválidas.");
  }

  if (
    expectedDeliveryDate !== null &&
    (
      !Number.isFinite(new Date(expectedDeliveryDate).getTime())
    )
  ) {
    fail("Data prevista de entrega inválida.");
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const context = await validatePurchaseContext({
        companyId,
        actorId,
        supplierId,
        locationId,
        session
      });

      const calculated = await calculatePurchaseItems({
        companyId: context.companyId,
        locationId: context.location._id,
        items,
        discount,
        session
      });

      const number = purchaseNumber
        ? validateText(purchaseNumber, "Número da compra", 50).toUpperCase()
        : generateNumber("PUR");

      const existing = await Purchase.findOne({
        companyId: context.companyId,
        purchaseNumber: number
      }).session(session);

      if (existing) {
        fail("Já existe uma compra com este número.", 409);
      }

      const [purchase] = await Purchase.create(
        [
          {
            companyId: context.companyId,
            purchaseNumber: number,
            supplierId: context.supplier._id,
            locationId: context.location._id,
            items: calculated.items,
            subtotal: calculated.subtotal,
            discount: calculated.discount,
            taxTotal: calculated.taxTotal,
            total: calculated.total,
            amountPaid: 0,
            balanceDue: calculated.total,
            paymentStatus: "unpaid",
            paymentMethod: "other",
            status,
            expectedDeliveryDate: expectedDeliveryDate
              ? new Date(expectedDeliveryDate)
              : null,
            notes: notes.trim(),
            createdBy: context.actorId
          }
        ],
        { session }
      );

      await writeAuditLog({
        companyId: context.companyId,
        actorId: context.actorId,
        module: "suppliers",
        action: "created",
        entityType: "Purchase",
        entityId: purchase._id,
        locationId: context.location._id,
        description: `Compra ${purchase.purchaseNumber} criada.`,
        metadata: {
          supplierId: context.supplier._id,
          itemCount: calculated.items.length,
          subtotal: calculated.subtotal,
          discount: calculated.discount,
          taxTotal: calculated.taxTotal,
          total: calculated.total,
          status
        },
        session
      });

      result = purchase;
    });

    return {
      success: true,
      message: "Compra criada com sucesso.",
      purchase: result
    };
  } catch (error) {
    if (error instanceof PurchaseError) {
      throw error;
    }

    if (error.code === 11000) {
      throw new PurchaseError(
        "Já existe uma compra com este número.",
        409
      );
    }

    console.error("Erro ao criar compra:", error.message);

    throw new PurchaseError(
      "Não foi possível criar a compra.",
      500
    );
  } finally {
    await session.endSession();
  }
}

/**
 * Recebe mercadorias de uma compra.
 *
 * Permite receção parcial.
 * receiptKey deve ser reutilizada em tentativas da mesma receção.
 */
export async function receivePurchaseItems({
  companyId,
  actorId,
  purchaseId,
  receiptKey,
  items,
  notes = ""
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validPurchaseId = validateId(purchaseId, "Compra");

  const validReceiptKey = validateText(
    receiptKey,
    "Identificador da receção",
    120
  );

  if (!Array.isArray(items) || items.length === 0) {
    fail("Indica os produtos que foram recebidos.");
  }

  if (items.length > 200) {
    fail("A receção não pode conter mais de 200 linhas.");
  }

  if (typeof notes !== "string" || notes.length > 1000) {
    fail("Observações inválidas.");
  }

  const normalizedItems = items.map(item => ({
    itemId: validateId(item.itemId, "Linha da compra"),
    quantity: validateQuantity(item.quantityReceived)
  }));

  const itemIds = normalizedItems.map(item => String(item.itemId));

  if (new Set(itemIds).size !== itemIds.length) {
    fail("A receção contém linhas repetidas.");
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const company = await Company.findOne({
        _id: validCompanyId,
        status: "active"
      }).session(session);

      if (!company) {
        fail("Empresa não encontrada ou inativa.", 404);
      }

      const purchase = await Purchase.findOne({
        _id: validPurchaseId,
        companyId: validCompanyId
      }).session(session);

      if (!purchase) {
        fail("Compra não encontrada.", 404);
      }

      if (!["ordered", "partially_received"].includes(purchase.status)) {
        fail("Esta compra não pode receber mercadorias neste estado.");
      }

      const location = await CompanyLocation.findOne({
        _id: purchase.locationId,
        companyId: validCompanyId,
        isActive: true
      }).session(session);

      if (!location) {
        fail("A filial da compra não existe ou está inativa.", 404);
      }

      const supplier = await Supplier.findOne({
        _id: purchase.supplierId,
        companyId: validCompanyId
      }).session(session);

      if (!supplier) {
        fail("Fornecedor da compra não encontrado.", 404);
      }

      // Verifica se esta receção já foi processada.
      const operationIds = normalizedItems.map(
        item => `purchase:${purchase._id}:receipt:${validReceiptKey}:item:${item.itemId}`
      );

      const previousMovements = await InventoryMovement.find({
        companyId: validCompanyId,
        operationId: { $in: operationIds }
      }).session(session);

      if (previousMovements.length > 0) {
        fail(
          "Esta receção já foi processada ou está parcialmente registada. Consulta o histórico antes de repetir.",
          409
        );
      }

      for (const receivedItem of normalizedItems) {
        const purchaseItem = purchase.items.id(receivedItem.itemId);

        if (!purchaseItem) {
          fail("Uma das linhas não pertence a esta compra.");
        }

        const remaining = roundQuantity(
          purchaseItem.quantityOrdered -
          purchaseItem.quantityReceived
        );

        if (receivedItem.quantity > remaining) {
          fail(
            `A quantidade recebida de ${purchaseItem.description} ultrapassa a quantidade pendente.`
          );
        }

        const product = await InventoryProduct.findOne({
          _id: purchaseItem.productId,
          companyId: validCompanyId,
          status: "active"
        }).session(session);

        if (!product || !product.trackStock) {
          fail(
            `O produto ${purchaseItem.description} não está disponível para controlo de stock.`,
            404
          );
        }

        if (
          product.locationIds?.length > 0 &&
          !product.locationIds.some(
            id => String(id) === String(purchase.locationId)
          )
        ) {
          fail(
            `O produto ${product.name} não está autorizado nesta filial.`,
            403
          );
        }

        let balance = await InventoryBalance.findOne({
          companyId: validCompanyId,
          productId: product._id,
          locationId: purchase.locationId
        }).session(session);

        if (!balance) {
          balance = new InventoryBalance({
            companyId: validCompanyId,
            productId: product._id,
            locationId: purchase.locationId,
            quantity: 0,
            reservedQuantity: 0,
            averageCost: 0,
            updatedBy: validActorId
          });
        }

        const quantityBefore = roundQuantity(balance.quantity);
        const quantityAfter = roundQuantity(
          quantityBefore + receivedItem.quantity
        );

        const previousValue = quantityBefore * balance.averageCost;
        const incomingValue =
          receivedItem.quantity * purchaseItem.unitCost;

        const averageCost = quantityAfter > 0
          ? roundMoney((previousValue + incomingValue) / quantityAfter)
          : purchaseItem.unitCost;

        balance.quantity = quantityAfter;
        balance.averageCost = averageCost;
        balance.updatedBy = validActorId;
        balance.lastMovementAt = new Date();

        await balance.save({ session });

        const operationId =
          `purchase:${purchase._id}:receipt:${validReceiptKey}:item:${receivedItem.itemId}`;

        const [movement] = await InventoryMovement.create(
          [
            {
              companyId: validCompanyId,
              productId: product._id,
              locationId: purchase.locationId,
              type: "purchase",
              quantity: receivedItem.quantity,
              quantityBefore,
              quantityAfter,
              unitCost: purchaseItem.unitCost,
              totalCost: roundMoney(
                receivedItem.quantity * purchaseItem.unitCost
              ),
              supplierId: purchase.supplierId,
              referenceType: "purchase",
              referenceId: purchase._id,
              operationId,
              reason: `Receção da compra ${purchase.purchaseNumber}`,
              notes: notes.trim(),
              createdBy: validActorId
            }
          ],
          { session }
        );

        purchaseItem.quantityReceived = roundQuantity(
          purchaseItem.quantityReceived + receivedItem.quantity
        );

        // Atualização dos alertas de stock.
        const conditions = [];

        if (quantityAfter <= 0) {
          conditions.push({
            type: "out_of_stock",
            severity: "critical",
            title: "Produto sem stock",
            message: `${product.name} está sem stock nesta filial.`
          });
        } else if (
          product.minimumStock > 0 &&
          quantityAfter <= product.minimumStock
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
          quantityAfter > product.maximumStock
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
            companyId: validCompanyId,
            productId: product._id,
            locationId: purchase.locationId,
            status: { $in: ["active", "acknowledged"] },
            type: { $nin: activeTypes }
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
              companyId: validCompanyId,
              productId: product._id,
              locationId: purchase.locationId,
              type: condition.type,
              status: "active"
            },
            {
              $set: {
                severity: condition.severity,
                title: condition.title,
                message: condition.message,
                currentQuantity: quantityAfter,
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

        await writeAuditLog({
          companyId: validCompanyId,
          actorId: validActorId,
          module: "inventory",
          action: "received",
          entityType: "InventoryMovement",
          entityId: movement._id,
          locationId: purchase.locationId,
          description: `Receção de ${receivedItem.quantity} unidades de ${product.name}.`,
          metadata: {
            purchaseId: purchase._id,
            purchaseNumber: purchase.purchaseNumber,
            productId: product._id,
            quantity: receivedItem.quantity,
            quantityBefore,
            quantityAfter,
            operationId
          },
          session
        });
      }

      const allReceived = purchase.items.every(
        item =>
          item.quantityReceived >= item.quantityOrdered
      );

      const anyReceived = purchase.items.some(
        item => item.quantityReceived > 0
      );

      purchase.status = allReceived
        ? "received"
        : anyReceived
          ? "partially_received"
          : "ordered";

      if (allReceived) {
        purchase.receivedAt = new Date();
      }

      purchase.updatedBy = validActorId;

      await purchase.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "suppliers",
        action: "received",
        entityType: "Purchase",
        entityId: purchase._id,
        locationId: purchase.locationId,
        description: `Receção registada na compra ${purchase.purchaseNumber}.`,
        metadata: {
          receiptKey: validReceiptKey,
          status: purchase.status,
          receivedItems: normalizedItems.length
        },
        session
      });

      result = purchase;
    });

    return {
      success: true,
      message: "Receção de mercadorias registada com sucesso.",
      purchase: result
    };
  } catch (error) {
    if (error instanceof PurchaseError) {
      throw error;
    }

    if (error.code === 11000) {
      throw new PurchaseError(
        "Esta receção já foi registada. Consulta o histórico de stock.",
        409
      );
    }

    console.error("Erro ao receber compra:", error.message);

    throw new PurchaseError(
      "Não foi possível concluir a receção de mercadorias.",
      500
    );
  } finally {
    await session.endSession();
  }
}

/**
 * Regista um pagamento ao fornecedor.
 *
 * Quando associado a uma compra, atualiza os valores
 * pagos e em dívida dentro da mesma transação.
 */
export async function recordSupplierPayment({
  companyId,
  actorId,
  supplierId,
  locationId,
  purchaseId = null,
  amount,
  paymentMethod,
  paymentNumber = null,
  reference = "",
  paymentDate = new Date(),
  notes = ""
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validSupplierId = validateId(supplierId, "Fornecedor");
  const validLocationId = validateId(locationId, "Filial");

  const validAmount = validateAmount(amount, "Valor do pagamento");

  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    fail("Método de pagamento inválido.");
  }

  if (
    typeof reference !== "string" ||
    reference.length > 150 ||
    typeof notes !== "string" ||
    notes.length > 1000
  ) {
    fail("Referência ou observações inválidas.");
  }

  if (!Number.isFinite(new Date(paymentDate).getTime())) {
    fail("Data de pagamento inválida.");
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const company = await Company.findOne({
        _id: validCompanyId,
        status: "active"
      }).session(session);

      if (!company) {
        fail("Empresa não encontrada ou inativa.", 404);
      }

      const [supplier, location] = await Promise.all([
        Supplier.findOne({
          _id: validSupplierId,
          companyId: validCompanyId,
          status: "active"
        }).session(session),

        CompanyLocation.findOne({
          _id: validLocationId,
          companyId: validCompanyId,
          isActive: true
        }).session(session)
      ]);

      if (!supplier) {
        fail("Fornecedor não encontrado ou inativo.", 404);
      }

      if (!location) {
        fail("Filial não encontrada ou inativa.", 404);
      }

      let purchase = null;

      if (purchaseId) {
        const validPurchaseId = validateId(
          purchaseId,
          "Compra"
        );

        purchase = await Purchase.findOne({
          _id: validPurchaseId,
          companyId: validCompanyId,
          supplierId: validSupplierId
        }).session(session);

        if (!purchase) {
          fail("Compra não encontrada para este fornecedor.", 404);
        }

        if (purchase.status === "cancelled") {
          fail("Não é possível pagar uma compra cancelada.");
        }

        if (String(purchase.locationId) !== String(validLocationId)) {
          fail("A filial do pagamento não corresponde à compra.");
        }
      }

      const number = paymentNumber
        ? validateText(paymentNumber, "Número do pagamento", 50).toUpperCase()
        : generateNumber("PAY");

      const existing = await SupplierPayment.findOne({
        companyId: validCompanyId,
        paymentNumber: number
      }).session(session);

      if (existing) {
        fail("Já existe um pagamento com este número.", 409);
      }

      const [payment] = await SupplierPayment.create(
        [
          {
            companyId: validCompanyId,
            supplierId: validSupplierId,
            purchaseId: purchase?._id || null,
            locationId: validLocationId,
            paymentNumber: number,
            amount: validAmount,
            currency: "AOA",
            paymentMethod,
            reference: reference.trim(),
            paymentDate: new Date(paymentDate),
            status: "completed",
            notes: notes.trim(),
            createdBy: validActorId
          }
        ],
        { session }
      );

      if (purchase) {
        purchase.amountPaid = roundMoney(
          purchase.amountPaid + validAmount
        );

        purchase.balanceDue = roundMoney(
          Math.max(0, purchase.total - purchase.amountPaid)
        );

        if (purchase.amountPaid > purchase.total) {
          purchase.paymentStatus = "overpaid";
        } else if (purchase.balanceDue <= 0) {
          purchase.paymentStatus = "paid";
        } else if (purchase.amountPaid > 0) {
          purchase.paymentStatus = "partially_paid";
        } else {
          purchase.paymentStatus = "unpaid";
        }

        purchase.paymentMethod = paymentMethod;
        purchase.updatedBy = validActorId;

        await purchase.save({ session });
      }

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "suppliers",
        action: "paid",
        entityType: "SupplierPayment",
        entityId: payment._id,
        locationId: validLocationId,
        description: `Pagamento ${payment.paymentNumber} registado ao fornecedor ${supplier.name}.`,
        metadata: {
          supplierId: supplier._id,
          purchaseId: purchase?._id || null,
          amount: validAmount,
          currency: "AOA",
          paymentMethod,
          paymentStatus: purchase?.paymentStatus || null
        },
        session
      });

      result = {
        payment,
        purchase
      };
    });

    return {
      success: true,
      message: "Pagamento ao fornecedor registado com sucesso.",
      payment: result.payment,
      purchase: result.purchase
    };
  } catch (error) {
    if (error instanceof PurchaseError) {
      throw error;
    }

    if (error.code === 11000) {
      throw new PurchaseError(
        "Já existe um pagamento com este número.",
        409
      );
    }

    console.error("Erro ao registar pagamento:", error.message);

    throw new PurchaseError(
      "Não foi possível registar o pagamento.",
      500
    );
  } finally {
    await session.endSession();
  }
}

/**
 * Cancela uma compra sem receções ou pagamentos.
 */
export async function cancelPurchase({
  companyId,
  actorId,
  purchaseId,
  reason
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validPurchaseId = validateId(purchaseId, "Compra");
  const validReason = validateText(reason, "Motivo do cancelamento", 1000);

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const purchase = await Purchase.findOne({
        _id: validPurchaseId,
        companyId: validCompanyId
      }).session(session);

      if (!purchase) {
        fail("Compra não encontrada.", 404);
      }

      if (purchase.status === "cancelled") {
        fail("Esta compra já está cancelada.");
      }

      const hasReceivedItems = purchase.items.some(
        item => item.quantityReceived > 0
      );

      if (hasReceivedItems) {
        fail(
          "Não é possível cancelar uma compra com mercadorias já recebidas. É necessário tratar primeiro a devolução."
        );
      }

      if (purchase.amountPaid > 0) {
        fail(
          "Não é possível cancelar uma compra com pagamentos registados. É necessário tratar primeiro a reversão do pagamento."
        );
      }

      purchase.status = "cancelled";
      purchase.updatedBy = validActorId;

      await purchase.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "suppliers",
        action: "cancelled",
        entityType: "Purchase",
        entityId: purchase._id,
        locationId: purchase.locationId,
        description: `Compra ${purchase.purchaseNumber} cancelada.`,
        metadata: {
          reason: validReason
        },
        session
      });

      result = purchase;
    });

    return {
      success: true,
      message: "Compra cancelada com sucesso.",
      purchase: result
    };
  } catch (error) {
    if (error instanceof PurchaseError) {
      throw error;
    }

    console.error("Erro ao cancelar compra:", error.message);

    throw new PurchaseError(
      "Não foi possível cancelar a compra.",
      500
    );
  } finally {
    await session.endSession();
  }
}

export {
  PurchaseError
};
