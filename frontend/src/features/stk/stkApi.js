import axios from 'axios';
import { apiClient } from '../../services/client';
import { getAccessToken } from '../auth/services/authApi';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';

// API sayfa başına en fazla 100 kayıt döndürür; listeler sayfa sayfa toplanır.
const PAGE_SIZE = 100;
const MAX_PAGES = 50;

async function collectPages(fetchPage) {
  const all = [];
  let page = 1;
  let totalPages = 1;
  do {
    const { items, totalPages: pages } = await fetchPage(page);
    all.push(...items);
    totalPages = pages || 1;
    page += 1;
  } while (page <= totalPages && page <= MAX_PAGES);
  return all;
}

export function getAllVolunteers() {
  return collectPages(async page => {
    const { data } = await apiClient.get('/volunteers', { params: { page, limit: PAGE_SIZE } });
    return { items: data?.data?.volunteers || [], totalPages: data?.data?.pagination?.totalPages };
  });
}

export function getAllApplications() {
  return collectPages(async page => {
    const { data } = await apiClient.get('/applications', { params: { page, limit: PAGE_SIZE } });
    return { items: data?.data?.applications || [], totalPages: data?.data?.pagination?.totalPages };
  });
}

export function getAllEvents() {
  return collectPages(async page => {
    const { data } = await apiClient.get('/events', { params: { page, limit: PAGE_SIZE } });
    const total = data?.data?.pagination?.total || 0;
    return { items: data?.data?.items || [], totalPages: Math.ceil(total / PAGE_SIZE) };
  });
}

function readCookie(name) {
  const prefix = `${name}=`;
  const value = document.cookie.split(';').map(item => item.trim()).find(item => item.startsWith(prefix));
  return value ? decodeURIComponent(value.slice(prefix.length)) : null;
}

// Kullanıcının tüm cihazlardaki oturumlarını sonlandırır (backend: POST /auth/logout-all).
export async function logoutAllDevices() {
  const csrfToken = readCookie('csrf_token');
  const token = getAccessToken();
  await axios.post(`${API_BASE_URL}/auth/logout-all`, null, {
    withCredentials: true,
    timeout: 10000,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
    },
  });
}
