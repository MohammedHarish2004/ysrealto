import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ListChecks,
  Building2,
  FileText,
  Receipt,
  BarChart3,
  ScrollText,
  Settings,
  Menu,
  X,
  Bell,
  RefreshCw,
  Database,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import { healthService } from '../services/api';

const navigationItems = [
  {
    name: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    phase: 'Phase 1',
    isCurrent: true,
  },
  {
    name: 'Owners',
    path: '/owners',
    icon: Users,
    phase: 'Phase 2',
    isCurrent: true,
  },
  {
    name: 'Line Items',
    path: '/line-items',
    icon: ListChecks,
    phase: 'Phase 2',
    isCurrent: true,
  },
  {
    name: 'Customers',
    path: '/customers',
    icon: Building2,
    phase: 'Phase 2',
    isCurrent: true,
  },
  {
    name: 'Invoices',
    path: '/invoices',
    icon: FileText,
    phase: 'Phase 3',
    isCurrent: true,
  },
  {
    name: 'Payments & Receipts',
    path: '/payments',
    icon: Receipt,
    phase: 'Phase 4',
    isCurrent: false,
  },
  {
    name: 'Reports',
    path: '/reports',
    icon: BarChart3,
    phase: 'Phase 7',
    isCurrent: false,
  },
  {
    name: 'Master Logs',
    path: '/logs',
    icon: ScrollText,
    phase: 'Phase 2',
    isCurrent: true,
  },
  {
    name: 'Settings',
    path: '/settings',
    icon: Settings,
    phase: 'Phase 3 & 6',
    isCurrent: true,
  },
];

export const MainLayout = ({ children, onRefresh, isRefreshing = false }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dbStatus, setDbStatus] = useState('checking');
  const location = useLocation();

  // Check backend & SQLite connection health
  useEffect(() => {
    let isMounted = true;
    const checkDbHealth = async () => {
      try {
        const res = await healthService.check();
        if (isMounted) {
          setDbStatus(res?.database === 'connected' ? 'connected' : 'error');
        }
      } catch (err) {
        if (isMounted) {
          setDbStatus('error');
        }
      }
    };

    checkDbHealth();
    const interval = setInterval(checkDbHealth, 30000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const getPageTitle = () => {
    const item = navigationItems.find((n) => n.path === location.pathname);
    return item ? item.name : "Y's rialto Managing System";
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row font-sans text-slate-800">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[#0c162c] text-slate-300 flex flex-col transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
      >
        {/* Brand Header with Logo */}
        <div className="h-20 px-6 flex items-center justify-between border-b border-slate-800/80 bg-[#091122]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-white p-1 flex items-center justify-center shadow-md overflow-hidden">
              <img
                src="/logo.jpg"
                alt="Y's Rialto Logo"
                className="w-full h-full object-contain"
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.parentElement.innerHTML = '<span class="text-xs font-bold text-slate-900">YR</span>';
                }}
              />
            </div>
            <div>
              <h1 className="text-white font-bold text-sm tracking-tight leading-tight">
                Y's rialto
              </h1>
              <p className="text-[11px] font-medium text-slate-400">
                Managing System
              </p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white transition p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* System Phase Status Banner */}
        <div className="px-5 py-3 mx-4 my-3 rounded-lg bg-blue-950/60 border border-blue-900/60 text-xs">
          <div className="flex items-center justify-between text-blue-300 font-semibold mb-1">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
              Active Milestone
            </span>
            <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[10px]">
              Phase 2
            </span>
          </div>
          <p className="text-slate-400 text-[11px] leading-relaxed">
            Master Data & Equal Allocation
          </p>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-4 py-2 space-y-1 overflow-y-auto">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `group flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all ${isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                  }`
                }
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0 transition group-hover:scale-105" />
                  <span>{item.name}</span>
                </div>
                {!item.isCurrent ? (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700/60">
                    {item.phase}
                  </span>
                ) : (
                  item.phase === 'Phase 2' && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-800/60">
                      Active
                    </span>
                  )
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Database & Connection Indicator in Footer */}
        <div className="p-4 border-t border-slate-800/80 bg-[#091122]">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-slate-400">
              <Database className="w-3.5 h-3.5" />
              <span className="text-[11px]">SQLite3 Database:</span>
            </div>
            {dbStatus === 'connected' ? (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Connected
              </span>
            ) : dbStatus === 'checking' ? (
              <span className="text-[11px] text-amber-400">Checking...</span>
            ) : (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-rose-400">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                Offline
              </span>
            )}
          </div>
          <div className="mt-2 text-[10px] text-slate-500 flex items-center justify-between">
            <span>Currency: INR (₹)</span>
            <span>Version 1.0.0</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200/80 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30 shadow-2xs">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              {getPageTitle()}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={isRefreshing}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition disabled:opacity-50"
                title="Refresh page data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}

            {/* Currency Indicator */}
            <div className="hidden md:flex items-center gap-1 text-xs px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
              <span className="font-semibold text-slate-900">INR</span>
              <span className="text-slate-400">|</span>
              <span className="text-slate-700 font-medium">₹ Indian Rupee</span>
            </div>

            {/* Admin Badge */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                AD
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-slate-900 leading-tight">Admin</p>
                <p className="text-[10px] text-slate-500">Y's rialto</p>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content Body */}
        <main className="flex-1 p-4 sm:p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
};

export default MainLayout;
