
import mongoose from "mongoose";

const healthSpecialtySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      unique: true
    },

    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      maxlength: 140
    },

    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },

    icon: {
      type: String,
      trim: true,
      maxlength: 60,
      default: "stethoscope"
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true
    },

    displayOrder: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

healthSpecialtySchema.index({
  isActive: 1,
  displayOrder: 1,
  name: 1
});

const HealthSpecialty = mongoose.model(
  "HealthSpecialty",
  healthSpecialtySchema
);

export default HealthSpecialty;
