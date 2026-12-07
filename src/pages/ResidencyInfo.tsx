import React, { useState, useEffect, useMemo } from 'react';
import { firebaseService } from '../firebaseService';
import {
  Room,
  ResidencyMember,
  StayRecord,
  TempResidenceStatus,
  formatNumber,
  naturalCompare,
  parseRoomName
} from '../types';
import {
  Search,
  Filter,
  Home,
  User,
  Users,
  Phone,
  Calendar,
  ShieldCheck,
  ShieldAlert,
  Clock,
  AlertTriangle,
  Edit2,
  X,
  Plus,
  Trash2,
  LogOut,
  FileSpreadsheet,
  CheckCircle2,
  PhoneCall
} from 'lucide-react';
import FormattedNumericInput from '../components/FormattedNumericInput';
import ConfirmModal from '../components/ConfirmModal';
import {
  exportResidencyRoomsReport,
  exportResidentsListReport,
  exportStayHistoryReport,
  getTempResidenceLabel
} from '../utils/exportExcel';

const formatDateVN = (dateStr?: string) => {
  if (!dateStr) return '---';
  const parts = dateStr.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return dateStr;
};

const sanitizeCCCD = (value: string) => value.replace(/\D/g, '').slice(0, 12);
const isValidCCCD = (value?: string) => !value || /^\d{12}$/.test(value.trim());

const getContractDaysLeft = (endDateStr?: string): number | null => {
  if (!endDateStr) return null;
  const end = new Date(endDateStr + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

const getTempStatusTextColor = (status?: TempResidenceStatus) => {
  switch (status) {
    case 'Registered':
      return 'text-emerald-700';
    case 'Pending':
      return 'text-amber-700';
    case 'Expired':
      return 'text-orange-700';
    case 'NotRegistered':
    default:
      return 'text-rose-600';
  }
};

export default function ResidencyInfo() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [stayHistory, setStayHistory] = useState<StayRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'current' | 'history'>('current');
  const [searchTerm, setSearchTerm] = useState('');
  const [roomFilter, setRoomFilter] = useState<'rented' | 'all' | 'empty'>('all');
  const [tempFilter, setTempFilter] = useState<string>('all');
  const [notice, setNotice] = useState<string | null>(null);

  // Edit Room Residency Modal
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [formData, setFormData] = useState<Partial<Room>>({});
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [isAddingMember, setIsAddingMember] = useState<boolean>(false);
  const [residencyFormError, setResidencyFormError] = useState<string | null>(null);
  const [memberFormError, setMemberFormError] = useState<string | null>(null);
  const [manualHistoryError, setManualHistoryError] = useState<string | null>(null);
  const [newMember, setNewMember] = useState<Omit<ResidencyMember, 'id'>>({
    name: '',
    phone: '',
    idNumber: '',
    idIssueDate: '',
    idIssuePlace: '',
    birthDate: '',
    gender: 'Nam',
    hometown: '',
    relation: 'Ở cùng',
    vehiclePlate: '',
    tempResidenceStatus: 'NotRegistered',
    tempResidenceDate: '',
    checkInDate: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    residencyNote: ''
  });

  // Check-out & Archive Modal
  const [checkoutRoom, setCheckoutRoom] = useState<Room | null>(null);
  const [checkoutDate, setCheckoutDate] = useState('');
  const [checkoutNote, setCheckoutNote] = useState('');

  // Add manual stay history modal
  const [isAddHistoryOpen, setIsAddHistoryOpen] = useState(false);
  const [manualRecord, setManualRecord] = useState<Omit<StayRecord, 'id' | 'createdAt'>>({
    roomId: '',
    roomName: '',
    tenantName: '',
    tenantPhone: '',
    tenantIdNumber: '',
    tenantHometown: '',
    checkInDate: '',
    checkOutDate: new Date().toISOString().split('T')[0],
    contractDate: '',
    contractEndDate: '',
    deposit: 0,
    occupantCount: 1,
    tempResidenceStatus: 'Registered',
    vehiclePlate: '',
    note: ''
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
    let roomsDone = false;
    let historyDone = false;
    const finish = () => {
      if (roomsDone && historyDone) setLoading(false);
    };

    const unsubRooms = firebaseService.subscribeRooms((r) => {
      setRooms(r);
      roomsDone = true;
      finish();
    });

    const unsubHistory = firebaseService.subscribeStayHistory((h) => {
      setStayHistory(h);
      historyDone = true;
      finish();
    });

    return () => {
      unsubRooms();
      unsubHistory();
    };
  }, []);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const stats = useMemo(() => {
    const rentedRooms = rooms.filter((r) => r.status === 'Rented');
    const totalResidents = rentedRooms.reduce((sum, r) => {
      const membersCount = (r.members?.length || 0) + 1;
      return sum + Math.max(r.occupantCount || 1, membersCount);
    }, 0);
    const registeredCount = rentedRooms.filter((r) => r.tempResidenceStatus === 'Registered').length;
    const unregisteredCount = rentedRooms.length - registeredCount;
    const expiringContractsCount = rentedRooms.filter((r) => {
      const days = getContractDaysLeft(r.contractEndDate);
      return days !== null && days <= 30;
    }).length;

    return {
      rentedCount: rentedRooms.length,
      totalRooms: rooms.length,
      totalResidents,
      registeredCount,
      unregisteredCount,
      expiringContractsCount
    };
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    return rooms
      .filter((room) => {
        if (roomFilter === 'rented' && room.status !== 'Rented') return false;
        if (roomFilter === 'empty' && room.status !== 'Empty') return false;

        if (tempFilter !== 'all') {
          if (tempFilter === 'expiring') {
            const days = getContractDaysLeft(room.contractEndDate);
            if (room.status !== 'Rented' || days === null || days > 30) return false;
          } else {
            const st = room.tempResidenceStatus || 'NotRegistered';
            if (room.status !== 'Rented' || st !== tempFilter) return false;
          }
        }

        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        const inRoom = room.name.toLowerCase().includes(q);
        const inTenant = (room.tenantName || '').toLowerCase().includes(q);
        const inPhone = (room.tenantPhone || '').toLowerCase().includes(q);
        const inCCCD = (room.tenantIdNumber || '').toLowerCase().includes(q);
        const inPlate = (room.vehiclePlate || '').toLowerCase().includes(q);
        const inHometown = (room.tenantHometown || '').toLowerCase().includes(q);
        const inMembers = (room.members || []).some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.idNumber || '').toLowerCase().includes(q) ||
            (m.phone || '').toLowerCase().includes(q) ||
            (m.vehiclePlate || '').toLowerCase().includes(q)
        );
        return inRoom || inTenant || inPhone || inCCCD || inPlate || inHometown || inMembers;
      })
      .sort((a, b) => naturalCompare(a.name, b.name));
  }, [rooms, roomFilter, tempFilter, searchTerm]);

  const filteredHistory = useMemo(() => {
    if (!searchTerm.trim()) return stayHistory;
    const q = searchTerm.toLowerCase();
    return stayHistory.filter(
      (rec) =>
        (rec.roomName || '').toLowerCase().includes(q) ||
        (rec.tenantName || '').toLowerCase().includes(q) ||
        (rec.tenantPhone || '').toLowerCase().includes(q) ||
        (rec.tenantIdNumber || '').toLowerCase().includes(q) ||
        (rec.vehiclePlate || '').toLowerCase().includes(q) ||
        (rec.note || '').toLowerCase().includes(q)
    );
  }, [stayHistory, searchTerm]);

  const openEditModal = (room: Room) => {
    setEditingRoom(room);
    setFormData({
      status: room.status || 'Rented',
      tenantName: room.tenantName || '',
      tenantPhone: room.tenantPhone || '',
      tenantIdNumber: room.tenantIdNumber || '',
      tenantIdIssueDate: room.tenantIdIssueDate || '',
      tenantIdIssuePlace: room.tenantIdIssuePlace || '',
      tenantBirthDate: room.tenantBirthDate || '',
      tenantGender: room.tenantGender || 'Nam',
      tenantHometown: room.tenantHometown || '',
      tenantOccupation: room.tenantOccupation || '',
      emergencyContactName: room.emergencyContactName || '',
      emergencyContactPhone: room.emergencyContactPhone || '',
      vehiclePlate: room.vehiclePlate || '',
      checkInDate: room.checkInDate || '',
      checkOutDate: room.checkOutDate || '',
      contractDate: room.contractDate || '',
      contractEndDate: room.contractEndDate || '',
      deposit: room.deposit || 0,
      occupantCount: room.occupantCount || 1,
      tempResidenceStatus: room.tempResidenceStatus || 'NotRegistered',
      tempResidenceDate: room.tempResidenceDate || '',
      tempResidenceExpiry: room.tempResidenceExpiry || '',
      tempResidenceNote: room.tempResidenceNote || '',
      members: room.members ? [...room.members] : [],
      residencyNote: room.residencyNote || ''
    });
    setEditingMemberId(null);
    setResidencyFormError(null);
    setMemberFormError(null);
    setNewMember({
      name: '',
      phone: '',
      idNumber: '',
      idIssueDate: '',
      idIssuePlace: '',
      birthDate: '',
      gender: 'Nam',
      hometown: '',
      relation: 'Ở cùng',
      vehiclePlate: '',
      tempResidenceStatus: 'NotRegistered',
      tempResidenceDate: '',
      checkInDate: room.checkInDate || ''
    });
  };

  const handleSaveResidency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom?.id) return;

    const cleanTenantCCCD = (formData.tenantIdNumber || '').trim();
    if (!isValidCCCD(cleanTenantCCCD)) {
      setResidencyFormError('Số CCCD người đại diện phải nhập đủ 12 chữ số.');
      return;
    }

    const invalidMember = (formData.members || []).find((m) => !isValidCCCD(m.idNumber));
    if (invalidMember) {
      setResidencyFormError(`Số CCCD của "${invalidMember.name}" phải nhập đủ 12 chữ số.`);
      return;
    }

    setResidencyFormError(null);

    await firebaseService.updateRoom(editingRoom.id, {
      status: formData.status || editingRoom.status,
      tenantName: formData.tenantName || '',
      tenantPhone: formData.tenantPhone || '',
      tenantIdNumber: cleanTenantCCCD,
      tenantIdIssueDate: formData.tenantIdIssueDate || '',
      tenantIdIssuePlace: formData.tenantIdIssuePlace || '',
      tenantBirthDate: formData.tenantBirthDate || '',
      tenantGender: formData.tenantGender || 'Nam',
      tenantHometown: formData.tenantHometown || '',
      tenantOccupation: formData.tenantOccupation || '',
      emergencyContactName: formData.emergencyContactName || '',
      emergencyContactPhone: formData.emergencyContactPhone || '',
      vehiclePlate: formData.vehiclePlate || '',
      checkInDate: formData.checkInDate || '',
      checkOutDate: formData.checkOutDate || '',
      contractDate: formData.contractDate || '',
      contractEndDate: formData.contractEndDate || '',
      deposit: formData.deposit || 0,
      occupantCount: formData.occupantCount || 1,
      tempResidenceStatus: formData.tempResidenceStatus || 'NotRegistered',
      tempResidenceDate: formData.tempResidenceDate || '',
      tempResidenceExpiry: formData.tempResidenceExpiry || '',
      tempResidenceNote: formData.tempResidenceNote || '',
      members: formData.members || [],
      residencyNote: formData.residencyNote || ''
    });

    setEditingRoom(null);
    showToast(`Đã lưu thông tin lưu trú Phòng ${editingRoom.name}!`);
  };

  const resetNewMemberForm = () => {
    setEditingMemberId(null);
    setIsAddingMember(false);
    setMemberFormError(null);
    setNewMember({
      name: '',
      phone: '',
      idNumber: '',
      idIssueDate: '',
      idIssuePlace: '',
      birthDate: '',
      gender: 'Nam',
      hometown: '',
      relation: 'Ở cùng',
      vehiclePlate: '',
      tempResidenceStatus: 'NotRegistered',
      tempResidenceDate: '',
      checkInDate: formData.checkInDate || '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      residencyNote: ''
    });
  };

  const activeMember = (formData.members || []).find((m) => m.id === editingMemberId) || {
    id: '',
    name: '',
    phone: '',
    idNumber: '',
    idIssueDate: '',
    idIssuePlace: '',
    birthDate: '',
    gender: 'Nam',
    hometown: '',
    relation: 'Ở cùng',
    vehiclePlate: '',
    tempResidenceStatus: 'NotRegistered',
    tempResidenceDate: '',
    checkInDate: formData.checkInDate || '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    residencyNote: ''
  };

  const updateActiveMemberField = (field: keyof ResidencyMember, val: any) => {
    if (!editingMemberId) return;
    let updatedVal = val;
    if (field === 'idNumber') {
      updatedVal = sanitizeCCCD(val);
    }
    const updatedMembers = (formData.members || []).map((m) =>
      m.id === editingMemberId ? { ...m, [field]: updatedVal } : m
    );
    setFormData({ ...formData, members: updatedMembers });
  };

  const handleStartAddMember = () => {
    const newId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const freshMember: ResidencyMember = {
      id: newId,
      name: '',
      phone: '',
      idNumber: '',
      idIssueDate: '',
      idIssuePlace: '',
      birthDate: '',
      gender: 'Nam',
      hometown: '',
      relation: 'Ở cùng',
      vehiclePlate: '',
      tempResidenceStatus: 'NotRegistered',
      tempResidenceDate: '',
      checkInDate: formData.checkInDate || '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      residencyNote: ''
    };
    const updatedMembers = [...(formData.members || []), freshMember];
    const suggestedCount = Math.max(formData.occupantCount || 1, updatedMembers.length + 1);
    setFormData({
      ...formData,
      members: updatedMembers,
      occupantCount: suggestedCount
    });
    setEditingMemberId(newId);
    setIsAddingMember(true);
    setMemberFormError(null);
  };

  const handleEditMember = (member: ResidencyMember) => {
    setEditingMemberId(member.id);
    setIsAddingMember(true);
    setMemberFormError(null);
  };

  const closeMemberForm = () => {
    setEditingMemberId(null);
    setIsAddingMember(false);
    setMemberFormError(null);
  };

  const handleRemoveMember = (id: string) => {
    const updatedMembers = (formData.members || []).filter((m) => m.id !== id);
    setFormData({ ...formData, members: updatedMembers });
    if (editingMemberId === id) {
      resetNewMemberForm();
    }
  };

  const openCheckoutModal = (room: Room) => {
    setCheckoutRoom(room);
    setCheckoutDate(room.checkOutDate || new Date().toISOString().split('T')[0]);
    setCheckoutNote(room.residencyNote || '');
  };

  const handleConfirmCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutRoom?.id) return;

    await firebaseService.addStayRecord({
      roomId: checkoutRoom.id,
      roomName: checkoutRoom.name,
      tenantName: checkoutRoom.tenantName || 'Chưa ghi tên',
      tenantPhone: checkoutRoom.tenantPhone || '',
      tenantIdNumber: checkoutRoom.tenantIdNumber || '',
      tenantHometown: checkoutRoom.tenantHometown || '',
      checkInDate: checkoutRoom.checkInDate || '',
      checkOutDate: checkoutDate,
      contractDate: checkoutRoom.contractDate || '',
      contractEndDate: checkoutRoom.contractEndDate || '',
      deposit: checkoutRoom.deposit || 0,
      occupantCount: checkoutRoom.occupantCount || 1,
      tempResidenceStatus: checkoutRoom.tempResidenceStatus || 'NotRegistered',
      vehiclePlate: checkoutRoom.vehiclePlate || '',
      members: checkoutRoom.members || [],
      note: checkoutNote,
      createdAt: new Date().toISOString()
    });

    await firebaseService.updateRoom(checkoutRoom.id, {
      status: 'Empty',
      tenantName: '',
      tenantPhone: '',
      tenantIdNumber: '',
      tenantIdIssueDate: '',
      tenantIdIssuePlace: '',
      tenantBirthDate: '',
      tenantGender: 'Nam',
      tenantHometown: '',
      tenantOccupation: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      vehiclePlate: '',
      checkInDate: '',
      checkOutDate: '',
      contractDate: '',
      contractEndDate: '',
      deposit: 0,
      occupantCount: 1,
      tempResidenceStatus: 'NotRegistered',
      tempResidenceDate: '',
      tempResidenceExpiry: '',
      tempResidenceNote: '',
      members: [],
      residencyNote: ''
    });

    const roomName = checkoutRoom.name;
    setCheckoutRoom(null);
    showToast(`Đã trả Phòng ${roomName} và lưu vào Lịch sử vào/ra!`);
  };

  const handleAddManualHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualRecord.tenantName.trim() || !manualRecord.roomName.trim()) return;
    const cleanCCCD = (manualRecord.tenantIdNumber || '').trim();
    if (!isValidCCCD(cleanCCCD)) {
      setManualHistoryError('Số CCCD phải nhập đủ 12 chữ số.');
      return;
    }
    setManualHistoryError(null);
    await firebaseService.addStayRecord({
      ...manualRecord,
      tenantIdNumber: cleanCCCD,
      createdAt: new Date().toISOString()
    });
    setIsAddHistoryOpen(false);
    setManualRecord({
      roomId: '',
      roomName: '',
      tenantName: '',
      tenantPhone: '',
      tenantIdNumber: '',
      tenantHometown: '',
      checkInDate: '',
      checkOutDate: new Date().toISOString().split('T')[0],
      contractDate: '',
      contractEndDate: '',
      deposit: 0,
      occupantCount: 1,
      tempResidenceStatus: 'Registered',
      vehiclePlate: '',
      note: ''
    });
    showToast('Đã thêm bản ghi lịch sử lưu trú!');
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-indigo-100 rounded-2xl p-5 h-32" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white p-5 rounded-2xl border border-indigo-100 h-56" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-600 mb-1">
            Hồ sơ cư trú & Pháp lý
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Thông tin lưu trú
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý ngày vào/ra, hợp đồng, đặt cọc, đăng ký tạm trú và danh sách nhân khẩu từng phòng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'current' ? (
            <>
              <button
                onClick={() => exportResidentsListReport(rooms)}
                className="flex-1 sm:flex-none px-3.5 py-2.5 bg-white hover:bg-emerald-50/70 text-emerald-700 border border-emerald-200/80 shadow-2xs rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title="Xuất danh sách chi tiết toàn bộ nhân khẩu đang ở để khai báo tạm trú"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Xuất DS Nhân khẩu</span>
              </button>
              <button
                onClick={() => exportResidencyRoomsReport(rooms, stayHistory)}
                className="flex-1 sm:flex-none px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-md shadow-blue-600/20 transition-all cursor-pointer whitespace-nowrap"
                title="Xuất toàn bộ báo cáo lưu trú theo phòng, nhân khẩu và lịch sử"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Xuất Excel Lưu trú</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => exportStayHistoryReport(stayHistory)}
                className="flex-1 sm:flex-none px-3.5 py-2.5 bg-white hover:bg-emerald-50/70 text-emerald-700 border border-emerald-200/80 shadow-2xs rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Xuất Excel Lịch sử</span>
              </button>
              <button
                onClick={() => setIsAddHistoryOpen(true)}
                className="flex-1 sm:flex-none px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-md shadow-blue-600/20 transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Thêm lịch sử vào/ra</span>
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs sm:text-sm font-medium flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Modern Colorful KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
        <div className="bg-white border border-indigo-100/80 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(30,58,138,0.04)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Phòng đang ở</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Home className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
            {stats.rentedCount}
            <span className="text-base font-semibold text-slate-400">/{stats.totalRooms}</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Tổng {stats.totalResidents} nhân khẩu</p>
        </div>

        <div className="bg-white border border-emerald-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(16,185,129,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Đã ĐK tạm trú</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-600 tabular-nums">
            {stats.registeredCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Phòng hoàn tất khai báo</p>
        </div>

        <div className="bg-white border border-rose-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(244,63,94,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Chưa ĐK tạm trú</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 tabular-nums">
            {stats.unregisteredCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Cần khai báo / bổ sung</p>
        </div>

        <div className="bg-white border border-amber-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(245,158,11,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">HĐ sắp hết hạn</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 tabular-nums">
            {stats.expiringContractsCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Trong 30 ngày / quá hạn</p>
        </div>
      </div>

      {/* Tabs + Search/Filters Container */}
      <div className="bg-white/85 backdrop-blur-xs border border-indigo-100/80 rounded-2xl p-4 shadow-[0_2px_12px_rgba(30,58,138,0.03)] space-y-4">
        <div className="border-b border-slate-100 flex items-center gap-6">
          <button
            onClick={() => setActiveTab('current')}
            className={`relative pb-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'current' ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Lưu trú hiện tại ({rooms.length})
            {activeTab === 'current' && <span className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-t-full bg-gradient-to-r from-blue-600 to-indigo-600" />}
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`relative pb-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'history' ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Lịch sử vào / ra ({stayHistory.length})
            {activeTab === 'history' && <span className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-t-full bg-gradient-to-r from-blue-600 to-indigo-600" />}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm theo phòng, họ tên, CCCD, SĐT, biển số xe, quê quán..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50/70 focus:bg-white border border-slate-200/80 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none text-sm text-slate-900 placeholder:text-slate-400 transition-colors"
            />
          </div>

          {activeTab === 'current' && (
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex items-center gap-2 bg-slate-50/70 border border-slate-200/80 rounded-xl px-3 py-2">
                <Filter className="w-4 h-4 text-blue-600 shrink-0" />
                <select
                  value={roomFilter}
                  onChange={(e) => setRoomFilter(e.target.value as any)}
                  className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-700 outline-none cursor-pointer"
                >
                  <option value="all">Tất cả phòng</option>
                  <option value="rented">Đang có người ở</option>
                  <option value="empty">Phòng trống</option>
                </select>
              </div>
              <div className="flex items-center gap-2 bg-slate-50/70 border border-slate-200/80 rounded-xl px-3 py-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <select
                  value={tempFilter}
                  onChange={(e) => setTempFilter(e.target.value)}
                  className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-700 outline-none cursor-pointer"
                >
                  <option value="all">Mọi trạng thái tạm trú</option>
                  <option value="Registered">Đã đăng ký tạm trú</option>
                  <option value="NotRegistered">Chưa đăng ký tạm trú</option>
                  <option value="Pending">Đang làm thủ tục</option>
                  <option value="Expired">Hết hạn tạm trú</option>
                  <option value="expiring">Hợp đồng sắp / đã hết hạn</option>
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: CURRENT RESIDENCY BY ROOM */}
      {activeTab === 'current' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredRooms.length > 0 ? (
            filteredRooms.map((room) => {
              const daysLeft = getContractDaysLeft(room.contractEndDate);
              const isContractWarning = room.status === 'Rented' && daysLeft !== null && daysLeft <= 30;
              const members = room.members || [];
              const totalPeople = room.status === 'Rented'
                ? Math.max(room.occupantCount || 1, members.length + 1)
                : 0;

              const headerTint = room.status === 'Rented'
                ? 'bg-gradient-to-r from-blue-50/80 to-indigo-50/50 border-blue-100/80'
                : 'bg-slate-50/80 border-slate-100';
              const { roomNumber, extraLabel } = parseRoomName(room.name);
              const cardTitle =
                extraLabel ||
                room.tenantName ||
                (room.status === 'Rented' ? 'Đang có người ở' : room.status === 'Empty' ? 'Phòng trống' : 'Đang sửa chữa');

              return (
                <article
                  key={room.id}
                  className="bg-white rounded-2xl border border-indigo-100/80 shadow-[0_2px_14px_rgba(30,58,138,0.04)] hover:shadow-[0_10px_28px_rgba(37,99,235,0.09)] hover:border-blue-200 transition-all flex flex-col justify-between overflow-hidden"
                >
                  <div>
                    {/* Soft Tinted Header */}
                    <div className={`px-5 py-4 border-b flex flex-wrap items-start justify-between gap-2 ${headerTint}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`min-w-10 h-10 px-2 rounded-xl flex items-center justify-center shrink-0 font-display font-extrabold text-base tabular-nums ${
                            room.status === 'Rented' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-200 text-slate-600'
                          }`}
                          title={`Phòng ${room.name}`}
                        >
                          {roomNumber}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 truncate">
                            {cardTitle}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {room.status === 'Rented'
                              ? `Đang ở · ${totalPeople} nhân khẩu`
                              : room.status === 'Empty'
                                ? 'Phòng trống'
                                : 'Đang sửa chữa'}
                          </p>
                        </div>
                      </div>

                      {room.status === 'Rented' && (
                        <div className="text-right space-y-0.5">
                          <p className={`text-xs font-bold ${getTempStatusTextColor(room.tempResidenceStatus)}`}>
                            {getTempResidenceLabel(room.tempResidenceStatus)}
                          </p>
                          {isContractWarning && (
                            <p className="text-xs font-semibold text-amber-600 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {daysLeft! < 0 ? `Quá hạn HĐ ${Math.abs(daysLeft!)} ngày` : `HĐ còn ${daysLeft} ngày`}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Body */}
                    {room.status === 'Rented' ? (
                      <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                        {/* Primary Tenant */}
                        <div className="px-5 py-4 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-bold text-slate-900">
                              {room.tenantName || 'Chưa cập nhật họ tên'}
                              {room.tenantGender && (
                                <span className="text-xs font-normal text-slate-500 ml-1.5">({room.tenantGender})</span>
                              )}
                            </div>
                            {room.tenantPhone && (
                              <a
                                href={`tel:${room.tenantPhone}`}
                                className="inline-flex items-center gap-1 text-xs tabular-nums font-semibold text-blue-600 hover:underline"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                {room.tenantPhone}
                              </a>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600">
                            <div className="flex justify-between sm:justify-start sm:gap-2">
                              <span className="text-slate-400">CCCD:</span>
                              <span className="tabular-nums font-semibold text-slate-800">{room.tenantIdNumber || 'Chưa nhập'}</span>
                            </div>
                            <div className="flex justify-between sm:justify-start sm:gap-2">
                              <span className="text-slate-400">Biển số xe:</span>
                              <span className="tabular-nums font-semibold text-slate-800">{room.vehiclePlate || '---'}</span>
                            </div>
                            {room.tenantHometown && (
                              <div className="sm:col-span-2 truncate">
                                <span className="text-slate-400 mr-1.5">Quê quán:</span>
                                <span className="text-slate-800">{room.tenantHometown}</span>
                              </div>
                            )}
                            {room.tenantOccupation && (
                              <div className="sm:col-span-2 truncate">
                                <span className="text-slate-400 mr-1.5">Công việc:</span>
                                <span className="text-slate-800">{room.tenantOccupation}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Timeline & Contract */}
                        <div className="grid grid-cols-2 divide-x divide-slate-100 text-xs">
                          <div className="px-5 py-3.5 space-y-1.5">
                            <span className="text-xs font-semibold text-blue-600 block">
                              Thời gian vào / ra
                            </span>
                            <p className="text-slate-600 flex justify-between gap-2">
                              <span>Vào ở</span>
                              <strong className="tabular-nums text-slate-900">{formatDateVN(room.checkInDate)}</strong>
                            </p>
                            <p className="text-slate-600 flex justify-between gap-2">
                              <span>Ngày ra</span>
                              <strong className="tabular-nums text-slate-900">{formatDateVN(room.checkOutDate)}</strong>
                            </p>
                          </div>

                          <div className="px-5 py-3.5 space-y-1.5">
                            <span className="text-xs font-semibold text-indigo-600 block">
                              Hợp đồng & Đặt cọc
                            </span>
                            <p className="text-slate-600 flex justify-between gap-2">
                              <span>Ký HĐ</span>
                              <strong className="tabular-nums text-slate-900">{formatDateVN(room.contractDate)}</strong>
                            </p>
                            <p className="text-slate-600 flex justify-between gap-2">
                              <span>Hết hạn</span>
                              <strong className="tabular-nums text-slate-900">{formatDateVN(room.contractEndDate)}</strong>
                            </p>
                            {room.deposit ? (
                              <p className="text-slate-600 flex justify-between gap-2">
                                <span>Tiền cọc</span>
                                <strong className="tabular-nums text-emerald-600">{formatNumber(room.deposit)}đ</strong>
                              </p>
                            ) : null}
                          </div>
                        </div>

                        {/* Temp Residence Details */}
                        {(room.tempResidenceDate || room.tempResidenceExpiry || room.tempResidenceNote) && (
                          <div className="px-5 py-3 text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                            {room.tempResidenceDate && (
                              <span>ĐK tạm trú: <strong className="tabular-nums text-slate-900">{formatDateVN(room.tempResidenceDate)}</strong></span>
                            )}
                            {room.tempResidenceExpiry && (
                              <span>Hạn tạm trú: <strong className="tabular-nums text-slate-900">{formatDateVN(room.tempResidenceExpiry)}</strong></span>
                            )}
                            {room.tempResidenceNote && (
                              <span className="w-full text-slate-500">Hồ sơ: {room.tempResidenceNote}</span>
                            )}
                          </div>
                        )}

                        {/* Roommates */}
                        {members.length > 0 && (
                          <div className="px-5 py-3 text-xs">
                            <span className="text-xs font-semibold text-slate-400 block mb-1">
                              Người ở cùng ({members.length})
                            </span>
                            <p className="text-slate-700 leading-relaxed">
                              {members.map((m, idx) => (
                                <span key={m.id}>
                                  {idx > 0 && <span className="mx-1.5 text-slate-300">·</span>}
                                  <span className="font-semibold text-slate-900">{m.name}</span>
                                  {m.relation && <span className="text-slate-500"> ({m.relation})</span>}
                                  {m.tempResidenceStatus === 'Registered' && (
                                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 inline ml-1 -mt-0.5" />
                                  )}
                                </span>
                              ))}
                            </p>
                          </div>
                        )}

                        {/* Emergency Contact & Note */}
                        {(room.emergencyContactName || room.residencyNote) && (
                          <div className="px-5 py-3 text-xs space-y-1 text-slate-600">
                            {room.emergencyContactName && (
                              <p>
                                <span className="text-slate-400 mr-1.5">Liên hệ khẩn cấp:</span>
                                <strong className="text-slate-800">{room.emergencyContactName}</strong>
                                {room.emergencyContactPhone ? ` · ${room.emergencyContactPhone}` : ''}
                              </p>
                            )}
                            {room.residencyNote && (
                              <p className="text-slate-500">Ghi chú: {room.residencyNote}</p>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="px-5 py-8 text-center text-xs text-slate-500">
                        Phòng hiện chưa có khách lưu trú. Bấm <strong className="text-blue-600">"Cập nhật lưu trú"</strong> khi có khách mới vào ở.
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="px-5 py-3 bg-slate-50/60 border-t border-slate-100 flex items-center justify-end gap-2">
                    {room.status === 'Rented' && (
                      <button
                        onClick={() => openCheckoutModal(room)}
                        className="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Trả phòng và lưu lại lịch sử vào/ra"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Trả phòng</span>
                      </button>
                    )}
                    <button
                      onClick={() => openEditModal(room)}
                      className="px-3.5 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm shadow-blue-600/20 transition-all cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Cập nhật lưu trú</span>
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="col-span-full bg-white rounded-2xl border border-indigo-100 p-12 text-center text-slate-500 text-sm">
              Không tìm thấy phòng phù hợp với bộ lọc hiện tại.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STAY HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-indigo-100/80 shadow-[0_2px_16px_rgba(30,58,138,0.04)] overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100">
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500">Phòng</th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500">Người thuê</th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500">Ngày vào - Ngày ra</th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500">Hợp đồng & Cọc</th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500">Ghi chú</th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 text-right">Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredHistory.length > 0 ? (
                  filteredHistory.map((rec) => (
                    <tr key={rec.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="px-5 py-3.5 font-bold text-blue-700 whitespace-nowrap">
                        Phòng {rec.roomName}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{rec.tenantName}</p>
                        <p className="text-xs tabular-nums text-slate-500">
                          {rec.tenantPhone || '---'} {rec.tenantIdNumber ? `· CCCD: ${rec.tenantIdNumber}` : ''}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        <div>Vào: <strong className="text-slate-900">{formatDateVN(rec.checkInDate)}</strong></div>
                        <div>Ra: <strong className="text-amber-600">{formatDateVN(rec.checkOutDate)}</strong></div>
                      </td>
                      <td className="px-5 py-3.5 text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        <div>HĐ: {formatDateVN(rec.contractDate)} → {formatDateVN(rec.contractEndDate)}</div>
                        {rec.deposit ? (
                          <div className="text-emerald-600 font-semibold">Cọc: {formatNumber(rec.deposit)}đ</div>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600 max-w-xs truncate">
                        {rec.note || '---'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() =>
                            setConfirmConfig({
                              isOpen: true,
                              title: 'Xóa lịch sử lưu trú',
                              message: `Xóa bản ghi lịch sử của ${rec.tenantName} (Phòng ${rec.roomName})?`,
                              onConfirm: async () => {
                                await firebaseService.deleteStayRecord(rec.id!);
                                showToast('Đã xóa bản ghi lịch sử!');
                              }
                            })
                          }
                          className="p-1.5 hover:bg-rose-50 text-rose-500 rounded-xl cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-slate-400 text-sm">
                      Chưa có lịch sử khách ra/vào nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-slate-100">
            {filteredHistory.length > 0 ? (
              filteredHistory.map((rec) => (
                <div key={rec.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-xs font-bold text-blue-600">Phòng {rec.roomName}</span>
                      <h4 className="font-semibold text-slate-900 text-sm">{rec.tenantName}</h4>
                      <p className="text-xs tabular-nums text-slate-500">
                        {rec.tenantPhone || '---'} {rec.tenantIdNumber ? `· ${rec.tenantIdNumber}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        setConfirmConfig({
                          isOpen: true,
                          title: 'Xóa lịch sử lưu trú',
                          message: `Xóa bản ghi của ${rec.tenantName}?`,
                          onConfirm: async () => {
                            await firebaseService.deleteStayRecord(rec.id!);
                          }
                        })
                      }
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-xl"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs tabular-nums pt-2 border-t border-slate-100">
                    <div>Vào: <strong className="text-slate-900">{formatDateVN(rec.checkInDate)}</strong></div>
                    <div>Ra: <strong className="text-amber-600">{formatDateVN(rec.checkOutDate)}</strong></div>
                    {rec.deposit ? (
                      <div className="col-span-2 text-emerald-600">Tiền cọc: <strong>{formatNumber(rec.deposit)}đ</strong></div>
                    ) : null}
                  </div>
                  {rec.note && <p className="text-xs text-slate-500">{rec.note}</p>}
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-slate-400 text-sm">
                Chưa có lịch sử khách ra/vào nào.
              </div>
            )}
          </div>
        </div>
      )}

      {/* EDIT RESIDENCY MODAL */}
      {editingRoom && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-2.5 sm:p-4">
          <div onClick={() => setEditingRoom(null)} className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs" />
          <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[94vh] flex flex-col border border-indigo-100">
            <div className="px-5 py-4 border-b border-indigo-100/80 flex items-center justify-between bg-gradient-to-r from-blue-50/80 to-indigo-50/50 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20 shrink-0">
                  <Home className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Thông tin lưu trú — Phòng {editingRoom.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Đồng bộ trực tiếp với Danh mục phòng
                  </p>
                </div>
              </div>
              <button onClick={() => setEditingRoom(null)} className="p-1.5 hover:bg-white/80 rounded-xl text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveResidency} className="p-5 overflow-y-auto space-y-6">
              {/* SECTION 1 */}
              <div className="space-y-3.5">
                <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                  <User className="w-4 h-4 text-blue-600" />
                  1. Thông tin người đại diện thuê phòng
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Họ và tên</label>
                    <input
                      type="text"
                      value={formData.tenantName || ''}
                      onChange={(e) => setFormData({ ...formData, tenantName: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Giới tính</label>
                    <select
                      value={formData.tenantGender || 'Nam'}
                      onChange={(e) => setFormData({ ...formData, tenantGender: e.target.value as any })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    >
                      <option value="Nam">Nam</option>
                      <option value="Nữ">Nữ</option>
                      <option value="Khác">Khác</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Số điện thoại</label>
                    <input
                      type="text"
                      value={formData.tenantPhone || ''}
                      onChange={(e) => setFormData({ ...formData, tenantPhone: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày sinh</label>
                    <input
                      type="date"
                      value={formData.tenantBirthDate || ''}
                      onChange={(e) => setFormData({ ...formData, tenantBirthDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Biển số xe</label>
                    <input
                      type="text"
                      value={formData.vehiclePlate || ''}
                      onChange={(e) => setFormData({ ...formData, vehiclePlate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Số CCCD (12 số)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      value={formData.tenantIdNumber || ''}
                      onChange={(e) => {
                        setFormData({ ...formData, tenantIdNumber: sanitizeCCCD(e.target.value) });
                        if (residencyFormError) setResidencyFormError(null);
                      }}
                      className={`w-full px-3 py-2 bg-slate-50/60 focus:bg-white border rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 ${
                        formData.tenantIdNumber && formData.tenantIdNumber.length < 12
                          ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                          : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-600'
                      }`}
                    />
                    {formData.tenantIdNumber && formData.tenantIdNumber.length < 12 && (
                      <p className="text-[11px] font-medium text-rose-600 mt-1 tabular-nums">
                        Phải đủ 12 chữ số ({formData.tenantIdNumber.length}/12)
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày cấp CCCD</label>
                    <input
                      type="date"
                      value={formData.tenantIdIssueDate || ''}
                      onChange={(e) => setFormData({ ...formData, tenantIdIssueDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Nơi cấp CCCD</label>
                    <input
                      type="text"
                      value={formData.tenantIdIssuePlace || ''}
                      onChange={(e) => setFormData({ ...formData, tenantIdIssuePlace: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Quê quán / Địa chỉ thường trú</label>
                    <input
                      type="text"
                      value={formData.tenantHometown || ''}
                      onChange={(e) => setFormData({ ...formData, tenantHometown: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Nghề nghiệp / Nơi làm việc</label>
                    <input
                      type="text"
                      value={formData.tenantOccupation || ''}
                      onChange={(e) => setFormData({ ...formData, tenantOccupation: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>


              {/* SECTION 2 */}
              <div className="space-y-3.5">
                <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                  <Calendar className="w-4 h-4 text-emerald-600" />
                  2. Thời gian lưu trú & Hợp đồng thuê
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Trạng thái phòng</label>
                    <select
                      value={formData.status || 'Rented'}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    >
                      <option value="Rented">Đã thuê (Đang ở)</option>
                      <option value="Empty">Phòng trống</option>
                      <option value="Repairing">Đang sửa chữa</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày vào ở</label>
                    <input
                      type="date"
                      value={formData.checkInDate || ''}
                      onChange={(e) => setFormData({ ...formData, checkInDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày ra / Dự kiến ra</label>
                    <input
                      type="date"
                      value={formData.checkOutDate || ''}
                      onChange={(e) => setFormData({ ...formData, checkOutDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày ký hợp đồng</label>
                    <input
                      type="date"
                      value={formData.contractDate || ''}
                      onChange={(e) => setFormData({ ...formData, contractDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày hết hạn hợp đồng</label>
                    <input
                      type="date"
                      value={formData.contractEndDate || ''}
                      onChange={(e) => setFormData({ ...formData, contractEndDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Tiền đặt cọc (VNĐ)</label>
                    <FormattedNumericInput
                      value={formData.deposit || 0}
                      onChange={(val) => setFormData({ ...formData, deposit: val })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm font-semibold tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Tổng số người ở</label>
                    <input
                      type="number"
                      min={1}
                      value={formData.occupantCount || 1}
                      onChange={(e) => setFormData({ ...formData, occupantCount: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm font-semibold tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 3 */}
              <div className="space-y-3.5">
                <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  3. Tình trạng đăng ký tạm trú (CT01 / VNeID)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Trạng thái tạm trú</label>
                    <select
                      value={formData.tempResidenceStatus || 'NotRegistered'}
                      onChange={(e) => setFormData({ ...formData, tempResidenceStatus: e.target.value as TempResidenceStatus })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    >
                      <option value="NotRegistered">Chưa đăng ký</option>
                      <option value="Pending">Đang làm thủ tục</option>
                      <option value="Registered">Đã đăng ký tạm trú</option>
                      <option value="Expired">Hết hạn / Cần gia hạn</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày đăng ký tạm trú</label>
                    <input
                      type="date"
                      value={formData.tempResidenceDate || ''}
                      onChange={(e) => setFormData({ ...formData, tempResidenceDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ngày hết hạn tạm trú</label>
                    <input
                      type="date"
                      value={formData.tempResidenceExpiry || ''}
                      onChange={(e) => setFormData({ ...formData, tempResidenceExpiry: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ghi chú hồ sơ tạm trú</label>
                    <input
                      type="text"
                      value={formData.tempResidenceNote || ''}
                      onChange={(e) => setFormData({ ...formData, tempResidenceNote: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 4 */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-sky-600" />
                    4. Danh sách người ở cùng trong phòng ({(formData.members || []).length})
                  </h4>
                  {!isAddingMember && (
                    <button
                      type="button"
                      onClick={handleStartAddMember}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm thành viên</span>
                    </button>
                  )}
                </div>

                {(formData.members || []).length > 0 && (
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {(formData.members || []).map((m) => (
                      <div
                        key={m.id}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 ${
                          editingMemberId === m.id ? 'bg-blue-50/50' : 'bg-white'
                        }`}
                      >
                        <div className="space-y-0.5 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900 text-sm">{m.name}</span>
                            {m.relation && <span className="text-slate-500">({m.relation})</span>}
                            <span className={`font-semibold ${getTempStatusTextColor(m.tempResidenceStatus)}`}>
                              · {getTempResidenceLabel(m.tempResidenceStatus)}
                            </span>
                          </div>
                          <p className="text-slate-600 tabular-nums">
                            {m.idNumber ? `CCCD: ${m.idNumber}` : 'Chưa có CCCD'}
                            {m.idIssueDate ? ` · Cấp ngày: ${formatDateVN(m.idIssueDate)}` : ''}
                            {m.idIssuePlace ? ` · Nơi cấp: ${m.idIssuePlace}` : ''}
                          </p>
                          <p className="text-slate-500 tabular-nums">
                            {m.phone ? `SĐT: ${m.phone}` : ''}
                            {m.birthDate ? `${m.phone ? ' · ' : ''}NS: ${formatDateVN(m.birthDate)}` : ''}
                            {m.vehiclePlate ? `${m.phone || m.birthDate ? ' · ' : ''}Xe: ${m.vehiclePlate}` : ''}
                            {m.hometown ? `${m.phone || m.birthDate || m.vehiclePlate ? ' · ' : ''}Quê quán/Thường trú: ${m.hometown}` : ''}
                          </p>
                          {(m.emergencyContactName || m.emergencyContactPhone || m.residencyNote) && (
                            <p className="text-slate-500">
                              {m.emergencyContactName ? `Liên hệ khẩn cấp: ${m.emergencyContactName} ${m.emergencyContactPhone ? `(${m.emergencyContactPhone})` : ''}` : ''}
                              {m.residencyNote ? `${m.emergencyContactName ? ' · ' : ''}Ghi chú: ${m.residencyNote}` : ''}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditMember(m)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                            title="Sửa thông tin thành viên"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m.id)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="Xóa thành viên"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {isAddingMember && (
                  <div className="pt-2 space-y-3 bg-slate-50/80 p-4 rounded-xl border border-blue-200">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <span className="text-xs font-bold text-slate-800">
                        Thông tin thành viên (Tự động lưu khi nhập)
                      </span>
                      <button
                        type="button"
                        onClick={closeMemberForm}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                      >
                        Xong / Đóng
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Row 1: Họ và Tên, SĐT, Ngày sinh */}
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Họ và tên</label>
                        <input
                          type="text"
                          value={activeMember.name || ''}
                          onChange={(e) => updateActiveMemberField('name', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Số điện thoại</label>
                        <input
                          type="text"
                          value={activeMember.phone || ''}
                          onChange={(e) => updateActiveMemberField('phone', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Ngày sinh</label>
                        <input
                          type="date"
                          value={activeMember.birthDate || ''}
                          onChange={(e) => updateActiveMemberField('birthDate', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>

                      {/* Row 2: Số CCCD, Ngày cấp CCCD, Nơi cấp CCCD */}
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Số CCCD (12 số)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={12}
                          value={activeMember.idNumber || ''}
                          onChange={(e) => updateActiveMemberField('idNumber', e.target.value)}
                          className={`w-full px-3 py-2 bg-white border rounded-xl text-xs sm:text-sm tabular-nums text-slate-900 outline-none focus:ring-2 ${
                            activeMember.idNumber && activeMember.idNumber.length < 12
                              ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                              : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-600'
                          }`}
                        />
                        {activeMember.idNumber && activeMember.idNumber.length < 12 && (
                          <p className="text-[11px] font-medium text-rose-600 mt-0.5 tabular-nums">
                            Phải đủ 12 số ({activeMember.idNumber.length}/12)
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Ngày cấp CCCD</label>
                        <input
                          type="date"
                          value={activeMember.idIssueDate || ''}
                          onChange={(e) => updateActiveMemberField('idIssueDate', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Nơi cấp CCCD</label>
                        <input
                          type="text"
                          value={activeMember.idIssuePlace || ''}
                          onChange={(e) => updateActiveMemberField('idIssuePlace', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>

                      {/* Row 3: Quan hệ, Biển số xe, Quê quán / Địa chỉ thường trú */}
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Quan hệ với đại diện</label>
                        <input
                          type="text"
                          value={activeMember.relation || ''}
                          onChange={(e) => updateActiveMemberField('relation', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Biển số xe</label>
                        <input
                          type="text"
                          value={activeMember.vehiclePlate || ''}
                          onChange={(e) => updateActiveMemberField('vehiclePlate', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Quê quán / Địa chỉ thường trú</label>
                        <input
                          type="text"
                          value={activeMember.hometown || ''}
                          onChange={(e) => updateActiveMemberField('hometown', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>

                      {/* Row 4: Tình trạng tạm trú */}
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-slate-600 mb-1">Tình trạng tạm trú</label>
                        <select
                          value={activeMember.tempResidenceStatus || 'NotRegistered'}
                          onChange={(e) => updateActiveMemberField('tempResidenceStatus', e.target.value as TempResidenceStatus)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        >
                          <option value="NotRegistered">Chưa đăng ký</option>
                          <option value="Pending">Đang làm thủ tục</option>
                          <option value="Registered">Đã đăng ký tạm trú</option>
                          <option value="Expired">Hết hạn / Cần gia hạn</option>
                        </select>
                      </div>

                      {/* Row 5: Liên hệ khẩn cấp */}
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Người thân liên hệ khẩn cấp</label>
                        <input
                          type="text"
                          value={activeMember.emergencyContactName || ''}
                          onChange={(e) => updateActiveMemberField('emergencyContactName', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">SĐT liên hệ khẩn cấp</label>
                        <input
                          type="text"
                          value={activeMember.emergencyContactPhone || ''}
                          onChange={(e) => updateActiveMemberField('emergencyContactPhone', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-slate-600 mb-1">Ghi chú lưu trú thành viên</label>
                        <input
                          type="text"
                          value={activeMember.residencyNote || ''}
                          onChange={(e) => updateActiveMemberField('residencyNote', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={closeMemberForm}
                        className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>Xong / Đóng</span>
                      </button>
                    </div>
                  </div>
                )}

              </div>

              {/* SECTION 5 */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                  <PhoneCall className="w-4 h-4 text-rose-500" />
                  5. Liên hệ khẩn cấp & Ghi chú lưu trú (Đại diện phòng)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Người thân liên hệ khi cần</label>
                    <input
                      type="text"
                      value={formData.emergencyContactName || ''}
                      onChange={(e) => setFormData({ ...formData, emergencyContactName: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">SĐT liên hệ khẩn cấp</label>
                    <input
                      type="text"
                      value={formData.emergencyContactPhone || ''}
                      onChange={(e) => setFormData({ ...formData, emergencyContactPhone: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ghi chú lưu trú / Bàn giao tài sản</label>
                    <textarea
                      value={formData.residencyNote || ''}
                      onChange={(e) => setFormData({ ...formData, residencyNote: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50/60 focus:bg-white border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 h-20 resize-none"
                    />
                  </div>
                </div>
              </div>

              {residencyFormError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm font-semibold text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{residencyFormError}</span>
                </div>
              )}

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingRoom(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 text-sm cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 shadow-md shadow-blue-600/20 text-sm cursor-pointer"
                >
                  Lưu thông tin lưu trú
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CHECK-OUT & ARCHIVE MODAL */}
      {checkoutRoom && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4">
          <div onClick={() => setCheckoutRoom(null)} className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs" />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-amber-200/80">
            <div className="px-5 py-4 border-b border-amber-100 flex items-center justify-between bg-amber-50/70">
              <div className="flex items-center gap-2">
                <LogOut className="w-4 h-4 text-amber-600" />
                <h3 className="text-base font-bold text-slate-900">Trả Phòng {checkoutRoom.name}</h3>
              </div>
              <button onClick={() => setCheckoutRoom(null)} className="p-1.5 hover:bg-white/80 rounded-xl text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmCheckout} className="p-5 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                Thông tin của <strong className="text-slate-900">{checkoutRoom.tenantName || 'người thuê hiện tại'}</strong> sẽ được lưu vào mục <strong className="text-slate-900">Lịch sử vào/ra</strong> và phòng sẽ chuyển sang trạng thái <strong className="text-slate-900">Phòng trống</strong>.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ngày trả phòng</label>
                <input
                  required
                  type="date"
                  value={checkoutDate}
                  onChange={(e) => setCheckoutDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ghi chú trả phòng / hoàn cọc</label>
                <textarea
                  value={checkoutNote}
                  onChange={(e) => setCheckoutNote(e.target.value)}
                  placeholder="VD: Đã thanh toán đủ, hoàn lại 100% tiền cọc..."
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 h-20 resize-none"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutRoom(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 text-sm cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-xl shadow-sm shadow-amber-600/20 text-sm cursor-pointer"
                >
                  Xác nhận trả phòng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD MANUAL HISTORY MODAL */}
      {isAddHistoryOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4">
          <div onClick={() => setIsAddHistoryOpen(false)} className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs" />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col border border-indigo-100">
            <div className="px-5 py-4 border-b border-indigo-100/80 flex items-center justify-between bg-gradient-to-r from-blue-50/80 to-indigo-50/50">
              <h3 className="text-base font-bold text-slate-900">Thêm lịch sử vào / ra</h3>
              <button onClick={() => setIsAddHistoryOpen(false)} className="p-1.5 hover:bg-white/80 rounded-xl text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddManualHistory} className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Phòng *</label>
                  <select
                    required
                    value={manualRecord.roomId}
                    onChange={(e) => {
                      const r = rooms.find((rm) => rm.id === e.target.value);
                      setManualRecord({ ...manualRecord, roomId: e.target.value, roomName: r?.name || '' });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  >
                    <option value="">-- Chọn phòng --</option>
                    {[...rooms].sort((a, b) => naturalCompare(a.name, b.name)).map((r) => (
                      <option key={r.id} value={r.id}>Phòng {r.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Họ tên người thuê *</label>
                  <input
                    required
                    type="text"
                    value={manualRecord.tenantName}
                    onChange={(e) => setManualRecord({ ...manualRecord, tenantName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    value={manualRecord.tenantPhone || ''}
                    onChange={(e) => setManualRecord({ ...manualRecord, tenantPhone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Số CCCD (12 số)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    placeholder="Nhập đủ 12 chữ số"
                    value={manualRecord.tenantIdNumber || ''}
                    onChange={(e) => {
                      setManualRecord({ ...manualRecord, tenantIdNumber: sanitizeCCCD(e.target.value) });
                      if (manualHistoryError) setManualHistoryError(null);
                    }}
                    className={`w-full px-3 py-2 border bg-slate-50/60 focus:bg-white rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 ${
                      manualRecord.tenantIdNumber && manualRecord.tenantIdNumber.length < 12
                        ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                        : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-600'
                    }`}
                  />
                  {manualRecord.tenantIdNumber && manualRecord.tenantIdNumber.length < 12 && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1 tabular-nums">
                      Phải đủ 12 chữ số ({manualRecord.tenantIdNumber.length}/12)
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Ngày vào ở</label>
                  <input
                    type="date"
                    value={manualRecord.checkInDate || ''}
                    onChange={(e) => setManualRecord({ ...manualRecord, checkInDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Ngày trả phòng</label>
                  <input
                    type="date"
                    value={manualRecord.checkOutDate || ''}
                    onChange={(e) => setManualRecord({ ...manualRecord, checkOutDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Ngày ký hợp đồng</label>
                  <input
                    type="date"
                    value={manualRecord.contractDate || ''}
                    onChange={(e) => setManualRecord({ ...manualRecord, contractDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tiền cọc (VNĐ)</label>
                  <FormattedNumericInput
                    value={manualRecord.deposit || 0}
                    onChange={(val) => setManualRecord({ ...manualRecord, deposit: val })}
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm font-semibold tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Ghi chú</label>
                  <textarea
                    value={manualRecord.note || ''}
                    onChange={(e) => setManualRecord({ ...manualRecord, note: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 h-20 resize-none"
                  />
                </div>
              </div>
              {manualHistoryError && (
                <div className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{manualHistoryError}</span>
                </div>
              )}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setManualHistoryError(null);
                    setIsAddHistoryOpen(false);
                  }}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 text-sm cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-xl shadow-md shadow-blue-600/20 text-sm cursor-pointer"
                >
                  Lưu bản ghi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
