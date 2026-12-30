// Veri girişi, rapor görevleri, gönderilen mesajlar ve etkinlik ekleri için
// sunucu (API) ile senkron çalışan basit bir önbellek.
// Okuma fonksiyonları anında önbellekteki değeri döndürür ve arka planda sunucudan
// tazeler; veri gelince STORE_CHANGE_EVENT yayınlanır. Yazma fonksiyonları
// sunucuya kaydeder, ardından önbelleği günceller. Hata durumunda istisna fırlatır.
import {
  createEventExtraApi,
  createReportTaskApi,
  deleteDataUploadApi,
  deleteEventExtraApi,
  deleteReportTaskApi,
  getDataUploadDetail,
  getDataUploadsApi,
  getEventExtrasApi,
  getEventPhotoBlob,
  getMessagesApi,
  getReportTasksApi,
  sendMessageApi,
  updateDataUploadApi,
  updateReportTaskApi,
  uploadDataFile,
  uploadEventPhoto,
} from "./api";

export const STORE_CHANGE_EVENT = "gonullu360:store-change";
const REFRESH_INTERVAL_MS = 15000;

const cache = new Map();
const lastFetch = new Map();
const inFlight = new Map();

const emit = (key) => window.dispatchEvent(new CustomEvent(STORE_CHANGE_EVENT, { detail: { key } }));

export function errorMessage(error, fallback = "İşlem tamamlanamadı.") {
  if (error?.response?.status === 401 || error?.response?.status === 403) return "Bu işlem için yönetici yetkisi gerekiyor.";
  return error?.response?.data?.error || error?.message || fallback;
}

function refresh(key, loader, force = false) {
  if (inFlight.has(key)) return inFlight.get(key);
  if (!force && Date.now() - (lastFetch.get(key) || 0) < REFRESH_INTERVAL_MS) return Promise.resolve(cache.get(key));
  lastFetch.set(key, Date.now());
  const promise = loader()
    .then((items) => { cache.set(key, items || []); emit(key); return items; })
    .catch(() => cache.get(key))
    .finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}

function read(key, loader) {
  refresh(key, loader);
  return cache.get(key) || [];
}

function setCache(key, updater) {
  cache.set(key, updater(cache.get(key) || []));
  emit(key);
}

/* ---------------- Veri girişi: yüklemeler ---------------- */
// status: "pending" (onay bekliyor) | "approved" (onaylandı) | "rejected"
const UPLOADS = "data-uploads";
export const getDataUploads = () => read(UPLOADS, getDataUploadsApi);
export const loadDataUploads = () => refresh(UPLOADS, getDataUploadsApi);
export const getDataUploadWithRows = (id) => getDataUploadDetail(id);
export async function addDataUpload(file) {
  const upload = await uploadDataFile(file);
  setCache(UPLOADS, (items) => [upload, ...items]);
  return upload;
}
export async function updateDataUpload(id, patch) {
  await updateDataUploadApi(id, patch);
  setCache(UPLOADS, (items) => items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
}
export async function removeDataUpload(id) {
  await deleteDataUploadApi(id);
  setCache(UPLOADS, (items) => items.filter((item) => item.id !== id));
}

/* ---------------- Veri girişi: rapor görevleri ---------------- */
// status: "todo" (girilecek) | "pending" (onay bekliyor) | "approved" (onaylandı)
const TASKS = "report-tasks";
export const getReportTasks = () => read(TASKS, getReportTasksApi);
export const loadReportTasks = () => refresh(TASKS, getReportTasksApi);
export async function addReportTask(task) {
  const created = await createReportTaskApi(task);
  setCache(TASKS, (items) => [...items, created]);
  return created;
}
export async function updateReportTask(id, patch) {
  const updated = await updateReportTaskApi(id, patch);
  setCache(TASKS, (items) => items.map((item) => (item.id === id ? updated : item)));
  return updated;
}
export async function removeReportTask(id) {
  await deleteReportTaskApi(id);
  setCache(TASKS, (items) => items.filter((item) => item.id !== id));
}

export const isReportOverdue = (task) => {
  if (task.status !== "todo" || !task.dueDate) return false;
  const due = new Date(`${task.dueDate}T23:59:59`);
  return due.getTime() < Date.now();
};

/* ---------------- Bildirim ve iletişim: gönderimler ---------------- */
const MESSAGES = "sent-messages";
export const getSentMessages = () => read(MESSAGES, getMessagesApi);
export const refreshSentMessages = () => refresh(MESSAGES, getMessagesApi, true);
export async function sendMessage(payload) {
  const message = await sendMessageApi(payload);
  setCache(MESSAGES, (items) => [message, ...items]);
  // Gönderim arka planda tamamlandığı için durum kısa süre sonra yeniden alınır.
  window.setTimeout(refreshSentMessages, 4000);
  return message;
}

/* ---------------- Etkinlik ekleri ---------------- */
// kind: "photos" | "staff" | "expenses" | "forms"
const extrasKey = (eventId, kind) => `event-${eventId}-${kind}`;
export const getEventExtras = (eventId, kind) => read(extrasKey(eventId, kind), () => getEventExtrasApi(eventId, kind));
export async function addEventExtra(eventId, kind, value) {
  const created = await createEventExtraApi(eventId, kind, value);
  setCache(extrasKey(eventId, kind), (items) => [...items, created]);
  return created;
}
export async function addEventPhotoFile(eventId, blob, fileName) {
  const created = await uploadEventPhoto(eventId, blob, fileName);
  setCache(extrasKey(eventId, "photos"), (items) => [...items, created]);
  return created;
}
export async function removeEventExtra(eventId, kind, id) {
  await deleteEventExtraApi(eventId, kind, id);
  setCache(extrasKey(eventId, kind), (items) => items.filter((item) => item.id !== id));
  if (photoUrlCache.has(id)) { URL.revokeObjectURL(photoUrlCache.get(id)); photoUrlCache.delete(id); }
}

// Fotoğraflar yetkili istekle alınır ve tarayıcıda geçici adrese dönüştürülür.
const photoUrlCache = new Map();
export async function getEventPhotoUrl(photo) {
  if (photoUrlCache.has(photo.id)) return photoUrlCache.get(photo.id);
  const blob = await getEventPhotoBlob(photo.fileUrl);
  const url = URL.createObjectURL(blob);
  photoUrlCache.set(photo.id, url);
  return url;
}
