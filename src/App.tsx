import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Home,
  ClipboardList,
  TrendingUp,
  LogOut
} from 'lucide-react';
import { auth } from './firebase';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Components
import Login from './components/Login';
import { PWAInstallButton } from './components/PWAInstallButton';

// Pages
import Dashboard from './pages/Dashboard';
import Rooms from './pages/Rooms';
import ResidencyInfo from './pages/ResidencyInfo';
import Finance from './pages/Finance';
import { Toast } from './components/Toast';
import { toastBus } from './utils/toastBus';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type Page = 'dashboard' | 'rooms' | 'info' | 'finance';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePage, setActivePage] = useState<Page>('dashboard');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    toastBus.setListener((msg) => {
      setToastMessage(msg);
    });
    return () => toastBus.setListener(null);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  if (loading) {
    return (
      <div className="h-screen w-screen bg-[#F4F7FE] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
          <span className="text-xs font-medium text-slate-500">Đang tải dữ liệu...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  const navItems: { id: Page; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
    { id: 'rooms', label: 'Danh mục phòng', shortLabel: 'Phòng', icon: Home },
    { id: 'info', label: 'Thông tin', shortLabel: 'Thông tin', icon: ClipboardList },
    { id: 'finance', label: 'Báo cáo tài chính', shortLabel: 'Tài chính', icon: TrendingUp },
  ];

  const displayName = user.displayName || (user.email ? user.email.replace('@roommaster.local', '') : 'Quản trị viên');
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-gradient-to-br from-[#F4F7FE] via-[#F7FAFF] to-[#EEF2FF] text-slate-800">
      {/* Fixed Modern Glassmorphic Top Navigation Bar */}
      <header className="h-14 lg:h-16 shrink-0 bg-white/85 backdrop-blur-md border-b border-indigo-100/90 shadow-[0_1px_14px_rgba(37,99,235,0.05)] z-40">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          {/* Zone 1: Vibrant Brand Mark */}
          <button
            onClick={() => setActivePage('dashboard')}
            className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer whitespace-nowrap"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20 shrink-0">
              <Home className="w-4 h-4" />
            </div>
            <span className="font-display font-extrabold text-base tracking-tight bg-gradient-to-r from-slate-900 to-blue-900 bg-clip-text text-transparent">
              Quản lý phòng trọ
            </span>
          </button>

          {/* Zone 2: Clean Desktop Navigation */}
          <nav className="hidden lg:flex items-center h-full gap-2">
            {navItems.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActivePage(item.id)}
                  className={cn(
                    "relative h-full px-3.5 inline-flex items-center gap-2 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer",
                    isActive
                      ? "text-blue-700 font-semibold"
                      : "text-slate-600 hover:text-blue-700 font-medium"
                  )}
                >
                  <item.icon className={cn("w-4 h-4 shrink-0", isActive ? "text-blue-600" : "text-slate-400")} />
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-t-full bg-gradient-to-r from-blue-600 to-indigo-600" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: PWA Install, User Profile & Sign Out */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton />

            <div className="hidden sm:block h-5 w-px bg-indigo-100" />

            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center text-xs font-bold shadow-sm shadow-indigo-500/20 shrink-0">
                {initials || 'QT'}
              </div>
              <div className="hidden xl:block leading-tight">
                <p className="text-xs font-semibold text-slate-900 max-w-[130px] truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-slate-500 max-w-[130px] truncate">
                  {user.email?.endsWith('@roommaster.local')
                    ? `@${user.email.replace('@roommaster.local', '')}`
                    : user.email}
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              title="Đăng xuất"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Workspace Body */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {activePage === 'dashboard' && <Dashboard />}
          {activePage === 'rooms' && <Rooms />}
          {activePage === 'info' && <ResidencyInfo />}
          {activePage === 'finance' && <Finance />}
        </div>
      </main>

      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-indigo-100 shadow-[0_-4px_16px_rgba(37,99,235,0.06)] z-40 px-2 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4 h-14">
          {navItems.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActivePage(item.id)}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors cursor-pointer",
                  isActive ? "text-blue-700 font-semibold" : "text-slate-500 font-medium"
                )}
              >
                {isActive && (
                  <span className="absolute top-0 left-4 right-4 h-[2.5px] rounded-b-full bg-gradient-to-r from-blue-600 to-indigo-600" />
                )}
                <item.icon className={cn("w-5 h-5", isActive ? "text-blue-600" : "text-slate-400")} />
                <span className="truncate max-w-[76px]">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
