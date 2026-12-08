
import mongoose from "mongoose";

const healthAppointmentSchema = new mongoose.Schema(
  {
    professional: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HealthProfessional",
      required: true,
      index: true
    },

    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    startAt: {
      type: Date,
      required: true
    },

    endAt: {
      type: Date,
      required: true
    },

    durationMinutes: {
      type: Number,
      enum: [15, 20, 30, 45, 60, 90, 120],
      required: true
    },

    timezone: {
      type: String,
      enum: ["Africa/Luanda"],
      default: "Africa/Luanda"
    },

    consultationMode: {
      type: String,
      enum: ["online", "in_person"],
      required: true
    },

    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "rejected",
        "cancelled",
        "completed",
        "no_show"
      ],
      default: "pending",
      index: true
    },

    patientNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },

    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },

    reviewedAt: {
      type: Date,
      default: null
    },

    // Cada elemento representa um minuto ocupado.
    // O índice único impede reservas sobrepostas.
    slotKeys: {
      type: [String],
      default: []
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

healthAppointmentSchema.index(
  { slotKeys: 1 },
  {
    unique: true,
    name: "unique_health_appointment_minutes"
  }
);

healthAppointmentSchema.index({
  professional: 1,
  startAt: 1
});

healthAppointmentSchema.index({
  patient: 1,
  startAt: -1
});

healthAppointmentSchema.index({
  professional: 1,
  status: 1,
  startAt: 1
});

healthAppointmentSchema.pre("validate", function (next) {
  if (
    this.startAt &&
    this.endAt &&
    this.endAt <= this.startAt
  ) {
    return next(
      new Error("A hora final deve ser posterior à hora inicial.")
    );
  }

  if (
    this.startAt &&
    this.endAt &&
    this.durationMinutes
  ) {
    const actualDuration =
      (this.endAt.getTime() - this.startAt.getTime()) / 60000;

    if (actualDuration !== this.durationMinutes) {
      return next(
        new Error("A duração não corresponde ao intervalo da consulta.")
      );
    }
  }

  next();
});

const HealthAppointment = mongoose.model(
  "HealthAppointment",
  healthAppointmentSchema
);

export default HealthAppointment;
