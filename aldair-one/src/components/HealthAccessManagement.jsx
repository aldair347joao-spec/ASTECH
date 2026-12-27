
import { useCallback, useEffect, useState } from "react";

import {
  ShieldCheck,
  Search,
  RefreshCw,
  UserRound,
  Save,
  CheckCircle2,
  AlertCircle,
  LockKeyhole,
  Users,
  ChevronRight,
  Stethoscope,
  FlaskConical,
  CreditCard,
  ClipboardCheck
} from "lucide-react";

import { healthAccessAPI } from "../services/api";

import "./HealthAccessManagement.css";

const ROLE_ICONS = {
  health_professional: Stethoscope,
  laboratory_technician: FlaskConical,
  laboratory_manager: Users,
  laboratory_results_validator: ClipboardCheck,
  health_payment_manager: CreditCard
};

function HealthAccessManagement() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);

  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedRoles, setSelectedRoles] = useState([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [rolesResponse, usersResponse] = await Promise.all([
        healthAccessAPI.getRoles(),
        healthAccessAPI.getUsers()
      ]);

      setRoles(rolesResponse.roles || []);
      setUsers(usersResponse.users || []);

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível carregar a gestão de permissões."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  async function searchUsers(event) {
    event?.preventDefault();

    setLoading(true);
    setError("");

    try {
      const response = await healthAccessAPI.getUsers({
        search: search.trim()
      });

      setUsers(response.users || []);

      if (
        selectedUser &&
        !response.users?.some(
          user => user.id === selectedUser.id
        )
      ) {
        setSelectedUser(null);
        setSelectedRoles([]);
      }

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível pesquisar os utilizadores."
      );
    } finally {
      setLoading(false);
    }
  }

  async function selectUser(user) {
    setSelectedUser(user);
    setSelectedRoles(user.healthRoles || []);
    setError("");
    setSuccess("");

    try {
      const response = await healthAccessAPI.getUser(user.id);

      setSelectedUser(response.user);
      setSelectedRoles(response.user.healthRoles || []);

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível consultar as funções deste utilizador."
      );
    }
  }

  function toggleRole(roleKey) {
    setSelectedRoles(current => {
      if (current.includes(roleKey)) {
        return current.filter(role => role !== roleKey);
      }

      return [...current, roleKey];
    });

    setSuccess("");
    setError("");
  }

  async function saveRoles() {
    if (!selectedUser) {
      setError("Selecciona primeiro um utilizador.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await healthAccessAPI.updateUserRoles(
        selectedUser.id,
        selectedRoles
      );

      const updatedUser = response.user;

      setSelectedUser(updatedUser);
      setSelectedRoles(updatedUser.healthRoles || []);

      setUsers(current =>
        current.map(user =>
          user.id === updatedUser.id
            ? updatedUser
            : user
        )
      );

      setSuccess(
        response.message ||
        "Funções e permissões actualizadas com sucesso."
      );

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível guardar as permissões."
      );
    } finally {
      setSaving(false);
    }
  }

  const totalPermissions = [
    ...new Set(
      roles
        .filter(role => selectedRoles.includes(role.key))
        .flatMap(role => role.permissions || [])
    )
  ];

  if (loading && roles.length === 0) {
    return (
      <div className="ham-loading">
        <RefreshCw className="ham-spin" size={26} />
        <span>A carregar gestão de acessos...</span>
      </div>
    );
  }

  return (
    <div className="ham-container">

      <header className="ham-heading">
        <div className="ham-heading-icon">
          <ShieldCheck size={27} />
        </div>

        <div>
          <span>ALDAIR ONE · ADMINISTRAÇÃO</span>
          <h2>Funções e permissões</h2>

          <p>
            Gere os acessos dos profissionais e das equipas
            que trabalham na Tele Saúde.
          </p>
        </div>
      </header>

      <div className="ham-security-notice">
        <LockKeyhole size={19} />

        <div>
          <strong>Gestão centralizada de acessos</strong>

          <p>
            As permissões são atribuídas automaticamente
            conforme as funções seleccionadas. Apenas a
            administração pode efectuar estas alterações.
          </p>
        </div>
      </div>

      {error && (
        <div className="ham-alert error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="ham-alert success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      <div className="ham-layout">

        {/* LISTA DE UTILIZADORES */}

        <section className="ham-users-panel">

          <div className="ham-section-heading">
            <div>
              <h3>Utilizadores</h3>
              <p>
                Selecciona uma conta para gerir os seus acessos.
              </p>
            </div>

            <span className="ham-count">
              {users.length}
            </span>
          </div>

          <form
            className="ham-search"
            onSubmit={searchUsers}
          >
            <Search size={18} />

            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Pesquisar por nome ou e-mail..."
            />

            <button
              type="submit"
              disabled={loading}
              aria-label="Pesquisar utilizadores"
            >
              <Search size={17} />
            </button>
          </form>

          <div className="ham-users-list">

            {loading ? (
              <div className="ham-list-empty">
                <RefreshCw className="ham-spin" size={22} />
                A pesquisar utilizadores...
              </div>
            ) : users.length === 0 ? (
              <div className="ham-list-empty">
                <Users size={25} />
                <span>Nenhum utilizador encontrado.</span>
              </div>
            ) : (
              users.map(user => {
                const active =
                  selectedUser?.id === user.id;

                return (
                  <button
                    type="button"
                    key={user.id}
                    className={`ham-user-item ${active ? "active" : ""}`}
                    onClick={() => selectUser(user)}
                  >
                    <div className="ham-user-avatar">
                      <UserRound size={21} />
                    </div>

                    <div className="ham-user-info">
                      <strong>{user.name || "Sem nome"}</strong>

                      <span>{user.email}</span>

                      <small>
                        {(user.healthRoles || []).length === 0
                          ? "Sem funções atribuídas"
                          : `${user.healthRoles.length} função(ões) atribuída(s)`
                        }
                      </small>
                    </div>

                    <ChevronRight size={18} />
                  </button>
                );
              })
            )}

          </div>

          <button
            type="button"
            className="ham-refresh-button"
            onClick={loadInitialData}
            disabled={loading}
          >
            <RefreshCw
              size={16}
              className={loading ? "ham-spin" : ""}
            />
            Actualizar utilizadores
          </button>

        </section>

        {/* GESTÃO DAS FUNÇÕES */}

        <section className="ham-editor-panel">

          {!selectedUser ? (
            <div className="ham-selection-empty">
              <div>
                <UserRound size={34} />
              </div>

              <h3>Selecciona um utilizador</h3>

              <p>
                Escolhe uma conta na lista para consultar
                e atribuir funções da Tele Saúde.
              </p>
            </div>
          ) : (
            <>
              <div className="ham-selected-user">
                <div className="ham-user-avatar large">
                  <UserRound size={25} />
                </div>

                <div>
                  <span>UTILIZADOR SELECCIONADO</span>

                  <h3>
                    {selectedUser.name || "Sem nome"}
                  </h3>

                  <p>{selectedUser.email}</p>
                </div>
              </div>

              <div className="ham-divider" />

              <div className="ham-section-heading">
                <div>
                  <h3>Funções disponíveis</h3>

                  <p>
                    Selecciona uma ou várias funções para esta conta.
                  </p>
                </div>
              </div>

              <div className="ham-roles-list">

                {roles.map(role => {
                  const Icon =
                    ROLE_ICONS[role.key] || ShieldCheck;

                  const checked =
                    selectedRoles.includes(role.key);

                  return (
                    <label
                      key={role.key}
                      className={`ham-role-card ${checked ? "selected" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRole(role.key)}
                      />

                      <div className="ham-role-icon">
                        <Icon size={21} />
                      </div>

                      <div className="ham-role-content">
                        <strong>{role.label}</strong>

                        <span>
                          {role.permissions?.length || 0} permissões
                        </span>

                        {checked && (
                          <ul>
                            {role.permissions?.map(permission => (
                              <li key={permission}>
                                {permission}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="ham-role-check">
                        {checked && (
                          <CheckCircle2 size={19} />
                        )}
                      </div>
                    </label>
                  );
                })}

              </div>

              <div className="ham-permissions-summary">
                <div className="ham-summary-icon">
                  <ShieldCheck size={22} />
                </div>

                <div>
                  <strong>
                    {totalPermissions.length} permissões efectivas
                  </strong>

                  <p>
                    Resultado das funções actualmente seleccionadas.
                    O servidor irá recalcular as permissões ao guardar.
                  </p>
                </div>
              </div>

              <div className="ham-editor-actions">
                <button
                  type="button"
                  className="ham-save-button"
                  onClick={saveRoles}
                  disabled={saving}
                >
                  {saving ? (
                    <RefreshCw
                      size={18}
                      className="ham-spin"
                    />
                  ) : (
                    <Save size={18} />
                  )}

                  {saving
                    ? "A guardar..."
                    : "Guardar funções e permissões"
                  }
                </button>
              </div>
            </>
          )}

        </section>

      </div>
    </div>
  );
}

export default HealthAccessManagement;
