
import mongoose from "mongoose";

import InventoryMovement from "../models/InventoryMovement.js";
import { MOVEMENT_TYPES } from "../models/InventoryMovement.js";

export class InventoryMovementQueryError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "InventoryMovementQueryError";
    this.statusCode = statusCode;
  }
}

function validateObjectId(value, fieldName) {
  if (!mongoose.isValidObjectId(value)) {
    throw new InventoryMovementQueryError(
      `${fieldName} inválido.`
    );
  }

  return new mongoose.Types.ObjectId(value);
}

function parseDate(value, fieldName, endOfDay = false) {
  if (!value) return null;

  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    throw new InventoryMovementQueryError(
      `${fieldName} deve estar no formato AAAA-MM-DD.`
    );
  }

  const date = new Date(
    `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`
  );

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new InventoryMovementQueryError(
      `${fieldName} inválida.`
    );
  }

  return date;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizePagination(page, limit) {
  const parsedPage = Number(page ?? 1);
  const parsedLimit = Number(limit ?? 20);

  if (
    !Number.isSafeInteger(parsedPage) ||
    parsedPage < 1 ||
    !Number.isSafeInteger(parsedLimit) ||
    parsedLimit < 1 ||
    parsedLimit > 100
  ) {
    throw new InventoryMovementQueryError(
      "Parâmetros de paginação inválidos."
    );
  }

  return {
    page: parsedPage,
    limit: parsedLimit,
    skip: (parsedPage - 1) * parsedLimit
  };
}

/**
 * Consulta o histórico de movimentos de stock
 * de uma empresa com filtros e paginação.
 *
 * O acesso à empresa e às filiais deve ser
 * validado previamente pelas rotas e middleware.
 */
export async function listInventoryMovements({
  companyId,
  locationId,
  productId,
  type,
  createdBy,
  startDate,
  endDate,
  operationId,
  search,
  page = 1,
  limit = 20,
  includeCosts = false
}) {
  const validCompanyId = validateObjectId(
    companyId,
    "Empresa"
  );

  const pagination = normalizePagination(
    page,
    limit
  );

  const filter = {
    companyId: validCompanyId
  };

  if (locationId) {
    filter.locationId = validateObjectId(
      locationId,
      "Filial"
    );
  }

  if (productId) {
    filter.productId = validateObjectId(
      productId,
      "Produto"
    );
  }

  if (createdBy) {
    filter.createdBy = validateObjectId(
      createdBy,
      "Utilizador"
    );
  }

  if (type) {
    if (!MOVEMENT_TYPES.includes(type)) {
      throw new InventoryMovementQueryError(
        "Tipo de movimento inválido."
      );
    }

    filter.type = type;
  }

  const from = parseDate(
    startDate,
    "Data inicial"
  );

  const to = parseDate(
    endDate,
    "Data final",
    true
  );

  if (from && to && from > to) {
    throw new InventoryMovementQueryError(
      "A data inicial não pode ser posterior à data final."
    );
  }

  if (from || to) {
    filter.createdAt = {};

    if (from) {
      filter.createdAt.$gte = from;
    }

    if (to) {
      filter.createdAt.$lte = to;
    }
  }

  if (operationId) {
    if (
      typeof operationId !== "string" ||
      operationId.trim().length > 120
    ) {
      throw new InventoryMovementQueryError(
        "Identificador da operação inválido."
      );
    }

    filter.operationId = operationId.trim();
  }

  if (search !== undefined && search !== null && search !== "") {
    if (
      typeof search !== "string" ||
      search.trim().length < 2 ||
      search.trim().length > 100
    ) {
      throw new InventoryMovementQueryError(
        "A pesquisa deve conter entre 2 e 100 caracteres."
      );
    }

    const expression = new RegExp(
      escapeRegex(search.trim()),
      "i"
    );

    filter.$or = [
      { reason: expression },
      { notes: expression },
      { operationId: expression }
    ];
  }

  const projection = includeCosts
    ? undefined
    : {
        unitCost: 0,
        totalCost: 0
      };

  const [movements, total] = await Promise.all([
    InventoryMovement.find(
      filter,
      projection
    )
      .populate("productId", "name sku barcode unit")
      .populate("locationId", "name code")
      .populate("destinationLocationId", "name code")
      .populate("supplierId", "name")
      .populate("createdBy", "name email")
      .sort({
        createdAt: -1,
        _id: -1
      })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),

    InventoryMovement.countDocuments(filter)
  ]);

  return {
    movements,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(
        total / pagination.limit
      )
    },
    filters: {
      locationId: locationId || null,
      productId: productId || null,
      type: type || null,
      createdBy: createdBy || null,
      startDate: startDate || null,
      endDate: endDate || null,
      operationId: operationId || null,
      search: search || null
    }
  };
}
