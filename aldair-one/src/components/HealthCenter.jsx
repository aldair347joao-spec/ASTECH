
import { useState } from "react";
import {
  Activity,
  Search,
  UserRound,
  FileText,
  CalendarDays
} from "lucide-react";

import HealthDirectory from "./HealthDirectory";
import HealthProfessionals from "./HealthProfessionals";
import HealthProfessionalProfile from "./HealthProfessionalProfile";
import HealthAvailabilityManager from "./HealthAvailabilityManager";

function HealthCenter({ user }) {
  const isHealthProfessional =
    user?.role === "health_professional";

  const [activeTab, setActiveTab] = useState("directory");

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
            Encontra profissionais de saúde e acede aos serviços
            de atendimento disponíveis na plataforma.
          </p>
        </div>
      </section>

      <div className="health-admin-tabs">
        <button
          type="button"
          className={`health-admin-tab ${
            activeTab === "directory" ? "active" : ""
          }`}
          onClick={() => setActiveTab("directory")}
        >
          <Search size={16} />
          Encontrar profissionais
        </button>

        {isHealthProfessional ? (
          <>
            <button
              type="button"
              className={`health-admin-tab ${
                activeTab === "profile" ? "active" : ""
              }`}
              onClick={() => setActiveTab("profile")}
            >
              <UserRound size={16} />
              Meu perfil profissional
            </button>

            <button
              type="button"
              className={`health-admin-tab ${
                activeTab === "availability" ? "active" : ""
              }`}
              onClick={() => setActiveTab("availability")}
            >
              <CalendarDays size={16} />
              Gestão da agenda
            </button>
          </>
        ) : (
          <button
            type="button"
            className={`health-admin-tab ${
              activeTab === "application" ? "active" : ""
            }`}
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
