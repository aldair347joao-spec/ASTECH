
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Power,
  X,
  Save,
  FlaskConical,
  RefreshCw
} from "lucide-react";

import { healthLaboratoryAPI } from "../services/api";

const CATEGORIES = [
  "Hematologia",
  "Bioquímica",
  "Imunologia e Serologia",
  "Microbiologia",
  "Urina",
  "Fezes",
  "Hormonas",
  "Parasitologia",
  "Coagulação",
  "Exames Especiais",
  "Outros"
];

const EMPTY_FORM = {
  name: "",
  description: "",
  category: "Hematologia",
  pricingType: "fixed",
  price: "",
  preparationInstructions: "",
  isActive: true
};

const money = value =>
  new Intl.NumberFormat("pt-AO", {
    style: "currency",
    currency: "AOA",
    maximumFractionDigits: 0
  }).format(Number(value || 0));

const getId = exam => String(exam?.id || exam?._id || "");

export default function HealthLaboratoryCatalogAdmin() {
  const [exams, setExams] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  const loadExams = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await healthLaboratoryAPI.getAdminExams();
      setExams(data.exams || []);
    } catch (err) {
      setError(err.message || "Não foi possível carregar o catálogo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  const stats = useMemo(() => ({
    total: exams.length,
    active: exams.filter(exam => exam.isActive).length,
    inactive: exams.filter(exam => !exam.isActive).length,
    quoted: exams.filter(exam => exam.pricingType === "quote").length
  }), [exams]);

  const filteredExams = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt");

    return exams.filter(exam => {
      const matchesSearch =
        !term ||
        exam.name?.toLocaleLowerCase("pt").includes(term) ||
        exam.description?.toLocaleLowerCase("pt").includes(term);

      const matchesCategory =
        !category || exam.category === category;

      const matchesStatus =
        activeFilter === "all" ||
        (activeFilter === "active" && exam.isActive) ||
        (activeFilter === "inactive" && !exam.isActive);

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [exams, search, category, activeFilter]);

  const updateField = (field, value) => {
    setForm(current => ({
      ...current,
      [field]: value
    }));
  };

  const openNewForm = () => {
    setForm({ ...EMPTY_FORM });
    setEditingId("");
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const openEditForm = exam => {
    setForm({
      name: exam.name || "",
      description: exam.description || "",
      category: exam.category || "Outros",
      pricingType: exam.pricingType || "fixed",
      price: exam.price ?? "",
      preparationInstructions: exam.preparationInstructions || "",
      isActive: Boolean(exam.isActive)
    });

    setEditingId(getId(exam));
    setError("");
    setSuccess("");
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;

    setFormOpen(false);
    setEditingId("");
    setForm({ ...EMPTY_FORM });
  };

  const saveExam = async event => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      setError("O nome do exame é obrigatório.");
      return;
    }

    if (
      form.pricingType === "fixed" &&
      (!Number.isFinite(Number(form.price)) || Number(form.price) <= 0)
    ) {
      setError("Indica um preço válido em Kwanzas.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category.trim(),
      pricingType: form.pricingType,
      price: form.pricingType === "fixed"
        ? Number(form.price)
        : null,
      preparationInstructions: form.preparationInstructions.trim(),
      isActive: Boolean(form.isActive)
    };

    setSaving(true);

    try {
      if (editingId) {
        await healthLaboratoryAPI.updateExam(editingId, payload);
        setSuccess("Exame atualizado com sucesso.");
      } else {
        await healthLaboratoryAPI.createExam(payload);
        setSuccess("Exame adicionado ao catálogo.");
      }

      setFormOpen(false);
      setEditingId("");
      setForm({ ...EMPTY_FORM });

      await loadExams();
    } catch (err) {
      setError(err.message || "Não foi possível guardar o exame.");
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async exam => {
    const id = getId(exam);

    const action = exam.isActive ? "desativar" : "ativar";

    if (!window.confirm(`Tens a certeza de que pretendes ${action} este exame?`)) {
      return;
    }

    setError("");
    setSuccess("");

    try {
      await healthLaboratoryAPI.updateExam(id, {
        isActive: !exam.isActive
      });

      setSuccess(
        exam.isActive
          ? "Exame desativado. Os pacientes já não o poderão selecionar."
          : "Exame reativado no catálogo."
      );

      await loadExams();
    } catch (err) {
      setError(err.message || "Não foi possível alterar a disponibilidade.");
    }
  };

  return (
    <div className="lab-catalog-admin">

      <div className="lab-catalog-stats">
        <article>
          <span>Total de exames</span>
          <strong>{stats.total}</strong>
        </article>

        <article>
          <span>Ativos</span>
          <strong>{stats.active}</strong>
        </article>

        <article>
          <span>Desativados</span>
          <strong>{stats.inactive}</strong>
        </article>

        <article>
          <span>Sob orçamento</span>
          <strong>{stats.quoted}</strong>
        </article>
      </div>

      {error && (
        <div className="lab-admin-alert error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="lab-admin-alert success" role="status">
          {success}
        </div>
      )}

      <div className="lab-catalog-toolbar">
        <label className="lab-admin-search">
          <Search size={17} />

          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Pesquisar exames..."
          />
        </label>

        <select
          value={category}
          onChange={event => setCategory(event.target.value)}
          aria-label="Filtrar categoria"
        >
          <option value="">Todas as categorias</option>

          {CATEGORIES.map(item => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>

        <select
          value={activeFilter}
          onChange={event => setActiveFilter(event.target.value)}
          aria-label="Filtrar disponibilidade"
        >
          <option value="all">Todos</option>
          <option value="active">Ativos</option>
          <option value="inactive">Desativados</option>
        </select>

        <button
          type="button"
          className="lab-admin-primary"
          onClick={openNewForm}
        >
          <Plus size={17} />
          Adicionar exame
        </button>
      </div>

      {formOpen && (
        <form className="lab-catalog-form" onSubmit={saveExam}>
          <div className="lab-catalog-form-heading">
            <div>
              <span className="lab-admin-eyebrow">
                {editingId ? "EDITAR EXAME" : "NOVO EXAME"}
              </span>

              <h3>{editingId ? "Atualizar exame" : "Adicionar ao catálogo"}</h3>
            </div>

            <button
              type="button"
              className="lab-catalog-close"
              onClick={closeForm}
              disabled={saving}
              aria-label="Fechar formulário"
            >
              <X size={19} />
            </button>
          </div>

          <div className="lab-catalog-form-grid">
            <label>
              Nome do exame *

              <input
                value={form.name}
                onChange={event => updateField("name", event.target.value)}
                maxLength={160}
                required
                placeholder="Ex.: Hemograma completo"
              />
            </label>

            <label>
              Categoria *

              <select
                value={form.category}
                onChange={event => updateField("category", event.target.value)}
                required
              >
                {CATEGORIES.map(item => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>

            <label>
              Modelo de preço *

              <select
                value={form.pricingType}
                onChange={event => updateField("pricingType", event.target.value)}
              >
                <option value="fixed">Preço fixo</option>
                <option value="quote">Sob orçamento</option>
              </select>
            </label>

            {form.pricingType === "fixed" && (
              <label>
                Preço em Kwanzas *

                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.price}
                  onChange={event => updateField("price", event.target.value)}
                  required
                  placeholder="Ex.: 5000"
                />
              </label>
            )}

            <label className="lab-catalog-full">
              Descrição

              <textarea
                rows={3}
                maxLength={1000}
                value={form.description}
                onChange={event => updateField("description", event.target.value)}
                placeholder="Explica brevemente o objetivo do exame."
              />
            </label>

            <label className="lab-catalog-full">
              Instruções de preparação

              <textarea
                rows={3}
                maxLength={1500}
                value={form.preparationInstructions}
                onChange={event =>
                  updateField("preparationInstructions", event.target.value)
                }
                placeholder="Instruções aprovadas pelo responsável técnico."
              />
            </label>
          </div>

          <label className="lab-catalog-active">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={event => updateField("isActive", event.target.checked)}
            />
            Disponível para os pacientes
          </label>

          <div className="lab-catalog-form-actions">
            <button
              type="button"
              className="lab-catalog-secondary"
              onClick={closeForm}
              disabled={saving}
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="lab-admin-primary"
              disabled={saving}
            >
              <Save size={16} />
              {saving ? "A guardar..." : "Guardar exame"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="lab-admin-empty">
          <RefreshCw className="lab-admin-spin" size={22} />
          A carregar catálogo...
        </div>
      ) : filteredExams.length === 0 ? (
        <div className="lab-admin-empty">
          <FlaskConical size={26} />
          <p>Não foram encontrados exames.</p>
        </div>
      ) : (
        <div className="lab-admin-catalog-list">
          {filteredExams.map(exam => (
            <article key={getId(exam)}>
              <div className="lab-catalog-exam-main">
                <div className="lab-catalog-exam-title">
                  <strong>{exam.name}</strong>

                  <span className={exam.isActive ? "catalog-active" : "catalog-inactive"}>
                    {exam.isActive ? "Ativo" : "Desativado"}
                  </span>
                </div>

                <span>{exam.category}</span>

                {exam.description && <p>{exam.description}</p>}

                {exam.preparationInstructions && (
                  <small>
                    Preparação: {exam.preparationInstructions}
                  </small>
                )}

                <strong className="lab-catalog-price">
                  {exam.pricingType === "fixed"
                    ? money(exam.price)
                    : "Preço sob orçamento"}
                </strong>
              </div>

              <div className="lab-catalog-actions">
                <button
                  type="button"
                  onClick={() => openEditForm(exam)}
                  title="Editar exame"
                >
                  <Pencil size={16} />
                  Editar
                </button>

                <button
                  type="button"
                  onClick={() => toggleStatus(exam)}
                  title={exam.isActive ? "Desativar exame" : "Ativar exame"}
                >
                  <Power size={16} />
                  {exam.isActive ? "Desativar" : "Ativar"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
