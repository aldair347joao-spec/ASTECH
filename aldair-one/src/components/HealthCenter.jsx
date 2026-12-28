
import { useState, useCallback } from "react";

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
  FileCheck2,
  ArrowLeft,
  Home,
  ChevronRight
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

  const canValidateLaboratoryResults =
    hasHealthPermission("laboratory.results.validate");

  // ==========================================
  // ESTADO DA NAVEGAÇÃO
  // ==========================================

  const [activeTab, setActiveTab] = useState("directory");

  const [showWelcome, setShowWelcome] = useState(true);

  // Histórico das secções visitadas
  const [navigationHistory, setNavigationHistory] = useState([]);

  // ==========================================
  // NAVEGAR PARA UMA SECÇÃO
  // ==========================================

  const navigateTo = useCallback((tab) => {

    if (tab === activeTab) return;

    setNavigationHistory(previous => [
      ...previous,
      activeTab
    ]);

    setActiveTab(tab);

  }, [activeTab]);

  // ==========================================
  // INICIAR A TELE SAÚDE
  // ==========================================

  const handleStart = () => {
    setNavigationHistory([]);
    setActiveTab("directory");
    setShowWelcome(false);
  };

  // ==========================================
  // VOLTAR À SECÇÃO ANTERIOR
  // ==========================================

  const handleBack = () => {

    if (navigationHistory.length > 0) {

      const previousTab =
        navigationHistory[navigationHistory.length - 1];

      setNavigationHistory(history =>
        history.slice(0, -1)
      );

      setActiveTab(previousTab);

      return;
    }

    // Sem histórico, regressa à página inicial
    setShowWelcome(true);
  };

  // ==========================================
  // VOLTAR À PÁGINA INICIAL
  // ==========================================

  const handleHome = () => {
    setNavigationHistory([]);
    setActiveTab("directory");
    setShowWelcome(true);
  };

  // ==========================================
  // CLASSE DAS ABAS
  // ==========================================

  const tabClass = tab =>
    `health-admin-tab ${activeTab === tab ? "active" : ""}`;

  // ==========================================
  // TÍTULOS DAS SECÇÕES
  // ==========================================

  const sectionTitles = {
    directory: "Encontrar profissionais",
    appointments: "As minhas consultas",
    laboratory: "Laboratório de análises",
    "laboratory-admin": "Gestão do Laboratório",
    technician: "Minhas tarefas",
    "results-validation": "Validar resultados",
    received: "Pedidos recebidos",
    profile: "Meu perfil profissional",
    availability: "Gestão da agenda",
    payments: "Validar pagamentos",
    access: "Funções e permissões",
    application: "Candidatura a profissional"
  };

  // ==========================================
  // PÁGINA INICIAL
  // ==========================================

  if (showWelcome) {
    return (
      <HealthWelcome onStart={handleStart} />
    );
  }

  // ==========================================
  // PAINEL PRINCIPAL
  // ==========================================

  return (
    <div className="health-container">

      {/* ======================================
          NAVEGAÇÃO DE REGRESSO
      ====================================== */}

      <div
        className="health-navigation-bar"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "22px",
          padding: "13px 15px",
          background: "#101f33",
          border: "1px solid rgba(133,174,205,.16)",
          borderRadius: "13px"
        }}
      >

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            minWidth: 0
          }}
        >

          <button
            type="button"
            onClick={handleBack}
            title="Voltar à secção anterior"
            aria-label="Voltar à secção anterior"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              minHeight: "40px",
              padding: "0 13px",
              color: "#edf5fc",
              background: "#1a3049",
              border: "1px solid rgba(133,174,205,.2)",
              borderRadius: "9px",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
              flexShrink: 0
            }}
          >
            <ArrowLeft size={17} />
            <span>Voltar</span>
          </button>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "7px",
              minWidth: 0,
              color: "#a9bbcc",
              fontSize: "12px"
            }}
          >
            <ChevronRight size={15} />

            <span
              style={{
                color: "#65c8e9",
                fontWeight: 700,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap"
              }}
            >
              {sectionTitles[activeTab] || "Tele Saúde"}
            </span>
          </div>

        </div>

        <button
          type="button"
          onClick={handleHome}
          title="Página inicial da Tele Saúde"
          aria-label="Página inicial da Tele Saúde"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            minHeight: "40px",
            padding: "0 13px",
            color: "#65c8e9",
            background: "rgba(35,134,189,.12)",
            border: "1px solid rgba(101,200,233,.22)",
            borderRadius: "9px",
            fontSize: "12px",
            fontWeight: 700,
            cursor: "pointer"
          }}
        >
          <Home size={16} />
          Página inicial
        </button>

      </div>

      {/* ======================================
          CABEÇALHO
      ====================================== */}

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

      {/* ======================================
          NAVEGAÇÃO DAS SECÇÕES
      ====================================== */}

      <div className="health-admin-tabs">

        <button
          type="button"
          className={tabClass("directory")}
          onClick={() => navigateTo("directory")}
        >
          <Search size={16} />
          Encontrar profissionais
        </button>

        <button
          type="button"
          className={tabClass("appointments")}
          onClick={() => navigateTo("appointments")}
        >
          <ClipboardList size={16} />
          As minhas consultas
        </button>

        <button
          type="button"
          className={tabClass("laboratory")}
          onClick={() => navigateTo("laboratory")}
        >
          <FlaskConical size={16} />
          Laboratório
        </button>

        {canManageLaboratory && (
          <button
            type="button"
            className={tabClass("laboratory-admin")}
            onClick={() => navigateTo("laboratory-admin")}
          >
            <Settings size={16} />
            Gestão do Laboratório
          </button>
        )}

        {canUseTechnicianWorkspace && (
          <button
            type="button"
            className={tabClass("technician")}
            onClick={() => navigateTo("technician")}
          >
            <BriefcaseMedical size={16} />
            Minhas tarefas
          </button>
        )}

        {canValidateLaboratoryResults && (
          <button
            type="button"
            className={tabClass("results-validation")}
            onClick={() => navigateTo("results-validation")}
          >
            <FileCheck2 size={16} />
            Validar resultados
          </button>
        )}

        {isHealthProfessional && (
          <>
            <button
              type="button"
              className={tabClass("received")}
              onClick={() => navigateTo("received")}
            >
              <Stethoscope size={16} />
              Pedidos recebidos
            </button>

            <button
              type="button"
              className={tabClass("profile")}
              onClick={() => navigateTo("profile")}
            >
              <UserRound size={16} />
              Meu perfil profissional
            </button>

            <button
              type="button"
              className={tabClass("availability")}
              onClick={() => navigateTo("availability")}
            >
              <CalendarDays size={16} />
              Gestão da agenda
            </button>
          </>
        )}

        {canReviewPayments && (
          <button
            type="button"
            className={tabClass("payments")}
            onClick={() => navigateTo("payments")}
          >
            <CreditCard size={16} />
            Validar pagamentos
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            className={tabClass("access")}
            onClick={() => navigateTo("access")}
          >
            <ShieldCheck size={16} />
            Funções e permissões
          </button>
        )}

        {!isHealthProfessional && (
          <button
            type="button"
            className={tabClass("application")}
            onClick={() => navigateTo("application")}
          >
            <FileText size={16} />
            Candidatar-me
          </button>
        )}

      </div>

      {/* ======================================
          CONTEÚDOS DAS SECÇÕES
      ====================================== */}

      {activeTab === "directory" && (
        <HealthDirectory />
      )}

      {activeTab === "appointments" && (
        <HealthAppointments view="patient" />
      )}

      {activeTab === "laboratory" && (
        <HealthLaboratory />
      )}

      {activeTab === "laboratory-admin" &&
        canManageLaboratory && (
          <HealthLaboratoryAdmin />
        )}

      {activeTab === "technician" &&
        canUseTechnicianWorkspace && (
          <HealthTechnicianWorkspace />
        )}

      {activeTab === "results-validation" &&
        canValidateLaboratoryResults && (
          <HealthResultsValidator />
        )}

      {activeTab === "received" &&
        isHealthProfessional && (
          <HealthAppointments view="professional" />
        )}

      {activeTab === "profile" &&
        isHealthProfessional && (
          <HealthProfessionalProfile />
        )}

      {activeTab === "availability" &&
        isHealthProfessional && (
          <HealthAvailabilityManager />
        )}

      {activeTab === "payments" &&
        canReviewPayments && (
          <HealthPaymentReview user={user} />
        )}

      {activeTab === "access" &&
        isAdmin && (
          <HealthAccessManagement />
        )}

      {activeTab === "application" &&
        !isHealthProfessional && (
          <HealthProfessionals isSuperAdmin={false} />
        )}

    </div>
  );
}

export default HealthCenter;
