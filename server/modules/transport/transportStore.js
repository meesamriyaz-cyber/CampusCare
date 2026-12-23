import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { createStarterTransport } from './defaults.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'campuscare-transport.json');

const { Schema } = mongoose;

const TransportTenantSchema = new Schema(
  {
    schoolId: { type: String, required: true, unique: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

const TransportTenantModel =
  mongoose.models.TransportTenant ||
  mongoose.model('TransportTenant', TransportTenantSchema);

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

export async function getSchoolTransport(schoolId) {
  const safeId = String(schoolId || '').trim();
  if (!safeId) throw new Error('schoolId is required.');

  if (isMongoReady()) {
    const doc = await TransportTenantModel.findOne({ schoolId: safeId }).lean();
    if (doc?.payload) return doc.payload;
    const starter = createStarterTransport(safeId);
    await TransportTenantModel.updateOne(
      { schoolId: safeId },
      { $setOnInsert: { schoolId: safeId, payload: starter } },
      { upsert: true }
    );
    return starter;
  }

  const all = readLocalAll();
  if (!all[safeId]) {
    all[safeId] = createStarterTransport(safeId);
    writeLocalAll(all);
  }
  return all[safeId];
}

export async function saveSchoolTransport(schoolId, transportState) {
  const safeId = String(schoolId || '').trim();
  if (!safeId) throw new Error('schoolId is required.');
  transportState.schoolId = safeId;
  transportState.updatedAtIso = new Date().toISOString();

  if (isMongoReady()) {
    await TransportTenantModel.updateOne(
      { schoolId: safeId },
      { $set: { payload: transportState } },
      { upsert: true }
    );
    return transportState;
  }

  const all = readLocalAll();
  all[safeId] = transportState;
  writeLocalAll(all);
  return transportState;
}
