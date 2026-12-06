
import mongoose from "mongoose";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import Supplier from "../models/Supplier.js";
import Purchase from "../models/Purchase.js";
import SupplierPayment from "../models/SupplierPayment.js";

import { writeAuditLog } from "./auditService.js";

export class SupplierError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "SupplierError";
    this.statusCode = statusCode;
  }
}

const EDITABLE_FIELDS = [
  "name",
  "legalName",
  "taxNumber",
  "email",
  "phone",
  "alternativePhone",
  "contactPerson",
  "address",
  "city",
  "province",
  "country",
  "category",
  "paymentTerms",
  "creditDays",
  "notes",
  "assignedLocationIds"
];

const PAYMENT_TERMS = [
  "cash",
  "credit",
  "bank_transfer",
  "other"
];

const SUPPLIER_STATUSES = [
  "active",
  "inactive",
  "blocked"
];

function objectId(value, field) {
  if (
    !value ||
    !mongoose.isObjectIdOrHexString(value)
  ) {
    throw new SupplierError(
      `${field} inválido.`
    );
  }

  return new mongoose.Types.ObjectId(
    String(value)
  );
}

function textValue(value, field, max, required = false) {
  if (typeof value !== "string") {
    throw new SupplierError(
      `${field} deve ser um texto.`
    );
  }

  const result = value.trim();

  if (required && !result) {
    throw new SupplierError(
      `${field} é obrigatório.`
    );
  }

  if (result.length > max) {
    throw new SupplierError(
      `${field} excede ${max} caracteres.`
    );
  }

  return result;
}

function positiveInteger(value, field) {
  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number < 0
  ) {
    throw new SupplierError(
      `${field} deve ser um inteiro não negativo.`
    );
  }

  return number;
}

function pageOptions(page = 1, limit = 20) {
  const validPage = positiveInteger(
    page,
    "Página"
  );

  const validLimit = positiveInteger(
    limit,
    "Limite"
  );

  if (validPage < 1) {
    throw new SupplierError(
      "A página deve ser maior que zero."
    );
  }

  if (validLimit < 1 || validLimit > 100) {
    throw new SupplierError(
      "O limite deve estar entre 1 e 100."
    );
  }

  return {
    page: validPage,
    limit: validLimit,
    skip: (validPage - 1) * validLimit
  };
}

async function ensureCompany(companyId, session = null) {
  const query = Company.findOne({
    _id: companyId,
    status: "active"
  });

  if (session) query.session(session);

  const company = await query;

  if (!company) {
    throw new SupplierError(
      "Empresa não encontrada ou inativa.",
      404
    );
  }

  return company;
}

async function ensureLocations(
  companyId,
  locationIds,
  session = null
) {
  if (!Array.isArray(locationIds)) {
    throw new SupplierError(
      "As filiais devem ser uma lista."
    );
  }

  const ids = locationIds.map(
    id => objectId(id, "Filial")
  );

  const uniqueIds = [
    ...new Set(ids.map(id => String(id)))
  ];

  if (uniqueIds.length !== ids.length) {
    throw new SupplierError(
      "Existem filiais repetidas."
    );
  }

  if (!ids.length) return ids;

  const query = CompanyLocation.countDocuments({
    _id: { $in: ids },
    companyId,
    isActive: true
  });

  if (session) query.session(session);

  const count = await query;

  if (count !== ids.length) {
    throw new SupplierError(
      "Uma ou mais filiais são inválidas ou inativas."
    );
  }

  return ids;
}

async function ensureSupplier(
  companyId,
  supplierId,
  session = null
) {
  const query = Supplier.findOne({
    _id: supplierId,
    companyId
  });

  if (session) query.session(session);

  const supplier = await query;

  if (!supplier) {
    throw new SupplierError(
      "Fornecedor não encontrado.",
      404
    );
  }

  return supplier;
}

function prepareData(data, partial = false) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new SupplierError(
      "Dados do fornecedor inválidos."
    );
  }

  const result = {};

  const stringFields = {
    name: 160,
    legalName: 180,
    taxNumber: 50,
    email: 150,
    phone: 30,
    alternativePhone: 30,
    contactPerson: 120,
    address: 300,
    city: 100,
    province: 100,
    country: 2,
    category: 100,
    notes: 2000
  };

  for (const field of EDITABLE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(
      data,
      field
    )) {
      continue;
    }

    const value = data[field];

    if (
      Object.prototype.hasOwnProperty.call(
        stringFields,
        field
      )
    ) {
      result[field] = textValue(
        value,
        field,
        stringFields[field],
        field === "name" || field === "phone"
      );
    } else if (field === "paymentTerms") {
      if (!PAYMENT_TERMS.includes(value)) {
        throw new SupplierError(
          "Condição de pagamento inválida."
        );
      }

      result[field] = value;
    } else if (field === "creditDays") {
      result[field] = positiveInteger(
        value,
        "Dias de crédito"
      );
    } else if (field === "assignedLocationIds") {
      result[field] = value;
    }
  }

  if (!partial) {
    if (!result.name || !result.phone) {
      throw new SupplierError(
        "Nome e telefone são obrigatórios."
      );
    }
  }

  if (result.email !== undefined && result.email) {
    const emailPattern =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(result.email)) {
      throw new SupplierError(
        "Email inválido."
      );
    }

    result.email = result.email.toLowerCase();
  }

  if (result.country !== undefined) {
    result.country = result.country.toUpperCase();

    if (
      result.country &&
      !/^[A-Z]{2}$/.test(result.country)
    ) {
      throw new SupplierError(
        "O país deve usar um código de duas letras."
      );
    }
  }

  if (!partial) {
    result.country ??= "AO";
    result.paymentTerms ??= "other";
    result.creditDays ??= 0;
    result.assignedLocationIds ??= [];
  }

  if (
    result.paymentTerms !== undefined &&
    result.paymentTerms !== "credit" &&
    result.creditDays === undefined &&
    !partial
  ) {
    result.creditDays = 0;
  }

  return result;
}

function handleMongoError(error) {
  if (error instanceof SupplierError) {
    return error;
  }

  if (error?.code === 11000) {
    return new SupplierError(
      "Já existe um fornecedor com este número fiscal nesta empresa.",
      409
    );
  }

  return error;
}

/**
 * Cria um fornecedor.
 * A empresa e o ator devem vir do contexto
 * autenticado da rota, nunca do body.
 */
export async function createSupplier({
  companyId,
  actorId,
  data
}) {
  const validCompanyId = objectId(
    companyId,
    "Empresa"
  );

  const validActorId = objectId(
    actorId,
    "Utilizador"
  );

  const prepared = prepareData(data);

  const session = await mongoose.startSession();

  try {
    let created;

    await session.withTransaction(async () => {
      await ensureCompany(
        validCompanyId,
        session
      );

      prepared.assignedLocationIds =
        await ensureLocations(
          validCompanyId,
          prepared.assignedLocationIds,
          session
        );

      const [supplier] = await Supplier.create(
        [{
          ...prepared,
          companyId: validCompanyId,
          createdBy: validActorId,
          status: "active"
        }],
        { session }
      );

      created = supplier;

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "suppliers",
        action: "created",
        entityType: "Supplier",
        entityId: supplier._id,
        description: "Fornecedor criado.",
        metadata: {
          supplierName: supplier.name,
          assignedLocationIds:
            supplier.assignedLocationIds
        },
        session
      });
    });

    return created;
  } catch (error) {
    throw handleMongoError(error);
  } finally {
    await session.endSession();
  }
}

/**
 * Atualiza apenas os campos permitidos.
 */
export async function updateSupplier({
  companyId,
  supplierId,
  actorId,
  data
}) {
  const validCompanyId = objectId(
    companyId,
    "Empresa"
  );

  const validSupplierId = objectId(
    supplierId,
    "Fornecedor"
  );

  const validActorId = objectId(
    actorId,
    "Utilizador"
  );

  const prepared = prepareData(data, true);

  if (!Object.keys(prepared).length) {
    throw new SupplierError(
      "Nenhum campo válido para atualizar."
    );
  }

  const session = await mongoose.startSession();

  try {
    let updated;

    await session.withTransaction(async () => {
      await ensureCompany(
        validCompanyId,
        session
      );

      const supplier = await ensureSupplier(
        validCompanyId,
        validSupplierId,
        session
      );

      if (
        prepared.assignedLocationIds !== undefined
      ) {
        prepared.assignedLocationIds =
          await ensureLocations(
            validCompanyId,
            prepared.assignedLocationIds,
            session
          );
      }

      const changes = {};

      for (const [field, value] of Object.entries(
        prepared
      )) {
        const previous = supplier[field];

        changes[field] = {
          before: previous,
          after: value
        };

        supplier.set(field, value);
      }

      if (
        supplier.paymentTerms !== "credit" &&
        supplier.creditDays !== 0
      ) {
        changes.creditDays = {
          before: supplier.creditDays,
          after: 0
        };

        supplier.creditDays = 0;
      }

      supplier.updatedBy = validActorId;

      await supplier.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "suppliers",
        action: "updated",
        entityType: "Supplier",
        entityId: supplier._id,
        description: "Fornecedor atualizado.",
        metadata: {
          changedFields: Object.keys(changes)
        },
        session
      });

      updated = supplier;
    });

    return updated;
  } catch (error) {
    throw handleMongoError(error);
  } finally {
    await session.endSession();
  }
}

/**
 * Ativa, desativa ou bloqueia fornecedor.
 * Não apaga o histórico de compras.
 */
export async function changeSupplierStatus({
  companyId,
  supplierId,
  actorId,
  status
}) {
  if (!SUPPLIER_STATUSES.includes(status)) {
    throw new SupplierError(
      "Estado do fornecedor inválido."
    );
  }

  const validCompanyId = objectId(
    companyId,
    "Empresa"
  );

  const validSupplierId = objectId(
    supplierId,
    "Fornecedor"
  );

  const validActorId = objectId(
    actorId,
    "Utilizador"
  );

  const session = await mongoose.startSession();

  try {
    let updated;

    await session.withTransaction(async () => {
      await ensureCompany(
        validCompanyId,
        session
      );

      const supplier = await ensureSupplier(
        validCompanyId,
        validSupplierId,
        session
      );

      const previousStatus = supplier.status;

      if (previousStatus === status) {
        updated = supplier;
        return;
      }

      supplier.status = status;
      supplier.updatedBy = validActorId;

      await supplier.save({ session });

      await writeAuditLog({
        companyId: validCompanyId,
        actorId: validActorId,
        module: "suppliers",
        action:
          status === "active"
            ? "activated"
            : status === "inactive"
              ? "deactivated"
              : "updated",
        entityType: "Supplier",
        entityId: supplier._id,
        description:
          `Estado do fornecedor alterado para ${status}.`,
        metadata: {
          previousStatus,
          newStatus: status
        },
        session
      });

      updated = supplier;
    });

    return updated;
  } catch (error) {
    throw handleMongoError(error);
  } finally {
    await session.endSession();
  }
}

/**
 * Consulta um fornecedor de uma empresa.
 */
export async function getSupplier({
  companyId,
  supplierId
}) {
  const validCompanyId = objectId(
    companyId,
    "Empresa"
  );

  const validSupplierId = objectId(
    supplierId,
    "Fornecedor"
  );

  await ensureCompany(validCompanyId);

  return ensureSupplier(
    validCompanyId,
    validSupplierId
  );
}

/**
 * Lista fornecedores com filtros e paginação.
 *
 * locationId filtra fornecedores atribuídos
 * explicitamente à filial indicada.
 */
export async function listSuppliers({
  companyId,
  status,
  locationId,
  search = "",
  page = 1,
  limit = 20
}) {
  const validCompanyId = objectId(
    companyId,
    "Empresa"
  );

  await ensureCompany(validCompanyId);

  const pagination = pageOptions(page, limit);

  const filter = {
    companyId: validCompanyId
  };

  if (status !== undefined && status !== "") {
    if (!SUPPLIER_STATUSES.includes(status)) {
      throw new SupplierError(
        "Filtro de estado inválido."
      );
    }

    filter.status = status;
  }

  if (locationId) {
    const validLocationId = objectId(
      locationId,
      "Filial"
    );

    const location = await CompanyLocation.findOne({
      _id: validLocationId,
      companyId: validCompanyId,
      isActive: true
    });

    if (!location) {
      throw new SupplierError(
        "Filial não encontrada.",
        404
      );
    }

    filter.assignedLocationIds = validLocationId;
  }

  if (search !== undefined && search !== "") {
    const value = textValue(
      search,
      "Pesquisa",
      100
    );

    const escaped = value.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );

    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { legalName: { $regex: escaped, $options: "i" } },
      { taxNumber: { $regex: escaped, $options: "i" } },
      { phone: { $regex: escaped, $options: "i" } }
    ];
  }

  const [suppliers, total] = await Promise.all([
    Supplier.find(filter)
      .sort({ name: 1, _id: 1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),

    Supplier.countDocuments(filter)
  ]);

  return {
    suppliers,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(
        total / pagination.limit
      )
    }
  };
}

/**
 * Histórico de compras do fornecedor.
 * Pode filtrar por filial e estado.
 */
export async function getSupplierPurchases({
  companyId,
  supplierId,
  locationId,
  status,
  page = 1,
  limit = 20
}) {
  const validCompanyId = objectId(
    companyId,
    "Empresa"
  );

  const validSupplierId = objectId(
    supplierId,
    "Fornecedor"
  );

  await ensureCompany(validCompanyId);

  await ensureSupplier(
    validCompanyId,
    validSupplierId
  );

  const pagination = pageOptions(page, limit);

  const filter = {
    companyId: validCompanyId,
    supplierId: validSupplierId
  };

  if (locationId) {
    filter.locationId = objectId(
      locationId,
      "Filial"
    );
  }

  if (status) {
    const statuses = [
      "draft",
      "ordered",
      "partially_received",
      "received",
      "cancelled"
    ];

    if (!statuses.includes(status)) {
      throw new SupplierError(
        "Estado da compra inválido."
      );
    }

    filter.status = status;
  }

  const [purchases, total] = await Promise.all([
    Purchase.find(filter)
      .sort({ orderDate: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),

    Purchase.countDocuments(filter)
  ]);

  return {
    purchases,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(
        total / pagination.limit
      )
    }
  };
}

/**
 * Histórico de pagamentos do fornecedor.
 */
export async function getSupplierPayments({
  companyId,
  supplierId,
  locationId,
  status,
  page = 1,
  limit = 20
}) {
  const validCompanyId = objectId(
    companyId,
    "Empresa"
  );

  const validSupplierId = objectId(
    supplierId,
    "Fornecedor"
  );

  await ensureCompany(validCompanyId);

  await ensureSupplier(
    validCompanyId,
    validSupplierId
  );

  const pagination = pageOptions(page, limit);

  const filter = {
    companyId: validCompanyId,
    supplierId: validSupplierId
  };

  if (locationId) {
    filter.locationId = objectId(
      locationId,
      "Filial"
    );
  }

  if (status) {
    const statuses = [
      "pending",
      "completed",
      "failed",
      "cancelled",
      "reversed"
    ];

    if (!statuses.includes(status)) {
      throw new SupplierError(
        "Estado do pagamento inválido."
      );
    }

    filter.status = status;
  }

  const [payments, total] = await Promise.all([
    SupplierPayment.find(filter)
      .sort({ paymentDate: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),

    SupplierPayment.countDocuments(filter)
  ]);

  return {
    payments,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(
        total / pagination.limit
      )
    }
  };
}

/**
 * Resumo financeiro do fornecedor.
 *
 * Os totais são históricos e abrangem todas
 * as filiais da empresa.
 *
 * Pagamentos sem compra associada aparecem
 * separadamente, para não serem confundidos
 * com valores abatidos às compras.
 */
export async function getSupplierSummary({
  companyId,
  supplierId
}) {
  const validCompanyId = objectId(
    companyId,
    "Empresa"
  );

  const validSupplierId = objectId(
    supplierId,
    "Fornecedor"
  );

  await ensureCompany(validCompanyId);

  const supplier = await ensureSupplier(
    validCompanyId,
    validSupplierId
  );

  const [purchaseTotals, paymentTotals] =
    await Promise.all([
      Purchase.aggregate([
        {
          $match: {
            companyId: validCompanyId,
            supplierId: validSupplierId,
            status: { $ne: "cancelled" }
          }
        },
        {
          $group: {
            _id: null,
            purchaseCount: { $sum: 1 },
            totalPurchased: { $sum: "$total" },
            totalPaidOnPurchases: {
              $sum: "$amountPaid"
            },
            outstandingBalance: {
              $sum: "$balanceDue"
            }
          }
        }
      ]),

      SupplierPayment.aggregate([
        {
          $match: {
            companyId: validCompanyId,
            supplierId: validSupplierId,
            status: "completed"
          }
        },
        {
          $group: {
            _id: {
              linkedToPurchase: {
                $ne: ["$purchaseId", null]
              }
            },
            count: { $sum: 1 },
            amount: { $sum: "$amount" }
          }
        }
      ])
    ]);

  const purchaseSummary = purchaseTotals[0] || {
    purchaseCount: 0,
    totalPurchased: 0,
    totalPaidOnPurchases: 0,
    outstandingBalance: 0
  };

  const linkedPayments = paymentTotals.find(
    item => item._id.linkedToPurchase
  );

  const unlinkedPayments = paymentTotals.find(
    item => !item._id.linkedToPurchase
  );

  return {
    supplier: {
      _id: supplier._id,
      name: supplier.name,
      status: supplier.status
    },
    currency: "AOA",
    purchases: {
      count: purchaseSummary.purchaseCount,
      total: purchaseSummary.totalPurchased,
      amountPaid:
        purchaseSummary.totalPaidOnPurchases,
      balanceDue:
        purchaseSummary.outstandingBalance
    },
    payments: {
      linked: {
        count: linkedPayments?.count || 0,
        amount: linkedPayments?.amount || 0
      },
      unlinked: {
        count: unlinkedPayments?.count || 0,
        amount: unlinkedPayments?.amount || 0
      }
    }
  };
}
