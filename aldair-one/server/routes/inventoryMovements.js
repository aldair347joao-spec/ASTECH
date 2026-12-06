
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
  listInventoryMovements,
  InventoryMovementQueryError
} from "../services/inventoryMovementQueryService.js";

const router = Router();

function sendError(res, statusCode, message) {
  return res.status(statusCode).json({
    success: false,
    message
  });
}

/*
 * Valida o acesso à filial quando o filtro
 * locationId é fornecido.
 *
 * O proprietário pode consultar o histórico
 * global da empresa.
 *
 * Os colaboradores têm obrigatoriamente de
 * indicar uma filial à qual tenham acesso.
 */
function validateMovementLocationAccess(req, res, next) {
  const locationId = req.query.locationId;

  if (!locationId && !req.companyAccess.isOwner) {
    return sendError(
      res,
      400,
      "Indica a filial para consultar o histórico de movimentos."
    );
  }

  if (!locationId) {
    return next();
  }

  return requireLocationAccess()(req, res, next);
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
 * CONSULTAR HISTÓRICO DE MOVIMENTOS
 *
 * GET /api/inventory-movements/:companyId/movements
 *
 * Filtros opcionais:
 * locationId
 * productId
 * type
 * createdBy
 * startDate
 * endDate
 * operationId
 * search
 * page
 * limit
 */
router.get(
  "/:companyId/movements",
  requirePermission("inventory.view"),
  validateMovementLocationAccess,
  async (req, res) => {
    try {
      const membership = req.companyMembership;

      /*
       * Os custos nunca são autorizados por um
       * parâmetro enviado pelo frontend.
       *
       * Só o proprietário ou um colaborador
       * com inventory.view_costs pode consultá-los.
       */
      const canViewCosts =
        req.companyAccess.isOwner ||
        Boolean(
          membership?.permissions?.includes(
            "inventory.view_costs"
          )
        );

      const result = await listInventoryMovements({
        companyId: req.params.companyId,
        locationId: req.query.locationId,
        productId: req.query.productId,
        type: req.query.type,
        createdBy: req.query.createdBy,
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        operationId: req.query.operationId,
        search: req.query.search,
        page: req.query.page,
        limit: req.query.limit,
        includeCosts: canViewCosts
      });

      return res.json({
        success: true,
        ...result
      });

    } catch (error) {
      if (error instanceof InventoryMovementQueryError) {
        return sendError(
          res,
          error.statusCode,
          error.message
        );
      }

      console.error(
        "Erro ao consultar histórico de movimentos:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível consultar o histórico de movimentos."
      );
    }
  }
);

export default router;
