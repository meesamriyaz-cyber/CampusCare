import {
  createPaymentsRawWebhookRouter,
  createPaymentsRouter,
} from './paymentsRouter.js';
export { registerOnPaymentVerified } from './paymentBridge.js';

export function isPaymentsGloballyEnabled() {
  return String(process.env.ENABLE_PAYMENTS ?? 'true').trim().toLowerCase() !== 'false';
}

export function mountPaymentsRawWebhook(app) {
  if (!isPaymentsGloballyEnabled()) return false;
  const rawWebhookRouter = createPaymentsRawWebhookRouter();
  app.use('/api/payments/webhook', rawWebhookRouter);
  app.use('/api/webhooks/razorpay', rawWebhookRouter);
  return true;
}

export function mountPayments(app) {
  if (!isPaymentsGloballyEnabled()) {
    app.get('/api/payments/status', (_req, res) => {
      res.json({ enabled: false, schoolEnabled: false, configured: false });
    });
    app.use('/api/payments', (_req, res) => {
      res.status(404).json({ error: 'Online payments module is disabled.' });
    });
    return false;
  }

  app.use('/api/payments', createPaymentsRouter());
  return true;
}
