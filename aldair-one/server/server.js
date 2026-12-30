
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { connectDatabase } from "./config/database.js";

// Rotas principais
import servicesRoutes from "./routes/services.js";
import authRoutes from "./routes/auth.js";
import adminRoutes from "./routes/admin.js";
import academyRoutes from "./routes/academy.js";
import centersRoutes from "./routes/centers.js";

// Aulas online e comunicação
import livekitRoutes from "./routes/livekit.js";
import livekitWebhookRoutes from "./routes/livekitWebhook.js";
import livechatRoutes from "./routes/livechat.js";

const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

// Segurança HTTP
app.use(helmet());

// Configuração CORS
const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Permite chamadas sem Origin, como aplicações servidor-servidor.
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = origin.replace(/\/$/, "");

      if (
        allowedOrigins.includes(normalizedOrigin) ||
        (
          process.env.NODE_ENV !== "production" &&
          normalizedOrigin === "http://localhost:5173"
        )
      ) {
        return callback(null, true);
      }

      return callback(
        new Error("Origem não autorizada pelo CORS.")
      );
    },

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS"
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization"
    ]
  })
);

// Webhook LiveKit antes do parser JSON.
// Preserva o processamento próprio das notificações LiveKit.
app.use("/api/livekit", livekitWebhookRoutes);

// Parser JSON.
// Limite de 8 MB para permitir envio de comprovativos.
app.use(
  express.json({
    limit: "8mb"
  })
);

// Página principal da API
app.get("/", (req, res) => {
  res.json({
    success: true,
    name: "ALDAIR ONE API",
    version: "1.0.0",
    message: "One Platform. Multiple Solutions."
  });
});

// Verificação da API
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "healthy",
    service: "aldair-one-server",
    database: "connected"
  });
});

// =====================================================
// AUTENTICAÇÃO
// =====================================================
app.use("/api/auth", authRoutes);

// =====================================================
// ADMINISTRAÇÃO GERAL ALDAIR ONE
// =====================================================
app.use("/api/admin", adminRoutes);

// =====================================================
// ALDAIR ONE ACADEMY
// Cursos, turmas, inscrições e aulas online.
// =====================================================
app.use("/api/academy", academyRoutes);

// =====================================================
// CENTROS DE FORMAÇÃO
// Gestão de centros, mensalidades e comprovativos.
// =====================================================
app.use("/api/centers", centersRoutes);

// =====================================================
// SERVIÇOS TECNOLÓGICOS
// =====================================================
app.use("/api/services", servicesRoutes);

// =====================================================
// AULAS ONLINE - LIVEKIT
// =====================================================
app.use("/api/livekit", livekitRoutes);

// =====================================================
// CHAT E DOCUMENTOS DAS AULAS
// =====================================================
app.use("/api/livechat", livechatRoutes);

// =====================================================
// ROTA NÃO ENCONTRADA
// =====================================================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Rota não encontrada."
  });
});

// =====================================================
// TRATAMENTO GLOBAL DE ERROS
// =====================================================
app.use((error, req, res, next) => {
  console.error(
    "Erro no servidor:",
    error.message
  );

  if (
    error.message ===
    "Origem não autorizada pelo CORS."
  ) {
    return res.status(403).json({
      success: false,
      message: "Origem não autorizada."
    });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "O ficheiro enviado ultrapassa o limite permitido."
    });
  }

  return res.status(500).json({
    success: false,
    message: "Erro interno do servidor."
  });
});

// =====================================================
// INICIALIZAÇÃO DO SERVIDOR
// =====================================================
const PORT = process.env.PORT || 10000;

async function startServer() {
  try {
    await connectDatabase();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(
        `ALDAIR ONE API activa na porta ${PORT}.`
      );
    });
  } catch (error) {
    console.error(
      "Falha ao iniciar ALDAIR ONE:",
      error.message
    );

    process.exit(1);
  }
}

startServer();
