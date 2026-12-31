
import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Menu,
  X,
  Code2,
  GraduationCap,
  BriefcaseBusiness,
  Workflow,
  BrainCircuit,
  Video,
  Mail,
  Github,
  Linkedin,
  Globe,
  Layers3,
  ShieldCheck,
  ChevronRight,
  LogIn,
  UserRound,
  ExternalLink,
  Stethoscope
} from "lucide-react";

import ServiceRequestModal from "./components/ServiceRequestModal";
import AuthModal from "./components/AuthModal";
import Dashboard from "./components/Dashboard";
import AcademyLanding from "./components/AcademyLanding";

import {
  authAPI,
  centersAPI,
  getToken
} from "./services/api";

// ==========================================
// SERVIÇOS DA ALDAIR ONE
// ==========================================

const services = [
  {
    icon: Code2,
    number: "01",
    title: "Desenvolvimento de Sistemas",
    description:
      "Criação de aplicações web, plataformas digitais e sistemas personalizados para responder às necessidades das empresas."
  },
  {
    icon: Workflow,
    number: "02",
    title: "Automação Inteligente",
    description:
      "Automatização de processos, tarefas operacionais, navegação web e integração entre plataformas."
  },
  {
    icon: BriefcaseBusiness,
    number: "03",
    title: "Gestão Empresarial",
    description:
      "Implementação, configuração e personalização de soluções empresariais, incluindo Odoo e CRM."
  },
  {
    icon: BrainCircuit,
    number: "04",
    title: "Inteligência Artificial",
    description:
      "Integração de IA em processos empresariais, análise de dados e desenvolvimento de soluções inteligentes."
  }
];

// ==========================================
// PROJETOS E SOLUÇÕES
// ==========================================

const projects = [
  {
    name: "TRAVEL AUTOMATION",
    category: "AUTOMAÇÃO · TECNOLOGIA",
    description:
      "Sistema de automação de processos de navegação e acompanhamento de fluxos de agendamento.",
    status: "Projeto em evolução",
    icon: Globe,
    number: "01"
  },
  {
    name: "SMARTBIZ",
    category: "GESTÃO · INTELIGÊNCIA",
    description:
      "Plataforma inteligente para apoiar operações, relacionamento com clientes e decisões empresariais.",
    status: "Em desenvolvimento",
    icon: Layers3,
    number: "02"
  }
];

// ==========================================
// TECNOLOGIAS
// ==========================================

const technologies = [
  "JavaScript",
  "React",
  "Node.js",
  "Python",
  "HTML & CSS",
  "MongoDB",
  "Odoo",
  "Playwright",
  "Puppeteer",
  "APIs",
  "Inteligência Artificial"
];

function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [selectedService, setSelectedService] = useState("");
  const [academyAccessRequested, setAcademyAccessRequested] = useState(false);

  // MULTI-CENTRO — CANDIDATURA PENDENTE DE AUTENTICAÇÃO
  const [pendingCenterApplication, setPendingCenterApplication] = useState(null);

  const isAcademyPage = location.pathname === "/academy";

  const dashboardMatch = location.pathname.match(
    /^\/app\/([a-z-]+)\/?$/
  );

  const routeSection = dashboardMatch?.[1] || "overview";
  const isDashboardPage = Boolean(dashboardMatch);

  // ==========================================
  // RECUPERAÇÃO DA SESSÃO EXISTENTE
  // ==========================================

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      if (!getToken()) {
        if (active) {
          setCheckingSession(false);
        }
        return;
      }

      try {
        const response = await authAPI.me();

        if (active && response.success && response.user) {
          setUser(response.user);

          if (!isDashboardPage) {
            navigate("/app/overview", { replace: true });
          }
        }
      } catch (error) {
        try {
          await authAPI.logout();
        } catch (logoutError) {
          console.warn(
            "A sessão já não está válida:",
            logoutError.message
          );
        }
      } finally {
        if (active) {
          setCheckingSession(false);
        }
      }
    }

    restoreSession();

    return () => {
      active = false;
    };
  }, []);

  // ==========================================
  // PROTEÇÃO DAS ROTAS DA ÁREA PESSOAL
  // ==========================================

  useEffect(() => {
    if (!checkingSession && user && isAcademyPage) {
      navigate("/app/academy", { replace: true });
    }

    if (!checkingSession && !user && isDashboardPage) {
      navigate("/", { replace: true });
    }
  }, [
    checkingSession,
    user,
    isAcademyPage,
    isDashboardPage,
    navigate
  ]);

  const closeMenu = () => setMenuOpen(false);

  const navItems = [
    ["Início", "#inicio"],
    ["Ecossistema", "#ecossistema"],
    ["Sobre", "#sobre"],
    ["Serviços", "#servicos"],
    ["Projetos", "#projetos"],
    ["Academia", "#academia"],
    ["Contacto", "#contacto"]
  ];

  // ==========================================
  // NAVEGAÇÃO DA ACADEMIA
  // ==========================================

  function openAcademyLanding() {
    setAuthOpen(false);
    setMenuOpen(false);
    navigate("/academy");
  }

  function closeAcademyLanding() {
    setAuthOpen(false);
    setPendingCenterApplication(null);
    navigate("/", { replace: true });
  }

  // ==========================================
  // AUTENTICAÇÃO
  // ==========================================

  async function handleAuthenticated(authenticatedUser) {
    setUser(authenticatedUser);
    setAuthOpen(false);

    // Se existe uma candidatura pendente,
    // submeter depois da autenticação.
    if (pendingCenterApplication) {
      const applicationData = pendingCenterApplication;

      try {
        const response = await centersAPI.apply(applicationData);

        setPendingCenterApplication(null);
        setAcademyAccessRequested(false);

        // O backend altera o perfil do candidato para center_admin.
        // Consultamos novamente a sessão para obter o perfil atualizado.
        let updatedUser = authenticatedUser;

        try {
          const refreshedSession = await authAPI.me();

          if (refreshedSession?.success && refreshedSession.user) {
            updatedUser = refreshedSession.user;
          }
        } catch (refreshError) {
          console.warn(
            "Não foi possível atualizar imediatamente os dados da conta:",
            refreshError.message
          );
        }

        setUser(updatedUser);

        navigate("/app/academy", { replace: true });

        window.alert(
          response.message ||
          "Candidatura submetida com sucesso. Aguarda a validação da ALDAIR ONE."
        );

        return;
      } catch (error) {
        setPendingCenterApplication(null);
        setAcademyAccessRequested(false);

        navigate("/app/academy", { replace: true });

        window.alert(
          error.message ||
          "Não foi possível submeter a candidatura. Tenta novamente."
        );

        return;
      }
    }

    const nextSection = academyAccessRequested
      ? "academy"
      : "overview";

    setAcademyAccessRequested(false);

    navigate(`/app/${nextSection}`, { replace: true });
  }

  // ==========================================
  // TERMINAR SESSÃO
  // ==========================================

  async function handleLogout() {
    try {
      await authAPI.logout();
    } catch (error) {
      console.error("Erro ao terminar sessão:", error);
    } finally {
      setUser(null);
      setAuthOpen(false);
      setMenuOpen(false);
      setAcademyAccessRequested(false);
      setPendingCenterApplication(null);

      navigate("/", { replace: true });
    }
  }

  function handleDashboardExit() {
    setMenuOpen(false);
    setAuthOpen(false);
    navigate("/", { replace: true });
  }

  // ==========================================
  // CARREGAMENTO
  // ==========================================

  if (checkingSession) {
    return (
      <div className="app">
        <div
          style={{
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            color: "#ffffff",
            background: "#080d19",
            fontSize: "16px"
          }}
        >
          A carregar ALDAIR ONE...
        </div>
      </div>
    );
  }

  // ==========================================
  // PÁGINA PÚBLICA DA ACADEMIA
  // ==========================================

  if (isAcademyPage && !user) {
    return (
      <>
        <AcademyLanding
          onBack={closeAcademyLanding}
          onAccess={() => {
            setAcademyAccessRequested(true);
            setAuthOpen(true);
          }}
          onApply={async (applicationData) => {
            // Guardar os dados antes de abrir a autenticação.
            setPendingCenterApplication(applicationData);
            setAcademyAccessRequested(true);
            setAuthOpen(true);

            // A candidatura será submetida depois do login/registo.
            throw new Error(
              "Para concluir a candidatura, entra ou cria primeiro a tua conta ALDAIR ONE. Os dados preenchidos ficam guardados enquanto realizas a autenticação."
            );
          }}
        />

        {authOpen && (
          <AuthModal
            onClose={() => {
              setAuthOpen(false);
              setAcademyAccessRequested(false);
              setPendingCenterApplication(null);
            }}
            onAuthenticated={handleAuthenticated}
          />
        )}
      </>
    );
  }

  // ==========================================
  // ÁREA PESSOAL
  // ==========================================

  if (isDashboardPage && user) {
    return (
      <Dashboard
        user={user}
        onLogout={handleLogout}
        onExit={handleDashboardExit}
        initialSection={routeSection}
      />
    );
  }

  return (
    <div className="app">
      {/* CABEÇALHO */}

      <header className="header">
        <a
          href="#inicio"
          className="brand"
          onClick={closeMenu}
          aria-label="ALDAIR ONE - Início"
        >
          <img
            src="/aldair-one-favicon.png"
            alt="Logótipo ALDAIR ONE"
            className="brand-mark"
          />

          <span>
            <strong>ALDAIR ONE</strong>
            <small>TECHNOLOGY ECOSYSTEM</small>
          </span>
        </a>

        <nav className={menuOpen ? "nav nav-open" : "nav"}>
          {navItems.map(([label, link]) => (
            <a
              key={link}
              href={link}
              onClick={(event) => {
                closeMenu();

                if (label === "Academia") {
                  event.preventDefault();

                  if (user) {
                    navigate("/app/academy");
                  } else {
                    setAcademyAccessRequested(false);
                    openAcademyLanding();
                  }
                }
              }}
            >
              {label}
            </a>
          ))}

          <a
            href="#contacto"
            className="nav-cta"
            onClick={closeMenu}
          >
            Vamos conversar
            <ArrowUpRight size={15} />
          </a>

          <button
            type="button"
            className="nav-cta nav-account"
            onClick={() => {
              closeMenu();

              if (user) {
                navigate("/app/overview");
              } else {
                setAcademyAccessRequested(false);
                setAuthOpen(true);
              }
            }}
          >
            {user ? (
              <>
                <UserRound size={16} />
                Minha conta
              </>
            ) : (
              <>
                <LogIn size={16} />
                Entrar / Criar conta
              </>
            )}
          </button>
        </nav>

        <a
          href="#sobre"
          className="header-profile"
          onClick={closeMenu}
          aria-label="Ver perfil de Aldair João Francisco"
          title="Aldair João Francisco"
        >
          <img
            src="/aldair-profile.jpg"
            alt="Aldair João Francisco"
          />
        </a>

        <button
          className="mobile-menu"
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X /> : <Menu />}
        </button>
      </header>

      <main>
        {/* APRESENTAÇÃO PRINCIPAL */}

        <section className="hero section" id="inicio">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="status-dot" />
              TECNOLOGIA APLICADA A DESAFIOS REAIS
            </div>

            <span className="hero-intro">
              UM ECOSSISTEMA DE SOLUÇÕES DIGITAIS
            </span>

            <h1>
              Tecnologia que
              <br />
              aproxima ideias
              <br />
              de <span>resultados.</span>
            </h1>

            <p className="hero-description">
              A ALDAIR ONE reúne tecnologia, formação e soluções digitais
              para ajudar pessoas e organizações a trabalhar melhor,
              simplificar processos e criar novas oportunidades.
            </p>

            <div className="hero-specialties">
              <span>Software e plataformas</span>
              <span>Automação de processos</span>
              <span>Serviços digitais</span>
            </div>

            <div className="hero-actions">
              <a
                href="#ecossistema"
                className="button button-primary"
              >
                Conhecer soluções
                <ArrowRight size={18} />
              </a>

              <a
                href="#contacto"
                className="button button-outline"
              >
                Entrar em contacto
                <ArrowUpRight size={17} />
              </a>
            </div>

            <div className="hero-meta">
              <span>
                <ShieldCheck size={16} />
                Soluções pensadas para pessoas e empresas
              </span>

              <span>
                <Globe size={16} />
                Desenvolvido em Angola
              </span>
            </div>
          </div>

          {/* VÍDEO DE APRESENTAÇÃO ALDAIR ONE */}

          <div className="hero-visual">
            <div className="hero-video-frame">
              <video
                className="hero-presentation-video"
                controls
                playsInline
                preload="metadata"
                aria-label="Vídeo de apresentação da plataforma ALDAIR ONE"
              >
                <source
                  src="/aldair-one-presentation.mp4"
                  type="video/mp4"
                />

                O teu navegador não suporta a reprodução deste vídeo.
              </video>
            </div>
          </div>
        </section>

        {/* INDICADORES */}

        <section className="metrics">
          <div>
            <strong>01</strong>
            <span>Ecossistema digital</span>
          </div>

          <div>
            <strong>04</strong>
            <span>Áreas de atuação</span>
          </div>

          <div>
            <strong>∞</strong>
            <span>Possibilidades de inovação</span>
          </div>
        </section>

        {/* ECOSSISTEMA ALDAIR ONE */}

        <section
          className="section ecosystem"
          id="ecossistema"
        >
          <div className="section-heading">
            <span className="section-label">
              01 — ECOSSISTEMA
            </span>

            <h2>Soluções para diferentes necessidades.</h2>

            <p className="muted">
              Tecnologia desenvolvida para aproximar pessoas,
              empresas e oportunidades.
            </p>
          </div>

          <div className="ecosystem-grid">
            <article className="ecosystem-card">
              <div className="ecosystem-card-icon">
                <Stethoscope size={25} />
              </div>

              <span className="ecosystem-kicker">
                SAÚDE DIGITAL
              </span>

              <h3>Tele Saúde</h3>

              <p>
                Uma solução digital que aproxima pacientes e profissionais
                de saúde, facilitando marcações e o acompanhamento dos cuidados.
              </p>

              <a href="#contacto">
                Saber mais <ArrowUpRight size={17} />
              </a>
            </article>

            <article className="ecosystem-card">
              <div className="ecosystem-card-icon">
                <GraduationCap size={25} />
              </div>

              <span className="ecosystem-kicker">
                FORMAÇÃO ONLINE
              </span>

              <h3>ALDAIR ONE Academy</h3>

              <p>
                Formação prática e online para desenvolver competências
                tecnológicas aplicáveis ao trabalho e aos negócios.
              </p>

              <a href="#academia">
                Conhecer a Academia <ArrowUpRight size={17} />
              </a>
            </article>
          </div>
        </section>

        {/* SOBRE */}

        <section className="section about" id="sobre">
          <div className="section-heading">
            <span className="section-label">
              02 — SOBRE A ALDAIR ONE
            </span>

            <h2>Tecnologia com propósito.</h2>

            <p className="muted">
              Conhecimento técnico aplicado à resolução de problemas reais.
            </p>
          </div>

          <div className="about-grid">
            <div>
              <p className="about-lead">
                Acreditamos que a tecnologia deve resolver problemas reais,
                simplificar processos e criar novas oportunidades.
              </p>

              <p className="muted">
                A ALDAIR ONE desenvolve soluções que cruzam software,
                automação, plataformas de gestão empresarial, integração
                de APIs e inteligência artificial. O nosso objetivo é
                construir ferramentas úteis, eficientes e adaptadas às
                necessidades concretas das pessoas e dos negócios.
              </p>

              <a href="#contacto" className="text-link">
                Falar com a nossa equipa
                <ArrowUpRight size={17} />
              </a>
            </div>

            <div className="profile-card">
              <div className="profile-symbol">ONE</div>

              <span className="profile-card-label">
                ECOSSISTEMA TECNOLÓGICO
              </span>

              <h3>ALDAIR ONE</h3>

              <p>
                Tecnologia, formação e soluções digitais
              </p>

              <div className="profile-line" />

              <span className="profile-card-description">
                Desenvolvimento de software · Automação ·
                Sistemas empresariais · Integrações tecnológicas
              </span>
            </div>
          </div>

          <div className="tech-area">
            <div className="tech-heading">
              <span className="section-label">
                TECNOLOGIAS
              </span>

              <h3>Ferramentas e tecnologias</h3>
            </div>

            <div className="tech-list">
              {technologies.map((tech) => (
                <span key={tech}>{tech}</span>
              ))}
            </div>
          </div>
        </section>

        {/* SERVIÇOS */}

        <section className="section services" id="servicos">
          <div className="section-heading">
            <span className="section-label">
              03 — SERVIÇOS
            </span>

            <h2>Soluções para avançar.</h2>

            <p className="muted">
              Tecnologia aplicada às necessidades de pessoas, projetos
              e empresas.
            </p>
          </div>

          <div className="service-grid">
            {services.map((service) => {
              const Icon = service.icon;

              return (
                <article
                  className="service-card"
                  key={service.title}
                >
                  <div className="service-top">
                    <span>{service.number}</span>
                    <Icon size={25} />
                  </div>

                  <h3>{service.title}</h3>

                  <p>{service.description}</p>

                  <button
                    type="button"
                    className="service-request-link"
                    onClick={() => {
                      setSelectedService(service.title);
                      setServiceModalOpen(true);
                    }}
                    aria-label={`Solicitar ${service.title}`}
                  >
                    Solicitar serviço
                    <ArrowUpRight size={18} />
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {/* PROJETOS */}

        <section
          className="section projects"
          id="projetos"
        >
          <div className="section-heading">
            <span className="section-label">
              04 — PORTFÓLIO
            </span>

            <h2>Projetos e soluções.</h2>

            <p className="muted">
              Projetos que representam a aplicação prática da tecnologia
              em diferentes áreas.
            </p>
          </div>

          <div className="project-grid">
            {projects.map((project) => {
              const Icon = project.icon;

              return (
                <article
                  className="project-card"
                  key={project.name}
                >
                  <div className="project-card-top">
                    <div className="project-icon">
                      <Icon size={27} />
                    </div>

                    <span className="project-number">
                      {project.number}
                    </span>
                  </div>

                  <span className="project-category">
                    {project.category}
                  </span>

                  <h3>{project.name}</h3>

                  <p>{project.description}</p>

                  <div className="project-footer">
                    <span>{project.status}</span>
                    <ArrowUpRight size={18} />
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* ACADEMIA */}

        <section className="academy" id="academia">
          <div className="academy-icon">
            <GraduationCap size={35} />
          </div>

          <div className="academy-content">
            <span className="section-label">
              05 — EDUCAÇÃO
            </span>

            <h2>ALDAIR ONE Academy</h2>

            <p>
              Um espaço de aprendizagem prática, onde o conhecimento
              tecnológico se transforma em competências e soluções para
              o mercado de trabalho.
            </p>

            <div className="academy-features">
              <span>
                <Code2 size={16} />
                Formação prática
              </span>

              <span>
                <Video size={16} />
                Aulas online
              </span>

              <span>
                <GraduationCap size={16} />
                Certificados
              </span>
            </div>

            <button
              type="button"
              className="button button-primary"
              onClick={openAcademyLanding}
            >
              Conhecer a Academia
              <ArrowRight size={18} />
            </button>
          </div>

          <div className="academy-decoration">
            ONE
          </div>
        </section>

        {/* CONTACTO */}

        <section
          className="section contact"
          id="contacto"
        >
          <div className="section-heading">
            <span className="section-label">
              06 — CONTACTO
            </span>

            <h2>Vamos criar algo relevante?</h2>

            <p className="muted">
              Tens um desafio, uma ideia ou um projeto?
              Estamos disponíveis para conversar.
            </p>
          </div>

          <div className="contact-grid">
            <a
              href="mailto:contactoaldairone@gmail.com"
              className="contact-item"
            >
              <Mail size={22} />

              <span>
                <small>EMAIL</small>
                <strong>Enviar uma mensagem</strong>
              </span>

              <ArrowUpRight />
            </a>

            <a
              href="https://github.com/aldair347joao-spec"
              target="_blank"
              rel="noreferrer"
              className="contact-item"
            >
              <Github size={22} />

              <span>
                <small>GITHUB</small>
                <strong>Explorar repositórios</strong>
              </span>

              <ExternalLink />
            </a>

            <a
              href="https://www.linkedin.com/in/aldair-joao-francisco-b06402445"
              target="_blank"
              rel="noreferrer"
              className="contact-item"
            >
              <Linkedin size={22} />

              <span>
                <small>LINKEDIN</small>
                <strong>Perfil profissional</strong>
              </span>

              <ExternalLink />
            </a>
          </div>
        </section>
      </main>

      {/* RODAPÉ */}

      <footer className="footer">
        <a href="#inicio" className="brand footer-brand">
          <img
            src="/aldair-one-favicon.png"
            alt="Logótipo ALDAIR ONE"
            className="brand-mark"
          />

          <span>
            <strong>ALDAIR ONE</strong>
            <small>ONE PLATFORM. MULTIPLE SOLUTIONS.</small>
          </span>
        </a>

        <p>
          © {new Date().getFullYear()} ALDAIR ONE.
          Todos os direitos reservados.
        </p>

        <a href="#inicio" className="back-top">
          Voltar ao topo
          <ChevronRight size={16} />
        </a>
      </footer>

      {/* PEDIDOS DE SERVIÇO */}

      {serviceModalOpen && (
        <ServiceRequestModal
          service={selectedService}
          onClose={() => setServiceModalOpen(false)}
        />
      )}

      {/* AUTENTICAÇÃO */}

      {authOpen && (
        <AuthModal
          onClose={() => {
            setAuthOpen(false);
            setAcademyAccessRequested(false);
            setPendingCenterApplication(null);
          }}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </div>
  );
}

export default App;
