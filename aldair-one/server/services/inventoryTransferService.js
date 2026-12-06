
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import InventoryProduct from "../models/InventoryProduct.js";
import InventoryBalance from "../models/InventoryBalance.js";
import InventoryMovement from "../models/InventoryMovement.js";
import InventoryAlert from "../models/InventoryAlert.js";
import InventoryTransfer from "../models/InventoryTransfer.js";

import { writeAuditLog } from "./auditService.js";

const MAX_QUANTITY = 1000000000;

const DISPATCHABLE_STATUSES = [
  "approved",
  "dispatched",
  "partially_received"
];

const RECEIVABLE_STATUSES = [
  "dispatched",
  "partially_received"
];

export class InventoryTransferError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "InventoryTransferError";
    this.statusCode = statusCode;
  }
}

function fail(message, statusCode = 400) {
  throw new InventoryTransferError(
    message,
    statusCode
  );
}

function validateId(value, field) {
  if (!mongoose.isObjectIdOrHexString(value)) {
    fail(`${field} inválido.`);
  }

  return new mongoose.Types.ObjectId(value);
}

function validateQuantity(value, field = "Quantidade") {
  const number = Number(value);

  if (
    !Number.isFinite(number) ||
    number <= 0 ||
    number > MAX_QUANTITY
  ) {
    fail(
      `${field} deve ser um número positivo válido.`
    );
  }

  return Math.round(
    (number + Number.EPSILON) * 1000000
  ) / 1000000;
}

function roundQuantity(value) {
  return Math.round(
    (value + Number.EPSILON) * 1000000
  ) / 1000000;
}

function roundCost(value) {
  return Math.round(
    (value + Number.EPSILON) * 1000000
  ) / 1000000;
}

function validateText(
  value,
  field,
  maxLength,
  required = false
) {
  if (typeof value !== "string") {
    fail(`${field} deve ser texto.`);
  }

  const result = value.trim();

  if (required && !result) {
    fail(`${field} é obrigatório.`);
  }

  if (result.length > maxLength) {
    fail(
      `${field} não pode ultrapassar ${maxLength} caracteres.`
    );
  }

  return result;
}

function validateItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    fail(
      "A transferência deve conter pelo menos um produto."
    );
  }

  if (items.length > 500) {
    fail(
      "Uma transferência não pode conter mais de 500 produtos."
    );
  }

  const seenProducts = new Set();

  return items.map((item, index) => {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item)
    ) {
      fail(`Produto inválido na posição ${index + 1}.`);
    }

    const productId = validateId(
      item.productId,
      `Produto ${index + 1}`
    );

    const productKey = productId.toString();

    if (seenProducts.has(productKey)) {
      fail(
        "Não repitas o mesmo produto na transferência. Junta as quantidades numa única linha."
      );
    }

    seenProducts.add(productKey);

    return {
      productId,
      quantityRequested: validateQuantity(
        item.quantityRequested,
        `Quantidade do produto ${index + 1}`
      ),
      notes: validateText(
        item.notes ?? "",
        "Observações do produto",
        500
      ),
      quantityDispatched: 0,
      quantityReceived: 0
    };
  });
}

async function ensureCompany(companyId, session) {
  const company = await Company.findOne({
    _id: companyId,
    status: "active"
  }).session(session);

  if (!company) {
    fail(
      "Empresa não encontrada ou inativa.",
      404
    );
  }

  return company;
}

async function ensureLocation(
  companyId,
  locationId,
  session
) {
  const location = await CompanyLocation.findOne({
    _id: locationId,
    companyId,
    isActive: true
  }).session(session);

  if (!location) {
    fail(
      "Filial não encontrada ou inativa.",
      404
    );
  }

  return location;
}

async function ensureTransfer(
  companyId,
  transferId,
  session
) {
  const transfer = await InventoryTransfer.findOne({
    _id: transferId,
    companyId
  }).session(session);

  if (!transfer) {
    fail(
      "Transferência não encontrada.",
      404
    );
  }

  return transfer;
}

async function ensureTransferContext({
  companyId,
  sourceLocationId,
  destinationLocationId,
  items,
  session
}) {
  await ensureCompany(companyId, session);

  if (
    sourceLocationId.equals(destinationLocationId)
  ) {
    fail(
      "A filial de origem e a filial de destino não podem ser iguais."
    );
  }

  await ensureLocation(
    companyId,
    sourceLocationId,
    session
  );

  await ensureLocation(
    companyId,
    destinationLocationId,
    session
  );

  const productIds = items.map(
    item => item.productId
  );

  const products = await InventoryProduct.find({
    _id: { $in: productIds },
    companyId,
    status: "active",
    trackStock: true
  }).session(session);

  if (products.length !== productIds.length) {
    fail(
      "Um ou mais produtos não existem, estão inativos ou não controlam stock."
    );
  }

  const productMap = new Map(
    products.map(product => [
      product._id.toString(),
      product
    ])
  );

  for (const item of items) {
    const product = productMap.get(
      item.productId.toString()
    );

    if (
      product.locationIds?.length > 0
    ) {
      const allowed = product.locationIds.map(
        id => id.toString()
      );

      if (
        !allowed.includes(
          sourceLocationId.toString()
        ) ||
        !allowed.includes(
          destinationLocationId.toString()
        )
      ) {
        fail(
          `O produto "${product.name}" não está autorizado nas duas filiais.`,
          403
        );
      }
    }
  }

  return productMap;
}

async function writeTransferAudit({
  companyId,
  actorId,
  transfer,
  action,
  description,
  locationId,
  metadata = {},
  session
}) {
  return writeAuditLog({
    companyId,
    actorId,
    module: "inventory",
    action,
    entityType: "InventoryTransfer",
    entityId: transfer._id,
    locationId,
    description,
    metadata: {
      transferNumber: transfer.transferNumber,
      sourceLocationId: transfer.sourceLocationId,
      destinationLocationId:
        transfer.destinationLocationId,
      ...metadata
    },
    session
  });
}

async function getOrCreateBalance({
  companyId,
  productId,
  locationId,
  actorId,
  session
}) {
  let balance = await InventoryBalance.findOne({
    companyId,
    productId,
    locationId
  }).session(session);

  if (!balance) {
    balance = new InventoryBalance({
      companyId,
      productId,
      locationId,
      quantity: 0,
      reservedQuantity: 0,
      averageCost: 0,
      updatedBy: actorId
    });
  }

  return balance;
}

async function refreshInventoryAlert({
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
      message:
        `${product.name} está sem stock nesta filial.`
    });
  } else if (
    product.minimumStock > 0 &&
    quantity <= product.minimumStock
  ) {
    conditions.push({
      type: "low_stock",
      severity: "warning",
      title: "Stock baixo",
      message:
        `${product.name} atingiu o nível mínimo de stock.`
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
      message:
        `${product.name} ultrapassou o stock máximo recomendado.`
    });
  }

  const activeTypes = conditions.map(
    item => item.type
  );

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
 * Cria uma transferência em estado draft.
 */
export async function createTransfer({
  companyId,
  actorId,
  transferNumber,
  sourceLocationId,
  destinationLocationId,
  items,
  notes = ""
}) {
  const validCompanyId = validateId(
    companyId,
    "Empresa"
  );

  const validActorId = validateId(
    actorId,
    "Utilizador"
  );

  const validSourceId = validateId(
    sourceLocationId,
    "Filial de origem"
  );

  const validDestinationId = validateId(
    destinationLocationId,
    "Filial de destino"
  );

  const validNumber = validateText(
    transferNumber,
    "Número da transferência",
    60,
    true
  ).toUpperCase();

  const validNotes = validateText(
    notes,
    "Observações",
    2000
  );

  const validItems = validateItems(items);

  const session = await mongoose.startSession();

  try {
    let createdTransfer;

    await session.withTransaction(async () => {
      await ensureTransferContext({
        companyId: validCompanyId,
        sourceLocationId: validSourceId,
        destinationLocationId: validDestinationId,
        items: validItems,
        session
      });

      const [transfer] = await InventoryTransfer.create(
        [{
          companyId: validCompanyId,
          transferNumber: validNumber,
          sourceLocationId: validSourceId,
          destinationLocationId: validDestinationId,
          items: validItems,
          status: "draft",
          requestedBy: validActorId,
          notes: validNotes
        }],
        { session }
      );

      await writeTransferAudit({
        companyId: validCompanyId,
        actorId: validActorId,
        transfer,
        action: "created",
        description:
          "Rascunho de transferência criado.",
        locationId: validSourceId,
        metadata: {
          itemCount: validItems.length
        },
        session
      });

      createdTransfer = transfer;
    });

    return createdTransfer;
  } catch (error) {
    if (error.code === 11000) {
      fail(
        "Já existe uma transferência com este número nesta empresa.",
        409
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
}

/**
 * Submete um rascunho para aprovação.
 */
export async function requestTransfer({
  companyId,
  transferId,
  actorId
}) {
  const validCompanyId = validateId(
    companyId,
    "Empresa"
  );

  const validTransferId = validateId(
    transferId,
    "Transferência"
  );

  const validActorId = validateId(
    actorId,
    "Utilizador"
  );

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      await ensureCompany(
        validCompanyId,
        session
      );

      const transfer = await ensureTransfer(
        validCompanyId,
        validTransferId,
        session
      );

      if (transfer.status !== "draft") {
        fail(
          "Apenas rascunhos podem ser submetidos."
        );
      }

      await ensureLocation(
        validCompanyId,
        transfer.sourceLocationId,
        session
      );

      await ensureLocation(
        validCompanyId,
        transfer.destinationLocationId,
        session
      );

      transfer.status = "requested";
      transfer.requestedAt = new Date();
      transfer.requestedBy = validActorId;

      await transfer.save({ session });

      await writeTransferAudit({
        companyId: validCompanyId,
        actorId: validActorId,
        transfer,
        action: "other",
        description:
          "Transferência submetida para aprovação.",
        locationId: transfer.sourceLocationId,
        session
      });

      result = transfer;
    });

    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Aprova uma transferência solicitada.
 */
export async function approveTransfer({
  companyId,
  transferId,
  actorId
}) {
  const validCompanyId = validateId(
    companyId,
    "Empresa"
  );

  const validTransferId = validateId(
    transferId,
    "Transferência"
  );

  const validActorId = validateId(
    actorId,
    "Utilizador"
  );

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      await ensureCompany(
        validCompanyId,
        session
      );

      const transfer = await ensureTransfer(
        validCompanyId,
        validTransferId,
        session
      );

      if (transfer.status !== "requested") {
        fail(
          "Apenas transferências solicitadas podem ser aprovadas."
        );
      }

      await ensureTransferContext({
        companyId: validCompanyId,
        sourceLocationId: transfer.sourceLocationId,
        destinationLocationId:
          transfer.destinationLocationId,
        items: transfer.items,
        session
      });

      transfer.status = "approved";
      transfer.approvedAt = new Date();
      transfer.approvedBy = validActorId;

      await transfer.save({ session });

      await writeTransferAudit({
        companyId: validCompanyId,
        actorId: validActorId,
        transfer,
        action: "approved",
        description: "Transferência aprovada.",
        locationId: transfer.sourceLocationId,
        session
      });

      result = transfer;
    });

    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Rejeita uma transferência ainda não expedida.
 */
export async function rejectTransfer({
  companyId,
  transferId,
  actorId,
  reason
}) {
  const validCompanyId = validateId(
    companyId,
    "Empresa"
  );

  const validTransferId = validateId(
    transferId,
    "Transferência"
  );

  const validActorId = validateId(
    actorId,
    "Utilizador"
  );

  const validReason = validateText(
    reason,
    "Motivo da rejeição",
    1000,
    true
  );

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      await ensureCompany(
        validCompanyId,
        session
      );

      const transfer = await ensureTransfer(
        validCompanyId,
        validTransferId,
        session
      );

      if (
        !["requested", "approved"].includes(
          transfer.status
        )
      ) {
        fail(
          "Esta transferência já não pode ser rejeitada."
        );
      }

      const hasDispatch = transfer.items.some(
        item => item.quantityDispatched > 0
      );

      if (hasDispatch) {
        fail(
          "Não é possível rejeitar uma transferência depois da expedição."
        );
      }

      transfer.status = "rejected";
      transfer.rejectionReason = validReason;

      await transfer.save({ session });

      await writeTransferAudit({
        companyId: validCompanyId,
        actorId: validActorId,
        transfer,
        action: "rejected",
        description:
          "Transferência rejeitada.",
        locationId: transfer.sourceLocationId,
        metadata: {
          rejectionReason: validReason
        },
        session
      });

      result = transfer;
    });

    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Expede quantidades da filial de origem.
 *
 * A saída de stock e os movimentos são
 * registados na mesma transação.
 *
 * Permite expedições parciais.
 */
export async function dispatchTransfer({
  companyId,
  transferId,
  actorId,
  items,
  notes = ""
}) {
  const validCompanyId = validateId(
    companyId,
    "Empresa"
  );

  const validTransferId = validateId(
    transferId,
    "Transferência"
  );

  const validActorId = validateId(
    actorId,
    "Utilizador"
  );

  const validNotes = validateText(
    notes,
    "Observações",
    2000
  );

  if (!Array.isArray(items) || !items.length) {
    fail(
      "Indica os produtos e quantidades a expedir."
    );
  }

  const dispatchItems = items.map(item => ({
    productId: validateId(
      item.productId,
      "Produto"
    ),
    quantity: validateQuantity(
      item.quantity,
      "Quantidade a expedir"
    )
  }));

  const dispatchProductIds = dispatchItems.map(
    item => item.productId.toString()
  );

  if (
    new Set(dispatchProductIds).size !==
    dispatchProductIds.length
  ) {
    fail(
      "Não repitas produtos na mesma expedição."
    );
  }

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      await ensureCompany(
        validCompanyId,
        session
      );

      const transfer = await ensureTransfer(
        validCompanyId,
        validTransferId,
        session
      );

      if (
        !DISPATCHABLE_STATUSES.includes(
          transfer.status
        )
      ) {
        fail(
          "Esta transferência não está disponível para expedição."
        );
      }

      const productMap = await ensureTransferContext({
        companyId: validCompanyId,
        sourceLocationId: transfer.sourceLocationId,
        destinationLocationId:
          transfer.destinationLocationId,
        items: transfer.items,
        session
      });

      const transferItems = new Map(
        transfer.items.map(item => [
          item.productId.toString(),
          item
        ])
      );

      const movementResults = [];

      for (const dispatchItem of dispatchItems) {
        const key = dispatchItem.productId.toString();

        const transferItem = transferItems.get(key);

        if (!transferItem) {
          fail(
            "Um dos produtos não pertence a esta transferência."
          );
        }

        const remaining = roundQuantity(
          transferItem.quantityRequested -
          transferItem.quantityDispatched
        );

        if (dispatchItem.quantity > remaining) {
          fail(
            `A quantidade a expedir ultrapassa o solicitado para o produto ${key}. Disponível para expedição: ${remaining}.`
          );
        }

        const product = productMap.get(key);

        const balance = await getOrCreateBalance({
          companyId: validCompanyId,
          productId: transferItem.productId,
          locationId: transfer.sourceLocationId,
          actorId: validActorId,
          session
        });

        const before = roundQuantity(
          balance.quantity
        );

        const reserved = roundQuantity(
          balance.reservedQuantity || 0
        );

        const available = roundQuantity(
          before - reserved
        );

        if (dispatchItem.quantity > available) {
          fail(
            `Stock insuficiente de ${product.name} na filial de origem. Disponível: ${available}.`
          );
        }

        const after = roundQuantity(
          before - dispatchItem.quantity
        );

        const unitCost = roundCost(
          balance.averageCost || 0
        );

        const totalCost = roundCost(
          dispatchItem.quantity * unitCost
        );

        balance.quantity = after;
        balance.updatedBy = validActorId;
        balance.lastMovementAt = new Date();

        await balance.save({ session });

        const operationId =
          `${validTransferId}:dispatch:${randomUUID()}`;

        const [movement] =
          await InventoryMovement.create(
            [{
              companyId: validCompanyId,
              productId: transferItem.productId,
              locationId: transfer.sourceLocationId,
              destinationLocationId:
                transfer.destinationLocationId,
              type: "transfer_out",
              quantity: dispatchItem.quantity,
              quantityBefore: before,
              quantityAfter: after,
              unitCost,
              totalCost,
              referenceType: "transfer",
              referenceId: transfer._id,
              operationId,
              reason:
                `Expedição da transferência ${transfer.transferNumber}.`,
              notes: validNotes,
              createdBy: validActorId
            }],
            { session }
          );

        transferItem.quantityDispatched =
          roundQuantity(
            transferItem.quantityDispatched +
            dispatchItem.quantity
          );

        await refreshInventoryAlert({
          companyId: validCompanyId,
          product,
          locationId: transfer.sourceLocationId,
          quantity: after,
          session
        });

        movementResults.push({
          productId: transferItem.productId,
          quantity: dispatchItem.quantity,
          movementId: movement._id
        });
      }

      const hasReceived = transfer.items.some(
        item => item.quantityReceived > 0
      );

      transfer.status = hasReceived
        ? "partially_received"
        : "dispatched";

      transfer.dispatchedAt ??= new Date();
      transfer.dispatchedBy = validActorId;

      await transfer.save({ session });

      await writeTransferAudit({
        companyId: validCompanyId,
        actorId: validActorId,
        transfer,
        action: "dispatched",
        description:
          "Stock expedido para a filial de destino.",
        locationId: transfer.sourceLocationId,
        metadata: {
          dispatchedItems: movementResults
        },
        session
      });

      result = {
        transfer,
        movements: movementResults
      };
    });

    return result;
  } catch (error) {
    if (error.code === 11000) {
      fail(
        "Foi detetado um movimento duplicado. Atualiza a transferência antes de tentar novamente.",
        409
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
}

/**
 * Recebe produtos na filial de destino.
 *
 * Calcula o custo médio ponderado com base
 * nos movimentos de saída desta transferência.
 *
 * Permite receções parciais.
 */
export async function receiveTransfer({
  companyId,
  transferId,
  actorId,
  items,
  notes = ""
}) {
  const validCompanyId = validateId(
    companyId,
    "Empresa"
  );

  const validTransferId = validateId(
    transferId,
    "Transferência"
  );

  const validActorId = validateId(
    actorId,
    "Utilizador"
  );

  const validNotes = validateText(
    notes,
    "Observações",
    2000
  );

  if (!Array.isArray(items) || !items.length) {
    fail(
      "Indica os produtos e quantidades recebidas."
    );
  }

  const receiveItems = items.map(item => ({
    productId: validateId(
      item.productId,
      "Produto"
    ),
    quantity: validateQuantity(
      item.quantity,
      "Quantidade recebida"
    )
  }));

  const receiveProductIds = receiveItems.map(
    item => item.productId.toString()
  );

  if (
    new Set(receiveProductIds).size !==
    receiveProductIds.length
  ) {
    fail(
      "Não repitas produtos na mesma receção."
    );
  }

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      await ensureCompany(
        validCompanyId,
        session
      );

      const transfer = await ensureTransfer(
        validCompanyId,
        validTransferId,
        session
      );

      if (
        !RECEIVABLE_STATUSES.includes(
          transfer.status
        )
      ) {
        fail(
          "Esta transferência ainda não foi expedida ou já foi concluída."
        );
      }

      const productMap = await ensureTransferContext({
        companyId: validCompanyId,
        sourceLocationId: transfer.sourceLocationId,
        destinationLocationId:
          transfer.destinationLocationId,
        items: transfer.items,
        session
      });

      const transferItems = new Map(
        transfer.items.map(item => [
          item.productId.toString(),
          item
        ])
      );

      const movementResults = [];

      for (const receiveItem of receiveItems) {
        const key = receiveItem.productId.toString();

        const transferItem = transferItems.get(key);

        if (!transferItem) {
          fail(
            "Um dos produtos não pertence a esta transferência."
          );
        }

        const dispatchedNotReceived = roundQuantity(
          transferItem.quantityDispatched -
          transferItem.quantityReceived
        );

        if (
          receiveItem.quantity >
          dispatchedNotReceived
        ) {
          fail(
            `A quantidade recebida ultrapassa o stock expedido para o produto ${key}. Disponível para receção: ${dispatchedNotReceived}.`
          );
        }

        const product = productMap.get(key);

        // Recupera o custo médio real das expedições.
        const dispatchCost = await InventoryMovement.aggregate([
          {
            $match: {
              companyId: validCompanyId,
              referenceId: transfer._id,
              referenceType: "transfer",
              productId: transferItem.productId,
              locationId: transfer.sourceLocationId,
              type: "transfer_out"
            }
          },
          {
            $group: {
              _id: null,
              totalQuantity: {
                $sum: "$quantity"
              },
              totalCost: {
                $sum: "$totalCost"
              }
            }
          }
        ]).session(session);

        const costData = dispatchCost[0];

        if (
          !costData ||
          costData.totalQuantity <= 0
        ) {
          fail(
            `Não foi encontrado o custo de expedição de ${product.name}.`
          );
        }

        const transferUnitCost = roundCost(
          costData.totalCost /
          costData.totalQuantity
        );

        const balance = await getOrCreateBalance({
          companyId: validCompanyId,
          productId: transferItem.productId,
          locationId: transfer.destinationLocationId,
          actorId: validActorId,
          session
        });

        const before = roundQuantity(
          balance.quantity
        );

        const after = roundQuantity(
          before + receiveItem.quantity
        );

        const previousValue =
          before * balance.averageCost;

        const receivedValue =
          receiveItem.quantity * transferUnitCost;

        const newAverageCost = after > 0
          ? roundCost(
              (previousValue + receivedValue) / after
            )
          : transferUnitCost;

        balance.quantity = after;
        balance.averageCost = newAverageCost;
        balance.updatedBy = validActorId;
        balance.lastMovementAt = new Date();

        await balance.save({ session });

        const operationId =
          `${validTransferId}:receive:${randomUUID()}`;

        const [movement] =
          await InventoryMovement.create(
            [{
              companyId: validCompanyId,
              productId: transferItem.productId,
              locationId: transfer.destinationLocationId,
              destinationLocationId:
                transfer.sourceLocationId,
              type: "transfer_in",
              quantity: receiveItem.quantity,
              quantityBefore: before,
              quantityAfter: after,
              unitCost: transferUnitCost,
              totalCost: roundCost(
                receiveItem.quantity *
                transferUnitCost
              ),
              referenceType: "transfer",
              referenceId: transfer._id,
              operationId,
              reason:
                `Receção da transferência ${transfer.transferNumber}.`,
              notes: validNotes,
              createdBy: validActorId
            }],
            { session }
          );

        transferItem.quantityReceived =
          roundQuantity(
            transferItem.quantityReceived +
            receiveItem.quantity
          );

        await refreshInventoryAlert({
          companyId: validCompanyId,
          product,
          locationId: transfer.destinationLocationId,
          quantity: after,
          session
        });

        movementResults.push({
          productId: transferItem.productId,
          quantity: receiveItem.quantity,
          movementId: movement._id
        });
      }

      const allCompleted = transfer.items.every(
        item =>
          roundQuantity(item.quantityDispatched) >=
            roundQuantity(item.quantityRequested) &&
          roundQuantity(item.quantityReceived) >=
            roundQuantity(item.quantityDispatched)
      );

      const hasReceived = transfer.items.some(
        item => item.quantityReceived > 0
      );

      transfer.status = allCompleted
        ? "received"
        : "partially_received";

      if (allCompleted) {
        transfer.receivedAt = new Date();
      }

      transfer.receivedBy = validActorId;

      await transfer.save({ session });

      await writeTransferAudit({
        companyId: validCompanyId,
        actorId: validActorId,
        transfer,
        action: allCompleted
          ? "completed"
          : "received",
        description: allCompleted
          ? "Transferência recebida e concluída."
          : hasReceived
            ? "Receção parcial de stock registada."
            : "Receção de stock registada.",
        locationId: transfer.destinationLocationId,
        metadata: {
          receivedItems: movementResults,
          completed: allCompleted
        },
        session
      });

      result = {
        transfer,
        movements: movementResults,
        completed: allCompleted
      };
    });

    return result;
  } catch (error) {
    if (error.code === 11000) {
      fail(
        "Foi detetado um movimento duplicado. Atualiza a transferência antes de tentar novamente.",
        409
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
}

/**
 * Cancela uma transferência ainda não expedida.
 */
export async function cancelTransfer({
  companyId,
  transferId,
  actorId,
  reason
}) {
  const validCompanyId = validateId(
    companyId,
    "Empresa"
  );

  const validTransferId = validateId(
    transferId,
    "Transferência"
  );

  const validActorId = validateId(
    actorId,
    "Utilizador"
  );

  const validReason = validateText(
    reason,
    "Motivo do cancelamento",
    1000,
    true
  );

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      await ensureCompany(
        validCompanyId,
        session
      );

      const transfer = await ensureTransfer(
        validCompanyId,
        validTransferId,
        session
      );

      const allowedStatuses = [
        "draft",
        "requested",
        "approved"
      ];

      if (!allowedStatuses.includes(transfer.status)) {
        fail(
          "Não é possível cancelar uma transferência depois de iniciada a expedição."
        );
      }

      const hasDispatched = transfer.items.some(
        item => item.quantityDispatched > 0
      );

      if (hasDispatched) {
        fail(
          "Esta transferência possui stock expedido e não pode ser cancelada diretamente."
        );
      }

      transfer.status = "cancelled";
      transfer.notes = [
        transfer.notes,
        `Cancelamento: ${validReason}`
      ]
        .filter(Boolean)
        .join("\n");

      await transfer.save({ session });

      await writeTransferAudit({
        companyId: validCompanyId,
        actorId: validActorId,
        transfer,
        action: "cancelled",
        description:
          "Transferência cancelada.",
        locationId: transfer.sourceLocationId,
        metadata: {
          cancellationReason: validReason
        },
        session
      });

      result = transfer;
    });

    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Consulta uma transferência da empresa.
 */
export async function getTransfer({
  companyId,
  transferId
}) {
  const validCompanyId = validateId(
    companyId,
    "Empresa"
  );

  const validTransferId = validateId(
    transferId,
    "Transferência"
  );

  const company = await Company.findOne({
    _id: validCompanyId,
    status: "active"
  });

  if (!company) {
    fail(
      "Empresa não encontrada ou inativa.",
      404
    );
  }

  return InventoryTransfer.findOne({
    _id: validTransferId,
    companyId: validCompanyId
  })
    .populate(
      "sourceLocationId",
      "name code address"
    )
    .populate(
      "destinationLocationId",
      "name code address"
    )
    .populate(
      "items.productId",
      "name sku unit"
    )
    .lean();
}

/**
 * Lista transferências com filtros e paginação.
 */
export async function listTransfers({
  companyId,
  locationId = null,
  status = null,
  page = 1,
  limit = 20
}) {
  const validCompanyId = validateId(
    companyId,
    "Empresa"
  );

  const company = await Company.findOne({
    _id: validCompanyId,
    status: "active"
  });

  if (!company) {
    fail(
      "Empresa não encontrada ou inativa.",
      404
    );
  }

  const validPage = Number(page);
  const validLimit = Number(limit);

  if (
    !Number.isSafeInteger(validPage) ||
    validPage < 1 ||
    !Number.isSafeInteger(validLimit) ||
    validLimit < 1 ||
    validLimit > 100
  ) {
    fail(
      "Parâmetros de paginação inválidos."
    );
  }

  const filter = {
    companyId: validCompanyId
  };

  if (locationId) {
    const validLocationId = validateId(
      locationId,
      "Filial"
    );

    const location = await CompanyLocation.findOne({
      _id: validLocationId,
      companyId: validCompanyId,
      isActive: true
    });

    if (!location) {
      fail(
        "Filial não encontrada ou inativa.",
        404
      );
    }

    filter.$or = [
      { sourceLocationId: validLocationId },
      { destinationLocationId: validLocationId }
    ];
  }

  if (status) {
    const allowedStatuses = [
      "draft",
      "requested",
      "approved",
      "dispatched",
      "partially_received",
      "received",
      "rejected",
      "cancelled"
    ];

    if (!allowedStatuses.includes(status)) {
      fail(
        "Estado da transferência inválido."
      );
    }

    filter.status = status;
  }

  const skip = (validPage - 1) * validLimit;

  const [transfers, total] = await Promise.all([
    InventoryTransfer.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(validLimit)
      .populate(
        "sourceLocationId",
        "name code"
      )
      .populate(
        "destinationLocationId",
        "name code"
      )
      .lean(),

    InventoryTransfer.countDocuments(filter)
  ]);

  return {
    transfers,
    pagination: {
      page: validPage,
      limit: validLimit,
      total,
      totalPages: Math.ceil(
        total / validLimit
      )
    }
  };
}
