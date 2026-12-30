
import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  LayoutDashboard,
  UserRound,
  GraduationCap,
  Video,
  BriefcaseBusiness,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Bell,
  ChevronRight,
  Settings,
  Crown,
  LockKeyhole,
  Users,
  Building2,
  BookOpen,
  Wallet,
  Clock3
} from "lucide-react";

import { authAPI } from "../services/api";

import AdminPanel from "./AdminPanel";
import Academy from "./Academy";
import CenterManagement from "./CenterManagement";
import CenterPortal from "./CenterPortal";

import "./Dashboard.css";

const SUPER_ADMIN_EMAIL = "aldair347joao@gmail.com";

function Dashboard({
  user,
  onLogout,
  onExit,
  initialSection = "overview"
}) {
  const navigate = useNavigate();
  const location = useLocation();

  const routeMatch = location.pathname.match(
    /^\/app\/([a-z-]+)\/?$/
  );

  const routeSection = routeMatch?.[1] || initialSection;

  const [currentUser, setCurrentUser] = useState(user);
  const [activeSection, setActiveSection] = useState(routeSection);
  const [menuOpen, setMenuOpen] = useState(false);
  const [setupKey, setSetupKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  // Mantém o utilizador sincronizado com a sessão recebida.
  useEffect(() => {
    setCurrentUser(user);
  }, [user]);

  // Sincroniza a secção apresentada com a rota atual.
  useEffect(() => {
    setActiveSection(routeSection);
    setMenuOpen(false);
    setMessage("");
  }, [routeSection]);

  // Confirma a saída quando o utilizador está na visão geral.
  useEffect(() => {
    function handleBrowserBack() {
      if (activeSection !== "overview") return;

      const shouldExit = window.confirm(
        "Pretendes sair da ALDAIR ONE?\n\n" +
        "Seleciona OK para sair ou Cancelar para permanecer na plataforma."
      );

      if (shouldExit) {
        onExit?.();
      } else {
        navigate("/app/overview", { replace: true });
      }
    }

    window.addEventListener("popstate", handleBrowserBack);

    return () => {
      window.removeEventListener("popstate", handleBrowserBack);
    };
  }, [activeSection, navigate, onExit]);

  // Navegação entre secções através das rotas.
  function navigateSection(section) {
    if (section === activeSection) {
      setMenuOpen(false);
      return;
    }

    navigate(`/app/${section}`);
    setMenuOpen(false);
    setMessage("");
  }

  // ==========================================
  // IDENTIFICAÇÃO E PERMISSÕES
  // ==========================================

  // A identificação do Super Administrador depende do papel.
  // O email reservado é utilizado apenas na ativação inicial.
  const isSuperAdmin = currentUser?.role === "super_admin";

  const isPlatformAdmin = currentUser?.role === "admin";

  const isCenterAdmin = currentUser?.role === "center_admin";

  const isCenterInstructor =
    currentUser?.role === "center_instructor";

  const isInstructor = currentUser?.role === "instructor";

  const isStudent = currentUser?.role === "student";

  const isClient = currentUser?.role === "client";

  const canSetupSuperAdmin =
    currentUser?.email?.toLowerCase() === SUPER_ADMIN_EMAIL &&
    currentUser?.role !== "super_admin";

  const canAccessCenterPortal = isCenterAdmin;

  const canAccessCenterManagement = isSuperAdmin;

  const roleLabels = {
    super_admin: "Super Administrador",
    admin: "Administrador",
    instructor: "Formador",
    student: "Aluno",
    client: "Cliente",
    user: "Utilizador",
    center_admin: "Administrador do Centro",
    center_instructor: "Formador do Centro"
  };

  const role = roleLabels[currentUser?.role] || "Utilizador";

  // ==========================================
  // NAVEGAÇÃO PRINCIPAL
  // ==========================================

  const sections = [
    {
      id: "overview",
      label: "Visão geral",
      icon: LayoutDashboard
    },
    {
      id: "profile",
      label: "Meu perfil",
      icon: UserRound
    },
    {
      id: "academy",
      label: "Academia",
      icon: GraduationCap
    },
    {
      id: "classes",
      label: "Aulas online",
      icon: Video
    },
    {
      id: "services",
      label: "Serviços",
      icon: BriefcaseBusiness
    },
    {
      id: "security",
      label: "Segurança",
      icon: ShieldCheck
    },

    ...(canAccessCenterPortal
      ? [
          {
            id: "center-portal",
            label: "Portal do Centro",
            icon: Building2
          }
        ]
      : []),

    ...(canAccessCenterManagement
      ? [
          {
            id: "admin",
            label: "Painel administrativo",
            icon: Users
          },
          {
            id: "centers",
            label: "Gestão de Centros",
            icon: Building2
          }
        ]
      : []),

    ...(canSetupSuperAdmin
      ? [
          {
            id: "superadmin-setup",
            label: "Conta principal",
            icon: Crown
          }
        ]
      : [])
  ];

  // ==========================================
  // ATIVAÇÃO DO SUPER ADMINISTRADOR
  // ==========================================

  async function activateSuperAdmin(event) {
    event.preventDefault();

    if (!setupKey.trim()) {
      setMessage("Introduz a chave privada de ativação.");
      setMessageType("error");
      return;
    }

    setLoading(true);
    setMessage("");
    setMessageType("");

    try {
      const response = await authAPI.activateSuperAdmin(setupKey);

      if (response.user) {
        setCurrentUser(response.user);
      }

      setSetupKey("");

      setMessage(
        "Ativação concluída. A tua conta é agora o Super Administrador do ALDAIR ONE."
      );

      setMessageType("success");

      navigateSection("overview");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // CONTEÚDO DAS SECÇÕES
  // ==========================================

  function renderContent() {
    switch (activeSection) {
      // --------------------------------------
      // PAINEL ADMINISTRATIVO
      // --------------------------------------

      case "admin":
        if (!isSuperAdmin) {
          return (
            <section className="dashboard-panel">
              <ShieldCheck size={34} />

              <h2>Acesso não autorizado</h2>

              <p className="dashboard-muted">
                Não tens permissões para aceder ao painel administrativo.
              </p>
            </section>
          );
        }

        return <AdminPanel />;

      // --------------------------------------
      // PORTAL DO CENTRO DE FORMAÇÃO
      // --------------------------------------

      case "center-portal":
        if (!canAccessCenterPortal) {
          return (
            <section className="dashboard-panel">
              <ShieldCheck size={34} />

              <h2>Acesso não autorizado</h2>

              <p className="dashboard-muted">
                Apenas o administrador do centro associado a esta conta
                pode aceder ao respetivo portal.
              </p>
            </section>
          );
        }

        return <CenterPortal />;

      // --------------------------------------
      // GESTÃO DE CENTROS
      // --------------------------------------

      case "centers":
        if (!canAccessCenterManagement) {
          return (
            <section className="dashboard-panel">
              <ShieldCheck size={34} />

              <h2>Acesso não autorizado</h2>

              <p className="dashboard-muted">
                Apenas o Super Administrador pode gerir os centros
                de formação e validar as respetivas mensalidades.
              </p>
            </section>
          );
        }

        return <CenterManagement />;

      // --------------------------------------
      // ATIVAÇÃO DA CONTA PRINCIPAL
      // --------------------------------------

      case "superadmin-setup":
        if (!canSetupSuperAdmin) {
          return (
            <section className="dashboard-panel">
              <ShieldCheck size={34} />
              <h2>Acesso não autorizado</h2>
            </section>
          );
        }

        return (
          <section className="dashboard-panel">
            <Crown size={34} />

            <h2>Ativação da conta principal</h2>

            <p className="dashboard-muted">
              Esta área permite ativar os privilégios exclusivos
              de Super Administrador através da chave privada
              configurada no servidor.
            </p>

            <div className="dashboard-security">
              <div>
                <ShieldCheck size={23} />

                <span>
                  <strong>Email reservado</strong>
                  <small>{SUPER_ADMIN_EMAIL}</small>
                </span>
              </div>
            </div>

            <form
              className="dashboard-admin-form"
              onSubmit={activateSuperAdmin}
            >
              <label htmlFor="super-admin-key">
                Chave privada de ativação
              </label>

              <input
                id="super-admin-key"
                type="password"
                autoComplete="new-password"
                placeholder="Introduz a tua chave privada"
                value={setupKey}
                onChange={(event) => setSetupKey(event.target.value)}
                required
              />

              <button
                type="submit"
                className="dashboard-admin-button"
                disabled={loading || !setupKey.trim()}
              >
                <LockKeyhole size={18} />

                {loading
                  ? "A ativar..."
                  : "Ativar Super Administrador"}
              </button>
            </form>

            {message && (
              <p
                className={`dashboard-admin-message ${messageType}`}
                role="status"
              >
                {message}
              </p>
            )}

            <p className="dashboard-muted">
              A chave é enviada diretamente ao servidor através
              de uma ligação segura. Não a partilhes com ninguém.
            </p>
          </section>
        );

      // --------------------------------------
      // PERFIL
      // --------------------------------------

      case "profile":
        return (
          <section className="dashboard-panel">
            <h2>Meu perfil</h2>

            <p className="dashboard-muted">
              Consulta os dados associados à tua conta.
            </p>

            <div className="dashboard-profile">
              <div className="dashboard-avatar">
                {currentUser?.name?.charAt(0)?.toUpperCase() || "U"}
              </div>

              <div>
                <h3>{currentUser?.name || "Utilizador"}</h3>
                <p>{currentUser?.email}</p>
                <span>{role}</span>
              </div>
            </div>

            <div className="dashboard-info-grid">
              <div>
                <small>Nome completo</small>
                <strong>
                  {currentUser?.name || "Não disponível"}
                </strong>
              </div>

              <div>
                <small>Email</small>
                <strong>
                  {currentUser?.email || "Não disponível"}
                </strong>
              </div>

              <div>
                <small>Tipo de conta</small>
                <strong>{role}</strong>
              </div>
            </div>
          </section>
        );

      // --------------------------------------
      // ACADEMIA
      // --------------------------------------

      case "academy":
        return (
          <Academy
            key="academy"
            user={currentUser}
            initialTab="courses"
          />
        );

      // --------------------------------------
      // AULAS ONLINE
      // --------------------------------------

      case "classes":
        return (
          <Academy
            key="classes"
            user={currentUser}
            initialTab="sessions"
          />
        );

      // --------------------------------------
      // SERVIÇOS
      // --------------------------------------

      case "services":
        return (
          <section className="dashboard-panel">
            <BriefcaseBusiness size={32} />

            <h2>Serviços tecnológicos</h2>

            <p className="dashboard-muted">
              Acompanha os teus pedidos de desenvolvimento,
              automação e consultoria tecnológica.
            </p>

            <div className="dashboard-empty">
              <BriefcaseBusiness size={28} />

              <strong>Os teus pedidos</strong>

              <span>
                Ainda não existem pedidos para apresentar.
              </span>
            </div>
          </section>
        );

      // --------------------------------------
      // SEGURANÇA
      // --------------------------------------

      case "security":
        return (
          <section className="dashboard-panel">
            <ShieldCheck size={32} />

            <h2>Segurança da conta</h2>

            <p className="dashboard-muted">
              Gere o acesso à tua conta ALDAIR ONE.
            </p>

            <div className="dashboard-security">
              <div>
                <ShieldCheck size={22} />

                <span>
                  <strong>Sessão autenticada</strong>
                  <small>
                    A tua conta tem uma sessão activa.
                  </small>
                </span>
              </div>

              <button
                onClick={onLogout}
                className="dashboard-logout-button"
              >
                <LogOut size={17} />
                Terminar sessão
              </button>
            </div>
          </section>
        );

      // --------------------------------------
      // VISÃO GERAL
      // --------------------------------------

      default:
        return (
          <>
            <div className="dashboard-welcome">
              <div>
                <span className="dashboard-eyebrow">
                  ÁREA PESSOAL · ALDAIR ONE
                </span>

                <h2>
                  Olá, {currentUser?.name?.split(" ")[0] || "bem-vindo"}!
                </h2>

                <p>
                  Bem-vindo ao teu espaço pessoal. Aqui podes acompanhar
                  a tua actividade na plataforma.
                </p>
              </div>

              <div className="dashboard-welcome-icon">
                <LayoutDashboard size={42} />
              </div>
            </div>

            {/* VÍDEO DE INTRODUÇÃO DA ACADEMIA — APENAS ALUNOS */}

            {isStudent && (
              <section className="academy-intro-card">
                <div className="academy-intro-heading">
                  <div>
                    <span className="academy-intro-label">
                      ALDAIR ONE ACADEMY
                    </span>

                    <h2>O teu caminho começa aqui.</h2>

                    <p>
                      Conhece a nossa Academia, descobre as oportunidades
                      de aprendizagem e prepara-te para desenvolver novas
                      competências.
                    </p>
                  </div>

                  <div className="academy-intro-icon">
                    <GraduationCap size={27} />
                  </div>
                </div>

                <div className="academy-intro-video-frame">
                  <video
                    className="academy-intro-video"
                    controls
                    playsInline
                    preload="metadata"
                    aria-label="Vídeo de introdução à ALDAIR ONE Academy"
                  >
                    <source
                      src="/academy-intro.mp4"
                      type="video/mp4"
                    />

                    O teu navegador não suporta a reprodução deste vídeo.
                  </video>
                </div>

                <div className="academy-intro-footer">
                  <span>
                    <Video size={16} />
                    Apresentação da Academia
                  </span>

                  <span>Aprender. Evoluir. Conquistar.</span>
                </div>
              </section>
            )}

            {/* IDENTIFICAÇÃO DO SUPER ADMIN */}

            {isSuperAdmin && (
              <>
                <div className="dashboard-superadmin-banner">
                  <Crown size={22} />

                  <div>
                    <strong>Super Administrador</strong>
                    <span>
                      Conta principal do ALDAIR ONE.
                    </span>
                  </div>
                </div>

                <section className="dashboard-panel">
                  <div className="dashboard-panel-heading">
                    <div>
                      <span className="dashboard-eyebrow">
                        ADMINISTRAÇÃO DA PLATAFORMA
                      </span>

                      <h2>Gestão da rede de centros</h2>

                      <p className="dashboard-muted">
                        Administra os centros de formação parceiros,
                        acompanha as adesões e valida os pagamentos
                        das subscrições da ALDAIR ONE Academy.
                      </p>
                    </div>

                    <Building2 size={30} />
                  </div>

                  <div className="dashboard-shortcuts">
                    <button
                      type="button"
                      onClick={() => navigateSection("centers")}
                    >
                      <span className="dashboard-shortcut-icon">
                        <Building2 size={22} />
                      </span>

                      <span>Gestão de Centros</span>

                      <ChevronRight size={18} />
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateSection("admin")}
                    >
                      <span className="dashboard-shortcut-icon">
                        <Users size={22} />
                      </span>

                      <span>Painel administrativo</span>

                      <ChevronRight size={18} />
                    </button>
                  </div>
                </section>
              </>
            )}

            {/* IDENTIFICAÇÃO DO ADMINISTRADOR DO CENTRO */}

            {isCenterAdmin && (
              <section className="dashboard-panel">
                <div className="dashboard-panel-heading">
                  <div>
                    <span className="dashboard-eyebrow">
                      ALDAIR ONE ACADEMY · CENTROS PARCEIROS
                    </span>

                    <h2>Portal do Centro</h2>

                    <p className="dashboard-muted">
                      Gere a atividade do teu centro de formação,
                      acompanha a subscrição mensal e administra
                      os pagamentos recebidos dos teus alunos.
                    </p>
                  </div>

                  <Building2 size={30} />
                </div>

                <div className="dashboard-shortcuts">
                  <button
                    type="button"
                    onClick={() => navigateSection("center-portal")}
                  >
                    <span className="dashboard-shortcut-icon">
                      <Building2 size={22} />
                    </span>

                    <span>Aceder ao Portal do Centro</span>

                    <ChevronRight size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateSection("academy")}
                  >
                    <span className="dashboard-shortcut-icon">
                      <GraduationCap size={22} />
                    </span>

                    <span>Gerir cursos e turmas</span>

                    <ChevronRight size={18} />
                  </button>
                </div>
              </section>
            )}

            {/* IDENTIFICAÇÃO DO FORMADOR DO CENTRO */}

            {isCenterInstructor && (
              <section className="dashboard-panel">
                <div className="dashboard-panel-heading">
                  <div>
                    <span className="dashboard-eyebrow">
                      EQUIPA DO CENTRO
                    </span>

                    <h2>Área do Formador</h2>

                    <p className="dashboard-muted">
                      Acede às turmas que te foram atribuídas,
                      acompanha os alunos, disponibiliza materiais
                      e participa nas aulas online.
                    </p>
                  </div>

                  <GraduationCap size={30} />
                </div>

                <div className="dashboard-shortcuts">
                  <button
                    type="button"
                    onClick={() => navigateSection("academy")}
                  >
                    <span className="dashboard-shortcut-icon">
                      <BookOpen size={22} />
                    </span>

                    <span>Minhas turmas e alunos</span>

                    <ChevronRight size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateSection("classes")}
                  >
                    <span className="dashboard-shortcut-icon">
                      <Video size={22} />
                    </span>

                    <span>Aulas online</span>

                    <ChevronRight size={18} />
                  </button>
                </div>
              </section>
            )}

            {/* IDENTIFICAÇÃO DO FORMADOR DA PLATAFORMA */}

            {isInstructor && (
              <section className="dashboard-panel">
                <div className="dashboard-panel-heading">
                  <div>
                    <span className="dashboard-eyebrow">
                      ALDAIR ONE ACADEMY
                    </span>

                    <h2>Área do Formador</h2>

                    <p className="dashboard-muted">
                      Gere as tuas atividades letivas, acompanha
                      os alunos e organiza as aulas online.
                    </p>
                  </div>

                  <GraduationCap size={30} />
                </div>

                <div className="dashboard-shortcuts">
                  <button
                    type="button"
                    onClick={() => navigateSection("academy")}
                  >
                    <span className="dashboard-shortcut-icon">
                      <BookOpen size={22} />
                    </span>

                    <span>Academia</span>

                    <ChevronRight size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateSection("classes")}
                  >
                    <span className="dashboard-shortcut-icon">
                      <Video size={22} />
                    </span>

                    <span>Aulas online</span>

                    <ChevronRight size={18} />
                  </button>
                </div>
              </section>
            )}

            {/* ESTATÍSTICAS */}

            <div className="dashboard-stats">
              <article>
                <GraduationCap size={23} />
                <span>Meus cursos</span>
                <strong>0</strong>
              </article>

              <article>
                <Video size={23} />
                <span>Aulas disponíveis</span>
                <strong>0</strong>
              </article>

              <article>
                <BriefcaseBusiness size={23} />
                <span>Pedidos de serviços</span>
                <strong>0</strong>
              </article>
            </div>

            {/* ATALHOS GERAIS */}

            <section className="dashboard-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <h2>Começa por aqui</h2>

                  <p className="dashboard-muted">
                    Explora as funcionalidades da plataforma.
                  </p>
                </div>
              </div>

              <div className="dashboard-shortcuts">
                {sections
                  .filter((section) =>
                    [
                      "profile",
                      "academy",
                      "classes",
                      "services",
                      "center-portal",
                      "centers"
                    ].includes(section.id)
                  )
                  .map((section) => {
                    const Icon = section.icon;

                    return (
                      <button
                        type="button"
                        key={section.id}
                        onClick={() => navigateSection(section.id)}
                      >
                        <span className="dashboard-shortcut-icon">
                          <Icon size={22} />
                        </span>

                        <span>{section.label}</span>

                        <ChevronRight size={18} />
                      </button>
                    );
                  })}
              </div>
            </section>
          </>
        );
    }
  }

  // ==========================================
  // ESTRUTURA PRINCIPAL DO DASHBOARD
  // ==========================================

  return (
    <div className="dashboard-layout">
      {/* MENU LATERAL */}

      <aside
        className={
          menuOpen
            ? "dashboard-sidebar open"
            : "dashboard-sidebar"
        }
      >
        <div className="dashboard-brand">
          <span className="dashboard-brand-mark">A</span>

          <span>
            <strong>ALDAIR ONE</strong>
            <small>PERSONAL SPACE</small>
          </span>

          <button
            className="dashboard-mobile-close"
            onClick={() => setMenuOpen(false)}
            aria-label="Fechar menu"
          >
            <X size={20} />
          </button>
        </div>

        {/* UTILIZADOR */}

        <div className="dashboard-user">
          <div className="dashboard-avatar">
            {currentUser?.name?.charAt(0)?.toUpperCase() || "U"}
          </div>

          <div>
            <strong>
              {currentUser?.name || "Utilizador"}
            </strong>

            <span>{role}</span>
          </div>
        </div>

        <span className="dashboard-menu-label">
          MENU PRINCIPAL
        </span>

        {/* NAVEGAÇÃO */}

        <nav className="dashboard-navigation">
          {sections.map((section) => {
            const Icon = section.icon;

            return (
              <button
                type="button"
                key={section.id}
                className={
                  activeSection === section.id ? "active" : ""
                }
                onClick={() => navigateSection(section.id)}
              >
                <Icon size={19} />

                <span>{section.label}</span>
              </button>
            );
          })}
        </nav>

        {/* RODAPÉ DO MENU */}

        <div className="dashboard-sidebar-bottom">
          <button onClick={onLogout}>
            <LogOut size={19} />
            Terminar sessão
          </button>

          <small>
            ALDAIR ONE © {new Date().getFullYear()}
          </small>
        </div>
      </aside>

      {/* FUNDO DO MENU MOBILE */}

      {menuOpen && (
        <button
          className="dashboard-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-label="Fechar navegação"
        />
      )}

      {/* ÁREA PRINCIPAL */}

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <button
            className="dashboard-menu-toggle"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir navegação"
          >
            <Menu size={22} />
          </button>

          <div className="dashboard-breadcrumb">
            <span>ALDAIR ONE</span>

            <ChevronRight size={15} />

            <strong>
              {sections.find(
                (item) => item.id === activeSection
              )?.label || "Visão geral"}
            </strong>
          </div>

          <div className="dashboard-topbar-actions">
            <button
              className="dashboard-icon-button"
              title="Notificações"
              aria-label="Notificações"
            >
              <Bell size={19} />
            </button>

            <button
              className="dashboard-icon-button"
              onClick={() => navigateSection("security")}
              title="Definições"
              aria-label="Definições"
            >
              <Settings size={19} />
            </button>
          </div>
        </header>

        <div className="dashboard-content">
          {renderContent()}
        </div>
      </main>
    </div>
  );
}

export default Dashboard;
