
import mongoose from "mongoose";

const INVENTORY_ALERT_TYPES = [
  "low_stock",
  "out_of_stock",
  "overstock",
  "negative_stock",
  "stock_discrepancy"
];

const INVENTORY_ALERT_SEVERITIES = [
  "info",
  "warning",
  "critical"
];

const inventoryAlertSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      required: true
    },

    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryProduct",
      required: true
    },

    type: {
      type: String,
      enum: INVENTORY_ALERT_TYPES,
      required: true
    },

    severity: {
      type: String,
      enum: INVENTORY_ALERT_SEVERITIES,
      default: "warning"
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },

    currentQuantity: {
      type: Number,
      required: true
    },

    minimumStock: {
      type: Number,
      default: null
    },

    maximumStock: {
      type: Number,
      default: null
    },

    status: {
      type: String,
      enum: [
        "active",
        "acknowledged",
        "resolved"
      ],
      default: "active",
      index: true
    },

    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    acknowledgedAt: {
      type: Date,
      default: null
    },

    resolvedAt: {
      type: Date,
      default: null
    },

    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    lastTriggeredAt: {
      type: Date,
      default: Date.now
    },

    occurrenceCount: {
      type: Number,
      default: 1,
      min: 1
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Consultar alertas de uma empresa.
inventoryAlertSchema.index({
  companyId: 1,
  status: 1,
  severity: 1,
  lastTriggeredAt: -1
});

// Alertas por filial.
inventoryAlertSchema.index({
  companyId: 1,
  locationId: 1,
  status: 1,
  lastTriggeredAt: -1
});

// Alertas por produto.
inventoryAlertSchema.index({
  companyId: 1,
  productId: 1,
  status: 1
});

// Impedir alertas ativos duplicados para a mesma condição.
inventoryAlertSchema.index(
  {
    companyId: 1,
    locationId: 1,
    productId: 1,
    type: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      status: "active"
    }
  }
);

const InventoryAlert = mongoose.model(
  "InventoryAlert",
  inventoryAlertSchema
);

export {
  INVENTORY_ALERT_TYPES,
  INVENTORY_ALERT_SEVERITIES
};

export default InventoryAlert;
