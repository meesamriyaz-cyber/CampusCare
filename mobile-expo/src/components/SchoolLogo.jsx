import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

function relativeLuminance(hex) {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex || '')) return 0;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const norm = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * norm(r) + 0.7152 * norm(g) + 0.0722 * norm(b);
}

function renderPresetEmblem(logoUrl, iconSize, fg) {
  switch (logoUrl) {
    case 'preset:crest':
      return (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 2.5L4.5 5.5V11.5C4.5 16.4 7.7 20.6 12 22C16.3 20.6 19.5 16.4 19.5 11.5V5.5L12 2.5Z"
            stroke={fg}
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
          <Path
            d="M12 7V16.5M8.5 11.5H15.5"
            stroke={fg}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'preset:lotus':
      return (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
          <Path d="M12 4C10 7.5 9.5 10.5 12 14C14.5 10.5 14 7.5 12 4Z" fill={fg} />
          <Path
            d="M6.2 7.5C5.2 11 6.8 14 10.5 15.2C9.2 12.2 8.2 9.8 6.2 7.5Z"
            fill={fg}
            fillOpacity={0.85}
          />
          <Path
            d="M17.8 7.5C15.8 9.8 14.8 12.2 13.5 15.2C17.2 14 18.8 11 17.8 7.5Z"
            fill={fg}
            fillOpacity={0.85}
          />
          <Path
            d="M4.5 17.5C8 19 16 19 19.5 17.5"
            stroke={fg}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'preset:book':
      return (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3.5 6.5C3.5 5.4 4.4 4.5 5.5 4.5H11.5V19C9.6 18 7.4 17.8 4.8 18.5C4.1 18.7 3.5 18.1 3.5 17.4V6.5Z"
            stroke={fg}
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
          <Path
            d="M20.5 6.5C20.5 5.4 19.6 4.5 18.5 4.5H12.5V19C14.4 18 16.6 17.8 19.2 18.5C19.9 18.7 20.5 18.1 20.5 17.4V6.5Z"
            stroke={fg}
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'preset:compass':
      return (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={12} r={8.5} stroke={fg} strokeWidth={1.8} />
          <Path
            d="M15.5 8.5L13.3 13.3L8.5 15.5L10.7 10.7L15.5 8.5Z"
            fill={fg}
          />
        </Svg>
      );
    case 'preset:chinar':
    default:
      return (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 2.5L13.9 7.8L18.8 5.6L16.4 10.6L21.5 11.8L16.7 14.5L18.3 18.6L13.4 16.9L12 21.5L10.6 16.9L5.7 18.6L7.3 14.5L2.5 11.8L7.6 10.6L5.2 5.6L10.1 7.8L12 2.5Z"
            fill={fg}
          />
          <Path
            d="M12 15.5V21.5"
            stroke={fg}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        </Svg>
      );
  }
}

export function SchoolLogo({
  logoUrl = 'preset:chinar',
  primaryColor = '#143C33',
  logoShape = 'rounded',
  logoFit = 'contain',
  size = 40,
  borderColor = '#D5D1C7',
  style,
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const safePrimary = /^#[0-9A-Fa-f]{6}$/.test(primaryColor || '') ? primaryColor : '#143C33';
  const fg = relativeLuminance(safePrimary) > 0.42 ? '#0F172A' : '#FFFFFF';
  const isCustomImage =
    !imgFailed &&
    typeof logoUrl === 'string' &&
    /^(https:\/\/|data:image\/(png|jpeg|jpg|webp);base64,)/i.test(logoUrl);

  const radius = logoShape === 'circle' ? size / 2 : Math.max(8, Math.round(size * 0.24));
  const iconSize = Math.round(size * 0.56);

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: isCustomImage ? '#FFFFFF' : safePrimary,
          borderWidth: isCustomImage ? 1 : 0,
          borderColor,
          padding: isCustomImage && logoFit !== 'cover' ? 3 : 0,
        },
        style,
      ]}
    >
      {isCustomImage ? (
        <Image
          source={{ uri: logoUrl }}
          style={{ width: '100%', height: '100%', borderRadius: logoFit === 'cover' ? radius : 4 }}
          resizeMode={logoFit === 'cover' ? 'cover' : 'contain'}
          onError={() => setImgFailed(true)}
        />
      ) : (
        renderPresetEmblem(logoUrl, iconSize, fg)
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
