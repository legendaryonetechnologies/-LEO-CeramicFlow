import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Copy,
  Download,
  Edit2,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import { useCeramicStore } from '../store/useCeramicStore';
import { DesignProduct, DesignStatus, PatternMotif } from '../types/domain';
import { calculateOrderQuantities, convertArea } from '../utils/calculations';
import { exportToCsv, exportToExcel } from '../utils/exports';
import { formatDate, formatInr, formatNumber } from '../utils/format';
import { getPermissions } from '../utils/permissions';
import { PatternSwatch } from '../components/common/PatternSwatch';
import {
  Button,
  Card,
  CommentsPanel,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/common/ui';

const MOTIFS: { value: PatternMotif; label: string }[] = [
  { value: 'terracotta-geo', label: 'Terracotta Geometric' },
  { value: 'marble-vein', label: 'Marble Vein' },
  { value: 'travertine-linear', label: 'Travertine Linear' },
  { value: 'zellige-mosaic', label: 'Zellige Mosaic' },
  { value: 'sandstone-wave', label: 'Sandstone Wave' },
  { value: 'porcelain-speckle', label: 'Porcelain Speckle' },
  { value: 'basalt-grid', label: 'Basalt Grid' },
  { value: 'slate-textured', label: 'Textured Slate' },
];

export const CataloguePage: React.FC = () => {
  const { id } = useParams();
  if (id) return <DesignDetailView id={id} />;
  return <CatalogueListView />;
};

const CatalogueListView: React.FC = () => {
  const { db, saveDesign, setDesignStatus, toggleArchiveDesign, duplicateDesign, pushToast } =
    useCeramicStore();
  const perms = getPermissions(db.activeRole, 'catalogue');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<'gallery' | 'table'>('gallery');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'updatedAt' | 'designCode' | 'sellingPricePerSqFt'>('updatedAt');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DesignProduct | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1' && perms.canCreate) {
      setEditing(null);
      setModalOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, perms.canCreate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.designs
      .filter((d) => (showArchived ? true : !d.archived))
      .filter((d) => (typeFilter === 'all' ? true : d.tileType === typeFilter))
      .filter((d) => (statusFilter === 'all' ? true : d.status === statusFilter))
      .filter(
        (d) =>
          !q ||
          [d.refCode, d.designCode, d.name, d.sku, d.size, d.finish, d.colour, d.collectionTag].some(
            (v) => (v ?? '').toLowerCase().includes(q)
          )
      )
      .sort((a, b) => {
        if (sortBy === 'designCode') return a.designCode.localeCompare(b.designCode);
        if (sortBy === 'sellingPricePerSqFt') return b.sellingPricePerSqFt - a.sellingPricePerSqFt;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [db.designs, query, typeFilter, statusFilter, showArchived, sortBy]);

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = [
      'Ref ID',
      'Design Code',
      'Name',
      'SKU',
      'Tile Type',
      'Size',
      'Finish',
      'Colour',
      'Box Coverage (sq.ft)',
      'Pieces/Box',
      'Rate (INR/sq.ft)',
      'Revision',
      'Status',
      'Updated',
    ];
    const rows = filtered.map((d) => [
      d.refCode,
      d.designCode,
      d.name,
      d.sku,
      d.tileType,
      d.size,
      d.finish,
      d.colour,
      d.boxCoverageSqFt,
      d.piecesPerBox,
      d.sellingPricePerSqFt,
      d.revision,
      d.status,
      formatDate(d.updatedAt),
    ]);
    if (kind === 'csv') exportToCsv('LEO-CeramicFlow-Catalogue', headers, rows);
    else exportToExcel('LEO-CeramicFlow-Catalogue', 'Catalogue', headers, rows);
    pushToast({ type: 'success', title: `Exported ${filtered.length} design(s) as ${kind.toUpperCase()}` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Design & Product Catalogue"
        subtitle="Manage ceramic pattern swatches, box coverage specs, revision history and approved SKUs."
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
                  setEditing(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Register Design
              </Button>
            )}
          </>
        }
      />

      {/* Toolbar */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, SKU, pattern name, colour..."
              className="pl-9"
            />
          </div>
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-44">
            <option value="all">All Tile Types</option>
            {db.settings.dictionaries.tileTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
            <option value="all">All Statuses</option>
            <option value="approved">Approved</option>
            <option value="pending_review">Pending Review</option>
            <option value="draft">Draft</option>
            <option value="rejected">Rejected</option>
          </Select>
          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="w-36"
          >
            <option value="updatedAt">Sort: Recent</option>
            <option value="designCode">Sort: Code</option>
            <option value="sellingPricePerSqFt">Sort: Price</option>
          </Select>
          <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] px-1 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-[#c2593f]"
            />
            Archived
          </label>
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-0.5 ml-auto">
            <button
              type="button"
              onClick={() => setViewMode('gallery')}
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'gallery' ? 'bg-[var(--bg-surface)] text-[#c2593f] shadow-xs' : 'text-[var(--text-muted)]'}`}
              aria-label="Gallery view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'table' ? 'bg-[var(--bg-surface)] text-[#c2593f] shadow-xs' : 'text-[var(--text-muted)]'}`}
              aria-label="Table view"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title="No catalogue designs match your filters"
          description="Try clearing search criteria or register a new ceramic tile design specification."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('');
                setTypeFilter('all');
                setStatusFilter('all');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : viewMode === 'gallery' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((design) => (
            <Card key={design.id} padded={false} className="overflow-hidden flex flex-col group">
              <Link to={`/catalogue/${design.id}`} className="block relative">
                <PatternSwatch
                  motif={design.motif}
                  colourHex={design.colourHex}
                  accentHex={design.accentHex}
                  imageUrl={design.patternImageUrl}
                  size="full"
                  className="rounded-none h-36 border-0 border-b border-[var(--border-subtle)]"
                  label={design.name}
                />
                <span className="absolute top-2.5 right-2.5">
                  <StatusBadge status={design.status} />
                </span>
                <span className="absolute bottom-2 left-2.5 rounded bg-black/65 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                  {design.revision}
                </span>
              </Link>
              <div className="p-4 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-[#c2593f]">
                      {design.designCode}
                    </div>
                    <Link
                      to={`/catalogue/${design.id}`}
                      className="text-sm font-bold text-[var(--text-primary)] hover:text-[#c2593f] line-clamp-1"
                    >
                      {design.name}
                    </Link>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                      {formatInr(design.sellingPricePerSqFt)}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">/ sq.ft</div>
                  </div>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <div>{design.size}</div>
                  <div className="text-right">{design.finish}</div>
                  <div>{design.boxCoverageSqFt} sq.ft / box</div>
                  <div className="text-right">{design.piecesPerBox} pcs / box</div>
                </div>
                <div className="mt-auto pt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] mt-3">
                  <Link
                    to={`/catalogue/${design.id}`}
                    className="text-xs font-semibold text-[#14213d] dark:text-[#9cb4e3] hover:underline"
                  >
                    View Spec
                  </Link>
                  <div className="flex items-center gap-1">
                    {perms.canUpdate && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(design);
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        title="Edit design"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {perms.canCreate && (
                      <button
                        type="button"
                        onClick={() => duplicateDesign(design.id)}
                        className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        title="Duplicate design"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {perms.canApprove && design.status === 'pending_review' && (
                      <button
                        type="button"
                        onClick={() => setDesignStatus(design.id, 'approved')}
                        className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                        title="Approve design"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="px-4 py-3">Swatch</th>
                  <th className="px-4 py-3">Ref / Design Code</th>
                  <th className="px-4 py-3">Tile Type</th>
                  <th className="px-4 py-3">Size & Finish</th>
                  <th className="px-4 py-3">Colour</th>
                  <th className="px-4 py-3 text-right">Box Spec</th>
                  <th className="px-4 py-3 text-right">Rate (sq.ft)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-[var(--bg-surface-muted)]">
                    <td className="px-4 py-2.5">
                      <PatternSwatch
                        motif={d.motif}
                        colourHex={d.colourHex}
                        accentHex={d.accentHex}
                        imageUrl={d.patternImageUrl}
                        size="sm"
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <Link to={`/catalogue/${d.id}`} className="font-mono font-semibold text-[#c2593f] hover:underline">
                        {d.designCode}
                      </Link>
                      <div className="font-semibold text-[var(--text-primary)]">{d.name}</div>
                      <div className="text-[10.5px] text-[var(--text-muted)] font-mono">
                        {d.refCode} • {d.revision}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">{d.tileType}</td>
                    <td className="px-4 py-2.5">
                      <div>{d.size}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{d.finish}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: d.colourHex }}
                        />
                        {d.colour}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <div>{d.boxCoverageSqFt} sq.ft</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{d.piecesPerBox} pcs/box</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {formatInr(d.sellingPricePerSqFt)}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={d.archived ? 'archived' : d.status} />
                    </td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)] whitespace-nowrap">
                      {formatDate(d.updatedAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="xs" onClick={() => navigate(`/catalogue/${d.id}`)}>
                          View
                        </Button>
                        {perms.canArchive && (
                          <button
                            type="button"
                            onClick={() => toggleArchiveDesign(d.id)}
                            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            title={d.archived ? 'Restore' : 'Archive'}
                          >
                            {d.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <DesignFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editing={editing}
        onSave={(payload) => {
          const res = saveDesign(payload);
          if (res.ok) setModalOpen(false);
          return res;
        }}
      />
    </div>
  );
};

const DesignFormModal: React.FC<{
  open: boolean;
  onClose: () => void;
  editing: DesignProduct | null;
  onSave: (payload: Parameters<ReturnType<typeof useCeramicStore.getState>['saveDesign']>[0]) => {
    ok: boolean;
    error?: string;
  };
}> = ({ open, onClose, editing, onSave }) => {
  const { db } = useCeramicStore();
  const [form, setForm] = useState({
    designCode: '',
    name: '',
    sku: '',
    tileType: db.settings.dictionaries.tileTypes[0],
    size: '600 × 600 mm',
    finish: 'Matte',
    colour: db.settings.dictionaries.colours[0].name,
    colourHex: db.settings.dictionaries.colours[0].hex,
    accentHex: '#e2d7c5',
    motif: 'terracotta-geo' as PatternMotif,
    patternImageUrl: '',
    boxCoverageSqFt: 15.5,
    piecesPerBox: 4,
    sellingPricePerSqFt: 72,
    estimatedUnitCostPerSqFt: 48,
    revision: 'R1',
    status: 'draft' as DesignStatus,
    collectionTag: '',
    notes: '',
    changeSummary: '',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      if (editing) {
        setForm({
          designCode: editing.designCode,
          name: editing.name,
          sku: editing.sku,
          tileType: editing.tileType,
          size: editing.size,
          finish: editing.finish,
          colour: editing.colour,
          colourHex: editing.colourHex,
          accentHex: editing.accentHex,
          motif: editing.motif,
          patternImageUrl: editing.patternImageUrl ?? '',
          boxCoverageSqFt: editing.boxCoverageSqFt,
          piecesPerBox: editing.piecesPerBox,
          sellingPricePerSqFt: editing.sellingPricePerSqFt,
          estimatedUnitCostPerSqFt: editing.estimatedUnitCostPerSqFt,
          revision: editing.revision,
          status: editing.status,
          collectionTag: editing.collectionTag ?? '',
          notes: editing.notes ?? '',
          changeSummary: '',
        });
      } else {
        setForm({
          designCode: 'KPR-NEW-6060',
          name: '',
          sku: 'KPR-NEW-6060-R1',
          tileType: db.settings.dictionaries.tileTypes[0],
          size: '600 × 600 mm',
          finish: 'Matte',
          colour: 'Terracotta Clay',
          colourHex: '#C2593F',
          accentHex: '#E8C5B8',
          motif: 'terracotta-geo',
          patternImageUrl: '',
          boxCoverageSqFt: 15.5,
          piecesPerBox: 4,
          sellingPricePerSqFt: 75,
          estimatedUnitCostPerSqFt: 50,
          revision: 'R1',
          status: 'draft',
          collectionTag: 'New Season',
          notes: '',
          changeSummary: 'Initial design entry.',
        });
      }
    }
  }, [open, editing, db.settings.dictionaries]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setError('Image preview must be smaller than 1.5 MB for local browser storage.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, patternImageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.designCode.trim() || !form.name.trim() || !form.sku.trim()) {
      setError('Design code, pattern name and SKU are required.');
      return;
    }
    const res = onSave({
      id: editing?.id,
      ...form,
      patternImageUrl: form.patternImageUrl || undefined,
      boxCoverageSqFt: Number(form.boxCoverageSqFt),
      piecesPerBox: Number(form.piecesPerBox),
      sellingPricePerSqFt: Number(form.sellingPricePerSqFt),
      estimatedUnitCostPerSqFt: Number(form.estimatedUnitCostPerSqFt),
    });
    if (!res.ok) setError(res.error ?? 'Could not save design.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit Design — ${editing.designCode}` : 'Register New Tile Design'}
      subtitle="Specifications snapshot into buyer orders and batch records for historical accuracy."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            {editing ? 'Save Changes' : 'Create Design'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-4 space-y-2">
            <PatternSwatch
              motif={form.motif}
              colourHex={form.colourHex}
              accentHex={form.accentHex}
              imageUrl={form.patternImageUrl || undefined}
              size="full"
              className="h-36"
            />
            <FormField label="Pattern Motif">
              <Select
                value={form.motif}
                onChange={(e) => setForm((f) => ({ ...f, motif: e.target.value as PatternMotif }))}
              >
                {MOTIFS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <div className="grid grid-cols-2 gap-2">
              <FormField label="Base Colour">
                <input
                  type="color"
                  value={form.colourHex}
                  onChange={(e) => setForm((f) => ({ ...f, colourHex: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-[var(--border-strong)] p-1 cursor-pointer"
                />
              </FormField>
              <FormField label="Accent">
                <input
                  type="color"
                  value={form.accentHex}
                  onChange={(e) => setForm((f) => ({ ...f, accentHex: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-[var(--border-strong)] p-1 cursor-pointer"
                />
              </FormField>
            </div>
            <label className="flex items-center justify-center gap-1.5 h-8 rounded-lg border border-dashed border-[var(--border-strong)] text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Upload local swatch image
              <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
            </label>
          </div>

          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Design Code" required>
              <Input
                value={form.designCode}
                onChange={(e) => setForm((f) => ({ ...f, designCode: e.target.value.toUpperCase() }))}
                placeholder="e.g., KPR-TER-6060"
              />
            </FormField>
            <FormField label="SKU" required>
              <Input
                value={form.sku}
                onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))}
                placeholder="e.g., KPR-TER-6060-R1"
              />
            </FormField>
            <FormField label="Pattern Name" required className="sm:col-span-2">
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g., Kaveri Terracotta Courtyard"
              />
            </FormField>
            <FormField label="Tile Type">
              <Select
                value={form.tileType}
                onChange={(e) => setForm((f) => ({ ...f, tileType: e.target.value }))}
              >
                {db.settings.dictionaries.tileTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Size">
              <Select value={form.size} onChange={(e) => setForm((f) => ({ ...f, size: e.target.value }))}>
                {db.settings.dictionaries.sizes.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Finish">
              <Select
                value={form.finish}
                onChange={(e) => setForm((f) => ({ ...f, finish: e.target.value }))}
              >
                {db.settings.dictionaries.finishes.map((fn) => (
                  <option key={fn} value={fn}>
                    {fn}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Colour Label">
              <Select
                value={form.colour}
                onChange={(e) => {
                  const found = db.settings.dictionaries.colours.find((c) => c.name === e.target.value);
                  setForm((f) => ({
                    ...f,
                    colour: e.target.value,
                    colourHex: found ? found.hex : f.colourHex,
                  }));
                }}
              >
                {db.settings.dictionaries.colours.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Box Coverage (sq.ft)" required hint={`≈ ${convertArea(Number(form.boxCoverageSqFt) || 0, 'sq.ft', 'sq.m')} sq.m`}>
              <Input
                type="number"
                step="0.01"
                min="0.1"
                value={form.boxCoverageSqFt}
                onChange={(e) => setForm((f) => ({ ...f, boxCoverageSqFt: Number(e.target.value) }))}
              />
            </FormField>
            <FormField label="Pieces / Box" required>
              <Input
                type="number"
                min="1"
                value={form.piecesPerBox}
                onChange={(e) => setForm((f) => ({ ...f, piecesPerBox: Number(e.target.value) }))}
              />
            </FormField>
            <FormField label="Selling Price (₹ / sq.ft)" required>
              <Input
                type="number"
                step="0.5"
                min="0"
                value={form.sellingPricePerSqFt}
                onChange={(e) => setForm((f) => ({ ...f, sellingPricePerSqFt: Number(e.target.value) }))}
              />
            </FormField>
            <FormField label="Est. Unit Cost (₹ / sq.ft)" hint="Demo margin calculation only">
              <Input
                type="number"
                step="0.5"
                min="0"
                value={form.estimatedUnitCostPerSqFt}
                onChange={(e) => setForm((f) => ({ ...f, estimatedUnitCostPerSqFt: Number(e.target.value) }))}
              />
            </FormField>
            <FormField label="Revision">
              <Input
                value={form.revision}
                onChange={(e) => setForm((f) => ({ ...f, revision: e.target.value.toUpperCase() }))}
              />
            </FormField>
            <FormField label="Status">
              <Select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as DesignStatus }))}
              >
                <option value="draft">Draft</option>
                <option value="pending_review">Pending Review</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </Select>
            </FormField>
            <FormField label="Revision / Change Summary" className="sm:col-span-2">
              <Input
                value={form.changeSummary}
                onChange={(e) => setForm((f) => ({ ...f, changeSummary: e.target.value }))}
                placeholder="Note what changed in this revision"
              />
            </FormField>
            <FormField label="Notes" className="sm:col-span-2">
              <Textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </FormField>
          </div>
        </div>
      </form>
    </Modal>
  );
};

const DesignDetailView: React.FC<{ id: string }> = ({ id }) => {
  const { db, setDesignStatus, saveDesign, toggleArchiveDesign, addComment } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'catalogue');
  const navigate = useNavigate();

  const design = db.designs.find((d) => d.id === id);
  const [editOpen, setEditOpen] = useState(false);
  const [calcAreaSqFt, setCalcAreaSqFt] = useState(1200);

  if (!design) {
    return (
      <EmptyState
        title="Design not found"
        description="The requested catalogue record could not be located."
        action={<Button onClick={() => navigate('/catalogue')}>Back to Catalogue</Button>}
      />
    );
  }

  const linkedOrders = db.orders.filter((o) => o.designId === design.id);
  const linkedBatches = db.batches.filter((b) => b.designId === design.id);
  const linkedStock = db.stockLots.filter((s) => s.designId === design.id);
  const comments = db.comments.filter((c) => c.entityType === 'design' && c.entityId === design.id);
  const conv = calculateOrderQuantities(calcAreaSqFt, design.boxCoverageSqFt, design.piecesPerBox);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${design.designCode} — ${design.name}`}
        subtitle={`SKU ${design.sku} • Revision ${design.revision} • Ref ${design.refCode}`}
        badge={<StatusBadge status={design.archived ? 'archived' : design.status} />}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => navigate('/catalogue')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Catalogue
            </Button>
            {perms.canUpdate && (
              <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
                <Edit2 className="h-3.5 w-3.5" /> Edit
              </Button>
            )}
            {perms.canCreate && design.status === 'draft' && (
              <Button variant="navy" size="sm" onClick={() => setDesignStatus(design.id, 'pending_review')}>
                Submit for Review
              </Button>
            )}
            {perms.canApprove && design.status === 'pending_review' && (
              <>
                <Button variant="primary" size="sm" onClick={() => setDesignStatus(design.id, 'approved')}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDesignStatus(design.id, 'rejected')}>
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </Button>
              </>
            )}
            {perms.canArchive && (
              <Button variant="outline" size="sm" onClick={() => toggleArchiveDesign(design.id)}>
                {design.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                {design.archived ? 'Restore' : 'Archive'}
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 space-y-4">
          <PatternSwatch
            motif={design.motif}
            colourHex={design.colourHex}
            accentHex={design.accentHex}
            imageUrl={design.patternImageUrl}
            size="full"
            className="h-56"
          />
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-[var(--text-muted)]">Tile Type</dt>
              <dd className="font-semibold text-[var(--text-primary)]">{design.tileType}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Size & Finish</dt>
              <dd className="font-semibold text-[var(--text-primary)]">
                {design.size} • {design.finish}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Colour</dt>
              <dd className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full border border-black/20" style={{ backgroundColor: design.colourHex }} />
                {design.colour}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Box Spec</dt>
              <dd className="font-semibold text-[var(--text-primary)]">
                {design.boxCoverageSqFt} sq.ft / {design.piecesPerBox} pcs
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Selling Price</dt>
              <dd className="font-bold text-[#c2593f] text-sm">{formatInr(design.sellingPricePerSqFt)} / sq.ft</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Est. Unit Cost (Demo)</dt>
              <dd className="font-semibold text-[var(--text-primary)]">{formatInr(design.estimatedUnitCostPerSqFt)} / sq.ft</dd>
            </div>
          </dl>
          {design.notes && (
            <p className="text-xs text-[var(--text-secondary)] rounded-lg bg-[var(--bg-surface-muted)] p-3 border border-[var(--border-subtle)]">
              {design.notes}
            </p>
          )}
        </Card>

        <div className="lg:col-span-7 space-y-4">
          {/* Live Area Conversion Calculator */}
          <Card>
            <div className="flex items-center gap-2 mb-3">
              <Calculator className="h-4 w-4 text-[#c2593f]" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Area ↔ Box / Piece Conversion Calculator
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <FormField label="Order Area (sq.ft)">
                <Input
                  type="number"
                  min="1"
                  value={calcAreaSqFt}
                  onChange={(e) => setCalcAreaSqFt(Math.max(0, Number(e.target.value)))}
                />
              </FormField>
              <div className="rounded-lg bg-[var(--bg-surface-muted)] p-2.5 border border-[var(--border-subtle)]">
                <div className="text-[10.5px] text-[var(--text-muted)]">Required Boxes</div>
                <div className="text-lg font-bold text-[#14213d] dark:text-white tabular-nums">
                  {formatNumber(conv.requiredBoxes)}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface-muted)] p-2.5 border border-[var(--border-subtle)]">
                <div className="text-[10.5px] text-[var(--text-muted)]">Total Pieces</div>
                <div className="text-lg font-bold text-[#14213d] dark:text-white tabular-nums">
                  {formatNumber(conv.requiredPieces)}
                </div>
              </div>
              <div className="rounded-lg bg-[#fdf3f0] dark:bg-[#3a1f18] p-2.5 border border-[#f2d0c6] dark:border-[#6a3527]">
                <div className="text-[10.5px] text-[#c2593f]">Est. Value (List)</div>
                <div className="text-sm font-bold text-[#c2593f] tabular-nums">
                  {formatInr(conv.allocatedCoverageSqFt * design.sellingPricePerSqFt)}
                </div>
              </div>
            </div>
            <div className="mt-2 text-[11px] text-[var(--text-muted)]">
              Allocated coverage: <strong>{conv.allocatedCoverageSqFt} sq.ft</strong> ({convertArea(conv.allocatedCoverageSqFt, 'sq.ft', 'sq.m')} sq.m) • Rounding buffer: +{conv.excessCoverageSqFt} sq.ft.
            </div>
          </Card>

          {/* Revision History */}
          <Card padded={false}>
            <div className="px-4 py-3 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Revision History ({design.revisions.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-surface-muted)] text-[11px] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-2">Rev</th>
                    <th className="px-4 py-2">Date</th>
                    <th className="px-4 py-2">Author</th>
                    <th className="px-4 py-2">Summary</th>
                    <th className="px-4 py-2 text-right">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {design.revisions.map((r, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2 font-mono font-bold text-[#c2593f]">{r.revision}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{formatDate(r.date)}</td>
                      <td className="px-4 py-2">{r.author}</td>
                      <td className="px-4 py-2 text-[var(--text-secondary)]">{r.changeSummary}</td>
                      <td className="px-4 py-2 text-right font-semibold">{formatInr(r.sellingPricePerSqFt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Linked Records Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card>
              <div className="text-xs text-[var(--text-muted)]">Linked Orders</div>
              <div className="text-xl font-bold text-[var(--text-primary)] mt-1">{linkedOrders.length}</div>
              <Link to="/orders" className="text-[11px] font-semibold text-[#c2593f] hover:underline">
                View Orders →
              </Link>
            </Card>
            <Card>
              <div className="text-xs text-[var(--text-muted)]">Production Batches</div>
              <div className="text-xl font-bold text-[var(--text-primary)] mt-1">{linkedBatches.length}</div>
              <Link to="/batches" className="text-[11px] font-semibold text-[#c2593f] hover:underline">
                View Batches →
              </Link>
            </Card>
            <Card>
              <div className="text-xs text-[var(--text-muted)]">Available Stock Boxes</div>
              <div className="text-xl font-bold text-[var(--text-primary)] mt-1">
                {linkedStock.reduce((a, s) => a + s.availableBoxes, 0)}
              </div>
              <Link to="/stock" className="text-[11px] font-semibold text-[#c2593f] hover:underline">
                View Stock →
              </Link>
            </Card>
          </div>
        </div>
      </div>

      <CommentsPanel
        comments={comments}
        onSubmit={(msg) => addComment('design', design.id, msg)}
      />

      <DesignFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editing={design}
        onSave={(payload) => {
          const res = saveDesign(payload);
          if (res.ok) setEditOpen(false);
          return res;
        }}
      />
    </div>
  );
};
