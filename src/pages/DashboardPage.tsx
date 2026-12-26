import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  Factory,
  Layers,
  Package,
  Plus,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCeramicStore } from '../store/useCeramicStore';
import {
  formatArea,
  formatDate,
  formatDateTime,
  formatInr,
  formatNumber,
  isOverdue,
} from '../utils/format';
import { getPermissions } from '../utils/permissions';
import { PatternSwatch } from '../components/common/PatternSwatch';
import {
  Button,
  Card,
  DemoNotice,
  GradeBadge,
  KpiCard,
  PageHeader,
  StatusBadge,
} from '../components/common/ui';

const GRADE_COLORS = ['#2d7d6a', '#c68b3f', '#64748b', '#b42318'];

export const DashboardPage: React.FC = () => {
  const { db } = useCeramicStore();
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'overdue'>('all');
  const displayUnit = db.settings.rules.defaultDisplayUnit;
  const orderPerms = getPermissions(db.activeRole, 'orders');
  const designPerms = getPermissions(db.activeRole, 'catalogue');

  const metrics = useMemo(() => {
    const activeDesigns = db.designs.filter((d) => !d.archived);
    const activeOrders = db.orders.filter(
      (o) => !o.archived && !['cancelled', 'archived'].includes(o.status)
    );
    const openOrders = activeOrders.filter((o) => o.status !== 'dispatched');
    const overdueOrders = openOrders.filter((o) => isOverdue(o.dueDate));
    const totalOrderAreaSqFt = activeOrders.reduce((a, o) => a + o.allocatedCoverageSqFt, 0);

    const totalBatchActual = db.batches.reduce((a, b) => a + b.actualOutputPieces, 0);
    const totalBatchPlanned = db.batches.reduce((a, b) => a + b.plannedOutputPieces, 0);

    let gradeA = 0;
    let gradeB = 0;
    let gradeC = 0;
    let rejected = 0;
    let inspectedTotal = 0;
    db.inspections.forEach((ins) => {
      inspectedTotal += ins.inspectedPieces;
      rejected += ins.rejectedPieces;
      ins.grades.forEach((g) => {
        if (g.grade === 'Premium (A)') gradeA += g.acceptedPieces;
        else if (g.grade === 'Standard (B)') gradeB += g.acceptedPieces;
        else gradeC += g.acceptedPieces;
      });
    });
    const rejectRatePct = inspectedTotal > 0 ? Math.round((rejected / inspectedTotal) * 1000) / 10 : 0;

    const availableBoxes = db.stockLots
      .filter((s) => s.status !== 'held')
      .reduce((a, s) => a + s.availableBoxes, 0);
    const reservedBoxes = db.stockLots.reduce((a, s) => a + s.reservedBoxes, 0);
    const heldLots = db.stockLots.filter((s) => s.status === 'held').length;

    const activeDispatches = db.dispatches.filter((d) => d.invoiceStatus !== 'voided');
    const shippedBoxes = activeDispatches.reduce((a, d) => a + d.boxes, 0);
    const netRevenueInr = activeDispatches.reduce(
      (a, d) => a + (d.netAmountInr - d.returnedCreditInr),
      0
    );
    const totalBalanceDue = activeDispatches.reduce((a, d) => a + d.balanceDueInr, 0);

    // Orders by pattern chart
    const patternMap = new Map<string, { name: string; boxes: number; valueInr: number; designId: string }>();
    activeOrders.forEach((o) => {
      const existing = patternMap.get(o.designId);
      const shortName = o.designNameSnapshot.split(' ').slice(0, 2).join(' ');
      if (existing) {
        existing.boxes += o.requiredBoxes;
        existing.valueInr += o.estimatedOrderValueInr;
      } else {
        patternMap.set(o.designId, {
          name: shortName,
          boxes: o.requiredBoxes,
          valueInr: o.estimatedOrderValueInr,
          designId: o.designId,
        });
      }
    });

    const ordersByPattern = Array.from(patternMap.values())
      .sort((a, b) => b.boxes - a.boxes)
      .slice(0, 6);

    const gradeMix = [
      { name: 'Premium (A)', value: gradeA },
      { name: 'Standard (B)', value: gradeB },
      { name: 'Commercial (C)', value: gradeC },
      { name: 'Rejected', value: rejected },
    ].filter((g) => g.value > 0);

    return {
      activeDesignsCount: activeDesigns.length,
      openOrdersCount: openOrders.length,
      overdueOrdersCount: overdueOrders.length,
      totalOrderAreaSqFt,
      totalBatchActual,
      totalBatchPlanned,
      gradeA,
      gradeB,
      gradeC,
      rejected,
      inspectedTotal,
      rejectRatePct,
      availableBoxes,
      reservedBoxes,
      heldLots,
      shippedBoxes,
      netRevenueInr,
      totalBalanceDue,
      ordersByPattern,
      gradeMix,
    };
  }, [db]);

  // Working queue: pending approvals & exceptions
  const approvalQueue = useMemo(() => {
    const items: {
      id: string;
      kind: string;
      ref: string;
      title: string;
      meta: string;
      status: string;
      to: string;
    }[] = [];

    db.designs
      .filter((d) => d.status === 'pending_review' && !d.archived)
      .forEach((d) =>
        items.push({
          id: `q_d_${d.id}`,
          kind: 'Design Review',
          ref: d.refCode,
          title: `${d.designCode} — ${d.name}`,
          meta: `${d.size} • ${d.finish}`,
          status: 'pending_review',
          to: `/catalogue/${d.id}`,
        })
      );
    db.inspections
      .filter((i) => i.status === 'pending' || i.status === 'held')
      .forEach((i) =>
        items.push({
          id: `q_i_${i.id}`,
          kind: 'Inspection',
          ref: i.refCode,
          title: `Batch ${i.batchCodeSnapshot} (${i.inspectedPieces} pcs)`,
          meta: `${i.rejectedPieces} rejected • ${i.rejectReason}`,
          status: i.status,
          to: `/inspections/${i.id}`,
        })
      );
    db.orders
      .filter(
        (o) =>
          !o.archived &&
          (o.status === 'on_hold' || (o.status !== 'dispatched' && o.status !== 'cancelled' && isOverdue(o.dueDate)))
      )
      .forEach((o) =>
        items.push({
          id: `q_o_${o.id}`,
          kind: isOverdue(o.dueDate) ? 'Overdue Order' : 'Held Order',
          ref: o.refCode,
          title: `${o.designNameSnapshot} (${o.requiredBoxes} boxes)`,
          meta: `Due ${formatDate(o.dueDate)} • ${db.buyers.find((b) => b.id === o.buyerId)?.name ?? 'Buyer'}`,
          status: o.status === 'on_hold' ? 'on_hold' : 'urgent',
          to: `/orders/${o.id}`,
        })
      );
    return items.slice(0, 8);
  }, [db]);

  const queueOrders = useMemo(() => {
    const base = db.orders.filter((o) => !o.archived && o.status !== 'cancelled');
    if (statusFilter === 'overdue') {
      return base.filter((o) => o.status !== 'dispatched' && isOverdue(o.dueDate));
    }
    if (statusFilter === 'active') {
      return base.filter((o) => o.status !== 'dispatched');
    }
    return base.slice(0, 7);
  }, [db.orders, statusFilter]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operations Command Center"
        subtitle={`${db.settings.businessProfile.companyName} • Live overview derived from persisted catalogue, batch, grading, stock and dispatch records.`}
        actions={
          <>
            {designPerms.canCreate && (
              <Button variant="secondary" size="sm" onClick={() => navigate('/catalogue?new=1')}>
                <Layers className="h-3.5 w-3.5" /> New Design
              </Button>
            )}
            {orderPerms.canCreate && (
              <Button variant="primary" size="sm" onClick={() => navigate('/orders?new=1')}>
                <Plus className="h-3.5 w-3.5" /> New Buyer Order
              </Button>
            )}
          </>
        }
      />

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <KpiCard
          label="Open Orders"
          value={metrics.openOrdersCount}
          sublabel={
            metrics.overdueOrdersCount > 0
              ? `${metrics.overdueOrdersCount} overdue • ${formatArea(metrics.totalOrderAreaSqFt, displayUnit)}`
              : formatArea(metrics.totalOrderAreaSqFt, displayUnit)
          }
          icon={<ShoppingCart className="h-4.5 w-4.5" />}
          accent={metrics.overdueOrdersCount > 0 ? 'rose' : 'navy'}
          onClick={() => navigate('/orders')}
        />
        <KpiCard
          label="Batch Output Logged"
          value={formatNumber(metrics.totalBatchActual)}
          sublabel={`of ${formatNumber(metrics.totalBatchPlanned)} planned pcs`}
          icon={<Factory className="h-4.5 w-4.5" />}
          accent="terracotta"
          onClick={() => navigate('/batches')}
        />
        <KpiCard
          label="Premium (A) Accepted"
          value={formatNumber(metrics.gradeA)}
          sublabel={`pcs • ${formatNumber(metrics.gradeB)} Std (B)`}
          icon={<ClipboardCheck className="h-4.5 w-4.5" />}
          accent="emerald"
          onClick={() => navigate('/inspections')}
        />
        <KpiCard
          label="Recorded Rejects"
          value={`${metrics.rejectRatePct}%`}
          sublabel={`${formatNumber(metrics.rejected)} / ${formatNumber(metrics.inspectedTotal)} pcs`}
          icon={<AlertTriangle className="h-4.5 w-4.5" />}
          accent={metrics.rejectRatePct > db.settings.rules.maxAllowedRejectPctWarning ? 'rose' : 'amber'}
          onClick={() => navigate('/inspections?filter=held')}
        />
        <KpiCard
          label="Available Stock"
          value={formatNumber(metrics.availableBoxes)}
          sublabel={`boxes • ${formatNumber(metrics.reservedBoxes)} reserved`}
          icon={<Package className="h-4.5 w-4.5" />}
          accent="navy"
          onClick={() => navigate('/stock')}
        />
        <KpiCard
          label="Shipped (Net INR)"
          value={formatInr(metrics.netRevenueInr)}
          sublabel={`${formatNumber(metrics.shippedBoxes)} boxes • Due ${formatInr(metrics.totalBalanceDue)}`}
          icon={<Truck className="h-4.5 w-4.5" />}
          accent="emerald"
          onClick={() => navigate('/dispatch')}
        />
      </div>

      {/* Main Split: Charts + Priority Working Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Orders by Pattern Bar Chart */}
        <Card className="xl:col-span-7 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Orders by Tile Pattern (Boxes)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Click any bar to jump to that design’s catalogue & linked history.
              </p>
            </div>
            <Link to="/reports" className="text-xs font-semibold text-[#c2593f] hover:underline whitespace-nowrap">
              Full Report →
            </Link>
          </div>
          <div className="h-64 w-full">
            {metrics.ordersByPattern.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No order records yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.ordersByPattern} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="boxes"
                    name="Required Boxes"
                    radius={[6, 6, 0, 0]}
                    cursor="pointer"
                    onClick={(data) => {
                      const payload = (data as unknown as { payload?: { designId?: string } })?.payload;
                      if (payload?.designId) navigate(`/catalogue/${payload.designId}`);
                    }}
                  >
                    {metrics.ordersByPattern.map((_, idx) => (
                      <Cell key={idx} fill={idx % 2 === 0 ? '#14213d' : '#c2593f'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Grade Mix & Rejects Donut */}
        <Card className="xl:col-span-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Inspection Grade Mix & Rejects
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Manual visual sort totals (not safety certification).
              </p>
            </div>
            <Link to="/inspections" className="text-xs font-semibold text-[#c2593f] hover:underline">
              Inspections →
            </Link>
          </div>
          <div className="h-64 w-full">
            {metrics.gradeMix.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No inspection data recorded.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={metrics.gradeMix}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={2}
                    cursor="pointer"
                    onClick={() => navigate('/inspections')}
                  >
                    {metrics.gradeMix.map((_, idx) => (
                      <Cell key={idx} fill={GRADE_COLORS[idx % GRADE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => `${formatNumber(Number(val))} pcs`}
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Pattern Swatch Strip — Unique CeramicFlow visual identity */}
      <Card padded={false}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Active Pattern Swatches
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Click a swatch to inspect revision history, area conversions and linked batches.
            </p>
          </div>
          <Link to="/catalogue" className="text-xs font-semibold text-[#c2593f] hover:underline">
            Open Catalogue ({metrics.activeDesignsCount}) →
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 p-4">
          {db.designs
            .filter((d) => !d.archived && d.status !== 'rejected')
            .slice(0, 6)
            .map((design) => (
              <Link
                key={design.id}
                to={`/catalogue/${design.id}`}
                className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-2.5 hover:border-[#c2593f] transition-all"
              >
                <PatternSwatch
                  motif={design.motif}
                  colourHex={design.colourHex}
                  accentHex={design.accentHex}
                  imageUrl={design.patternImageUrl}
                  size="full"
                  className="h-24"
                  label={design.name}
                />
                <div className="mt-2 min-w-0">
                  <div className="font-mono text-[10.5px] font-semibold text-[#c2593f] truncate">
                    {design.designCode}
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate group-hover:text-[#c2593f]">
                    {design.name}
                  </div>
                  <div className="text-[10.5px] text-[var(--text-muted)] truncate">
                    {design.size} • {design.finish}
                  </div>
                </div>
              </Link>
            ))}
        </div>
      </Card>

      {/* Bottom Split: Orders Working Queue + Approvals/Exceptions + Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-7" padded={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--border-subtle)]">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Order Fulfilment Queue
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-surface-muted)] p-0.5 border border-[var(--border-subtle)]">
              {(['all', 'active', 'overdue'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md capitalize cursor-pointer transition-colors ${
                    statusFilter === tab
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="px-4 py-2.5">Order / Buyer</th>
                  <th className="px-4 py-2.5">Pattern & Grade</th>
                  <th className="px-4 py-2.5 text-right">Boxes</th>
                  <th className="px-4 py-2.5">Due</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {queueOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      No orders match this queue filter.
                    </td>
                  </tr>
                ) : (
                  queueOrders.map((ord) => {
                    const buyer = db.buyers.find((b) => b.id === ord.buyerId);
                    const overdue = ord.status !== 'dispatched' && isOverdue(ord.dueDate);
                    return (
                      <tr
                        key={ord.id}
                        onClick={() => navigate(`/orders/${ord.id}`)}
                        className="hover:bg-[var(--bg-surface-muted)] cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-2.5">
                          <div className="font-mono text-[11px] font-semibold text-[#14213d] dark:text-[#9cb4e3]">
                            {ord.refCode}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] truncate max-w-[160px]">
                            {buyer?.name ?? 'Unknown buyer'}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-[var(--text-primary)] truncate max-w-[170px]">
                            {ord.designNameSnapshot}
                          </div>
                          <div className="mt-0.5">
                            <GradeBadge grade={ord.grade} />
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                          {ord.dispatchedBoxes}/{ord.requiredBoxes}
                        </td>
                        <td className={`px-4 py-2.5 whitespace-nowrap ${overdue ? 'text-rose-600 font-semibold' : 'text-[var(--text-secondary)]'}`}>
                          {formatDate(ord.dueDate)}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={ord.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Approvals & Exceptions */}
        <div className="xl:col-span-5 space-y-4">
          <Card padded={false}>
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Pending Approvals & Exceptions ({approvalQueue.length})
              </h2>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] max-h-60 overflow-y-auto">
              {approvalQueue.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                  No pending approvals or exceptions right now.
                </div>
              ) : (
                approvalQueue.map((item) => (
                  <Link
                    key={item.id}
                    to={item.to}
                    className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-[var(--bg-surface-muted)] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10.5px] font-bold uppercase text-[#c2593f]">
                          {item.kind}
                        </span>
                        <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                          {item.ref}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {item.meta}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusBadge status={item.status} />
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    </div>
                  </Link>
                ))
              )}
            </div>
          </Card>

          <Card padded={false}>
            <div className="px-5 py-3 border-b border-[var(--border-subtle)]">
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Recent Operational Activity
              </h2>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] max-h-52 overflow-y-auto">
              {db.activities.slice(0, 6).map((act) => (
                <div key={act.id} className="px-4 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)] truncate">
                      {act.action} • <span className="font-mono text-[#c2593f]">{act.entityRef}</span>
                    </span>
                    <span className="text-[10.5px] text-[var(--text-muted)] whitespace-nowrap">
                      {formatDateTime(act.timestamp)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{act.summary}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <DemoNotice>
        <strong>Demonstration Mode:</strong> All metrics, grade labels, buyer accounts, material lots and INR values are fictional sample records stored locally in your browser. No real kiln parameters, chemical recipes, payments, carrier dispatches or safety certifications are connected.
      </DemoNotice>
    </div>
  );
};
