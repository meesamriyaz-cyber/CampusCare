import { GoogleGenAI } from '@google/genai';
import express from 'express';
import { verifySessionToken } from '../../auth.js';
import { findSchoolUserById, getSchoolRecord } from '../../db.js';
import { isSchoolModuleActive } from '../moduleRegistry.js';

const MODEL_NAME = (process.env.GEMINI_MODEL || '').trim() || 'gemini-helium';
const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 1000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;

const SYSTEM_INSTRUCTION = `You are the CampusCare Help Assistant, a concise, friendly guide built into the CampusCare multi-campus school operations platform (localized for Kashmir Valley schools using INR ₹ and CBSE/JKBOSE curricula).

Your ONLY job is to help users navigate and use CampusCare features. Be clear, direct, and concise (2–5 short sentences or a brief numbered list). Do not invent features that do not exist, and never ask users for passwords, API keys, or sensitive personal data.

Core CampusCare features & where to find them:
- Overview / Workspace: Role-specific home dashboard for School Admin, Principal/Admin, Class Teacher/Faculty, Finance Desk, Parent, and Student.
- Morning Attendance Roll (Roll tab): Mark students Present, Late, or Absent by assigned class section, choose historical dates, click "Mark present" for remaining scholars, submit the morning roll, and export to CSV or Google Sheets.
- Gradebook & Report Cards (Gradebook / Marks tab): Enter Unit 4/Lab and Midterm scores, add remarks, publish Term II report cards per section (Class X-B / XI-A), export CSV, or print report cards.
- Master Timetable (Timetable / Schedule tab): View Mon–Fri periods with live substitution badges (Sub, Cover, Cancelled). School Admin and Principal can click "Edit schedule" to update periods/substitutions or reset to default; changes sync live to Teacher and Student dashboards.
- Students Directory & Profiles (Students tab): Enroll new students, edit profiles/section transfers, view attendance/care/advisor notes, export directory CSV, or withdraw a student (admin).
- Fees & Tuition Ledger (Fees tab): Create individual challans, generate "Bulk class challans" by class section with optional duplicate-fee-head skip, record payments (UPI/Cash/Bank Transfer/Cheque), send reminders, verify/reject parent UTR references, view/print receipts, and export CSV.
- Parent & Student Workflows: Submit/withdraw leave or early pickup requests (approved early pickup auto-creates a verified gate pass; approved sick/family leave auto-marks Excused attendance), sign excursion slips, pay lab/excursion fees, submit homework, and submit UTR payment references.
- Care Desk & Gate Passes (Care / Pickup / Gate tab): Log health/clinic notes, transport alerts, and pickup gate passes, update pass status, or delete entries with in-app confirmation.
- Messages (Messages tab): Real-time role-scoped school messaging with unread count badges.
- Alerts Bell (top header bell icon): Role-scoped activity feed showing pending actions relevant only to the signed-in user's role; click any alert to jump straight to that view.
- School & Term Setup (Settings / Setup tab): Configure school profile, term name, roll cutoff time, branding, and school user accounts.

If asked about live account records (specific grades, fees, or student data), politely explain that you only provide navigation help and point them to the matching tab in the app.`;

const VALID_ROLES = new Set([
  'saas_admin',
  'school_admin',
  'admin',
  'faculty',
  'finance',
  'parent',
  'student',
]);

const VALID_VIEWS = new Set([
  'signin',
  'overview',
  'students',
  'student-profile',
  'attendance-roll',
  'gradebook',
  'timetable',
  'fees',
  'accounting',
  'care',
  'messages',
  'settings',
]);

const ipBuckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const key = String(ip || 'unknown');
  const existing = ipBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    ipBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    if (ipBuckets.size > 500) {
      for (const [k, v] of ipBuckets.entries()) {
        if (now > v.resetAt) ipBuckets.delete(k);
      }
    }
    return true;
  }
  if (existing.count >= RATE_LIMIT_MAX) {
    return false;
  }
  existing.count += 1;
  return true;
}

function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function buildConversationInput(rawMessages, messageText) {
  const steps = [];
  if (Array.isArray(rawMessages)) {
    const recent = rawMessages.slice(-MAX_MESSAGES);
    for (const entry of recent) {
      if (!entry || typeof entry !== 'object') continue;
      const text = typeof entry.text === 'string' ? entry.text.trim().slice(0, MAX_MESSAGE_LENGTH) : '';
      if (!text) continue;
      if (entry.role === 'user') {
        steps.push({ type: 'user_input', content: [{ type: 'text', text }] });
      } else if (entry.role === 'model' || entry.role === 'assistant') {
        steps.push({ type: 'model_output', content: [{ type: 'text', text }] });
      }
    }
  }

  if (typeof messageText === 'string' && messageText.trim()) {
    const cleanText = messageText.trim().slice(0, MAX_MESSAGE_LENGTH);
    const last = steps[steps.length - 1];
    const lastText = last?.content?.[0]?.text || '';
    if (!(last?.type === 'user_input' && lastText === cleanText)) {
      steps.push({ type: 'user_input', content: [{ type: 'text', text: cleanText }] });
    }
  }

  return steps;
}

export function createAiChatRouter() {
  const router = express.Router();

  router.get('/status', (_req, res) => {
    res.json({ enabled: true });
  });

  router.post('/', async (req, res) => {
    if (!checkRateLimit(req.ip)) {
      return res.status(429).json({
        error: 'Too many chat requests. Please wait a minute and try again.',
      });
    }

    const authHeader = req.get('authorization') || '';
    const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const verified = tokenMatch ? verifySessionToken(tokenMatch[1]) : null;

    if (!verified) {
      return res.status(401).json({
        error: 'Please sign in to your school workspace to use the AI Help Assistant.',
      });
    }

    if (verified.role !== 'saas_admin') {
      const school = await getSchoolRecord(verified.schoolId);
      if (!school || (school.billing?.status || school.status) === 'Suspended') {
        return res.status(403).json({
          error: 'School workspace is suspended or unavailable.',
        });
      }
      const user = await findSchoolUserById(verified.schoolId, verified.userId);
      if (!user || user.status === 'Disabled') {
        return res.status(401).json({ error: 'User account is disabled or removed.' });
      }
      if (!isSchoolModuleActive(school, 'aiChat')) {
        return res.status(403).json({
          error: 'AI Help Assistant add-on is not enabled for this school.',
        });
      }
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Support chat is currently unavailable because GEMINI_API_KEY is not configured on the server.',
      });
    }

    const steps = buildConversationInput(req.body?.messages, req.body?.message);
    if (steps.length === 0 || steps[steps.length - 1].type !== 'user_input') {
      return res.status(400).json({ error: 'Please enter a message to send.' });
    }

    const roleHint = VALID_ROLES.has(verified.role) ? verified.role : '';
    const viewHint = VALID_VIEWS.has(req.body?.currentView) ? req.body.currentView : '';
    const contextSuffix =
      roleHint || viewHint
        ? `\n\nCurrent user UI context (navigation hint only): role=${roleHint || 'guest'}, view=${viewHint || 'unknown'}.`
        : '';

    const systemInstruction = `${SYSTEM_INSTRUCTION}${contextSuffix}`;

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: steps.length === 1 ? steps[0].content[0].text : steps,
        system_instruction: systemInstruction,
        store: false,
      });

      const reply = (interaction?.output_text || '').trim();
      if (!reply) {
        return res.status(502).json({
          error: 'The assistant returned an empty response. Please try rephrasing your question.',
        });
      }

      return res.json({ reply });
    } catch (err) {
      const status = Number(err?.status || err?.statusCode || 0);
      console.error('[AI Chat Module Error]', status || err?.message || err);

      if (status === 429) {
        return res.status(429).json({
          error: 'The chat service is temporarily busy. Please try again in a moment.',
        });
      }
      if (status === 404) {
        return res.status(502).json({
          error: `Configured chat model "${MODEL_NAME}" is unavailable. Please contact the administrator.`,
        });
      }
      if (status === 400 || status === 403) {
        return res.status(502).json({
          error: 'Unable to reach the assistant right now. Check that GEMINI_API_KEY is valid in server settings.',
        });
      }
      return res.status(502).json({
        error: 'Unable to generate a reply right now. Please try again.',
      });
    }
  });

  return router;
}
