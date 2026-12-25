import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptIndianRupee,
  RefreshCw,
  Settings,
  ShoppingBag,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useErpData } from '../../context/ErpDataContext';
import type { AppRoute } from '../../types/erp';

interface NavGroup {
  id: AppRoute;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
  children?: { id: AppRoute; label: string }[];
}

const NAV_ITEMS: NavGroup[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  {
    id: 'sales',
    label: 'Sales',
    icon: FileText,
    children: [
      { id: 'sales', label: 'Sales Bills' },
      { id: 'sales-create', label: 'Create Sales Bill' },
      { id: 'sales-register', label: 'Sales Register' },
    ],
  },
  {
    id: 'purchases',
    label: 'Purchase',
    icon: ShoppingBag,
    children: [
      { id: 'purchases', label: 'Purchase Bills' },
      { id: 'purchases-create', label: 'Create Purchase Bill' },
      { id: 'purchases-register', label: 'Purchase Register' },
    ],
  },
  {
    id: 'receipts',
    label: 'Money Receipts',
    icon: ReceiptIndianRupee,
    children: [
      { id: 'receipts-create', label: 'Create Receipt' },
      { id: 'receipts-register', label: 'Receipt Register' },
    ],
  },
  {
    id: 'challans',
    label: 'Delivery Challan',
    icon: Truck,
    children: [
      { id: 'challans-create', label: 'Create Challan' },
      { id: 'challans-register', label: 'Challan Register' },
    ],
  },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'suppliers', label: 'Suppliers', icon: Building2 },
  { id: 'products', label: 'Products & Inventory', icon: Package },
  { id: 'approvals', label: 'Approvals', icon: CheckSquare, adminOnly: true },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'tally', label: 'Tally Integration', icon: ClipboardList, adminOnly: true },
  { id: 'employees', label: 'Employee Management', icon: UserCheck, adminOnly: true },
  { id: 'audit-logs', label: 'Audit Logs', icon: History, adminOnly: true },
  { id: 'settings', label: 'Settings', icon: Settings, adminOnly: true },
];

const ROUTE_LABELS: Record<AppRoute, { group: string; page: string }> = {
  dashboard: { group: 'Workspace', page: 'Dashboard' },
  sales: { group: 'Sales', page: 'Sales Bills' },
  'sales-create': { group: 'Sales', page: 'Create Sales Bill' },
  'sales-register': { group: 'Sales', page: 'Sales Register' },
  purchases: { group: 'Purchase', page: 'Purchase Bills' },
  'purchases-create': { group: 'Purchase', page: 'Create Purchase Bill' },
  'purchases-register': { group: 'Purchase', page: 'Purchase Register' },
  receipts: { group: 'Money Receipts', page: 'Receipt Register' },
  'receipts-create': { group: 'Money Receipts', page: 'Create Receipt' },
  'receipts-register': { group: 'Money Receipts', page: 'Receipt Register' },
  challans: { group: 'Delivery Challan', page: 'Challan Register' },
  'challans-create': { group: 'Delivery Challan', page: 'Create Challan' },
  'challans-register': { group: 'Delivery Challan', page: 'Challan Register' },
  customers: { group: 'Masters', page: 'Customers' },
  suppliers: { group: 'Masters', page: 'Suppliers' },
  products: { group: 'Masters', page: 'Products & Inventory' },
  approvals: { group: 'Governance', page: 'Approvals' },
  reports: { group: 'Analytics', page: 'Reports' },
  tally: { group: 'Integrations', page: 'Tally.ERP 9' },
  pos: { group: 'Operations', page: 'Counter POS' },
  employees: { group: 'Administration', page: 'Employee Management' },
  'audit-logs': { group: 'Administration', page: 'Audit Logs' },
  settings: { group: 'Administration', page: 'Settings' },
};

export function AppShell({
  route,
  onNavigate,
  children,
}: {
  route: AppRoute;
  onNavigate: (r: AppRoute) => void;
  children: ReactNode;
}) {
  const { profile, isSuperAdmin, logout } = useAuth();
  const { pendingApprovalCount, refreshAll, loading, settings } = useErpData();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    sales: true,
    purchases: false,
    receipts: false,
    challans: false,
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isSuperAdmin);
  const crumb = ROUTE_LABELS[route];

  const handleNavClick = (item: NavGroup) => {
    if (item.children && !collapsed) {
      setExpanded((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
      return;
    }
    onNavigate(item.children ? item.children[0].id : item.id);
    setMobileOpen(false);
  };

  const SidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-white border-r border-[#E5EAF1]">
      {/* Brand header */}
      <div className="h-15 flex items-center justify-between px-4 border-b border-[#E5EAF1] shrink-0">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-2.5 min-w-0 text-left"
        >
          <div className="w-8 h-8 rounded-[9px] bg-[#172554] flex items-center justify-center shrink-0">
            <span className="text-white font-semibold text-[14px] tracking-tight">V</span>
          </div>
          {(!collapsed || isMobile) && (
            <span className="text-[15.5px] font-semibold tracking-tight text-[#172554] whitespace-nowrap truncate">
              Vantara ERP
            </span>
          )}
        </button>
        {isMobile ? (
          <button type="button" onClick={() => setMobileOpen(false)} className="p-1 text-[#64748B]" aria-label="Close navigation">
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-[7px] text-[#64748B] hover:text-[#111827] hover:bg-[#F6F8FC] transition-colors hidden lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isGroupActive =
            route === item.id || (item.children?.some((c) => c.id === route) ?? false);
          const isOpen = expanded[item.id] && (!collapsed || isMobile);

          return (
            <div key={item.id}>
              <button
                type="button"
                onClick={() => handleNavClick(item)}
                title={collapsed && !isMobile ? item.label : undefined}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[13px] font-medium transition-colors whitespace-nowrap ${
                  isGroupActive
                    ? 'bg-[#172554]/6 text-[#172554]'
                    : 'text-[#475569] hover:text-[#111827] hover:bg-[#F6F8FC]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isGroupActive ? 'text-[#2563EB]' : 'text-[#64748B]'}`} />
                {(!collapsed || isMobile) && (
                  <>
                    <span className="flex-1 text-left truncate">{item.label}</span>
                    {item.id === 'approvals' && pendingApprovalCount > 0 && (
                      <span className="text-[11px] font-semibold font-mono tabular-nums text-[#D97706]">
                        {pendingApprovalCount}
                      </span>
                    )}
                    {item.children &&
                      (isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
                      ))}
                  </>
                )}
              </button>

              {item.children && isOpen && (
                <div className="ml-6 mt-0.5 mb-1 pl-2.5 border-l border-[#E5EAF1] space-y-0.5">
                  {item.children.map((child) => {
                    const active = route === child.id;
                    return (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => {
                          onNavigate(child.id);
                          setMobileOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-[7px] text-[12.5px] transition-colors whitespace-nowrap ${
                          active
                            ? 'text-[#2563EB] font-semibold bg-[#2563EB]/6'
                            : 'text-[#64748B] hover:text-[#111827] hover:bg-[#F6F8FC]'
                        }`}
                      >
                        {child.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* POS Quick Launch */}
      <div className="p-2.5 border-t border-[#E5EAF1] shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('pos');
            setMobileOpen(false);
          }}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-[9px] text-[13px] font-medium transition-colors whitespace-nowrap ${
            route === 'pos'
              ? 'bg-[#2563EB] text-white'
              : 'bg-[#172554] text-white hover:bg-[#1e3168]'
          }`}
          title="Counter POS (Offline-Ready)"
        >
          <MonitorSmartphone className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Open Counter POS</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FC] text-[#111827]">
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[68px]' : 'w-[252px]'
        } no-print`}
      >
        {SidebarContent(false)}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 lg:hidden bg-[#172554]/30 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-[260px] h-full"
            >
              {SidebarContent(true)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-15 sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E5EAF1] px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-[8px] text-[#64748B] hover:bg-[#F6F8FC]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-[13px] min-w-0">
              <span className="text-[#64748B] hidden sm:inline whitespace-nowrap">{crumb.group}</span>
              <span className="text-[#CBD5E1] hidden sm:inline">/</span>
              <span className="font-semibold text-[#111827] truncate">{crumb.page}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={refreshAll}
              disabled={loading}
              className="p-2 rounded-[8px] text-[#64748B] hover:text-[#111827] hover:bg-[#F6F8FC] transition-colors disabled:opacity-50"
              title="Refresh data"
              aria-label="Refresh workspace data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-[8px] text-[#64748B] hover:text-[#111827] hover:bg-[#F6F8FC] transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {isSuperAdmin && pendingApprovalCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F59E0B]" />
                )}
              </button>
              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-80 rounded-[12px] border border-[#E5EAF1] bg-white shadow-lg overflow-hidden z-40"
                  >
                    <div className="px-4 py-3 border-b border-[#E5EAF1] flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-[#111827]">Notifications</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[#64748B] hover:text-[#111827]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-4 text-[13px]">
                      {isSuperAdmin && pendingApprovalCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onNavigate('approvals');
                          }}
                          className="w-full text-left rounded-[9px] border border-[#E5EAF1] p-3 hover:bg-[#F6F8FC] transition-colors"
                        >
                          <p className="font-semibold text-[#111827] tabular-nums">
                            {pendingApprovalCount} transaction{pendingApprovalCount === 1 ? '' : 's'} awaiting approval
                          </p>
                          <p className="text-[12px] text-[#64748B] mt-0.5">
                            Review pending sales, purchases, receipts, or challans.
                          </p>
                        </button>
                      ) : (
                        <p className="text-[#64748B] text-center py-4">No pending alerts right now.</p>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile dropdown */}
            <div className="relative pl-2 border-l border-[#E5EAF1]">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-[9px] px-2 py-1.5 hover:bg-[#F6F8FC] transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-[#172554] text-white flex items-center justify-center text-[12px] font-semibold shrink-0">
                  {(profile?.displayName || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="hidden md:block text-left leading-tight">
                  <p className="text-[12.5px] font-semibold text-[#111827] whitespace-nowrap">
                    {profile?.displayName}
                  </p>
                  <p className="text-[11px] text-[#64748B] whitespace-nowrap">
                    {isSuperAdmin ? 'Super Admin' : 'Employee'}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#64748B] hidden md:block" />
              </button>
              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-60 rounded-[12px] border border-[#E5EAF1] bg-white shadow-lg overflow-hidden z-40"
                  >
                    <div className="px-4 py-3 border-b border-[#E5EAF1]">
                      <p className="text-[13px] font-semibold text-[#111827] truncate">{profile?.displayName}</p>
                      <p className="text-[12px] text-[#64748B] truncate">{profile?.email}</p>
                      <p className="text-[11px] text-[#64748B] mt-1">{settings.branchName}</p>
                    </div>
                    <div className="p-1.5">
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            onNavigate('settings');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#111827] rounded-[8px] hover:bg-[#F6F8FC]"
                        >
                          <Settings className="w-4 h-4 text-[#64748B]" />
                          Workspace Settings
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          logout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#DC2626] rounded-[8px] hover:bg-[#DC2626]/5"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <motion.div
            key={route}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
