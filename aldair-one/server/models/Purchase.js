import mongoose from "mongoose";

const purchaseItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryProduct",
      required: true
    },

    description: {
      type: String,
      trim: true,
      required: true,
      maxlength: 200
    },

    quantityOrdered: {
      type: Number,
      required: true,
      min: 0.000001
    },

    quantityReceived: {
      type: Number,
      default: 0,
      min: 0
    },

    unitCost: {
      type: Number,
      required: true,
      min: 0
    },

    discount: {
      type: Number,
      default: 0,
      min: 0
    },

    taxRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },

    total: {
      type: Number,
      required: true,
      min: 0
    }
  },
  {
    _id: true
  }
);

const purchaseSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    purchaseNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },

    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      required: true
    },

    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      required: true
    },

    items: {
      type: [purchaseItemSchema],
      required: true,
      validate: {
        validator: items => items.length > 0,
        message: "A compra deve conter pelo menos um produto."
      }
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0
    },

    discount: {
      type: Number,
      default: 0,
      min: 0
    },

    taxTotal: {
      type: Number,
      default: 0,
      min: 0
    },

    total: {
      type: Number,
      required: true,
      min: 0
    },

    amountPaid: {
      type: Number,
      default: 0,
      min: 0
    },

    balanceDue: {
      type: Number,
      default: 0,
      min: 0
    },

    paymentStatus: {
      type: String,
      enum: [
        "unpaid",
        "partially_paid",
        "paid",
        "overpaid"
      ],
      default: "unpaid"
    },

    paymentMethod: {
      type: String,
      enum: [
        "cash",
        "bank_transfer",
        "credit",
        "other"
      ],
      default: "other"
    },

    status: {
      type: String,
      enum: [
        "draft",
        "ordered",
        "partially_received",
        "received",
        "cancelled"
      ],
      default: "draft",
      index: true
    },

    orderDate: {
      type: Date,
      default: Date.now
    },

    expectedDeliveryDate: {
      type: Date,
      default: null
    },

    receivedAt: {
      type: Date,
      default: null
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

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Número de compra único dentro da empresa.
purchaseSchema.index(
  {
    companyId: 1,
    purchaseNumber: 1
  },
  {
    unique: true
  }
);

// Histórico de compras por fornecedor.
purchaseSchema.index({
  companyId: 1,
  supplierId: 1,
  orderDate: -1
});

// Compras por filial e estado.
purchaseSchema.index({
  companyId: 1,
  locationId: 1,
  status: 1
});

const Purchase = mongoose.model(
  "Purchase",
  purchaseSchema
);

export default Purchase;
