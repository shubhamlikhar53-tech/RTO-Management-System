import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  IdCard,
  CreditCard,
  Car,
  ShieldCheck,
  Wind,
  AlertOctagon,
  Wallet,
  QrCode,
  FileBarChart,
  UserCog,
  Settings,
  Search,
  Bell,
  LogOut,
  Menu,
  X,
  CheckCheck,
} from 'lucide-react';
import type { AdminUser, NavSection, NotificationItem } from '../types.ts';
import { apiRequest } from '../api/client.ts';

interface LayoutProps {
  admin: AdminUser;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onLogout: () => void;
  unreadCount: number;
  onRefreshNotifications: () => void;
  children: React.ReactNode;
}

interface SearchHit {
  id: number;
  code: string;
  title: string;
  subtitle: string;
  module: string;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'applicants', label: 'Applicants', icon: Users },
  { id: 'learner-licence', label: 'Learner Licence', icon: IdCard },
  { id: 'driving-licence', label: 'Driving Licence', icon: CreditCard },
  { id: 'vehicles', label: 'Vehicles', icon: Car },
  { id: 'insurance', label: 'Insurance', icon: ShieldCheck },
  { id: 'puc', label: 'PUC', icon: Wind },
  { id: 'fines', label: 'Traffic Fines', icon: AlertOctagon },
  { id: 'payments', label: 'Payments', icon: Wallet },
  { id: 'qr-system', label: 'QR Verification', icon: QrCode },
  { id: 'reports', label: 'Reports', icon: FileBarChart },
  { id: 'administration', label: 'Administration', icon: UserCog },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  rto_officer: 'RTO Officer',
  inspector: 'Inspector',
  clerk: 'RTO Clerk',
};

export function Layout({
  admin,
  activeSection,
  onNavigate,
  onLogout,
  unreadCount,
  onRefreshNotifications,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<{ results: SearchHit[] }>(`/api/dashboard/search?q=${encodeURIComponent(searchQuery.trim())}`)
        .then((res) => {
          setSearchResults(res.results);
          setSearchOpen(true);
        })
        .catch(() => {
          setSearchResults([]);
        });
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const openNotifications = async () => {
    setNotifOpen((prev) => !prev);
    if (!notifOpen) {
      try {
        const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/dashboard/notifications');
        setNotifications(res.notifications);
      } catch {
        // ignore
      }
    }
  };

  const markRead = async (id: number) => {
    try {
      await apiRequest(`/api/dashboard/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      onRefreshNotifications();
    } catch {
      // handled cleanly by client/unauthorized handler
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/api/dashboard/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      onRefreshNotifications();
    } catch {
      // handled cleanly by client/unauthorized handler
    }
  };

  const mapSearchModuleToSection = (mod: string): NavSection => {
    if (mod === 'applicants') return 'applicants';
    if (mod === 'vehicles') return 'vehicles';
    if (mod === 'driving-licences') return 'driving-licence';
    if (mod === 'fines') return 'fines';
    return 'dashboard';
  };

  const activeTitle = NAV_ITEMS.find((i) => i.id === activeSection)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B192C] text-slate-200 border-r border-slate-800 no-print">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-800/80 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-white font-display font-bold text-sm">
            RTO
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">RTO Management</div>
            <div className="text-[11px] text-slate-400 truncate">Transport Operations</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="fixed inset-y-0 left-0 w-64 bg-[#0B192C] text-slate-200 flex flex-col z-10">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
              <span className="text-sm font-semibold text-white">RTO Management</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md p-2 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap">
              <span>RTO Management</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900">{activeTitle}</span>
            </div>
          </div>

          {/* Search */}
          <div ref={searchRef} className="relative flex-1 max-w-md">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                placeholder="Search applicants, plates, licences, fines..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            {searchOpen && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-md border border-slate-200 bg-white shadow-lg overflow-hidden z-40">
                {searchResults.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-slate-500">No matching records found.</div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {searchResults.map((hit, idx) => (
                      <button
                        key={`${hit.module}-${hit.id}-${idx}`}
                        type="button"
                        onClick={() => {
                          onNavigate(mapSearchModuleToSection(hit.module));
                          setSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">{hit.title}</div>
                          <div className="text-[11px] text-slate-500 truncate">{hit.subtitle}</div>
                        </div>
                        <span className="font-mono text-[11px] text-blue-700 shrink-0">{hit.code}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Utilities: Notifications, Admin Profile, Logout */}
          <div className="flex items-center gap-3 shrink-0">
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={openNotifications}
                aria-label="Notifications"
                className="relative rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded bg-red-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 rounded-md border border-slate-200 bg-white shadow-xl z-40 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
                    <span className="text-xs font-semibold text-slate-900">System Alerts &amp; Notifications</span>
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-800"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>Mark all read</span>
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 text-center">No notifications logged.</div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => !n.is_read && markRead(n.id)}
                          className={`px-4 py-3 cursor-pointer hover:bg-slate-50 transition-colors ${
                            n.is_read ? 'opacity-65' : 'bg-blue-50/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-slate-600">{n.category}</span>
                            <span className="font-mono text-slate-400">{n.created_at.slice(0, 10)}</span>
                          </div>
                          <div className="mt-0.5 text-xs font-semibold text-slate-900">{n.title}</div>
                          <div className="mt-0.5 text-xs text-slate-600">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="hidden md:flex flex-col items-end text-right hover:opacity-80 transition-opacity"
            >
              <span className="text-xs font-semibold text-slate-900 leading-tight">{admin.full_name}</span>
              <span className="text-[11px] text-slate-500 leading-tight">{ROLE_LABELS[admin.role] ?? admin.role}</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Page Main Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white px-6 py-3 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 no-print">
          <span>RTO Management System</span>
          <span>Regional Transport Office Operations</span>
        </footer>
      </div>
    </div>
  );
}
