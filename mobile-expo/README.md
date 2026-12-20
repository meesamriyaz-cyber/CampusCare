# CampusCare Mobile (Expo Android Companion)

Pure JavaScript (`.js`/`.jsx`) Expo companion app for Android built with Expo SDK 53 and Expo Router. It connects directly to the existing CampusCare Express backend without modifying the desktop web app.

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

Edit `.env` to point at your running CampusCare backend:
- **Android Emulator:** `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`
- **Physical Android phone (Expo Go on same Wi-Fi):** `EXPO_PUBLIC_API_URL=http://<YOUR_COMPUTER_LAN_IP>:3000`
- **Deployed Render backend:** `EXPO_PUBLIC_API_URL=https://your-service.onrender.com`

Optional help chat toggle:
- `EXPO_PUBLIC_ENABLE_AI_CHAT=true` (automatically hides the Help Chat tab if the backend disables `/api/chat`)

Start the app:
```bash
npx expo start --android
```

## Features by Role
- **Parent / Student:** Multi-child switcher, SVG attendance ring, excursion slip signing, lab fee payment, due challans with UTR submission, PDF receipt sharing, leave requests, timetable, Care & Gate log, and live messaging.
- **Teacher / Admin:** Homeroom morning roll (`P / L / A` segmented buttons with sticky submit bar), CSV export via Android share sheet, pending leave approvals, bulk class challans (Admin), timetable with `Sub`/`Cover`/`Cancelled` badges, and live messaging.
- **Finance:** Collections hero KPIs, UTR verification, `Mark Paid`, bulk class challans, CSV export, and PDF receipt sharing.

## Security & Platform Notes
- Auth tokens are stored in encrypted device storage via `expo-secure-store` (not `AsyncStorage`).
- WebSocket messaging authenticates via the first JSON frame `{ type: "auth", token }` instead of putting tokens in the URL query string.
- CSV exports sanitize spreadsheet formulas and share natively via `expo-file-system` + `expo-sharing`.
- Fee receipts generate and share native PDFs via `expo-print` + `expo-sharing`.
- Google Sheets OAuth is web-only right now; Android OAuth can be added later with `expo-auth-session`.

## Building an Android APK / AAB (EAS Build)
```bash
npx eas-cli build -p android
```
