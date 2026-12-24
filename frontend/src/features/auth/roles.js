// Sunucudaki STAFF_ROLES ile aynı olmalıdır (backend/src/middleware/authorize.ts).
export const STAFF_ROLES = ['ADMIN', 'PRESIDENT', 'COORDINATOR'];

// Gruplanmış operasyon menüsünü kullanan roller: STK Genel Başkanı ve Gönüllü Koordinatörü.
export const WORKSPACE_ROLES = ['PRESIDENT', 'COORDINATOR'];

// Raporları görüntüleyip dışa aktarabilen roller; sunucuda /api/coordination/report bu rollere açıktır
// ve Kullanıcılar ve Yetkiler sayfasındaki "Rapor görüntüleme ve dışa aktarma" satırıyla aynıdır.
export const REPORT_ROLES = STAFF_ROLES;

export const isStaff = role => STAFF_ROLES.includes(role);
export const canViewReports = role => REPORT_ROLES.includes(role);
export const usesWorkspace = role => WORKSPACE_ROLES.includes(role);

// Gönüllü Koordinatörü kendi panelini STK paneli düzeninde (StkLayout) kullanır; Güvenlik ve Yedekleme bu panelde yoktur.
export const COORDINATOR_ROLE = 'COORDINATOR';
export const isCoordinator = role => role === COORDINATOR_ROLE;
