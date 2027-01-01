
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

// ==========================================
// ASSOCIAÇÕES SECUNDÁRIAS À ALDAIR ONE ACADEMY
// ==========================================

const academyAssignmentSchema = new mongoose.Schema(
  {
    centerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrainingCenter",
      required: true
    },

    role: {
      type: String,
      enum: ["center_instructor"],
      required: true,
      default: "center_instructor"
    },

    status: {
      type: String,
      enum: ["active", "revoked"],
      default: "active",
      index: true
    },

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    assignedAt: {
      type: Date,
      default: Date.now
    },

    revokedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: false
  }
);

// ==========================================
// MODELO PRINCIPAL DE UTILIZADOR
// ==========================================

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

    // ======================================
    // PERFIL PRINCIPAL
    // ======================================

    // O perfil principal nunca será substituído
    // pela associação secundária à Academia.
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
        "laboratory_technician",
        "center_admin",
        "center_instructor"
      ],
      default: "student"
    },

    // ======================================
    // CENTRO PRINCIPAL DO UTILIZADOR
    // ======================================

    // Utilizado pelas contas cujo perfil principal
    // é center_admin ou center_instructor.
    //
    // Não será alterado quando um aluno ou outro
    // utilizador receber uma associação secundária.
    centerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrainingCenter",
      default: null,
      index: true
    },

    // ======================================
    // ASSOCIAÇÕES SECUNDÁRIAS À ACADEMY
    // ======================================

    // Permite que um utilizador mantenha o seu
    // perfil original e acumule funções de formador.
    //
    // Exemplo:
    // role: "student"
    // academyAssignments: [
    //   {
    //     centerId: "...",
    //     role: "center_instructor",
    //     status: "active"
    //   }
    // ]
    //
    // A associação é controlada exclusivamente
    // pelo backend.
    academyAssignments: {
      type: [academyAssignmentSchema],
      default: []
    },

    // ======================================
    // FUNÇÕES DA TELE SAÚDE
    // ======================================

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
    healthPermissions: {
      type: [String],
      default: []
    },

    // ======================================
    // ESTADO DA CONTA
    // ======================================

    isActive: {
      type: Boolean,
      default: true
    },

    sessionVersion: {
      type: Number,
      default: 0
    },

    // ======================================
    // VERIFICAÇÃO DO ADMINISTRADOR
    // ======================================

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

    // ======================================
    // RECUPERAÇÃO DA PALAVRA-PASSE
    // ======================================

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

// ==========================================
// PROTEGER A PALAVRA-PASSE
// ==========================================

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  if (this.$locals.passwordAlreadyHashed === true) {
    delete this.$locals.passwordAlreadyHashed;
    return;
  }

  this.password = await bcrypt.hash(this.password, 12);
});

// ==========================================
// VERIFICAR PALAVRA-PASSE
// ==========================================

userSchema.methods.comparePassword = async function (
  candidatePassword
) {
  return bcrypt.compare(candidatePassword, this.password);
};

// ==========================================
// CONSULTAR ASSOCIAÇÃO ATIVA À ACADEMY
// ==========================================

userSchema.methods.hasActiveAcademyAssignment = function (
  centerId,
  role = "center_instructor"
) {
  if (!centerId) return false;

  return this.academyAssignments.some((assignment) => {
    return (
      String(assignment.centerId) === String(centerId) &&
      assignment.role === role &&
      assignment.status === "active"
    );
  });
};

// ==========================================
// REMOVER DADOS SENSÍVEIS DO JSON
// ==========================================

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

// ==========================================
// GARANTIR UM ÚNICO SUPER ADMINISTRADOR
// ==========================================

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

// ==========================================
// ÍNDICES DE UTILIZADORES POR CENTRO
// ==========================================

userSchema.index({
  centerId: 1,
  role: 1
});

// ==========================================
// ÍNDICE DAS ASSOCIAÇÕES À ACADEMY
// ==========================================

userSchema.index({
  "academyAssignments.centerId": 1,
  "academyAssignments.role": 1,
  "academyAssignments.status": 1
});

// ==========================================
// EXPORTAR MODELO
// ==========================================

const User = mongoose.model("User", userSchema);

export default User;
