
import mongoose from "mongoose";

const purchaseReceiptItemSchema = new mongoose.Schema(
  {
    purchaseItemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },

    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryProduct",
      required: true
    },

    quantityReceived: {
      type: Number,
      required: true,
      min: 0.000001
    },

    unitCost: {
      type: Number,
      required: true,
      min: 0
    },

    notes: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500
    }
  },
  {
    _id: true
  }
);

const purchaseReceiptSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    purchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Purchase",
      required: true,
      index: true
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

    receiptNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },

    items: {
      type: [purchaseReceiptItemSchema],
      required: true,
      validate: {
        validator: items => items.length > 0,
        message: "A receção deve conter pelo menos um produto."
      }
    },

    status: {
      type: String,
      enum: [
        "draft",
        "confirmed",
        "cancelled"
      ],
      default: "draft",
      index: true
    },

    receivedAt: {
      type: Date,
      default: Date.now
    },

    confirmedAt: {
      type: Date,
      default: null
    },

    confirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    cancelledAt: {
      type: Date,
      default: null
    },

    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    cancellationReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500
    },

    deliveryReference: {
      type: String,
      default: "",
      trim: true,
      maxlength: 150
    },

    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    notes: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Número de receção único por empresa.
purchaseReceiptSchema.index(
  {
    companyId: 1,
    receiptNumber: 1
  },
  {
    unique: true
  }
);

// Histórico de receções por compra.
purchaseReceiptSchema.index({
  companyId: 1,
  purchaseId: 1,
  receivedAt: -1
});

// Receções por fornecedor.
purchaseReceiptSchema.index({
  companyId: 1,
  supplierId: 1,
  receivedAt: -1
});

// Receções por filial e estado.
purchaseReceiptSchema.index({
  companyId: 1,
  locationId: 1,
  status: 1,
  receivedAt: -1
});

// Validar produtos repetidos e quantidades.
purchaseReceiptSchema.pre("validate", function () {
  const purchaseItemIds = this.items.map(
    item => item.purchaseItemId.toString()
  );

  if (new Set(purchaseItemIds).size !== purchaseItemIds.length) {
    this.invalidate(
      "items",
      "Não é permitido repetir o mesmo item da encomenda numa receção."
    );
  }

  for (const item of this.items) {
    if (
      !Number.isFinite(item.quantityReceived) ||
      item.quantityReceived <= 0
    ) {
      this.invalidate(
        "items",
        "A quantidade recebida deve ser superior a zero."
      );
    }
  }

  if (
    this.status === "confirmed" &&
    (!this.confirmedAt || !this.confirmedBy)
  ) {
    this.invalidate(
      "status",
      "Uma receção confirmada deve ter data e responsável pela confirmação."
    );
  }
});

const PurchaseReceipt = mongoose.model(
  "PurchaseReceipt",
  purchaseReceiptSchema
);

export default PurchaseReceipt;
