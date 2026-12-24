
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CalendarDays,
  Clock3,
  MapPin,
  Phone,
  RefreshCw,
  FlaskConical,
  CheckCircle2,
  Navigation,
  ClipboardList,
  AlertCircle
} from "lucide-react";

import { healthLaboratoryAPI } from "../services/api";
import "./HealthLaboratoryTechnician.css";

const STATUS_LABELS = {
  technician_assigned: "Atribuído",
  on_the_way: "A caminho",
  collected: "Amostra recolhida",
  processing: "Em processamento"
};

const PERIOD_LABELS = {
  "08-10": "08h00 – 10h00",
  "10-12": "10h00 – 12h00",
  "13-15": "13h00 – 15h00",
  "15-17": "15h00 – 17h00"
};

function formatDate(value) {
  if (!value) return "Data não definida";

  return new Intl.DateTimeFormat("pt-AO", {
    dateStyle: "long",
    timeZone: "Africa/Luanda"
  }).format(new Date(value));
}

function formatDateTime(value) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("pt-AO", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Africa/Luanda"
  }).format(new Date(value));
}

function getNextAction(status) {
  const actions = {
    technician_assigned: {
      status: "on_the_way",
      label: "Iniciar deslocação",
      icon: Navigation
    },
    on_the_way: {
      status: "collected",
      label: "Registar recolha",
      icon: CheckCircle2
    },
    collected: {
      status: "processing",
      label: "Enviar para processamento",
      icon: FlaskConical
    }
  };

  return actions[status] || null;
}

function HealthLaboratoryTechnician() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [sampleReferences, setSampleReferences] = useState({});
  const [notes, setNotes] = useState({});

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response =
        await healthLaboratoryAPI.getTechnicianTasks();

      setTasks(response.requests || []);
    } catch (err) {
      setError(
        err.message || "Não foi possível carregar as tarefas."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const stats = useMemo(() => ({
    total: tasks.length,
    assigned: tasks.filter(
      task => task.status === "technician_assigned"
    ).length,
    underway: tasks.filter(
      task => task.status === "on_the_way"
    ).length,
    processing: tasks.filter(
      task => ["collected", "processing"].includes(task.status)
    ).length
  }), [tasks]);

  async function updateStatus(task) {
    const action = getNextAction(task.status);

    if (!action) return;

    const sampleReference =
      sampleReferences[task.id] || "";

    if (
      action.status === "collected" &&
      !sampleReference.trim()
    ) {
      setError(
        "Indica a referência da amostra antes de confirmar a recolha."
      );
      return;
    }

    setUpdatingId(task.id);
    setError("");
    setSuccess("");

    try {
      const details = {
        note: notes[task.id] || ""
      };

      if (action.status === "collected") {
        details.sampleReference = sampleReference.trim();
      }

      const response =
        await healthLaboratoryAPI.updateTaskStatus(
          task.id,
          action.status,
          details
        );

      if (response.success) {
        setSuccess(response.message || "Estado atualizado.");
        await loadTasks();
      }
    } catch (err) {
      setError(
        err.message || "Não foi possível atualizar a tarefa."
      );
    } finally {
      setUpdatingId("");
    }
  }

  function renderAddress(task) {
    const address = task.address || {};

    if (task.serviceMode !== "home_collection") {
      return "Atendimento nas instalações do laboratório.";
    }

    return [
      address.province,
      address.municipality,
      address.neighborhood,
      address.street,
      address.reference
    ].filter(Boolean).join(", ") || "Morada não indicada.";
  }

  if (loading) {
    return (
      <section className="lab-tech-page">
        <div className="lab-tech-loading">
          <RefreshCw className="lab-tech-spin" size={28} />
          <p>A carregar as tuas tarefas...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="lab-tech-page">
      <header className="lab-tech-header">
        <div>
          <span className="lab-tech-eyebrow">
            ALDAIR ONE · TELE SAÚDE
          </span>

          <h1>Área do Técnico</h1>

          <p>
            Consulta as recolhas atribuídas e acompanha
            o andamento do teu trabalho.
          </p>
        </div>

        <button
          type="button"
          className="lab-tech-refresh"
          onClick={loadTasks}
          disabled={loading}
        >
          <RefreshCw size={17} />
          Atualizar
        </button>
      </header>

      {error && (
        <div className="lab-tech-alert error" role="alert">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {success && (
        <div className="lab-tech-alert success" role="status">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      <div className="lab-tech-stats">
        <article className="lab-tech-stat">
          <ClipboardList size={21} />
          <div>
            <strong>{stats.total}</strong>
            <span>Tarefas ativas</span>
          </div>
        </article>

        <article className="lab-tech-stat">
          <CalendarDays size={21} />
          <div>
            <strong>{stats.assigned}</strong>
            <span>Por iniciar</span>
          </div>
        </article>

        <article className="lab-tech-stat">
          <Navigation size={21} />
          <div>
            <strong>{stats.underway}</strong>
            <span>Em deslocação</span>
          </div>
        </article>

        <article className="lab-tech-stat">
          <FlaskConical size={21} />
          <div>
            <strong>{stats.processing}</strong>
            <span>Recolhidas / processamento</span>
          </div>
        </article>
      </div>

      <div className="lab-tech-section-heading">
        <div>
          <h2>As minhas tarefas</h2>
          <p>Pedidos atribuídos à tua conta de técnico.</p>
        </div>
      </div>

      {tasks.length === 0 ? (
        <div className="lab-tech-empty">
          <ClipboardList size={38} />
          <h3>Não tens tarefas atribuídas</h3>
          <p>
            Quando a administração te atribuir uma recolha,
            ela aparecerá automaticamente nesta área.
          </p>
          <button type="button" onClick={loadTasks}>
            <RefreshCw size={16} />
            Verificar novamente
          </button>
        </div>
      ) : (
        <div className="lab-tech-task-list">
          {tasks.map(task => {
            const action = getNextAction(task.status);
            const ActionIcon = action?.icon;

            return (
              <article className="lab-tech-task" key={task.id}>
                <div className="lab-tech-task-top">
                  <div>
                    <span className="lab-tech-request-id">
                      PEDIDO #{String(task.id).slice(-8).toUpperCase()}
                    </span>

                    <h3>
                      {task.patient?.name || "Paciente"}
                    </h3>
                  </div>

                  <span
                    className={`lab-tech-status status-${task.status}`}
                  >
                    {STATUS_LABELS[task.status] || task.status}
                  </span>
                </div>

                <div className="lab-tech-details">
                  <div>
                    <CalendarDays size={17} />
                    <span>
                      <strong>Data confirmada</strong>
                      {formatDate(task.confirmedDate)}
                    </span>
                  </div>

                  <div>
                    <Clock3 size={17} />
                    <span>
                      <strong>Período</strong>
                      {PERIOD_LABELS[task.confirmedPeriod] || "Não definido"}
                    </span>
                  </div>

                  <div>
                    <MapPin size={17} />
                    <span>
                      <strong>Local de atendimento</strong>
                      {renderAddress(task)}
                    </span>
                  </div>

                  <div>
                    <Phone size={17} />
                    <span>
                      <strong>Contacto</strong>
                      {task.contactPhone || "Não indicado"}
                    </span>
                  </div>
                </div>

                <div className="lab-tech-exams">
                  <strong>
                    <FlaskConical size={17} />
                    Exames solicitados
                  </strong>

                  <div className="lab-tech-exam-tags">
                    {(task.exams || []).map((exam, index) => (
                      <span key={`${exam.name}-${index}`}>
                        {exam.name}
                      </span>
                    ))}
                  </div>
                </div>

                {task.patientNote && (
                  <div className="lab-tech-patient-note">
                    <strong>Observação do paciente</strong>
                    <p>{task.patientNote}</p>
                  </div>
                )}

                {task.status === "collected" ||
                task.status === "processing" ? (
                  <div className="lab-tech-sample-info">
                    <strong>Referência da amostra</strong>
                    <span>{task.sampleReference || "Não registada"}</span>

                    {task.collectedAt && (
                      <small>
                        Recolhida em {formatDateTime(task.collectedAt)}
                      </small>
                    )}
                  </div>
                ) : null}

                {action && (
                  <div className="lab-tech-actions">
                    {action.status === "collected" && (
                      <label className="lab-tech-field">
                        Referência da amostra *
                        <input
                          type="text"
                          value={sampleReferences[task.id] || ""}
                          onChange={event =>
                            setSampleReferences(previous => ({
                              ...previous,
                              [task.id]: event.target.value
                            }))
                          }
                          placeholder="Ex.: AM-2026-001"
                          maxLength={100}
                        />
                      </label>
                    )}

                    <label className="lab-tech-field">
                      Nota operacional (opcional)
                      <textarea
                        rows="2"
                        value={notes[task.id] || ""}
                        onChange={event =>
                          setNotes(previous => ({
                            ...previous,
                            [task.id]: event.target.value
                          }))
                        }
                        placeholder="Adiciona uma observação sobre esta tarefa..."
                        maxLength={500}
                      />
                    </label>

                    <button
                      type="button"
                      className="lab-tech-action-button"
                      onClick={() => updateStatus(task)}
                      disabled={updatingId === task.id}
                    >
                      {updatingId === task.id ? (
                        <RefreshCw size={17} className="lab-tech-spin" />
                      ) : (
                        <ActionIcon size={17} />
                      )}

                      {updatingId === task.id
                        ? "A atualizar..."
                        : action.label}
                    </button>
                  </div>
                )}

                {!action && (
                  <div className="lab-tech-completed">
                    <CheckCircle2 size={18} />
                    Esta tarefa já foi encaminhada para processamento.
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default HealthLaboratoryTechnician;
