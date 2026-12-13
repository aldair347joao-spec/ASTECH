
import { Router } from "express";
import mongoose from "mongoose";

import { authenticate } from "../middleware/auth.js";
import HealthProfessional from "../models/HealthProfessional.js";
import HealthSpecialty from "../models/HealthSpecialty.js";
import HealthAvailability from "../models/HealthAvailability.js";

const router = Router();

router.use(authenticate);

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeAvailability(availability) {
  if (!availability) {
    return {
      available: false,
      timezone: "Africa/Luanda",
      weeklySchedule: [],
      slotDurationMinutes: 30,
      minimumNoticeHours: 2,
      bookingWindowDays: 30,
      isAcceptingAppointments: false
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

function serializePublicProfessional(profile, availability = null) {
  let profileImageUrl = profile.profileImageUrl || "";

  if (profile.profileImageStorageKey) {
    const version = profile.updatedAt
      ? new Date(profile.updatedAt).getTime()
      : Date.now();

    profileImageUrl =
      `/api/health-professional-profile/${profile._id}/photo?v=${version}`;
  }

  const province =
    profile.province ||
    profile.workplaceProvince ||
    "";

  const city =
    profile.city ||
    profile.workplaceCity ||
    "";

  return {
    id: String(profile._id),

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

    province,
    city,

    professionalProvince: profile.province || "",
    professionalCity: profile.city || "",

    workplaceName: profile.workplaceName || "",
    workplaceType: profile.workplaceType || "",
    workplaceAddress: profile.workplaceAddress || "",
    workplaceProvince: profile.workplaceProvince || "",
    workplaceCity: profile.workplaceCity || "",
    workplacePhone: profile.workplacePhone || "",
    workplaceWebsite: profile.workplaceWebsite || "",

    profileImageUrl,

    // Disponibilidade e agenda
    availability: serializeAvailability(availability),

    updatedAt: profile.updatedAt || null
  };
}

// ==========================================
// CAMPOS UTILIZADOS NAS CONSULTAS
// ==========================================

const SELECTED_FIELDS = [
  "publicName",
  "profession",
  "specialty",
  "subSpecialty",
  "biography",
  "yearsOfExperience",
  "education",
  "languages",
  "consultationModes",
  "consultationFee",
  "currency",
  "province",
  "city",
  "profileImageUrl",
  "profileImageStorageKey",
  "workplaceName",
  "workplaceType",
  "workplaceAddress",
  "workplaceProvince",
  "workplaceCity",
  "workplacePhone",
  "workplaceWebsite",
  "updatedAt"
].join(" ");

// ==========================================
// PESQUISAR PROFISSIONAIS PUBLICADOS
// DISPONÍVEL PARA TODAS AS CONTAS
// ==========================================

router.get("/", async (req, res) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      30,
      Math.max(
        1,
        Number.parseInt(req.query.limit, 10) || 12
      )
    );

    const filter = {
      isPublished: true,
      status: "active"
    };

    const conditions = [];

    // PESQUISA GERAL

    const q = String(req.query.q || "")
      .trim()
      .slice(0, 100);

    if (q) {
      const search = new RegExp(
        escapeRegex(q),
        "i"
      );

      conditions.push({
        $or: [
          { publicName: search },
          { profession: search },
          { subSpecialty: search },
          { biography: search },
          { province: search },
          { city: search },
          { workplaceName: search },
          { workplaceAddress: search },
          { workplaceProvince: search },
          { workplaceCity: search }
        ]
      });
    }

    // FILTRO POR PROVÍNCIA

    if (req.query.province) {
      const province = new RegExp(
        `^${escapeRegex(String(req.query.province).trim())}$`,
        "i"
      );

      conditions.push({
        $or: [
          { province },
          { workplaceProvince: province }
        ]
      });
    }

    // FILTRO POR CIDADE

    if (req.query.city) {
      const city = new RegExp(
        `^${escapeRegex(String(req.query.city).trim())}$`,
        "i"
      );

      conditions.push({
        $or: [
          { city },
          { workplaceCity: city }
        ]
      });
    }

    // FILTRO POR PROVÍNCIA DO ESTABELECIMENTO

    if (req.query.workplaceProvince) {
      filter.workplaceProvince = new RegExp(
        `^${escapeRegex(String(req.query.workplaceProvince).trim())}$`,
        "i"
      );
    }

    // FILTRO POR CIDADE DO ESTABELECIMENTO

    if (req.query.workplaceCity) {
      filter.workplaceCity = new RegExp(
        `^${escapeRegex(String(req.query.workplaceCity).trim())}$`,
        "i"
      );
    }

    // MODALIDADE DE CONSULTA

    if (req.query.mode) {
      if (
        !["online", "in_person"].includes(req.query.mode)
      ) {
        return res.status(400).json({
          success: false,
          message: "Modalidade de consulta inválida."
        });
      }

      filter.consultationModes = req.query.mode;
    }

    // ESPECIALIDADE

    if (req.query.specialty) {
      const specialty = await HealthSpecialty.findOne({
        slug: String(req.query.specialty).trim(),
        isActive: true
      })
        .select("_id")
        .lean();

      if (!specialty) {
        return res.json({
          success: true,
          professionals: [],
          pagination: {
            page,
            limit,
            total: 0,
            totalPages: 0
          }
        });
      }

      filter.specialty = specialty._id;
    }

    if (conditions.length > 0) {
      filter.$and = conditions;
    }

    // CONSULTAR PERFIS ATUAIS

    const [profiles, total] = await Promise.all([
      HealthProfessional.find(filter)
        .select(SELECTED_FIELDS)
        .populate("specialty", "name slug icon")
        .sort({ publicName: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      HealthProfessional.countDocuments(filter)
    ]);

    // CONSULTAR AS AGENDAS DOS PROFISSIONAIS
    // Uma única consulta para todos os profissionais da página.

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

      return serializePublicProfessional(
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
      "Erro ao pesquisar profissionais:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível pesquisar os profissionais."
    });
  }
});

// ==========================================
// CONSULTAR PERFIL PÚBLICO INDIVIDUAL
// ==========================================

router.get("/:professionalId", async (req, res) => {
  try {
    const { professionalId } = req.params;

    if (!mongoose.isValidObjectId(professionalId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador de profissional inválido."
      });
    }

    const profile = await HealthProfessional.findOne({
      _id: professionalId,
      isPublished: true,
      status: "active"
    })
      .select(SELECTED_FIELDS)
      .populate("specialty", "name slug icon")
      .lean();

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Profissional não encontrado ou não disponível."
      });
    }

    // Consultar a agenda guardada na coleção própria.

    const availability = await HealthAvailability.findOne({
      professional: profile._id
    }).lean();

    return res.json({
      success: true,

      professional: serializePublicProfessional(
        profile,
        availability
      )
    });

  } catch (error) {
    console.error(
      "Erro ao consultar perfil público:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível carregar o perfil profissional."
    });
  }
});

export default router;
