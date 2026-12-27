
import mongoose from "mongoose";

const requestedExamSchema = new mongoose.Schema({
  exam: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "LaboratoryExam",
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  pricingType: {
    type: String,
    enum: ["fixed", "quote"],
    required: true
  },
  unitPrice: {
    type: Number,
    min: 0,
    default: null
  },
  quotedPrice: {
    type: Number,
    min: 0,
    default: null
  }
}, { _id: false });

const resultFileSchema = new mongoose.Schema({
  storageKey: {
    type: String,
    required: true
  },
  originalName: {
    type: String,
    required: true,
    maxlength: 255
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
    min: 1
  },
  uploadedAt: {
    type: Date,
    default: Date.now
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  validationStatus: {
    type: String,
    enum: [
      "pending",
      "approved",
      "rejected",
      "superseded"
    ],
    default: "pending"
  },
  validatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  },
  validatedAt: {
    type: Date,
    default: null
  },
  validationNote: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ""
  }
}, { _id: true });

/* LOCALIZAÇÃO GPS DO PACIENTE */
const liveLocationSchema = new mongoose.Schema({
  enabled: {
    type: Boolean,
    default: false
  },
  latitude: {
    type: Number,
    min: -90,
    max: 90,
    default: null
  },
  longitude: {
    type: Number,
    min: -180,
    max: 180,
    default: null
  },
  accuracy: {
    type: Number,
    min: 0,
    default: null
  },
  heading: {
    type: Number,
    min: 0,
    max: 360,
    default: null
  },
  speed: {
    type: Number,
    min: 0,
    default: null
  },
  capturedAt: {
    type: Date,
    default: null
  },
  sharingStartedAt: {
    type: Date,
    default: null
  },
  sharingStoppedAt: {
    type: Date,
    default: null
  }
}, { _id: false });

/* LOCALIZAÇÃO GPS DO TÉCNICO */
const technicianLiveLocationSchema = new mongoose.Schema({
  enabled: {
    type: Boolean,
    default: false
  },
  latitude: {
    type: Number,
    min: -90,
    max: 90,
    default: null
  },
  longitude: {
    type: Number,
    min: -180,
    max: 180,
    default: null
  },
  accuracy: {
    type: Number,
    min: 0,
    default: null
  },
  heading: {
    type: Number,
    min: 0,
    max: 360,
    default: null
  },
  speed: {
    type: Number,
    min: 0,
    default: null
  },
  capturedAt: {
    type: Date,
    default: null
  },
  sharingStartedAt: {
    type: Date,
    default: null
  },
  sharingStoppedAt: {
    type: Date,
    default: null
  }
}, { _id: false });

const laboratoryRequestSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },

  exams: {
    type: [requestedExamSchema],
    validate: value => Array.isArray(value) && value.length > 0
  },

  serviceMode: {
    type: String,
    enum: ["home_collection", "laboratory_visit"],
    required: true
  },

  requestedDate: {
    type: Date,
    required: true,
    index: true
  },

  requestedPeriod: {
    type: String,
    enum: ["08-10", "10-12", "13-15", "15-17"],
    required: true
  },

  address: {
    province: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "Luanda"
    },
    municipality: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },
    neighborhood: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ""
    },
    street: {
      type: String,
      trim: true,
      maxlength: 200,
      default: ""
    },
    reference: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ""
    }
  },

  // LOCALIZAÇÃO GPS DO PACIENTE
  liveLocation: {
    type: liveLocationSchema,
    default: () => ({})
  },

  // LOCALIZAÇÃO GPS DO TÉCNICO
  technicianLiveLocation: {
    type: technicianLiveLocationSchema,
    default: () => ({})
  },

  contactPhone: {
    type: String,
    trim: true,
    maxlength: 30,
    required: true
  },

  patientNote: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ""
  },

  status: {
    type: String,
    enum: [
      "pending_review",
      "quote_sent",
      "awaiting_confirmation",
      "scheduled",
      "technician_assigned",
      "on_the_way",
      "collected",
      "processing",
      "results_available",
      "cancelled",
      "rejected"
    ],
    default: "pending_review",
    index: true
  },

  fixedSubtotal: {
    type: Number,
    min: 0,
    default: 0
  },

  quotedSubtotal: {
    type: Number,
    min: 0,
    default: null
  },

  collectionFee: {
    type: Number,
    min: 0,
    default: null
  },

  totalAmount: {
    type: Number,
    min: 0,
    default: null
  },

  quoteMessage: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ""
  },

  quoteSentAt: {
    type: Date,
    default: null
  },

  quoteAcceptedAt: {
    type: Date,
    default: null
  },

  technician: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "LaboratoryTechnician",
    default: null,
    index: true
  },

  assignedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  },

  assignedAt: {
    type: Date,
    default: null
  },

  confirmedDate: {
    type: Date,
    default: null
  },

  confirmedPeriod: {
    type: String,
    enum: ["08-10", "10-12", "13-15", "15-17"],
    default: null
  },

  collectedAt: {
    type: Date,
    default: null
  },

  sampleReference: {
    type: String,
    trim: true,
    maxlength: 100,
    default: ""
  },

  resultFiles: {
    type: [resultFileSchema],
    default: []
  },

  statusHistory: [{
    status: {
      type: String,
      required: true
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    changedAt: {
      type: Date,
      default: Date.now
    }
  }]

}, {
  timestamps: true,
  versionKey: false
});

laboratoryRequestSchema.index({
  patient: 1,
  createdAt: -1
});

laboratoryRequestSchema.index({
  status: 1,
  requestedDate: 1
});

laboratoryRequestSchema.index({
  technician: 1,
  status: 1
});

export default mongoose.model(
  "LaboratoryRequest",
  laboratoryRequestSchema
);
