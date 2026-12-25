
import { useCallback, useEffect, useState } from "react";
import {
  CreditCard,
  RefreshCw,
  UserRound,
  CalendarDays,
  FileText,
  Download,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  Building2,
  Smartphone
} from "lucide-react";

import { healthPaymentsAPI } from "../services/api";

import "./HealthPaymentReview.css";

function formatDate(value) {
  if (!value) return "Não disponível";

  return new Intl.DateTimeFormat("pt-AO", {
    timeZone: "Africa/Luanda",
    dateStyle: "long",
    timeStyle: "short"
  }).format(new Date(value));
}

function formatMoney(value) {
  return new Intl.NumberFormat("pt-AO", {
    style: "currency",
    currency: "AOA",
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

function getPaymentId(payment) {
  return payment.id || payment._id;
}

function getPersonName(person, fallback) {
  if (!person) return fallback;

  return person.name ||
    person.publicName ||
    fallback;
}

function getAppointmentDate(payment) {
  return payment.appointment?.startAt;
}

function HealthPaymentReview({ user }) {
  const isAdmin = [
    "super_admin",
    "admin"
  ].includes(user?.role);

  const hasPaymentPermission =
    Array.isArray(user?.healthPermissions) &&
    user.healthPermissions.includes("health.payments.review");

  // Administradores e gestores de pagamentos
  // utilizam a área administrativa de pagamentos.
  const canReviewPayments =
    isAdmin || hasPaymentPermission;

  const [payments, setPayments] = useState([]);
  const [filter, setFilter] = useState("under_review");
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState("");
  const [downloadingId, setDownloadingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [rejectingPayment, setRejectingPayment] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const loadPayments = useCallback(async () => {
    if (!canReviewPayments) {
      setPayments([]);
      setLoading(false);
      setError(
        "Não tens permissão para consultar a gestão de pagamentos."
      );
      return;
    }

    setLoading(true);
    setError("");

    try {
      const filters = filter ? { status: filter } : {};

      const response = canReviewPayments
        ? await healthPaymentsAPI.getAdminPayments(filters)
        : await healthPaymentsAPI.getProfessionalPayments(filters);

      setPayments(response.payments || []);

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível carregar os pagamentos."
      );
    } finally {
      setLoading(false);
    }
  }, [filter, canReviewPayments]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  async function downloadProof(payment) {
    const paymentId = getPaymentId(payment);

    setDownloadingId(paymentId);
    setError("");
    setSuccess("");

    try {
      const blob = await healthPaymentsAPI.downloadProof(
        paymentId
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download =
        payment.proof?.originalName ||
        `comprovativo-${paymentId}`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível descarregar o comprovativo."
      );
    } finally {
      setDownloadingId("");
    }
  }

  async function approvePayment(payment) {
    const paymentId = getPaymentId(payment);

    if (!window.confirm(
      "Confirmas que verificaste o comprovativo e que o pagamento foi recebido?"
    )) {
      return;
    }

    setProcessingId(paymentId);
    setError("");
    setSuccess("");

    try {
      const response = await healthPaymentsAPI.reviewPayment(
        paymentId,
        "approve"
      );

      setSuccess(
        response.message ||
        "Pagamento aprovado com sucesso."
      );

      await loadPayments();

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível aprovar o pagamento."
      );
    } finally {
      setProcessingId("");
    }
  }

  function openReject(payment) {
    setRejectingPayment(payment);
    setRejectionReason("");
    setError("");
    setSuccess("");
  }

  function closeReject() {
    if (processingId) return;

    setRejectingPayment(null);
    setRejectionReason("");
  }

  async function rejectPayment(event) {
    event.preventDefault();

    if (!rejectingPayment) return;

    const reason = rejectionReason.trim();

    if (!reason) {
      setError("Indica o motivo da rejeição.");
      return;
    }

    const paymentId = getPaymentId(rejectingPayment);

    setProcessingId(paymentId);
    setError("");
    setSuccess("");

    try {
      const response = await healthPaymentsAPI.reviewPayment(
        paymentId,
        "reject",
        reason
      );

      setSuccess(
        response.message ||
        "Pagamento rejeitado."
      );

      setRejectingPayment(null);
      setRejectionReason("");

      await loadPayments();

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível rejeitar o pagamento."
      );
    } finally {
      setProcessingId("");
    }
  }

  function renderPayment(payment) {
    const paymentId = getPaymentId(payment);

    const patientName = getPersonName(
      payment.patient,
      "Paciente"
    );

    const professionalName = getPersonName(
      payment.professional,
      "Profissional responsável"
    );

    const appointment = payment.appointment || {};

    const isProcessing = processingId === paymentId;
    const isDownloading = downloadingId === paymentId;

    const paymentMethod =
      payment.paymentMethod === "multicaixa_express"
        ? "Multicaixa Express"
        : "Transferência BFA";

    return (
      <article
        className="hpr-card"
        key={paymentId}
      >
        <div className="hpr-card-header">
          <div className="hpr-payment-icon">
            <CreditCard size={22} />
          </div>

          <div className="hpr-payment-heading">
            <strong>{formatMoney(payment.amount)}</strong>

            <span>
              {payment.status === "under_review"
                ? "A aguardar validação"
                : payment.status === "approved"
                  ? "Pagamento aprovado"
                  : payment.status === "rejected"
                    ? "Pagamento rejeitado"
                    : payment.status
              }
            </span>
          </div>

          <span className={`hpr-status ${payment.status}`}>
            {payment.status === "under_review"
              ? "Em análise"
              : payment.status === "approved"
                ? "Aprovado"
                : payment.status === "rejected"
                  ? "Rejeitado"
                  : payment.status
            }
          </span>
        </div>

        <div className="hpr-details">
          <div className="hpr-detail">
            <UserRound size={17} />

            <div>
              <span>Paciente</span>
              <strong>{patientName}</strong>

              {payment.patient?.email && (
                <small>{payment.patient.email}</small>
              )}
            </div>
          </div>

          {canReviewPayments && (
            <div className="hpr-detail">
              <Building2 size={17} />

              <div>
                <span>Profissional</span>
                <strong>{professionalName}</strong>
              </div>
            </div>
          )}

          <div className="hpr-detail">
            <CalendarDays size={17} />

            <div>
              <span>Consulta agendada</span>
              <strong>
                {formatDate(getAppointmentDate(payment))}
              </strong>
            </div>
          </div>

          <div className="hpr-detail">
            {payment.paymentMethod === "multicaixa_express"
              ? <Smartphone size={17} />
              : <Building2 size={17} />
            }

            <div>
              <span>Método de pagamento</span>
              <strong>{paymentMethod}</strong>
            </div>
          </div>
        </div>

        <div className="hpr-financial">
          <div>
            <span>Valor total</span>
            <strong>{formatMoney(payment.amount)}</strong>
          </div>

          <div>
            <span>Comissão da plataforma (5%)</span>
            <strong>
              {formatMoney(payment.platformFeeAmount)}
            </strong>
          </div>

          <div>
            <span>Valor líquido do profissional</span>
            <strong>
              {formatMoney(payment.professionalNetAmount)}
            </strong>
          </div>
        </div>

        <div className="hpr-payer">
          <div>
            <span>Nome do pagador</span>
            <strong>{payment.payerName || "Não informado"}</strong>
          </div>

          <div>
            <span>Telefone</span>
            <strong>{payment.payerPhone || "Não informado"}</strong>
          </div>

          <div>
            <span>Referência</span>
            <strong>
              {payment.paymentReference || "Não informada"}
            </strong>
          </div>
        </div>

        <div className="hpr-proof">
          <div className="hpr-proof-info">
            <FileText size={21} />

            <div>
              <strong>
                {payment.proof?.originalName ||
                  "Comprovativo não disponível"}
              </strong>

              <span>
                Enviado em {formatDate(
                  payment.submittedAt ||
                  payment.proof?.uploadedAt
                )}
              </span>
            </div>
          </div>

          {payment.proof?.originalName && (
            <button
              type="button"
              className="hpr-download"
              disabled={isDownloading}
              onClick={() => downloadProof(payment)}
            >
              {isDownloading
                ? <RefreshCw className="hpr-spin" size={16} />
                : <Download size={16} />
              }

              Descarregar
            </button>
          )}
        </div>

        {payment.status === "rejected" &&
          payment.rejectionReason && (
            <div className="hpr-rejection-note">
              <strong>Motivo da rejeição</strong>
              <p>{payment.rejectionReason}</p>
            </div>
          )}

        {payment.status === "under_review" && (
          <div className="hpr-actions">
            <button
              type="button"
              className="hpr-approve"
              disabled={isProcessing}
              onClick={() => approvePayment(payment)}
            >
              <CheckCircle2 size={17} />
              Aprovar pagamento
            </button>

            <button
              type="button"
              className="hpr-reject"
              disabled={isProcessing}
              onClick={() => openReject(payment)}
            >
              <XCircle size={17} />
              Rejeitar pagamento
            </button>

            {isProcessing && (
              <span className="hpr-processing">
                <RefreshCw className="hpr-spin" size={15} />
                A processar...
              </span>
            )}
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="hpr-container">
      <section className="hpr-heading">
        <div className="hpr-heading-icon">
          <CreditCard size={25} />
        </div>

        <div>
          <span>ALDAIR ONE · TELE SAÚDE</span>

          <h2>Validação de pagamentos</h2>

          <p>
            Consulta os comprovativos enviados pelos pacientes
            e valida os pagamentos das consultas.
          </p>
        </div>
      </section>

      {error && (
        <div className="hpr-alert error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {success && (
        <div className="hpr-alert success">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      <div className="hpr-toolbar">
        <label>
          Estado do pagamento

          <select
            value={filter}
            onChange={event => setFilter(event.target.value)}
          >
            <option value="under_review">
              A aguardar validação
            </option>

            <option value="approved">
              Aprovados
            </option>

            <option value="rejected">
              Rejeitados
            </option>

            <option value="awaiting_payment">
              A aguardar pagamento
            </option>

            <option value="">
              Todos os pagamentos
            </option>
          </select>
        </label>

        <button
          type="button"
          className="hpr-refresh"
          disabled={loading}
          onClick={loadPayments}
        >
          <RefreshCw
            size={16}
            className={loading ? "hpr-spin" : ""}
          />
          Actualizar
        </button>
      </div>

      {loading ? (
        <div className="hpr-empty">
          <RefreshCw className="hpr-spin" size={28} />
          <strong>A carregar pagamentos...</strong>
        </div>
      ) : payments.length === 0 ? (
        <div className="hpr-empty">
          <Clock size={32} />

          <strong>
            Nenhum pagamento encontrado
          </strong>

          <p>
            Não existem pagamentos para o estado seleccionado.
          </p>
        </div>
      ) : (
        <div className="hpr-list">
          {payments.map(renderPayment)}
        </div>
      )}

      {rejectingPayment && (
        <div className="hpr-modal-overlay">
          <form
            className="hpr-modal"
            onSubmit={rejectPayment}
          >
            <div className="hpr-modal-header">
              <div>
                <span>VALIDAÇÃO DE PAGAMENTO</span>
                <h3>Rejeitar comprovativo</h3>
              </div>

              <button
                type="button"
                onClick={closeReject}
                disabled={Boolean(processingId)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <p>
              Indica claramente o motivo pelo qual este
              comprovativo não foi aceite. O paciente receberá
              uma notificação com esta informação.
            </p>

            <label>
              Motivo da rejeição

              <textarea
                value={rejectionReason}
                onChange={event =>
                  setRejectionReason(event.target.value)
                }
                placeholder="Ex.: O valor apresentado no comprovativo não corresponde ao valor da consulta."
                rows={4}
                maxLength={500}
                required
              />
            </label>

            {error && (
              <div className="hpr-alert error">
                <AlertCircle size={17} />
                {error}
              </div>
            )}

            <div className="hpr-modal-actions">
              <button
                type="button"
                className="hpr-modal-cancel"
                onClick={closeReject}
                disabled={Boolean(processingId)}
              >
                Voltar
              </button>

              <button
                type="submit"
                className="hpr-reject"
                disabled={
                  !rejectionReason.trim() ||
                  Boolean(processingId)
                }
              >
                {processingId
                  ? "A processar..."
                  : "Confirmar rejeição"
                }
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default HealthPaymentReview;
