
import { useCallback, useEffect, useState } from "react";
import {
  FileCheck2,
  FileText,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock3,
  Download,
  AlertCircle
} from "lucide-react";

import { healthLaboratoryAPI } from "../services/api";
import "./HealthResultsValidator.css";

function HealthResultsValidator() {
  const [requests, setRequests] = useState([]);
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState("");
  const [openingId, setOpeningId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadRequests = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response =
        await healthLaboratoryAPI.getPendingValidationRequests();

      setRequests(response.requests || []);
    } catch (err) {
      setError(
        err.message ||
        "Não foi possível carregar os resultados pendentes."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const openResult = async (requestId, fileId) => {
    const key = `${requestId}:${fileId}`;

    setOpeningId(key);
    setError("");

    try {
      const response =
        await healthLaboratoryAPI.getResultDownload(
          requestId,
          fileId
        );

      if (!response.url) {
        throw new Error("Link do documento indisponível.");
      }

      window.open(
        response.url,
        "_blank",
        "noopener,noreferrer"
      );
    } catch (err) {
      setError(
        err.message || "Não foi possível abrir o documento."
      );
    } finally {
      setOpeningId("");
    }
  };

  const validate = async (requestId, fileId, decision) => {
    const key = `${requestId}:${fileId}`;
    const note = (notes[key] || "").trim();

    if (
      decision === "rejected" &&
      !note
    ) {
      setError(
        "Indica o motivo da rejeição antes de continuar."
      );
      return;
    }

    const message = decision === "approved"
      ? "Confirmas a aprovação deste resultado?"
      : "Confirmas a rejeição deste resultado?";

    if (!window.confirm(message)) return;

    setProcessingId(key);
    setError("");
    setSuccess("");

    try {
      const response =
        await healthLaboratoryAPI.validateResult(
          requestId,
          fileId,
          decision,
          note
        );

      setSuccess(
        response.message || "Validação concluída."
      );

      setNotes(current => {
        const updated = { ...current };
        delete updated[key];
        return updated;
      });

      await loadRequests(true);
    } catch (err) {
      setError(
        err.message || "Não foi possível validar o resultado."
      );
    } finally {
      setProcessingId("");
    }
  };

  if (loading) {
    return (
      <section className="hrv-container">
        <div className="hrv-state">
          <RefreshCw className="hrv-spin" size={22} />
          <p>A carregar resultados pendentes...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="hrv-container">
      <header className="hrv-header">
        <div className="hrv-heading">
          <div className="hrv-heading-icon">
            <FileCheck2 size={25} />
          </div>

          <div>
            <span>ALDAIR ONE · TELE SAÚDE</span>
            <h2>Validação de resultados</h2>
            <p>
              Analisa os documentos laboratoriais antes
              da sua publicação aos pacientes.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="hrv-refresh"
          onClick={() => loadRequests(true)}
          disabled={refreshing}
        >
          <RefreshCw
            size={16}
            className={refreshing ? "hrv-spin" : ""}
          />
          Atualizar
        </button>
      </header>

      <div className="hrv-summary">
        <div>
          <Clock3 size={20} />
          <span>
            <strong>{requests.length}</strong>
            pedidos aguardam validação
          </span>
        </div>
      </div>

      {error && (
        <div className="hrv-alert hrv-error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {success && (
        <div className="hrv-alert hrv-success">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      {!requests.length ? (
        <div className="hrv-empty">
          <CheckCircle2 size={36} />
          <h3>Não existem resultados pendentes</h3>
          <p>
            Quando a equipa laboratorial carregar novos
            documentos, aparecerão aqui para validação.
          </p>
        </div>
      ) : (
        <div className="hrv-list">
          {requests.map(request => {
            const requestId = request.id || request._id;

            return (
              <article
                className="hrv-request"
                key={requestId}
              >
                <div className="hrv-request-header">
                  <div>
                    <span className="hrv-request-label">
                      Pedido laboratorial
                    </span>

                    <h3>
                      {request.patient?.name ||
                        "Paciente"}
                    </h3>

                    <p>
                      {request.patient?.email || ""}
                    </p>
                  </div>

                  <span className="hrv-pending">
                    <Clock3 size={14} />
                    Pendente
                  </span>
                </div>

                <div className="hrv-request-info">
                  <div>
                    <span>Data do pedido</span>
                    <strong>
                      {request.confirmedDate
                        ? new Date(
                            request.confirmedDate
                          ).toLocaleDateString("pt-AO")
                        : "Não indicada"}
                    </strong>
                  </div>

                  <div>
                    <span>Referência da amostra</span>
                    <strong>
                      {request.sampleReference || "—"}
                    </strong>
                  </div>
                </div>

                {request.exams?.length > 0 && (
                  <div className="hrv-exams">
                    <strong>Exames solicitados</strong>

                    <ul>
                      {request.exams.map((exam, index) => (
                        <li key={`${exam.name}-${index}`}>
                          {exam.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="hrv-files">
                  <h4>Documentos para análise</h4>

                  {request.resultFiles.map(file => {
                    const key = `${requestId}:${file.id}`;
                    const busy = processingId === key;

                    return (
                      <div
                        className="hrv-file"
                        key={file.id}
                      >
                        <div className="hrv-file-info">
                          <FileText size={21} />

                          <div>
                            <strong>
                              {file.originalName}
                            </strong>

                            <span>
                              {file.mimeType === "application/pdf"
                                ? "Documento PDF"
                                : "Imagem"}
                              {" · "}
                              {(file.size / 1024 / 1024).toFixed(2)}
                              {" MB"}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="hrv-open"
                          disabled={openingId === key}
                          onClick={() =>
                            openResult(requestId, file.id)
                          }
                        >
                          <Download size={16} />
                          {openingId === key
                            ? "A abrir..."
                            : "Abrir"}
                        </button>

                        <label className="hrv-note">
                          Nota de validação

                          <textarea
                            rows={2}
                            maxLength={500}
                            value={notes[key] || ""}
                            onChange={event =>
                              setNotes(current => ({
                                ...current,
                                [key]: event.target.value
                              }))
                            }
                            placeholder="Observações ou motivo da rejeição..."
                          />
                        </label>

                        <div className="hrv-actions">
                          <button
                            type="button"
                            className="hrv-approve"
                            disabled={busy}
                            onClick={() =>
                              validate(
                                requestId,
                                file.id,
                                "approved"
                              )
                            }
                          >
                            <CheckCircle2 size={17} />
                            {busy ? "A processar..." : "Aprovar"}
                          </button>

                          <button
                            type="button"
                            className="hrv-reject"
                            disabled={busy}
                            onClick={() =>
                              validate(
                                requestId,
                                file.id,
                                "rejected"
                              )
                            }
                          >
                            <XCircle size={17} />
                            Rejeitar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default HealthResultsValidator;
