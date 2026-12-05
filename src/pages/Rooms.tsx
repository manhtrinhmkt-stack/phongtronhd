import React, { useState, useEffect } from 'react';
import { firebaseService } from '../firebaseService';
import { Room, AppSettings, Service, RoomServiceConfig, formatNumber, naturalCompare, parseRoomName } from '../types';
import {
  Plus,
  Edit2,
  Trash2,
  Search,
  Filter,
  Home,
  X,
  User,
  Phone,
  Zap,
  Droplets,
  Wifi,
  PlusCircle,
  RefreshCw,
  CheckCircle2,
  CheckSquare,
  Square,
  Settings,
  FileSpreadsheet
} from 'lucide-react';
import FormattedNumericInput from '../components/FormattedNumericInput';
import ConfirmModal from '../components/ConfirmModal';
import GlobalSettingsModal from '../components/GlobalSettingsModal';
import { exportRoomsCatalogReport } from '../utils/exportExcel';

export default function Rooms() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [globalSettings, setGlobalSettings] = useState<AppSettings>({
    electricityRate: 3500,
    waterRate: 20000,
    waterCalculationMethod: 'usage'
  });
  const [globalServices, setGlobalServices] = useState<Service[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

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

  const [newServiceName, setNewServiceName] = useState('');
  const [newServicePrice, setNewServicePrice] = useState(0);
  const [newServiceUnit, setNewServiceUnit] = useState<'room' | 'person'>('room');

  const [formData, setFormData] = useState<Omit<Room, 'id'>>({
    name: '',
    status: 'Empty',
    price: 0,
    tenantName: '',
    tenantPhone: '',
    electricityRate: 3500,
    waterRate: 20000,
    waterCalculationMethod: 'usage',
    occupantCount: 1,
    services: [],
    note: ''
  });

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let roomsLoaded = false;
    const unsubRooms = firebaseService.subscribeRooms((r) => {
      setRooms(r);
      if (!roomsLoaded) {
        roomsLoaded = true;
        setLoading(false);
      }
    });
    const unsubSettings = firebaseService.subscribeSettings(setGlobalSettings);
    const unsubServices = firebaseService.subscribeServices(setGlobalServices);
    return () => {
      unsubRooms();
      unsubSettings();
      unsubServices();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingRoom?.id) {
      await firebaseService.updateRoom(editingRoom.id, formData);
    } else {
      await firebaseService.addRoom(formData);
    }
    closeModal();
  };

  const openModal = (room?: Room) => {
    if (room) {
      setEditingRoom(room);
      setFormData({
        name: room.name || '',
        status: room.status || 'Empty',
        price: room.price || 0,
        tenantName: room.tenantName || '',
        tenantPhone: room.tenantPhone || '',
        electricityRate: room.electricityRate ?? globalSettings.electricityRate ?? 3500,
        waterRate: room.waterRate ?? globalSettings.waterRate ?? 20000,
        waterCalculationMethod: room.waterCalculationMethod || globalSettings.waterCalculationMethod || 'usage',
        occupantCount: room.occupantCount ?? 1,
        services: room.services || [],
        note: room.note || ''
      });
    } else {
      setEditingRoom(null);
      setFormData({
        name: '',
        status: 'Empty',
        price: 0,
        tenantName: '',
        tenantPhone: '',
        electricityRate: globalSettings.electricityRate ?? 3500,
        waterRate: globalSettings.waterRate ?? 20000,
        waterCalculationMethod: globalSettings.waterCalculationMethod || 'usage',
        occupantCount: 1,
        services: [],
        note: ''
      });
    }
    setNewServiceName('');
    setNewServicePrice(0);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingRoom(null);
  };

  const handleSyncRoomWithGlobalDefaults = () => {
    const updatedServices = (formData.services || []).map(s => {
      const sameNameTemplates = globalServices.filter(gs => gs.name === s.name);
      const matchedTemplate =
        (s.id ? globalServices.find(gs => gs.id === s.id) : undefined) ||
        globalServices.find(gs => gs.name === s.name && gs.price === s.price && gs.unit === s.unit) ||
        (sameNameTemplates.length === 1 ? sameNameTemplates[0] : undefined);

      if (matchedTemplate) {
        return {
          ...(matchedTemplate.id ? { id: matchedTemplate.id } : {}),
          name: matchedTemplate.name,
          price: matchedTemplate.price,
          unit: matchedTemplate.unit
        };
      }
      return s;
    });

    setFormData({
      ...formData,
      electricityRate: globalSettings.electricityRate ?? 3500,
      waterRate: globalSettings.waterRate ?? 20000,
      waterCalculationMethod: globalSettings.waterCalculationMethod || 'usage',
      services: updatedServices
    });
    setSyncNotice('Đã nạp biểu giá điện nước mẫu!');
    setTimeout(() => setSyncNotice(null), 3000);
  };

  const handleSyncAllRoomsGlobal = async () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Đồng bộ biểu giá điện & nước',
      message: `Đồng bộ đơn giá điện (${formatNumber(globalSettings.electricityRate)}đ/kWh) và nước (${formatNumber(globalSettings.waterRate)}đ) sang TẤT CẢ các phòng? (Không làm thay đổi các dịch vụ phòng đã cài riêng)`,
      onConfirm: async () => {
        await firebaseService.syncGlobalToAllRooms(globalSettings, globalServices, {
          syncElectricity: true,
          syncWater: true,
          syncServices: false
        });
        setSyncNotice('Đã đồng bộ biểu giá điện nước mẫu sang tất cả các phòng!');
        setTimeout(() => setSyncNotice(null), 4000);
      }
    });
  };

  // Match a room service to a specific global template safely even when multiple templates share the same name (e.g., Rác 20k vs Rác 30k)
  const matchesTemplateService = (roomService: RoomServiceConfig, templateService: Service): boolean => {
    if (roomService.id && templateService.id) {
      return roomService.id === templateService.id;
    }
    if (roomService.name !== templateService.name) return false;
    const sameNameCount = globalServices.filter(gs => gs.name === templateService.name).length;
    if (sameNameCount === 1) {
      return true;
    }
    return roomService.price === templateService.price && roomService.unit === templateService.unit;
  };

  const findRoomServiceForTemplate = (templateService: Service): RoomServiceConfig | undefined => {
    return (formData.services || []).find(s => matchesTemplateService(s, templateService));
  };

  const isServiceChecked = (templateService: Service): boolean => {
    return !!findRoomServiceForTemplate(templateService);
  };

  const handleToggleTemplateService = (templateService: Service) => {
    const isChecked = isServiceChecked(templateService);
    let updatedServices = [...(formData.services || [])];

    if (isChecked) {
      updatedServices = updatedServices.filter(s => !matchesTemplateService(s, templateService));
    } else {
      updatedServices.push({
        ...(templateService.id ? { id: templateService.id } : {}),
        name: templateService.name,
        price: templateService.price,
        unit: templateService.unit
      });
    }

    setFormData({ ...formData, services: updatedServices });
  };

  const handleServicePriceChange = (templateService: Service, newPrice: number) => {
    const updatedServices = (formData.services || []).map(s => {
      if (matchesTemplateService(s, templateService)) {
        return {
          ...s,
          ...(templateService.id ? { id: templateService.id } : {}),
          price: newPrice
        };
      }
      return s;
    });
    setFormData({ ...formData, services: updatedServices });
  };

  const handleSelectAllTemplateServices = () => {
    const existingCustomServices = (formData.services || []).filter(s =>
      !globalServices.some(gs => matchesTemplateService(s, gs))
    );
    const allTemplateServices = globalServices.map(gs => ({
      ...(gs.id ? { id: gs.id } : {}),
      name: gs.name,
      price: gs.price,
      unit: gs.unit
    }));
    setFormData({
      ...formData,
      services: [...allTemplateServices, ...existingCustomServices]
    });
  };

  const handleDeselectAllTemplateServices = () => {
    const existingCustomServices = (formData.services || []).filter(s =>
      !globalServices.some(gs => matchesTemplateService(s, gs))
    );
    setFormData({
      ...formData,
      services: existingCustomServices
    });
  };

  const handleAddCustomServiceToRoom = () => {
    if (!newServiceName.trim()) return;
    const updatedServices = [...(formData.services || [])];
    updatedServices.push({
      name: newServiceName.trim(),
      price: newServicePrice,
      unit: newServiceUnit
    });
    setFormData({ ...formData, services: updatedServices });
    setNewServiceName('');
    setNewServicePrice(0);
  };

  const handleRemoveServiceFromRoom = (index: number) => {
    if (index < 0) return;
    const updatedServices = [...(formData.services || [])];
    updatedServices.splice(index, 1);
    setFormData({ ...formData, services: updatedServices });
  };

  const customRoomServices = (formData.services || []).filter(s =>
    !globalServices.some(gs => matchesTemplateService(s, gs))
  );

  const filteredRooms = rooms
    .filter(room => {
      const matchesSearch = room.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (room.tenantName && room.tenantName.toLowerCase().includes(searchTerm.toLowerCase())) ||
                            (room.tenantPhone && room.tenantPhone.includes(searchTerm)) ||
                            (room.note && room.note.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesStatus = statusFilter === 'all' || room.status === statusFilter;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => naturalCompare(a.name, b.name));

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-600 mb-1">
            Quản lý tài sản
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Danh mục phòng
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Cài đặt giá thuê, đơn giá điện nước, dịch vụ đi kèm và đồng bộ biểu giá chung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="flex-1 sm:flex-none bg-white hover:bg-indigo-50/70 text-slate-700 border border-indigo-100 shadow-2xs px-3.5 py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            title="Cài đặt Biểu giá điện nước, Dịch vụ mẫu & Ngân hàng"
          >
            <Settings className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Biểu giá & Dịch vụ</span>
          </button>

          <button
            onClick={handleSyncAllRoomsGlobal}
            className="flex-1 sm:flex-none bg-white hover:bg-blue-50/70 text-slate-700 border border-indigo-100 shadow-2xs px-3.5 py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            title="Đồng bộ biểu giá điện nước sang tất cả phòng"
          >
            <RefreshCw className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Đồng bộ giá</span>
          </button>

          <button
            onClick={() => exportRoomsCatalogReport(rooms, globalSettings)}
            className="flex-1 sm:flex-none bg-white hover:bg-emerald-50/70 text-emerald-700 border border-emerald-200/80 shadow-2xs px-3.5 py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            title="Xuất danh mục phòng ra file Excel"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>Xuất Excel</span>
          </button>

          <button
            onClick={() => openModal()}
            className="flex-1 sm:flex-none bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-4 py-2.5 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 shadow-md shadow-blue-600/20 transition-all text-xs sm:text-sm cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Thêm phòng mới</span>
          </button>
        </div>
      </div>

      {/* Toast Notice */}
      {syncNotice && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs sm:text-sm font-medium flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{syncNotice}</span>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white/80 backdrop-blur-xs border border-indigo-100/80 rounded-2xl p-3 shadow-[0_2px_10px_rgba(30,58,138,0.03)]">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo tên phòng, người thuê, SĐT..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50/70 focus:bg-white border border-slate-200/80 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900 placeholder:text-slate-400 transition-colors"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <span className="text-xs font-medium tabular-nums text-slate-500 pl-1">
            {filteredRooms.length} / {rooms.length} phòng
          </span>
          <div className="flex items-center gap-2 bg-slate-50/70 border border-slate-200/80 rounded-xl px-3 py-2">
            <Filter className="w-4 h-4 text-blue-600 shrink-0" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent text-xs sm:text-sm font-semibold text-slate-700 outline-none cursor-pointer"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="Empty">Phòng trống</option>
              <option value="Rented">Đã thuê</option>
              <option value="Repairing">Đang sửa</option>
            </select>
          </div>
        </div>
      </div>

      {/* Modern Luminous Room Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {loading ? (
          [1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="bg-white rounded-2xl border border-indigo-100 p-5 h-52 space-y-4">
              <div className="flex justify-between items-center">
                <div className="w-24 h-6 bg-slate-200 rounded-lg" />
                <div className="w-16 h-4 bg-slate-200 rounded-lg" />
              </div>
              <div className="w-36 h-7 bg-slate-100 rounded-lg" />
              <div className="w-full h-16 bg-slate-100 rounded-xl" />
            </div>
          ))
        ) : filteredRooms.length > 0 ? (
          filteredRooms.map((room) => {
            const headerTint = room.status === 'Rented'
              ? 'bg-gradient-to-r from-emerald-50/90 to-teal-50/50 border-emerald-100/80'
              : room.status === 'Empty'
                ? 'bg-gradient-to-r from-sky-50/90 to-indigo-50/50 border-sky-100/80'
                : 'bg-gradient-to-r from-amber-50/90 to-orange-50/50 border-amber-100/80';

            const statusColor = room.status === 'Rented'
              ? 'text-emerald-700'
              : room.status === 'Empty'
                ? 'text-sky-700'
                : 'text-amber-700';

            const iconBg = room.status === 'Rented'
              ? 'bg-emerald-600 text-white'
              : room.status === 'Empty'
                ? 'bg-blue-600 text-white'
                : 'bg-amber-500 text-white';

            const statusText = room.status === 'Rented'
              ? 'Đã thuê'
              : room.status === 'Empty'
                ? 'Phòng trống'
                : 'Đang sửa chữa';

            const activeRoomServices = room.services || [];
            const waterUnit = (room.waterCalculationMethod || globalSettings.waterCalculationMethod) === 'person' ? 'người' : 'm³';
            const { roomNumber, extraLabel } = parseRoomName(room.name);
            const displayHeading = extraLabel || room.tenantName || statusText;
            const showSubtitleStatus = Boolean(extraLabel || room.tenantName);

            return (
              <div
                key={room.id}
                className="bg-white rounded-2xl border border-indigo-100/80 shadow-[0_2px_14px_rgba(30,58,138,0.04)] hover:shadow-[0_10px_28px_rgba(37,99,235,0.1)] hover:border-blue-200 transition-all flex flex-col justify-between overflow-hidden"
              >
                <div>
                  {/* Soft Tinted Header Band */}
                  <div className={`px-5 py-4 border-b flex items-start justify-between gap-3 ${headerTint}`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`min-w-10 h-10 px-2 rounded-xl flex items-center justify-center shrink-0 shadow-xs font-display font-extrabold text-base tabular-nums ${iconBg}`}
                        title={`Phòng ${room.name}`}
                      >
                        {roomNumber}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 truncate">
                          {displayHeading}
                        </h3>
                        <p className={`text-xs font-semibold mt-0.5 truncate ${statusColor}`}>
                          {showSubtitleStatus
                            ? `${statusText}${room.status === 'Rented' && room.occupantCount ? ` · ${room.occupantCount} người` : ''}`
                            : room.status === 'Rented' && room.occupantCount
                              ? `${room.occupantCount} người ở`
                              : room.status === 'Empty'
                                ? 'Sẵn sàng cho thuê'
                                : 'Đang bảo trì'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="tabular-nums text-base sm:text-lg font-extrabold text-slate-900">
                        {formatNumber(room.price)}đ
                      </p>
                      <p className="text-[11px] text-slate-500">/ tháng</p>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="px-5 py-4 space-y-3 text-xs sm:text-sm">
                    {room.status === 'Rented' && (room.tenantPhone || (room.tenantName && room.tenantName !== displayHeading)) && (
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2 text-slate-900 font-semibold min-w-0">
                          <User className="w-4 h-4 text-blue-600 shrink-0" />
                          <span className="truncate">{room.tenantName || displayHeading}</span>
                        </div>
                        {room.tenantPhone && (
                          <span className="inline-flex items-center gap-1 text-xs tabular-nums font-medium text-blue-700 shrink-0">
                            <Phone className="w-3 h-3" />
                            {room.tenantPhone}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Utility Rates */}
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="text-slate-500 inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                          <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          Điện
                        </span>
                        <span className="font-bold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatNumber(room.electricityRate ?? globalSettings.electricityRate ?? 3500)}đ
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="text-slate-500 inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                          <Droplets className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          Nước/{waterUnit}
                        </span>
                        <span className="font-bold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatNumber(room.waterRate ?? globalSettings.waterRate ?? 20000)}đ
                        </span>
                      </div>
                    </div>

                    {/* Services Line */}
                    {activeRoomServices.length > 0 && (
                      <div className="pt-2.5 border-t border-slate-100">
                        <span className="text-xs font-semibold text-slate-400 block mb-1">
                          Dịch vụ ({activeRoomServices.length})
                        </span>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {[...activeRoomServices]
                            .sort((a, b) => a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' }))
                            .map((srv, idx) => (
                              <span key={idx}>
                                {idx > 0 && <span className="mx-1.5 text-slate-300">·</span>}
                                <span className="font-semibold text-slate-800">{srv.name}</span>{' '}
                                <span className="tabular-nums text-slate-500">{formatNumber(srv.price)}đ</span>
                              </span>
                            ))}
                        </p>
                      </div>
                    )}

                    {/* Note */}
                    {room.note && (
                      <p className="pt-2.5 border-t border-slate-100 text-xs text-slate-500 line-clamp-2">
                        {room.note}
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="px-5 py-3 bg-slate-50/60 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    onClick={() => openModal(room)}
                    className="px-3 py-1.5 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-xl text-blue-700 font-semibold inline-flex items-center gap-1.5 text-xs transition-colors cursor-pointer"
                    title="Cài đặt thông tin & Phí dịch vụ"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Cài đặt</span>
                  </button>
                  <button
                    onClick={() => {
                      setConfirmConfig({
                        isOpen: true,
                        title: 'Xác nhận xóa',
                        message: `Xóa Phòng ${room.name}? Hành động này không thể hoàn tác.`,
                        onConfirm: async () => {
                          await firebaseService.deleteRoom(room.id!);
                        }
                      });
                    }}
                    className="px-3 py-1.5 hover:bg-rose-50 rounded-xl text-rose-600 font-semibold inline-flex items-center gap-1.5 text-xs transition-colors cursor-pointer"
                    title="Xóa phòng"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa</span>
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="col-span-full bg-white rounded-2xl border border-indigo-100 p-12 text-center text-slate-500 text-sm">
            Không tìm thấy phòng nào phù hợp với tiêu chí tìm kiếm.
          </div>
        )}
      </div>

      {/* Modal Settings Room */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4">
          <div onClick={closeModal} className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs" />
          <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden border border-indigo-100 max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-indigo-100/80 flex justify-between items-center shrink-0 bg-gradient-to-r from-blue-50/80 to-indigo-50/50">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {editingRoom ? `Cài đặt Phòng ${editingRoom.name}` : 'Thêm phòng mới'}
                </h3>
                <p className="text-xs text-slate-500">Thiết lập giá thuê, điện nước và danh sách dịch vụ phòng</p>
              </div>
              <button onClick={closeModal} className="p-1.5 hover:bg-white/80 rounded-xl text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-6 overflow-y-auto">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSyncRoomWithGlobalDefaults}
                  className="px-3.5 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Nạp theo Biểu giá & Dịch vụ mẫu chung</span>
                </button>
              </div>

              {/* SECTION 1 */}
              <div className="space-y-3.5">
                <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                  <Home className="w-4 h-4 text-blue-600" />
                  1. Thông tin cơ bản
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Tên/Số phòng</label>
                    <input
                      required
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold text-slate-900 text-sm"
                      placeholder="VD: 101, A1..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Trạng thái phòng</label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                      className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium text-slate-900 text-sm"
                    >
                      <option value="Empty">Trống</option>
                      <option value="Rented">Đã thuê</option>
                      <option value="Repairing">Đang sửa chữa</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Giá thuê phòng (đ/tháng)</label>
                    <FormattedNumericInput
                      required
                      value={formData.price}
                      onChange={(val) => setFormData({ ...formData, price: val })}
                      className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-sm"
                    />
                  </div>
                  {formData.status === 'Rented' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Số người ở</label>
                      <input
                        type="number"
                        min={1}
                        value={formData.occupantCount}
                        onChange={(e) => setFormData({ ...formData, occupantCount: Number(e.target.value) })}
                        className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-sm"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION 2 */}
              {formData.status === 'Rented' && (
                <div className="space-y-3.5">
                  <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                    <User className="w-4 h-4 text-emerald-600" />
                    2. Thông tin người thuê
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Họ tên người thuê</label>
                      <input
                        type="text"
                        value={formData.tenantName || ''}
                        onChange={(e) => setFormData({ ...formData, tenantName: e.target.value })}
                        placeholder="VD: Nguyễn Văn A"
                        className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium text-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Số điện thoại</label>
                      <input
                        type="text"
                        value={formData.tenantPhone || ''}
                        onChange={(e) => setFormData({ ...formData, tenantPhone: e.target.value })}
                        placeholder="VD: 0987654321"
                        className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 tabular-nums text-slate-900 text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 3 */}
              <div className="space-y-3.5">
                <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                  <Zap className="w-4 h-4 text-amber-500" />
                  3. Đơn giá Điện & Nước cho phòng này
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Đơn giá điện (đ/kWh)</label>
                    <FormattedNumericInput
                      value={formData.electricityRate ?? globalSettings.electricityRate ?? 3500}
                      onChange={(val) => setFormData({ ...formData, electricityRate: val })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Hình thức tính nước</label>
                    <select
                      value={formData.waterCalculationMethod || 'usage'}
                      onChange={(e) => setFormData({ ...formData, waterCalculationMethod: e.target.value as any })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium text-slate-900 text-sm"
                    >
                      <option value="usage">Tính theo khối (m³)</option>
                      <option value="person">Tính theo đầu người</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Đơn giá nước ({formData.waterCalculationMethod === 'person' ? 'đ/người' : 'đ/m³'})
                    </label>
                    <FormattedNumericInput
                      value={formData.waterRate ?? globalSettings.waterRate ?? 20000}
                      onChange={(val) => setFormData({ ...formData, waterRate: val })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 4 */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Wifi className="w-4 h-4 text-indigo-600" />
                    4. Phí dịch vụ áp dụng cho phòng này
                  </h4>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={handleSelectAllTemplateServices}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={handleDeselectAllTemplateServices}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {globalServices.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {globalServices.map((gs) => {
                        const currentServiceObj = findRoomServiceForTemplate(gs);
                        const checked = !!currentServiceObj;
                        const displayPrice = currentServiceObj ? currentServiceObj.price : gs.price;

                        return (
                          <div
                            key={gs.id || `${gs.name}-${gs.price}-${gs.unit}`}
                            onClick={() => handleToggleTemplateService(gs)}
                            className={`p-2.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 select-none ${
                              checked
                                ? 'bg-blue-50/80 border-blue-300 text-slate-900'
                                : 'bg-white border-slate-200 text-slate-500 hover:border-blue-200'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-blue-600 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <span className={`text-xs font-semibold block truncate ${checked ? 'text-slate-900' : 'text-slate-600'}`}>
                                  {gs.name}
                                </span>
                                <span className="text-[11px] tabular-nums text-slate-500">
                                  {formatNumber(displayPrice)}đ/{gs.unit === 'person' ? 'người' : 'phòng'}
                                </span>
                              </div>
                            </div>

                            {checked && (
                              <div onClick={(e) => e.stopPropagation()} className="w-24">
                                <FormattedNumericInput
                                  value={displayPrice}
                                  onChange={(val) => handleServicePriceChange(gs, val)}
                                  className="w-full px-2 py-1 text-xs font-semibold tabular-nums bg-white border border-blue-300 rounded-lg text-right outline-none focus:ring-1 focus:ring-blue-600"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      Chưa có dịch vụ mẫu nào. Hãy bấm "Biểu giá & Dịch vụ" ở thanh công cụ để tạo.
                    </p>
                  )}
                </div>

                {customRoomServices.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <span className="text-xs font-medium text-slate-500 block">Dịch vụ tùy chỉnh riêng:</span>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {customRoomServices.map((srv, idx) => {
                        const actualIdx = (formData.services || []).indexOf(srv);
                        return (
                          <div key={idx} className="flex items-center justify-between px-3 py-2 bg-white">
                            <div>
                              <span className="font-semibold text-slate-900 text-xs block">{srv.name}</span>
                              <span className="text-[11px] tabular-nums text-slate-500">
                                {formatNumber(srv.price)}đ / {srv.unit === 'person' ? 'người' : 'phòng'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveServiceFromRoom(actualIdx)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Xóa dịch vụ này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2 space-y-2">
                  <span className="text-xs font-medium text-slate-600 block">Thêm dịch vụ khác cho riêng phòng này:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      placeholder="Tên dịch vụ (VD: Thang máy, Gửi xe)"
                      value={newServiceName}
                      onChange={(e) => setNewServiceName(e.target.value)}
                      className="sm:col-span-5 px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-slate-900"
                    />
                    <FormattedNumericInput
                      placeholder="Giá tiền (đ)"
                      value={newServicePrice}
                      onChange={(val) => setNewServicePrice(val)}
                      className="sm:col-span-3 px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900"
                    />
                    <select
                      value={newServiceUnit}
                      onChange={(e) => setNewServiceUnit(e.target.value as any)}
                      className="sm:col-span-2 px-2 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-slate-900 cursor-pointer"
                    >
                      <option value="room">/ phòng</option>
                      <option value="person">/ người</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCustomServiceToRoom}
                      className="sm:col-span-2 px-3 py-2 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition-colors flex items-center justify-center gap-1 shrink-0 text-xs cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>Thêm</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Note */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ghi chú</label>
                <textarea
                  value={formData.note}
                  onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 h-20 resize-none text-slate-900 text-sm"
                  placeholder="Ghi chú về phòng..."
                />
              </div>

              {/* Footer */}
              <div className="pt-4 border-t border-slate-100 flex justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 transition-colors text-sm cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 shadow-md shadow-blue-600/20 transition-all text-sm cursor-pointer"
                >
                  {editingRoom ? 'Lưu thay đổi' : 'Tạo phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <GlobalSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSaved={(msg) => {
          setSyncNotice(msg);
          setTimeout(() => setSyncNotice(null), 4000);
        }}
      />

      <ConfirmModal
        isOpen={confirmConfig.isOpen}
        onClose={() => setConfirmConfig({ ...confirmConfig, isOpen: false })}
        onConfirm={confirmConfig.onConfirm}
        title={confirmConfig.title}
        message={confirmConfig.message}
      />
    </div>
  );
}
