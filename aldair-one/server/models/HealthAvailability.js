
import mongoose from "mongoose";

const intervalSchema = new mongoose.Schema(
  {
    start: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/
    },

    end: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/
    }
  },
  { _id: false }
);

const weeklyDaySchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0,
      max: 6
    },

    enabled: {
      type: Boolean,
      default: false
    },

    intervals: {
      type: [intervalSchema],
      default: []
    }
  },
  { _id: false }
);

const healthAvailabilitySchema = new mongoose.Schema(
  {
    professional: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HealthProfessional",
      required: true,
      unique: true,
      index: true
    },

    timezone: {
      type: String,
      default: "Africa/Luanda",
      enum: ["Africa/Luanda"]
    },

    weeklySchedule: {
      type: [weeklyDaySchema],
      default: () => [
        { dayOfWeek: 0, enabled: false, intervals: [] },
        { dayOfWeek: 1, enabled: false, intervals: [] },
        { dayOfWeek: 2, enabled: false, intervals: [] },
        { dayOfWeek: 3, enabled: false, intervals: [] },
        { dayOfWeek: 4, enabled: false, intervals: [] },
        { dayOfWeek: 5, enabled: false, intervals: [] },
        { dayOfWeek: 6, enabled: false, intervals: [] }
      ]
    },

    slotDurationMinutes: {
      type: Number,
      enum: [15, 20, 30, 45, 60, 90, 120],
      default: 30
    },

    minimumNoticeHours: {
      type: Number,
      min: 0,
      max: 720,
      default: 2
    },

    bookingWindowDays: {
      type: Number,
      min: 1,
      max: 180,
      default: 30
    },

    isAcceptingAppointments: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

healthAvailabilitySchema.index({
  professional: 1,
  isAcceptingAppointments: 1
});

const HealthAvailability = mongoose.model(
  "HealthAvailability",
  healthAvailabilitySchema
);

export default HealthAvailability;
