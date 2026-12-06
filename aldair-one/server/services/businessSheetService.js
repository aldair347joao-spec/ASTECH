
import mongoose from "mongoose";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import BusinessSheet, {
  REPORT_TYPES,
  REPORT_GROUPINGS,
  REPORT_COLUMNS
} from "../models/BusinessSheet.js";

import BusinessIncome from "../models/BusinessIncome.js";
import BusinessExpense from "../models/BusinessExpense.js";
import InventoryProduct from "../models/InventoryProduct.js";
import InventoryMovement from "../models/InventoryMovement.js";
import InventoryBalance from "../models/InventoryBalance.js";
import Purchase from "../models/Purchase.js";
import Supplier from "../models/Supplier.js";
import SupplierPayment from "../models/SupplierPayment.js";

import { writeAuditLog } from "./auditService.js";

const DEFAULT_TIMEZONE = "Africa/Luanda";
const MAX_REPORT_ROWS = 20000;
const MAX_PAGE_SIZE = 100;

const DEFAULT_COLUMNS = [
  "date",
  "product",
  "product_code",
  "category",
  "location",
  "supplier",
  "quantity",
  "unit_cost",
  "total_cost",
  "selling_price",
  "total_amount",
  "payment_method",
  "status",
  "reference"
];

class BusinessSheetError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "BusinessSheetError";
    this.statusCode = statusCode;
  }
}

function fail(message, statusCode = 400) {
  throw new BusinessSheetError(message, statusCode);
}

function validateId(value, fieldName) {
  if (!mongoose.isValidObjectId(value)) {
    fail(`${fieldName} inválido.`);
  }

  return new mongoose.Types.ObjectId(value);
}

function validateText(value, fieldName, maxLength, required = false) {
  if (value === undefined || value === null) {
    if (required) fail(`${fieldName} é obrigatório.`);
    return "";
  }

  if (typeof value !== "string") {
    fail(`${fieldName} inválido.`);
  }

  const result = value.trim();

  if (required && !result) {
    fail(`${fieldName} é obrigatório.`);
  }

  if (result.length > maxLength) {
    fail(`${fieldName} ultrapassa o limite permitido.`);
  }

  return result;
}

function validateEnum(value, allowed, fieldName) {
  if (!allowed.includes(value)) {
    fail(`${fieldName} inválido.`);
  }

  return value;
}

function validateTimezone(timezone) {
  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone
    });

    return timezone;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/*
 * Obtém o deslocamento de um fuso horário em milissegundos.
 */
function getTimezoneOffset(date, timezone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);

  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }

  const representedAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  return representedAsUtc -
  Math.floor(date.getTime() / 1000) * 1000;
}

/*
 * Converte uma data/hora local para UTC.
 * Exemplo: 2026-12-06 em Africa/Luanda começa
 * às 00:00 locais, e não às 00:00 UTC.
 */
function localDateTimeToUtc(
  year,
  month,
  day,
  hour,
  minute,
  second,
  millisecond,
  timezone
) {
  const localTimestamp = Date.UTC(
    year,
    month - 1,
    day,
    hour,
    minute,
    second,
    millisecond
  );

  let timestamp = localTimestamp;

  for (let i = 0; i < 3; i += 1) {
    const offset = getTimezoneOffset(
      new Date(timestamp),
      timezone
    );

    timestamp = localTimestamp - offset;
  }

  return new Date(timestamp);
}

function validateDate(value, fieldName, endOfDay = false, timezone = DEFAULT_TIMEZONE) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  /*
   * Datas já guardadas no MongoDB são instantes UTC.
   * Não devem ser convertidas novamente.
   */
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) {
      fail(`${fieldName} inválida.`);
    }

    return new Date(value.getTime());
  }

  if (typeof value === "string") {
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    if (dateOnly) {
      const year = Number(dateOnly[1]);
      const month = Number(dateOnly[2]);
      const day = Number(dateOnly[3]);

      const calendarDate = new Date(
        Date.UTC(year, month - 1, day)
      );

      if (
        calendarDate.getUTCFullYear() !== year ||
        calendarDate.getUTCMonth() + 1 !== month ||
        calendarDate.getUTCDate() !== day
      ) {
        fail(`${fieldName} inválida.`);
      }

      return localDateTimeToUtc(
        year,
        month,
        day,
        endOfDay ? 23 : 0,
        endOfDay ? 59 : 0,
        endOfDay ? 59 : 0,
        endOfDay ? 999 : 0,
        timezone
      );
    }
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    fail(`${fieldName} inválida.`);
  }

  return date;
}

function validateIdArray(values, fieldName) {
  if (values === undefined || values === null) return [];

  if (!Array.isArray(values)) {
    fail(`${fieldName} deve ser uma lista.`);
  }

  const ids = values.map(value =>
    validateId(value, fieldName)
  );

  if (new Set(ids.map(String)).size !== ids.length) {
    fail(`${fieldName} contém identificadores repetidos.`);
  }

  return ids;
}

function validateStringArray(values, fieldName, maxLength = 120) {
  if (values === undefined || values === null) return [];

  if (!Array.isArray(values)) {
    fail(`${fieldName} deve ser uma lista.`);
  }

  const normalized = values.map(value =>
    validateText(value, fieldName, maxLength, true)
  );

  if (new Set(normalized).size !== normalized.length) {
    fail(`${fieldName} contém valores repetidos.`);
  }

  return normalized;
}

function normalizeFilters(filters = {}, timezone = DEFAULT_TIMEZONE) {
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
    fail("Filtros do relatório inválidos.");
  }

  const startDate = validateDate(
    filters.startDate,
    "Data inicial",
    false,
    timezone
  );

  const endDate = validateDate(
    filters.endDate,
    "Data final",
    true,
    timezone
  );

  if (startDate && endDate && startDate > endDate) {
    fail("A data final não pode ser anterior à data inicial.");
  }

  return {
    startDate,
    endDate,
    locationIds: validateIdArray(filters.locationIds, "Filial"),
    productIds: validateIdArray(filters.productIds, "Produto"),
    categories: validateStringArray(filters.categories, "Categoria"),
    statuses: validateStringArray(filters.statuses, "Estado"),
    supplierIds: validateIdArray(filters.supplierIds, "Fornecedor")
  };
}

function normalizeColumns(columns) {
  if (columns !== undefined && !Array.isArray(columns)) {
    fail("Colunas do relatório inválidas.");
  }

  const selected = columns?.length ? columns : DEFAULT_COLUMNS;

  const normalized = selected.map(column =>
    validateEnum(column, REPORT_COLUMNS, "Coluna")
  );

  if (new Set(normalized).size !== normalized.length) {
    fail("Não podes repetir colunas no relatório.");
  }

  return normalized;
}

function roundMoney(value) {
  return Math.round(
    (Number(value || 0) + Number.EPSILON) * 100
  ) / 100;
}

function getDateRange(filters, fieldName) {
  if (!filters.startDate && !filters.endDate) {
    return {};
  }

  const range = {};

  if (filters.startDate) {
    range.$gte = filters.startDate;
  }

  if (filters.endDate) {
    range.$lte = filters.endDate;
  }

  return {
    [fieldName]: range
  };
}

function getPagination(page, limit) {
  const validPage = Math.max(
    1,
    Number.parseInt(page, 10) || 1
  );

  const validLimit = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Number.parseInt(limit, 10) || 20)
  );

  return {
    page: validPage,
    limit: validLimit,
    skip: (validPage - 1) * validLimit
  };
}

function getSortDirection(direction) {
  return direction === "asc" ? 1 : -1;
}

async function validateCompany(companyId) {
  const validCompanyId = validateId(companyId, "Empresa");

  const company = await Company.findOne({
    _id: validCompanyId,
    status: "active"
  }).lean();

  if (!company) {
    fail("Empresa não encontrada ou inativa.", 404);
  }

  if (!company.enabledModules?.business_sheets) {
    fail("O módulo Business Sheets não está ativo.", 403);
  }

  return {
    companyId: validCompanyId,
    company,
    timezone: validateTimezone(
      company.timezone || DEFAULT_TIMEZONE
    )
  };
}

async function validateFiltersOwnership(companyId, filters) {
  const checks = [];

  if (filters.locationIds.length) {
    checks.push(
      CompanyLocation.countDocuments({
        _id: { $in: filters.locationIds },
        companyId,
        isActive: true
      }).then(count => {
        if (count !== filters.locationIds.length) {
          fail(
            "Um ou mais filtros de filial não pertencem à empresa.",
            403
          );
        }
      })
    );
  }

  if (filters.productIds.length) {
    checks.push(
      InventoryProduct.countDocuments({
        _id: { $in: filters.productIds },
        companyId
      }).then(count => {
        if (count !== filters.productIds.length) {
          fail(
            "Um ou mais produtos não pertencem à empresa.",
            403
          );
        }
      })
    );
  }

  if (filters.supplierIds.length) {
    checks.push(
      Supplier.countDocuments({
        _id: { $in: filters.supplierIds },
        companyId
      }).then(count => {
        if (count !== filters.supplierIds.length) {
          fail(
            "Um ou mais fornecedores não pertencem à empresa.",
            403
          );
        }
      })
    );
  }

  await Promise.all(checks);
}

/*
 * null = acesso global.
 * array = acesso limitado às filiais indicadas.
 *
 * A rota deve obter esta informação das permissões do utilizador.
 * Nunca aceitar allowedLocationIds diretamente do body.
 */
function applyLocationScope(filters, allowedLocationIds) {
  if (allowedLocationIds === undefined) {
    fail("O âmbito de acesso às filiais não foi definido.", 500);
  }

  if (allowedLocationIds === null) {
    return filters;
  }

  if (!Array.isArray(allowedLocationIds)) {
    fail("Permissões de filial inválidas.", 403);
  }

  const allowed = new Set(
    allowedLocationIds.map(id =>
      String(validateId(id, "Filial"))
    )
  );

  if (allowed.size === 0) {
    fail("Não tens acesso a nenhuma filial desta empresa.", 403);
  }

  const requested = filters.locationIds.map(String);

  if (requested.some(id => !allowed.has(id))) {
    fail(
      "Não tens autorização para consultar uma ou mais filiais.",
      403
    );
  }

  return {
    ...filters,
    locationIds: requested.length
      ? filters.locationIds
      : [...allowed].map(id =>
          new mongoose.Types.ObjectId(id)
        )
  };
}

function buildLocationFilter(filters) {
  return filters.locationIds.length
    ? { locationId: { $in: filters.locationIds } }
    : {};
}

function buildStatusFilter(filters) {
  return filters.statuses.length
    ? { status: { $in: filters.statuses } }
    : {};
}

function buildCategoryFilter(filters) {
  return filters.categories.length
    ? { category: { $in: filters.categories } }
    : {};
}

async function getFilteredProductIds(companyId, filters) {
  if (!filters.categories.length) {
    return filters.productIds;
  }

  const query = {
    companyId,
    category: { $in: filters.categories }
  };

  if (filters.productIds.length) {
    query._id = { $in: filters.productIds };
  }

  return InventoryProduct.distinct("_id", query);
}

function buildMovementFilter(companyId, filters, productIds = []) {
  return {
    companyId,
    ...buildLocationFilter(filters),

    ...(filters.productIds.length || filters.categories.length
      ? { productId: { $in: productIds } }
      : {}),

    ...(filters.supplierIds.length
      ? { supplierId: { $in: filters.supplierIds } }
      : {}),

    ...getDateRange(filters, "createdAt"),

    ...(filters.statuses.length
      ? { type: { $in: filters.statuses } }
      : {})
  };
}

function buildBalanceFilter(companyId, filters, productIds = []) {
  return {
    companyId,
    ...buildLocationFilter(filters),

    ...(filters.productIds.length || filters.categories.length
      ? { productId: { $in: productIds } }
      : {})
  };
}

function buildIncomeFilter(companyId, filters) {
  return {
    companyId,
    ...buildLocationFilter(filters),
    ...getDateRange(filters, "incomeDate"),
    ...buildStatusFilter(filters),
    ...buildCategoryFilter(filters)
  };
}

function buildExpenseFilter(companyId, filters) {
  return {
    companyId,
    ...buildLocationFilter(filters),

    ...(filters.supplierIds.length
      ? { supplierId: { $in: filters.supplierIds } }
      : {}),

    ...getDateRange(filters, "expenseDate"),
    ...buildStatusFilter(filters),
    ...buildCategoryFilter(filters)
  };
}

function buildPurchaseFilter(companyId, filters, productIds = []) {
  return {
    companyId,
    ...buildLocationFilter(filters),

    ...(filters.supplierIds.length
      ? { supplierId: { $in: filters.supplierIds } }
      : {}),

    ...(filters.productIds.length || filters.categories.length
      ? { "items.productId": { $in: productIds } }
      : {}),

    ...getDateRange(filters, "orderDate"),
    ...buildStatusFilter(filters)
  };
}

/*
 * Evita gerar relatórios parciais.
 * Se ultrapassar o limite, o utilizador deve aplicar filtros.
 */
async function ensureReportSize(Model, query, label) {
  const total = await Model.countDocuments(query);

  if (total > MAX_REPORT_ROWS) {
    fail(
      `Este relatório contém ${total} registos e ultrapassa o limite de ${MAX_REPORT_ROWS}. Aplica filtros de data, filial ou produto para gerar um relatório completo.`,
      413
    );
  }

  return total;
}

function normalizeMovement(movement) {
  const product = movement.productId || {};
  const location = movement.locationId || {};
  const supplier = movement.supplierId || {};

  return {
    date: movement.createdAt,
    product: product.name || "Produto não disponível",
    product_code: product.sku || "",
    category: product.category || "",
    location: location.name || "",
    supplier: supplier.name || "",
    quantity: movement.quantity,
    unit_cost: movement.unitCost,
    total_cost: movement.totalCost,
    selling_price: product.sellingPrice || 0,
    total_amount: movement.totalCost,
    payment_method: "",
    status: movement.type,
    reference: movement.reason || ""
  };
}

function normalizeIncome(income) {
  const location = income.locationId || {};

  return {
    date: income.incomeDate,
    product: income.description,
    product_code: income.incomeNumber,
    category: income.category,
    location: location.name || "",
    supplier: "",
    quantity: 1,
    unit_cost: 0,
    total_cost: 0,
    selling_price: income.amount,
    total_amount: income.amount,
    payment_method: income.paymentMethod,
    status: income.status,
    reference: income.reference || income.incomeNumber
  };
}

function normalizeExpense(expense) {
  const location = expense.locationId || {};
  const supplier = expense.supplierId || {};

  return {
    date: expense.expenseDate,
    product: expense.description,
    product_code: expense.expenseNumber,
    category: expense.category,
    location: location.name || "",
    supplier: supplier.name || "",
    quantity: 1,
    unit_cost: expense.amount,
    total_cost: expense.amount,
    selling_price: 0,
    total_amount: expense.amount,
    payment_method: expense.paymentMethod,
    status: expense.status,
    reference: expense.reference || expense.expenseNumber
  };
}

function normalizePurchase(purchase, item) {
  const location = purchase.locationId || {};
  const supplier = purchase.supplierId || {};
  const product = item.productId || {};

  return {
    date: purchase.orderDate,
    product: product.name || item.description || "",
    product_code: product.sku || "",
    category: product.category || "",
    location: location.name || "",
    supplier: supplier.name || "",
    quantity: Number(
      item.quantityReceived ?? item.quantityOrdered ?? 0
    ),
    unit_cost: item.unitCost || 0,
    total_cost: item.total || 0,
    selling_price: product.sellingPrice || 0,
    total_amount: item.total || 0,
    payment_method: purchase.paymentMethod,
    status: purchase.status,
    reference: purchase.purchaseNumber
  };
}

function normalizeBalance(balance) {
  const product = balance.productId || {};
  const location = balance.locationId || {};

  return {
    date: balance.lastCountedAt || balance.updatedAt,
    product: product.name || "",
    product_code: product.sku || "",
    category: product.category || "",
    location: location.name || "",
    supplier: "",
    quantity: balance.quantity,
    unit_cost: balance.averageCost,
    total_cost: roundMoney(
      balance.quantity * balance.averageCost
    ),
    selling_price: product.sellingPrice || 0,
    total_amount: roundMoney(
      balance.quantity * (product.sellingPrice || 0)
    ),
    payment_method: "",
    status: balance.quantity <= 0
      ? "out_of_stock"
      : "available",
    reference: product.barcode || product.sku || ""
  };
}

async function generateMovementReport(companyId, filters) {
  const productIds = await getFilteredProductIds(
    companyId,
    filters
  );

  if (
    (filters.productIds.length || filters.categories.length) &&
    productIds.length === 0
  ) {
    return {
      rows: [],
      total: 0,
      truncated: false
    };
  }

  const query = buildMovementFilter(
    companyId,
    filters,
    productIds
  );

  const total = await ensureReportSize(
    InventoryMovement,
    query,
    "Movimentos"
  );

  const records = await InventoryMovement.find(query)
    .sort({ createdAt: -1, _id: -1 })
    .populate("productId", "name sku category sellingPrice")
    .populate("locationId", "name")
    .populate("supplierId", "name")
    .lean();

  return {
    rows: records.map(normalizeMovement),
    total,
    truncated: false
  };
}

async function generateStockReport(companyId, filters) {
  const productIds = await getFilteredProductIds(
    companyId,
    filters
  );

  if (
    (filters.productIds.length || filters.categories.length) &&
    productIds.length === 0
  ) {
    return {
      rows: [],
      total: 0,
      truncated: false
    };
  }

  const query = buildBalanceFilter(
    companyId,
    filters,
    productIds
  );

  const total = await ensureReportSize(
    InventoryBalance,
    query,
    "Posição de stock"
  );

  const records = await InventoryBalance.find(query)
    .sort({ updatedAt: -1, _id: -1 })
    .populate(
      "productId",
      "name sku barcode category sellingPrice"
    )
    .populate("locationId", "name")
    .lean();

  return {
    rows: records.map(normalizeBalance),
    total,
    truncated: false
  };
}

async function generateIncomeReport(companyId, filters) {
  const query = buildIncomeFilter(companyId, filters);

  const total = await ensureReportSize(
    BusinessIncome,
    query,
    "Receitas"
  );

  const records = await BusinessIncome.find(query)
    .sort({ incomeDate: -1, _id: -1 })
    .populate("locationId", "name")
    .lean();

  return {
    rows: records.map(normalizeIncome),
    total,
    truncated: false
  };
}

async function generateExpenseReport(companyId, filters) {
  const query = buildExpenseFilter(companyId, filters);

  const total = await ensureReportSize(
    BusinessExpense,
    query,
    "Despesas"
  );

  const records = await BusinessExpense.find(query)
    .sort({ expenseDate: -1, _id: -1 })
    .populate("locationId", "name")
    .populate("supplierId", "name")
    .lean();

  return {
    rows: records.map(normalizeExpense),
    total,
    truncated: false
  };
}

async function generatePurchaseReport(companyId, filters) {
  const productIds = await getFilteredProductIds(
    companyId,
    filters
  );

  if (
    (filters.productIds.length || filters.categories.length) &&
    productIds.length === 0
  ) {
    return {
      rows: [],
      total: 0,
      truncated: false
    };
  }

  const query = buildPurchaseFilter(
    companyId,
    filters,
    productIds
  );

  const purchaseCount = await ensureReportSize(
    Purchase,
    query,
    "Compras"
  );

  const records = await Purchase.find(query)
    .sort({ orderDate: -1, _id: -1 })
    .populate("locationId", "name")
    .populate("supplierId", "name")
    .populate(
      "items.productId",
      "name sku category sellingPrice"
    )
    .lean();

  const rows = records.flatMap(purchase => {
    const items = (purchase.items || []).filter(item => {
      if (
        !filters.productIds.length &&
        !filters.categories.length
      ) {
        return true;
      }

      const productId = item.productId?._id || item.productId;

      return productIds.some(
        id => String(id) === String(productId)
      );
    });

    return items.map(item =>
      normalizePurchase(purchase, item)
    );
  });

  if (rows.length > MAX_REPORT_ROWS) {
    fail(
      `As compras selecionadas geraram mais de ${MAX_REPORT_ROWS} linhas de produtos. Aplica filtros adicionais.`,
      413
    );
  }

  return {
    rows,
    total: rows.length,
    purchaseCount,
    truncated: false
  };
}

async function aggregateFinancialModel(Model, match) {
  const result = await Model.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        total: { $sum: "$amount" },
        records: { $sum: 1 }
      }
    }
  ]);

  return {
    total: roundMoney(result[0]?.total || 0),
    records: result[0]?.records || 0
  };
}

async function generateFinancialSummary(companyId, filters) {
  const incomeQuery = {
    ...buildIncomeFilter(companyId, filters),
    status: "confirmed"
  };

  const expenseQuery = {
    ...buildExpenseFilter(companyId, filters),
    status: "paid"
  };

  const paymentQuery = {
    companyId,
    ...buildLocationFilter(filters),

    ...(filters.supplierIds.length
      ? { supplierId: { $in: filters.supplierIds } }
      : {}),

    ...getDateRange(filters, "paymentDate"),
    status: "completed"
  };

  const [income, expense, supplierPayments] = await Promise.all([
    aggregateFinancialModel(BusinessIncome, incomeQuery),
    aggregateFinancialModel(BusinessExpense, expenseQuery),
    aggregateFinancialModel(SupplierPayment, paymentQuery)
  ]);

  const operatingBalance = roundMoney(
    income.total - expense.total
  );

  const reportDate = filters.endDate || new Date();

  const rows = [
    {
      date: reportDate,
      product: "Receitas confirmadas",
      product_code: "",
      category: "income",
      location: "",
      supplier: "",
      quantity: income.records,
      unit_cost: 0,
      total_cost: 0,
      selling_price: income.total,
      total_amount: income.total,
      payment_method: "",
      status: "confirmed",
      reference: "Receitas"
    },
    {
      date: reportDate,
      product: "Despesas pagas",
      product_code: "",
      category: "expense",
      location: "",
      supplier: "",
      quantity: expense.records,
      unit_cost: 0,
      total_cost: expense.total,
      selling_price: 0,
      total_amount: expense.total,
      payment_method: "",
      status: "paid",
      reference: "Despesas"
    },
    {
      date: reportDate,
      product: "Pagamentos a fornecedores",
      product_code: "",
      category: "supplier_payment",
      location: "",
      supplier: "",
      quantity: supplierPayments.records,
      unit_cost: 0,
      total_cost: supplierPayments.total,
      selling_price: 0,
      total_amount: supplierPayments.total,
      payment_method: "",
      status: "completed",
      reference: "Pagamentos registados a fornecedores"
    },
    {
      date: reportDate,
      product: "Saldo operacional simplificado",
      product_code: "",
      category: "financial_balance",
      location: "",
      supplier: "",
      quantity: 0,
      unit_cost: 0,
      total_cost: expense.total,
      selling_price: income.total,
      total_amount: operatingBalance,
      payment_method: "",
      status: "calculated",
      reference: "Receitas confirmadas menos despesas pagas"
    }
  ];

  return {
    rows,
    total: rows.length,
    truncated: false,
    financialSummary: {
      totalIncome: income.total,
      incomeRecords: income.records,
      totalExpenses: expense.total,
      expenseRecords: expense.records,
      totalSupplierPayments: supplierPayments.total,
      supplierPaymentRecords: supplierPayments.records,
      operatingBalance
    }
  };
}

/*
 * Formata datas de agrupamento no fuso horário da empresa.
 */
function getLocalDateParts(value, timezone) {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const result = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      result[part.type] = part.value;
    }
  }

  return result;
}

function getGroupValue(row, grouping, timezone) {
  if (["date", "day", "week", "month"].includes(grouping)) {
    if (!row.date) return "Sem data";

    const parts = getLocalDateParts(row.date, timezone);

    if (!parts) return "Sem data";

    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);

    const dateKey = `${parts.year}-${parts.month}-${parts.day}`;

    if (grouping === "month") {
      return `${parts.year}-${parts.month}`;
    }

    if (grouping === "week") {
      const date = new Date(
        Date.UTC(year, month - 1, day)
      );

      const weekday = date.getUTCDay() || 7;

      date.setUTCDate(
        date.getUTCDate() - weekday + 1
      );

      return `Semana de ${date.toISOString().slice(0, 10)}`;
    }

    return dateKey;
  }

  const fields = {
    location: "location",
    product: "product",
    category: "category",
    status: "status",
    supplier: "supplier"
  };

  const field = fields[grouping];

  return field
    ? row[field] || `Sem ${grouping}`
    : "Total";
}

function groupRows(rows, grouping, timezone) {
  if (!grouping || grouping === "none") {
    return rows;
  }

  const groups = new Map();

  for (const row of rows) {
    const key = getGroupValue(
      row,
      grouping,
      timezone
    );

    if (!groups.has(key)) {
      groups.set(key, {
        group: key,
        records: 0,
        quantity: 0,
        total_cost: 0,
        total_amount: 0
      });
    }

    const group = groups.get(key);

    group.records += 1;
    group.quantity += Number(row.quantity || 0);
    group.total_cost += Number(row.total_cost || 0);
    group.total_amount += Number(row.total_amount || 0);
  }

  return [...groups.values()].map(group => ({
    ...group,
    quantity: roundMoney(group.quantity),
    total_cost: roundMoney(group.total_cost),
    total_amount: roundMoney(group.total_amount)
  }));
}

function sortRows(rows, sortBy, sortDirection, grouped = false) {
  const direction = getSortDirection(sortDirection);

  const groupedFields = {
    date: "group",
    quantity: "quantity",
    amount: "total_amount",
    name: "group"
  };

  const normalFields = {
    date: "date",
    quantity: "quantity",
    amount: "total_amount",
    name: "product"
  };

  const field = grouped
    ? groupedFields[sortBy] || "group"
    : normalFields[sortBy] || "date";

  return [...rows].sort((a, b) => {
    const first = a[field];
    const second = b[field];

    if (first === null || first === undefined) return 1;
    if (second === null || second === undefined) return -1;

    if (
      typeof first === "number" &&
      typeof second === "number"
    ) {
      return (first - second) * direction;
    }

    return String(first).localeCompare(
      String(second),
      "pt",
      { numeric: true, sensitivity: "base" }
    ) * direction;
  });
}

function selectColumns(rows, columns, grouped = false) {
  if (grouped) {
    return rows.map(row => ({
      group: row.group,
      records: row.records,
      quantity: row.quantity,
      total_cost: row.total_cost,
      total_amount: row.total_amount
    }));
  }

  return rows.map(row => {
    const selected = {};

    for (const column of columns) {
      if (Object.hasOwn(row, column)) {
        selected[column] = row[column];
      }
    }

    return selected;
  });
}

function calculateSummary(rows) {
  return {
    records: rows.length,

    totalQuantity: roundMoney(
      rows.reduce(
        (sum, row) => sum + Number(row.quantity || 0),
        0
      )
    ),

    totalCost: roundMoney(
      rows.reduce(
        (sum, row) => sum + Number(row.total_cost || 0),
        0
      )
    ),

    totalAmount: roundMoney(
      rows.reduce(
        (sum, row) => sum + Number(row.total_amount || 0),
        0
      )
    )
  };
}

async function runTransaction(callback) {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      result = await callback(session);
    });

    return result;
  } finally {
    await session.endSession();
  }
}

function validateReportOptions({
  reportType,
  groupBy,
  sortBy,
  sortDirection,
  visibility
}) {
  validateEnum(reportType, REPORT_TYPES, "Tipo de relatório");
  validateEnum(groupBy, REPORT_GROUPINGS, "Agrupamento");

  validateEnum(
    sortBy,
    ["date", "quantity", "amount", "name"],
    "Ordenação"
  );

  validateEnum(
    sortDirection,
    ["asc", "desc"],
    "Direção da ordenação"
  );

  validateEnum(
    visibility,
    ["private", "company"],
    "Visibilidade"
  );

  if (reportType === "sales") {
    fail(
      "O relatório de vendas será ativado quando o modelo de vendas da Store estiver disponível.",
      501
    );
  }

  if (
    reportType === "financial_summary" &&
    groupBy !== "none"
  ) {
    fail(
      "O resumo financeiro não permite agrupamento. Utiliza o relatório financeiro para consultar os indicadores separados."
    );
  }
}

/**
 * Cria uma definição de relatório.
 */
export async function createBusinessSheet({
  companyId,
  actorId,
  name,
  description = "",
  reportType,
  filters = {},
  columns = [],
  groupBy = "none",
  sortBy = "date",
  sortDirection = "desc",
  visibility = "private"
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");

  const validName = validateText(name, "Nome", 150, true);
  const validDescription = validateText(
    description,
    "Descrição",
    1000
  );

  validateReportOptions({
    reportType,
    groupBy,
    sortBy,
    sortDirection,
    visibility
  });

  try {
    const companyContext = await validateCompany(validCompanyId);

    const normalizedFilters = normalizeFilters(
      filters,
      companyContext.timezone
    );

    const normalizedColumns = normalizeColumns(columns);

    await validateFiltersOwnership(
      validCompanyId,
      normalizedFilters
    );

    return await runTransaction(async session => {
      const [sheet] = await BusinessSheet.create(
        [{
          companyId: validCompanyId,
          name: validName,
          description: validDescription,
          reportType,
          filters: normalizedFilters,
          columns: normalizedColumns,
          groupBy,
          sortBy,
          sortDirection,
          visibility,
          isActive: true,
          createdBy: validActorId
        }],
        { session }
      );

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "business_sheets",
        action: "created",
        entityType: "BusinessSheet",
        entityId: sheet._id,
        description: `Relatório "${sheet.name}" criado.`,
        metadata: {
          reportType,
          groupBy,
          visibility
        },
        session
      });

      return {
        success: true,
        message: "Definição do relatório criada.",
        sheet
      };
    });
  } catch (error) {
    if (error instanceof BusinessSheetError) throw error;

    if (error.code === 11000) {
      fail("Já existe um relatório com esta identificação.", 409);
    }

    console.error(
      "Erro ao criar Business Sheet:",
      error.message
    );

    fail("Não foi possível criar o relatório.", 500);
  }
}

/**
 * Atualiza uma definição de relatório.
 */
export async function updateBusinessSheet({
  companyId,
  actorId,
  sheetId,
  updates
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validSheetId = validateId(sheetId, "Relatório");

  if (
    !updates ||
    typeof updates !== "object" ||
    Array.isArray(updates)
  ) {
    fail("Dados de atualização inválidos.");
  }

  const allowedFields = [
    "name",
    "description",
    "filters",
    "columns",
    "groupBy",
    "sortBy",
    "sortDirection",
    "visibility",
    "isActive"
  ];

  const unknownFields = Object.keys(updates).filter(
    key => !allowedFields.includes(key)
  );

  if (unknownFields.length) {
    fail(`Campos não permitidos: ${unknownFields.join(", ")}`);
  }

  try {
    const companyContext = await validateCompany(validCompanyId);

    const normalizedUpdatedFilters =
      updates.filters !== undefined
        ? normalizeFilters(
            updates.filters,
            companyContext.timezone
          )
        : null;

    if (normalizedUpdatedFilters) {
      await validateFiltersOwnership(
        validCompanyId,
        normalizedUpdatedFilters
      );
    }

    return await runTransaction(async session => {
      const sheet = await BusinessSheet.findOne({
        _id: validSheetId,
        companyId: validCompanyId
      }).session(session);

      if (!sheet) {
        fail("Relatório não encontrado.", 404);
      }

      const nextGroupBy = updates.groupBy ?? sheet.groupBy;

      if (
        sheet.reportType === "financial_summary" &&
        nextGroupBy !== "none"
      ) {
        fail("O resumo financeiro não permite agrupamento.");
      }

      if (updates.name !== undefined) {
        sheet.name = validateText(
          updates.name,
          "Nome",
          150,
          true
        );
      }

      if (updates.description !== undefined) {
        sheet.description = validateText(
          updates.description,
          "Descrição",
          1000
        );
      }

      if (normalizedUpdatedFilters) {
        sheet.filters = normalizedUpdatedFilters;
      }

      if (updates.columns !== undefined) {
        sheet.columns = normalizeColumns(updates.columns);
      }

      if (updates.groupBy !== undefined) {
        sheet.groupBy = validateEnum(
          updates.groupBy,
          REPORT_GROUPINGS,
          "Agrupamento"
        );
      }

      if (updates.sortBy !== undefined) {
        sheet.sortBy = validateEnum(
          updates.sortBy,
          ["date", "quantity", "amount", "name"],
          "Ordenação"
        );
      }

      if (updates.sortDirection !== undefined) {
        sheet.sortDirection = validateEnum(
          updates.sortDirection,
          ["asc", "desc"],
          "Direção da ordenação"
        );
      }

      if (updates.visibility !== undefined) {
        sheet.visibility = validateEnum(
          updates.visibility,
          ["private", "company"],
          "Visibilidade"
        );
      }

      if (updates.isActive !== undefined) {
        if (typeof updates.isActive !== "boolean") {
          fail("Estado de ativação inválido.");
        }

        sheet.isActive = updates.isActive;
      }

      sheet.updatedBy = validActorId;

      await sheet.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "business_sheets",
        action: "updated",
        entityType: "BusinessSheet",
        entityId: sheet._id,
        description: `Relatório "${sheet.name}" atualizado.`,
        metadata: {
          changedFields: Object.keys(updates)
        },
        session
      });

      return {
        success: true,
        message: "Relatório atualizado.",
        sheet
      };
    });
  } catch (error) {
    if (error instanceof BusinessSheetError) throw error;

    console.error(
      "Erro ao atualizar Business Sheet:",
      error.message
    );

    fail("Não foi possível atualizar o relatório.", 500);
  }
}

/**
 * Lista definições de relatórios.
 */
export async function listBusinessSheets({
  companyId,
  actorId,
  page = 1,
  limit = 20,
  reportType = null,
  includeInactive = false
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");

  await validateCompany(validCompanyId);

  if (typeof includeInactive !== "boolean") {
    fail("Parâmetro includeInactive inválido.");
  }

  const pagination = getPagination(page, limit);

  const filter = {
    companyId: validCompanyId
  };

  if (!includeInactive) {
    filter.isActive = true;
  }

  if (reportType) {
    filter.reportType = validateEnum(
      reportType,
      REPORT_TYPES,
      "Tipo de relatório"
    );
  }

  filter.$or = [
    { visibility: "company" },
    { createdBy: validActorId }
  ];

  const [sheets, total] = await Promise.all([
    BusinessSheet.find(filter)
      .sort({ updatedAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .populate("createdBy", "name email")
      .populate("updatedBy", "name email")
      .lean(),

    BusinessSheet.countDocuments(filter)
  ]);

  return {
    success: true,
    sheets,
    pagination: {
      total,
      page: pagination.page,
      limit: pagination.limit,
      totalPages: Math.ceil(
        total / pagination.limit
      )
    }
  };
}

/**
 * Consulta uma definição de relatório.
 */
export async function getBusinessSheet({
  companyId,
  actorId,
  sheetId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validSheetId = validateId(sheetId, "Relatório");

  await validateCompany(validCompanyId);

  const sheet = await BusinessSheet.findOne({
    _id: validSheetId,
    companyId: validCompanyId,
    isActive: true,
    $or: [
      { visibility: "company" },
      { createdBy: validActorId }
    ]
  })
    .populate("createdBy", "name email")
    .populate("updatedBy", "name email")
    .lean();

  if (!sheet) {
    fail(
      "Relatório não encontrado ou sem permissão de acesso.",
      404
    );
  }

  return {
    success: true,
    sheet
  };
}

/**
 * Desativa uma definição sem apagar o histórico.
 */
export async function deactivateBusinessSheet({
  companyId,
  actorId,
  sheetId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validSheetId = validateId(sheetId, "Relatório");

  await validateCompany(validCompanyId);

  return runTransaction(async session => {
    const sheet = await BusinessSheet.findOne({
      _id: validSheetId,
      companyId: validCompanyId
    }).session(session);

    if (!sheet) {
      fail("Relatório não encontrado.", 404);
    }

    if (!sheet.isActive) {
      fail("Este relatório já está desativado.", 409);
    }

    sheet.isActive = false;
    sheet.updatedBy = validActorId;

    await sheet.save({ session });

    await writeAuditLog({
      companyId: validCompanyId,
      actorId: validActorId,
      module: "business_sheets",
      action: "deactivated",
      entityType: "BusinessSheet",
      entityId: sheet._id,
      description: `Relatório "${sheet.name}" desativado.`,
      session
    });

    return {
      success: true,
      message: "Relatório desativado."
    };
  });
}

/**
 * Gera os dados atuais de um relatório.
 *
 * allowedLocationIds:
 * null = acesso global.
 * array = filiais autorizadas.
 */
export async function generateBusinessSheet({
  companyId,
  actorId,
  sheetId,
  filters: overrideFilters = null,
  page = 1,
  limit = 100,
  allowedLocationIds
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validSheetId = validateId(sheetId, "Relatório");

  const pagination = getPagination(page, limit);

  try {
    const companyContext = await validateCompany(validCompanyId);

    const sheet = await BusinessSheet.findOne({
      _id: validSheetId,
      companyId: validCompanyId,
      isActive: true,
      $or: [
        { visibility: "company" },
        { createdBy: validActorId }
      ]
    }).lean();

    if (!sheet) {
      fail(
        "Relatório não encontrado ou sem permissão de acesso.",
        404
      );
    }

    if (sheet.reportType === "sales") {
      fail(
        "O relatório de vendas aguarda a implementação do modelo de vendas da Store.",
        501
      );
    }

    if (
      overrideFilters !== null &&
      (
        typeof overrideFilters !== "object" ||
        Array.isArray(overrideFilters)
      )
    ) {
      fail("Filtros adicionais inválidos.");
    }

    const mergedFilters = normalizeFilters(
      {
        ...(sheet.filters || {}),
        ...(overrideFilters || {})
      },
      companyContext.timezone
    );

    await validateFiltersOwnership(
      validCompanyId,
      mergedFilters
    );

    const filters = applyLocationScope(
      mergedFilters,
      allowedLocationIds
    );

    let result;

    switch (sheet.reportType) {
      case "stock_position":
        result = await generateStockReport(
          validCompanyId,
          filters
        );
        break;

      case "inventory_movements":
        result = await generateMovementReport(
          validCompanyId,
          filters
        );
        break;

      case "purchases":
        result = await generatePurchaseReport(
          validCompanyId,
          filters
        );
        break;

      case "expenses":
        result = await generateExpenseReport(
          validCompanyId,
          filters
        );
        break;

      case "income":
        result = await generateIncomeReport(
          validCompanyId,
          filters
        );
        break;

      case "financial_summary":
        result = await generateFinancialSummary(
          validCompanyId,
          filters
        );
        break;

      default:
        fail("Tipo de relatório ainda não suportado.", 501);
    }

    const rows = result.rows;

    const grouped = Boolean(
      sheet.groupBy && sheet.groupBy !== "none"
    );

    const summary = result.financialSummary
      ? result.financialSummary
      : calculateSummary(rows);

    /*
     * O agrupamento acontece depois de carregar todos
     * os registos aceites pelo limite de segurança.
     * Nunca agrupar apenas a página atual.
     */
    const outputRows = grouped
      ? groupRows(
          rows,
          sheet.groupBy,
          companyContext.timezone
        )
      : rows;

    const sortedRows = sortRows(
      outputRows,
      sheet.sortBy,
      sheet.sortDirection,
      grouped
    );

    /*
     * O total da paginação corresponde às linhas finais:
     * registos normais ou grupos, conforme a configuração.
     */
    const total = sortedRows.length;

    const paginatedRows = sortedRows.slice(
      pagination.skip,
      pagination.skip + pagination.limit
    );

    const selectedRows = selectColumns(
      paginatedRows,
      sheet.columns?.length
        ? sheet.columns
        : DEFAULT_COLUMNS,
      grouped
    );

    await writeAuditLog({
      companyId: validCompanyId,
      actorId: validActorId,
      module: "business_sheets",
      action: "other",
      entityType: "BusinessSheet",
      entityId: sheet._id,
      description: `Relatório "${sheet.name}" gerado.`,
      metadata: {
        reportType: sheet.reportType,
        totalRecords: total,
        processedRecords: rows.length,
        returnedRecords: selectedRows.length,
        groupBy: sheet.groupBy,
        truncated: false
      }
    });

    return {
      success: true,
      report: {
        id: sheet._id,
        name: sheet.name,
        description: sheet.description,
        reportType: sheet.reportType,
        generatedAt: new Date(),
        timezone: companyContext.timezone,
        filters,

        columns: grouped
          ? [
              "group",
              "records",
              "quantity",
              "total_cost",
              "total_amount"
            ]
          : (
              sheet.columns?.length
                ? sheet.columns
                : DEFAULT_COLUMNS
            ),

        groupBy: sheet.groupBy,
        sortBy: sheet.sortBy,
        sortDirection: sheet.sortDirection,
        summary,
        truncated: false,
        processedRecords: rows.length,
        records: selectedRows,

        pagination: {
          total,
          page: pagination.page,
          limit: pagination.limit,
          totalPages: Math.ceil(
            total / pagination.limit
          )
        }
      }
    };
  } catch (error) {
    if (error instanceof BusinessSheetError) {
      throw error;
    }

    console.error(
      "Erro ao gerar Business Sheet:",
      error.message
    );

    fail("Não foi possível gerar o relatório.", 500);
  }
}

export {
  BusinessSheetError
};
