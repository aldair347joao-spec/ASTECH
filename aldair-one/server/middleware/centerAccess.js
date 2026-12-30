
import TrainingCenter from "../models/TrainingCenter.js";

const GRACE_PERIOD_DAYS = 5;

export async function getCenterSubscriptionState(center) {
  if (!center) {
    return { status: "not_found", allowed: false };
  }

  if (
    center.status === "rejected" ||
    center.status === "pending_payment"
  ) {
    return {
      status: center.status,
      allowed: false
    };
  }

  const now = new Date();
  const endsAt = center.subscription?.endsAt;

  if (!endsAt) {
    return {
      status: "pending_payment",
      allowed: false
    };
  }

  const graceEndsAt =
    center.subscription?.graceEndsAt ||
    new Date(
      new Date(endsAt).getTime() +
      GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000
    );

  if (now <= new Date(endsAt)) {
    if (center.status !== "active") {
      center.status = "active";
      await center.save();
    }

    return {
      status: "active",
      allowed: true,
      endsAt,
      graceEndsAt
    };
  }

  if (now <= new Date(graceEndsAt)) {
    if (center.status !== "grace_period") {
      center.status = "grace_period";
      await center.save();
    }

    return {
      status: "grace_period",
      allowed: true,
      endsAt,
      graceEndsAt
    };
  }

  if (center.status !== "suspended") {
    center.status = "suspended";
    await center.save();
  }

  return {
    status: "suspended",
    allowed: false,
    endsAt,
    graceEndsAt
  };
}

export async function requireActiveCenter(req, res, next) {
  try {
    if (!req.user?.centerId) {
      return res.status(403).json({
        success: false,
        message:
          "Esta conta não está associada a um centro de formação."
      });
    }

    const center = await TrainingCenter.findById(
      req.user.centerId
    );

    if (!center || center.isArchived) {
      return res.status(404).json({
        success: false,
        message: "Centro de formação não encontrado."
      });
    }

    const subscription =
      await getCenterSubscriptionState(center);

    if (!subscription.allowed) {
      return res.status(403).json({
        success: false,
        code: "CENTER_SUBSCRIPTION_BLOCKED",
        status: subscription.status,
        endsAt: subscription.endsAt || null,
        graceEndsAt: subscription.graceEndsAt || null,
        message:
          subscription.status === "suspended"
            ? "O acesso do centro foi suspenso por falta de renovação da mensalidade."
            : "O centro ainda não tem uma mensalidade ativa."
      });
    }

    req.trainingCenter = center;
    req.centerSubscription = subscription;

    return next();
  } catch (error) {
    console.error(
      "Erro ao validar mensalidade do centro:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Não foi possível validar o acesso do centro."
    });
  }
}

export function requireCenterAdmin(req, res, next) {
  if (
    !req.user ||
    !["center_admin", "super_admin"].includes(req.user.role)
  ) {
    return res.status(403).json({
      success: false,
      message:
        "Apenas o administrador do centro pode executar esta operação."
    });
  }

  next();
}
