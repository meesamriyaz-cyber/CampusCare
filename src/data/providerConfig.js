import cuttingEdgeLogo from '../assets/cutting-edge-logo.png';

export const PROVIDER_NAME = 'Cutting Edge Enterprise';
export const PROVIDER_PLATFORM_NAME = 'CampusCare Cloud';
export const PROVIDER_EMAIL = 'r-ahmed@cuttingedge-enterprises.in';
export const PROVIDER_FRONTEND_URL = 'https://schools.cuttingedge-enterprises.in';
export const PROVIDER_FRONTEND_HOST = 'schools.cuttingedge-enterprises.in';
export const PROVIDER_LOGO_URL = cuttingEdgeLogo;

export function buildSchoolPortalUrl(schoolId) {
  const cleanBase = PROVIDER_FRONTEND_URL.replace(/\/+$/, '');
  const cleanId = String(schoolId || '').trim().replace(/^\/+|\/+$/g, '');
  return cleanId ? `${cleanBase}/${cleanId}` : cleanBase;
}
