
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import servicesRoutes from "./routes/services.js";
import { connectDatabase } from "./config/database.js";

import authRoutes from "./routes/auth.js";
import adminRoutes from "./routes/admin.js";
import academyRoutes from "./routes/academy.js";
import academyImagesRoutes from "./routes/academyImages.js";

// MULTI-CENTRO — ALDAIR ONE ACADEMY
import centersRoutes from "./routes/centers.js";

import healthProfessionalsRoutes from "./routes/healthProfessionals.js";
import healthProfessionalManagementRoutes from "./routes/healthProfessionalManagement.js";
import healthProfessionalProfileRoutes from "./routes/healthProfessionalProfile.js";
import healthSpecialtiesRoutes from "./routes/healthSpecialties.js";
import healthDirectoryRoutes from "./routes/healthDirectory.js";
import healthAvailabilityRoutes from "./routes/healthAvailability.js";
import healthAppointmentsRoutes from "./routes/healthAppointments.js";
import healthPaymentsRoutes from "./routes/healthPayments.js";
import healthConsultationRoomsRoutes from "./routes/healthConsultationRooms.js";

// TELE SAÚDE — LABORATÓRIO
import healthLaboratoryRoutes from "./routes/healthLaboratory.js";

// TELE SAÚDE — GESTÃO DE FUNÇÕES E PERMISSÕES
import healthAccessRoutes from "./routes/healthAccess.js";

import notificationsRoutes from "./routes/notifications.js";

import companiesRoutes from "./routes/companies.js";
import companyLocationsRoutes from "./routes/companyLocations.js";

import livekitRoutes from "./routes/livekit.js";
import livekitWebhookRoutes from "./routes/livekitWebhook.js";
import livechatRoutes from "./routes/livechat.js";

import inventoryRoutes from "./routes/inventory.js";
import inventoryProductsRoutes from "./routes/inventoryProducts.js";
import inventoryAlertsRoutes from "./routes/inventoryAlerts.js";
import inventoryMovementsRoutes from "./routes/inventoryMovements.js";

const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(helmet());

// ==========================================
// CORS
// ==========================================

const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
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
      "DELETE"
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization"
    ]
  })
);

// ==========================================
// WEBHOOK LIVEKIT
// ==========================================

app.use("/api/livekit", livekitWebhookRoutes);

// ==========================================
// PARSER JSON
// ==========================================

app.use(express.json({ limit: "60mb" }));

// ==========================================
// ROTAS PRINCIPAIS
// ==========================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    name: "ALDAIR ONE API",
    version: "1.0.0",
    message: "One Platform. Multiple Solutions."
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "healthy",
    service: "aldair-one-server",
    database: "connected"
  });
});

// ==========================================
// AUTENTICAÇÃO
// ==========================================

app.use("/api/auth", authRoutes);

// ==========================================
// GESTÃO EMPRESARIAL
// ==========================================

app.use("/api/companies", companiesRoutes);
app.use("/api/company-locations", companyLocationsRoutes);

// ==========================================
// ADMINISTRAÇÃO
// ==========================================

app.use("/api/admin", adminRoutes);

// ==========================================
// ACADEMIA
// ==========================================

app.use("/api/academy", academyRoutes);

// ==========================================
// IMAGENS DA ACADEMY
// ==========================================

app.use("/api/academy-images", academyImagesRoutes);

// ==========================================
// MULTI-CENTRO — ALDAIR ONE ACADEMY
// ==========================================

app.use("/api/centers", centersRoutes);

// ==========================================
// TELE SAÚDE
// ==========================================

// Candidaturas e perfis profissionais
app.use(
  "/api/health-professionals",
  healthProfessionalsRoutes
);

// Gestão administrativa de profissionais
app.use(
  "/api/health-professional-management",
  healthProfessionalManagementRoutes
);

// Fotografia e local de trabalho dos profissionais
app.use(
  "/api/health-professional-profile",
  healthProfessionalProfileRoutes
);

// Especialidades médicas
app.use(
  "/api/health-specialties",
  healthSpecialtiesRoutes
);

// Diretório de profissionais
app.use(
  "/api/health-directory",
  healthDirectoryRoutes
);

// Disponibilidade dos profissionais
app.use(
  "/api/health-availability",
  healthAvailabilityRoutes
);

// Agendamento de consultas
app.use(
  "/api/health-appointments",
  healthAppointmentsRoutes
);

// Pagamentos de consultas
app.use(
  "/api/health-payments",
  healthPaymentsRoutes
);

// Salas privadas de atendimento médico
app.use(
  "/api/health-consultation-rooms",
  healthConsultationRoomsRoutes
);

// Gestão de funções e permissões
app.use(
  "/api/health-access",
  healthAccessRoutes
);

// ==========================================
// LABORATÓRIO ALDAIR ONE
// ==========================================

app.use(
  "/api/health-laboratory",
  healthLaboratoryRoutes
);

// ==========================================
// NOTIFICAÇÕES
// ==========================================

app.use(
  "/api/notifications",
  notificationsRoutes
);

// ==========================================
// SERVIÇOS
// ==========================================

app.use("/api/services", servicesRoutes);

// ==========================================
// VIDEOCONFERÊNCIA LIVEKIT — ACADEMIA
// ==========================================

app.use("/api/livekit", livekitRoutes);

// ==========================================
// CHAT
// ==========================================

app.use("/api/livechat", livechatRoutes);

// ==========================================
// INVENTÁRIO
// ==========================================

app.use("/api/inventory", inventoryRoutes);
app.use("/api/inventory-products", inventoryProductsRoutes);
app.use("/api/inventory-alerts", inventoryAlertsRoutes);
app.use("/api/inventory-movements", inventoryMovementsRoutes);

// ==========================================
// ROTA NÃO ENCONTRADA
// ==========================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Rota não encontrada."
  });
});

// ==========================================
// TRATAMENTO DE ERROS
// ==========================================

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

  return res.status(500).json({
    success: false,
    message: "Erro interno do servidor."
  });
});

// ==========================================
// INICIALIZAÇÃO DO SERVIDOR
// ==========================================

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
