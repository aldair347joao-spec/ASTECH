
import { Router } from "express";
import mongoose from "mongoose";

import HealthPayment from "../models/HealthPayment.js";
import HealthAppointment from "../models/HealthAppointment.js";
import HealthProfessional from "../models/HealthProfessional.js";
import PaymentSettings from "../models/PaymentSettings.js";

import {
  authenticate,
  hasHealthPermission
} from "../middleware/auth.js";

import {
  createHealthNotification
} from "../services/healthNotificationService.js";

const router = Router();

router.use(authenticate);

// ==========================================
// CONFIGURAÇÕES
// ==========================================

const ADMIN_ROLES = ["super_admin", "admin"];

const PAYMENT_STATUSES = [
  "awaiting_payment",
  "under_review",
  "approved",
  "rejected",
  "cancelled",
  "refund_pending",
  "refunded"
];

const PLATFORM_FEE_PERCENTAGE = 5;
const MAX_PROOF_SIZE = 5 * 1024 * 1024;
const GRIDFS_BUCKET_NAME = "healthPaymentProofs";

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp"
];

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function isValidId(id) {
  return mongoose.isValidObjectId(id);
}

function isAdmin(user) {
  return ADMIN_ROLES.includes(user?.role);
}

function canReviewHealthPayments(user) {
  return (
    isAdmin(user) ||
    hasHealthPermission(
      user,
      "health.payments.review"
    )
  );
}

function canViewProfessionalPayments(user) {
  return (
    isAdmin(user) ||
    hasHealthPermission(
      user,
      "health.appointments.received"
    )
  );
}

function getBucket() {
  if (!mongoose.connection.db) {
    throw new Error("MongoDB não está disponível.");
  }

  return new mongoose.mongo.GridFSBucket(
    mongoose.connection.db,
    {
      bucketName: GRIDFS_BUCKET_NAME
    }
  );
}

function calculateAmounts(amount) {
  const platformFeeAmount =
    Math.round(amount * PLATFORM_FEE_PERCENTAGE) / 100;

  const professionalNetAmount =
    Math.round((amount - platformFeeAmount) * 100) / 100;

  return {
    platformFeeAmount,
    professionalNetAmount
  };
}

function getPaymentInstructions(settings, method) {
  if (method === "multicaixa_express") {
    const data = settings.multicaixaExpress || {};

    if (!data.number || !data.holder) {
      return null;
    }

    return {
      method,
      title: "Multicaixa Express",
      number: data.number,
      holder: data.holder,
      instructions: settings.instructions || ""
    };
  }

  if (method === "bank_transfer_bfa") {
    const data = settings.bfa || {};

    if (!data.holder || (!data.iban && !data.account)) {
      return null;
    }

    return {
      method,
      title: "Transferência bancária BFA",
      holder: data.holder,
      account: data.account || "",
      iban: data.iban || "",
      instructions: settings.instructions || ""
    };
  }

  return null;
}

function safeProof(proof) {
  if (!proof?.originalName) {
    return null;
  }

  return {
    originalName: proof.originalName,
    mimeType: proof.mimeType,
    size: proof.size,
    uploadedAt: proof.uploadedAt
  };
}

function serializePayment(payment) {
  return {
    id: payment._id,
    appointment: payment.appointment,
    patient: payment.patient,
    professional: payment.professional,
    paymentMethod: payment.paymentMethod,
    amount: payment.amount,
    currency: payment.currency,
    platformFeePercentage: payment.platformFeePercentage,
    platformFeeAmount: payment.platformFeeAmount,
    professionalNetAmount: payment.professionalNetAmount,
    status: payment.status,
    proof: safeProof(payment.proof),
    paymentReference: payment.paymentReference,
    payerName: payment.payerName,
    payerPhone: payment.payerPhone,
    submittedAt: payment.submittedAt,
    verifiedBy: payment.verifiedBy,
    verifiedAt: payment.verifiedAt,
    rejectionReason: payment.rejectionReason,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt
  };
}

function detectMimeType(buffer) {
  if (
    buffer.length >= 5 &&
    buffer.subarray(0, 5).toString("ascii") === "%PDF-"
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

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

function decodeProof(data) {
  if (typeof data !== "string" || !data.trim()) {
    return null;
  }

  const base64 = data.replace(
    /^data:[^;]+;base64,/i,
    ""
  );

  if (
    !base64 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) ||
    base64.length % 4 !== 0
  ) {
    return null;
  }

  const buffer = Buffer.from(base64, "base64");

  if (
    !buffer.length ||
    buffer.length > MAX_PROOF_SIZE ||
    buffer.toString("base64") !== base64
  ) {
    return null;
  }

  const mimeType = detectMimeType(buffer);

  if (
    !mimeType ||
    !ALLOWED_MIME_TYPES.includes(mimeType)
  ) {
    return null;
  }

  return {
    buffer,
    mimeType
  };
}

function safeFilename(name) {
  return String(name || "comprovativo")
    .replace(/[\/\\\r\n"]/g, "_")
    .slice(0, 255);
}

function getStatusFilter(status) {
  if (!status) {
    return {};
  }

  if (!PAYMENT_STATUSES.includes(status)) {
    return null;
  }

  return {
    status
  };
}

async function deleteGridFile(storageKey) {
  if (!storageKey || !isValidId(storageKey)) {
    return;
  }

  try {
    const bucket = getBucket();

    await bucket.delete(
      new mongoose.Types.ObjectId(storageKey)
    );
  } catch (error) {
    console.error(
      "Aviso ao remover comprovativo:",
      error.message
    );
  }
}

// Notificações não devem invalidar uma operação
// que já foi concluída com sucesso na base de dados.

async function notifySafely(notification) {
  try {
    await createHealthNotification(notification);
  } catch (error) {
    console.error(
      "Falha ao criar notificação de pagamento:",
      error.message
    );
  }
}

// ==========================================
// CONTROLO DE ACESSO AOS COMPROVATIVOS
// ==========================================

async function getPaymentAccess(payment, user) {
  if (!payment || !user) {
    return false;
  }

  if (isAdmin(user)) {
    return true;
  }

  if (
    hasHealthPermission(
      user,
      "health.payments.review"
    )
  ) {
    return true;
  }

  if (
    String(payment.patient) === String(user._id)
  ) {
    return true;
  }

  const professional = await HealthProfessional.findOne({
    _id: payment.professional,
    user: user._id
  }).select("_id");

  return Boolean(professional);
}

// ==========================================
// INICIAR PAGAMENTO
// POST /api/health-payments/:appointmentId
// ==========================================

router.post("/:appointmentId", async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { paymentMethod } = req.body || {};

    if (!isValidId(appointmentId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador da consulta inválido."
      });
    }

    const allowedMethods = [
      "multicaixa_express",
      "bank_transfer_bfa"
    ];

    if (!allowedMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Selecciona um método de pagamento válido."
      });
    }

    const appointment = await HealthAppointment.findById(
      appointmentId
    );

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Consulta não encontrada."
      });
    }

    if (
      String(appointment.patient) !== String(req.user._id)
    ) {
      return res.status(403).json({
        success: false,
        message: "Não tens autorização para pagar esta consulta."
      });
    }

    if (appointment.status !== "confirmed") {
      return res.status(400).json({
        success: false,
        message: "Só podes pagar consultas já confirmadas pelo profissional."
      });
    }

    const professional = await HealthProfessional.findById(
      appointment.professional
    );

    if (
      !professional ||
      professional.status !== "active"
    ) {
      return res.status(404).json({
        success: false,
        message: "O perfil do profissional não está disponível."
      });
    }

    const amount = Number(professional.consultationFee);

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "O profissional ainda não configurou um preço válido para a consulta."
      });
    }

    // Reutiliza os dados de pagamento da Academia.

    const settings = await PaymentSettings.findOne().lean();

    if (!settings) {
      return res.status(503).json({
        success: false,
        message: "Os dados de pagamento da plataforma ainda não estão configurados."
      });
    }

    const paymentInstructions = getPaymentInstructions(
      settings,
      paymentMethod
    );

    if (!paymentInstructions) {
      return res.status(409).json({
        success: false,
        message: paymentMethod === "multicaixa_express"
          ? "Os dados do Multicaixa Express ainda não estão completos."
          : "Os dados bancários do BFA ainda não estão completos."
      });
    }

    const {
      platformFeeAmount,
      professionalNetAmount
    } = calculateAmounts(amount);

    let payment = await HealthPayment.findOne({
      appointment: appointment._id
    });

    if (payment) {
      if (
        !["awaiting_payment", "rejected"].includes(payment.status)
      ) {
        return res.status(409).json({
          success: false,
          message: "Este pagamento já foi submetido ou validado."
        });
      }

      // Guardar referência do comprovativo anterior.
      const previousProofKey =
        payment.proof?.storageKey || null;

      // Actualizar os dados financeiros.
      payment.paymentMethod = paymentMethod;
      payment.amount = amount;
      payment.platformFeePercentage =
        PLATFORM_FEE_PERCENTAGE;
      payment.platformFeeAmount = platformFeeAmount;
      payment.professionalNetAmount =
        professionalNetAmount;

      payment.status = "awaiting_payment";

      // Limpar o comprovativo anterior.
      payment.proof = {
        storageKey: null,
        originalName: null,
        mimeType: null,
        size: 0,
        uploadedAt: null
      };

      // Limpar dados da tentativa anterior.
      payment.paymentReference = "";
      payment.payerName = "";
      payment.payerPhone = "";
      payment.submittedAt = null;
      payment.verifiedBy = null;
      payment.verifiedAt = null;
      payment.rejectionReason = "";

      await payment.save();

      // Remover ficheiro antigo do GridFS.
      if (previousProofKey) {
        await deleteGridFile(previousProofKey);
      }

    } else {
      payment = await HealthPayment.create({
        appointment: appointment._id,
        patient: appointment.patient,
        professional: professional._id,
        paymentMethod,
        amount,
        currency: "AOA",
        platformFeePercentage: PLATFORM_FEE_PERCENTAGE,
        platformFeeAmount,
        professionalNetAmount,
        status: "awaiting_payment"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Instruções de pagamento carregadas.",
      payment: serializePayment(payment),
      paymentInstructions
    });

  } catch (error) {
    console.error(
      "Erro ao iniciar pagamento de consulta:",
      error
    );

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Já existe um pagamento associado a esta consulta."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Não foi possível iniciar o pagamento."
    });
  }
});

// ==========================================
// ENVIAR COMPROVATIVO
// POST /api/health-payments/:paymentId/proof
// ==========================================

router.post("/:paymentId/proof", async (req, res) => {
  try {
    const { paymentId } = req.params;

    if (!isValidId(paymentId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador do pagamento inválido."
      });
    }

    const payment = await HealthPayment.findById(paymentId);

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Pagamento não encontrado."
      });
    }

    if (
      String(payment.patient) !== String(req.user._id)
    ) {
      return res.status(403).json({
        success: false,
        message: "Apenas o paciente responsável pode enviar o comprovativo."
      });
    }

    if (
      !["awaiting_payment", "rejected"].includes(payment.status)
    ) {
      return res.status(409).json({
        success: false,
        message: "Este pagamento não permite o envio de outro comprovativo."
      });
    }

    const {
      file,
      paymentReference,
      payerName,
      payerPhone
    } = req.body || {};

    if (!file || typeof file !== "object") {
      return res.status(400).json({
        success: false,
        message: "Selecciona o comprovativo do pagamento."
      });
    }

    const decoded = decodeProof(file.data);

    if (!decoded) {
      return res.status(400).json({
        success: false,
        message: "Ficheiro inválido. Envia PDF, JPEG, PNG ou WebP até 5 MB."
      });
    }

    const originalName = safeFilename(file.originalName);

    if (!originalName) {
      return res.status(400).json({
        success: false,
        message: "O nome do ficheiro é inválido."
      });
    }

    const bucket = getBucket();

    const oldStorageKey =
      payment.proof?.storageKey || null;

    const uploadStream = bucket.openUploadStream(
      `health-payment-${payment._id}-${Date.now()}`,
      {
        contentType: decoded.mimeType,
        metadata: {
          paymentId: String(payment._id),
          patientId: String(payment.patient),
          purpose: "health_payment_proof"
        }
      }
    );

    await new Promise((resolve, reject) => {
      uploadStream.once("finish", resolve);
      uploadStream.once("error", reject);
      uploadStream.end(decoded.buffer);
    });

    try {
      payment.proof = {
        storageKey: String(uploadStream.id),
        originalName,
        mimeType: decoded.mimeType,
        size: decoded.buffer.length,
        uploadedAt: new Date()
      };

      payment.paymentReference = String(
        paymentReference || ""
      ).trim().slice(0, 150);

      payment.payerName = String(
        payerName || ""
      ).trim().slice(0, 150);

      payment.payerPhone = String(
        payerPhone || ""
      ).trim().slice(0, 30);

      payment.submittedAt = new Date();
      payment.status = "under_review";
      payment.rejectionReason = "";
      payment.verifiedBy = null;
      payment.verifiedAt = null;

      await payment.save();

    } catch (saveError) {
      await deleteGridFile(String(uploadStream.id));
      throw saveError;
    }

    if (oldStorageKey) {
      await deleteGridFile(oldStorageKey);
    }

    const professional = await HealthProfessional.findById(
      payment.professional
    ).select("user");

    if (professional?.user) {
      await notifySafely({
        recipient: professional.user,
        actor: req.user._id,
        type: "health_payment_submitted",
        title: "Novo comprovativo de pagamento",
        message: "Um paciente enviou um comprovativo que aguarda validação.",
        appointmentId: payment.appointment,
        paymentId: payment._id
      });
    }

    return res.status(201).json({
      success: true,
      message: "Comprovativo enviado. O pagamento aguarda validação.",
      payment: serializePayment(payment)
    });

  } catch (error) {
    console.error(
      "Erro ao enviar comprovativo:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível enviar o comprovativo."
    });
  }
});

// ==========================================
// VALIDAR OU REJEITAR PAGAMENTO
// PATCH /api/health-payments/:paymentId/review
// ==========================================

router.patch(
  "/:paymentId/review",
  async (req, res) => {
    try {
      if (!canReviewHealthPayments(req.user)) {
        return res.status(403).json({
          success: false,
          message: "Não tens permissão para validar pagamentos da Tele Saúde."
        });
      }

      const { paymentId } = req.params;
      const { decision, reason } = req.body || {};

      if (!isValidId(paymentId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador do pagamento inválido."
        });
      }

      if (!["approve", "reject"].includes(decision)) {
        return res.status(400).json({
          success: false,
          message: "Decisão inválida. Escolhe aprovar ou rejeitar."
        });
      }

      const rejectionReason = String(reason || "")
        .trim()
        .slice(0, 500);

      if (
        decision === "reject" &&
        !rejectionReason
      ) {
        return res.status(400).json({
          success: false,
          message: "Indica o motivo da rejeição."
        });
      }

      const payment = await HealthPayment.findById(paymentId);

      if (!payment) {
        return res.status(404).json({
          success: false,
          message: "Pagamento não encontrado."
        });
      }

      if (payment.status !== "under_review") {
        return res.status(409).json({
          success: false,
          message: "Este pagamento não está pendente de validação."
        });
      }

      if (!payment.proof?.storageKey) {
        return res.status(400).json({
          success: false,
          message: "Não existe comprovativo associado a este pagamento."
        });
      }

      const appointment = await HealthAppointment.findById(
        payment.appointment
      ).select("status");

      if (
        !appointment ||
        appointment.status !== "confirmed"
      ) {
        return res.status(409).json({
          success: false,
          message: "A consulta já não está confirmada. Não é possível validar este pagamento."
        });
      }

      const update = {
        status: decision === "approve"
          ? "approved"
          : "rejected",

        verifiedBy: req.user._id,
        verifiedAt: new Date(),

        rejectionReason: decision === "reject"
          ? rejectionReason
          : ""
      };

      // Actualização atómica para evitar
      // decisões simultâneas sobre o mesmo pagamento.

      const updatedPayment =
        await HealthPayment.findOneAndUpdate(
          {
            _id: payment._id,
            status: "under_review",
            "proof.storageKey": payment.proof.storageKey
          },
          {
            $set: update
          },
          {
            new: true,
            runValidators: true
          }
        );

      if (!updatedPayment) {
        return res.status(409).json({
          success: false,
          message: "Este pagamento já foi validado por outro utilizador."
        });
      }

      await notifySafely({
        recipient: payment.patient,
        actor: req.user._id,
        type: decision === "approve"
          ? "health_payment_approved"
          : "health_payment_rejected",

        title: decision === "approve"
          ? "Pagamento aprovado"
          : "Pagamento rejeitado",

        message: decision === "approve"
          ? "O teu pagamento foi validado. Já podes consultar o estado de acesso à tua consulta."
          : `O teu comprovativo foi rejeitado. Motivo: ${rejectionReason}`,

        appointmentId: payment.appointment,
        paymentId: payment._id
      });

      return res.json({
        success: true,
        message: decision === "approve"
          ? "Pagamento aprovado com sucesso."
          : "Pagamento rejeitado. O paciente poderá enviar um novo comprovativo.",

        payment: serializePayment(updatedPayment)
      });

    } catch (error) {
      console.error(
        "Erro ao validar pagamento da Tele Saúde:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível validar o pagamento."
      });
    }
  }
);

// ==========================================
// DESCARREGAR COMPROVATIVO
// GET /api/health-payments/:paymentId/proof
// ==========================================

router.get("/:paymentId/proof", async (req, res) => {
  try {
    const { paymentId } = req.params;

    if (!isValidId(paymentId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador do pagamento inválido."
      });
    }

    const payment = await HealthPayment.findById(paymentId);

    if (!payment || !payment.proof?.storageKey) {
      return res.status(404).json({
        success: false,
        message: "Comprovativo não encontrado."
      });
    }

    const authorized = await getPaymentAccess(
      payment,
      req.user
    );

    if (!authorized) {
      return res.status(403).json({
        success: false,
        message: "Não tens autorização para consultar este comprovativo."
      });
    }

    if (!isValidId(payment.proof.storageKey)) {
      return res.status(404).json({
        success: false,
        message: "Referência do comprovativo inválida."
      });
    }

    const bucket = getBucket();

    const fileId = new mongoose.Types.ObjectId(
      payment.proof.storageKey
    );

    const files = await bucket.find({
      _id: fileId,
      "metadata.paymentId": String(payment._id),
      "metadata.purpose": "health_payment_proof"
    }).toArray();

    if (!files.length) {
      return res.status(404).json({
        success: false,
        message: "O ficheiro do comprovativo não está disponível."
      });
    }

    const file = files[0];

    res.setHeader(
      "Content-Type",
      "application/octet-stream"
    );

    res.setHeader(
      "Content-Length",
      file.length
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeFilename(payment.proof.originalName)}"`
    );

    res.setHeader(
      "X-Content-Type-Options",
      "nosniff"
    );

    res.setHeader(
      "Cache-Control",
      "private, no-store, no-cache, must-revalidate"
    );

    const downloadStream = bucket.openDownloadStream(fileId);

    downloadStream.on("error", (error) => {
      console.error(
        "Erro ao descarregar comprovativo:",
        error.message
      );

      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: "Não foi possível descarregar o comprovativo."
        });
      } else {
        res.destroy(error);
      }
    });

    return downloadStream.pipe(res);

  } catch (error) {
    console.error(
      "Erro ao consultar comprovativo:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar o comprovativo."
    });
  }
});

// ==========================================
// PAGAMENTOS DO PACIENTE
// GET /api/health-payments/my
// ==========================================

router.get("/my", async (req, res) => {
  try {
    const payments = await HealthPayment.find({
      patient: req.user._id
    })
      .populate({
        path: "appointment",
        select: "startAt endAt consultationMode status"
      })
      .populate({
        path: "professional",
        select: "publicName profession specialty"
      })
      .sort({
        createdAt: -1
      })
      .lean();

    return res.json({
      success: true,
      payments: payments.map(serializePayment)
    });

  } catch (error) {
    console.error(
      "Erro ao consultar pagamentos do paciente:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar os teus pagamentos."
    });
  }
});

// ==========================================
// PAGAMENTOS DO PROFISSIONAL
// GET /api/health-payments/professional/my
// ==========================================

router.get(
  "/professional/my",
  async (req, res) => {
    try {
      if (!canViewProfessionalPayments(req.user)) {
        return res.status(403).json({
          success: false,
          message: "Não tens permissão para consultar os pagamentos profissionais."
        });
      }

      const statusFilter = getStatusFilter(
        req.query.status
      );

      if (statusFilter === null) {
        return res.status(400).json({
          success: false,
          message: "Estado de pagamento inválido.",
          allowedStatuses: PAYMENT_STATUSES
        });
      }

      const professional = await HealthProfessional.findOne({
        user: req.user._id,
        status: "active"
      }).select("_id");

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      const payments = await HealthPayment.find({
        professional: professional._id,
        ...statusFilter
      })
        .populate({
          path: "patient",
          select: "name email"
        })
        .populate({
          path: "appointment",
          select: "startAt endAt consultationMode status"
        })
        .sort({
          createdAt: -1
        })
        .lean();

      return res.json({
        success: true,
        total: payments.length,
        payments: payments.map(serializePayment)
      });

    } catch (error) {
      console.error(
        "Erro ao consultar pagamentos profissionais:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível consultar os pagamentos."
      });
    }
  }
);

// ==========================================
// PAGAMENTOS PARA ADMINISTRAÇÃO
// GET /api/health-payments/admin
// ==========================================

router.get(
  "/admin",
  async (req, res) => {
    try {
      if (!canReviewHealthPayments(req.user)) {
        return res.status(403).json({
          success: false,
          message: "Não tens permissão para consultar os pagamentos da Tele Saúde."
        });
      }

      const statusFilter = getStatusFilter(
        req.query.status
      );

      if (statusFilter === null) {
        return res.status(400).json({
          success: false,
          message: "Estado de pagamento inválido.",
          allowedStatuses: PAYMENT_STATUSES
        });
      }

      const payments = await HealthPayment.find(
        statusFilter
      )
        .populate({
          path: "patient",
          select: "name email"
        })
        .populate({
          path: "professional",
          select: "publicName profession"
        })
        .populate({
          path: "appointment",
          select: "startAt endAt consultationMode status"
        })
        .sort({
          createdAt: -1
        })
        .lean();

      return res.json({
        success: true,
        total: payments.length,
        payments: payments.map(serializePayment)
      });

    } catch (error) {
      console.error(
        "Erro ao consultar pagamentos administrativos:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível consultar os pagamentos."
      });
    }
  }
);

export default router;
