
const API_URL = (
  import.meta.env.VITE_API_URL ||
  "https://astech-l7vb.onrender.com"
).replace(/\/+$/, "");

const TOKEN_KEY = "aldair_one_token";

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
// ADMINISTRAÇÃO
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
// ACADEMIA
// ==========================================

export const academyAPI = {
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

  getPaymentSettings: () =>
    apiRequest("/api/academy/payment-settings"),

  updatePaymentSettings: (settings) =>
    apiRequest("/api/academy/payment-settings", {
      method: "PATCH",
      body: JSON.stringify(settings)
    }),

  updateEnrollmentProgress: (enrollmentId, lessonId) =>
    apiRequest(
      `/api/academy/enrollments/${encodeURIComponent(enrollmentId)}/progress`,
      {
        method: "PATCH",
        body: JSON.stringify({ lessonId })
      }
    ),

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
// GESTÃO EMPRESARIAL
// ==========================================

export const companiesAPI = {
  getCompanies: () =>
    apiRequest("/api/companies"),

  createCompany: (companyData) =>
    apiRequest("/api/companies", {
      method: "POST",
      body: JSON.stringify(companyData)
    })
};

// ==========================================
// TELE SAÚDE — DIRETÓRIO
// ==========================================

export const healthDirectoryAPI = {
  // Pesquisar profissionais publicados.
  search: (filters = {}) =>
    apiRequest(
      `/api/health-directory${buildQuery(filters)}`
    ),

  // Consultar perfil público de um profissional.
  getProfile: (professionalId) =>
    apiRequest(
      `/api/health-directory/${encodeURIComponent(professionalId)}`
    )
};

// ==========================================
// TELE SAÚDE — PROFISSIONAIS
// ==========================================

export const healthProfessionalsAPI = {
  // Consultar a própria candidatura.
  getMyApplication: () =>
    apiRequest("/api/health-professionals/my-application"),

  // Submeter candidatura.
  submitApplication: (applicationData) =>
    apiRequest("/api/health-professionals/applications", {
      method: "POST",
      body: JSON.stringify(applicationData)
    }),

  // Consultar o próprio perfil profissional aprovado.
  getMyProfile: () =>
    apiRequest("/api/health-professionals/my-profile"),

  // Atualizar os dados públicos do perfil profissional.
  updateMyProfile: (profileData) =>
    apiRequest("/api/health-professionals/my-profile", {
      method: "PATCH",
      body: JSON.stringify(profileData)
    }),

  // Listar candidaturas (Super Administrador).
  getApplications: (filters = {}) =>
    apiRequest(
      `/api/health-professionals/applications${buildQuery(filters)}`
    ),

  // Aprovar candidatura.
  approveApplication: (applicationId, reviewNote = "") =>
    apiRequest(
      `/api/health-professionals/applications/${encodeURIComponent(applicationId)}/approve`,
      {
        method: "PATCH",
        body: JSON.stringify({ reviewNote })
      }
    ),

  // Rejeitar candidatura.
  rejectApplication: (applicationId, reviewNote) =>
    apiRequest(
      `/api/health-professionals/applications/${encodeURIComponent(applicationId)}/reject`,
      {
        method: "PATCH",
        body: JSON.stringify({ reviewNote })
      }
    ),

  // Descarregar documento privado.
  downloadDocument: async (applicationId, documentId) => {
    const token = getToken();

    const response = await fetch(
      `${API_URL}/api/health-professionals/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(documentId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/octet-stream"
        }
      }
    );

    if (!response.ok) {
      let message = "Não foi possível descarregar o documento.";

      try {
        const data = await response.json();
        message = data.message || message;
      } catch {
        // Mantém a mensagem padrão.
      }

      throw new Error(message);
    }

    return response.blob();
  }
};

// ==========================================
// TELE SAÚDE — ESPECIALIDADES
// ==========================================

export const healthSpecialtiesAPI = {
  // Listar especialidades ativas.
  getAll: () =>
    apiRequest("/api/health-specialties"),

  // Listar todas, incluindo desativadas.
  getAdminAll: () =>
    apiRequest("/api/health-specialties/admin/all"),

  // Criar especialidade.
  create: (specialtyData) =>
    apiRequest("/api/health-specialties", {
      method: "POST",
      body: JSON.stringify(specialtyData)
    }),

  // Atualizar especialidade.
  update: (specialtyId, specialtyData) =>
    apiRequest(
      `/api/health-specialties/${encodeURIComponent(specialtyId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(specialtyData)
      }
    )
};

// ==========================================
// TELE SAÚDE — DISPONIBILIDADE
// ==========================================

export const healthAvailabilityAPI = {
  // Consultar a disponibilidade do próprio profissional.
  getMyAvailability: () =>
    apiRequest("/api/health-availability/my"),

  // Guardar ou actualizar os horários do profissional.
  updateMyAvailability: (availabilityData) =>
    apiRequest("/api/health-availability/my", {
      method: "PUT",
      body: JSON.stringify(availabilityData)
    }),

  // Consultar a disponibilidade pública de um profissional.
  getProfessionalAvailability: (professionalId) =>
    apiRequest(
      `/api/health-availability/${encodeURIComponent(professionalId)}`
    )
};

// ==========================================
// TELE SAÚDE — MARCAÇÕES DE CONSULTAS
// ==========================================

export const healthAppointmentsAPI = {
  // Consultar horários livres de um profissional numa data.
  getAvailableSlots: (professionalId, date) =>
    apiRequest(
      `/api/health-appointments/${encodeURIComponent(professionalId)}/slots${buildQuery({ date })}`
    ),

  // Solicitar uma consulta.
  createAppointment: (appointmentData) =>
    apiRequest("/api/health-appointments", {
      method: "POST",
      body: JSON.stringify(appointmentData)
    }),

  // Consultar as consultas do utilizador autenticado.
  getMyAppointments: (filters = {}) =>
    apiRequest(
      `/api/health-appointments/my${buildQuery(filters)}`
    ),

  // Consultar a agenda do profissional autenticado.
  getProfessionalAppointments: (filters = {}) =>
    apiRequest(
      `/api/health-appointments/professional/my${buildQuery(filters)}`
    ),

  // Cancelar uma consulta.
  cancelAppointment: (appointmentId, reason = "") =>
    apiRequest(
      `/api/health-appointments/${encodeURIComponent(appointmentId)}/cancel`,
      {
        method: "PATCH",
        body: JSON.stringify({ reason })
      }
    ),

  // Confirmar ou rejeitar um pedido.
  reviewAppointment: (appointmentId, decision) =>
    apiRequest(
      `/api/health-appointments/${encodeURIComponent(appointmentId)}/review`,
      {
        method: "PATCH",
        body: JSON.stringify({ decision })
      }
    )
};

export default apiRequest;
