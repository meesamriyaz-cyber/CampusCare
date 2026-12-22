import express from 'express';
import {
  requireAuth,
  requireRoles,
  requireSchoolTenant,
} from '../../auth.js';
import {
  findSchoolUserById,
  getInvoiceByIdInDb,
  getSchoolRecord,
  getWorkspaceSnapshot,
  markInvoicePaidInDb,
} from '../../db.js';
import {
  isSchoolModuleActive,
  isSchoolModuleLicensed,
} from '../moduleRegistry.js';
import { emitToSchool } from '../../wsHub.js';
import { emitPaymentVerified } from './paymentBridge.js';
import {
  createTransactionRecord,
  findTransactionByOrderId,
  findTransactionByPaymentLinkId,
  hasWebhookEvent,
  listTransactionsBySchool,
  markTransactionPaid,
  recordWebhookEvent,
} from './paymentStore.js';
import {
  createRazorpayOrder,
  createRazorpayPaymentLink,
  fetchRazorpayPaymentLink,
  getRazorpayConfig,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from './razorpayClient.js';

function cleanStr(val, max = 100) {
  return String(val ?? '').trim().slice(0, max);
}

function isSchoolPaymentsEnabled(school) {
  return isSchoolModuleActive(school, 'payments');
}

async function ensureActivePaymentsTenant(req, res, next) {
  try {
    const school = await getSchoolRecord(req.auth.schoolId);
    if (!school) return res.status(404).json({ error: 'School workspace not found.' });
    if ((school.billing?.status || school.status) === 'Suspended') {
      return res.status(403).json({
        error: 'School workspace is suspended. Contact CampusCare SaaS support.',
      });
    }
    const user = await findSchoolUserById(req.auth.schoolId, req.auth.userId);
    if (!user || user.status === 'Disabled') {
      return res.status(401).json({ error: 'User account is disabled or removed.' });
    }
    if (!isSchoolModuleLicensed(school, 'payments')) {
      return res.status(403).json({
        error: 'Online Payments add-on is not licensed for this school. Contact CampusCare SaaS.',
      });
    }
    if (!isSchoolPaymentsEnabled(school)) {
      return res.status(403).json({ error: 'Online payments are disabled for this school.' });
    }
    req.schoolRecord = school;
    next();
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Unable to verify school payment access.' });
  }
}

async function fulfillVerifiedPayment({ tx, paymentId, source }) {
  if (!tx) return null;
  const alreadyPaid = tx.status === 'paid';
  const existingInv = await getInvoiceByIdInDb(tx.schoolId, tx.invoiceId);
  const resolvedPaymentId = paymentId || tx.paymentId || tx.orderId || tx.paymentLinkId || '';

  if (existingInv && existingInv.status !== 'Paid') {
    await markInvoicePaidInDb(
      tx.schoolId,
      tx.invoiceId,
      'Razorpay',
      resolvedPaymentId,
      {
        id: 'razorpay',
        name: `Razorpay (${source || 'verified'})`,
        role: 'gateway',
      }
    );
  }

  const updatedTx = await markTransactionPaid(tx.id, {
    paymentId: resolvedPaymentId,
    verifiedSource: source,
  });

  if (!alreadyPaid) {
    await emitPaymentVerified({
      schoolId: tx.schoolId,
      invoiceId: tx.invoiceId,
      invoiceCode: tx.invoiceCode || existingInv?.invoiceCode || '',
      studentId: tx.studentId || existingInv?.studentId || '',
      studentName: tx.studentName || existingInv?.studentName || '',
      feeHead: tx.feeHead || existingInv?.feeHead || 'Tuition Fee',
      hsnSac: tx.hsnSac || existingInv?.hsnSac || '9992',
      gstRate: Number(tx.gstRate ?? existingInv?.gstRate ?? 0),
      taxExempt: tx.taxExempt !== false && existingInv?.taxExempt !== false,
      amountINR: Number(tx.amountINR || existingInv?.amount || 0),
      paymentId: resolvedPaymentId,
      orderId: tx.orderId || '',
      paymentLinkId: tx.paymentLinkId || '',
      paymentMode: 'Razorpay',
      approvedBy: 'Razorpay (Auto-Verified)',
      source,
    });
    emitToSchool(tx.schoolId, { type: 'workspace:updated', resource: 'invoices' });
  }

  return updatedTx;
}

async function checkInvoiceAccess(req, invoiceId) {
  const schoolId = req.auth.schoolId;
  const inv = await getInvoiceByIdInDb(schoolId, invoiceId);
  if (!inv) {
    return { error: 'Fee challan not found.', status: 404 };
  }
  if (req.auth.role === 'student') {
    return {
      error: 'Fee payments must be completed by your parent or guardian account.',
      status: 403,
    };
  }
  if (req.auth.role === 'parent') {
    const snap = await getWorkspaceSnapshot(schoolId, req.auth);
    const owns = (snap?.invoices || []).some((i) => i.id === inv.id);
    if (!owns) {
      return { error: 'You can only pay fee challans for your linked child.', status: 403 };
    }
  } else if (!['admin', 'finance', 'school_admin'].includes(req.auth.role)) {
    return { error: 'Insufficient role permissions to initiate fee payments.', status: 403 };
  }
  if (inv.status === 'Paid') {
    return { error: 'This fee challan is already verified and Paid.', status: 400 };
  }
  if (inv.status === 'Pending Verification') {
    return {
      error: 'A UTR reference is already awaiting Accounts verification. Wait for approval or rejection before paying online.',
      status: 400,
    };
  }
  if (Number(inv.amount || 0) <= 0) {
    return { error: 'Invoice amount must be greater than zero.', status: 400 };
  }
  return { invoice: inv };
}

export function createPaymentsRawWebhookRouter() {
  const router = express.Router();

  // Browser-friendly check to verify ngrok/public tunnel reaches the webhook route
  router.get('/', (_req, res) => {
    const cfg = getRazorpayConfig();
    res.json({
      ok: true,
      endpoint: '/api/payments/webhook',
      accepts: 'POST',
      webhookConfigured: cfg.webhookConfigured,
    });
  });

  // MUST be mounted BEFORE express.json() so HMAC verifies raw bytes exactly
  router.post(
    '/',
    express.raw({ type: ['application/json', 'application/*+json'], limit: '512kb' }),
    async (req, res) => {
      try {
        const signature = req.get('x-razorpay-signature') || '';
        const verified = verifyWebhookSignature(req.body, signature);
        if (!verified.ok) {
          if (verified.reason === 'webhook_not_configured') {
            return res.status(503).json({ error: 'Razorpay webhook secret is not configured.' });
          }
          return res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
        }

        let event;
        try {
          event = JSON.parse(req.body.toString('utf8'));
        } catch {
          return res.status(400).json({ error: 'Malformed webhook JSON payload.' });
        }

        const eventId =
          cleanStr(req.get('x-razorpay-event-id'), 120) ||
          cleanStr(`${event?.event || 'evt'}-${event?.created_at || Date.now()}`, 120);

        if (await hasWebhookEvent(eventId)) {
          return res.json({ ok: true, duplicate: true });
        }

        const eventType = cleanStr(event?.event, 60);
        const paymentEntity = event?.payload?.payment?.entity || {};
        const orderEntity = event?.payload?.order?.entity || {};
        const linkEntity = event?.payload?.payment_link?.entity || {};

        let tx = null;
        if (linkEntity?.id) {
          tx = await findTransactionByPaymentLinkId(linkEntity.id);
        }
        if (!tx && (orderEntity?.id || paymentEntity?.order_id)) {
          tx = await findTransactionByOrderId(orderEntity?.id || paymentEntity?.order_id);
        }

        if (
          tx &&
          ['order.paid', 'payment_link.paid', 'payment.captured'].includes(eventType)
        ) {
          await fulfillVerifiedPayment({
            tx,
            paymentId: cleanStr(paymentEntity?.id, 80),
            source: `webhook:${eventType}`,
          });
        }

        await recordWebhookEvent(eventId, eventType);
        return res.json({ ok: true });
      } catch (err) {
        console.error('[Razorpay Webhook Error]', err?.message || err);
        return res.status(500).json({ error: 'Webhook processing failed.' });
      }
    }
  );

  return router;
}

export function createPaymentsRouter() {
  const router = express.Router();

  router.get('/status', requireAuth, requireSchoolTenant, async (req, res) => {
    try {
      const school = await getSchoolRecord(req.auth.schoolId);
      const cfg = getRazorpayConfig();
      res.json({
        enabled: true,
        licensed: isSchoolModuleLicensed(school, 'payments'),
        schoolEnabled: isSchoolPaymentsEnabled(school),
        configured: cfg.configured,
        webhookConfigured: cfg.webhookConfigured,
        mode: cfg.mode,
        keyId: cfg.configured ? cfg.keyId : '',
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || 'Unable to load payment status.' });
    }
  });

  router.post('/create-order', requireAuth, requireSchoolTenant, ensureActivePaymentsTenant, async (req, res) => {
    try {
      const school = req.schoolRecord;
      const cfg = getRazorpayConfig();
      if (!cfg.configured) {
        return res.status(503).json({
          error: 'Razorpay test API keys are not configured on the server (.env RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).',
        });
      }

      const invoiceId = cleanStr(req.body?.invoiceId, 60);
      if (!invoiceId) {
        return res.status(400).json({ error: 'invoiceId is required.' });
      }

      const check = await checkInvoiceAccess(req, invoiceId);
      if (check.error) {
        return res.status(check.status).json({ error: check.error });
      }
      const inv = check.invoice;
      const amountINR = Number(inv.amount);
      const amountPaise = Math.round(amountINR * 100);

      const order = await createRazorpayOrder({
        amountPaise,
        currency: 'INR',
        receipt: `${school?.code || 'SCH'}-${inv.invoiceCode || inv.id}`.replace(/[^a-zA-Z0-9-]/g, ''),
        notes: {
          schoolId: req.auth.schoolId,
          invoiceId: inv.id,
          invoiceCode: inv.invoiceCode || '',
          studentName: inv.studentName || '',
        },
      });

      const tx = await createTransactionRecord({
        schoolId: req.auth.schoolId,
        invoiceId: inv.id,
        invoiceCode: inv.invoiceCode || '',
        studentId: inv.studentId || '',
        studentName: inv.studentName || '',
        feeHead: inv.feeHead || 'Tuition Fee',
        hsnSac: inv.hsnSac || '9992',
        gstRate: Number(inv.gstRate || 0),
        taxExempt: inv.taxExempt !== false,
        channel: 'web_checkout',
        orderId: order.id,
        amountINR,
        amountPaise: order.amount,
        currency: order.currency || 'INR',
        initiatedByUserId: req.auth.userId,
        initiatedByRole: req.auth.role,
      });

      res.status(201).json({
        transactionId: tx.id,
        orderId: order.id,
        amountPaise: order.amount,
        amountINR,
        currency: order.currency || 'INR',
        keyId: cfg.keyId,
        mode: cfg.mode,
        schoolName: school?.name || 'CampusCare School',
        description: `${inv.feeHead || 'School Fee'} (${inv.invoiceCode || inv.id})`,
        prefill: {
          name: req.auth.name || inv.studentName || '',
          email: req.auth.email || '',
        },
      });
    } catch (err) {
      res.status(err?.statusCode || 500).json({
        error: err?.message || 'Could not create Razorpay order.',
      });
    }
  });

  router.post('/create-link', requireAuth, requireSchoolTenant, ensureActivePaymentsTenant, async (req, res) => {
    try {
      const school = req.schoolRecord;
      const cfg = getRazorpayConfig();
      if (!cfg.configured) {
        return res.status(503).json({
          error: 'Razorpay test API keys are not configured on the server.',
        });
      }

      const invoiceId = cleanStr(req.body?.invoiceId, 60);
      if (!invoiceId) {
        return res.status(400).json({ error: 'invoiceId is required.' });
      }

      const check = await checkInvoiceAccess(req, invoiceId);
      if (check.error) {
        return res.status(check.status).json({ error: check.error });
      }
      const inv = check.invoice;
      const amountINR = Number(inv.amount);
      const amountPaise = Math.round(amountINR * 100);
      const refId = `CC-${school?.code || 'SCH'}-${Date.now().toString().slice(-8)}`;

      const link = await createRazorpayPaymentLink({
        amountPaise,
        currency: 'INR',
        description: `${school?.shortName || 'School'} · ${inv.feeHead || 'Tuition Fee'} (${inv.invoiceCode || inv.id})`,
        referenceId: refId,
        customer: {
          name: req.auth.name || inv.studentName || 'Parent',
          email: req.auth.email || '',
        },
        notes: {
          schoolId: req.auth.schoolId,
          invoiceId: inv.id,
          invoiceCode: inv.invoiceCode || '',
        },
      });

      const tx = await createTransactionRecord({
        schoolId: req.auth.schoolId,
        invoiceId: inv.id,
        invoiceCode: inv.invoiceCode || '',
        studentId: inv.studentId || '',
        studentName: inv.studentName || '',
        feeHead: inv.feeHead || 'Tuition Fee',
        hsnSac: inv.hsnSac || '9992',
        gstRate: Number(inv.gstRate || 0),
        taxExempt: inv.taxExempt !== false,
        channel: 'payment_link',
        paymentLinkId: link.id,
        shortUrl: link.short_url,
        amountINR,
        amountPaise,
        currency: link.currency || 'INR',
        initiatedByUserId: req.auth.userId,
        initiatedByRole: req.auth.role,
      });

      res.status(201).json({
        transactionId: tx.id,
        paymentLinkId: link.id,
        shortUrl: link.short_url,
        amountINR,
        amountPaise,
        currency: link.currency || 'INR',
        invoiceCode: inv.invoiceCode || inv.id,
        mode: cfg.mode,
      });
    } catch (err) {
      res.status(err?.statusCode || 500).json({
        error: err?.message || 'Could not create Razorpay payment link.',
      });
    }
  });

  router.post('/verify', requireAuth, requireSchoolTenant, ensureActivePaymentsTenant, async (req, res) => {
    try {
      const orderId = cleanStr(req.body?.razorpay_order_id, 80);
      const paymentId = cleanStr(req.body?.razorpay_payment_id, 80);
      const signature = cleanStr(req.body?.razorpay_signature, 200);

      if (!orderId || !paymentId || !signature) {
        return res.status(400).json({
          error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
        });
      }

      const tx = await findTransactionByOrderId(orderId);
      if (!tx || tx.schoolId !== req.auth.schoolId) {
        return res.status(404).json({ error: 'Payment transaction not found for this school.' });
      }

      if (
        (req.auth.role === 'parent' || req.auth.role === 'student') &&
        tx.initiatedByUserId !== req.auth.userId
      ) {
        const snap = await getWorkspaceSnapshot(req.auth.schoolId, req.auth);
        const owns = (snap?.invoices || []).some((i) => i.id === tx.invoiceId);
        if (!owns) {
          return res.status(403).json({ error: 'Access denied for this payment transaction.' });
        }
      }

      const valid = verifyCheckoutSignature({ orderId, paymentId, signature });
      if (!valid) {
        return res.status(400).json({ error: 'Invalid Razorpay payment signature.' });
      }

      await fulfillVerifiedPayment({ tx, paymentId, source: 'checkout' });
      const snapshot = await getWorkspaceSnapshot(req.auth.schoolId, req.auth);
      const updatedInvoice = (snapshot?.invoices || []).find((i) => i.id === tx.invoiceId) || null;
      res.json({
        ok: true,
        status: 'paid',
        paymentId,
        receiptNo: updatedInvoice?.receiptNo || '',
        invoice: updatedInvoice,
        snapshot,
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || 'Payment verification failed.' });
    }
  });

  router.post('/check-link/:paymentLinkId', requireAuth, requireSchoolTenant, ensureActivePaymentsTenant, async (req, res) => {
    try {
      const linkId = cleanStr(req.params.paymentLinkId, 80);
      const tx = await findTransactionByPaymentLinkId(linkId);
      if (!tx || tx.schoolId !== req.auth.schoolId) {
        return res.status(404).json({ error: 'Payment link transaction not found.' });
      }

      if (
        (req.auth.role === 'parent' || req.auth.role === 'student') &&
        tx.initiatedByUserId !== req.auth.userId
      ) {
        const snap = await getWorkspaceSnapshot(req.auth.schoolId, req.auth);
        const owns = (snap?.invoices || []).some((i) => i.id === tx.invoiceId);
        if (!owns) {
          return res.status(403).json({ error: 'Access denied for this payment transaction.' });
        }
      }

      if (tx.status === 'paid') {
        const snapshot = await getWorkspaceSnapshot(req.auth.schoolId, req.auth);
        return res.json({ status: 'paid', paymentId: tx.paymentId, snapshot });
      }

      const live = await fetchRazorpayPaymentLink(linkId);
      const status = cleanStr(live?.status, 30) || 'created';

      if (status === 'paid') {
        const paymentId =
          cleanStr(live?.payments?.[0]?.payment_id, 80) ||
          cleanStr(live?.payments?.[0]?.id, 80) ||
          linkId;
        await fulfillVerifiedPayment({
          tx,
          paymentId,
          source: 'payment_link_poll',
        });
        const snapshot = await getWorkspaceSnapshot(req.auth.schoolId, req.auth);
        return res.json({ status: 'paid', paymentId, snapshot });
      }

      return res.json({ status });
    } catch (err) {
      res.status(err?.statusCode || 500).json({
        error: err?.message || 'Unable to verify payment link status.',
      });
    }
  });

  router.get(
    '/transactions',
    requireAuth,
    requireSchoolTenant,
    ensureActivePaymentsTenant,
    requireRoles('school_admin', 'admin', 'finance'),
    async (req, res) => {
      try {
        const limit = Number(req.query?.limit) || 100;
        const transactions = await listTransactionsBySchool(req.auth.schoolId, limit);
        res.json({ transactions });
      } catch (err) {
        res.status(500).json({ error: err?.message || 'Unable to fetch payment transactions.' });
      }
    }
  );

  return router;
}
