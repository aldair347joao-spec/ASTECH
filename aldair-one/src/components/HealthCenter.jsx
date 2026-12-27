
import { useState } from "react";

import {
  Activity,
  Search,
  UserRound,
  FileText,
  CalendarDays,
  ClipboardList,
  Stethoscope,
  CreditCard,
  FlaskConical,
  Settings,
  BriefcaseMedical,
  ShieldCheck,
  FileCheck2
} from "lucide-react";

import HealthDirectory from "./HealthDirectory";
import HealthProfessionals from "./HealthProfessionals";
import HealthProfessionalProfile from "./HealthProfessionalProfile";
import HealthAvailabilityManager from "./HealthAvailabilityManager";
import HealthAppointments from "./HealthAppointments";
import HealthPaymentReview from "./HealthPaymentReview";
import HealthLaboratory from "./HealthLaboratory";
import HealthLaboratoryAdmin from "./HealthLaboratoryAdmin";
import HealthTechnicianWorkspace from "./HealthTechnicianWorkspace";
import HealthWelcome from "./HealthWelcome";
import HealthAccessManagement from "./HealthAccessManagement";
import HealthResultsValidator from "./HealthResultsValidator";

function HealthCenter({ user }) {
  // ==========================================
  // FUNÇÕES E PERMISSÕES
  // ==========================================

  const healthRoles = Array.isArray(user?.healthRoles)
    ? user.healthRoles
    : [];

  const healthPermissions = Array.isArray(user?.healthPermissions)
    ? user.healthPermissions
    : [];

  const hasHealthRole = role => (
    healthRoles.includes(role) ||
    user?.role === role
  );

  const hasHealthPermission = permission => (
    healthPermissions.includes(permission) ||
    ["admin", "super_admin"].includes(user?.role)
  );

  const isAdmin = [
    "super_admin",
    "admin"
  ].includes(user?.role);

  const isHealthProfessional =
    hasHealthRole("health_professional");

  const isLaboratoryTechnician =
    hasHealthRole("laboratory_technician") ||
    hasHealthPermission("laboratory.requests.assigned.view") ||
    hasHealthPermission("laboratory.samples.update");

  const isLaboratoryManager =
    hasHealthRole("laboratory_manager");

  const canReviewPayments =
    hasHealthPermission("health.payments.review");

  const canManageLaboratory =
    isAdmin || isLaboratoryManager;

  const canUseTechnicianWorkspace =
    isAdmin || isLaboratoryTechnician;

  // VALIDAÇÃO DE RESULTADOS LABORATORIAIS

  const canValidateLaboratoryResults =
    hasHealthPermission("laboratory.results.validate");

  // ==========================================
  // ESTADO DA PÁGINA
  // ==========================================

  const [activeTab, setActiveTab] = useState("directory");
  const [showWelcome, setShowWelcome] = useState(true);

  const tabClass = tab =>
    `health-admin-tab ${activeTab === tab ? "active" : ""}`;

  // ==========================================
  // PÁGINA INICIAL DE BOAS-VINDAS
  // ==========================================

  if (showWelcome) {
    return (
      <HealthWelcome
        onStart={() => setShowWelcome(false)}
      />
    );
  }

  // ==========================================
  // PAINEL PRINCIPAL DA TELE SAÚDE
  // ==========================================

  return (
    <div className="health-container">

      {/* CABEÇALHO */}

      <section className="health-heading">
        <div className="health-heading-icon">
          <Activity size={28} />
        </div>

        <div>
          <span>ALDAIR ONE · SAÚDE</span>

          <h2>Tele Saúde</h2>

          <p>
            Encontra profissionais de saúde, marca consultas,
            solicita análises e acompanha os teus atendimentos
            na plataforma.
          </p>
        </div>
      </section>

      {/* NAVEGAÇÃO */}

      <div className="health-admin-tabs">

        {/* DIRETÓRIO */}

        <button
          type="button"
          className={tabClass("directory")}
          onClick={() => setActiveTab("directory")}
        >
          <Search size={16} />
          Encontrar profissionais
        </button>

        {/* CONSULTAS DO PACIENTE */}

        <button
          type="button"
          className={tabClass("appointments")}
          onClick={() => setActiveTab("appointments")}
        >
          <ClipboardList size={16} />
          As minhas consultas
        </button>

        {/* LABORATÓRIO DO PACIENTE */}

        <button
          type="button"
          className={tabClass("laboratory")}
          onClick={() => setActiveTab("laboratory")}
        >
          <FlaskConical size={16} />
          Laboratório
        </button>

        {/* GESTÃO DO LABORATÓRIO */}

        {canManageLaboratory && (
          <button
            type="button"
            className={tabClass("laboratory-admin")}
            onClick={() => setActiveTab("laboratory-admin")}
          >
            <Settings size={16} />
            Gestão do Laboratório
          </button>
        )}

        {/* ÁREA DO TÉCNICO */}

        {canUseTechnicianWorkspace && (
          <button
            type="button"
            className={tabClass("technician")}
            onClick={() => setActiveTab("technician")}
          >
            <BriefcaseMedical size={16} />
            Minhas tarefas
          </button>
        )}

        {/* VALIDAÇÃO DE RESULTADOS LABORATORIAIS */}

        {canValidateLaboratoryResults && (
          <button
            type="button"
            className={tabClass("results-validation")}
            onClick={() => setActiveTab("results-validation")}
          >
            <FileCheck2 size={16} />
            Validar resultados
          </button>
        )}

        {/* FUNÇÕES DO PROFISSIONAL DE SAÚDE */}

        {isHealthProfessional && (
          <>
            <button
              type="button"
              className={tabClass("received")}
              onClick={() => setActiveTab("received")}
            >
              <Stethoscope size={16} />
              Pedidos recebidos
            </button>

            <button
              type="button"
              className={tabClass("profile")}
              onClick={() => setActiveTab("profile")}
            >
              <UserRound size={16} />
              Meu perfil profissional
            </button>

            <button
              type="button"
              className={tabClass("availability")}
              onClick={() => setActiveTab("availability")}
            >
              <CalendarDays size={16} />
              Gestão da agenda
            </button>
          </>
        )}

        {/* GESTÃO DE PAGAMENTOS */}

        {canReviewPayments && (
          <button
            type="button"
            className={tabClass("payments")}
            onClick={() => setActiveTab("payments")}
          >
            <CreditCard size={16} />
            Validar pagamentos
          </button>
        )}

        {/* GESTÃO DE FUNÇÕES E PERMISSÕES */}

        {isAdmin && (
          <button
            type="button"
            className={tabClass("access")}
            onClick={() => setActiveTab("access")}
          >
            <ShieldCheck size={16} />
            Funções e permissões
          </button>
        )}

        {/* CANDIDATURA A PROFISSIONAL */}

        {!isHealthProfessional && (
          <button
            type="button"
            className={tabClass("application")}
            onClick={() => setActiveTab("application")}
          >
            <FileText size={16} />
            Candidatar-me
          </button>
        )}

      </div>

      {/* ======================================
          CONTEÚDOS DAS ABAS
      ====================================== */}

      {/* DIRETÓRIO DE PROFISSIONAIS */}

      {activeTab === "directory" && (
        <HealthDirectory />
      )}

      {/* CONSULTAS DO PACIENTE */}

      {activeTab === "appointments" && (
        <HealthAppointments view="patient" />
      )}

      {/* LABORATÓRIO — PACIENTE */}

      {activeTab === "laboratory" && (
        <HealthLaboratory />
      )}

      {/* GESTÃO ADMINISTRATIVA DO LABORATÓRIO */}

      {activeTab === "laboratory-admin" && canManageLaboratory && (
        <HealthLaboratoryAdmin />
      )}

      {/* PAINEL DO TÉCNICO DE LABORATÓRIO */}

      {activeTab === "technician" && canUseTechnicianWorkspace && (
        <HealthTechnicianWorkspace />
      )}

      {/* VALIDAÇÃO DE RESULTADOS LABORATORIAIS */}

      {activeTab === "results-validation" &&
        canValidateLaboratoryResults && (
          <HealthResultsValidator />
        )}

      {/* PEDIDOS RECEBIDOS PELO PROFISSIONAL */}

      {activeTab === "received" && isHealthProfessional && (
        <HealthAppointments view="professional" />
      )}

      {/* PERFIL PROFISSIONAL */}

      {activeTab === "profile" && isHealthProfessional && (
        <HealthProfessionalProfile />
      )}

      {/* AGENDA DO PROFISSIONAL */}

      {activeTab === "availability" && isHealthProfessional && (
        <HealthAvailabilityManager />
      )}

      {/* VALIDAÇÃO DE PAGAMENTOS */}

      {activeTab === "payments" && canReviewPayments && (
        <HealthPaymentReview user={user} />
      )}

      {/* GESTÃO DE FUNÇÕES E PERMISSÕES */}

      {activeTab === "access" && isAdmin && (
        <HealthAccessManagement />
      )}

      {/* CANDIDATURA A PROFISSIONAL */}

      {activeTab === "application" && !isHealthProfessional && (
        <HealthProfessionals isSuperAdmin={false} />
      )}

    </div>
  );
}

export default HealthCenter;
