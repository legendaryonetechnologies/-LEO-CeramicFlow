import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Factory,
  Kanban,
  List,
  Plus,
  Search,
  UserPlus,
} from 'lucide-react';
import { useCeramicStore } from '../store/useCeramicStore';
import { OrderPriority, OrderStatus, TileGrade } from '../types/domain';
import { calculateOrderQuantities } from '../utils/calculations';
import { exportToCsv, exportToExcel } from '../utils/exports';
import { formatDate, formatInr, formatNumber, isOverdue, todayIso } from '../utils/format';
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

const GRADES: TileGrade[] = ['Premium (A)', 'Standard (B)', 'Commercial (C)'];

export const OrdersPage: React.FC = () => {
  const { id } = useParams();
  if (id) return <OrderDetailView id={id} />;
  return <OrdersListView />;
};

const OrdersListView: React.FC = () => {
  const { db, saveOrder, saveBuyer, pushToast } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'orders');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<'table' | 'kanban' | 'buyers'>('table');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [buyerModalOpen, setBuyerModalOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('new') === '1' && perms.canCreate) {
      setOrderModalOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, perms.canCreate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.orders
      .filter((o) => !o.archived)
      .filter((o) => (statusFilter === 'all' ? true : o.status === statusFilter))
      .filter((o) => (priorityFilter === 'all' ? true : o.priority === priorityFilter))
      .filter((o) => {
        if (!q) return true;
        const buyer = db.buyers.find((b) => b.id === o.buyerId)?.name ?? '';
        const batch = db.batches.find((b) => b.id === o.plannedBatchId)?.batchCode ?? '';
        return [o.refCode, buyer, o.skuSnapshot, o.designNameSnapshot, batch, o.grade].some((v) =>
          v.toLowerCase().includes(q)
        );
      });
  }, [db.orders, db.buyers, db.batches, query, statusFilter, priorityFilter]);

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = [
      'Order Ref',
      'Buyer',
      'SKU',
      'Design',
      'Grade',
      'Requested Area (sq.ft)',
      'Required Boxes',
      'Required Pieces',
      'Planned Batch',
      'Due Date',
      'Priority',
      'Rate (INR/sq.ft)',
      'Est. Value (INR)',
      'Status',
    ];
    const rows = filtered.map((o) => [
      o.refCode,
      db.buyers.find((b) => b.id === o.buyerId)?.name ?? 'Unknown',
      o.skuSnapshot,
      o.designNameSnapshot,
      o.grade,
      o.requestedAreaSqFt,
      o.requiredBoxes,
      o.requiredPieces,
      db.batches.find((b) => b.id === o.plannedBatchId)?.batchCode ?? 'Unassigned',
      o.dueDate,
      o.priority,
      o.quoteRatePerSqFt,
      o.estimatedOrderValueInr,
      o.status,
    ]);
    if (kind === 'csv') exportToCsv('LEO-CeramicFlow-Orders', headers, rows);
    else exportToExcel('LEO-CeramicFlow-Orders', 'Orders', headers, rows);
    pushToast({ type: 'success', title: `Exported ${filtered.length} order(s)` });
  };

  const kanbanCols: { status: OrderStatus; title: string }[] = [
    { status: 'confirmed', title: 'Confirmed' },
    { status: 'batch_planned', title: 'Batch Planned' },
    { status: 'in_production', title: 'In Production' },
    { status: 'ready_for_dispatch', title: 'Ready to Dispatch' },
    { status: 'partially_dispatched', title: 'Partial Dispatch' },
    { status: 'dispatched', title: 'Dispatched' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Orders & Batch Planning"
        subtitle="Convert buyer order area into exact box and piece requirements from catalogue snapshots and plan batches."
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
              <Button variant="secondary" size="sm" onClick={() => setBuyerModalOpen(true)}>
                <UserPlus className="h-3.5 w-3.5" /> Add Buyer
              </Button>
            )}
            {perms.canCreate && (
              <Button variant="primary" size="sm" onClick={() => setOrderModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Order
              </Button>
            )}
          </>
        }
      />

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order ref, buyer, SKU, batch..."
              className="pl-9"
            />
          </div>
          {viewMode !== 'buyers' && (
            <>
              <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="confirmed">Confirmed</option>
                <option value="batch_planned">Batch Planned</option>
                <option value="in_production">In Production</option>
                <option value="ready_for_dispatch">Ready for Dispatch</option>
                <option value="partially_dispatched">Partially Dispatched</option>
                <option value="dispatched">Dispatched</option>
                <option value="on_hold">On Hold</option>
              </Select>
              <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="w-32">
                <option value="all">All Priority</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </Select>
            </>
          )}
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-0.5 ml-auto">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md flex items-center gap-1 cursor-pointer ${viewMode === 'table' ? 'bg-[var(--bg-surface)] text-[#c2593f] shadow-xs' : 'text-[var(--text-muted)]'}`}
            >
              <List className="h-3.5 w-3.5" /> Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md flex items-center gap-1 cursor-pointer ${viewMode === 'kanban' ? 'bg-[var(--bg-surface)] text-[#c2593f] shadow-xs' : 'text-[var(--text-muted)]'}`}
            >
              <Kanban className="h-3.5 w-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('buyers')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md flex items-center gap-1 cursor-pointer ${viewMode === 'buyers' ? 'bg-[var(--bg-surface)] text-[#c2593f] shadow-xs' : 'text-[var(--text-muted)]'}`}
            >
              Buyers ({db.buyers.length})
            </button>
          </div>
        </div>
      </Card>

      {viewMode === 'buyers' ? (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="px-4 py-3">Ref / Distributor</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Tier</th>
                  <th className="px-4 py-3 text-right">Demo Credit Limit</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {db.buyers.map((b) => (
                  <tr key={b.id} className="hover:bg-[var(--bg-surface-muted)]">
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] text-[#c2593f]">{b.refCode}</div>
                      <div className="font-semibold text-[var(--text-primary)]">{b.name}</div>
                    </td>
                    <td className="px-4 py-3">{b.city}, {b.state}</td>
                    <td className="px-4 py-3">
                      <div>{b.contactPerson}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{b.phone}</div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status="active" label={b.tier} /></td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatInr(b.creditLimitInr)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {db.orders.filter((o) => o.buyerId === b.id).length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {kanbanCols.map((col) => {
            const items = filtered.filter((o) => o.status === col.status);
            return (
              <div
                key={col.status}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-2.5 flex flex-col gap-2 min-h-[260px]"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                    {col.title}
                  </span>
                  <span className="rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold">
                    {items.length}
                  </span>
                </div>
                {items.map((ord) => {
                  const buyer = db.buyers.find((b) => b.id === ord.buyerId);
                  return (
                    <Link
                      key={ord.id}
                      to={`/orders/${ord.id}`}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 hover:border-[#c2593f] transition-colors shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[10.5px] font-bold text-[#c2593f]">
                          {ord.refCode}
                        </span>
                        <StatusBadge status={ord.priority} />
                      </div>
                      <div className="text-xs font-semibold text-[var(--text-primary)] mt-1 line-clamp-1">
                        {buyer?.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] line-clamp-1">
                        {ord.designNameSnapshot}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                        <span>{ord.requiredBoxes} boxes</span>
                        <span>{formatDate(ord.dueDate)}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No orders found"
          description="Create a buyer order to translate area into boxes/pieces and trigger batch planning."
          action={
            perms.canCreate ? (
              <Button variant="primary" size="sm" onClick={() => setOrderModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Order
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="px-4 py-3">Ref ID / Buyer</th>
                  <th className="px-4 py-3">SKU / Grade</th>
                  <th className="px-4 py-3 text-right">Area / Boxes / Pcs</th>
                  <th className="px-4 py-3">Planned Batch</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3 text-right">Value (INR)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((ord) => {
                  const buyer = db.buyers.find((b) => b.id === ord.buyerId);
                  const batch = db.batches.find((b) => b.id === ord.plannedBatchId);
                  const overdue = ord.status !== 'dispatched' && isOverdue(ord.dueDate);
                  return (
                    <tr key={ord.id} className="hover:bg-[var(--bg-surface-muted)]">
                      <td className="px-4 py-3">
                        <Link to={`/orders/${ord.id}`} className="font-mono font-semibold text-[#c2593f] hover:underline">
                          {ord.refCode}
                        </Link>
                        <div className="font-medium text-[var(--text-primary)]">{buyer?.name ?? 'Unknown'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--text-primary)]">{ord.designNameSnapshot}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-[10.5px] text-[var(--text-muted)]">{ord.skuSnapshot}</span>
                          <GradeBadge grade={ord.grade} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <div className="font-semibold">{formatNumber(ord.requiredBoxes)} boxes</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {formatNumber(ord.allocatedCoverageSqFt, 1)} sq.ft • {formatNumber(ord.requiredPieces)} pcs
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {batch ? (
                          <Link to={`/batches/${batch.id}`} className="font-mono text-[11px] font-semibold text-[#14213d] dark:text-[#9cb4e3] hover:underline">
                            {batch.batchCode}
                          </Link>
                        ) : (
                          <span className="text-[11px] text-[var(--text-muted)]">Unassigned</span>
                        )}
                      </td>
                      <td className={`px-4 py-3 whitespace-nowrap ${overdue ? 'text-rose-600 font-bold' : ''}`}>
                        {formatDate(ord.dueDate)}
                        {overdue && <span className="block text-[10px]">OVERDUE</span>}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={ord.priority} />
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatInr(ord.estimatedOrderValueInr)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={ord.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="xs" onClick={() => navigate(`/orders/${ord.id}`)}>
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

      <NewOrderModal
        open={orderModalOpen}
        onClose={() => setOrderModalOpen(false)}
        onSave={(payload) => {
          const res = saveOrder(payload);
          if (res.ok) setOrderModalOpen(false);
          return res;
        }}
      />

      <NewBuyerModal
        open={buyerModalOpen}
        onClose={() => setBuyerModalOpen(false)}
        onSave={(payload) => {
          const res = saveBuyer(payload);
          if (res.ok) setBuyerModalOpen(false);
          return res;
        }}
      />
    </div>
  );
};

const NewOrderModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSave: (p: Parameters<ReturnType<typeof useCeramicStore.getState>['saveOrder']>[0]) => { ok: boolean; error?: string };
}> = ({ open, onClose, onSave }) => {
  const { db } = useCeramicStore();
  const eligibleDesigns = db.settings.rules.requireDesignApprovalBeforeOrder
    ? db.designs.filter((d) => d.status === 'approved' && !d.archived)
    : db.designs.filter((d) => !d.archived);

  const [buyerId, setBuyerId] = useState(db.buyers[0]?.id ?? '');
  const [designId, setDesignId] = useState(eligibleDesigns[0]?.id ?? '');
  const [grade, setGrade] = useState<TileGrade>('Premium (A)');
  const [area, setArea] = useState(1500);
  const [dueDate, setDueDate] = useState('2027-01-15');
  const [priority, setPriority] = useState<OrderPriority>('normal');
  const [rate, setRate] = useState(eligibleDesigns[0]?.sellingPricePerSqFt ?? 68);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      const first = eligibleDesigns[0];
      if (first && !eligibleDesigns.some((d) => d.id === designId)) {
        setDesignId(first.id);
        setRate(first.sellingPricePerSqFt);
      }
    }
  }, [open, eligibleDesigns, designId]);

  const selectedDesign = db.designs.find((d) => d.id === designId);
  const calc = selectedDesign
    ? calculateOrderQuantities(Number(area) || 0, selectedDesign.boxCoverageSqFt, selectedDesign.piecesPerBox)
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSave({
      buyerId,
      designId,
      grade,
      requestedAreaSqFt: Number(area),
      dueDate,
      priority,
      quoteRatePerSqFt: Number(rate),
      orderDate: todayIso(),
      notes,
    });
    if (!res.ok) setError(res.error ?? 'Could not create order.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Buyer Order"
      subtitle="Order area is automatically translated to whole boxes & pieces using the catalogue snapshot."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit}>Create Order</Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{error}</div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Buyer / Distributor" required>
            <Select value={buyerId} onChange={(e) => setBuyerId(e.target.value)}>
              {db.buyers.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.city})</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Design / SKU" required>
            <Select
              value={designId}
              onChange={(e) => {
                setDesignId(e.target.value);
                const d = db.designs.find((x) => x.id === e.target.value);
                if (d) setRate(d.sellingPricePerSqFt);
              }}
            >
              {eligibleDesigns.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.designCode} — {d.name} ({d.size})
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Requested Grade" required>
            <Select value={grade} onChange={(e) => setGrade(e.target.value as TileGrade)}>
              {GRADES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Required Area (sq.ft)" required>
            <Input type="number" min="1" value={area} onChange={(e) => setArea(Number(e.target.value))} />
          </FormField>
          <FormField label="Quote Rate (₹ / sq.ft)" required>
            <Input type="number" step="0.5" min="0" value={rate} onChange={(e) => setRate(Number(e.target.value))} />
          </FormField>
          <FormField label="Due Date" required>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </FormField>
          <FormField label="Priority">
            <Select value={priority} onChange={(e) => setPriority(e.target.value as OrderPriority)}>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          </FormField>
        </div>

        {selectedDesign && calc && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-[var(--text-muted)]">Required Boxes</div>
              <div className="text-lg font-bold text-[#14213d] dark:text-white">{formatNumber(calc.requiredBoxes)}</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">Total Pieces</div>
              <div className="text-lg font-bold text-[#14213d] dark:text-white">{formatNumber(calc.requiredPieces)}</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">Allocated Coverage</div>
              <div className="text-sm font-bold text-[var(--text-primary)] mt-1">{calc.allocatedCoverageSqFt} sq.ft</div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">Est. Order Value</div>
              <div className="text-sm font-bold text-[#c2593f] mt-1">{formatInr(calc.allocatedCoverageSqFt * Number(rate || 0))}</div>
            </div>
          </div>
        )}

        <FormField label="Notes">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery preference or packing notes..." />
        </FormField>
      </form>
    </Modal>
  );
};

const NewBuyerModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSave: (p: Parameters<ReturnType<typeof useCeramicStore.getState>['saveBuyer']>[0]) => { ok: boolean; error?: string };
}> = ({ open, onClose, onSave }) => {
  const [name, setName] = useState('');
  const [city, setCity] = useState('Salem');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('+91 98400 00000');
  const [email, setEmail] = useState('demo@distributor.example');
  const [tier, setTier] = useState<'Regional Hub' | 'Showroom Partner' | 'Project Dealer'>('Showroom Partner');
  const [creditLimitInr, setCreditLimitInr] = useState(500000);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSave({
      name,
      city,
      state: 'Tamil Nadu',
      contactPerson: contactPerson || 'Demo Contact',
      phone,
      email,
      tier,
      creditLimitInr: Number(creditLimitInr),
      status: 'active',
    });
    if (!res.ok) setError(res.error ?? 'Failed to save buyer.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Distributor / Buyer"
      subtitle="Fictional demo contact details only."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit}>Save Buyer</Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
        <FormField label="Distributor Name" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Erode Tile Emporium (Demo)" />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="City"><Input value={city} onChange={(e) => setCity(e.target.value)} /></FormField>
          <FormField label="Contact Person"><Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} /></FormField>
          <FormField label="Phone (Demo)"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></FormField>
          <FormField label="Email (Demo)"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></FormField>
          <FormField label="Tier">
            <Select value={tier} onChange={(e) => setTier(e.target.value as typeof tier)}>
              <option value="Regional Hub">Regional Hub</option>
              <option value="Showroom Partner">Showroom Partner</option>
              <option value="Project Dealer">Project Dealer</option>
            </Select>
          </FormField>
          <FormField label="Demo Credit Limit (INR)">
            <Input type="number" min="0" value={creditLimitInr} onChange={(e) => setCreditLimitInr(Number(e.target.value))} />
          </FormField>
        </div>
      </form>
    </Modal>
  );
};

const OrderDetailView: React.FC<{ id: string }> = ({ id }) => {
  const { db, setOrderStatus, reserveStockForOrder, addComment } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'orders');
  const navigate = useNavigate();

  const order = db.orders.find((o) => o.id === id);
  const [reserveLotId, setReserveLotId] = useState('');
  const [reserveBoxes, setReserveBoxes] = useState(10);

  if (!order) {
    return (
      <EmptyState
        title="Order not found"
        description="The requested buyer order does not exist."
        action={<Button onClick={() => navigate('/orders')}>Back to Orders</Button>}
      />
    );
  }

  const buyer = db.buyers.find((b) => b.id === order.buyerId);
  const batch = db.batches.find((b) => b.id === order.plannedBatchId);
  const matchingStock = db.stockLots.filter(
    (s) => s.designId === order.designId && s.grade === order.grade && s.status !== 'held' && s.availableBoxes > 0
  );
  const linkedDispatches = db.dispatches.filter((d) => d.orderId === order.id);
  const comments = db.comments.filter((c) => c.entityType === 'order' && c.entityId === order.id);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Order ${order.refCode}`}
        subtitle={`${buyer?.name ?? 'Unknown buyer'} • ${order.designNameSnapshot} (${order.skuSnapshot})`}
        badge={<StatusBadge status={order.status} />}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => navigate('/orders')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Orders
            </Button>
            {!order.plannedBatchId && perms.canCreate && (
              <Button variant="navy" size="sm" onClick={() => navigate(`/batches?newForOrder=${order.id}`)}>
                <Factory className="h-3.5 w-3.5" /> Plan Batch
              </Button>
            )}
            {order.status !== 'dispatched' && order.status !== 'cancelled' && (
              <Button variant="primary" size="sm" onClick={() => navigate(`/dispatch?newForOrder=${order.id}`)}>
                Create Dispatch
              </Button>
            )}
            {perms.canUpdate && order.status !== 'on_hold' && order.status !== 'dispatched' && (
              <Button variant="outline" size="sm" onClick={() => setOrderStatus(order.id, 'on_hold')}>
                Put On Hold
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
        <Card>
          <div className="text-xs text-[var(--text-muted)]">Required Boxes</div>
          <div className="text-2xl font-bold mt-1">{formatNumber(order.requiredBoxes)}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">{formatNumber(order.requiredPieces)} pcs</div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-muted)]">Reserved / Dispatched</div>
          <div className="text-2xl font-bold mt-1 text-[#c2593f]">
            {order.reservedBoxes} / {order.dispatchedBoxes}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">boxes fulfilled</div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-muted)]">Allocated Coverage</div>
          <div className="text-2xl font-bold mt-1">{formatNumber(order.allocatedCoverageSqFt, 1)}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">sq.ft ({order.sizeSnapshot})</div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-muted)]">Estimated Value</div>
          <div className="text-2xl font-bold mt-1 text-emerald-700 dark:text-emerald-400">
            {formatInr(order.estimatedOrderValueInr)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">@{formatInr(order.quoteRatePerSqFt)}/sq.ft</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6 space-y-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Snapshot & Planning Details</h3>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div><dt className="text-[var(--text-muted)]">Grade</dt><dd className="mt-0.5"><GradeBadge grade={order.grade} /></dd></div>
            <div><dt className="text-[var(--text-muted)]">Priority</dt><dd className="mt-0.5"><StatusBadge status={order.priority} /></dd></div>
            <div><dt className="text-[var(--text-muted)]">Order Date</dt><dd className="font-semibold">{formatDate(order.orderDate)}</dd></div>
            <div><dt className="text-[var(--text-muted)]">Due Date</dt><dd className="font-semibold">{formatDate(order.dueDate)}</dd></div>
            <div><dt className="text-[var(--text-muted)]">Box Spec Snapshot</dt><dd className="font-semibold">{order.boxCoverageSnapshot} sq.ft • {order.piecesPerBoxSnapshot} pcs/box</dd></div>
            <div>
              <dt className="text-[var(--text-muted)]">Planned Batch</dt>
              <dd>
                {batch ? (
                  <Link to={`/batches/${batch.id}`} className="font-mono font-semibold text-[#c2593f] hover:underline">
                    {batch.batchCode} ({batch.stage.replace('_', ' ')})
                  </Link>
                ) : (
                  <span className="text-[var(--text-muted)]">Not yet planned</span>
                )}
              </dd>
            </div>
          </dl>
          {order.notes && (
            <div className="rounded-lg bg-[var(--bg-surface-muted)] p-3 text-xs text-[var(--text-secondary)]">
              {order.notes}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-6 space-y-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Reserve Matching Stock Lot</h3>
          {matchingStock.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No available stock lots match exact SKU <strong>{order.skuSnapshot}</strong> and grade <strong>{order.grade}</strong>.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <FormField label="Stock Lot" className="sm:col-span-2">
                <Select value={reserveLotId || matchingStock[0].id} onChange={(e) => setReserveLotId(e.target.value)}>
                  {matchingStock.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.refCode} • {s.palletCode} ({s.availableBoxes} boxes avail)
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Boxes">
                <Input type="number" min="1" value={reserveBoxes} onChange={(e) => setReserveBoxes(Number(e.target.value))} />
              </FormField>
              <Button
                variant="navy"
                size="sm"
                className="sm:col-span-3"
                onClick={() => reserveStockForOrder(order.id, reserveLotId || matchingStock[0].id, Number(reserveBoxes))}
              >
                Reserve Stock for Order
              </Button>
            </div>
          )}

          {linkedDispatches.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-subtle)]">
              <h4 className="text-xs font-semibold text-[var(--text-secondary)] mb-2">Linked Dispatches</h4>
              <div className="space-y-1.5">
                {linkedDispatches.map((d) => (
                  <Link
                    key={d.id}
                    to={`/dispatch/${d.id}`}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs hover:bg-[var(--bg-surface-muted)]"
                  >
                    <span className="font-mono font-semibold text-[#c2593f]">{d.refCode} ({d.invoiceNo})</span>
                    <span>{d.boxes} boxes • <StatusBadge status={d.status} /></span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <CommentsPanel comments={comments} onSubmit={(msg) => addComment('order', order.id, msg)} />
    </div>
  );
};
