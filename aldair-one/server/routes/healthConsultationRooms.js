
import { Router } from "express";
import mongoose from "mongoose";

import {
  AccessToken,
  RoomServiceClient
} from "livekit-server-sdk";

import HealthAppointment from "../models/HealthAppointment.js";
import HealthProfessional from "../models/HealthProfessional.js";
import HealthPayment from "../models/HealthPayment.js";
import User from "../models/User.js";

import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

const TIMEZONE = "Africa/Luanda";
const ROOM_PREFIX = "aldair-health";

function credentialsConfigured() {
  return Boolean(
    process.env.LIVEKIT_URL &&
    process.env.LIVEKIT_API_KEY &&
    process.env.LIVEKIT_API_SECRET
  );
}

function getRoomService() {
  if (!credentialsConfigured()) {
    throw new Error(
      "As credenciais LiveKit não estão configuradas."
    );
  }

  return new RoomServiceClient(
    process.env.LIVEKIT_URL,
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET
  );
}

function getRoomName(appointmentId) {
  return `${ROOM_PREFIX}-${appointmentId}`;
}

function isValidId(id) {
  return mongoose.isValidObjectId(id);
}

function getParticipantName(user) {
  return (
    user?.name ||
    user?.email ||
    "Participante"
  );
}

async function getAppointmentAccess(appointmentId, userId) {
  if (!isValidId(appointmentId)) {
    return {
      error: "Identificador da consulta inválido.",
      status: 400
    };
  }

  const appointment = await HealthAppointment.findById(
    appointmentId
  );

  if (!appointment) {
    return {
      error: "Consulta não encontrada.",
      status: 404
    };
  }

  if (
    appointment.consultationMode !== "online"
  ) {
    return {
      error: "Esta consulta não foi marcada na modalidade online.",
      status: 400
    };
  }

  if (appointment.status !== "confirmed") {
    return {
      error: "A consulta não está confirmada ou já foi encerrada.",
      status: 400
    };
  }

  const payment = await HealthPayment.findOne({
    appointment: appointment._id,
    patient: appointment.patient,
    professional: appointment.professional,
    status: "approved"
  }).select("_id status");

  if (!payment) {
    return {
      error: "O pagamento desta consulta ainda não foi aprovado.",
      status: 403
    };
  }

  const professional = await HealthProfessional.findById(
    appointment.professional
  );

  if (!professional) {
    return {
      error: "Perfil profissional não encontrado.",
      status: 404
    };
  }

  const isPatient =
    String(appointment.patient) === String(userId);

  const isProfessional =
    String(professional.user) === String(userId);

  if (!isPatient && !isProfessional) {
    return {
      error: "Não tens autorização para aceder a esta consulta.",
      status: 403
    };
  }

  if (
    isProfessional &&
    professional.status !== "active"
  ) {
    return {
      error: "O perfil profissional não está ativo.",
      status: 403
    };
  }

  return {
    appointment,
    professional,
    payment,
    isPatient,
    isProfessional
  };
}

// ==========================================
// INICIAR SALA DE CONSULTÓRIO
// Apenas o profissional responsável
// POST /api/health-consultation-rooms/:appointmentId/start
// ==========================================

router.post("/:appointmentId/start", async (req, res) => {
  try {
    if (!credentialsConfigured()) {
      return res.status(503).json({
        success: false,
        message: "O serviço de videoconferência não está configurado."
      });
    }

    const access = await getAppointmentAccess(
      req.params.appointmentId,
      req.user._id
    );

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    if (!access.isProfessional) {
      return res.status(403).json({
        success: false,
        message: "Apenas o profissional responsável pode iniciar a consulta."
      });
    }

    const roomService = getRoomService();
    const roomName = getRoomName(
      access.appointment._id
    );

    const existingRooms = await roomService.listRooms([
      roomName
    ]);

    let room = existingRooms.find(
      item => item.name === roomName
    );

    if (!room) {
      room = await roomService.createRoom({
        name: roomName,
        emptyTimeout: 300,
        departureTimeout: 20,
        maxParticipants: 2,
        metadata: JSON.stringify({
          type: "health_consultation",
          appointmentId: String(access.appointment._id),
          professionalId: String(access.professional._id),
          patientId: String(access.appointment.patient),
          timezone: TIMEZONE
        })
      });
    }

    return res.json({
      success: true,
      message: "Sala de consultório iniciada com sucesso.",
      room: {
        name: roomName,
        status: "live",
        appointmentId: String(access.appointment._id)
      }
    });

  } catch (error) {
    console.error(
      "Erro ao iniciar sala de consultório:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível iniciar a sala de consultório."
    });
  }
});

// ==========================================
// OBTER TOKEN DE ACESSO À SALA
// Paciente e profissional da consulta
// POST /api/health-consultation-rooms/:appointmentId/token
// ==========================================

router.post("/:appointmentId/token", async (req, res) => {
  try {
    if (!credentialsConfigured()) {
      return res.status(503).json({
        success: false,
        message: "O serviço de videoconferência não está configurado."
      });
    }

    const access = await getAppointmentAccess(
      req.params.appointmentId,
      req.user._id
    );

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const roomName = getRoomName(
      access.appointment._id
    );

    const roomService = getRoomService();

    const rooms = await roomService.listRooms([
      roomName
    ]);

    const roomExists = rooms.some(
      room => room.name === roomName
    );

    if (!roomExists) {
      return res.status(409).json({
        success: false,
        message: access.isPatient
          ? "O profissional ainda não iniciou o atendimento. Aguarda a abertura da sala."
          : "A sala ainda não foi iniciada."
      });
    }

    const identity = String(req.user._id);

    const participantName = getParticipantName(
      req.user
    );

    const token = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      {
        identity,
        name: participantName,
        ttl: "10m",
        metadata: JSON.stringify({
          type: "health_consultation",
          appointmentId: String(access.appointment._id),
          participantRole: access.isProfessional
            ? "health_professional"
            : "patient"
        })
      }
    );

    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true
    });

    const jwt = await token.toJwt();

    return res.json({
      success: true,
      message: "Acesso à consulta autorizado.",
      connection: {
        serverUrl: process.env.LIVEKIT_URL,
        roomName,
        token: jwt
      },
      participant: {
        identity,
        name: participantName,
        role: access.isProfessional
          ? "health_professional"
          : "patient"
      },
      appointment: {
        id: String(access.appointment._id),
        startAt: access.appointment.startAt,
        endAt: access.appointment.endAt,
        timezone: TIMEZONE
      }
    });

  } catch (error) {
    console.error(
      "Erro ao gerar token da consulta:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível autorizar a entrada na sala."
    });
  }
});

// ==========================================
// CONSULTAR ESTADO DA SALA
// GET /api/health-consultation-rooms/:appointmentId/status
// ==========================================

router.get("/:appointmentId/status", async (req, res) => {
  try {
    const access = await getAppointmentAccess(
      req.params.appointmentId,
      req.user._id
    );

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    if (!credentialsConfigured()) {
      return res.status(503).json({
        success: false,
        message: "O serviço de videoconferência não está configurado."
      });
    }

    const roomName = getRoomName(
      access.appointment._id
    );

    const roomService = getRoomService();

    const rooms = await roomService.listRooms([
      roomName
    ]);

    const room = rooms.find(
      item => item.name === roomName
    );

    return res.json({
      success: true,
      status: room ? "live" : "waiting",
      available: Boolean(room),
      message: room
        ? "A sala de consultório está disponível."
        : "Aguarda o profissional iniciar o atendimento."
    });

  } catch (error) {
    console.error(
      "Erro ao consultar estado da sala:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar o estado da sala."
    });
  }
});

// ==========================================
// TERMINAR CONSULTA
// Apenas o profissional responsável
// DELETE /api/health-consultation-rooms/:appointmentId/end
// ==========================================

router.delete("/:appointmentId/end", async (req, res) => {
  try {
    const access = await getAppointmentAccess(
      req.params.appointmentId,
      req.user._id
    );

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    if (!access.isProfessional) {
      return res.status(403).json({
        success: false,
        message: "Apenas o profissional responsável pode terminar a consulta."
      });
    }

    const roomName = getRoomName(
      access.appointment._id
    );

    if (!credentialsConfigured()) {
      return res.status(503).json({
        success: false,
        message: "O serviço de videoconferência não está configurado."
      });
    }

    const roomService = getRoomService();

    const rooms = await roomService.listRooms([
      roomName
    ]);

    const roomExists = rooms.some(
      room => room.name === roomName
    );

    if (roomExists) {
      await roomService.deleteRoom(roomName);
    }

    const updated = await HealthAppointment.findOneAndUpdate(
      {
        _id: access.appointment._id,
        professional: access.professional._id,
        status: "confirmed"
      },
      {
        $set: {
          status: "completed",
          slotKeys: []
        }
      },
      {
        new: true
      }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "A consulta foi alterada por outra operação."
      });
    }

    return res.json({
      success: true,
      message: "Consulta terminada. A sala foi encerrada.",
      appointment: {
        id: String(updated._id),
        status: updated.status
      }
    });

  } catch (error) {
    console.error(
      "Erro ao terminar consulta:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível terminar a consulta."
    });
  }
});

export default router;
