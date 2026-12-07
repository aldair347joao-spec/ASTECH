
import { useEffect, useState } from "react";
import {
  UserRound,
  Stethoscope,
  GraduationCap,
  Languages,
  MapPin,
  Video,
  Save,
  Plus,
  Trash2,
  RefreshCw,
  Camera,
  Wallet
} from "lucide-react";

import {
  healthProfessionalsAPI,
  healthSpecialtiesAPI
} from "../services/api";

import "./HealthProfessionalProfile.css";

const INITIAL_FORM = {
  publicName: "",
  specialty: "",
  subSpecialty: "",
  biography: "",
  education: [],
  languages: ["Português"],
  consultationModes: ["online"],
  consultationFee: "0",
  province: "",
  city: "",
  profileImageUrl: ""
};

function HealthProfessionalProfile() {
  const [profile, setProfile] = useState(null);
  const [specialties, setSpecialties] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");

  async function loadData() {
    setLoading(true);
    setMessage("");

    try {
      const [profileResponse, specialtiesResponse] =
        await Promise.all([
          healthProfessionalsAPI.getMyProfile(),
          healthSpecialtiesAPI.getAll()
        ]);

      const data = profileResponse.profile;

      if (!data) {
        throw new Error("Não foi possível encontrar o perfil profissional.");
      }

      setProfile(data);

      setSpecialties(
        specialtiesResponse.specialties || []
      );

      setForm({
        publicName: data.publicName || "",
        specialty: data.specialty?.id || "",
        subSpecialty: data.subSpecialty || "",
        biography: data.biography || "",
        education: Array.isArray(data.education)
          ? data.education.map(item => ({
              institution: item.institution || "",
              qualification: item.qualification || "",
              year: item.year || ""
            }))
          : [],
        languages: data.languages?.length
          ? data.languages
          : ["Português"],
        consultationModes: data.consultationModes?.length
          ? data.consultationModes
          : ["online"],
        consultationFee: String(data.consultationFee ?? 0),
        province: data.province || "",
        city: data.city || "",
        profileImageUrl: data.profileImageUrl || ""
      });

    } catch (error) {
      setMessage(error.message);
      setMessageType("error");

    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function updateField(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  function toggleMode(mode) {
    setForm(previous => {
      const selected = previous.consultationModes.includes(mode);

      return {
        ...previous,
        consultationModes: selected
          ? previous.consultationModes.filter(item => item !== mode)
          : [...previous.consultationModes, mode]
      };
    });
  }

  function updateLanguages(value) {
    const languages = value
      .split(",")
      .map(item => item.trim())
      .filter(Boolean);

    setForm(previous => ({
      ...previous,
      languages
    }));
  }

  function addEducation() {
    if (form.education.length >= 10) {
      setMessage("Podes adicionar no máximo 10 formações.");
      setMessageType("error");
      return;
    }

    setForm(previous => ({
      ...previous,
      education: [
        ...previous.education,
        {
          institution: "",
          qualification: "",
          year: ""
        }
      ]
    }));
  }

  function updateEducation(index, field, value) {
    setForm(previous => ({
      ...previous,
      education: previous.education.map((item, i) =>
        i === index
          ? { ...item, [field]: value }
          : item
      )
    }));
  }

  function removeEducation(index) {
    setForm(previous => ({
      ...previous,
      education: previous.education.filter(
        (_, i) => i !== index
      )
    }));
  }

  async function saveProfile(event) {
    event.preventDefault();

    setMessage("");

    if (form.consultationModes.length === 0) {
      setMessage("Seleciona pelo menos uma modalidade de consulta.");
      setMessageType("error");
      return;
    }

    if (form.languages.length < 1 || form.languages.length > 8) {
      setMessage("Indica entre 1 e 8 idiomas.");
      setMessageType("error");
      return;
    }

    if (
      form.education.some(
        item =>
          !item.institution.trim() ||
          !item.qualification.trim()
      )
    ) {
      setMessage("Preenche a instituição e a qualificação de cada formação.");
      setMessageType("error");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        publicName: form.publicName.trim(),
        specialty: form.specialty || null,
        subSpecialty: form.subSpecialty.trim(),
        biography: form.biography.trim(),

        education: form.education.map(item => ({
          institution: item.institution.trim(),
          qualification: item.qualification.trim(),
          year: item.year ? Number(item.year) : null
        })),

        languages: form.languages,

        consultationModes: form.consultationModes,

        consultationFee: Number(form.consultationFee),

        province: form.province.trim(),
        city: form.city.trim(),
        profileImageUrl: form.profileImageUrl.trim()
      };

      const response =
        await healthProfessionalsAPI.updateMyProfile(payload);

      if (response.profile) {
        setProfile(response.profile);
      }

      setMessage(
        response.message || "Perfil atualizado com sucesso."
      );

      setMessageType("success");

      await loadData();

    } catch (error) {
      setMessage(error.message);
      setMessageType("error");

    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="hp-profile-panel">
        <div className="hp-profile-loading">
          <RefreshCw className="hp-profile-spin" size={25} />
          <p>A carregar o teu perfil profissional...</p>
        </div>
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="hp-profile-panel">
        <h3>Perfil profissional indisponível</h3>

        <p>
          Não foi possível carregar o teu perfil.
          Verifica a tua ligação e tenta novamente.
        </p>

        {message && (
          <div className="hp-profile-message error">
            {message}
          </div>
        )}

        <button
          type="button"
          className="hp-profile-button"
          onClick={loadData}
        >
          <RefreshCw size={17} />
          Tentar novamente
        </button>
      </section>
    );
  }

  return (
    <div className="hp-profile-container">

      <section className="hp-profile-header">
        <div className="hp-profile-header-icon">
          <Stethoscope size={28} />
        </div>

        <div>
          <span>ALDAIR ONE · TELE SAÚDE</span>
          <h2>Perfil profissional</h2>
          <p>
            Apresenta a tua experiência e configura os teus serviços.
          </p>
        </div>
      </section>

      <section className="hp-profile-status">
        <div>
          <strong>Credenciação aprovada</strong>
          <span>
            A tua função profissional foi validada pelo Super Administrador.
          </span>
        </div>

        <span className="hp-profile-approved">
          Aprovado
        </span>
      </section>

      {message && (
        <div
          className={`hp-profile-message ${messageType}`}
          role="status"
        >
          {message}
        </div>
      )}

      <form
        className="hp-profile-form"
        onSubmit={saveProfile}
      >

        <section className="hp-profile-section">
          <div className="hp-profile-section-title">
            <UserRound size={21} />
            <div>
              <h3>Identificação profissional</h3>
              <p>Informações que serão apresentadas aos pacientes.</p>
            </div>
          </div>

          <div className="hp-profile-grid">
            <label>
              Nome público
              <input
                name="publicName"
                value={form.publicName}
                onChange={updateField}
                minLength={2}
                maxLength={120}
                placeholder="Nome que será apresentado"
                required
              />
            </label>

            <label>
              Profissão
              <input
                value={profile.profession || ""}
                disabled
              />
              <small>Este campo foi definido durante a aprovação.</small>
            </label>

            <label>
              Especialidade
              <select
                name="specialty"
                value={form.specialty}
                onChange={updateField}
              >
                <option value="">Selecionar especialidade</option>

                {specialties.map(item => (
                  <option
                    key={item._id}
                    value={item._id}
                  >
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Subespecialidade
              <input
                name="subSpecialty"
                value={form.subSpecialty}
                onChange={updateField}
                maxLength={120}
                placeholder="Ex.: Cardiologia pediátrica"
              />
            </label>

            <label>
              Anos de experiência
              <input
                value={`${profile.yearsOfExperience || 0} anos`}
                disabled
              />
              <small>Informação validada na candidatura.</small>
            </label>

            <label>
              Fotografia do perfil (URL HTTPS)
              <input
                name="profileImageUrl"
                type="url"
                value={form.profileImageUrl}
                onChange={updateField}
                placeholder="https://..."
              />
            </label>
          </div>

          <label className="hp-profile-full-label">
            <span>Biografia profissional</span>
            <textarea
              name="biography"
              value={form.biography}
              onChange={updateField}
              rows={5}
              maxLength={2500}
              placeholder="Apresenta a tua experiência, áreas de atuação e abordagem ao atendimento..."
            />
            <small>{form.biography.length}/2500 caracteres</small>
          </label>
        </section>

        <section className="hp-profile-section">
          <div className="hp-profile-section-title">
            <GraduationCap size={21} />
            <div>
              <h3>Formação académica</h3>
              <p>Adiciona os teus cursos e qualificações.</p>
            </div>
          </div>

          {form.education.map((item, index) => (
            <div
              className="hp-profile-education"
              key={index}
            >
              <div className="hp-profile-grid">
                <label>
                  Instituição
                  <input
                    value={item.institution}
                    onChange={event =>
                      updateEducation(
                        index,
                        "institution",
                        event.target.value
                      )
                    }
                    placeholder="Nome da instituição"
                    required
                  />
                </label>

                <label>
                  Qualificação
                  <input
                    value={item.qualification}
                    onChange={event =>
                      updateEducation(
                        index,
                        "qualification",
                        event.target.value
                      )
                    }
                    placeholder="Ex.: Licenciatura em Medicina"
                    required
                  />
                </label>

                <label>
                  Ano de conclusão
                  <input
                    type="number"
                    min="1950"
                    max={new Date().getFullYear() + 5}
                    value={item.year}
                    onChange={event =>
                      updateEducation(
                        index,
                        "year",
                        event.target.value
                      )
                    }
                    placeholder="Ex.: 2022"
                  />
                </label>
              </div>

              <button
                type="button"
                className="hp-profile-remove"
                onClick={() => removeEducation(index)}
              >
                <Trash2 size={16} />
                Remover formação
              </button>
            </div>
          ))}

          <button
            type="button"
            className="hp-profile-add"
            onClick={addEducation}
            disabled={form.education.length >= 10}
          >
            <Plus size={17} />
            Adicionar formação
          </button>
        </section>

        <section className="hp-profile-section">
          <div className="hp-profile-section-title">
            <Languages size={21} />
            <div>
              <h3>Idiomas</h3>
              <p>Indica os idiomas em que consegues atender.</p>
            </div>
          </div>

          <label>
            Idiomas separados por vírgulas
            <input
              value={form.languages.join(", ")}
              onChange={event =>
                updateLanguages(event.target.value)
              }
              placeholder="Português, Inglês, Francês"
            />
          </label>
        </section>

        <section className="hp-profile-section">
          <div className="hp-profile-section-title">
            <Video size={21} />
            <div>
              <h3>Modalidades de atendimento</h3>
              <p>Escolhe como pretendes atender os pacientes.</p>
            </div>
          </div>

          <div className="hp-profile-options">
            <label>
              <input
                type="checkbox"
                checked={form.consultationModes.includes("online")}
                onChange={() => toggleMode("online")}
              />
              <Video size={19} />
              Consulta online
            </label>

            <label>
              <input
                type="checkbox"
                checked={form.consultationModes.includes("in_person")}
                onChange={() => toggleMode("in_person")}
              />
              <UserRound size={19} />
              Consulta presencial
            </label>
          </div>
        </section>

        <section className="hp-profile-section">
          <div className="hp-profile-section-title">
            <Wallet size={21} />
            <div>
              <h3>Preço da consulta</h3>
              <p>Define o valor indicativo do atendimento em Kwanzas.</p>
            </div>
          </div>

          <label>
            Preço da consulta (AOA)
            <input
              name="consultationFee"
              type="number"
              min="0"
              max="10000000"
              value={form.consultationFee}
              onChange={updateField}
              required
            />
          </label>
        </section>

        <section className="hp-profile-section">
          <div className="hp-profile-section-title">
            <MapPin size={21} />
            <div>
              <h3>Localização</h3>
              <p>Indica onde prestas atendimento presencial.</p>
            </div>
          </div>

          <div className="hp-profile-grid">
            <label>
              Província
              <input
                name="province"
                value={form.province}
                onChange={updateField}
                placeholder="Ex.: Luanda"
              />
            </label>

            <label>
              Município ou cidade
              <input
                name="city"
                value={form.city}
                onChange={updateField}
                placeholder="Ex.: Luanda"
              />
            </label>
          </div>
        </section>

        <div className="hp-profile-publication">
          <Camera size={20} />

          <div>
            <strong>Estado de publicação</strong>
            <p>
              O teu perfil ainda não está publicado no diretório.
              Depois da conclusão desta etapa, a publicação será
              controlada pelo Super Administrador.
            </p>
          </div>

          <span>
            {profile.isPublished ? "Publicado" : "Não publicado"}
          </span>
        </div>

        <button
          type="submit"
          className="hp-profile-save"
          disabled={saving}
        >
          {saving ? (
            <>
              <RefreshCw className="hp-profile-spin" size={18} />
              A guardar...
            </>
          ) : (
            <>
              <Save size={18} />
              Guardar perfil profissional
            </>
          )}
        </button>

      </form>
    </div>
  );
}

export default HealthProfessionalProfile;
