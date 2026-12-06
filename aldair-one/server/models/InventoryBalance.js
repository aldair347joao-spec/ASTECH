
import mongoose from "mongoose";

const inventoryBalanceSchema = new mongoose.Schema(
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
      required: true
    },

    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      required: true
    },

    // Quantidade física registada.
    quantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },

    // Quantidade reservada para encomendas.
    reservedQuantity: {
      type: Number,
      default: 0,
      min: 0
    },

    // Custo médio ponderado por unidade.
    averageCost: {
      type: Number,
      default: 0,
      min: 0
    },

    // Última contagem física.
    lastCountedAt: {
      type: Date,
      default: null
    },

    lastMovementAt: {
      type: Date,
      default: null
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

// Um saldo por produto em cada filial.
inventoryBalanceSchema.index(
  {
    companyId: 1,
    productId: 1,
    locationId: 1
  },
  {
    unique: true
  }
);

// Consulta rápida do inventário de uma filial.
inventoryBalanceSchema.index({
  companyId: 1,
  locationId: 1,
  productId: 1
});

// Consulta dos saldos de um produto em todas as filiais.
inventoryBalanceSchema.index({
  companyId: 1,
  productId: 1
});

// Quantidade disponível para venda ou utilização.
inventoryBalanceSchema.virtual("availableQuantity").get(
  function () {
    return Math.max(
      0,
      this.quantity - this.reservedQuantity
    );
  }
);

// Valor total do stock ao custo médio.
inventoryBalanceSchema.virtual("stockValue").get(
  function () {
    return this.quantity * this.averageCost;
  }
);

inventoryBalanceSchema.set("toJSON", {
  virtuals: true
});

inventoryBalanceSchema.set("toObject", {
  virtuals: true
});

const InventoryBalance = mongoose.model(
  "InventoryBalance",
  inventoryBalanceSchema
);

export default InventoryBalance;
