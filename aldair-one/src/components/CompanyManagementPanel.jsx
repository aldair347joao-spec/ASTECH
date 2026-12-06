
import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  MapPin,
  RefreshCw,
  Package,
  ShieldCheck,
  AlertCircle
} from "lucide-react";

import { companiesAPI } from "../services/api";
import InventoryMovementsPanel from "./InventoryMovementsPanel";

function CompanyManagementPanel() {
  const [companies, setCompanies] = useState([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [selectedLocationId, setSelectedLocationId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const selectedCompany = useMemo(
    () =>
      companies.find(
        company => company.id === selectedCompanyId
      ) || null,
    [companies, selectedCompanyId]
  );

  const locations = useMemo(
    () => selectedCompany?.locations || [],
    [selectedCompany]
  );

  const membership = selectedCompany?.membership || {};
  const isOwner = selectedCompany?.isOwner === true;

  const canAccessInventory = useMemo(() => {
    if (!selectedCompany) return false;

    if (selectedCompany.enabledModules?.inventory !== true) {
      return false;
    }

    if (isOwner) return true;

    return (
      membership.modules?.includes("inventory") &&
      membership.permissions?.includes("inventory.view")
    );
  }, [selectedCompany, isOwner, membership]);

  const assignedLocationIds = useMemo(
    () => (membership.locationIds || []).map(String),
    [membership]
  );

  const accessibleLocations = useMemo(() => {
    if (!selectedCompany) return [];

    if (isOwner) return locations;

    return locations.filter(location =>
      assignedLocationIds.includes(String(location._id))
    );
  }, [
    selectedCompany,
    locations,
    isOwner,
    assignedLocationIds
  ]);

  async function loadCompanies() {
    setLoading(true);
    setError("");

    try {
      const response = await companiesAPI.getCompanies();
      const receivedCompanies = response.companies || [];

      setCompanies(receivedCompanies);

      setSelectedCompanyId(currentId => {
        const stillAvailable = receivedCompanies.some(
          company => company.id === currentId
        );

        return stillAvailable
          ? currentId
          : receivedCompanies[0]?.id || "";
      });
    } catch (requestError) {
      setError(
        requestError.message ||
        "Não foi possível carregar a Gestão Empresarial."
      );

      setCompanies([]);
      setSelectedCompanyId("");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCompanies();
  }, []);

  useEffect(() => {
    setSelectedLocationId("");
  }, [selectedCompanyId]);

  const selectedLocation = accessibleLocations.find(
    location => String(location._id) === selectedLocationId
  );

  // O proprietário pode consultar todas as filiais
  // ou escolher uma filial específica.
  // O colaborador só pode consultar a filial selecionada.
  const inventoryLocations = isOwner
    ? selectedLocation
      ? [selectedLocation]
      : accessibleLocations
    : selectedLocation
      ? [selectedLocation]
      : [];

  const allowAllLocations = isOwner && !selectedLocation;

  const showInventoryPanel =
    canAccessInventory &&
    selectedCompany &&
    (
      isOwner
        ? accessibleLocations.length > 0
        : Boolean(selectedLocation)
    );

  return (
    <section className="company-management">
      <style>{`
        .company-management {
          width: 100%;
          color: #edf4ff;
        }

        .company-management * {
          box-sizing: border-box;
        }

        .company-management-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 24px;
        }

        .company-management-heading {
          display: flex;
          align-items: center;
          gap: 13px;
        }

        .company-management-heading-icon {
          width: 48px;
          height: 48px;
          min-width: 48px;
          display: grid;
          place-items: center;
          border: 1px solid rgba(57, 186, 255, .2);
          border-radius: 14px;
          background: rgba(24, 150, 255, .12);
          color: #39baff;
        }

        .company-management-heading h2 {
          margin: 0;
          color: #fff;
          font-size: 23px;
        }

        .company-management-heading p {
          margin: 6px 0 0;
          color: #91a5c1;
          font-size: 13px;
          line-height: 1.6;
        }

        .company-management-refresh {
          min-height: 40px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 9px 13px;
          border: 1px solid #344760;
          border-radius: 9px;
          background: #102139;
          color: #dceaff;
          font: inherit;
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
        }

        .company-management-refresh:disabled {
          opacity: .5;
          cursor: not-allowed;
        }

        .company-management-card {
          padding: 21px;
          margin-bottom: 20px;
          border: 1px solid rgba(130, 170, 220, .14);
          border-radius: 15px;
          background: #0c1a2d;
        }

        .company-management-card h3 {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 0 0 15px;
          color: #edf4ff;
          font-size: 15px;
        }

        .company-management-card h3 svg {
          color: #39baff;
        }

        .company-management-field {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .company-management-field label {
          color: #91a5c1;
          font-size: 12px;
          font-weight: 650;
        }

        .company-management-field select {
          width: 100%;
          min-height: 46px;
          padding: 10px 13px;
          border: 1px solid #344760;
          border-radius: 9px;
          outline: none;
          background: #071527;
          color: #edf4ff;
          font: inherit;
          font-size: 13px;
        }

        .company-management-field select:focus {
          border-color: #39baff;
        }

        .company-management-company-info {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
          margin-top: 17px;
        }

        .company-management-info-item {
          min-width: 0;
          padding: 13px;
          border: 1px solid rgba(130, 170, 220, .12);
          border-radius: 10px;
          background: #102139;
        }

        .company-management-info-item small {
          display: block;
          margin-bottom: 6px;
          color: #8198b7;
          font-size: 11px;
        }

        .company-management-info-item strong {
          display: block;
          overflow-wrap: anywhere;
          color: #e8f2ff;
          font-size: 13px;
        }

        .company-management-status {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 15px;
          color: #7fd8ae;
          font-size: 12px;
        }

        .company-management-status.collaborator {
          color: #9ec7ff;
        }

        .company-management-alert {
          display: flex;
          align-items: flex-start;
          gap: 11px;
          padding: 15px;
          margin: 17px 0;
          border: 1px solid rgba(255, 180, 80, .2);
          border-radius: 11px;
          background: rgba(255, 180, 80, .07);
          color: #f3c78d;
          font-size: 13px;
          line-height: 1.6;
        }

        .company-management-error {
          padding: 14px;
          margin: 15px 0;
          border: 1px solid rgba(255, 100, 100, .25);
          border-radius: 10px;
          background: rgba(255, 80, 80, .08);
          color: #ffaaaa;
          font-size: 13px;
        }

        .company-management-empty {
          padding: 35px 20px;
          border: 1px dashed rgba(130, 170, 220, .2);
          border-radius: 13px;
          color: #91a5c1;
          text-align: center;
        }

        .company-management-empty svg {
          margin-bottom: 12px;
          color: #39baff;
        }

        .company-management-empty strong {
          display: block;
          margin-bottom: 8px;
          color: #edf4ff;
          font-size: 15px;
        }

        .company-management-empty p {
          margin: 0;
          font-size: 12px;
          line-height: 1.7;
        }

        .company-management-section-title {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 25px 0 15px;
          color: #edf4ff;
          font-size: 17px;
        }

        .company-management-section-title svg {
          color: #39baff;
        }

        @media (max-width: 600px) {
          .company-management-header {
            flex-direction: column;
          }

          .company-management-refresh {
            width: 100%;
          }

          .company-management-company-info {
            grid-template-columns: 1fr;
          }

          .company-management-card {
            padding: 16px;
          }

          .company-management-heading h2 {
            font-size: 20px;
          }
        }
      `}</style>

      <header className="company-management-header">
        <div className="company-management-heading">
          <div className="company-management-heading-icon">
            <Building2 size={25} />
          </div>

          <div>
            <h2>Gestão Empresarial</h2>
            <p>
              Gere empresas, filiais e operações num único espaço.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="company-management-refresh"
          onClick={loadCompanies}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Atualizar empresas
        </button>
      </header>

      {error && (
        <div className="company-management-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="company-management-empty">
          <RefreshCw size={27} />
          <strong>A carregar empresas...</strong>
          <p>A consultar as empresas associadas à tua conta.</p>
        </div>
      ) : companies.length === 0 ? (
        <div className="company-management-empty">
          <Building2 size={32} />
          <strong>Ainda não tens empresas disponíveis</strong>
          <p>
            Quando uma empresa for criada ou te associarem como
            colaborador, ela aparecerá nesta área.
          </p>
        </div>
      ) : (
        <>
          <section className="company-management-card">
            <h3>
              <Building2 size={19} />
              Empresa selecionada
            </h3>

            <div className="company-management-field">
              <label htmlFor="company-selector">
                Escolher empresa
              </label>

              <select
                id="company-selector"
                value={selectedCompanyId}
                onChange={event =>
                  setSelectedCompanyId(event.target.value)
                }
              >
                {companies.map(company => (
                  <option key={company.id} value={company.id}>
                    {company.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedCompany && (
              <>
                <div className="company-management-company-info">
                  <div className="company-management-info-item">
                    <small>Nome da empresa</small>
                    <strong>{selectedCompany.name}</strong>
                  </div>

                  <div className="company-management-info-item">
                    <small>Atividade</small>
                    <strong>
                      {selectedCompany.industry || "Não indicada"}
                    </strong>
                  </div>

                  <div className="company-management-info-item">
                    <small>Email</small>
                    <strong>
                      {selectedCompany.email || "Não indicado"}
                    </strong>
                  </div>

                  <div className="company-management-info-item">
                    <small>Contacto</small>
                    <strong>
                      {selectedCompany.phone || "Não indicado"}
                    </strong>
                  </div>
                </div>

                <div
                  className={
                    isOwner
                      ? "company-management-status"
                      : "company-management-status collaborator"
                  }
                >
                  <ShieldCheck size={16} />

                  {isOwner
                    ? "Acesso de proprietário"
                    : `Colaborador · ${membership.role || "staff"}`}
                </div>
              </>
            )}
          </section>

          {selectedCompany && (
            <>
              <section className="company-management-card">
                <h3>
                  <MapPin size={19} />
                  Filial de trabalho
                </h3>

                {accessibleLocations.length === 0 ? (
                  <div className="company-management-alert">
                    <AlertCircle size={19} />

                    <span>
                      Não existem filiais disponíveis para esta conta.
                      {isOwner
                        ? " Adiciona uma filial à empresa para começares a gerir as operações."
                        : " Solicita ao administrador da empresa que atribua uma filial à tua conta."}
                    </span>
                  </div>
                ) : (
                  <div className="company-management-field">
                    <label htmlFor="company-location-selector">
                      Selecionar filial
                    </label>

                    <select
                      id="company-location-selector"
                      value={selectedLocationId}
                      onChange={event =>
                        setSelectedLocationId(event.target.value)
                      }
                    >
                      {isOwner && (
                        <option value="">
                          Todas as filiais
                        </option>
                      )}

                      {!isOwner && (
                        <option value="">
                          Seleciona a tua filial
                        </option>
                      )}

                      {accessibleLocations.map(location => (
                        <option
                          key={location._id}
                          value={String(location._id)}
                        >
                          {location.name}
                          {location.isMain ? " · Principal" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedLocation && (
                  <div className="company-management-company-info">
                    <div className="company-management-info-item">
                      <small>Morada</small>
                      <strong>
                        {selectedLocation.address || "Não indicada"}
                      </strong>
                    </div>

                    <div className="company-management-info-item">
                      <small>Localidade</small>
                      <strong>
                        {[
                          selectedLocation.city,
                          selectedLocation.province
                        ]
                          .filter(Boolean)
                          .join(", ") || "Não indicada"}
                      </strong>
                    </div>
                  </div>
                )}
              </section>

              <h3 className="company-management-section-title">
                <Package size={20} />
                Inventário e movimentos
              </h3>

              {!canAccessInventory ? (
                <div className="company-management-alert">
                  <ShieldCheck size={19} />

                  <span>
                    O módulo de inventário não está ativado para esta
                    empresa ou a tua conta não tem permissão para o
                    consultar.
                  </span>
                </div>
              ) : accessibleLocations.length === 0 ? (
                <div className="company-management-empty">
                  <MapPin size={28} />
                  <strong>Filial necessária</strong>
                  <p>
                    É necessário ter acesso a pelo menos uma filial
                    para consultar o inventário.
                  </p>
                </div>
              ) : !isOwner && !selectedLocation ? (
                <div className="company-management-alert">
                  <AlertCircle size={19} />

                  <span>
                    Seleciona a filial atribuída à tua conta para
                    consultar os movimentos. Os colaboradores não
                    podem consultar o histórico global da empresa.
                  </span>
                </div>
              ) : showInventoryPanel ? (
                <InventoryMovementsPanel
                  key={`${selectedCompany.id}-${selectedLocationId || "all"}`}
                  companyId={selectedCompany.id}
                  locations={inventoryLocations}
                  products={[]}
                  users={[]}
                  allowAllLocations={allowAllLocations}
                  defaultLocationId={selectedLocationId}
                />
              ) : null}
            </>
          )}
        </>
      )}
    </section>
  );
}

export default CompanyManagementPanel;
