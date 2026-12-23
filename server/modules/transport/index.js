import { createTransportRouter } from './transportRouter.js';

export function isTransportGloballyEnabled() {
  return String(process.env.ENABLE_TRANSPORT ?? 'true').trim().toLowerCase() !== 'false';
}

export function mountTransport(app) {
  if (!isTransportGloballyEnabled()) {
    app.get('/api/transport/status', (_req, res) => {
      res.json({ enabled: false });
    });
    app.use('/api/transport', (_req, res) => {
      res.status(404).json({ error: 'Fleet & Transport GPS module is disabled.' });
    });
    return false;
  }

  app.use('/api/transport', createTransportRouter());
  return true;
}
