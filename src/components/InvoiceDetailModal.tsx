import React, { useState } from 'react';
import { Invoice, Room, Tenant, formatNumber } from '../types';
import { X, CheckCircle2, AlertTriangle, Copy, Check, Home, User, FileText } from 'lucide-react';
import { firebaseService } from '../firebaseService';

interface InvoiceDetailModalProps {
  invoice: Invoice | null;
  rooms: Room[];
  tenants: Tenant[];
  onClose: () => void;
  onStatusChange?: () => void;
}

export default function InvoiceDetailModal({
  invoice,
  rooms,
  tenants,
  onClose,
  onStatusChange
}: InvoiceDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  if (!invoice) return null;

  const room = rooms.find(r => r.id === invoice.roomId);
  const tenant = tenants.find(t => t.id === invoice.tenantId);

  const handleToggleStatus = async () => {
    if (!invoice.id || isUpdating) return;
    setIsUpdating(true);
    try {
      const newStatus = invoice.status === 'Paid' ? 'Unpaid' : 'Paid';
      await firebaseService.updateInvoiceStatus(invoice.id, newStatus);
      if (onStatusChange) onStatusChange();
    } catch (err) {
      console.error("Error updating status:", err);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCopyText = () => {
    if (invoice.textTemplate) {
      navigator.clipboard.writeText(invoice.textTemplate);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs"
      />

      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col border border-indigo-100">
        {/* Header */}
        <div className="px-5 py-4 border-b border-indigo-100/80 flex items-center justify-between bg-gradient-to-r from-blue-50/80 to-indigo-50/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20 shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Chi tiết hóa đơn</h3>
              <p className="text-xs text-slate-500 tabular-nums">
                Kỳ thanh toán tháng {invoice.month}/{invoice.year}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-white/80 rounded-xl transition-colors text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Key Metadata Strip */}
          <div className="grid grid-cols-2 border border-indigo-100 rounded-xl divide-x divide-indigo-100 bg-slate-50/50">
            <div className="p-3.5">
              <span className="text-xs font-medium text-slate-500 block mb-1">
                Phòng trọ
              </span>
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 text-sm">
                <Home className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Phòng {room?.name || '---'}</span>
              </div>
            </div>

            <div className="p-3.5">
              <span className="text-xs font-medium text-slate-500 block mb-1">
                Người đại diện
              </span>
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 text-sm">
                <User className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="truncate">{tenant?.name || invoice.tenantName || room?.tenantName || '---'}</span>
              </div>
            </div>
          </div>

          {/* Payment Status Row */}
          <div className={`flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 py-3 px-4 rounded-xl border ${
            invoice.status === 'Paid'
              ? 'bg-emerald-50/70 border-emerald-200/70'
              : 'bg-rose-50/70 border-rose-200/70'
          }`}>
            <div className="flex items-center justify-between sm:justify-start gap-2.5">
              <span className="text-xs font-medium text-slate-600">Trạng thái:</span>
              <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                invoice.status === 'Paid' ? 'text-emerald-700' : 'text-rose-700'
              }`}>
                {invoice.status === 'Paid' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Đã thu tiền
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4" />
                    Chưa thu tiền
                  </>
                )}
              </span>
            </div>

            <button
              onClick={handleToggleStatus}
              disabled={isUpdating}
              className={`w-full sm:w-auto px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-center ${
                invoice.status === 'Paid'
                  ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700 shadow-sm shadow-blue-600/20'
              }`}
            >
              {invoice.status === 'Paid' ? 'Đổi thành Chưa thu' : 'Xác nhận Đã thu'}
            </button>
          </div>

          {/* Ledger Breakdown */}
          <div>
            <h4 className="text-xs font-semibold text-slate-500 mb-2">
              Chi tiết các khoản phí
            </h4>
            <div className="border border-slate-200/80 rounded-xl overflow-hidden divide-y divide-slate-100">
              <div className="flex justify-between items-center px-4 py-3 text-sm">
                <span className="text-slate-600">Tiền phòng</span>
                <span className="font-semibold text-slate-900 tabular-nums">{formatNumber(invoice.rentCost)}đ</span>
              </div>

              <div className="flex justify-between items-center px-4 py-3 text-sm">
                <div>
                  <span className="text-slate-600 block">Tiền điện</span>
                  {invoice.electricityUsage !== undefined && (
                    <span className="text-xs text-slate-400 tabular-nums">
                      {invoice.electricityUsage} kWh
                    </span>
                  )}
                </div>
                <span className="font-semibold text-slate-900 tabular-nums">{formatNumber(invoice.electricityCost)}đ</span>
              </div>

              <div className="flex justify-between items-center px-4 py-3 text-sm">
                <div>
                  <span className="text-slate-600 block">Tiền nước</span>
                  {invoice.waterUsage !== undefined && (
                    <span className="text-xs text-slate-400 tabular-nums">
                      {invoice.waterUsage} {invoice.waterCalculationMethod === 'person' ? 'người' : 'm³'}
                    </span>
                  )}
                </div>
                <span className="font-semibold text-slate-900 tabular-nums">{formatNumber(invoice.waterCost)}đ</span>
              </div>

              {invoice.serviceCosts && invoice.serviceCosts.length > 0 && invoice.serviceCosts.map((sc, idx) => (
                <div key={idx} className="flex justify-between items-center px-4 py-3 text-sm">
                  <span className="text-slate-600">{sc.name}</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{formatNumber(sc.cost)}đ</span>
                </div>
              ))}

              <div className="flex justify-between items-center px-4 py-3.5 bg-gradient-to-r from-blue-50/80 to-indigo-50/70 text-slate-900">
                <span className="font-bold text-sm">Tổng cộng</span>
                <span className="text-blue-700 text-lg font-extrabold tabular-nums">
                  {formatNumber(invoice.totalAmount)}đ
                </span>
              </div>
            </div>
          </div>

          {/* Copyable Message Template */}
          {invoice.textTemplate && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-semibold text-slate-500">
                  Nội dung gửi tin nhắn
                </h4>
                <button
                  onClick={handleCopyText}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-1 rounded-xl transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Đã sao chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Sao chép tin nhắn</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 bg-slate-50 rounded-xl text-xs font-sans text-slate-700 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto border border-slate-200/80 tabular-nums">
                {invoice.textTemplate}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2 bg-white border border-slate-200 text-slate-700 font-semibold text-sm rounded-xl hover:bg-slate-100 transition-colors cursor-pointer text-center"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
