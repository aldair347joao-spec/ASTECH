import mongoose from "mongoose";

const openingHourSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0,
      max: 6
    },

    isOpen: {
      type: Boolean,
      default: true
    },

    opensAt: {
      type: String,
      default: "08:00",
      match: /^(?:[01]\d|2[0-3]):[0-5]\d$/
    },

    closesAt: {
      type: String,
      default: "17:00",
      match: /^(?:[01]\d|2[0-3]):[0-5]\d$/
    }
  },
  {
    _id: false
  }
);

const companyLocationSchema = new mongoose.Schema(
  {
    // Empresa proprietária desta unidade
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    // Identificação da unidade
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },

    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 24
    },

    description: {
      type: String,
      default: "",
      maxlength: 1000
    },

    // Contactos
    phone: {
      type: String,
      trim: true,
      default: ""
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: ""
    },

    // Localização
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300
    },

    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    province: {
      type: String,
      trim: true,
      default: ""
    },

    country: {
      type: String,
      default: "AO"
    },

    coordinates: {
      latitude: {
        type: Number,
        min: -90,
        max: 90
      },

      longitude: {
        type: Number,
        min: -180,
        max: 180
      }
    },

    // Horários independentes por unidade
    openingHours: {
      type: [openingHourSchema],
      default: []
    },

    // Unidade principal da empresa
    isMain: {
      type: Boolean,
      default: false
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Código único dentro de cada empresa
companyLocationSchema.index(
  {
    companyId: 1,
    code: 1
  },
  {
    unique: true
  }
);

// Apenas uma unidade principal por empresa
companyLocationSchema.index(
  {
    companyId: 1,
    isMain: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      isMain: true
    }
  }
);

companyLocationSchema.index({
  companyId: 1,
  isActive: 1
});

const CompanyLocation = mongoose.model(
  "CompanyLocation",
  companyLocationSchema
);

export default CompanyLocation;
