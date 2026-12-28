
import { Router } from "express";
import mongoose from "mongoose";
import multer from "multer";
import { randomUUID } from "node:crypto";

import LaboratoryExam from "../models/LaboratoryExam.js";
import LaboratoryRequest from "../models/LaboratoryRequest.js";
import LaboratoryTechnician from "../models/LaboratoryTechnician.js";
import User from "../models/User.js";
import HealthProfessional from "../models/HealthProfessional.js";

import {
  authenticate,
  hasHealthPermission
} from "../middleware/auth.js";

import {
  isR2Configured,
  uploadPrivateFile,
  createPrivateDownloadUrl,
  deletePrivateFile
} from "../services/r2Storage.js";

const router = Router();

router.use(authenticate);

const ADMIN_ROLES = ["super_admin", "admin"];

const PERIODS = [
  "08-10",
  "10-12",
  "13-15",
  "15-17"
];

const TECHNICIAN_STATUSES = [
  "on_the_way",
  "collected",
  "processing"
];

const MAX_RESULT_SIZE = 10 * 1024 * 1024;

const resultUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RESULT_SIZE,
    files: 1
  }
});

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function isAdmin(user) {
  return ADMIN_ROLES.includes(user?.role);
}

function canManageCatalog(user) {
  return isAdmin(user) ||
    hasHealthPermission(user, "laboratory.catalog.manage");
}

function canManageRequests(user) {
  return isAdmin(user) ||
    hasHealthPermission(user, "laboratory.requests.manage");
}

function canManageTechnicians(user) {
  return isAdmin(user) ||
    hasHealthPermission(user, "laboratory.technicians.manage");
}

function canUploadResults(user) {
  return isAdmin(user) ||
    hasHealthPermission(user, "laboratory.results.upload");
}

function canValidateResults(user) {
  return isAdmin(user) ||
    hasHealthPermission(user, "laboratory.results.validate");
}

function canViewAssignedTasks(user) {
  return isAdmin(user) ||
    hasHealthPermission(user, "laboratory.requests.assigned.view");
}

function canUpdateSamples(user) {
  return isAdmin(user) ||
    hasHealthPermission(user, "laboratory.samples.update");
}

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message
  });
}

function validId(id) {
  return mongoose.isValidObjectId(id);
}

function validDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T12:00:00+01:00`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function dateAtLuandaNoon(value) {
  return new Date(`${value}T12:00:00+01:00`);
}

function todayInLuanda() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Luanda",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeRequest(request) {
  return {
    id: request._id,
    patient: request.patient,
    exams: request.exams,
    serviceMode: request.serviceMode,
    requestedDate: request.requestedDate,
    requestedPeriod: request.requestedPeriod,
    address: request.address,
    contactPhone: request.contactPhone,
    patientNote: request.patientNote,
    status: request.status,

    fixedSubtotal: request.fixedSubtotal,
    quotedSubtotal: request.quotedSubtotal,
    collectionFee: request.collectionFee,
    totalAmount: request.totalAmount,

    quoteMessage: request.quoteMessage,
    quoteSentAt: request.quoteSentAt,
    quoteAcceptedAt: request.quoteAcceptedAt,

    technician: request.technician,
    assignedAt: request.assignedAt,
    confirmedDate: request.confirmedDate,
    confirmedPeriod: request.confirmedPeriod,

    collectedAt: request.collectedAt,
    sampleReference: request.sampleReference,

    resultFiles: (request.resultFiles || []).map(file => ({
      id: file._id,
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
      uploadedAt: file.uploadedAt,
      validationStatus: file.validationStatus,
      validatedAt: file.validatedAt,
      validationNote: file.validationNote
    })),

    statusHistory: request.statusHistory,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt
  };
}

async function getTechnicianProfile(userId) {
  return LaboratoryTechnician.findOne({
    user: userId,
    isActive: true
  });
}

async function notifyPatient(request, title, message) {
  // Ponto de integração para o sistema de notificações.
  // Não representa ainda uma notificação enviada ao telemóvel.
  console.info("Laboratory notification:", {
    patient: String(request.patient),
    title,
    message
  });
}

// ==========================================
// VALIDAÇÃO DE FICHEIROS
// ==========================================

function detectFileType(buffer) {
  if (
    buffer.length >= 5 &&
    buffer.subarray(0, 5).toString() === "%PDF-"
  ) {
    return "application/pdf";
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([
        0x89, 0x50, 0x4e, 0x47,
        0x0d, 0x0a, 0x1a, 0x0a
      ])
    )
  ) {
    return "image/png";
  }

  return null;
}

function uploadMiddleware(req, res, next) {
  resultUpload.single("file")(req, res, error => {
    if (error) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return sendError(
          res,
          413,
          "O ficheiro não pode ultrapassar 10 MB."
        );
      }

      return sendError(
        res,
        400,
        "Não foi possível receber o ficheiro."
      );
    }

    next();
  });
}

// ==========================================
// CATÁLOGO DE EXAMES
// PACIENTE
// GET /exams
// ==========================================

router.get("/exams", async (req, res) => {
  try {
    const exams = await LaboratoryExam.find({
      isActive: true
    }).sort({
      category: 1,
      name: 1
    }).lean();

    return res.json({
      success: true,
      exams: exams.map(exam => ({
        id: exam._id,
        name: exam.name,
        description: exam.description,
        category: exam.category,
        pricingType: exam.pricingType,
        price: exam.pricingType === "fixed"
          ? exam.price
          : null,
        preparationInstructions: exam.preparationInstructions
      }))
    });
  } catch (error) {
    console.error("Erro no catálogo laboratorial:", error);
    return sendError(
      res,
      500,
      "Não foi possível carregar o catálogo."
    );
  }
});

// ==========================================
// GESTÃO: CONSULTAR CATÁLOGO COMPLETO
// GET /admin/exams
// ==========================================

router.get("/admin/exams", async (req, res) => {
  if (!canManageCatalog(req.user)) {
    return sendError(
      res,
      403,
      "Não tens permissão para consultar o catálogo completo."
    );
  }

  try {
    const {
      search = "",
      category = "",
      isActive = ""
    } = req.query;

    const filter = {};

    if (isActive === "true") {
      filter.isActive = true;
    } else if (isActive === "false") {
      filter.isActive = false;
    }

    if (
      typeof category === "string" &&
      category.trim()
    ) {
      filter.category = category.trim();
    }

    const searchTerm = String(search)
      .trim()
      .slice(0, 100);

    if (searchTerm) {
      const expression = new RegExp(
        escapeRegex(searchTerm),
        "i"
      );

      filter.$or = [
        { name: expression },
        { description: expression },
        { category: expression }
      ];
    }

    const exams = await LaboratoryExam.find(filter)
      .sort({
        category: 1,
        name: 1,
        createdAt: -1
      })
      .lean();

    return res.json({
      success: true,
      total: exams.length,
      exams: exams.map(exam => ({
        id: String(exam._id),
        name: exam.name,
        description: exam.description || "",
        category: exam.category || "Geral",
        pricingType: exam.pricingType,
        price: exam.pricingType === "fixed"
          ? exam.price
          : null,
        preparationInstructions:
          exam.preparationInstructions || "",
        isActive: exam.isActive,
        createdAt: exam.createdAt,
        updatedAt: exam.updatedAt
      }))
    });
  } catch (error) {
    console.error(
      "Erro ao carregar catálogo administrativo:",
      error
    );

    return sendError(
      res,
      500,
      "Não foi possível carregar o catálogo de exames."
    );
  }
});

// ==========================================
// GESTÃO: CRIAR EXAME
// POST /admin/exams
// ==========================================

router.post("/admin/exams", async (req, res) => {
  if (!canManageCatalog(req.user)) {
    return sendError(
      res,
      403,
      "Não tens permissão para gerir o catálogo."
    );
  }

  try {
    const {
      name,
      description = "",
      category = "Geral",
      pricingType,
      price,
      preparationInstructions = ""
    } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim()
    ) {
      return sendError(
        res,
        400,
        "O nome do exame é obrigatório."
      );
    }

    if (!["fixed", "quote"].includes(pricingType)) {
      return sendError(
        res,
        400,
        "Seleciona um modelo de preço válido."
      );
    }

    if (
      pricingType === "fixed" &&
      (
        !Number.isFinite(Number(price)) ||
        Number(price) <= 0
      )
    ) {
      return sendError(
        res,
        400,
        "Indica um preço válido em Kwanzas."
      );
    }

    const exam = await LaboratoryExam.create({
      name: name.trim(),
      description,
      category,
      pricingType,
      price: pricingType === "fixed"
        ? Number(price)
        : null,
      preparationInstructions,
      createdBy: req.user._id
    });

    return res.status(201).json({
      success: true,
      exam
    });
  } catch (error) {
    console.error("Erro ao criar exame:", error);

    return sendError(
      res,
      500,
      "Não foi possível criar o exame."
    );
  }
});

// ==========================================
// GESTÃO: EDITAR EXAME
// PATCH /admin/exams/:examId
// ==========================================

router.patch("/admin/exams/:examId", async (req, res) => {
  if (!canManageCatalog(req.user)) {
    return sendError(
      res,
      403,
      "Não tens permissão para gerir o catálogo."
    );
  }

  if (!validId(req.params.examId)) {
    return sendError(
      res,
      400,
      "Identificador de exame inválido."
    );
  }

  try {
    const allowedFields = [
      "name",
      "description",
      "category",
      "pricingType",
      "price",
      "preparationInstructions",
      "isActive"
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (
        Object.prototype.hasOwnProperty.call(
          req.body || {},
          field
        )
      ) {
        updates[field] = req.body[field];
      }
    }

    if (
      updates.pricingType &&
      !["fixed", "quote"].includes(updates.pricingType)
    ) {
      return sendError(
        res,
        400,
        "Modelo de preço inválido."
      );
    }

    if (
      updates.name !== undefined &&
      (
        typeof updates.name !== "string" ||
        !updates.name.trim()
      )
    ) {
      return sendError(
        res,
        400,
        "O nome do exame é obrigatório."
      );
    }

    if (
      updates.pricingType === "fixed" &&
      updates.price !== undefined &&
      (
        !Number.isFinite(Number(updates.price)) ||
        Number(updates.price) <= 0
      )
    ) {
      return sendError(
        res,
        400,
        "Indica um preço válido em Kwanzas."
      );
    }

    if (
      updates.isActive !== undefined &&
      typeof updates.isActive !== "boolean"
    ) {
      return sendError(
        res,
        400,
        "Estado de disponibilidade inválido."
      );
    }

    const exam = await LaboratoryExam.findById(
      req.params.examId
    );

    if (!exam) {
      return sendError(
        res,
        404,
        "Exame não encontrado."
      );
    }

    Object.assign(exam, updates);

    if (updates.name !== undefined) {
      exam.name = updates.name.trim();
    }

    if (exam.pricingType === "quote") {
      exam.price = null;
    } else if (
      updates.pricingType === "fixed" &&
      updates.price === undefined &&
      !Number.isFinite(Number(exam.price))
    ) {
      return sendError(
        res,
        400,
        "Indica um preço válido para o exame."
      );
    }

    await exam.save();

    return res.json({
      success: true,
      exam
    });
  } catch (error) {
    console.error("Erro ao atualizar exame:", error);

    return sendError(
      res,
      400,
      "Não foi possível atualizar o exame."
    );
  }
});

// ==========================================
// PACIENTE: CRIAR PEDIDO
// POST /requests
// ==========================================

router.post("/requests", async (req, res) => {
  try {
    const {
      examIds,
      serviceMode,
      requestedDate,
      requestedPeriod,
      address = {},
      contactPhone,
      patientNote = ""
    } = req.body || {};

    if (
      !Array.isArray(examIds) ||
      !examIds.length ||
      examIds.length > 20 ||
      examIds.some(id => !validId(id))
    ) {
      return sendError(
        res,
        400,
        "Seleciona exames válidos."
      );
    }

    if (
      !["home_collection", "laboratory_visit"].includes(
        serviceMode
      )
    ) {
      return sendError(
        res,
        400,
        "Modalidade de serviço inválida."
      );
    }

    if (!validDate(requestedDate)) {
      return sendError(
        res,
        400,
        "A data pretendida é inválida."
      );
    }

    if (
      dateAtLuandaNoon(requestedDate) <
      dateAtLuandaNoon(todayInLuanda())
    ) {
      return sendError(
        res,
        400,
        "A data não pode estar no passado."
      );
    }

    if (!PERIODS.includes(requestedPeriod)) {
      return sendError(
        res,
        400,
        "Seleciona um período válido."
      );
    }

    if (
      serviceMode === "home_collection" &&
      (
        typeof address?.municipality !== "string" ||
        !address.municipality.trim() ||
        typeof address?.neighborhood !== "string" ||
        !address.neighborhood.trim()
      )
    ) {
      return sendError(
        res,
        400,
        "Para recolha ao domicílio, indica o município e o bairro."
      );
    }

    if (
      typeof contactPhone !== "string" ||
      contactPhone.trim().length < 7 ||
      contactPhone.trim().length > 30
    ) {
      return sendError(
        res,
        400,
        "Indica um contacto telefónico válido."
      );
    }

    if (
      typeof patientNote !== "string" ||
      patientNote.length > 1000
    ) {
      return sendError(
        res,
        400,
        "A observação excede o limite permitido."
      );
    }

    const uniqueIds = [...new Set(examIds.map(String))];

    if (uniqueIds.length !== examIds.length) {
      return sendError(
        res,
        400,
        "Não repitas exames no mesmo pedido."
      );
    }

    const exams = await LaboratoryExam.find({
      _id: { $in: uniqueIds },
      isActive: true
    });

    if (exams.length !== uniqueIds.length) {
      return sendError(
        res,
        400,
        "Um ou mais exames já não estão disponíveis."
      );
    }

    const requestedExams = exams.map(exam => ({
      exam: exam._id,
      name: exam.name,
      pricingType: exam.pricingType,
      unitPrice: exam.pricingType === "fixed"
        ? exam.price
        : null
    }));

    const fixedSubtotal = requestedExams.reduce(
      (total, exam) =>
        total + (exam.unitPrice || 0),
      0
    );

    const request = await LaboratoryRequest.create({
      patient: req.user._id,
      exams: requestedExams,
      serviceMode,

      requestedDate: dateAtLuandaNoon(requestedDate),
      requestedPeriod,

      address: {
        province: String(
          address?.province || "Luanda"
        ).slice(0, 100),

        municipality: String(
          address?.municipality || ""
        ).trim().slice(0, 100),

        neighborhood: String(
          address?.neighborhood || ""
        ).trim().slice(0, 120),

        street: String(
          address?.street || ""
        ).trim().slice(0, 200),

        reference: String(
          address?.reference || ""
        ).trim().slice(0, 300)
      },

      contactPhone: contactPhone.trim(),
      patientNote: patientNote.trim(),
      fixedSubtotal,
      status: "pending_review",

      statusHistory: [{
        status: "pending_review",
        note: "Pedido submetido pelo paciente.",
        changedBy: req.user._id
      }]
    });

    return res.status(201).json({
      success: true,
      message: "Pedido enviado para análise.",
      request: serializeRequest(request)
    });
  } catch (error) {
    console.error(
      "Erro ao criar pedido laboratorial:",
      error
    );

    return sendError(
      res,
      500,
      "Não foi possível registar o pedido."
    );
  }
});

// ==========================================
// PACIENTE: CONSULTAR OS PRÓPRIOS PEDIDOS
// GET /my-requests
// ==========================================

router.get("/my-requests", async (req, res) => {
  try {
    const requests = await LaboratoryRequest.find({
      patient: req.user._id
    })
      .populate("technician", "employeeCode")
      .sort({ createdAt: -1 })
      .limit(100);

    return res.json({
      success: true,
      requests: requests.map(serializeRequest)
    });
  } catch (error) {
    console.error("Erro ao consultar pedidos:", error);

    return sendError(
      res,
      500,
      "Não foi possível carregar os teus pedidos."
    );
  }
});

// ==========================================
// LOCALIZAÇÃO GPS — PARTILHA DO PACIENTE
// ==========================================

// PACIENTE: INICIAR PARTILHA DA LOCALIZAÇÃO
// POST /requests/:requestId/location/start

router.post(
  "/requests/:requestId/location/start",
  async (req, res) => {
    if (!validId(req.params.requestId)) {
      return sendError(res, 400, "Pedido inválido.");
    }

    try {
      const request = await LaboratoryRequest.findOne({
        _id: req.params.requestId,
        patient: req.user._id
      });

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado."
        );
      }

      if (request.serviceMode !== "home_collection") {
        return sendError(
          res,
          400,
          "A localização GPS só está disponível para recolhas ao domicílio."
        );
      }

      if (!request.technician) {
        return sendError(
          res,
          409,
          "Ainda não foi atribuído um técnico a este pedido."
        );
      }

      if (
        !["technician_assigned", "on_the_way"].includes(
          request.status
        )
      ) {
        return sendError(
          res,
          409,
          "A partilha GPS não está disponível nesta fase do pedido."
        );
      }

      request.liveLocation.enabled = true;
      request.liveLocation.sharingStartedAt = new Date();
      request.liveLocation.sharingStoppedAt = null;

      await request.save();

      return res.json({
        success: true,
        message: "Partilha de localização autorizada.",
        enabled: true
      });
    } catch (error) {
      console.error(
        "Erro ao iniciar partilha GPS:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível iniciar a partilha de localização."
      );
    }
  }
);

// PACIENTE: ATUALIZAR COORDENADAS GPS
// PATCH /requests/:requestId/location

router.patch(
  "/requests/:requestId/location",
  async (req, res) => {
    if (!validId(req.params.requestId)) {
      return sendError(res, 400, "Pedido inválido.");
    }

    const {
      latitude,
      longitude,
      accuracy = null,
      heading = null,
      speed = null
    } = req.body || {};

    if (
      typeof latitude !== "number" ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      typeof longitude !== "number" ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return sendError(
        res,
        400,
        "Coordenadas GPS inválidas."
      );
    }

    if (
      accuracy !== null &&
      (
        typeof accuracy !== "number" ||
        !Number.isFinite(accuracy) ||
        accuracy < 0
      )
    ) {
      return sendError(
        res,
        400,
        "Precisão GPS inválida."
      );
    }

    if (
      heading !== null &&
      (
        typeof heading !== "number" ||
        !Number.isFinite(heading) ||
        heading < 0 ||
        heading > 360
      )
    ) {
      return sendError(
        res,
        400,
        "Direção GPS inválida."
      );
    }

    if (
      speed !== null &&
      (
        typeof speed !== "number" ||
        !Number.isFinite(speed) ||
        speed < 0
      )
    ) {
      return sendError(
        res,
        400,
        "Velocidade GPS inválida."
      );
    }

    try {
      const request = await LaboratoryRequest.findOne({
        _id: req.params.requestId,
        patient: req.user._id
      });

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado."
        );
      }

      if (
        request.serviceMode !== "home_collection" ||
        !request.technician
      ) {
        return sendError(
          res,
          409,
          "Este pedido não permite partilha GPS."
        );
      }

      if (!request.liveLocation?.enabled) {
        return sendError(
          res,
          409,
          "A partilha de localização não está activa."
        );
      }

      if (
        !["technician_assigned", "on_the_way"].includes(
          request.status
        )
      ) {
        return sendError(
          res,
          409,
          "A recolha já não permite actualizações GPS."
        );
      }

      // Protecção simples contra actualizações excessivas.
      const previousCapture =
        request.liveLocation.capturedAt
          ? new Date(
              request.liveLocation.capturedAt
            ).getTime()
          : 0;

      if (
        previousCapture &&
        Date.now() - previousCapture < 2000
      ) {
        return sendError(
          res,
          429,
          "Aguarda alguns segundos antes da próxima actualização."
        );
      }

      request.liveLocation.latitude = latitude;
      request.liveLocation.longitude = longitude;
      request.liveLocation.accuracy = accuracy;
      request.liveLocation.heading = heading;
      request.liveLocation.speed = speed;

      // O horário é definido pelo servidor.
      request.liveLocation.capturedAt = new Date();

      await request.save();

      return res.json({
        success: true,
        message: "Localização actualizada.",
        capturedAt: request.liveLocation.capturedAt
      });
    } catch (error) {
      console.error(
        "Erro ao actualizar localização GPS:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível actualizar a localização."
      );
    }
  }
);

// PACIENTE: TERMINAR PARTILHA GPS
// POST /requests/:requestId/location/stop

router.post(
  "/requests/:requestId/location/stop",
  async (req, res) => {
    if (!validId(req.params.requestId)) {
      return sendError(res, 400, "Pedido inválido.");
    }

    try {
      const request = await LaboratoryRequest.findOne({
        _id: req.params.requestId,
        patient: req.user._id
      });

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado."
        );
      }

      request.liveLocation.enabled = false;
      request.liveLocation.sharingStoppedAt =
        new Date();

      await request.save();

      return res.json({
        success: true,
        message: "Partilha de localização terminada.",
        enabled: false
      });
    } catch (error) {
      console.error(
        "Erro ao terminar partilha GPS:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível terminar a partilha."
      );
    }
  }
);

// TÉCNICO: CONSULTAR LOCALIZAÇÃO DO PACIENTE
// GET /technician/requests/:requestId/location

router.get(
  "/technician/requests/:requestId/location",
  async (req, res) => {
    if (!canViewAssignedTasks(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para consultar esta localização."
      );
    }

    if (!validId(req.params.requestId)) {
      return sendError(res, 400, "Pedido inválido.");
    }

    try {
      const technician = await getTechnicianProfile(
        req.user._id
      );

      if (!technician) {
        return sendError(
          res,
          403,
          "Perfil de técnico não autorizado."
        );
      }

      const request = await LaboratoryRequest.findOne({
        _id: req.params.requestId,
        technician: technician._id,
        serviceMode: "home_collection"
      }).select(
        "liveLocation status serviceMode"
      );

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado ou não atribuído a ti."
        );
      }

      const location = request.liveLocation || {};

      if (
        !location.enabled ||
        !Number.isFinite(location.latitude) ||
        !Number.isFinite(location.longitude)
      ) {
        return res.json({
          success: true,
          enabled: Boolean(location.enabled),
          available: false,
          status: request.status,
          location: null
        });
      }

      return res.json({
        success: true,
        enabled: true,
        available: true,
        status: request.status,
        location: {
          latitude: location.latitude,
          longitude: location.longitude,
          accuracy: location.accuracy,
          heading: location.heading,
          speed: location.speed,
          capturedAt: location.capturedAt
        }
      });
    } catch (error) {
      console.error(
        "Erro ao consultar localização do paciente:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível consultar a localização."
      );
    }
  }
);

// ==========================================
// PACIENTE: ACEITAR ORÇAMENTO
// PATCH /requests/:requestId/accept-quote
// ==========================================

router.patch(
  "/requests/:requestId/accept-quote",
  async (req, res) => {
    if (!validId(req.params.requestId)) {
      return sendError(res, 400, "Pedido inválido.");
    }

    try {
      const request = await LaboratoryRequest.findOne({
        _id: req.params.requestId,
        patient: req.user._id,
        status: "quote_sent"
      });

      if (!request) {
        return sendError(
          res,
          404,
          "Orçamento não encontrado ou já processado."
        );
      }

      const hasUnquotedExam = request.exams.some(exam =>
        exam.pricingType === "quote" &&
        (
          !Number.isFinite(exam.quotedPrice) ||
          exam.quotedPrice <= 0
        )
      );

      if (
        hasUnquotedExam ||
        !Number.isFinite(request.quotedSubtotal)
      ) {
        return sendError(
          res,
          409,
          "O orçamento ainda não está completo."
        );
      }

      request.totalAmount =
        request.fixedSubtotal +
        request.quotedSubtotal +
        (request.collectionFee || 0);

      request.quoteAcceptedAt = new Date();
      request.status = "awaiting_confirmation";

      request.statusHistory.push({
        status: "awaiting_confirmation",
        note: "Paciente aceitou o orçamento.",
        changedBy: req.user._id
      });

      await request.save();

      return res.json({
        success: true,
        message: "Orçamento aceite.",
        request: serializeRequest(request)
      });
    } catch (error) {
      console.error("Erro ao aceitar orçamento:", error);

      return sendError(
        res,
        500,
        "Não foi possível aceitar o orçamento."
      );
    }
  }
);

// ==========================================
// GESTÃO: LISTAR PEDIDOS
// GET /admin/requests
// ==========================================

router.get("/admin/requests", async (req, res) => {
  if (!canManageRequests(req.user)) {
    return sendError(
      res,
      403,
      "Não tens permissão para gerir pedidos laboratoriais."
    );
  }

  try {
    const filter = {};

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const requests = await LaboratoryRequest.find(filter)
      .populate("patient", "name email")
      .populate({
        path: "technician",
        populate: {
          path: "user",
          select: "name email"
        }
      })
      .sort({ createdAt: -1 })
      .limit(200);

    return res.json({
      success: true,
      requests: requests.map(serializeRequest)
    });
  } catch (error) {
    console.error("Erro na gestão laboratorial:", error);

    return sendError(
      res,
      500,
      "Não foi possível carregar os pedidos."
    );
  }
});

// ==========================================
// GESTÃO: PESQUISAR CONTAS PARA TÉCNICO
// GET /admin/technician-candidates
// ==========================================

router.get(
  "/admin/technician-candidates",
  async (req, res) => {
    if (!canManageTechnicians(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para gerir técnicos."
      );
    }

    try {
      const search = String(
        req.query.search || ""
      ).trim().slice(0, 100);

      const filter = {
        isActive: true,
        role: {
          $nin: [
            "super_admin",
            "admin"
          ]
        }
      };

      const activeTechnicianUserIds =
        await LaboratoryTechnician.distinct("user", {
          isActive: true
        });

      filter._id = {
        $nin: activeTechnicianUserIds
      };

      if (search) {
        const expression = new RegExp(
          escapeRegex(search),
          "i"
        );

        filter.$or = [
          { name: expression },
          { email: expression }
        ];
      }

      const users = await User.find(filter)
        .select("_id name email role")
        .sort({ name: 1 })
        .limit(50)
        .lean();

      return res.json({
        success: true,
        users
      });
    } catch (error) {
      console.error(
        "Erro ao pesquisar candidatos:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível pesquisar as contas."
      );
    }
  }
);

// ==========================================
// GESTÃO: REGISTAR TÉCNICO
// POST /admin/technicians
// ==========================================

router.post(
  "/admin/technicians",
  async (req, res) => {
    if (!canManageTechnicians(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para gerir técnicos."
      );
    }

    try {
      const {
        userId,
        employeeCode = "",
        phone = "",
        serviceAreas = []
      } = req.body || {};

      if (!validId(userId)) {
        return sendError(
          res,
          400,
          "Conta de utilizador inválida."
        );
      }

      const user = await User.findById(userId)
        .select("_id name email isActive role");

      if (!user || !user.isActive) {
        return sendError(
          res,
          404,
          "Utilizador não encontrado ou inativo."
        );
      }

      if (["super_admin", "admin"].includes(user.role)) {
        return sendError(
          res,
          403,
          "Não é permitido converter uma conta administrativa."
        );
      }

      if (
        !Array.isArray(serviceAreas) ||
        serviceAreas.length > 30
      ) {
        return sendError(
          res,
          400,
          "Lista de áreas de serviço inválida."
        );
      }

      const technician =
        await LaboratoryTechnician.findOneAndUpdate(
          { user: user._id },
          {
            $set: {
              employeeCode: String(employeeCode).slice(0, 40),
              phone: String(phone).slice(0, 30),

              serviceAreas: serviceAreas.map(area =>
                String(area).trim().slice(0, 100)
              ),

              isActive: true
            },

            $setOnInsert: {
              user: user._id,
              createdBy: req.user._id
            }
          },
          {
            new: true,
            upsert: true,
            runValidators: true
          }
        ).populate("user", "name email role");

      // Preservar o perfil principal do utilizador.
      // Recuperar o perfil profissional apenas quando
      // existe um registo comprovativo em HealthProfessional.
      if (user.role === "laboratory_technician") {
        const professionalProfile =
          await HealthProfessional.findOne({
            user: user._id
          }).select("_id");

        if (professionalProfile) {
          user.role = "health_professional";
          await user.save();

          technician.user.role = "health_professional";
        }
      }

      return res.status(201).json({
        success: true,
        technician
      });
    } catch (error) {
      console.error("Erro ao registar técnico:", error);

      return sendError(
        res,
        500,
        "Não foi possível registar o técnico."
      );
    }
  }
);

// ==========================================
// GESTÃO: LISTAR TÉCNICOS
// GET /admin/technicians
// ==========================================

router.get(
  "/admin/technicians",
  async (req, res) => {
    if (!canManageTechnicians(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para gerir técnicos."
      );
    }

    try {
      const technicians =
        await LaboratoryTechnician.find({
          isActive: true
        }).populate("user", "name email role");

      return res.json({
        success: true,
        technicians
      });
    } catch (error) {
      console.error("Erro ao listar técnicos:", error);

      return sendError(
        res,
        500,
        "Não foi possível carregar os técnicos."
      );
    }
  }
);

// ==========================================
// GESTÃO: ATRIBUIR TÉCNICO
// POST /admin/requests/:requestId/assign
// ==========================================

router.post(
  "/admin/requests/:requestId/assign",
  async (req, res) => {
    if (!canManageRequests(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para atribuir técnicos."
      );
    }

    const {
      technicianId,
      confirmedDate,
      confirmedPeriod,
      collectionFee = 0
    } = req.body || {};

    if (
      !validId(req.params.requestId) ||
      !validId(technicianId)
    ) {
      return sendError(
        res,
        400,
        "Identificador do pedido ou técnico inválido."
      );
    }

    if (
      !validDate(confirmedDate) ||
      !PERIODS.includes(confirmedPeriod)
    ) {
      return sendError(
        res,
        400,
        "Confirma uma data e um período válidos."
      );
    }

    if (
      !Number.isFinite(Number(collectionFee)) ||
      Number(collectionFee) < 0
    ) {
      return sendError(
        res,
        400,
        "Taxa de recolha inválida."
      );
    }

    try {
      const technician =
        await LaboratoryTechnician.findOne({
          _id: technicianId,
          isActive: true
        });

      if (!technician) {
        return sendError(
          res,
          404,
          "Técnico não encontrado ou inativo."
        );
      }

      const request =
        await LaboratoryRequest.findById(
          req.params.requestId
        );

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado."
        );
      }

      if (![
        "pending_review",
        "awaiting_confirmation",
        "scheduled",
        "technician_assigned"
      ].includes(request.status)) {
        return sendError(
          res,
          409,
          "Este pedido não pode receber uma atribuição."
        );
      }

      if (
        request.exams.some(
          exam => exam.pricingType === "quote"
        ) &&
        !request.quoteAcceptedAt
      ) {
        return sendError(
          res,
          409,
          "O paciente precisa aceitar o orçamento."
        );
      }

      request.technician = technician._id;
      request.assignedBy = req.user._id;
      request.assignedAt = new Date();

      request.confirmedDate =
        dateAtLuandaNoon(confirmedDate);

      request.confirmedPeriod = confirmedPeriod;
      request.collectionFee = Number(collectionFee);

      request.totalAmount =
        request.fixedSubtotal +
        (request.quotedSubtotal || 0) +
        request.collectionFee;

      request.status = "technician_assigned";

      request.statusHistory.push({
        status: "technician_assigned",
        note: "Data confirmada e técnico atribuído pela administração.",
        changedBy: req.user._id
      });

      await request.save();

      return res.json({
        success: true,
        message: "Técnico atribuído e recolha confirmada.",
        request: serializeRequest(request)
      });
    } catch (error) {
      console.error("Erro ao atribuir técnico:", error);

      return sendError(
        res,
        500,
        "Não foi possível atribuir o técnico."
      );
    }
  }
);

// ==========================================
// GESTÃO: ENVIAR ORÇAMENTO
// PATCH /admin/requests/:requestId/quote
// ==========================================

router.patch(
  "/admin/requests/:requestId/quote",
  async (req, res) => {
    if (!canManageRequests(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para gerir pedidos laboratoriais."
      );
    }

    if (!validId(req.params.requestId)) {
      return sendError(
        res,
        400,
        "Pedido inválido."
      );
    }

    const {
      prices,
      collectionFee = 0,
      message = ""
    } = req.body || {};

    if (
      !Array.isArray(prices) ||
      !Number.isFinite(Number(collectionFee)) ||
      Number(collectionFee) < 0
    ) {
      return sendError(
        res,
        400,
        "Dados do orçamento inválidos."
      );
    }

    try {
      const request =
        await LaboratoryRequest.findById(
          req.params.requestId
        );

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado."
        );
      }

      const quoteExams = request.exams.filter(
        exam => exam.pricingType === "quote"
      );

      if (!quoteExams.length) {
        return sendError(
          res,
          400,
          "Este pedido não contém exames sujeitos a orçamento."
        );
      }

      for (const exam of quoteExams) {
        const item = prices.find(
          price =>
            String(price.examId) === String(exam.exam)
        );

        if (
          !item ||
          !Number.isFinite(Number(item.price)) ||
          Number(item.price) <= 0
        ) {
          return sendError(
            res,
            400,
            `Falta indicar o preço do exame ${exam.name}.`
          );
        }

        exam.quotedPrice = Number(item.price);
      }

      request.quotedSubtotal = quoteExams.reduce(
        (sum, exam) => sum + exam.quotedPrice,
        0
      );

      request.collectionFee = Number(collectionFee);

      request.totalAmount =
        request.fixedSubtotal +
        request.quotedSubtotal +
        request.collectionFee;

      request.quoteMessage = String(message).slice(0, 1000);
      request.quoteSentAt = new Date();
      request.status = "quote_sent";

      request.statusHistory.push({
        status: "quote_sent",
        note: "Orçamento preparado e enviado ao paciente.",
        changedBy: req.user._id
      });

      await request.save();

      await notifyPatient(
        request,
        "Orçamento laboratorial",
        "O orçamento do teu pedido está disponível."
      );

      return res.json({
        success: true,
        message: "Orçamento enviado ao paciente.",
        request: serializeRequest(request)
      });
    } catch (error) {
      console.error("Erro ao enviar orçamento:", error);

      return sendError(
        res,
        500,
        "Não foi possível enviar o orçamento."
      );
    }
  }
);

// ==========================================
// TÉCNICO: CONSULTAR TAREFAS
// GET /technician/tasks
// ==========================================

router.get(
  "/technician/tasks",
  async (req, res) => {
    if (!canViewAssignedTasks(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para consultar tarefas laboratoriais."
      );
    }

    try {
      const technician =
        await getTechnicianProfile(req.user._id);

      if (!technician) {
        return sendError(
          res,
          403,
          "Não tens um perfil de técnico ativo."
        );
      }

      const requests =
        await LaboratoryRequest.find({
          technician: technician._id,
          status: {
            $in: [
              "technician_assigned",
              "on_the_way",
              "collected",
              "processing"
            ]
          }
        })
          .populate("patient", "name")
          .sort({ confirmedDate: 1 });

      return res.json({
        success: true,
        requests: requests.map(serializeRequest)
      });
    } catch (error) {
      console.error("Erro nas tarefas do técnico:", error);

      return sendError(
        res,
        500,
        "Não foi possível carregar as tarefas."
      );
    }
  }
);

/* ==========================================
   LOCALIZAÇÃO GPS — PARTILHA DO TÉCNICO
========================================== */

// TÉCNICO: INICIAR PARTILHA GPS
// POST /technician/requests/:requestId/location/start

router.post(
  "/technician/requests/:requestId/location/start",
  async (req, res) => {
    if (!canViewAssignedTasks(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para partilhar localização."
      );
    }

    if (!validId(req.params.requestId)) {
      return sendError(res, 400, "Pedido inválido.");
    }

    try {
      const technician = await getTechnicianProfile(
        req.user._id
      );

      if (!technician) {
        return sendError(
          res,
          403,
          "Perfil de técnico não autorizado."
        );
      }

      const request = await LaboratoryRequest.findOne({
        _id: req.params.requestId,
        technician: technician._id,
        serviceMode: "home_collection"
      });

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado ou não atribuído a ti."
        );
      }

      if (
        !["technician_assigned", "on_the_way"].includes(
          request.status
        )
      ) {
        return sendError(
          res,
          409,
          "A partilha GPS não está disponível nesta fase."
        );
      }

      request.technicianLiveLocation.enabled = true;
      request.technicianLiveLocation.sharingStartedAt =
        new Date();

      request.technicianLiveLocation.sharingStoppedAt = null;

      await request.save();

      return res.json({
        success: true,
        enabled: true,
        message: "Partilha GPS do técnico iniciada."
      });
    } catch (error) {
      console.error(
        "Erro ao iniciar GPS do técnico:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível iniciar a localização."
      );
    }
  }
);

// TÉCNICO: ENVIAR COORDENADAS GPS
// PATCH /technician/requests/:requestId/location

router.patch(
  "/technician/requests/:requestId/location",
  async (req, res) => {
    if (!canViewAssignedTasks(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para actualizar localização."
      );
    }

    if (!validId(req.params.requestId)) {
      return sendError(res, 400, "Pedido inválido.");
    }

    const {
      latitude,
      longitude,
      accuracy = null,
      heading = null,
      speed = null
    } = req.body || {};

    if (
      typeof latitude !== "number" ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      typeof longitude !== "number" ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return sendError(
        res,
        400,
        "Coordenadas GPS inválidas."
      );
    }

    if (
      accuracy !== null &&
      (
        typeof accuracy !== "number" ||
        !Number.isFinite(accuracy) ||
        accuracy < 0
      )
    ) {
      return sendError(res, 400, "Precisão GPS inválida.");
    }

    if (
      heading !== null &&
      (
        typeof heading !== "number" ||
        !Number.isFinite(heading) ||
        heading < 0 ||
        heading > 360
      )
    ) {
      return sendError(res, 400, "Direcção GPS inválida.");
    }

    if (
      speed !== null &&
      (
        typeof speed !== "number" ||
        !Number.isFinite(speed) ||
        speed < 0
      )
    ) {
      return sendError(res, 400, "Velocidade GPS inválida.");
    }

    try {
      const technician = await getTechnicianProfile(
        req.user._id
      );

      if (!technician) {
        return sendError(
          res,
          403,
          "Perfil de técnico não autorizado."
        );
      }

      const request = await LaboratoryRequest.findOne({
        _id: req.params.requestId,
        technician: technician._id,
        serviceMode: "home_collection"
      });

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado ou não atribuído a ti."
        );
      }

      if (
        !request.technicianLiveLocation?.enabled
      ) {
        return sendError(
          res,
          409,
          "A partilha GPS não está activa."
        );
      }

      if (
        !["technician_assigned", "on_the_way"].includes(
          request.status
        )
      ) {
        return sendError(
          res,
          409,
          "Esta tarefa já não permite actualizações GPS."
        );
      }

      const previousCapture =
        request.technicianLiveLocation.capturedAt
          ? new Date(
              request.technicianLiveLocation.capturedAt
            ).getTime()
          : 0;

      if (
        previousCapture &&
        Date.now() - previousCapture < 2000
      ) {
        return sendError(
          res,
          429,
          "Aguarda alguns segundos antes da próxima actualização."
        );
      }

      request.technicianLiveLocation.latitude = latitude;
      request.technicianLiveLocation.longitude = longitude;
      request.technicianLiveLocation.accuracy = accuracy;
      request.technicianLiveLocation.heading = heading;
      request.technicianLiveLocation.speed = speed;
      request.technicianLiveLocation.capturedAt = new Date();

      await request.save();

      return res.json({
        success: true,
        message: "Localização do técnico actualizada.",
        capturedAt:
          request.technicianLiveLocation.capturedAt
      });
    } catch (error) {
      console.error(
        "Erro ao actualizar GPS do técnico:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível actualizar a localização."
      );
    }
  }
);

// TÉCNICO: TERMINAR PARTILHA GPS
// POST /technician/requests/:requestId/location/stop

router.post(
  "/technician/requests/:requestId/location/stop",
  async (req, res) => {
    if (!canViewAssignedTasks(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para terminar a partilha."
      );
    }

    if (!validId(req.params.requestId)) {
      return sendError(res, 400, "Pedido inválido.");
    }

    try {
      const technician = await getTechnicianProfile(
        req.user._id
      );

      if (!technician) {
        return sendError(
          res,
          403,
          "Perfil de técnico não autorizado."
        );
      }

      const request = await LaboratoryRequest.findOne({
        _id: req.params.requestId,
        technician: technician._id
      });

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado ou não atribuído a ti."
        );
      }

      request.technicianLiveLocation.enabled = false;
      request.technicianLiveLocation.sharingStoppedAt =
        new Date();

      await request.save();

      return res.json({
        success: true,
        enabled: false,
        message: "Partilha GPS terminada."
      });
    } catch (error) {
      console.error(
        "Erro ao terminar GPS do técnico:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível terminar a partilha."
      );
    }
  }
);


// ==========================================
// PACIENTE: CONSULTAR LOCALIZAÇÃO DO TÉCNICO
// E LOCALIZAÇÃO DE DESTINO PARA CÁLCULO DO ETA
// GET /requests/:requestId/technician-location
// ==========================================

router.get(
  "/requests/:requestId/technician-location",
  async (req, res) => {
    if (!validId(req.params.requestId)) {
      return sendError(res, 400, "Pedido inválido.");
    }

    try {
      const request = await LaboratoryRequest.findOne({
        _id: req.params.requestId,
        patient: req.user._id,
        serviceMode: "home_collection"
      }).select(
        "technicianLiveLocation liveLocation status"
      );

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado."
        );
      }

      // ======================================
      // DESTINO: LOCALIZAÇÃO PARTILHADA PELO PACIENTE
      // ======================================

      const patientLocation =
        request.liveLocation || {};

      const destinationAvailable =
        patientLocation.enabled === true &&
        Number.isFinite(patientLocation.latitude) &&
        Number.isFinite(patientLocation.longitude);

      const destination = destinationAvailable
        ? {
            latitude: patientLocation.latitude,
            longitude: patientLocation.longitude,
            accuracy: patientLocation.accuracy,
            capturedAt: patientLocation.capturedAt
          }
        : null;

      // ======================================
      // POSIÇÃO ACTUAL DO TÉCNICO
      // ======================================

      const location =
        request.technicianLiveLocation || {};

      const technicianAvailable =
        location.enabled === true &&
        Number.isFinite(location.latitude) &&
        Number.isFinite(location.longitude);

      // Técnico ainda não partilhou localização
      if (!technicianAvailable) {
        return res.json({
          success: true,
          enabled: Boolean(location.enabled),
          available: false,
          status: request.status,
          location: null,
          destination,
          destinationAvailable
        });
      }

      // ======================================
      // RESPOSTA COMPLETA PARA O PACIENTE
      // ======================================

      return res.json({
        success: true,
        enabled: true,
        available: true,
        status: request.status,

        location: {
          latitude: location.latitude,
          longitude: location.longitude,
          accuracy: location.accuracy,
          heading: location.heading,
          speed: location.speed,
          capturedAt: location.capturedAt
        },

        destination,
        destinationAvailable
      });

    } catch (error) {
      console.error(
        "Erro ao consultar localização do técnico:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível consultar a localização do técnico."
      );
    }
  }
);

// ==========================================
// TÉCNICO: ATUALIZAR ESTADO
// PATCH /technician/requests/:requestId/status
// ==========================================

router.patch(
  "/technician/requests/:requestId/status",
  async (req, res) => {
    if (!canUpdateSamples(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para atualizar tarefas laboratoriais."
      );
    }

    if (!validId(req.params.requestId)) {
      return sendError(
        res,
        400,
        "Pedido inválido."
      );
    }

    const {
      status,
      note = "",
      sampleReference = ""
    } = req.body || {};

    if (!TECHNICIAN_STATUSES.includes(status)) {
      return sendError(
        res,
        400,
        "Estado de tarefa inválido."
      );
    }

    try {
      const technician =
        await getTechnicianProfile(req.user._id);

      if (!technician) {
        return sendError(
          res,
          403,
          "Perfil de técnico não autorizado."
        );
      }

      const request =
        await LaboratoryRequest.findOne({
          _id: req.params.requestId,
          technician: technician._id
        });

      if (!request) {
        return sendError(
          res,
          404,
          "Tarefa não encontrada ou não atribuída a ti."
        );
      }

      const allowedTransitions = {
        technician_assigned: ["on_the_way"],
        on_the_way: ["collected"],
        collected: ["processing"],
        processing: []
      };

      if (
        !(allowedTransitions[request.status] || [])
          .includes(status)
      ) {
        return sendError(
          res,
          409,
          "Esta alteração de estado não é permitida."
        );
      }

      if (
        status === "collected" &&
        !String(sampleReference).trim()
      ) {
        return sendError(
          res,
          400,
          "Indica a referência da amostra recolhida."
        );
      }

      request.status = status;

      if (status === "collected") {
  request.collectedAt = new Date();

  request.sampleReference = String(
    sampleReference
  ).trim().slice(0, 100);

  // Terminar automaticamente as duas partilhas GPS.
const stoppedAt = new Date();

request.liveLocation.enabled = false;
request.liveLocation.sharingStoppedAt = stoppedAt;

request.technicianLiveLocation.enabled = false;
request.technicianLiveLocation.sharingStoppedAt =
  stoppedAt;
}

      request.statusHistory.push({
        status,
        note: String(note).slice(0, 500),
        changedBy: req.user._id
      });

      await request.save();

      return res.json({
        success: true,
        message: "Estado atualizado.",
        request: serializeRequest(request)
      });
    } catch (error) {
      console.error("Erro ao atualizar tarefa:", error);

      return sendError(
        res,
        500,
        "Não foi possível atualizar a tarefa."
      );
    }
  }
);

// ==========================================
// GESTÃO: CARREGAR RESULTADO LABORATORIAL
// POST /admin/requests/:requestId/results
// multipart/form-data: file
// ==========================================

router.post(
  "/admin/requests/:requestId/results",
  uploadMiddleware,
  async (req, res) => {
    if (!canUploadResults(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para carregar resultados."
      );
    }

    if (!validId(req.params.requestId)) {
      return sendError(
        res,
        400,
        "Pedido inválido."
      );
    }

    if (!req.file) {
      return sendError(
        res,
        400,
        "Seleciona um ficheiro."
      );
    }

    if (!isR2Configured()) {
      return sendError(
        res,
        503,
        "O armazenamento privado de ficheiros não está configurado."
      );
    }

    const detectedType = detectFileType(req.file.buffer);

    if (!detectedType) {
      return sendError(
        res,
        400,
        "Formato inválido. Envia PDF, JPEG ou PNG."
      );
    }

    if (detectedType !== req.file.mimetype) {
      return sendError(
        res,
        400,
        "O conteúdo do ficheiro não corresponde ao formato declarado."
      );
    }

    try {
      const request =
        await LaboratoryRequest.findById(
          req.params.requestId
        );

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado."
        );
      }

      if (
        request.status !== "processing" &&
        request.status !== "results_available"
      ) {
        return sendError(
          res,
          409,
          "O pedido precisa estar em processamento ou ter resultados publicados para receber uma nova versão."
        );
      }

      const safeName = String(
        req.file.originalname || "resultado"
      )
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 180);

      const storageKey =
        `laboratory-results/${request._id}/${randomUUID()}-${safeName}`;

      await uploadPrivateFile({
        key: storageKey,
        buffer: req.file.buffer,
        contentType: detectedType
      });

      // As versões rejeitadas anteriores deixam de participar
      // no processo de validação da nova versão.
      for (const previousFile of request.resultFiles) {
        if (previousFile.validationStatus === "rejected") {
          previousFile.validationStatus = "superseded";
        }
      }

      // Uma nova versão exige nova validação.
      request.resultFiles.push({
        storageKey,
        originalName: safeName,
        mimeType: detectedType,
        size: req.file.size,
        uploadedAt: new Date(),
        uploadedBy: req.user._id,
        validationStatus: "pending"
      });

      // Se já estava publicado, reabre o processo.
      if (request.status === "results_available") {
        request.status = "processing";

        request.statusHistory.push({
          status: "processing",
          note: "Uma nova versão de resultado foi carregada e aguarda validação.",
          changedBy: req.user._id
        });
      }

      try {
        await request.save();
      } catch (saveError) {
        await deletePrivateFile(storageKey).catch(() => {});
        throw saveError;
      }

      return res.status(201).json({
        success: true,
        message: "Resultado carregado e enviado para validação.",
        request: serializeRequest(request)
      });
    } catch (error) {
      console.error("Erro ao carregar resultado:", error);

      return sendError(
        res,
        500,
        "Não foi possível carregar o resultado."
      );
    }
  }
);

// ==========================================
// VALIDADOR: LISTAR RESULTADOS PENDENTES
// GET /admin/validation-requests
// ==========================================

router.get(
  "/admin/validation-requests",
  async (req, res) => {
    if (!canValidateResults(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para consultar resultados pendentes."
      );
    }

    try {
      const requests = await LaboratoryRequest.find({
        status: {
          $in: ["processing", "results_available"]
        },
        resultFiles: {
          $elemMatch: {
            validationStatus: "pending"
          }
        }
      })
        .populate("patient", "name email")
        .sort({ updatedAt: -1 })
        .limit(200);

      const pendingRequests = requests.map(request => {
        const serialized = serializeRequest(request);

        return {
          ...serialized,
          resultFiles: serialized.resultFiles.filter(
            file => file.validationStatus === "pending"
          )
        };
      });

      return res.json({
        success: true,
        total: pendingRequests.length,
        requests: pendingRequests
      });
    } catch (error) {
      console.error(
        "Erro ao carregar resultados para validação:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível carregar os resultados pendentes."
      );
    }
  }
);

// ==========================================
// VALIDADOR: VALIDAR OU REJEITAR RESULTADO
// PATCH /admin/requests/:requestId/results/:fileId/validate
// ==========================================

router.patch(
  "/admin/requests/:requestId/results/:fileId/validate",
  async (req, res) => {
    if (!canValidateResults(req.user)) {
      return sendError(
        res,
        403,
        "Não tens permissão para validar resultados."
      );
    }

    const { requestId, fileId } = req.params;
    const { decision, note = "" } = req.body || {};

    if (!validId(requestId) || !validId(fileId)) {
      return sendError(
        res,
        400,
        "Identificador inválido."
      );
    }

    if (!["approved", "rejected"].includes(decision)) {
      return sendError(
        res,
        400,
        "Decisão de validação inválida."
      );
    }

    if (
      typeof note !== "string" ||
      note.length > 500
    ) {
      return sendError(
        res,
        400,
        "A nota de validação é inválida."
      );
    }

    try {
      const request =
        await LaboratoryRequest.findById(requestId);

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado."
        );
      }

      const file = request.resultFiles.id(fileId);

      if (!file) {
        return sendError(
          res,
          404,
          "Ficheiro não encontrado."
        );
      }

      if (
        request.status !== "processing" &&
        request.status !== "results_available"
      ) {
        return sendError(
          res,
          409,
          "O pedido não está numa fase de validação de resultados."
        );
      }

      if (file.validationStatus !== "pending") {
        return sendError(
          res,
          409,
          "Este ficheiro já foi validado. Carrega uma nova versão se necessário."
        );
      }

      file.validationStatus = decision;
      file.validatedBy = req.user._id;
      file.validatedAt = new Date();
      file.validationNote = note.trim();

      const activeResultFiles = request.resultFiles.filter(
        item => item.validationStatus !== "superseded"
      );

      const allApproved =
        activeResultFiles.length > 0 &&
        activeResultFiles.every(
          item => item.validationStatus === "approved"
        );

      if (
        allApproved &&
        request.status !== "results_available"
      ) {
        request.status = "results_available";

        request.statusHistory.push({
          status: "results_available",
          note: "Todos os resultados foram validados e publicados.",
          changedBy: req.user._id
        });
      }

      await request.save();

      if (allApproved) {
        await notifyPatient(
          request,
          "Resultados disponíveis",
          "Os resultados das tuas análises foram validados e já podem ser consultados."
        );
      }

      return res.json({
        success: true,
        message: decision === "approved"
          ? "Resultado aprovado."
          : "Resultado rejeitado.",
        request: serializeRequest(request)
      });
    } catch (error) {
      console.error("Erro ao validar resultado:", error);

      return sendError(
        res,
        500,
        "Não foi possível validar o resultado."
      );
    }
  }
);


// ==========================================
// PACIENTE / ADMIN / VALIDADOR: DESCARREGAR RESULTADO
// GET /requests/:requestId/results/:fileId/download
// ==========================================

router.get(
  "/requests/:requestId/results/:fileId/download",
  async (req, res) => {
    const { requestId, fileId } = req.params;

    if (!validId(requestId) || !validId(fileId)) {
      return sendError(
        res,
        400,
        "Identificador inválido."
      );
    }

    if (!isR2Configured()) {
      return sendError(
        res,
        503,
        "Armazenamento de resultados indisponível."
      );
    }

    try {
      const request = await LaboratoryRequest.findById(
        requestId
      );

      if (!request) {
        return sendError(
          res,
          404,
          "Pedido não encontrado."
        );
      }

      const file = request.resultFiles.id(fileId);

      if (!file) {
        return sendError(
          res,
          404,
          "Ficheiro não encontrado."
        );
      }

      const isOwner =
        String(request.patient) === String(req.user._id);

      const authorizedAdmin = isAdmin(req.user);

      const authorizedValidator =
        canValidateResults(req.user) &&
        file.validationStatus === "pending";

      // O validador só pode abrir resultados pendentes.
      // Não recebe acesso automático a resultados já publicados.
      if (
        !isOwner &&
        !authorizedAdmin &&
        !authorizedValidator
      ) {
        return sendError(
          res,
          403,
          "Não tens autorização para consultar este resultado."
        );
      }

      if (file.validationStatus === "superseded") {
        return sendError(
          res,
          410,
          "Esta versão do resultado foi substituída."
        );
      }

      // Pacientes só podem consultar resultados publicados.
      if (isOwner && !authorizedAdmin) {
        if (
          request.status !== "results_available" ||
          file.validationStatus !== "approved"
        ) {
          return sendError(
            res,
            403,
            "Este resultado ainda não foi publicado."
          );
        }
      }

      // Funcionários administrativos mantêm o acesso
      // legado aos resultados aprovados.
      if (
        authorizedAdmin &&
        file.validationStatus !== "approved" &&
        file.validationStatus !== "pending"
      ) {
        return sendError(
          res,
          403,
          "Este resultado não está disponível."
        );
      }

      const url = await createPrivateDownloadUrl(
        file.storageKey,
        120
      );

      return res.json({
        success: true,
        url,
        expiresIn: 120
      });
    } catch (error) {
      console.error(
        "Erro ao gerar link de resultado:",
        error
      );

      return sendError(
        res,
        500,
        "Não foi possível disponibilizar o resultado."
      );
    }
  }
);

export default router;
