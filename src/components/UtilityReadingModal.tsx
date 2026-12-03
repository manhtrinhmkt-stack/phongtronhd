import React, { useState, useEffect } from 'react';
import { Room, UtilityReading, AppSettings, Service, Invoice, formatNumber, naturalCompare } from '../types';
import { firebaseService } from '../firebaseService';
import { X, Zap, Droplets, Calculator } from 'lucide-react';
import FormattedNumericInput from './FormattedNumericInput';

interface UtilityReadingModalProps {
  isOpen: boolean;
  rooms: Room[];
  onClose: () => void;
  onSuccess?: () => void;
  onInvoiceCreated?: (invoice: Invoice) => void;
}

export default function UtilityReadingModal({
  isOpen,
  rooms,
  onClose,
  onSuccess,
  onInvoiceCreated
}: UtilityReadingModalProps) {
  const [readings, setReadings] = useState<UtilityReading[]>([]);
  const [, setGlobalServices] = useState<Service[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    electricityRate: 3500,
    waterRate: 20000,
    waterCalculationMethod: 'usage'
  });

  const getInitialFormData = (waterMethod: 'usage' | 'person' = 'usage'): Omit<UtilityReading, 'id'> => ({
    roomId: '',
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    electricityStart: 0,
    electricityEnd: 0,
    waterStart: 0,
    waterEnd: 0,
    occupantCount: 1,
    waterCalculationMethod: waterMethod,
    createdAt: new Date().toISOString()
  });

  const [formData, setFormData] = useState<Omit<UtilityReading, 'id'>>(() => getInitialFormData('usage'));

  // Keep readings, services, and global settings warm so selecting a room never races with async fetches
  useEffect(() => {
    const unsubReadings = firebaseService.subscribeUtilityReadings(setReadings);
    const unsubServices = firebaseService.subscribeServices(setGlobalServices);
    const unsubSettings = firebaseService.subscribeSettings((s) => {
      setSettings(s);
    });
    return () => {
      unsubReadings();
      unsubServices();
      unsubSettings();
    };
  }, []);

  // Reset form cleanly each time the modal opens
  useEffect(() => {
    if (isOpen) {
      setFormData(getInitialFormData(settings.waterCalculationMethod || 'usage'));
    }
  }, [isOpen]);

  const getLatestReadingForRoom = (roomId: string): UtilityReading | undefined => {
    const roomReadings = readings.filter(r => r.roomId === roomId);
    if (roomReadings.length === 0) return undefined;
    return [...roomReadings].sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      if (b.month !== a.month) return b.month - a.month;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    })[0];
  };

  const resolveRoomOccupantCount = (room?: Room, lastReading?: UtilityReading): number => {
    if (!room) return 1;
    const configured = Number(room.occupantCount);
    const fromMembers = room.members && room.members.length > 0 ? room.members.length + 1 : 0;
    if (configured > 0 || fromMembers > 0) {
      return Math.max(configured || 0, fromMembers, 1);
    }
    if (lastReading?.occupantCount && Number(lastReading.occupantCount) > 0) {
      return Number(lastReading.occupantCount);
    }
    return 1;
  };

  if (!isOpen) return null;

  const selectedRoom = rooms.find(r => r.id === formData.roomId);
  const hasPerPersonService = (selectedRoom?.services || []).some(s => s.unit === 'person');

  const handleRoomChange = (roomId: string) => {
    if (!roomId) {
      setFormData(prev => ({
        ...prev,
        roomId: '',
        electricityStart: 0,
        electricityEnd: 0,
        waterStart: 0,
        waterEnd: 0,
        occupantCount: 1,
        waterCalculationMethod: settings.waterCalculationMethod || 'usage',
      }));
      return;
    }

    const lastReading = getLatestReadingForRoom(roomId);
    const room = rooms.find(r => r.id === roomId);
    const occupantCount = resolveRoomOccupantCount(room, lastReading);
    const waterMethod = room?.waterCalculationMethod || settings.waterCalculationMethod || 'usage';

    setFormData(prev => ({
      ...prev,
      roomId,
      electricityStart: lastReading ? lastReading.electricityEnd : 0,
      waterStart: lastReading ? lastReading.waterEnd : 0,
      electricityEnd: lastReading ? lastReading.electricityEnd : 0,
      waterEnd: lastReading ? lastReading.waterEnd : 0,
      occupantCount,
      waterCalculationMethod: waterMethod,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const room = rooms.find(r => r.id === formData.roomId);
    if (!room) return;

    const occupantCount = Math.max(1, Number(formData.occupantCount) || resolveRoomOccupantCount(room));
    const submissionReading: Omit<UtilityReading, 'id'> = {
      ...formData,
      occupantCount,
      createdAt: new Date().toISOString()
    };

    await firebaseService.addUtilityReading(submissionReading);

    // Sync occupantCount back to room if changed so next month stays accurate
    if (room.id && room.occupantCount !== occupantCount) {
      await firebaseService.updateRoom(room.id, { occupantCount });
    }

    const electricityRate = room.electricityRate ?? settings.electricityRate ?? 3500;
    const waterRate = room.waterRate ?? settings.waterRate ?? 20000;
    const waterCalcMethod = formData.waterCalculationMethod || room.waterCalculationMethod || settings.waterCalculationMethod || 'usage';

    const electricityUsage = Math.max(0, formData.electricityEnd - formData.electricityStart);
    const waterUsage = Math.max(0, formData.waterEnd - formData.waterStart);
    const electricityCost = electricityUsage * electricityRate;

    let waterCost = 0;
    if (waterCalcMethod === 'person') {
      waterCost = occupantCount * waterRate;
    } else {
      waterCost = waterUsage * waterRate;
    }

    const activeServices = room.services || [];

    const serviceCosts = activeServices.map(s => {
      let cost = s.price;
      if (s.unit === 'person') cost *= occupantCount;
      return { name: s.name, cost, unit: s.unit, price: s.price, occupantCount };
    });

    const totalServices = serviceCosts.reduce((acc, s) => acc + s.cost, 0);
    const totalAmount = room.price + electricityCost + waterCost + totalServices;

    const waterDetail = waterCalcMethod === 'person'
      ? `${occupantCount} người x ${formatNumber(waterRate)}đ = ${formatNumber(waterCost)}đ`
      : `${waterUsage} khối x ${formatNumber(waterRate)}đ = ${formatNumber(waterCost)}đ (Chỉ số: ${formData.waterStart} -> ${formData.waterEnd})`;

    const serviceDetails = serviceCosts.length > 0
      ? serviceCosts.map(s => {
          if (s.unit === 'room') {
            return `   - ${s.name}: ${formatNumber(s.cost)}đ`;
          }
          return `   - ${s.name}: ${formatNumber(s.price)}đ x ${s.occupantCount} người = ${formatNumber(s.cost)}đ`;
        }).join('\n')
      : '   - Không có';

    const formattedBankNumber = settings.bankAccountNumber?.replace(/(\d{4})(\d{3})(\d+)/, '$1 $2 $3') || settings.bankAccountNumber;

    const bankInfo = settings.bankAccountNumber ? `----------------------------------
THÔNG TIN CHUYỂN KHOẢN:
- Ngân hàng: ${settings.bankName}
- Số TK: ${formattedBankNumber}
- Chủ tài khoản: ${settings.bankAccountName}` : '';

    const tenantInfoText = room.tenantName ? ` (${room.tenantName})` : '';

    const textTemplate = `
HÓA ĐƠN TIỀN PHÒNG ${room.name}${tenantInfoText} - THÁNG ${formData.month}/${formData.year}
----------------------------------
1. Tiền phòng: ${formatNumber(room.price)}đ
2. Tiền điện: ${electricityUsage} kWh x ${formatNumber(electricityRate)}đ = ${formatNumber(electricityCost)}đ
   (Chỉ số: ${formData.electricityStart} -> ${formData.electricityEnd})
3. Tiền nước: ${waterDetail}
4. Dịch vụ khác:
${serviceDetails}
----------------------------------
TỔNG CỘNG: ${formatNumber(totalAmount)}đ
${bankInfo}
    `.trim();

    const newInvoiceId = await firebaseService.addInvoice({
      roomId: formData.roomId,
      tenantName: room.tenantName || '',
      month: formData.month,
      year: formData.year,
      rentCost: room.price,
      electricityCost,
      waterCost,
      waterUsage: waterCalcMethod === 'usage' ? waterUsage : occupantCount,
      electricityUsage,
      waterCalculationMethod: waterCalcMethod,
      serviceCosts,
      totalAmount,
      status: 'Unpaid',
      textTemplate
    });

    const createdInvoice: Invoice = {
      id: newInvoiceId,
      roomId: formData.roomId,
      tenantName: room.tenantName || '',
      month: formData.month,
      year: formData.year,
      rentCost: room.price,
      electricityCost,
      waterCost,
      waterUsage: waterCalcMethod === 'usage' ? waterUsage : occupantCount,
      electricityUsage,
      waterCalculationMethod: waterCalcMethod,
      serviceCosts,
      totalAmount,
      status: 'Unpaid',
      textTemplate
    };

    onClose();
    if (onInvoiceCreated) {
      onInvoiceCreated(createdInvoice);
    } else if (onSuccess) {
      onSuccess();
    }
  };

  const rentedRooms = rooms
    .filter(r => r.status === 'Rented')
    .sort((a, b) => naturalCompare(a.name, b.name));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4">
      <div onClick={onClose} className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs" />
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col border border-indigo-100">
        <div className="px-5 py-4 border-b border-indigo-100/80 flex justify-between items-center bg-gradient-to-r from-blue-50/80 to-indigo-50/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Chốt số & Xuất hóa đơn</h3>
              <p className="text-xs text-slate-500">Nhập chỉ số điện nước để tạo biên lai tháng</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-white/80 rounded-xl text-slate-500 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tháng</label>
              <input
                type="number"
                min={1}
                max={12}
                value={formData.month}
                onChange={(e) => setFormData({ ...formData, month: Number(e.target.value) })}
                className="w-full px-3.5 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Năm</label>
              <input
                type="number"
                value={formData.year}
                onChange={(e) => setFormData({ ...formData, year: Number(e.target.value) })}
                className="w-full px-3.5 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Chọn phòng</label>
            <select
              required
              value={formData.roomId}
              onChange={(e) => handleRoomChange(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold text-slate-900 text-sm"
            >
              <option value="">-- Chọn phòng --</option>
              {rentedRooms.map(room => {
                const roomOcc = resolveRoomOccupantCount(room, room.id ? getLatestReadingForRoom(room.id) : undefined);
                return (
                  <option key={room.id} value={room.id}>
                    Phòng {room.name}{room.tenantName ? ` (${room.tenantName})` : ''} · {roomOcc} người
                  </option>
                );
              })}
            </select>
          </div>

          {/* Electricity readings */}
          <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200/70 space-y-3">
            <h4 className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-600" />
              Chỉ số điện (kWh)
            </h4>
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-amber-900/70 mb-1">Số điện cũ</label>
                <FormattedNumericInput
                  value={formData.electricityStart}
                  onChange={(val) => setFormData(prev => ({ ...prev, electricityStart: val }))}
                  className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-semibold tabular-nums text-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-amber-900/70 mb-1">Số điện mới</label>
                <FormattedNumericInput
                  value={formData.electricityEnd}
                  onChange={(val) => setFormData(prev => ({ ...prev, electricityEnd: val }))}
                  className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-semibold tabular-nums text-slate-900 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Water readings */}
          <div className="bg-sky-50/70 p-4 rounded-xl border border-sky-200/70 space-y-3">
            <h4 className="text-xs font-bold text-sky-800 flex items-center gap-1.5">
              <Droplets className="w-4 h-4 text-sky-600" />
              Chỉ số nước
            </h4>
            {formData.waterCalculationMethod === 'person' ? (
              <div>
                <label className="block text-xs font-medium text-sky-900/70 mb-1">Số người ở trong phòng</label>
                <input
                  type="number"
                  min={1}
                  value={formData.occupantCount ?? 1}
                  onChange={(e) => setFormData(prev => ({ ...prev, occupantCount: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-full px-3.5 py-2 bg-white border border-sky-200 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 font-semibold tabular-nums text-slate-900 text-sm"
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-sky-900/70 mb-1">Số nước cũ (m³)</label>
                    <FormattedNumericInput
                      value={formData.waterStart}
                      onChange={(val) => setFormData(prev => ({ ...prev, waterStart: val }))}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 font-semibold tabular-nums text-slate-900 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-sky-900/70 mb-1">Số nước mới (m³)</label>
                    <FormattedNumericInput
                      value={formData.waterEnd}
                      onChange={(val) => setFormData(prev => ({ ...prev, waterEnd: val }))}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 font-semibold tabular-nums text-slate-900 text-sm"
                    />
                  </div>
                </div>
                {hasPerPersonService && (
                  <div>
                    <label className="block text-xs font-medium text-sky-900/70 mb-1">
                      Số người ở trong phòng (áp dụng cho dịch vụ tính theo người)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={formData.occupantCount ?? 1}
                      onChange={(e) => setFormData(prev => ({ ...prev, occupantCount: Math.max(1, Number(e.target.value) || 1) }))}
                      className="w-full px-3.5 py-2 bg-white border border-sky-200 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 font-semibold tabular-nums text-slate-900 text-sm"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 transition-colors text-sm cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 shadow-md shadow-blue-600/20 transition-all text-sm cursor-pointer"
            >
              Lưu & Xuất hóa đơn
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
