import mongoose from "mongoose";

const EXPENSE_CATEGORIES = [
  "rent",
  "salaries",
  "utilities",
  "transport",
  "fuel",
  "maintenance",
  "marketing",
  "supplies",
  "taxes",
  "insurance",
  "communication",
  "other"
];

const businessExpenseSchema = new mongoose.Schema(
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
      required: true,
      index: true
    },

    expenseNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300
    },

    category: {
      type: String,
      enum: EXPENSE_CATEGORIES,
      required: true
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
        "card",
        "other"
      ],
      default: "cash"
    },

    reference: {
      type: String,
      default: "",
      trim: true,
      maxlength: 150
    },

    expenseDate: {
      type: Date,
      default: Date.now
    },

    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      default: null
    },

    status: {
      type: String,
      enum: [
        "pending",
        "approved",
        "paid",
        "rejected",
        "cancelled"
      ],
      default: "pending",
      index: true
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    approvedAt: {
      type: Date,
      default: null
    },

    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    paidAt: {
      type: Date,
      default: null
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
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

// Número de despesa único por empresa.
businessExpenseSchema.index(
  {
    companyId: 1,
    expenseNumber: 1
  },
  {
    unique: true
  }
);

// Despesas por filial e data.
businessExpenseSchema.index({
  companyId: 1,
  locationId: 1,
  expenseDate: -1
});

// Análise de despesas por categoria.
businessExpenseSchema.index({
  companyId: 1,
  category: 1,
  status: 1,
  expenseDate: -1
});

// Histórico de despesas por estado.
businessExpenseSchema.index({
  companyId: 1,
  status: 1,
  expenseDate: -1
});

const BusinessExpense = mongoose.model(
  "BusinessExpense",
  businessExpenseSchema
);

export {
  EXPENSE_CATEGORIES
};

export default BusinessExpense;
