
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import Supplier from "../models/Supplier.js";

import BusinessExpense from "../models/BusinessExpense.js";
import BusinessIncome from "../models/BusinessIncome.js";
import SupplierPayment from "../models/SupplierPayment.js";

import { writeAuditLog } from "./auditService.js";

const MAX_AMOUNT = 1000000000000;

const EXPENSE_CATEGORIES = [
  "rent",
  "salaries",
  "utilities",
  "transport",
  "fuel",
  "maintenance",
  "marketing",
  "supplies",
  "taxes",
  "insurance",
  "communication",
  "other"
];

const INCOME_CATEGORIES = [
  "sales",
  "services",
  "booking",
  "rent",
  "investment",
  "other"
];

const PAYMENT_METHODS = [
  "cash",
  "bank_transfer",
  "multicaixa",
  "card",
  "other"
];

class FinanceError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "FinanceError";
    this.statusCode = statusCode;
  }
}

function fail(message, statusCode = 400) {
  throw new FinanceError(message, statusCode);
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

  const text = value.trim();

  if (required && !text) {
    fail(`${fieldName} é obrigatório.`);
  }

  if (text.length > maxLength) {
    fail(`${fieldName} ultrapassa o limite permitido.`);
  }

  return text;
}

function validateAmount(value, fieldName) {
  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > MAX_AMOUNT
  ) {
    fail(`${fieldName} deve ser superior a zero e possuir um valor válido.`);
  }

  return roundMoney(amount);
}

function roundMoney(value) {
  return Math.round(
    (Number(value) + Number.EPSILON) * 100
  ) / 100;
}

function validateDate(value, fieldName, fallback = null) {
  if (value === undefined || value === null || value === "") {
    return fallback || new Date();
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    fail(`${fieldName} inválida.`);
  }

  return date;
}

function generateNumber(prefix) {
  const date = new Date();

  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("");

  return `${prefix}-${datePart}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
}

function validatePaymentMethod(method) {
  if (!PAYMENT_METHODS.includes(method)) {
    fail("Método de pagamento inválido.");
  }

  return method;
}

function validateCategory(category, allowed, fieldName) {
  if (!allowed.includes(category)) {
    fail(`${fieldName} inválida.`);
  }

  return category;
}

async function validateFinanceContext({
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

  if (!company.enabledModules?.finance) {
    fail("O módulo financeiro não está ativo nesta empresa.", 403);
  }

  if (!location) {
    fail("Filial não encontrada ou inativa.", 404);
  }

  return {
    company,
    location,
    companyId: validCompanyId,
    actorId: validActorId,
    locationId: validLocationId
  };
}

async function validateSupplier({
  supplierId,
  companyId,
  session
}) {
  if (!supplierId) {
    return null;
  }

  const validSupplierId = validateId(
    supplierId,
    "Fornecedor"
  );

  const supplier = await Supplier.findOne({
    _id: validSupplierId,
    companyId,
    status: {
      $in: ["active", "inactive"]
    }
  }).session(session);

  if (!supplier) {
    fail("Fornecedor não encontrado nesta empresa.", 404);
  }

  return supplier;
}

function buildDateFilter(startDate, endDate, fieldName) {
  const filter = {};

  if (startDate || endDate) {
    filter[fieldName] = {};

    if (startDate) {
      filter[fieldName].$gte = validateDate(
        startDate,
        "Data inicial"
      );
    }

    if (endDate) {
      const end = validateDate(endDate, "Data final");

      if (startDate && end < filter[fieldName].$gte) {
        fail("A data final não pode ser anterior à data inicial.");
      }

      filter[fieldName].$lte = end;
    }
  }

  return filter;
}

function handleError(error, operation) {
  if (error instanceof FinanceError) {
    throw error;
  }

  if (error.code === 11000) {
    throw new FinanceError(
      "Já existe um registo com este número ou referência.",
      409
    );
  }

  console.error(`Erro financeiro (${operation}):`, error.message);

  throw new FinanceError(
    "Não foi possível concluir a operação financeira.",
    500
  );
}

/**
 * Regista uma nova despesa.
 *
 * A despesa começa sempre pendente.
 * Não representa ainda uma saída de dinheiro.
 */
export async function createExpense({
  companyId,
  actorId,
  locationId,
  expenseNumber = null,
  description,
  category,
  amount,
  paymentMethod = "cash",
  reference = "",
  expenseDate = new Date(),
  supplierId = null,
  notes = ""
}) {
  const validDescription = validateText(
    description,
    "Descrição",
    300,
    true
  );

  const validCategory = validateCategory(
    category,
    EXPENSE_CATEGORIES,
    "Categoria da despesa"
  );

  const validAmount = validateAmount(amount, "Valor da despesa");
  const validPaymentMethod = validatePaymentMethod(paymentMethod);

  const validReference = validateText(reference, "Referência", 150);
  const validNotes = validateText(notes, "Observações", 2000);
  const validExpenseDate = validateDate(expenseDate, "Data da despesa");

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const context = await validateFinanceContext({
        companyId,
        actorId,
        locationId,
        session
      });

      const supplier = await validateSupplier({
        supplierId,
        companyId: context.companyId,
        session
      });

      const number = expenseNumber
        ? validateText(
            expenseNumber,
            "Número da despesa",
            50,
            true
          ).toUpperCase()
        : generateNumber("EXP");

      const [expense] = await BusinessExpense.create(
        [
          {
            companyId: context.companyId,
            locationId: context.locationId,
            expenseNumber: number,
            description: validDescription,
            category: validCategory,
            amount: validAmount,
            currency: context.company.currency || "AOA",
            paymentMethod: validPaymentMethod,
            reference: validReference,
            expenseDate: validExpenseDate,
            supplierId: supplier?._id || null,
            status: "pending",
            createdBy: context.actorId,
            notes: validNotes
          }
        ],
        { session }
      );

      await writeAuditLog({
        companyId: context.companyId,
        actorId: context.actorId,
        module: "finance",
        action: "created",
        entityType: "BusinessExpense",
        entityId: expense._id,
        locationId: context.locationId,
        description: `Despesa ${expense.expenseNumber} registada.`,
        metadata: {
          amount: validAmount,
          currency: expense.currency,
          category: validCategory,
          status: expense.status
        },
        session
      });

      result = expense;
    });

    return {
      success: true,
      message: "Despesa registada e enviada para aprovação.",
      expense: result
    };
  } catch (error) {
    handleError(error, "createExpense");
  } finally {
    await session.endSession();
  }
}

/**
 * Aprova uma despesa pendente.
 * A aprovação não significa que já foi paga.
 */
export async function approveExpense({
  companyId,
  actorId,
  expenseId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validExpenseId = validateId(expenseId, "Despesa");

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const expense = await BusinessExpense.findOne({
        _id: validExpenseId,
        companyId: validCompanyId
      }).session(session);

      if (!expense) {
        fail("Despesa não encontrada.", 404);
      }

      if (expense.status !== "pending") {
        fail("Só podes aprovar despesas pendentes.", 409);
      }

      expense.status = "approved";
      expense.approvedBy = validActorId;
      expense.approvedAt = new Date();

      await expense.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "finance",
        action: "approved",
        entityType: "BusinessExpense",
        entityId: expense._id,
        locationId: expense.locationId,
        description: `Despesa ${expense.expenseNumber} aprovada.`,
        metadata: {
          amount: expense.amount,
          category: expense.category
        },
        session
      });

      result = expense;
    });

    return {
      success: true,
      message: "Despesa aprovada.",
      expense: result
    };
  } catch (error) {
    handleError(error, "approveExpense");
  } finally {
    await session.endSession();
  }
}

/**
 * Rejeita uma despesa pendente.
 */
export async function rejectExpense({
  companyId,
  actorId,
  expenseId,
  reason
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validExpenseId = validateId(expenseId, "Despesa");

  const validReason = validateText(
    reason,
    "Motivo da rejeição",
    500,
    true
  );

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const expense = await BusinessExpense.findOne({
        _id: validExpenseId,
        companyId: validCompanyId
      }).session(session);

      if (!expense) {
        fail("Despesa não encontrada.", 404);
      }

      if (expense.status !== "pending") {
        fail("Só podes rejeitar despesas pendentes.", 409);
      }

      expense.status = "rejected";
      expense.notes = [
        expense.notes,
        `Rejeitada: ${validReason}`
      ].filter(Boolean).join("\n");

      await expense.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "finance",
        action: "rejected",
        entityType: "BusinessExpense",
        entityId: expense._id,
        locationId: expense.locationId,
        description: `Despesa ${expense.expenseNumber} rejeitada.`,
        metadata: {
          reason: validReason,
          amount: expense.amount
        },
        session
      });

      result = expense;
    });

    return {
      success: true,
      message: "Despesa rejeitada.",
      expense: result
    };
  } catch (error) {
    handleError(error, "rejectExpense");
  } finally {
    await session.endSession();
  }
}

/**
 * Regista o pagamento de uma despesa aprovada.
 */
export async function payExpense({
  companyId,
  actorId,
  expenseId,
  paymentMethod,
  reference = "",
  paidAt = new Date()
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validExpenseId = validateId(expenseId, "Despesa");

  const validPaymentMethod = validatePaymentMethod(paymentMethod);
  const validReference = validateText(reference, "Referência", 150);
  const validPaidAt = validateDate(paidAt, "Data de pagamento");

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const expense = await BusinessExpense.findOne({
        _id: validExpenseId,
        companyId: validCompanyId
      }).session(session);

      if (!expense) {
        fail("Despesa não encontrada.", 404);
      }

      if (expense.status !== "approved") {
        fail("Só podes pagar despesas aprovadas.", 409);
      }

      expense.status = "paid";
      expense.paidBy = validActorId;
      expense.paidAt = validPaidAt;
      expense.paymentMethod = validPaymentMethod;

      if (validReference) {
        expense.reference = validReference;
      }

      await expense.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "finance",
        action: "paid",
        entityType: "BusinessExpense",
        entityId: expense._id,
        locationId: expense.locationId,
        description: `Pagamento da despesa ${expense.expenseNumber} registado.`,
        metadata: {
          amount: expense.amount,
          currency: expense.currency,
          paymentMethod: validPaymentMethod,
          reference: validReference
        },
        session
      });

      result = expense;
    });

    return {
      success: true,
      message: "Pagamento da despesa registado.",
      expense: result
    };
  } catch (error) {
    handleError(error, "payExpense");
  } finally {
    await session.endSession();
  }
}

/**
 * Regista uma receita manual.
 *
 * As receitas manuais começam pendentes.
 * Receitas automáticas de vendas e marcações
 * devem ser integradas pelos respetivos serviços.
 */
export async function createIncome({
  companyId,
  actorId,
  locationId,
  incomeNumber = null,
  description,
  category,
  amount,
  paymentMethod = "cash",
  reference = "",
  incomeDate = new Date(),
  notes = ""
}) {
  const validDescription = validateText(
    description,
    "Descrição",
    300,
    true
  );

  const validCategory = validateCategory(
    category,
    INCOME_CATEGORIES,
    "Categoria da receita"
  );

  const validAmount = validateAmount(amount, "Valor da receita");
  const validPaymentMethod = validatePaymentMethod(paymentMethod);

  const validReference = validateText(reference, "Referência", 150);
  const validNotes = validateText(notes, "Observações", 2000);
  const validIncomeDate = validateDate(incomeDate, "Data da receita");

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const context = await validateFinanceContext({
        companyId,
        actorId,
        locationId,
        session
      });

      const number = incomeNumber
        ? validateText(
            incomeNumber,
            "Número da receita",
            50,
            true
          ).toUpperCase()
        : generateNumber("INC");

      const [income] = await BusinessIncome.create(
        [
          {
            companyId: context.companyId,
            locationId: context.locationId,
            incomeNumber: number,
            description: validDescription,
            category: validCategory,
            amount: validAmount,
            currency: context.company.currency || "AOA",
            paymentMethod: validPaymentMethod,
            reference: validReference,
            incomeDate: validIncomeDate,
            sourceType: "manual",
            sourceId: null,
            status: "pending",
            createdBy: context.actorId,
            notes: validNotes
          }
        ],
        { session }
      );

      await writeAuditLog({
        companyId: context.companyId,
        actorId: context.actorId,
        module: "finance",
        action: "created",
        entityType: "BusinessIncome",
        entityId: income._id,
        locationId: context.locationId,
        description: `Receita ${income.incomeNumber} registada.`,
        metadata: {
          amount: validAmount,
          currency: income.currency,
          category: validCategory,
          status: income.status
        },
        session
      });

      result = income;
    });

    return {
      success: true,
      message: "Receita registada e enviada para confirmação.",
      income: result
    };
  } catch (error) {
    handleError(error, "createIncome");
  } finally {
    await session.endSession();
  }
}

/**
 * Confirma uma receita pendente.
 */
export async function confirmIncome({
  companyId,
  actorId,
  incomeId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validIncomeId = validateId(incomeId, "Receita");

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const income = await BusinessIncome.findOne({
        _id: validIncomeId,
        companyId: validCompanyId
      }).session(session);

      if (!income) {
        fail("Receita não encontrada.", 404);
      }

      if (income.status !== "pending") {
        fail("Só podes confirmar receitas pendentes.", 409);
      }

      income.status = "confirmed";
      income.confirmedBy = validActorId;
      income.confirmedAt = new Date();

      await income.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "finance",
        action: "completed",
        entityType: "BusinessIncome",
        entityId: income._id,
        locationId: income.locationId,
        description: `Receita ${income.incomeNumber} confirmada.`,
        metadata: {
          amount: income.amount,
          currency: income.currency,
          category: income.category
        },
        session
      });

      result = income;
    });

    return {
      success: true,
      message: "Receita confirmada.",
      income: result
    };
  } catch (error) {
    handleError(error, "confirmIncome");
  } finally {
    await session.endSession();
  }
}

/**
 * Cancela uma receita ainda não confirmada.
 */
export async function cancelIncome({
  companyId,
  actorId,
  incomeId,
  reason
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validActorId = validateId(actorId, "Utilizador");
  const validIncomeId = validateId(incomeId, "Receita");

  const validReason = validateText(
    reason,
    "Motivo do cancelamento",
    500,
    true
  );

  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const income = await BusinessIncome.findOne({
        _id: validIncomeId,
        companyId: validCompanyId
      }).session(session);

      if (!income) {
        fail("Receita não encontrada.", 404);
      }

      if (income.status !== "pending") {
        fail(
          "Só podes cancelar receitas pendentes. Receitas confirmadas exigem um processo de reversão.",
          409
        );
      }

      income.status = "cancelled";
      income.notes = [
        income.notes,
        `Cancelada: ${validReason}`
      ].filter(Boolean).join("\n");

      await income.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "finance",
        action: "cancelled",
        entityType: "BusinessIncome",
        entityId: income._id,
        locationId: income.locationId,
        description: `Receita ${income.incomeNumber} cancelada.`,
        metadata: {
          reason: validReason,
          amount: income.amount
        },
        session
      });

      result = income;
    });

    return {
      success: true,
      message: "Receita cancelada.",
      income: result
    };
  } catch (error) {
    handleError(error, "cancelIncome");
  } finally {
    await session.endSession();
  }
}

/**
 * Consulta um resumo financeiro.
 *
 * Receitas: apenas confirmadas.
 * Despesas: apenas pagas.
 * Pagamentos a fornecedores: apresentados separadamente.
 *
 * Os pagamentos a fornecedores não são adicionados
 * às despesas para evitar dupla contabilização.
 */
export async function getFinanceSummary({
  companyId,
  locationId = null,
  startDate = null,
  endDate = null
}) {
  const validCompanyId = validateId(companyId, "Empresa");

  const baseFilter = {
    companyId: validCompanyId
  };

  if (locationId) {
    baseFilter.locationId = validateId(locationId, "Filial");
  }

  const incomeDates = buildDateFilter(
    startDate,
    endDate,
    "incomeDate"
  );

  const expenseDates = buildDateFilter(
    startDate,
    endDate,
    "expenseDate"
  );

  const paymentDates = buildDateFilter(
    startDate,
    endDate,
    "paymentDate"
  );

  const [incomeResult, expenseResult, supplierPaymentResult] =
    await Promise.all([
      BusinessIncome.aggregate([
        {
          $match: {
            ...baseFilter,
            ...incomeDates,
            status: "confirmed"
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            count: { $sum: 1 }
          }
        }
      ]),

      BusinessExpense.aggregate([
        {
          $match: {
            ...baseFilter,
            ...expenseDates,
            status: "paid"
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            count: { $sum: 1 }
          }
        }
      ]),

      SupplierPayment.aggregate([
        {
          $match: {
            ...baseFilter,
            ...paymentDates,
            status: "completed"
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            count: { $sum: 1 }
          }
        }
      ])
    ]);

  const totalIncome = roundMoney(incomeResult[0]?.total || 0);
  const totalExpenses = roundMoney(expenseResult[0]?.total || 0);
  const totalSupplierPayments = roundMoney(
    supplierPaymentResult[0]?.total || 0
  );

  return {
    success: true,
    summary: {
      currency: "AOA",
      totalIncome,
      totalExpenses,
      totalSupplierPayments,
      operatingBalance: roundMoney(totalIncome - totalExpenses),
      cashFlowAfterSupplierPayments: roundMoney(
        totalIncome - totalExpenses - totalSupplierPayments
      ),
      counts: {
        confirmedIncomes: incomeResult[0]?.count || 0,
        paidExpenses: expenseResult[0]?.count || 0,
        supplierPayments: supplierPaymentResult[0]?.count || 0
      }
    }
  };
}

/**
 * Lista receitas ou despesas com filtros e paginação.
 */
export async function listFinanceRecords({
  companyId,
  type,
  locationId = null,
  status = null,
  category = null,
  startDate = null,
  endDate = null,
  page = 1,
  limit = 20
}) {
  const validCompanyId = validateId(companyId, "Empresa");

  if (!["income", "expense"].includes(type)) {
    fail("Tipo de registo financeiro inválido.");
  }

  const validPage = Math.max(
    1,
    Number.parseInt(page, 10) || 1
  );

  const validLimit = Math.min(
    100,
    Math.max(1, Number.parseInt(limit, 10) || 20)
  );

  const Model = type === "income"
    ? BusinessIncome
    : BusinessExpense;

  const dateField = type === "income"
    ? "incomeDate"
    : "expenseDate";

  const allowedCategories = type === "income"
    ? INCOME_CATEGORIES
    : EXPENSE_CATEGORIES;

  const filter = {
    companyId: validCompanyId,
    ...buildDateFilter(startDate, endDate, dateField)
  };

  if (locationId) {
    filter.locationId = validateId(locationId, "Filial");
  }

  if (status) {
    const allowedStatuses = type === "income"
      ? ["pending", "confirmed", "cancelled"]
      : ["pending", "approved", "paid", "rejected", "cancelled"];

    if (!allowedStatuses.includes(status)) {
      fail("Estado financeiro inválido.");
    }

    filter.status = status;
  }

  if (category) {
    if (!allowedCategories.includes(category)) {
      fail("Categoria financeira inválida.");
    }

    filter.category = category;
  }

  const [records, total] = await Promise.all([
    Model.find(filter)
      .sort({ [dateField]: -1, createdAt: -1 })
      .skip((validPage - 1) * validLimit)
      .limit(validLimit)
      .populate("createdBy", "name email")
      .lean(),

    Model.countDocuments(filter)
  ]);

  return {
    success: true,
    type,
    records,
    pagination: {
      total,
      page: validPage,
      limit: validLimit,
      totalPages: Math.ceil(total / validLimit)
    }
  };
}

/**
 * Consulta uma despesa específica.
 */
export async function getExpense({
  companyId,
  expenseId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validExpenseId = validateId(expenseId, "Despesa");

  const expense = await BusinessExpense.findOne({
    _id: validExpenseId,
    companyId: validCompanyId
  })
    .populate("createdBy", "name email")
    .populate("approvedBy", "name email")
    .populate("paidBy", "name email")
    .populate("supplierId", "name")
    .lean();

  if (!expense) {
    fail("Despesa não encontrada.", 404);
  }

  return {
    success: true,
    expense
  };
}

/**
 * Consulta uma receita específica.
 */
export async function getIncome({
  companyId,
  incomeId
}) {
  const validCompanyId = validateId(companyId, "Empresa");
  const validIncomeId = validateId(incomeId, "Receita");

  const income = await BusinessIncome.findOne({
    _id: validIncomeId,
    companyId: validCompanyId
  })
    .populate("createdBy", "name email")
    .populate("confirmedBy", "name email")
    .lean();

  if (!income) {
    fail("Receita não encontrada.", 404);
  }

  return {
    success: true,
    income
  };
}

export {
  FinanceError
};
