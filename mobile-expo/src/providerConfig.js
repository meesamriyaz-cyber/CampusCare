export const PROVIDER_NAME = 'Cutting Edge Enterprise';
export const PROVIDER_PLATFORM_NAME = 'CampusCare Cloud';
export const PROVIDER_EMAIL = 'r-ahmed@cuttingedge-enterprises.in';
export const PROVIDER_FRONTEND_URL = 'https://schools.cuttingedge-enterprises.in';
export const PROVIDER_FRONTEND_HOST = 'schools.cuttingedge-enterprises.in';
export const DEFAULT_PRODUCTION_API_URL = 'https://campuscare-o3ws.onrender.com';
export const PROVIDER_LOGO = require('../assets/cutting-edge-logo.png');

export function buildSchoolPortalUrl(schoolId) {
  const cleanBase = PROVIDER_FRONTEND_URL.replace(/\/+$/, '');
  const cleanId = String(schoolId || '').trim().replace(/^\/+|\/+$/g, '');
  return cleanId ? `${cleanBase}/${cleanId}` : cleanBase;
}
