import 'dotenv/config';
import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { initDatabase } from './server/db.js';
import apiRouter from './server/routes/api.js';
import { attachMessagingWebSocket } from './server/wsHub.js';
import { mountAiChat } from './server/modules/ai-chat/index.js'; // [AI_CHAT_MODULE]
import { mountPayments, mountPaymentsRawWebhook } from './server/modules/payments/index.js'; // [PAYMENTS_MODULE]
import { mountAccounting } from './server/modules/accounting/index.js'; // [ACCOUNTING_MODULE]
import { mountTransport } from './server/modules/transport/index.js'; // [TRANSPORT_MODULE]

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  mountPaymentsRawWebhook(app); // [PAYMENTS_MODULE] must run before express.json()
  app.use(express.json({ limit: '1mb' }));

  const DEFAULT_ALLOWED_ORIGINS = ['https://schools.cuttingedge-enterprises.in'];
  const allowedOrigins = Array.from(
    new Set(
      [
        ...DEFAULT_ALLOWED_ORIGINS,
        ...(process.env.FRONTEND_URL || '')
          .split(',')
          .map((origin) => origin.trim().replace(/\/+$/, '').toLowerCase())
          .filter(Boolean),
      ].map((origin) => origin.toLowerCase())
    )
  );

  app.use((req, res, next) => {
    const rawOrigin = (req.headers.origin || '').trim().replace(/\/+$/, '');
    const normalizedOrigin = rawOrigin.toLowerCase();
    if (rawOrigin && allowedOrigins.includes(normalizedOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', rawOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, ngrok-skip-browser-warning, X-Razorpay-Signature, X-Razorpay-Event-Id'
      );
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  if (IS_PROD && !process.env.SESSION_SECRET) {
    console.warn(
      '[CampusCare] Warning: SESSION_SECRET is not set. Sessions will reset on server restart.'
    );
  }

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (IS_PROD) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'campuscare-api' });
  });
  mountAiChat(app); // [AI_CHAT_MODULE]
  mountPayments(app); // [PAYMENTS_MODULE]
  mountAccounting(app); // [ACCOUNTING_MODULE]
  mountTransport(app); // [TRANSPORT_MODULE]
  app.use('/api', apiRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use((err, _req, res, _next) => {
    if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400))) {
      if (!res.headersSent) {
        return res.status(400).json({ error: 'Malformed JSON request body.' });
      }
      return;
    }
    if (err && err.type === 'entity.too.large') {
      if (!res.headersSent) {
        return res.status(413).json({ error: 'Request payload is too large.' });
      }
      return;
    }
    console.error('[CampusCare Server Error]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  const httpServer = http.createServer(app);
  attachMessagingWebSocket(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[CampusCare] MERN JavaScript server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CampusCare server:', err);
  process.exit(1);
});
