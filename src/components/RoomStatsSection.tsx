import React, { useState, useMemo, useEffect } from 'react';
import { Invoice, Room, formatNumber, naturalCompare } from '../types';
import {
  Zap,
  Home,
  Calendar,
  FileSpreadsheet,
  ChevronDown,
  ChevronRight,
  BarChart3,
  Layers
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { exportRoomElectricityRentReport } from '../utils/exportExcel';

interface RoomStatsSectionProps {
  invoices: Invoice[];
  rooms: Room[];
}

type PeriodMode = 'month' | 'quarter';
type StatusFilter = 'All' | 'Paid' | 'Unpaid';

const QUARTER_OPTIONS = [
  { value: 1, label: 'Quý 1 (T1 – T3)', shortLabel: 'Q1', months: [1, 2, 3] },
  { value: 2, label: 'Quý 2 (T4 – T6)', shortLabel: 'Q2', months: [4, 5, 6] },
  { value: 3, label: 'Quý 3 (T7 – T9)', shortLabel: 'Q3', months: [7, 8, 9] },
  { value: 4, label: 'Quý 4 (T10 – T12)', shortLabel: 'Q4', months: [10, 11, 12] },
];

export default function RoomStatsSection({ invoices, rooms }: RoomStatsSectionProps) {
  const now = new Date();
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedQuarter, setSelectedQuarter] = useState<number>(Math.ceil((now.getMonth() + 1) / 3));
  const [selectedRoomId, setSelectedRoomId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [expandedRoomIds, setExpandedRoomIds] = useState<Record<string, boolean>>({});
  const [hasInitializedPeriod, setHasInitializedPeriod] = useState(false);

  // Auto-select latest period that actually has invoices on first data load
  useEffect(() => {
    if (hasInitializedPeriod || invoices.length === 0) return;
    let latestYear = invoices[0].year;
    let latestMonth = invoices[0].month;
    invoices.forEach((inv) => {
      if (inv.year > latestYear || (inv.year === latestYear && inv.month > latestMonth)) {
        latestYear = inv.year;
        latestMonth = inv.month;
      }
    });
    setSelectedYear(latestYear);
    setSelectedMonth(latestMonth);
    setSelectedQuarter(Math.ceil(latestMonth / 3));
    setHasInitializedPeriod(true);
  }, [invoices, hasInitializedPeriod]);

  // Available years sorted descending
  const availableYears = useMemo(() => {
    const years = new Set<number>([now.getFullYear()]);
    invoices.forEach((inv) => {
      if (inv.year) years.add(inv.year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [invoices]);

  // Unified room directory (active rooms + any roomId referenced in historical invoices)
  const roomList = useMemo(() => {
    const map = new Map<string, { id: string; name: string; tenantName?: string; status?: Room['status'] }>();
    rooms.forEach((r) => {
      if (r.id) {
        map.set(r.id, {
          id: r.id,
          name: r.name,
          tenantName: r.tenantName,
          status: r.status,
        });
      }
    });
    invoices.forEach((inv) => {
      if (!map.has(inv.roomId)) {
        map.set(inv.roomId, {
          id: inv.roomId,
          name: inv.roomId.slice(0, 6),
          tenantName: inv.tenantName,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => naturalCompare(a.name, b.name));
  }, [rooms, invoices]);

  // Invoices filtered by status & year
  const yearInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (inv.year !== selectedYear) return false;
      if (statusFilter !== 'All' && inv.status !== statusFilter) return false;
      return true;
    });
  }, [invoices, selectedYear, statusFilter]);

  const currentQuarterMeta = QUARTER_OPTIONS.find((q) => q.value === selectedQuarter) || QUARTER_OPTIONS[0];

  // Mode 1: All rooms in selected Month or Quarter
  const perRoomRows = useMemo(() => {
    if (selectedRoomId !== 'all') return [];
    const targetMonths = periodMode === 'month' ? [selectedMonth] : currentQuarterMeta.months;

    return roomList.map((room) => {
      const matched = yearInvoices.filter(
        (inv) => inv.roomId === room.id && targetMonths.includes(inv.month)
      );
      const rentCost = matched.reduce((acc, i) => acc + (i.rentCost || 0), 0);
      const electricityCost = matched.reduce((acc, i) => acc + (i.electricityCost || 0), 0);
      const electricityUsage = matched.reduce((acc, i) => acc + (i.electricityUsage || 0), 0);
      const totalRentElec = rentCost + electricityCost;
      const monthCount = new Set(matched.map((i) => i.month)).size;
      const allPaid = matched.length > 0 && matched.every((i) => i.status === 'Paid');
      const hasUnpaid = matched.some((i) => i.status === 'Unpaid');

      const monthlyBreakdown = targetMonths.map((m) => {
        const mInvs = matched.filter((i) => i.month === m);
        return {
          month: m,
          hasInvoice: mInvs.length > 0,
          rentCost: mInvs.reduce((acc, i) => acc + (i.rentCost || 0), 0),
          electricityCost: mInvs.reduce((acc, i) => acc + (i.electricityCost || 0), 0),
          electricityUsage: mInvs.reduce((acc, i) => acc + (i.electricityUsage || 0), 0),
          allPaid: mInvs.length > 0 && mInvs.every((i) => i.status === 'Paid'),
        };
      });

      return {
        roomId: room.id,
        roomName: room.name,
        shortLabel: `P.${room.name}`,
        tenantName: matched[0]?.tenantName || room.tenantName || '',
        hasInvoice: matched.length > 0,
        monthCount,
        rentCost,
        electricityCost,
        electricityUsage,
        totalRentElec,
        statusLabel:
          matched.length === 0
            ? 'Chưa chốt'
            : allPaid
            ? 'Đã thu'
            : hasUnpaid && matched.some((i) => i.status === 'Paid')
            ? 'Thu một phần'
            : 'Chưa thu',
        statusTone:
          matched.length === 0
            ? 'muted'
            : allPaid
            ? 'paid'
            : 'unpaid',
        monthlyBreakdown,
      };
    });
  }, [selectedRoomId, periodMode, selectedMonth, currentQuarterMeta, roomList, yearInvoices]);

  // Mode 2: Single room across 12 Months or 4 Quarters of selected Year
  const singleRoomPeriodRows = useMemo(() => {
    if (selectedRoomId === 'all') return [];
    if (periodMode === 'month') {
      return Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        const matched = yearInvoices.filter((i) => i.roomId === selectedRoomId && i.month === m);
        const rentCost = matched.reduce((acc, i) => acc + (i.rentCost || 0), 0);
        const electricityCost = matched.reduce((acc, i) => acc + (i.electricityCost || 0), 0);
        const electricityUsage = matched.reduce((acc, i) => acc + (i.electricityUsage || 0), 0);
        const allPaid = matched.length > 0 && matched.every((i) => i.status === 'Paid');

        return {
          key: `M${m}`,
          label: `Tháng ${m}/${selectedYear}`,
          shortLabel: `T${m}`,
          subLabel: `Quý ${Math.ceil(m / 3)}`,
          hasInvoice: matched.length > 0,
          monthCount: matched.length > 0 ? 1 : 0,
          rentCost,
          electricityCost,
          electricityUsage,
          totalRentElec: rentCost + electricityCost,
          statusLabel: matched.length === 0 ? 'Chưa chốt' : allPaid ? 'Đã thu' : 'Chưa thu',
          statusTone: matched.length === 0 ? 'muted' : allPaid ? 'paid' : 'unpaid',
        };
      });
    } else {
      return QUARTER_OPTIONS.map((q) => {
        const matched = yearInvoices.filter(
          (i) => i.roomId === selectedRoomId && q.months.includes(i.month)
        );
        const rentCost = matched.reduce((acc, i) => acc + (i.rentCost || 0), 0);
        const electricityCost = matched.reduce((acc, i) => acc + (i.electricityCost || 0), 0);
        const electricityUsage = matched.reduce((acc, i) => acc + (i.electricityUsage || 0), 0);
        const monthCount = new Set(matched.map((i) => i.month)).size;
        const allPaid = matched.length > 0 && matched.every((i) => i.status === 'Paid');

        return {
          key: `Q${q.value}`,
          label: `${q.label} · ${selectedYear}`,
          shortLabel: q.shortLabel,
          subLabel: `${monthCount}/3 tháng có HĐ`,
          hasInvoice: matched.length > 0,
          monthCount,
          rentCost,
          electricityCost,
          electricityUsage,
          totalRentElec: rentCost + electricityCost,
          statusLabel:
            matched.length === 0
              ? 'Chưa chốt'
              : allPaid
              ? 'Đã thu'
              : matched.some((i) => i.status === 'Paid')
              ? 'Thu một phần'
              : 'Chưa thu',
          statusTone: matched.length === 0 ? 'muted' : allPaid ? 'paid' : 'unpaid',
        };
      });
    }
  }, [selectedRoomId, periodMode, selectedYear, yearInvoices]);

  // Totals for KPI strip
  const summaryTotals = useMemo(() => {
    const source = selectedRoomId === 'all' ? perRoomRows : singleRoomPeriodRows;
    const totalRent = source.reduce((acc, r) => acc + r.rentCost, 0);
    const totalElec = source.reduce((acc, r) => acc + r.electricityCost, 0);
    const totalKwh = source.reduce((acc, r) => acc + r.electricityUsage, 0);
    const activeCount = source.filter((r) => r.hasInvoice).length;
    return {
      totalRent,
      totalElec,
      totalKwh,
      totalCombined: totalRent + totalElec,
      activeCount,
    };
  }, [selectedRoomId, perRoomRows, singleRoomPeriodRows]);

  // Chart data
  const chartData = useMemo(() => {
    if (selectedRoomId === 'all') {
      return perRoomRows.map((r) => ({
        name: r.shortLabel,
        fullName: `Phòng ${r.roomName}`,
        rentCost: r.rentCost,
        electricityCost: r.electricityCost,
        electricityUsage: r.electricityUsage,
      }));
    }
    return singleRoomPeriodRows.map((r) => ({
      name: r.shortLabel,
      fullName: r.label,
      rentCost: r.rentCost,
      electricityCost: r.electricityCost,
      electricityUsage: r.electricityUsage,
    }));
  }, [selectedRoomId, perRoomRows, singleRoomPeriodRows]);

  const selectedRoomObj = roomList.find((r) => r.id === selectedRoomId);

  const periodHeading = useMemo(() => {
    if (selectedRoomId !== 'all' && selectedRoomObj) {
      return `Phòng ${selectedRoomObj.name} · ${
        periodMode === 'month' ? `12 tháng năm ${selectedYear}` : `4 quý năm ${selectedYear}`
      }`;
    }
    return periodMode === 'month'
      ? `Tất cả phòng · Tháng ${selectedMonth}/${selectedYear}`
      : `Tất cả phòng · ${currentQuarterMeta.label} năm ${selectedYear}`;
  }, [selectedRoomId, selectedRoomObj, periodMode, selectedYear, selectedMonth, currentQuarterMeta]);

  const toggleExpandRoom = (roomId: string) => {
    setExpandedRoomIds((prev) => ({ ...prev, [roomId]: !prev[roomId] }));
  };

  const hasAnyChartValue = chartData.some((d) => d.rentCost > 0 || d.electricityCost > 0);

  return (
    <section className="bg-white rounded-2xl border border-indigo-100/80 shadow-[0_2px_16px_rgba(30,58,138,0.04)] overflow-hidden">
      {/* Header + Controls */}
      <div className="p-5 border-b border-slate-100 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-slate-900 text-base sm:text-lg tracking-tight">
                Thống kê tiền điện & tiền phòng theo phòng
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {periodHeading}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Mode Toggle: Theo tháng / Theo quý */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setPeriodMode('month')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  periodMode === 'month'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Theo tháng
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('quarter')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  periodMode === 'quarter'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Theo quý
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                exportRoomElectricityRentReport(invoices, rooms, {
                  periodMode,
                  year: selectedYear,
                  month: selectedMonth,
                  quarter: selectedQuarter,
                  roomId: selectedRoomId,
                  statusFilter,
                })
              }
              className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Xuất Excel thống kê tiền điện & tiền phòng"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Xuất Excel</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Room Selector */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Phạm vi phòng</label>
            <select
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-xs sm:text-sm font-medium text-slate-800 cursor-pointer"
            >
              <option value="all">Tất cả phòng ({roomList.length})</option>
              {roomList.map((room) => (
                <option key={room.id} value={room.id}>
                  Phòng {room.name}{room.tenantName ? ` · ${room.tenantName}` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Year Selector */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Năm</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-xs sm:text-sm font-medium text-slate-800 tabular-nums cursor-pointer"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>
          </div>

          {/* Month or Quarter Selector (shown when viewing all rooms) */}
          {selectedRoomId === 'all' ? (
            periodMode === 'month' ? (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tháng</label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-xs sm:text-sm font-medium text-slate-800 tabular-nums cursor-pointer"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      Tháng {m}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Quý</label>
                <select
                  value={selectedQuarter}
                  onChange={(e) => setSelectedQuarter(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-xs sm:text-sm font-medium text-slate-800 cursor-pointer"
                >
                  {QUARTER_OPTIONS.map((q) => (
                    <option key={q.value} value={q.value}>
                      {q.label}
                    </option>
                  ))}
                </select>
              </div>
            )
          ) : (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Chu kỳ hiển thị</label>
              <div className="w-full px-3 py-2 border border-indigo-100 bg-indigo-50/50 rounded-xl text-xs sm:text-sm font-semibold text-indigo-700 flex items-center gap-1.5 truncate">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {periodMode === 'month' ? 'Cả 12 tháng' : 'Cả 4 quý'}
                </span>
              </div>
            </div>
          )}

          {/* Payment Status Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Trạng thái HĐ</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="w-full px-3 py-2 border border-slate-200 bg-slate-50/70 focus:bg-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 text-xs sm:text-sm font-medium text-slate-800 cursor-pointer"
            >
              <option value="All">Tất cả hóa đơn</option>
              <option value="Paid">Chỉ hóa đơn đã thu</option>
              <option value="Unpaid">Chỉ hóa đơn chưa thu</option>
            </select>
          </div>
        </div>
      </div>

      {/* Unified Summary Strip (Flat Surface, Hairline Dividers, Zero Nested Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-indigo-100/80 bg-gradient-to-r from-blue-50/40 via-white to-amber-50/35 border-b border-slate-100">
        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">Tổng tiền phòng</p>
            <p className="text-lg sm:text-xl font-extrabold text-blue-700 tabular-nums mt-0.5">
              {formatNumber(summaryTotals.totalRent)}đ
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {selectedRoomId === 'all'
                ? `${summaryTotals.activeCount}/${roomList.length} phòng có hóa đơn`
                : `${summaryTotals.activeCount} ${periodMode === 'month' ? 'tháng' : 'quý'} có hóa đơn`}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-100/70 text-blue-600 flex items-center justify-center shrink-0">
            <Home className="w-4 h-4" />
          </div>
        </div>

        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">Tổng tiền điện</p>
            <p className="text-lg sm:text-xl font-extrabold text-amber-600 tabular-nums mt-0.5">
              {formatNumber(summaryTotals.totalElec)}đ
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              Sản lượng: {formatNumber(summaryTotals.totalKwh)} kWh
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-100/70 text-amber-600 flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </div>
        </div>

        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">Tổng Phòng + Điện</p>
            <p className="text-lg sm:text-xl font-extrabold text-indigo-700 tabular-nums mt-0.5">
              {formatNumber(summaryTotals.totalCombined)}đ
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {summaryTotals.totalCombined > 0
                ? `Điện chiếm ${Math.round((summaryTotals.totalElec / summaryTotals.totalCombined) * 100)}% tổng 2 khoản`
                : 'Chưa có phát sinh trong kỳ'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-100/70 text-indigo-600 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Comparison Bar Chart */}
      <div className="p-5 border-b border-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-bold text-slate-800">
            {selectedRoomId === 'all'
              ? 'Biểu đồ so sánh tiền phòng & tiền điện theo từng phòng'
              : `Biểu đồ biến động tiền phòng & tiền điện (${periodMode === 'month' ? 'theo tháng' : 'theo quý'})`}
          </h3>
          <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
              Tiền phòng
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
              Tiền điện
            </span>
          </div>
        </div>

        {hasAnyChartValue ? (
          <div className="h-60 sm:h-68 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#64748B', fontWeight: 500 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#64748B', fontWeight: 500 }}
                  tickFormatter={(v) =>
                    v >= 1000000
                      ? `${(v / 1000000).toFixed(v % 1000000 === 0 ? 0 : 1)}M`
                      : v >= 1000
                      ? `${Math.round(v / 1000)}k`
                      : `${v}`
                  }
                />
                <Tooltip
                  cursor={{ fill: '#EFF6FF' }}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #DBEAFE',
                    boxShadow: '0 8px 24px rgb(37 99 235 / 0.12)',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                  formatter={(value: number, name: string, item: any) => {
                    if (name === 'Tiền điện' && item?.payload?.electricityUsage > 0) {
                      return [`${formatNumber(value)}đ (${formatNumber(item.payload.electricityUsage)} kWh)`, name];
                    }
                    return [`${formatNumber(value)}đ`, name];
                  }}
                />
                <Bar dataKey="rentCost" name="Tiền phòng" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="electricityCost" name="Tiền điện" fill="#F59E0B" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-44 flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 px-4">
            <p className="text-sm font-semibold text-slate-600">Chưa có dữ liệu hóa đơn trong kỳ đang chọn</p>
            <p className="text-xs text-slate-400 mt-1">
              Hãy chọn tháng, quý hoặc năm khác, hoặc chốt số điện nước để xem thống kê chi tiết.
            </p>
          </div>
        )}
      </div>

      {/* Detailed Data Table (Desktop) */}
      {selectedRoomId === 'all' ? (
        <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100">
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500">Phòng</th>
                  {periodMode === 'quarter' && (
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 text-center">Số tháng</th>
                  )}
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 text-right">Tiền phòng</th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 text-right">Điện (kWh)</th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 text-right">Tiền điện</th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 text-right">Tổng (Phòng + Điện)</th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {perRoomRows.map((row) => {
                  const isExpanded = !!expandedRoomIds[row.roomId];
                  return (
                    <React.Fragment key={row.roomId}>
                      <tr
                        onClick={() =>
                          periodMode === 'quarter'
                            ? toggleExpandRoom(row.roomId)
                            : setSelectedRoomId(row.roomId)
                        }
                        className="hover:bg-blue-50/40 transition-colors cursor-pointer group"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            {periodMode === 'quarter' && (
                              <span className="text-slate-400 group-hover:text-blue-600 transition-colors">
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </span>
                            )}
                            <div>
                              <span className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                                Phòng {row.roomName}
                              </span>
                              {row.tenantName && (
                                <span className="text-xs text-slate-500 ml-1.5">· {row.tenantName}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        {periodMode === 'quarter' && (
                          <td className="px-4 py-3.5 text-center text-xs font-semibold text-slate-600 tabular-nums">
                            {row.monthCount}/3 tháng
                          </td>
                        )}
                        <td className="px-4 py-3.5 text-right font-semibold text-blue-700 tabular-nums">
                          {row.rentCost > 0 ? `${formatNumber(row.rentCost)}đ` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-600 tabular-nums">
                          {row.electricityUsage > 0 ? `${formatNumber(row.electricityUsage)} kWh` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-amber-600 tabular-nums">
                          {row.electricityCost > 0 ? `${formatNumber(row.electricityCost)}đ` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-slate-900 tabular-nums">
                          {row.totalRentElec > 0 ? `${formatNumber(row.totalRentElec)}đ` : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <span
                            className={`text-xs font-semibold ${
                              row.statusTone === 'paid'
                                ? 'text-emerald-600'
                                : row.statusTone === 'unpaid'
                                ? 'text-amber-600'
                                : 'text-slate-400'
                            }`}
                          >
                            {row.statusLabel}
                          </span>
                        </td>
                      </tr>

                      {/* Expandable 3-month breakdown inside Quarter mode */}
                      {periodMode === 'quarter' && isExpanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={7} className="px-8 py-3">
                            <div className="grid grid-cols-3 gap-4 divide-x divide-slate-200/80">
                              {row.monthlyBreakdown.map((mItem) => (
                                <div key={mItem.month} className="pl-4 first:pl-0">
                                  <div className="flex items-center justify-between text-xs mb-1">
                                    <span className="font-bold text-slate-700 tabular-nums">
                                      Tháng {mItem.month}/{selectedYear}
                                    </span>
                                    <span
                                      className={`font-semibold ${
                                        !mItem.hasInvoice
                                          ? 'text-slate-400'
                                          : mItem.allPaid
                                          ? 'text-emerald-600'
                                          : 'text-amber-600'
                                      }`}
                                    >
                                      {!mItem.hasInvoice ? 'Chưa chốt' : mItem.allPaid ? 'Đã thu' : 'Chưa thu'}
                                    </span>
                                  </div>
                                  <div className="space-y-0.5 text-xs tabular-nums">
                                    <div className="flex justify-between text-slate-600">
                                      <span>Tiền phòng:</span>
                                      <span className="font-semibold text-blue-700">
                                        {mItem.rentCost > 0 ? `${formatNumber(mItem.rentCost)}đ` : '—'}
                                      </span>
                                    </div>
                                    <div className="flex justify-between text-slate-600">
                                      <span>
                                        Tiền điện{mItem.electricityUsage > 0 ? ` (${formatNumber(mItem.electricityUsage)} kWh)` : ''}:
                                      </span>
                                      <span className="font-semibold text-amber-600">
                                        {mItem.electricityCost > 0 ? `${formatNumber(mItem.electricityCost)}đ` : '—'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}

                {perRoomRows.length === 0 ? (
                  <tr>
                    <td colSpan={periodMode === 'quarter' ? 7 : 6} className="px-6 py-10 text-center text-slate-400 text-sm">
                      Chưa có danh sách phòng để thống kê.
                    </td>
                  </tr>
                ) : (
                  <tr className="bg-blue-50/50 border-t-2 border-indigo-100 font-bold text-sm">
                    <td className="px-5 py-3.5 text-slate-900">TỔNG CỘNG ({perRoomRows.length} phòng)</td>
                    {periodMode === 'quarter' && <td className="px-4 py-3.5" />}
                    <td className="px-4 py-3.5 text-right text-blue-700 tabular-nums">
                      {formatNumber(summaryTotals.totalRent)}đ
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-700 tabular-nums">
                      {formatNumber(summaryTotals.totalKwh)} kWh
                    </td>
                    <td className="px-4 py-3.5 text-right text-amber-600 tabular-nums">
                      {formatNumber(summaryTotals.totalElec)}đ
                    </td>
                    <td className="px-4 py-3.5 text-right text-indigo-700 tabular-nums">
                      {formatNumber(summaryTotals.totalCombined)}đ
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs font-medium text-slate-500">
                      {periodMode === 'quarter' ? 'Nhấn phòng để xem 3 tháng' : 'Nhấn phòng để xem cả năm'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile List View - All Rooms */}
          <div className="md:hidden divide-y divide-slate-100">
            {perRoomRows.map((row) => {
              const isExpanded = !!expandedRoomIds[row.roomId];
              return (
                <div key={row.roomId} className="p-4">
                  <div
                    onClick={() =>
                      periodMode === 'quarter'
                        ? toggleExpandRoom(row.roomId)
                        : setSelectedRoomId(row.roomId)
                    }
                    className="cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {periodMode === 'quarter' && (
                          <span className="text-slate-400 shrink-0">
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </span>
                        )}
                        <p className="text-sm font-bold text-slate-900 truncate">
                          Phòng {row.roomName}
                          {row.tenantName && (
                            <span className="font-normal text-slate-500"> · {row.tenantName}</span>
                          )}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          row.statusTone === 'paid'
                            ? 'text-emerald-600'
                            : row.statusTone === 'unpaid'
                            ? 'text-amber-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.statusLabel}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mt-2.5 text-xs tabular-nums">
                      <div>
                        <span className="text-slate-400 block">Tiền phòng</span>
                        <span className="font-semibold text-blue-700">
                          {row.rentCost > 0 ? `${formatNumber(row.rentCost)}đ` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">
                          Tiền điện{row.electricityUsage > 0 ? ` (${formatNumber(row.electricityUsage)} kWh)` : ''}
                        </span>
                        <span className="font-semibold text-amber-600">
                          {row.electricityCost > 0 ? `${formatNumber(row.electricityCost)}đ` : '—'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-400 block">Tổng 2 khoản</span>
                        <span className="font-bold text-slate-900">
                          {row.totalRentElec > 0 ? `${formatNumber(row.totalRentElec)}đ` : '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {periodMode === 'quarter' && isExpanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                      {row.monthlyBreakdown.map((mItem) => (
                        <div key={mItem.month} className="flex items-center justify-between text-xs tabular-nums">
                          <span className="font-semibold text-slate-700">T{mItem.month}/{selectedYear}</span>
                          <div className="flex items-center gap-3">
                            <span className="text-blue-700 font-medium">
                              Phòng: {mItem.rentCost > 0 ? `${formatNumber(mItem.rentCost)}đ` : '—'}
                            </span>
                            <span className="text-amber-600 font-medium">
                              Điện: {mItem.electricityCost > 0 ? `${formatNumber(mItem.electricityCost)}đ` : '—'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {perRoomRows.length === 0 && (
              <div className="p-8 text-center text-slate-400 text-sm">Chưa có danh sách phòng để thống kê.</div>
            )}
          </div>
        </>
      ) : (
        /* Single-Room Monthly / Quarterly Breakdown */
        <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100">
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500">
                    {periodMode === 'month' ? 'Tháng' : 'Quý'}
                  </th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 text-right">Tiền phòng</th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 text-right">Điện (kWh)</th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 text-right">Tiền điện</th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 text-right">Tổng (Phòng + Điện)</th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {singleRoomPeriodRows.map((row) => (
                  <tr key={row.key} className="hover:bg-blue-50/35 transition-colors">
                    <td className="px-5 py-3.5">
                      <span className="font-semibold text-slate-900 tabular-nums">{row.label}</span>
                      <span className="text-xs text-slate-400 ml-2">· {row.subLabel}</span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-blue-700 tabular-nums">
                      {row.rentCost > 0 ? `${formatNumber(row.rentCost)}đ` : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-600 tabular-nums">
                      {row.electricityUsage > 0 ? `${formatNumber(row.electricityUsage)} kWh` : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-amber-600 tabular-nums">
                      {row.electricityCost > 0 ? `${formatNumber(row.electricityCost)}đ` : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-900 tabular-nums">
                      {row.totalRentElec > 0 ? `${formatNumber(row.totalRentElec)}đ` : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <span
                        className={`text-xs font-semibold ${
                          row.statusTone === 'paid'
                            ? 'text-emerald-600'
                            : row.statusTone === 'unpaid'
                            ? 'text-amber-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.statusLabel}
                      </span>
                    </td>
                  </tr>
                ))}

                <tr className="bg-blue-50/50 border-t-2 border-indigo-100 font-bold text-sm">
                  <td className="px-5 py-3.5 text-slate-900">
                    TỔNG NĂM {selectedYear} · Phòng {selectedRoomObj?.name}
                  </td>
                  <td className="px-4 py-3.5 text-right text-blue-700 tabular-nums">
                    {formatNumber(summaryTotals.totalRent)}đ
                  </td>
                  <td className="px-4 py-3.5 text-right text-slate-700 tabular-nums">
                    {formatNumber(summaryTotals.totalKwh)} kWh
                  </td>
                  <td className="px-4 py-3.5 text-right text-amber-600 tabular-nums">
                    {formatNumber(summaryTotals.totalElec)}đ
                  </td>
                  <td className="px-4 py-3.5 text-right text-indigo-700 tabular-nums">
                    {formatNumber(summaryTotals.totalCombined)}đ
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedRoomId('all')}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      Xem tất cả phòng
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Mobile List View - Single Room */}
          <div className="md:hidden divide-y divide-slate-100">
            {singleRoomPeriodRows.map((row) => (
              <div key={row.key} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 tabular-nums">{row.label}</span>
                  <span
                    className={`text-xs font-semibold ${
                      row.statusTone === 'paid'
                        ? 'text-emerald-600'
                        : row.statusTone === 'unpaid'
                        ? 'text-amber-600'
                        : 'text-slate-400'
                    }`}
                  >
                    {row.statusLabel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-2 text-xs tabular-nums">
                  <div>
                    <span className="text-slate-400 block">Tiền phòng</span>
                    <span className="font-semibold text-blue-700">
                      {row.rentCost > 0 ? `${formatNumber(row.rentCost)}đ` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">
                      Tiền điện{row.electricityUsage > 0 ? ` (${formatNumber(row.electricityUsage)} kWh)` : ''}
                    </span>
                    <span className="font-semibold text-amber-600">
                      {row.electricityCost > 0 ? `${formatNumber(row.electricityCost)}đ` : '—'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block">Tổng 2 khoản</span>
                    <span className="font-bold text-slate-900">
                      {row.totalRentElec > 0 ? `${formatNumber(row.totalRentElec)}đ` : '—'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
