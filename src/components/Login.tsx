import React, { useState } from 'react';
import {
  Home,
  User as UserIcon,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  ArrowRight,
  Building2,
  FileSpreadsheet,
  ShieldCheck
} from 'lucide-react';
import { signInWithEmailAndPassword, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { auth } from '../firebase';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const getAuthErrorMessage = (errorCode: string): string => {
    switch (errorCode) {
      case 'auth/operation-not-allowed':
        return 'Phương thức đăng nhập Email/Password chưa được Bật trong Firebase Console.';
      case 'auth/invalid-email':
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Tên đăng nhập hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.';
      case 'auth/user-disabled':
        return 'Tài khoản này đã bị tạm khóa. Vui lòng liên hệ quản trị viên.';
      case 'auth/too-many-requests':
        return 'Bạn đã thử đăng nhập sai quá nhiều lần. Vui lòng thử lại sau vài phút.';
      case 'auth/network-request-failed':
        return 'Lỗi kết nối mạng. Vui lòng kiểm tra đường truyền Internet.';
      case 'auth/missing-password':
        return 'Vui lòng nhập mật khẩu.';
      default:
        return 'Đăng nhập không thành công. Vui lòng kiểm tra lại thông tin.';
    }
  };

  const getInternalEmail = (inputUsername: string) => {
    const trimmed = inputUsername.trim();
    if (trimmed.includes('@')) return trimmed.toLowerCase();
    return `${trimmed.toLowerCase()}@roommaster.local`;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedUsername = username.trim();
    if (!trimmedUsername) {
      setErrorMessage('Vui lòng nhập tên đăng nhập.');
      return;
    }
    if (!password) {
      setErrorMessage('Vui lòng nhập mật khẩu.');
      return;
    }

    const internalEmail = getInternalEmail(trimmedUsername);

    setIsSubmitting(true);
    try {
      await setPersistence(auth, browserLocalPersistence);
      await signInWithEmailAndPassword(auth, internalEmail, password);
    } catch (error: any) {
      const code = error?.code || '';
      if (code !== 'auth/invalid-credential' && code !== 'auth/user-not-found' && code !== 'auth/wrong-password') {
        console.warn('Sign-in failed:', code || error);
      }
      setErrorMessage(getAuthErrorMessage(code));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F4F7FE] via-[#EEF2FF] to-[#E0F2FE] flex flex-col lg:flex-row">
      {/* Left Vibrant Sapphire-Indigo Brand Showcase */}
      <div className="hidden lg:flex lg:w-[46%] xl:w-[45%] bg-gradient-to-br from-[#1E3A8A] via-[#2563EB] to-[#0284C7] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-xs border border-white/25 text-white flex items-center justify-center">
            <Home className="w-5 h-5" />
          </div>
          <span className="font-display font-extrabold text-xl tracking-tight">
            Quản lý phòng trọ
          </span>
        </div>

        <div className="relative z-10 space-y-8 max-w-md">
          <div className="space-y-3">
            <p className="text-xs font-semibold tracking-wider text-sky-200">
              Vận hành thông minh · Đồng bộ tức thì
            </p>
            <h1 className="font-display text-3xl xl:text-4xl font-extrabold tracking-tight leading-tight text-white">
              Quản lý phòng trọ, lưu trú và tài chính trọn vẹn trên một nền tảng.
            </h1>
            <p className="text-sm text-blue-100 leading-relaxed">
              Chốt chỉ số điện nước hàng tháng, quản lý hồ sơ tạm trú, theo dõi hợp đồng sắp hết hạn và xuất báo cáo Excel nhanh chóng.
            </p>
          </div>

          <div className="border-t border-white/20 pt-6 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-sky-200" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Danh mục phòng & Biểu giá linh hoạt</p>
                <p className="text-xs text-blue-100/85 mt-0.5">Thiết lập đơn giá điện nước riêng theo từng phòng hoặc đồng bộ hàng loạt.</p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Hồ sơ lưu trú & Tạm trú đầy đủ</p>
                <p className="text-xs text-blue-100/85 mt-0.5">Lưu vết ngày vào/ra, thông tin CCCD, thành viên ở cùng và nhắc hạn hợp đồng.</p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4 text-amber-200" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Báo cáo doanh thu & Xuất Excel</p>
                <p className="text-xs text-blue-100/85 mt-0.5">Biểu đồ thu chi 6 tháng trực quan và xuất file Excel chuẩn từng hạng mục.</p>
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-blue-100/75">
          Hệ thống quản lý nội bộ · Dữ liệu lưu trữ an toàn theo thời gian thực
        </p>
      </div>

      {/* Right Login Form Area */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-md bg-white border border-indigo-100 rounded-2xl p-6 sm:p-9 shadow-[0_12px_40px_rgba(37,99,235,0.08)]">
          {/* Mobile Brand Header */}
          <div className="flex items-center gap-3 mb-7 lg:hidden">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20">
              <Home className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-extrabold text-base text-slate-900 leading-none">Quản lý phòng trọ</p>
              <p className="text-xs text-slate-500 mt-1">Hệ thống quản lý & lưu trú</p>
            </div>
          </div>

          <div className="mb-7">
            <h2 className="font-display text-2xl font-extrabold text-slate-900 tracking-tight">
              Đăng nhập hệ thống
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Nhập tài khoản quản trị để truy cập bảng điều khiển.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-700 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span className="leading-relaxed font-medium">{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4" noValidate>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tên đăng nhập
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <UserIcon className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="VD: admin"
                  autoComplete="username"
                  disabled={isSubmitting}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-900 text-sm font-medium placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors disabled:opacity-60"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Nhập mật khẩu"
                  autoComplete="current-password"
                  disabled={isSubmitting}
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-900 text-sm font-medium placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors disabled:opacity-60"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-blue-600 focus:outline-none cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 py-2.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-xl shadow-md shadow-blue-600/25 transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang xác thực...</span>
                </>
              ) : (
                <>
                  <span>Đăng nhập</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-7 pt-5 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-500">
              Tài khoản hệ thống do Quản trị viên cấp phát
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
