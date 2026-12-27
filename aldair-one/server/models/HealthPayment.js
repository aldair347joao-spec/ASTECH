
import mongoose from "mongoose";

const healthPaymentSchema = new mongoose.Schema(
  {
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HealthAppointment",
      required: true,
      unique: true,
      index: true
    },

    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    professional: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HealthProfessional",
      required: true,
      index: true
    },

    paymentMethod: {
      type: String,
      enum: [
        "multicaixa_express",
        "bank_transfer_bfa"
      ],
      default: null
    },

    amount: {
      type: Number,
      required: true,
      min: 0
    },

    currency: {
      type: String,
      enum: ["AOA"],
      default: "AOA"
    },

    platformFeePercentage: {
      type: Number,
      default: 5,
      min: 0,
      max: 100
    },

    platformFeeAmount: {
      type: Number,
      required: true,
      min: 0
    },

    professionalNetAmount: {
      type: Number,
      required: true,
      min: 0
    },

    status: {
      type: String,
      enum: [
        "awaiting_payment",
        "under_review",
        "approved",
        "rejected",
        "cancelled",
        "refund_pending",
        "refunded"
      ],
      default: "awaiting_payment",
      index: true
    },

    proof: {
      storageKey: {
        type: String,
        default: null
      },

      originalName: {
        type: String,
        default: null,
        maxlength: 255
      },

      mimeType: {
        type: String,
        enum: [
          "image/jpeg",
          "image/png",
          "image/webp",
          "application/pdf",
          null
        ],
        default: null
      },

      size: {
        type: Number,
        default: 0,
        min: 0
      },

      uploadedAt: {
        type: Date,
        default: null
      }
    },

    paymentReference: {
      type: String,
      trim: true,
      maxlength: 150,
      default: ""
    },

    payerName: {
      type: String,
      trim: true,
      maxlength: 150,
      default: ""
    },

    payerPhone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: ""
    },

    submittedAt: {
      type: Date,
      default: null
    },

    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    verifiedAt: {
      type: Date,
      default: null
    },

    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },

    refundRequestedAt: {
      type: Date,
      default: null
    },

    refundedAt: {
      type: Date,
      default: null
    },

    refundedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    refundReference: {
      type: String,
      trim: true,
      maxlength: 150,
      default: ""
    },

    refundNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Índices para consultas e gestão dos pagamentos.

healthPaymentSchema.index({
  patient: 1,
  createdAt: -1
});

healthPaymentSchema.index({
  professional: 1,
  status: 1,
  createdAt: -1
});

healthPaymentSchema.index({
  status: 1,
  createdAt: -1
});

const HealthPayment = mongoose.model(
  "HealthPayment",
  healthPaymentSchema
);

export default HealthPayment;
