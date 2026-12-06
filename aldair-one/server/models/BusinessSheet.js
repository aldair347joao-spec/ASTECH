
import mongoose from "mongoose";

const REPORT_TYPES = [
  "sales",
  "stock_position",
  "inventory_movements",
  "purchases",
  "expenses",
  "income",
  "financial_summary"
];

const REPORT_GROUPINGS = [
  "none",
  "date",
  "day",
  "week",
  "month",
  "location",
  "product",
  "category",
  "status",
  "supplier"
];

const REPORT_COLUMNS = [
  "date",
  "product",
  "product_code",
  "category",
  "location",
  "supplier",
  "quantity",
  "unit_cost",
  "total_cost",
  "selling_price",
  "total_amount",
  "payment_method",
  "status",
  "reference"
];

const reportFilterSchema = new mongoose.Schema(
  {
    startDate: {
      type: Date,
      default: null
    },

    endDate: {
      type: Date,
      default: null
    },

    locationIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation"
    }],

    productIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryProduct"
    }],

    categories: {
      type: [String],
      default: []
    },

    statuses: {
      type: [String],
      default: []
    },

    supplierIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier"
    }]
  },
  {
    _id: false
  }
);

const businessSheetSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000
    },

    reportType: {
      type: String,
      enum: REPORT_TYPES,
      required: true
    },

    filters: {
      type: reportFilterSchema,
      default: () => ({})
    },

    columns: {
      type: [{
        type: String,
        enum: REPORT_COLUMNS
      }],
      default: []
    },

    groupBy: {
      type: String,
      enum: REPORT_GROUPINGS,
      default: "none"
    },

    sortBy: {
      type: String,
      enum: [
        "date",
        "quantity",
        "amount",
        "name"
      ],
      default: "date"
    },

    sortDirection: {
      type: String,
      enum: ["asc", "desc"],
      default: "desc"
    },

    visibility: {
      type: String,
      enum: ["private", "company"],
      default: "private"
    },

    isActive: {
      type: Boolean,
      default: true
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

// Validar o intervalo de datas.
businessSheetSchema.pre("validate", function () {
  if (
    this.filters?.startDate &&
    this.filters?.endDate &&
    this.filters.startDate > this.filters.endDate
  ) {
    this.invalidate(
      "filters.endDate",
      "A data final não pode ser anterior à data inicial."
    );
  }

  if (new Set(this.columns).size !== this.columns.length) {
    this.invalidate(
      "columns",
      "Não é permitido repetir colunas no mesmo relatório."
    );
  }
});

// Relatórios de uma empresa.
businessSheetSchema.index({
  companyId: 1,
  updatedAt: -1
});

// Relatórios por tipo.
businessSheetSchema.index({
  companyId: 1,
  reportType: 1,
  isActive: 1
});

// Relatórios criados por utilizador.
businessSheetSchema.index({
  companyId: 1,
  createdBy: 1,
  updatedAt: -1
});

const BusinessSheet = mongoose.model(
  "BusinessSheet",
  businessSheetSchema
);

export {
  REPORT_TYPES,
  REPORT_GROUPINGS,
  REPORT_COLUMNS
};

export default BusinessSheet;
