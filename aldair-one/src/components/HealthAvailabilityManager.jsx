
import { useEffect, useState } from "react";
import {
  CalendarDays,
  Clock,
  Save,
  Plus,
  Trash2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Power
} from "lucide-react";

import { healthAvailabilityAPI } from "../services/api";
import "./HealthAvailabilityManager.css";

const DAYS = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado"
];

const DEFAULT_SCHEDULE = DAYS.map((_, dayOfWeek) => ({
  dayOfWeek,
  enabled: false,
  intervals: []
}));

const DEFAULT_FORM = {
  weeklySchedule: DEFAULT_SCHEDULE,
  slotDurationMinutes: 30,
  minimumNoticeHours: 2,
  bookingWindowDays: 30,
  isAcceptingAppointments: false
};

function HealthAvailabilityManager() {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");

  async function loadAvailability() {
    setLoading(true);
    setMessage("");

    try {
      const response =
        await healthAvailabilityAPI.getMyAvailability();

      const availability = response.availability;

      if (availability) {
        const schedule = DAYS.map((_, dayOfWeek) => {
          const savedDay = availability.weeklySchedule?.find(
            item => Number(item.dayOfWeek) === dayOfWeek
          );

          return savedDay
            ? {
                dayOfWeek,
                enabled: Boolean(savedDay.enabled),
                intervals: Array.isArray(savedDay.intervals)
                  ? savedDay.intervals.map(interval => ({
                      start: interval.start || "09:00",
                      end: interval.end || "12:00"
                    }))
                  : []
              }
            : {
                dayOfWeek,
                enabled: false,
                intervals: []
              };
        });

        setForm({
          weeklySchedule: schedule,
          slotDurationMinutes:
            availability.slotDurationMinutes ?? 30,
          minimumNoticeHours:
            availability.minimumNoticeHours ?? 2,
          bookingWindowDays:
            availability.bookingWindowDays ?? 30,
          isAcceptingAppointments:
            Boolean(availability.isAcceptingAppointments)
        });
      }
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAvailability();
  }, []);

  function updateDay(dayIndex, changes) {
    setForm(previous => ({
      ...previous,
      weeklySchedule: previous.weeklySchedule.map((day, index) =>
        index === dayIndex
          ? { ...day, ...changes }
          : day
      )
    }));
  }

  function toggleDay(dayIndex) {
    const day = form.weeklySchedule[dayIndex];

    updateDay(dayIndex, {
      enabled: !day.enabled,
      intervals:
        !day.enabled && day.intervals.length === 0
          ? [{ start: "09:00", end: "17:00" }]
          : day.intervals
    });
  }

  function addInterval(dayIndex) {
    const day = form.weeklySchedule[dayIndex];

    if (day.intervals.length >= 4) {
      setMessage("Cada dia permite no máximo quatro intervalos.");
      setMessageType("error");
      return;
    }

    updateDay(dayIndex, {
      intervals: [
        ...day.intervals,
        { start: "14:00", end: "18:00" }
      ]
    });
  }

  function updateInterval(dayIndex, intervalIndex, field, value) {
    const day = form.weeklySchedule[dayIndex];

    const intervals = day.intervals.map((interval, index) =>
      index === intervalIndex
        ? { ...interval, [field]: value }
        : interval
    );

    updateDay(dayIndex, { intervals });
  }

  function removeInterval(dayIndex, intervalIndex) {
    const day = form.weeklySchedule[dayIndex];

    const intervals = day.intervals.filter(
      (_, index) => index !== intervalIndex
    );

    updateDay(dayIndex, {
      intervals,
      enabled: intervals.length > 0 ? day.enabled : false
    });
  }

  function validateSchedule() {
    for (const day of form.weeklySchedule) {
      if (!day.enabled) continue;

      if (day.intervals.length === 0) {
        return `Adiciona pelo menos um horário para ${DAYS[day.dayOfWeek]}.`;
      }

      const intervals = day.intervals.map(interval => {
        const start = interval.start.split(":").map(Number);
        const end = interval.end.split(":").map(Number);

        return {
          start: start[0] * 60 + start[1],
          end: end[0] * 60 + end[1]
        };
      }).sort((a, b) => a.start - b.start);

      for (let index = 0; index < intervals.length; index++) {
        if (intervals[index].end <= intervals[index].start) {
          return `O horário final deve ser posterior ao inicial em ${DAYS[day.dayOfWeek]}.`;
        }

        if (
          index > 0 &&
          intervals[index].start < intervals[index - 1].end
        ) {
          return `Existem horários sobrepostos em ${DAYS[day.dayOfWeek]}.`;
        }
      }
    }

    if (
      form.isAcceptingAppointments &&
      !form.weeklySchedule.some(
        day => day.enabled && day.intervals.length > 0
      )
    ) {
      return "Configura pelo menos um dia antes de aceitar marcações.";
    }

    return null;
  }

  async function saveAvailability(event) {
    event.preventDefault();
    setMessage("");

    const validationError = validateSchedule();

    if (validationError) {
      setMessage(validationError);
      setMessageType("error");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        weeklySchedule: form.weeklySchedule,
        slotDurationMinutes: Number(form.slotDurationMinutes),
        minimumNoticeHours: Number(form.minimumNoticeHours),
        bookingWindowDays: Number(form.bookingWindowDays),
        isAcceptingAppointments: form.isAcceptingAppointments
      };

      const response =
        await healthAvailabilityAPI.updateMyAvailability(payload);

      if (response.availability) {
        const saved = response.availability;

        setForm(previous => ({
          ...previous,
          weeklySchedule: saved.weeklySchedule || previous.weeklySchedule,
          slotDurationMinutes: saved.slotDurationMinutes,
          minimumNoticeHours: saved.minimumNoticeHours,
          bookingWindowDays: saved.bookingWindowDays,
          isAcceptingAppointments: saved.isAcceptingAppointments
        }));
      }

      setMessage(
        response.message || "Agenda actualizada com sucesso."
      );
      setMessageType("success");

    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="ha-panel ha-loading">
        <RefreshCw className="ha-spin" size={26} />
        <p>A carregar a tua agenda...</p>
      </section>
    );
  }

  return (
    <div className="ha-container">
      <section className="ha-header">
        <div className="ha-header-icon">
          <CalendarDays size={28} />
        </div>

        <div>
          <span>ALDAIR ONE · TELE SAÚDE</span>
          <h2>Gestão da agenda</h2>
          <p>
            Define os dias e horários em que estás disponível
            para receber consultas.
          </p>
        </div>
      </section>

      <section className="ha-information">
        <AlertCircle size={19} />
        <p>
          Os horários configurados serão utilizados para apresentar
          a tua disponibilidade aos pacientes. As marcações serão
          activadas numa próxima etapa.
        </p>
      </section>

      {message && (
        <div className={`ha-message ${messageType}`} role="status">
          {messageType === "success"
            ? <CheckCircle2 size={19} />
            : <AlertCircle size={19} />}
          {message}
        </div>
      )}

      <form className="ha-form" onSubmit={saveAvailability}>
        <section className="ha-section">
          <div className="ha-section-heading">
            <CalendarDays size={21} />
            <div>
              <h3>Horário semanal</h3>
              <p>
                Activa os dias em que podes atender pacientes.
              </p>
            </div>
          </div>

          <div className="ha-days">
            {form.weeklySchedule.map(day => (
              <div className="ha-day-card" key={day.dayOfWeek}>
                <div className="ha-day-heading">
                  <label className="ha-day-toggle">
                    <input
                      type="checkbox"
                      checked={day.enabled}
                      onChange={() => toggleDay(day.dayOfWeek)}
                    />
                    <span>{DAYS[day.dayOfWeek]}</span>
                  </label>

                  <span className={
                    day.enabled ? "ha-day-active" : "ha-day-inactive"
                  }>
                    {day.enabled ? "Disponível" : "Indisponível"}
                  </span>
                </div>

                {day.enabled && (
                  <div className="ha-intervals">
                    {day.intervals.map((interval, intervalIndex) => (
                      <div
                        className="ha-interval"
                        key={intervalIndex}
                      >
                        <label>
                          Início
                          <input
                            type="time"
                            value={interval.start}
                            onChange={event =>
                              updateInterval(
                                day.dayOfWeek,
                                intervalIndex,
                                "start",
                                event.target.value
                              )
                            }
                            required
                          />
                        </label>

                        <label>
                          Fim
                          <input
                            type="time"
                            value={interval.end}
                            onChange={event =>
                              updateInterval(
                                day.dayOfWeek,
                                intervalIndex,
                                "end",
                                event.target.value
                              )
                            }
                            required
                          />
                        </label>

                        <button
                          type="button"
                          className="ha-remove"
                          onClick={() =>
                            removeInterval(day.dayOfWeek, intervalIndex)
                          }
                          aria-label="Remover horário"
                          title="Remover horário"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      className="ha-add"
                      onClick={() => addInterval(day.dayOfWeek)}
                      disabled={day.intervals.length >= 4}
                    >
                      <Plus size={16} />
                      Adicionar intervalo
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="ha-section">
          <div className="ha-section-heading">
            <Clock size={21} />
            <div>
              <h3>Configurações das consultas</h3>
              <p>
                Define a duração e as regras para futuras marcações.
              </p>
            </div>
          </div>

          <div className="ha-settings-grid">
            <label>
              Duração de cada consulta
              <select
                value={form.slotDurationMinutes}
                onChange={event =>
                  setForm(previous => ({
                    ...previous,
                    slotDurationMinutes: Number(event.target.value)
                  }))
                }
              >
                {[15, 20, 30, 45, 60, 90, 120].map(minutes => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutos
                  </option>
                ))}
              </select>
            </label>

            <label>
              Antecedência mínima
              <select
                value={form.minimumNoticeHours}
                onChange={event =>
                  setForm(previous => ({
                    ...previous,
                    minimumNoticeHours: Number(event.target.value)
                  }))
                }
              >
                {[0, 1, 2, 4, 6, 12, 24, 48, 72, 168, 336, 720].map(hours => (
                  <option key={hours} value={hours}>
                    {hours === 0
                      ? "Sem antecedência"
                      : hours < 24
                        ? `${hours} horas`
                        : `${hours / 24} dias`}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Até quando aceitar marcações?
              <select
                value={form.bookingWindowDays}
                onChange={event =>
                  setForm(previous => ({
                    ...previous,
                    bookingWindowDays: Number(event.target.value)
                  }))
                }
              >
                {[7, 14, 30, 45, 60, 90, 120, 180].map(days => (
                  <option key={days} value={days}>
                    {days} dias
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="ha-acceptance">
          <div className="ha-acceptance-icon">
            <Power size={22} />
          </div>

          <div className="ha-acceptance-text">
            <strong>Aceitar marcações</strong>
            <p>
              Quando activado, a tua disponibilidade poderá ser
              apresentada aos pacientes para futuras marcações.
            </p>
          </div>

          <label className="ha-switch">
            <input
              type="checkbox"
              checked={form.isAcceptingAppointments}
              onChange={event =>
                setForm(previous => ({
                  ...previous,
                  isAcceptingAppointments: event.target.checked
                }))
              }
            />
            <span />
          </label>
        </section>

        <div className="ha-timezone">
          <strong>Fuso horário</strong>
          <span>Africa/Luanda (UTC+1)</span>
        </div>

        <button
          type="submit"
          className="ha-save"
          disabled={saving}
        >
          {saving ? (
            <>
              <RefreshCw size={18} className="ha-spin" />
              A guardar agenda...
            </>
          ) : (
            <>
              <Save size={18} />
              Guardar disponibilidade
            </>
          )}
        </button>

        <button
          type="button"
          className="ha-reload"
          onClick={loadAvailability}
          disabled={saving}
        >
          <RefreshCw size={16} />
          Recarregar horários guardados
        </button>
      </form>
    </div>
  );
}

export default HealthAvailabilityManager;
