
import { Router } from "express";
import mongoose from "mongoose";

import { authenticate } from "../middleware/auth.js";
import HealthProfessional from "../models/HealthProfessional.js";
import HealthSpecialty from "../models/HealthSpecialty.js";

const router = Router();

// Todas as operações exigem uma conta autenticada.
// Não há restrição por função: estudante, formador,
// administrador, cliente e profissional podem pesquisar.

router.use(authenticate);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializePublicProfessional(profile) {
  return {
    id: String(profile._id),
    publicName: profile.publicName,
    profession: profile.profession,
    specialty: profile.specialty || null,
    subSpecialty: profile.subSpecialty || "",
    biography: profile.biography || "",
    yearsOfExperience: profile.yearsOfExperience || 0,
    education: profile.education || [],
    languages: profile.languages || [],
    consultationModes: profile.consultationModes || [],
    consultationFee: profile.consultationFee || 0,
    currency: profile.currency || "AOA",
    province: profile.province || "",
    city: profile.city || "",
    profileImageUrl: profile.profileImageUrl || ""
  };
}

// ==========================================
// PESQUISAR PROFISSIONAIS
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

    const q = String(req.query.q || "")
      .trim()
      .slice(0, 100);

    if (q) {
      const search = new RegExp(
        escapeRegex(q),
        "i"
      );

      filter.$or = [
        { publicName: search },
        { profession: search },
        { subSpecialty: search },
        { biography: search },
        { province: search },
        { city: search }
      ];
    }

    if (req.query.province) {
      filter.province = new RegExp(
        `^${escapeRegex(String(req.query.province).trim())}$`,
        "i"
      );
    }

    if (req.query.city) {
      filter.city = new RegExp(
        `^${escapeRegex(String(req.query.city).trim())}$`,
        "i"
      );
    }

    if (req.query.mode) {
      if (!["online", "in_person"].includes(req.query.mode)) {
        return res.status(400).json({
          success: false,
          message: "Modalidade de consulta inválida."
        });
      }

      filter.consultationModes = req.query.mode;
    }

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

    const [profiles, total] = await Promise.all([
      HealthProfessional.find(filter)
        .select(
          "publicName profession specialty subSpecialty biography yearsOfExperience education languages consultationModes consultationFee currency province city profileImageUrl"
        )
        .populate("specialty", "name slug icon")
        .sort({ publicName: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      HealthProfessional.countDocuments(filter)
    ]);

    return res.json({
      success: true,

      professionals: profiles.map(
        serializePublicProfessional
      ),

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
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível pesquisar profissionais."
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
      .select(
        "publicName profession specialty subSpecialty biography yearsOfExperience education languages consultationModes consultationFee currency province city profileImageUrl"
      )
      .populate("specialty", "name slug icon")
      .lean();

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Profissional não encontrado ou não disponível."
      });
    }

    return res.json({
      success: true,
      professional: serializePublicProfessional(profile)
    });

  } catch (error) {
    console.error(
      "Erro ao consultar perfil público:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível carregar o perfil profissional."
    });
  }
});

export default router;
