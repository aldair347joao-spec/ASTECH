
import { useEffect, useState } from "react";
import {
  ImagePlus,
  X
} from "lucide-react";

import "./academyImages.css";

export default function CourseCoverUpload({
  file,
  onChange,
  existingImage = ""
}) {
  const [preview, setPreview] = useState("");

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

  function handleChange(event) {
    const selected = event.target.files?.[0] || null;

    event.target.value = "";

    if (!selected) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(selected.type)) {
      onChange?.(
        null,
        "Formato não permitido. Escolhe JPG, PNG ou WebP."
      );
      return;
    }

    if (selected.size > 5 * 1024 * 1024) {
      onChange?.(
        null,
        "A imagem não pode ultrapassar 5 MB."
      );
      return;
    }

    onChange?.(selected, "");
  }

  return (
    <section className="academy-image-panel academy-course-cover-upload">

      <div className="academy-image-panel-heading">

        <div>
          <span className="academy-image-eyebrow">
            APRESENTAÇÃO DO CURSO
          </span>

          <h3>Imagem de capa</h3>

          <p>
            Adiciona uma imagem que represente
            visualmente este curso.
          </p>
        </div>

        <ImagePlus size={23} />

      </div>

      <div className="academy-course-cover-preview">

        {preview || existingImage ? (
          <img
            src={preview || existingImage}
            alt="Pré-visualização da capa do curso"
          />
        ) : (
          <div className="academy-image-empty">
            <ImagePlus size={30} />

            <span>
              Pré-visualização da capa
            </span>
          </div>
        )}

      </div>

      <div className="academy-image-controls">

        <label className="academy-image-select-button">
          <ImagePlus size={16} />

          {file
            ? "Trocar imagem"
            : "Escolher imagem"}

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleChange}
          />
        </label>

        {file && (
          <button
            type="button"
            className="academy-image-danger"
            onClick={() => onChange?.(null, "")}
          >
            <X size={16} />
            Retirar seleção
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
