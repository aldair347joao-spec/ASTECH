
import { useEffect, useMemo, useState } from "react";
import {
  ImagePlus,
  Trash2,
  Upload,
  Building2,
  LoaderCircle
} from "lucide-react";

import { centersAPI } from "../../services/api";
import "./academyImages.css";

const API_URL = (
  import.meta.env.VITE_API_URL ||
  "https://astech-l7vb.onrender.com"
).replace(/\/+$/, "");

function imageUrl(path) {
  if (!path) return "";

  return /^https?:\/\//i.test(path)
    ? path
    : `${API_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => {
      reject(new Error("Não foi possível ler a imagem."));
    };

    reader.onload = () => {
      resolve(String(reader.result || ""));
    };

    reader.readAsDataURL(file);
  });
}

export default function CenterBranding({
  center,
  onCenterUpdated,
  onMessage,
  onError
}) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [saving, setSaving] = useState(false);

  const currentLogo = useMemo(
    () => imageUrl(center?.logo),
    [center?.logo]
  );

  useEffect(() => {
    if (!file) {
      setPreview("");
      return undefined;
    }

    const objectUrl = URL.createObjectURL(file);

    setPreview(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  function selectFile(event) {
    const selected = event.target.files?.[0] || null;

    event.target.value = "";

    if (!selected) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(selected.type)) {
      onError?.(
        "Formato não permitido. Escolhe JPG, PNG ou WebP."
      );
      return;
    }

    if (selected.size > 5 * 1024 * 1024) {
      onError?.(
        "A imagem não pode ultrapassar 5 MB."
      );
      return;
    }

    setFile(selected);
  }

  async function uploadLogo() {
    if (!file || saving) return;

    setSaving(true);

    try {
      const data = await fileToBase64(file);

      const response = await centersAPI.uploadCenterLogo(
        data,
        file.type
      );

      setFile(null);

      onMessage?.(
        response.message ||
        "Logótipo atualizado com sucesso."
      );

      await onCenterUpdated?.();

    } catch (error) {
      onError?.(
        error.message ||
        "Não foi possível carregar o logótipo."
      );

    } finally {
      setSaving(false);
    }
  }

  async function removeLogo() {
    if (!currentLogo || saving) return;

    const confirmed = window.confirm(
      "Tens a certeza de que pretendes remover o logótipo do centro?"
    );

    if (!confirmed) return;

    setSaving(true);

    try {
      const response = await centersAPI.deleteCenterLogo();

      setFile(null);

      onMessage?.(
        response.message ||
        "Logótipo removido."
      );

      await onCenterUpdated?.();

    } catch (error) {
      onError?.(
        error.message ||
        "Não foi possível remover o logótipo."
      );

    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="academy-image-panel">

      <div className="academy-image-panel-heading">
        <div>
          <span className="academy-image-eyebrow">
            IDENTIDADE DO CENTRO
          </span>

          <h3>Logótipo institucional</h3>

          <p>
            Este logótipo identifica publicamente
            o teu centro na ALDAIR ONE Academy.
          </p>
        </div>

        <Building2 size={23} />
      </div>

      <div className="academy-center-branding-preview">

        {preview || currentLogo ? (
          <img
            src={preview || currentLogo}
            alt="Logótipo do centro"
          />
        ) : (
          <div className="academy-image-empty">
            <ImagePlus size={30} />
            <span>Sem logótipo</span>
          </div>
        )}

      </div>

      <div className="academy-image-controls">

        <label className="academy-image-select-button">
          <ImagePlus size={16} />

          {file
            ? "Escolher outra imagem"
            : "Selecionar logótipo"}

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={selectFile}
            disabled={saving}
          />
        </label>

        {file && (
          <button
            type="button"
            className="academy-image-primary"
            onClick={uploadLogo}
            disabled={saving}
          >
            {saving ? (
              <LoaderCircle
                size={16}
                className="academy-image-spinner"
              />
            ) : (
              <Upload size={16} />
            )}

            {saving
              ? "A carregar..."
              : "Guardar logótipo"}
          </button>
        )}

        {currentLogo && !file && (
          <button
            type="button"
            className="academy-image-danger"
            onClick={removeLogo}
            disabled={saving}
          >
            <Trash2 size={16} />
            Remover
          </button>
        )}

      </div>

      <small>
        Formatos aceites: JPG, PNG e WebP.
        Tamanho máximo: 5 MB.
      </small>

    </section>
  );
}
