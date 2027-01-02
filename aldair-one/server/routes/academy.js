
import { Router } from "express";
import mongoose from "mongoose";

import Course from "../models/Course.js";
import ClassModel from "../models/Class.js";
import Enrollment from "../models/Enrollment.js";
import PaymentSettings from "../models/PaymentSettings.js";
import LiveSession from "../models/LiveSession.js";
import ClassMaterial from "../models/ClassMaterial.js";
import TrainingCenter from "../models/TrainingCenter.js";
import User from "../models/User.js";

import {
  authenticate,
  authorize
} from "../middleware/auth.js";

import {
  requireActiveCenter,
  getCenterSubscriptionState
} from "../middleware/centerAccess.js";

const router = Router();

const ADMIN_ROLES = ["super_admin", "admin"];
const TEACHING_ROLES = [
  "super_admin",
  "admin",
  "instructor"
];

router.use(authenticate);

// ==========================================
// PAPÉIS E ISOLAMENTO MULTICENTRO
// ==========================================

function isSuperAdmin(user) {
  return user?.role === "super_admin";
}

function isPlatformAdmin(user) {
  return ADMIN_ROLES.includes(user?.role);
}

function isCenterAdmin(user) {
  return user?.role === "center_admin";
}

function isCenterInstructor(user) {
  return user?.role === "center_instructor";
}

// Verifica se o utilizador tem uma associação secundária
// ativa como formador no centro indicado.
function hasCenterInstructorAssignment(user, centerId) {
  if (!user || !validId(centerId)) {
    return false;
  }

  return Array.isArray(user.academyAssignments) &&
    user.academyAssignments.some((assignment) =>
      String(assignment.centerId) === String(centerId) &&
      assignment.role === "center_instructor" &&
      assignment.status === "active"
    );
}

// Reconhece formadores antigos e novos.
// A associação secundária só é válida para o centro indicado.
function isCenterInstructorFor(user, centerId) {
  if (!user || !validId(centerId)) {
    return false;
  }

  const legacyAssignment =
    isCenterInstructor(user) &&
    String(user.centerId || "") === String(centerId);

  return (
    legacyAssignment ||
    hasCenterInstructorAssignment(user, centerId)
  );
}

function isCenterRole(user) {
  return (
    isCenterAdmin(user) ||
    isCenterInstructor(user)
  );
}

function isInstructor(user) {
  return user?.role === "instructor";
}

function isStudent(user) {
  return user?.role === "student";
}

function validId(id) {
  return mongoose.isValidObjectId(id);
}

/**
 * Isolamento dos dados:
 *
 * super_admin:
 *   acesso global.
 *
 * admin/instructor:
 *   apenas recursos da ALDAIR ONE.
 *
 * center_admin/center_instructor:
 *   apenas recursos do seu centro.
 *
 * student:
 *   apenas recursos da plataforma ou
 *   do centro ao qual o recurso pertence,
 *   conforme as permissões da rota.
 */
function scopeFilter(user, baseFilter = {}) {
  if (isSuperAdmin(user)) {
    return { ...baseFilter };
  }

  if (isCenterRole(user)) {
    if (!validId(user.centerId)) {
      return null;
    }

    return {
      ...baseFilter,
      centerId: user.centerId
    };
  }

  return {
    ...baseFilter,
    centerId: null
  };
}

// Verifica a subscrição dos utilizadores de centros.
function centerSubscriptionMiddleware(req, res, next) {
  if (!isCenterRole(req.user)) {
    return next();
  }

  return requireActiveCenter(req, res, next);
}
// Valida a subscrição de um centro pelo seu ID.
// Utilizado quando o formador tem uma associação secundária.
async function validateCenterSubscriptionById(centerId, res) {
  try {
    if (!validId(centerId)) {
      res.status(403).json({
        success: false,
        message: "Centro de formação inválido."
      });
      return false;
    }

    const center = await TrainingCenter.findById(centerId);

    if (!center || center.isArchived) {
      res.status(404).json({
        success: false,
        message: "Centro de formação não encontrado."
      });
      return false;
    }

    const subscription =
      await getCenterSubscriptionState(center);

    if (!subscription.allowed) {
      res.status(403).json({
        success: false,
        code: "CENTER_SUBSCRIPTION_BLOCKED",
        status: subscription.status,
        endsAt: subscription.endsAt || null,
        graceEndsAt: subscription.graceEndsAt || null,
        message:
          subscription.status === "suspended"
            ? "O acesso do centro foi suspenso por falta de renovação da mensalidade."
            : "O centro ainda não tem uma mensalidade ativa."
      });
      return false;
    }

    return true;
  } catch (error) {
    console.error(
      "Erro ao validar subscrição do centro:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Não foi possível validar o acesso do centro."
    });

    return false;
  }
}
// Autoriza formadores associados a centros
// sem alterar o papel principal da conta.
function authorizeCenterTeaching(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Autenticação necessária."
      });
    }

    const roleAllowed = allowedRoles.includes(req.user.role);

    const hasActiveCenterAssignment =
      Array.isArray(req.user.academyAssignments) &&
      req.user.academyAssignments.some(
        (assignment) =>
          assignment.role === "center_instructor" &&
          assignment.status === "active" &&
          validId(assignment.centerId)
      );

    if (!roleAllowed && !hasActiveCenterAssignment) {
      return res.status(403).json({
        success: false,
        message: "Não tens permissão para executar esta operação."
      });
    }

    return next();
  };
}
// ==========================================
// AUTORIZAÇÃO DE TURMAS E CURSOS
// ==========================================

function canManageClass(user, classItem) {
  if (!user || !classItem) {
    return false;
  }

  if (isSuperAdmin(user)) {
    return true;
  }

  if (isCenterAdmin(user)) {
    return (
      validId(user.centerId) &&
      String(classItem.centerId || "") ===
        String(user.centerId)
    );
  }

  // Formadores de centros:
  // só podem gerir as turmas que lhes foram atribuídas.
    if (
    isCenterInstructorFor(
      user,
      classItem.centerId
    )
  ) {
    const assignedInstructorId =
      classItem.instructor?._id ||
      classItem.instructor;

    return (
      String(assignedInstructorId || "") ===
      String(user._id)
    );
  }

  if (isPlatformAdmin(user)) {
    return !classItem.centerId;
  }

  if (isInstructor(user)) {
    return (
      !classItem.centerId &&
      String(classItem.instructor || "") ===
        String(user._id)
    );
  }

  return false;
}

function canManageCourse(user, course) {
  if (!user || !course) {
    return false;
  }

  if (isSuperAdmin(user)) {
    return true;
  }

  if (isCenterAdmin(user)) {
    return (
      validId(user.centerId) &&
      String(course.centerId || "") ===
        String(user.centerId)
    );
  }

  if (isPlatformAdmin(user)) {
    return !course.centerId;
  }

  return false;
}

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

function slugify(value) {
  return value
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function defaultPaymentSettings() {
  return {
    multicaixaExpress: {
      number: "",
      holder: ""
    },
    bfa: {
      holder: "",
      account: "",
      iban: ""
    },
    instructions:
      "Indica o teu nome e o curso na descrição do pagamento."
  };
}

// Retorna os centros cuja subscrição ainda permite acesso.
async function getActiveCenterIds() {
  const centers = await TrainingCenter.find({
    isArchived: { $ne: true },
    status: {
      $in: [
        "active",
        "grace_period",
        "suspended"
      ]
    }
  });

  const activeIds = [];

  for (const center of centers) {
    const subscription =
      await getCenterSubscriptionState(center);

    if (subscription.allowed) {
      activeIds.push(center._id);
    }
  }

  return activeIds;
}


// ==========================================
// CONFIGURAÇÃO DE PAGAMENTOS
// ==========================================

// Consultar dados de pagamento da plataforma ou do centro
router.get("/payment-settings", async (req, res) => {
  try {
        let centerId = null;

    const platformPaymentSettings =
      req.query.scope === "platform";

    if (platformPaymentSettings) {
      centerId = null;
    } else if (req.query.classId) {
      if (!validId(req.query.classId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de turma inválido."
        });
      }

      const classItem = await ClassModel.findById(
        req.query.classId
      )
        .select("centerId course status")
        .lean();

      if (!classItem || classItem.status === "cancelled") {
        return res.status(404).json({
          success: false,
          message: "Turma não encontrada ou indisponível."
        });
      }

      centerId = classItem.centerId || null;

    } else if (req.query.courseId) {
      if (!validId(req.query.courseId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de curso inválido."
        });
      }

      const course = await Course.findById(
        req.query.courseId
      )
        .select("centerId status")
        .lean();

      if (!course || course.status !== "published") {
        return res.status(404).json({
          success: false,
          message: "Curso não encontrado ou indisponível."
        });
      }

      centerId = course.centerId || null;

    } else if (isCenterRole(req.user)) {
      centerId = req.user.centerId;
    }

    // Impede administradores de outros centros
    // e administradores legados de consultar pagamentos alheios.
    if (centerId && isCenterRole(req.user)) {
      if (
        !validId(req.user.centerId) ||
        String(req.user.centerId) !== String(centerId)
      ) {
        return res.status(403).json({
          success: false,
          message: "Não tens acesso aos dados deste centro."
        });
      }
    }

    if (
      centerId &&
      isPlatformAdmin(req.user) &&
      !isSuperAdmin(req.user)
    ) {
      return res.status(403).json({
        success: false,
        message: "Não tens acesso aos dados deste centro."
      });
    }

    if (centerId) {
      const center = await TrainingCenter.findOne({
        _id: centerId,
        isArchived: { $ne: true }
      }).select("paymentSettings subscription status");

      if (!center) {
        return res.status(404).json({
          success: false,
          message: "Centro de formação não encontrado."
        });
      }

      const subscription =
        await getCenterSubscriptionState(center);

      if (!subscription.allowed) {
        return res.status(403).json({
          success: false,
          code: "CENTER_SUBSCRIPTION_BLOCKED",
          message:
            "O centro de formação está temporariamente indisponível."
        });
      }

      return res.json({
  success: true,
  settings: center.paymentSettings || {
    methods: [],
    instructions: ""
  }
});
    }

    const settings = await PaymentSettings.findOne().lean();

    return res.json({
      success: true,
      settings: settings || defaultPaymentSettings()
    });

  } catch (error) {
    console.error(
      "Erro ao consultar dados de pagamento:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível carregar os dados de pagamento."
    });
  }
});

// Guardar dados de pagamento da ALDAIR ONE.
// Os centros gerem os seus dados em /api/centers/me/payment-settings.
router.patch(
  "/payment-settings",
  authorize(...ADMIN_ROLES),
  async (req, res) => {
    try {
      const multicaixaExpress = {
        number: String(
          req.body.multicaixaExpress?.number || ""
        ).trim(),
        holder: String(
          req.body.multicaixaExpress?.holder || ""
        ).trim()
      };

      const bfa = {
        holder: String(
          req.body.bfa?.holder || ""
        ).trim(),
        account: String(
          req.body.bfa?.account || ""
        ).trim(),
        iban: String(
          req.body.bfa?.iban || ""
        ).trim()
      };

      const instructions = String(
        req.body.instructions || ""
      ).trim();

      let settings = await PaymentSettings.findOne();

      if (!settings) {
        settings = new PaymentSettings();
      }

      settings.multicaixaExpress = multicaixaExpress;
      settings.bfa = bfa;
      settings.instructions = instructions;
      settings.updatedBy = req.user._id;

      await settings.save();

      return res.json({
        success: true,
        message: "Dados de pagamento guardados com sucesso.",
        settings
      });

    } catch (error) {
      console.error(
        "Erro ao guardar dados de pagamento:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível guardar os dados de pagamento."
      });
    }
  }
);

// ==========================================
// CURSOS
// ==========================================

// Listar cursos com isolamento por centro
router.get(
  "/courses",
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      let filter = {};

      if (isSuperAdmin(req.user)) {
        if (req.query.status) {
          filter.status = req.query.status;
        }

      } else if (isCenterAdmin(req.user)) {
        if (!validId(req.user.centerId)) {
          return res.status(403).json({
            success: false,
            message: "A conta não está associada a um centro."
          });
        }

        filter.centerId = req.user.centerId;

        if (req.query.status) {
          filter.status = req.query.status;
        }

      } else if (isCenterInstructor(req.user)) {
        if (!validId(req.user.centerId)) {
          return res.status(403).json({
            success: false,
            message: "A conta não está associada a um centro."
          });
        }

        filter.centerId = req.user.centerId;
        filter.status = "published";

      } else if (isPlatformAdmin(req.user)) {
        filter.centerId = null;

        if (req.query.status) {
          filter.status = req.query.status;
        }

      } else {
        filter.status = "published";

        const activeCenterIds =
          await getActiveCenterIds();

        filter.$or = [
          { centerId: null },
          { centerId: { $in: activeCenterIds } }
        ];
      }

      const courses = await Course.find(filter)
        .populate("createdBy", "name email")
        .sort({ createdAt: -1 })
        .lean();

      return res.json({
        success: true,
        courses
      });

    } catch (error) {
      console.error(
        "Erro ao listar cursos:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível carregar os cursos."
      });
    }
  }
);

 // =====================================================
// CATÁLOGO DE CURSOS DE UM CENTRO DE FORMAÇÃO
// =====================================================

router.get(
  "/centers/:centerId/courses",
  async (req, res) => {
    try {
      const { centerId } = req.params;

      if (!validId(centerId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador do centro inválido."
        });
      }

      const center = await TrainingCenter.findOne({
        _id: centerId,
        isArchived: { $ne: true },
        status: {
          $in: ["active", "grace_period"]
        }
      }).select(
        "name province address logoStorageKey status subscription"
      );

      if (!center) {
        return res.status(404).json({
          success: false,
          message: "Centro de formação não encontrado ou indisponível."
        });
      }

      const subscription =
        await getCenterSubscriptionState(center);

      if (!subscription.allowed) {
        return res.status(404).json({
          success: false,
          message: "Este centro não está disponível no momento."
        });
      }

      // Apenas cursos publicados pelo centro.
      const courses = await Course.find({
        centerId: center._id,
        status: "published"
      })
        .select(
  "title slug summary description category level coverImage coverImageStorageKey coverImageMimeType price durationHours status createdAt centerId"
)
        .sort({ createdAt: -1 })
        .lean();

      const courseIds = courses.map(course => course._id);

      // Consultar turmas abertas associadas aos cursos.
      const classes = courseIds.length
        ? await ClassModel.find({
            centerId: center._id,
            course: { $in: courseIds },
            status: "open"
          })
            .select(
  "name description course instructor capacity students modality location startDate endDate timezone schedule status centerId"
)
            .populate("instructor", "name")
            .sort({ startDate: 1 })
            .lean()
        : [];

      const coursesWithClasses = courses.map(course => ({
        ...course,
        classes: classes.filter(
          classItem =>
            String(classItem.course) === String(course._id)
        )
      }));

      return res.json({
        success: true,
        center: {
          _id: center._id,
          name: center.name,
          province: center.province || "",
          address: center.address || "",
          logoUrl: center.logoStorageKey
            ? `/api/academy-images/centers/${center._id}/logo`
            : ""
        },
        total: coursesWithClasses.length,
        courses: coursesWithClasses
      });

    } catch (error) {
      console.error(
        "[ACADEMY DIRECTORY] Erro ao carregar cursos do centro:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível carregar os cursos deste centro."
      });
    }
  }
);

// Consultar curso individual
router.get(
  "/courses/:id",
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de curso inválido."
        });
      }

      const course = await Course.findById(
        req.params.id
      )
        .populate("createdBy", "name")
        .lean();

      if (!course) {
        return res.status(404).json({
          success: false,
          message: "Curso não encontrado."
        });
      }

      // Centro: só pode consultar os seus próprios cursos.
      if (isCenterRole(req.user)) {
        if (
          !validId(req.user.centerId) ||
          String(course.centerId || "") !==
            String(req.user.centerId)
        ) {
          return res.status(403).json({
            success: false,
            message: "Não tens acesso a este curso."
          });
        }
      }

      // Admin legado: apenas cursos da ALDAIR ONE.
      else if (
        isPlatformAdmin(req.user) &&
        !isSuperAdmin(req.user) &&
        course.centerId
      ) {
        return res.status(403).json({
          success: false,
          message: "Não tens acesso a este curso."
        });
      }

      // Alunos e outros utilizadores só consultam
      // cursos publicados e centros com subscrição válida.
      else if (
        !isSuperAdmin(req.user) &&
        course.centerId
      ) {
        const center = await TrainingCenter.findOne({
          _id: course.centerId,
          isArchived: { $ne: true }
        });

        if (!center) {
          return res.status(404).json({
            success: false,
            message: "Este curso não está disponível."
          });
        }

        const subscription =
          await getCenterSubscriptionState(center);

        if (!subscription.allowed) {
          return res.status(404).json({
            success: false,
            message: "Este curso não está disponível."
          });
        }
      }

      if (
        course.status !== "published" &&
        !isPlatformAdmin(req.user) &&
        !isCenterAdmin(req.user) &&
        !isSuperAdmin(req.user)
      ) {
        return res.status(403).json({
          success: false,
          message: "Este curso ainda não está disponível."
        });
      }

      return res.json({
        success: true,
        course
      });

    } catch (error) {
      console.error(
        "Erro ao consultar curso:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível consultar o curso."
      });
    }
  }
);

// Criar curso
router.post(
  "/courses",
  authorize(...ADMIN_ROLES, "center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      const {
        title,
        summary,
        description,
        category,
        level,
        coverImage,
        price,
        durationHours,
        modules
      } = req.body;

      if (!title || !category) {
        return res.status(400).json({
          success: false,
          message: "O título e a categoria são obrigatórios."
        });
      }

      const slug = slugify(title);

      // O centro é sempre determinado pela sessão.
      // Nunca confiar num centerId enviado pelo frontend.
      const centerId = isCenterAdmin(req.user)
        ? req.user.centerId
        : null;

      if (
        isCenterAdmin(req.user) &&
        !validId(centerId)
      ) {
        return res.status(403).json({
          success: false,
          message: "A conta não está associada a um centro válido."
        });
      }

      const existing = await Course.findOne({
        slug,
        centerId
      });

      if (existing) {
        return res.status(409).json({
          success: false,
          message:
            "Já existe um curso com este título neste âmbito."
        });
      }

      const course = await Course.create({
        title,
        slug,
        summary,
        description,
        category,
        level,
        coverImage,
        price,
        durationHours,
        modules,
        centerId,
        status: "draft",
        createdBy: req.user._id
      });

      return res.status(201).json({
        success: true,
        message: "Curso criado com sucesso.",
        course
      });

    } catch (error) {
      console.error(
        "Erro ao criar curso:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível criar o curso."
      });
    }
  }
);

// Atualizar curso
router.patch(
  "/courses/:id",
  authorize(...ADMIN_ROLES, "center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de curso inválido."
        });
      }

      const allowedFields = [
        "title",
        "summary",
        "description",
        "category",
        "level",
        "coverImage",
        "price",
        "durationHours",
        "modules"
      ];

      const updates = {};

      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      }

      if (updates.title) {
        updates.slug = slugify(updates.title);
      }

      const filter = scopeFilter(req.user, {
        _id: req.params.id
      });

      if (!filter) {
        return res.status(403).json({
          success: false,
          message: "A conta não está associada a um centro."
        });
      }

      const course = await Course.findOneAndUpdate(
        filter,
        { $set: updates },
        {
          new: true,
          runValidators: true
        }
      );

      if (!course) {
        return res.status(404).json({
          success: false,
          message: "Curso não encontrado neste âmbito."
        });
      }

      return res.json({
        success: true,
        message: "Curso atualizado com sucesso.",
        course
      });

    } catch (error) {
      console.error(
        "Erro ao atualizar curso:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível atualizar o curso."
      });
    }
  }
);

// Publicar, arquivar ou retirar curso de publicação
router.patch(
  "/courses/:id/status",
  authorize(...ADMIN_ROLES, "center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de curso inválido."
        });
      }

      const { status } = req.body;

      if (!["draft", "published", "archived"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Estado do curso inválido."
        });
      }

      const filter = scopeFilter(req.user, {
        _id: req.params.id
      });

      if (!filter) {
        return res.status(403).json({
          success: false,
          message: "A conta não está associada a um centro."
        });
      }

      const course = await Course.findOneAndUpdate(
        filter,
        { $set: { status } },
        {
          new: true,
          runValidators: true
        }
      );

      if (!course) {
        return res.status(404).json({
          success: false,
          message: "Curso não encontrado neste âmbito."
        });
      }

      return res.json({
        success: true,
        message: "Estado do curso atualizado.",
        course
      });

    } catch (error) {
      console.error(
        "Erro ao alterar curso:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível alterar o curso."
      });
    }
  }
);

// Eliminar curso
router.delete(
  "/courses/:id",
  authorize(...ADMIN_ROLES, "center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de curso inválido."
        });
      }

      const filter = scopeFilter(req.user, {
        _id: req.params.id
      });

      if (!filter) {
        return res.status(403).json({
          success: false,
          message: "A conta não está associada a um centro."
        });
      }

      const course = await Course.findOne(filter);

      if (!course) {
        return res.status(404).json({
          success: false,
          message: "Curso não encontrado neste âmbito."
        });
      }

      const centerFilter = {
        centerId: course.centerId || null
      };

      const [classesCount, enrollmentsCount] =
        await Promise.all([
          ClassModel.countDocuments({
            course: course._id,
            ...centerFilter
          }),
          Enrollment.countDocuments({
            course: course._id,
            ...centerFilter
          })
        ]);

      if (
        classesCount > 0 ||
        enrollmentsCount > 0
      ) {
        return res.status(409).json({
          success: false,
          message:
            "Este curso possui turmas ou inscrições associadas. Arquiva-o para preservar o histórico."
        });
      }

      await course.deleteOne();

      return res.json({
        success: true,
        message: "Curso eliminado com sucesso."
      });

    } catch (error) {
      console.error(
        "Erro ao eliminar curso:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível eliminar o curso."
      });
    }
  }
);


 // ==========================================
 // TURMAS
 // ==========================================

 // Listar turmas com isolamento por centro
 router.get(
   "/classes",
   centerSubscriptionMiddleware,
   async (req, res) => {
     try {
       let filter = {};

       if (isSuperAdmin(req.user)) {
         if (req.query.status) {
           filter.status = req.query.status;
         }

       } else if (isCenterAdmin(req.user)) {
         if (!validId(req.user.centerId)) {
           return res.status(403).json({
             success: false,
             message: "A conta não está associada a um centro."
           });
         }

         filter.centerId = req.user.centerId;

         if (req.query.status) {
           filter.status = req.query.status;
         }

       } else if (
  isCenterInstructor(req.user) ||
  (
    Array.isArray(req.user.academyAssignments) &&
    req.user.academyAssignments.some(
      (assignment) =>
        assignment.role === "center_instructor" &&
        assignment.status === "active" &&
        validId(assignment.centerId)
    )
  )
) {
  const assignedCenterIds = [
    ...(isCenterInstructor(req.user) && validId(req.user.centerId)
      ? [String(req.user.centerId)]
      : []),
    ...(req.user.academyAssignments || [])
      .filter(
        (assignment) =>
          assignment.role === "center_instructor" &&
          assignment.status === "active" &&
          validId(assignment.centerId)
      )
      .map((assignment) => String(assignment.centerId))
  ];

  filter.centerId = {
    $in: [...new Set(assignedCenterIds)]
  };

  filter.instructor = req.user._id;

  if (req.query.status) {
    filter.status = req.query.status;
  }

       } else if (isPlatformAdmin(req.user)) {
         filter.centerId = null;

         if (req.query.status) {
           filter.status = req.query.status;
         }

       } else if (isInstructor(req.user)) {
         filter.centerId = null;
         filter.instructor = req.user._id;

       } else if (isStudent(req.user)) {
         const enrollments = await Enrollment.find({
           student: req.user._id,
           status: { $ne: "cancelled" }
         })
           .select("class centerId")
           .lean();

         const enrolledClassIds = enrollments.map(
           item => item.class
         );

         const activeCenterIds =
           await getActiveCenterIds();

         filter = {
           $or: [
             {
               status: "open",
               $or: [
                 { centerId: null },
                 { centerId: { $in: activeCenterIds } }
               ]
             },
             {
               _id: { $in: enrolledClassIds }
             }
           ]
         };

       } else {
         return res.status(403).json({
           success: false,
           message: "Não tens autorização para consultar as turmas."
         });
       }

       const classes = await ClassModel.find(filter)
  .populate(
    "course",
    "title slug category level price centerId"
  )
  .populate("instructor", "name email")
  .populate("students", "name email")
  .sort({ startDate: 1 })
  .lean();

       return res.json({
         success: true,
         classes
       });

     } catch (error) {
       console.error(
         "Erro ao listar turmas:",
         error.message
       );

       return res.status(500).json({
         success: false,
         message: "Não foi possível carregar as turmas."
       });
     }
   }
 );

 // ==========================================
 // GESTÃO DE ALUNOS DA TURMA
 // ==========================================

 router.get(
   "/classes/:id/roster",
   centerSubscriptionMiddleware,
   async (req, res) => {
     try {
       const classId = req.params.id;

       if (!validId(classId)) {
         return res.status(400).json({
           success: false,
           message: "Identificador de turma inválido."
         });
       }

       const classItem = await ClassModel.findById(classId)
         .populate("course", "title category level")
         .populate("instructor", "name email")
         .lean();

       if (!classItem) {
         return res.status(404).json({
           success: false,
           message: "Turma não encontrada."
         });
       }

       if (!canManageClass(req.user, classItem)) {
         return res.status(403).json({
           success: false,
           message: "Não tens autorização para consultar esta turma."
         });
       }

       const enrollments = await Enrollment.find({
         class: classItem._id,
         centerId: classItem.centerId || null
       })
         .populate("student", "name email")
         .sort({ enrolledAt: -1 })
         .lean();

       const activeEnrollments = enrollments.filter(
         item => item.status === "active"
       );

       const pendingEnrollments = enrollments.filter(
         item => item.status === "pending"
       );

       const completedEnrollments = enrollments.filter(
         item => item.status === "completed"
       );

       const cancelledEnrollments = enrollments.filter(
         item => item.status === "cancelled"
       );

       return res.json({
         success: true,

         class: {
           ...classItem,

           statistics: {
             capacity: classItem.capacity,
             active: activeEnrollments.length,
             pending: pendingEnrollments.length,
             completed: completedEnrollments.length,
             cancelled: cancelledEnrollments.length,
             available: Math.max(
               0,
               classItem.capacity - activeEnrollments.length
             )
           }
         },

         enrollments
       });

     } catch (error) {
       console.error(
         "Erro ao consultar alunos da turma:",
         error.message
       );

       return res.status(500).json({
         success: false,
         message: "Não foi possível carregar os alunos da turma."
       });
     }
   }
 );

 // ==========================================
 // GESTÃO DE FORMADORES DO CENTRO
 // ==========================================

// Pesquisar utilizadores já registados.
router.get(
  "/center-available-users",
  authorize("center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      const centerId = req.user.centerId;
      const search = String(req.query.search || "").trim();

      if (!validId(centerId)) {
        return res.status(403).json({
          success: false,
          message: "Centro inválido."
        });
      }

      if (search.length < 2) {
        return res.json({
          success: true,
          users: []
        });
      }

      const escapedSearch = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      const searchRegex = new RegExp(escapedSearch, "i");

      const users = await User.find({
        isActive: true,
        role: {
          $in: ["student", "client", "user", "instructor"]
        },
        $or: [
          { name: searchRegex },
          { email: searchRegex }
        ],
        academyAssignments: {
          $not: {
            $elemMatch: {
              centerId,
              role: "center_instructor",
              status: "active"
            }
          }
        }
      })
        .select("_id name email role")
        .sort({ name: 1 })
        .limit(30)
        .lean();

      return res.json({
        success: true,
        users
      });
    } catch (error) {
      console.error(
        "Erro ao pesquisar utilizadores para formadores:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível pesquisar utilizadores."
      });
    }
  }
);

// Associar utilizador existente como formador.
router.post(
  "/center-instructors/:userId",
  authorize("center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      const centerId = req.user.centerId;
      const { userId } = req.params;

      if (!validId(centerId) || !validId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Identificadores inválidos."
        });
      }

      if (String(userId) === String(req.user._id)) {
        return res.status(400).json({
          success: false,
          message: "Não podes associar a tua própria conta como formador."
        });
      }

      const user = await User.findOne({
        _id: userId,
        isActive: true,
        role: {
          $in: ["student", "client", "user", "instructor"]
        }
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Utilizador não encontrado ou não elegível."
        });
      }

      const alreadyAssigned = user.academyAssignments?.some(
        (assignment) =>
          String(assignment.centerId) === String(centerId) &&
          assignment.role === "center_instructor" &&
          assignment.status === "active"
      );

      if (alreadyAssigned) {
        return res.status(409).json({
          success: false,
          message: "Este utilizador já é formador deste centro."
        });
      }

      await User.updateOne(
        {
          _id: userId,
          isActive: true,
          academyAssignments: {
            $not: {
              $elemMatch: {
                centerId,
                role: "center_instructor",
                status: "active"
              }
            }
          }
        },
        {
          $push: {
            academyAssignments: {
              centerId,
              role: "center_instructor",
              status: "active",
              assignedBy: req.user._id,
              assignedAt: new Date(),
              revokedAt: null
            }
          }
        }
      );

      const updatedUser = await User.findById(userId)
        .select("_id name email academyAssignments")
        .lean();

      const activeAssignment = updatedUser?.academyAssignments?.find(
        (assignment) =>
          String(assignment.centerId) === String(centerId) &&
          assignment.role === "center_instructor" &&
          assignment.status === "active"
      );

      if (!activeAssignment) {
        return res.status(409).json({
          success: false,
          message: "Não foi possível concluir a associação."
        });
      }

      return res.status(201).json({
        success: true,
        message: "Formador associado ao centro com sucesso.",
        instructor: {
          _id: updatedUser._id,
          name: updatedUser.name,
          email: updatedUser.email
        }
      });
    } catch (error) {
      console.error(
        "Erro ao associar formador:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível associar o formador."
      });
    }
  }
);

// Listar formadores associados ao centro.
router.get(
  "/center-instructors",
  authorize("center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      const centerId = req.user.centerId;

      if (!validId(centerId)) {
        return res.status(403).json({
          success: false,
          message: "A conta não está associada a um centro válido."
        });
      }

      const instructors = await User.find({
        isActive: true,
        $or: [
          {
            role: "center_instructor",
            centerId
          },
          {
            academyAssignments: {
              $elemMatch: {
                centerId,
                role: "center_instructor",
                status: "active"
              }
            }
          }
        ]
      })
        .select("_id name email role")
        .sort({ name: 1 })
        .lean();

      return res.json({
        success: true,
        instructors
      });
    } catch (error) {
      console.error(
        "Erro ao carregar formadores do centro:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível carregar os formadores do centro."
      });
    }
  }
);

// Revogar associação sem apagar a conta do utilizador.
router.delete(
  "/center-instructors/:userId",
  authorize("center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      const centerId = req.user.centerId;
      const { userId } = req.params;

      if (!validId(centerId) || !validId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Identificadores inválidos."
        });
      }

      const result = await User.updateOne(
        {
          _id: userId,
          academyAssignments: {
            $elemMatch: {
              centerId,
              role: "center_instructor",
              status: "active"
            }
          }
        },
        {
          $set: {
            "academyAssignments.$.status": "revoked",
            "academyAssignments.$.revokedAt": new Date()
          }
        }
      );

      if (!result.modifiedCount) {
        return res.status(404).json({
          success: false,
          message: "Associação ativa não encontrada."
        });
      }

      return res.json({
        success: true,
        message: "Associação de formador revogada com sucesso."
      });
    } catch (error) {
      console.error(
        "Erro ao revogar formador:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível revogar a associação."
      });
    }
  }
);

 // ==========================================
 // CRIAR TURMA
 // ==========================================

 router.post(
   "/classes",
   authorize(...ADMIN_ROLES, "center_admin"),
   centerSubscriptionMiddleware,
   async (req, res) => {
     try {
       const {
         name,
         description,
         course,
         instructor,
         capacity,
         modality,
         location,
         startDate,
         endDate,
         timezone,
         schedule
       } = req.body;

       if (
         !name ||
         !validId(course) ||
         !validId(instructor) ||
         !startDate ||
         !endDate
       ) {
         return res.status(400).json({
           success: false,
           message: "Preenche os dados obrigatórios da turma."
         });
       }

       const centerId = isCenterAdmin(req.user)
         ? req.user.centerId
         : null;

       if (
         isCenterAdmin(req.user) &&
         !validId(centerId)
       ) {
         return res.status(403).json({
           success: false,
           message: "A conta não está associada a um centro válido."
         });
       }

       const courseExists = await Course.findOne({
         _id: course,
         status: "published",
         centerId
       });

       if (!courseExists) {
         return res.status(400).json({
           success: false,
           message:
             "O curso não existe, não está publicado ou não pertence a este âmbito."
         });
       }

       
let instructorExists = null;

if (isCenterAdmin(req.user)) {
  instructorExists = await User.findOne({
    _id: instructor,
    isActive: true,
    $or: [
      {
        role: "center_instructor",
        centerId
      },
      {
        academyAssignments: {
          $elemMatch: {
            centerId,
            role: "center_instructor",
            status: "active"
          }
        }
      }
    ]
  });
} else if (isSuperAdmin(req.user)) {
  instructorExists = await User.findOne({
    _id: instructor,
    isActive: true,
    role: {
      $in: ["instructor", "center_instructor"]
    }
  });
} else {
  instructorExists = await User.findOne({
    _id: instructor,
    isActive: true,
    role: "instructor",
    centerId: null
  });
}


       if (!instructorExists) {
         return res.status(400).json({
           success: false,
           message:
             "Formador inválido, inativo ou não associado a este âmbito."
         });
       }

       const classItem = await ClassModel.create({
         name,
         description,
         course: courseExists._id,
         centerId,
         instructor: instructorExists._id,
         capacity,
         modality,
         location,
         startDate,
         endDate,
         timezone,
         schedule,
         status: "draft",
         createdBy: req.user._id
       });

       return res.status(201).json({
         success: true,
         message: "Turma criada com sucesso.",
         class: classItem
       });

     } catch (error) {
       console.error(
         "Erro ao criar turma:",
         error.message
       );

       return res.status(500).json({
         success: false,
         message: "Não foi possível criar a turma."
       });
     }
   }
 );

 // ==========================================
 // ATUALIZAR TURMA
 // ==========================================

 router.patch(
   "/classes/:id",
   authorize(...ADMIN_ROLES, "center_admin"),
   centerSubscriptionMiddleware,
   async (req, res) => {
     try {
       if (!validId(req.params.id)) {
         return res.status(400).json({
           success: false,
           message: "Identificador de turma inválido."
         });
       }

       const allowedFields = [
         "name",
         "description",
         "instructor",
         "capacity",
         "modality",
         "location",
         "startDate",
         "endDate",
         "timezone",
         "schedule"
       ];

       const updates = {};

       for (const field of allowedFields) {
         if (req.body[field] !== undefined) {
           updates[field] = req.body[field];
         }
       }

       const filter = scopeFilter(req.user, {
         _id: req.params.id
       });

       if (!filter) {
         return res.status(403).json({
           success: false,
           message: "A conta não está associada a um centro."
         });
       }

       const existingClass = await ClassModel.findOne(filter);

       if (!existingClass) {
         return res.status(404).json({
           success: false,
           message: "Turma não encontrada neste âmbito."
         });
       }

       if (updates.instructor !== undefined) {
         if (!validId(updates.instructor)) {
           return res.status(400).json({
             success: false,
             message: "Identificador de formador inválido."
           });
         }

         const instructorFilter = {
           _id: updates.instructor,
           isActive: true
         };

         if (isCenterAdmin(req.user)) {
           instructorFilter.role = "center_instructor";
           instructorFilter.centerId = req.user.centerId;
         } else if (isSuperAdmin(req.user)) {
           instructorFilter.role = {
             $in: ["instructor", "center_instructor"]
           };
         } else {
           instructorFilter.role = "instructor";
           instructorFilter.centerId = null;
         }

         const instructorExists = await User.findOne(
           instructorFilter
         );

         if (!instructorExists) {
           return res.status(400).json({
             success: false,
             message:
               "Formador inválido ou não associado a este âmbito."
           });
         }
       }

       const classItem = await ClassModel.findOneAndUpdate(
         filter,
         { $set: updates },
         {
           new: true,
           runValidators: true
         }
       );

       if (!classItem) {
         return res.status(404).json({
           success: false,
           message: "Turma não encontrada neste âmbito."
         });
       }

       return res.json({
         success: true,
         message: "Turma atualizada com sucesso.",
         class: classItem
       });

     } catch (error) {
       console.error(
         "Erro ao atualizar turma:",
         error.message
       );

       return res.status(500).json({
         success: false,
         message: "Não foi possível atualizar a turma."
       });
     }
   }
 );

 // ==========================================
 // ALTERAR ESTADO DA TURMA
 // ==========================================

 router.patch(
   "/classes/:id/status",
   authorize(...ADMIN_ROLES, "center_admin"),
   centerSubscriptionMiddleware,
   async (req, res) => {
     try {
       if (!validId(req.params.id)) {
         return res.status(400).json({
           success: false,
           message: "Identificador de turma inválido."
         });
       }

       const allowedStatuses = [
         "draft",
         "open",
         "in_progress",
         "completed",
         "cancelled"
       ];

       if (!allowedStatuses.includes(req.body.status)) {
         return res.status(400).json({
           success: false,
           message: "Estado da turma inválido."
         });
       }

       const filter = scopeFilter(req.user, {
         _id: req.params.id
       });

       if (!filter) {
         return res.status(403).json({
           success: false,
           message: "A conta não está associada a um centro."
         });
       }

       const classItem = await ClassModel.findOneAndUpdate(
         filter,
         { $set: { status: req.body.status } },
         {
           new: true,
           runValidators: true
         }
       );

       if (!classItem) {
         return res.status(404).json({
           success: false,
           message: "Turma não encontrada neste âmbito."
         });
       }

       return res.json({
         success: true,
         message: "Estado da turma atualizado.",
         class: classItem
       });

     } catch (error) {
       console.error(
         "Erro ao alterar turma:",
         error.message
       );

       return res.status(500).json({
         success: false,
         message: "Não foi possível alterar o estado da turma."
       });
     }
   }
 );

 // ==========================================
 // ELIMINAR TURMA
 // ==========================================

 router.delete(
   "/classes/:id",
   authorize(
     ...TEACHING_ROLES,
     "center_admin",
     "center_instructor"
   ),
   centerSubscriptionMiddleware,
   async (req, res) => {
     try {
       if (!validId(req.params.id)) {
         return res.status(400).json({
           success: false,
           message: "Identificador de turma inválido."
         });
       }

       const classItem = await ClassModel.findById(
         req.params.id
       );

       if (!classItem) {
         return res.status(404).json({
           success: false,
           message: "Turma não encontrada."
         });
       }

       if (!canManageClass(req.user, classItem)) {
         return res.status(403).json({
           success: false,
           message: "Não tens autorização para eliminar esta turma."
         });
       }

       if (
         isInstructor(req.user) ||
         isCenterInstructor(req.user)
       ) {
         return res.status(403).json({
           success: false,
           message: "Apenas administradores podem eliminar turmas."
         });
       }

       const centerId = classItem.centerId || null;

       const [enrollmentsCount, sessionsCount, materialsCount] =
         await Promise.all([
           Enrollment.countDocuments({
             class: classItem._id,
             centerId
           }),
           LiveSession.countDocuments({
             class: classItem._id,
             centerId
           }),
           ClassMaterial.countDocuments({
             class: classItem._id,
             centerId
           })
         ]);

       if (
         enrollmentsCount > 0 ||
         sessionsCount > 0 ||
         materialsCount > 0
       ) {
         return res.status(409).json({
           success: false,
           message:
             "Esta turma possui inscrições, aulas ou materiais associados. Cancela-a ou mantém o histórico."
         });
       }

       await classItem.deleteOne();

       return res.json({
         success: true,
         message: "Turma eliminada com sucesso."
       });

     } catch (error) {
       console.error(
         "Erro ao eliminar turma:",
         error.message
       );

       return res.status(500).json({
         success: false,
         message: "Não foi possível eliminar a turma."
       });
     }
   }
 );

 
// ==========================================
// INSCRIÇÕES
// ==========================================

// Inscrever aluno numa turma
router.post(
  "/classes/:id/enroll",
  authorize("student"),
  async (req, res) => {
    try {
      const classId = req.params.id;

      if (!validId(classId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de turma inválido."
        });
      }

      const classItem = await ClassModel.findById(classId)
        .populate("course");

      if (!classItem || classItem.status !== "open") {
        return res.status(404).json({
          success: false,
          message: "Esta turma não está disponível para inscrições."
        });
      }

      if (!classItem.course) {
        return res.status(404).json({
          success: false,
          message: "O curso associado a esta turma não foi encontrado."
        });
      }

      const course = classItem.course;
      const centerId = classItem.centerId || null;
      const courseCenterId = course.centerId || null;

      // Garantir que o curso e a turma pertencem ao mesmo âmbito.
      if (
        String(centerId || "") !==
        String(courseCenterId || "")
      ) {
        return res.status(409).json({
          success: false,
          message:
            "A turma e o curso apresentam uma associação de centro inconsistente."
        });
      }

      // Validar a subscrição e os pagamentos do centro.
let centerPaymentSettings = null;

if (centerId) {
  const center = await TrainingCenter.findById(centerId);

  if (!center || center.isArchived) {
    return res.status(403).json({
      success: false,
      message:
        "O centro de formação está temporariamente indisponível."
    });
  }

  const subscription =
    await getCenterSubscriptionState(center);

  if (!subscription.allowed) {
    return res.status(403).json({
      success: false,
      code: "CENTER_SUBSCRIPTION_BLOCKED",
      message:
        "As inscrições estão temporariamente suspensas neste centro."
    });
  }

  centerPaymentSettings =
    center.paymentSettings || {
      methods: [],
      instructions: ""
    };
}

      const coursePrice = Number(
        course.price?.amount || 0
      );

      const isFree = coursePrice <= 0;

      const existingEnrollment = await Enrollment.findOne({
        student: req.user._id,
        class: classItem._id,
        centerId
      });

      if (
        existingEnrollment &&
        existingEnrollment.status !== "cancelled"
      ) {
        return res.status(409).json({
          success: false,
          message:
            existingEnrollment.status === "pending"
              ? "Já tens uma inscrição pendente de confirmação."
              : "Já estás inscrito nesta turma."
        });
      }

      // Verificar a capacidade da turma.
      const occupiedSeats = new Set(
        (classItem.students || []).map(student =>
          student.toString()
        )
      );

      if (
        Number(classItem.capacity || 0) > 0 &&
        occupiedSeats.size >= Number(classItem.capacity) &&
        !occupiedSeats.has(req.user._id.toString())
      ) {
        return res.status(409).json({
          success: false,
          message: "Esta turma já atingiu a sua capacidade."
        });
      }

      let paymentData;

      if (isFree) {
        paymentData = {
          status: "not_required",
          amount: 0,
          currency: course.price?.currency || "AOA",
          method: null
        };
      } else {
        const {
          paymentConfirmed,
          paymentMethod,
          proof
        } = req.body || {};

        if (paymentConfirmed !== true) {
          return res.status(400).json({
            success: false,
            message: "Confirma que já realizaste o pagamento."
          });
        }

        let selectedPaymentMethod = null;

if (centerId) {
  const configuredMethods = Array.isArray(
    centerPaymentSettings?.methods
  )
    ? centerPaymentSettings.methods
    : [];

  selectedPaymentMethod = configuredMethods.find(
    (method) =>
      String(method._id) === String(paymentMethod) &&
      method.active !== false
  );

  if (!selectedPaymentMethod) {
    return res.status(400).json({
      success: false,
      message:
        "O método seleccionado não está disponível neste centro. Actualiza a página e tenta novamente."
    });
  }

} else {
  const allowedMethods = [
    "multicaixa_express",
    "bfa_transfer"
  ];

  if (!allowedMethods.includes(paymentMethod)) {
    return res.status(400).json({
      success: false,
      message: "Selecciona um método de pagamento válido."
    });
  }
}

        if (
          !proof ||
          !proof.originalName ||
          !proof.mimeType ||
          !proof.data
        ) {
          return res.status(400).json({
            success: false,
            message: "Anexa o comprovativo do pagamento."
          });
        }

        const allowedTypes = [
          "application/pdf",
          "image/jpeg",
          "image/png"
        ];

        if (!allowedTypes.includes(proof.mimeType)) {
          return res.status(400).json({
            success: false,
            message: "Formato inválido. Envia PDF, JPG ou PNG."
          });
        }

        const base64Data = String(proof.data)
          .replace(/^data:[^;]+;base64,/, "")
          .replace(/\s/g, "");

        if (
          !base64Data ||
          !/^[A-Za-z0-9+/]*={0,2}$/.test(base64Data)
        ) {
          return res.status(400).json({
            success: false,
            message: "O ficheiro enviado não é válido."
          });
        }

        const fileBuffer = Buffer.from(
          base64Data,
          "base64"
        );

        const maxFileSize = 5 * 1024 * 1024;

        if (
          fileBuffer.length === 0 ||
          fileBuffer.length > maxFileSize
        ) {
          return res.status(400).json({
            success: false,
            message:
              "O comprovativo não pode ultrapassar 5 MB."
          });
        }

        // Validar a assinatura real do ficheiro.
        const isPDF =
          fileBuffer.subarray(0, 5).toString() === "%PDF-";

        const isJPEG =
          fileBuffer.length >= 3 &&
          fileBuffer[0] === 0xFF &&
          fileBuffer[1] === 0xD8 &&
          fileBuffer[2] === 0xFF;

        const isPNG =
          fileBuffer.length >= 8 &&
          fileBuffer.subarray(0, 8).equals(
            Buffer.from([
              0x89, 0x50, 0x4E, 0x47,
              0x0D, 0x0A, 0x1A, 0x0A
            ])
          );

        const validFile =
          (proof.mimeType === "application/pdf" && isPDF) ||
          (proof.mimeType === "image/jpeg" && isJPEG) ||
          (proof.mimeType === "image/png" && isPNG);

        if (!validFile) {
          return res.status(400).json({
            success: false,
            message:
              "O conteúdo do ficheiro não corresponde ao formato indicado."
          });
        }

        const originalName = String(proof.originalName)
          .split(/[\\/]/)
          .pop()
          .slice(0, 180);

        paymentData = {
  status: "pending",
  amount: coursePrice,
  currency: course.price?.currency || "AOA",

  method: centerId
    ? String(selectedPaymentMethod._id)
    : paymentMethod,

  methodName: centerId
    ? selectedPaymentMethod.name
    : (
        paymentMethod === "multicaixa_express"
          ? "MULTICAIXA Express"
          : "Transferência bancária — BFA"
      ),

  proof: {
    originalName,
    mimeType: proof.mimeType,
    size: fileBuffer.length,
    data: fileBuffer.toString("base64"),
    submittedAt: new Date(),
    reviewStatus: "pending",
    reviewedAt: null,
    reviewedBy: null,
    rejectionReason: ""
  }
};
      }

      const enrollmentData = {
        centerId,
        student: req.user._id,
        course: course._id,
        class: classItem._id,
        status: isFree ? "active" : "pending",
        payment: paymentData
      };

      let enrollment;

      if (existingEnrollment) {
        existingEnrollment.centerId = centerId;
        existingEnrollment.status = enrollmentData.status;
        existingEnrollment.payment = enrollmentData.payment;
        existingEnrollment.cancelledAt = null;
        existingEnrollment.completedAt = null;

        enrollment = await existingEnrollment.save();
      } else {
        enrollment = await Enrollment.create(enrollmentData);
      }

      // Ativar imediatamente apenas inscrições gratuitas.
      if (isFree) {
        await ClassModel.updateOne(
          {
            _id: classItem._id,
            centerId
          },
          {
            $addToSet: {
              students: req.user._id
            }
          }
        );
      }

      // Nunca devolver o conteúdo base64 do comprovativo.
      const safeEnrollment = enrollment.toObject();

      if (safeEnrollment.payment?.proof) {
        delete safeEnrollment.payment.proof.data;
      }

      // Obter configurações de pagamento do âmbito correcto.
let paymentSettings;

if (centerId) {
  paymentSettings = centerPaymentSettings || {
    methods: [],
    instructions: ""
  };
} else {
  const settings = await PaymentSettings.findOne().lean();

  paymentSettings =
    settings || defaultPaymentSettings();
}

      return res.status(201).json({
        success: true,
        message: isFree
          ? "Inscrição realizada com sucesso. Já podes aceder às aulas."
          : "Inscrição enviada com sucesso. O comprovativo aguarda confirmação do administrador.",
        enrollment: safeEnrollment,
        paymentSettings
      });

    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "Já existe uma inscrição nesta turma."
        });
      }

      console.error(
        "Erro ao inscrever aluno:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível realizar a inscrição."
      });
    }
  }
);

// ==========================================
// CONSULTAR INSCRIÇÕES
// ==========================================

router.get(
  "/enrollments",
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      let filter = {};

      if (isSuperAdmin(req.user)) {
        // Acesso global a todas as inscrições.

      } else if (isCenterAdmin(req.user)) {
        if (!validId(req.user.centerId)) {
          return res.status(403).json({
            success: false,
            message:
              "A conta não está associada a um centro."
          });
        }

        filter.centerId = req.user.centerId;

      } else if (isCenterInstructor(req.user)) {
        if (!validId(req.user.centerId)) {
          return res.status(403).json({
            success: false,
            message:
              "A conta não está associada a um centro."
          });
        }

        const classes = await ClassModel.find({
          centerId: req.user.centerId,
          instructor: req.user._id
        }).select("_id");

        filter = {
          centerId: req.user.centerId,
          class: {
            $in: classes.map(item => item._id)
          }
        };

      } else if (isPlatformAdmin(req.user)) {
        filter.centerId = null;

      } else if (isInstructor(req.user)) {
        const classes = await ClassModel.find({
          centerId: null,
          instructor: req.user._id
        }).select("_id");

        filter = {
          centerId: null,
          class: {
            $in: classes.map(item => item._id)
          }
        };

      } else if (isStudent(req.user)) {
        filter.student = req.user._id;

      } else {
        return res.status(403).json({
          success: false,
          message:
            "Não tens autorização para consultar inscrições."
        });
      }

      const enrollments = await Enrollment.find(filter)
        .select("-payment.proof.data")
        .populate("student", "name email")
        .populate("course", "title category")
        .populate("class", "name startDate endDate")
        .sort({ createdAt: -1 })
        .lean();

      return res.json({
        success: true,
        enrollments
      });

    } catch (error) {
      console.error(
        "Erro ao consultar inscrições:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível carregar as inscrições."
      });
    }
  }
);


 // ==========================================
 // CONSULTAR COMPROVATIVO DE PAGAMENTO
 // ==========================================

router.get(
  "/enrollments/:id/proof",
  authorize(...ADMIN_ROLES, "center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de inscrição inválido."
        });
      }

      const filter = scopeFilter(req.user, {
        _id: req.params.id
      });

      if (!filter) {
        return res.status(403).json({
          success: false,
          message:
            "A conta não está associada a um centro."
        });
      }

      const enrollment = await Enrollment.findOne(filter)
        .select("payment.proof centerId class");

      if (!enrollment) {
        return res.status(404).json({
          success: false,
          message:
            "Inscrição não encontrada neste âmbito."
        });
      }

      // Confirmar que a turma pertence ao mesmo centro.
      const classItem = await ClassModel.findOne({
        _id: enrollment.class,
        centerId: enrollment.centerId || null
      }).select("_id");

      if (!classItem) {
        return res.status(409).json({
          success: false,
          message:
            "A inscrição não corresponde a uma turma válida deste âmbito."
        });
      }

      const proof = enrollment.payment?.proof;

      if (!proof?.data) {
        return res.status(404).json({
          success: false,
          message:
            "Esta inscrição ainda não tem comprovativo."
        });
      }

      return res.json({
        success: true,
        proof: {
          originalName: proof.originalName,
          mimeType: proof.mimeType,
          data: proof.data,
          submittedAt: proof.submittedAt,
          reviewStatus: proof.reviewStatus
        }
      });

    } catch (error) {
      console.error(
        "Erro ao consultar comprovativo:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message:
          "Não foi possível consultar o comprovativo."
      });
    }
  }
);

// ============================================================
// ACOMPANHAMENTO DO PROGRESSO DO ALUNO
// ============================================================

router.patch(
  "/enrollments/:id/progress",
  authorize("student"),
  async (req, res) => {
    try {
      const { completedLessons = [] } = req.body;

      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "ID de inscrição inválido."
        });
      }

      if (!Array.isArray(completedLessons)) {
        return res.status(400).json({
          success: false,
          message: "A lista de aulas concluídas é inválida."
        });
      }

      const enrollment = await Enrollment.findOne({
        _id: req.params.id,
        student: req.user._id
      });

      if (!enrollment) {
        return res.status(404).json({
          success: false,
          message: "Inscrição não encontrada."
        });
      }

      if (enrollment.status !== "active") {
        return res.status(403).json({
          success: false,
          message: "A inscrição não está ativa."
        });
      }

      const centerId = enrollment.centerId || null;

      const classItem = await ClassModel.findOne({
        _id: enrollment.class,
        centerId,
        course: enrollment.course
      }).select("_id course centerId");

      if (!classItem) {
        return res.status(409).json({
          success: false,
          message: "A turma não corresponde ao centro ou curso da inscrição."
        });
      }

      const course = await Course.findOne({
        _id: enrollment.course,
        centerId
      })
        .select("modules")
        .lean();

      if (!course) {
        return res.status(404).json({
          success: false,
          message: "Curso não encontrado."
        });
      }

      const publishedLessons = [];

      for (const module of course.modules || []) {
        for (const lesson of module.lessons || []) {
          if (lesson.status === "published") {
            publishedLessons.push(String(lesson._id));
          }
        }
      }

      const validCompletedLessons = [
        ...new Set(
          completedLessons
            .map(id => String(id))
            .filter(id => publishedLessons.includes(id))
        )
      ];

      const totalLessons = publishedLessons.length;

      const percentage = totalLessons > 0
        ? Math.round(
            (validCompletedLessons.length / totalLessons) * 100
          )
        : 0;

      enrollment.progress = {
        ...(enrollment.progress?.toObject
          ? enrollment.progress.toObject()
          : enrollment.progress || {}),
        completedLessons: validCompletedLessons,
        percentage,
        lastAccessedAt: new Date(),
        startedAt: enrollment.progress?.startedAt || new Date()
      };

      if (percentage === 100 && totalLessons > 0) {
        enrollment.status = "completed";
        enrollment.completedAt = new Date();
      }

      await enrollment.save();

      return res.json({
        success: true,
        message: "Progresso atualizado com sucesso.",
        progress: {
          completedLessons: validCompletedLessons,
          totalLessons,
          percentage,
          status: enrollment.status,
          lastAccessedAt: enrollment.progress.lastAccessedAt
        }
      });

    } catch (error) {
      console.error(
        "Erro ao atualizar progresso do aluno:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Erro interno ao atualizar o progresso."
      });
    }
  }
);

// ============================================================
// CONFIRMAR PAGAMENTO E ATIVAR INSCRIÇÃO
// ============================================================

router.patch(
  "/enrollments/:id/activate",
  authorize(...ADMIN_ROLES, "center_admin"),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "ID de inscrição inválido."
        });
      }

      const filter = scopeFilter(req.user, {
        _id: req.params.id
      });

      if (!filter) {
        return res.status(403).json({
          success: false,
          message: "Não tens permissão para ativar esta inscrição."
        });
      }

      const enrollment = await Enrollment.findOne(filter);

      if (!enrollment) {
        return res.status(404).json({
          success: false,
          message: "Inscrição não encontrada."
        });
      }

      if (enrollment.status === "cancelled") {
        return res.status(400).json({
          success: false,
          message: "Não é possível ativar uma inscrição cancelada."
        });
      }

      const centerId = enrollment.centerId || null;

      const classItem = await ClassModel.findOne({
        _id: enrollment.class,
        centerId,
        course: enrollment.course
      });

      if (!classItem) {
        return res.status(409).json({
          success: false,
          message: "A turma não corresponde ao centro ou curso da inscrição."
        });
      }

      if (enrollment.status === "active") {
        return res.status(400).json({
          success: false,
          message: "Esta inscrição já está ativa."
        });
      }

      const studentId = String(enrollment.student);

      const alreadyInClass = (classItem.students || []).some(
        student => String(student?._id || student) === studentId
      );

      if (alreadyInClass) {
        return res.status(409).json({
          success: false,
          message: "Este aluno já está associado à turma."
        });
      }

      const payment = enrollment.payment || {};
      const paymentRequired = payment.status !== "not_required";

      if (paymentRequired) {
        if (!payment.proof?.data) {
          return res.status(400).json({
            success: false,
            message: "O aluno ainda não enviou o comprovativo de pagamento."
          });
        }

        if (payment.proof.reviewStatus !== "pending") {
          return res.status(400).json({
            success: false,
            message: "O comprovativo não está pendente de aprovação."
          });
        }
      }

      const maxStudents = Number(classItem.maxStudents || 0);
      const currentStudents = (classItem.students || []).length;

      if (maxStudents > 0 && currentStudents >= maxStudents) {
        return res.status(409).json({
          success: false,
          message: "A turma já atingiu a capacidade máxima."
        });
      }

      if (paymentRequired) {
        enrollment.payment.status = "paid";
        enrollment.payment.paidAt = new Date();

        enrollment.payment.proof.reviewStatus = "approved";
        enrollment.payment.proof.reviewedAt = new Date();
        enrollment.payment.proof.reviewedBy = req.user._id;
      }

      enrollment.status = "active";
      enrollment.activatedAt = new Date();

      await enrollment.save();

      await ClassModel.updateOne(
        {
          _id: classItem._id,
          centerId
        },
        {
          $addToSet: {
            students: enrollment.student
          }
        }
      );

      return res.json({
        success: true,
        message: "Inscrição ativada com sucesso.",
        enrollment: {
          _id: enrollment._id,
          status: enrollment.status,
          payment: {
            status: enrollment.payment?.status,
            paidAt: enrollment.payment?.paidAt,
            proof: {
              reviewStatus: enrollment.payment?.proof?.reviewStatus,
              reviewedAt: enrollment.payment?.proof?.reviewedAt,
              reviewedBy: enrollment.payment?.proof?.reviewedBy
            }
          }
        }
      });

    } catch (error) {
      console.error(
        "Erro ao ativar inscrição:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Erro interno ao ativar a inscrição."
      });
    }
  }
);
// ==========================================
// MATERIAIS, DOCUMENTOS E CERTIFICADOS
// ==========================================

const MATERIAL_MAX_SIZE = 4 * 1024 * 1024;

const ALLOWED_MATERIAL_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
];

// ------------------------------------------------------------
// AUTORIZAR ACESSO À TURMA E AOS SEUS MATERIAIS
// ------------------------------------------------------------

async function getAuthorizedMaterialClass(req, res) {
  const classId = req.params.id;

  if (!validId(classId)) {
    res.status(400).json({
      success: false,
      message: "Identificador da turma inválido."
    });
    return null;
  }

  const classItem = await ClassModel.findById(classId);

  if (!classItem) {
    res.status(404).json({
      success: false,
      message: "Turma não encontrada."
    });
    return null;
  }

  const centerId = classItem.centerId || null;

// Validar a subscrição para formadores associados.
if (isCenterInstructorFor(req.user, centerId)) {
  const subscriptionAllowed =
    await validateCenterSubscriptionById(centerId, res);

  if (!subscriptionAllowed) {
    return null;
  }
}

// Confirmar que o curso pertence ao mesmo âmbito da turma.
const courseExists = await Course.exists({
    _id: classItem.course,
    centerId
  });

  if (!courseExists) {
    res.status(409).json({
      success: false,
      message: "A turma não está associada a um curso válido deste âmbito."
    });
    return null;
  }

  // Administradores e formadores só podem gerir as turmas autorizadas.
if (
  isSuperAdmin(req.user) ||
  isPlatformAdmin(req.user) ||
  isCenterAdmin(req.user) ||
  isInstructor(req.user) ||
  isCenterInstructorFor(req.user, classItem.centerId)
) {
    if (!canManageClass(req.user, classItem)) {
      res.status(403).json({
        success: false,
        message: "Não tens autorização para aceder aos materiais desta turma."
      });
      return null;
    }

    return classItem;
  }

  // Alunos só podem consultar materiais de turmas em que estão inscritos.
  if (isStudent(req.user)) {
    const enrollment = await Enrollment.findOne({
      centerId,
      class: classItem._id,
      student: req.user._id,
      status: { $in: ["active", "completed"] }
    }).select("_id");

    if (!enrollment) {
      res.status(403).json({
        success: false,
        message: "É necessário ter uma inscrição ativa ou concluída nesta turma."
      });
      return null;
    }

    return classItem;
  }

  res.status(403).json({
    success: false,
    message: "Não tens autorização para aceder a esta turma."
  });

  return null;
}

// ------------------------------------------------------------
// LISTAR MATERIAIS DE UMA TURMA
// ------------------------------------------------------------

router.get(
  "/classes/:id/materials",
  async (req, res) => {
    try {
      const classItem = await getAuthorizedMaterialClass(req, res);

      if (!classItem) return;

      const centerId = classItem.centerId || null;

      const filter = {
        centerId,
        class: classItem._id
      };

      if (isStudent(req.user)) {
        filter.$or = [
          {
            type: { $in: ["course", "lesson"] }
          },
          {
            type: "certificate",
            student: req.user._id
          }
        ];
      }

      const materials = await ClassMaterial.find(filter)
        .select("-data")
        .populate("uploadedBy", "name")
        .populate("student", "name email")
        .sort({ type: 1, createdAt: -1 })
        .lean();

      return res.json({
        success: true,
        materials
      });

    } catch (error) {
      console.error(
        "Erro ao listar materiais:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível carregar os materiais."
      });
    }
  }
);

// ------------------------------------------------------------
// PUBLICAR MATERIAL OU CERTIFICADO
// ------------------------------------------------------------

router.post(
  "/classes/:id/materials",
    authorizeCenterTeaching(
    ...TEACHING_ROLES,
    "center_admin",
    "center_instructor"
  ),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      const classItem = await getAuthorizedMaterialClass(req, res);

      if (!classItem) return;

      const {
        type,
        studentId,
        title,
        description,
        originalName,
        mimeType,
        data
      } = req.body || {};

      if (!["course", "lesson", "certificate"].includes(type)) {
        return res.status(400).json({
          success: false,
          message: "Tipo de material inválido."
        });
      }

      if (
        !title ||
        !originalName ||
        !mimeType ||
        typeof data !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Preenche os dados e seleciona um ficheiro."
        });
      }

      if (!ALLOWED_MATERIAL_TYPES.includes(mimeType)) {
        return res.status(400).json({
          success: false,
          message: "Formato não permitido. Usa PDF, imagem ou documento Word."
        });
      }

      const base64 = data
        .replace(/^data:[^;]+;base64,/, "")
        .replace(/\s/g, "");

      if (
        !base64 ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)
      ) {
        return res.status(400).json({
          success: false,
          message: "O ficheiro enviado é inválido."
        });
      }

      const fileBuffer = Buffer.from(base64, "base64");

      const fileSize = fileBuffer.length;

      if (
        fileSize === 0 ||
        fileSize > MATERIAL_MAX_SIZE
      ) {
        return res.status(400).json({
          success: false,
          message: "O ficheiro deve ter no máximo 4 MB."
        });
      }

      // Verificar a assinatura real dos formatos mais comuns.
      const isPDF =
        fileBuffer.subarray(0, 5).toString() === "%PDF-";

      const isJPEG =
        fileBuffer.length >= 3 &&
        fileBuffer[0] === 0xFF &&
        fileBuffer[1] === 0xD8 &&
        fileBuffer[2] === 0xFF;

      const isPNG =
        fileBuffer.length >= 8 &&
        fileBuffer.subarray(0, 8).equals(
          Buffer.from([
            0x89, 0x50, 0x4E, 0x47,
            0x0D, 0x0A, 0x1A, 0x0A
          ])
        );

      const isWebP =
        fileBuffer.length >= 12 &&
        fileBuffer.subarray(0, 4).toString() === "RIFF" &&
        fileBuffer.subarray(8, 12).toString() === "WEBP";

      if (
        mimeType === "application/pdf" && !isPDF ||
        mimeType === "image/jpeg" && !isJPEG ||
        mimeType === "image/png" && !isPNG ||
        mimeType === "image/webp" && !isWebP
      ) {
        return res.status(400).json({
          success: false,
          message: "O conteúdo do ficheiro não corresponde ao formato indicado."
        });
      }

      let certificateStudent = null;

      const centerId = classItem.centerId || null;

      if (type === "certificate") {
        if (!studentId || !validId(studentId)) {
          return res.status(400).json({
            success: false,
            message: "Seleciona o aluno que receberá o certificado."
          });
        }

        const enrollment = await Enrollment.findOne({
          centerId,
          class: classItem._id,
          student: studentId,
          status: { $in: ["active", "completed"] }
        }).select("_id");

        if (!enrollment) {
          return res.status(400).json({
            success: false,
            message: "O aluno não tem inscrição ativa ou concluída nesta turma."
          });
        }

        certificateStudent = studentId;
      }

      const safeOriginalName = String(originalName)
        .split(/[\\/]/)
        .pop()
        .trim()
        .slice(0, 255);

      const material = await ClassMaterial.create({
        centerId,
        class: classItem._id,
        course: classItem.course,
        type,
        student: certificateStudent,
        title: String(title).trim().slice(0, 180),
        description: String(description || "").trim().slice(0, 1000),
        originalName: safeOriginalName,
        mimeType,
        size: fileSize,
        data: fileBuffer.toString("base64"),
        uploadedBy: req.user._id
      });

      return res.status(201).json({
        success: true,
        message: type === "certificate"
          ? "Certificado disponibilizado ao aluno."
          : "Material publicado com sucesso.",
        material: {
          _id: material._id,
          centerId: material.centerId,
          title: material.title,
          type: material.type,
          originalName: material.originalName,
          mimeType: material.mimeType,
          size: material.size,
          createdAt: material.createdAt
        }
      });

    } catch (error) {
      console.error(
        "Erro ao publicar material:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível publicar o material."
      });
    }
  }
);

// ------------------------------------------------------------
// CONSULTAR OU DESCARREGAR FICHEIRO
// ------------------------------------------------------------

router.get(
  "/materials/:materialId/file",
  async (req, res) => {
    try {
      if (!validId(req.params.materialId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador do material inválido."
        });
      }

      const material = await ClassMaterial.findById(
        req.params.materialId
      );

      if (!material) {
        return res.status(404).json({
          success: false,
          message: "Material não encontrado."
        });
      }

      const centerId = material.centerId || null;

      const classItem = await ClassModel.findOne({
        _id: material.class,
        centerId,
        course: material.course
      });

      if (!classItem) {
        return res.status(409).json({
          success: false,
          message: "O material não está associado a uma turma válida deste âmbito."
        });
      }

      if (
        !canManageClass(req.user, classItem)
      ) {
        if (!isStudent(req.user)) {
          return res.status(403).json({
            success: false,
            message: "Não tens autorização para consultar este ficheiro."
          });
        }

        const enrollment = await Enrollment.findOne({
          centerId,
          class: classItem._id,
          student: req.user._id,
          status: { $in: ["active", "completed"] }
        }).select("_id");

        if (!enrollment) {
          return res.status(403).json({
            success: false,
            message: "Não tens inscrição ativa ou concluída nesta turma."
          });
        }

        if (
          material.type === "certificate" &&
          String(material.student || "") !== String(req.user._id)
        ) {
          return res.status(403).json({
            success: false,
            message: "Este certificado pertence a outro aluno."
          });
        }
      }

      // Alunos não podem descarregar materiais administrativos.
      if (
        isStudent(req.user) &&
        !["course", "lesson", "certificate"].includes(material.type)
      ) {
        return res.status(403).json({
          success: false,
          message: "Não tens autorização para consultar este ficheiro."
        });
      }

      return res.json({
        success: true,
        file: {
          originalName: material.originalName,
          mimeType: material.mimeType,
          size: material.size,
          data: material.data
        }
      });

    } catch (error) {
      console.error(
        "Erro ao consultar ficheiro:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível consultar o ficheiro."
      });
    }
  }
);

// ------------------------------------------------------------
// REMOVER MATERIAL PUBLICADO
// ------------------------------------------------------------

router.delete(
  "/materials/:materialId",
  authorizeCenterTeaching(
    ...TEACHING_ROLES,
    "center_admin",
    "center_instructor"
  ),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      if (!validId(req.params.materialId)) {
        return res.status(400).json({
          success: false,
          message: "Identificador inválido."
        });
      }

      const material = await ClassMaterial.findById(
        req.params.materialId
      );

      if (!material) {
        return res.status(404).json({
          success: false,
          message: "Material não encontrado."
        });
      }

      const centerId = material.centerId || null;

      const classItem = await ClassModel.findOne({
        _id: material.class,
        centerId,
        course: material.course
      });

      if (!classItem) {
        return res.status(409).json({
          success: false,
          message: "O material não está associado a uma turma válida deste âmbito."
        });
      }

      if (
        !canManageClass(req.user, classItem)
      ) {
        return res.status(403).json({
          success: false,
          message: "Não tens autorização para remover este material."
        });
      }

      // Formadores não podem remover materiais publicados.
if (
  isInstructor(req.user) ||
  isCenterInstructorFor(req.user, classItem.centerId)
) {
  return res.status(403).json({
    success: false,
    message: "Apenas administradores podem remover materiais."
  });
}

      await material.deleteOne();

      return res.json({
        success: true,
        message: "Material removido com sucesso."
      });

    } catch (error) {
      console.error(
        "Erro ao remover material:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível remover o material."
      });
    }
  }
);

// ==========================================
// AULAS ONLINE - LIVEKIT
// ==========================================

// ------------------------------------------------------------
// LISTAR SESSÕES AUTORIZADAS
// ------------------------------------------------------------

router.get(
  "/live-sessions",
  async (req, res) => {
    try {
      let filter = {};
      let allowedPairs = null;

      if (isSuperAdmin(req.user)) {
        // Super administrador: acesso global.

      } else if (isCenterAdmin(req.user)) {
        if (!validId(req.user.centerId)) {
          return res.status(403).json({
            success: false,
            message: "A conta não está associada a um centro."
          });
        }

        filter.centerId = req.user.centerId;

      } else if (isCenterInstructor(req.user)) {
        const classes = await ClassModel.find({
          centerId: req.user.centerId,
          instructor: req.user._id
        }).select("_id");

        filter = {
          centerId: req.user.centerId,
          class: {
            $in: classes.map(item => item._id)
          }
        };

      } else if (isPlatformAdmin(req.user)) {
        filter.centerId = null;

      } else if (isInstructor(req.user)) {
        const classes = await ClassModel.find({
          centerId: null,
          instructor: req.user._id
        }).select("_id");

        filter = {
          centerId: null,
          class: {
            $in: classes.map(item => item._id)
          }
        };
            } else if (
        Array.isArray(req.user.academyAssignments) &&
        req.user.academyAssignments.some(
          assignment =>
            assignment.role === "center_instructor" &&
            assignment.status === "active"
        )
      ) {
        const assignedCenterIds =
          req.user.academyAssignments
            .filter(
              assignment =>
                assignment.role === "center_instructor" &&
                assignment.status === "active" &&
                validId(assignment.centerId)
            )
            .map(assignment => assignment.centerId);
        for (const centerId of assignedCenterIds) {
  const subscriptionAllowed =
    await validateCenterSubscriptionById(centerId, res);

  if (!subscriptionAllowed) {
    return;
  }
}

        const classes = await ClassModel.find({
          centerId: { $in: assignedCenterIds },
          instructor: req.user._id
        }).select("_id");

        filter = {
          centerId: { $in: assignedCenterIds },
          class: {
            $in: classes.map(item => item._id)
          }
        };
      } else if (isStudent(req.user)) {
        const enrollments = await Enrollment.find({
          student: req.user._id,
          status: "active"
        }).select("class centerId");

        allowedPairs = new Set(
          enrollments.map(item =>
            `${String(item.class)}:${String(item.centerId || "platform")}`
          )
        );

        filter.class = {
          $in: enrollments.map(item => item.class)
        };

      } else {
        return res.status(403).json({
          success: false,
          message: "Não tens autorização para consultar aulas online."
        });
      }

      let sessions = await LiveSession.find(filter)
        .populate("course", "title")
        .populate("class", "name")
        .populate("instructor", "name")
        .sort({ scheduledStart: 1 })
        .lean();

      // Para alunos, validar também o centro da inscrição.
      if (allowedPairs) {
        sessions = sessions.filter(session => {
          const classId = session.class?._id?.toString();

          const centerId =
            session.centerId?.toString() || "platform";

          return allowedPairs.has(
            `${classId}:${centerId}`
          );
        });
      }

      return res.json({
        success: true,
        sessions
      });

    } catch (error) {
      console.error(
        "Erro ao listar aulas online:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível carregar as aulas online."
      });
    }
  }
);

// ------------------------------------------------------------
// AGENDAR AULA ONLINE
// ------------------------------------------------------------

router.post(
  "/live-sessions",
  authorizeCenterTeaching(
    ...TEACHING_ROLES,
    "center_admin",
    "center_instructor"
  ),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      const {
        title,
        description,
        class: classId,
        scheduledStart,
        scheduledEnd,
        recordingEnabled
      } = req.body || {};

      if (
        !title ||
        !validId(classId) ||
        !scheduledStart ||
        !scheduledEnd
      ) {
        return res.status(400).json({
          success: false,
          message: "Preenche os dados obrigatórios da aula."
        });
      }

      const start = new Date(scheduledStart);
      const end = new Date(scheduledEnd);

      if (
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        end <= start
      ) {
        return res.status(400).json({
          success: false,
          message: "O horário da aula é inválido."
        });
      }

      if (start <= new Date()) {
        return res.status(400).json({
          success: false,
          message: "A data de início da aula deve ser futura."
        });
      }

      const classItem = await ClassModel.findById(classId);

      if (!classItem) {
        return res.status(404).json({
          success: false,
          message: "Turma não encontrada."
        });
      }

      if (!canManageClass(req.user, classItem)) {
        return res.status(403).json({
          success: false,
          message: "Não tens permissão para agendar nesta turma."
        });
      }

      if (classItem.status === "cancelled") {
        return res.status(400).json({
          success: false,
          message: "Não podes agendar aulas numa turma cancelada."
        });
      }

      const centerId = classItem.centerId || null;

// Validar subscrição do centro para formadores associados.
if (isCenterInstructorFor(req.user, centerId)) {
  const subscriptionAllowed =
    await validateCenterSubscriptionById(centerId, res);

  if (!subscriptionAllowed) {
    return;
  }
}

const courseExists = await Course.exists({
        _id: classItem.course,
        centerId
      });

      if (!courseExists) {
        return res.status(409).json({
          success: false,
          message: "O curso associado à turma não corresponde ao centro."
        });
      }

      const roomName =
        `aldair-one-${new mongoose.Types.ObjectId()}`;

      const canRecord =
        isSuperAdmin(req.user) ||
        isPlatformAdmin(req.user) ||
        isCenterAdmin(req.user) ||
        isInstructor(req.user) ||
        isCenterInstructor(req.user);

      const enableRecording =
        canRecord && recordingEnabled === true;

      const session = await LiveSession.create({
        title: String(title).trim().slice(0, 180),
        description: String(description || "").trim().slice(0, 2000),
        centerId,
        course: classItem.course,
        class: classItem._id,
        instructor: classItem.instructor,
        provider: "livekit",
        roomName,
        scheduledStart: start,
        scheduledEnd: end,
        timezone: classItem.timezone || "Africa/Luanda",
        status: "scheduled",
        recording: {
          enabled: enableRecording,
          status: enableRecording
            ? "not_started"
            : "disabled"
        },
        createdBy: req.user._id
      });

      return res.status(201).json({
        success: true,
        message: "Aula online agendada com sucesso.",
        session
      });

    } catch (error) {
      console.error(
        "Erro ao agendar aula:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível agendar a aula."
      });
    }
  }
);

// ------------------------------------------------------------
// CANCELAR AULA ONLINE
// ------------------------------------------------------------

router.patch(
  "/live-sessions/:id/cancel",
  authorizeCenterTeaching(
    ...TEACHING_ROLES,
    "center_admin",
    "center_instructor"
  ),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de aula inválido."
        });
      }

      const session = await LiveSession.findById(
        req.params.id
      );

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Aula online não encontrada."
        });
      }

      const centerId = session.centerId || null;

      const classItem = await ClassModel.findOne({
        _id: session.class,
        centerId
      });

      if (
        !classItem ||
        !canManageClass(req.user, classItem)
      ) {
        return res.status(403).json({
          success: false,
          message: "Não tens autorização para gerir esta aula."
        });
      }

      if (session.status !== "scheduled") {
        return res.status(409).json({
          success: false,
          message: "Só podes cancelar aulas ainda agendadas."
        });
      }

      session.status = "cancelled";
      session.cancelledAt = new Date();

      session.cancellationReason =
        typeof req.body.reason === "string"
          ? req.body.reason.trim().slice(0, 500)
          : "Cancelada pelo responsável.";

      await session.save();

      return res.json({
        success: true,
        message: "Aula cancelada com sucesso.",
        session
      });

    } catch (error) {
      console.error(
        "Erro ao cancelar aula:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível cancelar a aula."
      });
    }
  }
);

// ------------------------------------------------------------
// ELIMINAR AULA ONLINE COM SEGURANÇA
// ------------------------------------------------------------

router.delete(
  "/live-sessions/:id",
  authorizeCenterTeaching(
    ...TEACHING_ROLES,
    "center_admin",
    "center_instructor"
  ),
  centerSubscriptionMiddleware,
  async (req, res) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Identificador de aula inválido."
        });
      }

      const session = await LiveSession.findById(
        req.params.id
      );

      if (!session) {
        return res.status(404).json({
          success: false,
          message: "Aula online não encontrada."
        });
      }

      const centerId = session.centerId || null;

      const classItem = await ClassModel.findOne({
        _id: session.class,
        centerId
      });

      if (
        !classItem ||
        !canManageClass(req.user, classItem)
      ) {
        return res.status(403).json({
          success: false,
          message: "Não tens autorização para eliminar esta aula."
        });
      }

      // Formadores não podem eliminar sessões.
if (
  isInstructor(req.user) ||
  isCenterInstructorFor(req.user, classItem.centerId)
) {
  return res.status(403).json({
    success: false,
    message: "Apenas administradores podem eliminar aulas online."
  });
}

      const hasRecording =
        session.recording?.enabled === true ||
        !["disabled", "not_started"].includes(
          session.recording?.status
        ) ||
        Boolean(session.recording?.recordingUrl) ||
        Boolean(session.recording?.recordingKey) ||
        Boolean(session.recording?.egressId) ||
        Boolean(session.recording?.endSessionRequested);

      if (
        !["scheduled", "cancelled"].includes(session.status) ||
        session.actualStart ||
        session.actualEnd ||
        hasRecording
      ) {
        return res.status(409).json({
          success: false,
          message:
            "Esta aula não pode ser eliminada porque já começou, foi realizada ou possui gravação associada. Cancela ou mantém o histórico."
        });
      }

      await session.deleteOne();

      return res.json({
        success: true,
        message: "Aula online eliminada com sucesso."
      });

    } catch (error) {
      console.error(
        "Erro ao eliminar aula:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Não foi possível eliminar a aula."
      });
    }
  }
);

export default router;
