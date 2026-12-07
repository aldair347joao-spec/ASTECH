
import mongoose from "mongoose";

const healthDocumentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      maxlength: 180
    },

    mimeType: {
      type: String,
      required: true,
      enum: [
        "application/pdf",
        "image/jpeg",
        "image/png"
      ]
    },

    size: {
      type: Number,
      required: true,
      min: 1,
      max: 1572864
    },

    data: {
      type: Buffer,
      required: true,
      select: false
    }
  },
  {
    timestamps: true
  }
);

const healthProfessionalApplicationSchema =
  new mongoose.Schema(
    {
      applicant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
      },

      applicantName: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
      },

      applicantEmail: {
        type: String,
        required: true,
        lowercase: true,
        trim: true
      },

      phone: {
        type: String,
        required: true,
        trim: true,
        maxlength: 30
      },

      profession: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
      },

      specialty: {
        type: String,
        trim: true,
        maxlength: 120,
        default: ""
      },

      registrationNumber: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
      },

      yearsOfExperience: {
        type: Number,
        required: true,
        min: 0,
        max: 70
      },

      motivation: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2000
      },

      documents: {
        type: [healthDocumentSchema],
        validate: {
          validator: (items) =>
            items.length >= 1 && items.length <= 4,
          message: "Anexa entre 1 e 4 documentos."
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

      reviewNote: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: ""
      }
    },
    {
      timestamps: true,
      versionKey: false
    }
  );

// Um utilizador só pode ter uma candidatura pendente.
healthProfessionalApplicationSchema.index(
  { applicant: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: "pending"
    },
    name: "one_pending_health_application_per_user"
  }
);

const HealthProfessionalApplication =
  mongoose.model(
    "HealthProfessionalApplication",
    healthProfessionalApplicationSchema
  );

export default HealthProfessionalApplication;
