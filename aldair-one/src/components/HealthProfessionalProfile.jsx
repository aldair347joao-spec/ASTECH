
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
  Wallet,
  Building2,
  Phone,
  Globe,
  Upload,
  X
} from "lucide-react";

import {
  healthProfessionalsAPI,
  healthSpecialtiesAPI,
  getToken
} from "../services/api";

import "./HealthProfessionalProfile.css";

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "https://astech-l7vb.onrender.com"
).replace(/\/+$/, "");

const MAX_IMAGE_SIZE = 3 * 1024 * 1024;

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

const INITIAL_WORKPLACE = {
  workplaceName: "",
  workplaceType: "",
  workplaceAddress: "",
  workplaceProvince: "",
  workplaceCity: "",
  workplacePhone: "",
  workplaceWebsite: ""
};

function HealthProfessionalProfile() {
  const [profile, setProfile] = useState(null);
  const [specialties, setSpecialties] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [workplace, setWorkplace] = useState(INITIAL_WORKPLACE);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingWorkplace, setSavingWorkplace] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");

  const [photoUrl, setPhotoUrl] = useState("");
  const [photoPreview, setPhotoPreview] = useState("");

  function showMessage(text, type = "error") {
    setMessage(text);
    setMessageType(type);
  }

  async function loadPhoto(url) {
    if (!url) {
      setPhotoUrl("");
      return;
    }

    if (/^https?:\/\//i.test(url)) {
      setPhotoUrl(url);
      return;
    }

    try {
      const token = getToken();

      const response = await fetch(
        `${API_BASE}${url.startsWith("/") ? url : `/${url}`}`,
        {
          headers: {
            Accept: "image/*",
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {})
          }
        }
      );

      if (!response.ok) {
        throw new Error("Não foi possível carregar a fotografia.");
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      setPhotoUrl(previous => {
        if (previous.startsWith("blob:")) {
          URL.revokeObjectURL(previous);
        }

        return objectUrl;
      });

    } catch (error) {
      console.error("Erro ao carregar fotografia:", error);
      setPhotoUrl("");
    }
  }

  async function loadData() {
    setLoading(true);
    setMessage("");

    try {
      const [
        profileResponse,
        extendedResponse,
        specialtiesResponse
      ] = await Promise.all([
        healthProfessionalsAPI.getMyProfile(),
        healthProfessionalsAPI.getMyExtendedProfile(),
        healthSpecialtiesAPI.getAll()
      ]);

      const data = {
        ...(profileResponse.profile || {}),
        ...(extendedResponse.profile || {})
      };

      if (!data.publicName) {
        throw new Error(
          "Não foi possível encontrar o perfil profissional."
        );
      }

      setProfile(data);

      setSpecialties(
        specialtiesResponse.specialties || []
      );

      setForm({
        publicName: data.publicName || "",
        specialty:
          data.specialty?._id ||
          data.specialty?.id ||
          data.specialty ||
          "",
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

      setWorkplace({
        workplaceName: data.workplaceName || "",
        workplaceType: data.workplaceType || "",
        workplaceAddress: data.workplaceAddress || "",
        workplaceProvince: data.workplaceProvince || "",
        workplaceCity: data.workplaceCity || "",
        workplacePhone: data.workplacePhone || "",
        workplaceWebsite: data.workplaceWebsite || ""
      });

      await loadPhoto(data.profileImageUrl || "");

    } catch (error) {
      showMessage(error.message);

    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();

    return () => {
      if (photoUrl.startsWith("blob:")) {
        URL.revokeObjectURL(photoUrl);
      }
    };
  }, []);

  function updateField(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  function updateWorkplaceField(event) {
    const { name, value } = event.target;

    setWorkplace(previous => ({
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
      showMessage("Podes adicionar no máximo 10 formações.");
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

  async function handlePhotoUpload(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    event.target.value = "";

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
      showMessage(
        "Formato não permitido. Seleciona uma imagem JPG, PNG ou WebP."
      );
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      showMessage("A fotografia não pode ultrapassar 3 MB.");
      return;
    }

    setUploadingPhoto(true);
    setMessage("");

    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);
        reader.onerror = () =>
          reject(new Error("Não foi possível ler a fotografia."));

        reader.readAsDataURL(file);
      });

      const response =
        await healthProfessionalsAPI.uploadMyProfilePhoto({
          data,
          mimeType: file.type
        });

      const localPreview = URL.createObjectURL(file);

      setPhotoUrl(previous => {
        if (previous.startsWith("blob:")) {
          URL.revokeObjectURL(previous);
        }

        return localPreview;
      });

      setProfile(previous => ({
        ...previous,
        profileImageUrl: response.profileImageUrl || ""
      }));

      setForm(previous => ({
        ...previous,
        profileImageUrl: ""
      }));

      showMessage(
        response.message || "Fotografia atualizada com sucesso.",
        "success"
      );

    } catch (error) {
      showMessage(error.message);

    } finally {
      setUploadingPhoto(false);
    }
  }

  async function removePhoto() {
    if (!photoUrl && !form.profileImageUrl) return;

    const confirmed = window.confirm(
      "Tens a certeza de que pretendes remover a fotografia do perfil?"
    );

    if (!confirmed) return;

    setRemovingPhoto(true);
    setMessage("");

    try {
      const response =
        await healthProfessionalsAPI.deleteMyProfilePhoto();

      setPhotoUrl("");

      setProfile(previous => ({
        ...previous,
        profileImageUrl: ""
      }));

      setForm(previous => ({
        ...previous,
        profileImageUrl: ""
      }));

      showMessage(
        response.message || "Fotografia removida.",
        "success"
      );

    } catch (error) {
      showMessage(error.message);

    } finally {
      setRemovingPhoto(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setMessage("");

    if (form.consultationModes.length === 0) {
      showMessage(
        "Seleciona pelo menos uma modalidade de consulta."
      );
      return;
    }

    if (form.languages.length < 1 || form.languages.length > 8) {
      showMessage("Indica entre 1 e 8 idiomas.");
      return;
    }

    if (
      form.education.some(
        item =>
          !item.institution.trim() ||
          !item.qualification.trim()
      )
    ) {
      showMessage(
        "Preenche a instituição e a qualificação de cada formação."
      );
      return;
    }

    const fee = Number(form.consultationFee);

    if (!Number.isFinite(fee) || fee < 0 || fee > 10000000) {
      showMessage("Indica um preço de consulta válido.");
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
        consultationFee: fee,
        province: form.province.trim(),
        city: form.city.trim(),
        profileImageUrl: form.profileImageUrl.trim()
      };

      const response =
        await healthProfessionalsAPI.updateMyProfile(payload);

      if (response.profile) {
        setProfile(previous => ({
          ...previous,
          ...response.profile
        }));
      }

      showMessage(
        response.message || "Perfil atualizado com sucesso.",
        "success"
      );

      await loadData();

    } catch (error) {
      showMessage(error.message);

    } finally {
      setSaving(false);
    }
  }

  async function saveWorkplace(event) {
    event.preventDefault();
    setMessage("");

    if (
      workplace.workplaceWebsite &&
      !/^https:\/\/.+/i.test(workplace.workplaceWebsite.trim())
    ) {
      showMessage(
        "O website deve começar por https://."
      );
      return;
    }

    setSavingWorkplace(true);

    try {
      const response =
        await healthProfessionalsAPI.updateMyWorkplace({
          workplaceName: workplace.workplaceName.trim(),
          workplaceType: workplace.workplaceType,
          workplaceAddress: workplace.workplaceAddress.trim(),
          workplaceProvince: workplace.workplaceProvince.trim(),
          workplaceCity: workplace.workplaceCity.trim(),
          workplacePhone: workplace.workplacePhone.trim(),
          workplaceWebsite: workplace.workplaceWebsite.trim()
        });

      showMessage(
        response.message || "Local de trabalho atualizado.",
        "success"
      );

      await loadData();

    } catch (error) {
      showMessage(error.message);

    } finally {
      setSavingWorkplace(false);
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
              <p>
                Informações que serão apresentadas aos pacientes.
              </p>
            </div>
          </div>

          <div className="hp-profile-photo-area">
            <div className="hp-profile-avatar">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt="Fotografia do profissional de saúde"
                />
              ) : (
                <UserRound size={48} />
              )}
            </div>

            <div className="hp-profile-photo-controls">
              <strong>Fotografia profissional</strong>

              <p>
                Escolhe uma fotografia nítida para os pacientes
                reconhecerem o profissional.
              </p>

              <div className="hp-profile-photo-actions">
                <label className="hp-profile-upload">
                  {uploadingPhoto ? (
                    <RefreshCw
                      size={16}
                      className="hp-profile-spin"
                    />
                  ) : (
                    <Upload size={16} />
                  )}

                  {uploadingPhoto
                    ? "A enviar..."
                    : "Escolher fotografia"}

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto || removingPhoto}
                    hidden
                  />
                </label>

                {(photoUrl || form.profileImageUrl) && (
                  <button
                    type="button"
                    className="hp-profile-photo-remove"
                    onClick={removePhoto}
                    disabled={removingPhoto || uploadingPhoto}
                  >
                    {removingPhoto ? (
                      <RefreshCw
                        size={15}
                        className="hp-profile-spin"
                      />
                    ) : (
                      <Trash2 size={15} />
                    )}
                    Remover
                  </button>
                )}
              </div>

              <small>JPG, PNG ou WebP · Máximo 3 MB</small>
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
              <small>
                Este campo foi definido durante a aprovação.
              </small>
            </label>

            <label>
              Especialidade
              <select
                name="specialty"
                value={form.specialty}
                onChange={updateField}
              >
                <option value="">
                  Selecionar especialidade
                </option>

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
              <small>
                Informação validada na candidatura.
              </small>
            </label>

            <label>
              URL alternativa da fotografia
              <input
                name="profileImageUrl"
                type="url"
                value={form.profileImageUrl}
                onChange={updateField}
                placeholder="https://..."
              />
              <small>
                Opcional. Podes utilizar o upload acima.
              </small>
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
            <small>
              {form.biography.length}/2500 caracteres
            </small>
          </label>
        </section>

        <section className="hp-profile-section">
          <div className="hp-profile-section-title">
            <GraduationCap size={21} />
            <div>
              <h3>Formação académica</h3>
              <p>
                Adiciona os teus cursos e qualificações.
              </p>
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
              <p>
                Indica os idiomas em que consegues atender.
              </p>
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
              <p>
                Escolhe como pretendes atender os pacientes.
              </p>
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
              <p>
                Define o valor indicativo do atendimento em Kwanzas.
              </p>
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
              <h3>Localização de atendimento</h3>
              <p>
                Indica a província e a cidade onde prestas atendimento.
              </p>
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

        <section className="hp-profile-section">
          <div className="hp-profile-section-title">
            <Building2 size={21} />
            <div>
              <h3>Local de trabalho</h3>
              <p>
                Identifica a unidade de saúde onde trabalhas.
                Estas informações poderão ser apresentadas aos pacientes.
              </p>
            </div>
          </div>

          <form
            className="hp-profile-workplace-form"
            onSubmit={saveWorkplace}
          >
            <div className="hp-profile-grid">
              <label>
                Nome do estabelecimento
                <input
                  name="workplaceName"
                  value={workplace.workplaceName}
                  onChange={updateWorkplaceField}
                  maxLength={180}
                  placeholder="Ex.: Clínica ..."
                />
              </label>

              <label>
                Tipo de estabelecimento
                <select
                  name="workplaceType"
                  value={workplace.workplaceType}
                  onChange={updateWorkplaceField}
                >
                  <option value="">Selecionar tipo</option>
                  <option value="hospital">Hospital</option>
                  <option value="clinic">Clínica</option>
                  <option value="health_center">Centro de saúde</option>
                  <option value="private_practice">Consultório privado</option>
                  <option value="other">Outro</option>
                </select>
              </label>

              <label>
                Província
                <input
                  name="workplaceProvince"
                  value={workplace.workplaceProvince}
                  onChange={updateWorkplaceField}
                  maxLength={100}
                  placeholder="Ex.: Luanda"
                />
              </label>

              <label>
                Município ou cidade
                <input
                  name="workplaceCity"
                  value={workplace.workplaceCity}
                  onChange={updateWorkplaceField}
                  maxLength={100}
                  placeholder="Ex.: Talatona"
                />
              </label>

              <label>
                <span>
                  <MapPin size={14} /> Endereço completo
                </span>
                <input
                  name="workplaceAddress"
                  value={workplace.workplaceAddress}
                  onChange={updateWorkplaceField}
                  maxLength={250}
                  placeholder="Rua, bairro e número"
                />
              </label>

              <label>
                <span>
                  <Phone size={14} /> Telefone do estabelecimento
                </span>
                <input
                  name="workplacePhone"
                  value={workplace.workplacePhone}
                  onChange={updateWorkplaceField}
                  maxLength={30}
                  placeholder="+244 ..."
                />
              </label>

              <label>
                <span>
                  <Globe size={14} /> Website do estabelecimento
                </span>
                <input
                  name="workplaceWebsite"
                  type="url"
                  value={workplace.workplaceWebsite}
                  onChange={updateWorkplaceField}
                  maxLength={300}
                  placeholder="https://..."
                />
              </label>
            </div>

            <button
              type="submit"
              className="hp-profile-save hp-profile-workplace-save"
              disabled={savingWorkplace}
            >
              {savingWorkplace ? (
                <>
                  <RefreshCw
                    className="hp-profile-spin"
                    size={18}
                  />
                  A guardar local de trabalho...
                </>
              ) : (
                <>
                  <Save size={18} />
                  Guardar local de trabalho
                </>
              )}
            </button>
          </form>
        </section>

        <div className="hp-profile-publication">
          <Camera size={20} />

          <div>
            <strong>Estado de publicação</strong>
            <p>
              A publicação do perfil no diretório continua sob
              controlo do Super Administrador.
            </p>
          </div>

          <span>
            {profile.isPublished ? "Publicado" : "Não publicado"}
          </span>
        </div>

        <button
          type="submit"
          className="hp-profile-save"
          disabled={saving || uploadingPhoto || removingPhoto}
        >
          {saving ? (
            <>
              <RefreshCw
                className="hp-profile-spin"
                size={18}
              />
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
