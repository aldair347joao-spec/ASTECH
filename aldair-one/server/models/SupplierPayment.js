import mongoose from "mongoose";

const supplierPaymentSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      required: true
    },

    purchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Purchase",
      default: null
    },

    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      required: true
    },

    paymentNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01
    },

    currency: {
      type: String,
      default: "AOA",
      uppercase: true,
      trim: true,
      maxlength: 3
    },

    paymentMethod: {
      type: String,
      enum: [
        "cash",
        "bank_transfer",
        "multicaixa",
        "check",
        "other"
      ],
      required: true
    },

    reference: {
      type: String,
      default: "",
      trim: true,
      maxlength: 150
    },

    paymentDate: {
      type: Date,
      default: Date.now
    },

    status: {
      type: String,
      enum: [
        "pending",
        "completed",
        "failed",
        "cancelled",
        "reversed"
      ],
      default: "completed",
      index: true
    },

    notes: {
      type: String,
      default: "",
      maxlength: 1000
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    reversedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    reversedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Número de pagamento único por empresa.
supplierPaymentSchema.index(
  {
    companyId: 1,
    paymentNumber: 1
  },
  {
    unique: true
  }
);

// Histórico de pagamentos por fornecedor.
supplierPaymentSchema.index({
  companyId: 1,
  supplierId: 1,
  paymentDate: -1
});

// Pagamentos associados a uma compra.
supplierPaymentSchema.index({
  companyId: 1,
  purchaseId: 1,
  status: 1
});

// Consulta por filial.
supplierPaymentSchema.index({
  companyId: 1,
  locationId: 1,
  paymentDate: -1
});

const SupplierPayment = mongoose.model(
  "SupplierPayment",
  supplierPaymentSchema
);

export default SupplierPayment;
