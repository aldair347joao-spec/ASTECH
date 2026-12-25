
import { useCallback, useEffect, useState } from "react";
import {
  FlaskConical,
  RefreshCw,
  MapPin,
  Phone,
  CalendarDays,
  Clock,
  CheckCircle2,
  Truck,
  ClipboardList,
  AlertCircle,
  PackageCheck
} from "lucide-react";

import { healthLaboratoryAPI } from "../services/api";

import "./HealthTechnicianWorkspace.css";

const STATUS_LABELS = {
  technician_assigned: "Tarefa atribuída",
  on_the_way: "A caminho",
  collected: "Amostra recolhida",
  processing: "Em processamento"
};

const NEXT_STATUS = {
  technician_assigned: {
    value: "on_the_way",
    label: "Iniciar deslocação"
  },
  on_the_way: {
    value: "collected",
    label: "Confirmar recolha"
  },
  collected: {
    value: "processing",
    label: "Enviar para processamento"
  }
};

function formatDate(value) {
  if (!value) return "Não definido";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Não definido";
  }

  return new Intl.DateTimeFormat("pt-AO", {
    timeZone: "Africa/Luanda",
    dateStyle: "long"
  }).format(date);
}

function HealthTechnicianWorkspace() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState("");

  const [sampleReferences, setSampleReferences] = useState({});
  const [notes, setNotes] = useState({});

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response =
        await healthLaboratoryAPI.getTechnicianTasks();

      setTasks(response.requests || []);
    } catch (err) {
      setError(
        err.message ||
        "Não foi possível carregar as tarefas atribuídas."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  async function updateTask(task, nextStatus) {
    const taskId = task.id || task._id;

    const sampleReference =
      (sampleReferences[taskId] || "").trim();

    if (
      nextStatus === "collected" &&
      !sampleReference
    ) {
      setError(
        "Indica a referência da amostra antes de confirmar a recolha."
      );
      return;
    }

    setUpdatingId(taskId);
    setError("");
    setSuccess("");

    try {
      const response =
        await healthLaboratoryAPI.updateTaskStatus(
          taskId,
          nextStatus,
          {
            note: (notes[taskId] || "").trim(),
            sampleReference
          }
        );

      setSuccess(
        response.message ||
        "Estado da tarefa atualizado."
      );

      setSampleReferences(current => ({
        ...current,
        [taskId]: ""
      }));

      setNotes(current => ({
        ...current,
        [taskId]: ""
      }));

      await loadTasks();
    } catch (err) {
      setError(
        err.message ||
        "Não foi possível atualizar a tarefa."
      );
    } finally {
      setUpdatingId("");
    }
  }

  function renderTask(task) {
    const taskId = task.id || task._id;
    const nextAction = NEXT_STATUS[task.status];

    const patient = task.patient || {};

    const isUpdating = updatingId === taskId;

    return (
      <article
        className="htw-task-card"
        key={taskId}
      >
        <header className="htw-task-header">
          <div className="htw-task-icon">
            <FlaskConical size={22} />
          </div>

          <div className="htw-task-title">
            <strong>
              Pedido laboratorial
            </strong>

            <span>
              {STATUS_LABELS[task.status] || task.status}
            </span>
          </div>

          <span className={`htw-status ${task.status}`}>
            {STATUS_LABELS[task.status] || task.status}
          </span>
        </header>

        <div className="htw-task-details">
          <div>
            <span>Paciente</span>
            <strong>{patient.name || "Paciente"}</strong>
          </div>

          <div>
            <span>Data confirmada</span>
            <strong>
              {formatDate(task.confirmedDate)}
            </strong>
          </div>

          <div>
            <span>Período</span>
            <strong>
              {task.confirmedPeriod || "Não definido"}
            </strong>
          </div>

          <div>
            <span>Modalidade</span>
            <strong>
              {task.serviceMode === "home"
                ? "Recolha ao domicílio"
                : "Visita ao laboratório"}
            </strong>
          </div>
        </div>

        {task.serviceMode === "home" && (
          <div className="htw-contact">
            <div>
              <MapPin size={17} />
              <span>
                {task.address || "Morada não indicada"}
              </span>
            </div>

            <div>
              <Phone size={17} />
              <span>
                {task.contactPhone || "Telefone não indicado"}
              </span>
            </div>
          </div>
        )}

        <section className="htw-exams">
          <h4>Exames solicitados</h4>

          {Array.isArray(task.exams) &&
            task.exams.map((exam, index) => (
              <div
                className="htw-exam"
                key={exam.exam || exam._id || index}
              >
                <ClipboardList size={16} />

                <span>
                  {exam.name ||
                    exam.examName ||
                    "Exame laboratorial"}
                </span>
              </div>
            ))}
        </section>

        {task.patientNote && (
          <div className="htw-patient-note">
            <strong>Observação do paciente</strong>
            <p>{task.patientNote}</p>
          </div>
        )}

        {task.sampleReference && (
          <div className="htw-sample-reference">
            <PackageCheck size={17} />
            Referência da amostra: {task.sampleReference}
          </div>
        )}

        {nextAction && (
          <div className="htw-task-actions">
            {task.status === "on_the_way" && (
              <label>
                Referência da amostra
                <input
                  value={sampleReferences[taskId] || ""}
                  onChange={event =>
                    setSampleReferences(current => ({
                      ...current,
                      [taskId]: event.target.value
                    }))
                  }
                  placeholder="Introduz a referência da amostra"
                  maxLength={100}
                />
              </label>
            )}

            <label>
              Observação da tarefa (opcional)
              <textarea
                rows={2}
                maxLength={500}
                value={notes[taskId] || ""}
                onChange={event =>
                  setNotes(current => ({
                    ...current,
                    [taskId]: event.target.value
                  }))
                }
                placeholder="Adiciona uma observação..."
              />
            </label>

            <button
              type="button"
              disabled={
                isUpdating ||
                (
                  task.status === "on_the_way" &&
                  !sampleReferences[taskId]?.trim()
                )
              }
              onClick={() =>
                updateTask(task, nextAction.value)
              }
            >
              {isUpdating ? (
                <>
                  <RefreshCw className="htw-spin" size={17} />
                  A atualizar...
                </>
              ) : (
                <>
                  <CheckCircle2 size={17} />
                  {nextAction.label}
                </>
              )}
            </button>
          </div>
        )}

        {task.status === "processing" && (
          <div className="htw-processing">
            <CheckCircle2 size={18} />
            Amostra entregue para processamento laboratorial.
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="htw-container">
      <header className="htw-heading">
        <div className="htw-heading-icon">
          <FlaskConical size={25} />
        </div>

        <div>
          <span>ALDAIR ONE · TELE SAÚDE</span>
          <h2>As minhas tarefas laboratoriais</h2>
          <p>
            Consulta os pedidos que te foram atribuídos
            e atualiza o progresso das recolhas.
          </p>
        </div>
      </header>

      {error && (
        <div className="htw-alert error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {success && (
        <div className="htw-alert success">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      <div className="htw-toolbar">
        <div>
          <strong>{tasks.length}</strong>
          <span> tarefa(s) atribuída(s)</span>
        </div>

        <button
          type="button"
          onClick={loadTasks}
          disabled={loading}
        >
          <RefreshCw
            size={17}
            className={loading ? "htw-spin" : ""}
          />
          Actualizar
        </button>
      </div>

      {loading ? (
        <div className="htw-empty">
          <RefreshCw className="htw-spin" size={28} />
          <strong>A carregar tarefas...</strong>
        </div>
      ) : tasks.length === 0 ? (
        <div className="htw-empty">
          <CalendarDays size={34} />

          <strong>Não tens tarefas atribuídas</strong>

          <p>
            Quando a administração te atribuir um pedido
            laboratorial, ele aparecerá nesta área.
          </p>
        </div>
      ) : (
        <div className="htw-task-list">
          {tasks.map(renderTask)}
        </div>
      )}
    </div>
  );
}

export default HealthTechnicianWorkspace;
