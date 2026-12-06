
import mongoose from "mongoose";

const inventoryCountItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryProduct",
      required: true
    },

    systemQuantity: {
      type: Number,
      required: true,
      min: 0
    },

    countedQuantity: {
      type: Number,
      required: true,
      min: 0
    },

    difference: {
      type: Number,
      required: true
    },

    averageCost: {
      type: Number,
      default: 0,
      min: 0
    },

    reason: {
      type: String,
      default: "",
      maxlength: 500
    },

    adjustmentApplied: {
      type: Boolean,
      default: false
    }
  },
  {
    _id: true
  }
);

const inventoryCountSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    countNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },

    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      required: true
    },

    items: {
      type: [inventoryCountItemSchema],
      default: []
    },

    status: {
      type: String,
      enum: [
        "draft",
        "in_progress",
        "completed",
        "approved",
        "cancelled"
      ],
      default: "draft",
      index: true
    },

    startedAt: {
      type: Date,
      default: null
    },

    completedAt: {
      type: Date,
      default: null
    },

    approvedAt: {
      type: Date,
      default: null
    },

    startedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    completedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    totalProducts: {
      type: Number,
      default: 0,
      min: 0
    },

    productsWithDifference: {
      type: Number,
      default: 0,
      min: 0
    },

    totalPositiveDifference: {
      type: Number,
      default: 0
    },

    totalNegativeDifference: {
      type: Number,
      default: 0
    },

    notes: {
      type: String,
      default: "",
      maxlength: 2000
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Número de inventário único por empresa.
inventoryCountSchema.index(
  {
    companyId: 1,
    countNumber: 1
  },
  {
    unique: true
  }
);

// Inventários por filial.
inventoryCountSchema.index({
  companyId: 1,
  locationId: 1,
  status: 1,
  createdAt: -1
});

const InventoryCount = mongoose.model(
  "InventoryCount",
  inventoryCountSchema
);

export default InventoryCount;
