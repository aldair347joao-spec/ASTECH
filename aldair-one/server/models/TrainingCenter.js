
import mongoose from "mongoose";

const paymentSettingsSchema = new mongoose.Schema(
  {
    multicaixaExpress: {
      number: {
        type: String,
        trim: true,
        default: ""
      },
      holder: {
        type: String,
        trim: true,
        default: ""
      }
    },

    bfa: {
      holder: {
        type: String,
        trim: true,
        default: ""
      },
      account: {
        type: String,
        trim: true,
        default: ""
      },
      iban: {
        type: String,
        trim: true,
        default: ""
      }
    },

    instructions: {
      type: String,
      trim: true,
      maxlength: 1000,
      default:
        "Indica o teu nome e o curso na descrição do pagamento."
    }
  },
  { _id: false }
);

const trainingCenterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },

    nif: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 150
    },

    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40
    },

    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300
    },

    province: {
      type: String,
      trim: true,
      default: "Luanda"
    },

    // Identidade visual pública do centro.
    logo: {
      type: String,
      trim: true,
      default: ""
    },

    // Identificador do ficheiro guardado no MongoDB GridFS.
    logoStorageKey: {
      type: String,
      trim: true,
      default: ""
    },

    // MIME type da imagem do logótipo.
    logoMimeType: {
      type: String,
      trim: true,
      default: ""
    },

    representativeUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    status: {
      type: String,
      enum: [
        "pending_payment",
        "active",
        "grace_period",
        "suspended",
        "rejected"
      ],
      default: "pending_payment",
      index: true
    },

    paymentSettings: {
      type: paymentSettingsSchema,
      default: () => ({})
    },

    subscription: {
      amount: {
        type: Number,
        default: 40000
      },

      currency: {
        type: String,
        default: "AOA"
      },

      startsAt: {
        type: Date,
        default: null
      },

      endsAt: {
        type: Date,
        default: null
      },

      graceEndsAt: {
        type: Date,
        default: null
      },

      lastPaymentConfirmedAt: {
        type: Date,
        default: null
      }
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    approvedAt: {
      type: Date,
      default: null
    },

    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },

    isArchived: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

trainingCenterSchema.index(
  { nif: 1 },
  { unique: true }
);

trainingCenterSchema.index({
  status: 1,
  createdAt: -1
});

trainingCenterSchema.index({
  "subscription.endsAt": 1
});

const TrainingCenter =
  mongoose.models.TrainingCenter ||
  mongoose.model("TrainingCenter", trainingCenterSchema);

export default TrainingCenter;
