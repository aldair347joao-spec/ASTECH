import { Router } from "express";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";

import User from "../models/User.js";
import HealthProfessionalApplication from "../models/HealthProfessionalApplication.js";
import HealthProfessional from "../models/HealthProfessional.js";
import HealthSpecialty from "../models/HealthSpecialty.js";

import {
  authenticate,
  authorize
} from "../middleware/auth.js";

const router = Router();

const SUPER_ADMIN_EMAIL = "aldair347joao@gmail.com";

// LIMITES DOS DOCUMENTOS DE CANDIDATURA
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 40 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png"
]);

const submissionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Atingiste o limite de candidaturas. Tenta mais tarde."
  }
});

router.use(authenticate);

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function cleanText(value, maxLength) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

function parseDocuments(input) {
  if (
    !Array.isArray(input) ||
    input.length < 1 ||
    input.length > 4
  ) {
    throw new Error("Anexa entre 1 e 4 documentos.");
  }

  let totalSize = 0;

  const documents = input.map((item) => {
    if (!item || typeof item !== "object") {
      throw new Error("Um dos documentos é inválido.");
    }

    const name = cleanText(item.name, 180)
      .replace(/[\\/\r\n]/g, "_");

    const mimeType = cleanText(
      item.mimeType,
      80
    ).toLowerCase();

    const base64 = typeof item.base64 === "string"
      ? item.base64
      : "";

    if (
      !name ||
      !ALLOWED_MIME_TYPES.has(mimeType)
    ) {
      throw new Error(
        "Formato não permitido. Usa PDF, JPG ou PNG."
      );
    }

    const encoded = base64
      .replace(/^data:[^;]+;base64,/i, "")
      .replace(/\s/g, "");

    if (
      !encoded ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) ||
      encoded.length % 4 !== 0
    ) {
      throw new Error(
        "O conteúdo de um documento está inválido."
      );
    }

    const data = Buffer.from(encoded, "base64");

    if (
      !data.length ||
      data.length > MAX_DOCUMENT_SIZE
    ) {
      throw new Error(
        "Cada documento deve ter no máximo 10 MB."
      );
    }

    const isPdf =
      mimeType === "application/pdf" &&
      data.subarray(0, 5).toString() === "%PDF-";

    const isJpeg =
      mimeType === "image/jpeg" &&
      data[0] === 0xff &&
      data[1] === 0xd8 &&
      data[2] === 0xff;

    const isPng =
      mimeType === "image/png" &&
      data.subarray(0, 8).equals(
        Buffer.from([
          137, 80, 78, 71, 13, 10, 26, 10
        ])
      );

    if (!isPdf && !isJpeg && !isPng) {
      throw new Error(
        "O tipo real do ficheiro não corresponde ao formato indicado."
      );
    }

    totalSize += data.length;

    if (totalSize > MAX_TOTAL_SIZE) {
      throw new Error(
        "O tamanho total dos documentos não pode ultrapassar 40 MB."
      );
    }

    return {
      name,
      mimeType,
      size: data.length,
      data
    };
  });

  return documents;
}

function publicApplication(application) {
  return {
    id: application._id,
    applicantName: application.applicantName,
    applicantEmail: application.applicantEmail,
    phone: application.phone,
    profession: application.profession,
    specialty: application.specialty,
    registrationNumber: application.registrationNumber,
    yearsOfExperience: application.yearsOfExperience,
    motivation: application.motivation,

    documents: (application.documents || []).map(
      (document) => ({
        id: document._id,
        name: document.name,
        mimeType: document.mimeType,
        size: document.size
      })
    ),

    status: application.status,
    reviewedAt: application.reviewedAt,
    reviewNote: application.reviewNote,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt
  };
}

function serializeProfessionalProfile(profile) {
  return {
    id: profile._id,

    publicName: profile.publicName,
    profession: profile.profession,

    specialty: profile.specialty
      ? {
          id: profile.specialty._id,
          name: profile.specialty.name,
          slug: profile.specialty.slug,
          icon: profile.specialty.icon
        }
      : null,

    subSpecialty: profile.subSpecialty,
    biography: profile.biography,
    yearsOfExperience: profile.yearsOfExperience,
    education: profile.education,
    languages: profile.languages,
    consultationModes: profile.consultationModes,
    consultationFee: profile.consultationFee,
    currency: profile.currency,
    province: profile.province,
    city: profile.city,
    profileImageUrl: profile.profileImageUrl,
    isPublished: profile.isPublished,
    status: profile.status
  };
}

// ==========================================
// CONSULTAR A PRÓPRIA CANDIDATURA
// ==========================================

router.get("/my-application", async (req, res) => {
  try {
    const application =
      await HealthProfessionalApplication.findOne({
        applicant: req.user._id
      }).sort({ createdAt: -1 });

    return res.json({
      success: true,
      application: application
        ? publicApplication(application)
        : null
    });

  } catch (error) {
    console.error(
      "Erro ao consultar candidatura:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível consultar a candidatura."
    });
  }
});

// ==========================================
// SUBMETER CANDIDATURA
// ==========================================

router.post(
  "/applications",
  submissionLimiter,
  async (req, res) => {
    try {
      if (req.user.role === "health_professional") {
        return res.status(409).json({
          success: false,
          message: "A tua conta já está habilitada como profissional."
        });
      }

      const phone = cleanText(req.body.phone, 30);
      const profession = cleanText(req.body.profession, 100);
      const specialty = cleanText(req.body.specialty, 120);

      const registrationNumber = cleanText(
        req.body.registrationNumber,
        100
      );

      const motivation = cleanText(
        req.body.motivation,
        2000
      );

      const yearsOfExperience = Number(
        req.body.yearsOfExperience
      );

      if (
        phone.length < 6 ||
        profession.length < 2 ||
        registrationNumber.length < 3 ||
        motivation.length < 20 ||
        !Number.isInteger(yearsOfExperience) ||
        yearsOfExperience < 0 ||
        yearsOfExperience > 70
      ) {
        return res.status(400).json({
          success: false,
          message: "Verifica os campos obrigatórios da candidatura."
        });
      }

      const existingPending =
        await HealthProfessionalApplication.findOne({
          applicant: req.user._id,
          status: "pending"
        });

      if (existingPending) {
        return res.status(409).json({
          success: false,
          message: "Já tens uma candidatura em análise.",
          application: publicApplication(existingPending)
        });
      }

      const documents = parseDocuments(
        req.body.documents
      );

      const application =
        await HealthProfessionalApplication.create({
          applicant: req.user._id,
          applicantName: req.user.name,
          applicantEmail: req.user.email,
          phone,
          profession,
          specialty,
          registrationNumber,
          yearsOfExperience,
          motivation,
          documents
        });

      return res.status(201).json({
        success: true,
        message: "Candidatura enviada. Aguarda a validação do Super Administrador.",
        application: publicApplication(application)
      });

    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "Já existe uma candidatura pendente."
        });
      }

      const validationErrors = [
        "Anexa",
        "Formato",
        "O conteúdo",
        "Cada documento",
        "O tipo real",
        "O tamanho total"
      ];

      if (
        validationErrors.some((prefix) =>
          error.message.startsWith(prefix)
        )
      ) {
        return res.status(400).json({
          success: false,
          message: error.message
        });
      }

      console.error(
        "Erro ao submeter candidatura:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível submeter a candidatura."
      });
    }
  }
);

// ==========================================
// PERFIL DO PROFISSIONAL
// APENAS PROFISSIONAIS APROVADOS
// ==========================================

// CONSULTAR O PRÓPRIO PERFIL

router.get(
  "/my-profile",
  authorize("health_professional"),
  async (req, res) => {
    try {
      const profile = await HealthProfessional.findOne({
        user: req.user._id
      })
        .populate("specialty", "name slug icon")
        .lean();

      if (!profile) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      return res.json({
        success: true,
        profile: serializeProfessionalProfile(profile)
      });

    } catch (error) {
      console.error(
        "Erro ao consultar perfil profissional:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível carregar o perfil."
      });
    }
  }
);

// ==========================================
// ATUALIZAR O PRÓPRIO PERFIL
// ==========================================

router.patch(
  "/my-profile",
  authorize("health_professional"),
  async (req, res) => {
    try {
      const profile = await HealthProfessional.findOne({
        user: req.user._id
      });

      if (!profile) {
        return res.status(404).json({
          success: false,
          message: "Perfil profissional não encontrado."
        });
      }

      const body = req.body || {};
      const updates = {};

      // NOME PÚBLICO

      if (body.publicName !== undefined) {
        const value = cleanText(body.publicName, 120);

        if (value.length < 2) {
          return res.status(400).json({
            success: false,
            message: "Indica um nome público válido."
          });
        }

        updates.publicName = value;
      }

      // ESPECIALIDADE

      if (body.specialty !== undefined) {
        const specialtyId = body.specialty;

        if (!specialtyId) {
          updates.specialty = null;

        } else {
          if (!mongoose.isValidObjectId(specialtyId)) {
            return res.status(400).json({
              success: false,
              message: "Especialidade inválida."
            });
          }

          const specialty = await HealthSpecialty.findOne({
            _id: specialtyId,
            isActive: true
          });

          if (!specialty) {
            return res.status(400).json({
              success: false,
              message: "A especialidade selecionada não está disponível."
            });
          }

          updates.specialty = specialty._id;
        }
      }

      // SUBESPECIALIDADE

      if (body.subSpecialty !== undefined) {
        updates.subSpecialty = cleanText(
          body.subSpecialty,
          120
        );
      }

      // BIOGRAFIA

      if (body.biography !== undefined) {
        updates.biography = cleanText(
          body.biography,
          2500
        );
      }

      // FORMAÇÃO ACADÉMICA

      if (body.education !== undefined) {
        if (
          !Array.isArray(body.education) ||
          body.education.length > 10
        ) {
          return res.status(400).json({
            success: false,
            message: "Podes indicar no máximo 10 formações."
          });
        }

        const education = [];

        for (const item of body.education) {
          if (!item || typeof item !== "object") {
            return res.status(400).json({
              success: false,
              message: "Uma das formações é inválida."
            });
          }

          const institution = cleanText(
            item.institution,
            150
          );

          const qualification = cleanText(
            item.qualification,
            150
          );

          const year =
            item.year === "" ||
            item.year === null ||
            item.year === undefined
              ? null
              : Number(item.year);

          if (
            institution.length < 2 ||
            qualification.length < 2
          ) {
            return res.status(400).json({
              success: false,
              message: "Preenche a instituição e a qualificação."
            });
          }

          if (
            year !== null &&
            (
              !Number.isInteger(year) ||
              year < 1950 ||
              year > new Date().getFullYear() + 5
            )
          ) {
            return res.status(400).json({
              success: false,
              message: "O ano de formação é inválido."
            });
          }

          education.push({
            institution,
            qualification,
            ...(year !== null ? { year } : {})
          });
        }

        updates.education = education;
      }

      // IDIOMAS

      if (body.languages !== undefined) {
        if (
          !Array.isArray(body.languages) ||
          body.languages.length < 1 ||
          body.languages.length > 8
        ) {
          return res.status(400).json({
            success: false,
            message: "Indica entre 1 e 8 idiomas."
          });
        }

        const languages = body.languages.map(
          language => cleanText(language, 40)
        );

        if (languages.some(language => !language)) {
          return res.status(400).json({
            success: false,
            message: "Um dos idiomas é inválido."
          });
        }

        updates.languages = [
          ...new Set(languages)
        ];
      }

      // MODALIDADES DE CONSULTA

      if (body.consultationModes !== undefined) {
        const allowedModes = [
          "online",
          "in_person"
        ];

        if (
          !Array.isArray(body.consultationModes) ||
          body.consultationModes.length < 1 ||
          body.consultationModes.length > 2 ||
          body.consultationModes.some(
            mode => !allowedModes.includes(mode)
          )
        ) {
          return res.status(400).json({
            success: false,
            message: "Seleciona uma modalidade de consulta válida."
          });
        }

        updates.consultationModes = [
          ...new Set(body.consultationModes)
        ];
      }

      // PREÇO DA CONSULTA

      if (body.consultationFee !== undefined) {
        const fee = Number(body.consultationFee);

        if (
          !Number.isFinite(fee) ||
          fee < 0 ||
          fee > 10000000
        ) {
          return res.status(400).json({
            success: false,
            message: "O preço da consulta é inválido."
          });
        }

        updates.consultationFee = fee;
      }

      // PROVÍNCIA

      if (body.province !== undefined) {
        updates.province = cleanText(
          body.province,
          100
        );
      }

      // CIDADE

      if (body.city !== undefined) {
        updates.city = cleanText(
          body.city,
          100
        );
      }

      // IMAGEM DO PERFIL

      if (body.profileImageUrl !== undefined) {
        const imageUrl = cleanText(
          body.profileImageUrl,
          1000
        );

        if (
          imageUrl &&
          !/^https:\/\/[^\s]+$/i.test(imageUrl)
        ) {
          return res.status(400).json({
            success: false,
            message: "A imagem deve utilizar um endereço HTTPS válido."
          });
        }

        updates.profileImageUrl = imageUrl;
      }

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({
          success: false,
          message: "Não foram enviados dados válidos para atualizar."
        });
      }

      // Os campos de credenciação, role,
      // publicação e estado não são alteráveis aqui.

      Object.assign(profile, updates);

      await profile.save();

      await profile.populate(
        "specialty",
        "name slug icon"
      );

      return res.json({
        success: true,
        message: "Perfil profissional atualizado com sucesso.",
        profile: serializeProfessionalProfile(profile)
      });

    } catch (error) {
      console.error(
        "Erro ao atualizar perfil profissional:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível atualizar o perfil."
      });
    }
  }
);

// ==========================================
// A PARTIR DAQUI: APENAS SUPER ADMIN
// ==========================================

router.use(authorize("super_admin"));

// ==========================================
// LISTAR CANDIDATURAS
// ==========================================

router.get("/applications", async (req, res) => {
  try {
    const status = [
      "pending",
      "approved",
      "rejected"
    ].includes(req.query.status)
      ? req.query.status
      : "pending";

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(req.query.limit, 10) || 20
      )
    );

    const [applications, total] = await Promise.all([
      HealthProfessionalApplication.find({ status })
        .select("-documents.data")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      HealthProfessionalApplication.countDocuments({
        status
      })
    ]);

    return res.json({
      success: true,

      applications: applications.map(
        publicApplication
      ),

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error(
      "Erro ao listar candidaturas:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível carregar as candidaturas."
    });
  }
});

// ==========================================
// DESCARREGAR DOCUMENTO PRIVADO
// ==========================================

router.get(
  "/applications/:applicationId/documents/:documentId",
  async (req, res) => {
    try {
      const {
        applicationId,
        documentId
      } = req.params;

      if (
        !mongoose.isValidObjectId(applicationId) ||
        !mongoose.isValidObjectId(documentId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Identificador inválido."
        });
      }

      const application =
        await HealthProfessionalApplication.findById(
          applicationId
        ).select("+documents.data");

      if (!application) {
        return res.status(404).json({
          success: false,
          message: "Candidatura não encontrada."
        });
      }

      const document = application.documents.id(
        documentId
      );

      if (!document) {
        return res.status(404).json({
          success: false,
          message: "Documento não encontrado."
        });
      }

      res.set({
        "Content-Type": document.mimeType,

        "Content-Length": String(
          document.size
        ),

        "Content-Disposition":
          `attachment; filename*=UTF-8''${encodeURIComponent(
            document.name
          )}`,

        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff"
      });

      return res.send(document.data);

    } catch (error) {
      console.error(
        "Erro ao descarregar documento:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível obter o documento."
      });
    }
  }
);

// ==========================================
// FUNÇÃO INTERNA DE APROVAÇÃO/REJEIÇÃO
// ==========================================

async function reviewApplication(
  req,
  res,
  nextStatus
) {
  const { applicationId } = req.params;

  const reviewNote = cleanText(
    req.body.reviewNote,
    1000
  );

  if (!mongoose.isValidObjectId(applicationId)) {
    return res.status(400).json({
      success: false,
      message: "Identificador inválido."
    });
  }

  if (
    nextStatus === "rejected" &&
    reviewNote.length < 5
  ) {
    return res.status(400).json({
      success: false,
      message: "Indica o motivo da rejeição."
    });
  }

  const session = await mongoose.startSession();

  let responseApplication = null;

  try {
    await session.withTransaction(async () => {
      const application =
        await HealthProfessionalApplication.findOne({
          _id: applicationId,
          status: "pending"
        }).session(session);

      if (!application) {
        const error = new Error(
          "A candidatura não existe ou já foi analisada."
        );

        error.status = 409;
        throw error;
      }

      const applicant = await User.findById(
        application.applicant
      ).session(session);

      if (!applicant) {
        const error = new Error(
          "O utilizador associado não existe."
        );

        error.status = 404;
        throw error;
      }

      if (nextStatus === "approved") {
        if (
          applicant.email.toLowerCase() ===
            SUPER_ADMIN_EMAIL ||
          applicant.role === "super_admin" ||
          applicant.role === "admin"
        ) {
          const error = new Error(
            "Esta conta não pode receber esta função por este processo."
          );

          error.status = 409;
          throw error;
        }

        // Impedir duplicação de perfis.

        const existingProfile = await HealthProfessional.findOne({
          $or: [
            { user: applicant._id },
            { application: application._id }
          ]
        }).session(session);

        if (existingProfile) {
          const error = new Error(
            "Já existe um perfil profissional associado a esta conta ou candidatura."
          );

          error.status = 409;
          throw error;
        }

        // Criar perfil profissional automaticamente.

        await HealthProfessional.create(
          [
            {
              user: applicant._id,
              application: application._id,
              publicName: application.applicantName,
              profession: application.profession,
              yearsOfExperience: application.yearsOfExperience,
              isPublished: false,
              status: "active"
            }
          ],
          { session }
        );

        // Atribuir a função profissional.

        applicant.role = "health_professional";

        // Invalidar sessões antigas.

        applicant.sessionVersion =
          (applicant.sessionVersion || 0) + 1;

        await applicant.save({ session });
      }

      application.status = nextStatus;
      application.reviewedBy = req.user._id;
      application.reviewedAt = new Date();
      application.reviewNote = reviewNote;

      await application.save({ session });

      responseApplication = application;
    });

    return res.json({
      success: true,

      message: nextStatus === "approved"
        ? "Profissional aprovado e perfil criado automaticamente. Deve iniciar sessão novamente."
        : "Candidatura rejeitada.",

      application: publicApplication(
        responseApplication
      )
    });

  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      });
    }

    console.error(
      "Erro ao rever candidatura:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível concluir a revisão."
    });

  } finally {
    await session.endSession();
  }
}

// ==========================================
// APROVAR CANDIDATURA
// ==========================================

router.patch(
  "/applications/:applicationId/approve",
  (req, res) =>
    reviewApplication(req, res, "approved")
);

// ==========================================
// REJEITAR CANDIDATURA
// ==========================================

router.patch(
  "/applications/:applicationId/reject",
  (req, res) =>
    reviewApplication(req, res, "rejected")
);

export default router;
