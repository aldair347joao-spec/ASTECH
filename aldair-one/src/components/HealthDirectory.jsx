
import { useEffect, useState } from "react";

import {
  Activity,
  Search,
  MapPin,
  Stethoscope,
  Video,
  Building2,
  GraduationCap,
  Languages,
  RefreshCw,
  UserRound,
  ArrowLeft,
  CalendarDays,
  Phone,
  Globe
} from "lucide-react";

import {
  healthDirectoryAPI,
  healthSpecialtiesAPI
} from "../services/api";

import HealthAppointmentBooking from "./HealthAppointmentBooking";

import "./HealthDirectory.css";

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "https://astech-l7vb.onrender.com"
).replace(/\/+$/, "");

const HEALTH_WEEK_DAYS = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado"
];

// ==========================================
// FORMATAR PREÇO
// ==========================================

function formatFee(value, currency = "AOA") {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("pt-AO", {
    style: "currency",
    currency
  }).format(Number.isFinite(amount) ? amount : 0);
}

// ==========================================
// RESOLVER ENDEREÇO DA FOTOGRAFIA
// ==========================================

function getPhotoUrl(url) {
  if (!url) return "";

  if (/^https?:\/\//i.test(url)) {
    return url;
  }

  return `${API_BASE}${url.startsWith("/") ? url : `/${url}`}`;
}

// ==========================================
// FOTOGRAFIA COM ALTERNATIVA
// ==========================================

function ProfessionalPhoto({
  url,
  name,
  className = ""
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  const imageUrl = getPhotoUrl(url);

  if (!imageUrl || failed) {
    return (
      <div className={`health-directory-avatar ${className}`}>
        <UserRound size={35} />
      </div>
    );
  }

  return (
    <img
      className={className}
      src={imageUrl}
      alt={`Fotografia de ${name || "profissional de saúde"}`}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================

function HealthDirectory() {
  const [professionals, setProfessionals] = useState([]);
  const [specialties, setSpecialties] = useState([]);

  const [search, setSearch] = useState("");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [mode, setMode] = useState("");

  const [selectedProfessional, setSelectedProfessional] = useState(null);
  const [showBooking, setShowBooking] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  // ==========================================
  // CARREGAR ESPECIALIDADES
  // ==========================================

  async function loadSpecialties() {
    try {
      const response = await healthSpecialtiesAPI.getAll();

      setSpecialties(response.specialties || []);

    } catch (err) {
      console.error(
        "Erro ao carregar especialidades:",
        err
      );
    }
  }

  // ==========================================
  // PESQUISAR PROFISSIONAIS
  // ==========================================

  async function searchProfessionals(pageNumber = 1) {
    setLoading(true);
    setError("");

    try {
      const response = await healthDirectoryAPI.search({
        q: search.trim(),
        province: province.trim(),
        city: city.trim(),
        specialty,
        mode,
        page: pageNumber,
        limit: 12
      });

      setProfessionals(
        response.professionals || []
      );

      setPagination(
        response.pagination || null
      );

      setPage(pageNumber);

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível carregar os profissionais."
      );

      setProfessionals([]);

    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // CARREGAMENTO INICIAL
  // ==========================================

  useEffect(() => {
    loadSpecialties();
    searchProfessionals(1);
  }, []);

  // ==========================================
  // ABRIR PERFIL ATUALIZADO
  // ==========================================

  async function openProfessional(id) {
    setLoading(true);
    setError("");

    try {
      const response =
        await healthDirectoryAPI.getProfile(id);

      setSelectedProfessional(
        response.professional
      );

      setShowBooking(false);

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível abrir este perfil."
      );

    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // VOLTAR À LISTA
  // ==========================================

  function backToDirectory() {
    setSelectedProfessional(null);
    setShowBooking(false);
    setError("");

    searchProfessionals(1);
  }

  // ==========================================
  // LIMPAR FILTROS
  // ==========================================

  function clearFilters() {
    setSearch("");
    setProvince("");
    setCity("");
    setSpecialty("");
    setMode("");

    setSelectedProfessional(null);
    setShowBooking(false);

    searchProfessionals(1);
  }

  // ==========================================
  // SUBMETER PESQUISA
  // ==========================================

  function handleSearch(event) {
    event.preventDefault();

    setSelectedProfessional(null);
    setShowBooking(false);

    searchProfessionals(1);
  }

  // ==========================================
  // ECRÃ DE MARCAÇÃO
  // ==========================================

  if (selectedProfessional && showBooking) {
    return (
      <HealthAppointmentBooking
        professional={selectedProfessional}
        onBack={() => setShowBooking(false)}
      />
    );
  }

  // ==========================================
  // PERFIL PÚBLICO INDIVIDUAL
  // ==========================================

  if (selectedProfessional) {
    const professional = selectedProfessional;

    const availability = professional.availability || {};

    const weeklySchedule = Array.isArray(availability.weeklySchedule)
      ? availability.weeklySchedule
      : [];

    const isAcceptingAppointments =
      availability.isAcceptingAppointments === true;

    const location = [
      professional.city || professional.workplaceCity,
      professional.province || professional.workplaceProvince
    ]
      .filter(Boolean)
      .join(", ");

    const hasWorkplace = Boolean(
      professional.workplaceName ||
      professional.workplaceAddress ||
      professional.workplacePhone ||
      professional.workplaceWebsite
    );

    return (
      <div className="health-directory">

        <button
          type="button"
          className="health-directory-back"
          onClick={backToDirectory}
        >
          <ArrowLeft size={18} />
          Voltar aos profissionais
        </button>

        <section className="health-directory-profile">

          {/* IDENTIFICAÇÃO */}

          <div className="health-directory-profile-header">

            <ProfessionalPhoto
              url={professional.profileImageUrl}
              name={professional.publicName}
            />

            <div>
              <span className="health-directory-kicker">
                PROFISSIONAL DE SAÚDE
              </span>

              <h2>{professional.publicName}</h2>

              <p>{professional.profession}</p>

              {professional.specialty?.name && (
                <span className="health-directory-specialty">
                  {professional.specialty.name}
                </span>
              )}
            </div>

          </div>

          {/* INFORMAÇÕES PRINCIPAIS */}

          <div className="health-directory-profile-grid">

            <div>
              <MapPin size={19} />

              <span>
                <small>Localização</small>

                <strong>
                  {location || "Não indicada"}
                </strong>
              </span>
            </div>

            <div>
              <GraduationCap size={19} />

              <span>
                <small>Experiência</small>

                <strong>
                  {professional.yearsOfExperience ?? 0} anos
                </strong>
              </span>
            </div>

            <div>
              <Languages size={19} />

              <span>
                <small>Idiomas</small>

                <strong>
                  {professional.languages?.length
                    ? professional.languages.join(", ")
                    : "Não indicados"}
                </strong>
              </span>
            </div>

            <div>
              <CalendarDays size={19} />

              <span>
                <small>Preço da consulta</small>

                <strong>
                  {formatFee(
                    professional.consultationFee,
                    professional.currency
                  )}
                </strong>
              </span>
            </div>

          </div>

          {/* BIOGRAFIA */}

          <section className="health-directory-detail-section">
            <h3>Sobre o profissional</h3>

            <p>
              {professional.biography ||
                "Este profissional ainda não adicionou uma biografia."}
            </p>
          </section>

          {/* ESPECIALIDADE SECUNDÁRIA */}

          {professional.subSpecialty && (
            <section className="health-directory-detail-section">
              <h3>Subespecialidade</h3>

              <p>{professional.subSpecialty}</p>
            </section>
          )}

          {/* FORMAÇÃO */}

          <section className="health-directory-detail-section">

            <h3>Formação académica</h3>

            {professional.education?.length ? (
              <div className="health-directory-education">

                {professional.education.map((item, index) => (
                  <div
                    key={
                      item._id ||
                      `${item.institution}-${item.qualification}-${index}`
                    }
                  >
                    <GraduationCap size={18} />

                    <span>
                      <strong>
                        {item.qualification}
                      </strong>

                      <small>
                        {item.institution}
                        {item.year ? ` · ${item.year}` : ""}
                      </small>
                    </span>
                  </div>
                ))}

              </div>
            ) : (
              <p>Formação académica não indicada.</p>
            )}

          </section>

          {/* MODALIDADES */}

          <section className="health-directory-detail-section">

            <h3>Modalidades de atendimento</h3>

            <div className="health-directory-modes">

              {professional.consultationModes?.includes("online") && (
                <span>
                  <Video size={17} />
                  Consulta online
                </span>
              )}

              {professional.consultationModes?.includes("in_person") && (
                <span>
                  <Building2 size={17} />
                  Consulta presencial
                </span>
              )}

            </div>

          </section>

          {/* LOCAL DE TRABALHO */}

          {hasWorkplace && (
            <section className="health-directory-detail-section">

              <h3>Local de trabalho</h3>

              <div className="health-directory-education">

                {professional.workplaceName && (
                  <div>
                    <Building2 size={18} />

                    <span>
                      <strong>
                        {professional.workplaceName}
                      </strong>

                      <small>
                        {professional.workplaceType || "Estabelecimento de saúde"}
                      </small>
                    </span>
                  </div>
                )}

                {professional.workplaceAddress && (
                  <div>
                    <MapPin size={18} />

                    <span>
                      <strong>Endereço</strong>

                      <small>
                        {professional.workplaceAddress}
                      </small>
                    </span>
                  </div>
                )}

                {professional.workplacePhone && (
                  <div>
                    <Phone size={18} />

                    <span>
                      <strong>Contacto</strong>

                      <small>
                        {professional.workplacePhone}
                      </small>
                    </span>
                  </div>
                )}

                {professional.workplaceWebsite && (
                  <div>
                    <Globe size={18} />

                    <span>
                      <strong>Website</strong>

                      <small>
                        <a
                          href={professional.workplaceWebsite}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Visitar website
                        </a>
                      </small>
                    </span>
                  </div>
                )}

              </div>

            </section>
          )}

          {/* AGENDA E DISPONIBILIDADE */}

          <section className="health-directory-detail-section health-directory-availability">

            <h3>
              <CalendarDays size={20} />
              Agenda e disponibilidade
            </h3>

            <div className={`health-availability-status ${isAcceptingAppointments ? "available" : "unavailable"}`}>
              <span className="health-availability-status-dot" />

              <strong>
                {isAcceptingAppointments
                  ? "Está a aceitar marcações"
                  : "Não está a aceitar marcações neste momento"}
              </strong>
            </div>

            <div className="health-availability-details">

              <div>
                <small>Duração da consulta</small>
                <strong>
                  {availability.slotDurationMinutes || 30} minutos
                </strong>
              </div>

              <div>
                <small>Antecedência mínima</small>
                <strong>
                  {availability.minimumNoticeHours ?? 2} horas
                </strong>
              </div>

              <div>
                <small>Agendamento até</small>
                <strong>
                  {availability.bookingWindowDays || 30} dias
                </strong>
              </div>

              <div>
                <small>Fuso horário</small>
                <strong>
                  {availability.timezone || "Africa/Luanda"}
                </strong>
              </div>

            </div>

            <h4>Horário semanal</h4>

            {weeklySchedule.length > 0 ? (

              <div className="health-availability-week">

                {HEALTH_WEEK_DAYS.map((day, index) => {

                  const schedule = weeklySchedule.find(
                    item => Number(item.dayOfWeek) === index
                  );

                  const enabled = schedule?.enabled === true;

                  return (
                    <div className="health-availability-day" key={day}>

                      <strong>{day}</strong>

                      <div>
                        {enabled && schedule.intervals?.length ? (

                          schedule.intervals.map((interval, intervalIndex) => (
                            <span key={`${day}-${intervalIndex}`}>
                              {interval.start} – {interval.end}
                            </span>
                          ))

                        ) : (

                          <span className="health-availability-closed">
                            Indisponível
                          </span>

                        )}
                      </div>

                    </div>
                  );
                })}

              </div>

            ) : (

              <p>
                Este profissional ainda não publicou os seus horários de atendimento.
              </p>

            )}

          </section>

          {/* MARCAR CONSULTA */}

          <button
            type="button"
            className="health-directory-book"
            onClick={() => setShowBooking(true)}
            disabled={
              !professional.consultationModes?.length
            }
          >
            <CalendarDays size={19} />
            Marcar consulta
          </button>

          <p className="health-directory-note">
            Escolhe uma data e um horário disponível.
            O pedido será enviado ao profissional para confirmação.
          </p>

        </section>
      </div>
    );
  }

  // ==========================================
  // LISTAGEM E PESQUISA
  // ==========================================

  return (
    <div className="health-directory">

      {/* CABEÇALHO */}

      <section className="health-directory-hero">

        <div className="health-directory-hero-icon">
          <Activity size={30} />
        </div>

        <div>
          <span className="health-directory-kicker">
            ALDAIR ONE · TELE SAÚDE
          </span>

          <h2>Encontra o profissional certo para ti.</h2>

          <p>
            Pesquisa profissionais de saúde, conhece as suas especialidades
            e consulta as modalidades de atendimento.
          </p>
        </div>

      </section>

      {/* PESQUISA */}

      <section className="health-directory-search">

        <div className="health-directory-section-heading">

          <div>
            <h3>Pesquisar profissionais</h3>

            <p>
              Utiliza os filtros para encontrar o atendimento pretendido.
            </p>
          </div>

          <Search size={23} />

        </div>

        <form onSubmit={handleSearch}>

          <label>
            Nome, profissão ou palavra-chave

            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Ex.: Médico, pediatra, cardiologista..."
            />
          </label>

          <div className="health-directory-filter-grid">

            <label>
              Especialidade

              <select
                value={specialty}
                onChange={event => setSpecialty(event.target.value)}
              >
                <option value="">
                  Todas as especialidades
                </option>

                {specialties.map(item => (
                  <option
                    key={item._id}
                    value={item.slug}
                  >
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Província

              <input
                value={province}
                onChange={event => setProvince(event.target.value)}
                placeholder="Ex.: Luanda"
              />
            </label>

            <label>
              Cidade

              <input
                value={city}
                onChange={event => setCity(event.target.value)}
                placeholder="Ex.: Talatona"
              />
            </label>

            <label>
              Modalidade

              <select
                value={mode}
                onChange={event => setMode(event.target.value)}
              >
                <option value="">
                  Todas as modalidades
                </option>

                <option value="online">
                  Online
                </option>

                <option value="in_person">
                  Presencial
                </option>
              </select>
            </label>

          </div>

          <div className="health-directory-search-actions">

            <button type="submit">
              <Search size={18} />
              Pesquisar
            </button>

            <button
              type="button"
              className="health-directory-clear"
              onClick={clearFilters}
            >
              Limpar filtros
            </button>

          </div>

        </form>

      </section>

      {/* RESULTADOS */}

      <section className="health-directory-results">

        <div className="health-directory-section-heading">

          <div>
            <h3>Profissionais disponíveis</h3>

            <p>
              {pagination
                ? `${pagination.total} profissional(is) encontrado(s)`
                : "Resultados da pesquisa"}
            </p>
          </div>

          <Stethoscope size={24} />

        </div>

        {loading ? (

          <div className="health-directory-state">
            <RefreshCw
              className="health-directory-spin"
              size={27}
            />

            <p>A pesquisar profissionais...</p>
          </div>

        ) : error ? (

          <div className="health-directory-state error">

            <p>{error}</p>

            <button
              type="button"
              onClick={() => searchProfessionals(page)}
            >
              Tentar novamente
            </button>

          </div>

        ) : professionals.length === 0 ? (

          <div className="health-directory-state">

            <Stethoscope size={35} />

            <strong>
              Nenhum profissional encontrado
            </strong>

            <p>
              Experimenta alterar os filtros ou pesquisar por outro termo.
            </p>

          </div>

        ) : (

          <>

            <div className="health-directory-grid">

              {professionals.map(professional => {

                const location = [
                  professional.city || professional.workplaceCity,
                  professional.province || professional.workplaceProvince
                ]
                  .filter(Boolean)
                  .join(", ");

                const consultationMode =
                  professional.consultationModes?.includes("online")
                    ? "Atendimento online"
                    : professional.consultationModes?.includes("in_person")
                      ? "Atendimento presencial"
                      : "Modalidade não indicada";

                return (
                  <article
                    className="health-directory-card"
                    key={professional.id}
                  >

                    <div className="health-directory-card-top">

                      <ProfessionalPhoto
                        url={professional.profileImageUrl}
                        name={professional.publicName}
                      />

                      <div>
                        <h3>
                          {professional.publicName}
                        </h3>

                        <p>
                          {professional.profession}
                        </p>
                      </div>

                    </div>

                    {professional.specialty?.name && (
                      <span className="health-directory-specialty">
                        {professional.specialty.name}
                      </span>
                    )}

                    <div className="health-directory-card-info">

                      <span>
                        <MapPin size={15} />

                        {location || "Localização não indicada"}
                      </span>

                      <span>
                        <GraduationCap size={15} />

                        {professional.yearsOfExperience ?? 0}
                        {" "}anos de experiência
                      </span>

                      <span>
                        {professional.consultationModes?.includes("online")
                          ? <Video size={15} />
                          : <Building2 size={15} />}

                        {consultationMode}
                      </span>

                    </div>

                    <div className="health-directory-card-footer">

                      <strong>
                        {formatFee(
                          professional.consultationFee,
                          professional.currency
                        )}
                      </strong>

                      <button
                        type="button"
                        onClick={() => openProfessional(professional.id)}
                      >
                        Ver perfil
                      </button>

                    </div>

                  </article>
                );
              })}

            </div>

            {/* PAGINAÇÃO */}

            {pagination?.totalPages > 1 && (

              <div className="health-directory-pagination">

                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => searchProfessionals(page - 1)}
                >
                  Anterior
                </button>

                <span>
                  Página {page} de {pagination.totalPages}
                </span>

                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => searchProfessionals(page + 1)}
                >
                  Seguinte
                </button>

              </div>

            )}

          </>
        )}

      </section>

    </div>
  );
}

export default HealthDirectory;
