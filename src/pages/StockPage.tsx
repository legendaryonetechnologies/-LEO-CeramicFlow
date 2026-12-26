import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, MapPin, Plus, Search } from 'lucide-react';
import { useCeramicStore } from '../store/useCeramicStore';
import { TileGrade } from '../types/domain';
import { calculatePackingSplit } from '../utils/calculations';
import { exportToCsv, exportToExcel } from '../utils/exports';
import { formatArea, formatDate, formatNumber, todayIso } from '../utils/format';
import { getPermissions } from '../utils/permissions';
import {
  Button,
  Card,
  CommentsPanel,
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

export const StockPage: React.FC = () => {
  const { id } = useParams();
  if (id) return <StockDetailView id={id} />;
  return <StockListView />;
};

const StockListView: React.FC = () => {
  const { db, packFromInspection, pushToast } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'stock');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [packModalOpen, setPackModalOpen] = useState(false);
  const [preselectedInsId, setPreselectedInsId] = useState('');

  useEffect(() => {
    const insId = searchParams.get('packFrom');
    if (insId && perms.canCreate) {
      setPreselectedInsId(insId);
      setPackModalOpen(true);
      searchParams.delete('packFrom');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, perms.canCreate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.stockLots
      .filter((s) => (gradeFilter === 'all' ? true : s.grade === gradeFilter))
      .filter((s) => (statusFilter === 'all' ? true : s.status === statusFilter))
      .filter((s) =>
        !q || [s.refCode, s.batchCodeSnapshot, s.skuSnapshot, s.designNameSnapshot, s.palletCode, s.locationCode, s.shadeGroupLabel].some((v) => v.toLowerCase().includes(q))
      );
  }, [db.stockLots, query, gradeFilter, statusFilter]);

  const summary = useMemo(() => {
    const totalBoxes = filtered.reduce((a, s) => a + s.packedBoxes, 0);
    const availableBoxes = filtered.reduce((a, s) => a + s.availableBoxes, 0);
    const reservedBoxes = filtered.reduce((a, s) => a + s.reservedBoxes, 0);
    const loosePcs = filtered.reduce((a, s) => a + s.loosePieces, 0);
    return { totalBoxes, availableBoxes, reservedBoxes, loosePcs };
  }, [filtered]);

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = ['Stock Ref', 'Batch', 'SKU', 'Grade', 'Pcs/Box', 'Packed Boxes', 'Loose Pcs', 'Reserved', 'Dispatched', 'Available Boxes', 'Pallet', 'Location', 'Status'];
    const rows = filtered.map((s) => [s.refCode, s.batchCodeSnapshot, s.skuSnapshot, s.grade, s.piecesPerBox, s.packedBoxes, s.loosePieces, s.reservedBoxes, s.dispatchedBoxes, s.availableBoxes, s.palletCode, s.locationCode, s.status]);
    if (kind === 'csv') exportToCsv('LEO-CeramicFlow-Stock', headers, rows);
    else exportToExcel('LEO-CeramicFlow-Stock', 'Stock', headers, rows);
    pushToast({ type: 'success', title: `Exported ${filtered.length} stock lot(s)` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Packing & Stock"
        subtitle="Box and loose piece packing planner with searchable lot, grade, shade and pallet location ledger."
        actions={
          <>
            {perms.canExport && (
              <Button variant="secondary" size="sm" onClick={() => handleExport('csv')}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {perms.canExport && (
              <Button variant="secondary" size="sm" onClick={() => handleExport('xlsx')}>
                <Download className="h-3.5 w-3.5" /> Excel
              </Button>
            )}
            {perms.canCreate && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setPreselectedInsId('');
                  setPackModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Pack Lot
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card><div className="text-xs text-[var(--text-muted)]">Total Packed Boxes</div><div className="text-xl font-bold mt-1">{formatNumber(summary.totalBoxes)}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Available Boxes</div><div className="text-xl font-bold mt-1 text-emerald-700 dark:text-emerald-400">{formatNumber(summary.availableBoxes)}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Reserved Boxes</div><div className="text-xl font-bold mt-1 text-indigo-700 dark:text-indigo-400">{formatNumber(summary.reservedBoxes)}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Loose Pieces</div><div className="text-xl font-bold mt-1">{formatNumber(summary.loosePcs)}</div></Card>
      </div>

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search stock ref, batch, SKU, pallet, bay..." className="pl-9" />
          </div>
          <Select value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)} className="w-40">
            <option value="all">All Grades</option>
            <option value="Premium (A)">Premium (A)</option>
            <option value="Standard (B)">Standard (B)</option>
            <option value="Commercial (C)">Commercial (C)</option>
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="partially_reserved">Partially Reserved</option>
            <option value="reserved">Reserved</option>
            <option value="held">Held</option>
            <option value="depleted">Depleted</option>
          </Select>
        </div>
      </Card>

      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="px-4 py-3">Stock Ref / Batch</th>
                <th className="px-4 py-3">Design / Grade</th>
                <th className="px-4 py-3 text-right">Pcs/Box</th>
                <th className="px-4 py-3 text-right">Packed / Loose</th>
                <th className="px-4 py-3 text-right">Avail / Reserved</th>
                <th className="px-4 py-3">Pallet & Location</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-[var(--bg-surface-muted)]">
                  <td className="px-4 py-3">
                    <Link to={`/stock/${s.id}`} className="font-mono font-semibold text-[#c2593f] hover:underline">
                      {s.refCode}
                    </Link>
                    <div className="font-mono text-[10.5px] text-[var(--text-muted)]">{s.batchCodeSnapshot} • {s.shadeGroupLabel}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[var(--text-primary)]">{s.designNameSnapshot}</div>
                    <div className="mt-0.5"><GradeBadge grade={s.grade} /></div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{s.piecesPerBox}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <div className="font-semibold">{s.packedBoxes} boxes</div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{s.loosePieces} loose pcs</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">{s.availableBoxes}</span>
                    <span className="text-[var(--text-muted)]"> / {s.reservedBoxes}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono font-semibold">{s.palletCode}</div>
                    <div className="text-[10.5px] text-[var(--text-secondary)] flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> {s.locationCode}
                    </div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="ghost" size="xs" onClick={() => navigate(`/stock/${s.id}`)}>Open</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <PackStockModal
        open={packModalOpen}
        onClose={() => setPackModalOpen(false)}
        preselectedInsId={preselectedInsId}
        onSave={(payload) => {
          const res = packFromInspection(payload);
          if (res.ok) setPackModalOpen(false);
          return res;
        }}
      />
    </div>
  );
};

const PackStockModal: React.FC<{
  open: boolean;
  onClose: () => void;
  preselectedInsId?: string;
  onSave: (p: Parameters<ReturnType<typeof useCeramicStore.getState>['packFromInspection']>[0]) => { ok: boolean; error?: string };
}> = ({ open, onClose, preselectedInsId, onSave }) => {
  const { db } = useCeramicStore();
  const approvedIns = db.inspections.filter((i) => i.status === 'approved');
  const [inspectionId, setInspectionId] = useState(preselectedInsId || approvedIns[0]?.id || '');
  const [grade, setGrade] = useState<TileGrade>('Premium (A)');
  const [piecesToPack, setPiecesToPack] = useState(40);
  const [palletCode, setPalletCode] = useState('PLT-401');
  const [locationCode, setLocationCode] = useState(db.settings.dictionaries.warehouseLocations[0]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      if (preselectedInsId) setInspectionId(preselectedInsId);
      else if (approvedIns[0] && !approvedIns.some((i) => i.id === inspectionId)) {
        setInspectionId(approvedIns[0].id);
      }
    }
  }, [open, preselectedInsId, approvedIns, inspectionId]);

  const ins = db.inspections.find((i) => i.id === inspectionId);
  const batch = db.batches.find((b) => b.id === ins?.batchId);
  const acceptedForGrade = ins?.grades.find((g) => g.grade === grade)?.acceptedPieces ?? 0;
  const alreadyPacked = db.stockLots
    .filter((s) => s.inspectionId === inspectionId && s.grade === grade)
    .reduce((a, s) => a + s.totalPackedPieces, 0);
  const remaining = Math.max(0, acceptedForGrade - alreadyPacked);
  const split = batch
    ? calculatePackingSplit(Number(piecesToPack) || 0, batch.piecesPerBoxSnapshot, batch.boxCoverageSnapshot)
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSave({
      inspectionId,
      grade,
      piecesToPack: Number(piecesToPack),
      palletCode,
      locationCode,
      packedDate: todayIso(),
      notes,
    });
    if (!res.ok) setError(res.error ?? 'Packing failed.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pack Accepted Stock into Boxes & Pallet"
      subtitle="Automatically calculates whole boxes, loose pieces and coverage area."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit}>Confirm Packing</Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
        <FormField label="Approved Inspection Record" required>
          <Select value={inspectionId} onChange={(e) => setInspectionId(e.target.value)}>
            {approvedIns.map((i) => (
              <option key={i.id} value={i.id}>{i.refCode} — {i.batchCodeSnapshot} ({i.skuSnapshot})</option>
            ))}
          </Select>
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Accepted Grade" hint={`Unpacked: ${remaining} pcs`}>
            <Select value={grade} onChange={(e) => setGrade(e.target.value as TileGrade)}>
              <option value="Premium (A)">Premium (A)</option>
              <option value="Standard (B)">Standard (B)</option>
              <option value="Commercial (C)">Commercial (C)</option>
            </Select>
          </FormField>
          <FormField label="Pieces to Pack" required>
            <Input type="number" min="1" max={Math.max(1, remaining)} value={piecesToPack} onChange={(e) => setPiecesToPack(Number(e.target.value))} />
          </FormField>
          <FormField label="Pallet Code">
            <Input value={palletCode} onChange={(e) => setPalletCode(e.target.value.toUpperCase())} />
          </FormField>
          <FormField label="Warehouse Bay / Location">
            <Select value={locationCode} onChange={(e) => setLocationCode(e.target.value)}>
              {db.settings.dictionaries.warehouseLocations.map((loc) => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </Select>
          </FormField>
        </div>
        {split && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 text-xs grid grid-cols-3 gap-2">
            <div><span className="text-[var(--text-muted)] block">Full Boxes</span><strong className="text-base">{split.packedBoxes}</strong></div>
            <div><span className="text-[var(--text-muted)] block">Loose Pcs</span><strong className="text-base">{split.loosePieces}</strong></div>
            <div><span className="text-[var(--text-muted)] block">Total Area</span><strong className="text-base">{split.totalCoverageSqFt} sq.ft</strong></div>
          </div>
        )}
        <FormField label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></FormField>
      </form>
    </Modal>
  );
};

const StockDetailView: React.FC<{ id: string }> = ({ id }) => {
  const { db, updateStockLotLocation, addComment } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'stock');
  const navigate = useNavigate();

  const lot = db.stockLots.find((s) => s.id === id);
  const [loc, setLoc] = useState(lot?.locationCode ?? '');
  const [plt, setPlt] = useState(lot?.palletCode ?? '');

  if (!lot) {
    return (
      <EmptyState
        title="Stock lot not found"
        description="The requested stock pallet record was not found."
        action={<Button onClick={() => navigate('/stock')}>Back to Stock</Button>}
      />
    );
  }

  const comments = db.comments.filter((c) => c.entityType === 'stock' && c.entityId === lot.id);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Stock Lot ${lot.refCode}`}
        subtitle={`${lot.designNameSnapshot} (${lot.skuSnapshot}) • Batch ${lot.batchCodeSnapshot}`}
        badge={<StatusBadge status={lot.status} />}
        actions={
          <Button variant="ghost" size="sm" onClick={() => navigate('/stock')}>
            <ArrowLeft className="h-3.5 w-3.5" /> Stock Ledger
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card><div className="text-xs text-[var(--text-muted)]">Packed Boxes</div><div className="text-2xl font-bold mt-1">{lot.packedBoxes}</div><div className="text-[11px] text-[var(--text-muted)]">+ {lot.loosePieces} loose pcs</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Available Boxes</div><div className="text-2xl font-bold mt-1 text-emerald-700 dark:text-emerald-400">{lot.availableBoxes}</div><div className="text-[11px] text-[var(--text-muted)]">{formatArea(lot.availableCoverageSqFt, db.settings.rules.defaultDisplayUnit)}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Reserved / Dispatched</div><div className="text-2xl font-bold mt-1">{lot.reservedBoxes} / {lot.dispatchedBoxes}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Grade & Shade</div><div className="mt-1.5"><GradeBadge grade={lot.grade} /></div><div className="text-[11px] text-[var(--text-muted)] mt-1">{lot.shadeGroupLabel}</div></Card>
      </div>

      <Card className="space-y-3">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Yard Placement & Hold Control</h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <FormField label="Pallet Code">
            <Input value={plt} onChange={(e) => setPlt(e.target.value)} />
          </FormField>
          <FormField label="Warehouse Location">
            <Select value={loc} onChange={(e) => setLoc(e.target.value)}>
              {db.settings.dictionaries.warehouseLocations.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </Select>
          </FormField>
          <Button variant="navy" size="sm" disabled={!perms.canUpdate} onClick={() => updateStockLotLocation(lot.id, loc, plt)}>
            Update Location
          </Button>
          <Button
            variant={lot.status === 'held' ? 'primary' : 'outline'}
            size="sm"
            disabled={!perms.canUpdate}
            onClick={() => updateStockLotLocation(lot.id, loc, plt, lot.status === 'held' ? 'available' : 'held')}
          >
            {lot.status === 'held' ? 'Release Hold' : 'Place Hold'}
          </Button>
        </div>
        <div className="text-xs text-[var(--text-secondary)]">
          Packed on {formatDate(lot.packedDate)} by {lot.packedBy} • Linked Batch: <Link to={`/batches/${lot.batchId}`} className="font-mono font-semibold text-[#c2593f] hover:underline">{lot.batchCodeSnapshot}</Link>
        </div>
      </Card>

      <CommentsPanel comments={comments} onSubmit={(msg) => addComment('stock', lot.id, msg)} />
    </div>
  );
};
