
import { Router } from "express";
import mongoose from "mongoose";

import HealthProfessional from "../models/HealthProfessional.js";
import HealthProfessionalApplication from "../models/HealthProfessionalApplication.js";
import User from "../models/User.js";

import {
  authenticate,
  authorize
} from "../middleware/auth.js";

const router = Router();

router.use(authenticate);
router.use(authorize("super_admin"));

// ==========================================
// SERIALIZAR PERFIL PARA ADMINISTRAÇÃO
// ==========================================

function serializeProfessional(profile) {
  const application = profile.application || {};
  const user =
    profile.user && typeof profile.user === "object"
      ? profile.user
      : null;

  const professionalId = String(profile._id);

  const profileImageUrl = profile.profileImageStorageKey
    ? `/api/health-professional-profile/${professionalId}/photo`
    : profile.profileImageUrl || "";

  return {
    id: professionalId,

    userId: String(
      user?._id || profile.user || ""
    ),

    publicName: profile.publicName || "",
    profession: profile.profession || "",

    specialty: profile.specialty || null,
    subSpecialty: profile.subSpecialty || "",

    biography: profile.biography || "",
    yearsOfExperience: profile.yearsOfExperience ?? 0,

    // Formação e idiomas
    education: profile.education || [],
    languages: profile.languages || [],

    // Consultas
    consultationModes: profile.consultationModes || [],
    consultationFee: profile.consultationFee ?? 0,
    currency: profile.currency || "AOA",

    // Localização
    province: profile.province || "",
    city: profile.city || "",

    // Local de trabalho
    workplaceName: profile.workplaceName || "",
    workplaceType: profile.workplaceType || "",
    workplaceAddress: profile.workplaceAddress || "",
    workplaceProvince: profile.workplaceProvince || "",
    workplaceCity: profile.workplaceCity || "",
    workplacePhone: profile.workplacePhone || "",
    workplaceWebsite: profile.workplaceWebsite || "",

    // Fotografia
    profileImageUrl,
    hasProfilePhoto: Boolean(
      profile.profileImageStorageKey ||
      profile.profileImageUrl
    ),

    // Publicação e estado
    isPublished: Boolean(profile.isPublished),
    status: profile.status || "active",

    applicationStatus: application.status || "unknown",

    // Dados da conta
    account: user
      ? {
          name: user.name || "",
          email: user.email || "",
          role: user.role || "",
          isActive: Boolean(user.isActive)
        }
      : null,

    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt
  };
}

// ==========================================
// LISTAR PROFISSIONAIS
// ==========================================

router.get("/", async (req, res) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(req.query.limit, 10) || 20
      )
    );

    const filter = {};

    if (["active", "suspended"].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    if (["true", "false"].includes(req.query.published)) {
      filter.isPublished = req.query.published === "true";
    }

    const q = String(req.query.q || "")
      .trim()
      .slice(0, 100);

    if (q) {
      const escaped = q.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      const search = new RegExp(escaped, "i");

      filter.$or = [
        { publicName: search },
        { profession: search },
        { subSpecialty: search },
        { province: search },
        { city: search },
        { workplaceName: search },
        { workplaceAddress: search },
        { workplaceProvince: search },
        { workplaceCity: search }
      ];
    }

    const [profiles, total] = await Promise.all([
      HealthProfessional.find(filter)
        .populate("specialty", "name slug icon")
        .populate("application", "status")
        .populate("user", "name email role isActive")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      HealthProfessional.countDocuments(filter)
    ]);

    return res.json({
      success: true,

      professionals: profiles.map(serializeProfessional),

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error(
      "Erro ao listar profissionais:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível carregar os profissionais."
    });
  }
});

// ==========================================
// CONSULTAR UM PROFISSIONAL
// ==========================================

router.get("/:professionalId", async (req, res) => {
  try {
    const { professionalId } = req.params;

    if (!mongoose.isValidObjectId(professionalId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador inválido."
      });
    }

    const profile = await HealthProfessional.findById(
      professionalId
    )
      .populate("specialty", "name slug icon")
      .populate("application", "status")
      .populate("user", "name email role isActive")
      .lean();

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Profissional não encontrado."
      });
    }

    return res.json({
      success: true,
      professional: serializeProfessional(profile)
    });

  } catch (error) {
    console.error(
      "Erro ao consultar profissional:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar o profissional."
    });
  }
});

// ==========================================
// PUBLICAR OU RETIRAR DO DIRETÓRIO
// ==========================================

router.patch(
  "/:professionalId/publication",
  async (req, res) => {
    try {
      const { professionalId } = req.params;
      const { isPublished } = req.body || {};

      if (!mongoose.isValidObjectId(professionalId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador inválido."
        });
      }

      if (typeof isPublished !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "Indica se o perfil deve ser publicado ou retirado."
        });
      }

      const profile = await HealthProfessional.findById(
        professionalId
      );

      if (!profile) {
        return res.status(404).json({
          success: false,
          message: "Profissional não encontrado."
        });
      }

      if (isPublished) {
        const application =
          await HealthProfessionalApplication.findById(
            profile.application
          ).select("status");

        if (!application || application.status !== "approved") {
          return res.status(409).json({
            success: false,
            message: "Só é possível publicar profissionais com candidatura aprovada."
          });
        }

        const user = await User.findById(profile.user)
          .select("role isActive");

        if (
          !user ||
          user.role !== "health_professional" ||
          !user.isActive
        ) {
          return res.status(409).json({
            success: false,
            message: "A conta do profissional não está ativa ou habilitada."
          });
        }

        if (profile.status !== "active") {
          return res.status(409).json({
            success: false,
            message: "Reativa o perfil antes de o publicar."
          });
        }
      }

      profile.isPublished = isPublished;

      await profile.save();

      return res.json({
        success: true,
        message: isPublished
          ? "Profissional publicado no diretório com sucesso."
          : "Profissional retirado do diretório com sucesso.",

        professional: {
          id: String(profile._id),
          publicName: profile.publicName,
          isPublished: profile.isPublished,
          status: profile.status
        }
      });

    } catch (error) {
      console.error(
        "Erro ao alterar publicação:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível alterar a publicação."
      });
    }
  }
);

// ==========================================
// SUSPENDER OU REATIVAR PERFIL
// ==========================================

router.patch(
  "/:professionalId/status",
  async (req, res) => {
    try {
      const { professionalId } = req.params;
      const { status } = req.body || {};

      if (!mongoose.isValidObjectId(professionalId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador inválido."
        });
      }

      if (!["active", "suspended"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Estado inválido."
        });
      }

      const profile = await HealthProfessional.findById(
        professionalId
      );

      if (!profile) {
        return res.status(404).json({
          success: false,
          message: "Profissional não encontrado."
        });
      }

      profile.status = status;

      // Um perfil suspenso nunca permanece publicado.
      if (status === "suspended") {
        profile.isPublished = false;
      }

      await profile.save();

      return res.json({
        success: true,

        message: status === "suspended"
          ? "Profissional suspenso e retirado do diretório."
          : "Perfil profissional reativado. A publicação continua sujeita à aprovação administrativa.",

        professional: {
          id: String(profile._id),
          status: profile.status,
          isPublished: profile.isPublished
        }
      });

    } catch (error) {
      console.error(
        "Erro ao alterar estado do profissional:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível alterar o estado do profissional."
      });
    }
  }
);

export default router;
