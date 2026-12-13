
import { useEffect, useState } from "react";
import {
  Activity,
  FileText,
  Upload,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  RefreshCw,
  Users,
  Eye,
  EyeOff,
  Ban,
  UserCheck,
  MapPin,
  Camera,
  ArrowLeft,
  Search,
  Building2,
  Globe,
  Phone,
  GraduationCap
} from "lucide-react";

import {
  healthProfessionalsAPI,
  apiBlobRequest
} from "../services/api";

import HealthSpecialtiesManager from "./HealthSpecialtiesManager";
import "./HealthProfessionals.css";

const MAX_FILE_SIZE = 1.5 * 1024 * 1024;
const MAX_TOTAL_SIZE = 5 * 1024 * 1024;

const ACCEPTED_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png"
];

const HEALTH_WEEK_DAYS = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado"
];

function formatSize(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.split(",")[1]);
    };

    reader.onerror = () => {
      reject(new Error(`Não foi possível ler ${file.name}.`));
    };

    reader.readAsDataURL(file);
  });
}

function getSpecialtyName(specialty) {
  if (!specialty) return "Não indicada";

  if (typeof specialty === "object") {
    return specialty.name || specialty.title || "Não indicada";
  }

  return specialty;
}

function getProfessionalId(item) {
  return item?.id || item?._id || item?.professionalId || "";
}

function getResponseProfessional(response) {
  return (
    response?.professional ||
    response?.data?.professional ||
    response?.data ||
    response
  );
}

function StatusBadge({ status }) {
  const states = {
    pending: {
      label: "Em análise",
      icon: Clock,
      className: "pending"
    },
    approved: {
      label: "Aprovada",
      icon: CheckCircle2,
      className: "approved"
    },
    rejected: {
      label: "Rejeitada",
      icon: XCircle,
      className: "rejected"
    }
  };

  const current = states[status] || states.pending;
  const Icon = current.icon;

  return (
    <span className={`health-status ${current.className}`}>
      <Icon size={15} />
      {current.label}
    </span>
  );
}

function ProfessionalStatus({ status }) {
  const suspended = status === "suspended";

  return (
    <span className={`health-status ${suspended ? "rejected" : "approved"}`}>
      {suspended ? <Ban size={15} /> : <CheckCircle2 size={15} />}
      {suspended ? "Suspenso" : "Ativo"}
    </span>
  );
}

function PublicationStatus({ published }) {
  return (
    <span className={`health-status ${published ? "approved" : "pending"}`}>
      {published ? <Eye size={15} /> : <EyeOff size={15} />}
      {published ? "Publicado" : "Não publicado"}
    </span>
  );
}

function HealthProfessionals({ isSuperAdmin = false }) {
  const [application, setApplication] = useState(null);
  const [applications, setApplications] = useState([]);
  const [files, setFiles] = useState([]);

  const [form, setForm] = useState({
    phone: "",
    profession: "",
    specialty: "",
    registrationNumber: "",
    yearsOfExperience: "0",
    motivation: ""
  });

  const [filter, setFilter] = useState("pending");
  const [adminTab, setAdminTab] = useState("applications");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [processingId, setProcessingId] = useState("");

  // Gestão administrativa dos profissionais.
  const [managedProfessionals, setManagedProfessionals] = useState([]);
  const [managedFilter, setManagedFilter] = useState("all");
  const [managedSearch, setManagedSearch] = useState("");
  const [managementLoading, setManagementLoading] = useState(false);
  const [managementProcessing, setManagementProcessing] = useState("");
  const [selectedProfessional, setSelectedProfessional] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");

  // Libertar a fotografia temporária quando o perfil mudar ou fechar.
  useEffect(() => {
    const photoUrl = selectedProfessional?.adminPhotoUrl;

    return () => {
      if (photoUrl) {
        URL.revokeObjectURL(photoUrl);
      }
    };
  }, [selectedProfessional]);

  async function loadMyApplication() {
    const response =
      await healthProfessionalsAPI.getMyApplication();

    setApplication(response.application || null);
  }

  async function loadApplications(status = filter) {
    const response =
      await healthProfessionalsAPI.getApplications({
        status,
        page: 1,
        limit: 50
      });

    setApplications(response.applications || []);
  }

  async function loadManagedProfessionals(
    selectedFilter = managedFilter,
    search = managedSearch
  ) {
    setManagementLoading(true);

    try {
      const filters = {
        page: 1,
        limit: 100
      };

      if (selectedFilter === "published") {
        filters.published = true;
      } else if (selectedFilter === "unpublished") {
        filters.published = false;
      } else if (selectedFilter === "active") {
        filters.status = "active";
      } else if (selectedFilter === "suspended") {
        filters.status = "suspended";
      }

      if (search.trim()) {
        filters.q = search.trim();
      }

      const response =
        await healthProfessionalsAPI.getManagedProfessionals(filters);

      setManagedProfessionals(
        response.professionals ||
        response.data?.professionals ||
        []
      );
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setManagementLoading(false);
    }
  }

  async function loadData() {
    setLoading(true);
    setMessage("");

    try {
      if (isSuperAdmin) {
        await loadApplications();
      } else {
        await loadMyApplication();
      }
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [isSuperAdmin]);

  function updateField(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  function handleFiles(event) {
    const selected = Array.from(event.target.files || []);

    setMessage("");

    if (selected.length > 4) {
      setMessage("Podes anexar no máximo 4 documentos.");
      setMessageType("error");
      event.target.value = "";
      return;
    }

    const total = selected.reduce(
      (sum, file) => sum + file.size,
      0
    );

    if (selected.some(file => !ACCEPTED_TYPES.includes(file.type))) {
      setMessage("Formato inválido. Utiliza PDF, JPG ou PNG.");
      setMessageType("error");
      event.target.value = "";
      return;
    }

    if (selected.some(file => file.size > MAX_FILE_SIZE)) {
      setMessage("Cada documento deve ter no máximo 1,5 MB.");
      setMessageType("error");
      event.target.value = "";
      return;
    }

    if (total > MAX_TOTAL_SIZE) {
      setMessage("O tamanho total não pode ultrapassar 5 MB.");
      setMessageType("error");
      event.target.value = "";
      return;
    }

    setFiles(selected);
  }

  async function submitApplication(event) {
    event.preventDefault();
    setMessage("");

    if (files.length < 1 || files.length > 4) {
      setMessage("Anexa entre 1 e 4 documentos.");
      setMessageType("error");
      return;
    }

    setSubmitting(true);

    try {
      const documents = await Promise.all(
        files.map(async file => ({
          name: file.name,
          mimeType: file.type,
          base64: await fileToBase64(file)
        }))
      );

      const response =
        await healthProfessionalsAPI.submitApplication({
          ...form,
          yearsOfExperience: Number(form.yearsOfExperience),
          documents
        });

      setApplication(response.application || null);
      setFiles([]);

      setMessage(
        "Candidatura enviada com sucesso. Aguarda a análise do Super Administrador."
      );

      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setSubmitting(false);
    }
  }

  async function downloadDocument(applicationId, document) {
    try {
      const blob =
        await healthProfessionalsAPI.downloadDocument(
          applicationId,
          document.id
        );

      const url = URL.createObjectURL(blob);
      const link = documentCreateLink(url, document.name);

      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  function documentCreateLink(url, name) {
    const link = window.document.createElement("a");

    link.href = url;
    link.download = name;

    return link;
  }

  async function review(id, action, reviewNote = "") {
    if (action === "reject" && reviewNote.trim().length < 5) {
      setMessage(
        "Indica um motivo de rejeição com pelo menos 5 caracteres."
      );
      setMessageType("error");
      return;
    }

    setProcessingId(id);
    setMessage("");

    try {
      if (action === "approve") {
        await healthProfessionalsAPI.approveApplication(
          id,
          reviewNote
        );
      } else {
        await healthProfessionalsAPI.rejectApplication(
          id,
          reviewNote
        );
      }

      setMessage(
        action === "approve"
          ? "Profissional aprovado com sucesso. A publicação no diretório continua a depender de uma decisão administrativa."
          : "Candidatura rejeitada."
      );

      setMessageType("success");

      await loadApplications();
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setProcessingId("");
    }
  }

  // Abre o perfil e carrega a fotografia com autenticação.
  async function openProfessionalDetails(professionalId) {
    if (!professionalId) {
      setMessage("Não foi possível identificar este profissional.");
      setMessageType("error");
      return;
    }

    setDetailsLoading(true);
    setSelectedProfessional(null);
    setMessage("");

    try {
      const response =
        await healthProfessionalsAPI.getManagedProfessional(
          professionalId
        );

      const professional = getResponseProfessional(response);

      let adminPhotoUrl = "";

      if (professional.profileImageUrl) {
        try {
          const photoBlob = await apiBlobRequest(
            professional.profileImageUrl
          );

          adminPhotoUrl = URL.createObjectURL(photoBlob);
        } catch (photoError) {
          console.warn(
            "Não foi possível carregar a fotografia:",
            photoError.message
          );
        }
      }

      setSelectedProfessional({
        ...professional,
        adminPhotoUrl
      });
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setDetailsLoading(false);
    }
  }

  async function changePublication(professional, publish) {
    const professionalId = getProfessionalId(professional);

    if (!professionalId) return;

    setManagementProcessing(professionalId);
    setMessage("");

    try {
      await healthProfessionalsAPI.updateProfessionalPublication(
        professionalId,
        publish
      );

      setMessage(
        publish
          ? "Profissional publicado no diretório com sucesso."
          : "Publicação retirada com sucesso."
      );

      setMessageType("success");

      await loadManagedProfessionals();

      if (
        selectedProfessional &&
        getProfessionalId(selectedProfessional) === professionalId
      ) {
        await openProfessionalDetails(professionalId);
      }
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setManagementProcessing("");
    }
  }

  async function changeProfessionalStatus(professional, status) {
    const professionalId = getProfessionalId(professional);

    if (!professionalId) return;

    const confirmation =
      status === "suspended"
        ? "Tens a certeza de que pretendes suspender este profissional? A publicação será retirada do diretório."
        : "Pretendes reativar este profissional?";

    if (!window.confirm(confirmation)) return;

    setManagementProcessing(professionalId);
    setMessage("");

    try {
      await healthProfessionalsAPI.updateProfessionalStatus(
        professionalId,
        status
      );

      setMessage(
        status === "suspended"
          ? "Profissional suspenso com sucesso."
          : "Profissional reativado com sucesso."
      );

      setMessageType("success");

      await loadManagedProfessionals();

      if (
        selectedProfessional &&
        getProfessionalId(selectedProfessional) === professionalId
      ) {
        await openProfessionalDetails(professionalId);
      }
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setManagementProcessing("");
    }
  }

  function changeAdminTab(tab) {
    setAdminTab(tab);
    setMessage("");

    if (tab === "professionals") {
      setSelectedProfessional(null);
      loadManagedProfessionals();
    }

    if (tab === "applications") {
      loadApplications();
    }
  }

  function renderProfessionalCard(item) {
    const id = getProfessionalId(item);
    const isPublished = item.isPublished === true;
    const isActive = item.status === "active";
    const name = item.publicName || item.name || "Profissional";

    // A fotografia da lista só é carregada diretamente se for pública.
    const photo =
      isPublished && isActive
        ? item.profileImageUrl || item.photoUrl
        : "";

    const workplace = item.workplaceName || "";

    const location = [
      item.workplaceCity || item.city,
      item.workplaceProvince || item.province
    ].filter(Boolean).join(", ");

    return (
      <article className="health-application-card" key={id}>
        <div className="health-application-top">
          <div className="health-professional-identity">
            {photo ? (
              <img
                src={photo}
                alt={`Fotografia de ${name}`}
                className="health-professional-avatar"
              />
            ) : (
              <div className="health-professional-avatar-placeholder">
                <Users size={25} />
              </div>
            )}

            <div>
              <h3>{name}</h3>
              <p>{item.profession || "Profissional de saúde"}</p>
            </div>
          </div>

          <ProfessionalStatus status={item.status} />
        </div>

        <div className="health-details-grid">
          <div>
            <small>Especialidade</small>
            <strong>{getSpecialtyName(item.specialty)}</strong>
          </div>

          <div>
            <small>Experiência</small>
            <strong>
              {item.yearsOfExperience ?? 0} anos
            </strong>
          </div>

          <div>
            <small>Local de trabalho</small>
            <strong>{workplace || "Não indicado"}</strong>
          </div>

          <div>
            <small>Localização</small>
            <strong>{location || "Não indicada"}</strong>
          </div>
        </div>

        <div className="health-professional-publication-row">
          <PublicationStatus published={isPublished} />

          <span className="health-professional-application-state">
            Candidatura: {item.applicationStatus || "Não indicado"}
          </span>
        </div>

        <div className="health-professional-actions">
          <button
            type="button"
            className="health-secondary-button"
            onClick={() => openProfessionalDetails(id)}
          >
            <Eye size={16} />
            Ver perfil
          </button>

          {isPublished ? (
            <button
              type="button"
              className="health-reject-button"
              disabled={managementProcessing === id}
              onClick={() => changePublication(item, false)}
            >
              <EyeOff size={16} />
              Retirar publicação
            </button>
          ) : (
            <button
              type="button"
              className="health-approve-button"
              disabled={
                managementProcessing === id ||
                !isActive ||
                item.applicationStatus !== "approved"
              }
              title={
                item.applicationStatus !== "approved"
                  ? "A candidatura precisa de estar aprovada."
                  : !isActive
                    ? "O profissional precisa de estar ativo."
                    : "Publicar profissional"
              }
              onClick={() => changePublication(item, true)}
            >
              <Eye size={16} />
              Publicar
            </button>
          )}

          {isActive ? (
            <button
              type="button"
              className="health-reject-button"
              disabled={managementProcessing === id}
              onClick={() =>
                changeProfessionalStatus(item, "suspended")
              }
            >
              <Ban size={16} />
              Suspender
            </button>
          ) : (
            <button
              type="button"
              className="health-approve-button"
              disabled={managementProcessing === id}
              onClick={() =>
                changeProfessionalStatus(item, "active")
              }
            >
              <UserCheck size={16} />
              Reativar
            </button>
          )}
        </div>
      </article>
    );
  }

  function renderProfessionalDetails() {
    if (detailsLoading) {
      return (
        <div className="health-loading">
          <RefreshCw className="health-spin" size={24} />
          <p>A carregar perfil do profissional...</p>
        </div>
      );
    }

    if (!selectedProfessional) return null;

    const item = selectedProfessional;
    const id = getProfessionalId(item);
    const name = item.publicName || item.name || "Profissional";

    const availability = item.availability || {};

    const weeklySchedule = Array.isArray(
      availability.weeklySchedule
    )
      ? availability.weeklySchedule
      : [];

    const photo =
      item.adminPhotoUrl ||
      (item.isPublished && item.status === "active"
        ? item.profileImageUrl
        : "") ||
      item.photoUrl ||
      "";

    // Os dados do estabelecimento são campos planos no modelo.
    const workplaceName = item.workplaceName || "";
    const workplaceType = item.workplaceType || "";
    const workplaceAddress = item.workplaceAddress || "";
    const workplaceProvince = item.workplaceProvince || "";
    const workplaceCity = item.workplaceCity || "";
    const workplacePhone = item.workplacePhone || "";
    const workplaceWebsite = item.workplaceWebsite || "";

    const isPublished = item.isPublished === true;
    const isActive = item.status === "active";

    const location = [
      workplaceCity,
      workplaceProvince
    ].filter(Boolean).join(", ");

    const websiteUrl = workplaceWebsite
      ? /^https?:\/\//i.test(workplaceWebsite)
        ? workplaceWebsite
        : `https://${workplaceWebsite}`
      : "";

    return (
      <section className="health-panel">
        <button
          type="button"
          className="health-secondary-button"
          onClick={() => setSelectedProfessional(null)}
        >
          <ArrowLeft size={17} />
          Voltar à lista
        </button>

        <div className="health-panel-heading">
          <div>
            <h3>Perfil do profissional</h3>
            <p>Informações para revisão e publicação.</p>
          </div>

          <ShieldCheck size={25} />
        </div>

        <div className="health-professional-profile-header">
          {photo ? (
            <img
              src={photo}
              alt={`Fotografia de ${name}`}
              className="health-professional-profile-photo"
            />
          ) : (
            <div className="health-professional-profile-photo-placeholder">
              <Camera size={34} />
              <span>Sem fotografia</span>
            </div>
          )}

          <div>
            <h2>{name}</h2>
            <p>{item.profession || "Profissional de saúde"}</p>
            <ProfessionalStatus status={item.status} />
            <PublicationStatus published={isPublished} />
          </div>
        </div>

        <div className="health-details-grid health-profile-details-grid">
          <div>
            <small>Especialidade</small>
            <strong>{getSpecialtyName(item.specialty)}</strong>
          </div>

          <div>
            <small>Subespecialidade</small>
            <strong>{getSpecialtyName(item.subSpecialty)}</strong>
          </div>

          <div>
            <small>Experiência</small>
            <strong>{item.yearsOfExperience ?? 0} anos</strong>
          </div>

          <div>
            <small>Preço da consulta</small>
            <strong>
              {item.consultationFee != null
                ? `${item.consultationFee} ${item.currency || "AOA"}`
                : "Não indicado"}
            </strong>
          </div>

          <div>
            <small>Província</small>
            <strong>
              {item.province || workplaceProvince || "Não indicada"}
            </strong>
          </div>

          <div>
            <small>Cidade</small>
            <strong>
              {item.city || workplaceCity || "Não indicada"}
            </strong>
          </div>

          <div>
            <small>Modalidades de consulta</small>
            <strong>
              {Array.isArray(item.consultationModes)
                ? item.consultationModes.map(mode =>
                    mode === "online"
                      ? "Online"
                      : mode === "in_person"
                        ? "Presencial"
                        : mode
                  ).join(", ")
                : item.consultationModes || "Não indicadas"}
            </strong>
          </div>

          <div>
            <small>Estado da candidatura</small>
            <strong>{item.applicationStatus || "Não indicado"}</strong>
          </div>
        </div>

        <div className="health-motivation">
          <strong>Biografia profissional</strong>
          <p>
            {item.biography ||
              "O profissional ainda não adicionou uma biografia."}
          </p>
        </div>

        <div className="health-motivation">
          <strong>Local de trabalho</strong>

          {workplaceName ? (
            <p>
              <Building2 size={16} />
              {" "}
              {workplaceName}
            </p>
          ) : null}

          {workplaceType ? (
            <p>Tipo de estabelecimento: {workplaceType}</p>
          ) : null}

          {workplaceAddress ? (
            <p>
              <MapPin size={16} />
              {" "}
              {workplaceAddress}
            </p>
          ) : null}

          {location ? (
            <p>{location}</p>
          ) : null}

          {workplacePhone ? (
            <p>
              <Phone size={16} />
              {" "}
              {workplacePhone}
            </p>
          ) : null}

          {websiteUrl ? (
            <p>
              <Globe size={16} />
              {" "}
              <a
                href={websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {workplaceWebsite}
              </a>
            </p>
          ) : null}

          {!workplaceName &&
            !workplaceType &&
            !workplaceAddress &&
            !workplaceProvince &&
            !workplaceCity &&
            !workplacePhone &&
            !workplaceWebsite && (
              <p>Não foram fornecidos dados do estabelecimento.</p>
            )}
        </div>

        {Array.isArray(item.education) && item.education.length > 0 && (
          <div className="health-motivation">
            <strong>
              <GraduationCap size={17} />
              {" "}
              Formação académica
            </strong>

            {item.education.map((entry, index) => (
              <p key={index}>
                {typeof entry === "string"
                  ? entry
                  : [
                      entry.qualification,
                      entry.institution,
                      entry.year
                    ].filter(Boolean).join(" · ")}
              </p>
            ))}
          </div>
        )}

        {Array.isArray(item.languages) && item.languages.length > 0 && (
          <div className="health-motivation">
            <strong>Idiomas</strong>
            <p>{item.languages.join(", ")}</p>
          </div>
        )}

        {/* Agenda e disponibilidade do profissional */}
        <div className="health-motivation">
          <strong>Agenda e disponibilidade</strong>

          <p>
            Estado:{" "}
            <strong>
              {availability.isAcceptingAppointments
                ? "A aceitar marcações"
                : "Não está a aceitar marcações"}
            </strong>
          </p>

          <p>
            Duração de cada consulta:{" "}
            {availability.slotDurationMinutes ?? 30} minutos
          </p>

          <p>
            Antecedência mínima:{" "}
            {availability.minimumNoticeHours ?? 2} horas
          </p>

          <p>
            Período de agendamento:{" "}
            {availability.bookingWindowDays ?? 30} dias
          </p>

          <p>
            Fuso horário:{" "}
            {availability.timezone || "Africa/Luanda"}
          </p>

          <div style={{ marginTop: "16px" }}>
            <strong>Horário semanal</strong>

            {HEALTH_WEEK_DAYS.map((dayName, dayIndex) => {
              const day = weeklySchedule.find(
                scheduleDay =>
                  Number(scheduleDay.dayOfWeek) === dayIndex
              );

              const intervals = Array.isArray(day?.intervals)
                ? day.intervals
                : [];

              return (
                <div
                  key={dayIndex}
                  style={{
                    padding: "10px 0",
                    borderBottom: "1px solid rgba(128,128,128,0.2)"
                  }}
                >
                  <strong>{dayName}</strong>

                  {!day || !day.enabled || intervals.length === 0 ? (
                    <p>Indisponível</p>
                  ) : (
                    intervals.map((interval, index) => (
                      <p key={index}>
                        {interval.start} – {interval.end}
                      </p>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="health-professional-actions">
          {isPublished ? (
            <button
              type="button"
              className="health-reject-button"
              disabled={managementProcessing === id}
              onClick={() => changePublication(item, false)}
            >
              <EyeOff size={17} />
              Retirar publicação
            </button>
          ) : (
            <button
              type="button"
              className="health-approve-button"
              disabled={
                managementProcessing === id ||
                !isActive ||
                item.applicationStatus !== "approved"
              }
              onClick={() => changePublication(item, true)}
            >
              <Eye size={17} />
              Publicar no diretório
            </button>
          )}

          {isActive ? (
            <button
              type="button"
              className="health-reject-button"
              disabled={managementProcessing === id}
              onClick={() =>
                changeProfessionalStatus(item, "suspended")
              }
            >
              <Ban size={17} />
              Suspender profissional
            </button>
          ) : (
            <button
              type="button"
              className="health-approve-button"
              disabled={managementProcessing === id}
              onClick={() =>
                changeProfessionalStatus(item, "active")
              }
            >
              <UserCheck size={17} />
              Reativar profissional
            </button>
          )}
        </div>

        <p className="health-privacy-note">
          A publicação só é permitida quando a candidatura está aprovada,
          a conta está ativa e o perfil profissional está ativo.
        </p>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="health-panel">
        <div className="health-loading">
          <RefreshCw className="health-spin" size={24} />
          <p>A carregar Tele Saúde...</p>
        </div>
      </section>
    );
  }

  return (
    <div className="health-container">
      <section className="health-heading">
        <div className="health-heading-icon">
          <Activity size={28} />
        </div>

        <div>
          <span>ALDAIR ONE · SAÚDE</span>
          <h2>Tele Saúde</h2>
          <p>
            {isSuperAdmin
              ? "Gestão e validação de profissionais de saúde."
              : "Candidata-te para integrar a rede de profissionais de saúde."}
          </p>
        </div>
      </section>

      {message && (
        <div
          className={`health-message ${messageType}`}
          role="status"
        >
          {message}
        </div>
      )}

      {isSuperAdmin && (
        <div className="health-admin-tabs">
          <button
            type="button"
            className={`health-admin-tab ${
              adminTab === "applications" ? "active" : ""
            }`}
            onClick={() => changeAdminTab("applications")}
          >
            Candidaturas
          </button>

          <button
            type="button"
            className={`health-admin-tab ${
              adminTab === "professionals" ? "active" : ""
            }`}
            onClick={() => changeAdminTab("professionals")}
          >
            <Users size={16} />
            Profissionais
          </button>

          <button
            type="button"
            className={`health-admin-tab ${
              adminTab === "specialties" ? "active" : ""
            }`}
            onClick={() => changeAdminTab("specialties")}
          >
            Especialidades
          </button>
        </div>
      )}

      {isSuperAdmin && adminTab === "specialties" ? (
        <HealthSpecialtiesManager />
      ) : isSuperAdmin && adminTab === "professionals" ? (
        selectedProfessional ? (
          renderProfessionalDetails()
        ) : (
          <section className="health-panel">
            <div className="health-panel-heading">
              <div>
                <h3>Gestão de profissionais</h3>
                <p>
                  Consulta os perfis e controla a publicação no diretório.
                </p>
              </div>

              <Users size={25} />
            </div>

            <div className="health-professional-search">
              <Search size={18} />

              <input
                type="search"
                value={managedSearch}
                onChange={event => setManagedSearch(event.target.value)}
                onKeyDown={event => {
                  if (event.key === "Enter") {
                    loadManagedProfessionals(
                      managedFilter,
                      managedSearch
                    );
                  }
                }}
                placeholder="Pesquisar por nome, profissão ou especialidade..."
              />

              <button
                type="button"
                className="health-secondary-button"
                onClick={() =>
                  loadManagedProfessionals(
                    managedFilter,
                    managedSearch
                  )
                }
              >
                Pesquisar
              </button>
            </div>

            <div className="health-filters">
              {[
                { value: "all", label: "Todos" },
                { value: "published", label: "Publicados" },
                { value: "unpublished", label: "Não publicados" },
                { value: "active", label: "Ativos" },
                { value: "suspended", label: "Suspensos" }
              ].map(option => (
                <button
                  type="button"
                  key={option.value}
                  className={
                    managedFilter === option.value ? "active" : ""
                  }
                  onClick={() => {
                    setManagedFilter(option.value);
                    loadManagedProfessionals(
                      option.value,
                      managedSearch
                    );
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="health-professional-list-heading">
              <strong>
                Profissionais encontrados: {managedProfessionals.length}
              </strong>

              <button
                type="button"
                className="health-secondary-button"
                onClick={() =>
                  loadManagedProfessionals(
                    managedFilter,
                    managedSearch
                  )
                }
                disabled={managementLoading}
              >
                <RefreshCw
                  size={16}
                  className={managementLoading ? "health-spin" : ""}
                />
                Atualizar
              </button>
            </div>

            {managementLoading ? (
              <div className="health-loading">
                <RefreshCw className="health-spin" size={24} />
                <p>A carregar profissionais...</p>
              </div>
            ) : managedProfessionals.length === 0 ? (
              <div className="health-empty">
                <Users size={34} />
                <strong>Sem profissionais encontrados</strong>
                <span>
                  Não existem profissionais nesta categoria ou pesquisa.
                </span>
              </div>
            ) : (
              <div className="health-application-list">
                {managedProfessionals.map(renderProfessionalCard)}
              </div>
            )}
          </section>
        )
      ) : isSuperAdmin ? (
        <section className="health-panel">
          <div className="health-panel-heading">
            <div>
              <h3>Candidaturas de profissionais</h3>
              <p>Documentação e credenciais submetidas.</p>
            </div>

            <ShieldCheck size={25} />
          </div>

          <div className="health-filters">
            {["pending", "approved", "rejected"].map(status => (
              <button
                type="button"
                key={status}
                className={filter === status ? "active" : ""}
                onClick={() => {
                  setFilter(status);
                  loadApplications(status);
                }}
              >
                {status === "pending"
                  ? "Pendentes"
                  : status === "approved"
                    ? "Aprovadas"
                    : "Rejeitadas"}
              </button>
            ))}
          </div>

          {applications.length === 0 ? (
            <div className="health-empty">
              <FileText size={34} />
              <strong>Sem candidaturas</strong>
              <span>Não existem candidaturas nesta categoria.</span>
            </div>
          ) : (
            <div className="health-application-list">
              {applications.map(item => (
                <article
                  className="health-application-card"
                  key={item.id}
                >
                  <div className="health-application-top">
                    <div>
                      <h3>{item.applicantName}</h3>
                      <p>{item.applicantEmail}</p>
                    </div>

                    <StatusBadge status={item.status} />
                  </div>

                  <div className="health-details-grid">
                    <div>
                      <small>Profissão</small>
                      <strong>{item.profession}</strong>
                    </div>

                    <div>
                      <small>Especialidade</small>
                      <strong>{getSpecialtyName(item.specialty)}</strong>
                    </div>

                    <div>
                      <small>N.º de inscrição</small>
                      <strong>{item.registrationNumber}</strong>
                    </div>

                    <div>
                      <small>Experiência</small>
                      <strong>{item.yearsOfExperience} anos</strong>
                    </div>

                    <div>
                      <small>Telefone</small>
                      <strong>{item.phone}</strong>
                    </div>
                  </div>

                  <div className="health-motivation">
                    <strong>Motivação</strong>
                    <p>{item.motivation}</p>
                  </div>

                  <div className="health-documents">
                    <strong>Documentos enviados</strong>

                    {item.documents.map(document => (
                      <button
                        type="button"
                        key={document.id}
                        onClick={() =>
                          downloadDocument(item.id, document)
                        }
                      >
                        <FileText size={17} />
                        <span>{document.name}</span>
                        <Download size={17} />
                      </button>
                    ))}
                  </div>

                  {item.status === "pending" && (
                    <div className="health-review">
                      <textarea
                        id={`review-${item.id}`}
                        placeholder="Observação ou motivo de rejeição..."
                        rows={2}
                      />

                      <div>
                        <button
                          type="button"
                          className="health-approve-button"
                          disabled={processingId === item.id}
                          onClick={() =>
                            review(
                              item.id,
                              "approve",
                              window.document
                                .getElementById(`review-${item.id}`)
                                ?.value || ""
                            )
                          }
                        >
                          <CheckCircle2 size={17} />
                          Aprovar
                        </button>

                        <button
                          type="button"
                          className="health-reject-button"
                          disabled={processingId === item.id}
                          onClick={() =>
                            review(
                              item.id,
                              "reject",
                              window.document
                                .getElementById(`review-${item.id}`)
                                ?.value || ""
                            )
                          }
                        >
                          <XCircle size={17} />
                          Rejeitar
                        </button>
                      </div>
                    </div>
                  )}

                  {item.reviewNote && (
                    <p className="health-review-note">
                      <strong>Nota da revisão:</strong> {item.reviewNote}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="health-panel">
          {application ? (
            <div className="health-existing-application">
              <StatusBadge status={application.status} />

              <h3>
                {application.status === "pending"
                  ? "A tua candidatura está em análise."
                  : application.status === "approved"
                    ? "A tua candidatura foi aprovada!"
                    : "A tua candidatura foi rejeitada."}
              </h3>

              <p>
                {application.status === "pending"
                  ? "O Super Administrador está a analisar os teus dados e documentos."
                  : application.status === "approved"
                    ? "A tua conta recebeu a função de profissional de saúde. Termina a sessão e inicia novamente."
                    : "Consulta a observação abaixo antes de submeteres uma nova candidatura."}
              </p>

              {application.reviewNote && (
                <div className="health-review-note">
                  <strong>Observação:</strong>
                  <p>{application.reviewNote}</p>
                </div>
              )}

              {application.status === "rejected" && (
                <button
                  type="button"
                  className="health-secondary-button"
                  onClick={() => {
                    setApplication(null);
                    setMessage("");
                  }}
                >
                  Submeter nova candidatura
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="health-panel-heading">
                <div>
                  <h3>Candidatura profissional</h3>
                  <p>
                    Preenche os dados e envia os documentos necessários.
                  </p>
                </div>

                <FileText size={25} />
              </div>

              <form
                className="health-form"
                onSubmit={submitApplication}
              >
                <div className="health-form-grid">
                  <label>
                    Número de telefone
                    <input
                      name="phone"
                      value={form.phone}
                      onChange={updateField}
                      placeholder="+244..."
                      required
                    />
                  </label>

                  <label>
                    Profissão
                    <input
                      name="profession"
                      value={form.profession}
                      onChange={updateField}
                      placeholder="Ex.: Médico, enfermeiro..."
                      required
                    />
                  </label>

                  <label>
                    Especialidade
                    <input
                      name="specialty"
                      value={form.specialty}
                      onChange={updateField}
                      placeholder="Ex.: Medicina geral"
                    />
                  </label>

                  <label>
                    Número de inscrição profissional
                    <input
                      name="registrationNumber"
                      value={form.registrationNumber}
                      onChange={updateField}
                      placeholder="Número de cédula ou registo"
                      required
                    />
                  </label>

                  <label>
                    Anos de experiência
                    <input
                      name="yearsOfExperience"
                      type="number"
                      min="0"
                      max="70"
                      value={form.yearsOfExperience}
                      onChange={updateField}
                      required
                    />
                  </label>
                </div>

                <label>
                  Por que desejas integrar a Tele Saúde?
                  <textarea
                    name="motivation"
                    value={form.motivation}
                    onChange={updateField}
                    rows={4}
                    minLength={20}
                    maxLength={2000}
                    placeholder="Apresenta brevemente a tua experiência e motivação..."
                    required
                  />
                </label>

                <div className="health-upload">
                  <Upload size={23} />

                  <strong>Documentos de credenciação</strong>

                  <p>
                    Anexa cédula profissional, certificado ou documentos
                    comprovativos. PDF, JPG ou PNG.
                  </p>

                  <small>
                    Máximo de 4 ficheiros · 1,5 MB por ficheiro · 5 MB no total
                  </small>

                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    multiple
                    onChange={handleFiles}
                  />

                  {files.map(file => (
                    <span key={`${file.name}-${file.size}`}>
                      <FileText size={15} />
                      {file.name} · {formatSize(file.size)}
                    </span>
                  ))}
                </div>

                <button
                  type="submit"
                  className="health-submit-button"
                  disabled={submitting}
                >
                  {submitting
                    ? "A enviar candidatura..."
                    : "Enviar candidatura"}
                </button>

                <p className="health-privacy-note">
                  Os documentos são privados e só podem ser consultados
                  pelo Super Administrador durante a validação.
                  O envio não concede automaticamente permissões profissionais.
                </p>
              </form>
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default HealthProfessionals;
