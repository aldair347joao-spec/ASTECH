import jwt from "jsonwebtoken";
import User from "../models/User.js";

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

    // Rejeitar tokens antigos ou de outra versão de sessão.
    if (
      typeof decoded.sv !== "number" ||
      decoded.sv !== (user.sessionVersion || 0)
    ) {
      return res.status(401).json({
        success: false,
        message: "A sessão terminou. Inicia sessão novamente."
      });
    }

    // Proteger a conta principal de Super Administrador.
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

    next();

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
// AUTORIZAÇÃO LEGADA
// Mantida para compatibilidade com os módulos
// existentes da ALDAIR ONE.
// ==========================================

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Não tens permissão para executar esta operação."
      });
    }

    if (
      allowedRoles.includes("super_admin") &&
      req.user.email.toLowerCase() !== SUPER_ADMIN_EMAIL
    ) {
      return res.status(403).json({
        success: false,
        message: "Apenas a conta principal pode executar esta operação."
      });
    }

    next();
  };
}

// ==========================================
// VERIFICAR FUNÇÕES DA TELE SAÚDE
// ==========================================

export function hasHealthRole(user, ...roles) {
  if (!user) return false;

  const assignedRoles = new Set([
    user.role,
    ...(Array.isArray(user.healthRoles)
      ? user.healthRoles
      : [])
  ]);

  return roles.some(role =>
    assignedRoles.has(role)
  );
}

// ==========================================
// VERIFICAR PERMISSÕES DA TELE SAÚDE
// ==========================================

export function hasHealthPermission(user, ...permissions) {
  if (!user) return false;

  // Administradores principais mantêm acesso global.
  if (ADMIN_ROLES.includes(user.role)) {
    return true;
  }

  const assignedPermissions = new Set(
    Array.isArray(user.healthPermissions)
      ? user.healthPermissions
      : []
  );

  return permissions.some(permission =>
    assignedPermissions.has(permission)
  );
}

// ==========================================
// MIDDLEWARE DE AUTORIZAÇÃO DA TELE SAÚDE
//
// Permite autorizar por função ou permissão.
// A verificação de acesso aos dados do paciente,
// profissional ou pedido deve continuar a ser
// feita individualmente em cada rota.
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

    const isAdmin = ADMIN_ROLES.includes(
      req.user.role
    );

    if (allowAdmins && isAdmin) {
      return next();
    }

    const roleAllowed =
      Array.isArray(roles) &&
      roles.length > 0 &&
      hasHealthRole(req.user, ...roles);

    const permissionAllowed =
      Array.isArray(permissions) &&
      permissions.length > 0 &&
      hasHealthPermission(req.user, ...permissions);

    if (!roleAllowed && !permissionAllowed) {
      return res.status(403).json({
        success: false,
        message: "Não tens permissão para esta operação."
      });
    }

    return next();
  };
}
