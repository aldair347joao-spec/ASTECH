import mongoose from "mongoose";

const companySchema = new mongoose.Schema(
  {
    // Proprietário da empresa
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    // Identificação
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },

    legalName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 160
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 80,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
    },

    industry: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    description: {
      type: String,
      default: "",
      maxlength: 1500
    },

    // Contactos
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
      maxlength: 30
    },

    taxNumber: {
      type: String,
      trim: true,
      default: ""
    },

    website: {
      type: String,
      trim: true,
      default: ""
    },

    // Identidade visual
    logoUrl: {
      type: String,
      default: ""
    },

    coverImage: {
      type: String,
      default: ""
    },

    // Configurações regionais
    country: {
      type: String,
      default: "AO"
    },

    currency: {
      type: String,
      default: "AOA"
    },

    timezone: {
      type: String,
      default: "Africa/Luanda"
    },

    // Módulos disponíveis para a empresa
    enabledModules: {
      booking: {
        type: Boolean,
        default: true
      },

      store: {
        type: Boolean,
        default: true
      },

      inventory: {
        type: Boolean,
        default: true
      },

      suppliers: {
        type: Boolean,
        default: true
      },

      business_sheets: {
        type: Boolean,
        default: true
      },

      meetings: {
        type: Boolean,
        default: true
      },

      finance: {
        type: Boolean,
        default: true
      }
    },

    // Estado da empresa
    status: {
      type: String,
      enum: [
        "active",
        "suspended",
        "archived"
      ],
      default: "active",
      index: true
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Índices
companySchema.index({
  ownerId: 1,
  status: 1
});

companySchema.index(
  { slug: 1 },
  { unique: true }
);

const Company = mongoose.model(
  "Company",
  companySchema
);

export default Company;
