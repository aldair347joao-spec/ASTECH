export const API_URL = (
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

// ==========================================
// REQUISIÇÕES DE FICHEIROS E FOTOGRAFIAS
// ==========================================

export async function apiBlobRequest(path) {
  const token = getToken();

  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method: "GET",
      headers: {
        Accept: "image/*",
        ...(token
          ? { Authorization: `Bearer ${token}` }
          : {})
      }
    });
  } catch {
    throw new Error(
      "Não foi possível contactar o servidor para carregar o ficheiro."
    );
  }

  if (!response.ok) {
    let message = "Não foi possível carregar a fotografia.";

    try {
      const data = await response.json();
      message = data.message || message;
    } catch {
      // Mantém a mensagem padrão.
    }

    if (response.status === 401) {
      clearToken();
    }

    const error = new Error(message);
    error.status = response.status;

    throw error;
  }

  return response.blob();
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

    if (data.token) {
      saveToken(data.token);
    }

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

    if (data.token) {
      saveToken(data.token);
    }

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

    if (data.token) {
      saveToken(data.token);
    }

    return data;
  },

  login: async (credentials) => {
    const data = await apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials)
    });

    if (data.token) {
      saveToken(data.token);
    }

    return data;
  },

  forgotPassword: (email) =>
    apiRequest("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email })
    }),

  resetPassword: (email, code, password) =>
    apiRequest("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({
        email,
        code,
        password
      })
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

  // Consultar cursos publicados de um centro específico
  getCenterCourses: (centerId) =>
    apiRequest(
      `/api/academy/centers/${encodeURIComponent(centerId)}/courses`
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
   // ------------------------------------------
  // IMAGENS DE CAPA DOS CURSOS
  // ------------------------------------------

  uploadCourseCover: (courseId, data, mimeType) =>
    apiRequest(
      `/api/academy-images/courses/${encodeURIComponent(courseId)}/cover`,
      {
        method: "POST",
        body: JSON.stringify({ data, mimeType })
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
  getCenterInstructors: () =>
  apiRequest("/api/academy/center-instructors"),

getCenterAvailableUsers: (search) =>
  apiRequest(
    `/api/academy/center-available-users${buildQuery({ search })}`
  ),

addCenterInstructor: (userId) =>
  apiRequest(
    `/api/academy/center-instructors/${encodeURIComponent(userId)}`,
    {
      method: "POST"
    }
  ),

removeCenterInstructor: (userId) =>
  apiRequest(
    `/api/academy/center-instructors/${encodeURIComponent(userId)}`,
    {
      method: "DELETE"
    }
  ),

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

  getPaymentSettings: (classId = null) => {
  const query = classId
    ? `?classId=${encodeURIComponent(classId)}`
    : "";

  return apiRequest(`/api/academy/payment-settings${query}`);
},
    getPlatformPaymentSettings: () =>
    apiRequest("/api/academy/payment-settings?scope=platform"),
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
// MULTI-CENTRO — ALDAIR ONE ACADEMY
// ==========================================

export const centersAPI = {
  // ------------------------------------------
  // DIRETÓRIO DE CENTROS DE FORMAÇÃO
  // ------------------------------------------

  getDirectory: () =>
    apiRequest("/api/centers/directory"),

  getDirectoryCenter: (centerId) =>
    apiRequest(
      `/api/centers/directory/${encodeURIComponent(centerId)}`
    ),

  // ------------------------------------------
  // ADESÃO DE CENTROS DE FORMAÇÃO
  apply: (centerData) =>
    apiRequest("/api/centers/apply", {
      method: "POST",
      body: JSON.stringify(centerData)
    }),

  // ------------------------------------------
  // ÁREA DO ADMINISTRADOR DO CENTRO
  // ------------------------------------------

  getMyCenter: () =>
    apiRequest("/api/centers/me"),

  // Consultar histórico de pagamentos e subscrição
  getMyCenterPayments: () =>
    apiRequest("/api/centers/me"),
    // ------------------------------------------
  // LOGÓTIPO DO CENTRO DE FORMAÇÃO
  // ------------------------------------------

  uploadCenterLogo: (data, mimeType) =>
    apiRequest("/api/academy-images/center/logo", {
      method: "POST",
      body: JSON.stringify({ data, mimeType })
    }),

  deleteCenterLogo: () =>
    apiRequest("/api/academy-images/center/logo", {
      method: "DELETE"
    }),
  // Enviar comprovativo da mensalidade à ALDAIR ONE
  submitSubscriptionPayment: (paymentData) =>
    apiRequest("/api/centers/me/payments", {
      method: "POST",
      body: JSON.stringify(paymentData)
    }),

  // Configurar os meios de pagamento dos alunos
  updatePaymentSettings: (settings) =>
    apiRequest("/api/centers/me/payment-settings", {
      method: "PATCH",
      body: JSON.stringify(settings)
    }),

  // ------------------------------------------
  // GESTÃO GLOBAL — SUPER ADMINISTRADOR
  // ------------------------------------------

  getCenters: (filters = {}) =>
    apiRequest(
      `/api/centers/admin${buildQuery(filters)}`
    ),

  // Consultar pagamentos pendentes dos centros
  getPendingPayments: () =>
    apiRequest("/api/centers/admin/payments"),

  // Consultar comprovativo de pagamento
  getPaymentProof: (paymentId) =>
    apiRequest(
      `/api/centers/admin/payments/${encodeURIComponent(paymentId)}/proof`
    ),

  // Aprovar ou rejeitar pagamento de subscrição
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

  // Rejeitar adesão de um centro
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
  search: (filters = {}) =>
    apiRequest(
      `/api/health-directory${buildQuery(filters)}`
    ),

  getProfile: (professionalId) =>
    apiRequest(
      `/api/health-directory/${encodeURIComponent(professionalId)}`
    )
};

// ==========================================
// TELE SAÚDE — PROFISSIONAIS
// ==========================================

export const healthProfessionalsAPI = {
  getMyApplication: () =>
    apiRequest("/api/health-professionals/my-application"),

  submitApplication: (applicationData) =>
    apiRequest("/api/health-professionals/applications", {
      method: "POST",
      body: JSON.stringify(applicationData)
    }),

  getMyProfile: () =>
    apiRequest("/api/health-professionals/my-profile"),

  updateMyProfile: (profileData) =>
    apiRequest("/api/health-professionals/my-profile", {
      method: "PATCH",
      body: JSON.stringify(profileData)
    }),

  getMyExtendedProfile: () =>
    apiRequest("/api/health-professional-profile/my-profile"),

  updateMyWorkplace: (workplaceData) =>
    apiRequest("/api/health-professional-profile/my-profile/workplace", {
      method: "PATCH",
      body: JSON.stringify(workplaceData)
    }),

  uploadMyProfilePhoto: (payload) =>
    apiRequest("/api/health-professional-profile/my-profile/photo", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  deleteMyProfilePhoto: () =>
    apiRequest("/api/health-professional-profile/my-profile/photo", {
      method: "DELETE"
    }),

  getApplications: (filters = {}) =>
    apiRequest(
      `/api/health-professionals/applications${buildQuery(filters)}`
    ),

  approveApplication: (applicationId, reviewNote = "") =>
    apiRequest(
      `/api/health-professionals/applications/${encodeURIComponent(applicationId)}/approve`,
      {
        method: "PATCH",
        body: JSON.stringify({ reviewNote })
      }
    ),

  rejectApplication: (applicationId, reviewNote) =>
    apiRequest(
      `/api/health-professionals/applications/${encodeURIComponent(applicationId)}/reject`,
      {
        method: "PATCH",
        body: JSON.stringify({ reviewNote })
      }
    ),

  getManagedProfessionals: (filters = {}) =>
    apiRequest(
      `/api/health-professional-management${buildQuery(filters)}`
    ),

  getManagedProfessional: (professionalId) =>
    apiRequest(
      `/api/health-professional-management/${encodeURIComponent(professionalId)}`
    ),

  updateProfessionalPublication: (professionalId, isPublished) =>
    apiRequest(
      `/api/health-professional-management/${encodeURIComponent(professionalId)}/publication`,
      {
        method: "PATCH",
        body: JSON.stringify({ isPublished })
      }
    ),

  updateProfessionalStatus: (professionalId, status) =>
    apiRequest(
      `/api/health-professional-management/${encodeURIComponent(professionalId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status })
      }
    ),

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
  getAll: () =>
    apiRequest("/api/health-specialties"),

  getAdminAll: () =>
    apiRequest("/api/health-specialties/admin/all"),

  create: (specialtyData) =>
    apiRequest("/api/health-specialties", {
      method: "POST",
      body: JSON.stringify(specialtyData)
    }),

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
  getMyAvailability: () =>
    apiRequest("/api/health-availability/my"),

  updateMyAvailability: (availabilityData) =>
    apiRequest("/api/health-availability/my", {
      method: "PUT",
      body: JSON.stringify(availabilityData)
    }),

  getProfessionalAvailability: (professionalId) =>
    apiRequest(
      `/api/health-availability/${encodeURIComponent(professionalId)}`
    )
};

// ==========================================
// TELE SAÚDE — MARCAÇÕES DE CONSULTAS
// ==========================================

export const healthAppointmentsAPI = {
  getAvailableSlots: (professionalId, date) =>
    apiRequest(
      `/api/health-appointments/${encodeURIComponent(professionalId)}/slots${buildQuery({ date })}`
    ),

  createAppointment: (appointmentData) =>
    apiRequest("/api/health-appointments", {
      method: "POST",
      body: JSON.stringify(appointmentData)
    }),

  getMyAppointments: (filters = {}) =>
    apiRequest(
      `/api/health-appointments/my${buildQuery(filters)}`
    ),

  getProfessionalAppointments: (filters = {}) =>
    apiRequest(
      `/api/health-appointments/professional/my${buildQuery(filters)}`
    ),

  cancelAppointment: (appointmentId, reason = "") =>
    apiRequest(
      `/api/health-appointments/${encodeURIComponent(appointmentId)}/cancel`,
      {
        method: "PATCH",
        body: JSON.stringify({ reason })
      }
    ),

  reviewAppointment: (appointmentId, decision) =>
    apiRequest(
      `/api/health-appointments/${encodeURIComponent(appointmentId)}/review`,
      {
        method: "PATCH",
        body: JSON.stringify({ decision })
      }
    )
};

// ==========================================
// TELE SAÚDE — PAGAMENTOS
// ==========================================

export const healthPaymentsAPI = {
  startPayment: (appointmentId, paymentMethod) =>
    apiRequest(
      `/api/health-payments/${encodeURIComponent(appointmentId)}`,
      {
        method: "POST",
        body: JSON.stringify({ paymentMethod })
      }
    ),

  uploadProof: (paymentId, payload) =>
    apiRequest(
      `/api/health-payments/${encodeURIComponent(paymentId)}/proof`,
      {
        method: "POST",
        body: JSON.stringify(payload)
      }
    ),

  getMyPayments: (filters = {}) =>
    apiRequest(
      `/api/health-payments/my${buildQuery(filters)}`
    ),

  getProfessionalPayments: (filters = {}) =>
    apiRequest(
      `/api/health-payments/professional/my${buildQuery(filters)}`
    ),

  getAdminPayments: (filters = {}) =>
    apiRequest(
      `/api/health-payments/admin${buildQuery(filters)}`
    ),

  reviewPayment: (paymentId, decision, reason = "") =>
    apiRequest(
      `/api/health-payments/${encodeURIComponent(paymentId)}/review`,
      {
        method: "PATCH",
        body: JSON.stringify({
          decision,
          reason
        })
      }
    ),

  downloadProof: async (paymentId) => {
    const token = getToken();

    const response = await fetch(
      `${API_URL}/api/health-payments/${encodeURIComponent(paymentId)}/proof`,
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
      if (response.status === 401) {
        clearToken();
      }

      let message = "Não foi possível descarregar o comprovativo.";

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
// TELE SAÚDE — SALAS DE CONSULTA
// ==========================================

export const healthConsultationRoomsAPI = {
  startRoom: (appointmentId) =>
    apiRequest(
      `/api/health-consultation-rooms/${encodeURIComponent(appointmentId)}/start`,
      {
        method: "POST"
      }
    ),

  getAccessToken: (appointmentId) =>
    apiRequest(
      `/api/health-consultation-rooms/${encodeURIComponent(appointmentId)}/token`,
      {
        method: "POST"
      }
    ),

  getRoomStatus: (appointmentId) =>
    apiRequest(
      `/api/health-consultation-rooms/${encodeURIComponent(appointmentId)}/status`
    ),

  endRoom: (appointmentId) =>
    apiRequest(
      `/api/health-consultation-rooms/${encodeURIComponent(appointmentId)}`,
      {
        method: "DELETE"
      }
    )
};

// ==========================================
// TELE SAÚDE — LABORATÓRIO ALDAIR ONE
// ==========================================

export const healthLaboratoryAPI = {
  // CATÁLOGO DE EXAMES — PACIENTES

  getExams: (filters = {}) =>
    apiRequest(
      `/api/health-laboratory/exams${buildQuery(filters)}`
    ),

  // CATÁLOGO DE EXAMES — ADMINISTRAÇÃO

  getAdminExams: (filters = {}) =>
    apiRequest(
      `/api/health-laboratory/admin/exams${buildQuery(filters)}`
    ),

  createExam: (examData) =>
    apiRequest("/api/health-laboratory/admin/exams", {
      method: "POST",
      body: JSON.stringify(examData)
    }),

  updateExam: (examId, examData) =>
    apiRequest(
      `/api/health-laboratory/admin/exams/${encodeURIComponent(examId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(examData)
      }
    ),

  // PEDIDOS DO PACIENTE

  createRequest: (requestData) =>
    apiRequest("/api/health-laboratory/requests", {
      method: "POST",
      body: JSON.stringify(requestData)
    }),

  getMyRequests: (filters = {}) =>
    apiRequest(
      `/api/health-laboratory/my-requests${buildQuery(filters)}`
    ),

  // ========================================
  // LOCALIZAÇÃO GPS — PACIENTE
  // RECOLHA DE AMOSTRAS AO DOMICÍLIO
  // ========================================

  startLocationSharing: (requestId) =>
    apiRequest(
      `/api/health-laboratory/requests/${encodeURIComponent(requestId)}/location/start`,
      {
        method: "POST"
      }
    ),

  updatePatientLocation: (requestId, coordinates) =>
    apiRequest(
      `/api/health-laboratory/requests/${encodeURIComponent(requestId)}/location`,
      {
        method: "PATCH",
        body: JSON.stringify(coordinates)
      }
    ),

  stopLocationSharing: (requestId) =>
    apiRequest(
      `/api/health-laboratory/requests/${encodeURIComponent(requestId)}/location/stop`,
      {
        method: "POST"
      }
    ),

  // ========================================
  // LOCALIZAÇÃO GPS — TÉCNICO
  // CONSULTA DA LOCALIZAÇÃO DO PACIENTE
  // ========================================

  getPatientLiveLocation: (requestId) =>
    apiRequest(
      `/api/health-laboratory/technician/requests/${encodeURIComponent(requestId)}/location`
    ),

  // ========================================
  // LOCALIZAÇÃO GPS — TÉCNICO
  // PARTILHA DA LOCALIZAÇÃO DO TÉCNICO
  // ========================================

  startTechnicianLocationSharing: (requestId) =>
    apiRequest(
      `/api/health-laboratory/technician/requests/${encodeURIComponent(requestId)}/location/start`,
      {
        method: "POST"
      }
    ),

  updateTechnicianLocation: (requestId, coordinates) =>
    apiRequest(
      `/api/health-laboratory/technician/requests/${encodeURIComponent(requestId)}/location`,
      {
        method: "PATCH",
        body: JSON.stringify(coordinates)
      }
    ),

  stopTechnicianLocationSharing: (requestId) =>
    apiRequest(
      `/api/health-laboratory/technician/requests/${encodeURIComponent(requestId)}/location/stop`,
      {
        method: "POST"
      }
    ),

  // ========================================
  // LOCALIZAÇÃO GPS — PACIENTE
  // CONSULTA DA LOCALIZAÇÃO DO TÉCNICO
  // ========================================

  getTechnicianLiveLocation: (requestId) =>
    apiRequest(
      `/api/health-laboratory/requests/${encodeURIComponent(requestId)}/technician-location`
    ),

  acceptQuote: (requestId) =>
    apiRequest(
      `/api/health-laboratory/requests/${encodeURIComponent(requestId)}/accept-quote`,
      {
        method: "PATCH"
      }
    ),

  // GESTÃO ADMINISTRATIVA

  getAdminRequests: (filters = {}) =>
    apiRequest(
      `/api/health-laboratory/admin/requests${buildQuery(filters)}`
    ),

  sendQuote: (requestId, quoteData) =>
    apiRequest(
      `/api/health-laboratory/admin/requests/${encodeURIComponent(requestId)}/quote`,
      {
        method: "PATCH",
        body: JSON.stringify(quoteData)
      }
    ),

  assignTechnician: (requestId, technicianId, scheduleData = {}) =>
    apiRequest(
      `/api/health-laboratory/admin/requests/${encodeURIComponent(requestId)}/assign`,
      {
        method: "POST",
        body: JSON.stringify({
          technicianId,
          ...scheduleData
        })
      }
    ),

  // RESULTADOS LABORATORIAIS

  getPendingValidationRequests: (filters = {}) =>
    apiRequest(
      `/api/health-laboratory/admin/validation-requests${buildQuery(filters)}`
    ),

  uploadResult: async (requestId, file) => {
    const token = getToken();
    const formData = new FormData();

    formData.append("file", file);

    const response = await fetch(
      `${API_URL}/api/health-laboratory/admin/requests/${encodeURIComponent(requestId)}/results`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          ...(token
            ? { Authorization: `Bearer ${token}` }
            : {})
        },
        body: formData
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.message || "Não foi possível carregar o resultado."
      );
    }

    return data;
  },

  validateResult: (requestId, fileId, decision, note = "") =>
    apiRequest(
      `/api/health-laboratory/admin/requests/${encodeURIComponent(requestId)}/results/${encodeURIComponent(fileId)}/validate`,
      {
        method: "PATCH",
        body: JSON.stringify({ decision, note })
      }
    ),

  getResultDownload: (requestId, fileId) =>
    apiRequest(
      `/api/health-laboratory/requests/${encodeURIComponent(requestId)}/results/${encodeURIComponent(fileId)}/download`
    ),

  // TÉCNICOS

  getTechnicians: (filters = {}) =>
    apiRequest(
      `/api/health-laboratory/admin/technicians${buildQuery(filters)}`
    ),

  getTechnicianCandidates: (filters = {}) =>
    apiRequest(
      `/api/health-laboratory/admin/technician-candidates${buildQuery(filters)}`
    ),

  registerTechnician: (technicianData) =>
    apiRequest("/api/health-laboratory/admin/technicians", {
      method: "POST",
      body: JSON.stringify(technicianData)
    }),

  // ÁREA DO TÉCNICO

  getTechnicianTasks: (filters = {}) =>
    apiRequest(
      `/api/health-laboratory/technician/tasks${buildQuery(filters)}`
    ),

  updateTaskStatus: (requestId, status, details = {}) =>
    apiRequest(
      `/api/health-laboratory/technician/requests/${encodeURIComponent(requestId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({
          status,
          ...details
        })
      }
    )
};

// ==========================================
// TELE SAÚDE — FUNÇÕES E PERMISSÕES
// ==========================================

export const healthAccessAPI = {
  getRoles: () =>
    apiRequest("/api/health-access/roles"),

  getUsers: (filters = {}) =>
    apiRequest(
      `/api/health-access/users${buildQuery(filters)}`
    ),

  getUser: (userId) =>
    apiRequest(
      `/api/health-access/users/${encodeURIComponent(userId)}`
    ),

  updateUserRoles: (userId, roles) =>
    apiRequest(
      `/api/health-access/users/${encodeURIComponent(userId)}/roles`,
      {
        method: "PATCH",
        body: JSON.stringify({ roles })
      }
    )
};

// ==========================================
// NOTIFICAÇÕES
// ==========================================

export const notificationsAPI = {
  getMyNotifications: (filters = {}) =>
    apiRequest(
      `/api/notifications/my${buildQuery(filters)}`
    ),

  getUnreadNotifications: () =>
    apiRequest("/api/notifications/my?unreadOnly=true"),

  markAsRead: (notificationId) =>
    apiRequest(
      `/api/notifications/${encodeURIComponent(notificationId)}/read`,
      {
        method: "PATCH"
      }
    ),

  markAllAsRead: () =>
    apiRequest("/api/notifications/read-all", {
      method: "PATCH"
    })
};

export default apiRequest;
