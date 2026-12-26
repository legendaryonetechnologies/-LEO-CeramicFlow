import { create } from 'zustand';
import {
  ActivityLogEntry,
  AppComment,
  AppDatabase,
  AppSettings,
  BatchStage,
  BuyerDistributor,
  DesignProduct,
  DesignStatus,
  DispatchRecord,
  InspectionRecord,
  InspectionStatus,
  MaterialLot,
  OrderStatus,
  PaymentMethod,
  ProductionBatch,
  ProductionOrder,
  ReturnDisposition,
  StockLot,
  TileGrade,
  UserRole,
} from '../types/domain';
import {
  calculateDispatchFinancials,
  calculateInspectionTotals,
  calculateOrderQuantities,
  calculatePackingSplit,
  deriveInvoiceStatus,
  deriveStockStatus,
  generateNextRefCode,
  makeId,
  round2,
} from '../utils/calculations';
import { nowIso, todayIso } from '../utils/format';
import { getRoleMeta } from '../utils/permissions';
import { createSeedDatabase } from './seedData';
import {
  clearPersistedDatabase,
  loadPersistedDatabase,
  savePersistedDatabase,
  validateDatabaseSchema,
} from './storage';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}

interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface CeramicStoreState {
  db: AppDatabase;
  toasts: ToastMessage[];
  globalSearchOpen: boolean;

  // UI Helpers
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  setGlobalSearchOpen: (open: boolean) => void;
  dismissNotification: (id: string) => void;

  // Session & Theme
  switchRole: (role: UserRole) => void;
  toggleTheme: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;

  // Settings & Persistence
  updateSettings: (partial: Partial<AppSettings>) => void;
  importBackup: (jsonText: string) => ActionResult<{ warnings: string[] }>;
  resetDemoData: () => void;

  // Comments
  addComment: (entityType: AppComment['entityType'], entityId: string, message: string) => ActionResult;

  // Module 01: Design & Product Catalogue
  saveDesign: (
    payload: Omit<
      DesignProduct,
      'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy' | 'revisions'
    > & { id?: string; changeSummary?: string }
  ) => ActionResult<DesignProduct>;
  setDesignStatus: (id: string, status: DesignStatus, note?: string) => ActionResult;
  toggleArchiveDesign: (id: string) => ActionResult;
  duplicateDesign: (id: string) => ActionResult<DesignProduct>;

  // Reference Dictionaries: Buyers & Material Lots
  saveBuyer: (
    payload: Omit<BuyerDistributor, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> & {
      id?: string;
    }
  ) => ActionResult<BuyerDistributor>;
  saveMaterialLot: (
    payload: Omit<
      MaterialLot,
      'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy' | 'remainingQty' | 'status'
    > & { id?: string }
  ) => ActionResult<MaterialLot>;

  // Module 02: Orders & Batch Planning
  saveOrder: (payload: {
    id?: string;
    buyerId: string;
    designId: string;
    grade: TileGrade;
    requestedAreaSqFt: number;
    dueDate: string;
    priority: ProductionOrder['priority'];
    quoteRatePerSqFt: number;
    orderDate?: string;
    notes?: string;
  }) => ActionResult<ProductionOrder>;
  setOrderStatus: (id: string, status: OrderStatus, note?: string) => ActionResult;
  toggleArchiveOrder: (id: string) => ActionResult;
  reserveStockForOrder: (orderId: string, stockLotId: string, boxes: number) => ActionResult;

  // Module 03: Material & Batch Records
  saveBatch: (payload: {
    id?: string;
    designId: string;
    orderId?: string;
    materialLotId: string;
    issuedQty: number;
    plannedOutputPieces: number;
    actualOutputPieces: number;
    operatorName: string;
    shiftLabel: string;
    batchDate: string;
    expectedCompletionDate: string;
    branchId: string;
    notes?: string;
  }) => ActionResult<ProductionBatch>;
  issueMaterialToBatch: (batchId: string, materialLotId: string, issuedQty: number) => ActionResult;
  updateBatchStage: (batchId: string, stage: BatchStage, actualOutputPieces?: number) => ActionResult;

  // Module 04: Inspection & Grading
  saveInspection: (payload: {
    id?: string;
    batchId: string;
    inspectionDate: string;
    inspectedPieces: number;
    grades: { grade: TileGrade; acceptedPieces: number }[];
    rejectedPieces: number;
    reworkPieces: number;
    rejectReason: string;
    reviewerName: string;
    visualCheckLabel: string;
    shadeGroupLabel: string;
    notes?: string;
  }) => ActionResult<InspectionRecord>;
  setInspectionStatus: (id: string, status: InspectionStatus, note?: string) => ActionResult;

  // Module 05: Packing & Stock
  packFromInspection: (payload: {
    inspectionId: string;
    grade: TileGrade;
    piecesToPack: number;
    palletCode: string;
    locationCode: string;
    packedDate?: string;
    notes?: string;
  }) => ActionResult<StockLot>;
  updateStockLotLocation: (id: string, locationCode: string, palletCode: string, status?: StockLot['status']) => ActionResult;

  // Module 06: Distributor Sales & Dispatch
  createDispatch: (payload: {
    buyerId: string;
    orderId: string;
    stockLotId: string;
    boxes: number;
    ratePerSqFt: number;
    discountPercent: number;
    dispatchDate: string;
    expectedDeliveryDate: string;
    vehicleLabel: string;
    notes?: string;
  }) => ActionResult<DispatchRecord>;
  updateDispatchStatus: (id: string, status: DispatchRecord['status']) => ActionResult;
  recordPayment: (
    dispatchId: string,
    payload: { amountInr: number; date: string; method: PaymentMethod; referenceNote: string }
  ) => ActionResult;
  recordReturn: (
    dispatchId: string,
    payload: { boxes: number; date: string; reason: string; disposition: ReturnDisposition; creditAmountInr: number }
  ) => ActionResult;
  voidDispatch: (dispatchId: string) => ActionResult;
}

function makeActivity(
  db: AppDatabase,
  module: string,
  action: string,
  entityRef: string,
  summary: string,
  severity: ActivityLogEntry['severity'] = 'info',
  entityPath?: string
): ActivityLogEntry {
  return {
    id: makeId('act'),
    timestamp: nowIso(),
    actor: db.activeUserName,
    role: db.activeRole,
    module,
    action,
    entityRef,
    entityPath,
    summary,
    severity,
  };
}

function getInitialDb(): AppDatabase {
  const loaded = loadPersistedDatabase();
  if (loaded) return loaded;
  const seeded = createSeedDatabase();
  savePersistedDatabase(seeded);
  return seeded;
}

function applyThemeToDom(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

const initialDb = getInitialDb();
applyThemeToDom(initialDb.settings.theme);

export const useCeramicStore = create<CeramicStoreState>((set, get) => {
  const commit = (updater: (draft: AppDatabase) => AppDatabase) => {
    const next = updater(structuredClone(get().db));
    savePersistedDatabase(next);
    applyThemeToDom(next.settings.theme);
    set({ db: next });
  };

  return {
    db: initialDb,
    toasts: [],
    globalSearchOpen: false,

    pushToast: (toast) => {
      const id = makeId('tst');
      set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
      setTimeout(() => {
        get().dismissToast(id);
      }, 4200);
    },

    dismissToast: (id) => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    },

    setGlobalSearchOpen: (open) => set({ globalSearchOpen: open }),

    dismissNotification: (id) => {
      commit((draft) => {
        if (!draft.dismissedNotificationIds.includes(id)) {
          draft.dismissedNotificationIds.push(id);
        }
        return draft;
      });
    },

    switchRole: (role) => {
      const meta = getRoleMeta(role);
      commit((draft) => {
        draft.activeRole = role;
        draft.activeUserName = meta.defaultName;
        draft.activities.unshift(
          makeActivity(
            draft,
            'Session',
            'Role Switched',
            meta.label,
            `Switched simulated demo session to ${meta.label} (${meta.defaultName}).`,
            'info'
          )
        );
        return draft;
      });
      get().pushToast({
        type: 'info',
        title: `Switched to ${meta.label}`,
        description: 'Permissions and controls updated (simulated frontend role control).',
      });
    },

    toggleTheme: () => {
      commit((draft) => {
        draft.settings.theme = draft.settings.theme === 'light' ? 'dark' : 'light';
        return draft;
      });
    },

    setSidebarCollapsed: (collapsed) => {
      commit((draft) => {
        draft.settings.sidebarCollapsed = collapsed;
        return draft;
      });
    },

    updateSettings: (partial) => {
      commit((draft) => {
        draft.settings = {
          ...draft.settings,
          ...partial,
          businessProfile: partial.businessProfile
            ? { ...draft.settings.businessProfile, ...partial.businessProfile }
            : draft.settings.businessProfile,
          dictionaries: partial.dictionaries
            ? { ...draft.settings.dictionaries, ...partial.dictionaries }
            : draft.settings.dictionaries,
          numbering: partial.numbering
            ? { ...draft.settings.numbering, ...partial.numbering }
            : draft.settings.numbering,
          rules: partial.rules
            ? { ...draft.settings.rules, ...partial.rules }
            : draft.settings.rules,
        };
        draft.activities.unshift(
          makeActivity(draft, 'Settings', 'Updated', 'CFG', 'Updated application configuration settings.', 'info', '/settings')
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Settings saved', description: 'Changes persisted locally.' });
    },

    importBackup: (jsonText) => {
      try {
        const parsed = JSON.parse(jsonText);
        const check = validateDatabaseSchema(parsed);
        if (!check.valid) {
          return { ok: false, error: check.errors.join(' ') };
        }
        const nextDb = parsed as AppDatabase;
        nextDb.activities.unshift(
          makeActivity(nextDb, 'Settings', 'Backup Restored', 'JSON', 'Restored database from validated JSON backup.', 'success')
        );
        const saved = savePersistedDatabase(nextDb);
        if (!saved.ok) return { ok: false, error: saved.error };
        applyThemeToDom(nextDb.settings.theme);
        set({ db: nextDb });
        get().pushToast({
          type: 'success',
          title: 'Backup restored',
          description: check.warnings.length ? `${check.warnings.length} reference warning(s) noted.` : 'All records loaded.',
        });
        return { ok: true, data: { warnings: check.warnings } };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON file.' };
      }
    },

    resetDemoData: () => {
      clearPersistedDatabase();
      const seeded = createSeedDatabase();
      savePersistedDatabase(seeded);
      applyThemeToDom(seeded.settings.theme);
      set({ db: seeded });
      get().pushToast({
        type: 'warning',
        title: 'Demo data reset',
        description: 'Fresh fictional factory records restored.',
      });
    },

    addComment: (entityType, entityId, message) => {
      const trimmed = message.trim();
      if (!trimmed) return { ok: false, error: 'Comment cannot be empty.' };
      commit((draft) => {
        draft.comments.unshift({
          id: makeId('cmt'),
          entityType,
          entityId,
          author: draft.activeUserName,
          role: draft.activeRole,
          timestamp: nowIso(),
          message: trimmed,
        });
        return draft;
      });
      return { ok: true };
    },

    saveDesign: (payload) => {
      const state = get().db;
      const skuConflict = state.designs.some(
        (d) => d.sku.toLowerCase() === payload.sku.trim().toLowerCase() && d.id !== payload.id
      );
      if (skuConflict) return { ok: false, error: `SKU "${payload.sku}" already exists.` };
      const codeConflict = state.designs.some(
        (d) => d.designCode.toLowerCase() === payload.designCode.trim().toLowerCase() && d.id !== payload.id
      );
      if (codeConflict) return { ok: false, error: `Design code "${payload.designCode}" already exists.` };
      if (payload.boxCoverageSqFt <= 0 || payload.piecesPerBox <= 0) {
        return { ok: false, error: 'Box coverage and pieces per box must be greater than zero.' };
      }
      if (payload.sellingPricePerSqFt < 0 || payload.estimatedUnitCostPerSqFt < 0) {
        return { ok: false, error: 'Price and cost values cannot be negative.' };
      }

      let result!: DesignProduct;
      commit((draft) => {
        if (payload.id) {
          const idx = draft.designs.findIndex((d) => d.id === payload.id);
          if (idx === -1) return draft;
          const prev = draft.designs[idx];
          const revChanged =
            prev.revision !== payload.revision ||
            prev.sellingPricePerSqFt !== payload.sellingPricePerSqFt ||
            prev.boxCoverageSqFt !== payload.boxCoverageSqFt ||
            prev.piecesPerBox !== payload.piecesPerBox;

          const updated: DesignProduct = {
            ...prev,
            ...payload,
            sku: payload.sku.trim(),
            designCode: payload.designCode.trim(),
            name: payload.name.trim(),
            updatedAt: nowIso(),
            updatedBy: draft.activeUserName,
            revisions: revChanged
              ? [
                  ...prev.revisions,
                  {
                    revision: payload.revision,
                    date: todayIso(),
                    author: draft.activeUserName,
                    changeSummary: payload.changeSummary?.trim() || 'Specification updated.',
                    sellingPricePerSqFt: payload.sellingPricePerSqFt,
                    boxCoverageSqFt: payload.boxCoverageSqFt,
                    piecesPerBox: payload.piecesPerBox,
                  },
                ]
              : prev.revisions,
          };
          draft.designs[idx] = updated;
          result = updated;
          draft.activities.unshift(
            makeActivity(
              draft,
              'Design & Product Catalogue',
              'Updated',
              updated.refCode,
              `Updated ${updated.designCode} (${updated.name}) rev ${updated.revision}.`,
              'info',
              `/catalogue/${updated.id}`
            )
          );
        } else {
          const refCode = generateNextRefCode(
            draft.settings.numbering.designPrefix,
            draft.designs.map((d) => d.refCode)
          );
          const created: DesignProduct = {
            ...payload,
            id: makeId('dsn'),
            refCode,
            sku: payload.sku.trim(),
            designCode: payload.designCode.trim(),
            name: payload.name.trim(),
            createdAt: nowIso(),
            updatedAt: nowIso(),
            createdBy: draft.activeUserName,
            updatedBy: draft.activeUserName,
            revisions: [
              {
                revision: payload.revision || 'R1',
                date: todayIso(),
                author: draft.activeUserName,
                changeSummary: payload.changeSummary?.trim() || 'Initial catalogue entry.',
                sellingPricePerSqFt: payload.sellingPricePerSqFt,
                boxCoverageSqFt: payload.boxCoverageSqFt,
                piecesPerBox: payload.piecesPerBox,
              },
            ],
          };
          draft.designs.unshift(created);
          result = created;
          draft.activities.unshift(
            makeActivity(
              draft,
              'Design & Product Catalogue',
              'Created',
              created.refCode,
              `Registered design ${created.designCode} — ${created.name}.`,
              'success',
              `/catalogue/${created.id}`
            )
          );
        }
        return draft;
      });
      get().pushToast({
        type: 'success',
        title: payload.id ? 'Design updated' : 'Design registered',
        description: `${result.designCode} (${result.refCode}) saved.`,
      });
      return { ok: true, data: result };
    },

    setDesignStatus: (id, status, note) => {
      commit((draft) => {
        const item = draft.designs.find((d) => d.id === id);
        if (!item) return draft;
        item.status = status;
        item.updatedAt = nowIso();
        item.updatedBy = draft.activeUserName;
        if (status === 'approved') {
          item.approvedBy = draft.activeUserName;
          item.approvedAt = nowIso();
        }
        if (note) item.notes = note;
        draft.activities.unshift(
          makeActivity(
            draft,
            'Design & Product Catalogue',
            `Status: ${status}`,
            item.refCode,
            `Changed design ${item.designCode} to ${status.replace('_', ' ')}.`,
            status === 'approved' ? 'success' : status === 'rejected' ? 'danger' : 'warning',
            `/catalogue/${item.id}`
          )
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Design status updated' });
      return { ok: true };
    },

    toggleArchiveDesign: (id) => {
      commit((draft) => {
        const item = draft.designs.find((d) => d.id === id);
        if (!item) return draft;
        item.archived = !item.archived;
        item.updatedAt = nowIso();
        item.updatedBy = draft.activeUserName;
        draft.activities.unshift(
          makeActivity(
            draft,
            'Design & Product Catalogue',
            item.archived ? 'Archived' : 'Restored',
            item.refCode,
            `${item.archived ? 'Archived' : 'Restored'} design ${item.designCode}.`,
            'info',
            `/catalogue/${item.id}`
          )
        );
        return draft;
      });
      return { ok: true };
    },

    duplicateDesign: (id) => {
      const source = get().db.designs.find((d) => d.id === id);
      if (!source) return { ok: false, error: 'Design not found.' };
      const suffix = Math.floor(10 + Math.random() * 89);
      return get().saveDesign({
        ...source,
        id: undefined,
        designCode: `${source.designCode}-C${suffix}`,
        sku: `${source.sku}-COPY${suffix}`,
        name: `${source.name} (Copy)`,
        revision: 'R1',
        status: 'draft',
        approvedBy: undefined,
        approvedAt: undefined,
        archived: false,
        changeSummary: `Duplicated from ${source.refCode}.`,
      });
    },

    saveBuyer: (payload) => {
      if (!payload.name.trim()) return { ok: false, error: 'Buyer name is required.' };
      let result!: BuyerDistributor;
      commit((draft) => {
        if (payload.id) {
          const idx = draft.buyers.findIndex((b) => b.id === payload.id);
          if (idx === -1) return draft;
          result = { ...draft.buyers[idx], ...payload, updatedAt: nowIso(), updatedBy: draft.activeUserName };
          draft.buyers[idx] = result;
        } else {
          const refCode = generateNextRefCode('BUY', draft.buyers.map((b) => b.refCode));
          result = {
            ...payload,
            id: makeId('buy'),
            refCode,
            createdAt: nowIso(),
            updatedAt: nowIso(),
            createdBy: draft.activeUserName,
            updatedBy: draft.activeUserName,
          };
          draft.buyers.unshift(result);
        }
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Distributor saved', description: result.name });
      return { ok: true, data: result };
    },

    saveMaterialLot: (payload) => {
      if (!payload.lotCode.trim() || payload.suppliedQty < 0 || payload.issuedQty < 0) {
        return { ok: false, error: 'Lot code and nonnegative quantities are required.' };
      }
      if (payload.issuedQty > payload.suppliedQty) {
        return { ok: false, error: 'Issued quantity cannot exceed supplied quantity.' };
      }
      let result!: MaterialLot;
      commit((draft) => {
        const remainingQty = round2(payload.suppliedQty - payload.issuedQty);
        const status: MaterialLot['status'] =
          remainingQty <= 0 ? 'exhausted' : remainingQty < payload.suppliedQty * 0.2 ? 'low' : 'active';
        if (payload.id) {
          const idx = draft.materialLots.findIndex((m) => m.id === payload.id);
          if (idx === -1) return draft;
          result = {
            ...draft.materialLots[idx],
            ...payload,
            remainingQty,
            status,
            updatedAt: nowIso(),
            updatedBy: draft.activeUserName,
          };
          draft.materialLots[idx] = result;
        } else {
          const refCode = generateNextRefCode('MAT', draft.materialLots.map((m) => m.refCode));
          result = {
            ...payload,
            id: makeId('mat'),
            refCode,
            remainingQty,
            status,
            createdAt: nowIso(),
            updatedAt: nowIso(),
            createdBy: draft.activeUserName,
            updatedBy: draft.activeUserName,
          };
          draft.materialLots.unshift(result);
        }
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Material lot saved', description: result.lotCode });
      return { ok: true, data: result };
    },

    saveOrder: (payload) => {
      const db = get().db;
      const buyer = db.buyers.find((b) => b.id === payload.buyerId);
      const design = db.designs.find((d) => d.id === payload.designId);
      if (!buyer) return { ok: false, error: 'Please select a valid buyer/distributor.' };
      if (!design) return { ok: false, error: 'Please select a valid catalogue design.' };
      if (db.settings.rules.requireDesignApprovalBeforeOrder && design.status !== 'approved' && !payload.id) {
        return {
          ok: false,
          error: `Design ${design.designCode} must be approved before creating new orders (configurable in Settings).`,
        };
      }
      if (payload.requestedAreaSqFt <= 0) {
        return { ok: false, error: 'Required order area must be greater than zero.' };
      }
      if (payload.quoteRatePerSqFt < 0) {
        return { ok: false, error: 'Quote rate cannot be negative.' };
      }

      const calc = calculateOrderQuantities(payload.requestedAreaSqFt, design.boxCoverageSqFt, design.piecesPerBox);
      let result!: ProductionOrder;

      commit((draft) => {
        if (payload.id) {
          const idx = draft.orders.findIndex((o) => o.id === payload.id);
          if (idx === -1) return draft;
          const prev = draft.orders[idx];
          const updated: ProductionOrder = {
            ...prev,
            buyerId: payload.buyerId,
            designId: payload.designId,
            skuSnapshot: design.sku,
            designNameSnapshot: design.name,
            sizeSnapshot: design.size,
            finishSnapshot: design.finish,
            boxCoverageSnapshot: design.boxCoverageSqFt,
            piecesPerBoxSnapshot: design.piecesPerBox,
            grade: payload.grade,
            requestedAreaSqFt: payload.requestedAreaSqFt,
            requiredBoxes: calc.requiredBoxes,
            requiredPieces: calc.requiredPieces,
            allocatedCoverageSqFt: calc.allocatedCoverageSqFt,
            dueDate: payload.dueDate,
            priority: payload.priority,
            quoteRatePerSqFt: payload.quoteRatePerSqFt,
            estimatedOrderValueInr: round2(calc.allocatedCoverageSqFt * payload.quoteRatePerSqFt),
            notes: payload.notes,
            updatedAt: nowIso(),
            updatedBy: draft.activeUserName,
          };
          draft.orders[idx] = updated;
          result = updated;
          draft.activities.unshift(
            makeActivity(draft, 'Orders & Batch Planning', 'Updated', updated.refCode, `Updated order ${updated.refCode} (${updated.requiredBoxes} boxes).`, 'info', `/orders/${updated.id}`)
          );
        } else {
          const refCode = generateNextRefCode(
            draft.settings.numbering.orderPrefix,
            draft.orders.map((o) => o.refCode)
          );
          const created: ProductionOrder = {
            id: makeId('ord'),
            refCode,
            buyerId: payload.buyerId,
            designId: payload.designId,
            skuSnapshot: design.sku,
            designNameSnapshot: design.name,
            sizeSnapshot: design.size,
            finishSnapshot: design.finish,
            boxCoverageSnapshot: design.boxCoverageSqFt,
            piecesPerBoxSnapshot: design.piecesPerBox,
            grade: payload.grade,
            requestedAreaSqFt: payload.requestedAreaSqFt,
            requiredBoxes: calc.requiredBoxes,
            requiredPieces: calc.requiredPieces,
            allocatedCoverageSqFt: calc.allocatedCoverageSqFt,
            reservedBoxes: 0,
            dispatchedBoxes: 0,
            dueDate: payload.dueDate,
            priority: payload.priority,
            quoteRatePerSqFt: payload.quoteRatePerSqFt,
            estimatedOrderValueInr: round2(calc.allocatedCoverageSqFt * payload.quoteRatePerSqFt),
            status: 'confirmed',
            orderDate: payload.orderDate || todayIso(),
            notes: payload.notes,
            createdAt: nowIso(),
            updatedAt: nowIso(),
            createdBy: draft.activeUserName,
            updatedBy: draft.activeUserName,
          };
          draft.orders.unshift(created);
          result = created;
          draft.activities.unshift(
            makeActivity(
              draft,
              'Orders & Batch Planning',
              'Created',
              created.refCode,
              `New order for ${buyer.name}: ${created.requiredBoxes} boxes (${created.allocatedCoverageSqFt} sq.ft) of ${design.designCode}.`,
              'success',
              `/orders/${created.id}`
            )
          );
        }
        return draft;
      });

      get().pushToast({
        type: 'success',
        title: payload.id ? 'Order updated' : 'Order created',
        description: `${result.refCode} • ${result.requiredBoxes} boxes (${result.requiredPieces} pcs)`,
      });
      return { ok: true, data: result };
    },

    setOrderStatus: (id, status, note) => {
      commit((draft) => {
        const order = draft.orders.find((o) => o.id === id);
        if (!order) return draft;
        order.status = status;
        order.updatedAt = nowIso();
        order.updatedBy = draft.activeUserName;
        if (note) order.notes = note;
        draft.activities.unshift(
          makeActivity(
            draft,
            'Orders & Batch Planning',
            `Status: ${status}`,
            order.refCode,
            `Order ${order.refCode} moved to ${status.replace(/_/g, ' ')}.`,
            status === 'cancelled' || status === 'on_hold' ? 'warning' : 'info',
            `/orders/${order.id}`
          )
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Order status updated' });
      return { ok: true };
    },

    toggleArchiveOrder: (id) => {
      commit((draft) => {
        const order = draft.orders.find((o) => o.id === id);
        if (!order) return draft;
        order.archived = !order.archived;
        order.updatedAt = nowIso();
        order.updatedBy = draft.activeUserName;
        return draft;
      });
      return { ok: true };
    },

    reserveStockForOrder: (orderId, stockLotId, boxes) => {
      const db = get().db;
      const order = db.orders.find((o) => o.id === orderId);
      const lot = db.stockLots.find((s) => s.id === stockLotId);
      if (!order || !lot) return { ok: false, error: 'Order or stock lot not found.' };
      if (lot.status === 'held') return { ok: false, error: 'Cannot reserve held stock.' };
      if (lot.designId !== order.designId || lot.grade !== order.grade) {
        return { ok: false, error: 'Stock lot SKU and grade must match the order variant.' };
      }
      if (boxes <= 0 || boxes > lot.availableBoxes) {
        return { ok: false, error: `Only ${lot.availableBoxes} box(es) available in ${lot.refCode}.` };
      }
      const remainingNeed = Math.max(0, order.requiredBoxes - order.dispatchedBoxes - order.reservedBoxes);
      if (boxes > remainingNeed) {
        return { ok: false, error: `Order only needs ${remainingNeed} more box(es) reserved.` };
      }

      commit((draft) => {
        const o = draft.orders.find((x) => x.id === orderId)!;
        const s = draft.stockLots.find((x) => x.id === stockLotId)!;
        s.reservedBoxes += boxes;
        s.availableBoxes = Math.max(0, s.packedBoxes - s.reservedBoxes - s.dispatchedBoxes);
        s.availableCoverageSqFt = round2(s.availableBoxes * s.boxCoverageSqFt);
        s.status = deriveStockStatus(s);
        s.updatedAt = nowIso();
        s.updatedBy = draft.activeUserName;

        o.reservedBoxes += boxes;
        if (o.reservedBoxes + o.dispatchedBoxes >= o.requiredBoxes) {
          o.status = 'ready_for_dispatch';
        }
        o.updatedAt = nowIso();
        o.updatedBy = draft.activeUserName;

        draft.activities.unshift(
          makeActivity(
            draft,
            'Packing & Stock',
            'Reserved',
            s.refCode,
            `Reserved ${boxes} box(es) from ${s.refCode} for order ${o.refCode}.`,
            'success',
            `/stock/${s.id}`
          )
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Stock reserved', description: `${boxes} boxes reserved.` });
      return { ok: true };
    },

    saveBatch: (payload) => {
      const db = get().db;
      const design = db.designs.find((d) => d.id === payload.designId);
      const lot = db.materialLots.find((m) => m.id === payload.materialLotId);
      if (!design) return { ok: false, error: 'Select a valid design SKU.' };
      if (!lot) return { ok: false, error: 'Select a valid material lot.' };
      if (payload.plannedOutputPieces <= 0) return { ok: false, error: 'Planned output must be > 0 pieces.' };
      if (payload.actualOutputPieces < 0 || payload.issuedQty < 0) {
        return { ok: false, error: 'Quantities cannot be negative.' };
      }
      if (!payload.id && payload.issuedQty > lot.remainingQty) {
        return { ok: false, error: `Only ${lot.remainingQty} ${lot.unit} remaining in ${lot.lotCode}.` };
      }

      let result!: ProductionBatch;
      commit((draft) => {
        if (payload.id) {
          const idx = draft.batches.findIndex((b) => b.id === payload.id);
          if (idx === -1) return draft;
          const prev = draft.batches[idx];
          const updated: ProductionBatch = {
            ...prev,
            plannedOutputPieces: payload.plannedOutputPieces,
            actualOutputPieces: payload.actualOutputPieces,
            operatorName: payload.operatorName,
            shiftLabel: payload.shiftLabel,
            batchDate: payload.batchDate,
            expectedCompletionDate: payload.expectedCompletionDate,
            branchId: payload.branchId,
            notes: payload.notes,
            updatedAt: nowIso(),
            updatedBy: draft.activeUserName,
          };
          draft.batches[idx] = updated;
          result = updated;
          draft.activities.unshift(
            makeActivity(draft, 'Material & Batch Records', 'Updated', updated.batchCode, `Updated batch record ${updated.batchCode}.`, 'info', `/batches/${updated.id}`)
          );
        } else {
          const refCode = generateNextRefCode(
            draft.settings.numbering.batchPrefix,
            draft.batches.map((b) => b.batchCode)
          );
          const mat = draft.materialLots.find((m) => m.id === payload.materialLotId)!;
          const suppliedSnapshot = mat.remainingQty;
          if (payload.issuedQty > 0) {
            mat.issuedQty = round2(mat.issuedQty + payload.issuedQty);
            mat.remainingQty = round2(Math.max(0, mat.suppliedQty - mat.issuedQty));
            mat.status = mat.remainingQty <= 0 ? 'exhausted' : mat.remainingQty < mat.suppliedQty * 0.2 ? 'low' : 'active';
            mat.updatedAt = nowIso();
          }

          const created: ProductionBatch = {
            id: makeId('bch'),
            refCode,
            batchCode: refCode,
            designId: design.id,
            orderId: payload.orderId || undefined,
            skuSnapshot: design.sku,
            designNameSnapshot: design.name,
            materialLotId: mat.id,
            suppliedQty: suppliedSnapshot,
            issuedQty: payload.issuedQty,
            materialIssues:
              payload.issuedQty > 0
                ? [
                    {
                      id: makeId('mi'),
                      materialLotId: mat.id,
                      lotCodeSnapshot: mat.lotCode,
                      materialNameSnapshot: mat.materialName,
                      unit: mat.unit,
                      suppliedQtyAtEntry: suppliedSnapshot,
                      issuedQty: payload.issuedQty,
                      entryDate: payload.batchDate,
                    },
                  ]
                : [],
            plannedOutputPieces: payload.plannedOutputPieces,
            actualOutputPieces: payload.actualOutputPieces,
            piecesPerBoxSnapshot: design.piecesPerBox,
            boxCoverageSnapshot: design.boxCoverageSqFt,
            operatorName: payload.operatorName,
            shiftLabel: payload.shiftLabel,
            batchDate: payload.batchDate,
            expectedCompletionDate: payload.expectedCompletionDate,
            stage: payload.actualOutputPieces > 0 ? 'recorded' : payload.issuedQty > 0 ? 'material_issued' : 'planned',
            branchId: payload.branchId,
            inspectedPieces: 0,
            acceptedPieces: 0,
            rejectedPieces: 0,
            packedPieces: 0,
            notes: payload.notes,
            createdAt: nowIso(),
            updatedAt: nowIso(),
            createdBy: draft.activeUserName,
            updatedBy: draft.activeUserName,
          };
          draft.batches.unshift(created);

          if (payload.orderId) {
            const ord = draft.orders.find((o) => o.id === payload.orderId);
            if (ord) {
              ord.plannedBatchId = created.id;
              if (ord.status === 'confirmed' || ord.status === 'draft') {
                ord.status = 'batch_planned';
              }
              ord.updatedAt = nowIso();
            }
          }

          result = created;
          draft.activities.unshift(
            makeActivity(
              draft,
              'Material & Batch Records',
              'Created',
              created.batchCode,
              `Planned batch ${created.batchCode} (${created.plannedOutputPieces} pcs) for ${design.designCode}.`,
              'success',
              `/batches/${created.id}`
            )
          );
        }
        return draft;
      });
      get().pushToast({
        type: 'success',
        title: payload.id ? 'Batch updated' : 'Batch planned',
        description: result.batchCode,
      });
      return { ok: true, data: result };
    },

    issueMaterialToBatch: (batchId, materialLotId, issuedQty) => {
      const db = get().db;
      const mat = db.materialLots.find((m) => m.id === materialLotId);
      const batch = db.batches.find((b) => b.id === batchId);
      if (!mat || !batch) return { ok: false, error: 'Batch or material lot not found.' };
      if (issuedQty <= 0) return { ok: false, error: 'Issued quantity must be greater than zero.' };
      if (issuedQty > mat.remainingQty) {
        return { ok: false, error: `Insufficient lot balance. Only ${mat.remainingQty} ${mat.unit} available.` };
      }

      commit((draft) => {
        const m = draft.materialLots.find((x) => x.id === materialLotId)!;
        const b = draft.batches.find((x) => x.id === batchId)!;
        const suppliedSnap = m.remainingQty;
        m.issuedQty = round2(m.issuedQty + issuedQty);
        m.remainingQty = round2(Math.max(0, m.suppliedQty - m.issuedQty));
        m.status = m.remainingQty <= 0 ? 'exhausted' : m.remainingQty < m.suppliedQty * 0.2 ? 'low' : 'active';
        b.issuedQty = round2(b.issuedQty + issuedQty);
        b.materialIssues.push({
          id: makeId('mi'),
          materialLotId: m.id,
          lotCodeSnapshot: m.lotCode,
          materialNameSnapshot: m.materialName,
          unit: m.unit,
          suppliedQtyAtEntry: suppliedSnap,
          issuedQty,
          entryDate: todayIso(),
        });
        if (b.stage === 'planned') b.stage = 'material_issued';
        b.updatedAt = nowIso();
        b.updatedBy = draft.activeUserName;

        draft.activities.unshift(
          makeActivity(draft, 'Material & Batch Records', 'Material Issued', b.batchCode, `Issued ${issuedQty} ${m.unit} from ${m.lotCode}.`, 'info', `/batches/${b.id}`)
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Material issued to batch' });
      return { ok: true };
    },

    updateBatchStage: (batchId, stage, actualOutputPieces) => {
      commit((draft) => {
        const b = draft.batches.find((x) => x.id === batchId);
        if (!b) return draft;
        b.stage = stage;
        if (typeof actualOutputPieces === 'number' && actualOutputPieces >= 0) {
          b.actualOutputPieces = actualOutputPieces;
        }
        b.updatedAt = nowIso();
        b.updatedBy = draft.activeUserName;
        if (b.orderId && (stage === 'formed' || stage === 'recorded' || stage === 'inspection_pending')) {
          const o = draft.orders.find((x) => x.id === b.orderId);
          if (o && (o.status === 'batch_planned' || o.status === 'confirmed')) {
            o.status = 'in_production';
            o.updatedAt = nowIso();
          }
        }
        draft.activities.unshift(
          makeActivity(draft, 'Material & Batch Records', `Stage: ${stage}`, b.batchCode, `Batch ${b.batchCode} moved to ${stage.replace(/_/g, ' ')}.`, 'info', `/batches/${b.id}`)
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Batch stage updated' });
      return { ok: true };
    },

    saveInspection: (payload) => {
      const db = get().db;
      const batch = db.batches.find((b) => b.id === payload.batchId);
      if (!batch) return { ok: false, error: 'Select a valid production batch.' };
      const totals = calculateInspectionTotals(payload);
      if (payload.inspectedPieces <= 0) {
        return { ok: false, error: 'Inspected pieces must be greater than zero.' };
      }
      if (db.settings.rules.enforceStrictReconciliation && !totals.isReconciled) {
        return {
          ok: false,
          error: `Accepted (${totals.acceptedPieces}) + Rejected (${totals.rejectedPieces}) + Rework (${totals.reworkPieces}) must equal Inspected (${payload.inspectedPieces}). Variance: ${totals.variancePieces} pcs.`,
        };
      }
      if (totals.accountedPieces > payload.inspectedPieces) {
        return { ok: false, error: 'Accepted + rejected + rework cannot exceed total inspected pieces.' };
      }

      let result!: InspectionRecord;
      commit((draft) => {
        const b = draft.batches.find((x) => x.id === payload.batchId)!;
        if (payload.id) {
          const idx = draft.inspections.findIndex((i) => i.id === payload.id);
          if (idx === -1) return draft;
          const prev = draft.inspections[idx];
          const updated: InspectionRecord = {
            ...prev,
            ...payload,
            updatedAt: nowIso(),
            updatedBy: draft.activeUserName,
          };
          draft.inspections[idx] = updated;
          result = updated;
        } else {
          const refCode = generateNextRefCode(
            draft.settings.numbering.inspectionPrefix,
            draft.inspections.map((i) => i.refCode)
          );
          const created: InspectionRecord = {
            id: makeId('ins'),
            refCode,
            batchId: b.id,
            batchCodeSnapshot: b.batchCode,
            designId: b.designId,
            skuSnapshot: b.skuSnapshot,
            inspectionDate: payload.inspectionDate,
            inspectedPieces: payload.inspectedPieces,
            grades: payload.grades,
            rejectedPieces: payload.rejectedPieces,
            reworkPieces: payload.reworkPieces,
            rejectReason: payload.rejectReason,
            reviewerName: payload.reviewerName,
            status:
              totals.rejectRatePct > draft.settings.rules.maxAllowedRejectPctWarning ? 'held' : 'pending',
            visualCheckLabel: payload.visualCheckLabel || 'Manual visual sort logged (Demo)',
            shadeGroupLabel: payload.shadeGroupLabel,
            postedToPacking: false,
            notes: payload.notes,
            createdAt: nowIso(),
            updatedAt: nowIso(),
            createdBy: draft.activeUserName,
            updatedBy: draft.activeUserName,
          };
          draft.inspections.unshift(created);
          b.inspectedPieces += payload.inspectedPieces;
          if (b.stage !== 'completed') b.stage = 'inspection_pending';
          b.updatedAt = nowIso();
          result = created;
          draft.activities.unshift(
            makeActivity(
              draft,
              'Inspection & Grading',
              created.status === 'held' ? 'Auto-Held' : 'Logged',
              created.refCode,
              `Inspected ${created.inspectedPieces} pcs for ${b.batchCode} (Reject rate: ${totals.rejectRatePct}%).`,
              created.status === 'held' ? 'warning' : 'info',
              `/inspections/${created.id}`
            )
          );
        }
        return draft;
      });
      get().pushToast({
        type: result.status === 'held' ? 'warning' : 'success',
        title: result.status === 'held' ? 'Inspection logged & held' : 'Inspection logged',
        description: `${result.refCode} • ${totals.yieldRatePct}% accepted`,
      });
      return { ok: true, data: result };
    },

    setInspectionStatus: (id, status, note) => {
      commit((draft) => {
        const ins = draft.inspections.find((i) => i.id === id);
        if (!ins) return draft;
        const prevStatus = ins.status;
        ins.status = status;
        ins.updatedAt = nowIso();
        ins.updatedBy = draft.activeUserName;
        if (note) ins.notes = note;

        const batch = draft.batches.find((b) => b.id === ins.batchId);
        if (batch && status === 'approved' && prevStatus !== 'approved') {
          const accepted = ins.grades.reduce((a, g) => a + g.acceptedPieces, 0);
          batch.acceptedPieces += accepted;
          batch.rejectedPieces += ins.rejectedPieces;
          batch.stage = 'completed';
          batch.updatedAt = nowIso();
        } else if (batch && status === 'held') {
          batch.stage = 'on_hold';
          batch.updatedAt = nowIso();
        }

        draft.activities.unshift(
          makeActivity(
            draft,
            'Inspection & Grading',
            `Decision: ${status}`,
            ins.refCode,
            `Inspection ${ins.refCode} marked as ${status.replace('_', ' ')}.`,
            status === 'approved' ? 'success' : status === 'rejected' ? 'danger' : 'warning',
            `/inspections/${ins.id}`
          )
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: `Inspection marked ${status.replace('_', ' ')}` });
      return { ok: true };
    },

    packFromInspection: (payload) => {
      const db = get().db;
      const ins = db.inspections.find((i) => i.id === payload.inspectionId);
      if (!ins) return { ok: false, error: 'Inspection record not found.' };
      if (ins.status !== 'approved') {
        return { ok: false, error: 'Only approved inspections can be released to Packing & Stock.' };
      }
      const batch = db.batches.find((b) => b.id === ins.batchId);
      if (!batch) return { ok: false, error: 'Linked batch not found.' };
      const gradeEntry = ins.grades.find((g) => g.grade === payload.grade);
      const alreadyPackedForGrade = db.stockLots
        .filter((s) => s.inspectionId === ins.id && s.grade === payload.grade)
        .reduce((acc, s) => acc + s.totalPackedPieces, 0);
      const maxPackable = (gradeEntry?.acceptedPieces ?? 0) - alreadyPackedForGrade;

      if (payload.piecesToPack <= 0) return { ok: false, error: 'Pieces to pack must be > 0.' };
      if (payload.piecesToPack > maxPackable) {
        return { ok: false, error: `Only ${maxPackable} ${payload.grade} piece(s) remain unpacked from ${ins.refCode}.` };
      }

      const split = calculatePackingSplit(payload.piecesToPack, batch.piecesPerBoxSnapshot, batch.boxCoverageSnapshot);
      let result!: StockLot;

      commit((draft) => {
        const refCode = generateNextRefCode(
          draft.settings.numbering.stockPrefix,
          draft.stockLots.map((s) => s.refCode)
        );
        const created: StockLot = {
          id: makeId('stk'),
          refCode,
          batchId: batch.id,
          batchCodeSnapshot: batch.batchCode,
          inspectionId: ins.id,
          designId: batch.designId,
          skuSnapshot: batch.skuSnapshot,
          designNameSnapshot: batch.designNameSnapshot,
          grade: payload.grade,
          piecesPerBox: batch.piecesPerBoxSnapshot,
          boxCoverageSqFt: batch.boxCoverageSnapshot,
          totalPackedPieces: payload.piecesToPack,
          packedBoxes: split.packedBoxes,
          loosePieces: split.loosePieces,
          reservedBoxes: 0,
          dispatchedBoxes: 0,
          availableBoxes: split.packedBoxes,
          totalCoverageSqFt: split.totalCoverageSqFt,
          availableCoverageSqFt: split.boxAreaSqFt,
          palletCode: payload.palletCode.trim() || 'PLT-NEW',
          locationCode: payload.locationCode.trim() || 'Bay A1-R1',
          shadeGroupLabel: ins.shadeGroupLabel,
          packedDate: payload.packedDate || todayIso(),
          packedBy: draft.activeUserName,
          status: 'available',
          notes: payload.notes,
          createdAt: nowIso(),
          updatedAt: nowIso(),
          createdBy: draft.activeUserName,
          updatedBy: draft.activeUserName,
        };
        draft.stockLots.unshift(created);

        const dIns = draft.inspections.find((x) => x.id === ins.id)!;
        const dBatch = draft.batches.find((x) => x.id === batch.id)!;
        dBatch.packedPieces += payload.piecesToPack;
        dBatch.updatedAt = nowIso();

        const totalAccepted = dIns.grades.reduce((acc, g) => acc + g.acceptedPieces, 0);
        const totalPackedForIns = draft.stockLots
          .filter((s) => s.inspectionId === ins.id)
          .reduce((acc, s) => acc + s.totalPackedPieces, 0);
        if (totalPackedForIns >= totalAccepted) {
          dIns.postedToPacking = true;
        }

        result = created;
        draft.activities.unshift(
          makeActivity(
            draft,
            'Packing & Stock',
            'Packed',
            created.refCode,
            `Packed ${created.packedBoxes} box(es) + ${created.loosePieces} loose pcs of ${created.grade} on ${created.palletCode}.`,
            'success',
            `/stock/${created.id}`
          )
        );
        return draft;
      });
      get().pushToast({
        type: 'success',
        title: 'Stock lot packed',
        description: `${result.refCode} • ${result.packedBoxes} boxes + ${result.loosePieces} loose pcs`,
      });
      return { ok: true, data: result };
    },

    updateStockLotLocation: (id, locationCode, palletCode, status) => {
      commit((draft) => {
        const s = draft.stockLots.find((x) => x.id === id);
        if (!s) return draft;
        s.locationCode = locationCode;
        s.palletCode = palletCode;
        if (status) {
          s.status = status === 'held' ? 'held' : deriveStockStatus({ ...s, status: 'available' });
        }
        s.updatedAt = nowIso();
        s.updatedBy = draft.activeUserName;
        draft.activities.unshift(
          makeActivity(draft, 'Packing & Stock', 'Updated Yard', s.refCode, `Moved ${s.refCode} to ${locationCode} (${palletCode}).`, 'info', `/stock/${s.id}`)
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Stock location updated' });
      return { ok: true };
    },

    createDispatch: (payload) => {
      const db = get().db;
      const order = db.orders.find((o) => o.id === payload.orderId);
      const lot = db.stockLots.find((s) => s.id === payload.stockLotId);
      const buyer = db.buyers.find((b) => b.id === payload.buyerId);
      if (!order || !lot || !buyer) return { ok: false, error: 'Select valid buyer, order and stock lot.' };
      const design = db.designs.find((d) => d.id === lot.designId);
      if (!design) return { ok: false, error: 'Linked design missing.' };
      if (lot.status === 'held') return { ok: false, error: 'Cannot dispatch from a held stock lot.' };
      if (lot.designId !== order.designId || lot.grade !== order.grade) {
        return { ok: false, error: `Exact variant/grade required: order expects ${order.skuSnapshot} (${order.grade}).` };
      }
      if (payload.boxes <= 0) return { ok: false, error: 'Dispatch boxes must be greater than zero.' };

      const maxFromLot = lot.availableBoxes + Math.min(lot.reservedBoxes, order.reservedBoxes);
      if (payload.boxes > maxFromLot) {
        return { ok: false, error: `Only ${maxFromLot} box(es) can be allocated from ${lot.refCode}.` };
      }
      const orderRemaining = Math.max(0, order.requiredBoxes - order.dispatchedBoxes);
      if (payload.boxes > orderRemaining) {
        return { ok: false, error: `Order only has ${orderRemaining} box(es) remaining to dispatch.` };
      }
      if (!db.settings.rules.allowPartialDispatch && payload.boxes < orderRemaining) {
        return { ok: false, error: 'Partial dispatch is disabled in Settings.' };
      }

      const fin = calculateDispatchFinancials(
        payload.boxes,
        lot.boxCoverageSqFt,
        payload.ratePerSqFt,
        design.estimatedUnitCostPerSqFt,
        payload.discountPercent,
        0,
        0
      );

      let result!: DispatchRecord;
      commit((draft) => {
        const refCode = generateNextRefCode(
          draft.settings.numbering.dispatchPrefix,
          draft.dispatches.map((d) => d.refCode)
        );
        const invoiceNo = generateNextRefCode(
          draft.settings.numbering.invoicePrefix,
          draft.dispatches.map((d) => d.invoiceNo)
        );

        const created: DispatchRecord = {
          id: makeId('dsp'),
          refCode,
          buyerId: buyer.id,
          orderId: order.id,
          stockLotId: lot.id,
          designId: design.id,
          skuSnapshot: lot.skuSnapshot,
          gradeSnapshot: lot.grade,
          boxes: payload.boxes,
          boxCoverageSnapshot: lot.boxCoverageSqFt,
          coverageSqFt: fin.coverageSqFt,
          ratePerSqFt: payload.ratePerSqFt,
          estimatedUnitCostPerSqFt: design.estimatedUnitCostPerSqFt,
          grossAmountInr: fin.grossAmountInr,
          discountPercent: payload.discountPercent,
          netAmountInr: fin.netAmountInr,
          costAmountInr: fin.costAmountInr,
          grossMarginInr: fin.grossMarginInr,
          dispatchDate: payload.dispatchDate,
          expectedDeliveryDate: payload.expectedDeliveryDate,
          vehicleLabel: payload.vehicleLabel || 'Demo Carrier',
          invoiceNo,
          invoiceStatus: 'posted',
          payments: [],
          paidAmountInr: 0,
          returns: [],
          returnedBoxes: 0,
          returnedCreditInr: 0,
          balanceDueInr: fin.netAmountInr,
          status: 'dispatched',
          notes: payload.notes,
          createdAt: nowIso(),
          updatedAt: nowIso(),
          createdBy: draft.activeUserName,
          updatedBy: draft.activeUserName,
        };
        draft.dispatches.unshift(created);

        // Update stock lot atomically (consume reserved first, then available)
        const s = draft.stockLots.find((x) => x.id === lot.id)!;
        const o = draft.orders.find((x) => x.id === order.id)!;
        const consumeReserved = Math.min(s.reservedBoxes, o.reservedBoxes, payload.boxes);
        s.reservedBoxes = Math.max(0, s.reservedBoxes - consumeReserved);
        s.dispatchedBoxes += payload.boxes;
        s.availableBoxes = Math.max(0, s.packedBoxes - s.reservedBoxes - s.dispatchedBoxes);
        s.availableCoverageSqFt = round2(s.availableBoxes * s.boxCoverageSqFt);
        s.status = deriveStockStatus(s);
        s.updatedAt = nowIso();

        o.reservedBoxes = Math.max(0, o.reservedBoxes - consumeReserved);
        o.dispatchedBoxes += payload.boxes;
        o.status = o.dispatchedBoxes >= o.requiredBoxes ? 'dispatched' : 'partially_dispatched';
        o.updatedAt = nowIso();

        result = created;
        draft.activities.unshift(
          makeActivity(
            draft,
            'Distributor Sales & Dispatch',
            'Dispatched',
            created.refCode,
            `Dispatched ${created.boxes} boxes (${created.coverageSqFt} sq.ft) to ${buyer.name} • Invoice ${invoiceNo}.`,
            'success',
            `/dispatch/${created.id}`
          )
        );
        return draft;
      });

      get().pushToast({
        type: 'success',
        title: 'Dispatch created',
        description: `${result.refCode} • ${result.invoiceNo} posted`,
      });
      return { ok: true, data: result };
    },

    updateDispatchStatus: (id, status) => {
      commit((draft) => {
        const dsp = draft.dispatches.find((d) => d.id === id);
        if (!dsp) return draft;
        dsp.status = status;
        dsp.updatedAt = nowIso();
        dsp.updatedBy = draft.activeUserName;
        draft.activities.unshift(
          makeActivity(draft, 'Distributor Sales & Dispatch', `Status: ${status}`, dsp.refCode, `Dispatch ${dsp.refCode} updated to ${status.replace('_', ' ')}.`, 'info', `/dispatch/${dsp.id}`)
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Dispatch status updated' });
      return { ok: true };
    },

    recordPayment: (dispatchId, payload) => {
      const dsp = get().db.dispatches.find((d) => d.id === dispatchId);
      if (!dsp) return { ok: false, error: 'Dispatch not found.' };
      if (payload.amountInr <= 0) return { ok: false, error: 'Payment amount must be > 0.' };
      if (payload.amountInr > dsp.balanceDueInr + 0.01) {
        return { ok: false, error: `Amount exceeds remaining balance due (₹${dsp.balanceDueInr}).` };
      }

      commit((draft) => {
        const d = draft.dispatches.find((x) => x.id === dispatchId)!;
        d.payments.push({
          id: makeId('pay'),
          date: payload.date,
          amountInr: round2(payload.amountInr),
          method: payload.method,
          referenceNote: payload.referenceNote || 'DEMO-RECEIPT',
          recordedBy: draft.activeUserName,
        });
        d.paidAmountInr = round2(d.payments.reduce((a, p) => a + p.amountInr, 0));
        d.balanceDueInr = round2(Math.max(0, d.netAmountInr - d.returnedCreditInr - d.paidAmountInr));
        d.invoiceStatus = deriveInvoiceStatus(d);
        d.updatedAt = nowIso();

        draft.activities.unshift(
          makeActivity(draft, 'Distributor Sales & Dispatch', 'Payment Recorded', d.invoiceNo, `Recorded demo payment of ₹${payload.amountInr} via ${payload.method}.`, 'success', `/dispatch/${d.id}`)
        );
        return draft;
      });
      get().pushToast({ type: 'success', title: 'Payment entry recorded (Demo)' });
      return { ok: true };
    },

    recordReturn: (dispatchId, payload) => {
      const dsp = get().db.dispatches.find((d) => d.id === dispatchId);
      if (!dsp) return { ok: false, error: 'Dispatch not found.' };
      const maxReturnable = Math.max(0, dsp.boxes - dsp.returnedBoxes);
      if (payload.boxes <= 0 || payload.boxes > maxReturnable) {
        return { ok: false, error: `Return boxes must be between 1 and ${maxReturnable}.` };
      }

      commit((draft) => {
        const d = draft.dispatches.find((x) => x.id === dispatchId)!;
        d.returns.push({
          id: makeId('ret'),
          date: payload.date,
          boxes: payload.boxes,
          reason: payload.reason,
          disposition: payload.disposition,
          creditAmountInr: round2(Math.max(0, payload.creditAmountInr)),
          recordedBy: draft.activeUserName,
        });
        d.returnedBoxes = d.returns.reduce((a, r) => a + r.boxes, 0);
        d.returnedCreditInr = round2(d.returns.reduce((a, r) => a + r.creditAmountInr, 0));
        d.balanceDueInr = round2(Math.max(0, d.netAmountInr - d.returnedCreditInr - d.paidAmountInr));
        d.invoiceStatus = deriveInvoiceStatus(d);
        if (d.returnedBoxes >= d.boxes) d.status = 'returned';
        d.updatedAt = nowIso();

        // If restocked, return boxes to stock lot atomically
        if (payload.disposition === 'restocked') {
          const s = draft.stockLots.find((x) => x.id === d.stockLotId);
          if (s) {
            s.dispatchedBoxes = Math.max(0, s.dispatchedBoxes - payload.boxes);
            s.availableBoxes = Math.max(0, s.packedBoxes - s.reservedBoxes - s.dispatchedBoxes);
            s.availableCoverageSqFt = round2(s.availableBoxes * s.boxCoverageSqFt);
            s.status = deriveStockStatus(s);
            s.updatedAt = nowIso();
          }
        }

        draft.activities.unshift(
          makeActivity(
            draft,
            'Distributor Sales & Dispatch',
            'Return Logged',
            d.refCode,
            `Logged return of ${payload.boxes} box(es) (${payload.disposition}) with ₹${payload.creditAmountInr} credit.`,
            'warning',
            `/dispatch/${d.id}`
          )
        );
        return draft;
      });
      get().pushToast({ type: 'warning', title: 'Return disposition recorded' });
      return { ok: true };
    },

    voidDispatch: (dispatchId) => {
      const dsp = get().db.dispatches.find((d) => d.id === dispatchId);
      if (!dsp || dsp.invoiceStatus === 'voided') return { ok: false, error: 'Dispatch already voided or missing.' };
      if (dsp.paidAmountInr > 0) return { ok: false, error: 'Cannot void a dispatch with recorded payments.' };

      commit((draft) => {
        const d = draft.dispatches.find((x) => x.id === dispatchId)!;
        d.status = 'cancelled';
        d.invoiceStatus = 'voided';
        d.balanceDueInr = 0;
        d.updatedAt = nowIso();

        const s = draft.stockLots.find((x) => x.id === d.stockLotId);
        if (s) {
          s.dispatchedBoxes = Math.max(0, s.dispatchedBoxes - d.boxes);
          s.availableBoxes = Math.max(0, s.packedBoxes - s.reservedBoxes - s.dispatchedBoxes);
          s.availableCoverageSqFt = round2(s.availableBoxes * s.boxCoverageSqFt);
          s.status = deriveStockStatus(s);
        }
        const o = draft.orders.find((x) => x.id === d.orderId);
        if (o) {
          o.dispatchedBoxes = Math.max(0, o.dispatchedBoxes - d.boxes);
          o.status = o.dispatchedBoxes > 0 ? 'partially_dispatched' : 'confirmed';
        }
        draft.activities.unshift(
          makeActivity(draft, 'Distributor Sales & Dispatch', 'Reversed / Voided', d.refCode, `Reversed dispatch ${d.refCode} and returned ${d.boxes} boxes to stock.`, 'danger', `/dispatch/${d.id}`)
        );
        return draft;
      });
      get().pushToast({ type: 'warning', title: 'Dispatch reversed', description: 'Stock and order counts restored.' });
      return { ok: true };
    },
  };
});
