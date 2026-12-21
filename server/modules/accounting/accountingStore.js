import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { createStarterLedger } from './defaults.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'campuscare-accounting.json');

const { Schema } = mongoose;

const AccountingTenantSchema = new Schema(
  {
    schoolId: { type: String, required: true, unique: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

const AccountingTenantModel =
  mongoose.models.AccountingTenant ||
  mongoose.model('AccountingTenant', AccountingTenantSchema);

function isMongoReady() {
  return mongoose.connection && mongoose.connection.readyState === 1;
}

function readLocalAll() {
  try {
    if (!fs.existsSync(STORE_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalAll(all) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_FILE, JSON.stringify(all, null, 2), 'utf8');
}

export async function getSchoolLedger(schoolId) {
  const safeId = String(schoolId || '').trim();
  if (!safeId) throw new Error('schoolId is required.');

  if (isMongoReady()) {
    const doc = await AccountingTenantModel.findOne({ schoolId: safeId }).lean();
    if (doc?.payload) return doc.payload;
    const starter = createStarterLedger(safeId);
    await AccountingTenantModel.updateOne(
      { schoolId: safeId },
      { $setOnInsert: { schoolId: safeId, payload: starter } },
      { upsert: true }
    );
    return starter;
  }

  const all = readLocalAll();
  if (!all[safeId]) {
    all[safeId] = createStarterLedger(safeId);
    writeLocalAll(all);
  }
  return all[safeId];
}

export async function saveSchoolLedger(schoolId, ledger) {
  const safeId = String(schoolId || '').trim();
  if (!safeId) throw new Error('schoolId is required.');
  ledger.schoolId = safeId;
  ledger.updatedAtIso = new Date().toISOString();

  if (isMongoReady()) {
    await AccountingTenantModel.updateOne(
      { schoolId: safeId },
      { $set: { payload: ledger } },
      { upsert: true }
    );
    return ledger;
  }

  const all = readLocalAll();
  all[safeId] = ledger;
  writeLocalAll(all);
  return ledger;
}

export function nextVoucherNo(ledger, prefix = 'VCH') {
  const count = (ledger.vouchers || []).filter((v) => String(v.voucherNo || '').startsWith(prefix)).length;
  return `${prefix}-${2601 + count}`;
}

export function isPeriodLocked(ledger, period) {
  return (ledger.lockedPeriods || []).some((p) => p.period === period);
}
