
import { Router } from "express";
import mongoose from "mongoose";

import InventoryProduct from "../models/InventoryProduct.js";
import CompanyLocation from "../models/CompanyLocation.js";
import Supplier from "../models/Supplier.js";

import {
  authenticate
} from "../middleware/auth.js";

import {
  requireCompanyAccess,
  requireModule,
  requirePermission
} from "../middleware/companyAccess.js";

import {
  writeAuditLog
} from "../services/auditService.js";

const router = Router();

const PRODUCT_STATUSES = [
  "active",
  "inactive",
  "discontinued"
];

const PRODUCT_UNITS = [
  "unit",
  "kg",
  "g",
  "liter",
  "ml",
  "meter",
  "box",
  "pack",
  "dozen",
  "other"
];

const EDITABLE_FIELDS = [
  "sku",
  "barcode",
  "name",
  "description",
  "category",
  "brand",
  "unit",
  "purchasePrice",
  "sellingPrice",
  "minimumStock",
  "maximumStock",
  "supplierId",
  "locationIds",
  "imageUrl",
  "trackStock",
  "allowNegativeStock"
];

class ProductRouteError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "ProductRouteError";
    this.statusCode = statusCode;
  }
}

function sendError(res, statusCode, message) {
  return res.status(statusCode).json({
    success: false,
    message
  });
}

function isPlainObject(value) {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function validateString(
  value,
  field,
  maxLength,
  required = false
) {
  if (typeof value !== "string") {
    throw new ProductRouteError(
      `${field} deve ser um texto.`
    );
  }

  const result = value.trim();

  if (required && !result) {
    throw new ProductRouteError(
      `${field} é obrigatório.`
    );
  }

  if (result.length > maxLength) {
    throw new ProductRouteError(
      `${field} excede ${maxLength} caracteres.`
    );
  }

  return result;
}

function validateNumber(value, field) {
  const number = Number(value);

  if (
    value === null ||
    value === "" ||
    !Number.isFinite(number) ||
    number < 0
  ) {
    throw new ProductRouteError(
      `${field} deve ser um número não negativo.`
    );
  }

  return number;
}

function validateBoolean(value, field) {
  if (typeof value !== "boolean") {
    throw new ProductRouteError(
      `${field} deve ser verdadeiro ou falso.`
    );
  }

  return value;
}

function prepareProductData(data, partial = false) {
  if (!isPlainObject(data)) {
    throw new ProductRouteError(
      "Dados do produto inválidos."
    );
  }

  const allowed = new Set(EDITABLE_FIELDS);

  for (const field of Object.keys(data)) {
    if (!allowed.has(field)) {
      throw new ProductRouteError(
        `Campo não permitido: ${field}.`
      );
    }
  }

  const result = {};

  const stringFields = {
    sku: 80,
    barcode: 100,
    name: 180,
    description: 2000,
    category: 120,
    brand: 120,
    imageUrl: 1000
  };

  for (const field of Object.keys(stringFields)) {
    if (!Object.prototype.hasOwnProperty.call(data, field)) {
      continue;
    }

    result[field] = validateString(
      data[field],
      field,
      stringFields[field],
      field === "sku" || field === "name"
    );
  }

  if (result.sku !== undefined) {
    result.sku = result.sku.toUpperCase();
  }

  if (result.barcode !== undefined && result.barcode) {
    if (!/^[a-zA-Z0-9-]+$/.test(result.barcode)) {
      throw new ProductRouteError(
        "O código de barras contém caracteres inválidos."
      );
    }
  }

  if (
    data.unit !== undefined
  ) {
    if (!PRODUCT_UNITS.includes(data.unit)) {
      throw new ProductRouteError(
        "Unidade de medida inválida."
      );
    }

    result.unit = data.unit;
  }

  const numberFields = [
    "purchasePrice",
    "sellingPrice",
    "minimumStock",
    "maximumStock"
  ];

  for (const field of numberFields) {
    if (!Object.prototype.hasOwnProperty.call(data, field)) {
      continue;
    }

    if (field === "maximumStock" && data[field] === null) {
      result.maximumStock = null;
      continue;
    }

    result[field] = validateNumber(
      data[field],
      field
    );
  }

  if (
    result.maximumStock !== undefined &&
    result.maximumStock !== null &&
    result.minimumStock !== undefined &&
    result.maximumStock < result.minimumStock
  ) {
    throw new ProductRouteError(
      "O stock máximo não pode ser inferior ao stock mínimo."
    );
  }

  if (
    result.maximumStock !== undefined &&
    result.maximumStock !== null &&
    result.minimumStock === undefined
  ) {
    // A validação final também será feita
    // considerando os valores atuais do produto.
  }

  for (const field of [
    "trackStock",
    "allowNegativeStock"
  ]) {
    if (!Object.prototype.hasOwnProperty.call(data, field)) {
      continue;
    }

    result[field] = validateBoolean(
      data[field],
      field
    );
  }

  if (
    data.supplierId !== undefined
  ) {
    if (
      data.supplierId === null ||
      data.supplierId === ""
    ) {
      result.supplierId = null;
    } else {
      if (!mongoose.isValidObjectId(data.supplierId)) {
        throw new ProductRouteError(
          "Fornecedor inválido."
        );
      }

      result.supplierId = data.supplierId;
    }
  }

  if (data.locationIds !== undefined) {
    if (!Array.isArray(data.locationIds)) {
      throw new ProductRouteError(
        "As filiais devem ser enviadas numa lista."
      );
    }

    if (
      data.locationIds.some(
        id => !mongoose.isValidObjectId(id)
      )
    ) {
      throw new ProductRouteError(
        "Uma ou mais filiais possuem identificadores inválidos."
      );
    }

    const uniqueIds = [
      ...new Set(data.locationIds.map(String))
    ];

    if (uniqueIds.length !== data.locationIds.length) {
      throw new ProductRouteError(
        "Existem filiais repetidas."
      );
    }

    result.locationIds = uniqueIds;
  }

  if (!partial) {
    if (!result.sku || !result.name) {
      throw new ProductRouteError(
        "SKU e nome do produto são obrigatórios."
      );
    }

    result.unit ??= "unit";
    result.purchasePrice ??= 0;
    result.sellingPrice ??= 0;
    result.minimumStock ??= 0;
    result.maximumStock ??= null;
    result.supplierId ??= null;
    result.locationIds ??= [];
    result.barcode ??= "";
    result.description ??= "";
    result.category ??= "";
    result.brand ??= "";
    result.imageUrl ??= "";
    result.trackStock ??= true;
    result.allowNegativeStock ??= false;
  }

  if (
    result.allowNegativeStock === true
  ) {
    throw new ProductRouteError(
      "Stock negativo ainda não está disponível nesta versão."
    );
  }

  return result;
}

async function validateLocations({
  companyId,
  locationIds,
  membership,
  isOwner,
  session
}) {
  if (!Array.isArray(locationIds)) {
    throw new ProductRouteError(
      "Lista de filiais inválida."
    );
  }

  if (!locationIds.length) {
    return [];
  }

  const locations = await CompanyLocation.find({
    _id: { $in: locationIds },
    companyId,
    isActive: true
  }).session(session);

  if (locations.length !== locationIds.length) {
    throw new ProductRouteError(
      "Uma ou mais filiais não existem ou estão inativas.",
      404
    );
  }

  if (!isOwner) {
    const allowedIds = new Set(
      (membership?.locationIds || []).map(String)
    );

    const hasUnauthorizedLocation = locationIds.some(
      id => !allowedIds.has(String(id))
    );

    if (hasUnauthorizedLocation) {
      throw new ProductRouteError(
        "Não tens autorização para associar produtos a uma ou mais destas filiais.",
        403
      );
    }
  }

  return locations;
}

async function validateSupplier({
  companyId,
  supplierId,
  session
}) {
  if (!supplierId) return null;

  const supplier = await Supplier.findOne({
    _id: supplierId,
    companyId,
    status: "active"
  }).session(session);

  if (!supplier) {
    throw new ProductRouteError(
      "Fornecedor não encontrado ou inativo nesta empresa.",
      404
    );
  }

  return supplier;
}

function handleError(res, error) {
  if (error instanceof ProductRouteError) {
    return sendError(
      res,
      error.statusCode,
      error.message
    );
  }

  if (error?.code === 11000) {
    const field = Object.keys(
      error.keyPattern || {}
    )[0];

    const message = field === "barcode"
      ? "Já existe um produto com este código de barras nesta empresa."
      : "Já existe um produto com este SKU nesta empresa.";

    return sendError(res, 409, message);
  }

  if (error?.name === "ValidationError") {
    return sendError(
      res,
      400,
      "Os dados do produto não passaram na validação."
    );
  }

  console.error(
    "Erro nas rotas de produtos:",
    error.message
  );

  return sendError(
    res,
    500,
    "Não foi possível concluir a operação do produto."
  );
}

function applyLocationScope(req, filter) {
  if (req.companyAccess.isOwner) {
    return;
  }

  const allowedLocations =
    req.companyMembership?.locationIds || [];

  filter.locationIds = {
    $in: allowedLocations
  };
}

/*
 * CONTEXTO DE SEGURANÇA
 *
 * Todas as rotas exigem:
 * - Utilizador autenticado;
 * - Acesso à empresa;
 * - Módulo de inventário ativo.
 */
router.use(
  "/:companyId",
  authenticate,
  requireCompanyAccess(),
  requireModule("inventory")
);

/*
 * CRIAR PRODUTO
 *
 * POST /api/inventory-products/:companyId/products
 */
router.post(
  "/:companyId/products",
  requirePermission("inventory.manage_products"),
  async (req, res) => {
    const session = await mongoose.startSession();

    try {
      const data = prepareProductData(req.body);

      let created;

      await session.withTransaction(async () => {
        await validateLocations({
          companyId: req.company._id,
          locationIds: data.locationIds,
          membership: req.companyMembership,
          isOwner: req.companyAccess.isOwner,
          session
        });

        await validateSupplier({
          companyId: req.company._id,
          supplierId: data.supplierId,
          session
        });

        const [product] = await InventoryProduct.create(
          [{
            ...data,
            companyId: req.company._id,
            createdBy: req.user._id,
            status: "active"
          }],
          { session }
        );

        await writeAuditLog({
          companyId: req.company._id,
          actorId: req.user._id,
          module: "inventory",
          action: "created",
          entityType: "InventoryProduct",
          entityId: product._id,
          description: "Produto criado no inventário.",
          metadata: {
            sku: product.sku,
            name: product.name,
            locationIds: product.locationIds
          },
          session
        });

        created = product;
      });

      return res.status(201).json({
        success: true,
        message: "Produto criado com sucesso.",
        product: created
      });
    } catch (error) {
      return handleError(res, error);
    } finally {
      await session.endSession();
    }
  }
);

/*
 * LISTAR E PESQUISAR PRODUTOS
 *
 * GET /api/inventory-products/:companyId/products
 *
 * Filtros:
 * ?search=telemovel
 * ?category=Eletrónica
 * ?status=active
 * ?locationId=ID
 * ?page=1&limit=20
 */
router.get(
  "/:companyId/products",
  requirePermission("inventory.view"),
  async (req, res) => {
    try {
      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 20);

      if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100
      ) {
        throw new ProductRouteError(
          "Paginação inválida. A página deve ser positiva e o limite deve estar entre 1 e 100."
        );
      }

      const filter = {
        companyId: req.company._id
      };

      applyLocationScope(req, filter);

      if (req.query.locationId) {
        if (!mongoose.isValidObjectId(req.query.locationId)) {
          throw new ProductRouteError(
            "Identificador da filial inválido."
          );
        }

        const location = await CompanyLocation.findOne({
          _id: req.query.locationId,
          companyId: req.company._id,
          isActive: true
        }).lean();

        if (!location) {
          throw new ProductRouteError(
            "Filial não encontrada ou inativa.",
            404
          );
        }

        if (
          !req.companyAccess.isOwner &&
          !(req.companyMembership?.locationIds || []).some(
            id => String(id) === String(location._id)
          )
        ) {
          throw new ProductRouteError(
            "Não tens acesso a esta filial.",
            403
          );
        }

        filter.locationIds = location._id;
      }

      if (req.query.status) {
        if (!PRODUCT_STATUSES.includes(req.query.status)) {
          throw new ProductRouteError(
            "Estado de produto inválido."
          );
        }

        filter.status = req.query.status;
      }

      if (req.query.category) {
        filter.category = validateString(
          req.query.category,
          "Categoria",
          120
        );
      }

      if (req.query.search) {
        const search = validateString(
          req.query.search,
          "Pesquisa",
          100
        );

        const escaped = search.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        );

        filter.$or = [
          { name: { $regex: escaped, $options: "i" } },
          { sku: { $regex: escaped, $options: "i" } },
          { barcode: { $regex: escaped, $options: "i" } },
          { brand: { $regex: escaped, $options: "i" } }
        ];
      }

      const [products, total] = await Promise.all([
        InventoryProduct.find(filter)
          .populate("supplierId", "name phone")
          .sort({ name: 1, _id: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),

        InventoryProduct.countDocuments(filter)
      ]);

      return res.json({
        success: true,
        products,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      return handleError(res, error);
    }
  }
);

/*
 * CONSULTAR UM PRODUTO
 *
 * GET /api/inventory-products/:companyId/products/:productId
 */
router.get(
  "/:companyId/products/:productId",
  requirePermission("inventory.view"),
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.productId)) {
        throw new ProductRouteError(
          "Identificador do produto inválido."
        );
      }

      const filter = {
        _id: req.params.productId,
        companyId: req.company._id
      };

      applyLocationScope(req, filter);

      const product = await InventoryProduct.findOne(filter)
        .populate("supplierId", "name phone email")
        .lean();

      if (!product) {
        throw new ProductRouteError(
          "Produto não encontrado.",
          404
        );
      }

      return res.json({
        success: true,
        product
      });
    } catch (error) {
      return handleError(res, error);
    }
  }
);

/*
 * ATUALIZAR PRODUTO
 *
 * PATCH /api/inventory-products/:companyId/products/:productId
 */
router.patch(
  "/:companyId/products/:productId",
  requirePermission("inventory.manage_products"),
  async (req, res) => {
    const session = await mongoose.startSession();

    try {
      if (!mongoose.isValidObjectId(req.params.productId)) {
        throw new ProductRouteError(
          "Identificador do produto inválido."
        );
      }

      const data = prepareProductData(
        req.body,
        true
      );

      if (!Object.keys(data).length) {
        throw new ProductRouteError(
          "Não foram enviados campos válidos para atualizar."
        );
      }

      let updated;

      await session.withTransaction(async () => {
        const product = await InventoryProduct.findOne({
          _id: req.params.productId,
          companyId: req.company._id
        }).session(session);

        if (!product) {
          throw new ProductRouteError(
            "Produto não encontrado.",
            404
          );
        }

        const finalLocations =
          data.locationIds !== undefined
            ? data.locationIds
            : product.locationIds.map(String);

        await validateLocations({
          companyId: req.company._id,
          locationIds: finalLocations,
          membership: req.companyMembership,
          isOwner: req.companyAccess.isOwner,
          session
        });

        const finalSupplier =
          data.supplierId !== undefined
            ? data.supplierId
            : product.supplierId;

        await validateSupplier({
          companyId: req.company._id,
          supplierId: finalSupplier,
          session
        });

        const changes = [];

        for (const [field, value] of Object.entries(data)) {
          const previous = product[field];

          if (
            field === "locationIds"
          ) {
            product.locationIds = value;
          } else {
            product[field] = value;
          }

          changes.push(field);
        }

        const finalMinimum =
          data.minimumStock !== undefined
            ? data.minimumStock
            : product.minimumStock;

        const finalMaximum =
          data.maximumStock !== undefined
            ? data.maximumStock
            : product.maximumStock;

        if (
          finalMaximum !== null &&
          finalMaximum < finalMinimum
        ) {
          throw new ProductRouteError(
            "O stock máximo não pode ser inferior ao stock mínimo."
          );
        }

        product.updatedBy = req.user._id;

        await product.save({ session });

        await writeAuditLog({
          companyId: req.company._id,
          actorId: req.user._id,
          module: "inventory",
          action: "updated",
          entityType: "InventoryProduct",
          entityId: product._id,
          description: "Dados do produto atualizados.",
          metadata: {
            changedFields: changes
          },
          session
        });

        updated = product;
      });

      return res.json({
        success: true,
        message: "Produto atualizado com sucesso.",
        product: updated
      });
    } catch (error) {
      return handleError(res, error);
    } finally {
      await session.endSession();
    }
  }
);

/*
 * ALTERAR ESTADO DO PRODUTO
 *
 * PATCH /api/inventory-products/:companyId/products/:productId/status
 *
 * Body:
 * { "status": "inactive" }
 */
router.patch(
  "/:companyId/products/:productId/status",
  requirePermission("inventory.manage_products"),
  async (req, res) => {
    const session = await mongoose.startSession();

    try {
      if (!mongoose.isValidObjectId(req.params.productId)) {
        throw new ProductRouteError(
          "Identificador do produto inválido."
        );
      }

      const status = req.body?.status;

      if (!PRODUCT_STATUSES.includes(status)) {
        throw new ProductRouteError(
          "Estado inválido. Usa active, inactive ou discontinued."
        );
      }

      let updated;

      await session.withTransaction(async () => {
        const product = await InventoryProduct.findOne({
          _id: req.params.productId,
          companyId: req.company._id
        }).session(session);

        if (!product) {
          throw new ProductRouteError(
            "Produto não encontrado.",
            404
          );
        }

        const previousStatus = product.status;

        if (previousStatus === status) {
          updated = product;
          return;
        }

        product.status = status;
        product.updatedBy = req.user._id;

        await product.save({ session });

        await writeAuditLog({
          companyId: req.company._id,
          actorId: req.user._id,
          module: "inventory",
          action:
            status === "active"
              ? "activated"
              : status === "inactive"
                ? "deactivated"
                : "updated",
          entityType: "InventoryProduct",
          entityId: product._id,
          description: `Estado do produto alterado para ${status}.`,
          metadata: {
            previousStatus,
            newStatus: status
          },
          session
        });

        updated = product;
      });

      return res.json({
        success: true,
        message: "Estado do produto atualizado.",
        product: updated
      });
    } catch (error) {
      return handleError(res, error);
    } finally {
      await session.endSession();
    }
  }
);

export default router;
