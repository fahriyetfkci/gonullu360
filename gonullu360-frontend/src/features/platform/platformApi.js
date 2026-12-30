import axios from 'axios';
// api.js, axios'a oturum (token yenileme) ayarlarını ekler; aynı ayarlar burada da geçerlidir.
import '../../services/api';

// Süper admin (platform yöneticisi) paneli uç noktaları: /api/platform
const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
const BASE = `${API_URL}/platform`;

export const getPlatformAccess = async () => (await axios.get(`${BASE}/access`)).data;
export const getPlatformOverview = async () => (await axios.get(`${BASE}/overview`)).data;

export const getOrganizations = async (search = '') => (await axios.get(`${BASE}/organizations`, { params: { search } })).data.organizations;
export const createOrganization = async payload => (await axios.post(`${BASE}/organizations`, payload)).data;
export const updateOrganization = async (id, payload) => (await axios.patch(`${BASE}/organizations/${id}`, payload)).data.organization;
export const deleteOrganization = async id => (await axios.delete(`${BASE}/organizations/${id}`)).data;
export const addOrganizationUser = async (id, payload) => (await axios.post(`${BASE}/organizations/${id}/users`, payload)).data;

export const getAllUsers = async (params = {}) => (await axios.get(`${BASE}/users`, { params })).data;
export const updatePlatformUser = async (id, payload) => (await axios.patch(`${BASE}/users/${id}`, payload)).data;

export const getPlans = async () => (await axios.get(`${BASE}/plans`)).data.plans;
export const createPlan = async payload => (await axios.post(`${BASE}/plans`, payload)).data.plan;
export const updatePlan = async (id, payload) => (await axios.put(`${BASE}/plans/${id}`, payload)).data.plan;
export const deletePlan = async id => (await axios.delete(`${BASE}/plans/${id}`)).data;
export const getSubscriptions = async () => (await axios.get(`${BASE}/subscriptions`)).data.subscriptions;

export const getTickets = async (status = '') => (await axios.get(`${BASE}/tickets`, { params: status ? { status } : {} })).data;
export const replyToTicket = async (id, body) => (await axios.post(`${BASE}/tickets/${id}/replies`, { body })).data.ticket;
export const setTicketStatus = async (id, status) => (await axios.patch(`${BASE}/tickets/${id}`, { status })).data.ticket;

export const getPlatformNotifications = async () => (await axios.get(`${BASE}/notifications`)).data.notifications;

// Destek modu
export const getSupportAccounts = async organizationId => (await axios.get(`${BASE}/organizations/${organizationId}/support-accounts`)).data;
export const startSupportSession = async (organizationId, userId) => (await axios.post(`${BASE}/organizations/${organizationId}/support-session`, { userId })).data;
export const renewSupportSession = async () => (await axios.post(`${BASE}/support-session/renew`)).data;
// Panel hemen kapandığı için oturumun token'ı ayrıca verilir (bkz. api.js, supportToken).
export const endSupportSession = async supportToken => (await axios.post(`${BASE}/support-session/end`, null, { supportToken })).data;

// Hesap: parola ve bildirim tercihleri (/api/account)
export const changePassword = async payload => (await axios.post(`${API_URL}/account/password`, payload)).data;
export const getNotificationPreferences = async () => (await axios.get(`${API_URL}/account/notification-preferences`)).data.preferences;
export const saveNotificationPreferences = async changes => (await axios.put(`${API_URL}/account/notification-preferences`, changes)).data.preferences;

export const errorMessage = (error, fallback = 'İşlem tamamlanamadı.') => error?.response?.data?.error || error?.message || fallback;
