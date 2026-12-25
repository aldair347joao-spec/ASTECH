
import express from "express";
import mongoose from "mongoose";

import User from "../models/User.js";
import HealthProfessional from "../models/HealthProfessional.js";
import LaboratoryTechnician from "../models/LaboratoryTechnician.js";

import { authenticate } from "../middleware/auth.js";

import {
  HEALTH_AVAILABLE_ROLES,
  HEALTH_ROLE_LABELS,
  HEALTH_ROLE_PERMISSIONS,
  getPermissionsFromHealthRoles
} from "../config/healthPermissions.js";

const router = express.Router();

const SUPER_ADMIN_EMAIL = "aldair347joao@gmail.com";

const ADMIN_ROLES = [
  "super_admin",
  "admin"
];

const LEGACY_HEALTH_ROLES = [
  "health_professional",
  "laboratory_technician"
];

router.use(authenticate);

// ==========================================
// AUTORIZAÇÃO EXCLUSIVA DA ADMINISTRAÇÃO
// ==========================================

function requireHealthAccessAdmin(req, res, next) {
  const user = req.user;

  if (!user || !ADMIN_ROLES.includes(user.role)) {
    return res.status(403).json({
      success: false,
      message: "Apenas administradores podem gerir funções da Tele Saúde."
    });
  }

  if (
    user.role === "super_admin" &&
    user.email.toLowerCase() !== SUPER_ADMIN_EMAIL
  ) {
    return res.status(403).json({
      success: false,
      message: "Conta sem autorização de Super Administrador."
    });
  }

  return next();
}

// Todas as rotas abaixo exigem administração.
router.use(requireHealthAccessAdmin);

// ==========================================
// UTILITÁRIOS
// ==========================================

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getEffectiveHealthRoles(user) {
  const roles = new Set([
    ...(Array.isArray(user.healthRoles) ? user.healthRoles : [])
  ]);

  // Compatibilidade com contas antigas.
  // O papel principal não é removido nem alterado.
  if (LEGACY_HEALTH_ROLES.includes(user.role)) {
    roles.add(user.role);
  }

  return [...roles].filter(role =>
    HEALTH_AVAILABLE_ROLES.includes(role)
  );
}

function serializeHealthUser(user) {
  const roles = getEffectiveHealthRoles(user);

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    healthRoles: roles,
    healthPermissions: getPermissionsFromHealthRoles(roles),
    isActive: user.isActive
  };
}

function validateRoles(roles) {
  if (!Array.isArray(roles)) {
    return {
      valid: false,
      message: "O campo roles deve ser uma lista."
    };
  }

  if (roles.length > HEALTH_AVAILABLE_ROLES.length) {
    return {
      valid: false,
      message: "Número de funções inválido."
    };
  }

  const uniqueRoles = [...new Set(roles)];

  if (uniqueRoles.length !== roles.length) {
    return {
      valid: false,
      message: "A lista contém funções repetidas."
    };
  }

  const invalidRoles = uniqueRoles.filter(
    role => !HEALTH_AVAILABLE_ROLES.includes(role)
  );

  if (invalidRoles.length > 0) {
    return {
      valid: false,
      message: "Uma ou mais funções não são reconhecidas."
    };
  }

  return {
    valid: true,
    roles: uniqueRoles
  };
}

// ==========================================
// VALIDAR PERFIL PROFISSIONAL
// ==========================================

async function validateProfessionalProfile(userId) {
  const profile = await HealthProfessional.findOne({
    user: userId,
    status: "active"
  }).select("_id user status");

  return Boolean(profile);
}

// ==========================================
// VALIDAR PERFIL DE TÉCNICO
// ==========================================

async function validateTechnicianProfile(userId) {
  const technician = await LaboratoryTechnician.findOne({
    user: userId,
    isActive: true
  }).select("_id user isActive");

  return Boolean(technician);
}

// ==========================================
// GET /roles
// Consultar catálogo de funções e permissões.
// ==========================================

router.get("/roles", (req, res) => {
  const roles = HEALTH_AVAILABLE_ROLES.map(role => ({
    key: role,
    label: HEALTH_ROLE_LABELS[role],
    permissions: HEALTH_ROLE_PERMISSIONS[role] || []
  }));

  return res.json({
    success: true,
    roles
  });
});

// ==========================================
// GET /users?search=
// Pesquisar utilizadores ativos.
// ==========================================

router.get("/users", async (req, res) => {
  try {
    const search = String(req.query.search || "")
      .trim()
      .slice(0, 100);

    const query = {
      isActive: true,
      role: {
        $nin: ADMIN_ROLES
      }
    };

    if (search) {
      const safeSearch = escapeRegex(search);

      query.$or = [
        {
          name: {
            $regex: safeSearch,
            $options: "i"
          }
        },
        {
          email: {
            $regex: safeSearch,
            $options: "i"
          }
        }
      ];
    }

    const users = await User.find(query)
      .select("_id name email role healthRoles healthPermissions isActive")
      .sort({ name: 1 })
      .limit(50)
      .lean();

    return res.json({
      success: true,
      total: users.length,
      users: users.map(user => {
        const roles = getEffectiveHealthRoles(user);

        return {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          healthRoles: roles,
          healthPermissions: getPermissionsFromHealthRoles(roles),
          isActive: user.isActive
        };
      })
    });

  } catch (error) {
    console.error(
      "Erro ao pesquisar utilizadores da Tele Saúde:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível pesquisar os utilizadores."
    });
  }
});

// ==========================================
// GET /users/:userId
// Consultar funções de um utilizador.
// ==========================================

router.get("/users/:userId", async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador de utilizador inválido."
      });
    }

    const user = await User.findById(userId)
      .select("_id name email role healthRoles healthPermissions isActive")
      .lean();

    if (!user || !user.isActive) {
      return res.status(404).json({
        success: false,
        message: "Utilizador não encontrado."
      });
    }

    if (ADMIN_ROLES.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Não é permitido gerir funções de contas administrativas."
      });
    }

    return res.json({
      success: true,
      user: serializeHealthUser(user)
    });

  } catch (error) {
    console.error(
      "Erro ao consultar funções do utilizador:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar as funções."
    });
  }
});

// ==========================================
// PATCH /users/:userId/roles
//
// Atribuir ou atualizar funções.
// As permissões são sempre calculadas
// pelo servidor.
// ==========================================

router.patch("/users/:userId/roles", async (req, res) => {
  try {
    const { userId } = req.params;
    const { roles } = req.body;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador de utilizador inválido."
      });
    }

    const validation = validateRoles(roles);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message
      });
    }

    const user = await User.findById(userId);

    if (!user || !user.isActive) {
      return res.status(404).json({
        success: false,
        message: "Utilizador não encontrado ou inactivo."
      });
    }

    // Não permitir alterações em contas administrativas.
    if (ADMIN_ROLES.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Não é permitido alterar funções de contas administrativas."
      });
    }

    const requestedRoles = new Set(validation.roles);

    // Preservar a função principal das contas antigas.
    // Exemplo: uma conta antiga de técnico continua técnica.
    if (LEGACY_HEALTH_ROLES.includes(user.role)) {
      requestedRoles.add(user.role);
    }

    const finalRoles = [...requestedRoles];

    // Uma função de profissional exige perfil profissional ativo.
    if (finalRoles.includes("health_professional")) {
      const hasProfessionalProfile =
        await validateProfessionalProfile(user._id);

      if (!hasProfessionalProfile) {
        return res.status(409).json({
          success: false,
          code: "HEALTH_PROFESSIONAL_PROFILE_REQUIRED",
          message: "Este utilizador não possui um perfil profissional de saúde activo."
        });
      }
    }

    // Uma função de técnico exige registo de técnico ativo.
    // O registo deve ser criado previamente na gestão do laboratório.
    if (finalRoles.includes("laboratory_technician")) {
      const hasTechnicianProfile =
        await validateTechnicianProfile(user._id);

      if (!hasTechnicianProfile) {
        return res.status(409).json({
          success: false,
          code: "LABORATORY_TECHNICIAN_PROFILE_REQUIRED",
          message: "Este utilizador ainda não possui um perfil activo de técnico de laboratório. Cria primeiro o registo na gestão de técnicos."
        });
      }
    }

    const calculatedPermissions =
      getPermissionsFromHealthRoles(finalRoles);

    user.healthRoles = finalRoles;
    user.healthPermissions = calculatedPermissions;

    await user.save();

    return res.json({
      success: true,
      message: "Funções da Tele Saúde actualizadas com sucesso.",
      user: serializeHealthUser(user)
    });

  } catch (error) {
    console.error(
      "Erro ao actualizar funções da Tele Saúde:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível actualizar as funções do utilizador."
    });
  }
});

export default router;
