import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, RotateCcw, Save, ShieldCheck, Upload } from 'lucide-react';
import { useCeramicStore } from '../store/useCeramicStore';
import { AreaUnit, ModuleKey } from '../types/domain';
import { downloadJsonFile } from '../utils/exports';
import { formatDateTime } from '../utils/format';
import { ROLE_LIST, getPermissions } from '../utils/permissions';
import {
  Button,
  Card,
  ConfirmDialog,
  DemoNotice,
  FormField,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '../components/common/ui';

type SettingsTab = 'profile' | 'rules' | 'numbering' | 'roles' | 'data';

export const SettingsPage: React.FC = () => {
  const { db, updateSettings, switchRole, importBackup, resetDemoData, pushToast } = useCeramicStore();
  const perms = getPermissions(db.activeRole, 'settings');
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as SettingsTab) || 'profile';
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [resetOpen, setResetOpen] = useState(false);

  const [profile, setProfile] = useState(db.settings.businessProfile);
  const [rules, setRules] = useState(db.settings.rules);
  const [numbering, setNumbering] = useState(db.settings.numbering);
  const [importError, setImportError] = useState('');

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = importBackup(text);
      if (!res.ok) {
        setImportError(res.error ?? 'Invalid backup JSON.');
        pushToast({ type: 'error', title: 'Restore failed', description: res.error });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const modules: ModuleKey[] = [
    'catalogue',
    'orders',
    'batches',
    'inspections',
    'stock',
    'dispatch',
    'reports',
    'settings',
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Administration"
        subtitle="Configure company branding, numbering prefixes, workflow rules, simulated role permissions and local browser backups."
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
        {([
          { id: 'profile', label: 'Business Profile' },
          { id: 'rules', label: 'Workflow & Units' },
          { id: 'numbering', label: 'Numbering Formats' },
          { id: 'roles', label: 'Roles & Permissions' },
          { id: 'data', label: 'Backups & Reset' },
        ] as { id: SettingsTab; label: string }[]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === t.id ? 'bg-[#14213d] text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="space-y-4">
          <h3 className="text-sm font-bold">Business Profile (Reflected in Printable PDFs & Headers)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Company Name"><Input value={profile.companyName} onChange={(e) => setProfile({ ...profile, companyName: e.target.value })} /></FormField>
            <FormField label="Unit Label"><Input value={profile.unitLabel} onChange={(e) => setProfile({ ...profile, unitLabel: e.target.value })} /></FormField>
            <FormField label="Address"><Input value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></FormField>
            <FormField label="City"><Input value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} /></FormField>
            <FormField label="State"><Input value={profile.state} onChange={(e) => setProfile({ ...profile, state: e.target.value })} /></FormField>
            <FormField label="Phone (Demo)"><Input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></FormField>
            <FormField label="Email (Demo)"><Input value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></FormField>
            <FormField label="GST Label (Demo Only)"><Input value={profile.gstLabelDemo} onChange={(e) => setProfile({ ...profile, gstLabelDemo: e.target.value })} /></FormField>
            <FormField label="Printable Footer Note" className="sm:col-span-2"><Textarea rows={2} value={profile.invoiceFooterNote} onChange={(e) => setProfile({ ...profile, invoiceFooterNote: e.target.value })} /></FormField>
          </div>
          <Button variant="primary" size="sm" disabled={!perms.canConfigure} onClick={() => updateSettings({ businessProfile: profile })}>
            <Save className="h-3.5 w-3.5" /> Save Profile
          </Button>
        </Card>
      )}

      {tab === 'rules' && (
        <Card className="space-y-4">
          <h3 className="text-sm font-bold">Workflow Rules, Units & Thresholds</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <FormField label="Default Display Area Unit">
              <Select value={rules.defaultDisplayUnit} onChange={(e) => setRules({ ...rules, defaultDisplayUnit: e.target.value as AreaUnit })}>
                <option value="sq.ft">Square Feet (sq.ft)</option>
                <option value="sq.m">Square Metres (sq.m)</option>
              </Select>
            </FormField>
            <FormField label="Reject Rate Auto-Hold Threshold (%)" hint="Inspections exceeding this reject % are auto-held for owner review.">
              <Input type="number" min="1" max="50" value={rules.maxAllowedRejectPctWarning} onChange={(e) => setRules({ ...rules, maxAllowedRejectPctWarning: Number(e.target.value) })} />
            </FormField>
            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input type="checkbox" checked={rules.requireDesignApprovalBeforeOrder} onChange={(e) => setRules({ ...rules, requireDesignApprovalBeforeOrder: e.target.checked })} className="accent-[#c2593f]" />
              Require approved design before creating buyer orders
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input type="checkbox" checked={rules.enforceStrictReconciliation} onChange={(e) => setRules({ ...rules, enforceStrictReconciliation: e.target.checked })} className="accent-[#c2593f]" />
              Enforce strict inspection reconciliation (Accepted + Reject + Rework = Total)
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input type="checkbox" checked={rules.allowPartialDispatch} onChange={(e) => setRules({ ...rules, allowPartialDispatch: e.target.checked })} className="accent-[#c2593f]" />
              Allow partial deliveries against buyer orders
            </label>
          </div>
          <Button variant="primary" size="sm" disabled={!perms.canConfigure} onClick={() => updateSettings({ rules })}>
            <Save className="h-3.5 w-3.5" /> Save Rules
          </Button>
        </Card>
      )}

      {tab === 'numbering' && (
        <Card className="space-y-4">
          <h3 className="text-sm font-bold">Reference Numbering Prefixes</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FormField label="Design Prefix"><Input value={numbering.designPrefix} onChange={(e) => setNumbering({ ...numbering, designPrefix: e.target.value.toUpperCase() })} /></FormField>
            <FormField label="Order Prefix"><Input value={numbering.orderPrefix} onChange={(e) => setNumbering({ ...numbering, orderPrefix: e.target.value.toUpperCase() })} /></FormField>
            <FormField label="Batch Prefix"><Input value={numbering.batchPrefix} onChange={(e) => setNumbering({ ...numbering, batchPrefix: e.target.value.toUpperCase() })} /></FormField>
            <FormField label="Inspection Prefix"><Input value={numbering.inspectionPrefix} onChange={(e) => setNumbering({ ...numbering, inspectionPrefix: e.target.value.toUpperCase() })} /></FormField>
            <FormField label="Stock Prefix"><Input value={numbering.stockPrefix} onChange={(e) => setNumbering({ ...numbering, stockPrefix: e.target.value.toUpperCase() })} /></FormField>
            <FormField label="Dispatch Prefix"><Input value={numbering.dispatchPrefix} onChange={(e) => setNumbering({ ...numbering, dispatchPrefix: e.target.value.toUpperCase() })} /></FormField>
            <FormField label="Invoice Prefix"><Input value={numbering.invoicePrefix} onChange={(e) => setNumbering({ ...numbering, invoicePrefix: e.target.value.toUpperCase() })} /></FormField>
          </div>
          <Button variant="primary" size="sm" disabled={!perms.canConfigure} onClick={() => updateSettings({ numbering })}>
            <Save className="h-3.5 w-3.5" /> Save Prefixes
          </Button>
        </Card>
      )}

      {tab === 'roles' && (
        <div className="space-y-4">
          <DemoNotice>
            <strong className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> Simulated Frontend Role Controls:</strong> Role switching adjusts UI actions and navigation permissions for demonstration only. This is not production-grade authentication or security.
          </DemoNotice>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {ROLE_LIST.map((r) => (
              <Card key={r.id} className={r.id === db.activeRole ? 'border-[#c2593f] ring-1 ring-[#c2593f]/30' : ''}>
                <div className="text-xs font-bold text-[var(--text-primary)]">{r.label}</div>
                <div className="text-[11px] text-[#c2593f] font-medium">{r.defaultName}</div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1.5 leading-snug">{r.description}</p>
                <Button
                  variant={r.id === db.activeRole ? 'primary' : 'secondary'}
                  size="xs"
                  className="mt-3 w-full"
                  onClick={() => switchRole(r.id)}
                >
                  {r.id === db.activeRole ? 'Active Role' : 'Switch to Role'}
                </Button>
              </Card>
            ))}
          </div>
          <Card padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-surface-muted)] text-[11px] font-semibold uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="px-4 py-2.5">Module</th>
                    {ROLE_LIST.map((r) => (
                      <th key={r.id} className="px-3 py-2.5">{r.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {modules.map((mod) => (
                    <tr key={mod}>
                      <td className="px-4 py-2.5 font-semibold capitalize">{mod}</td>
                      {ROLE_LIST.map((r) => {
                        const p = getPermissions(r.id, mod);
                        const tags = [
                          p.canRead ? 'R' : '',
                          p.canCreate ? 'C' : '',
                          p.canUpdate ? 'U' : '',
                          p.canApprove ? 'A' : '',
                          p.canConfigure ? 'Cfg' : '',
                        ]
                          .filter(Boolean)
                          .join(' • ');
                        return <td key={r.id} className="px-3 py-2.5 font-mono text-[11px] text-[var(--text-secondary)]">{tags}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'data' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <h3 className="text-sm font-bold">Local Browser Storage & Backups</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              All records live exclusively in your browser’s <code>localStorage</code> (Schema v{db.schemaVersion}). Last initialized: {formatDateTime(db.lastSeededAt)}.
            </p>
            {importError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{importError}</div>
            )}
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="navy"
                size="sm"
                onClick={() => downloadJsonFile(`LEO-CeramicFlow-Backup-${new Date().toISOString().slice(0, 10)}.json`, db)}
              >
                <Download className="h-3.5 w-3.5" /> Export JSON Backup
              </Button>
              <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-muted)] cursor-pointer">
                <Upload className="h-3.5 w-3.5" /> Restore JSON Backup
                <input type="file" accept="application/json,.json" className="hidden" onChange={handleImportJson} />
              </label>
              <Button variant="danger" size="sm" onClick={() => setResetOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
              </Button>
            </div>
          </Card>

          <Card padded={false}>
            <div className="px-4 py-3 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-bold">Activity History ({db.activities.length})</h3>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {db.activities.slice(0, 30).map((a) => (
                <div key={a.id} className="px-4 py-2.5 text-xs flex items-start justify-between gap-3">
                  <div>
                    <span className="font-semibold text-[var(--text-primary)]">{a.actor}</span>{' '}
                    <span className="text-[var(--text-muted)]">({a.module})</span> — {a.summary}
                  </div>
                  <span className="text-[10.5px] text-[var(--text-muted)] whitespace-nowrap">{formatDateTime(a.timestamp)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={resetDemoData}
        title="Reset All Demo Data?"
        description="This clears every local edit you have made and restores the original fictional seed data for Kaveri Porcelain & Tile Works (Demo)."
        confirmLabel="Yes, Reset Data"
        danger
      />
    </div>
  );
};
