
import { Router } from "express";
import mongoose from "mongoose";

import Notification from "../models/Notification.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

// ==========================================
// CONSULTAR AS MINHAS NOTIFICAÇÕES
// GET /api/notifications/my
// ==========================================

router.get("/my", async (req, res) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(req.query.limit, 10) || 20
      )
    );

    const filter = {
      recipient: req.user._id
    };

    if (req.query.unreadOnly === "true") {
      filter.readAt = null;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .populate("actor", "name")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Notification.countDocuments(filter),

      Notification.countDocuments({
        recipient: req.user._id,
        readAt: null
      })
    ]);

    return res.json({
      success: true,
      notifications,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error(
      "Erro ao consultar notificações:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar as notificações."
    });
  }
});

// ==========================================
// MARCAR TODAS COMO LIDAS
// PATCH /api/notifications/read-all
// ==========================================

router.patch("/read-all", async (req, res) => {
  try {
    const result = await Notification.updateMany(
      {
        recipient: req.user._id,
        readAt: null
      },
      {
        $set: {
          readAt: new Date()
        }
      }
    );

    return res.json({
      success: true,
      message: "Todas as notificações foram marcadas como lidas.",
      modifiedCount: result.modifiedCount
    });

  } catch (error) {
    console.error(
      "Erro ao marcar notificações como lidas:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível actualizar as notificações."
    });
  }
});

// ==========================================
// MARCAR UMA NOTIFICAÇÃO COMO LIDA
// PATCH /api/notifications/:notificationId/read
// ==========================================

router.patch("/:notificationId/read", async (req, res) => {
  try {
    const { notificationId } = req.params;

    if (!mongoose.isValidObjectId(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador da notificação inválido."
      });
    }

    const notification = await Notification.findOneAndUpdate(
      {
        _id: notificationId,
        recipient: req.user._id
      },
      {
        $set: {
          readAt: new Date()
        }
      },
      {
        new: true
      }
    ).lean();

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notificação não encontrada."
      });
    }

    return res.json({
      success: true,
      message: "Notificação marcada como lida.",
      notification
    });

  } catch (error) {
    console.error(
      "Erro ao actualizar notificação:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível actualizar a notificação."
    });
  }
});

export default router;
