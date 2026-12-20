# AI Support Chat Module (Pluggable)

This module contains **all** `@google/genai` usage in the application so it can be toggled off or cleanly removed at any time without affecting CampusCare core features.

## Quick Toggle (No Code Changes)
- Backend: set `ENABLE_AI_CHAT=false` in environment variables.
- Frontend: set `VITE_ENABLE_AI_CHAT=false` in environment variables (note: the widget also auto-hides whenever `GET /api/chat/status` returns `{ enabled: false }`).

## Full Removal (Unplug)
1. Delete `server/modules/ai-chat/` and `src/modules/ai-chat/`.
2. Remove the two lines marked `// [AI_CHAT_MODULE]` in `server.js` and `src/App.jsx`.
3. Optionally remove `@google/genai` from `package.json` and remove `GEMINI_API_KEY` from your deployment environment.

## Re-Plug Later
Restore the two module folders and the two marked lines in `server.js` and `src/App.jsx`, set `GEMINI_API_KEY`, and ensure `ENABLE_AI_CHAT` is not `'false'`.
