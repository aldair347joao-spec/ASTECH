// ==========================================
// CATÁLOGO DE FUNÇÕES E PERMISSÕES
// TELE SAÚDE — ALDAIR ONE
// ==========================================

export const HEALTH_ROLE_PERMISSIONS = {
  health_professional: [
    "health.appointments.received",
    "health.profile.manage",
    "health.availability.manage"
  ],

  laboratory_technician: [
    "laboratory.requests.assigned.view",
    "laboratory.samples.update"
  ],

  laboratory_manager: [
    "laboratory.catalog.manage",
    "laboratory.requests.manage",
    "laboratory.technicians.manage",
    "laboratory.results.upload"
  ],

  laboratory_results_validator: [
    "laboratory.results.validate"
  ],

  health_payment_manager: [
    "health.payments.review"
  ]
};

export const HEALTH_ROLE_LABELS = {
  health_professional: "Profissional de Saúde",
  laboratory_technician: "Técnico de Laboratório",
  laboratory_manager: "Gestor de Laboratório",
  laboratory_results_validator: "Validador de Resultados",
  health_payment_manager: "Gestor de Pagamentos"
};

export const HEALTH_AVAILABLE_ROLES = Object.keys(
  HEALTH_ROLE_PERMISSIONS
);

export function getPermissionsFromHealthRoles(roles = []) {
  const permissions = new Set();

  for (const role of roles) {
    const rolePermissions =
      HEALTH_ROLE_PERMISSIONS[role] || [];

    rolePermissions.forEach(permission =>
      permissions.add(permission)
    );
  }

  return [...permissions];
}
