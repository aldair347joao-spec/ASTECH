
import express from "express";
import mongoose from "mongoose";

import HealthProfessional from "../models/HealthProfessional.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = express.Router();

const BUCKET_NAME = "healthProfessionalPhotos";
const MAX_IMAGE_SIZE = 3 * 1024 * 1024;

function getBucket() {
  if (!mongoose.connection.db) {
    throw new Error("MongoDB não está disponível.");
  }

  return new mongoose.mongo.GridFSBucket(
    mongoose.connection.db,
    { bucketName: BUCKET_NAME }
  );
}

function cleanText(value, maxLength = 250) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function validateImage(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return false;
  }

  if (mimeType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (mimeType === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
      )
    );
  }

  if (mimeType === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }

  return false;
}

async function deleteStoredPhoto(storageKey) {
  if (!storageKey || !mongoose.connection.db) return;

  try {
    const bucket = getBucket();

    await bucket.delete(
      new mongoose.Types.ObjectId(storageKey)
    );
  } catch (error) {
    console.error(
      "Erro ao remover fotografia antiga:",
      error.message
    );
  }
}

// ==========================================
// FOTOGRAFIA PÚBLICA DO DIRETÓRIO
// Apenas profissionais publicados e ativos
// ==========================================

router.get("/:professionalId/photo", async (req, res, next) => {
  try {
    const { professionalId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(professionalId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador inválido."
      });
    }

    const professional = await HealthProfessional.findById(
      professionalId
    );

    if (
      !professional ||
      !professional.isPublished ||
      professional.status !== "active"
    ) {
      return next();
    }

    if (!professional.profileImageStorageKey) {
      return res.status(404).json({
        success: false,
        message: "Fotografia não disponível."
      });
    }

    const fileId = new mongoose.Types.ObjectId(
      professional.profileImageStorageKey
    );

    const bucket = getBucket();

    const files = await bucket.find({
      _id: fileId
    }).toArray();

    if (!files.length) {
      return res.status(404).json({
        success: false,
        message: "Fotografia não encontrada."
      });
    }

    res.set(
      "Content-Type",
      professional.profileImageMimeType ||
        files[0].contentType ||
        "application/octet-stream"
    );

    res.set("Cache-Control", "public, max-age=3600");
    res.set("X-Content-Type-Options", "nosniff");

    // Permite apresentar imagens da API no domínio do frontend.
    res.set(
      "Cross-Origin-Resource-Policy",
      "cross-origin"
    );

    const stream = bucket.openDownloadStream(fileId);

    stream.on("error", (error) => {
      console.error(
        "Erro ao ler fotografia pública:",
        error
      );

      if (!res.headersSent) {
        res.status(404).end();
      } else {
        res.destroy(error);
      }
    });

    return stream.pipe(res);

  } catch (error) {
    console.error(
      "Erro ao consultar fotografia pública:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar a fotografia."
    });
  }
});

// A partir daqui, todas as rotas exigem autenticação.
router.use(authenticate);

// ==========================================
// CONSULTAR PERFIL PROFISSIONAL
// ==========================================

router.get(
  "/my-profile",
  authorize("health_professional"),
  async (req, res) => {
    try {
      const professional = await HealthProfessional.findOne({
        user: req.user._id
      }).populate("specialty", "name slug icon");

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      const profileImageUrl = professional.profileImageStorageKey
        ? `/api/health-professional-profile/${professional._id}/photo`
        : professional.profileImageUrl || "";

      return res.json({
        success: true,

        profile: {
          id: String(professional._id),

          publicName: professional.publicName || "",
          profession: professional.profession || "",

          specialty: professional.specialty || null,
          subSpecialty: professional.subSpecialty || "",

          biography: professional.biography || "",
          yearsOfExperience: professional.yearsOfExperience || 0,

          education: professional.education || [],
          languages: professional.languages || [],

          consultationModes:
            professional.consultationModes || [],

          consultationFee: professional.consultationFee || 0,
          currency: professional.currency || "AOA",

          province: professional.province || "",
          city: professional.city || "",

          workplaceName: professional.workplaceName || "",
          workplaceType: professional.workplaceType || "",
          workplaceAddress: professional.workplaceAddress || "",
          workplaceProvince: professional.workplaceProvince || "",
          workplaceCity: professional.workplaceCity || "",
          workplacePhone: professional.workplacePhone || "",
          workplaceWebsite: professional.workplaceWebsite || "",

          profileImageUrl,

          isPublished: professional.isPublished,
          status: professional.status
        }
      });

    } catch (error) {
      console.error(
        "Erro ao consultar perfil profissional:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível carregar o perfil profissional."
      });
    }
  }
);

// ==========================================
// ATUALIZAR LOCAL DE TRABALHO
// ==========================================

router.patch(
  "/my-profile/workplace",
  authorize("health_professional"),
  async (req, res) => {
    try {
      const professional = await HealthProfessional.findOne({
        user: req.user._id
      });

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      const allowedTypes = [
        "",
        "hospital",
        "clinic",
        "health_center",
        "private_practice",
        "other"
      ];

      const workplaceType = cleanText(
        req.body.workplaceType,
        30
      );

      if (!allowedTypes.includes(workplaceType)) {
        return res.status(400).json({
          success: false,
          message: "Tipo de estabelecimento inválido."
        });
      }

      const website = cleanText(
        req.body.workplaceWebsite,
        300
      );

      if (website) {
        try {
          const parsed = new URL(website);

          if (parsed.protocol !== "https:") {
            throw new Error("URL inválida");
          }
        } catch {
          return res.status(400).json({
            success: false,
            message: "O website deve ser um endereço HTTPS válido."
          });
        }
      }

      professional.workplaceName = cleanText(
        req.body.workplaceName,
        180
      );

      professional.workplaceType = workplaceType;

      professional.workplaceAddress = cleanText(
        req.body.workplaceAddress,
        250
      );

      professional.workplaceProvince = cleanText(
        req.body.workplaceProvince,
        100
      );

      professional.workplaceCity = cleanText(
        req.body.workplaceCity,
        100
      );

      professional.workplacePhone = cleanText(
        req.body.workplacePhone,
        30
      );

      professional.workplaceWebsite = website;

      await professional.save();

      return res.json({
        success: true,
        message: "Dados do local de trabalho atualizados.",

        workplace: {
          workplaceName: professional.workplaceName,
          workplaceType: professional.workplaceType,
          workplaceAddress: professional.workplaceAddress,
          workplaceProvince: professional.workplaceProvince,
          workplaceCity: professional.workplaceCity,
          workplacePhone: professional.workplacePhone,
          workplaceWebsite: professional.workplaceWebsite
        }
      });

    } catch (error) {
      console.error(
        "Erro ao atualizar local de trabalho:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível atualizar os dados do local de trabalho."
      });
    }
  }
);

// ==========================================
// CARREGAR FOTOGRAFIA DE PERFIL
// ==========================================

router.post(
  "/my-profile/photo",
  authorize("health_professional"),
  async (req, res) => {
    try {
      const professional = await HealthProfessional.findOne({
        user: req.user._id
      });

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      const { data, mimeType } = req.body || {};

      if (typeof data !== "string" || !data) {
        return res.status(400).json({
          success: false,
          message: "Envie a fotografia em formato base64."
        });
      }

      const match = data.match(
        /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i
      );

      const detectedMime = match
        ? match[1].toLowerCase()
        : mimeType;

      const base64 = match
        ? match[2]
        : data;

      if (
        !["image/jpeg", "image/png", "image/webp"].includes(
          detectedMime
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Formato não permitido. Utilize JPG, PNG ou WebP."
        });
      }

      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
        return res.status(400).json({
          success: false,
          message: "Dados da fotografia inválidos."
        });
      }

      const buffer = Buffer.from(base64, "base64");

      if (
        buffer.length > MAX_IMAGE_SIZE ||
        !validateImage(buffer, detectedMime)
      ) {
        return res.status(400).json({
          success: false,
          message: "Fotografia inválida ou superior a 3 MB."
        });
      }

      const bucket = getBucket();

      const uploadStream = bucket.openUploadStream(
        `professional-${professional._id}-${Date.now()}`,
        {
          contentType: detectedMime,
          metadata: {
            professionalId: professional._id.toString()
          }
        }
      );

      const newFileId = await new Promise(
        (resolve, reject) => {
          uploadStream.on("error", reject);

          uploadStream.on("finish", () => {
            resolve(uploadStream.id);
          });

          uploadStream.end(buffer);
        }
      );

      const oldStorageKey =
        professional.profileImageStorageKey;

      try {
        professional.profileImageStorageKey =
          newFileId.toString();

        professional.profileImageMimeType =
          detectedMime;

        professional.profileImageUrl = "";

        await professional.save();

      } catch (error) {
        await deleteStoredPhoto(newFileId.toString());
        throw error;
      }

      if (
        oldStorageKey &&
        oldStorageKey !== newFileId.toString()
      ) {
        await deleteStoredPhoto(oldStorageKey);
      }

      return res.json({
        success: true,
        message: "Fotografia de perfil atualizada.",

        profileImageUrl:
          `/api/health-professional-profile/${professional._id}/photo`
      });

    } catch (error) {
      console.error(
        "Erro ao carregar fotografia:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível guardar a fotografia."
      });
    }
  }
);

// ==========================================
// REMOVER FOTOGRAFIA DE PERFIL
// ==========================================

router.delete(
  "/my-profile/photo",
  authorize("health_professional"),
  async (req, res) => {
    try {
      const professional = await HealthProfessional.findOne({
        user: req.user._id
      });

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      const oldStorageKey =
        professional.profileImageStorageKey;

      professional.profileImageStorageKey = "";
      professional.profileImageMimeType = "";
      professional.profileImageUrl = "";

      await professional.save();

      if (oldStorageKey) {
        await deleteStoredPhoto(oldStorageKey);
      }

      return res.json({
        success: true,
        message: "Fotografia removida."
      });

    } catch (error) {
      console.error(
        "Erro ao remover fotografia:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível remover a fotografia."
      });
    }
  }
);

// ==========================================
// CONSULTAR FOTOGRAFIA PRIVADA
// Proprietário e Super Administrador
// ==========================================

router.get(
  "/:professionalId/photo",
  async (req, res) => {
    try {
      const { professionalId } = req.params;

      if (!mongoose.Types.ObjectId.isValid(professionalId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador inválido."
        });
      }

      const professional = await HealthProfessional.findById(
        professionalId
      );

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Profissional não encontrado."
        });
      }

      const isOwner =
        professional.user.toString() ===
        req.user._id.toString();

      const isSuperAdmin =
        req.user?.role === "super_admin";

      if (
        !isOwner &&
        !isSuperAdmin &&
        (
          !professional.isPublished ||
          professional.status !== "active"
        )
      ) {
        return res.status(404).json({
          success: false,
          message: "Fotografia não disponível."
        });
      }

      if (!professional.profileImageStorageKey) {
        return res.status(404).json({
          success: false,
          message: "Este profissional ainda não tem fotografia."
        });
      }

      const bucket = getBucket();

      const fileId = new mongoose.Types.ObjectId(
        professional.profileImageStorageKey
      );

      const files = await bucket.find({
        _id: fileId
      }).toArray();

      if (!files.length) {
        return res.status(404).json({
          success: false,
          message: "Fotografia não encontrada."
        });
      }

      res.set(
        "Content-Type",
        professional.profileImageMimeType ||
          files[0].contentType ||
          "application/octet-stream"
      );

      res.set(
        "Cache-Control",
        "private, max-age=3600"
      );

      res.set(
        "X-Content-Type-Options",
        "nosniff"
      );

      const stream = bucket.openDownloadStream(fileId);

      stream.on("error", (error) => {
        console.error(
          "Erro ao ler fotografia:",
          error
        );

        if (!res.headersSent) {
          res.status(404).end();
        } else {
          res.destroy(error);
        }
      });

      stream.pipe(res);

    } catch (error) {
      console.error(
        "Erro ao consultar fotografia:",
        error
      );

      if (!res.headersSent) {
        return res.status(500).json({
          success: false,
          message: "Não foi possível consultar a fotografia."
        });
      }
    }
  }
);

export default router;
