import mongoose from "mongoose";

const laboratoryTechnicianSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true,
    index: true
  },
  employeeCode: {
    type: String,
    trim: true,
    uppercase: true,
    maxlength: 40,
    default: ""
  },
  phone: {
    type: String,
    trim: true,
    maxlength: 30,
    default: ""
  },
  serviceAreas: [{
    type: String,
    trim: true,
    maxlength: 100
  }],
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  }
}, {
  timestamps: true,
  versionKey: false
});

export default mongoose.model("LaboratoryTechnician", laboratoryTechnicianSchema);
