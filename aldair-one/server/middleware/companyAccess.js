
import mongoose from "mongoose";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import CompanyMembership from "../models/CompanyMembership.js";

import {
  COMPANY_MODULES,
  COMPANY_PERMISSIONS
} from "../models/CompanyMembership.js";

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message
  });
}

function getUserId(req) {
  return req.user?._id
    ? String(req.user._id)
    : null;
}

function isOwner(company, userId) {
  return Boolean(
    company &&
    userId &&
    String(company.ownerId) === userId
  );
}

/**
 * Carrega a empresa e valida o acesso do utilizador.
 *
 * Deve ser utilizado depois do middleware authenticate.
 *
 * Por padrão, procura companyId em req.params.companyId.
 */
export function requireCompanyAccess(options = {}) {
  const paramName = options.paramName || "companyId";

  return async function companyAccessMiddleware(req, res, next) {
    try {
      const companyId = req.params?.[paramName];
      const userId = getUserId(req);

      if (!userId) {
        return sendError(
          res,
          401,
          "Autenticação necessária."
        );
      }

      if (!mongoose.isValidObjectId(companyId)) {
        return sendError(
          res,
          400,
          "Identificador da empresa inválido."
        );
      }

      const company = await Company.findById(companyId);

      if (!company) {
        return sendError(
          res,
          404,
          "Empresa não encontrada."
        );
      }

      if (company.status !== "active") {
        return sendError(
          res,
          403,
          "Esta empresa não está disponível."
        );
      }

      const owner = isOwner(company, userId);

      let membership = null;

      if (!owner) {
        membership = await CompanyMembership.findOne({
          companyId: company._id,
          userId,
          status: "active"
        }).lean();

        if (!membership) {
          return sendError(
            res,
            403,
            "Não tens acesso a esta empresa."
          );
        }
      }

      req.company = company;
      req.companyMembership = membership;
      req.companyAccess = {
        userId,
        isOwner: owner,
        companyId: String(company._id)
      };

      return next();
    } catch (error) {
      console.error(
        "Erro ao validar acesso à empresa:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível validar o acesso à empresa."
      );
    }
  };
}

/**
 * Verifica se o módulo está ativado na empresa
 * e autorizado para o colaborador.
 *
 * O módulo "company" é o núcleo de gestão da empresa
 * e não depende de enabledModules.
 */
export function requireModule(moduleName) {
  return function moduleAccessMiddleware(req, res, next) {
    try {
      if (!req.company || !req.companyAccess) {
        return sendError(
          res,
          500,
          "O contexto da empresa não foi carregado."
        );
      }

      if (!COMPANY_MODULES.includes(moduleName)) {
        return sendError(
          res,
          500,
          "Módulo configurado incorretamente."
        );
      }

      if (moduleName !== "company") {
        const isEnabled =
          req.company.enabledModules?.[moduleName] === true;

        if (!isEnabled) {
          return sendError(
            res,
            403,
            "Este módulo não está ativado nesta empresa."
          );
        }
      }

      if (req.companyAccess.isOwner) {
        return next();
      }

      const membership = req.companyMembership;

      if (!membership || !membership.modules?.includes(moduleName)) {
        return sendError(
          res,
          403,
          "Não tens acesso a este módulo."
        );
      }

      return next();
    } catch (error) {
      console.error(
        "Erro ao validar módulo:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível validar o módulo."
      );
    }
  };
}

/**
 * Verifica uma permissão específica do colaborador.
 *
 * O proprietário da empresa tem acesso total.
 * Os restantes utilizadores precisam da permissão explícita.
 */
export function requirePermission(permissionName) {
  return function permissionMiddleware(req, res, next) {
    try {
      if (!req.company || !req.companyAccess) {
        return sendError(
          res,
          500,
          "O contexto da empresa não foi carregado."
        );
      }

      if (!COMPANY_PERMISSIONS.includes(permissionName)) {
        return sendError(
          res,
          500,
          "Permissão configurada incorretamente."
        );
      }

      if (req.companyAccess.isOwner) {
        return next();
      }

      const membership = req.companyMembership;

      if (
        !membership ||
        !membership.permissions?.includes(permissionName)
      ) {
        return sendError(
          res,
          403,
          "Não tens autorização para executar esta operação."
        );
      }

      return next();
    } catch (error) {
      console.error(
        "Erro ao validar permissão:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível validar a permissão."
      );
    }
  };
}

/**
 * Valida o acesso a uma filial específica.
 *
 * Aceita o identificador em:
 * - req.params.locationId
 * - req.query.locationId
 *
 * A filial também tem de pertencer à empresa atual
 * e estar ativa.
 */
export function requireLocationAccess(options = {}) {
  const paramName = options.paramName || "locationId";

  return async function locationAccessMiddleware(req, res, next) {
    try {
      if (!req.company || !req.companyAccess) {
        return sendError(
          res,
          500,
          "O contexto da empresa não foi carregado."
        );
      }

      const locationId =
        req.params?.[paramName] ||
        req.query?.[paramName];

      if (!mongoose.isValidObjectId(locationId)) {
        return sendError(
          res,
          400,
          "Identificador da filial inválido."
        );
      }

      const location = await CompanyLocation.findOne({
        _id: locationId,
        companyId: req.company._id,
        isActive: true
      });

      if (!location) {
        return sendError(
          res,
          404,
          "Filial não encontrada ou inativa."
        );
      }

      if (!req.companyAccess.isOwner) {
        const allowedLocations =
          req.companyMembership?.locationIds || [];

        const hasAccess = allowedLocations.some(
          id => String(id) === String(location._id)
        );

        if (!hasAccess) {
          return sendError(
            res,
            403,
            "Não tens acesso a esta filial."
          );
        }
      }

      req.companyLocation = location;

      return next();
    } catch (error) {
      console.error(
        "Erro ao validar acesso à filial:",
        error.message
      );

      return sendError(
        res,
        500,
        "Não foi possível validar o acesso à filial."
      );
    }
  };
}
