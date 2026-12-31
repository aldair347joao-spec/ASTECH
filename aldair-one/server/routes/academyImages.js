
import express from "express";
import mongoose from "mongoose";

import { authenticate, authorize } from "../middleware/auth.js";
import TrainingCenter from "../models/TrainingCenter.js";
import Course from "../models/Course.js";

const router = express.Router();

const BUCKET_NAME = "academyImages";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp"
];

router.use(authenticate);

function getBucket() {
  if (!mongoose.connection.db) {
    throw new Error("MongoDB não está disponível.");
  }

  return new mongoose.mongo.GridFSBucket(
    mongoose.connection.db,
    { bucketName: BUCKET_NAME }
  );
}

function validId(value) {
  return mongoose.isValidObjectId(value);
}

function validateImage(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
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
        Buffer.from([
          137, 80, 78, 71, 13, 10, 26, 10
        ])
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

function decodeImage(data, mimeType) {
  if (typeof data !== "string" || !data.trim()) {
    throw new Error("Seleciona uma imagem.");
  }

  const match = data.match(
    /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i
  );

  const detectedMime = match
    ? match[1].toLowerCase()
    : String(mimeType || "").toLowerCase();

  const base64 = match ? match[2] : data;

  if (!ALLOWED_MIME_TYPES.includes(detectedMime)) {
    throw new Error(
      "Formato não permitido. Utiliza JPG, PNG ou WebP."
    );
  }

  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
    throw new Error("Imagem inválida.");
  }

  const buffer = Buffer.from(base64, "base64");

  if (
    buffer.length > MAX_IMAGE_SIZE ||
    !validateImage(buffer, detectedMime)
  ) {
    throw new Error(
      "Imagem inválida ou superior a 5 MB."
    );
  }

  return {
    buffer,
    mimeType: detectedMime
  };
}

async function saveImage(buffer, mimeType, metadata) {
  const bucket = getBucket();

  const uploadStream = bucket.openUploadStream(
    `academy-${Date.now()}`,
    {
      contentType: mimeType,
      metadata
    }
  );

  return new Promise((resolve, reject) => {
    uploadStream.on("error", reject);

    uploadStream.on("finish", () => {
      resolve(uploadStream.id.toString());
    });

    uploadStream.end(buffer);
  });
}

async function deleteImage(storageKey) {
  if (!storageKey || !validId(storageKey)) return;

  try {
    await getBucket().delete(
      new mongoose.Types.ObjectId(storageKey)
    );
  } catch (error) {
    console.error(
      "[ACADEMY IMAGES] Erro ao remover imagem:",
      error.message
    );
  }
}

function sendImageError(res, error) {
  return res.status(400).json({
    success: false,
    message: error.message || "Não foi possível processar a imagem."
  });
}

// =====================================================
// CARREGAR LOGÓTIPO DO CENTRO
// =====================================================

router.post(
  "/center/logo",
  authorize("center_admin"),
  async (req, res) => {
    let newStorageKey = "";

    try {
      const center = await TrainingCenter.findOne({
        _id: req.user.centerId,
        representativeUser: req.user._id,
        isArchived: { $ne: true }
      });

      if (!center) {
        return res.status(404).json({
          success: false,
          message: "Centro não encontrado."
        });
      }

      const { buffer, mimeType } = decodeImage(
        req.body?.data,
        req.body?.mimeType
      );

      newStorageKey = await saveImage(
        buffer,
        mimeType,
        {
          type: "center-logo",
          centerId: center._id.toString()
        }
      );

      const oldStorageKey = center.logoStorageKey;

      center.logoStorageKey = newStorageKey;
      center.logoMimeType = mimeType;
      center.logo = `/api/academy-images/centers/${center._id}/logo`;

      try {
        await center.save();
      } catch (error) {
        await deleteImage(newStorageKey);
        newStorageKey = "";
        throw error;
      }

      if (oldStorageKey && oldStorageKey !== newStorageKey) {
        await deleteImage(oldStorageKey);
      }

      return res.json({
        success: true,
        message: "Logótipo atualizado com sucesso.",
        logo: center.logo
      });

    } catch (error) {
      console.error(
        "[ACADEMY IMAGES] Erro ao carregar logótipo:",
        error
      );

      if (
        error.message?.includes("Formato não permitido") ||
        error.message?.includes("Imagem inválida") ||
        error.message?.includes("Seleciona uma imagem")
      ) {
        return sendImageError(res, error);
      }

      return res.status(500).json({
        success: false,
        message: "Não foi possível guardar o logótipo."
      });
    }
  }
);

// =====================================================
// REMOVER LOGÓTIPO DO CENTRO
// =====================================================

router.delete(
  "/center/logo",
  authorize("center_admin"),
  async (req, res) => {
    try {
      const center = await TrainingCenter.findOne({
        _id: req.user.centerId,
        representativeUser: req.user._id,
        isArchived: { $ne: true }
      });

      if (!center) {
        return res.status(404).json({
          success: false,
          message: "Centro não encontrado."
        });
      }

      const oldStorageKey = center.logoStorageKey;

      center.logoStorageKey = "";
      center.logoMimeType = "";
      center.logo = "";

      await center.save();

      await deleteImage(oldStorageKey);

      return res.json({
        success: true,
        message: "Logótipo removido."
      });

    } catch (error) {
      console.error(
        "[ACADEMY IMAGES] Erro ao remover logótipo:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível remover o logótipo."
      });
    }
  }
);

// =====================================================
// CONSULTAR LOGÓTIPO PÚBLICO DO CENTRO
// =====================================================

router.get(
  "/centers/:centerId/logo",
  async (req, res) => {
    try {
      if (!validId(req.params.centerId)) {
        return res.status(400).end();
      }

      const center = await TrainingCenter.findOne({
        _id: req.params.centerId,
        isArchived: { $ne: true }
      }).select("logoStorageKey logoMimeType");

      if (!center?.logoStorageKey) {
        return res.status(404).end();
      }

      const fileId = new mongoose.Types.ObjectId(
        center.logoStorageKey
      );

      const files = await getBucket().find({
        _id: fileId
      }).toArray();

      if (!files.length) {
        return res.status(404).end();
      }

      res.set(
        "Content-Type",
        center.logoMimeType ||
        files[0].contentType ||
        "application/octet-stream"
      );

      res.set("Cache-Control", "public, max-age=3600");
      res.set("X-Content-Type-Options", "nosniff");
      res.set("Cross-Origin-Resource-Policy", "cross-origin");

      return getBucket()
        .openDownloadStream(fileId)
        .pipe(res);

    } catch (error) {
      console.error(
        "[ACADEMY IMAGES] Erro ao consultar logótipo:",
        error
      );

      return res.status(500).end();
    }
  }
);

// =====================================================
// CARREGAR IMAGEM DE CAPA DO CURSO
// =====================================================

router.post(
  "/courses/:courseId/cover",
  authorize("super_admin", "admin", "center_admin"),
  async (req, res) => {
    let newStorageKey = "";

    try {
      if (!validId(req.params.courseId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de curso inválido."
        });
      }

      const filter = {
        _id: req.params.courseId
      };

      if (req.user.role === "center_admin") {
        if (!validId(req.user.centerId)) {
          return res.status(403).json({
            success: false,
            message: "Conta não associada a um centro."
          });
        }

        filter.centerId = req.user.centerId;
      } else {
        filter.centerId = null;
      }

      const course = await Course.findOne(filter);

      if (!course) {
        return res.status(404).json({
          success: false,
          message: "Curso não encontrado neste âmbito."
        });
      }

      const { buffer, mimeType } = decodeImage(
        req.body?.data,
        req.body?.mimeType
      );

      newStorageKey = await saveImage(
        buffer,
        mimeType,
        {
          type: "course-cover",
          courseId: course._id.toString(),
          centerId: course.centerId?.toString() || null
        }
      );

      const oldStorageKey = course.coverImageStorageKey;

      course.coverImageStorageKey = newStorageKey;
      course.coverImageMimeType = mimeType;
      course.coverImage =
        `/api/academy-images/courses/${course._id}/cover`;

      try {
        await course.save();
      } catch (error) {
        await deleteImage(newStorageKey);
        newStorageKey = "";
        throw error;
      }

      if (oldStorageKey && oldStorageKey !== newStorageKey) {
        await deleteImage(oldStorageKey);
      }

      return res.json({
        success: true,
        message: "Imagem do curso atualizada.",
        coverImage: course.coverImage
      });

    } catch (error) {
      console.error(
        "[ACADEMY IMAGES] Erro ao carregar capa:",
        error
      );

      if (
        error.message?.includes("Formato não permitido") ||
        error.message?.includes("Imagem inválida") ||
        error.message?.includes("Seleciona uma imagem")
      ) {
        return sendImageError(res, error);
      }

      return res.status(500).json({
        success: false,
        message: "Não foi possível guardar a imagem do curso."
      });
    }
  }
);

// =====================================================
// CONSULTAR IMAGEM PÚBLICA DO CURSO
// =====================================================

router.get(
  "/courses/:courseId/cover",
  async (req, res) => {
    try {
      if (!validId(req.params.courseId)) {
        return res.status(400).end();
      }

      const course = await Course.findById(
        req.params.courseId
      ).select(
        "coverImageStorageKey coverImageMimeType status"
      );

      if (!course?.coverImageStorageKey) {
        return res.status(404).end();
      }

      // Cursos não publicados só podem ser vistos
      // pelos administradores autorizados.
      if (course.status !== "published") {
        const tokenUser = req.user;

        const canView =
          tokenUser?.role === "super_admin" ||
          tokenUser?.role === "admin" ||
          (
            tokenUser?.role === "center_admin" &&
            String(tokenUser.centerId) ===
              String(course.centerId)
          );

        if (!canView) {
          return res.status(404).end();
        }
      }

      const fileId = new mongoose.Types.ObjectId(
        course.coverImageStorageKey
      );

      const files = await getBucket().find({
        _id: fileId
      }).toArray();

      if (!files.length) {
        return res.status(404).end();
      }

      res.set(
        "Content-Type",
        course.coverImageMimeType ||
        files[0].contentType ||
        "application/octet-stream"
      );

      res.set("Cache-Control", "public, max-age=3600");
      res.set("X-Content-Type-Options", "nosniff");
      res.set("Cross-Origin-Resource-Policy", "cross-origin");

      return getBucket()
        .openDownloadStream(fileId)
        .pipe(res);

    } catch (error) {
      console.error(
        "[ACADEMY IMAGES] Erro ao consultar capa:",
        error
      );

      return res.status(500).end();
    }
  }
);

export default router;
