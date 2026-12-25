
import React from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  FlaskConical,
  ShieldCheck,
  Stethoscope,
  Video
} from "lucide-react";

import "./HealthWelcome.css";

function HealthWelcome({ onStart }) {
  const features = [
    {
      icon: Stethoscope,
      title: "Profissionais de saúde",
      description: "Encontre profissionais e conheça as suas especialidades."
    },
    {
      icon: Video,
      title: "Teleconsultas",
      description: "Aceda a modalidades de atendimento à distância."
    },
    {
      icon: FlaskConical,
      title: "Serviços laboratoriais",
      description: "Solicite análises e acompanhe os seus resultados."
    },
    {
      icon: CalendarDays,
      title: "Gestão de consultas",
      description: "Organize e acompanhe os seus atendimentos."
    }
  ];

  return (
    <main className="tele-welcome">
      <div className="tele-welcome-inner">

        {/* CABEÇALHO */}
        <header className="tele-welcome-header">
          <div className="tele-welcome-brand">
            <img
              src="/aldair-one-favicon.png"
              alt="ALDAIR ONE"
            />

            <div>
              <strong>ALDAIR ONE</strong>
              <span>SAÚDE DIGITAL</span>
            </div>
          </div>

          <div className="tele-welcome-header-label">
            <Activity size={18} aria-hidden="true" />
            <span>TELE SAÚDE</span>
          </div>
        </header>

        {/* APRESENTAÇÃO */}
        <section className="tele-welcome-hero">

          <div className="tele-welcome-content">

            <div className="tele-welcome-eyebrow">
              <span className="tele-welcome-dot" />
              CUIDADOS DE SAÚDE, MAIS PERTO
            </div>

            <h1>
              A sua saúde merece atenção.
              <span> Onde quer que esteja.</span>
            </h1>

            <p className="tele-welcome-description">
              Uma experiência de saúde mais próxima e acessível.
              Encontre profissionais de saúde, consulte serviços
              laboratoriais, marque consultas e acompanhe os seus
              cuidados através da ALDAIR ONE.
            </p>

            {/* BENEFÍCIOS */}
            <div className="tele-welcome-benefits">
              <span>
                <CheckCircle2 size={17} />
                Acesso simplificado
              </span>

              <span>
                <CheckCircle2 size={17} />
                Serviços integrados
              </span>

              <span>
                <CheckCircle2 size={17} />
                Acompanhamento digital
              </span>
            </div>

            {/* BOTÕES */}
            <div className="tele-welcome-actions">

              <button
                type="button"
                className="tele-welcome-primary"
                onClick={onStart}
              >
                Aceder aos serviços
                <ArrowRight size={19} />
              </button>

              <button
                type="button"
                className="tele-welcome-secondary"
                onClick={onStart}
              >
                Encontrar um profissional
                <ArrowUpRight size={17} />
              </button>

            </div>

            {/* CONFIANÇA */}
            <div className="tele-welcome-trust">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                Tecnologia ao serviço de um cuidado mais próximo.
              </span>
            </div>

          </div>

          {/* IMAGEM DO PROFISSIONAL */}
          <div className="tele-welcome-visual">

            <img
              src="/tele-saude-profissional.jpg"
              alt="Profissional de saúde"
              fetchPriority="high"
            />

            <div className="tele-welcome-visual-caption">

              <span className="tele-welcome-caption-icon">
                <Activity size={19} />
              </span>

              <span>
                <strong>Saúde digital integrada</strong>
                <small>
                  Uma forma simples de estar mais perto dos cuidados.
                </small>
              </span>

            </div>

          </div>

        </section>

        {/* SERVIÇOS */}
        <section className="tele-welcome-services">

          <div className="tele-services-heading">

            <div>
              <span>OS NOSSOS SERVIÇOS</span>

              <h2>
                Cuidados de saúde num só lugar.
              </h2>

              <p>
                Explore as soluções disponíveis para gerir e acompanhar
                melhor a sua saúde.
              </p>
            </div>

            <Activity size={30} aria-hidden="true" />

          </div>

          <div className="tele-services-grid">

            {features.map((feature, index) => {
              const Icon = feature.icon;

              return (
                <article
                  className="tele-service-card"
                  key={feature.title}
                >

                  <div className="tele-service-icon">
                    <Icon size={22} aria-hidden="true" />
                  </div>

                  <span className="tele-service-number">
                    0{index + 1}
                  </span>

                  <h3>{feature.title}</h3>

                  <p>{feature.description}</p>

                </article>
              );
            })}

          </div>

        </section>

        {/* RODAPÉ */}
        <footer className="tele-welcome-footer">
          <span>ALDAIR ONE · TELE SAÚDE</span>
          <span>Tecnologia, proximidade e inovação.</span>
        </footer>

      </div>
    </main>
  );
}

export default HealthWelcome;
