import mongoose from "mongoose";

const laboratoryExamSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 160
  },
  description: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ""
  },
  category: {
    type: String,
    trim: true,
    maxlength: 100,
    default: "Geral"
  },
  pricingType: {
    type: String,
    enum: ["fixed", "quote"],
    required: true,
    default: "fixed"
  },
  price: {
    type: Number,
    min: 0,
    default: null
  },
  preparationInstructions: {
    type: String,
    trim: true,
    maxlength: 1500,
    default: ""
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  }
}, {
  timestamps: true,
  versionKey: false
});

laboratoryExamSchema.pre("validate", function () {
  if (this.pricingType === "fixed" && (!Number.isFinite(this.price) || this.price <= 0)) {
    this.invalidate("price", "Um exame com preço fixo precisa de um preço válido.");
  }

  if (this.pricingType === "quote") {
    this.price = null;
  }
});

laboratoryExamSchema.index({ isActive: 1, category: 1, name: 1 });

export default mongoose.model("LaboratoryExam", laboratoryExamSchema);
