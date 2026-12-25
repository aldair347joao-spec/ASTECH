
import { useState } from "react";
import {
  Upload,
  FileText,
  CheckCircle2,
  XCircle,
  Clock3,
  Download
} from "lucide-react";

import { healthLaboratoryAPI } from "../services/api";

function HealthLaboratoryResultsAdmin({ request, onUpdated }) {
  const requestId = request.id || request._id;

  const [file, setFile] = useState(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [validatingId, setValidatingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const files = request.resultFiles || [];

  const upload = async event => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!file) {
      setError("Seleciona um ficheiro.");
      return;
    }

    const allowed = [
      "application/pdf",
      "image/jpeg",
      "image/png"
    ];

    if (!allowed.includes(file.type)) {
      setError("São permitidos apenas PDF, JPEG e PNG.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("O ficheiro não pode ultrapassar 10 MB.");
      return;
    }

    setSaving(true);

    try {
      const result =
        await healthLaboratoryAPI.uploadResult(
          requestId,
          file
        );

      setFile(null);
      setSuccess(
        result.message || "Resultado carregado para validação."
      );

      await onUpdated?.();
    } catch (err) {
      setError(err.message || "Erro ao carregar resultado.");
    } finally {
      setSaving(false);
    }
  };

  const validate = async (fileId, decision) => {
    const message = decision === "approved"
      ? "Confirmas a aprovação deste resultado?"
      : "Confirmas a rejeição deste resultado?";

    if (!window.confirm(message)) return;

    setValidatingId(fileId);
    setError("");
    setSuccess("");

    try {
      const result =
        await healthLaboratoryAPI.validateResult(
          requestId,
          fileId,
          decision,
          note.trim()
        );

      setNote("");
      setSuccess(
        result.message || "Validação concluída."
      );

      await onUpdated?.();
    } catch (err) {
      setError(err.message || "Não foi possível validar.");
    } finally {
      setValidatingId("");
    }
  };

  const download = async fileId => {
    try {
      const result =
        await healthLaboratoryAPI.getResultDownload(
          requestId,
          fileId
        );

      if (!result.url) {
        throw new Error("Link de download indisponível.");
      }

      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err.message || "Não foi possível abrir o ficheiro.");
    }
  };

  return (
    <section className="lab-results-admin">
      <h4>Resultados laboratoriais</h4>

      <p>
        Carrega os documentos finais para validação
        antes da publicação ao paciente.
      </p>

      {error && (
        <div className="lab-results-error">{error}</div>
      )}

      {success && (
        <div className="lab-results-success">{success}</div>
      )}

      {["processing", "results_available"].includes(request.status) && (
        <form onSubmit={upload} className="lab-results-upload">
          <label>
            Selecionar resultado (PDF, JPG ou PNG)

            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={event =>
                setFile(event.target.files?.[0] || null)
              }
            />
          </label>

          {file && (
            <span>
              {file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB
            </span>
          )}

          <button type="submit" disabled={saving || !file}>
            <Upload size={16} />
            {saving ? "A carregar..." : "Carregar resultado"}
          </button>
        </form>
      )}

      {files.length > 0 && (
        <div className="lab-results-files">
          <h5>Documentos enviados</h5>

          {files.map(item => (
            <article key={item.id} className="lab-result-file">
              <div>
                <FileText size={19} />

                <div>
                  <strong>{item.originalName}</strong>

                  <span>
                    {item.validationStatus === "approved"
                      ? "Aprovado"
                      : item.validationStatus === "rejected"
                        ? "Rejeitado"
                        : "A aguardar validação"}
                  </span>

                  {item.validationNote && (
                    <small>{item.validationNote}</small>
                  )}
                </div>
              </div>

              <div className="lab-result-actions">
                <button
                  type="button"
                  onClick={() => download(item.id)}
                  title="Abrir documento"
                >
                  <Download size={16} />
                </button>

                {item.validationStatus === "pending" && (
                  <>
                    <button
                      type="button"
                      disabled={validatingId === item.id}
                      onClick={() => validate(item.id, "approved")}
                      title="Aprovar"
                    >
                      <CheckCircle2 size={17} />
                    </button>

                    <button
                      type="button"
                      disabled={validatingId === item.id}
                      onClick={() => validate(item.id, "rejected")}
                      title="Rejeitar"
                    >
                      <XCircle size={17} />
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {files.some(item => item.validationStatus === "pending") && (
        <label className="lab-results-note">
          Nota de validação (opcional)

          <textarea
            rows={2}
            maxLength={500}
            value={note}
            onChange={event => setNote(event.target.value)}
            placeholder="Indica o motivo da rejeição ou observações..."
          />
        </label>
      )}

      {request.status === "results_available" && (
        <div className="lab-results-published">
          <CheckCircle2 size={18} />
          Todos os resultados foram aprovados e publicados.
        </div>
      )}

      {request.status === "processing" && files.length === 0 && (
        <p className="lab-results-hint">
          Ainda não foram carregados resultados para este pedido.
        </p>
      )}

      {files.length > 0 &&
        files.every(item => item.validationStatus === "approved") && (
          <p className="lab-results-hint">
            Todos os documentos estão aprovados.
          </p>
        )}
    </section>
  );
}

export default HealthLaboratoryResultsAdmin;
