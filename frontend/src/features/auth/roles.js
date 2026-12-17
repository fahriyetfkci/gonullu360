// Sunucudaki STAFF_ROLES ile aynı olmalıdır (backend/src/middleware/authorize.ts).
export const STAFF_ROLES = ['ADMIN', 'PRESIDENT', 'COORDINATOR'];

// Gruplanmış operasyon menüsünü kullanan roller: STK Genel Başkanı ve Gönüllü Koordinatörü.
export const WORKSPACE_ROLES = ['PRESIDENT', 'COORDINATOR'];

export const isStaff = role => STAFF_ROLES.includes(role);
export const usesWorkspace = role => WORKSPACE_ROLES.includes(role);
