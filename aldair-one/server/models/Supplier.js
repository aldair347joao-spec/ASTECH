import mongoose from "mongoose";

const supplierSchema = new mongoose.Schema(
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
      maxlength: 160
    },

    legalName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 180
    },

    taxNumber: {
      type: String,
      trim: true,
      default: "",
      maxlength: 50
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
      maxlength: 150
    },

    phone: {
      type: String,
      trim: true,
      required: true,
      maxlength: 30
    },

    alternativePhone: {
      type: String,
      trim: true,
      default: "",
      maxlength: 30
    },

    contactPerson: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120
    },

    address: {
      type: String,
      trim: true,
      default: "",
      maxlength: 300
    },

    city: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100
    },

    province: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100
    },

    country: {
      type: String,
      default: "AO",
      trim: true,
      maxlength: 2
    },

    category: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100
    },

    paymentTerms: {
      type: String,
      enum: [
        "cash",
        "credit",
        "bank_transfer",
        "other"
      ],
      default: "other"
    },

    creditDays: {
      type: Number,
      min: 0,
      default: 0
    },

    notes: {
      type: String,
      default: "",
      maxlength: 2000
    },

    assignedLocationIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation"
    }],

    status: {
      type: String,
      enum: [
        "active",
        "inactive",
        "blocked"
      ],
      default: "active",
      index: true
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

// Pesquisa de fornecedores por empresa.
supplierSchema.index({
  companyId: 1,
  status: 1,
  name: 1
});

// Pesquisa por número fiscal dentro da empresa.
supplierSchema.index(
  {
    companyId: 1,
    taxNumber: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      taxNumber: {
        $type: "string",
        $gt: ""
      }
    }
  }
);

// Pesquisa de fornecedores por filial.
supplierSchema.index({
  companyId: 1,
  assignedLocationIds: 1
});

const Supplier = mongoose.model(
  "Supplier",
  supplierSchema
);

export default Supplier;
