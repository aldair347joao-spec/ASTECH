
import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileText,
  Landmark,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Upload,
  Wallet,
  AlertCircle,
  Save,
  XCircle
} from "lucide-react";

import { centersAPI } from "../services/api";
import "./CenterPortal.css";

const PAYMENT_METHODS = [
  { value: "multicaixa_express", label: "Multicaixa Express" },
  { value: "bfa_transfer", label: "Transferência BFA" }
];

const EMPTY_SETTINGS = {
  multicaixaExpress: { number: "", holder: "" },
  bfa: { holder: "", account: "", iban: "" },
  instructions: ""
};

function formatDate(value) {
  if (!value) return "Ainda não definida";

  return new Date(value).toLocaleDateString("pt-PT", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
}

function formatMoney(value) {
  return new Intl.NumberFormat("pt-PT", {
    maximumFractionDigits: 0
  }).format(Number(value || 0)) + " Kz";
}

function getStatus(status) {
  const statuses = {
    pending_payment: {
      label: "A aguardar pagamento",
      className: "pending"
    },
    active: {
      label: "Subscrição ativa",
      className: "active"
    },
    grace_period: {
      label: "Período de tolerância",
      className: "warning"
    },
    suspended: {
      label: "Acesso suspenso",
      className: "suspended"
    },
    rejected: {
      label: "Adesão rejeitada",
      className: "suspended"
    },
    pending: {
      label: "Em validação",
      className: "pending"
    },
    approved: {
      label: "Aprovado",
      className: "active"
    },
    rejected_payment: {
      label: "Rejeitado",
      className: "suspended"
    }
  };

  return statuses[status] || {
    label: status || "Indefinido",
    className: "neutral"
  };
}

function getPaymentStatus(status) {
  if (status === "approved") return getStatus("approved");
  if (status === "pending") return getStatus("pending");

  return {
    label: "Rejeitado",
    className: "suspended"
  };
}

function CenterPortal() {
  const [centerData, setCenterData] = useState(null);
  const [paymentSettings, setPaymentSettings] = useState(EMPTY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState("multicaixa_express");
  const [reference, setReference] = useState("");
  const [proofFile, setProofFile] = useState(null);

  const [notice, setNotice] = useState(null);

  const showNotice = (message, type = "success") => {
    setNotice({ message, type });
  };

  const loadCenter = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const response = await centersAPI.getMyCenter();

      setCenterData(response);

      const settings = response.center?.paymentSettings || {};

      setPaymentSettings({
        multicaixaExpress: {
          number: settings.multicaixaExpress?.number || "",
          holder: settings.multicaixaExpress?.holder || ""
        },
        bfa: {
          holder: settings.bfa?.holder || "",
          account: settings.bfa?.account || "",
          iban: settings.bfa?.iban || ""
        },
        instructions: settings.instructions || ""
      });
    } catch (error) {
      showNotice(
        error.message || "Não foi possível carregar os dados do centro.",
        "error"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCenter();
  }, [loadCenter]);

  function updateSetting(section, field, value) {
    setPaymentSettings((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [field]: value
      }
    }));
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
      showNotice(
        "Formato inválido. Anexa PDF, JPG, PNG ou WEBP.",
        "error"
      );
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showNotice(
        "O comprovativo não pode ultrapassar 5 MB.",
        "error"
      );
      event.target.value = "";
      return;
    }

    setProofFile(file);
  }

  async function handleSubmitPayment(event) {
    event.preventDefault();

    if (!proofFile) {
      showNotice("Seleciona o comprovativo do pagamento.", "error");
      return;
    }

    try {
      setSubmittingPayment(true);

      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
          const result = String(reader.result || "");
          resolve(result.split(",")[1] || "");
        };

        reader.onerror = () => {
          reject(new Error("Não foi possível ler o ficheiro."));
        };

        reader.readAsDataURL(proofFile);
      });

      await centersAPI.submitPayment({
        method: paymentMethod,
        reference: reference.trim(),
        fileName: proofFile.name,
        mimeType: proofFile.type,
        data: base64
      });

      setProofFile(null);
      setReference("");

      const fileInput = document.getElementById("center-payment-proof");
      if (fileInput) fileInput.value = "";

      showNotice(
        "Comprovativo enviado. A mensalidade será ativada após a confirmação da ALDAIR ONE."
      );

      await loadCenter(true);
    } catch (error) {
      showNotice(
        error.message || "Não foi possível enviar o comprovativo.",
        "error"
      );
    } finally {
      setSubmittingPayment(false);
    }
  }

  async function handleSaveSettings(event) {
    event.preventDefault();

    try {
      setSavingSettings(true);

      await centersAPI.updatePaymentSettings(paymentSettings);

      showNotice("Os meios de pagamento dos alunos foram atualizados.");

      await loadCenter(true);
    } catch (error) {
      showNotice(
        error.message || "Não foi possível guardar as configurações.",
        "error"
      );
    } finally {
      setSavingSettings(false);
    }
  }

  if (loading) {
    return (
      <div className="center-portal-loading">
        <LoaderCircle className="spin" size={32} />
        <p>A carregar o portal do centro...</p>
      </div>
    );
  }

  if (!centerData?.center) {
    return (
      <section className="center-portal-empty">
        <Building2 size={42} />
        <h2>Centro não encontrado</h2>
        <p>
          Não foi possível localizar um centro associado a esta conta.
          Contacta o suporte da ALDAIR ONE.
        </p>
        <button onClick={() => loadCenter()}>
          <RefreshCw size={17} />
          Tentar novamente
        </button>
      </section>
    );
  }

  const { center, payments = [], subscription = {} } = centerData;
  const status = getStatus(subscription.status || center.status);

  const pendingPayment = payments.some(
    (payment) => payment.status === "pending"
  );

  const canSubmitPayment =
    center.status !== "rejected" && !pendingPayment;

  const paymentDeadline =
    subscription.graceEndsAt || subscription.endsAt;

  return (
    <div className="center-portal">
      <header className="center-portal-header">
        <div>
          <span className="center-portal-eyebrow">
            ALDAIR ONE ACADEMY
          </span>
          <h1>Portal do Centro</h1>
          <p>
            Gere a subscrição, os pagamentos e as informações do teu centro.
          </p>
        </div>

        <button
          className="center-refresh-button"
          onClick={() => loadCenter(true)}
          disabled={refreshing}
        >
          <RefreshCw
            size={17}
            className={refreshing ? "spin" : ""}
          />
          Atualizar
        </button>
      </header>

      {notice && (
        <div className={`center-notice ${notice.type}`}>
          {notice.type === "success" ? (
            <CheckCircle2 size={19} />
          ) : (
            <AlertCircle size={19} />
          )}

          <span>{notice.message}</span>

          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Fechar aviso"
          >
            <XCircle size={18} />
          </button>
        </div>
      )}

      <section className="center-identity-card">
        <div className="center-identity-icon">
          <Building2 size={29} />
        </div>

        <div className="center-identity-info">
          <span>O teu centro de formação</span>
          <h2>{center.name}</h2>
          <p>
            NIF: {center.nif} · {center.province || "Angola"}
          </p>
        </div>

        <span className={`center-status-badge ${status.className}`}>
          {status.label}
        </span>
      </section>

      <section className="center-metrics-grid">
        <article className="center-metric-card">
          <div className="center-metric-icon purple">
            <Wallet size={21} />
          </div>
          <span>Mensalidade</span>
          <strong>{formatMoney(subscription.amount || 40000)}</strong>
          <small>Por cada período de 30 dias</small>
        </article>

        <article className="center-metric-card">
          <div className="center-metric-icon green">
            <CalendarDays size={21} />
          </div>
          <span>Início da subscrição</span>
          <strong className="center-date-value">
            {formatDate(subscription.startsAt)}
          </strong>
          <small>Após confirmação do pagamento</small>
        </article>

        <article className="center-metric-card">
          <div className="center-metric-icon orange">
            <Clock3 size={21} />
          </div>
          <span>Fim da validade</span>
          <strong className="center-date-value">
            {formatDate(subscription.endsAt)}
          </strong>
          <small>Mais 5 dias de tolerância</small>
        </article>
      </section>

      <section className="center-subscription-panel">
        <div className="center-section-heading">
          <div>
            <h2><ShieldCheck size={21} /> Estado da subscrição</h2>
            <p>Informações sobre a validade do acesso à Academia.</p>
          </div>
        </div>

        <div className="center-subscription-details">
          <div>
            <span>Estado atual</span>
            <strong className={`center-inline-status ${status.className}`}>
              {status.label}
            </strong>
          </div>

          <div>
            <span>Validade até</span>
            <strong>{formatDate(subscription.endsAt)}</strong>
          </div>

          <div>
            <span>Fim da tolerância</span>
            <strong>{formatDate(subscription.graceEndsAt)}</strong>
          </div>
        </div>

        {center.status === "pending_payment" && (
          <div className="center-info-banner">
            <Clock3 size={19} />
            <p>
              A adesão foi registada. O acesso será ativado depois da
              validação do primeiro pagamento pela ALDAIR ONE.
            </p>
          </div>
        )}

        {center.status === "grace_period" && (
          <div className="center-warning-banner">
            <AlertCircle size={19} />
            <p>
              A subscrição terminou. O centro encontra-se no período de
              tolerância de 5 dias. Regulariza a mensalidade para evitar
              a suspensão.
            </p>
          </div>
        )}

        {center.status === "suspended" && (
          <div className="center-danger-banner">
            <AlertCircle size={19} />
            <p>
              O acesso do centro está suspenso. Envia o comprovativo da
              renovação para solicitar a reativação.
            </p>
          </div>
        )}

        {center.status === "rejected" && (
          <div className="center-danger-banner">
            <XCircle size={19} />
            <p>
              A adesão foi rejeitada.
              {center.rejectionReason
                ? ` Motivo: ${center.rejectionReason}`
                : " Contacta a ALDAIR ONE para obter esclarecimentos."}
            </p>
          </div>
        )}
      </section>

      <section className="center-payment-layout">
        <div className="center-section-card">
          <div className="center-section-heading">
            <div>
              <h2><CreditCard size={21} /> Pagamento da mensalidade</h2>
              <p>
                Envia o comprovativo para validação da tua subscrição.
              </p>
            </div>
          </div>

          <div className="center-price-highlight">
            <span>Valor mensal</span>
            <strong>{formatMoney(subscription.amount || 40000)}</strong>
            <small>30 dias de acesso + 5 dias de tolerância</small>
          </div>

          {pendingPayment ? (
            <div className="center-pending-box">
              <Clock3 size={24} />
              <div>
                <strong>Comprovativo em análise</strong>
                <p>
                  Já existe um pagamento pendente. Aguarda a validação
                  da equipa ALDAIR ONE antes de enviar outro comprovativo.
                </p>
              </div>
            </div>
          ) : canSubmitPayment ? (
            <form
              className="center-payment-form"
              onSubmit={handleSubmitPayment}
            >
              <label htmlFor="center-payment-method">
                Meio de pagamento
              </label>

              <select
                id="center-payment-method"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>

              <label htmlFor="center-payment-reference">
                Referência da operação (opcional)
              </label>

              <input
                id="center-payment-reference"
                type="text"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Número ou referência da transação"
                maxLength={100}
              />

              <label htmlFor="center-payment-proof">
                Comprovativo de pagamento
              </label>

              <div className="center-upload-area">
                <Upload size={25} />
                <strong>
                  {proofFile ? proofFile.name : "Seleciona o comprovativo"}
                </strong>
                <span>PDF, JPG, PNG ou WEBP · Máximo 5 MB</span>

                <input
                  id="center-payment-proof"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                />
              </div>

              <button
                type="submit"
                className="center-primary-button"
                disabled={submittingPayment || !proofFile}
              >
                {submittingPayment ? (
                  <>
                    <LoaderCircle size={18} className="spin" />
                    A enviar...
                  </>
                ) : (
                  <>
                    <Upload size={18} />
                    Enviar comprovativo
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="center-danger-banner">
              <AlertCircle size={19} />
              <p>
                Não é possível submeter pagamentos para esta adesão.
                Contacta o suporte da ALDAIR ONE.
              </p>
            </div>
          )}
        </div>

        <div className="center-section-card center-history-card">
          <div className="center-section-heading">
            <div>
              <h2><FileText size={21} /> Histórico de pagamentos</h2>
              <p>Últimos pagamentos enviados pelo teu centro.</p>
            </div>
          </div>

          {payments.length === 0 ? (
            <div className="center-history-empty">
              <FileText size={29} />
              <strong>Sem pagamentos registados</strong>
              <span>Os teus pagamentos aparecerão aqui.</span>
            </div>
          ) : (
            <div className="center-payment-history">
              {payments.map((payment) => {
                const paymentStatus = getPaymentStatus(payment.status);

                return (
                  <article key={payment._id || payment.id}>
                    <div className="center-history-icon">
                      {payment.status === "approved" ? (
                        <CheckCircle2 size={20} />
                      ) : payment.status === "pending" ? (
                        <Clock3 size={20} />
                      ) : (
                        <XCircle size={20} />
                      )}
                    </div>

                    <div className="center-history-info">
                      <strong>{formatMoney(payment.amount)}</strong>
                      <span>
                        {formatDate(payment.createdAt)} ·{" "}
                        {payment.method === "bfa_transfer"
                          ? "Transferência BFA"
                          : "Multicaixa Express"}
                      </span>

                      {payment.rejectionReason && (
                        <small>
                          Motivo: {payment.rejectionReason}
                        </small>
                      )}
                    </div>

                    <span className={`center-status-badge ${paymentStatus.className}`}>
                      {paymentStatus.label}
                    </span>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="center-section-card center-settings-card">
        <div className="center-section-heading">
          <div>
            <h2><Landmark size={21} /> Pagamentos dos alunos</h2>
            <p>
              Configura os dados que os teus alunos utilizarão para pagar
              as inscrições e mensalidades dos cursos.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveSettings}>
          <div className="center-settings-grid">
            <div className="center-settings-group">
              <h3><Wallet size={18} /> Multicaixa Express</h3>

              <label htmlFor="center-mc-number">Número associado</label>
              <input
                id="center-mc-number"
                type="text"
                value={paymentSettings.multicaixaExpress.number}
                onChange={(event) =>
                  updateSetting(
                    "multicaixaExpress",
                    "number",
                    event.target.value
                  )
                }
                placeholder="Ex.: 9XX XXX XXX"
              />

              <label htmlFor="center-mc-holder">Titular</label>
              <input
                id="center-mc-holder"
                type="text"
                value={paymentSettings.multicaixaExpress.holder}
                onChange={(event) =>
                  updateSetting(
                    "multicaixaExpress",
                    "holder",
                    event.target.value
                  )
                }
                placeholder="Nome do titular"
              />
            </div>

            <div className="center-settings-group">
              <h3><Landmark size={18} /> Banco BFA</h3>

              <label htmlFor="center-bfa-holder">Titular da conta</label>
              <input
                id="center-bfa-holder"
                type="text"
                value={paymentSettings.bfa.holder}
                onChange={(event) =>
                  updateSetting("bfa", "holder", event.target.value)
                }
                placeholder="Nome do titular"
              />

              <label htmlFor="center-bfa-account">Número da conta</label>
              <input
                id="center-bfa-account"
                type="text"
                value={paymentSettings.bfa.account}
                onChange={(event) =>
                  updateSetting("bfa", "account", event.target.value)
                }
                placeholder="Número da conta BFA"
              />

              <label htmlFor="center-bfa-iban">IBAN</label>
              <input
                id="center-bfa-iban"
                type="text"
                value={paymentSettings.bfa.iban}
                onChange={(event) =>
                  updateSetting("bfa", "iban", event.target.value)
                }
                placeholder="AO06..."
              />
            </div>
          </div>

          <div className="center-settings-instructions">
            <label htmlFor="center-payment-instructions">
              Instruções adicionais para os alunos
            </label>
            <textarea
              id="center-payment-instructions"
              rows={4}
              maxLength={1000}
              value={paymentSettings.instructions}
              onChange={(event) =>
                setPaymentSettings((current) => ({
                  ...current,
                  instructions: event.target.value
                }))
              }
              placeholder="Ex.: Envia o comprovativo com o teu nome e o curso pretendido."
            />
          </div>

          <button
            type="submit"
            className="center-primary-button"
            disabled={savingSettings}
          >
            {savingSettings ? (
              <>
                <LoaderCircle size={18} className="spin" />
                A guardar...
              </>
            ) : (
              <>
                <Save size={18} />
                Guardar meios de pagamento
              </>
            )}
          </button>
        </form>
      </section>

      <footer className="center-portal-footer">
        <ShieldCheck size={17} />
        <span>
          Os pagamentos da mensalidade do centro são independentes
          dos pagamentos efetuados pelos alunos.
        </span>
      </footer>
    </div>
  );
}

export default CenterPortal;
