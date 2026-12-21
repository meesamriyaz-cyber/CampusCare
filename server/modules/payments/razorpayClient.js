import crypto from 'crypto';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export function getRazorpayConfig() {
  const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const configured = Boolean(keyId && keySecret);
  const mode = keyId.startsWith('rzp_live_') ? 'live' : 'test';
  return {
    keyId,
    keySecret,
    webhookSecret,
    configured,
    webhookConfigured: Boolean(webhookSecret),
    mode,
  };
}

function getAuthHeader(keyId, keySecret) {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

export function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a.trim().toLowerCase(), 'utf8');
  const bufB = Buffer.from(b.trim().toLowerCase(), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  const { keySecret } = getRazorpayConfig();
  if (!keySecret || !orderId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeEqualHex(expected, signature);
}

export function verifyWebhookSignature(rawBodyBuffer, signatureHeader) {
  const { webhookSecret } = getRazorpayConfig();
  if (!webhookSecret) return { ok: false, reason: 'webhook_not_configured' };
  if (!signatureHeader || !Buffer.isBuffer(rawBodyBuffer)) {
    return { ok: false, reason: 'invalid_signature' };
  }
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBodyBuffer)
    .digest('hex');
  return safeEqualHex(expected, signatureHeader)
    ? { ok: true }
    : { ok: false, reason: 'invalid_signature' };
}

async function razorpayRequest(path, { method = 'GET', body } = {}) {
  const { keyId, keySecret, configured } = getRazorpayConfig();
  if (!configured) {
    const err = new Error('Razorpay API keys are not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: getAuthHeader(keyId, keySecret),
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data?.error?.description || data?.error?.reason || `Razorpay API error (${res.status})`;
    const err = new Error(message);
    err.statusCode = res.status >= 400 && res.status < 500 ? 400 : 502;
    throw err;
  }
  return data;
}

export async function createRazorpayOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
  return razorpayRequest('/orders', {
    method: 'POST',
    body: {
      amount: Math.round(Number(amountPaise)),
      currency,
      receipt: String(receipt || '').slice(0, 40),
      notes,
    },
  });
}

export async function createRazorpayPaymentLink({
  amountPaise,
  currency = 'INR',
  description,
  referenceId,
  customer = {},
  notes = {},
  callbackUrl = '',
}) {
  const payload = {
    amount: Math.round(Number(amountPaise)),
    currency,
    description: String(description || 'School Fee Payment').slice(0, 200),
    reference_id: String(referenceId || '').slice(0, 40),
    accept_partial: false,
    notify: { sms: false, email: false },
    reminder_enable: false,
    notes,
  };
  if (customer.name || customer.email || customer.contact) {
    payload.customer = {
      name: String(customer.name || 'Student / Parent').slice(0, 80),
      ...(customer.email ? { email: String(customer.email).slice(0, 120) } : {}),
      ...(customer.contact ? { contact: String(customer.contact).slice(0, 20) } : {}),
    };
  }
  if (callbackUrl) {
    payload.callback_url = callbackUrl;
    payload.callback_method = 'get';
  }
  return razorpayRequest('/payment_links', { method: 'POST', body: payload });
}

export async function fetchRazorpayPaymentLink(paymentLinkId) {
  return razorpayRequest(`/payment_links/${encodeURIComponent(String(paymentLinkId))}`);
}
