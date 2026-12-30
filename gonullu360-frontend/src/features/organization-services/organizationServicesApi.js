import axios from 'axios';

// STK yöneticisinin abonelik ve Gönüllü360 destek uç noktaları. Kurum her zaman oturumdan alınır.
const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export const getBilling = async () => (await axios.get(`${API_URL}/billing`)).data;
export const requestPlanChange = async planId => (await axios.post(`${API_URL}/billing/change-requests`, { planId })).data.ticket;
export const getSupportTickets = async () => (await axios.get(`${API_URL}/support/tickets`)).data.tickets;
export const createSupportTicket = async payload => (await axios.post(`${API_URL}/support/tickets`, payload)).data.ticket;

export const apiError = (error, fallback = 'İşlem tamamlanamadı.') => error?.response?.data?.error || fallback;
export const money = value => `${new Intl.NumberFormat('tr-TR').format(value || 0)} ₺`;
export const date = value => (value ? new Date(value).toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—');
