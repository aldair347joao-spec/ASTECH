
import mongoose from "mongoose";


const paymentMethodSchema = new mongoose.Schema(
  {
    _id: {
      type: mongoose.Schema.Types.ObjectId,
      auto: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    type: {
      type: String,
      trim: true,
      default: "custom",
      maxlength: 50
    },
    holder: {
      type: String,
      trim: true,
      default: "",
      maxlength: 150
    },
    account: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100
    },
    phone: {
      type: String,
      trim: true,
      default: "",
      maxlength: 50
    },
    iban: {
      type: String,
      trim: true,
      default: "",
      maxlength: 80
    },
    instructions: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000
    },
    active: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

const paymentSettingsSchema = new mongoose.Schema(
  {
    methods: {
      type: [paymentMethodSchema],
      default: []
    },

    // Campos antigos mantidos para compatibilidade.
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
      default: ""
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
