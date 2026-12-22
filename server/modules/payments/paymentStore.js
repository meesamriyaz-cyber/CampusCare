import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'campuscare-payments.json');

const { Schema } = mongoose;

const PaymentTransactionSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    schoolId: { type: String, required: true, index: true },
    invoiceId: { type: String, required: true, index: true },
    invoiceCode: { type: String, default: '' },
    studentId: { type: String, default: '' },
    studentName: { type: String, default: '' },
    feeHead: { type: String, default: 'Tuition Fee' },
    hsnSac: { type: String, default: '9992' },
    gstRate: { type: Number, default: 0 },
    taxExempt: { type: Boolean, default: true },
    channel: { type: String, enum: ['web_checkout', 'payment_link'], default: 'web_checkout' },
    orderId: { type: String, default: '', index: true },
    paymentLinkId: { type: String, default: '', index: true },
    paymentId: { type: String, default: '', index: true },
    shortUrl: { type: String, default: '' },
    amountINR: { type: Number, required: true },
    amountPaise: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['created', 'awaiting_approval', 'paid', 'rejected', 'failed', 'expired'],
      default: 'created',
    },
    initiatedByUserId: { type: String, default: '' },
    initiatedByRole: { type: String, default: '' },
    verifiedSource: { type: String, default: '' },
    approvedBy: { type: String, default: '' },
    approvedAtIso: { type: String, default: '' },
    rejectedBy: { type: String, default: '' },
    rejectedAtIso: { type: String, default: '' },
    rejectionReason: { type: String, default: '' },
    createdAtIso: { type: String, default: () => new Date().toISOString() },
    paidAtIso: { type: String, default: '' },
  },
  { timestamps: true }
);

const PaymentWebhookEventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    eventType: { type: String, default: '' },
    receivedAtIso: { type: String, default: () => new Date().toISOString() },
  },
  { timestamps: true }
);

const PaymentTransactionModel =
  mongoose.models.PaymentTransaction ||
  mongoose.model('PaymentTransaction', PaymentTransactionSchema);

const PaymentWebhookEventModel =
  mongoose.models.PaymentWebhookEvent ||
  mongoose.model('PaymentWebhookEvent', PaymentWebhookEventSchema);

function isMongoReady() {
  return mongoose.connection && mongoose.connection.readyState === 1;
}

function readLocalState() {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      return { transactions: [], webhookEvents: [] };
    }
    const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
    return {
      transactions: Array.isArray(raw?.transactions) ? raw.transactions : [],
      webhookEvents: Array.isArray(raw?.webhookEvents) ? raw.webhookEvents : [],
    };
  } catch {
    return { transactions: [], webhookEvents: [] };
  }
}

function writeLocalState(state) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function stripDoc(doc) {
  if (!doc) return null;
  const { _id, __v, createdAt, updatedAt, ...rest } = doc;
  return rest;
}

export async function createTransactionRecord(input) {
  const rec = {
    id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    schoolId: String(input.schoolId || ''),
    invoiceId: String(input.invoiceId || ''),
    invoiceCode: String(input.invoiceCode || ''),
    studentId: String(input.studentId || ''),
    studentName: String(input.studentName || ''),
    feeHead: String(input.feeHead || 'Tuition Fee'),
    hsnSac: String(input.hsnSac || '9992'),
    gstRate: Number(input.gstRate || 0),
    taxExempt: input.taxExempt !== false,
    channel: input.channel === 'payment_link' ? 'payment_link' : 'web_checkout',
    orderId: String(input.orderId || ''),
    paymentLinkId: String(input.paymentLinkId || ''),
    paymentId: String(input.paymentId || ''),
    shortUrl: String(input.shortUrl || ''),
    amountINR: Number(input.amountINR || 0),
    amountPaise: Math.round(Number(input.amountPaise || 0)),
    currency: String(input.currency || 'INR'),
    status: 'created',
    initiatedByUserId: String(input.initiatedByUserId || ''),
    initiatedByRole: String(input.initiatedByRole || ''),
    verifiedSource: '',
    approvedBy: '',
    approvedAtIso: '',
    rejectedBy: '',
    rejectedAtIso: '',
    rejectionReason: '',
    createdAtIso: new Date().toISOString(),
    paidAtIso: '',
  };

  if (isMongoReady()) {
    await PaymentTransactionModel.create(rec);
    return rec;
  }

  const state = readLocalState();
  state.transactions.unshift(rec);
  writeLocalState(state);
  return rec;
}

export async function findTransactionByOrderId(orderId) {
  const safeId = String(orderId || '').trim();
  if (!safeId) return null;
  if (isMongoReady()) {
    return stripDoc(await PaymentTransactionModel.findOne({ orderId: safeId }).lean());
  }
  const state = readLocalState();
  return state.transactions.find((t) => t.orderId === safeId) || null;
}

export async function findTransactionByPaymentLinkId(paymentLinkId) {
  const safeId = String(paymentLinkId || '').trim();
  if (!safeId) return null;
  if (isMongoReady()) {
    return stripDoc(await PaymentTransactionModel.findOne({ paymentLinkId: safeId }).lean());
  }
  const state = readLocalState();
  return state.transactions.find((t) => t.paymentLinkId === safeId) || null;
}

export async function markTransactionAwaitingApproval(
  id,
  { paymentId = '', verifiedSource = 'checkout' } = {}
) {
  const safeId = String(id || '').trim();
  if (!safeId) return null;

  if (isMongoReady()) {
    const existing = stripDoc(await PaymentTransactionModel.findOne({ id: safeId }).lean());
    if (!existing || existing.status === 'paid') return existing;
    const updated = await PaymentTransactionModel.findOneAndUpdate(
      { id: safeId, status: mongoose.trusted({ $ne: 'paid' }) },
      {
        $set: {
          status: 'awaiting_approval',
          ...(paymentId ? { paymentId: String(paymentId) } : {}),
          verifiedSource: String(verifiedSource || 'checkout'),
          rejectionReason: '',
        },
      },
      { new: true }
    ).lean();
    return stripDoc(updated);
  }

  const state = readLocalState();
  let updated = null;
  state.transactions = state.transactions.map((t) => {
    if (t.id === safeId) {
      if (t.status === 'paid') {
        updated = t;
        return t;
      }
      updated = {
        ...t,
        status: 'awaiting_approval',
        paymentId: paymentId ? String(paymentId) : t.paymentId,
        verifiedSource: String(verifiedSource || 'checkout'),
        rejectionReason: '',
      };
      return updated;
    }
    return t;
  });
  if (updated) writeLocalState(state);
  return updated;
}

export async function findLatestTransactionByInvoice(schoolId, invoiceId, statuses = null) {
  const safeSchoolId = String(schoolId || '').trim();
  const safeInvoiceId = String(invoiceId || '').trim();
  if (!safeSchoolId || !safeInvoiceId) return null;
  const statusList = Array.isArray(statuses) && statuses.length > 0 ? statuses : null;

  if (isMongoReady()) {
    const query = {
      schoolId: safeSchoolId,
      invoiceId: safeInvoiceId,
      ...(statusList ? { status: mongoose.trusted({ $in: statusList }) } : {}),
    };
    return stripDoc(
      await PaymentTransactionModel.findOne(query).sort({ createdAtIso: -1 }).lean()
    );
  }

  const state = readLocalState();
  const matches = state.transactions
    .filter(
      (t) =>
        t.schoolId === safeSchoolId &&
        t.invoiceId === safeInvoiceId &&
        (!statusList || statusList.includes(t.status))
    )
    .sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')));
  return matches[0] || null;
}

export async function markTransactionPaid(
  id,
  { paymentId = '', verifiedSource = 'checkout', approvedBy = '' } = {}
) {
  const safeId = String(id || '').trim();
  if (!safeId) return null;
  const paidAtIso = new Date().toISOString();

  if (isMongoReady()) {
    const updated = await PaymentTransactionModel.findOneAndUpdate(
      { id: safeId },
      {
        $set: {
          status: 'paid',
          ...(paymentId ? { paymentId: String(paymentId) } : {}),
          verifiedSource: String(verifiedSource || 'checkout'),
          ...(approvedBy ? { approvedBy: String(approvedBy), approvedAtIso: paidAtIso } : {}),
          paidAtIso,
        },
      },
      { new: true }
    ).lean();
    return stripDoc(updated);
  }

  const state = readLocalState();
  let updated = null;
  state.transactions = state.transactions.map((t) => {
    if (t.id === safeId) {
      updated = {
        ...t,
        status: 'paid',
        paymentId: paymentId ? String(paymentId) : t.paymentId,
        verifiedSource: String(verifiedSource || 'checkout'),
        approvedBy: approvedBy ? String(approvedBy) : t.approvedBy || '',
        approvedAtIso: approvedBy ? paidAtIso : t.approvedAtIso || '',
        paidAtIso: t.paidAtIso || paidAtIso,
      };
      return updated;
    }
    return t;
  });
  writeLocalState(state);
  return updated;
}

export async function markTransactionPaidByInvoice(
  schoolId,
  invoiceId,
  { approvedBy = '', verifiedSource = 'accounts_approved_razorpay' } = {}
) {
  const tx = await findLatestTransactionByInvoice(schoolId, invoiceId, ['awaiting_approval']);
  if (!tx) return null;
  return markTransactionPaid(tx.id, {
    paymentId: tx.paymentId,
    verifiedSource: tx.verifiedSource ? `${tx.verifiedSource}->${verifiedSource}` : verifiedSource,
    approvedBy,
  });
}

export async function markTransactionRejectedByInvoice(
  schoolId,
  invoiceId,
  { reason = '', rejectedBy = '' } = {}
) {
  const safeSchoolId = String(schoolId || '').trim();
  const safeInvoiceId = String(invoiceId || '').trim();
  if (!safeSchoolId || !safeInvoiceId) return null;
  const rejectedAtIso = new Date().toISOString();
  const safeReason = String(reason || '').trim();
  const safeActor = String(rejectedBy || 'Accounts Desk').trim();

  if (isMongoReady()) {
    const updated = await PaymentTransactionModel.findOneAndUpdate(
      { schoolId: safeSchoolId, invoiceId: safeInvoiceId, status: 'awaiting_approval' },
      {
        $set: {
          status: 'rejected',
          rejectedBy: safeActor,
          rejectedAtIso,
          rejectionReason: safeReason,
        },
      },
      { new: true }
    ).lean();
    return stripDoc(updated);
  }

  const state = readLocalState();
  let updated = null;
  state.transactions = state.transactions.map((t) => {
    if (
      t.schoolId === safeSchoolId &&
      t.invoiceId === safeInvoiceId &&
      t.status === 'awaiting_approval'
    ) {
      updated = {
        ...t,
        status: 'rejected',
        rejectedBy: safeActor,
        rejectedAtIso,
        rejectionReason: safeReason,
      };
      return updated;
    }
    return t;
  });
  if (updated) writeLocalState(state);
  return updated;
}

export async function listTransactionsBySchool(schoolId, limit = 100) {
  const safeSchoolId = String(schoolId || '').trim();
  if (!safeSchoolId) return [];
  const cap = Math.max(1, Math.min(250, Number(limit) || 100));

  if (isMongoReady()) {
    const docs = await PaymentTransactionModel.find({ schoolId: safeSchoolId })
      .sort({ createdAtIso: -1 })
      .limit(cap)
      .lean();
    return docs.map(stripDoc);
  }

  const state = readLocalState();
  return state.transactions
    .filter((t) => t.schoolId === safeSchoolId)
    .slice(0, cap);
}

export async function hasWebhookEvent(eventId) {
  const safeId = String(eventId || '').trim();
  if (!safeId) return false;
  if (isMongoReady()) {
    return Boolean(await PaymentWebhookEventModel.exists({ eventId: safeId }));
  }
  const state = readLocalState();
  return state.webhookEvents.some((e) => e.eventId === safeId);
}

export async function recordWebhookEvent(eventId, eventType = '') {
  const safeId = String(eventId || '').trim();
  if (!safeId) return;
  const entry = {
    eventId: safeId,
    eventType: String(eventType || ''),
    receivedAtIso: new Date().toISOString(),
  };
  if (isMongoReady()) {
    await PaymentWebhookEventModel.updateOne(
      { eventId: safeId },
      { $setOnInsert: entry },
      { upsert: true }
    );
    return;
  }
  const state = readLocalState();
  if (!state.webhookEvents.some((e) => e.eventId === safeId)) {
    state.webhookEvents.unshift(entry);
    state.webhookEvents = state.webhookEvents.slice(0, 500);
    writeLocalState(state);
  }
}
