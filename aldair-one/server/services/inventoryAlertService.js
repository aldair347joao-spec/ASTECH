
import mongoose from "mongoose";

import InventoryProduct from "../models/InventoryProduct.js";
import InventoryBalance from "../models/InventoryBalance.js";
import InventoryAlert from "../models/InventoryAlert.js";

import { writeAuditLog } from "./auditService.js";

export class InventoryAlertError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "InventoryAlertError";
    this.statusCode = statusCode;
  }
}

const ALERT_TYPES = [
  "low_stock",
  "out_of_stock",
  "overstock",
  "negative_stock",
  "stock_discrepancy"
];

function validateObjectId(value, fieldName) {
  if (!mongoose.Types.ObjectId.isValid(value)) {
    throw new InventoryAlertError(`${fieldName} inválido.`);
  }
}

function getSeverity(type) {
  if (type === "negative_stock" || type === "out_of_stock") {
    return "critical";
  }

  if (type === "low_stock" || type === "stock_discrepancy") {
    return "warning";
  }

  return "info";
}

function getAlertDetails(type, product, quantity) {
  const details = {
    low_stock: {
      title: "Stock baixo",
      message: `O produto ${product.name} está com stock baixo. Quantidade atual: ${quantity}.`
    },
    out_of_stock: {
      title: "Stock esgotado",
      message: `O produto ${product.name} está sem stock disponível.`
    },
    overstock: {
      title: "Stock acima do limite",
      message: `O produto ${product.name} ultrapassou o stock máximo definido. Quantidade atual: ${quantity}.`
    },
    negative_stock: {
      title: "Stock negativo",
      message: `Foi detetada uma quantidade negativa para o produto ${product.name}.`
    },
    stock_discrepancy: {
      title: "Divergência de stock",
      message: `Foi detetada uma divergência na contagem física do produto ${product.name}.`
    }
  };

  return details[type];
}

async function upsertAlert({
  companyId,
  locationId,
  product,
  type,
  quantity,
  minimumStock,
  maximumStock,
  session
}) {
  const details = getAlertDetails(type, product, quantity);

  const filter = {
    companyId,
    locationId,
    productId: product._id,
    type,
    status: { $in: ["active", "acknowledged"] }
  };

  const existing = await InventoryAlert.findOne(filter).session(session);

  if (existing) {
    existing.severity = getSeverity(type);
    existing.title = details.title;
    existing.message = details.message;
    existing.currentQuantity = quantity;
    existing.minimumStock = minimumStock;
    existing.maximumStock = maximumStock;
    existing.lastTriggeredAt = new Date();
    existing.occurrenceCount = (existing.occurrenceCount || 0) + 1;

    await existing.save({ session });

    return existing;
  }

  const [alert] = await InventoryAlert.create(
    [{
      companyId,
      locationId,
      productId: product._id,
      type,
      severity: getSeverity(type),
      title: details.title,
      message: details.message,
      currentQuantity: quantity,
      minimumStock,
      maximumStock,
      status: "active",
      lastTriggeredAt: new Date(),
      occurrenceCount: 1
    }],
    { session }
  );

  return alert;
}

async function resolveAlert({
  companyId,
  locationId,
  productId,
  type,
  session
}) {
  const alert = await InventoryAlert.findOne({
    companyId,
    locationId,
    productId,
    type,
    status: { $in: ["active", "acknowledged"] }
  }).session(session);

  if (!alert) return null;

  alert.status = "resolved";
  alert.resolvedAt = new Date();

  await alert.save({ session });

  return alert;
}

/**
 * Avalia o stock de um produto numa filial
 * e cria, atualiza ou resolve os alertas correspondentes.
 */
export async function evaluateProductStock({
  companyId,
  locationId,
  productId,
  session = null
}) {
  validateObjectId(companyId, "Empresa");
  validateObjectId(locationId, "Filial");
  validateObjectId(productId, "Produto");

  const product = await InventoryProduct.findOne({
    _id: productId,
    companyId,
    status: { $ne: "discontinued" }
  }).session(session);

  if (!product) {
    throw new InventoryAlertError("Produto não encontrado.");
  }

  const balance = await InventoryBalance.findOne({
    companyId,
    locationId,
    productId
  }).session(session);

  const quantity = balance?.quantity || 0;
  const minimumStock = product.minimumStock || 0;
  const maximumStock = product.maximumStock || 0;

  const conditions = [];

  if (quantity < 0) {
    conditions.push("negative_stock");
  } else if (quantity === 0) {
    conditions.push("out_of_stock");
  } else if (minimumStock > 0 && quantity <= minimumStock) {
    conditions.push("low_stock");
  }

  if (maximumStock > 0 && quantity > maximumStock) {
    conditions.push("overstock");
  }

  for (const type of ALERT_TYPES) {
    if (type === "stock_discrepancy") continue;

    if (conditions.includes(type)) {
      await upsertAlert({
        companyId,
        locationId,
        product,
        type,
        quantity,
        minimumStock,
        maximumStock,
        session
      });
    } else {
      await resolveAlert({
        companyId,
        locationId,
        productId,
        type,
        session
      });
    }
  }

  return {
    productId,
    locationId,
    quantity,
    minimumStock,
    maximumStock,
    alerts: conditions
  };
}

/**
 * Avalia todos os produtos ativos de uma filial.
 */
export async function evaluateLocationStock({
  companyId,
  locationId
}) {
  validateObjectId(companyId, "Empresa");
  validateObjectId(locationId, "Filial");

  const products = await InventoryProduct.find({
    companyId,
    status: "active",
    trackStock: true,
    locationIds: locationId
  }).select("_id");

  const results = [];

  for (const product of products) {
    const result = await evaluateProductStock({
      companyId,
      locationId,
      productId: product._id
    });

    results.push(result);
  }

  return {
    locationId,
    evaluatedProducts: results.length,
    results
  };
}

/**
 * Reconhece um alerta sem o resolver.
 */
export async function acknowledgeInventoryAlert({
  companyId,
  alertId,
  userId
}) {
  validateObjectId(companyId, "Empresa");
  validateObjectId(alertId, "Alerta");
  validateObjectId(userId, "Utilizador");

  const alert = await InventoryAlert.findOne({
    _id: alertId,
    companyId,
    status: "active"
  });

  if (!alert) {
    throw new InventoryAlertError(
      "Alerta não encontrado ou já reconhecido."
    , 404);
  }

  alert.status = "acknowledged";
  alert.acknowledgedBy = userId;
  alert.acknowledgedAt = new Date();

  await alert.save();

  await writeAuditLog({
    companyId,
    actorId: userId,
    module: "inventory",
    action: "updated",
    entityType: "InventoryAlert",
    entityId: alert._id,
    locationId: alert.locationId,
    description: "Alerta de stock reconhecido."
  });

  return alert;
}

/**
 * Resolve manualmente um alerta.
 */
export async function resolveInventoryAlert({
  companyId,
  alertId,
  userId
}) {
  validateObjectId(companyId, "Empresa");
  validateObjectId(alertId, "Alerta");
  validateObjectId(userId, "Utilizador");

  const alert = await InventoryAlert.findOne({
    _id: alertId,
    companyId,
    status: { $in: ["active", "acknowledged"] }
  });

  if (!alert) {
    throw new InventoryAlertError(
      "Alerta não encontrado ou já resolvido.",
      404
    );
  }

  alert.status = "resolved";
  alert.resolvedBy = userId;
  alert.resolvedAt = new Date();

  await alert.save();

  await writeAuditLog({
    companyId,
    actorId: userId,
    module: "inventory",
    action: "updated",
    entityType: "InventoryAlert",
    entityId: alert._id,
    locationId: alert.locationId,
    description: "Alerta de stock resolvido manualmente."
  });

  return alert;
}

/**
 * Lista alertas com filtros e paginação.
 */
export async function listInventoryAlerts({
  companyId,
  locationId,
  status,
  severity,
  type,
  page = 1,
  limit = 20
}) {
  validateObjectId(companyId, "Empresa");

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));

  const filter = { companyId };

  if (locationId) {
    validateObjectId(locationId, "Filial");
    filter.locationId = locationId;
  }

  if (status) {
    if (!["active", "acknowledged", "resolved"].includes(status)) {
      throw new InventoryAlertError("Estado de alerta inválido.");
    }

    filter.status = status;
  }

  if (severity) {
    if (!["info", "warning", "critical"].includes(severity)) {
      throw new InventoryAlertError("Severidade inválida.");
    }

    filter.severity = severity;
  }

  if (type) {
    if (!ALERT_TYPES.includes(type)) {
      throw new InventoryAlertError("Tipo de alerta inválido.");
    }

    filter.type = type;
  }

  const [alerts, total] = await Promise.all([
    InventoryAlert.find(filter)
      .populate("productId", "name sku barcode")
      .populate("locationId", "name code")
      .populate("acknowledgedBy", "name email")
      .populate("resolvedBy", "name email")
      .sort({ lastTriggeredAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),

    InventoryAlert.countDocuments(filter)
  ]);

  return {
    alerts,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
}

/**
 * Resumo dos alertas de uma empresa ou filial.
 */
export async function getInventoryAlertSummary({
  companyId,
  locationId
}) {
  validateObjectId(companyId, "Empresa");

  const match = { companyId };

  if (locationId) {
    validateObjectId(locationId, "Filial");
    match.locationId = locationId;
  }

  const summary = await InventoryAlert.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          status: "$status",
          severity: "$severity"
        },
        total: { $sum: 1 }
      }
    }
  ]);

  const result = {
    active: 0,
    acknowledged: 0,
    resolved: 0,
    critical: 0,
    warning: 0,
    info: 0
  };

  for (const item of summary) {
    result[item._id.status] += item.total;

    if (item._id.status !== "resolved") {
      result[item._id.severity] += item.total;
    }
  }

  return result;
}
