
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
  UserRound,
  Users
} from "lucide-react";

import { healthLaboratoryAPI } from "../services/api";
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

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [requestData, technicianData, examData] =
        await Promise.all([
          healthLaboratoryAPI.getAdminRequests(),
          healthLaboratoryAPI.getTechnicians(),
          healthLaboratoryAPI.getExams()
        ]);

      setRequests(requestData.requests || []);
      setTechnicians(technicianData.technicians || []);
      setExams(examData.exams || []);
    } catch (err) {
      setError(err.message || "Não foi possível carregar os dados.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
    pending: requests.filter(r =>
      ["pending_review", "awaiting_confirmation"].includes(r.status)
    ).length,
    quotes: requests.filter(r => r.status === "quote_sent").length,
    assigned: requests.filter(r =>
      [
        "technician_assigned",
        "on_the_way",
        "collected",
        "processing"
      ].includes(r.status)
    ).length
  }), [requests]);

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

    if (prices.some(item => !item.examId || item.price <= 0)) {
      setError("Indica um preço válido para cada exame especial.");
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
      setError(err.message || "Não foi possível enviar o orçamento.");
    } finally {
      setSavingId("");
    }
  };

  const assignTechnician = async request => {
    const requestId = getId(request.id);
    const form = assignForms[requestId] || {};

    if (!form.technicianId || !form.confirmedDate || !form.confirmedPeriod) {
      setError("Seleciona o técnico, a data e o período.");
      setSuccess("");
      return;
    }

    setSavingId(requestId);
    setError("");
    setSuccess("");

    try {
      await healthLaboratoryAPI.assignTechnician(
        requestId,
        form.technicianId,
        {
          confirmedDate: form.confirmedDate,
          confirmedPeriod: form.confirmedPeriod,
          collectionFee: Number(form.collectionFee || 0)
        }
      );

      setSuccess("Técnico atribuído e marcação confirmada.");
      await loadData();
    } catch (err) {
      setError(err.message || "Não foi possível atribuir o técnico.");
    } finally {
      setSavingId("");
    }
  };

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

      <nav className="lab-admin-nav">
        <button
          type="button"
          className={activeSection === "requests" ? "active" : ""}
          onClick={() => setActiveSection("requests")}
        >
          <ClipboardList size={17} />
          Pedidos
        </button>

        <button
          type="button"
          className={activeSection === "technicians" ? "active" : ""}
          onClick={() => setActiveSection("technicians")}
        >
          <Users size={17} />
          Técnicos
        </button>

        <button
          type="button"
          className={activeSection === "catalog" ? "active" : ""}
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
          <RefreshCw size={17} className={loading ? "lab-admin-spin" : ""} />
        </button>
      </nav>

      {error && (
        <div className="lab-admin-alert error">{error}</div>
      )}

      {success && (
        <div className="lab-admin-alert success">
          <CheckCircle2 size={17} />
          {success}
        </div>
      )}

      {activeSection === "requests" && (
        <section className="lab-admin-section">
          <div className="lab-admin-section-heading">
            <div>
              <span className="lab-admin-eyebrow">OPERAÇÕES</span>
              <h3>Pedidos dos pacientes</h3>
            </div>
            <span>{filteredRequests.length} pedido(s)</span>
          </div>

          <div className="lab-admin-filters">
            <label className="lab-admin-search">
              <Search size={17} />
              <input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Pesquisar paciente, exame ou pedido..."
              />
            </label>

            <select
              value={statusFilter}
              onChange={event => setStatusFilter(event.target.value)}
            >
              <option value="">Todos os estados</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="lab-admin-empty">A carregar pedidos...</div>
          ) : filteredRequests.length === 0 ? (
            <div className="lab-admin-empty">
              <Activity size={26} />
              <p>Não existem pedidos para apresentar.</p>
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
                  ["pending_review", "quote_sent"].includes(request.status);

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
                  <article className="lab-admin-request" key={requestId}>
                    <div className="lab-admin-request-top">
                      <div>
                        <strong>
                          Pedido #{String(requestId).slice(-7).toUpperCase()}
                        </strong>
                        <span>
                          {request.patient?.name || "Paciente"}
                          {request.patient?.email
                            ? ` · ${request.patient.email}`
                            : ""}
                        </span>
                      </div>

                      <span className={`lab-admin-status status-${request.status}`}>
                        {STATUS_LABELS[request.status] || request.status}
                      </span>
                    </div>

                    <div className="lab-admin-request-meta">
                      <span>
                        <CalendarDays size={15} />
                        Pretendido: {dateInputValue(request.requestedDate) || "—"}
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
                      {(request.exams || []).map((exam, index) => (
                        <div key={`${exam.name}-${index}`}>
                          <span>{exam.name}</span>
                          <strong>
                            {exam.pricingType === "fixed"
                              ? money(exam.unitPrice)
                              : exam.quotedPrice
                                ? money(exam.quotedPrice)
                                : "Sob orçamento"}
                          </strong>
                        </div>
                      ))}
                    </div>

                    {request.serviceMode === "home_collection" && (
                      <div className="lab-admin-address">
                        <strong>Local de recolha:</strong>
                        <span>{formatAddress(request.address)}</span>
                      </div>
                    )}

                    <div className="lab-admin-contact">
                      <span>Contacto: {request.contactPhone || "—"}</span>
                      {request.patientNote && (
                        <span>Observação: {request.patientNote}</span>
                      )}
                    </div>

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
                                value={quoteForm.prices?.[examId] ?? ""}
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
                            value={quoteForm.collectionFee ?? request.collectionFee ?? 0}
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

                    {canAssign && (
                      <div className="lab-admin-action-box">
                        <h4>Confirmar marcação e atribuir técnico</h4>

                        {request.status === "technician_assigned" && (
                          <p className="lab-admin-hint">
                            Este pedido já tem técnico atribuído. Uma nova
                            atribuição substituirá a anterior.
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
                              <option value="">Selecionar técnico</option>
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
                                dateInputValue(request.confirmedDate || request.requestedDate)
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
                              <option value="">Selecionar período</option>
                              {PERIODS.map(period => (
                                <option key={period.value} value={period.value}>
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
                          disabled={savingId === requestId || technicians.length === 0}
                          onClick={() => assignTechnician(request)}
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
                        {STATUS_LABELS[request.status] || request.status}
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
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeSection === "technicians" && (
        <section className="lab-admin-section">
          <div className="lab-admin-section-heading">
            <div>
              <span className="lab-admin-eyebrow">EQUIPA</span>
              <h3>Técnicos de laboratório</h3>
            </div>
            <span>{technicians.length} técnico(s) ativo(s)</span>
          </div>

          {technicians.length === 0 ? (
            <div className="lab-admin-empty">
              Ainda não existem técnicos ativos registados.
            </div>
          ) : (
            <div className="lab-admin-technician-grid">
              {technicians.map(technician => (
                <article key={getId(technician._id)}>
                  <div className="lab-admin-technician-icon">
                    <UserRound size={22} />
                  </div>
                  <div>
                    <strong>{technician.user?.name || "Técnico"}</strong>
                    <span>{technician.user?.email || "Sem e-mail"}</span>
                    <span>
                      Código: {technician.employeeCode || "Não definido"}
                    </span>
                    <span>
                      Telefone: {technician.phone || "Não definido"}
                    </span>
                    {technician.serviceAreas?.length > 0 && (
                      <span>
                        Áreas: {technician.serviceAreas.join(", ")}
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          <p className="lab-admin-hint">
            O registo de novos técnicos exige selecionar uma conta de
            utilizador existente. Vamos integrar essa seleção com a gestão
            de utilizadores numa etapa própria, para evitar atribuições
            a contas incorretas.
          </p>
        </section>
      )}

      {activeSection === "catalog" && (
        <section className="lab-admin-section">
          <div className="lab-admin-section-heading">
            <div>
              <span className="lab-admin-eyebrow">SERVIÇOS</span>
              <h3>Catálogo de exames</h3>
            </div>
            <span>{exams.length} exame(s) ativos</span>
          </div>

          {exams.length === 0 ? (
            <div className="lab-admin-empty">
              Ainda não existem exames ativos no catálogo.
            </div>
          ) : (
            <div className="lab-admin-catalog-list">
              {exams.map(exam => (
                <article key={getId(exam.id || exam._id)}>
                  <div>
                    <strong>{exam.name}</strong>
                    <span>{exam.category || "Geral"}</span>
                    {exam.description && <p>{exam.description}</p>}
                    {exam.preparationInstructions && (
                      <small>
                        Preparação: {exam.preparationInstructions}
                      </small>
                    )}
                  </div>
                  <strong>
                    {exam.pricingType === "fixed"
                      ? money(exam.price)
                      : "Sob orçamento"}
                  </strong>
                </article>
              ))}
            </div>
          )}

          <p className="lab-admin-hint">
            A consulta do catálogo está disponível aqui. A criação e edição
            de exames será acrescentada numa etapa seguinte, com formulário
            administrativo próprio.
          </p>
        </section>
      )}
    </div>
  );
}

export default HealthLaboratoryAdmin;
