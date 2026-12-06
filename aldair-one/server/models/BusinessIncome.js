
import mongoose from "mongoose";

const INCOME_CATEGORIES = [
  "sales",
  "services",
  "booking",
  "rent",
  "investment",
  "other"
];

const businessIncomeSchema = new mongoose.Schema(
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

    incomeNumber: {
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
      enum: INCOME_CATEGORIES,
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

    incomeDate: {
      type: Date,
      default: Date.now
    },

    sourceType: {
      type: String,
      enum: [
        "manual",
        "store_sale",
        "booking_payment",
        "other"
      ],
      default: "manual",
      required: true
    },

    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },

    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "cancelled"
      ],
      default: "confirmed",
      index: true
    },

    confirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    confirmedAt: {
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

// Número de receita único por empresa.
businessIncomeSchema.index(
  {
    companyId: 1,
    incomeNumber: 1
  },
  {
    unique: true
  }
);

// Histórico de receitas por filial e data.
businessIncomeSchema.index({
  companyId: 1,
  locationId: 1,
  incomeDate: -1
});

// Relatórios por categoria e estado.
businessIncomeSchema.index({
  companyId: 1,
  category: 1,
  status: 1,
  incomeDate: -1
});

// Histórico geral de receitas.
businessIncomeSchema.index({
  companyId: 1,
  status: 1,
  incomeDate: -1
});

// Impede duplicação da mesma receita automática.
businessIncomeSchema.index(
  {
    companyId: 1,
    sourceType: 1,
    sourceId: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      sourceId: { $type: "objectId" }
    }
  }
);

const BusinessIncome = mongoose.model(
  "BusinessIncome",
  businessIncomeSchema
);

export {
  INCOME_CATEGORIES
};

export default BusinessIncome;
