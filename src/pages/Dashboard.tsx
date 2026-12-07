import React, { useState, useEffect } from 'react';
import { firebaseService } from '../firebaseService';
import { Room, Invoice, formatNumber } from '../types';
import {
  Home,
  Users,
  DoorOpen,
  Receipt,
  CheckCircle2,
  Trash2,
  Eye,
  Calculator,
  FileSpreadsheet,
  ArrowUpRight
} from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import InvoiceDetailModal from '../components/InvoiceDetailModal';
import UtilityReadingModal from '../components/UtilityReadingModal';
import { exportDashboardOverviewReport } from '../utils/exportExcel';

interface DashboardProps {
  onNotify?: (msg: string) => void;
}

export default function Dashboard({ onNotify }: DashboardProps) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isReadingModalOpen, setIsReadingModalOpen] = useState(false);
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
    let roomsLoaded = false;
    let invoicesLoaded = false;

    const checkDone = () => {
      if (roomsLoaded && invoicesLoaded) {
        setLoading(false);
      }
    };

    const unsubRooms = firebaseService.subscribeRooms((r) => {
      setRooms(r);
      roomsLoaded = true;
      checkDone();
    });

    const unsubInvoices = firebaseService.subscribeInvoices((invs) => {
      setInvoices(invs);
      setSelectedInvoice(prev => prev ? invs.find(i => i.id === prev.id) || null : null);
      invoicesLoaded = true;
      checkDone();
    });

    return () => {
      unsubRooms();
      unsubInvoices();
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 bg-blue-100/70 rounded-2xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="bg-white border border-indigo-100 rounded-2xl p-5 h-32" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-indigo-100 rounded-2xl h-80" />
          <div className="lg:col-span-4 bg-white border border-indigo-100 rounded-2xl h-80" />
        </div>
      </div>
    );
  }

  const rentedRoomsCount = rooms.filter(r => r.status === 'Rented').length;
  const emptyRoomsCount = rooms.filter(r => r.status === 'Empty').length;
  const repairingRoomsCount = rooms.filter(r => r.status === 'Repairing').length;
  const unpaidInvoices = invoices.filter(i => i.status === 'Unpaid');
  const unpaidAmount = unpaidInvoices.reduce((sum, i) => sum + i.totalAmount, 0);
  const occupancyRate = rooms.length > 0 ? Math.round((rentedRoomsCount / rooms.length) * 100) : 0;

  const recentInvoices = invoices.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Vibrant Modern Sapphire-Indigo Hero Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#1E3A8A] via-[#2563EB] to-[#0284C7] text-white p-5 sm:p-7 shadow-[0_12px_32px_rgba(37,99,235,0.22)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-sky-200 tracking-wide">
              Bảng điều khiển vận hành
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Tổng quan phòng trọ
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 max-w-xl">
              Theo dõi tỷ lệ lấp đầy, chốt chỉ số điện nước hàng tháng và quản lý thu tiền tức thì.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              onClick={() => exportDashboardOverviewReport(rooms, invoices)}
              className="px-4 py-2.5 bg-white/15 hover:bg-white/25 border border-white/25 text-white font-semibold rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap backdrop-blur-xs"
              title="Xuất báo cáo tổng quan ra file Excel"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Xuất Excel</span>
            </button>
            <button
              onClick={() => setIsReadingModalOpen(true)}
              className="px-5 py-2.5 bg-white hover:bg-blue-50 text-blue-700 font-bold rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm shadow-lg shadow-blue-950/15 transition-all cursor-pointer whitespace-nowrap"
            >
              <Calculator className="w-4 h-4 shrink-0" />
              <span>Chốt số tháng này</span>
            </button>
          </div>
        </div>
      </section>

      {/* Modern Colorful Soft-Elevated KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
        <div className="bg-white border border-indigo-100/80 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(30,58,138,0.04)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Tổng số phòng</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Home className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
              {formatNumber(rooms.length)}
            </span>
            <span className="text-xs font-medium text-slate-400">phòng</span>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Toàn bộ danh mục hiện có</p>
        </div>

        <div className="bg-white border border-emerald-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(16,185,129,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Đang cho thuê</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600 tabular-nums">
              {formatNumber(rentedRoomsCount)}
            </span>
            <span className="text-xs font-semibold text-emerald-600 tabular-nums">
              ({occupancyRate}%)
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">Phòng đang có khách ở</p>
        </div>

        <div className="bg-white border border-sky-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(14,165,233,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Phòng còn trống</span>
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <DoorOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-sky-600 tabular-nums">
              {formatNumber(emptyRoomsCount)}
            </span>
            <span className="text-xs font-medium text-slate-400">phòng</span>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            {repairingRoomsCount > 0 ? `${repairingRoomsCount} phòng đang sửa` : 'Sẵn sàng đón khách mới'}
          </p>
        </div>

        <div className="bg-white border border-rose-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(244,63,94,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Hóa đơn chưa thu</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-rose-600 tabular-nums">
              {formatNumber(unpaidInvoices.length)}
            </span>
            <span className="text-xs font-medium text-slate-400">hóa đơn</span>
          </div>
          <p className="text-xs text-rose-600 tabular-nums font-semibold mt-1.5 truncate">
            {unpaidAmount > 0 ? `Chờ thu: ${formatNumber(unpaidAmount)}đ` : 'Đã thu đủ toàn bộ'}
          </p>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Invoices */}
        <section className="lg:col-span-8 bg-white border border-indigo-100/80 rounded-2xl shadow-[0_2px_16px_rgba(30,58,138,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-slate-900 text-base">Hóa đơn gần đây</h2>
              <p className="text-xs text-slate-500 mt-0.5">Chọn một dòng để xem chi tiết & sao chép tin nhắn gửi khách</p>
            </div>
            <span className="text-xs font-medium tabular-nums text-slate-400">
              {recentInvoices.length} / {invoices.length} hóa đơn
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {recentInvoices.length > 0 ? recentInvoices.map((invoice) => {
              const room = rooms.find(r => r.id === invoice.roomId);
              const isPaid = invoice.status === 'Paid';
              return (
                <div
                  key={invoice.id}
                  onClick={() => setSelectedInvoice(invoice)}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-blue-50/40 transition-colors cursor-pointer group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 text-sm group-hover:text-blue-700 transition-colors truncate">
                        Phòng {room?.name || 'N/A'} {invoice.tenantName ? `· ${invoice.tenantName}` : ''}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 shrink-0 hidden sm:inline" />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Tháng {invoice.month}/{invoice.year}
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className={isPaid ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                        {isPaid ? 'Đã thu' : 'Chưa thu'}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                    <span className="font-bold tabular-nums text-slate-900 text-sm sm:text-base">
                      {formatNumber(invoice.totalAmount)}đ
                    </span>

                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => setSelectedInvoice(invoice)}
                        className="p-1.5 hover:bg-blue-100/70 rounded-lg text-blue-600 transition-colors cursor-pointer"
                        title="Xem chi tiết hóa đơn"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {!isPaid && (
                        <button
                          onClick={() => {
                            setConfirmConfig({
                              isOpen: true,
                              title: 'Xác nhận thu tiền',
                              message: 'Xác nhận đã thu tiền cho hóa đơn này?',
                              onConfirm: async () => {
                                await firebaseService.updateInvoiceStatus(invoice.id!, 'Paid');
                                onNotify?.('Đã xác nhận thu tiền hóa đơn!');
                              }
                            });
                          }}
                          className="p-1.5 hover:bg-emerald-50 rounded-lg text-emerald-600 transition-colors cursor-pointer"
                          title="Đánh dấu đã thu"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setConfirmConfig({
                            isOpen: true,
                            title: 'Xác nhận xóa',
                            message: 'Xóa hóa đơn này?',
                            onConfirm: async () => {
                              await firebaseService.deleteInvoice(invoice.id!);
                              onNotify?.('Đã xóa hóa đơn!');
                            }
                          });
                        }}
                        className="p-1.5 hover:bg-rose-50 rounded-lg text-rose-500 transition-colors cursor-pointer"
                        title="Xóa hóa đơn"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            }) : (
              <div className="px-6 py-12 text-center text-slate-400 text-sm">
                Chưa có hóa đơn nào. Bấm <strong className="text-blue-600">"Chốt số tháng này"</strong> để tạo hóa đơn đầu tiên.
              </div>
            )}
          </div>
        </section>

        {/* Occupancy Breakdown Panel */}
        <section className="lg:col-span-4 bg-white border border-indigo-100/80 rounded-2xl p-5 shadow-[0_2px_16px_rgba(30,58,138,0.04)] space-y-5">
          <div>
            <h2 className="font-display font-bold text-slate-900 text-base">Cơ cấu trạng thái phòng</h2>
            <p className="text-xs text-slate-500 mt-0.5">Tỷ lệ lấp đầy thực tế</p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-slate-500">Tỷ lệ đang thuê</span>
              <span className="text-2xl font-extrabold text-blue-700 tabular-nums">{occupancyRate}%</span>
            </div>
            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
              {rooms.length > 0 && (
                <>
                  <div
                    style={{ width: `${(rentedRoomsCount / rooms.length) * 100}%` }}
                    className="h-full bg-gradient-to-r from-blue-600 to-indigo-500"
                  />
                  <div
                    style={{ width: `${(emptyRoomsCount / rooms.length) * 100}%` }}
                    className="h-full bg-sky-300"
                  />
                  <div
                    style={{ width: `${(repairingRoomsCount / rooms.length) * 100}%` }}
                    className="h-full bg-amber-400"
                  />
                </>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {[
              { status: 'Rented', label: 'Đã thuê', count: rentedRoomsCount, swatch: 'bg-blue-600', text: 'text-blue-700' },
              { status: 'Empty', label: 'Phòng trống', count: emptyRoomsCount, swatch: 'bg-sky-400', text: 'text-sky-700' },
              { status: 'Repairing', label: 'Đang sửa chữa', count: repairingRoomsCount, swatch: 'bg-amber-400', text: 'text-amber-700' },
            ].map((item) => {
              const pct = rooms.length > 0 ? Math.round((item.count / rooms.length) * 100) : 0;
              return (
                <div key={item.status} className="py-3 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${item.swatch}`} />
                    <span className="text-slate-700 font-medium">{item.label}</span>
                  </div>
                  <div className="tabular-nums text-xs sm:text-sm">
                    <span className={`font-bold ${item.text}`}>{item.count}</span>
                    <span className="text-slate-400 ml-1.5">({pct}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <UtilityReadingModal
        isOpen={isReadingModalOpen}
        rooms={rooms}
        onClose={() => setIsReadingModalOpen(false)}
        onInvoiceCreated={(createdInvoice) => {
          setSelectedInvoice(createdInvoice);
          onNotify?.('Đã chốt số và tạo hóa đơn thành công!');
        }}
      />

      <InvoiceDetailModal
        invoice={selectedInvoice}
        rooms={rooms}
        tenants={[]}
        onClose={() => setSelectedInvoice(null)}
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
