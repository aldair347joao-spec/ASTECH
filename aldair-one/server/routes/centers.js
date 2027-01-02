
import mongoose from "mongoose";
import { Router } from "express";

import { authenticate, authorize } from "../middleware/auth.js";
import {
  getCenterSubscriptionState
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

const ALLOWED_APPLICATION_ROLES = [
  "student",
  "user",
  "client"
];

router.use(authenticate);

// =====================================================
// FUNÇÕES AUXILIARES
// =====================================================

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

function publicCenter(center) {
  if (!center) return null;

  const data =
    typeof center.toObject === "function"
      ? center.toObject()
      : { ...center };

  delete data.__v;

  return data;
}

// =====================================================
// DADOS PÚBLICOS DO DIRETÓRIO DE CENTROS
// =====================================================

function directoryCenter(center) {
  if (!center) return null;

  return {
    _id: center._id,
    name: center.name,
    province: center.province || "",
    address: center.address || "",
    phone: center.phone || "",
    logoUrl: center.logoStorageKey
      ? `/api/academy-images/centers/${center._id}/logo`
      : "",
    status: center.status
  };
}

function subscriptionDates(referenceDate = new Date()) {
  const startsAt = new Date(referenceDate);

  const endsAt = new Date(
    startsAt.getTime() +
    SUBSCRIPTION_DAYS * 24 * 60 * 60 * 1000
  );

  const graceEndsAt = new Date(
    endsAt.getTime() +
    GRACE_DAYS * 24 * 60 * 60 * 1000
  );

  return {
    startsAt,
    endsAt,
    graceEndsAt
  };
}

function handleDuplicateError(error, res) {
  if (error?.code !== 11000) {
    return false;
  }

  const field = Object.keys(error.keyPattern || {})[0];

  const messages = {
    nif: "Já existe um centro registado com este NIF.",
    email: "Este email já está associado a outro centro.",
    representativeUser:
      "Esta conta já possui uma adesão registada.",
    center:
      "Já existe um comprovativo pendente para este centro."
  };

  res.status(409).json({
    success: false,
    message:
      messages[field] ||
      "Já existe um registo com estes dados."
  });

  return true;
}

// Apenas o administrador efetivamente associado ao centro
// pode utilizar as rotas /me.
function requireOwnCenterAdmin(req, res, next) {
  console.log("[MULTI-CENTRO][ACCESS]", {
    userId: req.user?._id?.toString() || null,
    role: req.user?.role || null,
    centerId: req.user?.centerId?.toString() || null
  });

  if (
    !req.user ||
    req.user.role !== "center_admin" ||
    !req.user.centerId
  ) {
    return res.status(403).json({
      success: false,
      message:
        "Apenas o administrador associado ao centro pode executar esta operação."
    });
  }

  next();
}

function isDuplicatePendingPayment(error) {
  if (error?.code !== 11000) return false;

  const fields = Object.keys(error.keyPattern || {});

  return fields.includes("center");
}

// =====================================================
// ADESÃO DE UM CENTRO
// =====================================================

router.post("/apply", async (req, res) => {
  const session = await mongoose.startSession();

  try {
    if (!ALLOWED_APPLICATION_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message:
          "Esta conta não está autorizada a solicitar adesão como centro."
      });
    }

    const body = req.body || {};

    const name = cleanText(body.name, 180);
    const nif = cleanText(body.nif, 30);
    const email = cleanText(body.email, 150).toLowerCase();
    const phone = cleanText(body.phone, 40);
    const address = cleanText(body.address, 300);
    const province =
      cleanText(body.province, 100) || "Luanda";

    if (!name || !nif || !email || !phone || !address) {
      return res.status(400).json({
        success: false,
        message:
          "Preenche o nome, NIF, email, telefone e endereço do centro."
      });
    }

    if (name.length < 2 || nif.length < 5) {
      return res.status(400).json({
        success: false,
        message: "Os dados do centro são inválidos."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "O email indicado não é válido."
      });
    }

    let createdCenter = null;

    await session.withTransaction(async () => {
      const existingUser = await User.findById(
        req.user._id
      ).session(session);

      if (
        !existingUser ||
        !existingUser.isActive
      ) {
        const error = new Error("INVALID_USER");
        error.code = "INVALID_USER";
        throw error;
      }

      if (
        !ALLOWED_APPLICATION_ROLES.includes(existingUser.role) ||
        existingUser.centerId
      ) {
        const error = new Error("UNAUTHORIZED_APPLICATION");
        error.code = "UNAUTHORIZED_APPLICATION";
        throw error;
      }

      const existingApplication =
        await TrainingCenter.findOne({
          representativeUser: existingUser._id
        }).session(session);

      if (existingApplication) {
        const error = new Error("APPLICATION_EXISTS");
        error.code = "APPLICATION_EXISTS";
        throw error;
      }

      const existingNif = await TrainingCenter.findOne({
        nif
      }).session(session);

      if (existingNif) {
        const error = new Error("NIF_EXISTS");
        error.code = "NIF_EXISTS";
        throw error;
      }

      const existingEmail = await TrainingCenter.findOne({
        email
      }).session(session);

      if (existingEmail) {
        const error = new Error("EMAIL_EXISTS");
        error.code = "EMAIL_EXISTS";
        throw error;
      }

      const [center] = await TrainingCenter.create(
        [
          {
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
              currency: "AOA",
              startsAt: null,
              endsAt: null,
              graceEndsAt: null,
              lastPaymentConfirmedAt: null
            }
          }
        ],
        { session }
      );

      existingUser.centerId = center._id;
      existingUser.role = "center_admin";

      await existingUser.save({ session });

      createdCenter = center;
    });

    return res.status(201).json({
      success: true,
      message:
        "Adesão registada. Envia o comprovativo da mensalidade para a ALDAIR ONE validar o acesso.",
      center: publicCenter(createdCenter)
    });
  } catch (error) {
    console.error("Erro ao registar centro:", error);

    const errors = {
      INVALID_USER: {
        status: 401,
        message: "Utilizador não encontrado ou inativo."
      },
      UNAUTHORIZED_APPLICATION: {
        status: 403,
        message: "Esta conta não está autorizada a solicitar adesão."
      },
      APPLICATION_EXISTS: {
        status: 409,
        message: "Esta conta já possui uma adesão registada."
      },
      NIF_EXISTS: {
        status: 409,
        message: "Já existe um centro registado com este NIF."
      },
      EMAIL_EXISTS: {
        status: 409,
        message: "Este email já está associado a outro centro."
      }
    };

    const knownError = errors[error.code];

    if (knownError) {
      return res.status(knownError.status).json({
        success: false,
        message: knownError.message
      });
    }

    if (handleDuplicateError(error, res)) return;

    return res.status(500).json({
      success: false,
      message: "Não foi possível registar o centro."
    });
  } finally {
    await session.endSession();
  }
});

// =====================================================
// CONSULTAR O PRÓPRIO CENTRO
// =====================================================

router.get(
  "/me",
  requireOwnCenterAdmin,
  async (req, res) => {
    try {
      console.log("[MULTI-CENTRO][GET ME] A consultar centro:", {
        userId: req.user?._id?.toString() || null,
        centerId: req.user?.centerId?.toString() || null
      });

      const center = await TrainingCenter.findOne({
        _id: req.user.centerId,
        isArchived: { $ne: true }
      });

      console.log("[MULTI-CENTRO][GET ME] Resultado:", {
        found: Boolean(center),
        centerId: center?._id?.toString() || null,
        status: center?.status || null
      });

      if (!center) {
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
        .limit(30)
        .lean();

      console.log("[MULTI-CENTRO][PAYMENTS]", {
        centerId: center._id.toString(),
        paymentsCount: payments.length
      });

      console.log("[MULTI-CENTRO][RESPONSE]", {
        success: true,
        centerName: center.name,
        centerStatus: center.status,
        hasSubscription: Boolean(center.subscription),
        paymentsCount: payments.length
      });

      return res.json({
        success: true,
        center: publicCenter(center),
        payments,
        subscription: {
          amount: SUBSCRIPTION_AMOUNT,
          currency: "AOA",
          startsAt: center.subscription?.startsAt || null,
          endsAt: center.subscription?.endsAt || null,
          graceEndsAt:
            center.subscription?.graceEndsAt || null,
          status: center.status,
          graceDays: GRACE_DAYS
        }
      });
    } catch (error) {
      console.error("Erro ao consultar centro:", error);

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível consultar os dados do centro."
      });
    }
  }
);

// =====================================================
// SUBMETER COMPROVATIVO DA MENSALIDADE
// =====================================================

router.post(
  "/me/payments",
  requireOwnCenterAdmin,
  async (req, res) => {
    const session = await mongoose.startSession();

    try {
      const center = await TrainingCenter.findOne({
        _id: req.user.centerId,
        representativeUser: req.user._id,
        isArchived: { $ne: true }
      });

      if (!center || center.status === "rejected") {
        return res.status(404).json({
          success: false,
          message:
            "Centro não encontrado ou não autorizado."
        });
      }

      const body = req.body || {};

      const method = body.method;
      const reference = cleanText(body.reference, 100);
      const fileName = cleanText(body.fileName, 180);
      const mimeType = body.mimeType;
      const proofData = getProofData(body.data);

      if (
        !["multicaixa_express", "bfa_transfer"].includes(method)
      ) {
        return res.status(400).json({
          success: false,
          message: "Seleciona um meio de pagamento válido."
        });
      }

      if (
        !fileName ||
        !ALLOWED_MIME_TYPES.includes(mimeType) ||
        !proofData
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Anexa um comprovativo PDF, JPG, PNG ou WEBP válido."
        });
      }

      const proofSize = decodeProofSize(proofData);

      if (
        proofSize <= 0 ||
        proofSize > MAX_PROOF_SIZE
      ) {
        return res.status(400).json({
          success: false,
          message:
            "O comprovativo não pode ultrapassar 5 MB."
        });
      }

      let createdPayment = null;

      await session.withTransaction(async () => {
        const currentCenter = await TrainingCenter.findOne({
          _id: center._id,
          representativeUser: req.user._id,
          isArchived: { $ne: true },
          status: { $ne: "rejected" }
        }).session(session);

        if (!currentCenter) {
          const error = new Error("CENTER_NOT_FOUND");
          error.code = "CENTER_NOT_FOUND";
          throw error;
        }

        const pendingPayment = await CenterPayment.findOne({
          center: currentCenter._id,
          status: "pending"
        }).session(session);

        if (pendingPayment) {
          const error = new Error("PENDING_PAYMENT_EXISTS");
          error.code = "PENDING_PAYMENT_EXISTS";
          throw error;
        }

        const [payment] = await CenterPayment.create(
          [
            {
              center: currentCenter._id,
              amount: SUBSCRIPTION_AMOUNT,
              currency: "AOA",
              type: currentCenter.subscription?.startsAt
                ? "renewal"
                : "initial",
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
            }
          ],
          { session }
        );

        createdPayment = payment;
      });

      return res.status(201).json({
        success: true,
        message:
          "Comprovativo enviado. A mensalidade só será ativada após a confirmação da ALDAIR ONE.",
        payment: {
          id: createdPayment._id,
          amount: createdPayment.amount,
          currency: createdPayment.currency,
          status: createdPayment.status,
          createdAt: createdPayment.createdAt
        }
      });
    } catch (error) {
      console.error(
        "Erro ao submeter pagamento do centro:",
        error
      );

      if (
        error.code === "CENTER_NOT_FOUND"
      ) {
        return res.status(404).json({
          success: false,
          message: "Centro não encontrado."
        });
      }

      if (
        error.code === "PENDING_PAYMENT_EXISTS" ||
        isDuplicatePendingPayment(error)
      ) {
        return res.status(409).json({
          success: false,
          message:
            "Já existe um comprovativo pendente de validação."
        });
      }

      if (handleDuplicateError(error, res)) return;

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível submeter o comprovativo."
      });
    } finally {
      await session.endSession();
    }
  }
);

// =====================================================
// CONFIGURAR MEIOS DE PAGAMENTO DOS ALUNOS
// =====================================================


router.patch(
  "/me/payment-settings",
  requireOwnCenterAdmin,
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

      const input = req.body || {};

      if (
        input.methods !== undefined &&
        !Array.isArray(input.methods)
      ) {
        return res.status(400).json({
          success: false,
          message: "A lista de métodos de pagamento é inválida."
        });
      }

      const methods = (input.methods || [])
        .slice(0, 30)
        .map((method) => ({
          name: cleanText(method?.name, 100),
          type: cleanText(method?.type, 50) || "custom",
          holder: cleanText(method?.holder, 150),
          account: cleanText(method?.account, 100),
          phone: cleanText(method?.phone, 50),
          iban: cleanText(method?.iban, 80),
          instructions: cleanText(
            method?.instructions,
            1000
          ),
          active: method?.active !== false
        }))
        .filter((method) => method.name);

      center.paymentSettings = {
        ...(center.paymentSettings?.toObject?.() || {}),
        methods,
        instructions: cleanText(
          input.instructions,
          1000
        )
      };

      await center.save();

      return res.json({
        success: true,
        message: "Meios de pagamento do centro atualizados.",
        paymentSettings: center.paymentSettings
      });

    } catch (error) {
      console.error(
        "Erro ao atualizar pagamentos do centro:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível atualizar os meios de pagamento."
      });
    }
  }
);


// =====================================================
// DIRETÓRIO — CENTROS DE FORMAÇÃO
// =====================================================

// Listar centros aprovados e com subscrição elegível.
router.get(
  "/directory",
  async (req, res) => {
    try {
      const centers = await TrainingCenter.find({
        status: {
          $in: ["active", "grace_period"]
        },
        isArchived: { $ne: true }
      }).sort({ name: 1 });

      const availableCenters = [];

      for (const center of centers) {
        const subscription =
          await getCenterSubscriptionState(center);

        if (!subscription.allowed) {
          continue;
        }

        availableCenters.push(
          directoryCenter(center)
        );
      }

      return res.json({
        success: true,
        total: availableCenters.length,
        centers: availableCenters
      });
    } catch (error) {
      console.error(
        "[ACADEMY DIRECTORY] Erro ao listar centros:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível carregar os centros de formação."
      });
    }
  }
);

// Consultar um centro específico do diretório.
router.get(
  "/directory/:centerId",
  async (req, res) => {
    try {
      if (!validObjectId(req.params.centerId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador do centro inválido."
        });
      }

      const center = await TrainingCenter.findOne({
        _id: req.params.centerId,
        status: {
          $in: ["active", "grace_period"]
        },
        isArchived: { $ne: true }
      });

      if (!center) {
        return res.status(404).json({
          success: false,
          message: "Centro de formação não encontrado."
        });
      }

      const subscription =
        await getCenterSubscriptionState(center);

      if (!subscription.allowed) {
        return res.status(404).json({
          success: false,
          message:
            "Este centro não está disponível no diretório."
        });
      }

      return res.json({
        success: true,
        center: directoryCenter(center)
      });
    } catch (error) {
      console.error(
        "[ACADEMY DIRECTORY] Erro ao consultar centro:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível consultar este centro."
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

      const filter = {
        isArchived: { $ne: true }
      };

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
        .select("-proof.data")
        .lean();

      return res.json({
        success: true,
        payments
      });
    } catch (error) {
      console.error("Erro ao listar pagamentos:", error);

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível consultar os pagamentos."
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
      console.error(
        "Erro ao consultar comprovativo:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível abrir o comprovativo."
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
    const session = await mongoose.startSession();

    try {
      if (!validObjectId(req.params.paymentId)) {
        return res.status(400).json({
          success: false,
          message:
            "Identificador de pagamento inválido."
        });
      }

      const body = req.body || {};
      const decision = body.decision;

      const rejectionReason = cleanText(
        body.rejectionReason,
        1000
      );

      if (!["approve", "reject"].includes(decision)) {
        return res.status(400).json({
          success: false,
          message: "Decisão inválida."
        });
      }

      if (
        decision === "reject" &&
        !rejectionReason
      ) {
        return res.status(400).json({
          success: false,
          message: "Indica o motivo da rejeição."
        });
      }

      let result = null;

      await session.withTransaction(async () => {
        const now = new Date();

        // A alteração condicional garante que apenas
        // um pedido consiga processar este pagamento.
        const payment = await CenterPayment.findOneAndUpdate(
          {
            _id: req.params.paymentId,
            status: "pending"
          },
          {
            $set: {
              status:
                decision === "approve"
                  ? "approved"
                  : "rejected",
              reviewedBy: req.user._id,
              reviewedAt: now,
              confirmedAt:
                decision === "approve" ? now : null,
              rejectionReason:
                decision === "reject"
                  ? rejectionReason
                  : ""
            }
          },
          {
            new: true,
            runValidators: true,
            session
          }
        );

        if (!payment) {
          const error = new Error("PAYMENT_ALREADY_REVIEWED");
          error.code = "PAYMENT_ALREADY_REVIEWED";
          throw error;
        }

        const center = await TrainingCenter.findOne({
          _id: payment.center,
          isArchived: { $ne: true }
        }).session(session);

        if (!center) {
          const error = new Error("CENTER_NOT_FOUND");
          error.code = "CENTER_NOT_FOUND";
          throw error;
        }

        if (decision === "approve") {
          const dates = subscriptionDates(now);

          center.status = "active";

          center.subscription = {
            amount: SUBSCRIPTION_AMOUNT,
            currency: "AOA",
            startsAt: dates.startsAt,
            endsAt: dates.endsAt,
            graceEndsAt: dates.graceEndsAt,
            lastPaymentConfirmedAt: now
          };

          center.approvedBy = req.user._id;
          center.approvedAt = now;
          center.rejectionReason = "";

          await center.save({ session });

          result = {
            decision,
            center: publicCenter(center),
            payment: {
              id: payment._id,
              status: payment.status,
              confirmedAt: payment.confirmedAt
            }
          };
        } else {
          result = {
            decision,
            payment: {
              id: payment._id,
              status: payment.status,
              reviewedAt: payment.reviewedAt,
              rejectionReason: payment.rejectionReason
            }
          };
        }
      });

      if (result.decision === "approve") {
        return res.json({
          success: true,
          message:
            "Pagamento confirmado. Centro ativado por 30 dias.",
          center: result.center,
          payment: result.payment
        });
      }

      return res.json({
        success: true,
        message: "Comprovativo rejeitado.",
        payment: result.payment
      });
    } catch (error) {
      console.error(
        "Erro ao validar pagamento do centro:",
        error
      );

      if (error.code === "PAYMENT_ALREADY_REVIEWED") {
        return res.status(409).json({
          success: false,
          message:
            "Este pagamento já foi analisado ou deixou de estar pendente."
        });
      }

      if (error.code === "CENTER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message:
            "Centro associado ao pagamento não encontrado."
        });
      }

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível validar o pagamento."
      });
    } finally {
      await session.endSession();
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
    const session = await mongoose.startSession();

    try {
      if (!validObjectId(req.params.centerId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador inválido."
        });
      }

      const reason = cleanText(
        req.body?.reason,
        1000
      );

      if (!reason) {
        return res.status(400).json({
          success: false,
          message: "Indica o motivo da rejeição."
        });
      }

      let rejectedCenter = null;

      await session.withTransaction(async () => {
        const center = await TrainingCenter.findOne({
          _id: req.params.centerId,
          isArchived: { $ne: true },
          status: "pending_payment"
        }).session(session);

        if (!center) {
          const error = new Error("CENTER_NOT_REJECTABLE");
          error.code = "CENTER_NOT_REJECTABLE";
          throw error;
        }

        center.status = "rejected";
        center.rejectionReason = reason;

        await center.save({ session });

        rejectedCenter = publicCenter(center);
      });

      return res.json({
        success: true,
        message: "Adesão rejeitada.",
        center: rejectedCenter
      });
    } catch (error) {
      console.error("Erro ao rejeitar centro:", error);

      if (error.code === "CENTER_NOT_REJECTABLE") {
        return res.status(409).json({
          success: false,
          message:
            "A adesão não pode ser rejeitada. Verifica se o centro ainda está pendente de pagamento."
        });
      }

      return res.status(500).json({
        success: false,
        message: "Não foi possível rejeitar a adesão."
      });
    } finally {
      await session.endSession();
    }
  }
);

export default router;
