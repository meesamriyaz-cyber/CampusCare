const SURFACE_TONES = {
  parchment: {
    bg: '#FAF8F5',
    low: '#F4F1EA',
    mid: '#EDE9E0',
    border: '#D5D1C7',
    tabActiveBg: '#E2DFD6',
  },
  crisp: {
    bg: '#F8FAFC',
    low: '#F1F5F9',
    mid: '#E2E8F0',
    border: '#CBD5E1',
    tabActiveBg: '#E2E8F0',
  },
  ivory: {
    bg: '#FCFBF8',
    low: '#F5F2EB',
    mid: '#EDE8DD',
    border: '#D8D2C3',
    tabActiveBg: '#E2DDD0',
  },
};

export const LIGHT_COLORS = {
  primary: '#143C33',
  primaryContainer: '#1F5448',
  onPrimary: '#FFFFFF',
  onPrimaryContainer: '#B9E4D8',
  secondary: '#B44318',
  secondaryBg: '#FEF3C7',
  secondaryText: '#78350F',
  success: '#0F766E',
  successBg: '#CCFBF1',
  successText: '#134E4A',
  warning: '#B45309',
  warningBg: '#FEF3C7',
  warningText: '#78350F',
  error: '#B91C1C',
  errorBg: '#FEE2E2',
  errorText: '#7F1D1D',
  background: '#FAF8F5',
  card: '#FFFFFF',
  cardLow: '#F4F1EA',
  cardMed: '#EDE9E0',
  border: '#D5D1C7',
  text: '#1A1C1A',
  textMuted: '#4B4E4A',
  tabBar: '#FFFFFF',
  tabActiveBg: '#E2DFD6',
};

export const DARK_COLORS = {
  primary: '#1F5448',
  primaryContainer: '#286A5B',
  onPrimary: '#FFFFFF',
  onPrimaryContainer: '#CBEFE5',
  secondary: '#FBBF24',
  secondaryBg: '#78350F',
  secondaryText: '#FEF3C7',
  success: '#2DD4BF',
  successBg: '#134E4A',
  successText: '#CCFBF1',
  warning: '#FBBF24',
  warningBg: '#78350F',
  warningText: '#FEF3C7',
  error: '#FCA5A5',
  errorBg: '#7F1D1D',
  errorText: '#FEE2E2',
  background: '#111513',
  card: '#1C2320',
  cardLow: '#171D1A',
  cardMed: '#242D29',
  border: '#2E3834',
  text: '#ECEAE4',
  textMuted: '#C2C7C1',
  tabBar: '#171D1A',
  tabActiveBg: '#2E3834',
};

function isValidHex(hex) {
  return /^#[0-9A-Fa-f]{6}$/.test(String(hex || ''));
}

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return { r: 20, g: 60, b: 51 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();
}

function mixHex(hexA, hexB, ratioB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  return rgbToHex({
    r: a.r * (1 - t) + b.r * t,
    g: a.g * (1 - t) + b.g * t,
    b: a.b * (1 - t) + b.b * t,
  });
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getColors(darkMode, branding = null) {
  const base = darkMode ? DARK_COLORS : LIGHT_COLORS;
  if (!branding || (!branding.primaryColor && !branding.accentColor && !branding.surfaceTone)) {
    return base;
  }

  const primary = isValidHex(branding.primaryColor) ? branding.primaryColor : '#143C33';
  const secondary = isValidHex(branding.accentColor) ? branding.accentColor : '#B44318';

  if (darkMode) {
    const darkPrimary = mixHex(primary, '#000000', 0.12);
    const darkPrimaryContainer = mixHex(primary, '#FFFFFF', 0.18);
    const darkOnPrimaryContainer = mixHex(primary, '#FFFFFF', 0.86);
    const darkSecondary = mixHex(secondary, '#FFFFFF', 0.45);
    return {
      ...base,
      primary: darkPrimary,
      primaryContainer: darkPrimaryContainer,
      onPrimary: relativeLuminance(darkPrimary) > 0.45 ? '#0F172A' : '#FFFFFF',
      onPrimaryContainer: darkOnPrimaryContainer,
      secondary: darkSecondary,
    };
  }

  const tone = SURFACE_TONES[branding.surfaceTone] || SURFACE_TONES.parchment;
  const onPrimary = relativeLuminance(primary) > 0.42 ? '#0F172A' : '#FFFFFF';
  const primaryContainer = mixHex(primary, '#FFFFFF', 0.14);
  const onPrimaryContainer = mixHex(primary, '#FFFFFF', 0.82);

  return {
    ...base,
    primary,
    primaryContainer,
    onPrimary,
    onPrimaryContainer,
    secondary,
    background: tone.bg,
    cardLow: tone.low,
    cardMed: tone.mid,
    border: tone.border,
    tabActiveBg: tone.tabActiveBg,
  };
}
