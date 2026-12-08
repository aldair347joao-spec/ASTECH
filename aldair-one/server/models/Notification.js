
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    type: {
      type: String,
      enum: [
        "health_appointment_requested",
        "health_appointment_confirmed",
        "health_appointment_rejected",
        "health_appointment_cancelled",
        "health_payment_submitted",
        "health_payment_approved",
        "health_payment_rejected"
      ],
      required: true
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },

    relatedAppointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HealthAppointment",
      default: null
    },

    relatedPayment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HealthPayment",
      default: null
    },

    readAt: {
      type: Date,
      default: null,
      index: true
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

notificationSchema.index({
  recipient: 1,
  createdAt: -1
});

notificationSchema.index({
  recipient: 1,
  readAt: 1,
  createdAt: -1
});

const Notification = mongoose.model(
  "Notification",
  notificationSchema
);

export default Notification;
