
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
  ClipboardList,
  CreditCard,
  Upload,
  FileText,
  ShieldCheck,
  X,
  Smartphone,
  Building
} from "lucide-react";

import {
  healthAppointmentsAPI,
  healthPaymentsAPI
} from "../services/api";

import HealthConsultationRoom from "./HealthConsultationRoom";
import "./HealthAppointments.css";

const STATUS_LABELS = {
  pending: "Pendente",
  confirmed: "Confirmada",
  rejected: "Rejeitada",
  cancelled: "Cancelada",
  completed: "Concluída",
  no_show: "Não compareceu"
};

const PAYMENT_STATUS = {
  awaiting_payment: "A aguardar pagamento",
  under_review: "Comprovativo em análise",
  approved: "Pagamento aprovado",
  rejected: "Pagamento rejeitado",
  cancelled: "Pagamento cancelado"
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

const PAYMENT_METHODS = [
  {
    value: "multicaixa_express",
    label: "Multicaixa Express"
  },
  {
    value: "bank_transfer_bfa",
    label: "Transferência BFA"
  }
];

function formatDateTime(value) {
  if (!value) return "Data não disponível";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Data não disponível";
  }

  return new Intl.DateTimeFormat("pt-AO", {
    timeZone: "Africa/Luanda",
    dateStyle: "long",
    timeStyle: "short"
  }).format(date);
}

function formatMoney(value) {
  return new Intl.NumberFormat("pt-AO", {
    style: "currency",
    currency: "AOA",
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

function getAppointmentId(appointment) {
  return appointment._id || appointment.id;
}

function getPaymentAppointmentId(payment) {
  return payment.appointment?._id ||
    payment.appointment?.id ||
    payment.appointment;
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(
      new Error("Não foi possível ler o ficheiro selecionado.")
    );

    reader.readAsDataURL(file);
  });
}

function HealthAppointments({ view = "patient" }) {
  const isProfessional = view === "professional";

  const [appointments, setAppointments] = useState([]);
  const [payments, setPayments] = useState([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [roomAppointment, setRoomAppointment] = useState(null);

  const [paymentAppointment, setPaymentAppointment] = useState(null);
  const [paymentData, setPaymentData] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState(
    "multicaixa_express"
  );
  const [proofFile, setProofFile] = useState(null);
  const [paymentReference, setPaymentReference] = useState("");
  const [payerName, setPayerName] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSuccess, setPaymentSuccess] = useState("");

  // ==========================================
  // CARREGAR CONSULTAS E PAGAMENTOS
  // ==========================================

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const filters = filter ? { status: filter } : {};

      const response = isProfessional
        ? await healthAppointmentsAPI.getProfessionalAppointments(filters)
        : await healthAppointmentsAPI.getMyAppointments(filters);

      setAppointments(response.appointments || []);

      const paymentResponse = isProfessional
        ? await healthPaymentsAPI.getProfessionalPayments()
        : await healthPaymentsAPI.getMyPayments();

      setPayments(paymentResponse.payments || []);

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

  // ==========================================
  // CONSULTAR PAGAMENTO DE UMA CONSULTA
  // ==========================================

  function getAppointmentPayment(appointmentId) {
    return payments.find(
      payment =>
        String(getPaymentAppointmentId(payment)) ===
        String(appointmentId)
    );
  }

  // ==========================================
  // SALA DE CONSULTA ONLINE
  // ==========================================

  function openConsultationRoom(appointment) {
    setRoomAppointment(appointment);
    setError("");
    setSuccess("");
  }

  function closeConsultationRoom() {
    setRoomAppointment(null);
    loadAppointments();
  }

  async function handleConsultationEnded() {
    setRoomAppointment(null);
    setSuccess("Consulta terminada com sucesso.");
    await loadAppointments();
  }

  // ==========================================
  // CONFIRMAR OU REJEITAR CONSULTA
  // ==========================================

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

  // ==========================================
  // CANCELAR CONSULTA
  // ==========================================

  async function cancelAppointment(appointmentId) {
    if (!window.confirm(
      "Tens a certeza de que desejas cancelar esta consulta?"
    )) {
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

  // ==========================================
  // ABRIR JANELA DE PAGAMENTO
  // ==========================================

  function openPayment(appointment) {
    setPaymentAppointment(appointment);
    setPaymentData(null);
    setPaymentMethod("multicaixa_express");
    setProofFile(null);
    setPaymentReference("");
    setPayerName("");
    setPayerPhone("");
    setPaymentError("");
    setPaymentSuccess("");
  }

  function closePayment() {
    if (paymentLoading) return;

    setPaymentAppointment(null);
    setPaymentData(null);
    setProofFile(null);
    setPaymentError("");
    setPaymentSuccess("");
  }

  // ==========================================
  // INICIAR PAGAMENTO
  // ==========================================

  async function startPayment() {
    if (!paymentAppointment) return;

    const appointmentId = getAppointmentId(paymentAppointment);

    setPaymentLoading(true);
    setPaymentError("");
    setPaymentSuccess("");

    try {
      const response = await healthPaymentsAPI.startPayment(
        appointmentId,
        paymentMethod
      );

      setPaymentData(response);

      setPaymentSuccess(
        response.message || "Instruções de pagamento carregadas."
      );

      await loadAppointments();
    } catch (err) {
      setPaymentError(
        err.message || "Não foi possível iniciar o pagamento."
      );
    } finally {
      setPaymentLoading(false);
    }
  }

  // ==========================================
  // ENVIAR COMPROVATIVO
  // ==========================================

  async function submitProof(event) {
    event.preventDefault();

    if (!paymentData?.payment?.id) {
      setPaymentError("Inicia primeiro o pagamento.");
      return;
    }

    if (!proofFile) {
      setPaymentError("Seleciona o comprovativo.");
      return;
    }

    if (proofFile.size > 5 * 1024 * 1024) {
      setPaymentError("O ficheiro não pode ultrapassar 5 MB.");
      return;
    }

    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(proofFile.type)) {
      setPaymentError(
        "Formato inválido. Utiliza PDF, JPEG, PNG ou WebP."
      );
      return;
    }

    setPaymentLoading(true);
    setPaymentError("");
    setPaymentSuccess("");

    try {
      const data = await readFileAsDataURL(proofFile);

      const response = await healthPaymentsAPI.uploadProof(
        paymentData.payment.id,
        {
          file: {
            originalName: proofFile.name,
            data
          },
          paymentReference,
          payerName,
          payerPhone
        }
      );

      setPaymentData(previous => ({
        ...previous,
        payment: response.payment
      }));

      setProofFile(null);

      setPaymentSuccess(
        response.message ||
        "Comprovativo enviado para validação."
      );

      await loadAppointments();
    } catch (err) {
      setPaymentError(
        err.message || "Não foi possível enviar o comprovativo."
      );
    } finally {
      setPaymentLoading(false);
    }
  }

  // ==========================================
  // SECÇÃO DE PAGAMENTO
  // ==========================================

  function renderPaymentSection(appointment) {
    const appointmentId = getAppointmentId(appointment);
    const payment = getAppointmentPayment(appointmentId);

    const canStart =
      appointment.status === "confirmed" &&
      (!payment ||
        ["awaiting_payment", "rejected"].includes(payment.status));

    if (
      appointment.status !== "confirmed" &&
      !payment
    ) {
      return null;
    }

    return (
      <div className="ha-payment-section">
        <div className="ha-payment-heading">
          <CreditCard size={19} />
          <strong>Pagamento da consulta</strong>
        </div>

        {payment ? (
          <>
            <div className="ha-payment-summary">
              <span className={`ha-payment-status ${payment.status}`}>
                {PAYMENT_STATUS[payment.status] || payment.status}
              </span>

              <strong>{formatMoney(payment.amount)}</strong>
            </div>

            {payment.status === "under_review" && (
              <p className="ha-payment-description">
                O comprovativo foi recebido. Aguarda a validação
                pela plataforma ou pelo profissional autorizado.
              </p>
            )}

            {payment.status === "approved" && (
              <p className="ha-payment-description">
                <ShieldCheck size={15} />
                Pagamento validado.
              </p>
            )}

            {payment.status === "rejected" && payment.rejectionReason && (
              <p className="ha-payment-description">
                <strong>Motivo:</strong> {payment.rejectionReason}
              </p>
            )}

            {payment.proof?.originalName && (
              <p className="ha-payment-proof">
                <FileText size={14} />
                {payment.proof.originalName}
              </p>
            )}
          </>
        ) : (
          <p className="ha-payment-description">
            A consulta foi confirmada. Podes agora efectuar
            o pagamento antecipado.
          </p>
        )}

        {canStart && (
          <button
            type="button"
            className="ha-confirm"
            onClick={() => openPayment(appointment)}
          >
            <CreditCard size={17} />
            {payment?.status === "rejected"
              ? "Corrigir pagamento"
              : payment
                ? "Continuar pagamento"
                : "Pagar consulta"
            }
          </button>
        )}
      </div>
    );
  }

  // ==========================================
  // RENDERIZAR CONSULTA
  // ==========================================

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

    const appointmentPayment =
      getAppointmentPayment(appointmentId);

    const canUseOnlineRoom =
      appointment.status === "confirmed" &&
      appointment.consultationMode === "online" &&
      appointmentPayment?.status === "approved";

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

              {profession && <span>{profession}</span>}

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
            {appointment.consultationMode === "online" ? (
              <Video size={18} />
            ) : (
              <Building2 size={18} />
            )}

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

        {canReview || canCancel ? (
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
        ) : null}

        {!isProfessional && renderPaymentSection(appointment)}

        {appointment.consultationMode === "online" &&
          appointment.status === "confirmed" && (
            <div className="ha-actions ha-room-actions">
              {canUseOnlineRoom ? (
                <button
                  type="button"
                  className="ha-confirm"
                  onClick={() => openConsultationRoom(appointment)}
                >
                  <Video size={18} />
                  {isProfessional
                    ? "Iniciar atendimento"
                    : "Entrar na consulta"
                  }
                </button>
              ) : (
                <div className="ha-room-access-notice">
                  <Clock size={15} />

                  <span>
                    {appointmentPayment?.status === "under_review"
                      ? "O comprovativo está em análise. Aguarda a validação do pagamento."
                      : appointmentPayment?.status === "rejected"
                        ? "O pagamento foi rejeitado. É necessário corrigir o comprovativo."
                        : appointmentPayment?.status === "cancelled"
                          ? "O pagamento foi cancelado. Contacta o suporte para obter assistência."
                          : "A sala ficará disponível depois da aprovação do pagamento."
                    }
                  </span>
                </div>
              )}
            </div>
          )}
      </article>
    );
  }

  // ==========================================
  // DADOS DA JANELA DE PAGAMENTO
  // ==========================================

  const instructions = paymentData?.paymentInstructions;
  const activePayment = paymentData?.payment;

  // ==========================================
  // INTERFACE PRINCIPAL
  // ==========================================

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
              : "Consulta os teus pedidos, pagamentos e marcações."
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

      {/* JANELA DE PAGAMENTO */}

      {paymentAppointment && (
        <div
          role="presentation"
          onClick={closePayment}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(15,23,42,0.82)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
            overflowY: "auto"
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="health-payment-title"
            onClick={event => event.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 540,
              maxHeight: "92vh",
              overflowY: "auto",
              background: "#0d1b2d",
              color: "#eaf2ff",
              border: "1px solid rgba(148,163,184,.2)",
              borderRadius: 16,
              padding: 20,
              boxShadow: "0 20px 60px rgba(0,0,0,0.4)"
            }}
          >
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              marginBottom: 18
            }}>
              <div>
                <span style={{
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: 1,
                  color: "#64c5f5"
                }}>
                  ALDAIR ONE · TELE SAÚDE
                </span>

                <h3 id="health-payment-title" style={{
                  margin: "5px 0",
                  color: "#f1f6ff"
                }}>
                  Pagamento da consulta
                </h3>
              </div>

              <button
                type="button"
                onClick={closePayment}
                disabled={paymentLoading}
                aria-label="Fechar"
                style={{
                  border: 0,
                  background: "#172a40",
                  color: "#dce8f7",
                  borderRadius: 8,
                  padding: 7,
                  cursor: "pointer"
                }}
              >
                <X size={22} />
              </button>
            </div>

            <div className="ha-payment-modal-summary">
              <span>Valor da consulta</span>

              <h2>
                {formatMoney(
                  activePayment?.amount ??
                  paymentAppointment.professional?.consultationFee
                )}
              </h2>

              <span>Pagamento integral antecipado</span>
            </div>

            {!activePayment && (
              <>
                <label className="ha-payment-modal-label">
                  Escolhe o método de pagamento
                </label>

                <div className="ha-payment-methods">
                  {PAYMENT_METHODS.map(method => (
                    <label
                      key={method.value}
                      className={`ha-payment-method ${
                        paymentMethod === method.value ? "active" : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="health-payment-method"
                        value={method.value}
                        checked={paymentMethod === method.value}
                        onChange={() => setPaymentMethod(method.value)}
                      />

                      {method.value === "multicaixa_express"
                        ? <Smartphone size={20} />
                        : <Building size={20} />
                      }

                      <strong>{method.label}</strong>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  className="ha-confirm"
                  onClick={startPayment}
                  disabled={paymentLoading}
                  style={{
                    width: "100%",
                    justifyContent: "center"
                  }}
                >
                  {paymentLoading
                    ? "A carregar instruções..."
                    : "Continuar"
                  }
                </button>
              </>
            )}

            {activePayment && instructions && (
              <>
                <div className="ha-payment-instructions">
                  <strong>{instructions.title}</strong>

                  {instructions.number && (
                    <>
                      <p>Número Multicaixa Express</p>
                      <strong className="ha-payment-number">
                        {instructions.number}
                      </strong>
                    </>
                  )}

                  {instructions.holder && (
                    <p>
                      Titular: <strong>{instructions.holder}</strong>
                    </p>
                  )}

                  {instructions.account && (
                    <p>
                      Conta: <strong>{instructions.account}</strong>
                    </p>
                  )}

                  {instructions.iban && (
                    <p className="ha-payment-iban">
                      IBAN: <strong>{instructions.iban}</strong>
                    </p>
                  )}

                  {instructions.instructions && (
                    <div className="ha-payment-extra">
                      <strong>Instruções adicionais</strong>
                      <p>{instructions.instructions}</p>
                    </div>
                  )}
                </div>

                {activePayment.status === "under_review" ? (
                  <div className="ha-payment-state review">
                    <Clock size={19} />

                    <strong>Comprovativo em análise</strong>

                    <p>
                      O teu comprovativo foi recebido. Aguarda a
                      confirmação do pagamento.
                    </p>
                  </div>
                ) : activePayment.status === "approved" ? (
                  <div className="ha-payment-state approved">
                    <ShieldCheck size={20} />

                    <strong>Pagamento aprovado</strong>
                  </div>
                ) : (
                  <form onSubmit={submitProof}>
                    {activePayment.status === "rejected" && (
                      <div className="ha-payment-state rejected">
                        <strong>Comprovativo rejeitado</strong>
                        <p>
                          {activePayment.rejectionReason ||
                            "Envia um novo comprovativo."}
                        </p>
                      </div>
                    )}

                    <h4 className="ha-payment-form-title">
                      Enviar comprovativo
                    </h4>

                    <label className="ha-payment-field">
                      Nome do titular do pagamento

                      <input
                        value={payerName}
                        onChange={event => setPayerName(event.target.value)}
                        placeholder="Nome completo"
                      />
                    </label>

                    <label className="ha-payment-field">
                      Telefone do pagador

                      <input
                        value={payerPhone}
                        onChange={event => setPayerPhone(event.target.value)}
                        placeholder="Número de telefone"
                      />
                    </label>

                    <label className="ha-payment-field">
                      Referência da operação (opcional)

                      <input
                        value={paymentReference}
                        onChange={event =>
                          setPaymentReference(event.target.value)
                        }
                        placeholder="Referência da transferência"
                      />
                    </label>

                    <label className="ha-payment-field">
                      Comprovativo (PDF ou imagem, máximo 5 MB)

                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                        onChange={event => {
                          setProofFile(event.target.files?.[0] || null);
                          setPaymentError("");
                        }}
                      />
                    </label>

                    {proofFile && (
                      <p className="ha-payment-selected-file">
                        <FileText size={14} />
                        {proofFile.name}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="ha-confirm"
                      disabled={paymentLoading}
                      style={{
                        width: "100%",
                        justifyContent: "center"
                      }}
                    >
                      <Upload size={17} />

                      {paymentLoading
                        ? "A enviar comprovativo..."
                        : "Enviar comprovativo"
                      }
                    </button>
                  </form>
                )}
              </>
            )}

            {paymentError && (
              <div className="ha-alert error" style={{ marginTop: 14 }}>
                <AlertCircle size={17} />
                {paymentError}
              </div>
            )}

            {paymentSuccess && (
              <div className="ha-alert success" style={{ marginTop: 14 }}>
                <CheckCircle2 size={17} />
                {paymentSuccess}
              </div>
            )}

            <p className="ha-payment-disclaimer">
              A ALDAIR ONE só considera o pagamento aprovado depois
              da validação do comprovativo. O envio do documento,
              por si só, não libera o acesso à consulta online.
            </p>
          </section>
        </div>
      )}

      {/* SALA DE VIDEOCONFERÊNCIA */}

      {roomAppointment && (
        <HealthConsultationRoom
          appointment={roomAppointment}
          isProfessional={isProfessional}
          onClose={closeConsultationRoom}
          onEnded={handleConsultationEnded}
        />
      )}
    </div>
  );
}

export default HealthAppointments;
