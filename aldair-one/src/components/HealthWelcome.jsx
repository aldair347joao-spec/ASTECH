
import React from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  ShieldCheck,
  Stethoscope,
  Video
} from "lucide-react";

import "./HealthWelcome.css";

const services = [
  {
    icon: Stethoscope,
    number: "01",
    title: "Profissionais de saúde",
    description:
      "Encontra médicos e outros profissionais, consulta as suas especialidades e escolhe quem pode acompanhar a tua saúde."
  },
  {
    icon: Video,
    number: "02",
    title: "Consultas online",
    description:
      "Realiza consultas à distância e comunica com profissionais de saúde através da plataforma."
  },
  {
    icon: FlaskConical,
    number: "03",
    title: "Análises laboratoriais",
    description:
      "Solicita exames, acompanha a recolha de amostras e consulta os resultados quando estiverem disponíveis."
  },
  {
    icon: CalendarDays,
    number: "04",
    title: "Acompanhamento",
    description:
      "Gere as tuas consultas, acompanha os pedidos e mantém os teus atendimentos organizados."
  }
];

function HealthWelcome({ onStart }) {
  return (
    <main className="tele-welcome">

      {/* CABEÇALHO INSTITUCIONAL */}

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
          <span className="tele-header-indicator" />
          <Activity size={17} />
          <span>TELE SAÚDE</span>
        </div>
      </header>

      {/* CONTEÚDO PRINCIPAL */}

      <div className="tele-welcome-container">

        <section className="tele-welcome-hero">

          <div className="tele-welcome-hero-content">

            <div className="tele-welcome-eyebrow">
              <HeartPulse size={17} />
              CUIDADOS DE SAÚDE NUM SÓ LUGAR
            </div>

            <h1>
              Cuida da tua saúde.
              <span> Estamos mais perto de ti.</span>
            </h1>

            <p className="tele-welcome-description">
              A ALDAIR ONE aproxima-te dos cuidados de saúde.
              Encontra profissionais, marca consultas, solicita
              análises laboratoriais e acompanha os teus
              atendimentos numa única plataforma digital.
            </p>

            <div className="tele-welcome-actions">

              <button
                type="button"
                className="tele-welcome-primary"
                onClick={onStart}
              >
                Aceder à Tele Saúde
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

            <div className="tele-welcome-assurance">
              <ShieldCheck size={19} />

              <span>
                Uma experiência digital pensada para facilitar
                o acesso aos cuidados de saúde.
              </span>
            </div>

          </div>

          {/* PAINEL INFORMATIVO */}

          <aside className="tele-welcome-highlight">

            <div className="tele-highlight-icon">
              <HeartPulse size={28} />
            </div>

            <span className="tele-highlight-label">
              SAÚDE DIGITAL
            </span>

            <h2>
              O cuidado começa com o acesso.
            </h2>

            <p>
              Descobre serviços de saúde integrados,
              com informação organizada e acompanhamento
              através da plataforma.
            </p>

            <div className="tele-highlight-divider" />

            <div className="tele-highlight-points">
              <div>
                <CheckCircle2 size={17} />
                <span>Encontra profissionais</span>
              </div>

              <div>
                <CheckCircle2 size={17} />
                <span>Marca os teus atendimentos</span>
              </div>

              <div>
                <CheckCircle2 size={17} />
                <span>Acompanha os teus pedidos</span>
              </div>
            </div>

          </aside>

        </section>

        {/* SERVIÇOS */}

        <section className="tele-welcome-services">

          <div className="tele-services-heading">

            <div>
              <span className="tele-section-eyebrow">
                SERVIÇOS DA PLATAFORMA
              </span>

              <h2>
                Cuidados de saúde mais acessíveis.
              </h2>

              <p>
                Conhece as soluções disponíveis na ALDAIR ONE
                Tele Saúde.
              </p>
            </div>

            <div className="tele-services-heading-icon">
              <Activity size={25} />
            </div>

          </div>

          <div className="tele-services-grid">

            {services.map(service => {
              const Icon = service.icon;

              return (
                <article
                  className="tele-service-card"
                  key={service.number}
                >
                  <div className="tele-service-card-top">
                    <div className="tele-service-icon">
                      <Icon size={23} />
                    </div>

                    <span>{service.number}</span>
                  </div>

                  <h3>{service.title}</h3>

                  <p>{service.description}</p>

                </article>
              );
            })}

          </div>

        </section>

        {/* CHAMADA FINAL */}

        <section className="tele-welcome-cta">

          <div className="tele-cta-icon">
            <ClipboardList size={25} />
          </div>

          <div className="tele-cta-content">
            <span>COMEÇA AGORA</span>

            <h2>
              Dá o próximo passo no cuidado da tua saúde.
            </h2>

            <p>
              Acede à plataforma e descobre os serviços
              disponíveis.
            </p>
          </div>

          <button
            type="button"
            onClick={onStart}
          >
            Entrar na plataforma
            <ArrowRight size={18} />
          </button>

        </section>

      </div>

      {/* RODAPÉ */}

      <footer className="tele-welcome-footer">
        <div className="tele-footer-brand">
          <strong>ALDAIR ONE</strong>
          <span>TELE SAÚDE</span>
        </div>

        <p>
          Tecnologia, proximidade e inovação ao serviço da saúde.
        </p>

        <span className="tele-footer-copy">
          © {new Date().getFullYear()} ALDAIR ONE
        </span>
      </footer>

    </main>
  );
}

export default HealthWelcome;
