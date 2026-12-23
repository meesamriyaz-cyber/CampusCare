import React, { useEffect, useState } from 'react';
import { getContrastTextColor } from '../data/campusData';

function renderPresetSvg(logoUrl, className) {
  switch (logoUrl) {
    case 'preset:crest':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 2.5L4.5 5.5V11.5C4.5 16.4 7.7 20.6 12 22C16.3 20.6 19.5 16.4 19.5 11.5V5.5L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M12 7V16.5M8.5 11.5H15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'preset:lotus':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 4C10 7.5 9.5 10.5 12 14C14.5 10.5 14 7.5 12 4Z"
            fill="currentColor"
          />
          <path
            d="M6.2 7.5C5.2 11 6.8 14 10.5 15.2C9.2 12.2 8.2 9.8 6.2 7.5Z"
            fill="currentColor"
            opacity="0.85"
          />
          <path
            d="M17.8 7.5C15.8 9.8 14.8 12.2 13.5 15.2C17.2 14 18.8 11 17.8 7.5Z"
            fill="currentColor"
            opacity="0.85"
          />
          <path d="M4.5 17.5C8 19 16 19 19.5 17.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'preset:book':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M3.5 6.5C3.5 5.4 4.4 4.5 5.5 4.5H11.5V19C9.6 18 7.4 17.8 4.8 18.5C4.1 18.7 3.5 18.1 3.5 17.4V6.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M20.5 6.5C20.5 5.4 19.6 4.5 18.5 4.5H12.5V19C14.4 18 16.6 17.8 19.2 18.5C19.9 18.7 20.5 18.1 20.5 17.4V6.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'preset:compass':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M15.5 8.5L13.3 13.3L8.5 15.5L10.7 10.7L15.5 8.5Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'preset:chinar':
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 2.5L13.9 7.8L18.8 5.6L16.4 10.6L21.5 11.8L16.7 14.5L18.3 18.6L13.4 16.9L12 21.5L10.6 16.9L5.7 18.6L7.3 14.5L2.5 11.8L7.6 10.6L5.2 5.6L10.1 7.8L12 2.5Z"
            fill="currentColor"
          />
          <path d="M12 15.5V21.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

export function SchoolLogo({
  logoUrl = 'preset:chinar',
  primaryColor,
  logoShape = 'rounded',
  logoFit = 'contain',
  schoolName = 'School',
  size = 'md',
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const shapeClass =
    logoShape === 'circle'
      ? 'rounded-full'
      : size === 'sm' || size === 'md'
        ? 'rounded-md'
        : 'rounded-xl';

  const dims =
    size === 'sm'
      ? `w-8 h-8 ${shapeClass}`
      : size === 'xl'
        ? `w-16 h-16 ${shapeClass}`
        : size === 'lg'
          ? `w-12 h-12 ${shapeClass}`
          : `w-9 h-9 ${shapeClass}`;

  const svgSize =
    size === 'sm' ? 'w-4 h-4' : size === 'xl' ? 'w-8 h-8' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  const isCustomImage =
    !imgFailed &&
    typeof logoUrl === 'string' &&
    /^(https:\/\/|data:image\/(png|jpeg|jpg|webp);base64,)/i.test(logoUrl);

  const customBg =
    primaryColor && /^#[0-9A-Fa-f]{6}$/.test(primaryColor)
      ? { backgroundColor: primaryColor, color: getContrastTextColor(primaryColor) }
      : undefined;

  const fitClass = logoFit === 'cover' ? 'object-cover' : 'object-contain p-0.5';

  return (
    <div
      style={isCustomImage ? undefined : customBg}
      className={`${dims} ${
        isCustomImage
          ? 'bg-white border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden'
          : customBg
            ? ''
            : 'bg-light-primary dark:bg-dark-primary-container text-light-on-primary'
      } flex items-center justify-center shrink-0`}
    >
      {isCustomImage ? (
        <img
          src={logoUrl}
          alt={`${schoolName} logo`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full ${fitClass}`}
        />
      ) : (
        renderPresetSvg(logoUrl, svgSize)
      )}
    </div>
  );
}
