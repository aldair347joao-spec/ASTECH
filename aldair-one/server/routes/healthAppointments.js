
import { Router } from "express";
import mongoose from "mongoose";

import HealthAppointment from "../models/HealthAppointment.js";
import HealthAvailability from "../models/HealthAvailability.js";
import HealthProfessional from "../models/HealthProfessional.js";

import {
  createHealthNotification
} from "../services/healthNotificationService.js";

import {
  authenticate,
  hasHealthPermission
} from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

const TIMEZONE = "Africa/Luanda";
const LUANDA_OFFSET = "+01:00";
const ALLOWED_DURATIONS = [15, 20, 30, 45, 60, 90, 120];
const ACTIVE_STATUSES = ["pending", "confirmed"];

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function canManageAppointments(user) {
  return (
    ["admin", "super_admin"].includes(user?.role) ||
    hasHealthPermission(
      user,
      "health.appointments.received"
    )
  );
}

function isValidDateString(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    (() => {
      const date = new Date(`${value}T12:00:00${LUANDA_OFFSET}`);

      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    })()
  );
}

function isValidTimeString(value) {
  return (
    typeof value === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  );
}

function getLuandaToday() {
  return new Date(
    Date.now() + 60 * 60 * 1000
  ).toISOString().slice(0, 10);
}

function addCalendarDays(dateString, days) {
  const date = new Date(`${dateString}T12:00:00${LUANDA_OFFSET}`);

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

function localDateTimeToUTC(date, time) {
  return new Date(
    `${date}T${time}:00${LUANDA_OFFSET}`
  );
}

function getSlotKeys(professionalId, startAt, durationMinutes) {
  const firstMinute = Math.floor(startAt.getTime() / 60000);

  return Array.from(
    { length: durationMinutes },
    (_, index) => `${professionalId}:${firstMinute + index}`
  );
}

function serializeAppointment(appointment) {
  return {
    id: appointment._id,
    professional: appointment.professional,
    patient: appointment.patient,
    startAt: appointment.startAt,
    endAt: appointment.endAt,
    durationMinutes: appointment.durationMinutes,
    timezone: appointment.timezone,
    consultationMode: appointment.consultationMode,
    status: appointment.status,
    patientNote: appointment.patientNote,
    cancellationReason: appointment.cancellationReason,
    reviewedAt: appointment.reviewedAt,
    createdAt: appointment.createdAt,
    updatedAt: appointment.updatedAt
  };
}

async function getOwnProfessional(userId) {
  return HealthProfessional.findOne({
    user: userId,
    status: "active"
  });
}

function handleRouteError(res, error, defaultMessage) {
  console.error("Erro nas marcações de saúde:", error);

  if (error && error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Este horário acabou de ser reservado. Escolhe outro horário."
    });
  }

  return res.status(500).json({
    success: false,
    message: defaultMessage
  });
}

// ==========================================
// CONSULTAR HORÁRIOS LIVRES
// GET /api/health-appointments/:professionalId/slots?date=YYYY-MM-DD
// ==========================================

router.get("/:professionalId/slots", async (req, res) => {
  try {
    const { professionalId } = req.params;
    const date = String(req.query.date || "");

    if (!mongoose.isValidObjectId(professionalId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador do profissional inválido."
      });
    }

    if (!isValidDateString(date)) {
      return res.status(400).json({
        success: false,
        message: "Indica uma data válida no formato YYYY-MM-DD."
      });
    }

    const professional = await HealthProfessional.findOne({
      _id: professionalId,
      status: "active",
      isPublished: true
    }).lean();

    if (!professional) {
      return res.status(404).json({
        success: false,
        message: "Profissional não encontrado ou indisponível."
      });
    }

    const availability = await HealthAvailability.findOne({
      professional: professional._id,
      isAcceptingAppointments: true
    }).lean();

    if (!availability) {
      return res.json({
        success: true,
        date,
        timezone: TIMEZONE,
        slots: []
      });
    }

    const today = getLuandaToday();

    const lastBookingDate = addCalendarDays(
      today,
      availability.bookingWindowDays
    );

    if (date < today || date > lastBookingDate) {
      return res.status(400).json({
        success: false,
        message: "A data está fora do período permitido para marcações."
      });
    }

    const localDay = new Date(
      `${date}T12:00:00${LUANDA_OFFSET}`
    ).getUTCDay();

    const daySchedule = availability.weeklySchedule.find(
      day => day.dayOfWeek === localDay
    );

    if (
      !daySchedule ||
      !daySchedule.enabled ||
      !daySchedule.intervals.length
    ) {
      return res.json({
        success: true,
        date,
        timezone: TIMEZONE,
        slots: []
      });
    }

    const duration = availability.slotDurationMinutes;

    const minimumStart = new Date(
      Date.now() + availability.minimumNoticeHours * 60 * 60 * 1000
    );

    const candidates = [];

    for (const interval of daySchedule.intervals) {
      const [startHour, startMinute] = interval.start
        .split(":")
        .map(Number);

      const [endHour, endMinute] = interval.end
        .split(":")
        .map(Number);

      const intervalStart = startHour * 60 + startMinute;
      const intervalEnd = endHour * 60 + endMinute;

      for (
        let minute = intervalStart;
        minute + duration <= intervalEnd;
        minute += duration
      ) {
        const time =
          `${String(Math.floor(minute / 60)).padStart(2, "0")}:` +
          `${String(minute % 60).padStart(2, "0")}`;

        const startAt = localDateTimeToUTC(date, time);

        const endAt = new Date(
          startAt.getTime() + duration * 60000
        );

        if (startAt < minimumStart) {
          continue;
        }

        candidates.push({
          time,
          startAt,
          endAt,
          slotKeys: getSlotKeys(
            professional._id,
            startAt,
            duration
          )
        });
      }
    }

    if (!candidates.length) {
      return res.json({
        success: true,
        date,
        timezone: TIMEZONE,
        durationMinutes: duration,
        slots: []
      });
    }

    const allKeys = candidates.flatMap(
      candidate => candidate.slotKeys
    );

    const occupiedAppointments = await HealthAppointment.find({
      slotKeys: { $in: allKeys },
      status: { $in: ACTIVE_STATUSES }
    })
      .select("slotKeys")
      .lean();

    const occupiedKeys = new Set(
      occupiedAppointments.flatMap(
        appointment => appointment.slotKeys || []
      )
    );

    const freeSlots = candidates
      .filter(candidate =>
        candidate.slotKeys.every(key => !occupiedKeys.has(key))
      )
      .map(candidate => ({
        time: candidate.time,
        startAt: candidate.startAt,
        endAt: candidate.endAt,
        durationMinutes: duration
      }));

    return res.json({
      success: true,
      date,
      timezone: TIMEZONE,
      durationMinutes: duration,
      slots: freeSlots
    });

  } catch (error) {
    return handleRouteError(
      res,
      error,
      "Não foi possível consultar os horários disponíveis."
    );
  }
});

// ==========================================
// CRIAR MARCAÇÃO
// POST /api/health-appointments
// Qualquer utilizador autenticado pode marcar
// ==========================================

router.post("/", async (req, res) => {
  try {
    const {
      professionalId,
      date,
      time,
      consultationMode,
      patientNote
    } = req.body || {};

    if (!mongoose.isValidObjectId(professionalId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador do profissional inválido."
      });
    }

    if (!isValidDateString(date) || !isValidTimeString(time)) {
      return res.status(400).json({
        success: false,
        message: "Indica uma data e hora válidas."
      });
    }

    if (!["online", "in_person"].includes(consultationMode)) {
      return res.status(400).json({
        success: false,
        message: "A modalidade de consulta é inválida."
      });
    }

    if (
      patientNote !== undefined &&
      (
        typeof patientNote !== "string" ||
        patientNote.length > 1000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "A observação não pode ultrapassar 1000 caracteres."
      });
    }

    const professional = await HealthProfessional.findOne({
      _id: professionalId,
      status: "active",
      isPublished: true
    });

    if (!professional) {
      return res.status(404).json({
        success: false,
        message: "Profissional não encontrado ou indisponível."
      });
    }

    if (
      String(professional.user) === String(req.user._id)
    ) {
      return res.status(400).json({
        success: false,
        message: "Não podes marcar uma consulta contigo próprio."
      });
    }

    if (!professional.consultationModes.includes(consultationMode)) {
      return res.status(400).json({
        success: false,
        message: "Este profissional não disponibiliza essa modalidade."
      });
    }

    const availability = await HealthAvailability.findOne({
      professional: professional._id,
      isAcceptingAppointments: true
    });

    if (!availability) {
      return res.status(400).json({
        success: false,
        message: "Este profissional não está a aceitar marcações."
      });
    }

    const today = getLuandaToday();

    const lastBookingDate = addCalendarDays(
      today,
      availability.bookingWindowDays
    );

    if (date < today || date > lastBookingDate) {
      return res.status(400).json({
        success: false,
        message: "A data está fora do período permitido para marcações."
      });
    }

    const localDay = new Date(
      `${date}T12:00:00${LUANDA_OFFSET}`
    ).getUTCDay();

    const daySchedule = availability.weeklySchedule.find(
      day => day.dayOfWeek === localDay
    );

    if (!daySchedule || !daySchedule.enabled) {
      return res.status(400).json({
        success: false,
        message: "O profissional não atende nesse dia."
      });
    }

    const duration = availability.slotDurationMinutes;

    if (!ALLOWED_DURATIONS.includes(duration)) {
      return res.status(400).json({
        success: false,
        message: "A duração configurada para a consulta é inválida."
      });
    }

    const [hour, minute] = time.split(":").map(Number);
    const requestedMinute = hour * 60 + minute;

    const fitsInterval = daySchedule.intervals.some(interval => {
      const [startHour, startMinute] = interval.start
        .split(":")
        .map(Number);

      const [endHour, endMinute] = interval.end
        .split(":")
        .map(Number);

      const intervalStart = startHour * 60 + startMinute;
      const intervalEnd = endHour * 60 + endMinute;

      return (
        requestedMinute >= intervalStart &&
        requestedMinute + duration <= intervalEnd &&
        (requestedMinute - intervalStart) % duration === 0
      );
    });

    if (!fitsInterval) {
      return res.status(400).json({
        success: false,
        message: "O horário escolhido não corresponde à agenda do profissional."
      });
    }

    const startAt = localDateTimeToUTC(date, time);

    const endAt = new Date(
      startAt.getTime() + duration * 60000
    );

    const minimumStart = new Date(
      Date.now() + availability.minimumNoticeHours * 60 * 60 * 1000
    );

    if (startAt < minimumStart) {
      return res.status(400).json({
        success: false,
        message: "A consulta não respeita a antecedência mínima exigida."
      });
    }

    const slotKeys = getSlotKeys(
      professional._id,
      startAt,
      duration
    );

    const appointment = await HealthAppointment.create({
      professional: professional._id,
      patient: req.user._id,
      startAt,
      endAt,
      durationMinutes: duration,
      timezone: TIMEZONE,
      consultationMode,
      status: "pending",
      patientNote: (patientNote || "").trim(),
      slotKeys
    });

    await createHealthNotification({
      recipient: professional.user,
      actor: req.user._id,
      type: "health_appointment_requested",
      title: "Novo pedido de consulta",
      message: `${req.user.name || "Um paciente"} solicitou uma consulta para ${startAt.toLocaleString("pt-AO", {
        timeZone: TIMEZONE
      })}.`,
      appointmentId: appointment._id
    });

    return res.status(201).json({
      success: true,
      message: "Pedido de consulta enviado ao profissional.",
      appointment: serializeAppointment(appointment)
    });

  } catch (error) {
    return handleRouteError(
      res,
      error,
      "Não foi possível criar a marcação."
    );
  }
});

// ==========================================
// CONSULTAS DO PACIENTE
// GET /api/health-appointments/my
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
      patient: req.user._id
    };

    if (req.query.status) {
      const allowedStatuses = [
        "pending",
        "confirmed",
        "rejected",
        "cancelled",
        "completed",
        "no_show"
      ];

      if (!allowedStatuses.includes(req.query.status)) {
        return res.status(400).json({
          success: false,
          message: "Estado de consulta inválido."
        });
      }

      filter.status = req.query.status;
    }

    const [appointments, total] = await Promise.all([
      HealthAppointment.find(filter)
        .populate(
          "professional",
          "publicName profession specialty city province profileImageUrl"
        )
        .sort({ startAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      HealthAppointment.countDocuments(filter)
    ]);

    return res.json({
      success: true,
      appointments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    return handleRouteError(
      res,
      error,
      "Não foi possível consultar as tuas marcações."
    );
  }
});

// ==========================================
// AGENDA DO PROFISSIONAL
// GET /api/health-appointments/professional/my
// ==========================================

router.get(
  "/professional/my",
  async (req, res) => {
    try {
      if (!canManageAppointments(req.user)) {
        return res.status(403).json({
          success: false,
          message: "Não tens permissão para consultar a agenda profissional."
        });
      }

      const professional = await getOwnProfessional(req.user._id);

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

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
        professional: professional._id
      };

      if (req.query.status) {
        const allowedStatuses = [
          "pending",
          "confirmed",
          "rejected",
          "cancelled",
          "completed",
          "no_show"
        ];

        if (!allowedStatuses.includes(req.query.status)) {
          return res.status(400).json({
            success: false,
            message: "Estado de consulta inválido."
          });
        }

        filter.status = req.query.status;
      }

      const [appointments, total] = await Promise.all([
        HealthAppointment.find(filter)
          .populate("patient", "name email")
          .sort({ startAt: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),

        HealthAppointment.countDocuments(filter)
      ]);

      return res.json({
        success: true,
        appointments,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      });

    } catch (error) {
      return handleRouteError(
        res,
        error,
        "Não foi possível consultar a agenda profissional."
      );
    }
  }
);

// ==========================================
// CANCELAR MARCAÇÃO
// PATCH /api/health-appointments/:appointmentId/cancel
// Paciente ou profissional responsável
// ==========================================

router.patch(
  "/:appointmentId/cancel",
  async (req, res) => {
    try {
      const { appointmentId } = req.params;

      const reason = String(
        req.body?.reason || ""
      ).trim();

      if (!mongoose.isValidObjectId(appointmentId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador da consulta inválido."
        });
      }

      if (reason.length > 500) {
        return res.status(400).json({
          success: false,
          message: "O motivo não pode ultrapassar 500 caracteres."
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

      const professional = await HealthProfessional.findOne({
        _id: appointment.professional,
        user: req.user._id
      }).select("_id");

      const isPatient =
        String(appointment.patient) === String(req.user._id);

      const isProfessional = Boolean(professional);

      if (!isPatient && !isProfessional) {
        return res.status(403).json({
          success: false,
          message: "Não tens autorização para cancelar esta consulta."
        });
      }

      if (!["pending", "confirmed"].includes(appointment.status)) {
        return res.status(400).json({
          success: false,
          message: "Esta consulta já não pode ser cancelada."
        });
      }

      const updated = await HealthAppointment.findOneAndUpdate(
        {
          _id: appointment._id,
          status: { $in: ["pending", "confirmed"] }
        },
        {
          $set: {
            status: "cancelled",
            cancellationReason: reason,
            slotKeys: []
          }
        },
        {
          new: true,
          runValidators: true
        }
      );

      if (!updated) {
        return res.status(409).json({
          success: false,
          message: "A consulta foi alterada por outra operação. Actualiza a página."
        });
      }

      let notificationRecipient = null;

      try {
        if (isPatient) {
          const healthProfessional = await HealthProfessional.findById(
            appointment.professional
          ).select("user");

          notificationRecipient = healthProfessional?.user;
        } else if (isProfessional) {
          notificationRecipient = appointment.patient;
        }
      } catch (notificationLookupError) {
        console.error(
          "Não foi possível identificar o destinatário da notificação:",
          notificationLookupError.message
        );
      }

      await createHealthNotification({
        recipient: notificationRecipient,
        actor: req.user._id,
        type: "health_appointment_cancelled",
        title: "Consulta cancelada",
        message: reason
          ? `Uma consulta foi cancelada. Motivo: ${reason}`
          : "Uma consulta agendada foi cancelada.",
        appointmentId: updated._id
      });

      return res.json({
        success: true,
        message: "Consulta cancelada com sucesso. O horário foi libertado.",
        appointment: serializeAppointment(updated)
      });

    } catch (error) {
      return handleRouteError(
        res,
        error,
        "Não foi possível cancelar a consulta."
      );
    }
  }
);

// ==========================================
// CONFIRMAR OU REJEITAR PEDIDO
// PATCH /api/health-appointments/:appointmentId/review
// Apenas o profissional responsável
// ==========================================

router.patch(
  "/:appointmentId/review",
  async (req, res) => {
    try {
      if (!canManageAppointments(req.user)) {
        return res.status(403).json({
          success: false,
          message: "Não tens permissão para analisar pedidos de consulta."
        });
      }

      const { appointmentId } = req.params;
      const { decision } = req.body || {};

      if (!mongoose.isValidObjectId(appointmentId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador da consulta inválido."
        });
      }

      if (!["confirm", "reject"].includes(decision)) {
        return res.status(400).json({
          success: false,
          message: "A decisão deve ser confirm ou reject."
        });
      }

      const professional = await getOwnProfessional(req.user._id);

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      const appointment = await HealthAppointment.findOne({
        _id: appointmentId,
        professional: professional._id
      });

      if (!appointment) {
        return res.status(404).json({
          success: false,
          message: "Pedido de consulta não encontrado."
        });
      }

      if (appointment.status !== "pending") {
        return res.status(400).json({
          success: false,
          message: "Só é possível analisar pedidos pendentes."
        });
      }

      const update = {
        status: decision === "confirm" ? "confirmed" : "rejected",
        reviewedAt: new Date()
      };

      if (decision === "reject") {
        update.slotKeys = [];
      }

      const updated = await HealthAppointment.findOneAndUpdate(
        {
          _id: appointment._id,
          professional: professional._id,
          status: "pending"
        },
        {
          $set: update
        },
        {
          new: true,
          runValidators: true
        }
      );

      if (!updated) {
        return res.status(409).json({
          success: false,
          message: "Este pedido foi alterado por outra operação. Actualiza a página."
        });
      }

      const confirmed = decision === "confirm";

      await createHealthNotification({
        recipient: updated.patient,
        actor: req.user._id,
        type: confirmed
          ? "health_appointment_confirmed"
          : "health_appointment_rejected",
        title: confirmed
          ? "Consulta confirmada"
          : "Pedido de consulta rejeitado",
        message: confirmed
          ? "O profissional confirmou a tua consulta."
          : "O profissional não pôde aceitar o teu pedido de consulta.",
        appointmentId: updated._id
      });

      return res.json({
        success: true,
        message: confirmed
          ? "Consulta confirmada com sucesso."
          : "Pedido rejeitado. O horário foi libertado.",
        appointment: serializeAppointment(updated)
      });

    } catch (error) {
      return handleRouteError(
        res,
        error,
        "Não foi possível actualizar o pedido de consulta."
      );
    }
  }
);

export default router;
