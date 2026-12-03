import React, { useState, useEffect } from 'react';
import { firebaseService } from '../firebaseService';
import { Invoice, Expense, formatNumber, Room, Tenant } from '../types';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Clock,
  Plus,
  X,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Eye,
  FileSpreadsheet
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { format, parseISO } from 'date-fns';
import FormattedNumericInput from '../components/FormattedNumericInput';
import ConfirmModal from '../components/ConfirmModal';
import InvoiceDetailModal from '../components/InvoiceDetailModal';
import RoomStatsSection from '../components/RoomStatsSection';
import { exportFullFinanceReport, exportExpensesReport, exportInvoicesReport } from '../utils/exportExcel';

export default function Finance() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'Unpaid' | 'Paid'>('Unpaid');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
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
  const [newExpense, setNewExpense] = useState<Omit<Expense, 'id'>>({
    type: 'Sửa chữa',
    amount: 0,
    date: format(new Date(), 'yyyy-MM-dd'),
    description: ''
  });

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let invoicesLoaded = false;
    let expensesLoaded = false;

    const checkDone = () => {
      if (invoicesLoaded && expensesLoaded) {
        setLoading(false);
      }
    };

    const unsubInvoices = firebaseService.subscribeInvoices((invs) => {
      setInvoices(invs);
      setSelectedInvoice(prev => prev ? invs.find(i => i.id === prev.id) || null : null);
      invoicesLoaded = true;
      checkDone();
    });
    const unsubExpenses = firebaseService.subscribeExpenses((exps) => {
      setExpenses(exps);
      expensesLoaded = true;
      checkDone();
    });
    const unsubRooms = firebaseService.subscribeRooms(setRooms);
    const unsubTenants = firebaseService.subscribeTenants(setTenants);
    return () => {
      unsubInvoices();
      unsubExpenses();
      unsubRooms();
      unsubTenants();
    };
  }, []);

  const totalRevenue = invoices.filter(i => i.status === 'Paid').reduce((acc, i) => acc + i.totalAmount, 0);
  const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
  const totalProfit = totalRevenue - totalExpenses;
  const pendingRevenue = invoices.filter(i => i.status === 'Unpaid').reduce((acc, i) => acc + i.totalAmount, 0);

  const chartData = Array.from({ length: 6 }).map((_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - (5 - i));
    const month = d.getMonth() + 1;
    const year = d.getFullYear();

    const monthRevenue = invoices
      .filter(inv => inv.month === month && inv.year === year && inv.status === 'Paid')
      .reduce((acc, inv) => acc + inv.totalAmount, 0);

    const monthExpenses = expenses
      .filter(exp => {
        const expDate = parseISO(exp.date);
        return expDate.getMonth() + 1 === month && expDate.getFullYear() === year;
      })
      .reduce((acc, exp) => acc + exp.amount, 0);

    return {
      name: `T${month}`,
      revenue: monthRevenue,
      expense: monthExpenses,
      profit: monthRevenue - monthExpenses
    };
  });

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await firebaseService.addExpense(newExpense);
    setIsModalOpen(false);
    setNewExpense({ type: 'Sửa chữa', amount: 0, date: format(new Date(), 'yyyy-MM-dd'), description: '' });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="bg-white border border-indigo-100 rounded-2xl p-5 h-32" />
          ))}
        </div>
        <div className="bg-white border border-indigo-100 rounded-2xl h-80" />
      </div>
    );
  }

  const filteredInvoices = invoices.filter(i => i.status === activeTab);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-600 mb-1">
            Sổ kế toán & Thu chi
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Báo cáo tài chính
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Tổng hợp doanh thu, chi phí vận hành, thống kê điện & tiền phòng từng phòng theo tháng, quý và xuất Excel.
          </p>
        </div>

        <button
          onClick={() => exportFullFinanceReport(invoices, expenses, rooms)}
          className="w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 transition-all cursor-pointer shrink-0 whitespace-nowrap"
        >
          <FileSpreadsheet className="w-4 h-4 shrink-0" />
          <span>Xuất Excel Tài chính tổng hợp</span>
        </button>
      </div>

      {/* Colorful Modern KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
        <div className="bg-white border border-emerald-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(16,185,129,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Doanh thu thực thu</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg sm:text-2xl font-extrabold text-emerald-600 tabular-nums truncate">
            {formatNumber(totalRevenue)}đ
          </p>
          <p className="text-xs text-slate-500 mt-1">Hóa đơn đã thanh toán</p>
        </div>

        <div className="bg-white border border-rose-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(244,63,94,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Tổng chi phí</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg sm:text-2xl font-extrabold text-rose-600 tabular-nums truncate">
            {formatNumber(totalExpenses)}đ
          </p>
          <p className="text-xs text-slate-500 mt-1">Sửa chữa & vận hành</p>
        </div>

        <div className="bg-white border border-blue-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(37,99,235,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Lợi nhuận ròng</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className={`text-lg sm:text-2xl font-extrabold tabular-nums truncate ${totalProfit >= 0 ? 'text-blue-700' : 'text-rose-600'}`}>
            {formatNumber(totalProfit)}đ
          </p>
          <p className="text-xs text-slate-500 mt-1">Thực thu trừ chi phí</p>
        </div>

        <div className="bg-white border border-amber-100/90 rounded-2xl p-4 sm:p-5 shadow-[0_2px_14px_rgba(245,158,11,0.05)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Đang chờ thu</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg sm:text-2xl font-extrabold text-amber-600 tabular-nums truncate">
            {formatNumber(pendingRevenue)}đ
          </p>
          <p className="text-xs text-slate-500 mt-1">Hóa đơn chưa thanh toán</p>
        </div>
      </div>

      {/* Per-Room Electricity & Rent Statistics by Month / Quarter */}
      <RoomStatsSection invoices={invoices} rooms={rooms} />

      {/* Chart & Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 6-Month Bar Chart */}
        <section className="lg:col-span-8 bg-white p-5 rounded-2xl border border-indigo-100/80 shadow-[0_2px_16px_rgba(30,58,138,0.04)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display font-bold text-slate-900 text-base">Biểu đồ thu chi 6 tháng</h2>
              <p className="text-xs text-slate-500 mt-0.5">So sánh doanh thu đã thu và chi phí phát sinh theo tháng</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
                Doanh thu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                Chi phí
              </span>
            </div>
          </div>

          <div className="h-64 sm:h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748B', fontWeight: 500 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B', fontWeight: 500 }} tickFormatter={(v) => `${v / 1000000}M`} />
                <Tooltip
                  cursor={{ fill: '#EFF6FF' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #DBEAFE',
                    boxShadow: '0 8px 24px rgb(37 99 235 / 0.12)',
                    fontSize: '12px',
                    fontWeight: 600
                  }}
                  formatter={(v: number) => [`${formatNumber(v)}đ`]}
                />
                <Bar dataKey="revenue" name="Doanh thu" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Bar dataKey="expense" name="Chi phí" fill="#F43F5E" radius={[6, 6, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Expenses List */}
        <section className="lg:col-span-4 bg-white rounded-2xl border border-indigo-100/80 shadow-[0_2px_16px_rgba(30,58,138,0.04)] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-slate-900 text-base">Chi phí phát sinh</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{expenses.length} khoản chi</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => exportExpensesReport(expenses)}
                className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                title="Xuất Excel danh sách chi phí"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                onClick={() => setIsModalOpen(true)}
                className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                title="Thêm chi phí mới"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[340px] divide-y divide-slate-100">
            {expenses.length > 0 ? expenses.map((expense) => (
              <div key={expense.id} className="px-5 py-3.5 hover:bg-blue-50/30 transition-colors">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-xs font-semibold text-indigo-600">
                    {expense.type} <span className="text-slate-400 font-normal">· {format(parseISO(expense.date), 'dd/MM/yyyy')}</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-bold tabular-nums text-rose-600 text-sm">
                      -{formatNumber(expense.amount)}đ
                    </span>
                    <button
                      onClick={() => {
                        setConfirmConfig({
                          isOpen: true,
                          title: 'Xác nhận xóa',
                          message: 'Xóa chi phí này?',
                          onConfirm: async () => {
                            await firebaseService.deleteExpense(expense.id!);
                          }
                        });
                      }}
                      className="p-1 hover:bg-rose-50 rounded-lg text-rose-500 cursor-pointer"
                      title="Xóa chi phí"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 mt-1">{expense.description}</p>
              </div>
            )) : (
              <div className="p-8 text-center text-slate-400 text-sm">Chưa có chi phí phát sinh nào.</div>
            )}
          </div>
        </section>
      </div>

      {/* Invoices Ledger */}
      <section className="bg-white rounded-2xl border border-indigo-100/80 shadow-[0_2px_16px_rgba(30,58,138,0.04)] overflow-hidden">
        <div className="px-5 pt-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Underline Tab Bar */}
          <div className="flex items-center gap-6">
            <button
              onClick={() => setActiveTab('Unpaid')}
              className={`relative pb-3.5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'Unpaid' ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Chưa thu ({invoices.filter(i => i.status === 'Unpaid').length})
              {activeTab === 'Unpaid' && <span className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-t-full bg-gradient-to-r from-blue-600 to-indigo-600" />}
            </button>
            <button
              onClick={() => setActiveTab('Paid')}
              className={`relative pb-3.5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'Paid' ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Đã thu ({invoices.filter(i => i.status === 'Paid').length})
              {activeTab === 'Paid' && <span className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-t-full bg-gradient-to-r from-blue-600 to-indigo-600" />}
            </button>
          </div>

          {/* Summary & Export Controls */}
          <div className="flex flex-wrap items-center gap-2.5 pb-3.5 lg:pb-3">
            <span className={`text-xs font-bold tabular-nums mr-1 ${
              activeTab === 'Unpaid' ? 'text-amber-600' : 'text-emerald-600'
            }`}>
              {activeTab === 'Unpaid'
                ? `Tổng cần thu: ${formatNumber(pendingRevenue)}đ`
                : `Tổng đã thu: ${formatNumber(totalRevenue)}đ`}
            </span>

            <button
              onClick={() => exportInvoicesReport(invoices, rooms, activeTab)}
              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title={`Xuất Excel hóa đơn ${activeTab === 'Paid' ? 'Đã thu' : 'Chưa thu'}`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Xuất Excel ({activeTab === 'Paid' ? 'Đã thu' : 'Chưa thu'})</span>
            </button>
            <button
              onClick={() => exportInvoicesReport(invoices, rooms, 'All')}
              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Xuất Excel toàn bộ hóa đơn"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Tất cả HĐ</span>
            </button>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-100">
                <th className="px-5 py-3.5 text-xs font-semibold text-slate-500">Phòng & Người thuê</th>
                <th className="px-5 py-3.5 text-xs font-semibold text-slate-500">Kỳ thanh toán</th>
                <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 text-right">Tổng tiền</th>
                <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredInvoices.map((invoice) => {
                const room = rooms.find(r => r.id === invoice.roomId);
                return (
                  <tr
                    key={invoice.id}
                    onClick={() => setSelectedInvoice(invoice)}
                    className="hover:bg-blue-50/40 transition-colors cursor-pointer group"
                  >
                    <td className="px-5 py-3.5 font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                      Phòng {room?.name || '...'}{invoice.tenantName ? ` · ${invoice.tenantName}` : ''}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                      Tháng {invoice.month}/{invoice.year}
                    </td>
                    <td className={`px-5 py-3.5 font-bold tabular-nums text-right ${
                      activeTab === 'Paid' ? 'text-emerald-600' : 'text-amber-600'
                    }`}>
                      {formatNumber(invoice.totalAmount)}đ
                    </td>
                    <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedInvoice(invoice)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 text-blue-700 rounded-xl hover:bg-blue-100 transition-colors text-xs font-semibold cursor-pointer"
                          title="Xem chi tiết hóa đơn"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Chi tiết</span>
                        </button>
                        {activeTab === 'Unpaid' ? (
                          <button
                            onClick={() => {
                              setConfirmConfig({
                                isOpen: true,
                                title: 'Xác nhận thu tiền',
                                message: 'Xác nhận đã thu tiền cho hóa đơn này?',
                                onConfirm: async () => {
                                  await firebaseService.updateInvoiceStatus(invoice.id!, 'Paid');
                                }
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-700 rounded-xl hover:bg-emerald-100 transition-colors text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Đã thu</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setConfirmConfig({
                                isOpen: true,
                                title: 'Hoàn tác thanh toán',
                                message: 'Chuyển hóa đơn này về trạng thái chưa thanh toán?',
                                onConfirm: async () => {
                                  await firebaseService.updateInvoiceStatus(invoice.id!, 'Unpaid');
                                }
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 text-amber-700 rounded-xl hover:bg-amber-100 transition-colors text-xs font-semibold cursor-pointer"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Hoàn tác</span>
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
                              }
                            });
                          }}
                          className="p-1.5 hover:bg-rose-50 rounded-xl text-rose-500 cursor-pointer"
                          title="Xóa hóa đơn"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredInvoices.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-10 text-center text-slate-400 text-sm">
                    {activeTab === 'Unpaid' ? 'Tất cả hóa đơn đã được thanh toán.' : 'Chưa có hóa đơn nào đã thanh toán.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile List View */}
        <div className="md:hidden divide-y divide-slate-100">
          {filteredInvoices.map((invoice) => {
            const room = rooms.find(r => r.id === invoice.roomId);
            return (
              <div
                key={invoice.id}
                onClick={() => setSelectedInvoice(invoice)}
                className="p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-blue-50/40"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    Phòng {room?.name || '...'}{invoice.tenantName ? ` · ${invoice.tenantName}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    Tháng {invoice.month}/{invoice.year}
                  </p>
                  <p className={`text-sm font-bold tabular-nums mt-1 ${
                    activeTab === 'Paid' ? 'text-emerald-600' : 'text-amber-600'
                  }`}>
                    {formatNumber(invoice.totalAmount)}đ
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => setSelectedInvoice(invoice)}
                    className="p-2 bg-blue-50 text-blue-700 rounded-xl"
                    title="Xem chi tiết"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  {activeTab === 'Unpaid' ? (
                    <button
                      onClick={() => {
                        setConfirmConfig({
                          isOpen: true,
                          title: 'Xác nhận thu tiền',
                          message: 'Xác nhận đã thu tiền cho hóa đơn này?',
                          onConfirm: async () => {
                            await firebaseService.updateInvoiceStatus(invoice.id!, 'Paid');
                          }
                        });
                      }}
                      className="p-2 bg-emerald-50 text-emerald-700 rounded-xl"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setConfirmConfig({
                          isOpen: true,
                          title: 'Hoàn tác thanh toán',
                          message: 'Chuyển hóa đơn này về trạng thái chưa thanh toán?',
                          onConfirm: async () => {
                            await firebaseService.updateInvoiceStatus(invoice.id!, 'Unpaid');
                          }
                        });
                      }}
                      className="p-2 bg-amber-50 text-amber-700 rounded-xl"
                    >
                      <AlertTriangle className="w-4 h-4" />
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
                        }
                      });
                    }}
                    className="p-2 bg-rose-50 text-rose-600 rounded-xl"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
          {filteredInvoices.length === 0 && (
            <div className="p-8 text-center text-slate-400 text-sm">
              {activeTab === 'Unpaid' ? 'Tất cả hóa đơn đã được thanh toán.' : 'Chưa có hóa đơn nào đã thanh toán.'}
            </div>
          )}
        </div>
      </section>

      {/* Expense Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4">
          <div onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs" />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-indigo-100 max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-indigo-100/80 flex justify-between items-center bg-gradient-to-r from-blue-50/80 to-indigo-50/50">
              <h3 className="text-base font-bold text-slate-900">Thêm chi phí mới</h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1.5 hover:bg-white/80 rounded-xl text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddExpense} className="p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Loại chi phí</label>
                <select
                  value={newExpense.type}
                  onChange={(e) => setNewExpense({ ...newExpense, type: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium text-slate-900 text-sm"
                >
                  <option value="Sửa chữa">Sửa chữa</option>
                  <option value="Vệ sinh">Vệ sinh</option>
                  <option value="Thuế">Thuế</option>
                  <option value="Khác">Khác</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Số tiền (đ)</label>
                <FormattedNumericInput
                  value={newExpense.amount}
                  onChange={(val) => setNewExpense({ ...newExpense, amount: val })}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-semibold tabular-nums text-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ngày chi</label>
                <input
                  required
                  type="date"
                  value={newExpense.date}
                  onChange={(e) => setNewExpense({ ...newExpense, date: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 tabular-nums text-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Mô tả</label>
                <textarea
                  required
                  value={newExpense.description}
                  onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50/60 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 h-20 resize-none text-slate-900 text-sm"
                  placeholder="VD: Thay bóng đèn hành lang..."
                />
              </div>
              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 text-sm cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 shadow-md shadow-blue-600/20 transition-all text-sm cursor-pointer"
                >
                  Lưu chi phí
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <InvoiceDetailModal
        invoice={selectedInvoice}
        rooms={rooms}
        tenants={tenants}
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
