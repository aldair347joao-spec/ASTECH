
import { Router } from "express";
import express from "express";

import {
  WebhookReceiver,
  RoomServiceClient
} from "livekit-server-sdk";

import LiveSession from "../models/LiveSession.js";

const router = Router();

// ==========================================
// CONFIGURAÇÃO
// ==========================================

function getWebhookReceiver() {
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!apiKey || !apiSecret) {
    throw new Error("Credenciais LiveKit não configuradas.");
  }

  return new WebhookReceiver(apiKey, apiSecret);
}

function getRoomService() {
  const {
    LIVEKIT_URL,
    LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET
  } = process.env;

  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    throw new Error("Credenciais LiveKit não configuradas.");
  }

  return new RoomServiceClient(
    LIVEKIT_URL,
    LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET
  );
}

// ==========================================
// ENCERRAR SALA E ATUALIZAR SESSÃO
// ==========================================

async function closeSessionRoom(session) {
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
  session.actualEnd = session.actualEnd || new Date();

  await session.save();
}

// ==========================================
// PROCESSAR RESULTADO DA GRAVAÇÃO
// ==========================================

async function processEgressEnded(egressInfo) {
  if (!egressInfo?.egressId) {
    throw new Error("Identificador Egress não encontrado.");
  }

  const session = await LiveSession.findOne({
    "recording.egressId": egressInfo.egressId
  });

  if (!session) {
    return {
      ignored: true,
      message: "Gravação não associada a uma sessão."
    };
  }

  const status = Number(egressInfo.status);

  // ========================================
  // EGRESS_COMPLETE = 3
  // ========================================

  if (status === 3) {
    if (session.recording.status !== "completed") {
      session.recording.status = "completed";

      session.recording.completedAt =
        session.recording.completedAt || new Date();

      await session.save();
    }

    console.log(
      "Gravação concluída:",
      egressInfo.egressId
    );
  }

  // ========================================
  // EGRESS_FAILED = 4
  // EGRESS_ABORTED = 5
  // EGRESS_LIMIT_REACHED = 6
  // ========================================

  else if ([4, 5, 6].includes(status)) {
    if (session.recording.status !== "failed") {
      session.recording.status = "failed";
      session.recording.completedAt = new Date();

      await session.save();
    }

    console.error(
      "Falha na gravação:",
      egressInfo.egressId,
      egressInfo.error || "Erro não especificado."
    );
  }

  // Outros estados não devem encerrar a sessão.
  else {
    return {
      ignored: true,
      message: "Estado Egress ainda não é final."
    };
  }

  // ========================================
  // ENCERRAMENTO SOLICITADO PELO FORMADOR
  // ========================================

  if (
    session.recording.endSessionRequested === true &&
    session.status === "live"
  ) {
    await closeSessionRoom(session);

    console.log(
      "Sala encerrada após finalização do Egress:",
      session.roomName
    );
  }

  return {
    ignored: false,
    recordingStatus: session.recording.status,
    sessionStatus: session.status
  };
}

// ==========================================
// RECEBER EVENTOS DO LIVEKIT
// ==========================================

router.post(
  "/webhook",

  // É obrigatório receber o corpo original.
  // Não utilizar express.json() neste endpoint.
  express.raw({
    type: "application/webhook+json",
    limit: "2mb"
  }),

  async (req, res) => {
    let event;

    // ========================================
    // VALIDAR ASSINATURA
    // ========================================

    try {
      if (!Buffer.isBuffer(req.body)) {
        return res.status(400).json({
          success: false,
          message: "Payload do webhook inválido."
        });
      }

      const authorization = req.get("Authorization");

      if (!authorization) {
        return res.status(401).json({
          success: false,
          message: "Assinatura do webhook não fornecida."
        });
      }

      const receiver = getWebhookReceiver();

      // O SDK recebe o corpo original como texto UTF-8.
      const rawBody = req.body.toString("utf8");

      event = await receiver.receive(
        rawBody,
        authorization
      );

    } catch (error) {
      console.error(
        "Falha na validação do webhook LiveKit:",
        error.message
      );

      return res.status(401).json({
        success: false,
        message: "Não foi possível validar o webhook."
      });
    }

    // ========================================
    // IDENTIFICAR EVENTO
    // ========================================

    try {
      if (!event?.event) {
        return res.status(400).json({
          success: false,
          message: "Evento LiveKit inválido."
        });
      }

      // Só precisamos de processar eventos Egress
      // nesta integração.
      if (event.event !== "egress_ended") {
        return res.status(200).json({
          success: true,
          message: "Evento recebido.",
          event: event.event
        });
      }

      // ======================================
      // PROCESSAR FINALIZAÇÃO DA GRAVAÇÃO
      // ======================================

      const result = await processEgressEnded(
        event.egressInfo
      );

      return res.status(200).json({
        success: true,
        message: result.message ||
          (
            result.recordingStatus === "completed"
              ? "Gravação concluída e processada."
              : "Estado da gravação atualizado."
          ),
        result
      });

    } catch (error) {
      console.error(
        "Erro ao processar evento LiveKit:",
        error.message
      );

      // Erro interno: devolvemos 500 para permitir
      // uma nova tentativa de entrega pelo LiveKit.
      return res.status(500).json({
        success: false,
        message: "Não foi possível processar o evento LiveKit."
      });
    }
  }
);

export default router;
