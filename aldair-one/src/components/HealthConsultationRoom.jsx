
import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import {
  LiveKitRoom,
  ControlBar,
  VideoTrack,
  useTracks,
  useChat,
  useLocalParticipant
} from "@livekit/components-react";

import "@livekit/components-styles";

import { Track } from "livekit-client";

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
  MessageCircle,
  X,
  Send,
  UserRound
} from "lucide-react";

import "./HealthConsultationRoom.css";

/* ==========================================
   FUNÇÕES AUXILIARES
========================================== */

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!parts.length) return "PS";

  return parts
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("");
}

function getProfessionalPhotoUrl(appointment) {
  const professionalId =
    appointment?.professional?._id ||
    appointment?.professional?.id ||
    appointment?.professionalId ||
    "";

  const photo =
    appointment?.professional?.profileImageUrl ||
    appointment?.professional?.photoUrl ||
    appointment?.professional?.photo ||
    "";

  if (photo) {
    if (/^https?:\/\//i.test(photo)) {
      return photo;
    }

    return photo.startsWith("/")
      ? photo
      : `/${photo}`;
  }

  if (professionalId) {
    return `/api/health-professional-profile/${professionalId}/photo`;
  }

  return "";
}

/* ==========================================
   CHAT PERSONALIZADO ALDAIR ONE
========================================== */

function HealthRoomChat({
  isProfessional,
  patientName,
  professionalName
}) {
  const {
    chatMessages,
    send,
    isSending
  } = useChat();

  const { localParticipant } = useLocalParticipant();

  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sendError, setSendError] = useState("");

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [chatMessages, open]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  async function handleSend(event) {
    event.preventDefault();

    const text = message.trim();

    if (!text || isSending) return;

    try {
      setSendError("");

      await send(text);

      setMessage("");

      inputRef.current?.focus();

    } catch {
      setSendError(
        "Não foi possível enviar a mensagem. Tenta novamente."
      );
    }
  }

  function getSender(messageItem) {
    const identity = messageItem.from?.identity;

    if (identity === localParticipant?.identity) {
      return {
        own: true,
        name: isProfessional
          ? "Profissional"
          : "Paciente"
      };
    }

    return {
      own: false,
      name: isProfessional
        ? "Paciente"
        : "Profissional"
    };
  }

  function formatMessageTime(timestamp) {
    if (!timestamp) return "";

    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleTimeString("pt-AO", {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  return (
    <>
      <button
        type="button"
        className={`health-custom-chat-toggle ${
          open ? "active" : ""
        }`}
        onClick={() => {
          setOpen(value => !value);
          setSendError("");
        }}
        aria-label={
          open
            ? "Fechar mensagens"
            : "Abrir mensagens"
        }
        aria-expanded={open}
      >
        {open ? (
          <X size={21} />
        ) : (
          <MessageCircle size={21} />
        )}

        <span>
          {open ? "Fechar" : "Mensagens"}
        </span>

        {chatMessages.length > 0 && !open && (
          <span className="health-custom-chat-count">
            {chatMessages.length > 99
              ? "99+"
              : chatMessages.length}
          </span>
        )}
      </button>

      {open && (
        <section
          className="health-custom-chat-panel"
          aria-label="Mensagens da consulta"
        >
          <header className="health-custom-chat-header">

            <div className="health-custom-chat-heading">

              <div className="health-custom-chat-avatar">
                <MessageCircle size={19} />
              </div>

              <div>
                <strong>Mensagens</strong>
                <small>
                  Comunicação privada da consulta
                </small>
              </div>

            </div>

            <button
              type="button"
              className="health-custom-chat-close"
              onClick={() => setOpen(false)}
              aria-label="Fechar chat"
            >
              <X size={20} />
            </button>

          </header>

          <div className="health-custom-chat-participants">

            <div>
              <UserRound size={15} />
              <span>{professionalName}</span>
            </div>

            <div>
              <UserRound size={15} />
              <span>{patientName}</span>
            </div>

          </div>

          <div
            className="health-custom-chat-messages"
            aria-live="polite"
          >

            {chatMessages.length === 0 ? (
              <div className="health-custom-chat-empty">

                <div>
                  <MessageCircle size={28} />
                </div>

                <strong>Início da conversa</strong>

                <p>
                  As mensagens enviadas durante esta consulta
                  aparecerão aqui.
                </p>

              </div>
            ) : (
              chatMessages.map((item, index) => {
                const sender = getSender(item);

                return (
                  <article
                    key={`${item.timestamp}-${index}`}
                    className={`health-custom-chat-message ${
                      sender.own ? "own" : "remote"
                    }`}
                  >

                    <div className="health-custom-chat-message-author">
                      {sender.name}
                    </div>

                    <div className="health-custom-chat-bubble">
                      {item.message}
                    </div>

                    <time>
                      {formatMessageTime(item.timestamp)}
                    </time>

                  </article>
                );
              })
            )}

            <div ref={messagesEndRef} />

          </div>

          {sendError && (
            <div className="health-custom-chat-error">
              {sendError}
            </div>
          )}

          <form
            className="health-custom-chat-form"
            onSubmit={handleSend}
          >

            <input
              ref={inputRef}
              type="text"
              value={message}
              onChange={event => setMessage(event.target.value)}
              placeholder="Escrever mensagem..."
              maxLength={2000}
              autoComplete="off"
              aria-label="Escrever mensagem"
              disabled={isSending}
            />

            <button
              type="submit"
              disabled={!message.trim() || isSending}
              aria-label="Enviar mensagem"
            >
              {isSending ? (
                <RefreshCw
                  size={18}
                  className="spin"
                />
              ) : (
                <Send size={18} />
              )}
            </button>

          </form>

        </section>
      )}
    </>
  );
}

/* ==========================================
   AVATAR PERSONALIZADO
========================================== */

function HealthRoomAvatar({
  name,
  photoUrl,
  role
}) {
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    setPhotoFailed(false);
  }, [photoUrl]);

  return (
    <div className="health-room-avatar-fallback">

      {photoUrl && !photoFailed ? (
        <img
          src={photoUrl}
          alt={`Fotografia de ${name}`}
          onError={() => setPhotoFailed(true)}
        />
      ) : (
        <div className="health-room-initials">
          {getInitials(name)}
        </div>
      )}

      <div className="health-room-avatar-caption">

        <span>{role}</span>

        <strong>{name}</strong>

        <small>Câmara desligada</small>

      </div>

    </div>
  );
}

/* ==========================================
   CARTÃO DE PARTICIPANTE
========================================== */

function HealthRoomParticipantCard({
  trackRef,
  isProfessionalViewer,
  professionalPhoto
}) {
  const participant = trackRef.participant;

  const participantIsProfessional =
    participant.isLocal === isProfessionalViewer;

  const displayName =
    participant.name ||
    participant.identity ||
    (
      participantIsProfessional
        ? "Profissional de saúde"
        : "Paciente"
    );

  const role = participantIsProfessional
    ? "Profissional de saúde"
    : "Paciente";

  const photoUrl = participantIsProfessional
    ? professionalPhoto
    : "";

  const hasVideo =
    Boolean(trackRef.publication?.track);

  const isScreenShare =
    trackRef.source === Track.Source.ScreenShare;

  return (
    <div
      className={`health-room-participant-tile ${
        isScreenShare ? "screen-share-tile" : ""
      }`}
    >

      <div className="health-room-participant-content">

        {hasVideo ? (
          <VideoTrack
            trackRef={trackRef}
            className="health-room-participant-video"
          />
        ) : (
          <HealthRoomAvatar
            name={displayName}
            photoUrl={photoUrl}
            role={role}
          />
        )}

        <div className="health-room-participant-label">

          <span className="health-room-participant-name">
            {displayName}
          </span>

          {participantIsProfessional && (
            <span className="health-room-professional-tag">
              <Stethoscope size={11} />
              Profissional
            </span>
          )}

        </div>

      </div>

    </div>
  );
}

/* ==========================================
   VÍDEO E CONTROLADORES PERSONALIZADOS
========================================== */

function HealthRoomVideoConference({
  isProfessional,
  professionalPhoto
}) {
  const tracks = useTracks(
    [
      {
        source: Track.Source.Camera,
        withPlaceholder: true
      },
      {
        source: Track.Source.ScreenShare,
        withPlaceholder: false
      }
    ],
    {
      onlySubscribed: false
    }
  );

  return (
    <div className="health-room-custom-conference">

      <div className="health-room-custom-stage">

        {tracks.length > 0 ? (
          tracks.map((trackRef, index) => (
            <HealthRoomParticipantCard
              key={`${trackRef.participant.identity}-${trackRef.source}-${index}`}
              trackRef={trackRef}
              isProfessionalViewer={isProfessional}
              professionalPhoto={professionalPhoto}
            />
          ))
        ) : (
          <div className="health-room-no-participants">

            <Video size={35} />

            <strong>A preparar o consultório</strong>

            <span>A aguardar participantes...</span>

          </div>
        )}

      </div>

      <div className="health-room-custom-controls">

        <ControlBar
          controls={{
            microphone: true,
            camera: true,
            screenShare: true,
            chat: false,
            settings: true,
            leave: true
          }}
        />

      </div>

    </div>
  );
}

/* ==========================================
   COMPONENTE PRINCIPAL
========================================== */

function HealthConsultationRoom({
  appointment,
  isProfessional = false,
  onClose,
  onEnded
}) {
  const appointmentId =
    appointment?._id || appointment?.id;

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
    appointment?.professional?.publicName ||
    appointment?.professional?.user?.name ||
    "Profissional de saúde";

  const patientName =
    appointment?.patient?.name ||
    "Paciente";

  const professionalPhoto =
    getProfessionalPhotoUrl(appointment);

  const consultationTitle =
    appointment?.specialty?.name ||
    appointment?.title ||
    "Consulta de saúde";

  /* CONTROLAR MONTAGEM */

  useEffect(() => {
    activeRef.current = true;

    return () => {
      activeRef.current = false;
    };
  }, []);

  /* ECRÃ INTEIRO */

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
        setError(
          "O navegador não suporta o modo de ecrã inteiro."
        );
      }
    } catch {
      setError(
        "Não foi possível ativar o ecrã inteiro."
      );
    }
  }, []);

  /* OBTER TOKEN E ENTRAR NA SALA */

  const connectToConsultation = useCallback(async () => {
    if (!appointmentId) {
      setError(
        "Identificador da consulta não encontrado."
      );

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

  /* VERIFICAR ESTADO DA SALA */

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

  /* PACIENTE AGUARDA O PROFISSIONAL */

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

    intervalId = window.setInterval(
      check,
      4000
    );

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

  /* PROFISSIONAL INICIA CONSULTA */

  async function handleStartConsultation() {
    if (starting || loading) return;

    if (!appointmentId) {
      setError(
        "Não foi possível identificar a consulta."
      );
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

  /* TERMINAR CONSULTA */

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

  /* ESTADOS DA LIGAÇÃO */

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

  /* TENTAR NOVAMENTE */

  async function handleRetry() {
    setError("");

    if (isProfessional) {
      await connectToConsultation();
    } else {
      await checkRoomStatus();
    }
  }

  /* ==========================================
     ECRÃ DE ESPERA
  ========================================== */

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
              <div
                className="health-room-error"
                role="alert"
              >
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
                    <RefreshCw
                      size={18}
                      className="spin"
                    />
                    A iniciar atendimento...
                  </>
                ) : loading ? (
                  <>
                    <RefreshCw
                      size={18}
                      className="spin"
                    />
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

  /* ==========================================
     CONSULTÓRIO VIRTUAL
  ========================================== */

  return (
    <div
      ref={containerRef}
      className={`health-room-overlay ${
        isFullscreen ? "is-fullscreen" : ""
      }`}
    >

      <header className="health-room-header">

        <div className="health-room-brand">

          <div className="health-room-logo">
            <Stethoscope size={21} />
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

          <button
            type="button"
            onClick={handleRetry}
          >
            Tentar novamente
          </button>
        </div>
      )}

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

          <HealthRoomVideoConference
            isProfessional={isProfessional}
            professionalPhoto={professionalPhoto}
          />

          <HealthRoomChat
            isProfessional={isProfessional}
            patientName={patientName}
            professionalName={professionalName}
          />

        </LiveKitRoom>

      </main>

      <footer className="health-room-footer">
        <ShieldCheck size={16} />
        Atendimento privado · Sem gravação automática
      </footer>

    </div>
  );
}

export default HealthConsultationRoom;
