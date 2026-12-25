import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 150
    },

    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false
    },

    // Papel principal do utilizador.
    // Mantido para compatibilidade com os módulos existentes.
    role: {
      type: String,
      enum: [
        "super_admin",
        "admin",
        "instructor",
        "student",
        "client",
        "user",
        "health_professional",
        "laboratory_technician"
      ],
      default: "student"
    },

    // Funções adicionais atribuídas dentro da Tele Saúde.
    // Um utilizador pode acumular várias funções.
    healthRoles: {
      type: [{
        type: String,
        enum: [
          "health_professional",
          "laboratory_technician",
          "laboratory_manager",
          "laboratory_results_validator",
          "health_payment_manager"
        ]
      }],
      default: []
    },

    // Permissões específicas da Tele Saúde.
    // Devem ser calculadas e atribuídas pelo backend.
    healthPermissions: {
      type: [String],
      default: []
    },

    isActive: {
      type: Boolean,
      default: true
    },

    sessionVersion: {
      type: Number,
      default: 0
    },

    adminVerificationCodeHash: {
      type: String,
      select: false
    },

    adminVerificationExpiresAt: {
      type: Date,
      select: false
    },

    adminVerifiedAt: {
      type: Date,
      default: null
    },

    passwordResetTokenHash: {
      type: String,
      select: false
    },

    passwordResetExpiresAt: {
      type: Date,
      select: false
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Proteger a palavra-passe antes de guardar.
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  if (this.$locals.passwordAlreadyHashed === true) {
    delete this.$locals.passwordAlreadyHashed;
    return;
  }

  this.password = await bcrypt.hash(this.password, 12);
});

// Verificar palavra-passe.
userSchema.methods.comparePassword = async function (
  candidatePassword
) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Remover dados sensíveis das respostas JSON.
userSchema.set("toJSON", {
  transform: function (doc, ret) {
    delete ret.password;
    delete ret.adminVerificationCodeHash;
    delete ret.adminVerificationExpiresAt;
    delete ret.passwordResetTokenHash;
    delete ret.passwordResetExpiresAt;

    return ret;
  }
});

// Garantir que só existe um Super Administrador.
userSchema.index(
  { role: 1 },
  {
    unique: true,
    partialFilterExpression: {
      role: "super_admin"
    },
    name: "unique_super_admin"
  }
);

const User = mongoose.model("User", userSchema);

export default User;
