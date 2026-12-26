import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Factory,
  LayoutDashboard,
  Layers,
  Menu,
  Moon,
  Package,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { useCeramicStore } from '../../store/useCeramicStore';
import { UserRole } from '../../types/domain';
import { cn, formatDateTime, isOverdue } from '../../utils/format';
import { ROLE_LIST, getRoleMeta } from '../../utils/permissions';
import { BrandLogo } from '../common/BrandLogo';
import { Button, Modal, toastIcon } from '../common/ui';

interface NavGroup {
  label: string;
  items: {
    to: string;
    label: string;
    icon: React.FC<{ className?: string }>;
    end?: boolean;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Production & Stock',
    items: [
      { to: '/catalogue', label: 'Design Catalogue', icon: Layers },
      { to: '/orders', label: 'Orders & Planning', icon: ShoppingCart },
      { to: '/batches', label: 'Material & Batches', icon: Factory },
      { to: '/inspections', label: 'Inspection & Grading', icon: ClipboardCheck },
      { to: '/stock', label: 'Packing & Stock', icon: Package },
    ],
  },
  {
    label: 'Fulfilment & Admin',
    items: [
      { to: '/dispatch', label: 'Sales & Dispatch', icon: Truck },
      { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const AppLayout: React.FC = () => {
  const {
    db,
    toasts,
    dismissToast,
    globalSearchOpen,
    setGlobalSearchOpen,
    dismissNotification,
    switchRole,
    toggleTheme,
    setSidebarCollapsed,
  } = useCeramicStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    Overview: true,
    'Production & Stock': true,
    'Fulfilment & Admin': true,
  });

  const location = useLocation();
  const navigate = useNavigate();
  const collapsed = db.settings.sidebarCollapsed;
  const activeRoleMeta = getRoleMeta(db.activeRole);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Ctrl+K / Cmd+K shortcut for global search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen(!globalSearchOpen);
      }
      if (e.key === 'Escape' && globalSearchOpen) {
        setGlobalSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [globalSearchOpen, setGlobalSearchOpen]);

  // Compute live operational notifications
  const notifications = useMemo(() => {
    const items: { id: string; title: string; detail: string; to: string; level: 'warning' | 'danger' | 'info' }[] = [];
    db.designs
      .filter((d) => d.status === 'pending_review' && !d.archived)
      .forEach((d) =>
        items.push({
          id: `nt_dsn_${d.id}`,
          title: `Design awaiting approval: ${d.designCode}`,
          detail: `${d.name} (${d.size}) submitted for review.`,
          to: `/catalogue/${d.id}`,
          level: 'warning',
        })
      );
    db.inspections
      .filter((i) => i.status === 'pending' || i.status === 'held')
      .forEach((i) =>
        items.push({
          id: `nt_ins_${i.id}`,
          title: `Inspection ${i.status === 'held' ? 'HELD' : 'pending sign-off'}: ${i.refCode}`,
          detail: `Batch ${i.batchCodeSnapshot} • ${i.inspectedPieces} pcs logged.`,
          to: `/inspections/${i.id}`,
          level: i.status === 'held' ? 'danger' : 'warning',
        })
      );
    db.orders
      .filter(
        (o) =>
          !o.archived &&
          !['dispatched', 'cancelled', 'archived'].includes(o.status) &&
          isOverdue(o.dueDate)
      )
      .forEach((o) =>
        items.push({
          id: `nt_ord_${o.id}`,
          title: `Overdue order: ${o.refCode}`,
          detail: `${o.designNameSnapshot} • Due ${o.dueDate}.`,
          to: `/orders/${o.id}`,
          level: 'danger',
        })
      );
    db.materialLots
      .filter((m) => m.status === 'low' || m.status === 'exhausted')
      .forEach((m) =>
        items.push({
          id: `nt_mat_${m.id}`,
          title: `Low material lot: ${m.lotCode}`,
          detail: `${m.remainingQty} ${m.unit} remaining.`,
          to: '/batches',
          level: m.status === 'exhausted' ? 'danger' : 'warning',
        })
      );
    return items.filter((it) => !db.dismissedNotificationIds.includes(it.id));
  }, [db]);

  // Global search results across all modules
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const out: { group: string; label: string; meta: string; to: string }[] = [];
    const match = (...vals: (string | undefined)[]) =>
      !q || vals.some((v) => (v ?? '').toLowerCase().includes(q));

    db.designs
      .filter((d) => match(d.refCode, d.designCode, d.name, d.sku, d.size, d.colour, d.finish))
      .slice(0, 5)
      .forEach((d) =>
        out.push({
          group: 'Designs',
          label: `${d.designCode} — ${d.name}`,
          meta: `${d.sku} • ${d.size} • ${d.finish}`,
          to: `/catalogue/${d.id}`,
        })
      );
    db.orders
      .filter((o) => {
        const buyer = db.buyers.find((b) => b.id === o.buyerId)?.name;
        return match(o.refCode, o.skuSnapshot, o.designNameSnapshot, buyer, o.status);
      })
      .slice(0, 5)
      .forEach((o) => {
        const buyer = db.buyers.find((b) => b.id === o.buyerId)?.name ?? 'Buyer';
        out.push({
          group: 'Orders',
          label: `${o.refCode} — ${buyer}`,
          meta: `${o.requiredBoxes} boxes • ${o.grade} • ${o.status.replace(/_/g, ' ')}`,
          to: `/orders/${o.id}`,
        });
      });
    db.batches
      .filter((b) => match(b.batchCode, b.skuSnapshot, b.designNameSnapshot, b.operatorName, b.stage))
      .slice(0, 5)
      .forEach((b) =>
        out.push({
          group: 'Batches',
          label: `${b.batchCode} — ${b.designNameSnapshot}`,
          meta: `${b.operatorName} • ${b.actualOutputPieces}/${b.plannedOutputPieces} pcs`,
          to: `/batches/${b.id}`,
        })
      );
    db.inspections
      .filter((i) => match(i.refCode, i.batchCodeSnapshot, i.skuSnapshot, i.status, i.reviewerName))
      .slice(0, 4)
      .forEach((i) =>
        out.push({
          group: 'Inspections',
          label: `${i.refCode} — ${i.batchCodeSnapshot}`,
          meta: `${i.inspectedPieces} pcs • ${i.status}`,
          to: `/inspections/${i.id}`,
        })
      );
    db.stockLots
      .filter((s) => match(s.refCode, s.batchCodeSnapshot, s.skuSnapshot, s.palletCode, s.locationCode, s.grade))
      .slice(0, 4)
      .forEach((s) =>
        out.push({
          group: 'Packing & Stock',
          label: `${s.refCode} — ${s.palletCode} (${s.locationCode})`,
          meta: `${s.skuSnapshot} • ${s.grade} • ${s.availableBoxes} avail boxes`,
          to: `/stock/${s.id}`,
        })
      );
    db.dispatches
      .filter((d) => {
        const buyer = db.buyers.find((b) => b.id === d.buyerId)?.name;
        return match(d.refCode, d.invoiceNo, buyer, d.skuSnapshot, d.vehicleLabel);
      })
      .slice(0, 4)
      .forEach((d) =>
        out.push({
          group: 'Dispatch & Invoices',
          label: `${d.refCode} / ${d.invoiceNo}`,
          meta: `${d.boxes} boxes • ${d.status.replace(/_/g, ' ')}`,
          to: `/dispatch/${d.id}`,
        })
      );

    return out;
  }, [db, searchQuery]);

  // Breadcrumb calculation
  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    if (parts.length === 0) return [{ label: 'Dashboard', to: '/' }];
    const map: Record<string, string> = {
      catalogue: 'Design Catalogue',
      orders: 'Orders & Planning',
      batches: 'Material & Batches',
      inspections: 'Inspection & Grading',
      stock: 'Packing & Stock',
      dispatch: 'Sales & Dispatch',
      reports: 'Reports & Analytics',
      settings: 'Settings',
      new: 'New Record',
    };
    return [
      { label: 'Dashboard', to: '/' },
      ...parts.map((p, idx) => ({
        label: map[p] ?? (p.length > 14 ? 'Details' : p.toUpperCase()),
        to: '/' + parts.slice(0, idx + 1).join('/'),
      })),
    ];
  }, [location.pathname]);

  const SidebarInner = (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-slate-200 select-none">
      <div
        className={cn(
          'flex h-16 items-center border-b border-white/10 px-4',
          collapsed ? 'justify-center' : 'justify-between'
        )}
      >
        <Link to="/" className="min-w-0">
          <BrandLogo compact={collapsed} darkSurface />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarCollapsed(!collapsed)}
          className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const isExpanded = expandedGroups[group.label] ?? true;
          return (
            <div key={group.label}>
              {!collapsed && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedGroups((prev) => ({ ...prev, [group.label]: !isExpanded }))
                  }
                  className="mb-1.5 flex w-full items-center justify-between px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={cn('h-3.5 w-3.5 transition-transform', !isExpanded && '-rotate-90')}
                  />
                </button>
              )}
              {(isExpanded || collapsed) && (
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors',
                            collapsed && 'justify-center px-0',
                            isActive
                              ? 'bg-[var(--bg-sidebar-active)] text-white shadow-sm'
                              : 'text-slate-300 hover:bg-[var(--bg-sidebar-hover)] hover:text-white'
                          )
                        }
                      >
                        <Icon className="h-4.5 w-4.5 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom brand attribution */}
      <div className="border-t border-white/10 p-3">
        {!collapsed ? (
          <div className="rounded-lg bg-white/5 px-3 py-2.5 text-[11px] leading-snug text-slate-400">
            <div className="font-semibold text-slate-200 truncate">
              {db.settings.businessProfile.companyName}
            </div>
            <div className="mt-0.5 text-[10.5px]">Powered by Legendary One</div>
            <a
              href="https://www.legendaryone.in"
              target="_blank"
              rel="noreferrer"
              className="mt-0.5 inline-block text-[10.5px] text-[#e58c75] hover:underline"
            >
              legendaryone.in
            </a>
          </div>
        ) : (
          <div className="text-center text-[10px] font-bold text-slate-400" title="Powered by Legendary One">
            LEO
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--bg-app)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-[width] duration-200 no-print border-r border-white/10',
          collapsed ? 'w-[70px]' : 'w-[252px]'
        )}
      >
        {SidebarInner}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-[264px] max-w-[85vw] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-slate-300 hover:bg-white/10"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarInner}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 sm:px-6 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--text-muted)] truncate">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.to}>
                  {idx > 0 && <span className="text-[var(--border-strong)]">/</span>}
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="font-semibold text-[var(--text-primary)] truncate">
                      {crumb.label}
                    </span>
                  ) : (
                    <Link to={crumb.to} className="hover:text-[#c2593f] transition-colors truncate">
                      {crumb.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              className="flex h-9 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 text-xs text-[var(--text-secondary)] hover:border-[#c2593f]/50 transition-colors cursor-pointer"
              aria-label="Global search"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search designs, orders, lots…</span>
              <kbd className="hidden lg:inline rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-mono">
                Ctrl+K
              </kbd>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Toggle light or dark theme"
              title={db.settings.theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {db.settings.theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setRoleMenuOpen(false);
                }}
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Notifications and alerts"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#c2593f] px-1 text-[10px] font-bold text-white">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl z-40">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                      Action Queue ({notifications.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                        All clear — no pending exceptions or approvals.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-3 hover:bg-[var(--bg-surface-muted)] flex items-start justify-between gap-2">
                          <Link
                            to={n.to}
                            onClick={() => setNotifOpen(false)}
                            className="min-w-0 flex-1"
                          >
                            <div
                              className={cn(
                                'text-xs font-semibold',
                                n.level === 'danger' ? 'text-rose-700 dark:text-rose-400' : 'text-[var(--text-primary)]'
                              )}
                            >
                              {n.title}
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                              {n.detail}
                            </div>
                          </Link>
                          <button
                            type="button"
                            onClick={() => dismissNotification(n.id)}
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-[10px] px-1.5 py-0.5 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                            title="Dismiss notice"
                          >
                            Hide
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher / Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setRoleMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex h-9 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-left hover:bg-[var(--bg-surface-muted)] cursor-pointer"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#14213d] text-[10px] font-bold text-white">
                  {db.activeUserName
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')}
                </div>
                <div className="hidden md:block leading-tight">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    {activeRoleMeta.label}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Demo Session</div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)] hidden md:block" />
              </button>

              {roleMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl z-40 p-2">
                  <div className="px-2.5 py-2 border-b border-[var(--border-subtle)] mb-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#c2593f]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Simulated Role Switcher
                    </div>
                    <p className="text-[10.5px] text-[var(--text-muted)] mt-0.5">
                      Frontend-only demo control (not production security).
                    </p>
                  </div>
                  {ROLE_LIST.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        switchRole(r.id as UserRole);
                        setRoleMenuOpen(false);
                      }}
                      className={cn(
                        'w-full text-left rounded-lg px-2.5 py-2 transition-colors cursor-pointer',
                        r.id === db.activeRole
                          ? 'bg-[#fdf3f0] dark:bg-[#3a1f18]'
                          : 'hover:bg-[var(--bg-surface-muted)]'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          {r.label}
                        </span>
                        {r.id === db.activeRole && (
                          <span className="text-[10px] font-bold text-[#c2593f]">ACTIVE</span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">{r.defaultName}</div>
                    </button>
                  ))}
                  <div className="mt-1 border-t border-[var(--border-subtle)] pt-1">
                    <Link
                      to="/settings?tab=roles"
                      onClick={() => setRoleMenuOpen(false)}
                      className="block rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#c2593f] hover:bg-[var(--bg-surface-muted)]"
                    >
                      View permission matrix →
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Route Content */}
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
            <footer className="mt-10 border-t border-[var(--border-subtle)] pt-4 pb-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span>
                LEO CeramicFlow — Local browser demonstration storage only. Not for live production or safety certification.
              </span>
              <span>
                Powered by{' '}
                <a
                  href="https://www.legendaryone.in"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[var(--text-secondary)] hover:text-[#c2593f]"
                >
                  Legendary One
                </a>{' '}
                • Where Innovation Meets Excellence
              </span>
            </footer>
          </div>
        </main>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        title="Global Search"
        subtitle="Jump directly to designs, orders, batches, inspections, stock pallets or invoices."
        size="md"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <input
              autoFocus
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Type code, buyer, SKU, batch, pallet, location or status..."
              className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--text-primary)] focus:border-[#c2593f]"
            />
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {searchResults.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                No matching records found for “{searchQuery}”.
              </div>
            ) : (
              searchResults.map((res, idx) => (
                <button
                  key={`${res.to}-${idx}`}
                  type="button"
                  onClick={() => {
                    navigate(res.to);
                    setGlobalSearchOpen(false);
                    setSearchQuery('');
                  }}
                  className="flex w-full items-center justify-between gap-3 py-2.5 px-2 text-left hover:bg-[var(--bg-surface-muted)] rounded-lg cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {res.label}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {res.meta}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                    {res.group}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Toast Host */}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-lg"
            role="status"
          >
            {toastIcon(t.type)}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[var(--text-primary)]">{t.title}</div>
              {t.description && (
                <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{t.description}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Dismiss toast"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Print-only subtle metadata */}
      <div className="hidden print-only fixed bottom-2 right-4 text-[10px] text-slate-500">
        Printed {formatDateTime(new Date().toISOString())} • LEO CeramicFlow • Powered by Legendary One
      </div>
      {/* Keep Button imported cleanly if needed elsewhere */}
      <span className="hidden">
        <Button size="xs">hidden</Button>
      </span>
    </div>
  );
};
