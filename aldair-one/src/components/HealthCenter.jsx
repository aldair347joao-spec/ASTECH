
import { useState } from "react";
import {
  Activity,
  Search,
  UserRound,
  FileText,
  CalendarDays,
  ClipboardList,
  Stethoscope
} from "lucide-react";

import HealthDirectory from "./HealthDirectory";
import HealthProfessionals from "./HealthProfessionals";
import HealthProfessionalProfile from "./HealthProfessionalProfile";
import HealthAvailabilityManager from "./HealthAvailabilityManager";
import HealthAppointments from "./HealthAppointments";

function HealthCenter({ user }) {
  const isHealthProfessional =
    user?.role === "health_professional";

  const [activeTab, setActiveTab] = useState("directory");

  const tabClass = (tab) =>
    `health-admin-tab ${activeTab === tab ? "active" : ""}`;

  return (
    <div className="health-container">
      <section className="health-heading">
        <div className="health-heading-icon">
          <Activity size={28} />
        </div>

        <div>
          <span>ALDAIR ONE · SAÚDE</span>
          <h2>Tele Saúde</h2>
          <p>
            Encontra profissionais de saúde, marca consultas
            e acompanha os teus atendimentos na plataforma.
          </p>
        </div>
      </section>

      <div className="health-admin-tabs">
        <button
          type="button"
          className={tabClass("directory")}
          onClick={() => setActiveTab("directory")}
        >
          <Search size={16} />
          Encontrar profissionais
        </button>

        <button
          type="button"
          className={tabClass("appointments")}
          onClick={() => setActiveTab("appointments")}
        >
          <ClipboardList size={16} />
          As minhas consultas
        </button>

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

      {activeTab === "directory" && (
        <HealthDirectory />
      )}

      {activeTab === "appointments" && (
        <HealthAppointments view="patient" />
      )}

      {activeTab === "received" && isHealthProfessional && (
        <HealthAppointments view="professional" />
      )}

      {activeTab === "profile" && isHealthProfessional && (
        <HealthProfessionalProfile />
      )}

      {activeTab === "availability" && isHealthProfessional && (
        <HealthAvailabilityManager />
      )}

      {activeTab === "application" && !isHealthProfessional && (
        <HealthProfessionals isSuperAdmin={false} />
      )}
    </div>
  );
}

export default HealthCenter;
