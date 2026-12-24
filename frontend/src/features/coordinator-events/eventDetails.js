// Etkinliğin sunucuda henüz alanı olmayan bilgileri (tür, program akışı, katılım kapsamı,
// konuşmacılar, ek talepler). Önizleme modunda bu bilgiler yalnızca bu tarayıcıda saklanır.
// Backend'e "details" alanı eklendiğinde getEventDetails/saveEventDetails API çağrılarıyla değiştirilecek.

export const CATEGORIES = ["Konferans", "Panel", "Seminer", "Atölye", "Söyleşi", "Eğitim", "Gezi", "Sosyal Sorumluluk", "Diğer"];
export const VENUES = ["Aksaray Binası", "Süleymaniye"];
export const OTHER_VENUE = "Diğer";
export const SERVICES = [
  "Ses / Görüntü Sistemi",
  "Fotoğraf Çekimi",
  "Video Çekimi",
  "İkram (Çay, Kahve, Su)",
  "Ulaşım (Servis / Araç)",
  "Masa ve Sandalye",
  "Katılım Belgesi",
  "Teşekkür Belgesi / Plaket",
  "Baskı (Afiş, Broşür)",
  "Sosyal Medya Paylaşımı",
];
export const UNITS = ["Adet", "Paket", "Kutu", "Set", "Kg", "Litre", "Metre"];
export const SCOPES = { internal: "Kurum içi", external: "Kurum dışı" };

const STORAGE_KEY = "gonullu360.eventDetails.v1";

function readAll() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function getEventDetails(eventId) {
  return readAll()[eventId] || null;
}

/** Kaydı başarılı olursa true döner; tarayıcı depolamaya izin vermiyorsa false. */
export function saveEventDetails(eventId, details) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readAll(), [eventId]: details }));
    return true;
  } catch {
    return false;
  }
}

export function scopeLabel(scope) {
  return Object.entries(SCOPES).filter(([key]) => scope?.[key]).map(([, label]) => label).join(" ve ");
}
