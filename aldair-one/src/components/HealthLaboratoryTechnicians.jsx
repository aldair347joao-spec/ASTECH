
import { useCallback, useEffect, useState } from "react";
import {
  Search,
  UserPlus,
  RefreshCw,
  Users,
  CheckCircle2,
  FlaskConical
} from "lucide-react";

import { healthLaboratoryAPI } from "../services/api";
import "./HealthLaboratoryTechnicians.css";

function HealthLaboratoryTechnicians() {
  const [technicians, setTechnicians] = useState([]);
  const [candidates, setCandidates] = useState([]);

  const [search, setSearch] = useState("");
  const [candidateSearch, setCandidateSearch] = useState("");

  const [selectedUser, setSelectedUser] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [phone, setPhone] = useState("");
  const [areas, setAreas] = useState("");

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadTechnicians = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await healthLaboratoryAPI.getTechnicians();
      setTechnicians(result.technicians || []);
    } catch (err) {
      setError(err.message || "Não foi possível carregar os técnicos.");
    } finally {
      setLoading(false);
    }
  }, []);

  const searchCandidates = useCallback(async (term = "") => {
    setSearching(true);
    setError("");

    try {
      const result =
        await healthLaboratoryAPI.getTechnicianCandidates({
          search: term
        });

      setCandidates(result.users || []);
    } catch (err) {
      setError(err.message || "Não foi possível pesquisar utilizadores.");
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    loadTechnicians();
    searchCandidates("");
  }, [loadTechnicians, searchCandidates]);

  const handleSearch = event => {
    event.preventDefault();
    searchCandidates(candidateSearch.trim());
  };

  const handleRegister = async event => {
    event.preventDefault();

    if (!selectedUser) {
      setError("Seleciona uma conta de utilizador.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await healthLaboratoryAPI.registerTechnician({
        userId: selectedUser,
        employeeCode: employeeCode.trim(),
        phone: phone.trim(),
        serviceAreas: areas
          .split(",")
          .map(area => area.trim())
          .filter(Boolean)
      });

      setSuccess("Técnico registado com sucesso.");

      setSelectedUser("");
      setEmployeeCode("");
      setPhone("");
      setAreas("");
      setCandidateSearch("");

      await Promise.all([
        loadTechnicians(),
        searchCandidates("")
      ]);
    } catch (err) {
      setError(err.message || "Não foi possível registar o técnico.");
    } finally {
      setSaving(false);
    }
  };

  const filteredTechnicians = technicians.filter(technician => {
    const term = search.trim().toLowerCase();

    if (!term) return true;

    return [
      technician.user?.name,
      technician.user?.email,
      technician.employeeCode,
      technician.phone
    ].some(value => String(value || "").toLowerCase().includes(term));
  });

  return (
    <div className="lab-tech-page">
      <header className="lab-tech-heading">
        <div className="lab-tech-heading-icon">
          <FlaskConical size={25} />
        </div>

        <div>
          <span>ALDAIR ONE · EQUIPA LABORATORIAL</span>
          <h3>Gestão de técnicos</h3>
          <p>
            Regista técnicos através das contas existentes na plataforma
            e organiza as respetivas áreas de serviço.
          </p>
        </div>
      </header>

      {error && (
        <div className="lab-tech-alert error">{error}</div>
      )}

      {success && (
        <div className="lab-tech-alert success">
          <CheckCircle2 size={17} />
          {success}
        </div>
      )}

      <section className="lab-tech-card">
        <div className="lab-tech-section-title">
          <UserPlus size={20} />
          <div>
            <h4>Registar novo técnico</h4>
            <p>
              Seleciona uma conta ativa que ainda não esteja registada.
            </p>
          </div>
        </div>

        <form onSubmit={handleRegister}>
          <div className="lab-tech-search-row">
            <input
              value={candidateSearch}
              onChange={event => setCandidateSearch(event.target.value)}
              placeholder="Pesquisar por nome ou e-mail..."
            />

            <button
              type="button"
              onClick={handleSearch}
              disabled={searching}
            >
              <Search size={17} />
              Pesquisar
            </button>
          </div>

          <label className="lab-tech-field">
            Conta do utilizador
            <select
              value={selectedUser}
              onChange={event => setSelectedUser(event.target.value)}
              required
            >
              <option value="">Selecionar utilizador</option>

              {candidates.map(user => (
                <option key={user._id} value={user._id}>
                  {user.name} · {user.email}
                </option>
              ))}
            </select>
          </label>

          {candidates.length === 0 && !searching && (
            <p className="lab-tech-hint">
              Não foram encontradas contas disponíveis.
            </p>
          )}

          <div className="lab-tech-form-grid">
            <label className="lab-tech-field">
              Código interno
              <input
                value={employeeCode}
                onChange={event => setEmployeeCode(event.target.value)}
                placeholder="Ex.: LAB-001"
                maxLength={40}
              />
            </label>

            <label className="lab-tech-field">
              Telefone
              <input
                value={phone}
                onChange={event => setPhone(event.target.value)}
                placeholder="Contacto do técnico"
                maxLength={30}
              />
            </label>
          </div>

          <label className="lab-tech-field">
            Áreas de serviço
            <input
              value={areas}
              onChange={event => setAreas(event.target.value)}
              placeholder="Ex.: Luanda, Cazenga, Viana"
            />
            <small>
              Separa as áreas por vírgulas.
            </small>
          </label>

          <button
            type="submit"
            className="lab-tech-primary"
            disabled={saving || !selectedUser}
          >
            <UserPlus size={17} />
            {saving ? "A registar..." : "Registar técnico"}
          </button>
        </form>
      </section>

      <section className="lab-tech-card">
        <div className="lab-tech-list-heading">
          <div className="lab-tech-section-title">
            <Users size={20} />
            <div>
              <h4>Técnicos registados</h4>
              <p>{technicians.length} técnico(s) ativo(s)</p>
            </div>
          </div>

          <button
            type="button"
            className="lab-tech-refresh"
            onClick={loadTechnicians}
            disabled={loading}
            title="Atualizar"
          >
            <RefreshCw size={18} />
          </button>
        </div>

        <label className="lab-tech-filter">
          <Search size={17} />
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Pesquisar técnico..."
          />
        </label>

        {loading ? (
          <div className="lab-tech-empty">A carregar técnicos...</div>
        ) : filteredTechnicians.length === 0 ? (
          <div className="lab-tech-empty">
            Ainda não existem técnicos para apresentar.
          </div>
        ) : (
          <div className="lab-tech-list">
            {filteredTechnicians.map(technician => (
              <article key={technician._id}>
                <div className="lab-tech-avatar">
                  <Users size={21} />
                </div>

                <div className="lab-tech-person">
                  <strong>
                    {technician.user?.name || "Técnico"}
                  </strong>

                  <span>
                    {technician.user?.email || "Sem e-mail"}
                  </span>

                  <small>
                    Código: {technician.employeeCode || "Não definido"}
                  </small>

                  <small>
                    Telefone: {technician.phone || "Não definido"}
                  </small>

                  {technician.serviceAreas?.length > 0 && (
                    <small>
                      Áreas: {technician.serviceAreas.join(", ")}
                    </small>
                  )}
                </div>

                <span className="lab-tech-active">
                  Ativo
                </span>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default HealthLaboratoryTechnicians;
