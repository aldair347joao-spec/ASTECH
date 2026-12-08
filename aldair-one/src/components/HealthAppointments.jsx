
import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  Clock,
  Video,
  Building2,
  UserRound,
  Mail,
  CheckCircle2,
  XCircle,
  Ban,
  RefreshCw,
  AlertCircle,
  ClipboardList
} from "lucide-react";

import { healthAppointmentsAPI } from "../services/api";
import "./HealthAppointments.css";

const STATUS_LABELS = {
  pending: "Pendente",
  confirmed: "Confirmada",
  rejected: "Rejeitada",
  cancelled: "Cancelada",
  completed: "Concluída",
  no_show: "Não compareceu"
};

const FILTER_OPTIONS = [
  { value: "", label: "Todas as consultas" },
  { value: "pending", label: "Pendentes" },
  { value: "confirmed", label: "Confirmadas" },
  { value: "rejected", label: "Rejeitadas" },
  { value: "cancelled", label: "Canceladas" },
  { value: "completed", label: "Concluídas" },
  { value: "no_show", label: "Não compareceu" }
];

function formatDateTime(value) {
  if (!value) return "Data não disponível";

  return new Intl.DateTimeFormat("pt-AO", {
    timeZone: "Africa/Luanda",
    dateStyle: "long",
    timeStyle: "short"
  }).format(new Date(value));
}

function getAppointmentId(appointment) {
  return appointment._id || appointment.id;
}

function HealthAppointments({ view = "patient" }) {
  const isProfessional = view === "professional";

  const [appointments, setAppointments] = useState([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const filters = filter ? { status: filter } : {};

      const response = isProfessional
        ? await healthAppointmentsAPI.getProfessionalAppointments(filters)
        : await healthAppointmentsAPI.getMyAppointments(filters);

      setAppointments(response.appointments || []);

    } catch (err) {
      setError(
        err.message || "Não foi possível carregar as consultas."
      );
    } finally {
      setLoading(false);
    }
  }, [filter, isProfessional]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  async function reviewAppointment(appointmentId, decision) {
    const message = decision === "confirm"
      ? "Desejas confirmar esta consulta?"
      : "Desejas rejeitar este pedido de consulta?";

    if (!window.confirm(message)) return;

    setProcessingId(appointmentId);
    setError("");
    setSuccess("");

    try {
      const response =
        await healthAppointmentsAPI.reviewAppointment(
          appointmentId,
          decision
        );

      setSuccess(
        response.message || "Pedido actualizado com sucesso."
      );

      await loadAppointments();

    } catch (err) {
      setError(
        err.message || "Não foi possível actualizar o pedido."
      );
    } finally {
      setProcessingId("");
    }
  }

  async function cancelAppointment(appointmentId) {
    if (!window.confirm("Tens a certeza de que desejas cancelar esta consulta?")) {
      return;
    }

    setProcessingId(appointmentId);
    setError("");
    setSuccess("");

    try {
      const response =
        await healthAppointmentsAPI.cancelAppointment(
          appointmentId,
          ""
        );

      setSuccess(
        response.message || "Consulta cancelada com sucesso."
      );

      await loadAppointments();

    } catch (err) {
      setError(
        err.message || "Não foi possível cancelar a consulta."
      );
    } finally {
      setProcessingId("");
    }
  }

  function renderAppointment(appointment) {
    const appointmentId = getAppointmentId(appointment);

    const person = isProfessional
      ? appointment.patient
      : appointment.professional;

    const personName = isProfessional
      ? person?.name || "Paciente"
      : person?.publicName || "Profissional";

    const profession = !isProfessional
      ? person?.profession
      : null;

    const canReview =
      isProfessional && appointment.status === "pending";

    const canCancel = [
      "pending",
      "confirmed"
    ].includes(appointment.status);

    const isProcessing = processingId === appointmentId;

    return (
      <article
        className="ha-card"
        key={appointmentId}
      >
        <div className="ha-card-top">
          <div className="ha-person">
            <div className="ha-avatar">
              <UserRound size={23} />
            </div>

            <div>
              <strong>{personName}</strong>

              {profession && (
                <span>{profession}</span>
              )}

              {isProfessional && person?.email && (
                <small>
                  <Mail size={13} />
                  {person.email}
                </small>
              )}
            </div>
          </div>

          <span className={`ha-status ${appointment.status}`}>
            {STATUS_LABELS[appointment.status] || appointment.status}
          </span>
        </div>

        <div className="ha-details">
          <div className="ha-detail">
            <CalendarDays size={18} />
            <div>
              <span>Data e hora</span>
              <strong>
                {formatDateTime(appointment.startAt)}
              </strong>
            </div>
          </div>

          <div className="ha-detail">
            <Clock size={18} />
            <div>
              <span>Duração</span>
              <strong>
                {appointment.durationMinutes} minutos
              </strong>
            </div>
          </div>

          <div className="ha-detail">
            {appointment.consultationMode === "online"
              ? <Video size={18} />
              : <Building2 size={18} />
            }

            <div>
              <span>Modalidade</span>
              <strong>
                {appointment.consultationMode === "online"
                  ? "Online"
                  : "Presencial"
                }
              </strong>
            </div>
          </div>
        </div>

        {appointment.patientNote && (
          <div className="ha-note">
            <strong>Observação do paciente</strong>
            <p>{appointment.patientNote}</p>
          </div>
        )}

        {appointment.cancellationReason && (
          <div className="ha-note">
            <strong>Motivo do cancelamento</strong>
            <p>{appointment.cancellationReason}</p>
          </div>
        )}

        {(canReview || canCancel) && (
          <div className="ha-actions">
            {canReview && (
              <>
                <button
                  type="button"
                  className="ha-confirm"
                  disabled={isProcessing}
                  onClick={() =>
                    reviewAppointment(appointmentId, "confirm")
                  }
                >
                  <CheckCircle2 size={17} />
                  Confirmar
                </button>

                <button
                  type="button"
                  className="ha-reject"
                  disabled={isProcessing}
                  onClick={() =>
                    reviewAppointment(appointmentId, "reject")
                  }
                >
                  <XCircle size={17} />
                  Rejeitar
                </button>
              </>
            )}

            {canCancel && (
              <button
                type="button"
                className="ha-cancel"
                disabled={isProcessing}
                onClick={() =>
                  cancelAppointment(appointmentId)
                }
              >
                <Ban size={17} />
                Cancelar consulta
              </button>
            )}

            {isProcessing && (
              <span className="ha-processing">
                <RefreshCw size={15} />
                A processar...
              </span>
            )}
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="ha-container">
      <section className="ha-heading">
        <div className="ha-heading-icon">
          <ClipboardList size={25} />
        </div>

        <div>
          <span>ALDAIR ONE · TELE SAÚDE</span>

          <h2>
            {isProfessional
              ? "Pedidos e consultas recebidas"
              : "As minhas consultas"
            }
          </h2>

          <p>
            {isProfessional
              ? "Acompanha os pedidos e gere os teus atendimentos."
              : "Consulta os teus pedidos e acompanha o estado das marcações."
            }
          </p>
        </div>
      </section>

      <div className="ha-toolbar">
        <label>
          Filtrar consultas

          <select
            value={filter}
            onChange={event => setFilter(event.target.value)}
          >
            {FILTER_OPTIONS.map(option => (
              <option
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="ha-refresh"
          onClick={loadAppointments}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Actualizar
        </button>
      </div>

      {error && (
        <div className="ha-alert error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {success && (
        <div className="ha-alert success">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      {loading ? (
        <div className="ha-empty">
          <RefreshCw className="ha-spin" size={26} />
          <p>A carregar consultas...</p>
        </div>
      ) : appointments.length === 0 ? (
        <div className="ha-empty">
          <CalendarDays size={32} />

          <strong>Nenhuma consulta encontrada</strong>

          <p>
            {isProfessional
              ? "Quando receberes pedidos de consulta, eles aparecerão aqui."
              : "Quando solicitares uma consulta, poderás acompanhá-la aqui."
            }
          </p>
        </div>
      ) : (
        <div className="ha-list">
          {appointments.map(renderAppointment)}
        </div>
      )}
    </div>
  );
}

export default HealthAppointments;
