
import { useEffect, useState } from "react";
import {
  Plus,
  Pencil,
  Save,
  X,
  RefreshCw,
  Stethoscope,
  Power,
  Search
} from "lucide-react";

import { healthSpecialtiesAPI } from "../services/api";
import "./HealthSpecialtiesManager.css";

const EMPTY_FORM = {
  name: "",
  description: "",
  icon: "stethoscope",
  displayOrder: 0
};

function HealthSpecialtiesManager() {
  const [specialties, setSpecialties] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");

  async function loadSpecialties() {
    setLoading(true);

    try {
      const response =
        await healthSpecialtiesAPI.getAdminAll();

      setSpecialties(response.specialties || []);

    } catch (error) {
      setMessage(error.message);
      setMessageType("error");

    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSpecialties();
  }, []);

  function updateField(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId("");
  }

  function startEditing(specialty) {
    setEditingId(specialty._id);

    setForm({
      name: specialty.name || "",
      description: specialty.description || "",
      icon: specialty.icon || "stethoscope",
      displayOrder: specialty.displayOrder ?? 0
    });

    setMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setMessage("");

    const name = form.name.trim();

    if (name.length < 2) {
      setMessage("Introduz um nome válido.");
      setMessageType("error");
      return;
    }

    const displayOrder = Number(form.displayOrder);

    if (
      !Number.isInteger(displayOrder) ||
      displayOrder < 0 ||
      displayOrder > 10000
    ) {
      setMessage("A ordem de apresentação é inválida.");
      setMessageType("error");
      return;
    }

    setSaving(true);

    try {
      const data = {
        name,
        description: form.description.trim(),
        icon: form.icon.trim() || "stethoscope",
        displayOrder
      };

      if (editingId) {
        await healthSpecialtiesAPI.update(
          editingId,
          data
        );

        setMessage("Especialidade atualizada com sucesso.");
      } else {
        await healthSpecialtiesAPI.create(data);

        setMessage("Especialidade criada com sucesso.");
      }

      setMessageType("success");
      resetForm();

      await loadSpecialties();

    } catch (error) {
      setMessage(error.message);
      setMessageType("error");

    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(specialty) {
    const action = specialty.isActive
      ? "desativar"
      : "ativar";

    if (
      !window.confirm(
        `Tens a certeza de que desejas ${action} ${specialty.name}?`
      )
    ) {
      return;
    }

    setMessage("");

    try {
      await healthSpecialtiesAPI.update(
        specialty._id,
        {
          isActive: !specialty.isActive
        }
      );

      setMessage(
        specialty.isActive
          ? "Especialidade desativada."
          : "Especialidade ativada."
      );

      setMessageType("success");

      await loadSpecialties();

    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  const filteredSpecialties = specialties.filter(item =>
    `${item.name} ${item.description || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const activeCount = specialties.filter(
    item => item.isActive
  ).length;

  return (
    <div className="health-specialties-container">

      <header className="health-specialties-heading">
        <div className="health-specialties-icon">
          <Stethoscope size={27} />
        </div>

        <div>
          <span>TELE SAÚDE · ADMINISTRAÇÃO</span>
          <h2>Especialidades médicas</h2>
          <p>
            Organiza as áreas de atendimento disponíveis
            na plataforma.
          </p>
        </div>
      </header>

      {message && (
        <div
          className={`health-specialties-message ${messageType}`}
          role="status"
        >
          {message}
        </div>
      )}

      <div className="health-specialties-stats">
        <div>
          <span>Total de especialidades</span>
          <strong>{specialties.length}</strong>
        </div>

        <div>
          <span>Especialidades ativas</span>
          <strong>{activeCount}</strong>
        </div>

        <div>
          <span>Desativadas</span>
          <strong>{specialties.length - activeCount}</strong>
        </div>
      </div>

      <section className="health-specialties-panel">
        <div className="health-specialties-panel-heading">
          <div>
            <h3>
              {editingId
                ? "Editar especialidade"
                : "Adicionar especialidade"}
            </h3>

            <p>
              Preenche os dados da especialidade.
            </p>
          </div>

          {editingId ? (
            <Pencil size={23} />
          ) : (
            <Plus size={23} />
          )}
        </div>

        <form
          className="health-specialties-form"
          onSubmit={handleSubmit}
        >
          <label>
            Nome da especialidade
            <input
              name="name"
              value={form.name}
              onChange={updateField}
              placeholder="Ex.: Cardiologia"
              maxLength={120}
              required
            />
          </label>

          <label>
            Descrição
            <textarea
              name="description"
              value={form.description}
              onChange={updateField}
              placeholder="Breve descrição da especialidade..."
              rows={3}
              maxLength={500}
            />
          </label>

          <div className="health-specialties-form-grid">
            <label>
              Ícone
              <input
                name="icon"
                value={form.icon}
                onChange={updateField}
                placeholder="stethoscope"
                maxLength={60}
              />
            </label>

            <label>
              Ordem de apresentação
              <input
                name="displayOrder"
                type="number"
                min="0"
                max="10000"
                value={form.displayOrder}
                onChange={updateField}
              />
            </label>
          </div>

          <div className="health-specialties-form-actions">
            <button
              type="submit"
              disabled={saving}
              className="health-specialties-save"
            >
              <Save size={17} />
              {saving
                ? "A guardar..."
                : editingId
                  ? "Guardar alterações"
                  : "Cadastrar especialidade"}
            </button>

            {editingId && (
              <button
                type="button"
                className="health-specialties-cancel"
                onClick={resetForm}
              >
                <X size={17} />
                Cancelar
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="health-specialties-panel">
        <div className="health-specialties-panel-heading">
          <div>
            <h3>Especialidades cadastradas</h3>
            <p>
              Gere a disponibilidade das áreas de atendimento.
            </p>
          </div>

          <button
            className="health-specialties-refresh"
            onClick={loadSpecialties}
            disabled={loading}
            title="Atualizar lista"
          >
            <RefreshCw size={19} />
          </button>
        </div>

        <div className="health-specialties-search">
          <Search size={18} />

          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Pesquisar especialidade..."
          />
        </div>

        {loading ? (
          <div className="health-specialties-empty">
            <RefreshCw size={25} className="health-specialties-spin" />
            <span>A carregar especialidades...</span>
          </div>
        ) : filteredSpecialties.length === 0 ? (
          <div className="health-specialties-empty">
            <Stethoscope size={30} />
            <strong>Nenhuma especialidade encontrada</strong>
            <span>
              Cadastra uma nova especialidade ou altera a pesquisa.
            </span>
          </div>
        ) : (
          <div className="health-specialties-list">
            {filteredSpecialties.map(specialty => (
              <article
                className="health-specialty-card"
                key={specialty._id}
              >
                <div className="health-specialty-card-icon">
                  <Stethoscope size={23} />
                </div>

                <div className="health-specialty-info">
                  <div className="health-specialty-title">
                    <strong>{specialty.name}</strong>

                    <span
                      className={
                        specialty.isActive
                          ? "health-specialty-active"
                          : "health-specialty-inactive"
                      }
                    >
                      {specialty.isActive
                        ? "Ativa"
                        : "Desativada"}
                    </span>
                  </div>

                  <p>
                    {specialty.description ||
                      "Sem descrição."}
                  </p>

                  <small>
                    Ordem: {specialty.displayOrder}
                    {" · "}
                    {specialty.slug}
                  </small>
                </div>

                <div className="health-specialty-actions">
                  <button
                    onClick={() => startEditing(specialty)}
                    title="Editar"
                    aria-label={`Editar ${specialty.name}`}
                  >
                    <Pencil size={17} />
                  </button>

                  <button
                    onClick={() => toggleStatus(specialty)}
                    title={
                      specialty.isActive
                        ? "Desativar"
                        : "Ativar"
                    }
                    aria-label={
                      specialty.isActive
                        ? `Desativar ${specialty.name}`
                        : `Ativar ${specialty.name}`
                    }
                  >
                    <Power size={17} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default HealthSpecialtiesManager;
