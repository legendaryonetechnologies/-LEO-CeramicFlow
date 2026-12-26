import { AppDatabase } from '../types/domain';

export const STORAGE_KEY = 'leo_ceramicflow_db_v1';
export const CURRENT_SCHEMA_VERSION = 1;

export interface DatabaseValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateDatabaseSchema(raw: unknown): DatabaseValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Backup payload must be a JSON object.'], warnings };
  }

  const db = raw as Partial<AppDatabase>;

  if (typeof db.schemaVersion !== 'number' || db.schemaVersion < 1) {
    errors.push('Missing or invalid schemaVersion (expected number >= 1).');
  } else if (db.schemaVersion > CURRENT_SCHEMA_VERSION) {
    warnings.push(`Backup schemaVersion (${db.schemaVersion}) is newer than current (${CURRENT_SCHEMA_VERSION}).`);
  }

  const requiredArrays: (keyof AppDatabase)[] = [
    'designs',
    'buyers',
    'materialLots',
    'orders',
    'batches',
    'inspections',
    'stockLots',
    'dispatches',
    'activities',
    'comments',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(db[key])) {
      errors.push(`Missing or invalid collection array: "${key}".`);
    }
  }

  if (!db.settings || typeof db.settings !== 'object') {
    errors.push('Missing settings object.');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  // Referential integrity checks
  const designIds = new Set((db.designs ?? []).map((d) => d.id));
  const buyerIds = new Set((db.buyers ?? []).map((b) => b.id));
  const batchIds = new Set((db.batches ?? []).map((b) => b.id));
  const orderIds = new Set((db.orders ?? []).map((o) => o.id));
  const stockIds = new Set((db.stockLots ?? []).map((s) => s.id));

  (db.orders ?? []).forEach((o) => {
    if (!buyerIds.has(o.buyerId)) warnings.push(`Order ${o.refCode} references missing buyer ID ${o.buyerId}.`);
    if (!designIds.has(o.designId)) warnings.push(`Order ${o.refCode} references missing design ID ${o.designId}.`);
  });

  (db.batches ?? []).forEach((b) => {
    if (!designIds.has(b.designId)) warnings.push(`Batch ${b.batchCode} references missing design ID ${b.designId}.`);
  });

  (db.inspections ?? []).forEach((i) => {
    if (!batchIds.has(i.batchId)) warnings.push(`Inspection ${i.refCode} references missing batch ID ${i.batchId}.`);
  });

  (db.stockLots ?? []).forEach((s) => {
    if (!batchIds.has(s.batchId)) warnings.push(`Stock lot ${s.refCode} references missing batch ID ${s.batchId}.`);
  });

  (db.dispatches ?? []).forEach((d) => {
    if (!orderIds.has(d.orderId)) warnings.push(`Dispatch ${d.refCode} references missing order ID ${d.orderId}.`);
    if (!stockIds.has(d.stockLotId)) warnings.push(`Dispatch ${d.refCode} references missing stock lot ID ${d.stockLotId}.`);
  });

  return { valid: true, errors, warnings };
}

export function loadPersistedDatabase(): AppDatabase | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const check = validateDatabaseSchema(parsed);
    if (!check.valid) return null;
    return parsed as AppDatabase;
  } catch {
    return null;
  }
}

export function savePersistedDatabase(db: AppDatabase): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save to browser storage.',
    };
  }
}

export function clearPersistedDatabase() {
  window.localStorage.removeItem(STORAGE_KEY);
}
