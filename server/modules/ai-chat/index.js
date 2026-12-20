import { createAiChatRouter } from './chatRouter.js';

export function isAiChatEnabled() {
  return String(process.env.ENABLE_AI_CHAT ?? 'true').trim().toLowerCase() !== 'false';
}

export function mountAiChat(app) {
  if (!isAiChatEnabled()) {
    app.get('/api/chat/status', (_req, res) => {
      res.json({ enabled: false });
    });
    app.post('/api/chat', (_req, res) => {
      res.status(404).json({ error: 'AI chat module is disabled.' });
    });
    return false;
  }

  app.use('/api/chat', createAiChatRouter());
  return true;
}
