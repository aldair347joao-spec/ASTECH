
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
import InventoryMovement from "../models/InventoryMovement.js";
import InventoryBalance from "../models/InventoryBalance.js";
import Purchase from "../models/Purchase.js";
import SupplierPayment from "../models/SupplierPayment.js";

import { writeAuditLog } from "./auditService.js";

const MAX_PAGE_SIZE = 5000;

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
    if (required) {
      fail(`${fieldName} é obrigatório.`);
    }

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

function validateDate(value, fieldName) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    fail(`${fieldName} inválida.`);
  }

  return date;
}

function validateIdArray(values, fieldName) {
  if (values === undefined || values === null) {
    return [];
  }

  if (!Array.isArray(values)) {
    fail(`${fieldName} deve ser uma lista.`);
  }

  const ids = values.map(value =>
    validateId(value, fieldName)
  );

  const unique = new Set(ids.map(String));

  if (unique.size !== ids.length) {
    fail(`${fieldName} contém identificadores repetidos.`);
  }

  return ids;
}

function validateStringArray(values, fieldName, maxLength = 120) {
  if (values === undefined || values === null) {
    return [];
  }

  if (!Array.isArray(values)) {
    fail(`${fieldName} deve ser uma lista.`);
  }

  return values.map(value =>
    validateText(value, fieldName, maxLength, true)
  );
}

function normalizeFilters(filters = {}) {
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
    fail("Filtros do relatório inválidos.");
  }

  const startDate = validateDate(
    filters.startDate,
    "Data inicial"
  );

  const endDate = validateDate(
    filters.endDate,
    "Data final"
  );

  if (startDate && endDate && startDate > endDate) {
    fail("A data final não pode ser anterior à data inicial.");
  }

  return {
    startDate,
    endDate,
    locationIds: validateIdArray(
      filters.locationIds,
      "Filial"
    ),
    productIds: validateIdArray(
      filters.productIds,
      "Produto"
    ),
    categories: validateStringArray(
      filters.categories,
      "Categoria"
    ),
    statuses: validateStringArray(
      filters.statuses,
      "Estado"
    ),
    supplierIds: validateIdArray(
      filters.supplierIds,
      "Fornecedor"
    )
  };
}

function normalizeColumns(columns) {
  const selected = columns?.length
    ? columns
    : DEFAULT_COLUMNS;

  if (!Array.isArray(selected)) {
    fail("Colunas do relatório inválidas.");
  }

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
  const result = {};

  if (filters.startDate || filters.endDate) {
    result[fieldName] = {};

    if (filters.startDate) {
      result[fieldName].$gte = filters.startDate;
    }

    if (filters.endDate) {
      result[fieldName].$lte = filters.endDate;
    }
  }

  return result;
}

function getPagination(page, limit) {
  const validPage = Math.max(
    1,
    Number.parseInt(page, 10) || 1
  );

  const validLimit = Math.min(
    100,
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

function getDateGroup(date, grouping) {
  if (!date) {
    return "Sem data";
  }

  const value = new Date(date);

  if (grouping === "day") {
    return value.toISOString().slice(0, 10);
  }

  if (grouping === "month") {
    return value.toISOString().slice(0, 7);
  }

  if (grouping === "week") {
    const day = value.getUTCDay() || 7;
    value.setUTCDate(value.getUTCDate() - day + 1);

    return `Semana de ${value.toISOString().slice(0, 10)}`;
  }

  if (grouping === "date") {
    return value.toISOString().slice(0, 10);
  }

  return "Total";
}

function getGroupValue(row, grouping) {
  switch (grouping) {
    case "date":
    case "day":
    case "week":
    case "month":
      return getDateGroup(row.date, grouping);

    case "location":
      return row.location || "Sem filial";

    case "product":
      return row.product || "Sem produto";

    case "category":
      return row.category || "Sem categoria";

    case "status":
      return row.status || "Sem estado";

    case "supplier":
      return row.supplier || "Sem fornecedor";

    default:
      return "Total";
  }
}

function groupRows(rows, grouping) {
  if (!grouping || grouping === "none") {
    return rows;
  }

  const groups = new Map();

  for (const row of rows) {
    const key = getGroupValue(row, grouping);

    if (!groups.has(key)) {
      groups.set(key, {
        group: key,
        records: 0,
        quantity: 0,
        totalCost: 0,
        totalAmount: 0
      });
    }

    const group = groups.get(key);

    group.records += 1;
    group.quantity += Number(row.quantity || 0);
    group.totalCost += Number(row.total_cost || 0);
    group.totalAmount += Number(row.total_amount || 0);
  }

  return [...groups.values()].map(group => ({
    ...group,
    quantity: roundMoney(group.quantity),
    totalCost: roundMoney(group.totalCost),
    totalAmount: roundMoney(group.totalAmount)
  }));
}

function sortRows(rows, sortBy, sortDirection) {
  const direction = getSortDirection(sortDirection);

  const fields = {
    date: "date",
    quantity: "quantity",
    amount: "total_amount",
    name: "product"
  };

  const field = fields[sortBy] || "date";

  return [...rows].sort((a, b) => {
    const first = a[field];
    const second = b[field];

    if (first === null || first === undefined) return 1;
    if (second === null || second === undefined) return -1;

    if (first instanceof Date || second instanceof Date) {
      return (
        (new Date(first).getTime() - new Date(second).getTime()) *
        direction
      );
    }

    if (typeof first === "number" && typeof second === "number") {
      return (first - second) * direction;
    }

    return String(first).localeCompare(String(second)) * direction;
  });
}

function selectColumns(rows, columns) {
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
        (total, row) => total + Number(row.quantity || 0),
        0
      )
    ),

    totalCost: roundMoney(
      rows.reduce(
        (total, row) => total + Number(row.total_cost || 0),
        0
      )
    ),

    totalAmount: roundMoney(
      rows.reduce(
        (total, row) => total + Number(row.total_amount || 0),
        0
      )
    )
  };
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
    company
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
          fail("Um ou mais filtros de filial não pertencem à empresa.", 403);
        }
      })
    );
  }

  if (filters.productIds.length) {
    const InventoryProduct = (
      await import("../models/InventoryProduct.js")
    ).default;

    checks.push(
      InventoryProduct.countDocuments({
        _id: { $in: filters.productIds },
        companyId
      }).then(count => {
        if (count !== filters.productIds.length) {
          fail("Um ou mais produtos não pertencem à empresa.", 403);
        }
      })
    );
  }

  if (filters.supplierIds.length) {
    const Supplier = (
      await import("../models/Supplier.js")
    ).default;

    checks.push(
      Supplier.countDocuments({
        _id: { $in: filters.supplierIds },
        companyId
      }).then(count => {
        if (count !== filters.supplierIds.length) {
          fail("Um ou mais fornecedores não pertencem à empresa.", 403);
        }
      })
    );
  }

  await Promise.all(checks);
}

function buildBaseFilter(companyId, filters) {
  const filter = {
    companyId
  };

  if (filters.locationIds.length) {
    filter.locationId = {
      $in: filters.locationIds
    };
  }

  if (filters.productIds.length) {
    filter.productId = {
      $in: filters.productIds
    };
  }

  if (filters.supplierIds.length) {
    filter.supplierId = {
      $in: filters.supplierIds
    };
  }

  return filter;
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
    reference: movement.reason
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
    quantity: item.quantityReceived || item.quantityOrdered || 0,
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
  const query = {
    ...buildBaseFilter(companyId, filters),
    ...getDateRange(filters, "createdAt")
  };

  const records = await InventoryMovement.find(query)
    .sort({ createdAt: -1 })
    .limit(MAX_PAGE_SIZE)
    .populate("productId", "name sku category sellingPrice")
    .populate("locationId", "name")
    .populate("supplierId", "name")
    .lean();

  return records.map(normalizeMovement);
}

async function generateStockReport(companyId, filters) {
  const query = {
    companyId
  };

  if (filters.locationIds.length) {
    query.locationId = { $in: filters.locationIds };
  }

  if (filters.productIds.length) {
    query.productId = { $in: filters.productIds };
  }

  const records = await InventoryBalance.find(query)
    .sort({ updatedAt: -1 })
    .limit(MAX_PAGE_SIZE)
    .populate("productId", "name sku barcode category sellingPrice")
    .populate("locationId", "name")
    .lean();

  return records
    .filter(balance => {
      const product = balance.productId || {};

      return !filters.categories.length ||
        filters.categories.includes(product.category);
    })
    .map(normalizeBalance);
}

async function generateIncomeReport(companyId, filters) {
  const query = {
    ...buildBaseFilter(companyId, filters),
    ...getDateRange(filters, "incomeDate"),
    ...buildStatusFilter(filters),
    ...buildCategoryFilter(filters)
  };

  const records = await BusinessIncome.find(query)
    .sort({ incomeDate: -1 })
    .limit(MAX_PAGE_SIZE)
    .populate("locationId", "name")
    .lean();

  return records.map(normalizeIncome);
}

async function generateExpenseReport(companyId, filters) {
  const query = {
    ...buildBaseFilter(companyId, filters),
    ...getDateRange(filters, "expenseDate"),
    ...buildStatusFilter(filters),
    ...buildCategoryFilter(filters)
  };

  const records = await BusinessExpense.find(query)
    .sort({ expenseDate: -1 })
    .limit(MAX_PAGE_SIZE)
    .populate("locationId", "name")
    .populate("supplierId", "name")
    .lean();

  return records.map(normalizeExpense);
}

async function generatePurchaseReport(companyId, filters) {
  const query = {
    ...buildBaseFilter(companyId, filters),
    ...getDateRange(filters, "orderDate"),
    ...buildStatusFilter(filters)
  };

  const records = await Purchase.find(query)
    .sort({ orderDate: -1 })
    .limit(MAX_PAGE_SIZE)
    .populate("locationId", "name")
    .populate("supplierId", "name")
    .populate("items.productId", "name sku category sellingPrice")
    .lean();

  return records.flatMap(purchase =>
    (purchase.items || []).map(item =>
      normalizePurchase(purchase, item)
    )
  );
}

async function generateFinancialSummary(companyId, filters) {
  const incomeQuery = {
    ...buildBaseFilter(companyId, filters),
    ...getDateRange(filters, "incomeDate"),
    status: "confirmed"
  };

  const expenseQuery = {
    ...buildBaseFilter(companyId, filters),
    ...getDateRange(filters, "expenseDate"),
    status: "paid"
  };

  const paymentQuery = {
    ...buildBaseFilter(companyId, filters),
    ...getDateRange(filters, "paymentDate"),
    status: "completed"
  };

  const [incomes, expenses, supplierPayments] = await Promise.all([
    BusinessIncome.find(incomeQuery).lean(),
    BusinessExpense.find(expenseQuery).lean(),
    SupplierPayment.find(paymentQuery).lean()
  ]);

  const totalIncome = roundMoney(
    incomes.reduce((sum, item) => sum + item.amount, 0)
  );

  const totalExpenses = roundMoney(
    expenses.reduce((sum, item) => sum + item.amount, 0)
  );

  const totalSupplierPayments = roundMoney(
    supplierPayments.reduce((sum, item) => sum + item.amount, 0)
  );

  return [
    {
      date: filters.endDate || new Date(),
      product: "Receitas confirmadas",
      product_code: "",
      category: "income",
      location: "",
      supplier: "",
      quantity: incomes.length,
      unit_cost: 0,
      total_cost: 0,
      selling_price: totalIncome,
      total_amount: totalIncome,
      payment_method: "",
      status: "confirmed",
      reference: "Receitas"
    },
    {
      date: filters.endDate || new Date(),
      product: "Despesas pagas",
      product_code: "",
      category: "expense",
      location: "",
      supplier: "",
      quantity: expenses.length,
      unit_cost: 0,
      total_cost: totalExpenses,
      selling_price: 0,
      total_amount: totalExpenses,
      payment_method: "",
      status: "paid",
      reference: "Despesas"
    },
    {
      date: filters.endDate || new Date(),
      product: "Pagamentos a fornecedores",
      product_code: "",
      category: "supplier_payment",
      location: "",
      supplier: "",
      quantity: supplierPayments.length,
      unit_cost: 0,
      total_cost: totalSupplierPayments,
      selling_price: 0,
      total_amount: totalSupplierPayments,
      payment_method: "",
      status: "completed",
      reference: "Pagamentos a fornecedores"
    },
    {
      date: filters.endDate || new Date(),
      product: "Saldo operacional",
      product_code: "",
      category: "balance",
      location: "",
      supplier: "",
      quantity: 0,
      unit_cost: 0,
      total_cost: totalExpenses,
      selling_price: totalIncome,
      total_amount: roundMoney(totalIncome - totalExpenses),
      payment_method: "",
      status: "calculated",
      reference: "Receitas menos despesas"
    },
    {
      date: filters.endDate || new Date(),
      product: "Fluxo após pagamentos a fornecedores",
      product_code: "",
      category: "cash_flow",
      location: "",
      supplier: "",
      quantity: 0,
      unit_cost: 0,
      total_cost: roundMoney(
        totalExpenses + totalSupplierPayments
      ),
      selling_price: totalIncome,
      total_amount: roundMoney(
        totalIncome - totalExpenses - totalSupplierPayments
      ),
      payment_method: "",
      status: "calculated",
      reference: "Indicador separado; não somar novamente às despesas"
    }
  ];
}

/**
 * Cria uma definição de relatório.
 * Os resultados não são armazenados no documento.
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

  validateEnum(reportType, REPORT_TYPES, "Tipo de relatório");
  validateEnum(groupBy, REPORT_GROUPINGS, "Agrupamento");
  validateEnum(sortBy, ["date", "quantity", "amount", "name"], "Ordenação");
  validateEnum(sortDirection, ["asc", "desc"], "Direção da ordenação");
  validateEnum(visibility, ["private", "company"], "Visibilidade");

  if (reportType === "sales") {
    fail(
      "O relatório de vendas será ativado quando o modelo de vendas da Store estiver disponível.",
      501
    );
  }

  const normalizedFilters = normalizeFilters(filters);
  const normalizedColumns = normalizeColumns(columns);

  try {
    const { companyId: scopedCompanyId } =
      await validateCompany(validCompanyId);

    await validateFiltersOwnership(
      scopedCompanyId,
      normalizedFilters
    );

    const sheet = await BusinessSheet.create({
      companyId: scopedCompanyId,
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
    });

    await writeAuditLog({
      companyId: scopedCompanyId,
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
      }
    });

    return {
      success: true,
      message: "Definição do relatório criada.",
      sheet
    };
  } catch (error) {
    if (error instanceof BusinessSheetError) {
      throw error;
    }

    if (error.code === 11000) {
      fail("Já existe um relatório com esta identificação.", 409);
    }

    console.error("Erro ao criar Business Sheet:", error.message);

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

  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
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
    await validateCompany(validCompanyId);

    const sheet = await BusinessSheet.findOne({
      _id: validSheetId,
      companyId: validCompanyId
    });

    if (!sheet) {
      fail("Relatório não encontrado.", 404);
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

    if (updates.filters !== undefined) {
      const normalized = normalizeFilters(updates.filters);

      await validateFiltersOwnership(
        validCompanyId,
        normalized
      );

      sheet.filters = normalized;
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

    await sheet.save();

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
      }
    });

    return {
      success: true,
      message: "Relatório atualizado.",
      sheet
    };
  } catch (error) {
    if (error instanceof BusinessSheetError) {
      throw error;
    }

    console.error("Erro ao atualizar Business Sheet:", error.message);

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
      .sort({ updatedAt: -1 })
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
      totalPages: Math.ceil(total / pagination.limit)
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
    fail("Relatório não encontrado ou sem permissão de acesso.", 404);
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

  const sheet = await BusinessSheet.findOne({
    _id: validSheetId,
    companyId: validCompanyId
  });

  if (!sheet) {
    fail("Relatório não encontrado.", 404);
  }

  if (!sheet.isActive) {
    fail("Este relatório já está desativado.", 409);
  }

  sheet.isActive = false;
  sheet.updatedBy = validActorId;

  await sheet.save();

  await writeAuditLog({
    companyId: validCompanyId,
    actorId: validActorId,
    module: "business_sheets",
    action: "deactivated",
    entityType: "BusinessSheet",
    entityId: sheet._id,
    description: `Relatório "${sheet.name}" desativado.`
  });

  return {
    success: true,
    message: "Relatório desativado."
  };
}

/**
 * Gera os dados atuais de um relatório.
 *
 * Não guarda resultados estáticos.
 * Cada execução consulta novamente os módulos.
 */
export async function generateBusinessSheet({
  companyId,
  actorId,
  sheetId,
  filters: overrideFilters = null,
  page = 1,
  limit = 100
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validSheetId = validateId(sheetId, "Relatório");

  const pagination = getPagination(page, limit);

  try {
    await validateCompany(validCompanyId);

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
      fail("Relatório não encontrado ou sem permissão de acesso.", 404);
    }

    if (sheet.reportType === "sales") {
      fail(
        "O relatório de vendas aguarda a implementação do modelo de vendas da Store.",
        501
      );
    }

    const filters = normalizeFilters({
      ...(sheet.filters || {}),
      ...(overrideFilters || {})
    });

    await validateFiltersOwnership(
      validCompanyId,
      filters
    );

    let rows = [];

    switch (sheet.reportType) {
      case "stock_position":
        rows = await generateStockReport(validCompanyId, filters);
        break;

      case "inventory_movements":
        rows = await generateMovementReport(validCompanyId, filters);
        break;

      case "purchases":
        rows = await generatePurchaseReport(validCompanyId, filters);
        break;

      case "expenses":
        rows = await generateExpenseReport(validCompanyId, filters);
        break;

      case "income":
        rows = await generateIncomeReport(validCompanyId, filters);
        break;

      case "financial_summary":
        rows = await generateFinancialSummary(validCompanyId, filters);
        break;

      default:
        fail("Tipo de relatório ainda não suportado.", 501);
    }

    const sortedRows = sortRows(
      rows,
      sheet.sortBy,
      sheet.sortDirection
    );

    const groupedRows = groupRows(
      sortedRows,
      sheet.groupBy
    );

    const summary = calculateSummary(sortedRows);

    const total = groupedRows.length;

    const paginatedRows = groupedRows.slice(
      pagination.skip,
      pagination.skip + pagination.limit
    );

    const selectedRows = selectColumns(
      paginatedRows,
      sheet.columns?.length
        ? sheet.columns
        : DEFAULT_COLUMNS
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
        totalRecords: rows.length,
        returnedRecords: selectedRows.length,
        groupBy: sheet.groupBy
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
        filters,
        columns: sheet.columns,
        groupBy: sheet.groupBy,
        sortBy: sheet.sortBy,
        sortDirection: sheet.sortDirection,
        summary,
        records: selectedRows,
        pagination: {
          total,
          page: pagination.page,
          limit: pagination.limit,
          totalPages: Math.ceil(total / pagination.limit)
        }
      }
    };
  } catch (error) {
    if (error instanceof BusinessSheetError) {
      throw error;
    }

    console.error("Erro ao gerar Business Sheet:", error.message);

    fail("Não foi possível gerar o relatório.", 500);
  }
}

export {
  BusinessSheetError
};
