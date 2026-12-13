
import { Router } from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import bcrypt from "bcryptjs";

import User from "../models/User.js";
import PendingRegistration from "../models/PendingRegistration.js";
import { authenticate } from "../middleware/auth.js";

import {
  sendRegistrationOtpEmail
} from "../config/mailer.js";

const router = Router();

const SUPER_ADMIN_EMAIL = "aldair347joao@gmail.com";
const OTP_LIFETIME = 10 * 60 * 1000;
const RESEND_INTERVAL = 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_RESENDS = 5;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Demasiados pedidos. Tenta novamente mais tarde."
  }
});

// =====================================================
// FUNÇÕES DE SEGURANÇA
// =====================================================

function getOtpSecret() {
  const secret = process.env.OTP_SECRET || process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("Configuração de segurança OTP em falta.");
  }

  return secret;
}

function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

function hashOtp(code) {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(code)
    .digest("hex");
}

function compareOtp(code, storedHash) {
  if (
    typeof storedHash !== "string" ||
    !/^[a-f0-9]{64}$/i.test(storedHash)
  ) {
    return false;
  }

  const receivedHash = Buffer.from(hashOtp(code), "hex");
  const expectedHash = Buffer.from(storedHash, "hex");

  return (
    receivedHash.length === expectedHash.length &&
    crypto.timingSafeEqual(receivedHash, expectedHash)
  );
}

function generateToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET não está configurada.");
  }

  return jwt.sign(
    {
      userId: user._id,
      sv: user.sessionVersion || 0
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function validateEmail(email) {
  return (
    typeof email === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
}

function validateOtp(code) {
  return typeof code === "string" && /^\d{6}$/.test(code);
}

async function sendOtp(email, code) {
  await sendRegistrationOtpEmail(email, code);
}

// =====================================================
// REGISTO — PEDIR CÓDIGO
// =====================================================

router.post("/register", authLimiter, async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      typeof name !== "string" ||
      !validateEmail(email) ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Preenche corretamente todos os campos."
      });
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (
      cleanName.length < 2 ||
      cleanName.length > 100 ||
      password.length < 8 ||
      password.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: "Os dados fornecidos são inválidos."
      });
    }

    if (cleanEmail === SUPER_ADMIN_EMAIL) {
      return res.status(403).json({
        success: false,
        message: "Este email está reservado."
      });
    }

    const existingUser = await User.findOne({
      email: cleanEmail
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Este email já está registado."
      });
    }

    const existingPending = await PendingRegistration.findOne({
      email: cleanEmail
    });

    if (existingPending) {
      const elapsed =
        Date.now() - existingPending.lastSentAt.getTime();

      if (elapsed < RESEND_INTERVAL) {
        return res.status(429).json({
          success: false,
          message: "Aguarda 60 segundos antes de pedir outro código."
        });
      }

      if (existingPending.resendCount >= MAX_RESENDS) {
        return res.status(429).json({
          success: false,
          message: "Atingiste o limite de reenvios. Tenta novamente mais tarde."
        });
      }
    }

    const code = generateOtp();
    const passwordHash = await bcrypt.hash(password, 12);

    const pendingData = {
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      otpHash: hashOtp(code),
      expiresAt: new Date(Date.now() + OTP_LIFETIME),
      lastSentAt: new Date(),
      attempts: 0,
      resendCount: existingPending
        ? existingPending.resendCount + 1
        : 0
    };

    await PendingRegistration.findOneAndUpdate(
      { email: cleanEmail },
      { $set: pendingData },
      { upsert: true, new: true, runValidators: true }
    );

    try {
      await sendOtp(cleanEmail, code);
    } catch (emailError) {
      await PendingRegistration.deleteOne({
        email: cleanEmail
      });

      throw emailError;
    }

    return res.status(200).json({
      success: true,
      requiresOtp: true,
      email: cleanEmail,
      message: "Enviámos um código de verificação para o teu email."
    });

  } catch (error) {
    console.error("Erro no pedido de registo:", error.message);

    return res.status(500).json({
      success: false,
      message: "Não foi possível iniciar o registo."
    });
  }
});

// =====================================================
// REGISTO — REENVIAR CÓDIGO
// =====================================================

router.post("/register/resend-code", otpLimiter, async (req, res) => {
  try {
    const { email } = req.body;

    if (!validateEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Email inválido."
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const now = new Date();
    const code = generateOtp();
    const newOtpHash = hashOtp(code);

    const pending = await PendingRegistration.findOne({
      email: cleanEmail
    });

    if (!pending || pending.expiresAt <= now) {
      return res.status(400).json({
        success: false,
        message: "Registo não encontrado ou expirado. Começa novamente."
      });
    }

    const updatedPending = await PendingRegistration.findOneAndUpdate(
      {
        _id: pending._id,
        expiresAt: { $gt: now },
        lastSentAt: {
          $lte: new Date(now.getTime() - RESEND_INTERVAL)
        },
        resendCount: { $lt: MAX_RESENDS }
      },
      {
        $set: {
          otpHash: newOtpHash,
          expiresAt: new Date(now.getTime() + OTP_LIFETIME),
          lastSentAt: now,
          attempts: 0
        },
        $inc: {
          resendCount: 1
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!updatedPending) {
      const currentPending = await PendingRegistration.findOne({
        email: cleanEmail
      });

      if (!currentPending || currentPending.expiresAt <= new Date()) {
        return res.status(400).json({
          success: false,
          message: "O pedido expirou. Começa novamente o registo."
        });
      }

      if (currentPending.resendCount >= MAX_RESENDS) {
        return res.status(429).json({
          success: false,
          message: "Atingiste o limite de reenvios."
        });
      }

      return res.status(429).json({
        success: false,
        message: "Aguarda 60 segundos antes de pedir outro código."
      });
    }

    try {
      await sendOtp(cleanEmail, code);
    } catch (emailError) {
      await PendingRegistration.deleteOne({
        _id: updatedPending._id,
        otpHash: newOtpHash
      });

      throw emailError;
    }

    return res.json({
      success: true,
      message: "Enviámos um novo código para o teu email."
    });

  } catch (error) {
    console.error("Erro ao reenviar OTP de registo:", error.message);

    return res.status(500).json({
      success: false,
      message: "Não foi possível reenviar o código. Tenta novamente."
    });
  }
});

// =====================================================
// REGISTO — CONFIRMAR CÓDIGO
// =====================================================

router.post("/register/verify", otpLimiter, async (req, res) => {
  try {
    const { email, code } = req.body;

    if (!validateEmail(email) || !validateOtp(code)) {
      return res.status(400).json({
        success: false,
        message: "Email ou código inválido."
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const pending = await PendingRegistration.findOne({
      email: cleanEmail
    }).select("+passwordHash +otpHash");

    if (!pending || pending.expiresAt <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Código inválido ou expirado. Solicita um novo código."
      });
    }

    if (pending.attempts >= MAX_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Excedeste o número de tentativas. Solicita um novo código."
      });
    }

    if (!compareOtp(code, pending.otpHash)) {
      const attemptUpdate = await PendingRegistration.updateOne(
        {
          _id: pending._id,
          otpHash: pending.otpHash,
          attempts: { $lt: MAX_ATTEMPTS },
          expiresAt: { $gt: new Date() }
        },
        {
          $inc: { attempts: 1 }
        }
      );

      if (attemptUpdate.modifiedCount !== 1) {
        return res.status(429).json({
          success: false,
          message: "O código expirou ou atingiste o limite de tentativas."
        });
      }

      return res.status(400).json({
        success: false,
        message: "Código incorreto."
      });
    }

    const consumedPending = await PendingRegistration.findOneAndDelete({
      _id: pending._id,
      otpHash: pending.otpHash,
      attempts: { $lt: MAX_ATTEMPTS },
      expiresAt: { $gt: new Date() }
    }).select("+passwordHash");

    if (!consumedPending) {
      return res.status(409).json({
        success: false,
        message: "Este código já foi utilizado ou expirou. Solicita um novo código."
      });
    }

    const existingUser = await User.findOne({
      email: cleanEmail
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Este email já está registado."
      });
    }

    const user = new User({
      name: consumedPending.name,
      email: consumedPending.email,
      password: consumedPending.passwordHash,
      role: "student"
    });

    user.$locals.passwordAlreadyHashed = true;

    await user.save();

    return res.status(201).json({
      success: true,
      message: "Email confirmado e conta criada com sucesso.",
      token: generateToken(user),
      user
    });

  } catch (error) {
    console.error("Erro ao confirmar registo:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Este email já está registado."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Não foi possível confirmar o registo."
    });
  }
});

// =====================================================
// LOGIN — AUTENTICAÇÃO DIRETA SEM OTP
// =====================================================

router.post("/login", authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      !validateEmail(email) ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email e palavra-passe são obrigatórios."
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: cleanEmail
    }).select("+password");

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "Credenciais inválidas."
      });
    }

    const passwordMatches = await user.comparePassword(password);

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Credenciais inválidas."
      });
    }

    if (
      user.role === "super_admin" &&
      user.email.toLowerCase() !== SUPER_ADMIN_EMAIL
    ) {
      return res.status(403).json({
        success: false,
        message: "Esta conta não está autorizada."
      });
    }

    return res.status(200).json({
      success: true,
      requiresOtp: false,
      message: "Sessão iniciada com sucesso.",
      token: generateToken(user),
      user
    });

  } catch (error) {
    console.error("Erro no início de sessão:", error.message);

    return res.status(500).json({
      success: false,
      message: "Não foi possível iniciar sessão."
    });
  }
});

// =====================================================
// TERMINAR SESSÃO
// =====================================================

router.post("/logout", authenticate, async (req, res) => {
  try {
    await User.updateOne(
      { _id: req.user._id },
      { $inc: { sessionVersion: 1 } }
    );

    return res.json({
      success: true,
      message: "Sessão terminada com sucesso."
    });

  } catch (error) {
    console.error("Erro ao terminar sessão:", error.message);

    return res.status(500).json({
      success: false,
      message: "Não foi possível terminar a sessão."
    });
  }
});

// =====================================================
// RECUPERAÇÃO — PEDIR OTP
// =====================================================

router.post("/forgot-password", passwordResetLimiter, async (req, res) => {
  try {
    const { email } = req.body;

    if (!validateEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Introduz um endereço de email válido."
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: cleanEmail,
      isActive: true
    }).select("+passwordResetTokenHash +passwordResetExpiresAt");

    const genericMessage =
      "Se existir uma conta associada a este email, receberás um código para recuperar a palavra-passe.";

    if (!user) {
      return res.json({
        success: true,
        message: genericMessage
      });
    }

    const code = generateOtp();

    user.passwordResetTokenHash = hashOtp(code);
    user.passwordResetExpiresAt = new Date(
      Date.now() + OTP_LIFETIME
    );

    await user.save();

    try {
      await sendOtp(user.email, code);
    } catch (emailError) {
      user.passwordResetTokenHash = undefined;
      user.passwordResetExpiresAt = undefined;

      await user.save();

      throw emailError;
    }

    return res.json({
      success: true,
      requiresOtp: true,
      email: cleanEmail,
      message: genericMessage
    });

  } catch (error) {
    console.error("Erro ao pedir OTP de recuperação:", error.message);

    return res.status(500).json({
      success: false,
      message: "Não foi possível enviar o código de recuperação. Tenta novamente."
    });
  }
});

// =====================================================
// RECUPERAÇÃO — CONFIRMAR OTP E DEFINIR NOVA PALAVRA-PASSE
// =====================================================

router.post("/reset-password", passwordResetLimiter, async (req, res) => {
  try {
    const { email, code, password } = req.body;

    if (
      !validateEmail(email) ||
      !validateOtp(code) ||
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: "Email, código ou nova palavra-passe inválidos."
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: cleanEmail,
      isActive: true,
      passwordResetExpiresAt: { $gt: new Date() }
    }).select(
      "+password +passwordResetTokenHash +passwordResetExpiresAt"
    );

    if (!user || !user.passwordResetTokenHash) {
      return res.status(400).json({
        success: false,
        message: "Código inválido ou expirado. Solicita um novo código."
      });
    }

    if (!compareOtp(code, user.passwordResetTokenHash)) {
      return res.status(400).json({
        success: false,
        message: "Código incorreto."
      });
    }

    user.password = password;
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.sessionVersion = (user.sessionVersion || 0) + 1;

    await user.save();

    return res.json({
      success: true,
      message: "Palavra-passe alterada com sucesso. Já podes iniciar sessão."
    });

  } catch (error) {
    console.error("Erro ao redefinir palavra-passe:", error.message);

    return res.status(500).json({
      success: false,
      message: "Não foi possível alterar a palavra-passe."
    });
  }
});

// =====================================================
// UTILIZADOR AUTENTICADO
// =====================================================

router.get("/me", authenticate, async (req, res) => {
  return res.json({
    success: true,
    user: req.user
  });
});

export default router;
