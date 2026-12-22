import { AI_CHAT_ENV_ENABLED } from '../config';

export function isMobileModuleActive(school, moduleId) {
  if (moduleId === 'aiChat' && !AI_CHAT_ENV_ENABLED) return false;
  if (!school) return false;
  if (typeof school.activeModules?.[moduleId] === 'boolean') {
    return school.activeModules[moduleId];
  }
  const ent = school?.moduleEntitlements?.[moduleId];
  if (typeof ent?.licensed === 'boolean' && !ent.licensed) return false;
  return school?.modules?.[`${moduleId}Enabled`] !== false;
}
