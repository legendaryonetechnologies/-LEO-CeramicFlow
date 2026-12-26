import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ClipboardCheck, Download, Plus, Search } from 'lucide-react';
import { useCeramicStore } from '../store/useCeramicStore';
import { BatchStage } from '../types/domain';
import { getBatchYieldPct } from '../utils/calculations';
import { exportToCsv, exportToExcel } from '../utils/exports';
import { formatDate, formatNumber, todayIso } from '../utils/format';
import { getPermissions } from '../utils/permissions';
import {
  Button,
  Card,
  CommentsPanel,
  DemoNotice,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/common/ui';

export const BatchesPage: React.FC = () => {
  const { id } = useParams();
  if (id) return <BatchDetailView id={id} />;
  return <BatchesListView />;
};

const BatchesListView: React.FC = () => {
  const { db, saveBatch, saveMaterialLot, pushToast } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'batches');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<'batches' | 'materials'>('batches');
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [matModalOpen, setMatModalOpen] = useState(false);
  const [preselectedOrderId, setPreselectedOrderId] = useState('');

  useEffect(() => {
    const orderId = searchParams.get('newForOrder');
    if (orderId && perms.canCreate) {
      setPreselectedOrderId(orderId);
      setBatchModalOpen(true);
      searchParams.delete('newForOrder');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, perms.canCreate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.batches
      .filter((b) => (stageFilter === 'all' ? true : b.stage === stageFilter))
      .filter((b) => {
        if (!q) return true;
        const mat = db.materialLots.find((m) => m.id === b.materialLotId)?.lotCode ?? '';
        return [b.batchCode, b.skuSnapshot, b.designNameSnapshot, b.operatorName, mat].some((v) =>
          v.toLowerCase().includes(q)
        );
      });
  }, [db.batches, db.materialLots, query, stageFilter]);

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = [
      'Batch Code',
      'Design',
      'SKU',
      'Material Lot',
      'Issued Qty',
      'Planned Pcs',
      'Actual Pcs',
      'Operator',
      'Date',
      'Stage',
    ];
    const rows = filtered.map((b) => [
      b.batchCode,
      b.designNameSnapshot,
      b.skuSnapshot,
      db.materialLots.find((m) => m.id === b.materialLotId)?.lotCode ?? '',
      b.issuedQty,
      b.plannedOutputPieces,
      b.actualOutputPieces,
      b.operatorName,
      b.batchDate,
      b.stage,
    ]);
    if (kind === 'csv') exportToCsv('LEO-CeramicFlow-Batches', headers, rows);
    else exportToExcel('LEO-CeramicFlow-Batches', 'Batches', headers, rows);
    pushToast({ type: 'success', title: `Exported ${filtered.length} batch record(s)` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Material & Batch Records"
        subtitle="Manual input/output batch logbook and material lot balance ledger."
        actions={
          <>
            {perms.canExport && (
              <Button variant="secondary" size="sm" onClick={() => handleExport('csv')}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {perms.canCreate && (
              <Button variant="secondary" size="sm" onClick={() => setMatModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Material Lot
              </Button>
            )}
            {perms.canCreate && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setPreselectedOrderId('');
                  setBatchModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Plan Batch
              </Button>
            )}
          </>
        }
      />

      <DemoNotice>
        <strong>Record-Keeping Only:</strong> This module stores manually entered fictional quantity labels. It does not contain kiln operating instructions, chemical recipes, temperatures, or manufacturing procedure guidance.
      </DemoNotice>

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search batch code, SKU, operator, lot..." className="pl-9" />
          </div>
          {tab === 'batches' && (
            <Select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="w-44">
              <option value="all">All Stages</option>
              <option value="planned">Planned</option>
              <option value="material_issued">Material Issued</option>
              <option value="formed">Formed</option>
              <option value="recorded">Recorded</option>
              <option value="inspection_pending">Inspection Pending</option>
              <option value="completed">Completed</option>
              <option value="on_hold">On Hold</option>
            </Select>
          )}
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-0.5 ml-auto">
            <button
              type="button"
              onClick={() => setTab('batches')}
              className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${tab === 'batches' ? 'bg-[var(--bg-surface)] text-[#c2593f] shadow-xs' : 'text-[var(--text-muted)]'}`}
            >
              Batches ({db.batches.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('materials')}
              className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${tab === 'materials' ? 'bg-[var(--bg-surface)] text-[#c2593f] shadow-xs' : 'text-[var(--text-muted)]'}`}
            >
              Material Lots ({db.materialLots.length})
            </button>
          </div>
        </div>
      </Card>

      {tab === 'materials' ? (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="px-4 py-3">Lot Code / Material Label</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Supplier (Demo)</th>
                  <th className="px-4 py-3 text-right">Supplied</th>
                  <th className="px-4 py-3 text-right">Issued</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {db.materialLots.map((m) => (
                  <tr key={m.id} className="hover:bg-[var(--bg-surface-muted)]">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-[#c2593f]">{m.lotCode}</div>
                      <div className="font-medium text-[var(--text-primary)]">{m.materialName}</div>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{m.category}</td>
                    <td className="px-4 py-3">{m.supplierLabel}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatNumber(m.suppliedQty)} {m.unit}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatNumber(m.issuedQty)} {m.unit}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{formatNumber(m.remainingQty)} {m.unit}</td>
                    <td className="px-4 py-3"><StatusBadge status={m.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="px-4 py-3">Batch Code / Design</th>
                  <th className="px-4 py-3">Material Lot</th>
                  <th className="px-4 py-3 text-right">Issued Qty</th>
                  <th className="px-4 py-3 text-right">Planned / Actual Pcs</th>
                  <th className="px-4 py-3">Operator & Shift</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((b) => {
                  const mat = db.materialLots.find((m) => m.id === b.materialLotId);
                  return (
                    <tr key={b.id} className="hover:bg-[var(--bg-surface-muted)]">
                      <td className="px-4 py-3">
                        <Link to={`/batches/${b.id}`} className="font-mono font-semibold text-[#c2593f] hover:underline">
                          {b.batchCode}
                        </Link>
                        <div className="font-medium text-[var(--text-primary)]">{b.designNameSnapshot}</div>
                        <div className="text-[10.5px] font-mono text-[var(--text-muted)]">{b.skuSnapshot}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">{mat?.lotCode ?? '—'}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(b.issuedQty)} {mat?.unit ?? ''}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className="font-semibold">{formatNumber(b.actualOutputPieces)}</span>
                        <span className="text-[var(--text-muted)]"> / {formatNumber(b.plannedOutputPieces)}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div>{b.operatorName}</div>
                        <div className="text-[10.5px] text-[var(--text-muted)]">{b.shiftLabel}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDate(b.batchDate)}</td>
                      <td className="px-4 py-3"><StatusBadge status={b.stage} /></td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="xs" onClick={() => navigate(`/batches/${b.id}`)}>
                          Open
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <NewBatchModal
        open={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        preselectedOrderId={preselectedOrderId}
        onSave={(payload) => {
          const res = saveBatch(payload);
          if (res.ok) setBatchModalOpen(false);
          return res;
        }}
      />

      <NewMaterialLotModal
        open={matModalOpen}
        onClose={() => setMatModalOpen(false)}
        onSave={(payload) => {
          const res = saveMaterialLot(payload);
          if (res.ok) setMatModalOpen(false);
          return res;
        }}
      />
    </div>
  );
};

const NewBatchModal: React.FC<{
  open: boolean;
  onClose: () => void;
  preselectedOrderId?: string;
  onSave: (p: Parameters<ReturnType<typeof useCeramicStore.getState>['saveBatch']>[0]) => { ok: boolean; error?: string };
}> = ({ open, onClose, preselectedOrderId, onSave }) => {
  const { db } = useCeramicStore();
  const [orderId, setOrderId] = useState(preselectedOrderId ?? '');
  const [designId, setDesignId] = useState(db.designs.find((d) => !d.archived)?.id ?? '');
  const [materialLotId, setMaterialLotId] = useState(db.materialLots[0]?.id ?? '');
  const [issuedQty, setIssuedQty] = useState(500);
  const [plannedOutputPieces, setPlannedOutputPieces] = useState(600);
  const [actualOutputPieces, setActualOutputPieces] = useState(0);
  const [operatorName, setOperatorName] = useState('Ramesh Babu');
  const [shiftLabel, setShiftLabel] = useState(db.settings.dictionaries.shiftLabels[0]);
  const [batchDate, setBatchDate] = useState(todayIso());
  const [expectedCompletionDate, setExpectedCompletionDate] = useState('2027-01-06');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && preselectedOrderId) {
      const ord = db.orders.find((o) => o.id === preselectedOrderId);
      if (ord) {
        setOrderId(ord.id);
        setDesignId(ord.designId);
        setPlannedOutputPieces(ord.requiredPieces);
      }
    }
    if (open) setError('');
  }, [open, preselectedOrderId, db.orders]);

  const mat = db.materialLots.find((m) => m.id === materialLotId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSave({
      orderId: orderId || undefined,
      designId,
      materialLotId,
      issuedQty: Number(issuedQty),
      plannedOutputPieces: Number(plannedOutputPieces),
      actualOutputPieces: Number(actualOutputPieces),
      operatorName,
      shiftLabel,
      batchDate,
      expectedCompletionDate,
      branchId: db.settings.branches[0]?.id ?? 'br_erode',
      notes,
    });
    if (!res.ok) setError(res.error ?? 'Could not save batch.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Plan Production Batch"
      subtitle="Manual quantity logbook entry linked to a design SKU and material lot."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit}>Save Batch</Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Link Buyer Order (Optional)">
            <Select
              value={orderId}
              onChange={(e) => {
                setOrderId(e.target.value);
                const ord = db.orders.find((o) => o.id === e.target.value);
                if (ord) {
                  setDesignId(ord.designId);
                  setPlannedOutputPieces(ord.requiredPieces);
                }
              }}
            >
              <option value="">Standalone Stock Batch</option>
              {db.orders
                .filter((o) => !['dispatched', 'cancelled', 'archived'].includes(o.status))
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.refCode} — {o.designNameSnapshot} ({o.requiredPieces} pcs)
                  </option>
                ))}
            </Select>
          </FormField>
          <FormField label="Design / SKU" required>
            <Select value={designId} onChange={(e) => setDesignId(e.target.value)}>
              {db.designs.filter((d) => !d.archived).map((d) => (
                <option key={d.id} value={d.id}>{d.designCode} — {d.name}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Primary Material Lot" required hint={mat ? `Remaining: ${mat.remainingQty} ${mat.unit}` : undefined}>
            <Select value={materialLotId} onChange={(e) => setMaterialLotId(e.target.value)}>
              {db.materialLots.map((m) => (
                <option key={m.id} value={m.id}>{m.lotCode} — {m.materialName} ({m.remainingQty} {m.unit})</option>
              ))}
            </Select>
          </FormField>
          <FormField label={`Issued Qty (${mat?.unit ?? 'units'})`}>
            <Input type="number" min="0" value={issuedQty} onChange={(e) => setIssuedQty(Number(e.target.value))} />
          </FormField>
          <FormField label="Planned Output (Pieces)" required>
            <Input type="number" min="1" value={plannedOutputPieces} onChange={(e) => setPlannedOutputPieces(Number(e.target.value))} />
          </FormField>
          <FormField label="Actual Output Logged (Pieces)">
            <Input type="number" min="0" value={actualOutputPieces} onChange={(e) => setActualOutputPieces(Number(e.target.value))} />
          </FormField>
          <FormField label="Operator Name">
            <Input value={operatorName} onChange={(e) => setOperatorName(e.target.value)} />
          </FormField>
          <FormField label="Shift Label">
            <Select value={shiftLabel} onChange={(e) => setShiftLabel(e.target.value)}>
              {db.settings.dictionaries.shiftLabels.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Batch Date"><Input type="date" value={batchDate} onChange={(e) => setBatchDate(e.target.value)} /></FormField>
          <FormField label="Expected Completion"><Input type="date" value={expectedCompletionDate} onChange={(e) => setExpectedCompletionDate(e.target.value)} /></FormField>
        </div>
        <FormField label="Manual Log Notes">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
};

const NewMaterialLotModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSave: (p: Parameters<ReturnType<typeof useCeramicStore.getState>['saveMaterialLot']>[0]) => { ok: boolean; error?: string };
}> = ({ open, onClose, onSave }) => {
  const [lotCode, setLotCode] = useState('LOT-BODY-2612');
  const [materialName, setMaterialName] = useState('Body Mix Lot Label');
  const [category, setCategory] = useState<'Base Body Mix (Label)' | 'Surface Glaze (Label)' | 'Pigment Shade (Label)' | 'Packing Carton'>('Base Body Mix (Label)');
  const [supplierLabel, setSupplierLabel] = useState('Deccan Mineral Supplies (Demo)');
  const [unit, setUnit] = useState<'kg' | 'litres' | 'cartons' | 'units'>('kg');
  const [suppliedQty, setSuppliedQty] = useState(5000);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSave({
      lotCode,
      materialName,
      category,
      supplierLabel,
      unit,
      suppliedQty: Number(suppliedQty),
      issuedQty: 0,
      receivedDate: todayIso(),
    });
    if (!res.ok) setError(res.error ?? 'Failed to add lot.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Register Material Lot"
      subtitle="Manual fictional inventory label entry."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit}>Save Lot</Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Lot Code" required><Input value={lotCode} onChange={(e) => setLotCode(e.target.value.toUpperCase())} /></FormField>
          <FormField label="Category">
            <Select value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
              <option>Base Body Mix (Label)</option>
              <option>Surface Glaze (Label)</option>
              <option>Pigment Shade (Label)</option>
              <option>Packing Carton</option>
            </Select>
          </FormField>
          <FormField label="Material Label" className="col-span-2" required><Input value={materialName} onChange={(e) => setMaterialName(e.target.value)} /></FormField>
          <FormField label="Supplier (Demo)"><Input value={supplierLabel} onChange={(e) => setSupplierLabel(e.target.value)} /></FormField>
          <FormField label="Unit">
            <Select value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}>
              <option value="kg">kg</option>
              <option value="litres">litres</option>
              <option value="cartons">cartons</option>
              <option value="units">units</option>
            </Select>
          </FormField>
          <FormField label="Supplied Qty"><Input type="number" min="1" value={suppliedQty} onChange={(e) => setSuppliedQty(Number(e.target.value))} /></FormField>
        </div>
      </form>
    </Modal>
  );
};

const BatchDetailView: React.FC<{ id: string }> = ({ id }) => {
  const { db, issueMaterialToBatch, updateBatchStage, addComment } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'batches');
  const navigate = useNavigate();

  const batch = db.batches.find((b) => b.id === id);
  const [outputDraft, setOutputDraft] = useState(batch?.actualOutputPieces ?? 0);
  const [issueLotId, setIssueLotId] = useState(db.materialLots[0]?.id ?? '');
  const [issueQty, setIssueQty] = useState(100);

  if (!batch) {
    return (
      <EmptyState
        title="Batch not found"
        description="The requested batch record could not be located."
        action={<Button onClick={() => navigate('/batches')}>Back to Batches</Button>}
      />
    );
  }

  const order = db.orders.find((o) => o.id === batch.orderId);
  const inspections = db.inspections.filter((i) => i.batchId === batch.id);
  const comments = db.comments.filter((c) => c.entityType === 'batch' && c.entityId === batch.id);
  const yieldPct = getBatchYieldPct(batch);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Batch ${batch.batchCode}`}
        subtitle={`${batch.designNameSnapshot} (${batch.skuSnapshot}) • Operator: ${batch.operatorName}`}
        badge={<StatusBadge status={batch.stage} />}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => navigate('/batches')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Batches
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate(`/inspections?newForBatch=${batch.id}`)}>
              <ClipboardCheck className="h-3.5 w-3.5" /> Log Inspection
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card>
          <div className="text-xs text-[var(--text-muted)]">Planned / Actual Output</div>
          <div className="text-2xl font-bold mt-1">{formatNumber(batch.actualOutputPieces)}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">of {formatNumber(batch.plannedOutputPieces)} pcs ({yieldPct}%)</div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-muted)]">Inspected</div>
          <div className="text-2xl font-bold mt-1">{formatNumber(batch.inspectedPieces)}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">{inspections.length} inspection record(s)</div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-muted)]">Accepted / Rejected</div>
          <div className="text-2xl font-bold mt-1 text-emerald-700 dark:text-emerald-400">
            {batch.acceptedPieces} <span className="text-rose-600 text-lg">/ {batch.rejectedPieces}</span>
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-muted)]">Packed Pieces</div>
          <div className="text-2xl font-bold mt-1">{formatNumber(batch.packedPieces)}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">{batch.piecesPerBoxSnapshot} pcs / box</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6 space-y-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Update Stage & Manual Output</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <FormField label="Actual Output Logged (Pieces)">
              <Input type="number" min="0" value={outputDraft} onChange={(e) => setOutputDraft(Number(e.target.value))} />
            </FormField>
            <Button
              variant="navy"
              size="sm"
              disabled={!perms.canUpdate}
              onClick={() => updateBatchStage(batch.id, 'recorded', Number(outputDraft))}
            >
              Log Output
            </Button>
          </div>
          <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
            {(['material_issued', 'formed', 'recorded', 'inspection_pending', 'on_hold'] as BatchStage[]).map((st) => (
              <Button
                key={st}
                variant={batch.stage === st ? 'primary' : 'outline'}
                size="xs"
                disabled={!perms.canUpdate}
                onClick={() => updateBatchStage(batch.id, st)}
              >
                {st.replace('_', ' ')}
              </Button>
            ))}
          </div>
          {order && (
            <div className="pt-2 text-xs text-[var(--text-secondary)]">
              Linked Order: <Link to={`/orders/${order.id}`} className="font-mono font-semibold text-[#c2593f] hover:underline">{order.refCode}</Link>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-6 space-y-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Issue Additional Material</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <FormField label="Material Lot" className="sm:col-span-2">
              <Select value={issueLotId} onChange={(e) => setIssueLotId(e.target.value)}>
                {db.materialLots.map((m) => (
                  <option key={m.id} value={m.id}>{m.lotCode} ({m.remainingQty} {m.unit} left)</option>
                ))}
              </Select>
            </FormField>
            <FormField label="Qty">
              <Input type="number" min="1" value={issueQty} onChange={(e) => setIssueQty(Number(e.target.value))} />
            </FormField>
            <Button
              variant="secondary"
              size="sm"
              className="sm:col-span-3"
              disabled={!perms.canUpdate}
              onClick={() => issueMaterialToBatch(batch.id, issueLotId, Number(issueQty))}
            >
              Issue to Batch
            </Button>
          </div>
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
            {batch.materialIssues.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No material issue entries logged yet.</p>
            ) : (
              batch.materialIssues.map((mi) => (
                <div key={mi.id} className="flex items-center justify-between text-xs rounded-md bg-[var(--bg-surface-muted)] px-3 py-1.5">
                  <span className="font-mono font-semibold">{mi.lotCodeSnapshot}</span>
                  <span>{mi.issuedQty} {mi.unit} • {formatDate(mi.entryDate)}</span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <CommentsPanel comments={comments} onSubmit={(msg) => addComment('batch', batch.id, msg)} />
    </div>
  );
};
