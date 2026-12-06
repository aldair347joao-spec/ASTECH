
import mongoose from "mongoose";

const transferItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryProduct",
      required: true
    },

    quantityRequested: {
      type: Number,
      required: true,
      min: 0.000001
    },

    quantityDispatched: {
      type: Number,
      default: 0,
      min: 0
    },

    quantityReceived: {
      type: Number,
      default: 0,
      min: 0
    },

    notes: {
      type: String,
      default: "",
      maxlength: 500
    }
  },
  {
    _id: true
  }
);

const inventoryTransferSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    transferNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },

    sourceLocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      required: true
    },

    destinationLocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      required: true
    },

    items: {
      type: [transferItemSchema],
      required: true,
      validate: {
        validator: items => items.length > 0,
        message: "A transferência deve conter produtos."
      }
    },

    status: {
      type: String,
      enum: [
        "draft",
        "requested",
        "approved",
        "dispatched",
        "partially_received",
        "received",
        "rejected",
        "cancelled"
      ],
      default: "draft",
      index: true
    },

    requestedAt: {
      type: Date,
      default: null
    },

    approvedAt: {
      type: Date,
      default: null
    },

    dispatchedAt: {
      type: Date,
      default: null
    },

    receivedAt: {
      type: Date,
      default: null
    },

    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    dispatchedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    notes: {
      type: String,
      default: "",
      maxlength: 2000
    },

    rejectionReason: {
      type: String,
      default: "",
      maxlength: 1000
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Número único por empresa.
inventoryTransferSchema.index(
  {
    companyId: 1,
    transferNumber: 1
  },
  {
    unique: true
  }
);

// Transferências por filial de origem.
inventoryTransferSchema.index({
  companyId: 1,
  sourceLocationId: 1,
  status: 1,
  createdAt: -1
});

// Transferências por filial de destino.
inventoryTransferSchema.index({
  companyId: 1,
  destinationLocationId: 1,
  status: 1,
  createdAt: -1
});

const InventoryTransfer = mongoose.model(
  "InventoryTransfer",
  inventoryTransferSchema
);

export default InventoryTransfer;
