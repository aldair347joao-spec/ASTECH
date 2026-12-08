
import mongoose from "mongoose";

const educationSchema = new mongoose.Schema(
  {
    institution: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },
    qualification: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },
    year: {
      type: Number,
      min: 1950,
      max: 2100
    }
  },
  { _id: true }
);

const healthProfessionalSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true
    },

    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HealthProfessionalApplication",
      required: true,
      unique: true
    },

    publicName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },

    profession: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    specialty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HealthSpecialty",
      default: null
    },

    subSpecialty: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ""
    },

    biography: {
      type: String,
      trim: true,
      maxlength: 2500,
      default: ""
    },

    yearsOfExperience: {
      type: Number,
      min: 0,
      max: 70,
      default: 0
    },

    education: {
      type: [educationSchema],
      default: []
    },

    languages: {
      type: [String],
      default: ["Português"]
    },

    consultationModes: {
      type: [{
        type: String,
        enum: ["online", "in_person"]
      }],
      default: ["online"]
    },

    consultationFee: {
      type: Number,
      min: 0,
      default: 0
    },

    currency: {
      type: String,
      enum: ["AOA"],
      default: "AOA"
    },

    // LOCALIZAÇÃO DO PROFISSIONAL

    province: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },

    city: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },

    // INSTITUIÇÃO DE TRABALHO

    workplaceName: {
      type: String,
      trim: true,
      maxlength: 180,
      default: ""
    },

    workplaceType: {
      type: String,
      enum: [
        "",
        "hospital",
        "clinic",
        "health_center",
        "private_practice",
        "other"
      ],
      default: ""
    },

    workplaceAddress: {
      type: String,
      trim: true,
      maxlength: 250,
      default: ""
    },

    workplaceProvince: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },

    workplaceCity: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },

    workplacePhone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: ""
    },

    workplaceWebsite: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ""
    },

    // FOTOGRAFIA DO PROFISSIONAL

    profileImageUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },

    profileImageStorageKey: {
      type: String,
      default: ""
    },

    profileImageMimeType: {
      type: String,
      enum: ["", "image/jpeg", "image/png", "image/webp"],
      default: ""
    },

    // PUBLICAÇÃO

    isPublished: {
      type: Boolean,
      default: false,
      index: true
    },

    status: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

healthProfessionalSchema.index({
  isPublished: 1,
  status: 1,
  specialty: 1
});

healthProfessionalSchema.index({
  workplaceProvince: 1,
  workplaceCity: 1
});

const HealthProfessional = mongoose.model(
  "HealthProfessional",
  healthProfessionalSchema
);

export default HealthProfessional;
