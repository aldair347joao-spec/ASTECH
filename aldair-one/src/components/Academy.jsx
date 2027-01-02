import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Users,
  Video,
  ClipboardList,
  Plus,
  RefreshCw,
  CalendarDays,
  Clock,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  Lock,
  X,
  Eye,
  Mail,
  UserCheck,
  UserX,
    FileText,
  Download,
  Trash2
} from "lucide-react";

import {
  API_URL,
  academyAPI,
  adminAPI,
  centersAPI,
  apiBlobRequest
} from "../services/api";
import StudentProgress from "./StudentProgress";
import LiveRoom from "./LiveRoom";
import "./Academy.css";
import CenterBranding from "./academy/CenterBranding";
import CourseCoverUpload from "./academy/CourseCoverUpload";
const ROLE_LABELS = {
  super_admin: "Super Administrador",
  admin: "Administrador da Plataforma",
  instructor: "Formador",
  student: "Aluno",
  center_admin: "Administrador do Centro",
  center_instructor: "Formador do Centro"
};

function formatDate(value) {
  if (!value) return "Data não definida";

  return new Date(value).toLocaleDateString("pt-PT", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
}

function formatDateTime(value) {
  if (!value) return "Horário não definido";

  return new Date(value).toLocaleString("pt-PT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatPrice(price) {
  const amount = Number(price?.amount || 0);
  const currency = price?.currency || "AOA";

  if (amount <= 0) return "Gratuito";

  return new Intl.NumberFormat("pt-PT", {
    style: "currency",
    currency
  }).format(amount);
}
function resolveAcademyImageUrl(url) {
  if (!url) return "";

  if (/^https?:\/\//i.test(url)) {
    return url;
  }

  return `${API_URL}${url.startsWith("/") ? url : `/${url}`}`;
}

function statusLabel(status) {
  const labels = {
    active: "Ativa",
    pending: "Pendente",
    approved: "Aprovado",
    rejected: "Rejeitado",
    completed: "Concluída",
    cancelled: "Cancelada",
    paid: "Pago",
    failed: "Falhou",
    refunded: "Reembolsado",
    not_required: "Não necessário",
    pending_payment: "Pagamento pendente",
    grace_period: "Período de tolerância",
    suspended: "Suspenso"
  };

  return labels[status] || status || "Não definido";
}


function Academy({ user, initialTab = "courses" }) {
  const role = user?.role || "user";

  const isSuperAdmin = role === "super_admin";
  const isPlatformAdmin = role === "admin";
  const isCenterAdmin = role === "center_admin";
  const isCenterInstructor = role === "center_instructor";
const isInstructor = role === "instructor";
const isStudent = role === "student";

// Verificar associação secundária ativa como formador.
const hasActiveInstructorAssignment =
  Array.isArray(user?.academyAssignments) &&
  user.academyAssignments.some(
    (assignment) =>
      assignment.role === "center_instructor" &&
      assignment.status === "active"
  );

// Administração da Academia original.
const isAdmin = isSuperAdmin || isPlatformAdmin;

// Permissões de gestão do centro.
const canManageCenter = isCenterAdmin;
const canManageCourses = isAdmin || isCenterAdmin;
const canManageClasses = isAdmin || isCenterAdmin;

// Permissões de ensino e gestão de aulas.
const canTeach =
  isAdmin ||
  isInstructor ||
  isCenterAdmin ||
  isCenterInstructor ||
  hasActiveInstructorAssignment;

  const [activeTab, setActiveTab] = useState(initialTab);
  
  const [courses, setCourses] = useState([]);
  const [courseCoverUrls, setCourseCoverUrls] = useState({});
  const [classes, setClasses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [sessions, setSessions] = useState([]);
const [instructors, setInstructors] = useState([]);

// Gestão de formadores do centro
const [instructorSearch, setInstructorSearch] = useState("");
const [availableInstructorUsers, setAvailableInstructorUsers] = useState([]);
const [instructorSearchLoading, setInstructorSearchLoading] = useState(false);
const [instructorActionLoading, setInstructorActionLoading] = useState(false);
  const [paymentSettings, setPaymentSettings] = useState({ multicaixaExpress: { number: "", holder: "" }, bfa: { holder: "", account: "", iban: "" }, instructions: "" });
    // DIRETÓRIO DE CENTROS DE FORMAÇÃO
  const [directoryCenters, setDirectoryCenters] = useState([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [selectedDirectoryCenter, setSelectedDirectoryCenter] = useState(null);
  // PESQUISA DE CURSOS E CENTROS
const [courseSearch, setCourseSearch] = useState("");
const [centerSearch, setCenterSearch] = useState("");
  const [directoryCourses, setDirectoryCourses] = useState([]);
  const [directoryCoursesLoading, setDirectoryCoursesLoading] = useState(false);
  const [paymentSettingsLoading, setPaymentSettingsLoading] = useState(false);
    const [platformPaymentSettings, setPlatformPaymentSettings] = useState({
    multicaixaExpress: { number: "", holder: "" },
    bfa: { holder: "", account: "", iban: "" },
    instructions: ""
  });

  const [platformPaymentSettingsLoading, setPlatformPaymentSettingsLoading] = useState(false);
  // MULTI-CENTRO — DADOS DO CENTRO
const [centerData, setCenterData] = useState(null);
const [centerLoading, setCenterLoading] = useState(false);
const [centerPayments, setCenterPayments] = useState([]);
const [centerSubscription, setCenterSubscription] = useState(null);
const [centerPaymentMethods, setCenterPaymentMethods] = useState([]);
const [centerPaymentInstructions, setCenterPaymentInstructions] = useState("");
const [centerPaymentSaving, setCenterPaymentSaving] = useState(false);
const [editingCenterPaymentMethod, setEditingCenterPaymentMethod] = useState(null);

const [centerPaymentForm, setCenterPaymentForm] = useState({
  name: "",
  type: "custom",
  holder: "",
  account: "",
  phone: "",
  iban: "",
  instructions: "",
  active: true
});
const [centerDebug, setCenterDebug] = useState("Aguardando consulta ao servidor...");
const [centerApplicationForm, setCenterApplicationForm] = useState({
  name: "",
  nif: "",
  email: "",
  phone: "",
  address: "",
  province: "Luanda"
});

const [centerApplicationSaving, setCenterApplicationSaving] = useState(false);
  const [centerPaymentMethod, setCenterPaymentMethod] = useState("multicaixa_express");
const [centerPaymentReference, setCenterPaymentReference] = useState("");
const [centerPaymentFile, setCenterPaymentFile] = useState(null);
const [centerPaymentSaving, setCenterPaymentSaving] = useState(false);
  // GESTÃO GLOBAL DOS CENTROS — SUPER ADMIN
const [managedCenters, setManagedCenters] = useState([]);
const [pendingCenterPayments, setPendingCenterPayments] = useState([]);
const [centerAdminLoading, setCenterAdminLoading] = useState(false);
const [selectedCenterProof, setSelectedCenterProof] = useState(null);
const [centerReviewingPayment, setCenterReviewingPayment] = useState(null);
  const [selectedEnrollmentClass, setSelectedEnrollmentClass] = useState(null);
  const [enrollmentPaymentSettings, setEnrollmentPaymentSettings] = useState({
  methods: [],
  instructions: ""
});

const [enrollmentPaymentMethod, setEnrollmentPaymentMethod] = useState("");
  const [enrollmentPaymentConfirmed, setEnrollmentPaymentConfirmed] = useState(false);
  const [enrollmentProof, setEnrollmentProof] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);

  // ESTADO DA LISTA DE ALUNOS
  const [selectedRoster, setSelectedRoster] = useState(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState("");

  // ESTADO DA VIDEOCONFERÊNCIA LIVEKIT
  const [selectedSession, setSelectedSession] = useState(null);
   // MATERIAIS, DOCUMENTOS E CERTIFICADOS
  const [selectedMaterialClass, setSelectedMaterialClass] = useState(null);
  const [classMaterials, setClassMaterials] = useState([]);
  const [materialStudents, setMaterialStudents] = useState([]);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [materialSaving, setMaterialSaving] = useState(false);
  const [selectedMaterialFile, setSelectedMaterialFile] = useState(null);

  const [materialForm, setMaterialForm] = useState({
    type: "course",
    title: "",
    description: "",
    studentId: ""
  });
  const [courseCoverFile, setCourseCoverFile] = useState(null);
  const [courseForm, setCourseForm] = useState({
    title: "",
    summary: "",
    description: "",
    category: "",
    level: "beginner",
    price: "0",
    durationHours: "0"
  });

  const [classForm, setClassForm] = useState({
    name: "",
    description: "",
    course: "",
    instructor: "",
    capacity: "30",
    modality: "online",
    startDate: "",
    endDate: ""
  });

  const [sessionForm, setSessionForm] = useState({
    title: "",
    description: "",
    class: "",
    scheduledStart: "",
    scheduledEnd: "",
    recordingEnabled: false
  });

// =====================================================
// GESTÃO DOS MEIOS DE PAGAMENTO DO CENTRO
// =====================================================

const resetCenterPaymentForm = () => {
  setCenterPaymentForm({
    name: "",
    type: "custom",
    holder: "",
    account: "",
    phone: "",
    iban: "",
    instructions: "",
    active: true
  });

  setEditingCenterPaymentMethod(null);
};

const handleCenterPaymentFormChange = (field, value) => {
  setCenterPaymentForm((current) => ({
    ...current,
    [field]: value
  }));
};

const handleAddCenterPaymentMethod = () => {
  const name = centerPaymentForm.name.trim();

  if (!name) {
    setError("Indica o nome do método de pagamento.");
    return;
  }

  const method = {
    ...centerPaymentForm,
    name
  };

  if (editingCenterPaymentMethod !== null) {
    setCenterPaymentMethods((current) =>
      current.map((item, index) =>
        index === editingCenterPaymentMethod
          ? method
          : item
      )
    );
  } else {
    if (centerPaymentMethods.length >= 30) {
      setError("O centro pode configurar até 30 métodos de pagamento.");
      return;
    }

    setCenterPaymentMethods((current) => [
      ...current,
      method
    ]);
  }

  setError("");
  setMessage(
    editingCenterPaymentMethod !== null
      ? "Método actualizado. Guarda as alterações para confirmar."
      : "Método adicionado. Guarda as alterações para confirmar."
  );

  resetCenterPaymentForm();
};

const handleEditCenterPaymentMethod = (index) => {
  const method = centerPaymentMethods[index];

  if (!method) return;

  setCenterPaymentForm({
    name: method.name || "",
    type: method.type || "custom",
    holder: method.holder || "",
    account: method.account || "",
    phone: method.phone || "",
    iban: method.iban || "",
    instructions: method.instructions || "",
    active: method.active !== false
  });

  setEditingCenterPaymentMethod(index);
  setError("");
  setMessage("");
};

const handleRemoveCenterPaymentMethod = (index) => {
  setCenterPaymentMethods((current) =>
    current.filter((_, itemIndex) => itemIndex !== index)
  );

  if (editingCenterPaymentMethod === index) {
    resetCenterPaymentForm();
  }

  setError("");
  setMessage(
    "Método removido da lista. Guarda as alterações para confirmar."
  );
};

const handleToggleCenterPaymentMethod = (index) => {
  setCenterPaymentMethods((current) =>
    current.map((method, itemIndex) =>
      itemIndex === index
        ? {
            ...method,
            active: method.active === false
          }
        : method
    )
  );
};

const handleSaveCenterPaymentSettings = async () => {
  if (centerPaymentSaving) return;

  setCenterPaymentSaving(true);
  setError("");
  setMessage("");

  try {
    const response = await centersAPI.updatePaymentSettings({
      methods: centerPaymentMethods,
      instructions: centerPaymentInstructions
    });

    const savedSettings = response?.paymentSettings;

    if (savedSettings) {
      setCenterPaymentMethods(
        Array.isArray(savedSettings.methods)
          ? savedSettings.methods
          : []
      );

      setCenterPaymentInstructions(
        savedSettings.instructions || ""
      );
    }

    setMessage(
      response?.message ||
      "Meios de pagamento actualizados com sucesso."
    );

    resetCenterPaymentForm();

  } catch (paymentError) {
    console.error(
      "[ACADEMY][CENTER PAYMENT SETTINGS ERROR]",
      paymentError
    );

    setError(
      paymentError?.message ||
      "Não foi possível guardar os meios de pagamento."
    );

  } finally {
    setCenterPaymentSaving(false);
  }
};
const loadData = useCallback(async () => {
  setError("");

  // Carregamento independente do painel Meu Centro.
  if (activeTab === "center") {
    if (!isCenterAdmin) {
      setLoading(false);
      return;
    }

    setCenterLoading(true);

    try {
      const centerResponse = await centersAPI.getMyCenter();
      console.log("[ACADEMY][CENTER RESPONSE]", {
  response: centerResponse,
  hasCenter: Boolean(centerResponse?.center),
  centerId: centerResponse?.center?._id || null,
  paymentsCount: centerResponse?.payments?.length ?? null,
  subscription: centerResponse?.subscription || null
});
      setCenterData(centerResponse.center || null);
      const paymentSettings =
  centerResponse.center?.paymentSettings || {};

setCenterPaymentMethods(
  Array.isArray(paymentSettings.methods)
    ? paymentSettings.methods
    : []
);

setCenterPaymentInstructions(
  paymentSettings.instructions || ""
);
      setCenterPayments(centerResponse.payments || []);
      setCenterSubscription(centerResponse.subscription || null);
    } catch (centerError) {
      console.error("[ACADEMY][CENTER LOAD ERROR]", {
  message: centerError?.message,
  status: centerError?.status,
  data: centerError?.data,
  stack: centerError?.stack
});
      setCenterData(null);
      setCenterPayments([]);
      setCenterSubscription(null);
      setCenterPaymentMethods([]);
setCenterPaymentInstructions("");

      setError(
        centerError.message ||
        "Não foi possível carregar os dados do centro."
      );
    } finally {
      setCenterLoading(false);
    }

    setLoading(false);
    return;
  }

  // Carregamento dos restantes módulos académicos.
setLoading(true);

try {
  const requests = [
    academyAPI.getCourses(),
    academyAPI.getClasses(),
    academyAPI.getEnrollments(),
    academyAPI.getLiveSessions()
  ];

  // Carregar formadores conforme o tipo de administrador.
  if (isAdmin) {
    requests.push(
      adminAPI.getUsers({
        role: "instructor",
        status: "active",
        limit: 100
      })
    );
  } else if (isCenterAdmin) {
    requests.push(
      academyAPI.getCenterInstructors()
    );
  }

  const results = await Promise.all(requests);

  setCourses(results[0].courses || []);
  setClasses(results[1].classes || []);
  setEnrollments(results[2].enrollments || []);
  setSessions(results[3].sessions || []);

  // Formadores da plataforma.
  if (isAdmin) {
    setInstructors(results[4].users || []);
  }

  // Formadores associados exclusivamente ao centro.
  else if (isCenterAdmin) {
    setInstructors(results[4].instructors || []);
  } else {
    setInstructors([]);
  }

} catch (err) {
  setError(
    err.message ||
    "Não foi possível carregar os dados da Academia."
  );
} finally {
    setLoading(false);
  }
}, [isAdmin, isCenterAdmin, activeTab]);

  useEffect(() => { loadData(); }, [loadData]);
  // PESQUISAR UTILIZADORES PARA ASSOCIAR COMO FORMADORES
const searchCenterInstructorUsers = async () => {
  const search = instructorSearch.trim();

  if (search.length < 2) {
    setAvailableInstructorUsers([]);
    setError("Digite pelo menos 2 caracteres para pesquisar.");
    return;
  }

  setInstructorSearchLoading(true);
  setError("");

  try {
    const response = await academyAPI.getCenterAvailableUsers(search);

    setAvailableInstructorUsers(
      response.users || response.availableUsers || []
    );
  } catch (error) {
    setAvailableInstructorUsers([]);
    setError(
      error.message || "Não foi possível pesquisar utilizadores."
    );
  } finally {
    setInstructorSearchLoading(false);
  }
};
  // ASSOCIAR UTILIZADOR COMO FORMADOR DO CENTRO
const addCenterInstructor = async (userId) => {
  if (!userId) return;

  setInstructorActionLoading(true);
setError("");
setMessage("");

  try {
    const response = await academyAPI.addCenterInstructor(userId);

    if (!response.success) {
      throw new Error(
        response.message || "Não foi possível associar o formador."
      );
    }

    setAvailableInstructorUsers((current) =>
      current.filter(
        (user) => String(user._id) !== String(userId)
      )
    );

    const updated = await academyAPI.getCenterInstructors();

    setInstructors(updated.instructors || []);

    setMessage(
  response.message || "Formador associado com sucesso."
);
  } catch (error) {
    setError(
      error.message || "Erro ao associar formador ao centro."
    );
  } finally {
    setInstructorActionLoading(false);
  }
};
  // REMOVER FORMADOR DO CENTRO
const removeCenterInstructor = async (userId) => {
  if (!userId) return;

  const confirmed = window.confirm(
    "Tens a certeza de que pretendes remover este formador do centro?"
  );

  if (!confirmed) return;

  setInstructorActionLoading(true);
  setError("");
  setMessage("");

  try {
    const response = await academyAPI.removeCenterInstructor(userId);

    if (!response.success) {
      throw new Error(
        response.message || "Não foi possível remover o formador."
      );
    }

    setInstructors((current) =>
      current.filter(
        (instructor) => String(instructor._id) !== String(userId)
      )
    );

    setMessage(
      response.message || "Formador removido do centro com sucesso."
    );
  } catch (error) {
    setError(
      error.message || "Erro ao remover formador do centro."
    );
  } finally {
    setInstructorActionLoading(false);
  }
};
    // CARREGAR DIRETÓRIO DE CENTROS
  const loadDirectoryCenters = useCallback(async () => {
    setDirectoryLoading(true);
    setError("");

    try {
      const response = await centersAPI.getDirectory();

      setDirectoryCenters(response.centers || []);
    } catch (err) {
      setDirectoryCenters([]);
      setError(
        err.message ||
        "Não foi possível carregar os centros de formação."
      );
    } finally {
      setDirectoryLoading(false);
    }
  }, []);

  // CARREGAR CURSOS E TURMAS DO CENTRO SELECIONADO
  const loadDirectoryCenterCourses = useCallback(async (centerId) => {
    if (!centerId) return;

    setDirectoryCoursesLoading(true);
    setDirectoryCourses([]);

    try {
      const response = await academyAPI.getCenterCourses(centerId);

      setDirectoryCourses(response.courses || []);
    } catch (err) {
      setDirectoryCourses([]);
      setError(
        err.message ||
        "Não foi possível carregar os cursos deste centro."
      );
    } finally {
      setDirectoryCoursesLoading(false);
    }
  }, []);

  // CARREGAR CENTROS PARA O DIRETÓRIO E IDENTIFICAÇÃO DOS CURSOS
useEffect(() => {
  if (
    activeTab === "centers-directory" ||
    activeTab === "courses"
  ) {
    loadDirectoryCenters();
  }
}, [activeTab, loadDirectoryCenters]);
  // =====================================================
// CARREGAMENTO AUTENTICADO DAS CAPAS DOS CURSOS
// =====================================================


useEffect(() => {
  let cancelled = false;
  const createdUrls = [];

  setCourseCoverUrls({});

  async function loadCourseCovers() {
    if (!courses.length) {
      return;
    }

    const results = await Promise.all(
      courses.map(async (course) => {
        if (!course.coverImage) {
          return null;
        }

        try {
          const coverPath = course.coverImage.replace(/\/+$/, "");
          const blob = await apiBlobRequest(coverPath);
          const objectUrl = URL.createObjectURL(blob);

          if (cancelled) {
            URL.revokeObjectURL(objectUrl);
            return null;
          }

          createdUrls.push(objectUrl);

          return {
            courseId: course._id,
            url: objectUrl
          };
        } catch (error) {
          console.error(
            `[ACADEMY] Erro ao carregar a capa do curso ${course.title}:`,
            error
          );

          return null;
        }
      })
    );

    if (cancelled) return;

    const urls = {};

    results.forEach((item) => {
      if (item) {
        urls[item.courseId] = item.url;
      }
    });

    setCourseCoverUrls(urls);
  }

  loadCourseCovers();

  return () => {
    cancelled = true;

    createdUrls.forEach((url) => {
      URL.revokeObjectURL(url);
    });
  };
}, [courses]);
  const loadPaymentSettings = useCallback(async () => {
    if (!isAdmin) return;
    setPaymentSettingsLoading(true); setError("");
    try {
      const response = await academyAPI.getPaymentSettings();
      const settings = response.settings || {};
      setPaymentSettings({
        multicaixaExpress: { number: settings.multicaixaExpress?.number || "", holder: settings.multicaixaExpress?.holder || "" },
        bfa: { holder: settings.bfa?.holder || "", account: settings.bfa?.account || "", iban: settings.bfa?.iban || "" },
        instructions: settings.instructions || ""
      });
    } catch (err) { setError(err.message || "Não foi possível carregar os dados de pagamento."); }
    finally { setPaymentSettingsLoading(false); }
  }, [isAdmin]);
    useEffect(() => { if (activeTab === "payments" && isAdmin) loadPaymentSettings(); }, [activeTab, isAdmin, loadPaymentSettings]);
    const loadPlatformPaymentSettings = useCallback(async () => {
    if (!isCenterAdmin) return;

    setPlatformPaymentSettingsLoading(true);

    try {
      const response = await academyAPI.getPlatformPaymentSettings();
      const settings = response.settings || {};

      setPlatformPaymentSettings({
        multicaixaExpress: {
          number: settings.multicaixaExpress?.number || "",
          holder: settings.multicaixaExpress?.holder || ""
        },
        bfa: {
          holder: settings.bfa?.holder || "",
          account: settings.bfa?.account || "",
          iban: settings.bfa?.iban || ""
        },
        instructions: settings.instructions || ""
      });
    } catch (err) {
      console.error(
        "[ACADEMY][PLATFORM PAYMENT SETTINGS ERROR]",
        err
      );

      setError(
        err.message ||
        "Não foi possível carregar os dados bancários da ALDAIR ONE."
      );
    } finally {
      setPlatformPaymentSettingsLoading(false);
    }
  }, [isCenterAdmin]);

  useEffect(() => {
    if (activeTab === "center" && isCenterAdmin) {
      loadPlatformPaymentSettings();
    }
  }, [activeTab, isCenterAdmin, loadPlatformPaymentSettings]);

  const loadCenterAdministration = useCallback(async () => {
    if (!isSuperAdmin) return;

    setCenterAdminLoading(true);
    setError("");
    setMessage("");

    try {
      const [centersResponse, paymentsResponse] = await Promise.all([
        centersAPI.getCenters(),
        centersAPI.getPendingPayments()
      ]);

      setManagedCenters(centersResponse.centers || []);
      setPendingCenterPayments(paymentsResponse.payments || []);
    } catch (err) {
      setError(
        err.message ||
        "Não foi possível carregar a gestão dos centros."
      );
    } finally {
      setCenterAdminLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (activeTab === "centers-admin" && isSuperAdmin) {
      loadCenterAdministration();
    }
  }, [activeTab, isSuperAdmin, loadCenterAdministration]);

  async function handleViewCenterProof(paymentId) {
  clearFeedback();
  setSelectedCenterProof(null);

  try {
    const response = await centersAPI.getPaymentProof(paymentId);

    if (!response.proof?.data) {
      throw new Error("Comprovativo não encontrado.");
    }

    setSelectedCenterProof({
      paymentId,
      ...response.proof
    });
  } catch (err) {
    setError(
      err.message ||
      "Não foi possível abrir o comprovativo."
    );
  }
}
  async function handleReviewCenterPayment(
  paymentId,
  decision,
  rejectionReason = ""
) {
  if (
    decision === "reject" &&
    !rejectionReason.trim()
  ) {
    setError("Indica o motivo da rejeição.");
    return;
  }

  const confirmed = window.confirm(
    decision === "approve"
      ? "Confirmas a aprovação deste pagamento?"
      : "Confirmas a rejeição deste pagamento?"
  );

  if (!confirmed) return;

  setCenterReviewingPayment(paymentId);
  clearFeedback();

  try {
    const response = await centersAPI.reviewPayment(
      paymentId,
      decision,
      rejectionReason
    );

    setMessage(
      response.message ||
      (decision === "approve"
        ? "Pagamento aprovado com sucesso."
        : "Pagamento rejeitado.")
    );

    setSelectedCenterProof(null);

    await loadCenterAdministration();
  } catch (err) {
    setError(
      err.message ||
      "Não foi possível atualizar o pagamento."
    );
  } finally {
    setCenterReviewingPayment(null);
  }
}
  
  function clearFeedback() { setError(""); setMessage(""); }
  
async function handleSubmitCenterPayment(event) {
  event.preventDefault();
  clearFeedback();

  if (!centerPaymentFile) {
    setError("Seleciona o comprovativo do pagamento.");
    return;
  }

  const allowedTypes = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowedTypes.includes(centerPaymentFile.type)) {
    setError("Formato inválido. Envia PDF, JPG, PNG ou WebP.");
    return;
  }

  if (centerPaymentFile.size > 5 * 1024 * 1024) {
    setError("O comprovativo não pode ultrapassar 5 MB.");
    return;
  }

  setCenterPaymentSaving(true);

  try {
    const reader = new FileReader();

    const fileData = await new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result);
      reader.onerror = () =>
        reject(new Error("Não foi possível ler o comprovativo."));

      reader.readAsDataURL(centerPaymentFile);
    });

    const response = await centersAPI.submitSubscriptionPayment({
      method: centerPaymentMethod,
      reference: centerPaymentReference.trim(),
      fileName: centerPaymentFile.name,
      mimeType: centerPaymentFile.type,
      data: fileData
    });

    setMessage(
      response.message ||
      "Comprovativo enviado. Aguarda a validação da ALDAIR ONE."
    );

    setCenterPaymentReference("");
    setCenterPaymentFile(null);

    const centerResponse = await centersAPI.getMyCenter();

    setCenterData(centerResponse.center || null);
    setCenterPayments(centerResponse.payments || []);
    setCenterSubscription(centerResponse.subscription || null);
  } catch (err) {
    setError(
      err.message ||
      "Não foi possível enviar o comprovativo."
    );
  } finally {
    setCenterPaymentSaving(false);
  }
}

  async function handleSavePaymentSettings(event) {
    event.preventDefault(); setSaving(true); clearFeedback();
    try {
      const response = await academyAPI.updatePaymentSettings({
        multicaixaExpress: { number: paymentSettings.multicaixaExpress.number.trim(), holder: paymentSettings.multicaixaExpress.holder.trim() },
        bfa: { holder: paymentSettings.bfa.holder.trim(), account: paymentSettings.bfa.account.trim(), iban: paymentSettings.bfa.iban.trim() },
        instructions: paymentSettings.instructions.trim()
      });
      setMessage(response.message || "Dados de pagamento guardados com sucesso."); await loadPaymentSettings();
    } catch (err) { setError(err.message || "Não foi possível guardar os dados de pagamento."); }
    finally { setSaving(false); }
  }

  function openForm() {
    clearFeedback();
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
  }

  // CONSULTAR ALUNOS DE UMA TURMA
  async function handleViewRoster(classItem) {
    setRosterLoading(true);
    setRosterError("");
    setSelectedRoster({
      class: classItem,
      enrollments: [],
      statistics: null
    });

    try {
      const response = await academyAPI.getClassRoster(classItem._id);

      setSelectedRoster({
        class: response.class || classItem,
        enrollments: response.enrollments || [],
        statistics: response.class?.statistics || null
      });
    } catch (err) {
      setRosterError(
        err.message || "Não foi possível carregar os alunos desta turma."
      );
    } finally {
      setRosterLoading(false);
    }
  }

  function closeRoster() {
    setSelectedRoster(null);
    setRosterError("");
  }
  // ABRIR MATERIAIS DE UMA TURMA
  async function handleOpenMaterials(classItem) {
    setSelectedMaterialClass(classItem);
    setClassMaterials([]);
    setMaterialStudents([]);
    setSelectedMaterialFile(null);
    setMaterialForm({
      type: "course",
      title: "",
      description: "",
      studentId: ""
    });

    setMaterialsLoading(true);
    clearFeedback();

    try {
      const response = await academyAPI.getClassMaterials(classItem._id);
      setClassMaterials(response.materials || []);

      if (canTeach) {
        const rosterResponse = await academyAPI.getClassRoster(classItem._id);

        const eligibleStudents = (rosterResponse.enrollments || [])
          .filter((item) =>
            ["active", "completed"].includes(item.status)
          );

        setMaterialStudents(eligibleStudents);
      }
    } catch (err) {
      setError(err.message || "Não foi possível carregar os materiais.");
      setSelectedMaterialClass(null);
    } finally {
      setMaterialsLoading(false);
    }
  }

  // PUBLICAR MATERIAL OU CERTIFICADO
  async function handleUploadMaterial(event) {
    event.preventDefault();

    if (!selectedMaterialClass || !selectedMaterialFile) {
      setError("Seleciona primeiro o ficheiro que pretendes publicar.");
      return;
    }

    if (
      selectedMaterialFile.size > 4 * 1024 * 1024
    ) {
      setError("O ficheiro não pode ultrapassar 4 MB.");
      return;
    }

    if (
      materialForm.type === "certificate" &&
      !materialForm.studentId
    ) {
      setError("Seleciona o aluno que receberá o certificado.");
      return;
    }

    setMaterialSaving(true);
    clearFeedback();

    try {
      const reader = new FileReader();

      const fileData = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = () =>
          reject(new Error("Não foi possível ler o ficheiro."));

        reader.readAsDataURL(selectedMaterialFile);
      });

      const response = await academyAPI.uploadClassMaterial(
        selectedMaterialClass._id,
        {
          type: materialForm.type,
          studentId: materialForm.type === "certificate"
            ? materialForm.studentId
            : undefined,
          title: materialForm.title.trim(),
          description: materialForm.description.trim(),
          originalName: selectedMaterialFile.name,
          mimeType: selectedMaterialFile.type,
          data: fileData
        }
      );

      setMessage(response.message || "Material publicado com sucesso.");

      setSelectedMaterialFile(null);
      setMaterialForm({
        type: "course",
        title: "",
        description: "",
        studentId: ""
      });

      const updated = await academyAPI.getClassMaterials(
        selectedMaterialClass._id
      );

      setClassMaterials(updated.materials || []);
    } catch (err) {
      setError(err.message || "Não foi possível publicar o material.");
    } finally {
      setMaterialSaving(false);
    }
  }

  // ABRIR OU DESCARREGAR UM FICHEIRO
  async function handleDownloadMaterial(material) {
    clearFeedback();

    const previewWindow = window.open("about:blank", "_blank");

    if (!previewWindow) {
      setError("Permite a abertura de janelas pop-up para consultar o ficheiro.");
      return;
    }

    try {
      const response = await academyAPI.getMaterialFile(material._id);
      const file = response.file;

      if (!file?.data) {
        throw new Error("O ficheiro não foi encontrado.");
      }

      const binary = atob(file.data);
      const bytes = new Uint8Array(binary.length);

      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const blob = new Blob([bytes], {
        type: file.mimeType || "application/octet-stream"
      });

      const objectUrl = URL.createObjectURL(blob);
      previewWindow.location.href = objectUrl;

      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (err) {
      previewWindow.close();
      setError(err.message || "Não foi possível abrir o ficheiro.");
    }
  }

  // REMOVER MATERIAL
  async function handleDeleteMaterial(materialId) {
    if (!window.confirm("Tens a certeza de que pretendes remover este ficheiro?")) {
      return;
    }

    clearFeedback();

    try {
      const response = await academyAPI.deleteMaterial(materialId);

      setClassMaterials((current) =>
        current.filter((item) => item._id !== materialId)
      );

      setMessage(response.message || "Material removido com sucesso.");
    } catch (err) {
      setError(err.message || "Não foi possível remover o material.");
    }
  }

  // ELIMINAR CURSO
  async function handleDeleteCourse(course) {
    const confirmed = window.confirm(
      `Tens a certeza de que pretendes eliminar o curso "${course.title}"?`
    );

    if (!confirmed) return;

    clearFeedback();

    try {
      const response = await academyAPI.deleteCourse(course._id);

      setCourses((current) =>
        current.filter((item) => item._id !== course._id)
      );

      setMessage(response.message || "Curso eliminado com sucesso.");
    } catch (err) {
      setError(err.message || "Não foi possível eliminar o curso.");
    }
  }

  // ELIMINAR TURMA
  async function handleDeleteClass(classItem) {
    const confirmed = window.confirm(
      `Tens a certeza de que pretendes eliminar a turma "${classItem.name}"?`
    );

    if (!confirmed) return;

    clearFeedback();

    try {
      const response = await academyAPI.deleteClass(classItem._id);

      setClasses((current) =>
        current.filter((item) => item._id !== classItem._id)
      );

      setMessage(response.message || "Turma eliminada com sucesso.");
    } catch (err) {
      setError(err.message || "Não foi possível eliminar a turma.");
    }
  }

  function closeMaterials() {
    setSelectedMaterialClass(null);
    setClassMaterials([]);
    setMaterialStudents([]);
    setSelectedMaterialFile(null);
  }
  async function handleCreateCourse(event) {
  event.preventDefault();

  setSaving(true);
  clearFeedback();

  try {
    // 1. Criar primeiro o curso
    const response = await academyAPI.createCourse({
      title: courseForm.title.trim(),
      summary: courseForm.summary.trim(),
      description: courseForm.description.trim(),
      category: courseForm.category.trim(),
      level: courseForm.level,
      price: {
        amount: Number(courseForm.price),
        currency: "AOA"
      },
      durationHours: Number(courseForm.durationHours)
    });

    const createdCourse = response.course;

    if (!createdCourse?._id) {
      throw new Error(
        "O servidor não devolveu o identificador do curso criado."
      );
    }

    let successMessage =
      response.message || "Curso criado com sucesso.";

    // 2. Carregar a capa, caso tenha sido selecionada
    if (courseCoverFile) {
      try {
        const imageData = await new Promise((resolve, reject) => {
          const reader = new FileReader();

          reader.onload = () => {
            resolve(String(reader.result || ""));
          };

          reader.onerror = () => {
            reject(
              new Error("Não foi possível ler a imagem selecionada.")
            );
          };

          reader.readAsDataURL(courseCoverFile);
        });

        await academyAPI.uploadCourseCover(
          createdCourse._id,
          imageData,
          courseCoverFile.type
        );

        successMessage =
          "Curso criado e imagem de capa carregada com sucesso.";

      } catch (imageError) {
        successMessage =
          `Curso criado, mas ocorreu um erro ao carregar a capa: ${imageError.message}`;
      }
    }

    // 3. Limpar o formulário
    setCourseForm({
      title: "",
      summary: "",
      description: "",
      category: "",
      level: "beginner",
      price: "0",
      durationHours: "0"
    });

    setCourseCoverFile(null);
    setShowForm(false);

    setMessage(successMessage);

    // 4. Atualizar os dados apresentados
    await loadData();

  } catch (err) {
    setError(
      err.message || "Não foi possível criar o curso."
    );
  } finally {
    setSaving(false);
  }
}

  async function handlePublishCourse(course) {
    clearFeedback();

    try {
      const nextStatus =
        course.status === "published" ? "draft" : "published";

      const response = await academyAPI.updateCourseStatus(
        course._id,
        nextStatus
      );

      setMessage(response.message || "Estado do curso atualizado.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateClass(event) {
    event.preventDefault();
    setSaving(true);
    clearFeedback();

    try {
      const response = await academyAPI.createClass({
        ...classForm,
        capacity: Number(classForm.capacity),
        startDate: new Date(classForm.startDate).toISOString(),
        endDate: new Date(classForm.endDate).toISOString()
      });

      setMessage(response.message || "Turma criada com sucesso.");

      setClassForm({
        name: "",
        description: "",
        course: "",
        instructor: "",
        capacity: "30",
        modality: "online",
        startDate: "",
        endDate: ""
      });

      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleClassStatus(classItem, status) {
    clearFeedback();

    try {
      const response = await academyAPI.updateClassStatus(
        classItem._id,
        status
      );

      setMessage(response.message || "Estado da turma atualizado.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleEnrollment(classItem) {
  clearFeedback();

  const amount = Number(classItem.course?.price?.amount || 0);

  // Inscrição gratuita: manter o processo actual.
  if (amount <= 0) {
    try {
      const response = await academyAPI.enrollInClass(
        classItem._id,
        {}
      );

      setMessage(
        response.message || "Inscrição realizada com sucesso."
      );

      await loadData();
    } catch (err) {
      setError(
        err.message || "Não foi possível realizar a inscrição."
      );
    }

    return;
  }

  try {
    // Consultar os pagamentos associados especificamente à turma.
    const response = await academyAPI.getPaymentSettings(
      classItem._id
    );

    const settings = response.settings || {};

const methods = Array.isArray(settings.methods)
  ? settings.methods.filter(
      (method) => method && method.active !== false
    )
  : [];

// Manter compatibilidade com os pagamentos da plataforma.
setPaymentSettings({
  multicaixaExpress: {
    number: settings.multicaixaExpress?.number || "",
    holder: settings.multicaixaExpress?.holder || ""
  },
  bfa: {
    holder: settings.bfa?.holder || "",
    account: settings.bfa?.account || "",
    iban: settings.bfa?.iban || ""
  },
  instructions: settings.instructions || ""
});

setEnrollmentPaymentSettings({
  ...settings,
  methods,
  instructions: settings.instructions || ""
});

    // Centros: seleccionar o primeiro método activo.
    // Plataforma: manter compatibilidade com os métodos antigos.
    setEnrollmentPaymentMethod(
      methods.length > 0
        ? String(methods[0]._id)
        : (
            Array.isArray(settings.methods)
              ? ""
              : "multicaixa_express"
          )
    );

    setEnrollmentPaymentConfirmed(false);
    setEnrollmentProof(null);
    setSelectedEnrollmentClass(classItem);

  } catch (err) {
    setError(
      err.message ||
      "Não foi possível carregar os dados de pagamento."
    );
  }
}
  async function handleViewEnrollmentProof(enrollmentId) {
    clearFeedback();

    // Abrir a janela diretamente no clique para evitar bloqueio de pop-ups.
    const previewWindow = window.open("about:blank", "_blank");

    if (!previewWindow) {
      setError("Permite a abertura de janelas pop-up para visualizar o comprovativo.");
      return;
    }

    try {
      previewWindow.document.title = "A carregar comprovativo...";

      const response = await academyAPI.getEnrollmentProof(enrollmentId);
      const proof = response.proof;

      if (!proof?.data) {
        throw new Error("Comprovativo não encontrado.");
      }

      const binary = atob(proof.data);
      const bytes = new Uint8Array(binary.length);

      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const mimeType = proof.mimeType || "application/pdf";
      const blob = new Blob([bytes], { type: mimeType });
      const objectUrl = URL.createObjectURL(blob);

      previewWindow.location.href = objectUrl;

      // Libertar o endereço temporário após algum tempo.
      setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 60000);

    } catch (err) {
      previewWindow.close();
      setError(err.message || "Não foi possível abrir o comprovativo.");
    }
  }

  async function handleActivateEnrollment(enrollmentId) {
    clearFeedback();

    try {
      const response = await academyAPI.activateEnrollment(enrollmentId);

      setMessage(response.message || "Inscrição ativada.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  // ATUALIZAR O PROGRESSO DE UMA INSCRIÇÃO
  function handleProgressUpdated(updatedEnrollment) {
    setEnrollments((current) =>
      current.map((item) =>
        item._id === updatedEnrollment._id
          ? updatedEnrollment
          : item
      )
    );
  }
    // AGENDAR AULA ONLINE
  async function handleCreateSession(event) {
    event.preventDefault();
    setSaving(true);
    clearFeedback();

    try {
      const response = await academyAPI.createLiveSession({
        ...sessionForm,
        scheduledStart: new Date(
          sessionForm.scheduledStart
        ).toISOString(),
        scheduledEnd: new Date(
          sessionForm.scheduledEnd
        ).toISOString()
      });

      setMessage(response.message || "Aula online agendada.");

      setSessionForm({
        title: "",
        description: "",
        class: "",
        scheduledStart: "",
        scheduledEnd: "",
        recordingEnabled: false
      });

      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // CANCELAR AULA ONLINE
  async function handleCancelSession(session) {
    const confirmed = window.confirm(
      `Pretendes cancelar a aula "${session.title}"? A aula continuará registada no histórico.`
    );

    if (!confirmed) return;

    clearFeedback();

    try {
      const response = await academyAPI.cancelLiveSession(
        session._id,
        "Cancelada pelo administrador ou formador responsável."
      );

      setSessions((current) =>
        current.map((item) =>
          item._id === session._id
            ? { ...item, status: "cancelled", cancelledAt: new Date().toISOString() }
            : item
        )
      );

      setMessage(response.message || "Aula cancelada com sucesso.");
    } catch (err) {
      setError(err.message || "Não foi possível cancelar a aula.");
    }
  }

  // ELIMINAR AULA ONLINE
  async function handleDeleteSession(session) {
    const confirmed = window.confirm(
      `Tens a certeza de que pretendes eliminar definitivamente a aula "${session.title}"? Esta operação só é permitida para sessões sem gravações ou histórico de realização.`
    );

    if (!confirmed) return;

    clearFeedback();

    try {
      const response = await academyAPI.deleteLiveSession(
        session._id
      );

      setSessions((current) =>
        current.filter((item) => item._id !== session._id)
      );

      setMessage(response.message || "Aula eliminada com sucesso.");
    } catch (err) {
      setError(err.message || "Não foi possível eliminar a aula.");
    }
  }


async function handleSubmitEnrollment(event) {
  event.preventDefault();

  if (!selectedEnrollmentClass) return;

  const isCenterClass = Boolean(
    selectedEnrollmentClass.centerId ||
    selectedEnrollmentClass.course?.centerId
  );

  const activeMethods = Array.isArray(
    enrollmentPaymentSettings.methods
  )
    ? enrollmentPaymentSettings.methods.filter(
        (method) => method && method.active !== false
      )
    : [];

  if (isCenterClass) {
    const selectedMethod = activeMethods.find(
      (method) =>
        String(method._id) === String(enrollmentPaymentMethod)
    );

    if (!selectedMethod) {
      setError(
        "Este método de pagamento não está disponível. Actualiza a página e selecciona outro método."
      );
      return;
    }
  } else if (
    !["multicaixa_express", "bfa_transfer"].includes(
      enrollmentPaymentMethod
    )
  ) {
    setError("Selecciona um método de pagamento válido.");
    return;
  }

  if (!enrollmentPaymentConfirmed) {
    setError("Confirma que já realizaste o pagamento.");
    return;
  }

  if (!enrollmentProof) {
    setError("Anexa o comprovativo do pagamento.");
    return;
  }

  setSaving(true);
  clearFeedback();

  try {
    const reader = new FileReader();

    const fileData = await new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result);
      reader.onerror = () =>
        reject(new Error("Não foi possível ler o comprovativo."));
      reader.readAsDataURL(enrollmentProof);
    });

    const base64Data = String(fileData).split(",")[1];

    if (!base64Data) {
      throw new Error("Não foi possível processar o comprovativo.");
    }

    const response = await academyAPI.enrollInClass(
      selectedEnrollmentClass._id,
      {
        paymentConfirmed: true,
        paymentMethod: enrollmentPaymentMethod,
        proof: {
          originalName: enrollmentProof.name,
          mimeType: enrollmentProof.type,
          data: base64Data
        }
      }
    );

    setSelectedEnrollmentClass(null);
    setEnrollmentProof(null);
    setEnrollmentPaymentConfirmed(false);
    setEnrollmentPaymentMethod("");
    setEnrollmentPaymentSettings({
      methods: [],
      instructions: ""
    });

    setMessage(
      response.message ||
      "Inscrição enviada. Aguarda a confirmação do pagamento."
    );

    await loadData();

  } catch (err) {
    setError(
      err.message || "Não foi possível enviar a inscrição."
    );
  } finally {
    setSaving(false);
  }
}

function renderEnrollmentModal() {
  if (!selectedEnrollmentClass) return null;

  const methods = Array.isArray(enrollmentPaymentSettings.methods)
    ? enrollmentPaymentSettings.methods.filter(
        (method) => method && method.active !== false
      )
    : [];

  const selectedMethod = methods.find(
    (method) =>
      String(method._id) === String(enrollmentPaymentMethod)
  );

  const isCenterClass = Boolean(
    selectedEnrollmentClass.centerId ||
    selectedEnrollmentClass.course?.centerId
  );

  const hasPaymentMethods = isCenterClass
    ? methods.length > 0
    : true;

  return (
    <div className="academy-modal-backdrop">
      <section className="academy-modal">
        <div className="academy-modal-heading">
          <div>
            <span>ALDAIR ONE ACADEMY</span>
            <h2>Inscrição na turma</h2>
            <p>{selectedEnrollmentClass.name}</p>
          </div>

          <button
            type="button"
            onClick={() => setSelectedEnrollmentClass(null)}
            aria-label="Fechar inscrição"
          >
            <X size={20} />
          </button>
        </div>

        <div>
          <p>
            Curso:{" "}
            <strong>{selectedEnrollmentClass.course?.title}</strong>
          </p>

          <p>
            Valor a pagar:{" "}
            <strong>
              {formatPrice(selectedEnrollmentClass.course?.price)}
            </strong>
          </p>
        </div>

        {!hasPaymentMethods ? (
          <div className="academy-payment-details">
            <h3>Métodos de pagamento indisponíveis</h3>
            <p>
              Este centro ainda não configurou métodos de pagamento.
              Contacta a administração do centro.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmitEnrollment}>
            <label>Método de pagamento</label>

            <select
              value={enrollmentPaymentMethod}
              onChange={(event) =>
                setEnrollmentPaymentMethod(event.target.value)
              }
              required
            >
              {isCenterClass ? (
                methods.map((method) => (
                  <option
                    key={method._id}
                    value={String(method._id)}
                  >
                    {method.name}
                  </option>
                ))
              ) : (
                <>
                  <option value="multicaixa_express">
                    MULTICAIXA Express
                  </option>
                  <option value="bfa_transfer">
                    Transferência bancária — BFA
                  </option>
                </>
              )}
            </select>

            {isCenterClass && selectedMethod && (
              <div className="academy-payment-details">
                <h3>{selectedMethod.name}</h3>

                {selectedMethod.holder && (
                  <p>
                    Titular: <strong>{selectedMethod.holder}</strong>
                  </p>
                )}

                {selectedMethod.account && (
                  <p>
                    Conta: <strong>{selectedMethod.account}</strong>
                  </p>
                )}

                {selectedMethod.phone && (
                  <p>
                    Telefone: <strong>{selectedMethod.phone}</strong>
                  </p>
                )}

                {selectedMethod.iban && (
                  <p>
                    IBAN: <strong>{selectedMethod.iban}</strong>
                  </p>
                )}

                {selectedMethod.instructions && (
                  <div>
                    <strong>Instruções:</strong>
                    <p>{selectedMethod.instructions}</p>
                  </div>
                )}
              </div>
            )}

            {!isCenterClass && (
              <div className="academy-payment-details">
                {enrollmentPaymentMethod === "multicaixa_express" ? (
                  <>
                    <h3>Pagamento por MULTICAIXA Express</h3>
                    <p>
                      Número:{" "}
                      <strong>
                        {paymentSettings.multicaixaExpress?.number ||
                          "Não configurado"}
                      </strong>
                    </p>
                    <p>
                      Titular:{" "}
                      <strong>
                        {paymentSettings.multicaixaExpress?.holder ||
                          "Não configurado"}
                      </strong>
                    </p>
                  </>
                ) : (
                  <>
                    <h3>Transferência bancária — BFA</h3>
                    <p>
                      Titular:{" "}
                      <strong>
                        {paymentSettings.bfa?.holder ||
                          "Não configurado"}
                      </strong>
                    </p>
                    <p>
                      Conta:{" "}
                      <strong>
                        {paymentSettings.bfa?.account ||
                          "Não configurada"}
                      </strong>
                    </p>
                    <p>
                      IBAN:{" "}
                      <strong>
                        {paymentSettings.bfa?.iban ||
                          "Não configurado"}
                      </strong>
                    </p>
                  </>
                )}
              </div>
            )}

            {enrollmentPaymentSettings.instructions && (
              <div className="academy-payment-details">
                <h3>Instruções gerais</h3>
                <p>{enrollmentPaymentSettings.instructions}</p>
              </div>
            )}

            <label>Comprovativo de pagamento</label>

            <input
              type="file"
              accept=".pdf,image/jpeg,image/png"
              required
              onChange={(event) => {
                const file = event.target.files?.[0];

                if (!file) {
                  setEnrollmentProof(null);
                  return;
                }

                const allowedTypes = [
                  "application/pdf",
                  "image/jpeg",
                  "image/png"
                ];

                if (!allowedTypes.includes(file.type)) {
                  setEnrollmentProof(null);
                  event.target.value = "";
                  setError("Anexa um PDF ou uma imagem JPG/PNG.");
                  return;
                }

                if (file.size > 5 * 1024 * 1024) {
                  setEnrollmentProof(null);
                  event.target.value = "";
                  setError("O comprovativo não pode ultrapassar 5 MB.");
                  return;
                }

                clearFeedback();
                setEnrollmentProof(file);
              }}
            />

            {enrollmentProof && (
              <p>
                Ficheiro seleccionado:{" "}
                <strong>{enrollmentProof.name}</strong>
              </p>
            )}

            <label className="academy-checkbox-label">
              <input
                type="checkbox"
                checked={enrollmentPaymentConfirmed}
                onChange={(event) =>
                  setEnrollmentPaymentConfirmed(event.target.checked)
                }
              />
              Confirmo que já realizei o pagamento.
            </label>

            <button
              type="submit"
              disabled={
                saving ||
                !enrollmentProof ||
                !enrollmentPaymentConfirmed ||
                (isCenterClass && !selectedMethod)
              }
            >
              {saving ? "A enviar inscrição..." : "Enviar inscrição"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}


  // ABRIR FORMULÁRIOS
  function renderForm() {
    if (!showForm) return null;

    return (
      <div className="academy-modal-backdrop">
        <section className="academy-modal">
          <div className="academy-modal-heading">
            <div>
              <span>ALDAIR ONE ACADEMY</span>
              <h2>
                {activeTab === "courses" && "Criar novo curso"}
                {activeTab === "classes" && "Criar nova turma"}
                {activeTab === "sessions" && "Agendar aula online"}
              </h2>
            </div>

            <button
              type="button"
              onClick={closeForm}
              aria-label="Fechar formulário"
            >
              <X size={20} />
            </button>
          </div>

          {activeTab === "courses" && (
            <form onSubmit={handleCreateCourse}>
              <label>Título do curso</label>
              <input
                required
                maxLength={150}
                value={courseForm.title}
                onChange={(e) =>
                  setCourseForm({
                    ...courseForm,
                    title: e.target.value
                  })
                }
                placeholder="Ex.: Programação JavaScript"
              />

              <label>Resumo</label>
              <input
                required
                maxLength={300}
                value={courseForm.summary}
                onChange={(e) =>
                  setCourseForm({
                    ...courseForm,
                    summary: e.target.value
                  })
                }
                placeholder="Breve apresentação do curso"
              />

              <label>Descrição completa</label>
              <textarea
                value={courseForm.description}
                onChange={(e) =>
                  setCourseForm({
                    ...courseForm,
                    description: e.target.value
                  })
                }
                placeholder="Conteúdo e objetivos do curso"
              />

              <label>Categoria</label>
              <input
                required
                value={courseForm.category}
                onChange={(e) =>
                  setCourseForm({
                    ...courseForm,
                    category: e.target.value
                  })
                }
                placeholder="Ex.: Tecnologia"
              />

              <div className="academy-form-grid">
                <div>
                  <label>Nível</label>
                  <select
                    value={courseForm.level}
                    onChange={(e) =>
                      setCourseForm({
                        ...courseForm,
                        level: e.target.value
                      })
                    }
                  >
                    <option value="beginner">Iniciante</option>
                    <option value="intermediate">Intermédio</option>
                    <option value="advanced">Avançado</option>
                  </select>
                </div>

                <div>
                  <label>Preço (AOA)</label>
                  <input
                    type="number"
                    min="0"
                    value={courseForm.price}
                    onChange={(e) =>
                      setCourseForm({
                        ...courseForm,
                        price: e.target.value
                      })
                    }
                  />
                </div>
              </div>

              <label>Duração estimada (horas)</label>
              <input
                type="number"
                min="0"
                value={courseForm.durationHours}
                onChange={(e) =>
                  setCourseForm({
                    ...courseForm,
                    durationHours: e.target.value
                  })
                }
              />
              <CourseCoverUpload
  file={courseCoverFile}
  onChange={(file, errorMessage) => {
    setCourseCoverFile(file);

    if (errorMessage) {
      setError(errorMessage);
    } else {
      setError("");
    }
  }}
/>
              <button disabled={saving} type="submit">
                {saving ? "A criar..." : "Criar curso"}
              </button>
            </form>
          )}
                    {activeTab === "classes" && (
            <form onSubmit={handleCreateClass}>
              <label>Nome da turma</label>
              <input
                required
                value={classForm.name}
                onChange={(e) =>
                  setClassForm({
                    ...classForm,
                    name: e.target.value
                  })
                }
                placeholder="Ex.: Turma JavaScript 01"
              />

              <label>Descrição</label>
              <textarea
                value={classForm.description}
                onChange={(e) =>
                  setClassForm({
                    ...classForm,
                    description: e.target.value
                  })
                }
              />

              <label>Curso</label>
              <select
                required
                value={classForm.course}
                onChange={(e) =>
                  setClassForm({
                    ...classForm,
                    course: e.target.value
                  })
                }
              >
                <option value="">Seleciona um curso publicado</option>
                {courses
                  .filter((course) => course.status === "published")
                  .map((course) => (
                    <option key={course._id} value={course._id}>
                      {course.title}
                    </option>
                  ))}
              </select>

              <label>Formador</label>
              <select
                required
                value={classForm.instructor}
                onChange={(e) =>
                  setClassForm({
                    ...classForm,
                    instructor: e.target.value
                  })
                }
              >
                <option value="">Seleciona um formador</option>
                {instructors.map((instructor) => (
                  <option key={instructor._id} value={instructor._id}>
                    {instructor.name} — {instructor.email}
                  </option>
                ))}
              </select>

              <div className="academy-form-grid">
                <div>
                  <label>Capacidade de alunos</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={classForm.capacity}
                    onChange={(e) =>
                      setClassForm({
                        ...classForm,
                        capacity: e.target.value
                      })
                    }
                  />
                </div>

                <div>
                  <label>Modalidade</label>
                  <select
                    value={classForm.modality}
                    onChange={(e) =>
                      setClassForm({
                        ...classForm,
                        modality: e.target.value
                      })
                    }
                  >
                    <option value="online">Online</option>
                    <option value="in_person">Presencial</option>
                    <option value="hybrid">Híbrida</option>
                  </select>
                </div>
              </div>

              <label>Data de início</label>
              <input
                type="date"
                required
                value={classForm.startDate}
                onChange={(e) =>
                  setClassForm({
                    ...classForm,
                    startDate: e.target.value
                  })
                }
              />

              <label>Data de término</label>
              <input
                type="date"
                required
                value={classForm.endDate}
                onChange={(e) =>
                  setClassForm({
                    ...classForm,
                    endDate: e.target.value
                  })
                }
              />

              <button disabled={saving} type="submit">
                {saving ? "A criar..." : "Criar turma"}
              </button>
            </form>
          )}

          {activeTab === "sessions" && (
            <form onSubmit={handleCreateSession}>
              <label>Título da aula</label>
              <input
                required
                value={sessionForm.title}
                onChange={(e) =>
                  setSessionForm({
                    ...sessionForm,
                    title: e.target.value
                  })
                }
                placeholder="Ex.: Aula 01 — Introdução"
              />

              <label>Descrição</label>
              <textarea
                value={sessionForm.description}
                onChange={(e) =>
                  setSessionForm({
                    ...sessionForm,
                    description: e.target.value
                  })
                }
              />

              <label>Turma</label>
              <select
                required
                value={sessionForm.class}
                onChange={(e) =>
                  setSessionForm({
                    ...sessionForm,
                    class: e.target.value
                  })
                }
              >
                <option value="">Seleciona a turma</option>
                {classes.map((classItem) => (
                  <option key={classItem._id} value={classItem._id}>
                    {classItem.name}
                  </option>
                ))}
              </select>

              <label>Início da aula</label>
              <input
                type="datetime-local"
                required
                value={sessionForm.scheduledStart}
                onChange={(e) =>
                  setSessionForm({
                    ...sessionForm,
                    scheduledStart: e.target.value
                  })
                }
              />

              <label>Fim da aula</label>
              <input
                type="datetime-local"
                required
                value={sessionForm.scheduledEnd}
                onChange={(e) =>
                  setSessionForm({
                    ...sessionForm,
                    scheduledEnd: e.target.value
                  })
                }
              />

              {(isAdmin || user?.role === "instructor") && (
                <label className="academy-checkbox-label">
                  <input
                    type="checkbox"
                    checked={sessionForm.recordingEnabled}
                    onChange={(e) =>
                      setSessionForm({
                        ...sessionForm,
                        recordingEnabled: e.target.checked
                      })
                    }
                  />
                  Permitir gravação desta aula
                </label>
              )}

              <button disabled={saving} type="submit">
                {saving ? "A agendar..." : "Agendar aula"}
              </button>
            </form>
          )}
        </section>
      </div>
    );
  }
    // LISTA DE ALUNOS DA TURMA
  function renderRoster() {
    if (!selectedRoster) return null;

    const rosterClass = selectedRoster.class;
    const statistics = selectedRoster.statistics;
    const roster = selectedRoster.enrollments || [];

    return (
      <div
        className="academy-modal-backdrop"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeRoster();
        }}
      >
        <section
          className="academy-modal academy-roster-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Lista de alunos da turma"
        >
          <div className="academy-modal-heading">
            <div>
              <span>ALDAIR ONE ACADEMY</span>
              <h2>Alunos da turma</h2>
              <p>{rosterClass?.name}</p>
            </div>

            <button
              type="button"
              onClick={closeRoster}
              aria-label="Fechar lista de alunos"
            >
              <X size={20} />
            </button>
          </div>

          {rosterLoading ? (
            <div className="academy-loading">
              <RefreshCw size={24} />
              <span>A carregar alunos...</span>
            </div>
          ) : rosterError ? (
            <div className="academy-alert error">
              <AlertCircle size={18} />
              {rosterError}
            </div>
          ) : (
            <>
              {statistics && (
                <div className="academy-roster-stats">
                  <div>
                    <strong>{statistics.active ?? 0}</strong>
                    <span>Ativos</span>
                  </div>
                  <div>
                    <strong>{statistics.pending ?? 0}</strong>
                    <span>Pendentes</span>
                  </div>
                  <div>
                    <strong>{statistics.completed ?? 0}</strong>
                    <span>Concluídos</span>
                  </div>
                  <div>
                    <strong>{statistics.cancelled ?? 0}</strong>
                    <span>Cancelados</span>
                  </div>
                  <div>
                    <strong>{statistics.available ?? 0}</strong>
                    <span>Vagas livres</span>
                  </div>
                </div>
              )}

              {roster.length === 0 ? (
                <div className="academy-empty">
                  <Users size={30} />
                  <strong>Esta turma ainda não tem inscrições.</strong>
                  <span>Os alunos inscritos aparecerão aqui.</span>
                </div>
              ) : (
                <div className="academy-roster-list">
                  {roster.map((enrollment) => (
                    <article
                      className="academy-roster-student"
                      key={enrollment._id}
                    >
                      <div className="academy-roster-avatar">
                        <GraduationCap size={21} />
                      </div>

                      <div className="academy-roster-info">
                        <strong>
                          {enrollment.student?.name || "Aluno sem nome"}
                        </strong>
                        <span>
                          <Mail size={13} />
                          {enrollment.student?.email || "Email não disponível"}
                        </span>
                        <small>
                          Inscrição: {formatDate(enrollment.enrolledAt)}
                        </small>
                      </div>

                      <span
                        className={`academy-status ${enrollment.status}`}
                      >
                        {statusLabel(enrollment.status)}
                      </span>
                    </article>
                  ))}
                </div>
              )}

              <div className="academy-roster-footer">
                <span>
                  {roster.length} inscrição(ões) registada(s)
                </span>
                <button type="button" onClick={closeRoster}>
                  Fechar
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    );
  }
  
  // JANELA DE MATERIAIS, AULAS E CERTIFICADOS
  function renderMaterialsModal() {
    if (!selectedMaterialClass) return null;

    const typeLabels = {
      course: "Material geral do curso",
      lesson: "Material de aula",
      certificate: "Certificado"
    };

    return (
      <div className="academy-modal-backdrop">
        <section className="academy-modal">
          <div className="academy-modal-heading">
            <div>
              <span>ALDAIR ONE ACADEMY</span>
              <h2>Materiais da turma</h2>
              <p>{selectedMaterialClass.name}</p>
            </div>

            <button
              type="button"
              onClick={closeMaterials}
              aria-label="Fechar materiais"
            >
              <X size={20} />
            </button>
          </div>

          {canTeach && (
            <form onSubmit={handleUploadMaterial}>
              <h3>Publicar novo material</h3>

              <label>Tipo de publicação</label>
              <select
                value={materialForm.type}
                onChange={(event) =>
                  setMaterialForm((current) => ({
                    ...current,
                    type: event.target.value,
                    studentId: ""
                  }))
                }
              >
                <option value="course">
                  Material geral do curso
                </option>
                <option value="lesson">
                  Material de uma aula
                </option>
                <option value="certificate">
                  Certificado de aluno
                </option>
              </select>

              {materialForm.type === "certificate" && (
                <>
                  <label>Aluno que receberá o certificado</label>
                  <select
                    required
                    value={materialForm.studentId}
                    onChange={(event) =>
                      setMaterialForm((current) => ({
                        ...current,
                        studentId: event.target.value
                      }))
                    }
                  >
                    <option value="">Seleciona o aluno</option>

                    {materialStudents.map((item) => (
                      <option
                        key={item._id}
                        value={item.student?._id}
                      >
                        {item.student?.name || "Aluno"} —{" "}
                        {item.student?.email || ""}
                      </option>
                    ))}
                  </select>

                  {materialStudents.length === 0 && (
                    <p>
                      Não existem alunos ativos ou concluídos nesta turma.
                    </p>
                  )}
                </>
              )}

              <label>Título</label>
              <input
                required
                maxLength={180}
                value={materialForm.title}
                onChange={(event) =>
                  setMaterialForm((current) => ({
                    ...current,
                    title: event.target.value
                  }))
                }
                placeholder="Ex.: Aula 01 — Introdução"
              />

              <label>Descrição</label>
              <textarea
                maxLength={1000}
                value={materialForm.description}
                onChange={(event) =>
                  setMaterialForm((current) => ({
                    ...current,
                    description: event.target.value
                  }))
                }
                placeholder="Informações sobre este ficheiro..."
              />

              <label>Selecionar documento ou imagem</label>
              <input
                type="file"
                required
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                onChange={(event) => {
                  const file = event.target.files?.[0] || null;

                  const allowedTypes = [
                    "application/pdf",
                    "image/jpeg",
                    "image/png",
                    "image/webp",
                    "application/msword",
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  ];

                  if (file && !allowedTypes.includes(file.type)) {
                    event.target.value = "";
                    setSelectedMaterialFile(null);
                    setError("Formato não permitido. Usa PDF, imagem ou Word.");
                    return;
                  }

                  if (file && file.size > 4 * 1024 * 1024) {
                    event.target.value = "";
                    setSelectedMaterialFile(null);
                    setError("O ficheiro não pode ultrapassar 4 MB.");
                    return;
                  }

                  clearFeedback();
                  setSelectedMaterialFile(file);
                }}
              />

              {selectedMaterialFile && (
                <p>
                  Ficheiro selecionado:{" "}
                  <strong>{selectedMaterialFile.name}</strong>
                </p>
              )}

              <button
                type="submit"
                disabled={
                  materialSaving ||
                  !selectedMaterialFile ||
                  (materialForm.type === "certificate" &&
                    !materialForm.studentId)
                }
              >
                {materialSaving ? "A publicar..." : "Publicar material"}
              </button>
            </form>
          )}

          <div style={{ marginTop: "24px" }}>
            <h3>Ficheiros disponibilizados</h3>

            {materialsLoading ? (
              <div className="academy-loading">
                <RefreshCw size={22} />
                <span>A carregar materiais...</span>
              </div>
            ) : classMaterials.length === 0 ? (
              <div className="academy-empty">
                <FileText size={30} />
                <strong>Ainda não existem materiais.</strong>
                <span>
                  Os documentos publicados aparecerão aqui.
                </span>
              </div>
            ) : (
              <div className="academy-list">
                {classMaterials.map((material) => (
                  <article
                    className="academy-list-card"
                    key={material._id}
                  >
                    <div className="academy-list-icon">
                      <FileText size={23} />
                    </div>

                    <div className="academy-list-main">
                      <h3>{material.title}</h3>

                      <p>
                        {typeLabels[material.type] || "Documento"}
                      </p>

                      {material.description && (
                        <p>{material.description}</p>
                      )}

                      <div className="academy-list-details">
                        <span>{material.originalName}</span>
                        <span>
                          {(material.size / 1024).toFixed(0)} KB
                        </span>
                      </div>

                      {canTeach && material.student && (
                        <small>
                          Certificado de: {material.student.name}
                        </small>
                      )}
                    </div>

                    <div className="academy-list-actions">
                      <button
                        type="button"
                        onClick={() => handleDownloadMaterial(material)}
                      >
                        <Download size={15} />
                        Abrir ficheiro
                      </button>

                      {canTeach && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMaterial(material._id)}
                        >
                          <Trash2 size={15} />
                          Remover
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    );
  }
  async function handleCenterApplicationSubmit(event) {
  event.preventDefault();
  setError("");

  const requiredFields = [
    "name",
    "nif",
    "email",
    "phone",
    "address"
  ];

  const missingField = requiredFields.some(
    (field) => !centerApplicationForm[field].trim()
  );

  if (missingField) {
    setError("Preenche todos os campos obrigatórios.");
    return;
  }

  setCenterApplicationSaving(true);

  try {
    const response = await centersAPI.apply(centerApplicationForm);

    window.alert(
      response.message ||
      "Candidatura submetida com sucesso. Aguarda a aprovação."
    );

    // O backend já alterou o perfil para center_admin.
    // Recarregar permite abrir o painel do centro com o novo perfil.
    window.location.reload();
  } catch (err) {
    setError(err.message || "Não foi possível submeter a candidatura.");
  } finally {
    setCenterApplicationSaving(false);
  }
}
  // FILTRAR CENTROS DE FORMAÇÃO
const filteredDirectoryCenters = directoryCenters.filter((center) => {
  const search = centerSearch.trim().toLowerCase();

  if (!search) return true;

  return [
    center.name,
    center.province,
    center.address
  ].some((value) =>
    String(value || "").toLowerCase().includes(search)
  );
});
  // FILTRAR CURSOS DISPONÍVEIS
const filteredCourses = courses.filter((course) => {
  const search = courseSearch.trim().toLowerCase();

  if (!search) return true;

  const centerName = directoryCenters.find(
    (center) =>
      String(center._id) === String(course.centerId)
  )?.name || "ALDAIR ONE Academy";

  return [
    course.title,
    course.category,
    course.summary,
    course.description,
    course.level,
    centerName
  ].some((value) =>
    String(value || "").toLowerCase().includes(search)
  );
});
  const tabs = [
  { id: "courses", label: "Cursos", icon: BookOpen },
  { id: "classes", label: "Turmas", icon: Users },
  { id: "enrollments", label: "Inscrições", icon: ClipboardList },
  { id: "sessions", label: "Aulas online", icon: Video },
    ...(isCenterAdmin
  ? [{
      id: "center-instructors",
      label: "Formadores do Centro",
      icon: UserCheck
    }]
  : []),
     {
    id: "centers-directory",
    label: "Centros de Formação",
    icon: GraduationCap
  },
  ...(isAdmin
    ? [{ id: "payments", label: "Pagamentos", icon: ClipboardList }]
    : []),

  { id: "center", label: "Meu Centro", icon: GraduationCap },

...(isSuperAdmin
  ? [{ id: "centers-admin", label: "Centros", icon: Users }]
  : [])
];

  return (
    <div className="academy-page">

      <div className="academy-header">
        <div>
          <span className="academy-eyebrow">
            APRENDIZAGEM · FORMAÇÃO · TECNOLOGIA
          </span>
          <h1>ALDAIR ONE Academy</h1>
          <p>
            Aprende, ensina e acompanha a tua evolução numa
            plataforma integrada.
          </p>
        </div>

        <div className="academy-header-icon">
          <GraduationCap size={36} />
        </div>
      </div>

      <div className="academy-role-info">
        <GraduationCap size={18} />
        <span>
          Acesso: <strong>{ROLE_LABELS[role] || "Utilizador"}</strong>
        </span>
      </div>

      {error && (
        <div className="academy-alert error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {message && (
        <div className="academy-alert success">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      <div className="academy-toolbar">
        <div className="academy-tabs">
          {tabs.map((tab) => {
            const Icon = tab.icon;

            return (
              <button
                key={tab.id}
                className={activeTab === tab.id ? "active" : ""}
                onClick={() => {
                  setActiveTab(tab.id);
                  setShowForm(false);
                  clearFeedback();
                }}
              >
                <Icon size={17} />
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          className="academy-refresh"
          onClick={loadData}
          disabled={loading}
          title="Atualizar dados"
        >
          <RefreshCw size={17} />
        </button>
      </div>
            <div className="academy-section-heading">
        <div>
          <h2>
            {tabs.find((tab) => tab.id === activeTab)?.label}
          </h2>
          <p>
            {activeTab === "courses" &&
              "Explora os cursos disponíveis na Academia."}
            {activeTab === "classes" &&
              "Consulta as turmas, os alunos e acompanha as inscrições."}
            {activeTab === "enrollments" &&
              "Acompanha os pedidos e o estado das inscrições."}
            {activeTab === "sessions" && "Consulta e agenda sessões de videoconferência."}
            {activeTab === "centers-directory" &&
  "Descobre centros de formação, consulta os seus cursos e escolhe uma turma para te inscreveres."}
            {activeTab === "payments" && "Define os dados bancários que os alunos verão ao solicitar inscrição."}
            {activeTab === "center" &&
  "Consulta os dados institucionais, a situação da subscrição e os pagamentos do teu centro."}
          </p>
        </div>

        {(
          (activeTab === "courses" && canManageCourses) ||
          (activeTab === "classes" && canManageClasses) ||
          (activeTab === "sessions" && canTeach)
        ) && (
          <button
            className="academy-primary-button"
            onClick={openForm}
          >
            <Plus size={18} />
            {activeTab === "courses" && "Novo curso"}
            {activeTab === "classes" && "Nova turma"}
            {activeTab === "sessions" && "Agendar aula"}
          </button>
        )}
      </div>

      {loading ? (
        <div className="academy-loading">
          <RefreshCw size={25} />
          <span>A carregar Academia...</span>
        </div>
      ) : (
        <>
          {/* PAINEL DO CENTRO */}
{activeTab === "center" && (
  <section
    className="academy-modal"
    style={{
      maxWidth: "900px",
      maxHeight: "none",
      margin: "0 auto",
      padding: "24px"
    }}
  >
    {!isCenterAdmin ? (
  <div style={{ maxWidth: "850px", margin: "0 auto" }}>
    <div className="academy-modal-heading">
      <div>
        <span>ADESÃO INSTITUCIONAL</span>
        <h2>Registar o meu centro</h2>
      </div>
      <GraduationCap size={30} />
    </div>

    <p>
      Regista o teu centro de formação na ALDAIR ONE Academy.
      Após a submissão, a tua conta será associada como
      administradora do centro, ficando sujeita à aprovação.
    </p>

    <div className="academy-list-card" style={{ margin: "20px 0" }}>
      <div className="academy-list-icon">
        <Lock size={22} />
      </div>
      <div className="academy-list-main">
        <strong>Subscrição mensal: 40.000 Kz</strong>
        <p>A candidatura será analisada pela administração ALDAIR ONE.</p>
      </div>
    </div>

    <form onSubmit={handleCenterApplicationSubmit}>
      <label>Nome do centro *</label>
      <input
        type="text"
        required
        value={centerApplicationForm.name}
        onChange={(e) =>
          setCenterApplicationForm({
            ...centerApplicationForm,
            name: e.target.value
          })
        }
        placeholder="Nome oficial do centro"
      />

      <label>NIF *</label>
      <input
        type="text"
        required
        value={centerApplicationForm.nif}
        onChange={(e) =>
          setCenterApplicationForm({
            ...centerApplicationForm,
            nif: e.target.value
          })
        }
        placeholder="NIF do centro"
      />

      <label>Email institucional *</label>
      <input
        type="email"
        required
        value={centerApplicationForm.email}
        onChange={(e) =>
          setCenterApplicationForm({
            ...centerApplicationForm,
            email: e.target.value
          })
        }
        placeholder="email@centro.ao"
      />

      <label>Telefone *</label>
      <input
        type="tel"
        required
        value={centerApplicationForm.phone}
        onChange={(e) =>
          setCenterApplicationForm({
            ...centerApplicationForm,
            phone: e.target.value
          })
        }
        placeholder="Contacto telefónico"
      />

      <label>Província *</label>
      <select
        required
        value={centerApplicationForm.province}
        onChange={(e) =>
          setCenterApplicationForm({
            ...centerApplicationForm,
            province: e.target.value
          })
        }
      >
        {[
          "Bengo", "Benguela", "Bié", "Cabinda", "Cuando",
          "Cubango", "Cuanza Norte", "Cuanza Sul", "Cunene",
          "Huambo", "Huíla", "Icolo e Bengo", "Luanda",
          "Lunda Norte", "Lunda Sul", "Malanje", "Moxico",
          "Moxico Leste", "Namibe", "Uíge", "Zaire"
        ].map((province) => (
          <option key={province} value={province}>
            {province}
          </option>
        ))}
      </select>

      <label>Endereço completo *</label>
      <textarea
        required
        rows={3}
        value={centerApplicationForm.address}
        onChange={(e) =>
          setCenterApplicationForm({
            ...centerApplicationForm,
            address: e.target.value
          })
        }
        placeholder="Município, bairro, rua e referências"
      />

      <button
        type="submit"
        className="academy-primary-button"
        disabled={centerApplicationSaving}
        style={{ width: "100%", marginTop: "20px" }}
      >
        {centerApplicationSaving
          ? "A submeter..."
          : "Submeter candidatura"}
      </button>
    </form>
  </div>
) : centerLoading ? (
  <div className="academy-loading">
    <RefreshCw size={24} />
    <span>A carregar dados do centro...</span>
  </div>
) : !centerData ? (
      <div className="academy-empty">
        <AlertCircle size={30} />
        <strong>Não foi possível carregar o centro.</strong>
        <span>Atualiza os dados para tentar novamente.</span>
      </div>
    ) : (
      <>
        <div className="academy-modal-heading">
          <div>
            <span>GESTÃO INSTITUCIONAL</span>
            <h2>{centerData.name || "Meu Centro de Formação"}</h2>
          </div>
          <GraduationCap size={30} />
        </div>
         <CenterBranding
  center={centerData}
  onCenterUpdated={loadData}
  onMessage={setMessage}
  onError={setError}
/>
        <div className="academy-list-details">
          <span>
            <strong>NIF:</strong> {centerData.nif || "Não informado"}
          </span>

          <span>
            <strong>Email:</strong> {centerData.email || "Não informado"}
          </span>

          <span>
            <strong>Telefone:</strong> {centerData.phone || "Não informado"}
          </span>

          <span>
            <strong>Província:</strong> {centerData.province || "Não informada"}
          </span>

          <span>
            <strong>Endereço:</strong> {centerData.address || "Não informado"}
          </span>
        </div>
        
{/* =====================================================
    MEIOS DE PAGAMENTO DAS INSCRIÇÕES DOS ALUNOS
===================================================== */}

<div
  style={{
    marginTop: "30px",
    padding: "20px",
    border: "1px solid var(--academy-border, #ddd)",
    borderRadius: "14px"
  }}
>
  <div style={{ marginBottom: "18px" }}>
    <h3>Meios de pagamento dos alunos</h3>
    <p>
      Configura os métodos que os alunos poderão utilizar
      para pagar as inscrições nos cursos deste centro.
      Podes adicionar bancos, carteiras digitais ou outros
      métodos disponíveis.
    </p>
  </div>

  <div style={{ marginBottom: "20px" }}>
    <label>Nome do método de pagamento *</label>
    <input
      type="text"
      value={centerPaymentForm.name}
      onChange={(e) =>
        handleCenterPaymentFormChange("name", e.target.value)
      }
      placeholder="Ex.: Multicaixa Express, BAI, Unitel Money..."
      maxLength={100}
    />

    <label>Tipo de método</label>
    <select
      value={centerPaymentForm.type}
      onChange={(e) =>
        handleCenterPaymentFormChange("type", e.target.value)
      }
    >
      <option value="custom">Outro método</option>
      <option value="bank_transfer">Transferência bancária</option>
      <option value="mobile_money">Carteira móvel</option>
      <option value="multicaixa">Multicaixa Express</option>
      <option value="digital_wallet">Carteira digital</option>
    </select>

    <label>Titular ou beneficiário</label>
    <input
      type="text"
      value={centerPaymentForm.holder}
      onChange={(e) =>
        handleCenterPaymentFormChange("holder", e.target.value)
      }
      placeholder="Nome do titular"
    />

    <label>Número de conta ou referência</label>
    <input
      type="text"
      value={centerPaymentForm.account}
      onChange={(e) =>
        handleCenterPaymentFormChange("account", e.target.value)
      }
      placeholder="Número da conta ou referência"
    />

    <label>Telefone associado</label>
    <input
      type="text"
      value={centerPaymentForm.phone}
      onChange={(e) =>
        handleCenterPaymentFormChange("phone", e.target.value)
      }
      placeholder="Contacto telefónico"
    />

    <label>IBAN</label>
    <input
      type="text"
      value={centerPaymentForm.iban}
      onChange={(e) =>
        handleCenterPaymentFormChange("iban", e.target.value)
      }
      placeholder="AO06..."
    />

    <label>Instruções de pagamento</label>
    <textarea
      value={centerPaymentForm.instructions}
      onChange={(e) =>
        handleCenterPaymentFormChange("instructions", e.target.value)
      }
      placeholder="Explica ao aluno como deve efectuar o pagamento."
      rows={3}
      maxLength={1000}
    />

    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        marginTop: "14px"
      }}
    >
      <input
        type="checkbox"
        checked={centerPaymentForm.active}
        onChange={(e) =>
          handleCenterPaymentFormChange("active", e.target.checked)
        }
      />
      Método disponível para os alunos
    </label>

    <button
      type="button"
      className="academy-primary-button"
      onClick={handleAddCenterPaymentMethod}
      style={{ marginTop: "16px", width: "100%" }}
    >
      {editingCenterPaymentMethod !== null
        ? "Actualizar método"
        : "Adicionar método"}
    </button>

    {editingCenterPaymentMethod !== null && (
      <button
        type="button"
        className="academy-secondary-button"
        onClick={resetCenterPaymentForm}
        style={{ marginTop: "8px", width: "100%" }}
      >
        Cancelar edição
      </button>
    )}
  </div>

  <div style={{ marginTop: "24px" }}>
    <h4>Métodos configurados</h4>

    {centerPaymentMethods.length === 0 ? (
      <div className="academy-empty">
        <strong>Nenhum método configurado.</strong>
        <span>
          Adiciona os dados de pagamento que os teus alunos
          deverão utilizar.
        </span>
      </div>
    ) : (
      <div style={{ display: "grid", gap: "12px" }}>
        {centerPaymentMethods.map((method, index) => (
          <div
            key={method._id || `${method.name}-${index}`}
            className="academy-list-card"
            style={{
              alignItems: "flex-start",
              flexWrap: "wrap"
            }}
          >
            <div className="academy-list-main">
              <strong>{method.name}</strong>

              <p>
                Titular: {method.holder || "Não informado"}
              </p>

              {method.account && (
                <p>Conta: {method.account}</p>
              )}

              {method.phone && (
                <p>Telefone: {method.phone}</p>
              )}

              {method.iban && (
                <p>IBAN: {method.iban}</p>
              )}

              {method.instructions && (
                <p>{method.instructions}</p>
              )}

              <span
                className={`academy-status ${
                  method.active === false ? "pending" : "active"
                }`}
              >
                {method.active === false ? "Inactivo" : "Activo"}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "8px"
              }}
            >
              <button
                type="button"
                className="academy-secondary-button"
                onClick={() =>
                  handleEditCenterPaymentMethod(index)
                }
              >
                Editar
              </button>

              <button
                type="button"
                className="academy-secondary-button"
                onClick={() =>
                  handleToggleCenterPaymentMethod(index)
                }
              >
                {method.active === false
                  ? "Activar"
                  : "Desactivar"}
              </button>

              <button
                type="button"
                className="academy-secondary-button"
                onClick={() =>
                  handleRemoveCenterPaymentMethod(index)
                }
              >
                Remover
              </button>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>

  <div style={{ marginTop: "20px" }}>
    <label>Instruções gerais de pagamento</label>
    <textarea
      value={centerPaymentInstructions}
      onChange={(e) =>
        setCenterPaymentInstructions(e.target.value)
      }
      placeholder="Instruções gerais que serão apresentadas aos alunos."
      rows={3}
      maxLength={1000}
    />
  </div>

  <button
    type="button"
    className="academy-primary-button"
    onClick={handleSaveCenterPaymentSettings}
    disabled={centerPaymentSaving}
    style={{
      width: "100%",
      marginTop: "20px"
    }}
  >
    {centerPaymentSaving
      ? "A guardar..."
      : "Guardar meios de pagamento"}
  </button>
</div>

        <div style={{ marginTop: "28px" }}>
          <h3>Estado da subscrição</h3>

          <div className="academy-list-card">
            <div className="academy-list-icon">
              <Lock size={24} />
            </div>

            <div className="academy-list-main">
              <h3>
                {({
                  active: "Subscrição ativa",
                  grace_period: "Período de tolerância",
                  pending_payment: "Pagamento inicial pendente",
                  suspended: "Centro suspenso",
                  rejected: "Adesão rejeitada"
                })[centerData.status] || "Estado não identificado"}
              </h3>

              <p>
                Mensalidade:{" "}
                <strong>40.000 Kz</strong>
              </p>

              <div className="academy-list-details">
                <span>
                  Início:{" "}
                  {formatDate(centerSubscription?.startsAt)}
                </span>

                <span>
                  Término:{" "}
                  {formatDate(centerSubscription?.endsAt)}
                </span>

                <span>
                  Tolerância até:{" "}
                  {formatDate(centerSubscription?.graceEndsAt)}
                </span>
              </div>
            </div>

            <span
              className={`academy-status ${
                centerData.status || "pending"
              }`}
            >
              {centerData.status || "Não definido"}
            </span>
          </div>
        </div>
        
<div style={{ marginTop: "30px" }}>
  <h3>Enviar comprovativo da mensalidade</h3>

  <p>
    Mensalidade da plataforma ALDAIR ONE:
    <strong> 40.000 Kz</strong>
  </p>
    <div className="academy-payment-details" style={{ margin: "20px 0" }}>
    <h3>Dados bancários da ALDAIR ONE</h3>

    {platformPaymentSettingsLoading ? (
      <p>A carregar os dados bancários...</p>
    ) : (
      <>
        {platformPaymentSettings.multicaixaExpress.number ||
        platformPaymentSettings.multicaixaExpress.holder ? (
          <div>
            <h4>Multicaixa Express</h4>

            {platformPaymentSettings.multicaixaExpress.number && (
              <p>
                <strong>Número:</strong>{" "}
                {platformPaymentSettings.multicaixaExpress.number}
              </p>
            )}

            {platformPaymentSettings.multicaixaExpress.holder && (
              <p>
                <strong>Titular:</strong>{" "}
                {platformPaymentSettings.multicaixaExpress.holder}
              </p>
            )}
          </div>
        ) : null}

        {platformPaymentSettings.bfa.account ||
        platformPaymentSettings.bfa.iban ||
        platformPaymentSettings.bfa.holder ? (
          <div style={{ marginTop: "16px" }}>
            <h4>Transferência bancária — BFA</h4>

            {platformPaymentSettings.bfa.holder && (
              <p>
                <strong>Titular:</strong>{" "}
                {platformPaymentSettings.bfa.holder}
              </p>
            )}

            {platformPaymentSettings.bfa.account && (
              <p>
                <strong>Número da conta:</strong>{" "}
                {platformPaymentSettings.bfa.account}
              </p>
            )}

            {platformPaymentSettings.bfa.iban && (
              <p>
                <strong>IBAN:</strong>{" "}
                {platformPaymentSettings.bfa.iban}
              </p>
            )}
          </div>
        ) : null}

        {platformPaymentSettings.instructions && (
          <div style={{ marginTop: "16px" }}>
            <h4>Instruções de pagamento</h4>
            <p>{platformPaymentSettings.instructions}</p>
          </div>
        )}

        {!platformPaymentSettings.multicaixaExpress.number &&
        !platformPaymentSettings.bfa.account &&
        !platformPaymentSettings.bfa.iban &&
        !platformPaymentSettings.instructions ? (
          <p>
            Os dados bancários ainda não estão disponíveis.
            Contacta a administração da ALDAIR ONE.
          </p>
        ) : null}
      </>
    )}
  </div>
  {centerPayments.some(
    (payment) => payment.status === "pending"
  ) ? (
    <div className="academy-alert">
      <AlertCircle size={18} />
      Já existe um pagamento pendente de validação.
      Aguarda a análise antes de enviar outro comprovativo.
    </div>
  ) : centerData.status === "rejected" ? (
    <div className="academy-alert error">
      A adesão deste centro foi rejeitada.
      Contacta a administração da ALDAIR ONE.
    </div>
  ) : (
    <form onSubmit={handleSubmitCenterPayment}>
      <label htmlFor="center-payment-method">
        Método de pagamento
      </label>

      <select
        id="center-payment-method"
        value={centerPaymentMethod}
        onChange={(event) =>
          setCenterPaymentMethod(event.target.value)
        }
      >
        <option value="multicaixa_express">
          Multicaixa Express
        </option>
        <option value="bfa_transfer">
          Transferência bancária — BFA
        </option>
      </select>

      <label htmlFor="center-payment-reference">
        Referência ou identificação da transferência
      </label>

      <input
        id="center-payment-reference"
        type="text"
        value={centerPaymentReference}
        onChange={(event) =>
          setCenterPaymentReference(event.target.value)
        }
        maxLength={120}
        placeholder="Introduz a referência do pagamento"
      />

      <label htmlFor="center-payment-file">
        Comprovativo do pagamento
      </label>

      <input
        id="center-payment-file"
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
        onChange={(event) =>
          setCenterPaymentFile(event.target.files?.[0] || null)
        }
      />

      {centerPaymentFile && (
        <p>
          Ficheiro selecionado: {centerPaymentFile.name}
        </p>
      )}

      <p style={{ fontSize: "13px", opacity: 0.8 }}>
        Formatos aceites: PDF, JPG, PNG e WebP.
        Tamanho máximo: 5 MB.
      </p>

      <button
        type="submit"
        disabled={centerPaymentSaving || !centerPaymentFile}
      >
        {centerPaymentSaving
          ? "A enviar comprovativo..."
          : "Enviar comprovativo"}
      </button>
    </form>
  )}
</div>

        <div style={{ marginTop: "28px" }}>
          <h3>Histórico de pagamentos</h3>

          {centerPayments.length === 0 ? (
            <div className="academy-empty">
              <ClipboardList size={28} />
              <strong>Ainda não existem pagamentos.</strong>
              <span>
                Os pagamentos da subscrição aparecerão aqui.
              </span>
            </div>
          ) : (
            <div className="academy-list">
              {centerPayments.map((payment) => (
                <article
                  className="academy-list-card"
                  key={payment._id}
                >
                  <div className="academy-list-icon">
                    <ClipboardList size={22} />
                  </div>

                  <div className="academy-list-main">
                    <h3>
                      {payment.type === "initial"
                        ? "Pagamento inicial"
                        : "Renovação da subscrição"}
                    </h3>

                    <p>
                      {Number(payment.amount || 40000).toLocaleString("pt-PT")} Kz
                    </p>

                    <div className="academy-list-details">
                      <span>
                        {formatDate(payment.createdAt)}
                      </span>

                      <span>
                        {payment.method === "bfa_transfer"
                          ? "Transferência BFA"
                          : "Multicaixa Express"}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`academy-status ${payment.status}`}
                  >
                    {statusLabel(payment.status)}
                  </span>
                </article>
              ))}
            </div>
          )}
        </div>
      </>
    )}
  </section>
)}       
          {/* GESTÃO DE FORMADORES DO CENTRO */}
{activeTab === "center-instructors" && isCenterAdmin && (
  <section
    className="academy-modal"
    style={{
      maxWidth: "1000px",
      maxHeight: "none",
      margin: "0 auto",
      padding: "24px"
    }}
  >
    <div style={{ marginBottom: "24px" }}>
      <h2>Formadores do Centro</h2>
      <p>
        Pesquisa utilizadores registados na ALDAIR ONE e associa-os
        ao teu centro como formadores.
      </p>
    </div>

    <div style={{ marginBottom: "28px" }}>
      <h3>Adicionar formador</h3>

      <div
        style={{
          display: "flex",
          gap: "10px",
          flexWrap: "wrap",
          marginTop: "12px"
        }}
      >
        <input
          type="text"
          onKeyDown={(event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    searchCenterInstructorUsers();
  }
}}
          value={instructorSearch}
          onChange={(event) => setInstructorSearch(event.target.value)}
          placeholder="Pesquisar por nome ou e-mail"
          style={{
            flex: "1",
            minWidth: "220px",
            padding: "12px",
            borderRadius: "8px",
            border: "1px solid #ccc"
          }}
        />

        <button
          type="button"
          className="academy-primary-button"
          onClick={searchCenterInstructorUsers}
          disabled={instructorSearchLoading}
        >
          {instructorSearchLoading ? "A pesquisar..." : "Pesquisar"}
        </button>
      </div>

      {availableInstructorUsers.length > 0 && (
        <div style={{ marginTop: "16px" }}>
          {availableInstructorUsers.map((user) => (
            <div
              key={user._id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                flexWrap: "wrap",
                padding: "14px",
                border: "1px solid #e2e8f0",
                borderRadius: "10px",
                marginBottom: "10px"
              }}
            >
              <div>
                <strong>{user.name}</strong>
                <p style={{ margin: "4px 0" }}>{user.email}</p>
                <small>Perfil atual: {user.role}</small>
              </div>

              <button
                type="button"
                className="academy-primary-button"
                onClick={() => addCenterInstructor(user._id)}
                disabled={instructorActionLoading}
              >
                {instructorActionLoading ? "A processar..." : "Adicionar"}
              </button>
            </div>
          ))}
        </div>
      )}

      {!instructorSearchLoading &&
        instructorSearch.trim().length >= 2 &&
        availableInstructorUsers.length === 0 && (
          <p style={{ marginTop: "14px" }}>
            Nenhum utilizador disponível encontrado.
          </p>
        )}
    </div>

    <div>
      <h3>Formadores associados</h3>

      {instructors.length === 0 ? (
        <div className="academy-empty">
          <UserCheck size={30} />
          <strong>Ainda não existem formadores associados.</strong>
          <span>
            Pesquisa um utilizador acima para adicionar o primeiro formador.
          </span>
        </div>
      ) : (
        <div style={{ marginTop: "16px" }}>
          {instructors.map((instructor) => (
            <div
              key={instructor._id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                flexWrap: "wrap",
                padding: "14px",
                border: "1px solid #e2e8f0",
                borderRadius: "10px",
                marginBottom: "10px"
              }}
            >
              <div>
                <strong>{instructor.name}</strong>
                <p style={{ margin: "4px 0" }}>{instructor.email}</p>
                <small>Formador associado ao centro</small>
              </div>

              <button
                type="button"
                className="academy-secondary-button"
                onClick={() => removeCenterInstructor(instructor._id)}
                disabled={instructorActionLoading}
              >
                Remover
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  </section>
)}
          {/* GESTÃO GLOBAL DOS CENTROS — SUPER ADMIN */}
          {activeTab === "centers-admin" && isSuperAdmin && (
            <section
              className="academy-modal"
              style={{
                maxWidth: "1100px",
                maxHeight: "none",
                margin: "0 auto",
                padding: "24px"
              }}
            >
              <div className="academy-modal-heading">
                <div>
                  <span>ADMINISTRAÇÃO DA PLATAFORMA</span>
                  <h2>Gestão dos centros de formação</h2>
                  <p>
                    Analisa adesões, valida pagamentos e acompanha as subscrições.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={loadCenterAdministration}
                  disabled={centerAdminLoading}
                  aria-label="Atualizar centros"
                >
                  <RefreshCw size={20} />
                </button>
              </div>

              {centerAdminLoading ? (
                <div className="academy-loading">
                  <RefreshCw size={24} />
                  <span>A carregar gestão dos centros...</span>
                </div>
              ) : (
                <>
                  <div className="academy-list-details">
                    <span>
                      <strong>Total de centros:</strong> {managedCenters.length}
                    </span>
                    <span>
                      <strong>Pagamentos pendentes:</strong>{" "}
                      {pendingCenterPayments.length}
                    </span>
                    <span>
                      <strong>Mensalidade:</strong> 40.000 Kz
                    </span>
                  </div>

                  <div style={{ marginTop: "28px" }}>
                    <h3>Pagamentos aguardando validação</h3>

                    {pendingCenterPayments.length === 0 ? (
                      <div className="academy-empty">
                        <CheckCircle2 size={30} />
                        <strong>Não existem pagamentos pendentes.</strong>
                        <span>
                          Os novos comprovativos aparecerão nesta área.
                        </span>
                      </div>
                    ) : (
                      <div className="academy-list">
                        {pendingCenterPayments.map((payment) => (
                          <article
                            className="academy-list-card"
                            key={payment._id}
                          >
                            <div className="academy-list-icon">
                              <ClipboardList size={22} />
                            </div>

                            <div className="academy-list-main">
                              <h3>
                                {payment.center?.name || "Centro não identificado"}
                              </h3>

                              <p>
                                {Number(payment.amount || 40000).toLocaleString("pt-PT")} Kz
                              </p>

                              <div className="academy-list-details">
                                <span>
                                  {payment.method === "bfa_transfer"
                                    ? "Transferência BFA"
                                    : "Multicaixa Express"}
                                </span>

                                <span>
                                  Referência: {payment.reference || "Não indicada"}
                                </span>

                                <span>
                                  Enviado em: {formatDateTime(payment.createdAt)}
                                </span>

                                <span>
                                  Tipo: {payment.type === "initial"
                                    ? "Adesão inicial"
                                    : "Renovação"}
                                </span>
                              </div>

                              <div className="academy-course-actions">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleViewCenterProof(payment._id)
                                  }
                                >
                                  <Eye size={15} />
                                  Consultar comprovativo
                                </button>

                                <button
                                  type="button"
                                  disabled={centerReviewingPayment === payment._id}
                                  onClick={() =>
                                    handleReviewCenterPayment(
                                      payment._id,
                                      "approve"
                                    )
                                  }
                                >
                                  <CheckCircle2 size={15} />
                                  {centerReviewingPayment === payment._id
                                    ? "A processar..."
                                    : "Aprovar pagamento"}
                                </button>

                                <button
                                  type="button"
                                  className="academy-delete-button"
                                  disabled={centerReviewingPayment === payment._id}
                                  onClick={() => {
                                    const reason = window.prompt(
                                      "Indica o motivo da rejeição do comprovativo:"
                                    );

                                    if (reason === null) return;

                                    handleReviewCenterPayment(
                                      payment._id,
                                      "reject",
                                      reason
                                    );
                                  }}
                                >
                                  <X size={15} />
                                  Rejeitar
                                </button>
                              </div>
                            </div>

                            <span className="academy-status pending">
                              Pendente
                            </span>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ marginTop: "32px" }}>
                    <h3>Centros registados</h3>

                    {managedCenters.length === 0 ? (
                      <div className="academy-empty">
                        <Users size={30} />
                        <strong>Ainda não existem centros registados.</strong>
                      </div>
                    ) : (
                      <div className="academy-list">
                        {managedCenters.map((center) => (
                          <article
                            className="academy-list-card"
                            key={center._id}
                          >
                            <div className="academy-list-icon">
                              <GraduationCap size={22} />
                            </div>

                            <div className="academy-list-main">
                              <h3>{center.name}</h3>

                              <div className="academy-list-details">
                                <span>
                                  NIF: {center.nif || "Não informado"}
                                </span>
                                <span>
                                  Email: {center.email || "Não informado"}
                                </span>
                                <span>
                                  Telefone: {center.phone || "Não informado"}
                                </span>
                                <span>
                                  Província: {center.province || "Não informada"}
                                </span>
                                <span>
                                  Registado em: {formatDate(center.createdAt)}
                                </span>
                                <span>
                                  Subscrição até:{" "}
                                  {formatDate(center.subscription?.endsAt)}
                                </span>
                              </div>
                            </div>

                            <span
                              className={`academy-status ${
                                center.status || "pending"
                              }`}
                            >
                              {{
                                active: "Ativo",
                                grace_period: "Tolerância",
                                pending_payment: "Pagamento pendente",
                                suspended: "Suspenso",
                                rejected: "Rejeitado"
                              }[center.status] || center.status}
                            </span>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* VISUALIZAÇÃO DO COMPROVATIVO */}
              {selectedCenterProof && (
                <div className="academy-modal-backdrop">
                  <section
                    className="academy-modal"
                    style={{
                      width: "min(900px, 96vw)",
                      maxWidth: "900px",
                      maxHeight: "90vh"
                    }}
                  >
                    <div className="academy-modal-heading">
                      <div>
                        <span>VALIDAÇÃO DE PAGAMENTO</span>
                        <h2>Comprovativo do centro</h2>
                        <p>{selectedCenterProof.fileName}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedCenterProof(null)}
                        aria-label="Fechar comprovativo"
                      >
                        <X size={20} />
                      </button>
                    </div>

                    {selectedCenterProof.mimeType?.startsWith("image/") ? (
                      <img
                        src={
                          selectedCenterProof.data.startsWith("data:")
                            ? selectedCenterProof.data
                            : `data:${selectedCenterProof.mimeType};base64,${selectedCenterProof.data}`
                        }
                        alt="Comprovativo de pagamento"
                        style={{
                          display: "block",
                          width: "100%",
                          maxHeight: "60vh",
                          objectFit: "contain",
                          borderRadius: "10px"
                        }}
                      />
                    ) : selectedCenterProof.mimeType === "application/pdf" ? (
                      <iframe
                        title="Comprovativo PDF"
                        src={
                          selectedCenterProof.data.startsWith("data:")
                            ? selectedCenterProof.data
                            : `data:application/pdf;base64,${selectedCenterProof.data}`
                        }
                        style={{
                          width: "100%",
                          height: "60vh",
                          border: "none",
                          borderRadius: "10px"
                        }}
                      />
                    ) : (
                      <div className="academy-empty">
                        <AlertCircle size={28} />
                        <strong>Formato não suportado para pré-visualização.</strong>
                      </div>
                    )}

                    <div className="academy-course-actions">
                      <a
                        href={
                          selectedCenterProof.data.startsWith("data:")
                            ? selectedCenterProof.data
                            : `data:${selectedCenterProof.mimeType};base64,${selectedCenterProof.data}`
                        }
                        download={selectedCenterProof.fileName}
                      >
                        <Download size={16} />
                        Descarregar comprovativo
                      </a>

                      <button
                        type="button"
                        onClick={() => setSelectedCenterProof(null)}
                      >
                        Fechar
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </section>
          )}

          {activeTab === "payments" && isAdmin && (
            <section className="academy-modal" style={{ maxWidth: "760px", maxHeight: "none", margin: "0 auto" }}>
              <div className="academy-modal-heading"><div><span>ALDAIR ONE ACADEMY</span><h2>Dados para recebimento</h2></div></div>
              {paymentSettingsLoading ? <div className="academy-loading"><RefreshCw size={22} /><span>A carregar dados de pagamento...</span></div> : (
                <form onSubmit={handleSavePaymentSettings}>
                  <h3 style={{ color: "#ffffff", margin: "8px 0 2px" }}>Multicaixa Express</h3>
                  <label>Número associado ao Express</label>
                  <input type="text" inputMode="tel" maxLength={30} value={paymentSettings.multicaixaExpress.number} onChange={(event) => setPaymentSettings((current) => ({ ...current, multicaixaExpress: { ...current.multicaixaExpress, number: event.target.value } }))} placeholder="Ex.: 923 000 000" />
                  <label>Nome do titular do Express</label>
                  <input type="text" maxLength={120} value={paymentSettings.multicaixaExpress.holder} onChange={(event) => setPaymentSettings((current) => ({ ...current, multicaixaExpress: { ...current.multicaixaExpress, holder: event.target.value } }))} placeholder="Nome do titular" />
                  <h3 style={{ color: "#ffffff", margin: "18px 0 2px" }}>Transferência bancária — BFA</h3>
                  <label>Nome do titular da conta</label>
                  <input type="text" maxLength={120} value={paymentSettings.bfa.holder} onChange={(event) => setPaymentSettings((current) => ({ ...current, bfa: { ...current.bfa, holder: event.target.value } }))} placeholder="Nome do titular" />
                  <label>Número da conta</label>
                  <input type="text" maxLength={50} value={paymentSettings.bfa.account} onChange={(event) => setPaymentSettings((current) => ({ ...current, bfa: { ...current.bfa, account: event.target.value } }))} placeholder="Número da conta BFA" />
                  <label>IBAN</label>
                  <input type="text" maxLength={50} value={paymentSettings.bfa.iban} onChange={(event) => setPaymentSettings((current) => ({ ...current, bfa: { ...current.bfa, iban: event.target.value } }))} placeholder="AO06 ..." />
                  <label>Instruções para o aluno</label>
                  <textarea maxLength={1000} value={paymentSettings.instructions} onChange={(event) => setPaymentSettings((current) => ({ ...current, instructions: event.target.value }))} placeholder="Indica o nome e o curso na descrição do pagamento." />
                  <button disabled={saving} type="submit">{saving ? "A guardar..." : "Guardar dados de pagamento"}</button>
                </form>
              )}
            </section>
          )}
                    {/* DIRETÓRIO DE CENTROS DE FORMAÇÃO */}
          {activeTab === "centers-directory" && (
            <section className="academy-directory">

              {selectedDirectoryCenter ? (
                <>
                  <div className="academy-directory-back">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDirectoryCenter(null);
                        setDirectoryCourses([]);
                        clearFeedback();
                      }}
                    >
                      ← Voltar aos centros
                    </button>
                  </div>

                  <article className="academy-directory-profile">
                    <div className="academy-directory-profile-logo">
                      {selectedDirectoryCenter.logoUrl ? (
                        <img
  src={resolveAcademyImageUrl(selectedDirectoryCenter.logoUrl)}
  alt={`Logótipo de ${selectedDirectoryCenter.name}`}
  loading="lazy"
  onError={(event) => {
    event.currentTarget.style.display = "none";
  }}
/>
                      ) : (
                        <GraduationCap size={38} />
                      )}
                    </div>

                    <div>
                      <span className="academy-directory-eyebrow">
                        CENTRO DE FORMAÇÃO
                      </span>

                      <h2>{selectedDirectoryCenter.name}</h2>

                      <p>
                        {selectedDirectoryCenter.province ||
                          "Província não informada"}
                      </p>

                      {selectedDirectoryCenter.address && (
                        <p>{selectedDirectoryCenter.address}</p>
                      )}

                      {selectedDirectoryCenter.phone && (
                        <p>Telefone: {selectedDirectoryCenter.phone}</p>
                      )}
                    </div>
                  </article>

                  <div className="academy-directory-heading">
                    <div>
                      <h2>Cursos disponíveis</h2>
                      <p>
                        Consulta os cursos publicados e escolhe uma turma
                        com inscrições abertas.
                      </p>
                    </div>
                  </div>

                  {directoryCoursesLoading ? (
                    <div className="academy-loading">
                      <RefreshCw size={22} />
                      <span>A carregar cursos do centro...</span>
                    </div>
                  ) : directoryCourses.length === 0 ? (
                    <div className="academy-empty">
                      <BookOpen size={30} />
                      <strong>
                        Este centro ainda não tem cursos publicados.
                      </strong>
                    </div>
                  ) : (
                    <div className="academy-directory-courses">
                      {directoryCourses.map((course) => (
                        <article
                          className="academy-directory-course"
                          key={course._id}
                        >
                          <div className="academy-directory-course-content">
                            <div className="academy-course-meta">
                              <span>{course.level || "Formação"}</span>
                              <strong>{formatPrice(course.price)}</strong>
                            </div>

                            <h3>{course.title}</h3>

                            <p>
                              {course.summary ||
                                course.description ||
                                "Consulte as turmas disponíveis para este curso."}
                            </p>

                            <div className="academy-list-details">
                              <span>
                                <Clock size={14} />
                                {course.durationHours || 0} horas
                              </span>

                              <span>
                                <GraduationCap size={14} />
                                {course.category || "Formação"}
                              </span>
                            </div>
                          </div>

                          <div className="academy-directory-classes">
                            <h4>Turmas abertas</h4>

                            {!course.classes?.length ? (
                              <p className="academy-directory-no-classes">
                                Não existem turmas abertas neste momento.
                              </p>
                            ) : (
                              course.classes.map((classItem) => (
                                <div
                                  className="academy-directory-class"
                                  key={classItem._id}
                                >
                                  <div>
                                    <strong>{classItem.name}</strong>

                                    <span>
                                      Formador:{" "}
                                      {classItem.instructor?.name ||
                                        "A definir"}
                                    </span>

                                    <span>
                                      Início: {formatDate(classItem.startDate)}
                                    </span>

                                    <span>
                                      Modalidade:{" "}
                                      {classItem.modality === "online"
                                        ? "Online"
                                        : classItem.modality === "hybrid"
                                          ? "Híbrida"
                                          : "Presencial"}
                                    </span>

                                    <span>
                                      Vagas:{" "}
                                      {Math.max(
                                        0,
                                        Number(classItem.capacity || 0) -
                                          (classItem.students?.length || 0)
                                      )}
                                    </span>
                                  </div>

                                  {isStudent && (
                                    <button
                                      type="button"
                                      disabled={
                                        (classItem.students?.length || 0) >=
                                        Number(classItem.capacity || 0)
                                      }
                                      onClick={() =>
                                        handleEnrollment({
                                          ...classItem,
                                          course
                                        })
                                      }
                                    >
                                      Inscrever-me
                                    </button>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="academy-directory-heading">
                    <div>
                      <h2>Centros de Formação</h2>
                      <p>
                        Descobre instituições de formação disponíveis
                        na ALDAIR ONE Academy.
                      </p>
                      <div className="academy-directory-search">
  <input
    type="search"
    value={centerSearch}
    onChange={(event) => setCenterSearch(event.target.value)}
    placeholder="Pesquisar centro, província ou localização..."
    aria-label="Pesquisar centros de formação"
  />

  {centerSearch && (
    <button
      type="button"
      onClick={() => setCenterSearch("")}
    >
      Limpar
    </button>
  )}
</div>
                    </div>

                    <span>
                      {filteredDirectoryCenters.length} centros encontrados
                    </span>
                  </div>

                  {directoryLoading ? (
                    <div className="academy-loading">
                      <RefreshCw size={22} />
                      <span>A carregar centros de formação...</span>
                    </div>
                  ) : filteredDirectoryCenters.length === 0 ? (
  <div className="academy-empty">
    <GraduationCap size={32} />
    <strong>
      {centerSearch.trim()
        ? "Nenhum centro encontrado."
        : "Ainda não existem centros disponíveis."}
    </strong>
    <span>
      {centerSearch.trim()
        ? "Experimenta pesquisar com outro nome ou localização."
        : "Os centros aprovados e com subscrição elegível aparecerão nesta área."}
    </span>
  </div>
                  ) : (
                    <div className="academy-directory-grid">
                      {filteredDirectoryCenters.map((center) => (
                        <article
                          className="academy-directory-card"
                          key={center._id}
                        >
                          <div className="academy-directory-card-logo">
                            {center.logoUrl ? (
                              <img
  src={resolveAcademyImageUrl(center.logoUrl)}
  alt={`Logótipo de ${center.name}`}
  loading="lazy"
  onError={(event) => {
    event.currentTarget.style.display = "none";
  }}
/>
                            ) : (
                              <GraduationCap size={34} />
                            )}
                          </div>

                          <div className="academy-directory-card-body">
                            <h3>{center.name}</h3>

                            <p>
                              {center.province ||
                                "Província não informada"}
                            </p>

                            {center.address && (
                              <span>{center.address}</span>
                            )}

                            <button
                              type="button"
                              onClick={async () => {
                                clearFeedback();

                                setSelectedDirectoryCenter(center);

                                await loadDirectoryCenterCourses(
                                  center._id
                                );
                              }}
                            >
                              Ver centro
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          )}
          {/* CURSOS */}
          {activeTab === "courses" && (
  <>
    <div className="academy-directory-heading">
      <div>
        <h2>Explorar cursos</h2>
        <p>
          Pesquisa cursos por nome, categoria, nível ou centro de formação.
        </p>
      </div>

      <span>
        {filteredCourses.length} cursos encontrados
      </span>
    </div>

    <div className="academy-directory-search">
      <input
        type="search"
        value={courseSearch}
        onChange={(event) => setCourseSearch(event.target.value)}
        placeholder="Pesquisar cursos ou centros..."
        aria-label="Pesquisar cursos"
      />

      {courseSearch && (
        <button
          type="button"
          onClick={() => setCourseSearch("")}
        >
          Limpar
        </button>
      )}
    </div>

    <div className="academy-card-grid">
              {courses.length === 0 ? (
  <div className="academy-empty">
    <BookOpen size={30} />
    <strong>Ainda não existem cursos publicados.</strong>
    <span>
      Os cursos disponíveis serão apresentados aqui.
    </span>
  </div>
) : filteredCourses.length === 0 ? (
  <div className="academy-empty">
    <BookOpen size={30} />
    <strong>Nenhum curso encontrado.</strong>
    <span>
      Experimenta pesquisar com outro nome, categoria ou centro de formação.
    </span>
  </div>
) : (
  filteredCourses.map((course) => (
                  <article className="academy-course-card" key={course._id}>
                    <div className="academy-course-cover">
  {course.coverImage && (
 
    <img
      src={courseCoverUrls[course._id] || undefined}
      alt={`Capa do curso ${course.title}`}
      loading="lazy"
      onError={(event) => {
        event.currentTarget.style.display = "none";
      }}
    />

  )}

  {!course.coverImage && (
    <GraduationCap size={31} />
  )}

  <span>{course.category}</span>
</div>

                    <div className="academy-course-body">
                      <div className="academy-course-meta">
                        <span>{course.level || "Iniciante"}</span>
                        <strong>{formatPrice(course.price)}</strong>
                      </div>

                      <h3>{course.title}</h3>
<p>{course.summary}</p>

{/* IDENTIFICAÇÃO DO CENTRO RESPONSÁVEL */}
<div className="academy-course-provider">
  <div className="academy-course-provider-info">
    <span>Disponibilizado por</span>

    <strong>
      {course.centerId
        ? (
            directoryCenters.find(
              (center) =>
                String(center._id) === String(course.centerId)
            )?.name || "Centro de formação"
          )
        : "ALDAIR ONE Academy"}
    </strong>
  </div>

  {course.centerId &&
    directoryCenters.find(
      (center) =>
        String(center._id) === String(course.centerId)
    ) && (
      <button
        type="button"
        className="academy-course-provider-button"
        onClick={async () => {
          const center = directoryCenters.find(
            (item) =>
              String(item._id) === String(course.centerId)
          );

          if (!center) return;

          setSelectedDirectoryCenter(center);
          setActiveTab("centers-directory");

          await loadDirectoryCenterCourses(center._id);
        }}
      >
        Ver centro
      </button>
    )}
</div>

                      <div className="academy-card-footer">
                        <span>
                          <Clock size={15} />
                          {course.durationHours || 0} horas
                        </span>

                       
{canManageCourses && (
  <div className="academy-course-actions">
    <button
      type="button"
      onClick={() => handlePublishCourse(course)}
    >
      {course.status === "published"
        ? "Retirar publicação"
        : "Publicar"}
    </button>

    <button
      type="button"
      className="academy-delete-button"
      onClick={() => handleDeleteCourse(course)}
    >
      <Trash2 size={15} />
      Apagar
    </button>
  </div>
)}
 
                      </div>
                    </div>
                  </article>
                ))
              )}
                        </div>
          </>
          )}

          {/* TURMAS */}
          {activeTab === "classes" && (
            <div className="academy-list">
              {classes.length === 0 ? (
                <div className="academy-empty">
                  <Users size={30} />
                  <strong>Nenhuma turma disponível.</strong>
                  <span>
                    As turmas associadas à tua conta aparecerão aqui.
                  </span>
                </div>
              ) : (
                classes.map((classItem) => (
                  <article className="academy-list-card" key={classItem._id}>
                    <div className="academy-list-icon">
                      <Users size={24} />
                    </div>

                    <div className="academy-list-main">
                      <h3>{classItem.name}</h3>
                      <p>{classItem.course?.title || "Curso"}</p>

                      <div className="academy-list-details">
                        <span>
                          <GraduationCap size={14} />
                          {classItem.instructor?.name || "Formador"}
                        </span>
                        <span>
                          <CalendarDays size={14} />
                          {formatDate(classItem.startDate)}
                        </span>
                        <span>
                          <Users size={14} />
                          {classItem.students?.length || 0}/
                          {classItem.capacity} alunos
                        </span>
                      </div>
                    </div>

                    <div className="academy-list-actions">
                      <span className={`academy-status ${classItem.status}`}>
                        {classItem.status}
                      </span>
                      
{canManageClasses && (
  <button
    type="button"
    className="academy-delete-button"
    onClick={() => handleDeleteClass(classItem)}
  >
    <Trash2 size={15} />
    Apagar turma
  </button>
)}


                      
{canTeach && (
  <button
    type="button"
    onClick={() => handleViewRoster(classItem)}
  >
    <Eye size={15} />
    Ver alunos
  </button>
)}

<button
  type="button"
  onClick={() => handleOpenMaterials(classItem)}
>
  <FileText size={15} />
  Materiais
</button>

                                            {isStudent && classItem.status === "open" && (
  <button
    type="button"
    onClick={() => handleEnrollment(classItem)}
  >
    Inscrever-me
  </button>
)}
                      {isAdmin && (
                        <select
                          value={classItem.status}
                          onChange={(e) =>
                            handleClassStatus(classItem, e.target.value)
                          }
                                                    
                          aria-label={`Estado de ${classItem.name}`}
                        >
                          <option value="draft">Rascunho</option>
                          <option value="open">Inscrições abertas</option>
                          <option value="in_progress">Em andamento</option>
                          <option value="completed">Concluída</option>
                          <option value="cancelled">Cancelada</option>
                        </select>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          )}

          {/* INSCRIÇÕES */}
          {activeTab === "enrollments" && (
            <div className="academy-list">
              {enrollments.length === 0 ? (
                <div className="academy-empty">
                  <ClipboardList size={30} />
                  <strong>Ainda não existem inscrições.</strong>
                  <span>
                    Os pedidos de inscrição serão apresentados aqui.
                  </span>
                </div>
              ) : (
                enrollments.map((enrollment) => (
                  <article
                    className="academy-list-card"
                    key={enrollment._id}
                  >
                    <div className="academy-list-icon">
                      <ClipboardList size={23} />
                    </div>

                    <div className="academy-list-main">
                      <h3>
                        {enrollment.course?.title || "Curso"}
                      </h3>
                      <p>
                        {enrollment.class?.name || "Turma"} ·{" "}
                        {enrollment.student?.name || "Aluno"}
                      </p>
                      <div className="academy-list-details">
                        <span>
                          <CalendarDays size={14} />
                          {formatDate(enrollment.enrolledAt)}
                        </span>
                        <span>
                          {formatPrice({
                            amount: enrollment.payment?.amount,
                            currency: enrollment.payment?.currency
                          })}
                        </span>
                      </div>
                    </div>

                    
<div className="academy-list-actions">
  <span
    className={`academy-status ${enrollment.status}`}
  >
    {statusLabel(enrollment.status)}
  </span>

  {(isAdmin || isCenterAdmin) &&
    enrollment.status === "pending" &&
    Number(enrollment.payment?.amount || 0) > 0 && (
      <button
        type="button"
        onClick={() =>
          handleViewEnrollmentProof(enrollment._id)
        }
      >
        <Eye size={15} />
        Ver comprovativo
      </button>
    )}

  {(isAdmin || isCenterAdmin) && enrollment.status === "pending" && (
    <button
      type="button"
      onClick={() =>
        handleActivateEnrollment(enrollment._id)
      }
    >
      <UserCheck size={15} />
      Confirmar pagamento e ativar
    </button>
  )}
</div>


                    {isStudent &&
                      ["active", "completed"].includes(enrollment.status) && (
                        <StudentProgress
                          enrollment={enrollment}
                          onUpdated={handleProgressUpdated}
                        />
                      )}
                  </article>
                ))
              )}
            </div>
          )}

          {/* AULAS ONLINE E VIDEOCONFERÊNCIA */}
          {activeTab === "sessions" && (
            <div className="academy-list">
              {sessions.filter((session) =>
  ["scheduled", "live"].includes(session.status)
).length === 0 ? (
                <div className="academy-empty">
                  <Video size={30} />
                  <strong>Nenhuma aula online agendada.</strong>
                  <span>
                    As próximas sessões aparecerão nesta área.
                  </span>
                </div>
              ) : (
                sessions
  .filter((session) =>
    ["scheduled", "live"].includes(session.status)
  )
  .map((session) => (
                  <article
                    className="academy-session-card"
                    key={session._id}
                  >
                    <div className="academy-session-icon">
                      <Video size={25} />
                    </div>

                    <div className="academy-session-content">
                      <span className="academy-session-label">
                        VIDEOCONFERÊNCIA
                      </span>
                      <h3>{session.title}</h3>
                      <p>
                        {session.class?.name || "Turma"} ·{" "}
                        {session.instructor?.name || "Formador"}
                      </p>

                      <div className="academy-list-details">
                        <span>
                          <CalendarDays size={14} />
                          {formatDateTime(session.scheduledStart)}
                        </span>
                        <span>
                          <Clock size={14} />
                          {formatDateTime(session.scheduledEnd)}
                        </span>
                      </div>
                    </div>

                    <div className="academy-list-actions">
                      <span className={`academy-status ${session.status}`}>
                        {session.status}
                      </span>

                      <button
                        className="academy-join-disabled"
                        type="button"
                        disabled={
                          !(
                            (canTeach &&
                              ["scheduled", "live"].includes(session.status)) ||
                            (isStudent && session.status === "live")
                          )
                        }
                        onClick={() => setSelectedSession(session)}
                        title={
                          session.status === "scheduled"
                            ? "Iniciar esta aula"
                            : session.status === "live"
                              ? "Entrar na videoconferência"
                              : "Esta aula ainda não está disponível"
                        }
                      >
                        <Video size={15} />
                        {canTeach && session.status === "scheduled"
                          ? "Iniciar aula"
                          : session.status === "live"
                            ? "Entrar na sala"
                            : "Sala indisponível"}
                      </button>
                      
{canTeach && session.status === "scheduled" && (
  <button
    type="button"
    className="academy-delete-button"
    onClick={() => handleCancelSession(session)}
  >
    Cancelar aula
  </button>
)}

{canTeach &&
  ["scheduled", "cancelled"].includes(session.status) && (
    <button
      type="button"
      className="academy-delete-button"
      onClick={() => handleDeleteSession(session)}
    >
      <Trash2 size={15} />
      Eliminar aula
    </button>
  )}

                    </div>
                  </article>
                ))
              )}
            </div>
          )}
        </>
      )}

      <div className="academy-security-note">
        <Lock size={16} />
        <span>
          As inscrições, permissões e salas de videoconferência
          são controladas pelo servidor.
        </span>
      </div>
{renderForm()}
{renderEnrollmentModal()}
{renderRoster()}
{renderMaterialsModal()}

      {/* SALA DE VIDEOCONFERÊNCIA LIVEKIT */}
      {selectedSession && (
        <LiveRoom
          session={selectedSession}
          canManage={canTeach}
          onClose={() => setSelectedSession(null)}
          onEnded={loadData}
        />
      )}
    </div>
  );
}

export default Academy;
