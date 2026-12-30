
const API_URL = (
  import.meta.env.VITE_API_URL ||
  "https://astech-l7vb.onrender.com"
).replace(/\/+$/, "");

const TOKEN_KEY = "aldair_one_token";

// ==========================================
// AUTENTICAÇÃO E TOKEN
// ==========================================

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
  if (!token) return;
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

// ==========================================
// REQUISIÇÕES À API
// ==========================================

export async function apiRequest(path, options = {}) {
  const token = getToken();

  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers
    });
  } catch {
    throw new Error(
      "Não foi possível contactar o servidor. Verifica a tua ligação."
    );
  }

  const contentType = response.headers.get("content-type") || "";
  let data;

  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    data = {
      success: false,
      message: "O servidor devolveu uma resposta inválida."
    };
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearToken();
    }

    const error = new Error(
      data.message || `Erro na comunicação (${response.status}).`
    );

    error.status = response.status;
    error.data = data;

    throw error;
  }

  return data;
}

function buildQuery(filters = {}) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  });

  const query = params.toString();
  return query ? `?${query}` : "";
}

// ==========================================
// AUTENTICAÇÃO
// ==========================================

export const authAPI = {
  register: (userData) =>
    apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(userData)
    }),

  verifyRegistration: async (email, code) => {
    const data = await apiRequest("/api/auth/register/verify", {
      method: "POST",
      body: JSON.stringify({ email, code })
    });

    if (data.token) saveToken(data.token);
    return data;
  },

  resendRegistrationCode: (email) =>
    apiRequest("/api/auth/register/resend-code", {
      method: "POST",
      body: JSON.stringify({ email })
    }),

  registerSuperAdmin: async (setupData) => {
    const data = await apiRequest(
      "/api/auth/setup/super-admin/register",
      {
        method: "POST",
        body: JSON.stringify(setupData)
      }
    );

    if (data.token) saveToken(data.token);
    return data;
  },

  activateSuperAdmin: async (setupKey) => {
    const data = await apiRequest(
      "/api/auth/setup/super-admin/activate",
      {
        method: "POST",
        body: JSON.stringify({ setupKey })
      }
    );

    if (data.token) saveToken(data.token);
    return data;
  },

  login: async (credentials) => {
    try {
      return await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(credentials)
      });
    } catch (error) {
      if (
        error.status === 429 &&
        error.data?.requiresOtp === true
      ) {
        return error.data;
      }

      throw error;
    }
  },

  verifyLogin: async (email, code) => {
    const data = await apiRequest("/api/auth/login/verify", {
      method: "POST",
      body: JSON.stringify({ email, code })
    });

    if (data.token) saveToken(data.token);
    return data;
  },

  resendLoginCode: (email) =>
    apiRequest("/api/auth/login/resend-code", {
      method: "POST",
      body: JSON.stringify({ email })
    }),

  forgotPassword: (email) =>
    apiRequest("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email })
    }),

  resetPassword: (token, password) =>
    apiRequest("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, password })
    }),

  me: () => apiRequest("/api/auth/me"),

  logout: async () => {
    try {
      if (getToken()) {
        await apiRequest("/api/auth/logout", {
          method: "POST"
        });
      }
    } finally {
      clearToken();
    }
  }
};

// ==========================================
// ADMINISTRAÇÃO GERAL
// ==========================================

export const adminAPI = {
  getOverview: () =>
    apiRequest("/api/admin/overview"),

  getUsers: (filters = {}) =>
    apiRequest(`/api/admin/users${buildQuery(filters)}`),

  updateUserStatus: (userId, isActive) =>
    apiRequest(
      `/api/admin/users/${encodeURIComponent(userId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive })
      }
    ),

  updateUserRole: (userId, role) =>
    apiRequest(
      `/api/admin/users/${encodeURIComponent(userId)}/role`,
      {
        method: "PATCH",
        body: JSON.stringify({ role })
      }
    )
};

// ==========================================
// ALDAIR ONE ACADEMY
// ==========================================

export const academyAPI = {
  // CURSOS

  getCourses: (filters = {}) =>
    apiRequest(`/api/academy/courses${buildQuery(filters)}`),

  getCourse: (courseId) =>
    apiRequest(
      `/api/academy/courses/${encodeURIComponent(courseId)}`
    ),

  createCourse: (courseData) =>
    apiRequest("/api/academy/courses", {
      method: "POST",
      body: JSON.stringify(courseData)
    }),

  updateCourse: (courseId, courseData) =>
    apiRequest(
      `/api/academy/courses/${encodeURIComponent(courseId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(courseData)
      }
    ),

  updateCourseStatus: (courseId, status) =>
    apiRequest(
      `/api/academy/courses/${encodeURIComponent(courseId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status })
      }
    ),

  deleteCourse: (courseId) =>
    apiRequest(
      `/api/academy/courses/${encodeURIComponent(courseId)}`,
      {
        method: "DELETE"
      }
    ),

  // TURMAS

  getClasses: (filters = {}) =>
    apiRequest(`/api/academy/classes${buildQuery(filters)}`),

  getClassRoster: (classId) =>
    apiRequest(
      `/api/academy/classes/${encodeURIComponent(classId)}/roster`
    ),

  createClass: (classData) =>
    apiRequest("/api/academy/classes", {
      method: "POST",
      body: JSON.stringify(classData)
    }),

  updateClass: (classId, classData) =>
    apiRequest(
      `/api/academy/classes/${encodeURIComponent(classId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(classData)
      }
    ),

  updateClassStatus: (classId, status) =>
    apiRequest(
      `/api/academy/classes/${encodeURIComponent(classId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status })
      }
    ),

  deleteClass: (classId) =>
    apiRequest(
      `/api/academy/classes/${encodeURIComponent(classId)}`,
      {
        method: "DELETE"
      }
    ),

  // INSCRIÇÕES

  enrollInClass: (classId, enrollmentData = {}) =>
    apiRequest(
      `/api/academy/classes/${encodeURIComponent(classId)}/enroll`,
      {
        method: "POST",
        body: JSON.stringify(enrollmentData)
      }
    ),

  getEnrollments: (filters = {}) =>
    apiRequest(
      `/api/academy/enrollments${buildQuery(filters)}`
    ),

  // MATERIAIS

  getClassMaterials: (classId) =>
    apiRequest(
      `/api/academy/classes/${encodeURIComponent(classId)}/materials`
    ),

  uploadClassMaterial: (classId, materialData) =>
    apiRequest(
      `/api/academy/classes/${encodeURIComponent(classId)}/materials`,
      {
        method: "POST",
        body: JSON.stringify(materialData)
      }
    ),

  getMaterialFile: (materialId) =>
    apiRequest(
      `/api/academy/materials/${encodeURIComponent(materialId)}/file`
    ),

  deleteMaterial: (materialId) =>
    apiRequest(
      `/api/academy/materials/${encodeURIComponent(materialId)}`,
      {
        method: "DELETE"
      }
    ),

  // COMPROVATIVOS DE ALUNOS

  getEnrollmentProof: (enrollmentId) =>
    apiRequest(
      `/api/academy/enrollments/${encodeURIComponent(enrollmentId)}/proof`
    ),

  activateEnrollment: (enrollmentId) =>
    apiRequest(
      `/api/academy/enrollments/${encodeURIComponent(enrollmentId)}/activate`,
      {
        method: "PATCH"
      }
    ),

  // PAGAMENTOS DOS ALUNOS

  getPaymentSettings: () =>
    apiRequest("/api/academy/payment-settings"),

  updatePaymentSettings: (settings) =>
    apiRequest("/api/academy/payment-settings", {
      method: "PATCH",
      body: JSON.stringify(settings)
    }),

  // PROGRESSO

  updateEnrollmentProgress: (enrollmentId, lessonId) =>
    apiRequest(
      `/api/academy/enrollments/${encodeURIComponent(enrollmentId)}/progress`,
      {
        method: "PATCH",
        body: JSON.stringify({ lessonId })
      }
    ),

  // AULAS ONLINE

  getLiveSessions: (filters = {}) =>
    apiRequest(
      `/api/academy/live-sessions${buildQuery(filters)}`
    ),

  createLiveSession: (sessionData) =>
    apiRequest("/api/academy/live-sessions", {
      method: "POST",
      body: JSON.stringify(sessionData)
    }),

  cancelLiveSession: (sessionId, reason = "") =>
    apiRequest(
      `/api/academy/live-sessions/${encodeURIComponent(sessionId)}/cancel`,
      {
        method: "PATCH",
        body: JSON.stringify({ reason })
      }
    ),

  deleteLiveSession: (sessionId) =>
    apiRequest(
      `/api/academy/live-sessions/${encodeURIComponent(sessionId)}`,
      {
        method: "DELETE"
      }
    )
};

// ==========================================
// GESTÃO DE CENTROS DE FORMAÇÃO
// ==========================================

export const centersAPI = {
  // ----------------------------------------
  // ADESÃO DE UM CENTRO
  // ----------------------------------------

  apply: (centerData) =>
    apiRequest("/api/centers/apply", {
      method: "POST",
      body: JSON.stringify(centerData)
    }),

  // ----------------------------------------
  // PORTAL DO ADMINISTRADOR DO CENTRO
  // ----------------------------------------

  getMyCenter: () =>
    apiRequest("/api/centers/me"),

  // Enviar comprovativo da mensalidade.
  // data deve conter o Base64 do ficheiro.
  submitPayment: (paymentData) =>
    apiRequest("/api/centers/me/payments", {
      method: "POST",
      body: JSON.stringify({
        method: paymentData.method,
        reference: paymentData.reference || "",
        fileName: paymentData.fileName,
        mimeType: paymentData.mimeType,
        data: paymentData.data
      })
    }),

  // Configurar os meios de pagamento dos alunos.
  updatePaymentSettings: (settings) =>
    apiRequest("/api/centers/me/payment-settings", {
      method: "PATCH",
      body: JSON.stringify(settings)
    }),

  // ----------------------------------------
  // PAINEL SUPER ADMIN
  // ----------------------------------------

  getCenters: (filters = {}) =>
    apiRequest(`/api/centers/admin${buildQuery(filters)}`),

  // Consultar pagamentos pendentes dos centros.
  getCenterPayments: () =>
    apiRequest("/api/centers/admin/payments"),

  // Consultar comprovativo de um pagamento.
  getPaymentProof: (paymentId) =>
    apiRequest(
      `/api/centers/admin/payments/${encodeURIComponent(paymentId)}/proof`
    ),

  // Aprovar ou rejeitar pagamento.
  reviewPayment: (paymentId, decision, rejectionReason = "") =>
    apiRequest(
      `/api/centers/admin/payments/${encodeURIComponent(paymentId)}/review`,
      {
        method: "PATCH",
        body: JSON.stringify({
          decision,
          rejectionReason
        })
      }
    ),

  // Rejeitar uma adesão de centro ainda pendente.
  rejectCenter: (centerId, reason) =>
    apiRequest(
      `/api/centers/admin/${encodeURIComponent(centerId)}/reject`,
      {
        method: "PATCH",
        body: JSON.stringify({ reason })
      }
    )
};

// ==========================================
// LIVEKIT - VIDEOCONFERÊNCIA E GRAVAÇÕES
// ==========================================

export const livekitAPI = {
  startSession: (sessionId) =>
    apiRequest(
      `/api/livekit/sessions/${encodeURIComponent(sessionId)}/start`,
      {
        method: "POST"
      }
    ),

  startRecording: (sessionId) =>
    apiRequest(
      `/api/livekit/sessions/${encodeURIComponent(sessionId)}/recording/start`,
      {
        method: "POST"
      }
    ),

  getAccessToken: (sessionId) =>
    apiRequest(
      `/api/livekit/sessions/${encodeURIComponent(sessionId)}/token`,
      {
        method: "POST"
      }
    ),

  endSession: (sessionId) =>
    apiRequest(
      `/api/livekit/sessions/${encodeURIComponent(sessionId)}/end`,
      {
        method: "POST"
      }
    ),

  getParticipants: (sessionId) =>
    apiRequest(
      `/api/livekit/sessions/${encodeURIComponent(sessionId)}/participants`
    ),

  muteParticipant: (sessionId, identity, trackSid, muted) =>
    apiRequest(
      `/api/livekit/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(identity)}/mute`,
      {
        method: "POST",
        body: JSON.stringify({
          trackSid,
          muted
        })
      }
    ),

  removeParticipant: (sessionId, identity) =>
    apiRequest(
      `/api/livekit/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(identity)}`,
      {
        method: "DELETE"
      }
    )
};

// ==========================================
// SERVIÇOS
// ==========================================

export const servicesAPI = {
  createRequest: (requestData) =>
    apiRequest("/api/services/requests", {
      method: "POST",
      body: JSON.stringify(requestData)
    }),

  getRequests: () =>
    apiRequest("/api/services/requests"),

  updateRequestStatus: (requestId, status) =>
    apiRequest(
      `/api/services/requests/${encodeURIComponent(requestId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status })
      }
    )
};

// ==========================================
// CHAT PERSISTENTE DAS AULAS ONLINE
// ==========================================

export const liveChatAPI = {
  getMessages: (sessionId) =>
    apiRequest(
      `/api/livechat/sessions/${encodeURIComponent(sessionId)}/messages`
    ),

  sendMessage: (sessionId, payload) =>
    apiRequest(
      `/api/livechat/sessions/${encodeURIComponent(sessionId)}/messages`,
      {
        method: "POST",
        body: JSON.stringify(payload)
      }
    ),

  downloadAttachment: async (sessionId, messageId) => {
    const token = getToken();

    const response = await fetch(
      `${API_URL}/api/livechat/sessions/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(messageId)}/attachment`,
      {
        method: "GET",
        headers: {
          Accept: "application/octet-stream",
          ...(token
            ? { Authorization: `Bearer ${token}` }
            : {})
        }
      }
    );

    if (!response.ok) {
      let errorMessage = "Não foi possível descarregar o documento.";

      try {
        const data = await response.json();
        errorMessage = data.message || errorMessage;
      } catch {
        // Mantém a mensagem padrão.
      }

      throw new Error(errorMessage);
    }

    return response.blob();
  }
};

// ==========================================
// EXPORTAÇÃO PRINCIPAL
// ==========================================

export default apiRequest;
