import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, Smartphone, X, Home } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideMode, setGuideMode] = useState<'none' | 'ios' | 'chrome'>('none');

  if (isInstalled) {
    return null;
  }

  return (
    <>
      {isInstallable ? (
        <button
          onClick={install}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-semibold shadow-sm shadow-blue-600/20 transition-all cursor-pointer shrink-0 whitespace-nowrap"
          title="Cài đặt ứng dụng về thiết bị"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Cài đặt App</span>
          <span className="sm:hidden">Tải App</span>
        </button>
      ) : isIOS ? (
        <button
          onClick={() => setGuideMode('ios')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Smartphone className="w-3.5 h-3.5 text-blue-600" />
          <span className="hidden sm:inline">Cài đặt App</span>
          <span className="sm:hidden">Tải App</span>
        </button>
      ) : (
        <button
          onClick={() => setGuideMode('chrome')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          title="Hướng dẫn cài đặt ứng dụng"
        >
          <Download className="w-3.5 h-3.5 text-blue-600" />
          <span className="hidden sm:inline">Tải App</span>
        </button>
      )}

      {guideMode !== 'none' && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-indigo-100 relative space-y-4">
            <button
              onClick={() => setGuideMode('none')}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-xl flex items-center justify-center text-white shrink-0 shadow-md shadow-blue-600/20">
                <Home className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {guideMode === 'ios' ? 'Cài đặt trên iPhone / iPad' : 'Cài đặt ứng dụng về máy'}
                </h3>
                <p className="text-xs text-slate-500">Thêm biểu tượng ra màn hình chính</p>
              </div>
            </div>

            <div className="text-xs text-slate-700 space-y-2.5 bg-blue-50/60 p-3.5 rounded-xl border border-blue-100 leading-relaxed">
              {guideMode === 'ios' ? (
                <>
                  <p>1. Chạm vào biểu tượng <strong className="text-slate-900">Chia sẻ (Share)</strong> trên thanh công cụ Safari.</p>
                  <p>2. Cuộn xuống và chọn <strong className="text-slate-900">Thêm vào Màn hình chính (Add to Home Screen)</strong>.</p>
                </>
              ) : (
                <>
                  <p>1. Bấm vào biểu tượng <strong className="text-slate-900">3 chấm (⋮)</strong> ở góc trên bên phải trình duyệt Chrome hoặc Edge.</p>
                  <p>2. Chọn <strong className="text-slate-900">Cài đặt ứng dụng</strong> hoặc <strong className="text-slate-900">Thêm vào màn hình chính</strong>.</p>
                </>
              )}
            </div>

            <button
              onClick={() => setGuideMode('none')}
              className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-xs font-semibold text-white hover:from-blue-700 hover:to-indigo-700 transition-colors cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
};
