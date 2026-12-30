
import mongoose from "mongoose";

const centerPaymentSchema = new mongoose.Schema(
  {
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrainingCenter",
      required: true,
      index: true
    },

    amount: {
      type: Number,
      required: true,
      default: 40000,
      min: 40000
    },

    currency: {
      type: String,
      default: "AOA"
    },

    type: {
      type: String,
      enum: ["initial", "renewal"],
      required: true
    },

    method: {
      type: String,
      enum: [
        "multicaixa_express",
        "bfa_transfer"
      ],
      required: true
    },

    reference: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },

    proof: {
      fileName: {
        type: String,
        required: true,
        maxlength: 180
      },

      mimeType: {
        type: String,
        enum: [
          "application/pdf",
          "image/jpeg",
          "image/png",
          "image/webp"
        ],
        required: true
      },

      size: {
        type: Number,
        required: true,
        min: 1,
        max: 5 * 1024 * 1024
      },

      data: {
        type: String,
        required: true,
        select: false
      },

      submittedAt: {
        type: Date,
        default: Date.now
      }
    },

    status: {
      type: String,
      enum: [
        "pending",
        "approved",
        "rejected"
      ],
      default: "pending",
      index: true
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    reviewedAt: {
      type: Date,
      default: null
    },

    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },

    confirmedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Índice para consultas e histórico de pagamentos.
centerPaymentSchema.index({
  center: 1,
  status: 1,
  createdAt: -1
});

// Garante apenas um pagamento pendente por centro.
centerPaymentSchema.index(
  {
    center: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      status: "pending"
    },
    name: "unique_pending_payment_per_center"
  }
);

const CenterPayment =
  mongoose.models.CenterPayment ||
  mongoose.model("CenterPayment", centerPaymentSchema);

export default CenterPayment;
