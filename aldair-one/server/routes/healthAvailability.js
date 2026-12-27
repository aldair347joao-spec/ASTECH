
import { Router } from "express";
import mongoose from "mongoose";

import HealthAvailability from "../models/HealthAvailability.js";
import HealthProfessional from "../models/HealthProfessional.js";

import {
  authenticate,
  authorizeHealth
} from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function validateSchedule(schedule) {
  if (!Array.isArray(schedule) || schedule.length !== 7) {
    return "A agenda deve conter os sete dias da semana.";
  }

  const days = new Set();

  for (const day of schedule) {
    if (
      !day ||
      !Number.isInteger(day.dayOfWeek) ||
      day.dayOfWeek < 0 ||
      day.dayOfWeek > 6 ||
      days.has(day.dayOfWeek)
    ) {
      return "Existe um dia da semana inválido ou duplicado.";
    }

    days.add(day.dayOfWeek);

    if (typeof day.enabled !== "boolean") {
      return "O estado de disponibilidade de um dia é inválido.";
    }

    if (!Array.isArray(day.intervals) || day.intervals.length > 4) {
      return "Cada dia pode ter no máximo quatro intervalos.";
    }

    const intervals = [];

    for (const interval of day.intervals) {
      if (
        !interval ||
        typeof interval.start !== "string" ||
        typeof interval.end !== "string" ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(interval.start) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(interval.end)
      ) {
        return "Um dos horários é inválido. Usa o formato HH:mm.";
      }

      const start =
        Number(interval.start.slice(0, 2)) * 60 +
        Number(interval.start.slice(3, 5));

      const end =
        Number(interval.end.slice(0, 2)) * 60 +
        Number(interval.end.slice(3, 5));

      if (end <= start) {
        return "A hora final deve ser posterior à hora inicial.";
      }

      intervals.push({ start, end });
    }

    intervals.sort((a, b) => a.start - b.start);

    for (let i = 1; i < intervals.length; i++) {
      if (intervals[i].start < intervals[i - 1].end) {
        return "Os intervalos do mesmo dia não podem sobrepor-se.";
      }
    }

    if (day.enabled && day.intervals.length === 0) {
      return "Um dia activo deve ter pelo menos um horário.";
    }
  }

  return null;
}

function serializeAvailability(availability) {
  return {
    id: availability._id,
    timezone: availability.timezone,
    weeklySchedule: availability.weeklySchedule,
    slotDurationMinutes: availability.slotDurationMinutes,
    minimumNoticeHours: availability.minimumNoticeHours,
    bookingWindowDays: availability.bookingWindowDays,
    isAcceptingAppointments: availability.isAcceptingAppointments,
    updatedAt: availability.updatedAt
  };
}

async function getProfessional(userId) {
  return HealthProfessional.findOne({
    user: userId,
    status: "active"
  });
}

const professionalAvailabilityAccess = authorizeHealth({
  roles: ["health_professional"],
  permissions: ["health.availability.manage"]
});

// ==========================================
// CONSULTAR A PRÓPRIA DISPONIBILIDADE
// Apenas profissional aprovado
// ==========================================

router.get(
  "/my",
  professionalAvailabilityAccess,
  async (req, res) => {
    try {
      const professional = await getProfessional(req.user._id);

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      let availability = await HealthAvailability.findOne({
        professional: professional._id
      });

      if (!availability) {
        availability = await HealthAvailability.create({
          professional: professional._id
        });
      }

      return res.json({
        success: true,
        availability: serializeAvailability(availability)
      });
    } catch (error) {
      console.error(
        "Erro ao consultar disponibilidade:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível consultar a disponibilidade."
      });
    }
  }
);

// ==========================================
// ACTUALIZAR A PRÓPRIA DISPONIBILIDADE
// Apenas profissional aprovado
// ==========================================

router.put(
  "/my",
  professionalAvailabilityAccess,
  async (req, res) => {
    try {
      const professional = await getProfessional(req.user._id);

      if (!professional) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      const {
        weeklySchedule,
        slotDurationMinutes,
        minimumNoticeHours,
        bookingWindowDays,
        isAcceptingAppointments
      } = req.body || {};

      const scheduleError = validateSchedule(weeklySchedule);

      if (scheduleError) {
        return res.status(400).json({
          success: false,
          message: scheduleError
        });
      }

      const allowedDurations = [15, 20, 30, 45, 60, 90, 120];

      if (!allowedDurations.includes(Number(slotDurationMinutes))) {
        return res.status(400).json({
          success: false,
          message: "A duração da consulta é inválida."
        });
      }

      const notice = Number(minimumNoticeHours);

      if (
        !Number.isInteger(notice) ||
        notice < 0 ||
        notice > 720
      ) {
        return res.status(400).json({
          success: false,
          message: "A antecedência mínima deve estar entre 0 e 720 horas."
        });
      }

      const windowDays = Number(bookingWindowDays);

      if (
        !Number.isInteger(windowDays) ||
        windowDays < 1 ||
        windowDays > 180
      ) {
        return res.status(400).json({
          success: false,
          message: "A janela de agendamento deve estar entre 1 e 180 dias."
        });
      }

      if (typeof isAcceptingAppointments !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "Indica se estás a aceitar marcações."
        });
      }

      const hasAvailableDay = weeklySchedule.some(
        day => day.enabled && day.intervals.length > 0
      );

      if (isAcceptingAppointments && !hasAvailableDay) {
        return res.status(400).json({
          success: false,
          message:
            "Configura pelo menos um dia e horário antes de activar as marcações."
        });
      }

      const normalizedSchedule = weeklySchedule
        .map(day => ({
          dayOfWeek: day.dayOfWeek,
          enabled: day.enabled,
          intervals: day.intervals.map(interval => ({
            start: interval.start,
            end: interval.end
          }))
        }))
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek);

      const availability = await HealthAvailability.findOneAndUpdate(
        {
          professional: professional._id
        },
        {
          $set: {
            timezone: "Africa/Luanda",
            weeklySchedule: normalizedSchedule,
            slotDurationMinutes: Number(slotDurationMinutes),
            minimumNoticeHours: notice,
            bookingWindowDays: windowDays,
            isAcceptingAppointments
          }
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true
        }
      );

      return res.json({
        success: true,
        message: "Disponibilidade actualizada com sucesso.",
        availability: serializeAvailability(availability)
      });
    } catch (error) {
      console.error(
        "Erro ao actualizar disponibilidade:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível actualizar a disponibilidade."
      });
    }
  }
);

// ==========================================
// CONSULTAR DISPONIBILIDADE PÚBLICA
// Qualquer conta autenticada
// ==========================================

router.get(
  "/:professionalId",
  async (req, res) => {
    try {
      const { professionalId } = req.params;

      if (!mongoose.isValidObjectId(professionalId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador do profissional inválido."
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
          message: "Profissional não encontrado."
        });
      }

      const availability = await HealthAvailability.findOne({
        professional: professional._id,
        isAcceptingAppointments: true
      }).lean();

      if (!availability) {
        return res.json({
          success: true,
          available: false,
          message:
            "Este profissional não está a aceitar marcações neste momento.",
          availability: null
        });
      }

      return res.json({
        success: true,
        available: true,
        availability: {
          timezone: availability.timezone,
          weeklySchedule: availability.weeklySchedule,
          slotDurationMinutes: availability.slotDurationMinutes,
          bookingWindowDays: availability.bookingWindowDays
        }
      });
    } catch (error) {
      console.error(
        "Erro ao consultar agenda pública:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível consultar a agenda."
      });
    }
  }
);

export default router;
