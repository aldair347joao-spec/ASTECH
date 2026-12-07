
import { useState } from "react";

import {
  MapPin,
  Plus,
  Pencil,
  X,
  Save,
  Star,
  Building2,
  RefreshCw,
  Power,
  AlertCircle
} from "lucide-react";

import companyLocationsAPI from "../services/companyLocationsAPI";

const EMPTY_FORM = {
  name: "",
  code: "",
  description: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  province: "",
  country: "AO"
};

function CompanyLocationsPanel({
  companyId,
  locations = [],
  canManage = false,
  onChanged
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [processingId, setProcessingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function updateField(field, value) {
    setForm(current => ({
      ...current,
      [field]: value
    }));
  }

  function openCreate() {
    setEditingId("");
    setForm(EMPTY_FORM);
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function openEdit(location) {
    setEditingId(String(location._id));

    setForm({
      name: location.name || "",
      code: location.code || "",
      description: location.description || "",
      phone: location.phone || "",
      email: location.email || "",
      address: location.address || "",
      city: location.city || "",
      province: location.province || "",
      country: location.country || "AO"
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId("");
    setForm(EMPTY_FORM);
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (
      !form.name.trim() ||
      !form.address.trim() ||
      !form.city.trim() ||
      (!editingId && !form.code.trim())
    ) {
      setError(
        "Preenche o nome, morada, cidade e código da filial."
      );
      return;
    }

    setSaving(true);

    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        email: form.email.trim().toLowerCase()
      };

      if (editingId) {
        await companyLocationsAPI.update(
          companyId,
          editingId,
          payload
        );

        setSuccess("Filial atualizada com sucesso.");
      } else {
        await companyLocationsAPI.create(
          companyId,
          payload
        );

        setSuccess("Nova filial criada com sucesso.");
      }

      closeForm();

      if (onChanged) {
        await onChanged();
      }
    } catch (requestError) {
      setError(
        requestError.message ||
        "Não foi possível guardar os dados da filial."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(location) {
    const nextStatus = !location.isActive;

    const confirmed = window.confirm(
      nextStatus
        ? `Pretendes ativar a filial ${location.name}?`
        : `Pretendes desativar a filial ${location.name}?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setProcessingId(String(location._id));

    try {
      await companyLocationsAPI.updateStatus(
        companyId,
        location._id,
        nextStatus
      );

      setSuccess(
        nextStatus
          ? "Filial ativada com sucesso."
          : "Filial desativada com sucesso."
      );

      if (onChanged) {
        await onChanged();
      }
    } catch (requestError) {
      setError(
        requestError.message ||
        "Não foi possível alterar o estado da filial."
      );
    } finally {
      setProcessingId("");
    }
  }

  async function handleSetMain(location) {
    if (location.isMain) return;

    const confirmed = window.confirm(
      `Pretendes definir ${location.name} como sede principal?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setProcessingId(String(location._id));

    try {
      await companyLocationsAPI.setMain(
        companyId,
        location._id
      );

      setSuccess(
        `${location.name} é agora a sede principal.`
      );

      if (onChanged) {
        await onChanged();
      }
    } catch (requestError) {
      setError(
        requestError.message ||
        "Não foi possível alterar a sede principal."
      );
    } finally {
      setProcessingId("");
    }
  }

  return (
    <section className="company-locations-panel">
      <style>{`
        .company-locations-panel {
          width: 100%;
          color: #edf4ff;
        }

        .company-locations-panel * {
          box-sizing: border-box;
        }

        .locations-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin: 24px 0 16px;
          flex-wrap: wrap;
        }

        .locations-heading h3 {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 0;
          font-size: 17px;
        }

        .locations-heading h3 svg {
          color: #39baff;
        }

        .locations-add-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 40px;
          padding: 9px 14px;
          border: 0;
          border-radius: 9px;
          background: #1688e8;
          color: white;
          font-weight: 650;
          cursor: pointer;
        }

        .locations-form,
        .location-item {
          padding: 17px;
          margin-bottom: 13px;
          border: 1px solid rgba(130,170,220,.15);
          border-radius: 13px;
          background: #0c1a2d;
        }

        .locations-form h4 {
          margin: 0 0 16px;
          color: #39baff;
          font-size: 15px;
        }

        .locations-form-grid {
          display: grid;
          grid-template-columns: repeat(2,minmax(0,1fr));
          gap: 13px;
        }

        .locations-field {
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-width: 0;
        }

        .locations-field.full {
          grid-column: 1 / -1;
        }

        .locations-field label {
          color: #91a5c1;
          font-size: 12px;
          font-weight: 650;
        }

        .locations-field input,
        .locations-field textarea {
          width: 100%;
          min-height: 43px;
          padding: 10px 12px;
          border: 1px solid #344760;
          border-radius: 9px;
          outline: none;
          background: #071527;
          color: #edf4ff;
          font: inherit;
          font-size: 13px;
        }

        .locations-field textarea {
          min-height: 75px;
          resize: vertical;
        }

        .locations-field input:focus,
        .locations-field textarea:focus {
          border-color: #39baff;
        }

        .locations-form-actions,
        .location-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 15px;
        }

        .locations-form-actions button,
        .location-actions button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          min-height: 38px;
          padding: 8px 12px;
          border-radius: 8px;
          font: inherit;
          font-size: 12px;
          font-weight: 650;
          cursor: pointer;
        }

        .locations-save {
          border: 0;
          background: #1688e8;
          color: white;
        }

        .locations-cancel,
        .location-action {
          border: 1px solid #344760;
          background: #102139;
          color: #dceaff;
        }

        .location-item-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
        }

        .location-item-title {
          display: flex;
          align-items: flex-start;
          gap: 11px;
          min-width: 0;
        }

        .location-item-icon {
          display: grid;
          place-items: center;
          width: 42px;
          height: 42px;
          min-width: 42px;
          border: 1px solid rgba(57,186,255,.2);
          border-radius: 11px;
          background: rgba(24,150,255,.12);
          color: #39baff;
        }

        .location-item-title h4 {
          margin: 2px 0 6px;
          font-size: 14px;
          overflow-wrap: anywhere;
        }

        .location-item-title p {
          margin: 0;
          color: #91a5c1;
          font-size: 12px;
          line-height: 1.6;
        }

        .location-badges {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
          margin-top: 8px;
        }

        .location-badge {
          padding: 4px 8px;
          border-radius: 20px;
          background: rgba(57,186,255,.12);
          color: #79ccff;
          font-size: 10px;
          font-weight: 700;
        }

        .location-badge.inactive {
          background: rgba(255,120,120,.12);
          color: #ffaaaa;
        }

        .location-item-details {
          display: grid;
          grid-template-columns: repeat(2,minmax(0,1fr));
          gap: 10px;
          margin-top: 15px;
        }

        .location-detail {
          min-width: 0;
          padding: 10px;
          border-radius: 9px;
          background: #102139;
        }

        .location-detail small {
          display: block;
          margin-bottom: 5px;
          color: #8198b7;
          font-size: 10px;
        }

        .location-detail strong {
          display: block;
          color: #e8f2ff;
          font-size: 12px;
          overflow-wrap: anywhere;
        }

        .locations-error {
          padding: 12px;
          margin: 12px 0;
          border: 1px solid rgba(255,100,100,.25);
          border-radius: 9px;
          background: rgba(255,80,80,.08);
          color: #ffaaaa;
          font-size: 12px;
        }

        .locations-success {
          padding: 12px;
          margin: 12px 0;
          border: 1px solid rgba(80,210,150,.2);
          border-radius: 9px;
          background: rgba(60,190,130,.1);
          color: #7fd8ae;
          font-size: 12px;
        }

        .locations-empty {
          padding: 25px 15px;
          border: 1px dashed rgba(130,170,220,.2);
          border-radius: 12px;
          color: #91a5c1;
          text-align: center;
        }

        .locations-empty svg {
          color: #39baff;
          margin-bottom: 9px;
        }

        .locations-empty strong {
          display: block;
          color: #edf4ff;
          margin-bottom: 6px;
        }

        .locations-empty p {
          margin: 0;
          font-size: 12px;
          line-height: 1.6;
        }

        .location-action:disabled,
        .locations-save:disabled {
          opacity: .5;
          cursor: not-allowed;
        }

        @media(max-width:600px) {
          .locations-form-grid,
          .location-item-details {
            grid-template-columns: 1fr;
          }

          .location-item-header {
            flex-direction: column;
          }

          .locations-heading {
            align-items: stretch;
          }

          .locations-add-button {
            width: 100%;
          }
        }
      `}</style>

      <div className="locations-heading">
        <h3>
          <MapPin size={20} />
          Gestão de filiais
        </h3>

        {canManage && (
          <button
            type="button"
            className="locations-add-button"
            onClick={showForm ? closeForm : openCreate}
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? "Fechar formulário" : "Adicionar filial"}
          </button>
        )}
      </div>

      {error && (
        <div className="locations-error" role="alert">
          <AlertCircle size={16} />
          {" "}{error}
        </div>
      )}

      {success && (
        <div className="locations-success" role="status">
          {success}
        </div>
      )}

      {showForm && canManage && (
        <form className="locations-form" onSubmit={handleSubmit}>
          <h4>
            {editingId ? "Editar filial" : "Registar nova filial"}
          </h4>

          <div className="locations-form-grid">
            <div className="locations-field">
              <label>Nome da filial *</label>
              <input
                required
                maxLength={120}
                value={form.name}
                onChange={event => updateField("name", event.target.value)}
                placeholder="Ex.: Filial Talatona"
              />
            </div>

            <div className="locations-field">
              <label>Código da filial {!editingId && "*"}</label>
              <input
                required={!editingId}
                disabled={Boolean(editingId)}
                maxLength={24}
                value={form.code}
                onChange={event => updateField("code", event.target.value.toUpperCase())}
                placeholder="Ex.: TALATONA"
              />
            </div>

            <div className="locations-field full">
              <label>Descrição</label>
              <textarea
                maxLength={1000}
                value={form.description}
                onChange={event => updateField("description", event.target.value)}
                placeholder="Descrição da unidade"
              />
            </div>

            <div className="locations-field full">
              <label>Morada *</label>
              <input
                required
                maxLength={300}
                value={form.address}
                onChange={event => updateField("address", event.target.value)}
                placeholder="Rua, número, bairro..."
              />
            </div>

            <div className="locations-field">
              <label>Cidade *</label>
              <input
                required
                maxLength={100}
                value={form.city}
                onChange={event => updateField("city", event.target.value)}
                placeholder="Luanda"
              />
            </div>

            <div className="locations-field">
              <label>Província</label>
              <input
                maxLength={100}
                value={form.province}
                onChange={event => updateField("province", event.target.value)}
                placeholder="Luanda"
              />
            </div>

            <div className="locations-field">
              <label>Telefone</label>
              <input
                maxLength={30}
                value={form.phone}
                onChange={event => updateField("phone", event.target.value)}
                placeholder="Contacto da filial"
              />
            </div>

            <div className="locations-field">
              <label>Email</label>
              <input
                type="email"
                maxLength={150}
                value={form.email}
                onChange={event => updateField("email", event.target.value)}
                placeholder="filial@empresa.com"
              />
            </div>
          </div>

          <div className="locations-form-actions">
            <button
              type="button"
              className="locations-cancel"
              onClick={closeForm}
              disabled={saving}
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="locations-save"
              disabled={saving}
            >
              <Save size={15} />
              {saving ? "A guardar..." : "Guardar filial"}
            </button>
          </div>
        </form>
      )}

      {locations.length === 0 ? (
        <div className="locations-empty">
          <Building2 size={30} />
          <strong>Ainda não existem filiais</strong>
          <p>
            Regista uma filial para começar a organizar as operações
            da empresa por unidade.
          </p>
        </div>
      ) : (
        locations.map(location => {
          const busy = processingId === String(location._id);

          return (
            <article
              className="location-item"
              key={String(location._id)}
            >
              <div className="location-item-header">
                <div className="location-item-title">
                  <div className="location-item-icon">
                    <Building2 size={22} />
                  </div>

                  <div>
                    <h4>{location.name}</h4>

                    <p>
                      Código: {location.code}
                    </p>

                    <div className="location-badges">
                      {location.isMain && (
                        <span className="location-badge">
                          Sede principal
                        </span>
                      )}

                      <span
                        className={
                          location.isActive
                            ? "location-badge"
                            : "location-badge inactive"
                        }
                      >
                        {location.isActive ? "Ativa" : "Inativa"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="location-item-details">
                <div className="location-detail">
                  <small>Morada</small>
                  <strong>{location.address || "Não indicada"}</strong>
                </div>

                <div className="location-detail">
                  <small>Localidade</small>
                  <strong>
                    {[location.city, location.province]
                      .filter(Boolean)
                      .join(", ") || "Não indicada"}
                  </strong>
                </div>

                <div className="location-detail">
                  <small>Telefone</small>
                  <strong>{location.phone || "Não indicado"}</strong>
                </div>

                <div className="location-detail">
                  <small>Email</small>
                  <strong>{location.email || "Não indicado"}</strong>
                </div>
              </div>

              {canManage && (
                <div className="location-actions">
                  <button
                    type="button"
                    className="location-action"
                    onClick={() => openEdit(location)}
                    disabled={busy || saving}
                  >
                    <Pencil size={14} />
                    Editar
                  </button>

                  {!location.isMain && location.isActive && (
                    <button
                      type="button"
                      className="location-action"
                      onClick={() => handleSetMain(location)}
                      disabled={busy || saving}
                    >
                      <Star size={14} />
                      Definir como sede
                    </button>
                  )}

                  <button
                    type="button"
                    className="location-action"
                    onClick={() => handleStatus(location)}
                    disabled={busy || saving}
                  >
                    {busy ? (
                      <RefreshCw size={14} />
                    ) : (
                      <Power size={14} />
                    )}
                    {location.isActive ? "Desativar" : "Ativar"}
                  </button>
                </div>
              )}
            </article>
          );
        })
      )}
    </section>
  );
}

export default CompanyLocationsPanel;
