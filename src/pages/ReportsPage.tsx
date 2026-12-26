import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCeramicStore } from '../store/useCeramicStore';
import { exportToCsv, exportToExcel, exportToPdf } from '../utils/exports';
import { formatInr, formatNumber } from '../utils/format';
import { Button, Card, DemoNotice, PageHeader, Select } from '../components/common/ui';

type ReportTab = 'orders_pattern' | 'grade_yield' | 'stock_summary' | 'margin_report';

export const ReportsPage: React.FC = () => {
  const { db, pushToast } = useCeramicStore();
  const [tab, setTab] = useState<ReportTab>('orders_pattern');
  const [gradeFilter, setGradeFilter] = useState('all');

  const ordersByPattern = useMemo(() => {
    const map = new Map<string, { sku: string; design: string; orders: number; boxes: number; areaSqFt: number; valueInr: number }>();
    db.orders
      .filter((o) => !o.archived && o.status !== 'cancelled')
      .filter((o) => (gradeFilter === 'all' ? true : o.grade === gradeFilter))
      .forEach((o) => {
        const cur = map.get(o.designId) ?? {
          sku: o.skuSnapshot,
          design: o.designNameSnapshot,
          orders: 0,
          boxes: 0,
          areaSqFt: 0,
          valueInr: 0,
        };
        cur.orders += 1;
        cur.boxes += o.requiredBoxes;
        cur.areaSqFt += o.allocatedCoverageSqFt;
        cur.valueInr += o.estimatedOrderValueInr;
        map.set(o.designId, cur);
      });
    return Array.from(map.values()).sort((a, b) => b.valueInr - a.valueInr);
  }, [db.orders, gradeFilter]);

  const gradeYieldRows = useMemo(() => {
    return db.inspections.map((i) => {
      const gA = i.grades.find((g) => g.grade === 'Premium (A)')?.acceptedPieces ?? 0;
      const gB = i.grades.find((g) => g.grade === 'Standard (B)')?.acceptedPieces ?? 0;
      const gC = i.grades.find((g) => g.grade === 'Commercial (C)')?.acceptedPieces ?? 0;
      const rejPct = i.inspectedPieces > 0 ? Math.round((i.rejectedPieces / i.inspectedPieces) * 1000) / 10 : 0;
      return {
        ref: i.refCode,
        batch: i.batchCodeSnapshot,
        sku: i.skuSnapshot,
        inspected: i.inspectedPieces,
        gradeA: gA,
        gradeB: gB,
        gradeC: gC,
        rejected: i.rejectedPieces,
        rejPct,
        status: i.status,
      };
    });
  }, [db.inspections]);

  const stockRows = useMemo(() => {
    return db.stockLots
      .filter((s) => (gradeFilter === 'all' ? true : s.grade === gradeFilter))
      .map((s) => ({
        ref: s.refCode,
        sku: s.skuSnapshot,
        design: s.designNameSnapshot,
        grade: s.grade,
        packed: s.packedBoxes,
        reserved: s.reservedBoxes,
        dispatched: s.dispatchedBoxes,
        available: s.availableBoxes,
        location: s.locationCode,
        status: s.status,
      }));
  }, [db.stockLots, gradeFilter]);

  const marginRows = useMemo(() => {
    return db.dispatches
      .filter((d) => d.invoiceStatus !== 'voided')
      .filter((d) => (gradeFilter === 'all' ? true : d.gradeSnapshot === gradeFilter))
      .map((d) => {
        const netAfterReturn = d.netAmountInr - d.returnedCreditInr;
        const marginPct = d.netAmountInr > 0 ? Math.round((d.grossMarginInr / d.netAmountInr) * 1000) / 10 : 0;
        return {
          invoice: d.invoiceNo,
          buyer: db.buyers.find((b) => b.id === d.buyerId)?.name ?? 'Buyer',
          sku: d.skuSnapshot,
          grade: d.gradeSnapshot,
          boxes: d.boxes,
          netInr: netAfterReturn,
          costInr: d.costAmountInr,
          marginInr: d.grossMarginInr,
          marginPct,
          balanceInr: d.balanceDueInr,
        };
      });
  }, [db.dispatches, db.buyers, gradeFilter]);

  const exportCurrent = (kind: 'csv' | 'xlsx' | 'pdf') => {
    let title = 'Report';
    let headers: string[] = [];
    let rows: (string | number)[][] = [];

    if (tab === 'orders_pattern') {
      title = 'Orders by Tile Pattern';
      headers = ['SKU', 'Design', 'Orders', 'Boxes', 'Area (sq.ft)', 'Est. Value (INR)'];
      rows = ordersByPattern.map((r) => [r.sku, r.design, r.orders, r.boxes, r.areaSqFt, r.valueInr]);
    } else if (tab === 'grade_yield') {
      title = 'Inspection Grade Yield & Rejects';
      headers = ['Inspection Ref', 'Batch', 'SKU', 'Inspected', 'Grade A', 'Grade B', 'Grade C', 'Rejected', 'Reject %', 'Status'];
      rows = gradeYieldRows.map((r) => [r.ref, r.batch, r.sku, r.inspected, r.gradeA, r.gradeB, r.gradeC, r.rejected, r.rejPct, r.status]);
    } else if (tab === 'stock_summary') {
      title = 'Stock Balance by Lot & Grade';
      headers = ['Stock Ref', 'SKU', 'Design', 'Grade', 'Packed', 'Reserved', 'Dispatched', 'Available', 'Location', 'Status'];
      rows = stockRows.map((r) => [r.ref, r.sku, r.design, r.grade, r.packed, r.reserved, r.dispatched, r.available, r.location, r.status]);
    } else {
      title = 'Distributor Sales & Margin Report';
      headers = ['Invoice', 'Buyer', 'SKU', 'Grade', 'Boxes', 'Net Sales (INR)', 'Est. Cost (INR)', 'Est. Margin (INR)', 'Margin %', 'Balance Due'];
      rows = marginRows.map((r) => [r.invoice, r.buyer, r.sku, r.grade, r.boxes, r.netInr, r.costInr, r.marginInr, r.marginPct, r.balanceInr]);
    }

    if (kind === 'csv') exportToCsv(`LEO-CeramicFlow-${tab}`, headers, rows);
    else if (kind === 'xlsx') exportToExcel(`LEO-CeramicFlow-${tab}`, title, headers, rows);
    else
      exportToPdf({
        filename: `LEO-CeramicFlow-${tab}`,
        title,
        subtitle: `Filter: Grade = ${gradeFilter} • Generated from live browser demo store`,
        businessProfile: db.settings.businessProfile,
        headers,
        rows,
        landscape: true,
      });
    pushToast({ type: 'success', title: `Exported ${title} (${kind.toUpperCase()})` });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports & Analytics"
        subtitle="All tables, charts and exports are computed dynamically from the exact same persisted store selection."
        actions={
          <>
            <Select value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)} className="w-36">
              <option value="all">All Grades</option>
              <option value="Premium (A)">Premium (A)</option>
              <option value="Standard (B)">Standard (B)</option>
              <option value="Commercial (C)">Commercial (C)</option>
            </Select>
            <Button variant="secondary" size="sm" onClick={() => exportCurrent('csv')}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => exportCurrent('xlsx')}>
              <Download className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button variant="navy" size="sm" onClick={() => exportCurrent('pdf')}>
              <Printer className="h-3.5 w-3.5" /> PDF
            </Button>
          </>
        }
      />

      <DemoNotice>
        Demo analytics only: currency amounts use INR with saved rate snapshots. Not intended as accounting, GST, or statutory reporting.
      </DemoNotice>

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
        {([
          { id: 'orders_pattern', label: 'Orders by Pattern' },
          { id: 'grade_yield', label: 'Grade Yield & Rejects' },
          { id: 'stock_summary', label: 'Stock by Lot / Grade' },
          { id: 'margin_report', label: 'Distributor Sales & Margin' },
        ] as { id: ReportTab; label: string }[]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[#14213d] text-white'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'orders_pattern' && (
        <div className="space-y-4">
          <Card>
            <h3 className="text-sm font-bold mb-3">Order Value by Pattern (INR)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ordersByPattern}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="sku" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatInr(Number(v))} />
                  <Bar dataKey="valueInr" name="Est. Value (INR)" radius={[6, 6, 0, 0]}>
                    {ordersByPattern.map((_, i) => (
                      <Cell key={i} fill={i % 2 === 0 ? '#c2593f' : '#14213d'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr><th className="px-4 py-2.5">SKU</th><th className="px-4 py-2.5">Design</th><th className="px-4 py-2.5 text-right">Orders</th><th className="px-4 py-2.5 text-right">Boxes</th><th className="px-4 py-2.5 text-right">Area (sq.ft)</th><th className="px-4 py-2.5 text-right">Est. Value</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {ordersByPattern.map((r) => (
                    <tr key={r.sku}><td className="px-4 py-2.5 font-mono font-semibold text-[#c2593f]">{r.sku}</td><td className="px-4 py-2.5">{r.design}</td><td className="px-4 py-2.5 text-right">{r.orders}</td><td className="px-4 py-2.5 text-right">{formatNumber(r.boxes)}</td><td className="px-4 py-2.5 text-right">{formatNumber(r.areaSqFt, 1)}</td><td className="px-4 py-2.5 text-right font-semibold">{formatInr(r.valueInr)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'grade_yield' && (
        <div className="space-y-4">
          <Card>
            <h3 className="text-sm font-bold mb-3">Batch Grade Mix & Rejects (Pieces)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={gradeYieldRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="batch" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="gradeA" stackId="a" name="Premium (A)" fill="#2d7d6a" />
                  <Bar dataKey="gradeB" stackId="a" name="Standard (B)" fill="#c68b3f" />
                  <Bar dataKey="gradeC" stackId="a" name="Commercial (C)" fill="#64748b" />
                  <Bar dataKey="rejected" stackId="a" name="Rejected" fill="#b42318" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr><th className="px-4 py-2.5">Ref</th><th className="px-4 py-2.5">Batch</th><th className="px-4 py-2.5 text-right">Inspected</th><th className="px-4 py-2.5 text-right">Grade A</th><th className="px-4 py-2.5 text-right">Grade B</th><th className="px-4 py-2.5 text-right">Grade C</th><th className="px-4 py-2.5 text-right">Rejected</th><th className="px-4 py-2.5 text-right">Reject %</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {gradeYieldRows.map((r) => (
                    <tr key={r.ref}><td className="px-4 py-2.5 font-mono text-[#c2593f]">{r.ref}</td><td className="px-4 py-2.5 font-mono">{r.batch}</td><td className="px-4 py-2.5 text-right">{r.inspected}</td><td className="px-4 py-2.5 text-right">{r.gradeA}</td><td className="px-4 py-2.5 text-right">{r.gradeB}</td><td className="px-4 py-2.5 text-right">{r.gradeC}</td><td className="px-4 py-2.5 text-right text-rose-600">{r.rejected}</td><td className="px-4 py-2.5 text-right font-semibold">{r.rejPct}%</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'stock_summary' && (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="px-4 py-2.5">Stock Ref</th><th className="px-4 py-2.5">SKU</th><th className="px-4 py-2.5">Grade</th><th className="px-4 py-2.5 text-right">Packed</th><th className="px-4 py-2.5 text-right">Reserved</th><th className="px-4 py-2.5 text-right">Dispatched</th><th className="px-4 py-2.5 text-right">Available</th><th className="px-4 py-2.5">Location</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {stockRows.map((r) => (
                  <tr key={r.ref}><td className="px-4 py-2.5 font-mono font-semibold text-[#c2593f]">{r.ref}</td><td className="px-4 py-2.5 font-mono">{r.sku}</td><td className="px-4 py-2.5">{r.grade}</td><td className="px-4 py-2.5 text-right">{r.packed}</td><td className="px-4 py-2.5 text-right">{r.reserved}</td><td className="px-4 py-2.5 text-right">{r.dispatched}</td><td className="px-4 py-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400">{r.available}</td><td className="px-4 py-2.5">{r.location}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'margin_report' && (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="px-4 py-2.5">Invoice</th><th className="px-4 py-2.5">Buyer</th><th className="px-4 py-2.5">SKU / Grade</th><th className="px-4 py-2.5 text-right">Boxes</th><th className="px-4 py-2.5 text-right">Net Sales</th><th className="px-4 py-2.5 text-right">Est. Cost</th><th className="px-4 py-2.5 text-right">Est. Margin</th><th className="px-4 py-2.5 text-right">Balance Due</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {marginRows.map((r) => (
                  <tr key={r.invoice}><td className="px-4 py-2.5 font-mono font-semibold text-[#c2593f]">{r.invoice}</td><td className="px-4 py-2.5">{r.buyer}</td><td className="px-4 py-2.5 font-mono text-[11px]">{r.sku} ({r.grade})</td><td className="px-4 py-2.5 text-right">{r.boxes}</td><td className="px-4 py-2.5 text-right font-semibold">{formatInr(r.netInr)}</td><td className="px-4 py-2.5 text-right">{formatInr(r.costInr)}</td><td className="px-4 py-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400">{formatInr(r.marginInr)} ({r.marginPct}%)</td><td className="px-4 py-2.5 text-right text-[#c2593f]">{formatInr(r.balanceInr)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
