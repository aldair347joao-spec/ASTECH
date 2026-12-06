
import mongoose from "mongoose";

import CompanyAuditLog, {
  AUDIT_MODULES,
  AUDIT_ACTIONS
} from "../models/CompanyAuditLog.js";

const SENSITIVE_KEYS = [
  "password",
  "passwordhash",
  "token",
  "accesstoken",
  "refreshtoken",
  "authorization",
  "cookie",
  "secret",
  "apikey",
  "privatekey",
  "invitationtoken",
  "invitationtokenhash",
  "otp",
  "verificationcode"
];

const MAX_METADATA_DEPTH = 6;
const MAX_ARRAY_ITEMS = 100;
const MAX_STRING_LENGTH = 3000;

/**
 * Verifica se um identificador é válido.
 */
function validateObjectId(value, fieldName, optional = false) {
  if (value === null || value === undefined || value === "") {
    if (optional) {
      return null;
    }

    throw new Error(`${fieldName} é obrigatório.`);
  }

  if (!mongoose.isValidObjectId(value)) {
    throw new Error(`${fieldName} inválido.`);
  }

  return new mongoose.Types.ObjectId(value);
}

/**
 * Verifica se um valor é uma chave sensível.
 */
function isSensitiveKey(key) {
  const normalized = String(key)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  return SENSITIVE_KEYS.includes(normalized);
}

/**
 * Limpa recursivamente os metadados.
 *
 * Remove dados sensíveis e limita o tamanho
 * para evitar guardar informação excessiva.
 */
function sanitizeMetadata(value, depth = 0) {
  if (value === null || value === undefined) {
    return value ?? null;
  }

  if (depth > MAX_METADATA_DEPTH) {
    return "[Limite de profundidade atingido]";
  }

  if (
    typeof value === "string"
  ) {
    return value.slice(0, MAX_STRING_LENGTH);
  }

  if (
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof mongoose.Types.ObjectId) {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value
      .slice(0, MAX_ARRAY_ITEMS)
      .map(item => sanitizeMetadata(item, depth + 1));
  }

  if (typeof value === "object") {
    const result = {};

    for (const [key, item] of Object.entries(value)) {
      if (isSensitiveKey(key)) {
        result[key] = "[REMOVIDO]";
        continue;
      }

      if (
        key === "__proto__" ||
        key === "constructor" ||
        key === "prototype"
      ) {
        continue;
      }

      result[key] = sanitizeMetadata(
        item,
        depth + 1
      );
    }

    return result;
  }

  return String(value);
}

/**
 * Cria um registo de auditoria.
 *
 * Deve ser chamado pelos serviços empresariais
 * depois de validar a operação.
 *
 * Se receber uma sessão MongoDB, o registo será
 * incluído na mesma transação.
 */
export async function writeAuditLog({
  companyId,
  actorId = null,
  module,
  action,
  entityType,
  entityId = null,
  locationId = null,
  description,
  metadata = {},
  ipAddress = "",
  userAgent = "",
  session = null
}) {
  const validCompanyId = validateObjectId(
    companyId,
    "Empresa"
  );

  const validActorId = validateObjectId(
    actorId,
    "Utilizador",
    true
  );

  const validEntityId = validateObjectId(
    entityId,
    "Entidade",
    true
  );

  const validLocationId = validateObjectId(
    locationId,
    "Filial",
    true
  );

  if (!AUDIT_MODULES.includes(module)) {
    throw new Error("Módulo de auditoria inválido.");
  }

  if (!AUDIT_ACTIONS.includes(action)) {
    throw new Error("Ação de auditoria inválida.");
  }

  if (
    typeof entityType !== "string" ||
    !entityType.trim() ||
    entityType.trim().length > 100
  ) {
    throw new Error("Tipo de entidade inválido.");
  }

  if (
    typeof description !== "string" ||
    !description.trim() ||
    description.trim().length > 1000
  ) {
    throw new Error("Descrição da auditoria inválida.");
  }

  const safeMetadata = sanitizeMetadata(metadata || {});

  const safeIpAddress =
    typeof ipAddress === "string"
      ? ipAddress.slice(0, 100)
      : "";

  const safeUserAgent =
    typeof userAgent === "string"
      ? userAgent.slice(0, 500)
      : "";

  const logData = {
    companyId: validCompanyId,
    actorId: validActorId,
    module,
    action,
    entityType: entityType.trim(),
    entityId: validEntityId,
    locationId: validLocationId,
    description: description.trim(),
    metadata: safeMetadata,
    ipAddress: safeIpAddress,
    userAgent: safeUserAgent
  };

  const options = session
    ? { session }
    : {};

  const [log] = await CompanyAuditLog.create(
    [logData],
    options
  );

  return log;
}

/**
 * Cria um registo de auditoria utilizando
 * os dados de uma requisição Express.
 *
 * Nunca aceita companyId ou actorId do body.
 * Utiliza o contexto empresarial já validado.
 */
export async function writeAuditLogFromRequest(
  req,
  data
) {
  if (!req.company || !req.companyAccess) {
    throw new Error(
      "O contexto da empresa não foi validado."
    );
  }

  if (!req.user?._id) {
    throw new Error(
      "Utilizador autenticado não encontrado."
    );
  }

  const companyId = req.company._id;
  const actorId = req.user._id;

  const locationId =
    data.locationId ||
    req.companyLocation?._id ||
    null;

  return writeAuditLog({
    ...data,

    companyId,
    actorId,
    locationId,

    ipAddress: req.ip || "",

    userAgent:
      req.get?.("user-agent") || "",

    session: data.session || null
  });
}

/**
 * Função auxiliar para limpar metadados
 * antes de os entregar a outros serviços.
 */
export function cleanAuditMetadata(metadata) {
  return sanitizeMetadata(metadata || {});
}
