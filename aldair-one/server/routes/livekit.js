
import { Router } from "express";
import mongoose from "mongoose";

import {
  AccessToken,
  RoomServiceClient,
  EgressClient,
  EncodedFileOutput,
  EncodedFileType,
  S3Upload
} from "livekit-server-sdk";

import LiveSession from "../models/LiveSession.js";
import ClassModel from "../models/Class.js";
import Enrollment from "../models/Enrollment.js";
import User from "../models/User.js";
import TrainingCenter from "../models/TrainingCenter.js";

import { authenticate } from "../middleware/auth.js";
import { getCenterSubscriptionState } from "../middleware/centerAccess.js";

const router = Router();

const PLATFORM_ADMIN_ROLES = ["super_admin", "admin"];
const CENTER_ROLES = ["center_admin", "center_instructor"];
const TEACHING_ROLES = ["instructor", "center_instructor"];

router.use(authenticate);

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function validId(id) {
  return mongoose.isValidObjectId(id);
}

function sameId(a, b) {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;

  return String(a._id || a) === String(b._id || b);
}

function isSuperAdmin(user) {
  return user?.role === "super_admin";
}

function isPlatformAdmin(user) {
  return PLATFORM_ADMIN_ROLES.includes(user?.role);
}

function isCenterAdmin(user) {
  return user?.role === "center_admin";
}

function isCenterInstructor(user) {
  return user?.role === "center_instructor";
}

// Verifica a associação secundária ativa do formador ao centro.
function hasActiveCenterInstructorAssignment(user, centerId) {
  if (!user || !centerId) return false;

  return Array.isArray(user.academyAssignments) &&
    user.academyAssignments.some((assignment) =>
      sameId(assignment.centerId, centerId) &&
      assignment.role === "center_instructor" &&
      assignment.status === "active"
    );
}

// Reconhece formadores com perfil principal ou associação secundária.
function isCenterInstructorFor(user, centerId) {
  return (
    (
      isCenterInstructor(user) &&
      sameId(user.centerId, centerId)
    ) ||
    hasActiveCenterInstructorAssignment(user, centerId)
  );
}

function isLegacyInstructor(user) {
  return user?.role === "instructor" && !user.centerId;
}

function isLegacyAdmin(user) {
  return user?.role === "admin" && !user.centerId;
}

function credentialsConfigured() {
  return Boolean(
    process.env.LIVEKIT_URL &&
    process.env.LIVEKIT_API_KEY &&
    process.env.LIVEKIT_API_SECRET
  );
}

function r2CredentialsConfigured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_BUCKET_NAME
  );
}

function getRoomService() {
  if (!credentialsConfigured()) {
    throw new Error("Credenciais LiveKit não configuradas.");
  }

  return new RoomServiceClient(
    process.env.LIVEKIT_URL,
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET
  );
}

function getEgressClient() {
  if (!credentialsConfigured()) {
    throw new Error("Credenciais LiveKit não configuradas.");
  }

  return new EgressClient(
    process.env.LIVEKIT_URL,
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET
  );
}

function isAudioTrack(track) {
  return (
    track.type === 0 ||
    String(track.type).toUpperCase() === "AUDIO"
  );
}

async function validateCenterSubscription(centerId) {
  if (!centerId) {
    return { allowed: true, center: null };
  }

  const center = await TrainingCenter.findById(centerId);

  if (!center || center.isArchived) {
    return {
      allowed: false,
      status: "not_found"
    };
  }

  const subscription = await getCenterSubscriptionState(center);

  return {
    allowed: subscription.allowed,
    center,
    subscription
  };
}

/**
 * Consulta inscrições ativas respeitando a compatibilidade
 * entre centros e registos antigos da plataforma.
 */
function getEnrollmentCenterFilter(centerId) {
  if (centerId) {
    return { centerId };
  }

  return {
    $or: [
      { centerId: null },
      { centerId: { $exists: false } }
    ]
  };
}

/**
 * Confirma que a turma pertence ao mesmo centro
 * indicado na sessão LiveKit.
 */
async function getSessionClass(session) {
  if (!session?.class) return null;

  const classItem = await ClassModel.findById(session.class);

  if (!classItem) return null;

  if (!sameId(classItem.centerId, session.centerId)) {
    return null;
  }

  return classItem;
}

/**
 * Verifica se o utilizador pode gerir uma sessão.
 *
 * super_admin:
 *   Pode gerir qualquer centro.
 *
 * admin:
 *   Apenas sessões originais ALDAIR ONE.
 *
 * center_admin:
 *   Apenas sessões do seu centro.
 *
 * center_instructor:
 *   Apenas sessões das suas turmas atribuídas.
 *
 * instructor:
 *   Apenas sessões originais das suas turmas.
 */
async function canManageSession(user, session, classItem = null) {
  if (!user || !session) return false;

  if (isSuperAdmin(user)) {
    return true;
  }

  if (isLegacyAdmin(user)) {
    return !session.centerId;
  }

  if (isCenterAdmin(user)) {
    if (!sameId(user.centerId, session.centerId)) {
      return false;
    }

    const centerAccess = await validateCenterSubscription(
      session.centerId
    );

    return centerAccess.allowed;
  }

  // Inclui formadores com perfil principal center_instructor
  // e utilizadores com associação secundária ativa.
  if (isCenterInstructorFor(user, session.centerId)) {
    const centerAccess = await validateCenterSubscription(
      session.centerId
    );

    if (!centerAccess.allowed) return false;

    const currentClass = classItem || await getSessionClass(session);

    return Boolean(
      currentClass &&
      sameId(currentClass.centerId, session.centerId) &&
      sameId(currentClass.instructor, user._id) &&
      sameId(session.instructor, user._id)
    );
  }

  if (isLegacyInstructor(user)) {
    if (session.centerId) return false;

    const currentClass = classItem || await getSessionClass(session);

    return Boolean(
      currentClass &&
      !currentClass.centerId &&
      sameId(currentClass.instructor, user._id) &&
      sameId(session.instructor, user._id)
    );
  }

  return false;
}

/**
 * Valida o acesso de um aluno à sessão.
 */
async function canStudentJoin(user, session, classItem) {
  if (!user || user.role !== "student") return false;
  if (!classItem) return false;

  if (!sameId(classItem.centerId, session.centerId)) {
    return false;
  }

  if (session.centerId) {
    const centerAccess = await validateCenterSubscription(
      session.centerId
    );

    if (!centerAccess.allowed) return false;
  }

  const enrollment = await Enrollment.findOne({
    student: user._id,
    class: classItem._id,
    status: "active",
    ...getEnrollmentCenterFilter(session.centerId)
  }).select("_id");

  return Boolean(enrollment);
}

/**
 * Recupera uma sessão e confirma se o utilizador
 * tem autorização para gerir a videoconferência.
 */
async function getManagedLiveSession(req, res) {
  const sessionId = req.params.id;

  if (!validId(sessionId)) {
    res.status(400).json({
      success: false,
      message: "Identificador da aula inválido."
    });

    return null;
  }

  const session = await LiveSession.findById(sessionId);

  if (!session) {
    res.status(404).json({
      success: false,
      message: "Aula online não encontrada."
    });

    return null;
  }

  const classItem = await getSessionClass(session);

  if (!classItem) {
    res.status(403).json({
      success: false,
      message: "A turma não pertence ao centro associado a esta aula."
    });

    return null;
  }

  const allowed = await canManageSession(
    req.user,
    session,
    classItem
  );

  if (!allowed) {
    res.status(403).json({
      success: false,
      message: "Não tens autorização para gerir esta aula."
    });

    return null;
  }

  if (session.status !== "live") {
    res.status(400).json({
      success: false,
      message: "A aula não está em direto."
    });

    return null;
  }

  return session;
}

/**
 * Confirma se o alvo da moderação é um aluno
 * inscrito nesta turma e neste centro.
 */
async function validateModerationTarget(session, identity) {
  if (!validId(identity)) return false;

  const targetUser = await User.findById(identity).select(
    "_id role centerId"
  );

  if (!targetUser || targetUser.role !== "student") {
    return false;
  }

  const enrollment = await Enrollment.findOne({
    student: targetUser._id,
    class: session.class,
    status: "active",
    ...getEnrollmentCenterFilter(session.centerId)
  }).select("_id");

  return Boolean(enrollment);
}

// ==========================================
// INICIAR VIDEOCONFERÊNCIA
// ==========================================

router.post("/sessions/:id/start", async (req, res) => {
  try {
    const sessionId = req.params.id;

    if (!validId(sessionId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador da aula inválido."
      });
    }

    const session = await LiveSession.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Aula online não encontrada."
      });
    }

    const classItem = await getSessionClass(session);

    if (!classItem) {
      return res.status(403).json({
        success: false,
        message: "A turma associada não pertence a esta sessão."
      });
    }

    if (!await canManageSession(req.user, session, classItem)) {
      return res.status(403).json({
        success: false,
        message: "Não tens autorização para iniciar esta aula."
      });
    }

    if (!credentialsConfigured()) {
      return res.status(503).json({
        success: false,
        message: "O serviço de videoconferência não está configurado."
      });
    }

    if (session.status === "cancelled") {
      return res.status(400).json({
        success: false,
        message: "Esta aula foi cancelada."
      });
    }

    if (session.status === "completed") {
      return res.status(400).json({
        success: false,
        message: "Esta aula já foi concluída."
      });
    }

    if (session.status === "scheduled") {
      session.status = "live";
      session.actualStart = new Date();

      await session.save();
    }

    return res.json({
      success: true,
      message: "A aula online está activa.",
      session: {
        id: session._id,
        title: session.title,
        roomName: session.roomName,
        status: session.status,
        actualStart: session.actualStart
      }
    });
  } catch (error) {
    console.error("Erro ao iniciar aula LiveKit:", error.message);

    return res.status(500).json({
      success: false,
      message: "Não foi possível iniciar a aula online."
    });
  }
});

// ==========================================
// INICIAR GRAVAÇÃO MP4
// ==========================================

router.post("/sessions/:id/recording/start", async (req, res) => {
  let claimedSession = null;
  let startedEgressId = null;

  try {
    const sessionId = req.params.id;

    if (!validId(sessionId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador da aula inválido."
      });
    }

    const session = await LiveSession.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Aula online não encontrada."
      });
    }

    const classItem = await getSessionClass(session);

    if (!classItem) {
      return res.status(403).json({
        success: false,
        message: "A turma associada não pertence a esta sessão."
      });
    }

    if (!await canManageSession(req.user, session, classItem)) {
      return res.status(403).json({
        success: false,
        message: "Não tens autorização para gravar esta aula."
      });
    }

    if (session.status !== "live") {
      return res.status(400).json({
        success: false,
        message: "A aula ainda não está em direto."
      });
    }

    if (!session.recording?.enabled) {
      return res.status(403).json({
        success: false,
        message: "A gravação não foi autorizada para esta aula."
      });
    }

    if (session.recording.endSessionRequested === true) {
      return res.status(409).json({
        success: false,
        message: "O encerramento desta aula já foi solicitado."
      });
    }

    if (
      session.recording.status === "recording" &&
      session.recording.egressId
    ) {
      return res.json({
        success: true,
        message: "A gravação já está em andamento.",
        recording: {
          status: session.recording.status,
          egressId: session.recording.egressId
        }
      });
    }

    if (session.recording.status === "pending") {
      return res.status(409).json({
        success: false,
        message: "O início da gravação já está a ser processado."
      });
    }

    if (!r2CredentialsConfigured()) {
      return res.status(503).json({
        success: false,
        message: "O armazenamento de gravações não está configurado."
      });
    }

    if (!credentialsConfigured()) {
      return res.status(503).json({
        success: false,
        message: "O serviço LiveKit não está configurado."
      });
    }

    claimedSession = await LiveSession.findOneAndUpdate(
      {
        _id: session._id,
        status: "live",
        centerId: session.centerId || null,
        "recording.enabled": true,
        "recording.endSessionRequested": { $ne: true },
        "recording.status": {
          $in: ["not_started", "failed"]
        }
      },
      {
        $set: {
          "recording.status": "pending"
        }
      },
      {
        new: true
      }
    );

    if (!claimedSession) {
      return res.status(409).json({
        success: false,
        message: "A gravação já foi iniciada ou está a ser processada."
      });
    }

    const recordingKey =
      `recordings/${session._id}/${Date.now()}.mp4`;

    const endpoint =
      `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;

    const fileOutput = new EncodedFileOutput({
      filepath: recordingKey,
      fileType: EncodedFileType.MP4,
      output: {
        case: "s3",
        value: new S3Upload({
          accessKey: process.env.R2_ACCESS_KEY_ID,
          secret: process.env.R2_SECRET_ACCESS_KEY,
          bucket: process.env.R2_BUCKET_NAME,
          region: process.env.R2_REGION || "auto",
          endpoint,
          forcePathStyle: true
        })
      }
    });

    const egressClient = getEgressClient();

    const egressInfo = await egressClient.startRoomCompositeEgress(
      session.roomName,
      {
        file: fileOutput
      }
    );

    startedEgressId = egressInfo.egressId;

    claimedSession.recording.status = "recording";
    claimedSession.recording.egressId = startedEgressId;
    claimedSession.recording.recordingKey = recordingKey;
    claimedSession.recording.recordingUrl = null;
    claimedSession.recording.startedBy = req.user._id;
    claimedSession.recording.startedAt = new Date();
    claimedSession.recording.completedAt = null;

    await claimedSession.save();

    return res.json({
      success: true,
      message: "Gravação iniciada com sucesso.",
      recording: {
        status: claimedSession.recording.status,
        egressId: claimedSession.recording.egressId
      }
    });
  } catch (error) {
    console.error("Erro ao iniciar gravação:", error.message);

    if (startedEgressId) {
      try {
        await getEgressClient().stopEgress(startedEgressId);
      } catch (stopError) {
        console.error(
          "Não foi possível interromper Egress após erro:",
          stopError.message
        );
      }
    }

    if (claimedSession) {
      try {
        claimedSession.recording.status = "failed";
        claimedSession.recording.egressId = null;
        await claimedSession.save();
      } catch (saveError) {
        console.error(
          "Erro ao atualizar estado da gravação:",
          saveError.message
        );
      }
    }

    return res.status(500).json({
      success: false,
      message: "Não foi possível iniciar a gravação."
    });
  }
});

// ==========================================
// GERAR TOKEN PRIVADO DE ACESSO
// ==========================================

router.post("/sessions/:id/token", async (req, res) => {
  try {
    const sessionId = req.params.id;

    if (!validId(sessionId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador da aula inválido."
      });
    }

    if (!credentialsConfigured()) {
      return res.status(503).json({
        success: false,
        message: "O serviço de videoconferência não está configurado."
      });
    }

    const session = await LiveSession.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Aula online não encontrada."
      });
    }

    if (session.status !== "live") {
      return res.status(400).json({
        success: false,
        message: "Esta sala ainda não está disponível."
      });
    }

    const classItem = await getSessionClass(session);

    if (!classItem) {
      return res.status(403).json({
        success: false,
        message: "A turma associada não pertence a esta sessão."
      });
    }

    let authorized = false;
    let participantType = "student";

    if (isSuperAdmin(req.user)) {
      authorized = true;
      participantType = "moderator";
    } else if (
      isLegacyAdmin(req.user) &&
      !session.centerId
    ) {
      authorized = true;
      participantType = "moderator";
    } else if (
      await canManageSession(req.user, session, classItem)
    ) {
      authorized = true;
      participantType = "moderator";
    } else if (
      await canStudentJoin(req.user, session, classItem)
    ) {
      authorized = true;
      participantType = "student";
    }

    if (!authorized) {
      return res.status(403).json({
        success: false,
        message: "Não tens autorização para entrar nesta sala."
      });
    }

    const identity = req.user._id.toString();

    // Evitar colocar email ou outros dados pessoais
    // na identidade do participante LiveKit.
    const participantName =
      String(req.user.name || "Participante").slice(0, 120);

    const accessToken = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      {
        identity,
        name: participantName,
        ttl: "5m"
      }
    );

    const isModerator = participantType === "moderator";

    accessToken.addGrant({
      roomJoin: true,
      room: session.roomName,
      canSubscribe: true,
      canPublish: true,

      // Necessário para alunos e formadores
      // utilizarem a funcionalidade de levantar a mão.
      canPublishData: true
    });

    const token = await accessToken.toJwt();

    return res.json({
      success: true,
      message: "Acesso à sala autorizado.",
      connection: {
        serverUrl: process.env.LIVEKIT_URL,
        roomName: session.roomName,
        token
      },
      participant: {
        identity,
        name: participantName,
        role: req.user.role,
        type: participantType
      }
    });
  } catch (error) {
    console.error("Erro ao gerar token LiveKit:", error.message);

    return res.status(500).json({
      success: false,
      message: "Não foi possível gerar o acesso à videoconferência."
    });
  }
});

// ==========================================
// TERMINAR VIDEOCONFERÊNCIA
// ==========================================

router.post("/sessions/:id/end", async (req, res) => {
  try {
    const sessionId = req.params.id;

    if (!validId(sessionId)) {
      return res.status(400).json({
        success: false,
        message: "Identificador da aula inválido."
      });
    }

    const session = await LiveSession.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Aula online não encontrada."
      });
    }

    const classItem = await getSessionClass(session);

    if (!classItem) {
      return res.status(403).json({
        success: false,
        message: "A turma associada não pertence a esta sessão."
      });
    }

    if (!await canManageSession(req.user, session, classItem)) {
      return res.status(403).json({
        success: false,
        message: "Não tens autorização para terminar esta aula."
      });
    }

    if (session.status === "cancelled") {
      return res.status(400).json({
        success: false,
        message: "Esta aula foi cancelada."
      });
    }

    if (session.status === "completed") {
      return res.json({
        success: true,
        message: "Esta aula já estava concluída.",
        session
      });
    }

    if (!credentialsConfigured()) {
      return res.status(503).json({
        success: false,
        message: "O serviço LiveKit não está configurado."
      });
    }

    if (session.recording?.status === "pending") {
      return res.status(409).json({
        success: false,
        message: "A gravação ainda está a iniciar. Aguarda alguns segundos e tenta novamente."
      });
    }

    if (session.recording?.status === "recording") {
      if (!session.recording.egressId) {
        return res.status(409).json({
          success: false,
          message: "O identificador da gravação ainda não está disponível."
        });
      }

      session.recording.endSessionRequested = true;
      await session.save();

      try {
        await getEgressClient().stopEgress(
          session.recording.egressId
        );

        return res.status(202).json({
          success: true,
          pending: true,
          message: "Pedido de finalização enviado. A aula será encerrada depois da confirmação da gravação."
        });
      } catch (error) {
        console.error(
          "Erro ao solicitar finalização Egress:",
          error.message
        );

        return res.status(502).json({
          success: false,
          pending: true,
          message: "Não foi possível confirmar a paragem da gravação. Podes tentar novamente."
        });
      }
    }

    const roomService = getRoomService();

    const rooms = await roomService.listRooms([
      session.roomName
    ]);

    const roomExists = rooms.some(
      room => room.name === session.roomName
    );

    if (roomExists) {
      await roomService.deleteRoom(session.roomName);
    }

    session.status = "completed";
    session.actualEnd = new Date();

    await session.save();

    return res.json({
      success: true,
      message: "A aula online foi terminada e a sala foi encerrada.",
      session: {
        id: session._id,
        title: session.title,
        status: session.status,
        actualStart: session.actualStart,
        actualEnd: session.actualEnd
      }
    });
  } catch (error) {
    console.error(
      "Erro ao terminar aula LiveKit:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível terminar a aula online."
    });
  }
});

// ==========================================
// CONSULTAR PARTICIPANTES
// ==========================================

router.get("/sessions/:id/participants", async (req, res) => {
  try {
    const session = await getManagedLiveSession(req, res);

    if (!session) return;

    const participants = await getRoomService().listParticipants(
      session.roomName
    );

    return res.json({
      success: true,
      count: participants.length,
      participants: participants.map(participant => ({
        identity: participant.identity,
        name: participant.name,
        state: participant.state,
        tracks: (participant.tracks || []).map(track => ({
          sid: track.sid,
          type: track.type,
          source: track.source,
          muted: track.muted,
          mimeType: track.mimeType
        }))
      }))
    });
  } catch (error) {
    console.error("Erro ao consultar participantes:", error.message);

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar os participantes."
    });
  }
});

// ==========================================
// SILENCIAR OU REATIVAR MICROFONE
// ==========================================

router.post(
  "/sessions/:id/participants/:identity/mute",
  async (req, res) => {
    try {
      const session = await getManagedLiveSession(req, res);

      if (!session) return;

      const { identity } = req.params;
      const { trackSid, muted } = req.body || {};

      if (
        !identity ||
        identity.length > 128 ||
        !validId(identity) ||
        !trackSid ||
        typeof trackSid !== "string" ||
        trackSid.length > 128 ||
        typeof muted !== "boolean"
      ) {
        return res.status(400).json({
          success: false,
          message: "Dados de moderação inválidos."
        });
      }

      if (identity === req.user._id.toString()) {
        return res.status(400).json({
          success: false,
          message: "Não podes moderar o teu próprio microfone."
        });
      }

      if (!await validateModerationTarget(session, identity)) {
        return res.status(403).json({
          success: false,
          message: "Só é permitido moderar alunos inscritos nesta turma."
        });
      }

      const roomService = getRoomService();

      const participant = await roomService.getParticipant(
        session.roomName,
        identity
      );

      const audioTrackExists = (participant.tracks || []).some(
        track =>
          track.sid === trackSid &&
          isAudioTrack(track)
      );

      if (!audioTrackExists) {
        return res.status(404).json({
          success: false,
          message: "A faixa de áudio indicada não foi encontrada."
        });
      }

      const updatedTrack = await roomService.mutePublishedTrack(
        session.roomName,
        identity,
        trackSid,
        muted
      );

      return res.json({
        success: true,
        message: muted
          ? "Microfone silenciado."
          : "Pedido de reativação do microfone enviado.",
        track: {
          sid: updatedTrack.sid,
          muted: updatedTrack.muted
        }
      });
    } catch (error) {
      console.error("Erro ao moderar microfone:", error.message);

      return res.status(500).json({
        success: false,
        message: "Não foi possível alterar o estado do microfone."
      });
    }
  }
);

// ==========================================
// REMOVER PARTICIPANTE
// ==========================================

router.delete(
  "/sessions/:id/participants/:identity",
  async (req, res) => {
    try {
      const session = await getManagedLiveSession(req, res);

      if (!session) return;

      const { identity } = req.params;

      if (
        !identity ||
        identity.length > 128 ||
        !validId(identity)
      ) {
        return res.status(400).json({
          success: false,
          message: "Identidade do participante inválida."
        });
      }

      if (identity === req.user._id.toString()) {
        return res.status(400).json({
          success: false,
          message: "Não podes remover a tua própria ligação."
        });
      }

      if (!await validateModerationTarget(session, identity)) {
        return res.status(403).json({
          success: false,
          message: "Só é permitido remover alunos inscritos nesta turma."
        });
      }

      await getRoomService().removeParticipant(
        session.roomName,
        identity
      );

      return res.json({
        success: true,
        message: "Aluno removido da sala. Poderá voltar a entrar se continuar autorizado."
      });
    } catch (error) {
      console.error("Erro ao remover participante:", error.message);

      return res.status(500).json({
        success: false,
        message: "Não foi possível remover o participante."
      });
    }
  }
);

export default router;
