
import { Router } from "express";

import {
  authenticate
} from "../middleware/auth.js";

import {
  requireCompanyAccess,
  requireModule,
  requirePermission,
  requireLocationAccess
} from "../middleware/companyAccess.js";

import {
  registerStockMovement,
  registerInitialStock,
  registerPurchaseEntry,
  registerSaleReturn,
  registerStockExit,
  getProductStock,
  InventoryError
} from "../services/inventoryService.js";

const router = Router();

const ALLOWED_MOVEMENT_TYPES = [
  "initial_stock",
  "purchase",
  "sale",
  "sale_return",
  "purchase_return",
  "adjustment_in",
  "adjustment_out",
  "damaged",
  "lost",
  "consumption"
];

function sendError(res, statusCode, message) {
  return res.status(statusCode).json({
    success: false,
    message
  });
}

/*
 * Verifica a permissão adequada ao tipo de movimento.
 * Ajustes de stock exigem autorização específica.
 */
function requireInventoryMovementPermission(req, res, next) {
  const type = req.body?.type;

  const permission = [
    "adjustment_in",
    "adjustment_out"
  ].includes(type)
    ? "inventory.manage_adjustments"
    : "inventory.manage_movements";

  return requirePermission(permission)(req, res, next);
}

/*
 * Todas as rotas exigem:
 * - Autenticação;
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
 * REGISTAR MOVIMENTO DE STOCK
 *
 * POST /api/inventory/:companyId/locations/:locationId/movements
 */
router.post(
  "/:companyId/locations/:locationId/movements",
  requireLocationAccess(),
  requireInventoryMovementPermission,
  async (req, res) => {
    try {
      const body = req.body || {};

      if (!ALLOWED_MOVEMENT_TYPES.includes(body.type)) {
        return sendError(
          res,
          400,
          "Tipo de movimento inválido."
        );
      }

      const movementData = {
        companyId: req.params.companyId,
        actorId: req.user._id,
        productId: body.productId,
        locationId: req.params.locationId,
        quantity: body.quantity,
        unitCost: body.unitCost,
        supplierId: body.supplierId || null,
        operationId: body.operationId || null,
        reason: body.reason,
        notes: body.notes || ""
      };

      let result;

      switch (body.type) {
        case "initial_stock":
          result = await registerInitialStock(
            movementData
          );
          break;

        case "purchase":
          result = await registerPurchaseEntry(
            movementData
          );
          break;

        case "sale_return":
          result = await registerSaleReturn(
            movementData
          );
          break;

        case "sale":
        case "purchase_return":
        case "adjustment_out":
        case "damaged":
        case "lost":
        case "consumption":
          result = await registerStockExit({
            ...movementData,
            type: body.type
          });
          break;

        case "adjustment_in":
          result = await registerStockMovement({
            ...movementData,
            type: "adjustment_in",
            referenceType: "adjustment"
          });
          break;

        default:
          return sendError(
            res,
            400,
            "Tipo de movimento não suportado."
          );
      }

      return res.status(201).json(result);

    } catch (error) {
      if (error instanceof InventoryError) {
        return sendError(
          res,
          error.statusCode,
          error.message
        );
      }

      console.error(
        "Erro na rota de inventário:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível registar o movimento de stock."
      );
    }
  }
);

/*
 * CONSULTAR STOCK DE UM PRODUTO
 *
 * GET /api/inventory/:companyId/locations/:locationId/products/:productId/stock
 */
router.get(
  "/:companyId/locations/:locationId/products/:productId/stock",
  requireLocationAccess(),
  requirePermission("inventory.view"),
  async (req, res) => {
    try {
      const stock = await getProductStock({
        companyId: req.params.companyId,
        locationId: req.params.locationId,
        productId: req.params.productId
      });

      return res.json({
        success: true,
        stock
      });

    } catch (error) {
      if (error instanceof InventoryError) {
        return sendError(
          res,
          error.statusCode,
          error.message
        );
      }

      console.error(
        "Erro ao consultar stock:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível consultar o stock."
      );
    }
  }
);

export default router;
