import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Wallet,
} from 'lucide-react';
import { useCeramicStore } from '../store/useCeramicStore';
import { PaymentMethod, ReturnDisposition } from '../types/domain';
import { calculateDispatchFinancials } from '../utils/calculations';
import { exportToCsv, exportToExcel, exportToPdf } from '../utils/exports';
import { formatDate, formatInr, formatNumber, todayIso } from '../utils/format';
import { getPermissions } from '../utils/permissions';
import {
  Button,
  Card,
  CommentsPanel,
  ConfirmDialog,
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

export const DispatchPage: React.FC = () => {
  const { id } = useParams();
  if (id) return <DispatchDetailView id={id} />;
  return <DispatchListView />;
};

const DispatchListView: React.FC = () => {
  const { db, createDispatch, pushToast } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'dispatch');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [preselectedOrderId, setPreselectedOrderId] = useState('');

  useEffect(() => {
    const oid = searchParams.get('newForOrder');
    if (oid && perms.canCreate) {
      setPreselectedOrderId(oid);
      setModalOpen(true);
      searchParams.delete('newForOrder');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, perms.canCreate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.dispatches
      .filter((d) => (statusFilter === 'all' ? true : d.status === statusFilter))
      .filter((d) => {
        if (!q) return true;
        const buyer = db.buyers.find((b) => b.id === d.buyerId)?.name ?? '';
        const order = db.orders.find((o) => o.id === d.orderId)?.refCode ?? '';
        return [d.refCode, d.invoiceNo, buyer, order, d.skuSnapshot, d.vehicleLabel].some((v) =>
          v.toLowerCase().includes(q)
        );
      });
  }, [db.dispatches, db.buyers, db.orders, query, statusFilter]);

  const totals = useMemo(() => {
    const active = filtered.filter((d) => d.invoiceStatus !== 'voided');
    return {
      boxes: active.reduce((a, d) => a + d.boxes, 0),
      netInr: active.reduce((a, d) => a + d.netAmountInr - d.returnedCreditInr, 0),
      marginInr: active.reduce((a, d) => a + d.grossMarginInr, 0),
      balanceInr: active.reduce((a, d) => a + d.balanceDueInr, 0),
    };
  }, [filtered]);

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = ['Dispatch Ref', 'Invoice', 'Buyer', 'Order', 'SKU', 'Grade', 'Boxes', 'Area (sq.ft)', 'Rate', 'Net (INR)', 'Paid (INR)', 'Balance (INR)', 'Est Margin (INR)', 'Status'];
    const rows = filtered.map((d) => [
      d.refCode,
      d.invoiceNo,
      db.buyers.find((b) => b.id === d.buyerId)?.name ?? 'Buyer',
      db.orders.find((o) => o.id === d.orderId)?.refCode ?? '',
      d.skuSnapshot,
      d.gradeSnapshot,
      d.boxes,
      d.coverageSqFt,
      d.ratePerSqFt,
      d.netAmountInr,
      d.paidAmountInr,
      d.balanceDueInr,
      d.grossMarginInr,
      d.status,
    ]);
    if (kind === 'csv') exportToCsv('LEO-CeramicFlow-Dispatches', headers, rows);
    else exportToExcel('LEO-CeramicFlow-Dispatches', 'Dispatches', headers, rows);
    pushToast({ type: 'success', title: `Exported ${filtered.length} dispatch record(s)` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Distributor Sales & Dispatch"
        subtitle="Fulfil exact SKU and grade lots, track partial deliveries, demo invoices, payments, returns and gross margin."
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
              <Button variant="primary" size="sm" onClick={() => { setPreselectedOrderId(''); setModalOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> Create Dispatch
              </Button>
            )}
          </>
        }
      />

      <DemoNotice>
        <strong>Simulated Commercial Entries:</strong> Invoices, payments, carriers and margins are demonstration records only — no live payment gateway, GST filing, or carrier tracking is connected.
      </DemoNotice>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card><div className="text-xs text-[var(--text-muted)]">Shipped Boxes</div><div className="text-xl font-bold mt-1">{formatNumber(totals.boxes)}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Net Sales (INR)</div><div className="text-xl font-bold mt-1">{formatInr(totals.netInr)}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Est. Gross Margin</div><div className="text-xl font-bold mt-1 text-emerald-700 dark:text-emerald-400">{formatInr(totals.marginInr)}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Outstanding Due</div><div className="text-xl font-bold mt-1 text-[#c2593f]">{formatInr(totals.balanceInr)}</div></Card>
      </div>

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dispatch, invoice, buyer, order, SKU..." className="pl-9" />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
            <option value="all">All Statuses</option>
            <option value="dispatched">Dispatched</option>
            <option value="partially_delivered">Partially Delivered</option>
            <option value="delivered">Delivered</option>
            <option value="returned">Returned</option>
            <option value="cancelled">Cancelled / Voided</option>
          </Select>
        </div>
      </Card>

      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="px-4 py-3">Dispatch / Invoice</th>
                <th className="px-4 py-3">Buyer / Order</th>
                <th className="px-4 py-3">SKU & Grade</th>
                <th className="px-4 py-3 text-right">Boxes / Area</th>
                <th className="px-4 py-3 text-right">Net / Paid / Due</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((d) => {
                const buyer = db.buyers.find((b) => b.id === d.buyerId);
                const order = db.orders.find((o) => o.id === d.orderId);
                return (
                  <tr key={d.id} className="hover:bg-[var(--bg-surface-muted)]">
                    <td className="px-4 py-3">
                      <Link to={`/dispatch/${d.id}`} className="font-mono font-semibold text-[#c2593f] hover:underline">
                        {d.refCode}
                      </Link>
                      <div className="font-mono text-[10.5px] text-[var(--text-muted)]">{d.invoiceNo}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--text-primary)]">{buyer?.name ?? 'Buyer'}</div>
                      <div className="font-mono text-[10.5px] text-[var(--text-muted)]">{order?.refCode ?? '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px]">{d.skuSnapshot}</div>
                      <div className="mt-0.5"><GradeBadge grade={d.gradeSnapshot} /></div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <div className="font-semibold">{d.boxes} boxes</div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">{d.coverageSqFt} sq.ft</div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <div className="font-semibold">{formatInr(d.netAmountInr)}</div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">
                        Paid {formatInr(d.paidAmountInr)} • Due {formatInr(d.balanceDueInr)}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(d.dispatchDate)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={d.status} />
                        <StatusBadge status={d.invoiceStatus} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="xs" onClick={() => navigate(`/dispatch/${d.id}`)}>Open</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <CreateDispatchModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        preselectedOrderId={preselectedOrderId}
        onSave={(payload) => {
          const res = createDispatch(payload);
          if (res.ok) setModalOpen(false);
          return res;
        }}
      />
    </div>
  );
};

const CreateDispatchModal: React.FC<{
  open: boolean;
  onClose: () => void;
  preselectedOrderId?: string;
  onSave: (p: Parameters<ReturnType<typeof useCeramicStore.getState>['createDispatch']>[0]) => { ok: boolean; error?: string };
}> = ({ open, onClose, preselectedOrderId, onSave }) => {
  const { db } = useCeramicStore();
  const openOrders = db.orders.filter((o) => !o.archived && !['dispatched', 'cancelled'].includes(o.status));
  const [orderId, setOrderId] = useState(preselectedOrderId || openOrders[0]?.id || '');
  const [stockLotId, setStockLotId] = useState('');
  const [boxes, setBoxes] = useState(10);
  const [ratePerSqFt, setRatePerSqFt] = useState(70);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [vehicleLabel, setVehicleLabel] = useState('TN-33-XX-0129 (Demo Carrier)');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      const oid = preselectedOrderId || openOrders[0]?.id || '';
      setOrderId(oid);
      const ord = db.orders.find((o) => o.id === oid);
      if (ord) {
        setRatePerSqFt(ord.quoteRatePerSqFt);
        const rem = Math.max(1, ord.requiredBoxes - ord.dispatchedBoxes);
        setBoxes(Math.min(rem, 50));
      }
    }
  }, [open, preselectedOrderId]);

  const order = db.orders.find((o) => o.id === orderId);
  const matchingLots = order
    ? db.stockLots.filter(
        (s) => s.designId === order.designId && s.grade === order.grade && s.status !== 'held' && s.availableBoxes + s.reservedBoxes > 0
      )
    : [];
  const chosenLot = matchingLots.find((s) => s.id === stockLotId) ?? matchingLots[0];
  const design = chosenLot ? db.designs.find((d) => d.id === chosenLot.designId) : undefined;
  const fin = chosenLot && design
    ? calculateDispatchFinancials(Number(boxes) || 0, chosenLot.boxCoverageSqFt, Number(ratePerSqFt) || 0, design.estimatedUnitCostPerSqFt, Number(discountPercent) || 0, 0, 0)
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !chosenLot) {
      setError('No matching stock lot available for this order SKU and grade.');
      return;
    }
    const res = onSave({
      buyerId: order.buyerId,
      orderId: order.id,
      stockLotId: chosenLot.id,
      boxes: Number(boxes),
      ratePerSqFt: Number(ratePerSqFt),
      discountPercent: Number(discountPercent),
      dispatchDate: todayIso(),
      expectedDeliveryDate: todayIso(),
      vehicleLabel,
      notes,
    });
    if (!res.ok) setError(res.error ?? 'Dispatch failed.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Distributor Dispatch"
      subtitle="Only exact matching SKU & grade stock lots can fulfil an order."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} disabled={!chosenLot}>Post Dispatch & Invoice</Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
        <FormField label="Buyer Order" required>
          <Select
            value={orderId}
            onChange={(e) => {
              setOrderId(e.target.value);
              setStockLotId('');
              const ord = db.orders.find((o) => o.id === e.target.value);
              if (ord) setRatePerSqFt(ord.quoteRatePerSqFt);
            }}
          >
            {openOrders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.refCode} — {db.buyers.find((b) => b.id === o.buyerId)?.name} ({o.skuSnapshot}, {o.grade}, {o.requiredBoxes - o.dispatchedBoxes} boxes rem)
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Matching Stock Lot" required>
          {matchingLots.length === 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
              No available non-held stock lot matches <strong>{order?.skuSnapshot} ({order?.grade})</strong>. Pack accepted stock first.
            </div>
          ) : (
            <Select value={chosenLot?.id ?? ''} onChange={(e) => setStockLotId(e.target.value)}>
              {matchingLots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.refCode} • {s.palletCode} ({s.locationCode}) — {s.availableBoxes} avail / {s.reservedBoxes} reserved boxes
                </option>
              ))}
            </Select>
          )}
        </FormField>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <FormField label="Dispatch Boxes" required><Input type="number" min="1" value={boxes} onChange={(e) => setBoxes(Number(e.target.value))} /></FormField>
          <FormField label="Rate (₹ / sq.ft)"><Input type="number" step="0.5" min="0" value={ratePerSqFt} onChange={(e) => setRatePerSqFt(Number(e.target.value))} /></FormField>
          <FormField label="Discount %"><Input type="number" step="0.5" min="0" max="100" value={discountPercent} onChange={(e) => setDiscountPercent(Number(e.target.value))} /></FormField>
          <FormField label="Vehicle Label"><Input value={vehicleLabel} onChange={(e) => setVehicleLabel(e.target.value)} /></FormField>
        </div>

        {fin && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div><span className="text-[var(--text-muted)] block">Coverage</span><strong>{fin.coverageSqFt} sq.ft</strong></div>
            <div><span className="text-[var(--text-muted)] block">Net Invoice</span><strong className="text-[#c2593f]">{formatInr(fin.netAmountInr)}</strong></div>
            <div><span className="text-[var(--text-muted)] block">Est. Cost</span><strong>{formatInr(fin.costAmountInr)}</strong></div>
            <div><span className="text-[var(--text-muted)] block">Est. Margin</span><strong className="text-emerald-700 dark:text-emerald-400">{formatInr(fin.grossMarginInr)} ({fin.marginPct}%)</strong></div>
          </div>
        )}
        <FormField label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></FormField>
      </form>
    </Modal>
  );
};

const DispatchDetailView: React.FC<{ id: string }> = ({ id }) => {
  const { db, updateDispatchStatus, recordPayment, recordReturn, voidDispatch, addComment } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'dispatch');
  const navigate = useNavigate();

  const dsp = db.dispatches.find((d) => d.id === id);
  const [payOpen, setPayOpen] = useState(false);
  const [retOpen, setRetOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);

  const [payAmt, setPayAmt] = useState(dsp?.balanceDueInr ?? 0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('NEFT / RTGS (Demo)');
  const [payRef, setPayRef] = useState('DEMO-REF-001');

  const [retBoxes, setRetBoxes] = useState(1);
  const [retReason, setRetReason] = useState('Transit corner chip (demo label)');
  const [retDisp, setRetDisp] = useState<ReturnDisposition>('held');
  const [retCredit, setRetCredit] = useState(0);

  if (!dsp) {
    return (
      <EmptyState
        title="Dispatch not found"
        description="The requested dispatch record was not found."
        action={<Button onClick={() => navigate('/dispatch')}>Back to Dispatch</Button>}
      />
    );
  }

  const buyer = db.buyers.find((b) => b.id === dsp.buyerId);
  const comments = db.comments.filter((c) => c.entityType === 'dispatch' && c.entityId === dsp.id);

  const handlePrintPdf = () => {
    exportToPdf({
      filename: `LEO-CeramicFlow-${dsp.invoiceNo}`,
      title: `Demo Dispatch Note & Invoice — ${dsp.invoiceNo}`,
      subtitle: `Buyer: ${buyer?.name ?? 'Unknown'} • Dispatch Ref: ${dsp.refCode} • Vehicle: ${dsp.vehicleLabel}`,
      businessProfile: db.settings.businessProfile,
      summaryLines: [
        { label: 'Dispatch Date', value: formatDate(dsp.dispatchDate) },
        { label: 'Status', value: `${dsp.status} / ${dsp.invoiceStatus}` },
        { label: 'Net Invoice (INR)', value: formatInr(dsp.netAmountInr, 'INR ') },
        { label: 'Balance Due (INR)', value: formatInr(dsp.balanceDueInr, 'INR ') },
      ],
      headers: ['SKU', 'Grade', 'Boxes', 'Coverage (sq.ft)', 'Rate (INR)', 'Discount %', 'Net Amount (INR)'],
      rows: [[dsp.skuSnapshot, dsp.gradeSnapshot, dsp.boxes, dsp.coverageSqFt, dsp.ratePerSqFt, dsp.discountPercent, dsp.netAmountInr]],
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Dispatch ${dsp.refCode} • ${dsp.invoiceNo}`}
        subtitle={`${buyer?.name ?? 'Buyer'} • ${dsp.skuSnapshot} (${dsp.gradeSnapshot})`}
        badge={<StatusBadge status={dsp.status} />}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => navigate('/dispatch')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Dispatches
            </Button>
            <Button variant="secondary" size="sm" onClick={handlePrintPdf}>
              <Printer className="h-3.5 w-3.5" /> Invoice PDF
            </Button>
            {perms.canCreate && dsp.balanceDueInr > 0 && dsp.invoiceStatus !== 'voided' && (
              <Button variant="navy" size="sm" onClick={() => { setPayAmt(dsp.balanceDueInr); setPayOpen(true); }}>
                <Wallet className="h-3.5 w-3.5" /> Record Payment
              </Button>
            )}
            {perms.canUpdate && dsp.boxes - dsp.returnedBoxes > 0 && dsp.invoiceStatus !== 'voided' && (
              <Button variant="secondary" size="sm" onClick={() => setRetOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Log Return
              </Button>
            )}
            {perms.canArchive && dsp.paidAmountInr === 0 && dsp.invoiceStatus !== 'voided' && (
              <Button variant="danger" size="sm" onClick={() => setVoidOpen(true)}>
                Reverse / Void
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card><div className="text-xs text-[var(--text-muted)]">Boxes / Coverage</div><div className="text-2xl font-bold mt-1">{dsp.boxes}</div><div className="text-[11px] text-[var(--text-muted)]">{dsp.coverageSqFt} sq.ft</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Net Invoice</div><div className="text-2xl font-bold mt-1">{formatInr(dsp.netAmountInr)}</div><div className="text-[11px] text-[var(--text-muted)]">Discount {dsp.discountPercent}%</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Est. Gross Margin</div><div className="text-2xl font-bold mt-1 text-emerald-700 dark:text-emerald-400">{formatInr(dsp.grossMarginInr)}</div></Card>
        <Card><div className="text-xs text-[var(--text-muted)]">Balance Due</div><div className="text-2xl font-bold mt-1 text-[#c2593f]">{formatInr(dsp.balanceDueInr)}</div><div className="text-[11px] text-[var(--text-muted)]">Paid {formatInr(dsp.paidAmountInr)} • Credits {formatInr(dsp.returnedCreditInr)}</div></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Payment Entries (Demo)</h3>
            {dsp.status !== 'delivered' && dsp.invoiceStatus !== 'voided' && (
              <Button variant="outline" size="xs" onClick={() => updateDispatchStatus(dsp.id, 'delivered')}>
                Mark Delivered
              </Button>
            )}
          </div>
          {dsp.payments.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No demo payment entries recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {dsp.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-muted)] px-3 py-2 text-xs">
                  <div>
                    <div className="font-semibold">{p.method}</div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{p.referenceNote} • {formatDate(p.date)}</div>
                  </div>
                  <div className="font-bold text-emerald-700 dark:text-emerald-400">{formatInr(p.amountInr)}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3">Return Disposition Log</h3>
          {dsp.returns.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No returns logged against this shipment.</p>
          ) : (
            <div className="space-y-2">
              {dsp.returns.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg bg-[var(--bg-surface-muted)] px-3 py-2 text-xs">
                  <div>
                    <div className="font-semibold">{r.boxes} box(es) • <span className="capitalize">{r.disposition}</span></div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{r.reason} • {formatDate(r.date)}</div>
                  </div>
                  <div className="font-bold text-rose-600">-{formatInr(r.creditAmountInr)}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <CommentsPanel comments={comments} onSubmit={(msg) => addComment('dispatch', dsp.id, msg)} />

      {/* Payment Modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Record Demo Payment"
        subtitle="Local demonstration ledger entry only."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                const res = recordPayment(dsp.id, {
                  amountInr: Number(payAmt),
                  date: todayIso(),
                  method: payMethod,
                  referenceNote: payRef,
                });
                if (res.ok) setPayOpen(false);
              }}
            >
              Save Payment
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <FormField label={`Amount (INR) — Max ${formatInr(dsp.balanceDueInr)}`}>
            <Input type="number" step="0.01" min="1" value={payAmt} onChange={(e) => setPayAmt(Number(e.target.value))} />
          </FormField>
          <FormField label="Payment Method (Demo)">
            <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
              <option>NEFT / RTGS (Demo)</option>
              <option>Cheque (Demo)</option>
              <option>UPI (Demo)</option>
              <option>Cash Entry (Demo)</option>
            </Select>
          </FormField>
          <FormField label="Reference Note">
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </FormField>
        </div>
      </Modal>

      {/* Return Modal */}
      <Modal
        open={retOpen}
        onClose={() => setRetOpen(false)}
        title="Log Return Disposition"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRetOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                const res = recordReturn(dsp.id, {
                  boxes: Number(retBoxes),
                  date: todayIso(),
                  reason: retReason,
                  disposition: retDisp,
                  creditAmountInr: Number(retCredit),
                });
                if (res.ok) setRetOpen(false);
              }}
            >
              Save Return
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <FormField label={`Returned Boxes (max ${dsp.boxes - dsp.returnedBoxes})`}>
            <Input type="number" min="1" max={dsp.boxes - dsp.returnedBoxes} value={retBoxes} onChange={(e) => setRetBoxes(Number(e.target.value))} />
          </FormField>
          <FormField label="Disposition">
            <Select value={retDisp} onChange={(e) => setRetDisp(e.target.value as ReturnDisposition)}>
              <option value="held">Hold for Inspection</option>
              <option value="restocked">Restock to Available Lot</option>
              <option value="scrapped">Scrap / Reject</option>
            </Select>
          </FormField>
          <FormField label="Credit Amount (INR)">
            <Input type="number" min="0" value={retCredit} onChange={(e) => setRetCredit(Number(e.target.value))} />
          </FormField>
          <FormField label="Reason">
            <Input value={retReason} onChange={(e) => setRetReason(e.target.value)} />
          </FormField>
        </div>
      </Modal>

      <ConfirmDialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        onConfirm={() => voidDispatch(dsp.id)}
        title="Reverse / Void Dispatch?"
        description="This reverses the dispatch invoice and returns the dispatched boxes back to the originating stock lot and order."
        confirmLabel="Reverse Dispatch"
        danger
      />
    </div>
  );
};
