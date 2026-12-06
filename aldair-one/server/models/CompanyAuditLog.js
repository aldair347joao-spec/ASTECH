
import mongoose from "mongoose";

const AUDIT_MODULES = [
  "company",
  "booking",
  "store",
  "inventory",
  "suppliers",
  "business_sheets",
  "finance",
  "meetings",
  "system"
];

const AUDIT_ACTIONS = [
  "created",
  "updated",
  "deleted",
  "activated",
  "deactivated",

  "invited",
  "accepted",
  "rejected",
  "suspended",
  "removed",

  "started",
  "ended",
  "joined",
  "left",

  "approved",
  "paid",
  "received",
  "dispatched",
  "transferred",
  "adjusted",
  "reversed",
  "counted",
  "reconciled",

  "cancelled",
  "completed",
  "exported",
  "imported",

  "login",
  "logout",

  "other"
];

const IMMUTABLE_ERROR =
  "Os registos de auditoria são imutáveis. " +
  "Cria um novo registo para documentar uma correção.";

/**
 * Modelo principal de auditoria empresarial.
 */
const companyAuditLogSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    module: {
      type: String,
      enum: AUDIT_MODULES,
      required: true
    },

    action: {
      type: String,
      enum: AUDIT_ACTIONS,
      required: true
    },

    entityType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },

    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      default: null
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },

    ipAddress: {
      type: String,
      default: "",
      maxlength: 100
    },

    userAgent: {
      type: String,
      default: "",
      maxlength: 500
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

/**
 * Impede alterações através de save()
 * em documentos já existentes.
 *
 * A criação inicial continua permitida.
 */
companyAuditLogSchema.pre("save", function () {
  if (!this.isNew) {
    throw new Error(IMMUTABLE_ERROR);
  }
});

/**
 * Bloqueia operações de atualização.
 */
const BLOCKED_UPDATE_OPERATIONS = [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "findOneAndReplace"
];

for (const operation of BLOCKED_UPDATE_OPERATIONS) {
  companyAuditLogSchema.pre(
    operation,
    function () {
      throw new Error(IMMUTABLE_ERROR);
    }
  );
}

/**
 * Bloqueia operações de eliminação.
 */
const BLOCKED_DELETE_OPERATIONS = [
  "deleteOne",
  "deleteMany",
  "findOneAndDelete"
];

for (const operation of BLOCKED_DELETE_OPERATIONS) {
  companyAuditLogSchema.pre(
    operation,
    function () {
      throw new Error(IMMUTABLE_ERROR);
    }
  );
}

/**
 * Bloqueia eliminação através de documentos
 * individuais, quando utilizada a API document.deleteOne().
 */
companyAuditLogSchema.pre(
  "deleteOne",
  {
    document: true,
    query: false
  },
  function () {
    throw new Error(IMMUTABLE_ERROR);
  }
);

/**
 * Índices para consultas do histórico.
 */

// Histórico cronológico da empresa.
companyAuditLogSchema.index({
  companyId: 1,
  createdAt: -1
});

// Histórico por módulo.
companyAuditLogSchema.index({
  companyId: 1,
  module: 1,
  createdAt: -1
});

// Histórico por utilizador.
companyAuditLogSchema.index({
  companyId: 1,
  actorId: 1,
  createdAt: -1
});

// Histórico por unidade.
companyAuditLogSchema.index({
  companyId: 1,
  locationId: 1,
  createdAt: -1
});

// Pesquisa por tipo de entidade.
companyAuditLogSchema.index({
  companyId: 1,
  entityType: 1,
  createdAt: -1
});

// Pesquisa por ação executada.
companyAuditLogSchema.index({
  companyId: 1,
  action: 1,
  createdAt: -1
});

const CompanyAuditLog = mongoose.model(
  "CompanyAuditLog",
  companyAuditLogSchema
);

export {
  AUDIT_MODULES,
  AUDIT_ACTIONS
};

export default CompanyAuditLog;
