import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Package,
  Plus,
  Search,
  XCircle,
} from 'lucide-react';
import { useCeramicStore } from '../store/useCeramicStore';
import { TileGrade } from '../types/domain';
import { calculateInspectionTotals } from '../utils/calculations';
import { exportToCsv } from '../utils/exports';
import { formatDate, formatNumber, todayIso } from '../utils/format';
import { getPermissions } from '../utils/permissions';
import {
  Button,
  Card,
  CommentsPanel,
  DemoNotice,
  EmptyState,
  FormField,
  GradeBadge,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/common/ui';

export const InspectionsPage: React.FC = () => {
  const { id } = useParams();
  if (id) return <InspectionDetailView id={id} />;
  return <InspectionsListView />;
};

const InspectionsListView: React.FC = () => {
  const { db, saveInspection, pushToast } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'inspections');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('filter') || 'all');
  const [modalOpen, setModalOpen] = useState(false);
  const [preselectedBatchId, setPreselectedBatchId] = useState('');

  useEffect(() => {
    const bid = searchParams.get('newForBatch');
    if (bid && perms.canCreate) {
      setPreselectedBatchId(bid);
      setModalOpen(true);
      searchParams.delete('newForBatch');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, perms.canCreate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.inspections
      .filter((i) => (statusFilter === 'all' ? true : i.status === statusFilter))
      .filter((i) =>
        !q || [i.refCode, i.batchCodeSnapshot, i.skuSnapshot, i.reviewerName, i.rejectReason].some((v) => v.toLowerCase().includes(q))
      );
  }, [db.inspections, query, statusFilter]);

  const handleExport = () => {
    exportToCsv(
      'LEO-CeramicFlow-Inspections',
      ['Ref', 'Batch', 'SKU', 'Inspected Pcs', 'Accepted Pcs', 'Rejected Pcs', 'Rework Pcs', 'Reject %', 'Reason', 'Reviewer', 'Status'],
      filtered.map((i) => {
        const t = calculateInspectionTotals(i);
        return [i.refCode, i.batchCodeSnapshot, i.skuSnapshot, i.inspectedPieces, t.acceptedPieces, t.rejectedPieces, t.reworkPieces, t.rejectRatePct, i.rejectReason, i.reviewerName, i.status];
      })
    );
    pushToast({ type: 'success', title: `Exported ${filtered.length} inspection record(s)` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inspection & Grading"
        subtitle="Reconcile accepted grades (A / B / C), rework and rejects within inspected batch totals."
        actions={
          <>
            {perms.canExport && (
              <Button variant="secondary" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {perms.canCreate && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setPreselectedBatchId('');
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Log Inspection
              </Button>
            )}
          </>
        }
      />

      <DemoNotice>
        <strong>Manual Grade Labels Only:</strong> Inspection counts and grade decisions are fictional demonstration entries for workflow traceability — not product-safety or compliance certification.
      </DemoNotice>

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search ref, batch, SKU, reviewer, reason..." className="pl-9" />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="held">Held</option>
            <option value="rework_required">Rework Required</option>
            <option value="rejected">Rejected</option>
          </Select>
        </div>
      </Card>

      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="px-4 py-3">Ref / Batch</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3 text-right">Inspected</th>
                <th className="px-4 py-3">Grade Split (A / B / C)</th>
                <th className="px-4 py-3 text-right">Rejected / %</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Reviewer / Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((ins) => {
                const t = calculateInspectionTotals(ins);
                const gA = ins.grades.find((g) => g.grade === 'Premium (A)')?.acceptedPieces ?? 0;
                const gB = ins.grades.find((g) => g.grade === 'Standard (B)')?.acceptedPieces ?? 0;
                const gC = ins.grades.find((g) => g.grade === 'Commercial (C)')?.acceptedPieces ?? 0;
                return (
                  <tr key={ins.id} className="hover:bg-[var(--bg-surface-muted)]">
                    <td className="px-4 py-3">
                      <Link to={`/inspections/${ins.id}`} className="font-mono font-semibold text-[#c2593f] hover:underline">
                        {ins.refCode}
                      </Link>
                      <div className="font-mono text-[11px] text-[var(--text-secondary)]">{ins.batchCodeSnapshot}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">{ins.skuSnapshot}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatNumber(ins.inspectedPieces)}</td>
                    <td className="px-4 py-3 tabular-nums">
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{gA}</span>
                      {' / '}
                      <span className="text-amber-700 dark:text-amber-400 font-semibold">{gB}</span>
                      {' / '}
                      <span className="text-[var(--text-secondary)] font-semibold">{gC}</span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className={t.rejectRatePct > db.settings.rules.maxAllowedRejectPctWarning ? 'text-rose-600 font-bold' : ''}>
                        {ins.rejectedPieces} ({t.rejectRatePct}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{ins.rejectReason}</td>
                    <td className="px-4 py-3">
                      <div>{ins.reviewerName}</div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">{formatDate(ins.inspectionDate)}</div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={ins.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="xs" onClick={() => navigate(`/inspections/${ins.id}`)}>Open</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <NewInspectionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        preselectedBatchId={preselectedBatchId}
        onSave={(payload) => {
          const res = saveInspection(payload);
          if (res.ok) setModalOpen(false);
          return res;
        }}
      />
    </div>
  );
};

const NewInspectionModal: React.FC<{
  open: boolean;
  onClose: () => void;
  preselectedBatchId?: string;
  onSave: (p: Parameters<ReturnType<typeof useCeramicStore.getState>['saveInspection']>[0]) => { ok: boolean; error?: string };
}> = ({ open, onClose, preselectedBatchId, onSave }) => {
  const { db } = useCeramicStore();
  const [batchId, setBatchId] = useState(preselectedBatchId || db.batches[0]?.id || '');
  const [inspectedPieces, setInspectedPieces] = useState(400);
  const [gradeA, setGradeA] = useState(320);
  const [gradeB, setGradeB] = useState(50);
  const [gradeC, setGradeC] = useState(14);
  const [rejectedPieces, setRejectedPieces] = useState(16);
  const [reworkPieces, setReworkPieces] = useState(0);
  const [rejectReason, setRejectReason] = useState(db.settings.dictionaries.rejectReasons[0]);
  const [shadeGroupLabel, setShadeGroupLabel] = useState(db.settings.dictionaries.shadeGroups[0]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && preselectedBatchId) {
      setBatchId(preselectedBatchId);
      const b = db.batches.find((x) => x.id === preselectedBatchId);
      if (b && b.actualOutputPieces > 0) {
        const tot = b.actualOutputPieces;
        const a = Math.floor(tot * 0.82);
        const bg = Math.floor(tot * 0.11);
        const c = Math.floor(tot * 0.03);
        const rej = tot - a - bg - c;
        setInspectedPieces(tot);
        setGradeA(a);
        setGradeB(bg);
        setGradeC(c);
        setRejectedPieces(rej);
        setReworkPieces(0);
      }
    }
    if (open) setError('');
  }, [open, preselectedBatchId, db.batches]);

  const totals = calculateInspectionTotals({
    inspectedPieces: Number(inspectedPieces),
    grades: [
      { grade: 'Premium (A)', acceptedPieces: Number(gradeA) },
      { grade: 'Standard (B)', acceptedPieces: Number(gradeB) },
      { grade: 'Commercial (C)', acceptedPieces: Number(gradeC) },
    ],
    rejectedPieces: Number(rejectedPieces),
    reworkPieces: Number(reworkPieces),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSave({
      batchId,
      inspectionDate: todayIso(),
      inspectedPieces: Number(inspectedPieces),
      grades: [
        { grade: 'Premium (A)' as TileGrade, acceptedPieces: Number(gradeA) },
        { grade: 'Standard (B)' as TileGrade, acceptedPieces: Number(gradeB) },
        { grade: 'Commercial (C)' as TileGrade, acceptedPieces: Number(gradeC) },
      ],
      rejectedPieces: Number(rejectedPieces),
      reworkPieces: Number(reworkPieces),
      rejectReason,
      reviewerName: db.activeUserName,
      visualCheckLabel: 'Manual visual sort logged (Demo)',
      shadeGroupLabel,
      notes,
    });
    if (!res.ok) setError(res.error ?? 'Reconciliation failed.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Log Visual Inspection & Grade Split"
      subtitle="Accepted grades + rejected + rework must reconcile with total inspected pieces."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit}>Save Inspection</Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FormField label="Production Batch" required className="sm:col-span-2">
            <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
              {db.batches.map((b) => (
                <option key={b.id} value={b.id}>{b.batchCode} — {b.designNameSnapshot} ({b.actualOutputPieces} pcs logged)</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Total Inspected Pcs" required>
            <Input type="number" min="1" value={inspectedPieces} onChange={(e) => setInspectedPieces(Number(e.target.value))} />
          </FormField>
          <FormField label="Premium (A) Accepted">
            <Input type="number" min="0" value={gradeA} onChange={(e) => setGradeA(Number(e.target.value))} />
          </FormField>
          <FormField label="Standard (B) Accepted">
            <Input type="number" min="0" value={gradeB} onChange={(e) => setGradeB(Number(e.target.value))} />
          </FormField>
          <FormField label="Commercial (C) Accepted">
            <Input type="number" min="0" value={gradeC} onChange={(e) => setGradeC(Number(e.target.value))} />
          </FormField>
          <FormField label="Rejected Pieces">
            <Input type="number" min="0" value={rejectedPieces} onChange={(e) => setRejectedPieces(Number(e.target.value))} />
          </FormField>
          <FormField label="Rework Tagged Pcs">
            <Input type="number" min="0" value={reworkPieces} onChange={(e) => setReworkPieces(Number(e.target.value))} />
          </FormField>
          <FormField label="Shade Group Label">
            <Select value={shadeGroupLabel} onChange={(e) => setShadeGroupLabel(e.target.value)}>
              {db.settings.dictionaries.shadeGroups.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Primary Reject Reason" className="sm:col-span-3">
            <Select value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}>
              {db.settings.dictionaries.rejectReasons.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </Select>
          </FormField>
        </div>

        <div
          className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
            totals.isReconciled
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <span>
            Accounted: <strong>{totals.accountedPieces}</strong> / {inspectedPieces} pcs (Accepted: {totals.acceptedPieces}, Reject: {totals.rejectRatePct}%)
          </span>
          <span className="font-bold">
            {totals.isReconciled ? '✓ Reconciled' : `Variance: ${totals.variancePieces} pcs`}
          </span>
        </div>

        <FormField label="Notes">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
};

const InspectionDetailView: React.FC<{ id: string }> = ({ id }) => {
  const { db, setInspectionStatus, addComment } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'inspections');
  const navigate = useNavigate();

  const ins = db.inspections.find((i) => i.id === id);
  if (!ins) {
    return (
      <EmptyState
        title="Inspection not found"
        description="Could not find the requested inspection record."
        action={<Button onClick={() => navigate('/inspections')}>Back to Inspections</Button>}
      />
    );
  }

  const totals = calculateInspectionTotals(ins);
  const packedLots = db.stockLots.filter((s) => s.inspectionId === ins.id);
  const comments = db.comments.filter((c) => c.entityType === 'inspection' && c.entityId === ins.id);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Inspection ${ins.refCode}`}
        subtitle={`Batch ${ins.batchCodeSnapshot} • SKU ${ins.skuSnapshot} • Shade ${ins.shadeGroupLabel}`}
        badge={<StatusBadge status={ins.status} />}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => navigate('/inspections')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Inspections
            </Button>
            {perms.canApprove && ins.status !== 'approved' && (
              <Button variant="primary" size="sm" onClick={() => setInspectionStatus(ins.id, 'approved')}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </Button>
            )}
            {perms.canApprove && ins.status !== 'held' && (
              <Button variant="secondary" size="sm" onClick={() => setInspectionStatus(ins.id, 'held')}>
                <AlertTriangle className="h-3.5 w-3.5" /> Hold
              </Button>
            )}
            {perms.canApprove && ins.status !== 'rejected' && (
              <Button variant="danger" size="sm" onClick={() => setInspectionStatus(ins.id, 'rejected')}>
                <XCircle className="h-3.5 w-3.5" /> Reject
              </Button>
            )}
            {ins.status === 'approved' && (
              <Button variant="navy" size="sm" onClick={() => navigate(`/stock?packFrom=${ins.id}`)}>
                <Package className="h-3.5 w-3.5" /> Pack Accepted Stock
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card><div className="text-xs text-[var(--text-muted)]">Inspected Total</div><div className="text-2xl font-bold mt-1">{formatNumber(ins.inspectedPieces)}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Accepted Yield</div><div className="text-2xl font-bold mt-1 text-emerald-700 dark:text-emerald-400">{totals.yieldRatePct}%</div><div className="text-[11px] text-[var(--text-muted)]">{totals.acceptedPieces} pcs</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Rejected</div><div className="text-2xl font-bold mt-1 text-rose-600">{ins.rejectedPieces}</div><div className="text-[11px] text-[var(--text-muted)]">{totals.rejectRatePct}% • {ins.rejectReason}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Rework Tagged</div><div className="text-2xl font-bold mt-1 text-amber-600">{ins.reworkPieces}</div></Card>
      </div>

      <Card>
        <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3">Grade Breakdown & Packing Status</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {ins.grades.map((g) => {
            const packed = packedLots.filter((s) => s.grade === g.grade).reduce((a, s) => a + s.totalPackedPieces, 0);
            return (
              <div key={g.grade} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5">
                <GradeBadge grade={g.grade} />
                <div className="mt-2 text-xl font-bold tabular-nums">{formatNumber(g.acceptedPieces)} pcs</div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Packed: {formatNumber(packed)} pcs • Remaining: {formatNumber(Math.max(0, g.acceptedPieces - packed))} pcs
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <CommentsPanel comments={comments} onSubmit={(msg) => addComment('inspection', ins.id, msg)} />
    </div>
  );
};
