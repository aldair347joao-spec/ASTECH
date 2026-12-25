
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
      description: "Encontra profissionais e conhece as suas especialidades."
    },
    {
      icon: Video,
      title: "Teleconsultas",
      description: "Acede a modalidades de atendimento à distância."
    },
    {
      icon: FlaskConical,
      title: "Serviços laboratoriais",
      description: "Solicita análises e acompanha os teus resultados."
    },
    {
      icon: CalendarDays,
      title: "Gestão de consultas",
      description: "Organiza e acompanha os teus atendimentos."
    }
  ];

  return (
    <main className="tele-welcome">

      {/* FOTOGRAFIA COMO FUNDO GLOBAL */}
      <div className="tele-welcome-background" aria-hidden="true">
        <img
          src="/tele-saude-profissional.jpg"
          alt=""
          fetchPriority="high"
        />
      </div>

      <div className="tele-welcome-overlay" aria-hidden="true" />

      {/* CONTEÚDO DA PÁGINA */}
      <div className="tele-welcome-inner">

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
            <Activity size={19} />
            <span>TELE SAÚDE</span>
          </div>

        </header>

        <section className="tele-welcome-hero">

          <div className="tele-welcome-content">

            <div className="tele-welcome-eyebrow">
              <span className="tele-welcome-dot" />
              INOVAÇÃO E CUIDADO EM SAÚDE
            </div>

            <h1>
              A saúde mais perto de ti.
              <span> Onde quer que estejas.</span>
            </h1>

            <p className="tele-welcome-description">
              Descobre uma nova forma de cuidar da tua saúde.
              Encontra profissionais de saúde, agenda consultas,
              solicita análises laboratoriais e acompanha os teus
              atendimentos numa única plataforma.
            </p>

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
                Saúde digital
              </span>
            </div>

            <div className="tele-welcome-actions">

              <button
                type="button"
                className="tele-welcome-primary"
                onClick={onStart}
              >
                Explorar a Tele Saúde
                <ArrowRight size={19} />
              </button>

              <button
                type="button"
                className="tele-welcome-secondary"
                onClick={onStart}
              >
                Conhecer os serviços
                <ArrowUpRight size={17} />
              </button>

            </div>

            <div className="tele-welcome-trust">
              <ShieldCheck size={18} />
              <span>
                Tecnologia ao serviço da saúde.
              </span>
            </div>

          </div>

        </section>

        <section className="tele-welcome-services">

          <div className="tele-services-heading">
            <div>
              <span>O NOSSO ECOSSISTEMA DE SAÚDE</span>
              <h2>Uma plataforma. Várias soluções.</h2>
              <p>
                Tudo o que precisas para acompanhar os teus
                cuidados de saúde de forma mais simples.
              </p>
            </div>

            <Activity size={32} />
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
                    <Icon size={23} />
                  </div>

                  <span>0{index + 1}</span>

                  <h3>{feature.title}</h3>

                  <p>{feature.description}</p>
                </article>
              );
            })}

          </div>

        </section>

        <footer className="tele-welcome-footer">
          <span>ALDAIR ONE · TELE SAÚDE</span>
          <span>Tecnologia, proximidade e inovação.</span>
        </footer>

      </div>

    </main>
  );
}

export default HealthWelcome;
