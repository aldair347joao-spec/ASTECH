
import { useEffect, useState } from "react";
import {
  CalendarDays,
  Clock,
  Video,
  Building2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  Send
} from "lucide-react";

import {
  healthAppointmentsAPI,
  healthAvailabilityAPI
} from "../services/api";

import "./HealthAppointmentBooking.css";

function getLuandaDate() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Africa/Luanda",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = {};

  parts.forEach(part => {
    values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatDate(dateString) {
  if (!dateString) return "";

  const [year, month, day] = dateString.split("-");

  return `${day}/${month}/${year}`;
}

function HealthAppointmentBooking({
  professional,
  onBack
}) {
  const today = getLuandaDate();

  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedTime, setSelectedTime] = useState("");
  const [consultationMode, setConsultationMode] = useState(
    professional.consultationModes?.[0] || "online"
  );

  const [patientNote, setPatientNote] = useState("");

  const [availability, setAvailability] = useState(null);
  const [slots, setSlots] = useState([]);

  const [loadingAvailability, setLoadingAvailability] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;

    async function loadAvailability() {
      setLoadingAvailability(true);
      setError("");

      try {
        const response =
          await healthAvailabilityAPI.getProfessionalAvailability(
            professional.id
          );

        if (!active) return;

        if (!response.available || !response.availability) {
          setAvailability(null);
          setError(
            response.message ||
            "Este profissional não está a aceitar marcações."
          );
          return;
        }

        setAvailability(response.availability);

      } catch (err) {
        if (active) {
          setError(
            err.message ||
            "Não foi possível consultar a disponibilidade."
          );
        }
      } finally {
        if (active) {
          setLoadingAvailability(false);
        }
      }
    }

    loadAvailability();

    return () => {
      active = false;
    };
  }, [professional.id]);

  useEffect(() => {
    if (!availability || !selectedDate) return;

    let active = true;

    async function loadSlots() {
      setLoadingSlots(true);
      setSelectedTime("");
      setError("");

      try {
        const response =
          await healthAppointmentsAPI.getAvailableSlots(
            professional.id,
            selectedDate
          );

        if (active) {
          setSlots(response.slots || []);
        }

      } catch (err) {
        if (active) {
          setSlots([]);
          setError(
            err.message ||
            "Não foi possível carregar os horários livres."
          );
        }
      } finally {
        if (active) {
          setLoadingSlots(false);
        }
      }
    }

    loadSlots();

    return () => {
      active = false;
    };
  }, [professional.id, selectedDate, availability]);

  async function submitAppointment(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedTime) {
      setError("Escolhe um horário disponível.");
      return;
    }

    setSubmitting(true);

    try {
      const response =
        await healthAppointmentsAPI.createAppointment({
          professionalId: professional.id,
          date: selectedDate,
          time: selectedTime,
          consultationMode,
          patientNote: patientNote.trim()
        });

      setSuccess(
        response.message ||
        "O teu pedido de consulta foi enviado com sucesso."
      );

      setSelectedTime("");
      setPatientNote("");

      // Actualizar os horários após a reserva.
      const slotsResponse =
        await healthAppointmentsAPI.getAvailableSlots(
          professional.id,
          selectedDate
        );

      setSlots(slotsResponse.slots || []);

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível enviar o pedido de consulta."
      );

      // Actualizar disponibilidade caso outro paciente
      // tenha reservado o horário entretanto.
      try {
        const response =
          await healthAppointmentsAPI.getAvailableSlots(
            professional.id,
            selectedDate
          );

        setSlots(response.slots || []);
      } catch {
        // Mantém a mensagem de erro original.
      }

    } finally {
      setSubmitting(false);
    }
  }

  const maxDate = availability
    ? addDays(today, availability.bookingWindowDays)
    : today;

  if (loadingAvailability) {
    return (
      <section className="hab-panel hab-state">
        <RefreshCw className="hab-spin" size={27} />
        <p>A consultar a agenda do profissional...</p>
      </section>
    );
  }

  if (!availability) {
    return (
      <section className="hab-panel">
        <button
          type="button"
          className="hab-back"
          onClick={onBack}
        >
          <ArrowLeft size={17} />
          Voltar ao perfil
        </button>

        <div className="hab-message error">
          <AlertCircle size={20} />
          {error || "Não existe disponibilidade para marcações."}
        </div>
      </section>
    );
  }

  return (
    <div className="hab-container">
      <button
        type="button"
        className="hab-back"
        onClick={onBack}
      >
        <ArrowLeft size={17} />
        Voltar ao perfil
      </button>

      <section className="hab-header">
        <div className="hab-header-icon">
          <CalendarDays size={27} />
        </div>

        <div>
          <span>ALDAIR ONE · TELE SAÚDE</span>
          <h2>Marcar consulta</h2>
          <p>
            Escolhe a data, modalidade e horário para solicitar
            uma consulta com {professional.publicName}.
          </p>
        </div>
      </section>

      <section className="hab-professional">
        <div>
          <strong>{professional.publicName}</strong>
          <span>{professional.profession}</span>
        </div>

        <div className="hab-fee">
          {new Intl.NumberFormat("pt-AO", {
            style: "currency",
            currency: professional.currency || "AOA"
          }).format(Number(professional.consultationFee || 0))}
        </div>
      </section>

      {error && (
        <div className="hab-message error" role="alert">
          <AlertCircle size={19} />
          {error}
        </div>
      )}

      {success && (
        <div className="hab-message success" role="status">
          <CheckCircle2 size={20} />
          <div>
            <strong>Pedido enviado!</strong>
            <p>{success}</p>
            <small>
              A consulta ficará pendente até à análise do profissional.
              Poderás acompanhar o pedido nas tuas consultas.
            </small>
          </div>
        </div>
      )}

      <form className="hab-form" onSubmit={submitAppointment}>
        <section className="hab-section">
          <div className="hab-section-title">
            <CalendarDays size={20} />
            <div>
              <h3>1. Escolher a data</h3>
              <p>Indica o dia em que pretendes ser atendido.</p>
            </div>
          </div>

          <label className="hab-field">
            Data da consulta
            <input
              type="date"
              value={selectedDate}
              min={today}
              max={maxDate}
              onChange={event => {
                setSelectedDate(event.target.value);
                setSuccess("");
              }}
              required
            />
          </label>

          <p className="hab-hint">
            Disponibilidade até {formatDate(maxDate)}.
            Fuso horário: Africa/Luanda (UTC+1).
          </p>
        </section>

        <section className="hab-section">
          <div className="hab-section-title">
            <Clock size={20} />
            <div>
              <h3>2. Escolher o horário</h3>
              <p>
                {formatDate(selectedDate)} · Horários livres
              </p>
            </div>
          </div>

          {loadingSlots ? (
            <div className="hab-inline-loading">
              <RefreshCw className="hab-spin" size={21} />
              A procurar horários...
            </div>
          ) : slots.length === 0 ? (
            <div className="hab-empty">
              <CalendarDays size={25} />
              <strong>Sem horários disponíveis</strong>
              <p>
                Escolhe outra data para consultar a disponibilidade.
              </p>
            </div>
          ) : (
            <>
              <div className="hab-slots">
                {slots.map(slot => (
                  <button
                    type="button"
                    key={slot.time}
                    className={
                      selectedTime === slot.time
                        ? "hab-slot selected"
                        : "hab-slot"
                    }
                    onClick={() => {
                      setSelectedTime(slot.time);
                      setSuccess("");
                    }}
                  >
                    <Clock size={15} />
                    {slot.time}
                  </button>
                ))}
              </div>

              <p className="hab-hint">
                Duração de cada consulta:{" "}
                {availability.slotDurationMinutes} minutos.
              </p>
            </>
          )}
        </section>

        <section className="hab-section">
          <div className="hab-section-title">
            <Video size={20} />
            <div>
              <h3>3. Modalidade de atendimento</h3>
              <p>Escolhe como pretendes realizar a consulta.</p>
            </div>
          </div>

          <div className="hab-modes">
            {professional.consultationModes?.includes("online") && (
              <button
                type="button"
                className={
                  consultationMode === "online"
                    ? "hab-mode selected"
                    : "hab-mode"
                }
                onClick={() => setConsultationMode("online")}
              >
                <Video size={22} />
                <strong>Online</strong>
                <span>Por videoconferência</span>
              </button>
            )}

            {professional.consultationModes?.includes("in_person") && (
              <button
                type="button"
                className={
                  consultationMode === "in_person"
                    ? "hab-mode selected"
                    : "hab-mode"
                }
                onClick={() => setConsultationMode("in_person")}
              >
                <Building2 size={22} />
                <strong>Presencial</strong>
                <span>No local de atendimento</span>
              </button>
            )}
          </div>
        </section>

        <section className="hab-section">
          <div className="hab-section-title">
            <Send size={20} />
            <div>
              <h3>4. Observação (opcional)</h3>
              <p>Podes acrescentar uma breve informação para o profissional.</p>
            </div>
          </div>

          <label className="hab-field">
            Mensagem
            <textarea
              value={patientNote}
              onChange={event => setPatientNote(event.target.value)}
              maxLength={1000}
              rows={4}
              placeholder="Escreve aqui uma observação..."
            />
          </label>

          <p className="hab-hint">
            Máximo de 1000 caracteres.
          </p>
        </section>

        <button
          type="submit"
          className="hab-submit"
          disabled={
            submitting ||
            loadingSlots ||
            !selectedTime ||
            !consultationMode
          }
        >
          {submitting ? (
            <>
              <RefreshCw size={18} className="hab-spin" />
              A enviar pedido...
            </>
          ) : (
            <>
              <CalendarDays size={18} />
              Solicitar consulta
            </>
          )}
        </button>

        <p className="hab-disclaimer">
          O pedido só fica confirmado depois de ser aceite pelo profissional.
        </p>
      </form>
    </div>
  );
}

export default HealthAppointmentBooking;
