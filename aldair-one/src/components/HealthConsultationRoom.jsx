
import { useCallback, useEffect, useRef, useState } from "react";

import {
  LiveKitRoom,
  VideoConference
} from "@livekit/components-react";

import "@livekit/components-styles";

import {
  healthConsultationRoomsAPI
} from "../services/api";

import {
  Video,
  Clock,
  ShieldCheck,
  Maximize,
  Minimize,
  PhoneOff,
  Stethoscope,
  RefreshCw,
  UserRound,
  HeartPulse,
  CalendarDays
} from "lucide-react";

import "./HealthConsultationRoom.css";

function HealthConsultationRoom({
  appointment,
  isProfessional = false,
  onClose,
  onEnded
}) {
  const appointmentId = appointment?._id || appointment?.id;

  const [connection, setConnection] = useState(null);
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef(null);
  const pollingRef = useRef(false);
  const activeRef = useRef(true);

  const professionalName =
    appointment?.professional?.name ||
    appointment?.professional?.user?.name ||
    "Profissional de saúde";

  const patientName =
    appointment?.patient?.name ||
    "Paciente";

  const consultationTitle =
    appointment?.specialty?.name ||
    appointment?.title ||
    "Consulta de saúde";

  const appointmentDate = appointment?.date
    ? new Date(appointment.date).toLocaleDateString("pt-AO")
    : null;

  useEffect(() => {
    activeRef.current = true;

    return () => {
      activeRef.current = false;
    };
  }, []);

  // ECRÃ INTEIRO

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(
        document.fullscreenElement === containerRef.current
      );
    }

    document.addEventListener(
      "fullscreenchange",
      handleFullscreenChange
    );

    return () => {
      document.removeEventListener(
        "fullscreenchange",
        handleFullscreenChange
      );
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;

    if (!container) return;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (container.requestFullscreen) {
        await container.requestFullscreen({
          navigationUI: "hide"
        });
      } else {
        setError("O navegador não suporta o modo de ecrã inteiro.");
      }
    } catch {
      setError("Não foi possível ativar o ecrã inteiro.");
    }
  }, []);

  // OBTER ACESSO À SALA

  const connectToConsultation = useCallback(async () => {
    if (!appointmentId) {
      setError("Identificador da consulta não encontrado.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response =
        await healthConsultationRoomsAPI.getAccessToken(
          appointmentId
        );

      if (
        !response.success ||
        !response.connection?.token ||
        !response.connection?.serverUrl
      ) {
        throw new Error(
          response.message ||
          "Não foi possível obter autorização para entrar na consulta."
        );
      }

      if (!activeRef.current) return;

      setConnection(response.connection);
      setWaiting(false);

    } catch (err) {
      if (!activeRef.current) return;

      setError(
        err.message ||
        "Não foi possível estabelecer a ligação."
      );

      setConnection(null);

    } finally {
      if (activeRef.current) {
        setLoading(false);
      }
    }
  }, [appointmentId]);

  // VERIFICAR ESTADO DA SALA

  const checkRoomStatus = useCallback(async () => {
    if (
      !appointmentId ||
      pollingRef.current ||
      !activeRef.current
    ) {
      return;
    }

    pollingRef.current = true;

    try {
      const response =
        await healthConsultationRoomsAPI.getRoomStatus(
          appointmentId
        );

      if (!activeRef.current) return;

      if (
        response.success &&
        response.status === "live"
      ) {
        await connectToConsultation();
      } else {
        setWaiting(true);
        setLoading(false);
      }

    } catch (err) {
      if (!activeRef.current) return;

      setError(
        err.message ||
        "Não foi possível verificar o estado da consulta."
      );

    } finally {
      pollingRef.current = false;
    }
  }, [appointmentId, connectToConsultation]);

  // PACIENTE AGUARDA O PROFISSIONAL

  useEffect(() => {
    if (
      isProfessional ||
      !appointmentId ||
      connection
    ) {
      return;
    }

    let active = true;
    let intervalId;

    async function check() {
      if (
        !active ||
        !activeRef.current ||
        pollingRef.current
      ) {
        return;
      }

      await checkRoomStatus();
    }

    setWaiting(true);
    setLoading(false);

    check();

    intervalId = window.setInterval(check, 4000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [
    isProfessional,
    appointmentId,
    connection,
    checkRoomStatus
  ]);

  // INICIAR CONSULTA

  async function handleStartConsultation() {
    if (starting || loading) return;

    if (!appointmentId) {
      setError("Não foi possível identificar a consulta.");
      return;
    }

    try {
      setStarting(true);
      setError("");

      const response =
        await healthConsultationRoomsAPI.startRoom(
          appointmentId
        );

      if (!response.success) {
        throw new Error(
          response.message ||
          "Não foi possível iniciar a consulta."
        );
      }

      await connectToConsultation();

    } catch (err) {
      setError(
        err.message ||
        "Erro ao iniciar o atendimento."
      );

    } finally {
      setStarting(false);
    }
  }

  // TERMINAR CONSULTA

  async function handleEndConsultation() {
    if (ending) return;

    const confirmed = window.confirm(
      "Tens a certeza de que pretendes terminar esta consulta? A ligação será encerrada para ambos."
    );

    if (!confirmed) return;

    try {
      setEnding(true);
      setError("");

      const response =
        await healthConsultationRoomsAPI.endRoom(
          appointmentId
        );

      if (!response.success) {
        throw new Error(
          response.message ||
          "Não foi possível terminar a consulta."
        );
      }

      setConnection(null);
      setConnected(false);

      if (onEnded) {
        await onEnded(response);
      }

      if (onClose) {
        onClose();
      }

    } catch (err) {
      setError(
        err.message ||
        "Não foi possível terminar a consulta."
      );

    } finally {
      setEnding(false);
    }
  }

  // LIGAÇÃO

  function handleConnected() {
    setConnected(true);
    setError("");
  }

  function handleDisconnected() {
    setConnected(false);

    if (!ending) {
      setError(
        "A ligação foi interrompida. Podes tentar novamente."
      );
    }
  }

  // TENTAR NOVAMENTE

  async function handleRetry() {
    setError("");

    if (isProfessional) {
      await connectToConsultation();
    } else {
      await checkRoomStatus();
    }
  }

  // ==========================================
  // ECRÃ DE ESPERA
  // ==========================================

  if (!connection) {
    return (
      <div
        className="health-room-overlay"
        ref={containerRef}
      >
        <header className="health-room-header">

          <div className="health-room-brand">
            <div className="health-room-logo">
              <Stethoscope size={22} />
            </div>

            <div>
              <strong>ALDAIR ONE</strong>
              <small>TELE SAÚDE</small>
            </div>
          </div>

          <button
            type="button"
            className="health-room-close"
            onClick={onClose}
          >
            Voltar
          </button>

        </header>

        <main className="health-room-waiting-content">

          <div className="health-room-waiting-card">

            <div className="health-room-waiting-icon">
              {isProfessional ? (
                <Video size={35} />
              ) : (
                <Clock size={35} />
              )}
            </div>

            <span className="health-room-eyebrow">
              CONSULTA ONLINE
            </span>

            <h1>
              {isProfessional
                ? "Preparar atendimento"
                : "A aguardar o profissional"}
            </h1>

            <p>
              {isProfessional
                ? "Quando estiveres pronto, inicia o atendimento para permitir a entrada do paciente."
                : "A tua consulta está preparada. Assim que o profissional iniciar o atendimento, entrarás automaticamente na sala."}
            </p>

            <div className="health-room-appointment-info">

              <div>
                <span>Consulta</span>
                <strong>{consultationTitle}</strong>
              </div>

              <div>
                <span>Profissional</span>
                <strong>{professionalName}</strong>
              </div>

              <div>
                <span>Paciente</span>
                <strong>{patientName}</strong>
              </div>

            </div>

            {error && (
              <div className="health-room-error" role="alert">
                {error}
              </div>
            )}

            {isProfessional ? (
              <button
                type="button"
                className="health-room-primary-button"
                onClick={handleStartConsultation}
                disabled={starting || loading}
              >
                {starting ? (
                  <>
                    <RefreshCw size={18} className="spin" />
                    A iniciar atendimento...
                  </>
                ) : loading ? (
                  <>
                    <RefreshCw size={18} className="spin" />
                    A preparar consultório...
                  </>
                ) : (
                  <>
                    <Video size={18} />
                    Iniciar consulta
                  </>
                )}
              </button>
            ) : (
              <div className="health-room-waiting-status">
                <span className="health-room-pulse" />

                {loading
                  ? "A verificar disponibilidade..."
                  : "À espera da abertura da sala..."}
              </div>
            )}

            {!isProfessional && error && (
              <button
                type="button"
                className="health-room-retry-button"
                onClick={handleRetry}
              >
                <RefreshCw size={16} />
                Verificar novamente
              </button>
            )}

            <div className="health-room-security">
              <ShieldCheck size={17} />
              Consulta privada e ligação protegida
            </div>

          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // CONSULTÓRIO VIRTUAL
  // ==========================================

  return (
    <div
      ref={containerRef}
      className={`health-room-overlay ${
        isFullscreen ? "is-fullscreen" : ""
      }`}
    >

      {/* CABEÇALHO PRINCIPAL */}

      <header className="health-room-header">

        <div className="health-room-brand">
          <div className="health-room-logo">
            <Stethoscope size={22} />
          </div>

          <div>
            <strong>ALDAIR ONE</strong>
            <small>CONSULTÓRIO VIRTUAL</small>
          </div>
        </div>

        <div className="health-room-live-info">
          <span className="health-room-live-dot" />

          {connected
            ? "ATENDIMENTO EM CURSO"
            : "A LIGAR..."}
        </div>

        <div className="health-room-actions">

          <button
            type="button"
            className="health-room-fullscreen"
            onClick={toggleFullscreen}
            title={
              isFullscreen
                ? "Sair do ecrã inteiro"
                : "Ecrã inteiro"
            }
          >
            {isFullscreen ? (
              <Minimize size={18} />
            ) : (
              <Maximize size={18} />
            )}
          </button>

          {isProfessional && (
            <button
              type="button"
              className="health-room-end-button"
              onClick={handleEndConsultation}
              disabled={ending}
            >
              <PhoneOff size={16} />

              {ending
                ? "A terminar..."
                : "Terminar consulta"}
            </button>
          )}

          <button
            type="button"
            className="health-room-exit"
            onClick={onClose}
          >
            Sair
          </button>

        </div>
      </header>

      {error && (
        <div className="health-room-error health-room-live-error">
          {error}

          <button type="button" onClick={handleRetry}>
            Tentar novamente
          </button>
        </div>
      )}

      {/* IDENTIFICAÇÃO CLÍNICA */}

      <section className="health-room-session-strip">

        <div className="health-room-session-title">
          <div className="health-room-session-icon">
            <HeartPulse size={20} />
          </div>

          <div>
            <span>CONSULTA EM CURSO</span>
            <strong>{consultationTitle}</strong>
          </div>
        </div>

        <div className="health-room-session-participants">

          <div className="health-room-session-person">
            <UserRound size={17} />

            <div>
              <small>PROFISSIONAL</small>
              <strong>{professionalName}</strong>
            </div>
          </div>

          <div className="health-room-session-person">
            <UserRound size={17} />

            <div>
              <small>PACIENTE</small>
              <strong>{patientName}</strong>
            </div>
          </div>

          {appointmentDate && (
            <div className="health-room-session-person health-room-session-date">
              <CalendarDays size={17} />

              <div>
                <small>DATA</small>
                <strong>{appointmentDate}</strong>
              </div>
            </div>
          )}

        </div>

      </section>

      {/* ÁREA DE VÍDEO LIVEKIT */}

      <main className="health-room-video-area">

        <LiveKitRoom
          key={connection.token}
          serverUrl={connection.serverUrl}
          token={connection.token}
          connect={true}
          audio={true}
          video={true}
          onConnected={handleConnected}
          onDisconnected={handleDisconnected}
          onError={(err) => {
            setError(
              err?.message ||
              "Erro na ligação de vídeo."
            );
          }}
          options={{
            adaptiveStream: true,
            dynacast: true
          }}
        >
          <VideoConference />
        </LiveKitRoom>

      </main>

      {/* RODAPÉ */}

      <footer className="health-room-footer">
        <ShieldCheck size={16} />

        <span>
          ALDAIR ONE · Atendimento privado e ligação protegida
        </span>
      </footer>

    </div>
  );
}

export default HealthConsultationRoom;
