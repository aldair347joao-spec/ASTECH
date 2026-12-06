
import mongoose from "mongoose";

const MOVEMENT_TYPES = [
  "initial_stock",
  "purchase",
  "sale",
  "sale_return",
  "purchase_return",
  "transfer_out",
  "transfer_in",
  "adjustment_in",
  "adjustment_out",
  "damaged",
  "lost",
  "consumption",
  "reservation",
  "reservation_release"
];

const inventoryMovementSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryProduct",
      required: true,
      index: true
    },

    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      required: true,
      index: true
    },

    destinationLocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      default: null
    },

    type: {
      type: String,
      enum: MOVEMENT_TYPES,
      required: true
    },

    // Quantidade sempre positiva.
    quantity: {
      type: Number,
      required: true,
      min: 0.000001
    },

    // Quantidade existente antes do movimento.
    quantityBefore: {
      type: Number,
      required: true,
      min: 0
    },

    // Quantidade existente depois do movimento.
    quantityAfter: {
      type: Number,
      required: true,
      min: 0
    },

    unitCost: {
      type: Number,
      default: 0,
      min: 0
    },

    totalCost: {
      type: Number,
      default: 0,
      min: 0
    },

    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      default: null
    },

    referenceType: {
      type: String,
      enum: [
        "purchase",
        "sale",
        "transfer",
        "adjustment",
        "manual",
        "other"
      ],
      default: "manual"
    },

    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },

    // Identifica a operação que originou o movimento.
    operationId: {
      type: String,
      trim: true,
      default: null
    },

    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },

    notes: {
      type: String,
      default: "",
      maxlength: 2000
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    reversedMovementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryMovement",
      default: null
    },

    isReversal: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Histórico cronológico por empresa.
inventoryMovementSchema.index({
  companyId: 1,
  createdAt: -1
});

// Histórico por produto e filial.
inventoryMovementSchema.index({
  companyId: 1,
  productId: 1,
  locationId: 1,
  createdAt: -1
});

// Histórico por tipo de movimento.
inventoryMovementSchema.index({
  companyId: 1,
  type: 1,
  createdAt: -1
});

// Pesquisa de movimentos associados a uma operação.
inventoryMovementSchema.index({
  companyId: 1,
  operationId: 1
});

// Histórico por fornecedor.
inventoryMovementSchema.index({
  companyId: 1,
  supplierId: 1,
  createdAt: -1
});

// Os movimentos são registos históricos.
// Não devem ser alterados ou eliminados pelo painel.
const InventoryMovement = mongoose.model(
  "InventoryMovement",
  inventoryMovementSchema
);

export {
  MOVEMENT_TYPES
};

export default InventoryMovement;
