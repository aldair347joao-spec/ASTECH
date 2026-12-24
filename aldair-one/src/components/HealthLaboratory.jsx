
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  FlaskConical,
  Home,
  MapPin,
  RefreshCw,
  Search,
  ShoppingBag
} from "lucide-react";

import { healthLaboratoryAPI } from "../services/api";
import "./HealthLaboratory.css";

const PERIODS = [
  { value: "08-10", label: "08h–10h" },
  { value: "10-12", label: "10h–12h" },
  { value: "13-15", label: "13h–15h" },
  { value: "15-17", label: "15h–17h" }
];

const STATUS_LABELS = {
  pending_review: "Em análise",
  quote_sent: "Orçamento enviado",
  awaiting_confirmation: "A aguardar confirmação",
  scheduled: "Agendado",
  technician_assigned: "Técnico atribuído",
  on_the_way: "Técnico a caminho",
  collected: "Amostra recolhida",
  processing: "Em processamento",
  results_available: "Resultados disponíveis",
  cancelled: "Cancelado",
  rejected: "Não aceite"
};

const money = value =>
  new Intl.NumberFormat("pt-AO", {
    style: "currency",
    currency: "AOA",
    maximumFractionDigits: 0
  }).format(Number(value || 0));

const dateLabel = value => {
  if (!value) return "Por confirmar";

  return new Intl.DateTimeFormat("pt-AO", {
    dateStyle: "medium"
  }).format(new Date(value));
};

function HealthLaboratory() {
  const [exams, setExams] = useState([]);
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState([]);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Todas");

  const [serviceMode, setServiceMode] = useState("home_collection");
  const [requestedDate, setRequestedDate] = useState("");
  const [requestedPeriod, setRequestedPeriod] = useState("08-10");

  const [address, setAddress] = useState({
    province: "Luanda",
    municipality: "",
    neighborhood: "",
    street: "",
    reference: ""
  });

  const [contactPhone, setContactPhone] = useState("");
  const [patientNote, setPatientNote] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [acceptingQuote, setAcceptingQuote] = useState(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Africa/Luanda"
  });

  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      const [examData, requestData] = await Promise.all([
        healthLaboratoryAPI.getExams(),
        healthLaboratoryAPI.getMyRequests()
      ]);

      setExams(examData.exams || []);
      setRequests(requestData.requests || []);
    } catch (err) {
      setError(
        err.message || "Não foi possível carregar o laboratório."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const categories = useMemo(() => {
    return [
      "Todas",
      ...new Set(
        exams.map(exam => exam.category).filter(Boolean)
      )
    ];
  }, [exams]);

  const filteredExams = useMemo(() => {
    return exams.filter(exam => {
      const matchesCategory =
        category === "Todas" || exam.category === category;

      const term = search.trim().toLocaleLowerCase("pt");

      const matchesSearch =
        !term ||
        exam.name?.toLocaleLowerCase("pt").includes(term) ||
        exam.description?.toLocaleLowerCase("pt").includes(term);

      return matchesCategory && matchesSearch;
    });
  }, [exams, category, search]);

  const chosenExams = exams.filter(exam =>
    selected.includes(String(exam.id))
  );

  const fixedTotal = chosenExams.reduce((sum, exam) => {
    return sum + (
      exam.pricingType === "fixed"
        ? Number(exam.price || 0)
        : 0
    );
  }, 0);

  const hasQuote = chosenExams.some(
    exam => exam.pricingType === "quote"
  );

  const toggleExam = id => {
    setSelected(current =>
      current.includes(String(id))
        ? current.filter(item => item !== String(id))
        : [...current, String(id)]
    );
  };

  const updateAddress = (field, value) => {
    setAddress(current => ({
      ...current,
      [field]: value
    }));
  };

  const submitRequest = async event => {
    event.preventDefault();

    setError("");
    setNotice("");

    if (!selected.length) {
      setError("Seleciona pelo menos um exame.");
      return;
    }

    if (!requestedDate || !requestedPeriod || !contactPhone.trim()) {
      setError("Preenche a data, o período e o contacto telefónico.");
      return;
    }

    if (requestedDate < today) {
      setError("A data pretendida não pode estar no passado.");
      return;
    }

    if (
      serviceMode === "home_collection" &&
      (!address.municipality.trim() ||
        !address.neighborhood.trim())
    ) {
      setError(
        "Para recolha ao domicílio, indica o município e o bairro."
      );
      return;
    }

    setSubmitting(true);

    try {
      const result = await healthLaboratoryAPI.createRequest({
        examIds: selected,
        serviceMode,
        requestedDate,
        requestedPeriod,
        address:
          serviceMode === "home_collection"
            ? address
            : {},
        contactPhone: contactPhone.trim(),
        patientNote: patientNote.trim()
      });

      setNotice(
        result.message || "Pedido enviado com sucesso."
      );

      setSelected([]);
      setPatientNote("");

      await loadData();
    } catch (err) {
      setError(
        err.message || "Não foi possível enviar o pedido."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const acceptQuote = async requestId => {
    setError("");
    setNotice("");
    setAcceptingQuote(requestId);

    try {
      const result =
        await healthLaboratoryAPI.acceptQuote(requestId);

      setNotice(
        result.message || "Orçamento aceite com sucesso."
      );

      await loadData();
    } catch (err) {
      setError(
        err.message || "Não foi possível aceitar o orçamento."
      );
    } finally {
      setAcceptingQuote(null);
    }
  };

  if (loading) {
    return (
      <div className="lab-loading">
        <RefreshCw className="lab-spin" />
        A carregar o laboratório...
      </div>
    );
  }

  return (
    <div className="lab-page">

      <section className="lab-hero">
        <div className="lab-hero-icon">
          <FlaskConical size={28} />
        </div>

        <div>
          <span className="lab-eyebrow">
            ALDAIR ONE · TELE SAÚDE
          </span>

          <h2>Laboratório de Análises</h2>

          <p>
            Solicita os teus exames, escolhe onde pretendes
            realizar a recolha e acompanha cada etapa até
            à disponibilização dos resultados.
          </p>
        </div>
      </section>

      {error && (
        <div className="lab-alert error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="lab-alert success" role="status">
          <CheckCircle2 size={18} />
          {notice}
        </div>
      )}

      {/* CATÁLOGO */}

      <section className="lab-section">
        <div className="lab-section-heading">
          <div>
            <span className="lab-eyebrow">CATÁLOGO</span>
            <h3>Escolhe os teus exames</h3>
          </div>

          <span className="lab-count">
            {exams.length} exames disponíveis
          </span>
        </div>

        <div className="lab-filters">
          <label className="lab-search">
            <Search size={17} />

            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Pesquisar exame..."
            />
          </label>

          <select
            value={category}
            onChange={event => setCategory(event.target.value)}
            aria-label="Filtrar por categoria"
          >
            {categories.map(item => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        {filteredExams.length === 0 ? (
          <div className="lab-empty">
            <FlaskConical size={26} />
            <p>Não encontrámos exames com esses critérios.</p>
          </div>
        ) : (
          <div className="lab-exam-grid">
            {filteredExams.map(exam => {
              const active = selected.includes(String(exam.id));

              return (
                <button
                  type="button"
                  key={exam.id}
                  className={`lab-exam-card ${
                    active ? "selected" : ""
                  }`}
                  onClick={() => toggleExam(exam.id)}
                  aria-pressed={active}
                >
                  <span className="lab-exam-check">
                    {active
                      ? <CheckCircle2 size={19} />
                      : <FlaskConical size={19} />
                    }
                  </span>

                  <span className="lab-exam-category">
                    {exam.category || "Geral"}
                  </span>

                  <strong>{exam.name}</strong>

                  {exam.description && (
                    <span className="lab-exam-description">
                      {exam.description}
                    </span>
                  )}

                  <span className="lab-exam-price">
                    {exam.pricingType === "fixed"
                      ? money(exam.price)
                      : "Preço sob orçamento"
                    }
                  </span>

                  {exam.preparationInstructions && (
                    <span className="lab-preparation">
                      Preparação: {exam.preparationInstructions}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* NOVO PEDIDO */}

      <form
        className="lab-section lab-request-form"
        onSubmit={submitRequest}
      >
        <div className="lab-section-heading">
          <div>
            <span className="lab-eyebrow">NOVO PEDIDO</span>
            <h3>Como pretendes realizar os exames?</h3>
          </div>

          <ShoppingBag size={22} />
        </div>

        <div className="lab-mode-grid">
          <button
            type="button"
            className={`lab-mode-card ${
              serviceMode === "home_collection" ? "active" : ""
            }`}
            onClick={() => setServiceMode("home_collection")}
          >
            <Home size={22} />
            <strong>Recolha ao domicílio</strong>
            <span>
              Um técnico desloca-se até à tua morada.
            </span>
          </button>

          <button
            type="button"
            className={`lab-mode-card ${
              serviceMode === "laboratory_visit" ? "active" : ""
            }`}
            onClick={() => setServiceMode("laboratory_visit")}
          >
            <MapPin size={22} />
            <strong>Visitar o laboratório</strong>
            <span>
              Deslocas-te às instalações do laboratório.
            </span>
          </button>
        </div>

        <div className="lab-form-grid">
          <label>
            Data pretendida

            <input
              type="date"
              min={today}
              value={requestedDate}
              onChange={event =>
                setRequestedDate(event.target.value)
              }
              required
            />
          </label>

          <label>
            Período

            <select
              value={requestedPeriod}
              onChange={event =>
                setRequestedPeriod(event.target.value)
              }
            >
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
            Telefone de contacto

            <input
              type="tel"
              value={contactPhone}
              onChange={event =>
                setContactPhone(event.target.value)
              }
              placeholder="Ex.: 9XXXXXXXX"
              required
            />
          </label>
        </div>

        {serviceMode === "home_collection" && (
          <div className="lab-address-block">
            <h4>
              <MapPin size={17} />
              Endereço para recolha
            </h4>

            <div className="lab-form-grid">
              <label>
                Província

                <input
                  value={address.province}
                  onChange={event =>
                    updateAddress("province", event.target.value)
                  }
                  required
                />
              </label>

              <label>
                Município

                <input
                  value={address.municipality}
                  onChange={event =>
                    updateAddress("municipality", event.target.value)
                  }
                  required
                />
              </label>

              <label>
                Bairro

                <input
                  value={address.neighborhood}
                  onChange={event =>
                    updateAddress("neighborhood", event.target.value)
                  }
                  required
                />
              </label>

              <label>
                Rua / Avenida

                <input
                  value={address.street}
                  onChange={event =>
                    updateAddress("street", event.target.value)
                  }
                />
              </label>

              <label className="lab-full">
                Ponto de referência

                <input
                  value={address.reference}
                  onChange={event =>
                    updateAddress("reference", event.target.value)
                  }
                  placeholder="Indica um local próximo."
                />
              </label>
            </div>
          </div>
        )}

        <label className="lab-note-label">
          Observações (opcional)

          <textarea
            value={patientNote}
            onChange={event =>
              setPatientNote(event.target.value)
            }
            rows={3}
            maxLength={1000}
            placeholder="Informações importantes para a equipa do laboratório."
          />
        </label>

        <div className="lab-submit-row">
          <div className="lab-total">
            <span>
              {selected.length} exame(s) selecionado(s)
            </span>

            <strong>
              {hasQuote
                ? `${money(fixedTotal)} + orçamento`
                : money(fixedTotal)
              }
            </strong>

            <small>
              {hasQuote
                ? "Os exames especiais terão orçamento enviado para aprovação."
                : "A confirmação final será feita pela equipa."
              }
            </small>
          </div>

          <button
            type="submit"
            className="lab-primary-button"
            disabled={submitting || !selected.length}
          >
            {submitting ? "A enviar..." : "Enviar pedido"}
          </button>
        </div>
      </form>

      {/* PEDIDOS DO PACIENTE */}

      <section className="lab-section">
        <div className="lab-section-heading">
          <div>
            <span className="lab-eyebrow">ACOMPANHAMENTO</span>
            <h3>Os meus pedidos</h3>
          </div>

          <button
            type="button"
            className="lab-refresh"
            onClick={loadData}
            aria-label="Atualizar pedidos"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        {requests.length === 0 ? (
          <div className="lab-empty">
            <Activity size={26} />
            <p>Ainda não tens pedidos laboratoriais.</p>
            <span>
              Quando enviares o teu primeiro pedido,
              poderás acompanhar o estado aqui.
            </span>
          </div>
        ) : (
          <div className="lab-request-list">
            {requests.map(request => (
              <article
                className="lab-request-card"
                key={request.id}
              >
                <div className="lab-request-top">
                  <div>
                    <strong>
                      Pedido #{String(request.id).slice(-7).toUpperCase()}
                    </strong>

                    <span>{dateLabel(request.createdAt)}</span>
                  </div>

                  <span className={`lab-status status-${request.status}`}>
                    {STATUS_LABELS[request.status] || request.status}
                  </span>
                </div>

                <div className="lab-request-exams">
                  {(request.exams || []).map((exam, index) => (
                    <span key={`${exam.exam || exam.name}-${index}`}>
                      {exam.name}
                    </span>
                  ))}
                </div>

                <div className="lab-request-meta">
                  <span>
                    <CalendarDays size={15} />
                    {dateLabel(
                      request.confirmedDate || request.requestedDate
                    )}
                    {" · "}
                    {request.confirmedPeriod || request.requestedPeriod}
                  </span>

                  <span>
                    {request.serviceMode === "home_collection"
                      ? "Recolha ao domicílio"
                      : "Visita ao laboratório"
                    }
                  </span>
                </div>

                {request.totalAmount != null && (
                  <div className="lab-request-total">
                    Total: <strong>{money(request.totalAmount)}</strong>
                  </div>
                )}

                {request.status === "quote_sent" && (
                  <div className="lab-quote-box">
                    <p>
                      O orçamento dos exames especiais está disponível.
                      Total proposto:{" "}
                      <strong>{money(request.totalAmount)}</strong>
                    </p>

                    {request.quoteMessage && (
                      <span>{request.quoteMessage}</span>
                    )}

                    <button
                      type="button"
                      className="lab-primary-button"
                      disabled={acceptingQuote === request.id}
                      onClick={() => acceptQuote(request.id)}
                    >
                      {acceptingQuote === request.id
                        ? "A processar..."
                        : "Aceitar orçamento"
                      }
                    </button>
                  </div>
                )}

                {request.status === "results_available" && (
                  <p className="lab-results-note">
                    Os teus resultados foram disponibilizados.
                    A consulta segura dos ficheiros será integrada
                    na próxima etapa.
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default HealthLaboratory;
