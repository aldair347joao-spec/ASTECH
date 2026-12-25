
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FlaskConical,
  RefreshCw,
  Search,
  Send,
  Users,
  Plus,
  Pencil,
  X,
  Save,
  Power,
  Tag
} from "lucide-react";

import { healthLaboratoryAPI } from "../services/api";
import HealthLaboratoryTechnicians from "./HealthLaboratoryTechnicians";
import HealthLaboratoryResultsAdmin from "./HealthLaboratoryResultsAdmin";
import "./HealthLaboratoryAdmin.css";

const STATUS_LABELS = {
  pending_review: "Pendente de análise",
  quote_sent: "Orçamento enviado",
  awaiting_confirmation: "A aguardar confirmação",
  scheduled: "Agendado",
  technician_assigned: "Técnico atribuído",
  on_the_way: "Técnico a caminho",
  collected: "Amostra recolhida",
  processing: "Em processamento",
  results_available: "Resultados disponíveis",
  cancelled: "Cancelado",
  rejected: "Rejeitado"
};

const PERIODS = [
  { value: "08-10", label: "08h00 – 10h00" },
  { value: "10-12", label: "10h00 – 12h00" },
  { value: "13-15", label: "13h00 – 15h00" },
  { value: "15-17", label: "15h00 – 17h00" }
];

const EMPTY_EXAM_FORM = {
  name: "",
  description: "",
  category: "Geral",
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

const dateInputValue = value => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
};

const getId = value =>
  value?._id || value?.id || value || "";

function HealthLaboratoryAdmin() {
  const [requests, setRequests] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [exams, setExams] = useState([]);

  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [activeSection, setActiveSection] = useState("requests");

  const [quoteForms, setQuoteForms] = useState({});
  const [assignForms, setAssignForms] = useState({});

  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ==========================================
  // ESTADO DO CATÁLOGO
  // ==========================================

  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogCategory, setCatalogCategory] = useState("");
  const [catalogStatus, setCatalogStatus] = useState("all");

  const [showExamForm, setShowExamForm] = useState(false);
  const [editingExamId, setEditingExamId] = useState("");
  const [examForm, setExamForm] = useState(EMPTY_EXAM_FORM);
  const [savingExam, setSavingExam] = useState(false);

  // ==========================================
  // CARREGAR DADOS
  // ==========================================

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        requestData,
        technicianData,
        examData
      ] = await Promise.all([
        healthLaboratoryAPI.getAdminRequests(),
        healthLaboratoryAPI.getTechnicians(),
        healthLaboratoryAPI.getAdminExams()
      ]);

      setRequests(requestData.requests || []);
      setTechnicians(technicianData.technicians || []);
      setExams(examData.exams || []);
    } catch (err) {
      setError(
        err.message || "Não foi possível carregar os dados."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ==========================================
  // PEDIDOS
  // ==========================================

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLowerCase();

    return requests.filter(request => {
      const matchesStatus =
        !statusFilter || request.status === statusFilter;

      const patientName =
        request.patient?.name || request.patient?.email || "";

      const examNames = (request.exams || [])
        .map(exam => exam.name)
        .join(" ");

      const matchesSearch =
        !term ||
        patientName.toLowerCase().includes(term) ||
        examNames.toLowerCase().includes(term) ||
        String(request.id || "").toLowerCase().includes(term);

      return matchesStatus && matchesSearch;
    });
  }, [requests, statusFilter, search]);

  const stats = useMemo(() => ({
    total: requests.length,

    pending: requests.filter(request =>
      [
        "pending_review",
        "awaiting_confirmation"
      ].includes(request.status)
    ).length,

    quotes: requests.filter(request =>
      request.status === "quote_sent"
    ).length,

    assigned: requests.filter(request =>
      [
        "technician_assigned",
        "on_the_way",
        "collected",
        "processing"
      ].includes(request.status)
    ).length
  }), [requests]);

  // ==========================================
  // ESTATÍSTICAS DO CATÁLOGO
  // ==========================================

  const catalogStats = useMemo(() => ({
    total: exams.length,
    active: exams.filter(exam => exam.isActive !== false).length,
    inactive: exams.filter(exam => exam.isActive === false).length,
    fixed: exams.filter(exam => exam.pricingType === "fixed").length
  }), [exams]);

  const catalogCategories = useMemo(() => {
    return [
      ...new Set(
        exams
          .map(exam => exam.category || "Geral")
          .filter(Boolean)
      )
    ].sort((a, b) => a.localeCompare(b, "pt"));
  }, [exams]);

  const filteredExams = useMemo(() => {
    const term = catalogSearch.trim().toLowerCase();

    return exams.filter(exam => {
      const matchesSearch =
        !term ||
        (exam.name || "").toLowerCase().includes(term) ||
        (exam.description || "").toLowerCase().includes(term) ||
        (exam.category || "").toLowerCase().includes(term);

      const matchesCategory =
        !catalogCategory ||
        (exam.category || "Geral") === catalogCategory;

      const matchesStatus =
        catalogStatus === "all" ||
        (catalogStatus === "active" && exam.isActive !== false) ||
        (catalogStatus === "inactive" && exam.isActive === false);

      return (
        matchesSearch &&
        matchesCategory &&
        matchesStatus
      );
    });
  }, [
    exams,
    catalogSearch,
    catalogCategory,
    catalogStatus
  ]);

  // ==========================================
  // FORMULÁRIOS DE PEDIDOS
  // ==========================================

  const updateQuotePrice = (requestId, examId, value) => {
    setQuoteForms(current => ({
      ...current,
      [requestId]: {
        ...(current[requestId] || {}),
        prices: {
          ...(current[requestId]?.prices || {}),
          [examId]: value
        }
      }
    }));
  };

  const updateQuoteField = (requestId, field, value) => {
    setQuoteForms(current => ({
      ...current,
      [requestId]: {
        ...(current[requestId] || {}),
        [field]: value
      }
    }));
  };

  const updateAssignField = (requestId, field, value) => {
    setAssignForms(current => ({
      ...current,
      [requestId]: {
        ...(current[requestId] || {}),
        [field]: value
      }
    }));
  };

  // ==========================================
  // ENVIAR ORÇAMENTO
  // ==========================================

  const sendQuote = async request => {
    const requestId = getId(request.id);
    const form = quoteForms[requestId] || {};

    const quoteExams = (request.exams || []).filter(
      exam => exam.pricingType === "quote"
    );

    const prices = quoteExams.map(exam => ({
      examId: getId(exam.exam),
      price: Number(form.prices?.[getId(exam.exam)] || 0)
    }));

    if (
      prices.some(item =>
        !item.examId ||
        !Number.isFinite(item.price) ||
        item.price <= 0
      )
    ) {
      setError(
        "Indica um preço válido para cada exame especial."
      );
      setSuccess("");
      return;
    }

    setSavingId(requestId);
    setError("");
    setSuccess("");

    try {
      await healthLaboratoryAPI.sendQuote(requestId, {
        prices,
        collectionFee: Number(form.collectionFee || 0),
        message: form.message || ""
      });

      setSuccess("Orçamento enviado ao paciente.");
      await loadData();
    } catch (err) {
      setError(
        err.message || "Não foi possível enviar o orçamento."
      );
    } finally {
      setSavingId("");
    }
  };

  // ==========================================
  // ATRIBUIR TÉCNICO — CORRIGIDO
  // ==========================================

  const assignTechnician = async request => {
    const requestId = getId(request.id);
    const form = assignForms[requestId] || {};

    // Aproveitar os valores editados ou os dados
    // que já vieram preenchidos no pedido.

    const technicianId = form.technicianId || "";

    const confirmedDate =
      form.confirmedDate ??
      dateInputValue(
        request.confirmedDate || request.requestedDate
      );

    const confirmedPeriod =
      form.confirmedPeriod ??
      request.confirmedPeriod ??
      request.requestedPeriod ??
      "";

    const collectionFee = Number(
      form.collectionFee ??
      request.collectionFee ??
      0
    );

    if (!technicianId || !confirmedDate || !confirmedPeriod) {
      setError(
        "Seleciona o técnico e confirma a data e o período."
      );
      setSuccess("");
      return;
    }

    setSavingId(requestId);
    setError("");
    setSuccess("");

    try {
      await healthLaboratoryAPI.assignTechnician(
        requestId,
        technicianId,
        {
          confirmedDate,
          confirmedPeriod,
          collectionFee
        }
      );

      setSuccess(
        "Técnico atribuído e marcação confirmada."
      );

      // Limpar os dados temporários da atribuição.

      setAssignForms(current => {
        const updated = { ...current };
        delete updated[requestId];
        return updated;
      });

      await loadData();
    } catch (err) {
      setError(
        err.message || "Não foi possível atribuir o técnico."
      );
    } finally {
      setSavingId("");
    }
  };

  // ==========================================
  // FORMULÁRIO DO CATÁLOGO
  // ==========================================

  const updateExamField = (field, value) => {
    setExamForm(current => ({
      ...current,
      [field]: value
    }));
  };

  const openCreateExamForm = () => {
    setEditingExamId("");
    setExamForm({ ...EMPTY_EXAM_FORM });
    setShowExamForm(true);
    setError("");
    setSuccess("");
  };

  const openEditExamForm = exam => {
    setEditingExamId(getId(exam.id || exam._id));

    setExamForm({
      name: exam.name || "",
      description: exam.description || "",
      category: exam.category || "Geral",
      pricingType: exam.pricingType || "fixed",
      price:
        exam.pricingType === "fixed"
          ? String(exam.price ?? "")
          : "",
      preparationInstructions:
        exam.preparationInstructions || "",
      isActive: exam.isActive !== false
    });

    setShowExamForm(true);
    setError("");
    setSuccess("");
  };

  const closeExamForm = () => {
    if (savingExam) return;

    setShowExamForm(false);
    setEditingExamId("");
    setExamForm({ ...EMPTY_EXAM_FORM });
  };

  const saveExam = async event => {
    event.preventDefault();

    const name = examForm.name.trim();
    const category = examForm.category.trim() || "Geral";

    if (!name) {
      setError("O nome do exame é obrigatório.");
      setSuccess("");
      return;
    }

    if (
      examForm.pricingType === "fixed" &&
      (
        !Number.isFinite(Number(examForm.price)) ||
        Number(examForm.price) <= 0
      )
    ) {
      setError(
        "Indica um preço válido em Kwanzas para este exame."
      );
      setSuccess("");
      return;
    }

    const payload = {
      name,
      description: examForm.description.trim(),
      category,
      pricingType: examForm.pricingType,
      price:
        examForm.pricingType === "fixed"
          ? Number(examForm.price)
          : null,
      preparationInstructions:
        examForm.preparationInstructions.trim()
    };

    if (editingExamId) {
      payload.isActive = examForm.isActive;
    }

    setSavingExam(true);
    setError("");
    setSuccess("");

    try {
      if (editingExamId) {
        await healthLaboratoryAPI.updateExam(
          editingExamId,
          payload
        );

        setSuccess("Exame atualizado com sucesso.");
      } else {
        await healthLaboratoryAPI.createExam(payload);

        setSuccess("Novo exame adicionado ao catálogo.");
      }

      setShowExamForm(false);
      setEditingExamId("");
      setExamForm({ ...EMPTY_EXAM_FORM });

      await loadData();
    } catch (err) {
      setError(
        err.message || "Não foi possível guardar o exame."
      );
    } finally {
      setSavingExam(false);
    }
  };

  // ==========================================
  // ATIVAR / DESATIVAR EXAME
  // ==========================================

  const toggleExamStatus = async exam => {
    const examId = getId(exam.id || exam._id);

    if (!examId) {
      setError("Não foi possível identificar este exame.");
      return;
    }

    const nextStatus = exam.isActive === false;

    const confirmation = window.confirm(
      nextStatus
        ? `Pretendes ativar o exame "${exam.name}"?`
        : `Pretendes desativar o exame "${exam.name}"?`
    );

    if (!confirmation) return;

    setSavingId(examId);
    setError("");
    setSuccess("");

    try {
      await healthLaboratoryAPI.updateExam(examId, {
        isActive: nextStatus
      });

      setSuccess(
        nextStatus
          ? "Exame ativado com sucesso."
          : "Exame desativado com sucesso."
      );

      await loadData();
    } catch (err) {
      setError(
        err.message || "Não foi possível alterar o estado do exame."
      );
    } finally {
      setSavingId("");
    }
  };

  // ==========================================
  // MORADA
  // ==========================================

  const formatAddress = address => {
    if (!address) return "Morada não indicada";

    return [
      address.province,
      address.municipality,
      address.neighborhood,
      address.street,
      address.reference
    ].filter(Boolean).join(", ") || "Morada não indicada";
  };

  // ==========================================
  // INTERFACE
  // ==========================================

  return (
    <div className="lab-admin-page">

      <header className="lab-admin-hero">
        <div className="lab-admin-hero-icon">
          <FlaskConical size={28} />
        </div>

        <div>
          <span className="lab-admin-eyebrow">
            ALDAIR ONE · GESTÃO INTERNA
          </span>

          <h2>Administração do Laboratório</h2>

          <p>
            Gere solicitações, prepara orçamentos e organiza
            as equipas de recolha e processamento.
          </p>
        </div>
      </header>

      {/* ESTATÍSTICAS DOS PEDIDOS */}

      <div className="lab-admin-stats">
        <article>
          <ClipboardList size={20} />
          <span>Total de pedidos</span>
          <strong>{stats.total}</strong>
        </article>

        <article>
          <Clock3 size={20} />
          <span>Aguardam análise</span>
          <strong>{stats.pending}</strong>
        </article>

        <article>
          <Send size={20} />
          <span>Orçamentos enviados</span>
          <strong>{stats.quotes}</strong>
        </article>

        <article>
          <Users size={20} />
          <span>Em acompanhamento</span>
          <strong>{stats.assigned}</strong>
        </article>
      </div>

      {/* NAVEGAÇÃO */}

      <nav className="lab-admin-nav">
        <button
          type="button"
          className={
            activeSection === "requests" ? "active" : ""
          }
          onClick={() => setActiveSection("requests")}
        >
          <ClipboardList size={17} />
          Pedidos
        </button>

        <button
          type="button"
          className={
            activeSection === "technicians" ? "active" : ""
          }
          onClick={() => setActiveSection("technicians")}
        >
          <Users size={17} />
          Técnicos
        </button>

        <button
          type="button"
          className={
            activeSection === "catalog" ? "active" : ""
          }
          onClick={() => setActiveSection("catalog")}
        >
          <FlaskConical size={17} />
          Catálogo
        </button>

        <button
          type="button"
          className="lab-admin-refresh"
          onClick={loadData}
          disabled={loading}
          title="Atualizar dados"
        >
          <RefreshCw
            size={17}
            className={loading ? "lab-admin-spin" : ""}
          />
        </button>
      </nav>

      {/* MENSAGENS */}

      {error && (
        <div className="lab-admin-alert error">
          {error}
        </div>
      )}

      {success && (
        <div className="lab-admin-alert success">
          <CheckCircle2 size={17} />
          {success}
        </div>
      )}

      {/* ======================================
          SECÇÃO DE PEDIDOS
      ====================================== */}

      {activeSection === "requests" && (
        <section className="lab-admin-section">

          <div className="lab-admin-section-heading">
            <div>
              <span className="lab-admin-eyebrow">
                OPERAÇÕES
              </span>

              <h3>Pedidos dos pacientes</h3>
            </div>

            <span>
              {filteredRequests.length} pedido(s)
            </span>
          </div>

          <div className="lab-admin-filters">
            <label className="lab-admin-search">
              <Search size={17} />

              <input
                value={search}
                onChange={event =>
                  setSearch(event.target.value)
                }
                placeholder="Pesquisar paciente, exame ou pedido..."
              />
            </label>

            <select
              value={statusFilter}
              onChange={event =>
                setStatusFilter(event.target.value)
              }
            >
              <option value="">Todos os estados</option>

              {Object.entries(STATUS_LABELS).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                )
              )}
            </select>
          </div>

          {loading ? (
            <div className="lab-admin-empty">
              A carregar pedidos...
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="lab-admin-empty">
              <Activity size={26} />
              <p>
                Não existem pedidos para apresentar.
              </p>
            </div>
          ) : (
            <div className="lab-admin-request-list">

              {filteredRequests.map(request => {
                const requestId = getId(request.id);

                const quoteExams = (request.exams || []).filter(
                  exam => exam.pricingType === "quote"
                );

                const form = assignForms[requestId] || {};
                const quoteForm = quoteForms[requestId] || {};

                const canQuote =
                  quoteExams.length > 0 &&
                  [
                    "pending_review",
                    "quote_sent"
                  ].includes(request.status);

                const canAssign = [
                  "pending_review",
                  "awaiting_confirmation",
                  "scheduled",
                  "technician_assigned"
                ].includes(request.status) &&
                  (
                    !quoteExams.length ||
                    Boolean(request.quoteAcceptedAt)
                  );

                return (
                  <article
                    className="lab-admin-request"
                    key={requestId}
                  >

                    <div className="lab-admin-request-top">
                      <div>
                        <strong>
                          Pedido #
                          {String(requestId)
                            .slice(-7)
                            .toUpperCase()}
                        </strong>

                        <span>
                          {request.patient?.name || "Paciente"}

                          {request.patient?.email
                            ? ` · ${request.patient.email}`
                            : ""}
                        </span>
                      </div>

                      <span
                        className={`lab-admin-status status-${request.status}`}
                      >
                        {STATUS_LABELS[request.status] ||
                          request.status}
                      </span>
                    </div>

                    <div className="lab-admin-request-meta">
                      <span>
                        <CalendarDays size={15} />

                        Pretendido:{" "}
                        {dateInputValue(request.requestedDate) || "—"}

                        {" · "}
                        {request.requestedPeriod || "—"}
                      </span>

                      <span>
                        {request.serviceMode === "home_collection"
                          ? "Recolha ao domicílio"
                          : "Visita ao laboratório"}
                      </span>
                    </div>

                    <div className="lab-admin-exam-list">
                      {(request.exams || []).map(
                        (exam, index) => (
                          <div
                            key={`${exam.name}-${index}`}
                          >
                            <span>{exam.name}</span>

                            <strong>
                              {exam.pricingType === "fixed"
                                ? money(exam.unitPrice)
                                : exam.quotedPrice
                                  ? money(exam.quotedPrice)
                                  : "Sob orçamento"}
                            </strong>
                          </div>
                        )
                      )}
                    </div>

                    {request.serviceMode === "home_collection" && (
                      <div className="lab-admin-address">
                        <strong>Local de recolha:</strong>
                        <span>
                          {formatAddress(request.address)}
                        </span>
                      </div>
                    )}

                    <div className="lab-admin-contact">
                      <span>
                        Contacto: {request.contactPhone || "—"}
                      </span>

                      {request.patientNote && (
                        <span>
                          Observação: {request.patientNote}
                        </span>
                      )}
                    </div>

                    {/* ORÇAMENTO */}

                    {canQuote && (
                      <div className="lab-admin-action-box">
                        <h4>Preparar orçamento</h4>

                        {quoteExams.map(exam => {
                          const examId = getId(exam.exam);

                          return (
                            <label key={examId}>
                              <span>{exam.name}</span>

                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={
                                  quoteForm.prices?.[examId] ?? ""
                                }
                                onChange={event =>
                                  updateQuotePrice(
                                    requestId,
                                    examId,
                                    event.target.value
                                  )
                                }
                                placeholder="Preço em Kz"
                              />
                            </label>
                          );
                        })}

                        <label>
                          <span>Taxa de recolha (Kz)</span>

                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={
                              quoteForm.collectionFee ??
                              request.collectionFee ??
                              0
                            }
                            onChange={event =>
                              updateQuoteField(
                                requestId,
                                "collectionFee",
                                event.target.value
                              )
                            }
                          />
                        </label>

                        <label className="lab-admin-message-field">
                          <span>Mensagem ao paciente</span>

                          <textarea
                            rows={2}
                            maxLength={1000}
                            value={quoteForm.message ?? ""}
                            onChange={event =>
                              updateQuoteField(
                                requestId,
                                "message",
                                event.target.value
                              )
                            }
                            placeholder="Informações adicionais sobre o orçamento..."
                          />
                        </label>

                        <button
                          type="button"
                          className="lab-admin-primary"
                          disabled={savingId === requestId}
                          onClick={() => sendQuote(request)}
                        >
                          <Send size={16} />

                          {savingId === requestId
                            ? "A enviar..."
                            : "Enviar orçamento"}
                        </button>
                      </div>
                    )}

                    {/* ATRIBUIÇÃO DE TÉCNICO */}

                    {canAssign && (
                      <div className="lab-admin-action-box">
                        <h4>
                          Confirmar marcação e atribuir técnico
                        </h4>

                        {request.status === "technician_assigned" && (
                          <p className="lab-admin-hint">
                            Este pedido já tem técnico atribuído.
                            Uma nova atribuição substituirá a anterior.
                          </p>
                        )}

                        <div className="lab-admin-assign-grid">
                          <label>
                            Técnico responsável

                            <select
                              value={form.technicianId || ""}
                              onChange={event =>
                                updateAssignField(
                                  requestId,
                                  "technicianId",
                                  event.target.value
                                )
                              }
                            >
                              <option value="">
                                Selecionar técnico
                              </option>

                              {technicians.map(technician => (
                                <option
                                  key={getId(technician._id)}
                                  value={getId(technician._id)}
                                >
                                  {technician.user?.name || "Técnico"}

                                  {technician.employeeCode
                                    ? ` · ${technician.employeeCode}`
                                    : ""}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label>
                            Data confirmada

                            <input
                              type="date"
                              min={dateInputValue(new Date())}
                              value={
                                form.confirmedDate ??
                                dateInputValue(
                                  request.confirmedDate ||
                                  request.requestedDate
                                )
                              }
                              onChange={event =>
                                updateAssignField(
                                  requestId,
                                  "confirmedDate",
                                  event.target.value
                                )
                              }
                            />
                          </label>

                          <label>
                            Período confirmado

                            <select
                              value={
                                form.confirmedPeriod ??
                                request.confirmedPeriod ??
                                request.requestedPeriod ??
                                ""
                              }
                              onChange={event =>
                                updateAssignField(
                                  requestId,
                                  "confirmedPeriod",
                                  event.target.value
                                )
                              }
                            >
                              <option value="">
                                Selecionar período
                              </option>

                              {PERIODS.map(period => (
                                <option
                                  key={period.value}
                                  value={period.value}
                                >
                                  {period.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label>
                            Taxa de recolha (Kz)

                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={
                                form.collectionFee ??
                                request.collectionFee ??
                                0
                              }
                              onChange={event =>
                                updateAssignField(
                                  requestId,
                                  "collectionFee",
                                  event.target.value
                                )
                              }
                            />
                          </label>
                        </div>

                        <button
                          type="button"
                          className="lab-admin-primary"
                          disabled={
                            savingId === requestId ||
                            technicians.length === 0
                          }
                          onClick={() =>
                            assignTechnician(request)
                          }
                        >
                          <CheckCircle2 size={16} />

                          {savingId === requestId
                            ? "A guardar..."
                            : "Confirmar e atribuir técnico"}
                        </button>

                        {technicians.length === 0 && (
                          <p className="lab-admin-hint">
                            Ainda não existem técnicos ativos registados.
                          </p>
                        )}
                      </div>
                    )}

                                        {!canQuote && !canAssign && (
                      <div className="lab-admin-current-status">
                        <strong>Estado atual:</strong>{" "}
                        {STATUS_LABELS[request.status] ||
                          request.status}

                        {request.technician?.user?.name && (
                          <span>
                            {" · Técnico: "}
                            {request.technician.user.name}
                          </span>
                        )}

                        {request.confirmedDate && (
                          <span>
                            {" · Data confirmada: "}
                            {dateInputValue(request.confirmedDate)}
                          </span>
                        )}
                      </div>
                    )}

                    {/* GESTÃO DE RESULTADOS LABORATORIAIS */}

                    {[
                      "processing",
                      "results_available"
                    ].includes(request.status) && (
                      <HealthLaboratoryResultsAdmin
                        request={request}
                        onUpdated={loadData}
                      />
                    )}

                  </article>
                );
              })}

            </div>
          )}
        </section>
      )}

      {/* ======================================
          SECÇÃO DE TÉCNICOS
      ====================================== */}

      {activeSection === "technicians" && (
        <HealthLaboratoryTechnicians />
      )}

      {/* ======================================
          SECÇÃO DO CATÁLOGO
      ====================================== */}

      {activeSection === "catalog" && (
        <section className="lab-admin-section">

          <div className="lab-admin-section-heading">
            <div>
              <span className="lab-admin-eyebrow">
                GESTÃO DE SERVIÇOS
              </span>

              <h3>Catálogo de exames</h3>
            </div>

            <button
              type="button"
              className="lab-admin-primary"
              onClick={openCreateExamForm}
            >
              <Plus size={17} />
              Novo exame
            </button>
          </div>

          {/* INDICADORES DO CATÁLOGO */}

          <div className="lab-catalog-stats">
            <article>
              <span>Total de exames</span>
              <strong>{catalogStats.total}</strong>
            </article>

            <article>
              <span>Exames ativos</span>
              <strong>{catalogStats.active}</strong>
            </article>

            <article>
              <span>Exames inativos</span>
              <strong>{catalogStats.inactive}</strong>
            </article>

            <article>
              <span>Preço fixo</span>
              <strong>{catalogStats.fixed}</strong>
            </article>
          </div>

          {/* FORMULÁRIO DE CRIAÇÃO E EDIÇÃO */}

          {showExamForm && (
            <form
              className="lab-catalog-form"
              onSubmit={saveExam}
            >
              <div className="lab-catalog-form-heading">
                <div>
                  <span className="lab-admin-eyebrow">
                    {editingExamId
                      ? "ATUALIZAÇÃO DO CATÁLOGO"
                      : "NOVO SERVIÇO LABORATORIAL"}
                  </span>

                  <h3>
                    {editingExamId
                      ? "Editar exame"
                      : "Adicionar exame"}
                  </h3>
                </div>

                <button
                  type="button"
                  className="lab-catalog-close"
                  onClick={closeExamForm}
                  disabled={savingExam}
                  title="Fechar formulário"
                >
                  <X size={19} />
                </button>
              </div>

              <div className="lab-catalog-form-grid">

                <label>
                  Nome do exame *

                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={examForm.name}
                    onChange={event =>
                      updateExamField("name", event.target.value)
                    }
                    placeholder="Ex.: Hemograma completo"
                  />
                </label>

                <label>
                  Categoria *

                  <input
                    type="text"
                    required
                    maxLength={100}
                    list="lab-exam-categories"
                    value={examForm.category}
                    onChange={event =>
                      updateExamField("category", event.target.value)
                    }
                    placeholder="Ex.: Hematologia"
                  />

                  <datalist id="lab-exam-categories">
                    {catalogCategories.map(category => (
                      <option
                        key={category}
                        value={category}
                      />
                    ))}
                  </datalist>
                </label>

                <label className="lab-catalog-full">
                  Descrição

                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={examForm.description}
                    onChange={event =>
                      updateExamField(
                        "description",
                        event.target.value
                      )
                    }
                    placeholder="Descreve brevemente o exame e a sua finalidade..."
                  />
                </label>

                <label>
                  Modelo de preço *

                  <select
                    value={examForm.pricingType}
                    onChange={event => {
                      const pricingType = event.target.value;

                      setExamForm(current => ({
                        ...current,
                        pricingType,
                        price:
                          pricingType === "quote"
                            ? ""
                            : current.price
                      }));
                    }}
                  >
                    <option value="fixed">
                      Preço fixo
                    </option>

                    <option value="quote">
                      Sob orçamento
                    </option>
                  </select>
                </label>

                {examForm.pricingType === "fixed" && (
                  <label>
                    Preço em Kwanzas (Kz) *

                    <input
                      type="number"
                      required
                      min="1"
                      step="1"
                      value={examForm.price}
                      onChange={event =>
                        updateExamField("price", event.target.value)
                      }
                      placeholder="Ex.: 15000"
                    />
                  </label>
                )}

                <label className="lab-catalog-full">
                  Instruções de preparação

                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={examForm.preparationInstructions}
                    onChange={event =>
                      updateExamField(
                        "preparationInstructions",
                        event.target.value
                      )
                    }
                    placeholder="Indica se é necessário jejum ou outra preparação. Confirma as instruções clínicas aplicáveis."
                  />
                </label>

                {editingExamId && (
                  <label className="lab-catalog-active lab-catalog-full">
                    <input
                      type="checkbox"
                      checked={examForm.isActive}
                      onChange={event =>
                        updateExamField(
                          "isActive",
                          event.target.checked
                        )
                      }
                    />

                    Exame disponível para os pacientes
                  </label>
                )}

              </div>

              <div className="lab-catalog-form-actions">
                <button
                  type="button"
                  className="lab-catalog-secondary"
                  onClick={closeExamForm}
                  disabled={savingExam}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="lab-admin-primary"
                  disabled={savingExam}
                >
                  <Save size={17} />

                  {savingExam
                    ? "A guardar..."
                    : editingExamId
                      ? "Guardar alterações"
                      : "Adicionar ao catálogo"}
                </button>
              </div>
            </form>
          )}

          {/* PESQUISA E FILTROS */}

          <div className="lab-catalog-toolbar">

            <label className="lab-admin-search">
              <Search size={17} />

              <input
                value={catalogSearch}
                onChange={event =>
                  setCatalogSearch(event.target.value)
                }
                placeholder="Pesquisar exames..."
              />
            </label>

            <select
              value={catalogCategory}
              onChange={event =>
                setCatalogCategory(event.target.value)
              }
            >
              <option value="">
                Todas as categorias
              </option>

              {catalogCategories.map(category => (
                <option
                  key={category}
                  value={category}
                >
                  {category}
                </option>
              ))}
            </select>

            <select
              value={catalogStatus}
              onChange={event =>
                setCatalogStatus(event.target.value)
              }
            >
              <option value="all">
                Todos os estados
              </option>

              <option value="active">
                Apenas ativos
              </option>

              <option value="inactive">
                Apenas inativos
              </option>
            </select>

          </div>

          {/* LISTA DE EXAMES */}

          {loading ? (
            <div className="lab-admin-empty">
              A carregar catálogo...
            </div>
          ) : filteredExams.length === 0 ? (
            <div className="lab-admin-empty">
              <FlaskConical size={27} />

              <p>
                {exams.length === 0
                  ? "Ainda não existem exames registados."
                  : "Nenhum exame corresponde aos filtros selecionados."}
              </p>

              {exams.length === 0 && (
                <button
                  type="button"
                  className="lab-admin-primary"
                  onClick={openCreateExamForm}
                >
                  <Plus size={17} />
                  Registar primeiro exame
                </button>
              )}
            </div>
          ) : (
            <div className="lab-admin-catalog-list">

              {filteredExams.map(exam => {
                const examId = getId(exam.id || exam._id);
                const isActive = exam.isActive !== false;

                return (
                  <article key={examId}>

                    <div className="lab-catalog-exam-main">

                      <div className="lab-catalog-exam-title">
                        <strong>{exam.name}</strong>

                        <span
                          className={
                            isActive
                              ? "catalog-active"
                              : "catalog-inactive"
                          }
                        >
                          {isActive ? "Ativo" : "Inativo"}
                        </span>
                      </div>

                      <span>
                        <Tag
                          size={13}
                          style={{
                            display: "inline",
                            verticalAlign: "middle"
                          }}
                        />
                        {" "}
                        {exam.category || "Geral"}
                      </span>

                      {exam.description && (
                        <p>{exam.description}</p>
                      )}

                      {exam.preparationInstructions && (
                        <small>
                          Preparação:{" "}
                          {exam.preparationInstructions}
                        </small>
                      )}

                      <strong className="lab-catalog-price">
                        {exam.pricingType === "fixed"
                          ? money(exam.price)
                          : "Sob orçamento"}
                      </strong>
                    </div>

                    <div className="lab-catalog-actions">

                      <button
                        type="button"
                        onClick={() => openEditExamForm(exam)}
                        disabled={Boolean(savingId)}
                        title="Editar exame"
                      >
                        <Pencil size={15} />
                        Editar
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleExamStatus(exam)}
                        disabled={savingId === examId}
                        title={
                          isActive
                            ? "Desativar exame"
                            : "Ativar exame"
                        }
                      >
                        <Power size={15} />

                        {savingId === examId
                          ? "A guardar..."
                          : isActive
                            ? "Desativar"
                            : "Ativar"}
                      </button>

                    </div>
                  </article>
                );
              })}

            </div>
          )}

          <p className="lab-admin-hint">
            Os exames inativos deixam de estar disponíveis para
            novos pedidos dos pacientes. Os registos anteriores
            não são eliminados.
          </p>

        </section>
      )}

    </div>
  );
}

export default HealthLaboratoryAdmin;
