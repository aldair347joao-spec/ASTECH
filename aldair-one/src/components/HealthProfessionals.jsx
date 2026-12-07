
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
  RefreshCw
} from "lucide-react";

import { healthProfessionalsAPI } from "../services/api";
import HealthSpecialtiesManager from "./HealthSpecialtiesManager";
import "./HealthProfessionals.css";

const MAX_FILE_SIZE = 1.5 * 1024 * 1024;
const MAX_TOTAL_SIZE = 5 * 1024 * 1024;

const ACCEPTED_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png"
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

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");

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
          ? "Profissional aprovado com sucesso."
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
            onClick={() => setAdminTab("applications")}
          >
            Candidaturas
          </button>

          <button
            type="button"
            className={`health-admin-tab ${
              adminTab === "specialties" ? "active" : ""
            }`}
            onClick={() => setAdminTab("specialties")}
          >
            Especialidades
          </button>
        </div>
      )}

      {isSuperAdmin && adminTab === "specialties" ? (
        <HealthSpecialtiesManager />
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
                      <strong>{item.specialty || "Não indicada"}</strong>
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
