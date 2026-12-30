
import { Router } from "express";

import { authenticate, authorize } from "../middleware/auth.js";
import {
  requireCenterAdmin
} from "../middleware/centerAccess.js";

import User from "../models/User.js";
import TrainingCenter from "../models/TrainingCenter.js";
import CenterPayment from "../models/CenterPayment.js";

const router = Router();

const SUBSCRIPTION_AMOUNT = 40000;
const SUBSCRIPTION_DAYS = 30;
const GRACE_DAYS = 5;
const MAX_PROOF_SIZE = 5 * 1024 * 1024;

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp"
];

router.use(authenticate);

function cleanText(value, max = 200) {
  return typeof value === "string"
    ? value.trim().slice(0, max)
    : "";
}

function validObjectId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

function getProofData(value) {
  if (typeof value !== "string") return null;

  const base64 = value.includes(",")
    ? value.substring(value.indexOf(",") + 1)
    : value;

  if (!base64 || !/^[A-Za-z0-9+/=\s]+$/.test(base64)) {
    return null;
  }

  return base64.replace(/\s/g, "");
}

function decodeProofSize(base64) {
  const padding = (base64.match(/=*$/) || [""])[0].length;
  return Math.floor((base64.length * 3) / 4) - padding;
}

function isPlatformAdmin(user) {
  return ["super_admin", "admin"].includes(user?.role);
}

function canManageCenter(user) {
  return ["center_admin", "super_admin"].includes(user?.role);
}

function publicCenter(center) {
  const data = center.toObject();

  delete data.__v;

  return data;
}

// =====================================================
// ADESÃO DE UM CENTRO
// =====================================================

router.post("/apply", async (req, res) => {
  try {
    const name = cleanText(req.body.name, 180);
    const nif = cleanText(req.body.nif, 30);
    const email = cleanText(req.body.email, 150).toLowerCase();
    const phone = cleanText(req.body.phone, 40);
    const address = cleanText(req.body.address, 300);
    const province = cleanText(req.body.province, 100) || "Luanda";

    if (!name || !nif || !email || !phone || !address) {
      return res.status(400).json({
        success: false,
        message: "Preenche o nome, NIF, email, telefone e endereço do centro."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "O email indicado não é válido."
      });
    }

    const existingUser = await User.findById(req.user._id);

    if (!existingUser) {
      return res.status(401).json({
        success: false,
        message: "Utilizador não encontrado."
      });
    }

    if (existingUser.centerId) {
      return res.status(409).json({
        success: false,
        message: "Esta conta já está associada a um centro."
      });
    }

    const existingNif = await TrainingCenter.findOne({
      nif,
      isArchived: false
    });

    if (existingNif) {
      return res.status(409).json({
        success: false,
        message: "Já existe um centro registado com este NIF."
      });
    }

    const existingEmail = await TrainingCenter.findOne({
      email,
      isArchived: false
    });

    if (existingEmail) {
      return res.status(409).json({
        success: false,
        message: "Este email já está associado a outro centro."
      });
    }

    const center = await TrainingCenter.create({
      name,
      nif,
      email,
      phone,
      address,
      province,
      representativeUser: existingUser._id,
      status: "pending_payment",
      subscription: {
        amount: SUBSCRIPTION_AMOUNT,
        currency: "AOA"
      }
    });

    existingUser.centerId = center._id;
    existingUser.role = "center_admin";

    await existingUser.save();

    return res.status(201).json({
      success: true,
      message:
        "Adesão registada. Envia o comprovativo da mensalidade para a ALDAIR ONE validar o acesso.",
      center: publicCenter(center)
    });
  } catch (error) {
    console.error("Erro ao registar centro:", error);

    return res.status(500).json({
      success: false,
      message: "Não foi possível registar o centro."
    });
  }
});

// =====================================================
// CONSULTAR O PRÓPRIO CENTRO
// =====================================================

router.get("/me", async (req, res) => {
  try {
    if (!req.user.centerId) {
      return res.status(404).json({
        success: false,
        message: "Esta conta ainda não está associada a um centro."
      });
    }

    const center = await TrainingCenter.findById(req.user.centerId);

    if (!center || center.isArchived) {
      return res.status(404).json({
        success: false,
        message: "Centro não encontrado."
      });
    }

    const payments = await CenterPayment.find({
      center: center._id
    })
      .select("-proof.data")
      .sort({ createdAt: -1 })
      .limit(30);

    return res.json({
      success: true,
      center: publicCenter(center),
      payments,
      subscription: {
        amount: SUBSCRIPTION_AMOUNT,
        currency: "AOA",
        startsAt: center.subscription.startsAt,
        endsAt: center.subscription.endsAt,
        graceEndsAt: center.subscription.graceEndsAt,
        status: center.status,
        graceDays: GRACE_DAYS
      }
    });
  } catch (error) {
    console.error("Erro ao consultar centro:", error);

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar os dados do centro."
    });
  }
});

// =====================================================
// SUBMETER COMPROVATIVO DA MENSALIDADE
// =====================================================

router.post("/me/payments", requireCenterAdmin, async (req, res) => {
  try {
    if (!req.user.centerId) {
      return res.status(403).json({
        success: false,
        message: "A conta não está associada a um centro."
      });
    }

    const center = await TrainingCenter.findById(req.user.centerId);

    if (!center || center.isArchived || center.status === "rejected") {
      return res.status(404).json({
        success: false,
        message: "Centro não encontrado ou não autorizado."
      });
    }

    const method = req.body.method;
    const reference = cleanText(req.body.reference, 100);
    const fileName = cleanText(req.body.fileName, 180);
    const mimeType = req.body.mimeType;
    const proofData = getProofData(req.body.data);

    if (!["multicaixa_express", "bfa_transfer"].includes(method)) {
      return res.status(400).json({
        success: false,
        message: "Seleciona um meio de pagamento válido."
      });
    }

    if (!fileName || !ALLOWED_MIME_TYPES.includes(mimeType) || !proofData) {
      return res.status(400).json({
        success: false,
        message: "Anexa um comprovativo PDF, JPG, PNG ou WEBP válido."
      });
    }

    const proofSize = decodeProofSize(proofData);

    if (proofSize <= 0 || proofSize > MAX_PROOF_SIZE) {
      return res.status(400).json({
        success: false,
        message: "O comprovativo não pode ultrapassar 5 MB."
      });
    }

    const pendingPayment = await CenterPayment.findOne({
      center: center._id,
      status: "pending"
    });

    if (pendingPayment) {
      return res.status(409).json({
        success: false,
        message: "Já existe um comprovativo pendente de validação."
      });
    }

    const payment = await CenterPayment.create({
      center: center._id,
      amount: SUBSCRIPTION_AMOUNT,
      currency: "AOA",
      type: center.subscription?.startsAt ? "renewal" : "initial",
      method,
      reference,
      proof: {
        fileName,
        mimeType,
        size: proofSize,
        data: proofData,
        submittedAt: new Date()
      },
      status: "pending"
    });

    return res.status(201).json({
      success: true,
      message:
        "Comprovativo enviado. A mensalidade só será ativada após a confirmação da ALDAIR ONE.",
      payment: {
        id: payment._id,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        createdAt: payment.createdAt
      }
    });
  } catch (error) {
    console.error("Erro ao submeter pagamento do centro:", error);

    return res.status(500).json({
      success: false,
      message: "Não foi possível submeter o comprovativo."
    });
  }
});

// =====================================================
// CONFIGURAR MEIOS DE PAGAMENTO DOS ALUNOS
// =====================================================

router.patch(
  "/me/payment-settings",
  requireCenterAdmin,
  async (req, res) => {
    try {
      if (!req.user.centerId) {
        return res.status(403).json({
          success: false,
          message: "Conta sem centro associado."
        });
      }

      const center = await TrainingCenter.findById(req.user.centerId);

      if (!center || center.isArchived) {
        return res.status(404).json({
          success: false,
          message: "Centro não encontrado."
        });
      }

      const input = req.body || {};

      center.paymentSettings = {
        multicaixaExpress: {
          number: cleanText(input.multicaixaExpress?.number, 50),
          holder: cleanText(input.multicaixaExpress?.holder, 150)
        },
        bfa: {
          holder: cleanText(input.bfa?.holder, 150),
          account: cleanText(input.bfa?.account, 80),
          iban: cleanText(input.bfa?.iban, 80)
        },
        instructions: cleanText(input.instructions, 1000)
      };

      await center.save();

      return res.json({
        success: true,
        message: "Meios de pagamento do centro atualizados.",
        paymentSettings: center.paymentSettings
      });
    } catch (error) {
      console.error("Erro ao atualizar pagamentos do centro:", error);

      return res.status(500).json({
        success: false,
        message: "Não foi possível atualizar os meios de pagamento."
      });
    }
  }
);

// =====================================================
// ADMIN — LISTAR CENTROS
// =====================================================

router.get(
  "/admin",
  authorize("super_admin", "admin"),
  async (req, res) => {
    try {
      const status = cleanText(req.query.status, 30);
      const filter = { isArchived: false };

      if (
        [
          "pending_payment",
          "active",
          "grace_period",
          "suspended",
          "rejected"
        ].includes(status)
      ) {
        filter.status = status;
      }

      const centers = await TrainingCenter.find(filter)
        .populate("representativeUser", "name email")
        .sort({ createdAt: -1 });

      return res.json({
        success: true,
        centers: centers.map(publicCenter)
      });
    } catch (error) {
      console.error("Erro ao listar centros:", error);

      return res.status(500).json({
        success: false,
        message: "Não foi possível listar os centros."
      });
    }
  }
);

// =====================================================
// ADMIN — LISTAR PAGAMENTOS PENDENTES
// =====================================================

router.get(
  "/admin/payments",
  authorize("super_admin", "admin"),
  async (req, res) => {
    try {
      const payments = await CenterPayment.find({
        status: "pending"
      })
        .populate("center", "name nif email phone")
        .sort({ createdAt: 1 })
        .select("-proof.data");

      return res.json({
        success: true,
        payments
      });
    } catch (error) {
      console.error("Erro ao listar pagamentos:", error);

      return res.status(500).json({
        success: false,
        message: "Não foi possível consultar os pagamentos."
      });
    }
  }
);

// =====================================================
// ADMIN — CONSULTAR COMPROVATIVO
// =====================================================

router.get(
  "/admin/payments/:paymentId/proof",
  authorize("super_admin", "admin"),
  async (req, res) => {
    try {
      if (!validObjectId(req.params.paymentId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador inválido."
        });
      }

      const payment = await CenterPayment.findById(
        req.params.paymentId
      ).select("+proof.data");

      if (!payment) {
        return res.status(404).json({
          success: false,
          message: "Pagamento não encontrado."
        });
      }

      return res.json({
        success: true,
        proof: {
          fileName: payment.proof.fileName,
          mimeType: payment.proof.mimeType,
          size: payment.proof.size,
          data: payment.proof.data
        }
      });
    } catch (error) {
      console.error("Erro ao consultar comprovativo:", error);

      return res.status(500).json({
        success: false,
        message: "Não foi possível abrir o comprovativo."
      });
    }
  }
);

// =====================================================
// ADMIN — APROVAR OU REJEITAR PAGAMENTO
// =====================================================

router.patch(
  "/admin/payments/:paymentId/review",
  authorize("super_admin"),
  async (req, res) => {
    try {
      if (!validObjectId(req.params.paymentId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de pagamento inválido."
        });
      }

      const decision = req.body.decision;
      const rejectionReason = cleanText(
        req.body.rejectionReason,
        1000
      );

      if (!["approve", "reject"].includes(decision)) {
        return res.status(400).json({
          success: false,
          message: "Decisão inválida."
        });
      }

      if (decision === "reject" && !rejectionReason) {
        return res.status(400).json({
          success: false,
          message: "Indica o motivo da rejeição."
        });
      }

      const payment = await CenterPayment.findOne({
        _id: req.params.paymentId,
        status: "pending"
      });

      if (!payment) {
        return res.status(404).json({
          success: false,
          message: "Pagamento não encontrado ou já analisado."
        });
      }

      const center = await TrainingCenter.findById(payment.center);

      if (!center || center.isArchived) {
        return res.status(404).json({
          success: false,
          message: "Centro associado ao pagamento não encontrado."
        });
      }

      const now = new Date();

      if (decision === "reject") {
        payment.status = "rejected";
        payment.reviewedBy = req.user._id;
        payment.reviewedAt = now;
        payment.rejectionReason = rejectionReason;

        await payment.save();

        return res.json({
          success: true,
          message: "Comprovativo rejeitado.",
          payment
        });
      }

      // O período só começa no momento desta confirmação.
      const endsAt = new Date(
        now.getTime() +
        SUBSCRIPTION_DAYS * 24 * 60 * 60 * 1000
      );

      const graceEndsAt = new Date(
        endsAt.getTime() +
        GRACE_DAYS * 24 * 60 * 60 * 1000
      );

      payment.status = "approved";
      payment.reviewedBy = req.user._id;
      payment.reviewedAt = now;
      payment.confirmedAt = now;
      payment.rejectionReason = "";

      center.status = "active";
      center.subscription = {
        amount: SUBSCRIPTION_AMOUNT,
        currency: "AOA",
        startsAt: now,
        endsAt,
        graceEndsAt,
        lastPaymentConfirmedAt: now
      };
      center.approvedBy = req.user._id;
      center.approvedAt = now;
      center.rejectionReason = "";

      await payment.save();
      await center.save();

      return res.json({
        success: true,
        message: "Pagamento confirmado. Centro ativado por 30 dias.",
        center: publicCenter(center),
        payment: {
          id: payment._id,
          status: payment.status,
          confirmedAt: payment.confirmedAt
        }
      });
    } catch (error) {
      console.error("Erro ao validar pagamento do centro:", error);

      return res.status(500).json({
        success: false,
        message: "Não foi possível validar o pagamento."
      });
    }
  }
);

// =====================================================
// ADMIN — REJEITAR ADESÃO
// =====================================================

router.patch(
  "/admin/:centerId/reject",
  authorize("super_admin"),
  async (req, res) => {
    try {
      if (!validObjectId(req.params.centerId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador inválido."
        });
      }

      const reason = cleanText(req.body.reason, 1000);

      if (!reason) {
        return res.status(400).json({
          success: false,
          message: "Indica o motivo da rejeição."
        });
      }

      const center = await TrainingCenter.findById(
        req.params.centerId
      );

      if (!center || center.isArchived) {
        return res.status(404).json({
          success: false,
          message: "Centro não encontrado."
        });
      }

      center.status = "rejected";
      center.rejectionReason = reason;

      await center.save();

      return res.json({
        success: true,
        message: "Adesão rejeitada.",
        center: publicCenter(center)
      });
    } catch (error) {
      console.error("Erro ao rejeitar centro:", error);

      return res.status(500).json({
        success: false,
        message: "Não foi possível rejeitar a adesão."
      });
    }
  }
);

export default router;
