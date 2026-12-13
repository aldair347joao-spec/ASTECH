
import { Router } from "express";
import mongoose from "mongoose";

import HealthProfessional from "../models/HealthProfessional.js";
import HealthProfessionalApplication from "../models/HealthProfessionalApplication.js";
import HealthAvailability from "../models/HealthAvailability.js";
import User from "../models/User.js";

import {
  authenticate,
  authorize
} from "../middleware/auth.js";

const router = Router();

router.use(authenticate);
router.use(authorize("super_admin"));

// ==========================================
// SERIALIZAR DISPONIBILIDADE
// ==========================================

function serializeAvailability(availability) {
  if (!availability) {
    return {
      available: false,
      timezone: "Africa/Luanda",
      weeklySchedule: [],
      slotDurationMinutes: 30,
      minimumNoticeHours: 2,
      bookingWindowDays: 30,
      isAcceptingAppointments: false,
      updatedAt: null
    };
  }

  return {
    available: Boolean(
      availability.isAcceptingAppointments
    ),

    timezone: availability.timezone || "Africa/Luanda",

    weeklySchedule: (
      availability.weeklySchedule || []
    ).map(day => ({
      dayOfWeek: day.dayOfWeek,
      enabled: Boolean(day.enabled),

      intervals: (day.intervals || []).map(interval => ({
        start: interval.start,
        end: interval.end
      }))
    })),

    slotDurationMinutes:
      availability.slotDurationMinutes ?? 30,

    minimumNoticeHours:
      availability.minimumNoticeHours ?? 2,

    bookingWindowDays:
      availability.bookingWindowDays ?? 30,

    isAcceptingAppointments:
      Boolean(availability.isAcceptingAppointments),

    updatedAt: availability.updatedAt || null
  };
}

// ==========================================
// SERIALIZAR PERFIL PARA ADMINISTRAÇÃO
// ==========================================

function serializeProfessional(
  profile,
  availability = null
) {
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

    education: profile.education || [],
    languages: profile.languages || [],

    consultationModes: profile.consultationModes || [],
    consultationFee: profile.consultationFee ?? 0,
    currency: profile.currency || "AOA",

    province: profile.province || "",
    city: profile.city || "",

    workplaceName: profile.workplaceName || "",
    workplaceType: profile.workplaceType || "",
    workplaceAddress: profile.workplaceAddress || "",
    workplaceProvince: profile.workplaceProvince || "",
    workplaceCity: profile.workplaceCity || "",
    workplacePhone: profile.workplacePhone || "",
    workplaceWebsite: profile.workplaceWebsite || "",

    profileImageUrl,

    hasProfilePhoto: Boolean(
      profile.profileImageStorageKey ||
      profile.profileImageUrl
    ),

    // Agenda e disponibilidade atualizadas
    availability: serializeAvailability(availability),

    isPublished: Boolean(profile.isPublished),
    status: profile.status || "active",

    applicationStatus: application.status || "unknown",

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

    // Consultar todas as agendas desta página numa operação.
    const professionalIds = profiles.map(
      profile => profile._id
    );

    const availabilities = professionalIds.length
      ? await HealthAvailability.find({
          professional: { $in: professionalIds }
        }).lean()
      : [];

    const availabilityMap = new Map(
      availabilities.map(item => [
        String(item.professional),
        item
      ])
    );

    const professionals = profiles.map(profile => {
      const availability = availabilityMap.get(
        String(profile._id)
      ) || null;

      return serializeProfessional(
        profile,
        availability
      );
    });

    return res.json({
      success: true,

      professionals,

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
      error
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

    const availability = await HealthAvailability.findOne({
      professional: profile._id
    }).lean();

    return res.json({
      success: true,

      professional: serializeProfessional(
        profile,
        availability
      )
    });

  } catch (error) {
    console.error(
      "Erro ao consultar profissional:",
      error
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
        error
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
        error
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível alterar o estado do profissional."
      });
    }
  }
);

export default router;
