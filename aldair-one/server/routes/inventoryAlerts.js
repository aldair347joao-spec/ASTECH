
import { Router } from "express";
import mongoose from "mongoose";

import { authenticate } from "../middleware/auth.js";

import {
  requireCompanyAccess,
  requireModule,
  requirePermission,
  requireLocationAccess
} from "../middleware/companyAccess.js";

import InventoryAlert from "../models/InventoryAlert.js";

import {
  evaluateLocationStock,
  acknowledgeInventoryAlert,
  resolveInventoryAlert,
  listInventoryAlerts,
  getInventoryAlertSummary,
  InventoryAlertError
} from "../services/inventoryAlertService.js";

const router = Router();

function sendError(res, statusCode, message) {
  return res.status(statusCode).json({
    success: false,
    message
  });
}

function getUserId(req) {
  return req.user?._id || req.user?.id;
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
 * Impede colaboradores de consultar alertas
 * de filiais às quais não estão associados.
 *
 * Sem locationId, apenas o proprietário pode
 * consultar o resumo ou a listagem global.
 */
function requireScopedAlertQuery(req, res, next) {
  if (req.query.locationId) {
    return requireLocationAccess()(req, res, next);
  }

  if (!req.companyAccess?.isOwner) {
    return sendError(
      res,
      400,
      "Indica a filial que pretendes consultar."
    );
  }

  return next();
}

/*
 * Carrega um alerta e valida o acesso à filial
 * antes de permitir alterações.
 */
async function loadAlertAndCheckLocation(req, res, next) {
  try {
    const { alertId } = req.params;

    if (!mongoose.isValidObjectId(alertId)) {
      return sendError(
        res,
        400,
        "Identificador do alerta inválido."
      );
    }

    const alert = await InventoryAlert.findOne({
      _id: alertId,
      companyId: req.company._id
    }).select("_id locationId status");

    if (!alert) {
      return sendError(
        res,
        404,
        "Alerta não encontrado."
      );
    }

    req.inventoryAlert = alert;

    if (req.companyAccess.isOwner) {
      return next();
    }

    const locationId = String(alert.locationId);

    const allowedLocations =
      req.companyMembership?.locationIds || [];

    const hasAccess = allowedLocations.some(
      id => String(id) === locationId
    );

    if (!hasAccess) {
      return sendError(
        res,
        403,
        "Não tens acesso à filial deste alerta."
      );
    }

    return next();

  } catch (error) {
    console.error(
      "Erro ao validar alerta:",
      error.message
    );

    return sendError(
      res,
      500,
      "Não foi possível validar o alerta."
    );
  }
}

/*
 * LISTAR ALERTAS
 *
 * GET /api/inventory-alerts/:companyId
 *
 * Query:
 * locationId, status, severity, type, page, limit
 */
router.get(
  "/:companyId",
  requireScopedAlertQuery,
  requirePermission("inventory.view"),
  async (req, res) => {
    try {
      const result = await listInventoryAlerts({
        companyId: req.params.companyId,
        locationId: req.query.locationId,
        status: req.query.status,
        severity: req.query.severity,
        type: req.query.type,
        page: req.query.page,
        limit: req.query.limit
      });

      return res.json({
        success: true,
        ...result
      });

    } catch (error) {
      if (error instanceof InventoryAlertError) {
        return sendError(
          res,
          error.statusCode,
          error.message
        );
      }

      console.error(
        "Erro ao listar alertas:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível consultar os alertas."
      );
    }
  }
);

/*
 * RESUMO DOS ALERTAS
 *
 * GET /api/inventory-alerts/:companyId/summary
 *
 * Proprietário: resumo global ou por filial.
 * Colaborador: obrigatório indicar locationId.
 */
router.get(
  "/:companyId/summary",
  requireScopedAlertQuery,
  requirePermission("inventory.view"),
  async (req, res) => {
    try {
      const summary = await getInventoryAlertSummary({
        companyId: req.params.companyId,
        locationId: req.query.locationId
      });

      return res.json({
        success: true,
        summary
      });

    } catch (error) {
      if (error instanceof InventoryAlertError) {
        return sendError(
          res,
          error.statusCode,
          error.message
        );
      }

      console.error(
        "Erro no resumo de alertas:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível obter o resumo dos alertas."
      );
    }
  }
);

/*
 * AVALIAR STOCK DE UMA FILIAL
 *
 * POST /api/inventory-alerts/:companyId/locations/:locationId/evaluate
 *
 * Cria, atualiza ou resolve alertas com base
 * nas quantidades atuais do inventário.
 */
router.post(
  "/:companyId/locations/:locationId/evaluate",
  requireLocationAccess(),
  requirePermission("inventory.manage_stock_alerts"),
  async (req, res) => {
    try {
      const result = await evaluateLocationStock({
        companyId: req.params.companyId,
        locationId: req.params.locationId
      });

      return res.json({
        success: true,
        message: "Avaliação do stock concluída.",
        result
      });

    } catch (error) {
      if (error instanceof InventoryAlertError) {
        return sendError(
          res,
          error.statusCode,
          error.message
        );
      }

      console.error(
        "Erro ao avaliar stock:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível avaliar o stock da filial."
      );
    }
  }
);

/*
 * RECONHECER ALERTA
 *
 * PATCH /api/inventory-alerts/:companyId/:alertId/acknowledge
 */
router.patch(
  "/:companyId/:alertId/acknowledge",
  requirePermission("inventory.manage_stock_alerts"),
  loadAlertAndCheckLocation,
  async (req, res) => {
    try {
      const alert = await acknowledgeInventoryAlert({
        companyId: req.params.companyId,
        alertId: req.params.alertId,
        userId: getUserId(req)
      });

      return res.json({
        success: true,
        message: "Alerta reconhecido com sucesso.",
        alert
      });

    } catch (error) {
      if (error instanceof InventoryAlertError) {
        return sendError(
          res,
          error.statusCode,
          error.message
        );
      }

      console.error(
        "Erro ao reconhecer alerta:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível reconhecer o alerta."
      );
    }
  }
);

/*
 * RESOLVER ALERTA
 *
 * PATCH /api/inventory-alerts/:companyId/:alertId/resolve
 */
router.patch(
  "/:companyId/:alertId/resolve",
  requirePermission("inventory.manage_stock_alerts"),
  loadAlertAndCheckLocation,
  async (req, res) => {
    try {
      const alert = await resolveInventoryAlert({
        companyId: req.params.companyId,
        alertId: req.params.alertId,
        userId: getUserId(req)
      });

      return res.json({
        success: true,
        message: "Alerta resolvido com sucesso.",
        alert
      });

    } catch (error) {
      if (error instanceof InventoryAlertError) {
        return sendError(
          res,
          error.statusCode,
          error.message
        );
      }

      console.error(
        "Erro ao resolver alerta:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível resolver o alerta."
      );
    }
  }
);

export default router;
