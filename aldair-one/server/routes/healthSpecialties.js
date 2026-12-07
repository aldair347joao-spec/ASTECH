
import { Router } from "express";
import mongoose from "mongoose";

import HealthSpecialty from "../models/HealthSpecialty.js";

import {
  authenticate,
  authorize
} from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

function cleanText(value, maxLength) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

function createSlug(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 140);
}

// ==========================================
// LISTAR ESPECIALIDADES ATIVAS
// ==========================================

router.get("/", async (req, res) => {
  try {
    const specialties = await HealthSpecialty.find({
      isActive: true
    })
      .select("name slug description icon displayOrder")
      .sort({
        displayOrder: 1,
        name: 1
      })
      .lean();

    return res.json({
      success: true,
      specialties
    });

  } catch (error) {
    console.error(
      "Erro ao listar especialidades:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível carregar as especialidades."
    });
  }
});

// ==========================================
// LISTAR TODAS AS ESPECIALIDADES
// APENAS SUPER ADMIN
// ==========================================

router.get(
  "/admin/all",
  authorize("super_admin"),
  async (req, res) => {
    try {
      const specialties = await HealthSpecialty.find()
        .sort({
          displayOrder: 1,
          name: 1
        })
        .lean();

      return res.json({
        success: true,
        specialties
      });

    } catch (error) {
      console.error(
        "Erro ao consultar especialidades:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível consultar as especialidades."
      });
    }
  }
);

// ==========================================
// CRIAR ESPECIALIDADE
// APENAS SUPER ADMIN
// ==========================================

router.post(
  "/",
  authorize("super_admin"),
  async (req, res) => {
    try {
      const name = cleanText(req.body.name, 120);
      const description = cleanText(
        req.body.description,
        500
      );

      const icon = cleanText(
        req.body.icon || "stethoscope",
        60
      );

      const displayOrder =
        req.body.displayOrder === undefined
          ? 0
          : Number(req.body.displayOrder);

      if (name.length < 2) {
        return res.status(400).json({
          success: false,
          message: "O nome da especialidade é obrigatório."
        });
      }

      if (
        !Number.isInteger(displayOrder) ||
        displayOrder < 0 ||
        displayOrder > 10000
      ) {
        return res.status(400).json({
          success: false,
          message: "A ordem de apresentação é inválida."
        });
      }

      const slug = createSlug(name);

      if (!slug) {
        return res.status(400).json({
          success: false,
          message: "Não foi possível gerar o identificador."
        });
      }

      const existing = await HealthSpecialty.findOne({
        $or: [
          { name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } },
          { slug }
        ]
      });

      if (existing) {
        return res.status(409).json({
          success: false,
          message: "Esta especialidade já está cadastrada."
        });
      }

      const specialty = await HealthSpecialty.create({
        name,
        slug,
        description,
        icon,
        displayOrder,
        isActive: true
      });

      return res.status(201).json({
        success: true,
        message: "Especialidade criada com sucesso.",
        specialty
      });

    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "Esta especialidade já existe."
        });
      }

      console.error(
        "Erro ao criar especialidade:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível criar a especialidade."
      });
    }
  }
);

// ==========================================
// ATUALIZAR ESPECIALIDADE
// APENAS SUPER ADMIN
// ==========================================

router.patch(
  "/:specialtyId",
  authorize("super_admin"),
  async (req, res) => {
    try {
      const { specialtyId } = req.params;

      if (!mongoose.isValidObjectId(specialtyId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador inválido."
        });
      }

      const specialty = await HealthSpecialty.findById(
        specialtyId
      );

      if (!specialty) {
        return res.status(404).json({
          success: false,
          message: "Especialidade não encontrada."
        });
      }

      if (req.body.name !== undefined) {
        const name = cleanText(req.body.name, 120);

        if (name.length < 2) {
          return res.status(400).json({
            success: false,
            message: "O nome da especialidade é inválido."
          });
        }

        const slug = createSlug(name);

        const duplicate = await HealthSpecialty.findOne({
          _id: { $ne: specialtyId },
          $or: [
            { name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } },
            { slug }
          ]
        });

        if (duplicate) {
          return res.status(409).json({
            success: false,
            message: "Já existe outra especialidade com esse nome."
          });
        }

        specialty.name = name;
        specialty.slug = slug;
      }

      if (req.body.description !== undefined) {
        specialty.description = cleanText(
          req.body.description,
          500
        );
      }

      if (req.body.icon !== undefined) {
        specialty.icon = cleanText(
          req.body.icon,
          60
        );
      }

      if (req.body.displayOrder !== undefined) {
        const displayOrder = Number(
          req.body.displayOrder
        );

        if (
          !Number.isInteger(displayOrder) ||
          displayOrder < 0 ||
          displayOrder > 10000
        ) {
          return res.status(400).json({
            success: false,
            message: "A ordem de apresentação é inválida."
          });
        }

        specialty.displayOrder = displayOrder;
      }

      if (req.body.isActive !== undefined) {
        if (typeof req.body.isActive !== "boolean") {
          return res.status(400).json({
            success: false,
            message: "O estado da especialidade é inválido."
          });
        }

        specialty.isActive = req.body.isActive;
      }

      await specialty.save();

      return res.json({
        success: true,
        message: "Especialidade atualizada com sucesso.",
        specialty
      });

    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "Já existe uma especialidade com estes dados."
        });
      }

      console.error(
        "Erro ao atualizar especialidade:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível atualizar a especialidade."
      });
    }
  }
);

export default router;
