# CampusCare Cloud Mobile (Expo Android Companion)

Pure JavaScript (`.js`/`.jsx`) Expo companion app for Android powered by **Cutting Edge Enterprise** (`schools.cuttingedge-enterprises.in`). It connects directly to the CampusCare Express backend.

## Design System
Material 3 Kashmir Heritage theme with light and dark modes:
- **Chinar Pine** (`#143C33`) primary
- **Warm Parchment** (`#FAF8F5`) surface
- **Terracotta Saffron** (`#B44318`) alert / badge accent
- **Teal** (`#0F766E`) present / paid confirmation

## Quick Start
```bash
cd mobile-expo
npm install
cp .env.example .env
```

The app automatically picks the backend URL when `EXPO_PUBLIC_API_URL` is not set:
- **Development (`NODE_ENV !== 'production'` / Expo Go):** `http://192.168.29.162:3000`
- **Production (`NODE_ENV === 'production'` / EAS APK or AAB):** `https://campuscare-o3ws.onrender.com`

To override manually (for example on the Android Emulator with `http://10.0.2.2:3000` or a different LAN IP), uncomment `EXPO_PUBLIC_API_URL` in `.env`.

Optional module toggles (automatically mirror backend `/api/*/status` and per-school SaaS Admin licensing):
- `EXPO_PUBLIC_ENABLE_AI_CHAT=true`
- `EXPO_PUBLIC_ENABLE_PAYMENTS=true`
- `EXPO_PUBLIC_ENABLE_TRANSPORT=true`

Start the app:
```bash
npx expo start --android
```

## Features by Role
- **Parent / Student:** Multi-child switcher, SVG attendance ring, excursion slip signing, lab fee payment, due challans with online Razorpay link (when enabled on server + school) and UTR submission, PDF receipt sharing, leave requests, timetable, Care & Gate log, live messaging, and assigned bus route GPS tracking (parents, when licensed).
- **Teacher / Admin:** Homeroom morning roll (`P / L / A` segmented buttons with sticky submit bar), CSV export via Android share sheet, pending leave approvals, bulk class challans (Admin), timetable with `Sub`/`Cover`/`Cancelled` badges, live messaging, and Fleet & Transport GPS management (when licensed).
- **Finance:** Collections hero KPIs, UTR verification, `Mark Paid`, bulk class challans, CSV export, PDF receipt sharing, Fleet GPS view (when licensed), and quick link to Accounts & GST web portal.

## Security & Platform Notes
- Auth tokens are stored in encrypted device storage via `expo-secure-store` (not `AsyncStorage`).
- WebSocket messaging & live bus telemetry authenticate via the first JSON frame `{ type: "auth", token }` instead of putting tokens in the URL query string.
- Fleet & Transport GPS uses a responsive `react-native-svg` route corridor visualizer with one-tap deep-link launch to Google Maps on Android (no extra native SDK rebuild required for Expo Go).
- CSV exports sanitize spreadsheet formulas and share natively via `expo-file-system` + `expo-sharing`.
- Fee receipts generate and share native PDFs via `expo-print` + `expo-sharing`.

## Support
Cutting Edge Enterprise · `r-ahmed@cuttingedge-enterprises.in` · `https://schools.cuttingedge-enterprises.in`

## Building an Android APK / AAB (EAS Build)
```bash
npx eas-cli build -p android
```
