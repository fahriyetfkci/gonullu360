import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
const ORGANIZATION_SLUG = import.meta.env.VITE_ORGANIZATION_SLUG || 'gonullu360';

const USER_KEY = 'authUser';
let accessToken = null;
let refreshPromise = null;

axios.defaults.withCredentials = true;

export const getStoredUser = () => {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
};

export const hasSession = () => true;

const saveSession = (data) => {
  localStorage.removeItem('token');
  localStorage.removeItem('refreshToken');
  accessToken = data.accessToken || data.token || null;
  if (data.user) localStorage.setItem(USER_KEY, JSON.stringify(data.user));
};

export const clearSession = () => {
  accessToken = null;
  localStorage.removeItem('token');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem(USER_KEY);
};

axios.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

axios.interceptors.response.use(response => response, async error => {
  const original = error.config;
  const isAuthRequest = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/refresh');
  if (error.response?.status !== 401 || original?._retried || isAuthRequest) return Promise.reject(error);
  original._retried = true;
  try {
    if (!refreshPromise) {
      refreshPromise = axios.post(`${API_URL}/auth/refresh`)
        .then(response => { saveSession(response.data); return response.data.accessToken || response.data.token; })
        .finally(() => { refreshPromise = null; });
    }
    const token = await refreshPromise;
    original.headers.Authorization = `Bearer ${token}`;
    return axios(original);
  } catch (refreshError) {
    clearSession();
    window.dispatchEvent(new Event('auth:logout'));
    return Promise.reject(refreshError);
  }
});

export const login = async (email, password, mfaCode = '', backupCode = '') => {
  const response = await axios.post(`${API_URL}/auth/login`, { organizationSlug: ORGANIZATION_SLUG, email, password, ...(mfaCode ? { mfaCode } : {}), ...(backupCode ? { backupCode } : {}) });
  if (!response.data.mfaRequired) saveSession(response.data);
  return response.data;
};

export const requestPasswordReset = async (email) => (await axios.post(`${API_URL}/auth/forgot-password`, { organizationSlug: ORGANIZATION_SLUG, email })).data;
export const resetPassword = async (email, code, password) => (await axios.post(`${API_URL}/auth/reset-password`, { email, code, password })).data;
export const register = async (organizationSlug, name, email, password) => (await axios.post(`${API_URL}/auth/register`, { organizationSlug, name, email, password })).data;
export const verifyEmail = async (token) => (await axios.post(`${API_URL}/auth/verify-email`, { token })).data;
export const resendVerification = async (email) => (await axios.post(`${API_URL}/auth/resend-verification`, { organizationSlug: ORGANIZATION_SLUG, email })).data;

function csrfHeader() {
  const value = document.cookie.split(';').map(item => item.trim()).find(item => item.startsWith('csrf_token='))?.split('=').slice(1).join('=');
  return value ? { 'X-CSRF-Token': decodeURIComponent(value) } : {};
}
export const refreshSession = async () => {
  const response = await axios.post(`${API_URL}/auth/refresh`);
  saveSession(response.data);
  return response.data;
};

export const logout = async () => {
  try { await axios.post(`${API_URL}/auth/logout`, null, { headers: csrfHeader() }); } catch {
    // Sunucuya ulaşılamasa bile yerel oturum güvenli biçimde kapatılır.
  } finally {
    clearSession();
    window.dispatchEvent(new Event('auth:logout'));
  }
};

export const logoutAll = async () => {
  try { await axios.post(`${API_URL}/auth/logout-all`, null, { headers: csrfHeader() }); }
  finally { clearSession(); window.dispatchEvent(new Event('auth:logout')); }
};

export const getDashboardStats = async (year = 2026) => {
  const response = await axios.get(`${API_URL}/dashboard/stats?year=${year}`);
  return response.data;
};

export const getProvinceDashboard = async (year) => {
  const response = await axios.get(`${API_URL}/dashboard/province${year ? `?year=${year}` : ''}`);
  return response.data;
};

export const getVolunteers = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const response = await axios.get(`${API_URL}/volunteers?${query}`);
  return response.data;
};
export const getDashboardRange = async (startYear, endYear) => {
  const params = new URLSearchParams();
  if (startYear !== undefined) params.set('startYear', startYear);
  if (endYear !== undefined) params.set('endYear', endYear);
  const query = params.toString();
  const response = await axios.get(`${API_URL}/dashboard/range${query ? `?${query}` : ''}`);
  return response.data;
};
export const getApplications = async (page = 1, limit = 50, search = '', timeFilter = 'tümü', status = '') => {
  const statusQuery = status ? `&status=${encodeURIComponent(status)}` : '';
  const response = await axios.get(`${API_URL}/applications?page=${page}&limit=${limit}&search=${search}&timeFilter=${timeFilter}${statusQuery}`);
  return response.data;
};

// Belirli durumdaki toplam başvuru sayısı (yalnızca sayfa toplamı okunur, liste indirilmez).
export const countApplications = async (status = '') => {
  const data = await getApplications(1, 1, '', 'tümü', status);
  return data?.pagination?.total ?? 0;
};

export const getGroupedVolunteers = async (params = {}) => {
  const {
    page = 1,
    limit = 50,
    search = '',
    status = '',
    education = '',
    startDate = '',
    endDate = '',
    sortField = 'applicationDate',
    sortDirection = 'desc',
  } = params;

  const queryParams = new URLSearchParams({
    page,
    limit,
    search,
    status,
    education,
    startDate,
    endDate,
    sortField,
    sortDirection,
  });

  const response = await axios.get(`${API_URL}/volunteers/grouped?${queryParams}`);
  return response.data;
};

export const getVolunteer = async (id) => {
  const response = await axios.get(`${API_URL}/volunteers/${id}`);
  return response.data;
};

export const addVolunteer = async (volunteer) => {
  const response = await axios.post(`${API_URL}/volunteers`, volunteer);
  return response.data;
};

export const updateVolunteer = async (id, volunteer) => {
  const response = await axios.put(`${API_URL}/volunteers/${id}`, volunteer);
  return response.data;
};

export const deleteVolunteer = async (id) => {
  const response = await axios.delete(`${API_URL}/volunteers/${id}`);
  return response.data;
};

export const importVolunteers = async (volunteers) => {
  const response = await axios.post(`${API_URL}/volunteers/import`, { volunteers });
  return response.data;
};

export const undoVolunteerImport = async (volunteerIds) => {
  const response = await axios.post(`${API_URL}/volunteers/import/undo`, { volunteerIds });
  return response.data;
};

export const getUser = async () => {
  const response = await axios.get(`${API_URL}/auth/me`);
  return response.data;
};

export const getNotifications = async (page = 1, limit = 20) => {
  const response = await axios.get(`${API_URL}/notifications`, { params: { page, limit } });
  return response.data;
};

export const markNotificationRead = async (id) => {
  const response = await axios.put(`${API_URL}/notifications/${id}/read`);
  return response.data;
};

export const markAllNotificationsRead = async () => {
  const response = await axios.put(`${API_URL}/notifications/read-all`);
  return response.data;
};

export const getVolunteerMapStats = async () => (
  await axios.get(`${API_URL}/volunteers/map`)
).data;

export const syncVolunteerMapStats = async () => (
  await axios.post(`${API_URL}/volunteers/map/sync`)
).data;

export const setupMfa = async () => (await axios.post(`${API_URL}/auth/mfa/setup`, null, { headers: csrfHeader() })).data;
export const enableMfa = async (code) => (await axios.post(`${API_URL}/auth/mfa/enable`, { code }, { headers: csrfHeader() })).data;
export const disableMfa = async (password) => (await axios.post(`${API_URL}/auth/mfa/disable`, { password }, { headers: csrfHeader() })).data;

export const createApplication = async (payload) => {
  const response = await axios.post(`${API_URL}/applications`, payload);
  return response.data;
};

export const getApplication = async (id) => {
  const response = await axios.get(`${API_URL}/applications/${id}`);
  return response.data;
};

export const updateApplicationStatus = async (id, status) => {
  const response = await axios.put(`${API_URL}/applications/${id}/status`, { status });
  return response.data;
};

export const getVolunteerProfile = async (id) => {
  const response = await axios.get(`${API_URL}/volunteers/${id}/profile`);
  return response.data;
};

export const updateVolunteerProfile = async (id, profile) => {
  const response = await axios.put(`${API_URL}/volunteers/${id}/profile`, profile);
  return response.data;
};

export const addVolunteerEducation = async (id, education) => {
  const response = await axios.post(`${API_URL}/volunteers/${id}/educations`, education);
  return response.data;
};

export const deleteVolunteerEducation = async (id, educationId) => {
  const response = await axios.delete(`${API_URL}/volunteers/${id}/educations/${educationId}`);
  return response.data;
};

export const getForms = async (status = '') => {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return (await axios.get(`${API_URL}/forms${query}`)).data;
};
export const getFormAnalytics = async () => (await axios.get(`${API_URL}/forms/analytics`)).data;
export const createForm = async (schema) => (await axios.post(`${API_URL}/forms`, { schema })).data;
export const getForm = async (id) => (await axios.get(`${API_URL}/forms/${id}`)).data;
export const saveFormDraft = async (id, schema, expectedRevision) => (await axios.put(`${API_URL}/forms/${id}`, { schema, expectedRevision })).data;
export const publishForm = async (id, expectedRevision) => (await axios.post(`${API_URL}/forms/${id}/publish`, { expectedRevision })).data;
export const deleteForm = async (id) => (await axios.delete(`${API_URL}/forms/${id}`)).data;
export const getPublishedForm = async (id) => (await axios.get(`${API_URL}/forms/published/${id}`)).data;
export const submitForm = async (id, payload) => (await axios.post(
  `${API_URL}/forms/${id}/submissions`,
  payload instanceof FormData ? payload : { answers: payload },
)).data;
export const getFormSubmissions = async (id, page = 1, limit = 20) => (await axios.get(`${API_URL}/forms/${id}/submissions`, { params: { page, limit } })).data;
export const downloadSubmissionFile = async (formId, submissionId, file) => {
  const response = await axios.get(`${API_URL}/forms/${formId}/submissions/${submissionId}/files/${file.id}`, { responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.originalName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export const getEventDetail = async (id) => {
  const path = id ? `/events/${id}` : '/events/latest';
  return (await axios.get(`${API_URL}${path}`)).data.data;
};

export const saveEventNotes = async (id, notes) => (
  await axios.put(`${API_URL}/events/${id}/notes`, { notes })
).data;

export const setEventTaskCompleted = async (eventId, taskId, completed) => (
  await axios.patch(`${API_URL}/events/${eventId}/tasks/${taskId}`, { completed })
).data.data;

export const getEventReport = async eventId => (
  await axios.get(`${API_URL}/events/${eventId}/report`)
).data;

export const saveEventReport = async (eventId, report) => (
  await axios.put(`${API_URL}/events/${eventId}/report`, report)
).data;

export const getAccountProfile = async () => (await axios.get(`${API_URL}/account/profile`)).data;
export const updateAccountProfile = async profile => (await axios.put(`${API_URL}/account/profile`, profile)).data;
export const changeAccountPassword = async ({ currentPassword, newPassword }) => (await axios.put(`${API_URL}/account/password`, { currentPassword, newPassword })).data;
export const getAccountUsers = async () => (await axios.get(`${API_URL}/account/users`)).data;
export const getAccountActivity = async () => (await axios.get(`${API_URL}/account/activity`)).data;

export const getVolunteerGroups = async () => (await axios.get(`${API_URL}/volunteer-groups`)).data.groups;
export const createVolunteerGroup = async (group) => (await axios.post(`${API_URL}/volunteer-groups`, group)).data;
export const deleteVolunteerGroup = async (id) => (await axios.delete(`${API_URL}/volunteer-groups/${id}`)).data;
export const getVolunteerGroupMembers = async (id) => (await axios.get(`${API_URL}/volunteer-groups/${id}/members`)).data.members;
export const addVolunteerGroupMembers = async (id, volunteerIds) => (await axios.post(`${API_URL}/volunteer-groups/${id}/members`, { volunteerIds })).data;
export const removeVolunteerGroupMember = async (id, volunteerId) => (await axios.delete(`${API_URL}/volunteer-groups/${id}/members/${volunteerId}`)).data;

export const getEventManagementOptions = async () => (await axios.get(`${API_URL}/events/options`)).data.data;
export const getManagedEvents = async (params = {}) => (await axios.get(`${API_URL}/events`, { params })).data.data;
export const getEventOverview = async () => (await axios.get(`${API_URL}/events/overview`)).data.data;
export const createEventGroup = async group => (await axios.post(`${API_URL}/events/groups`, group)).data.data;
export const createFullManagedEvent = async event => (await axios.post(`${API_URL}/events`, event)).data.data;
export const updateManagedEvent = async (id, event) => (await axios.put(`${API_URL}/events/${id}`, event)).data.data;
export const setEventParticipantAttendance = async (eventId, participantId, attended) => (
  await axios.patch(`${API_URL}/events/${eventId}/participants/${participantId}/attendance`, { attended })
).data.data;
export const setEventParticipantHours = async (eventId, participantId, attendanceHours) => (
  await axios.patch(`${API_URL}/events/${eventId}/participants/${participantId}/hours`, { attendanceHours })
).data.data;
export const addEventParticipant = async (eventId, volunteerId) => (
  await axios.post(`${API_URL}/events/${eventId}/participants`, { volunteerId })
).data.data;
export const removeEventParticipant = async (eventId, participantId) => (
  await axios.delete(`${API_URL}/events/${eventId}/participants/${participantId}`)
).data;
export const setEventParticipantsAttendance = async (eventId, participantIds, attended) => (
  await axios.patch(`${API_URL}/events/${eventId}/participants/attendance`, { participantIds, attended })
).data.data;
export const createEventTask = async (eventId, title) => (
  await axios.post(`${API_URL}/events/${eventId}/tasks`, { title })
).data.data;
export const updateEventTask = async (eventId, taskId, patch) => (
  await axios.put(`${API_URL}/events/${eventId}/tasks/${taskId}`, patch)
).data.data;
export const deleteEventTask = async (eventId, taskId) => (
  await axios.delete(`${API_URL}/events/${eventId}/tasks/${taskId}`)
).data;
export const uploadEventPoster = async file => {
  const formData = new FormData();
  formData.append('poster', file);
  return (await axios.post(`${API_URL}/events/poster`, formData)).data.data;
};

// Bildirim ve İletişim sayfası: gönderim kaydını yöneticinin bildirimlerine ekler.
export const createNotification = async message => (await axios.post(`${API_URL}/notifications`, { message })).data;

// ---------------- Veri Girişi ----------------
export const getDataUploadsApi = async () => (await axios.get(`${API_URL}/data-entry/uploads`)).data.uploads;
export const getDataUploadDetail = async id => (await axios.get(`${API_URL}/data-entry/uploads/${id}`)).data;
export const uploadDataFile = async file => {
  const formData = new FormData();
  formData.append('file', file);
  return (await axios.post(`${API_URL}/data-entry/uploads`, formData)).data;
};
export const updateDataUploadApi = async (id, patch) => (await axios.patch(`${API_URL}/data-entry/uploads/${id}`, patch)).data;
export const deleteDataUploadApi = async id => (await axios.delete(`${API_URL}/data-entry/uploads/${id}`)).data;
export const getReportTasksApi = async () => (await axios.get(`${API_URL}/data-entry/report-tasks`)).data.tasks;
export const createReportTaskApi = async task => (await axios.post(`${API_URL}/data-entry/report-tasks`, task)).data;
export const updateReportTaskApi = async (id, patch) => (await axios.patch(`${API_URL}/data-entry/report-tasks/${id}`, patch)).data;
export const deleteReportTaskApi = async id => (await axios.delete(`${API_URL}/data-entry/report-tasks/${id}`)).data;
export const getDataEntryProvincesApi = async () => (await axios.get(`${API_URL}/data-entry/provinces`)).data.provinces;

// ---------------- Bildirim ve İletişim ----------------
export const getMessagesApi = async () => (await axios.get(`${API_URL}/messages`)).data.messages;
export const sendMessageApi = async payload => (await axios.post(`${API_URL}/messages`, payload)).data;
export const getMessageRecipients = async params => (await axios.get(`${API_URL}/messages/recipients`, { params })).data;
export const getMessageProviders = async () => (await axios.get(`${API_URL}/messages/providers`)).data;

// ---------------- Etkinlik ekleri ----------------
export const getEventExtrasApi = async (eventId, kind) => (await axios.get(`${API_URL}/event-extras/${eventId}/${kind}`)).data.items;
export const createEventExtraApi = async (eventId, kind, data) => (await axios.post(`${API_URL}/event-extras/${eventId}/${kind}`, data)).data;
export const deleteEventExtraApi = async (eventId, kind, id) => (await axios.delete(`${API_URL}/event-extras/${eventId}/${kind}/${id}`)).data;
export const uploadEventPhoto = async (eventId, file, fileName) => {
  const formData = new FormData();
  formData.append('photo', file, fileName);
  return (await axios.post(`${API_URL}/event-extras/${eventId}/photos`, formData)).data;
};
export const getEventPhotoBlob = async fileUrl => (await axios.get(`${API_URL}${fileUrl}`, { responseType: 'blob' })).data;
