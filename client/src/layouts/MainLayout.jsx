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
  FileBarChart,
  BookOpen,
  ChevronDown,
  ScrollText,
  Settings,
  Menu,
  X,
  RefreshCw,
  Database,
  ShieldCheck,
  KeyRound,
  LogOut,
} from 'lucide-react';
import { healthService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ChangePasswordModal } from '../components/ChangePasswordModal';

const navigationItems = [
  {
    name: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    isCurrent: true,
  },
  {
    name: 'Owners',
    path: '/owners',
    icon: Users,
    isCurrent: true,
  },
  {
    name: 'Line Items',
    path: '/line-items',
    icon: ListChecks,
    isCurrent: true,
  },
  {
    name: 'Customers',
    path: '/customers',
    icon: Building2,
    isCurrent: true,
  },
  {
    name: 'Invoices',
    path: '/invoices',
    icon: FileText,
    isCurrent: true,
  },
  {
    name: 'Payments & Receipts',
    path: '/receipts',
    icon: Receipt,
    isCurrent: true,
  },
  {
    name: 'TDS Tracking',
    path: '/tds',
    icon: ShieldCheck,
    isCurrent: true,
  },
  {
    name: 'Reports',
    path: '/reports',
    icon: BarChart3,
    isCurrent: true,
    children: [
      {
        name: 'Normal Reports',
        path: '/reports/normal',
        icon: FileBarChart,
      },
      {
        name: 'Statement Reports',
        path: '/reports/statements',
        icon: BookOpen,
      },
    ],
  },
  {
    name: 'Master Logs',
    path: '/logs',
    icon: ScrollText,
    isCurrent: true,
  },
  {
    name: 'Settings',
    path: '/settings',
    icon: Settings,
    isCurrent: true,
  },
];

export const MainLayout = ({ children, onRefresh, isRefreshing = false }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dbStatus, setDbStatus] = useState('checking');
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const { user, logout } = useAuth();
  const toast = useToast();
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

  const [reportsOpen, setReportsOpen] = useState(true);

  // Keep Reports submenu open when navigating inside reports
  useEffect(() => {
    if (location.pathname.startsWith('/reports')) {
      setReportsOpen(true);
    }
  }, [location.pathname]);

  const getPageTitle = () => {
    if (location.pathname === '/reports/normal' || location.pathname === '/reports') return 'Normal Reports';
    if (location.pathname === '/reports/statements') return 'Statement Reports';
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
        className={`fixed inset-y-0 left-0 z-50 w-56 bg-[#0c162c] text-slate-300 flex flex-col transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
      >
        {/* Brand Header with Logo */}
        <div className="h-20 px-3 flex items-center justify-between border-b border-slate-800/80 bg-[#091122]">
          <div className="flex items-center gap-3">
              <img
                src="/w_logo.png"
                alt="Y's Rialto Logo"
                className="w-40 sm:w-48 h-auto "
              />
            <div>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white transition p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-4 py-2 space-y-1 overflow-y-auto">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            if (item.children) {
              const isChildActive = item.children.some((c) => location.pathname === c.path);
              return (
                <div key={item.name} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setReportsOpen(!reportsOpen)}
                    className={`w-full group flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all ${
                      isChildActive
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0 transition group-hover:scale-105" />
                      <span>{item.name}</span>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        reportsOpen ? 'rotate-180 text-blue-400' : 'text-slate-400'
                      }`}
                    />
                  </button>
                  {reportsOpen && (
                    <div className="pl-4 pr-1 py-1 space-y-1 border-l-2 border-slate-700/60 ml-5">
                      {item.children.map((subItem) => {
                        const SubIcon = subItem.icon;
                        return (
                          <NavLink
                            key={subItem.path}
                            to={subItem.path}
                            onClick={() => setSidebarOpen(false)}
                            className={({ isActive }) =>
                              `group flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                                isActive
                                  ? 'bg-blue-600 text-white shadow-sm font-semibold'
                                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                              }`
                            }
                          >
                            <SubIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{subItem.name}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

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
                onClick={() => {
                  onRefresh?.();
                  toast.success('Page data refreshed');
                }}
                disabled={isRefreshing}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition disabled:opacity-50"
                title="Refresh page data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}

            {/* Admin Controls */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <button
                type="button"
                onClick={() => setIsChangePasswordOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 hover:text-blue-700 rounded-lg transition"
                title="Change Admin Password"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden md:inline">Change Password</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Are you sure you want to log out of the administration system?')) {
                    logout();
                  }
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 rounded-lg transition"
                title="Log Out"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Logout</span>
              </button>

              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs uppercase">
                  {user?.username ? user.username.slice(0, 2) : 'AD'}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-semibold text-slate-900 leading-tight">
                    {user?.username || 'Admin'}
                  </p>
                  <p className="text-[10px] text-slate-500">Y's Rialto Admin</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content Body */}
        <main className="flex-1 p-4 sm:p-8 overflow-y-auto">
          {children}
        </main>
      </div>

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </div>
  );
};

export default MainLayout;
