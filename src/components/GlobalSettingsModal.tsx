import React, { useState, useEffect } from 'react';
import { firebaseService } from '../firebaseService';
import { Service, AppSettings, formatNumber } from '../types';
import { Plus, Zap, Settings, X, Trash2, CreditCard, RefreshCw, CheckCircle2, Wifi } from 'lucide-react';
import FormattedNumericInput from './FormattedNumericInput';
import ConfirmModal from './ConfirmModal';

interface GlobalSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (message: string) => void;
}

export default function GlobalSettingsModal({ isOpen, onClose, onSaved }: GlobalSettingsModalProps) {
  const [globalServices, setGlobalServices] = useState<Service[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    electricityRate: 3500,
    waterRate: 20000,
    waterCalculationMethod: 'usage'
  });
  const [newService, setNewService] = useState<Omit<Service, 'id'>>({
    name: '',
    price: 0,
    unit: 'room'
  });
  const [syncOptions, setSyncOptions] = useState({
    syncElectricity: true,
    syncWater: true,
    syncServices: false
  });
  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  useEffect(() => {
    if (!isOpen) return;
    const unsubServices = firebaseService.subscribeServices(setGlobalServices);
    const unsubSettings = firebaseService.subscribeSettings(setSettings);
    return () => {
      unsubServices();
      unsubSettings();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAddGlobalService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newService.name.trim()) return;
    try {
      await firebaseService.addService({
        ...newService,
        name: newService.name.trim()
      });
      setNewService({ name: '', price: 0, unit: 'room' });
    } catch (error) {
      console.error('Error adding service:', error);
    }
  };

  const handleSaveSettingsAndSync = async (syncAllRooms: boolean) => {
    await firebaseService.updateSettings(settings);
    if (syncAllRooms) {
      await firebaseService.syncGlobalToAllRooms(settings, globalServices, syncOptions);
      onSaved?.('Đã lưu cài đặt & đồng bộ theo tùy chọn sang các phòng!');
    } else {
      onSaved?.('Đã lưu cài đặt biểu giá & ngân hàng mẫu!');
    }
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4">
        <div onClick={onClose} className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs" />
        <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden border border-indigo-100 max-h-[92vh] flex flex-col">
          <div className="px-5 py-4 border-b border-indigo-100/80 flex justify-between items-center bg-gradient-to-r from-blue-50/80 to-indigo-50/50 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20 shrink-0">
                <Settings className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Biểu giá, Dịch vụ mẫu & Ngân hàng</h3>
                <p className="text-xs text-slate-500">Thiết lập mặc định áp dụng và đồng bộ cho các phòng</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 hover:bg-white/80 rounded-xl text-slate-500 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 space-y-6 overflow-y-auto">
            {/* SECTION 1 */}
            <div className="space-y-3.5">
              <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 pb-2 border-b border-slate-100">
                <Zap className="w-4 h-4 text-amber-500" />
                1. Biểu giá Điện & Nước mặc định
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Giá điện mặc định (đ/kWh)</label>
                  <FormattedNumericInput
                    value={settings.electricityRate}
                    onChange={(val) => setSettings({ ...settings, electricityRate: val })}
                    className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Hình thức tính nước</label>
                  <select
                    value={settings.waterCalculationMethod || 'usage'}
                    onChange={(e) => setSettings({ ...settings, waterCalculationMethod: e.target.value as 'usage' | 'person' })}
                    className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium text-slate-900 text-sm"
                  >
                    <option value="usage">Tính theo khối (m³)</option>
                    <option value="person">Tính theo đầu người</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Giá nước mặc định ({settings.waterCalculationMethod === 'person' ? 'đ/người' : 'đ/m³'})
                  </label>
                  <FormattedNumericInput
                    value={settings.waterRate}
                    onChange={(val) => setSettings({ ...settings, waterRate: val })}
                    className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 2 */}
            <div className="space-y-3.5">
              <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 pb-2 border-b border-slate-100">
                <Wifi className="w-4 h-4 text-blue-600" />
                2. Danh sách Dịch vụ mẫu chung (Wifi, Rác, Vệ sinh...)
              </h4>

              <div className="border border-slate-200/80 rounded-xl divide-y divide-slate-100 overflow-hidden">
                {globalServices.length > 0 ? (
                  globalServices.map((s) => (
                    <div key={s.id} className="flex items-center justify-between px-3.5 py-2.5 bg-white">
                      <div>
                        <p className="font-semibold text-slate-900 text-sm">{s.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatNumber(s.price)}đ / {s.unit === 'person' ? 'người' : 'phòng'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmConfig({
                            isOpen: true,
                            title: 'Xác nhận xóa',
                            message: `Xóa dịch vụ mẫu ${s.name}?`,
                            onConfirm: async () => {
                              await firebaseService.deleteService(s.id!);
                            }
                          });
                        }}
                        className="p-1.5 hover:bg-rose-50 rounded-lg text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500 p-3.5 text-center">Chưa có dịch vụ mẫu nào.</p>
                )}
              </div>

              <form onSubmit={handleAddGlobalService} className="space-y-2 pt-1">
                <span className="text-xs font-medium text-slate-600 block">Thêm dịch vụ mẫu mới:</span>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    required
                    placeholder="Tên dịch vụ (Wifi, Rác...)"
                    value={newService.name}
                    onChange={(e) => setNewService({ ...newService, name: e.target.value })}
                    className="sm:col-span-5 px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium text-slate-900 text-xs sm:text-sm bg-white"
                  />
                  <FormattedNumericInput
                    placeholder="Giá tiền (đ)"
                    value={newService.price}
                    onChange={(val) => setNewService({ ...newService, price: val })}
                    className="sm:col-span-3 px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-xs sm:text-sm bg-white"
                  />
                  <select
                    value={newService.unit}
                    onChange={(e) => setNewService({ ...newService, unit: e.target.value as 'room' | 'person' })}
                    className="sm:col-span-2 px-2 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium text-slate-900 text-xs sm:text-sm bg-white cursor-pointer"
                  >
                    <option value="room">/ phòng</option>
                    <option value="person">/ người</option>
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-2 px-3 py-2 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition-colors text-xs cursor-pointer flex items-center justify-center gap-1 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Thêm</span>
                  </button>
                </div>
              </form>
            </div>

            {/* SECTION 3 */}
            <div className="space-y-3.5">
              <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 pb-2 border-b border-slate-100">
                <CreditCard className="w-4 h-4 text-indigo-600" />
                3. Thông tin Chuyển khoản Ngân hàng
              </h4>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tên ngân hàng</label>
                  <input
                    type="text"
                    value={settings.bankName || ''}
                    onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-sm font-medium text-slate-900"
                    placeholder="VD: Vietcombank, MB Bank..."
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Số tài khoản</label>
                    <input
                      type="text"
                      value={settings.bankAccountNumber || ''}
                      onChange={(e) => setSettings({ ...settings, bankAccountNumber: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-sm font-semibold tabular-nums text-slate-900"
                      placeholder="Nhập số tài khoản..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Chủ tài khoản</label>
                    <input
                      type="text"
                      value={settings.bankAccountName || ''}
                      onChange={(e) => setSettings({ ...settings, bankAccountName: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-sm font-semibold text-slate-900"
                      placeholder="Tên người nhận..."
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 4 */}
            <div className="space-y-3 bg-indigo-50/60 p-4 rounded-xl border border-indigo-200/70">
              <h4 className="text-xs font-bold text-indigo-900 flex items-center gap-1.5 pb-2 border-b border-indigo-200/60">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                4. Chọn các mục cần đồng bộ sang toàn bộ phòng
              </h4>
              <div className="space-y-2.5 text-xs sm:text-sm font-medium text-slate-800">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={syncOptions.syncElectricity}
                    onChange={(e) => setSyncOptions({ ...syncOptions, syncElectricity: e.target.checked })}
                    className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                  />
                  <span>Đồng bộ Đơn giá Điện (<strong className="tabular-nums">{formatNumber(settings.electricityRate)}đ</strong>/kWh)</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={syncOptions.syncWater}
                    onChange={(e) => setSyncOptions({ ...syncOptions, syncWater: e.target.checked })}
                    className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                  />
                  <span>Đồng bộ Đơn giá & Hình thức Nước (<strong className="tabular-nums">{formatNumber(settings.waterRate)}đ</strong>)</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={syncOptions.syncServices}
                    onChange={(e) => setSyncOptions({ ...syncOptions, syncServices: e.target.checked })}
                    className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                  />
                  <span>Đồng bộ Phí dịch vụ mẫu (Wifi, Rác...) sang tất cả phòng</span>
                </label>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleSaveSettingsAndSync(false)}
                className="sm:flex-1 py-2.5 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl transition-colors text-xs sm:text-sm cursor-pointer"
              >
                Chỉ lưu cài đặt mẫu
              </button>
              <button
                type="button"
                onClick={() => handleSaveSettingsAndSync(true)}
                className="sm:flex-1 py-2.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 shadow-md shadow-blue-600/20 transition-all text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Lưu & Đồng bộ các phòng</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmConfig.isOpen}
        onClose={() => setConfirmConfig({ ...confirmConfig, isOpen: false })}
        onConfirm={confirmConfig.onConfirm}
        title={confirmConfig.title}
        message={confirmConfig.message}
      />
    </>
  );
}
