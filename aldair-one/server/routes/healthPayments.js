
import { Router } from "express";
import mongoose from "mongoose";

import HealthPayment from "../models/HealthPayment.js";
import HealthAppointment from "../models/HealthAppointment.js";
import HealthProfessional from "../models/HealthProfessional.js";
import PaymentSettings from "../models/PaymentSettings.js";

import {
  authenticate,
  authorize
} from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

const ADMIN_ROLES = ["super_admin", "admin"];
const PLATFORM_FEE_PERCENTAGE = 5;

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function isValidId(id) {
  return mongoose.isValidObjectId(id);
}

function calculateAmounts(amount) {
  const platformFeeAmount = Math.round(
    amount * PLATFORM_FEE_PERCENTAGE
  ) / 100;

  const professionalNetAmount = Math.round(
    (amount - platformFeeAmount) * 100
  ) / 100;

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
    proof: payment.proof,
    paymentReference: payment.paymentReference,
    payerName: payment.payerName,
    payerPhone: payment.payerPhone,
    submittedAt: payment.submittedAt,
    verifiedAt: payment.verifiedAt,
    rejectionReason: payment.rejectionReason,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt
  };
}

// ==========================================
// INICIAR PAGAMENTO
// POST /api/health-payments/:appointmentId
// Apenas o paciente da consulta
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
        message: "Seleciona um método de pagamento válido."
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

    if (appointment.consultationMode !== "online") {
      return res.status(400).json({
        success: false,
        message: "Este fluxo de pagamento está disponível para consultas online."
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

    // Reutilizar os dados de pagamento já existentes na Academia.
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

      payment.paymentMethod = paymentMethod;
      payment.status = "awaiting_payment";
      payment.rejectionReason = "";

      await payment.save();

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
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      payments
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
  authorize("health_professional"),
  async (req, res) => {
    try {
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
        professional: professional._id
      })
        .populate({
          path: "patient",
          select: "name email"
        })
        .populate({
          path: "appointment",
          select: "startAt endAt consultationMode status"
        })
        .sort({ createdAt: -1 })
        .lean();

      return res.json({
        success: true,
        payments
      });

    } catch (error) {
      console.error(
        "Erro ao consultar pagamentos profissionais:",
        error.message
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
  authorize(...ADMIN_ROLES),
  async (req, res) => {
    try {
      const filter = {};

      if (req.query.status) {
        const allowedStatuses = [
          "awaiting_payment",
          "under_review",
          "approved",
          "rejected",
          "cancelled"
        ];

        if (!allowedStatuses.includes(req.query.status)) {
          return res.status(400).json({
            success: false,
            message: "Estado de pagamento inválido."
          });
        }

        filter.status = req.query.status;
      }

      const payments = await HealthPayment.find(filter)
        .populate("patient", "name email")
        .populate("professional", "publicName profession")
        .populate({
          path: "appointment",
          select: "startAt endAt consultationMode status"
        })
        .sort({ createdAt: -1 })
        .lean();

      return res.json({
        success: true,
        payments
      });

    } catch (error) {
      console.error(
        "Erro ao consultar pagamentos administrativos:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível consultar os pagamentos."
      });
    }
  }
);

export default router;
