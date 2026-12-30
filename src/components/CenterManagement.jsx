
import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Users,
  CreditCard,
  Clock3,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  Search,
  Eye,
  FileText,
  ShieldCheck,
  CalendarDays,
  MapPin,
  Phone,
  Mail,
  Wallet,
  ExternalLink
} from "lucide-react";

import { centersAPI } from "../services/api";
import "./CenterManagement.css";

const STATUS_LABELS = {
  pending_payment: "A aguardar pagamento",
  active: "Ativo",
  grace_period: "Período de tolerância",
  suspended: "Suspenso",
  rejected: "Rejeitado"
};

const PAYMENT_METHODS = {
  multicaixa_express: "Multicaixa Express",
  bfa_transfer: "Transferência BFA"
};

function formatDate(value, includeTime = false) {
  if (!value) return "Não disponível";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Não disponível";
  }

  return date.toLocaleString(
    "pt-PT",
    includeTime
      ? {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        }
      : {
          day: "2-digit",
          month: "long",
          year: "numeric"
        }
  );
}

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-PT", {
    style: "currency",
    currency: "AOA",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function getCenterStatus(center) {
  if (!center) return "pending_payment";

  if (center.status === "rejected") {
    return "rejected";
  }

  if (center.status === "pending_payment") {
    return "pending_payment";
  }

  const now = Date.now();
  const endsAt = center.subscription?.endsAt
    ? new Date(center.subscription.endsAt).getTime()
    : null;

  const graceEndsAt = center.subscription?.graceEndsAt
    ? new Date(center.subscription.graceEndsAt).getTime()
    : null;

  if (graceEndsAt && now > graceEndsAt) {
    return "suspended";
  }

  if (endsAt && now > endsAt) {
    return "grace_period";
  }

  if (center.status === "suspended") {
    return "suspended";
  }

  return center.status || "pending_payment";
}

function StatusBadge({ status }) {
  return (
    <span className={`center-status-badge ${status}`}>
      <span />
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function getPaymentId(payment) {
  return payment?._id || payment?.id;
}

function CenterDetails({ center, onClose }) {
  if (!center) return null;

  const status = getCenterStatus(center);
  const subscription = center.subscription || {};

  return (
    <div className="center-modal-backdrop" onClick={onClose}>
      <section
        className="center-details-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="center-details-title"
      >
        <div className="center-modal-header">
          <div>
            <span className="center-eyebrow">DETALHES DO CENTRO</span>
            <h2 id="center-details-title">{center.name}</h2>
            <StatusBadge status={status} />
          </div>

          <button
            type="button"
            className="center-icon-button"
            onClick={onClose}
            aria-label="Fechar detalhes"
          >
            <XCircle size={20} />
          </button>
        </div>

        <div className="center-details-grid">
          <div>
            <span>NIF</span>
            <strong>{center.nif || "Não indicado"}</strong>
          </div>

          <div>
            <span>Email</span>
            <strong>{center.email || "Não indicado"}</strong>
          </div>

          <div>
            <span>Telefone</span>
            <strong>{center.phone || "Não indicado"}</strong>
          </div>

          <div>
            <span>Província</span>
            <strong>{center.province || "Não indicada"}</strong>
          </div>

          <div className="full">
            <span>Endereço</span>
            <strong>{center.address || "Não indicado"}</strong>
          </div>

          <div>
            <span>Data de adesão</span>
            <strong>{formatDate(center.createdAt)}</strong>
          </div>

          <div>
            <span>Valor da mensalidade</span>
            <strong>
              {formatCurrency(subscription.amount || 40000)}
            </strong>
          </div>

          <div>
            <span>Início da subscrição</span>
            <strong>{formatDate(subscription.startsAt)}</strong>
          </div>

          <div>
            <span>Fim da subscrição</span>
            <strong>{formatDate(subscription.endsAt)}</strong>
          </div>

          <div>
            <span>Fim da tolerância</span>
            <strong>{formatDate(subscription.graceEndsAt)}</strong>
          </div>
        </div>

        {center.rejectionReason && (
          <div className="center-rejection-info">
            <strong>Motivo da rejeição</strong>
            <p>{center.rejectionReason}</p>
          </div>
        )}

        <button
          type="button"
          className="center-secondary-button full-button"
          onClick={onClose}
        >
          Fechar detalhes
        </button>
      </section>
    </div>
  );
}

function CenterManagement() {
  const [centers, setCenters] = useState([]);
  const [payments, setPayments] = useState([]);

  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");

  const [selectedCenter, setSelectedCenter] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState("");

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async (showRefresh = false) => {
    if (showRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const [centersResponse, paymentsResponse] =
        await Promise.all([
          centersAPI.getCenters(),
          centersAPI.getCenterPayments()
        ]);

      setCenters(centersResponse.centers || []);
      setPayments(paymentsResponse.payments || []);
    } catch (requestError) {
      setError(
        requestError.message ||
        "Não foi possível carregar os dados dos centros."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredCenters = centers.filter((center) => {
    const status = getCenterStatus(center);

    const matchesStatus =
      !statusFilter || status === statusFilter;

    const searchText = search.trim().toLowerCase();

    const matchesSearch =
      !searchText ||
      [
        center.name,
        center.nif,
        center.email,
        center.phone,
        center.province
      ]
        .filter(Boolean)
        .some((value) =>
          String(value).toLowerCase().includes(searchText)
        );

    return matchesStatus && matchesSearch;
  });

  const activeCenters = centers.filter(
    (center) => getCenterStatus(center) === "active"
  ).length;

  const suspendedCenters = centers.filter(
    (center) => getCenterStatus(center) === "suspended"
  ).length;

  const pendingCenters = centers.filter(
    (center) => getCenterStatus(center) === "pending_payment"
  ).length;

  async function handleReview(payment, decision) {
    const paymentId = getPaymentId(payment);

    if (!paymentId) {
      setError("Não foi possível identificar este pagamento.");
      return;
    }

    let rejectionReason = "";

    if (decision === "reject") {
      rejectionReason = window.prompt(
        "Indica o motivo da rejeição do comprovativo:"
      )?.trim() || "";

      if (!rejectionReason) {
        return;
      }
    }

    const confirmed = window.confirm(
      decision === "approve"
        ? "Confirmas a aprovação deste pagamento? A subscrição será ativada por 30 dias."
        : "Confirmas a rejeição deste comprovativo?"
    );

    if (!confirmed) return;

    setProcessingId(paymentId);
    setError("");
    setMessage("");

    try {
      const response = await centersAPI.reviewPayment(
        paymentId,
        decision,
        rejectionReason
      );

      setMessage(
        response.message ||
        "Operação concluída com sucesso."
      );

      await loadData(true);
    } catch (requestError) {
      setError(
        requestError.message ||
        "Não foi possível processar o pagamento."
      );
    } finally {
      setProcessingId("");
    }
  }

  async function handleRejectCenter(center) {
    const reason = window.prompt(
      `Indica o motivo da rejeição da adesão de "${center.name}":`
    )?.trim() || "";

    if (!reason) return;

    const confirmed = window.confirm(
      `Confirmas a rejeição da adesão de ${center.name}?`
    );

    if (!confirmed) return;

    setProcessingId(center._id);
    setError("");
    setMessage("");

    try {
      const response = await centersAPI.rejectCenter(
        center._id,
        reason
      );

      setMessage(
        response.message || "Adesão rejeitada."
      );

      setSelectedCenter(null);
      await loadData(true);
    } catch (requestError) {
      setError(
        requestError.message ||
        "Não foi possível rejeitar a adesão."
      );
    } finally {
      setProcessingId("");
    }
  }

  async function handleViewProof(payment) {
    const paymentId = getPaymentId(payment);

    if (!paymentId) {
      setError("Não foi possível identificar o pagamento.");
      return;
    }

    // Abre a janela durante a interação do utilizador,
    // evitando o bloqueio do navegador após a resposta da API.
    const previewWindow = window.open("about:blank", "_blank");

    if (!previewWindow) {
      setError(
        "O navegador bloqueou a abertura do comprovativo. Permite janelas de pop-up para esta página."
      );
      return;
    }

    previewWindow.document.write(
      "<p style='font-family:Arial;padding:24px'>A carregar comprovativo...</p>"
    );

    setProcessingId(paymentId);
    setError("");

    try {
      const response = await centersAPI.getPaymentProof(paymentId);
      const proof = response.proof;

      if (!proof?.data || !proof?.mimeType) {
        throw new Error("O comprovativo não contém dados válidos.");
      }

      const rawBase64 = proof.data.includes(",")
        ? proof.data.substring(proof.data.indexOf(",") + 1)
        : proof.data;

      const binary = atob(rawBase64);
      const bytes = new Uint8Array(binary.length);

      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }

      const blob = new Blob([bytes], {
        type: proof.mimeType
      });

      const fileUrl = URL.createObjectURL(blob);

      previewWindow.location.href = fileUrl;

      window.setTimeout(() => {
        URL.revokeObjectURL(fileUrl);
      }, 60000);
    } catch (requestError) {
      previewWindow.close();

      setError(
        requestError.message ||
        "Não foi possível abrir o comprovativo."
      );
    } finally {
      setProcessingId("");
    }
  }

  return (
    <div className="center-management">
      <header className="center-management-header">
        <div>
          <span className="center-eyebrow">
            ALDAIR ONE ACADEMY · ADMINISTRAÇÃO
          </span>

          <h1>Centros de formação</h1>

          <p>
            Gere os centros parceiros, valida os pagamentos
            e acompanha as respetivas subscrições.
          </p>
        </div>

        <button
          type="button"
          className="center-refresh-button"
          onClick={() => loadData(true)}
          disabled={refreshing}
        >
          <RefreshCw
            size={17}
            className={refreshing ? "center-spinning" : ""}
          />
          Atualizar
        </button>
      </header>

      {error && (
        <div className="center-alert error" role="alert">
          <AlertCircle size={19} />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="center-alert success" role="status">
          <CheckCircle2 size={19} />
          <span>{message}</span>
        </div>
      )}

      <section className="center-stats-grid">
        <article className="center-stat-card">
          <span className="center-stat-icon">
            <Building2 size={22} />
          </span>
          <div>
            <span>Total de centros</span>
            <strong>{centers.length}</strong>
          </div>
        </article>

        <article className="center-stat-card">
          <span className="center-stat-icon green">
            <CheckCircle2 size={22} />
          </span>
          <div>
            <span>Centros ativos</span>
            <strong>{activeCenters}</strong>
          </div>
        </article>

        <article className="center-stat-card">
          <span className="center-stat-icon orange">
            <Clock3 size={22} />
          </span>
          <div>
            <span>Adesões pendentes</span>
            <strong>{pendingCenters}</strong>
          </div>
        </article>

        <article className="center-stat-card">
          <span className="center-stat-icon red">
            <XCircle size={22} />
          </span>
          <div>
            <span>Centros suspensos</span>
            <strong>{suspendedCenters}</strong>
          </div>
        </article>
      </section>

      <section className="center-payments-section">
        <div className="center-section-heading">
          <div>
            <span className="center-eyebrow">
              VALIDAÇÃO FINANCEIRA
            </span>

            <h2>Pagamentos por validar</h2>

            <p>
              Analisa os comprovativos antes de ativar ou renovar
              as subscrições dos centros.
            </p>
          </div>

          <span className="center-pending-count">
            {payments.length} pendente(s)
          </span>
        </div>

        {loading ? (
          <div className="center-empty">
            <RefreshCw size={25} className="center-spinning" />
            A carregar pagamentos...
          </div>
        ) : payments.length === 0 ? (
          <div className="center-empty">
            <CheckCircle2 size={30} />
            <strong>Não existem pagamentos pendentes</strong>
            <span>
              Os novos comprovativos submetidos pelos centros
              aparecerão nesta área.
            </span>
          </div>
        ) : (
          <div className="center-payment-list">
            {payments.map((payment) => {
              const paymentId = getPaymentId(payment);
              const center = payment.center || {};

              return (
                <article
                  className="center-payment-card"
                  key={paymentId}
                >
                  <div className="center-payment-main">
                    <div className="center-payment-icon">
                      <Wallet size={22} />
                    </div>

                    <div className="center-payment-info">
                      <strong>
                        {center.name || "Centro não identificado"}
                      </strong>

                      <span>
                        {PAYMENT_METHODS[payment.method] ||
                          payment.method ||
                          "Meio não indicado"}
                      </span>

                      <small>
                        Enviado em {formatDate(payment.createdAt, true)}
                      </small>
                    </div>
                  </div>

                  <div className="center-payment-value">
                    <strong>{formatCurrency(payment.amount)}</strong>
                    <span>
                      {payment.type === "renewal"
                        ? "Renovação"
                        : "Adesão inicial"}
                    </span>
                  </div>

                  <div className="center-payment-actions">
                    <button
                      type="button"
                      className="center-proof-button"
                      onClick={() => handleViewProof(payment)}
                      disabled={processingId === paymentId}
                    >
                      <Eye size={16} />
                      Comprovativo
                    </button>

                    <button
                      type="button"
                      className="center-approve-button"
                      onClick={() => handleReview(payment, "approve")}
                      disabled={processingId === paymentId}
                    >
                      <CheckCircle2 size={16} />
                      Aprovar
                    </button>

                    <button
                      type="button"
                      className="center-reject-button"
                      onClick={() => handleReview(payment, "reject")}
                      disabled={processingId === paymentId}
                    >
                      <XCircle size={16} />
                      Rejeitar
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="center-list-section">
        <div className="center-section-heading">
          <div>
            <span className="center-eyebrow">
              REDE DE PARCEIROS
            </span>

            <h2>Centros registados</h2>

            <p>
              Consulta os dados, a situação e a validade
              das subscrições dos centros.
            </p>
          </div>
        </div>

        <div className="center-filters">
          <label className="center-search">
            <Search size={18} />

            <input
              type="search"
              placeholder="Pesquisar nome, NIF, email ou província..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filtrar centros por estado"
          >
            <option value="">Todos os estados</option>
            <option value="pending_payment">A aguardar pagamento</option>
            <option value="active">Ativos</option>
            <option value="grace_period">Em tolerância</option>
            <option value="suspended">Suspensos</option>
            <option value="rejected">Rejeitados</option>
          </select>
        </div>

        {loading ? (
          <div className="center-empty">
            <RefreshCw size={25} className="center-spinning" />
            A carregar centros...
          </div>
        ) : filteredCenters.length === 0 ? (
          <div className="center-empty">
            <Building2 size={30} />
            <strong>Nenhum centro encontrado</strong>
            <span>
              Altera os filtros ou verifica se existem centros registados.
            </span>
          </div>
        ) : (
          <div className="center-table-wrapper">
            <table className="center-table">
              <thead>
                <tr>
                  <th>Centro</th>
                  <th>Localização</th>
                  <th>Subscrição</th>
                  <th>Estado</th>
                  <th>Validade</th>
                  <th>Detalhes</th>
                </tr>
              </thead>

              <tbody>
                {filteredCenters.map((center) => {
                  const status = getCenterStatus(center);

                  return (
                    <tr key={center._id}>
                      <td>
                        <div className="center-table-name">
                          <span>
                            <Building2 size={18} />
                          </span>

                          <div>
                            <strong>{center.name}</strong>
                            <small>NIF: {center.nif || "Não indicado"}</small>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span className="center-location-cell">
                          <MapPin size={14} />
                          {center.province || "Não indicada"}
                        </span>
                      </td>

                      <td>
                        {formatCurrency(
                          center.subscription?.amount || 40000
                        )}
                      </td>

                      <td>
                        <StatusBadge status={status} />
                      </td>

                      <td>
                        <span className="center-date-cell">
                          <CalendarDays size={14} />
                          {formatDate(center.subscription?.endsAt)}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="center-details-button"
                          onClick={() => setSelectedCenter(center)}
                        >
                          <Eye size={15} />
                          Consultar
                        </button>

                        {status === "pending_payment" && (
                          <button
                            type="button"
                            className="center-inline-reject"
                            onClick={() => handleRejectCenter(center)}
                            disabled={processingId === center._id}
                          >
                            Rejeitar adesão
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="center-results-footer">
          A apresentar {filteredCenters.length} de {centers.length} centro(s).
        </div>
      </section>

      <footer className="center-management-footer">
        <ShieldCheck size={17} />
        Gestão protegida por autenticação e permissões do servidor.
      </footer>

      {selectedCenter && (
        <CenterDetails
          center={selectedCenter}
          onClose={() => setSelectedCenter(null)}
        />
      )}
    </div>
  );
}

export default CenterManagement;
