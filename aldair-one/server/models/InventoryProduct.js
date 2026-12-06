
import mongoose from "mongoose";

const inventoryProductSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 80
    },

    barcode: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },

    description: {
      type: String,
      default: "",
      maxlength: 2000
    },

    category: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120
    },

    brand: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120
    },

    unit: {
      type: String,
      enum: [
        "unit",
        "kg",
        "g",
        "liter",
        "ml",
        "meter",
        "box",
        "pack",
        "dozen",
        "other"
      ],
      default: "unit"
    },

    // Custo de aquisição por unidade.
    purchasePrice: {
      type: Number,
      required: true,
      min: 0,
      default: 0
    },

    // Preço de venda sugerido.
    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
      default: 0
    },

    // Stock mínimo para alertas.
    minimumStock: {
      type: Number,
      min: 0,
      default: 0
    },

    // Stock máximo recomendado.
    maximumStock: {
      type: Number,
      min: 0,
      default: null
    },

    // Fornecedor principal.
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      default: null
    },

    // Filiais autorizadas a trabalhar com o produto.
    locationIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation"
    }],

    imageUrl: {
      type: String,
      default: ""
    },

    trackStock: {
      type: Boolean,
      default: true
    },

    allowNegativeStock: {
      type: Boolean,
      default: false
    },

    status: {
      type: String,
      enum: [
        "active",
        "inactive",
        "discontinued"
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

// SKU único dentro da empresa.
inventoryProductSchema.index(
  {
    companyId: 1,
    sku: 1
  },
  {
    unique: true
  }
);

// Código de barras único quando informado.
inventoryProductSchema.index(
  {
    companyId: 1,
    barcode: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      barcode: {
        $type: "string",
        $gt: ""
      }
    }
  }
);

// Pesquisa por categoria.
inventoryProductSchema.index({
  companyId: 1,
  category: 1,
  status: 1
});

// Pesquisa de produtos por filial.
inventoryProductSchema.index({
  companyId: 1,
  locationIds: 1,
  status: 1
});

const InventoryProduct = mongoose.model(
  "InventoryProduct",
  inventoryProductSchema
);

export default InventoryProduct;
