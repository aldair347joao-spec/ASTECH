
import jwt from "jsonwebtoken";
import User from "../models/User.js";

import {
  HEALTH_AVAILABLE_ROLES,
  getPermissionsFromHealthRoles
} from "../config/healthPermissions.js";

const SUPER_ADMIN_EMAIL = "aldair347joao@gmail.com";

const ADMIN_ROLES = [
  "super_admin",
  "admin"
];

// ==========================================
// AUTENTICAÇÃO
// ==========================================

export async function authenticate(req, res, next) {
  try {
    const authorization = req.headers.authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Autenticação necessária."
      });
    }

    const token = authorization.split(" ")[1];

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET não está configurada.");
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const user = await User.findById(decoded.userId);

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "Sessão inválida ou utilizador inactivo."
      });
    }

    // Validar versão da sessão.
    if (
      typeof decoded.sv !== "number" ||
      decoded.sv !== (user.sessionVersion || 0)
    ) {
      return res.status(401).json({
        success: false,
        message: "A sessão terminou. Inicia sessão novamente."
      });
    }

    // Proteger o Super Administrador.
    if (
      user.role === "super_admin" &&
      user.email.toLowerCase() !== SUPER_ADMIN_EMAIL
    ) {
      return res.status(403).json({
        success: false,
        message: "Conta sem autorização de Super Administrador."
      });
    }

    req.user = user;

    return next();

  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Token inválido ou expirado."
      });
    }

    console.error(
      "Erro de autenticação:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Erro interno de autenticação."
    });
  }
}

// ==========================================
// FUNÇÕES AUXILIARES DA TELE SAÚDE
// ==========================================

function getEffectiveHealthRoles(user) {
  if (!user) return [];

  const roles = new Set([
    ...(Array.isArray(user.healthRoles)
      ? user.healthRoles
      : [])
  ]);

  // Compatibilidade com funções antigas.
  if (HEALTH_AVAILABLE_ROLES.includes(user.role)) {
    roles.add(user.role);
  }

  return [...roles].filter(role =>
    HEALTH_AVAILABLE_ROLES.includes(role)
  );
}

// ==========================================
// AUTORIZAÇÃO LEGADA
// Compatível com os módulos existentes.
// Agora também reconhece healthRoles.
// ==========================================

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Autenticação necessária."
      });
    }

    const user = req.user;

    const assignedHealthRoles = getEffectiveHealthRoles(user);

    const roleAllowed = allowedRoles.some(role =>
      user.role === role ||
      assignedHealthRoles.includes(role)
    );

    if (!roleAllowed) {
      return res.status(403).json({
        success: false,
        message: "Não tens permissão para executar esta operação."
      });
    }

    if (
      allowedRoles.includes("super_admin") &&
      user.email.toLowerCase() !== SUPER_ADMIN_EMAIL
    ) {
      return res.status(403).json({
        success: false,
        message: "Apenas a conta principal pode executar esta operação."
      });
    }

    return next();
  };
}

// ==========================================
// VERIFICAR FUNÇÕES DA TELE SAÚDE
// ==========================================

export function hasHealthRole(user, ...roles) {
  if (!user) return false;

  const assignedRoles = new Set(
    getEffectiveHealthRoles(user)
  );

  return roles.some(role =>
    assignedRoles.has(role)
  );
}

// ==========================================
// VERIFICAR PERMISSÕES DA TELE SAÚDE
// ==========================================

export function hasHealthPermission(user, ...permissions) {
  if (!user) return false;

  // Administração global.
  if (ADMIN_ROLES.includes(user.role)) {
    return true;
  }

  // Permissões herdadas das funções.
  const roles = getEffectiveHealthRoles(user);

  const inheritedPermissions = new Set(
    getPermissionsFromHealthRoles(roles)
  );

  // Permissões adicionais explicitamente atribuídas.
  const explicitPermissions = new Set(
    Array.isArray(user.healthPermissions)
      ? user.healthPermissions
      : []
  );

  return permissions.some(permission =>
    inheritedPermissions.has(permission) ||
    explicitPermissions.has(permission)
  );
}

// ==========================================
// MIDDLEWARE DE AUTORIZAÇÃO DA TELE SAÚDE
// ==========================================

export function authorizeHealth({
  roles = [],
  permissions = [],
  allowAdmins = true
} = {}) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Autenticação necessária."
      });
    }

    const user = req.user;

    const isAdmin = ADMIN_ROLES.includes(user.role);

    if (allowAdmins && isAdmin) {
      return next();
    }

    const roleAllowed =
      Array.isArray(roles) &&
      roles.length > 0 &&
      hasHealthRole(user, ...roles);

    const permissionAllowed =
      Array.isArray(permissions) &&
      permissions.length > 0 &&
      hasHealthPermission(user, ...permissions);

    if (!roleAllowed && !permissionAllowed) {
      return res.status(403).json({
        success: false,
        message: "Não tens permissão para esta operação."
      });
    }

    return next();
  };
}
