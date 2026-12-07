
import { useEffect, useMemo, useState } from "react";

import {
  Building2,
  MapPin,
  RefreshCw,
  Package,
  ShieldCheck,
  AlertCircle,
  Plus,
  X
} from "lucide-react";

import { companiesAPI } from "../services/api";
import InventoryMovementsPanel from "./InventoryMovementsPanel";
import CompanyLocationsPanel from "./CompanyLocationsPanel";

const INITIAL_FORM = {
  name: "",
  legalName: "",
  industry: "",
  description: "",
  email: "",
  phone: "",
  taxNumber: "",
  website: "",
  location: {
    name: "Sede",
    address: "",
    city: "",
    province: "",
    phone: "",
    email: ""
  }
};

function CompanyManagementPanel() {
  const [companies, setCompanies] = useState([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [selectedLocationId, setSelectedLocationId] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creatingCompany, setCreatingCompany] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");

  const [companyForm, setCompanyForm] = useState(INITIAL_FORM);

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

  function updateCompanyField(field, value) {
    setCompanyForm(current => ({
      ...current,
      [field]: value
    }));
  }

  function updateLocationField(field, value) {
    setCompanyForm(current => ({
      ...current,
      location: {
        ...current.location,
        [field]: value
      }
    }));
  }

  function openCreateForm() {
    setCreateError("");
    setCreateSuccess("");
    setCompanyForm(INITIAL_FORM);
    setShowCreateForm(true);
  }

  async function handleCreateCompany(event) {
    event.preventDefault();

    setCreateError("");
    setCreateSuccess("");

    if (
      !companyForm.name.trim() ||
      !companyForm.industry.trim() ||
      !companyForm.email.trim() ||
      !companyForm.phone.trim() ||
      !companyForm.location.address.trim() ||
      !companyForm.location.city.trim()
    ) {
      setCreateError(
        "Preenche todos os campos obrigatórios."
      );
      return;
    }

    setCreatingCompany(true);

    try {
      const response = await companiesAPI.createCompany(
        companyForm
      );

      if (!response.success || !response.company?.id) {
        throw new Error(
          response.message || "Não foi possível criar a empresa."
        );
      }

      const newCompanyId = response.company.id;

      const updatedResponse = await companiesAPI.getCompanies();
      const updatedCompanies = updatedResponse.companies || [];

      setCompanies(updatedCompanies);
      setSelectedCompanyId(newCompanyId);
      setSelectedLocationId("");

      setCompanyForm(INITIAL_FORM);
      setShowCreateForm(false);

      setCreateSuccess(
        "Empresa e filial principal criadas com sucesso!"
      );
    } catch (requestError) {
      setCreateError(
        requestError.message || "Erro ao criar empresa."
      );
    } finally {
      setCreatingCompany(false);
    }
  }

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

        .company-management-header-actions {
          display: flex;
          gap: 9px;
          flex-wrap: wrap;
        }

        .company-management-refresh,
        .company-management-create {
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

        .company-management-create {
          border-color: #1688e8;
          background: #1688e8;
          color: white;
        }

        .company-management-refresh:disabled,
        .company-management-create:disabled {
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

        .company-management-field select,
        .company-create-form input,
        .company-create-form textarea {
          width: 100%;
          min-height: 45px;
          padding: 10px 13px;
          border: 1px solid #344760;
          border-radius: 9px;
          outline: none;
          background: #071527;
          color: #edf4ff;
          font: inherit;
          font-size: 13px;
        }

        .company-create-form textarea {
          min-height: 85px;
          resize: vertical;
        }

        .company-management-field select:focus,
        .company-create-form input:focus,
        .company-create-form textarea:focus {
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

        .company-management-error,
        .company-create-error {
          padding: 14px;
          margin: 15px 0;
          border: 1px solid rgba(255, 100, 100, .25);
          border-radius: 10px;
          background: rgba(255, 80, 80, .08);
          color: #ffaaaa;
          font-size: 13px;
        }

        .company-create-success {
          padding: 13px;
          margin: 15px 0;
          border: 1px solid rgba(80, 210, 150, .2);
          border-radius: 10px;
          background: rgba(60, 190, 130, .1);
          color: #7fd8ae;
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

        .company-create-form {
          display: flex;
          flex-direction: column;
          gap: 15px;
          margin-top: 18px;
        }

        .company-create-form h4 {
          margin: 12px 0 0;
          color: #39baff;
          font-size: 14px;
        }

        .company-create-form .required-label::after {
          content: " *";
          color: #ff8585;
        }

        .company-create-actions {
          display: flex;
          gap: 10px;
          margin-top: 5px;
        }

        .company-create-actions button {
          flex: 1;
          min-height: 44px;
          border-radius: 9px;
          font-weight: 650;
          cursor: pointer;
        }

        .company-create-cancel {
          border: 1px solid #344760;
          background: #102139;
          color: #dceaff;
        }

        .company-create-submit {
          border: 0;
          background: #1688e8;
          color: white;
        }

        .company-create-actions button:disabled {
          opacity: .55;
          cursor: not-allowed;
        }

        @media (max-width: 600px) {
          .company-management-header {
            flex-direction: column;
          }

          .company-management-header-actions {
            width: 100%;
          }

          .company-management-header-actions button {
            flex: 1;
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

        <div className="company-management-header-actions">
          <button
            type="button"
            className="company-management-refresh"
            onClick={loadCompanies}
            disabled={loading || creatingCompany}
          >
            <RefreshCw size={16} />
            Atualizar
          </button>

          <button
            type="button"
            className="company-management-create"
            onClick={() => {
              if (showCreateForm) {
                setShowCreateForm(false);
                setCreateError("");
              } else {
                openCreateForm();
              }
            }}
            disabled={creatingCompany}
          >
            {showCreateForm ? (
              <>
                <X size={16} />
                Fechar
              </>
            ) : (
              <>
                <Plus size={16} />
                Nova empresa
              </>
            )}
          </button>
        </div>
      </header>

      {error && (
        <div className="company-management-error" role="alert">
          {error}
        </div>
      )}

      {createSuccess && (
        <div className="company-create-success" role="status">
          {createSuccess}
        </div>
      )}

      {showCreateForm && (
        <section className="company-management-card">
          <h3>
            <Building2 size={19} />
            Registar nova empresa
          </h3>

          <p style={{
            color: "#91a5c1",
            fontSize: "12px",
            lineHeight: 1.6,
            marginTop: -5
          }}>
            Preenche os dados da empresa e da sua primeira filial.
            A conta autenticada ficará definida como proprietária.
          </p>

          <form
            className="company-create-form"
            onSubmit={handleCreateCompany}
          >
            <h4>Dados da empresa</h4>

            <div className="company-management-field">
              <label className="required-label">
                Nome da empresa
              </label>
              <input
                required
                maxLength={120}
                value={companyForm.name}
                onChange={event =>
                  updateCompanyField("name", event.target.value)
                }
                placeholder="Ex.: Minha Empresa"
              />
            </div>

            <div className="company-management-field">
              <label>Nome legal</label>
              <input
                maxLength={160}
                value={companyForm.legalName}
                onChange={event =>
                  updateCompanyField("legalName", event.target.value)
                }
                placeholder="Nome registado oficialmente"
              />
            </div>

            <div className="company-management-field">
              <label className="required-label">
                Atividade da empresa
              </label>
              <input
                required
                maxLength={100}
                value={companyForm.industry}
                onChange={event =>
                  updateCompanyField("industry", event.target.value)
                }
                placeholder="Ex.: Comércio, tecnologia, serviços"
              />
            </div>

            <div className="company-management-field">
              <label>Descrição</label>
              <textarea
                maxLength={1500}
                value={companyForm.description}
                onChange={event =>
                  updateCompanyField("description", event.target.value)
                }
                placeholder="Descreve brevemente a atividade da empresa"
              />
            </div>

            <div className="company-management-field">
              <label className="required-label">
                Email da empresa
              </label>
              <input
                required
                type="email"
                maxLength={150}
                value={companyForm.email}
                onChange={event =>
                  updateCompanyField("email", event.target.value)
                }
                placeholder="empresa@email.com"
              />
            </div>

            <div className="company-management-field">
              <label className="required-label">
                Telefone
              </label>
              <input
                required
                maxLength={30}
                value={companyForm.phone}
                onChange={event =>
                  updateCompanyField("phone", event.target.value)
                }
                placeholder="Telefone de contacto"
              />
            </div>

            <div className="company-management-field">
              <label>NIF</label>
              <input
                maxLength={50}
                value={companyForm.taxNumber}
                onChange={event =>
                  updateCompanyField("taxNumber", event.target.value)
                }
                placeholder="Número de identificação fiscal"
              />
            </div>

            <div className="company-management-field">
              <label>Website</label>
              <input
                type="url"
                maxLength={200}
                value={companyForm.website}
                onChange={event =>
                  updateCompanyField("website", event.target.value)
                }
                placeholder="https://..."
              />
            </div>

            <h4>Primeira filial — Sede</h4>

            <div className="company-management-field">
              <label>Nome da filial</label>
              <input
                maxLength={120}
                value={companyForm.location.name}
                onChange={event =>
                  updateLocationField("name", event.target.value)
                }
                placeholder="Sede"
              />
            </div>

            <div className="company-management-field">
              <label className="required-label">
                Morada
              </label>
              <input
                required
                maxLength={300}
                value={companyForm.location.address}
                onChange={event =>
                  updateLocationField("address", event.target.value)
                }
                placeholder="Rua, número, bairro..."
              />
            </div>

            <div className="company-management-field">
              <label className="required-label">
                Cidade
              </label>
              <input
                required
                maxLength={100}
                value={companyForm.location.city}
                onChange={event =>
                  updateLocationField("city", event.target.value)
                }
                placeholder="Ex.: Luanda"
              />
            </div>

            <div className="company-management-field">
              <label>Província</label>
              <input
                maxLength={100}
                value={companyForm.location.province}
                onChange={event =>
                  updateLocationField("province", event.target.value)
                }
                placeholder="Ex.: Luanda"
              />
            </div>

            {createError && (
              <div className="company-create-error" role="alert">
                {createError}
              </div>
            )}

            <div className="company-create-actions">
              <button
                type="button"
                className="company-create-cancel"
                disabled={creatingCompany}
                onClick={() => {
                  setShowCreateForm(false);
                  setCreateError("");
                }}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="company-create-submit"
                disabled={creatingCompany}
              >
                {creatingCompany
                  ? "A criar empresa..."
                  : "Criar empresa"}
              </button>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <div className="company-management-empty">
          <RefreshCw size={27} />
          <strong>A carregar empresas...</strong>
          <p>
            A consultar as empresas associadas à tua conta.
          </p>
        </div>
      ) : companies.length === 0 ? (
        <div className="company-management-empty">
          <Building2 size={32} />
          <strong>Ainda não tens empresas disponíveis</strong>
          <p>
            Cria a tua primeira empresa utilizando o botão
            «Nova empresa».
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
              {/* GESTÃO DE FILIAIS */}
              <CompanyLocationsPanel
                companyId={selectedCompany.id}
                locations={
                  isOwner
                    ? locations
                    : accessibleLocations
                }
                canManage={isOwner}
                onChanged={loadCompanies}
              />

              {/* SELEÇÃO DA FILIAL DE TRABALHO */}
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

              {/* INVENTÁRIO */}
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
