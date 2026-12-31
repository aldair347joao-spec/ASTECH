
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  GraduationCap,
  BookOpen,
  Video,
  Users,
  CreditCard,
  ShieldCheck,
  MonitorPlay,
  CheckCircle2,
  LogIn,
  Building2,
  X,
  LoaderCircle
} from "lucide-react";

import "./AcademyLanding.css";

const provinces = [
  "Bengo",
  "Benguela",
  "Bié",
  "Cabinda",
  "Cuando",
  "Cuanza Norte",
  "Cuanza Sul",
  "Cunene",
  "Huambo",
  "Huíla",
  "Icolo e Bengo",
  "Luanda",
  "Lunda Norte",
  "Lunda Sul",
  "Malanje",
  "Moxico",
  "Moxico Leste",
  "Namibe",
  "Uíge",
  "Zaire"
];

function AcademyLanding({
  onBack,
  onAccess,
  onApply
}) {
  const [applicationOpen, setApplicationOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    nif: "",
    email: "",
    phone: "",
    address: "",
    province: "Luanda"
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const steps = [
    {
      number: "01",
      title: "Cria a tua conta",
      description:
        "Regista-te gratuitamente na plataforma ou entra com a tua conta ALDAIR ONE."
    },
    {
      number: "02",
      title: "Explora os cursos",
      description:
        "Consulta os cursos e as turmas disponíveis na Academia."
    },
    {
      number: "03",
      title: "Solicita a inscrição",
      description:
        "Escolhe a turma pretendida e segue as instruções apresentadas pela plataforma."
    },
    {
      number: "04",
      title: "Começa a aprender",
      description:
        "Depois da inscrição ser confirmada, acede às aulas e aos materiais disponibilizados."
    }
  ];

  function updateField(event) {
    const { name, value } = event.target;

    setFormData((current) => ({
      ...current,
      [name]: value
    }));
  }

  function openApplication() {
    setError("");
    setSuccess("");
    setApplicationOpen(true);
  }

  function closeApplication() {
    if (submitting) return;

    setApplicationOpen(false);
    setError("");
    setSuccess("");
  }

  async function handleApplicationSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const requiredFields = [
      "name",
      "nif",
      "email",
      "phone",
      "address",
      "province"
    ];

    const missingField = requiredFields.some(
      (field) => !String(formData[field] || "").trim()
    );

    if (missingField) {
      setError("Preenche todos os campos obrigatórios.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      setError("Introduz um endereço de email válido.");
      return;
    }

    if (formData.nif.trim().length < 5) {
      setError("O NIF introduzido não parece válido.");
      return;
    }

    if (typeof onApply !== "function") {
      setError(
        "A ligação ao processo de candidatura ainda não está configurada. Entra na tua conta ALDAIR ONE para continuar."
      );
      return;
    }

    try {
      setSubmitting(true);

      const response = await onApply({
        name: formData.name.trim(),
        nif: formData.nif.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        address: formData.address.trim(),
        province: formData.province
      });

      if (response?.success === false) {
        throw new Error(
          response.message || "Não foi possível enviar a candidatura."
        );
      }

      setSuccess(
        response?.message ||
        "A candidatura foi submetida com sucesso."
      );

      setFormData({
        name: "",
        nif: "",
        email: "",
        phone: "",
        address: "",
        province: "Luanda"
      });
    } catch (err) {
      setError(
        err.message ||
        "Não foi possível submeter a candidatura. Tenta novamente."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="academy-landing">
      <header className="academy-landing-header">
        <button
          type="button"
          className="academy-back"
          onClick={onBack}
        >
          <ArrowLeft size={17} />
          Voltar ao ALDAIR ONE
        </button>

        <a
          href="#academy-top"
          className="academy-landing-brand"
          aria-label="ALDAIR ONE Academy"
        >
          <img
            src="/aldair-one-favicon.png"
            alt="Logótipo ALDAIR ONE"
            className="academy-brand-mark"
          />

          <span>
            <strong>ALDAIR ONE</strong>
            <small>ACADEMY</small>
          </span>
        </a>

        <div className="academy-header-actions">
          <button
            type="button"
            className="academy-center-button"
            onClick={openApplication}
          >
            <Building2 size={15} />
            Registar centro
          </button>

          <button
            type="button"
            className="academy-header-login"
            onClick={onAccess}
          >
            <LogIn size={16} />
            Entrar
          </button>
        </div>
      </header>

      <main id="academy-top">
        <section className="academy-landing-hero">
          <div className="academy-hero-content">
            <span className="academy-eyebrow">
              APRENDIZAGEM · TECNOLOGIA · FUTURO
            </span>

            <h1>
              Aprende hoje.
              <br />
              <span>Constrói o amanhã.</span>
            </h1>

            <p>
              A ALDAIR ONE Academy é um espaço de aprendizagem
              orientado para a prática, onde podes desenvolver
              conhecimentos e competências através de cursos,
              aulas online e materiais de formação.
            </p>

            <div className="academy-hero-actions">
              <button
                type="button"
                className="academy-primary-button"
                onClick={onAccess}
              >
                Explorar cursos e obter acesso
                <ArrowRight size={18} />
              </button>

              <a
                href="#como-funciona"
                className="academy-secondary-button"
              >
                Como funciona?
              </a>
            </div>

            <div className="academy-hero-note">
              <ShieldCheck size={16} />
              Acesso pessoal através da tua conta ALDAIR ONE.
            </div>
          </div>

          <div className="academy-hero-visual">
            <div className="academy-visual-glow" />

            <div className="academy-visual-card">
              <div className="academy-visual-top">
                <span className="academy-visual-icon">
                  <GraduationCap size={30} />
                </span>

                <span className="academy-live-indicator">
                  LEARNING SPACE
                </span>
              </div>

              <div className="academy-visual-lines">
                <span />
                <span />
                <span />
              </div>

              <div className="academy-visual-bottom">
                <div>
                  <small>ALDAIR ONE</small>
                  <strong>Academy</strong>
                </div>

                <BookOpen size={30} />
              </div>
            </div>

            <div className="academy-floating-label">
              <MonitorPlay size={18} />

              <span>
                <strong>Aprendizagem online</strong>
                <small>Estuda a partir de onde estiveres</small>
              </span>
            </div>
          </div>
        </section>

        <section className="academy-benefits">
          <article>
            <span><BookOpen size={23} /></span>

            <div>
              <strong>Formação estruturada</strong>
              <p>Conteúdos organizados por cursos e turmas.</p>
            </div>
          </article>

          <article>
            <span><Video size={23} /></span>

            <div>
              <strong>Aulas online</strong>
              <p>Participa nas sessões disponibilizadas.</p>
            </div>
          </article>

          <article>
            <span><Users size={23} /></span>

            <div>
              <strong>Acompanhamento</strong>
              <p>Área pessoal para acompanhar a tua aprendizagem.</p>
            </div>
          </article>
        </section>

        <section
          className="academy-how-section"
          id="como-funciona"
        >
          <div className="academy-section-heading">
            <span>O TEU PERCURSO</span>

            <h2>Como entrar na Academia?</h2>

            <p>
              O processo foi pensado para tornar o acesso à formação
              simples e organizado.
            </p>
          </div>

          <div className="academy-steps">
            {steps.map((step) => (
              <article key={step.number}>
                <span className="academy-step-number">
                  {step.number}
                </span>

                <h3>{step.title}</h3>

                <p>{step.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="academy-enrollment-section">
          <div className="academy-enrollment-content">
            <span className="academy-enrollment-icon">
              <CreditCard size={25} />
            </span>

            <div>
              <span className="academy-enrollment-label">
                INSCRIÇÕES E PAGAMENTOS
              </span>

              <h2>Um processo claro e acompanhado.</h2>

              <p>
                As condições de inscrição dependem do curso e da turma.
                Quando existir um curso pago, a plataforma apresenta
                os dados e as instruções de pagamento configurados.
                Poderás submeter o comprovativo para validação.
              </p>

              <p>
                Nas formações gratuitas, a inscrição pode ser realizada
                diretamente, de acordo com as condições da turma.
              </p>
            </div>
          </div>
        </section>

        <section className="academy-center-section">
          <div className="academy-center-content">
            <span className="academy-center-icon">
              <Building2 size={29} />
            </span>

            <span className="academy-eyebrow">
              PARA CENTROS DE FORMAÇÃO
            </span>

            <h2>
              Leva a tua instituição para uma nova experiência de ensino.
            </h2>

            <p>
              Integra o teu centro na ALDAIR ONE Academy, disponibiliza
              cursos, organiza turmas, acompanha alunos e administra
              as tuas formações numa plataforma digital.
            </p>

            <button
              type="button"
              className="academy-primary-button"
              onClick={openApplication}
            >
              Solicitar adesão do meu centro
              <ArrowRight size={18} />
            </button>

            <small>
              A candidatura está sujeita à análise e aprovação da ALDAIR ONE.
            </small>
          </div>
        </section>

        <section className="academy-access-section">
          <span className="academy-access-icon">
            <GraduationCap size={30} />
          </span>

          <span className="academy-eyebrow">
            O PRÓXIMO PASSO COMEÇA AQUI
          </span>

          <h2>O teu desenvolvimento começa com uma oportunidade.</h2>

          <p>
            Acede à tua conta, explora as formações disponíveis
            e encontra o próximo passo da tua aprendizagem.
          </p>

          <button
            type="button"
            className="academy-primary-button"
            onClick={onAccess}
          >
            Explorar cursos e obter acesso
            <ArrowRight size={18} />
          </button>
        </section>
      </main>

      <footer className="academy-landing-footer">
        <a
          href="#academy-top"
          className="academy-landing-brand"
        >
          <img
            src="/aldair-one-favicon.png"
            alt="Logótipo ALDAIR ONE"
            className="academy-brand-mark"
          />

          <span>
            <strong>ALDAIR ONE</strong>
            <small>ACADEMY</small>
          </span>
        </a>

        <p>
          © {new Date().getFullYear()} ALDAIR ONE.
          Todos os direitos reservados.
        </p>

        <button type="button" onClick={onBack}>
          Voltar ao início
        </button>
      </footer>

      {applicationOpen && (
        <div
          className="academy-application-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeApplication();
            }
          }}
        >
          <section
            className="academy-application-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="academy-application-title"
          >
            <div className="academy-application-header">
              <div>
                <span className="academy-eyebrow">
                  ADESÃO INSTITUCIONAL
                </span>

                <h2 id="academy-application-title">
                  Registar centro de formação
                </h2>

                <p>
                  Preenche os dados da tua instituição para solicitar
                  a integração na ALDAIR ONE Academy.
                </p>
              </div>

              <button
                type="button"
                className="academy-application-close"
                onClick={closeApplication}
                disabled={submitting}
                aria-label="Fechar formulário"
              >
                <X size={21} />
              </button>
            </div>

            <form
              className="academy-application-form"
              onSubmit={handleApplicationSubmit}
            >
              <label>
                Nome do centro de formação *
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={updateField}
                  placeholder="Ex.: Centro de Formação Profissional"
                  maxLength={180}
                  required
                />
              </label>

              <label>
                NIF da instituição *
                <input
                  type="text"
                  name="nif"
                  value={formData.nif}
                  onChange={updateField}
                  placeholder="Introduz o NIF"
                  maxLength={30}
                  required
                />
              </label>

              <div className="academy-application-grid">
                <label>
                  Email institucional *
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={updateField}
                    placeholder="centro@email.com"
                    maxLength={150}
                    required
                  />
                </label>

                <label>
                  Telefone *
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={updateField}
                    placeholder="+244 9XX XXX XXX"
                    maxLength={40}
                    required
                  />
                </label>
              </div>

              <label>
                Endereço do centro *
                <input
                  type="text"
                  name="address"
                  value={formData.address}
                  onChange={updateField}
                  placeholder="Rua, bairro, município..."
                  maxLength={300}
                  required
                />
              </label>

              <label>
                Província *
                <select
                  name="province"
                  value={formData.province}
                  onChange={updateField}
                  required
                >
                  {provinces.map((province) => (
                    <option key={province} value={province}>
                      {province}
                    </option>
                  ))}
                </select>
              </label>

              <div className="academy-application-admin-note">
                <ShieldCheck size={20} />

                <div>
                  <strong>Administrador do centro</strong>

                  <p>
                    A pessoa que submeter esta candidatura será
                    automaticamente identificada como administradora
                    responsável pelo centro na ALDAIR ONE Academy.
                  </p>
                </div>
              </div>

              {error && (
                <div className="academy-application-message error">
                  {error}
                </div>
              )}

              {success && (
                <div className="academy-application-message success">
                  <CheckCircle2 size={18} />
                  {success}
                </div>
              )}

              <div className="academy-application-actions">
                <button
                  type="button"
                  className="academy-application-cancel"
                  onClick={closeApplication}
                  disabled={submitting}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="academy-primary-button"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <LoaderCircle size={17} />
                      A submeter...
                    </>
                  ) : (
                    <>
                      Submeter candidatura
                      <ArrowRight size={17} />
                    </>
                  )}
                </button>
              </div>

              <p className="academy-application-footnote">
                A submissão não ativa automaticamente o centro.
                A ALDAIR ONE deverá analisar a candidatura e validar
                o processo de adesão.
              </p>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default AcademyLanding;
