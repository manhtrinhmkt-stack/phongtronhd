import * as XLSX from 'xlsx';
import { Room, Invoice, Expense, AppSettings, StayRecord, TempResidenceStatus, naturalCompare } from '../types';

const formatDateVN = (dateStr?: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
};

export const getTempResidenceLabel = (status?: TempResidenceStatus): string => {
  switch (status) {
    case 'Registered':
      return 'Đã đăng ký tạm trú';
    case 'Pending':
      return 'Đang làm thủ tục';
    case 'Expired':
      return 'Hết hạn / Cần gia hạn';
    case 'NotRegistered':
    default:
      return 'Chưa đăng ký';
  }
};

const getRoomStatusLabel = (status: Room['status']): string => {
  switch (status) {
    case 'Rented':
      return 'Đã thuê';
    case 'Empty':
      return 'Phòng trống';
    case 'Repairing':
      return 'Đang sửa chữa';
    default:
      return status;
  }
};

const getTodayStamp = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
};

const autoFitSheet = (rows: Record<string, any>[]): XLSX.WorkSheet => {
  const ws = XLSX.utils.json_to_sheet(rows);
  if (rows.length === 0) return ws;

  const headers = Object.keys(rows[0]);
  ws['!cols'] = headers.map((header) => {
    let maxLen = header.length;
    for (const row of rows) {
      const val = row[header];
      const strLen = val !== null && val !== undefined ? String(val).length : 0;
      if (strLen > maxLen) maxLen = strLen;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 48) };
  });
  return ws;
};

// 1. Xuất Excel Báo cáo Thông tin lưu trú theo phòng + Danh sách nhân khẩu + Lịch sử vào/ra
export const exportResidencyRoomsReport = (rooms: Room[], stayHistory: StayRecord[] = []) => {
  const sortedRooms = [...rooms].sort((a, b) => naturalCompare(a.name, b.name));

  // Sheet 1: Lưu trú theo từng phòng
  const roomRows = sortedRooms.map((room, index) => {
    const memberNames = (room.members || [])
      .map((m) => `${m.name}${m.idNumber ? ` (${m.idNumber})` : ''}`)
      .join('; ');

    return {
      'STT': index + 1,
      'Phòng': `Phòng ${room.name}`,
      'Trạng thái phòng': getRoomStatusLabel(room.status),
      'Họ tên đại diện': room.tenantName || '',
      'Số điện thoại': room.tenantPhone || '',
      'Số CCCD/CMND': room.tenantIdNumber || '',
      'Ngày sinh': formatDateVN(room.tenantBirthDate),
      'Giới tính': room.tenantGender || '',
      'Quê quán / Thường trú': room.tenantHometown || '',
      'Nghề nghiệp / Nơi làm việc': room.tenantOccupation || '',
      'Số người ở': room.status === 'Rented' ? (room.occupantCount || 1) : 0,
      'Ngày vào ở': formatDateVN(room.checkInDate),
      'Ngày ra / Dự kiến ra': formatDateVN(room.checkOutDate),
      'Ngày ký hợp đồng': formatDateVN(room.contractDate),
      'Ngày hết hạn HĐ': formatDateVN(room.contractEndDate),
      'Tiền đặt cọc (VNĐ)': room.deposit || 0,
      'Giá thuê/tháng (VNĐ)': room.price || 0,
      'Đăng ký tạm trú': room.status === 'Rented' ? getTempResidenceLabel(room.tempResidenceStatus) : '',
      'Ngày ĐK tạm trú': formatDateVN(room.tempResidenceDate),
      'Hạn tạm trú': formatDateVN(room.tempResidenceExpiry),
      'Ghi chú tạm trú': room.tempResidenceNote || '',
      'Biển số xe': room.vehiclePlate || '',
      'Liên hệ khẩn cấp': room.emergencyContactName
        ? `${room.emergencyContactName}${room.emergencyContactPhone ? ` - ${room.emergencyContactPhone}` : ''}`
        : '',
      'Người ở cùng': memberNames,
      'Ghi chú lưu trú': room.residencyNote || room.note || '',
    };
  });

  // Sheet 2: Danh sách nhân khẩu (khai báo Công an / tạm trú)
  const residentRows: Record<string, any>[] = [];
  let stt = 1;
  sortedRooms
    .filter((r) => r.status === 'Rented')
    .forEach((room) => {
      if (room.tenantName || room.tenantIdNumber || room.tenantPhone) {
        residentRows.push({
          'STT': stt++,
          'Phòng': `Phòng ${room.name}`,
          'Vai trò': 'Người đại diện',
          'Họ và tên': room.tenantName || '',
          'Giới tính': room.tenantGender || '',
          'Ngày sinh': formatDateVN(room.tenantBirthDate),
          'Số CCCD/CMND': room.tenantIdNumber || '',
          'Ngày cấp CCCD': formatDateVN(room.tenantIdIssueDate),
          'Nơi cấp CCCD': room.tenantIdIssuePlace || '',
          'Số điện thoại': room.tenantPhone || '',
          'Quê quán / Thường trú': room.tenantHometown || '',
          'Ngày vào ở': formatDateVN(room.checkInDate),
          'Đăng ký tạm trú': getTempResidenceLabel(room.tempResidenceStatus),
          'Ngày ĐK tạm trú': formatDateVN(room.tempResidenceDate),
          'Biển số xe': room.vehiclePlate || '',
        });
      }
      (room.members || []).forEach((m) => {
        residentRows.push({
          'STT': stt++,
          'Phòng': `Phòng ${room.name}`,
          'Vai trò': m.relation || 'Ở cùng',
          'Họ và tên': m.name || '',
          'Giới tính': m.gender || '',
          'Ngày sinh': formatDateVN(m.birthDate),
          'Số CCCD/CMND': m.idNumber || '',
          'Ngày cấp CCCD': formatDateVN(m.idIssueDate),
          'Nơi cấp CCCD': m.idIssuePlace || '',
          'Số điện thoại': m.phone || '',
          'Quê quán / Thường trú': m.hometown || '',
          'Ngày vào ở': formatDateVN(m.checkInDate || room.checkInDate),
          'Đăng ký tạm trú': getTempResidenceLabel(m.tempResidenceStatus || room.tempResidenceStatus),
          'Ngày ĐK tạm trú': formatDateVN(m.tempResidenceDate),
          'Biển số xe': m.vehiclePlate || '',
        });
      });
    });

  // Sheet 3: Lịch sử vào / ra
  const historyRows = stayHistory.map((rec, idx) => ({
    'STT': idx + 1,
    'Phòng': `Phòng ${rec.roomName}`,
    'Họ tên người thuê': rec.tenantName || '',
    'Số điện thoại': rec.tenantPhone || '',
    'Số CCCD/CMND': rec.tenantIdNumber || '',
    'Quê quán': rec.tenantHometown || '',
    'Số người ở': rec.occupantCount || 1,
    'Ngày vào ở': formatDateVN(rec.checkInDate),
    'Ngày trả phòng': formatDateVN(rec.checkOutDate),
    'Ngày ký HĐ': formatDateVN(rec.contractDate),
    'Ngày hết hạn HĐ': formatDateVN(rec.contractEndDate),
    'Tiền đặt cọc (VNĐ)': rec.deposit || 0,
    'Tạm trú': getTempResidenceLabel(rec.tempResidenceStatus),
    'Biển số xe': rec.vehiclePlate || '',
    'Ghi chú': rec.note || '',
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, autoFitSheet(roomRows), 'LuuTru_TheoPhong');
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(
      residentRows.length > 0
        ? residentRows
        : [{ 'Thông báo': 'Chưa có dữ liệu nhân khẩu đang lưu trú' }]
    ),
    'DanhSach_NhanKhau'
  );
  if (historyRows.length > 0) {
    XLSX.utils.book_append_sheet(wb, autoFitSheet(historyRows), 'LichSu_VaoRa');
  }

  XLSX.writeFile(wb, `BaoCao_ThongTin_LuuTru_${getTodayStamp()}.xlsx`);
};

// 1b. Xuất riêng Danh sách nhân khẩu (dành cho khai báo tạm trú)
export const exportResidentsListReport = (rooms: Room[]) => {
  const sortedRooms = [...rooms]
    .filter((r) => r.status === 'Rented')
    .sort((a, b) => naturalCompare(a.name, b.name));

  const residentRows: Record<string, any>[] = [];
  let stt = 1;

  sortedRooms.forEach((room) => {
    residentRows.push({
      'STT': stt++,
      'Phòng': `Phòng ${room.name}`,
      'Vai trò': 'Người đại diện',
      'Họ và tên': room.tenantName || '',
      'Giới tính': room.tenantGender || '',
      'Ngày sinh': formatDateVN(room.tenantBirthDate),
      'Số CCCD/CMND': room.tenantIdNumber || '',
      'Ngày cấp': formatDateVN(room.tenantIdIssueDate),
      'Nơi cấp': room.tenantIdIssuePlace || '',
      'Số điện thoại': room.tenantPhone || '',
      'Quê quán / Thường trú': room.tenantHometown || '',
      'Ngày vào ở': formatDateVN(room.checkInDate),
      'Trạng thái tạm trú': getTempResidenceLabel(room.tempResidenceStatus),
      'Ngày ĐK tạm trú': formatDateVN(room.tempResidenceDate),
      'Hạn tạm trú': formatDateVN(room.tempResidenceExpiry),
      'Biển số xe': room.vehiclePlate || '',
    });

    (room.members || []).forEach((m) => {
      residentRows.push({
        'STT': stt++,
        'Phòng': `Phòng ${room.name}`,
        'Vai trò': m.relation || 'Ở cùng',
        'Họ và tên': m.name || '',
        'Giới tính': m.gender || '',
        'Ngày sinh': formatDateVN(m.birthDate),
        'Số CCCD/CMND': m.idNumber || '',
        'Ngày cấp': formatDateVN(m.idIssueDate),
        'Nơi cấp': m.idIssuePlace || '',
        'Số điện thoại': m.phone || '',
        'Quê quán / Thường trú': m.hometown || '',
        'Ngày vào ở': formatDateVN(m.checkInDate || room.checkInDate),
        'Trạng thái tạm trú': getTempResidenceLabel(m.tempResidenceStatus || room.tempResidenceStatus),
        'Ngày ĐK tạm trú': formatDateVN(m.tempResidenceDate),
        'Hạn tạm trú': '',
        'Biển số xe': m.vehiclePlate || '',
      });
    });
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(residentRows.length > 0 ? residentRows : [{ 'Thông báo': 'Chưa có nhân khẩu đang lưu trú' }]),
    'DanhSach_TamTru'
  );
  XLSX.writeFile(wb, `DanhSach_NhanKhau_TamTru_${getTodayStamp()}.xlsx`);
};

// 1c. Xuất riêng Lịch sử vào / ra
export const exportStayHistoryReport = (stayHistory: StayRecord[]) => {
  const rows = stayHistory.map((rec, idx) => ({
    'STT': idx + 1,
    'Phòng': `Phòng ${rec.roomName}`,
    'Họ tên người thuê': rec.tenantName || '',
    'Số điện thoại': rec.tenantPhone || '',
    'Số CCCD/CMND': rec.tenantIdNumber || '',
    'Quê quán': rec.tenantHometown || '',
    'Số người ở': rec.occupantCount || 1,
    'Ngày vào ở': formatDateVN(rec.checkInDate),
    'Ngày trả phòng': formatDateVN(rec.checkOutDate),
    'Ngày ký HĐ': formatDateVN(rec.contractDate),
    'Ngày hết hạn HĐ': formatDateVN(rec.contractEndDate),
    'Tiền đặt cọc (VNĐ)': rec.deposit || 0,
    'Tình trạng tạm trú': getTempResidenceLabel(rec.tempResidenceStatus),
    'Biển số xe': rec.vehiclePlate || '',
    'Ghi chú': rec.note || '',
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(rows.length > 0 ? rows : [{ 'Thông báo': 'Chưa có lịch sử lưu trú' }]),
    'LichSu_VaoRa'
  );
  XLSX.writeFile(wb, `LichSu_VaoRa_PhongTro_${getTodayStamp()}.xlsx`);
};

// 2. Xuất Excel Danh mục phòng & Biểu giá
export const exportRoomsCatalogReport = (rooms: Room[], globalSettings: AppSettings) => {
  const sortedRooms = [...rooms].sort((a, b) => naturalCompare(a.name, b.name));

  const rows = sortedRooms.map((room, idx) => {
    const servicesText = (room.services || [])
      .map((s) => `${s.name}: ${s.price.toLocaleString('vi-VN')}đ/${s.unit === 'person' ? 'người' : 'phòng'}`)
      .join('; ');
    const waterMethod = room.waterCalculationMethod || globalSettings.waterCalculationMethod || 'usage';

    return {
      'STT': idx + 1,
      'Phòng': `Phòng ${room.name}`,
      'Trạng thái': getRoomStatusLabel(room.status),
      'Giá thuê (VNĐ/tháng)': room.price || 0,
      'Người thuê': room.tenantName || '',
      'Số điện thoại': room.tenantPhone || '',
      'Số người ở': room.status === 'Rented' ? (room.occupantCount || 1) : 0,
      'Giá điện (VNĐ/kWh)': room.electricityRate ?? globalSettings.electricityRate ?? 3500,
      'Hình thức tính nước': waterMethod === 'person' ? 'Theo đầu người' : 'Theo khối (m³)',
      'Giá nước (VNĐ)': room.waterRate ?? globalSettings.waterRate ?? 20000,
      'Phí dịch vụ đính kèm': servicesText || 'Không có',
      'Ghi chú': room.note || '',
    };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, autoFitSheet(rows), 'DanhMuc_Phong');
  XLSX.writeFile(wb, `BaoCao_DanhMuc_Phong_${getTodayStamp()}.xlsx`);
};

// 3. Xuất Excel Danh sách Hóa đơn
export const exportInvoicesReport = (
  invoices: Invoice[],
  rooms: Room[],
  filterType: 'All' | 'Paid' | 'Unpaid' = 'All'
) => {
  const filtered = filterType === 'All' ? invoices : invoices.filter((i) => i.status === filterType);

  const rows = filtered.map((inv, idx) => {
    const room = rooms.find((r) => r.id === inv.roomId);
    const servicesSummary = (inv.serviceCosts || [])
      .map((s) => `${s.name}: ${s.cost.toLocaleString('vi-VN')}đ`)
      .join('; ');
    const servicesTotal = (inv.serviceCosts || []).reduce((acc, s) => acc + s.cost, 0);

    return {
      'STT': idx + 1,
      'Phòng': `Phòng ${room?.name || '---'}`,
      'Người thuê': inv.tenantName || room?.tenantName || '',
      'Tháng/Năm': `${inv.month}/${inv.year}`,
      'Tiền phòng (VNĐ)': inv.rentCost || 0,
      'Điện tiêu thụ (kWh)': inv.electricityUsage ?? 0,
      'Tiền điện (VNĐ)': inv.electricityCost || 0,
      'Nước sử dụng': inv.waterUsage !== undefined
        ? `${inv.waterUsage} ${inv.waterCalculationMethod === 'person' ? 'người' : 'm³'}`
        : '',
      'Tiền nước (VNĐ)': inv.waterCost || 0,
      'Tiền dịch vụ (VNĐ)': servicesTotal,
      'Chi tiết dịch vụ': servicesSummary || 'Không có',
      'Tổng cộng (VNĐ)': inv.totalAmount || 0,
      'Trạng thái': inv.status === 'Paid' ? 'Đã thu' : 'Chưa thu',
    };
  });

  const suffix = filterType === 'Paid' ? 'DaThu' : filterType === 'Unpaid' ? 'ChuaThu' : 'TatCa';
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(rows.length > 0 ? rows : [{ 'Thông báo': 'Không có hóa đơn nào' }]),
    'DanhSach_HoaDon'
  );
  XLSX.writeFile(wb, `BaoCao_HoaDon_${suffix}_${getTodayStamp()}.xlsx`);
};

// 4. Xuất Excel Danh sách Chi phí phát sinh
export const exportExpensesReport = (expenses: Expense[]) => {
  const rows = expenses.map((exp, idx) => ({
    'STT': idx + 1,
    'Ngày chi': formatDateVN(exp.date),
    'Loại chi phí': exp.type,
    'Mô tả chi tiết': exp.description || '',
    'Số tiền (VNĐ)': exp.amount || 0,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(rows.length > 0 ? rows : [{ 'Thông báo': 'Chưa có chi phí phát sinh' }]),
    'ChiPhi_PhatSinh'
  );
  XLSX.writeFile(wb, `BaoCao_ChiPhi_${getTodayStamp()}.xlsx`);
};

// 5. Xuất Excel Báo cáo Tài chính Tổng hợp (Thu - Chi - Lợi nhuận theo tháng + Hóa đơn + Chi phí)
export const exportFullFinanceReport = (invoices: Invoice[], expenses: Expense[], rooms: Room[]) => {
  // Group all months present across invoices and expenses
  const monthKeys = new Set<string>();
  invoices.forEach((inv) => monthKeys.add(`${inv.year}-${String(inv.month).padStart(2, '0')}`));
  expenses.forEach((exp) => {
    if (exp.date && exp.date.length >= 7) {
      monthKeys.add(exp.date.slice(0, 7));
    }
  });

  const sortedKeys = Array.from(monthKeys).sort((a, b) => b.localeCompare(a));

  const summaryRows = sortedKeys.map((key) => {
    const [yearStr, monthStr] = key.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);

    const paidRevenue = invoices
      .filter((i) => i.year === year && i.month === month && i.status === 'Paid')
      .reduce((acc, i) => acc + i.totalAmount, 0);

    const pendingRevenue = invoices
      .filter((i) => i.year === year && i.month === month && i.status === 'Unpaid')
      .reduce((acc, i) => acc + i.totalAmount, 0);

    const monthExpense = expenses
      .filter((e) => e.date?.startsWith(key))
      .reduce((acc, e) => acc + e.amount, 0);

    return {
      'Tháng/Năm': `Tháng ${month}/${year}`,
      'Doanh thu đã thu (VNĐ)': paidRevenue,
      'Hóa đơn chờ thu (VNĐ)': pendingRevenue,
      'Chi phí phát sinh (VNĐ)': monthExpense,
      'Lợi nhuận thực tế (VNĐ)': paidRevenue - monthExpense,
    };
  });

  const totalPaid = invoices.filter((i) => i.status === 'Paid').reduce((a, i) => a + i.totalAmount, 0);
  const totalUnpaid = invoices.filter((i) => i.status === 'Unpaid').reduce((a, i) => a + i.totalAmount, 0);
  const totalExp = expenses.reduce((a, e) => a + e.amount, 0);

  summaryRows.push({
    'Tháng/Năm': 'TỔNG CỘNG',
    'Doanh thu đã thu (VNĐ)': totalPaid,
    'Hóa đơn chờ thu (VNĐ)': totalUnpaid,
    'Chi phí phát sinh (VNĐ)': totalExp,
    'Lợi nhuận thực tế (VNĐ)': totalPaid - totalExp,
  });

  const invoiceRows = invoices.map((inv, idx) => {
    const room = rooms.find((r) => r.id === inv.roomId);
    const servicesTotal = (inv.serviceCosts || []).reduce((acc, s) => acc + s.cost, 0);
    return {
      'STT': idx + 1,
      'Phòng': `Phòng ${room?.name || '---'}`,
      'Người thuê': inv.tenantName || room?.tenantName || '',
      'Tháng/Năm': `${inv.month}/${inv.year}`,
      'Tiền phòng (VNĐ)': inv.rentCost || 0,
      'Tiền điện (VNĐ)': inv.electricityCost || 0,
      'Tiền nước (VNĐ)': inv.waterCost || 0,
      'Tiền dịch vụ (VNĐ)': servicesTotal,
      'Tổng cộng (VNĐ)': inv.totalAmount || 0,
      'Trạng thái': inv.status === 'Paid' ? 'Đã thu' : 'Chưa thu',
    };
  });

  const expenseRows = expenses.map((exp, idx) => ({
    'STT': idx + 1,
    'Ngày chi': formatDateVN(exp.date),
    'Loại chi phí': exp.type,
    'Mô tả': exp.description || '',
    'Số tiền (VNĐ)': exp.amount || 0,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, autoFitSheet(summaryRows), 'TongHop_TaiChinh');
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(invoiceRows.length > 0 ? invoiceRows : [{ 'Thông báo': 'Chưa có hóa đơn' }]),
    'ChiTiet_HoaDon'
  );
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(expenseRows.length > 0 ? expenseRows : [{ 'Thông báo': 'Chưa có chi phí' }]),
    'ChiTiet_ChiPhi'
  );

  XLSX.writeFile(wb, `BaoCao_TaiChinh_TongHop_${getTodayStamp()}.xlsx`);
};

// 6. Xuất Excel Báo cáo Tổng quan (Dashboard)
export const exportDashboardOverviewReport = (rooms: Room[], invoices: Invoice[]) => {
  const rentedCount = rooms.filter((r) => r.status === 'Rented').length;
  const emptyCount = rooms.filter((r) => r.status === 'Empty').length;
  const repairingCount = rooms.filter((r) => r.status === 'Repairing').length;
  const unpaidInvoices = invoices.filter((i) => i.status === 'Unpaid');
  const paidInvoices = invoices.filter((i) => i.status === 'Paid');

  const overviewRows = [
    { 'Chỉ số': 'Tổng số phòng', 'Giá trị': rooms.length },
    { 'Chỉ số': 'Phòng đã thuê', 'Giá trị': rentedCount },
    { 'Chỉ số': 'Phòng còn trống', 'Giá trị': emptyCount },
    { 'Chỉ số': 'Phòng đang sửa chữa', 'Giá trị': repairingCount },
    { 'Chỉ số': 'Số hóa đơn chưa thu', 'Giá trị': unpaidInvoices.length },
    { 'Chỉ số': 'Tổng tiền chưa thu (VNĐ)', 'Giá trị': unpaidInvoices.reduce((a, i) => a + i.totalAmount, 0) },
    { 'Chỉ số': 'Tổng doanh thu đã thu (VNĐ)', 'Giá trị': paidInvoices.reduce((a, i) => a + i.totalAmount, 0) },
  ];

  const invoiceRows = invoices.map((inv, idx) => {
    const room = rooms.find((r) => r.id === inv.roomId);
    return {
      'STT': idx + 1,
      'Phòng': `Phòng ${room?.name || '---'}`,
      'Người thuê': inv.tenantName || room?.tenantName || '',
      'Tháng/Năm': `${inv.month}/${inv.year}`,
      'Tổng tiền (VNĐ)': inv.totalAmount || 0,
      'Trạng thái': inv.status === 'Paid' ? 'Đã thu' : 'Chưa thu',
    };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, autoFitSheet(overviewRows), 'TongQuan');
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(invoiceRows.length > 0 ? invoiceRows : [{ 'Thông báo': 'Chưa có hóa đơn' }]),
    'DanhSach_HoaDon'
  );

  XLSX.writeFile(wb, `BaoCao_TongQuan_${getTodayStamp()}.xlsx`);
};

export interface RoomStatsExportContext {
  periodMode: 'month' | 'quarter';
  year: number;
  month: number;
  quarter: number;
  roomId: string; // 'all' or specific roomId
  statusFilter: 'All' | 'Paid' | 'Unpaid';
}

const getQuarterMonths = (quarter: number): number[] => {
  const start = (quarter - 1) * 3 + 1;
  return [start, start + 1, start + 2];
};

// 7. Xuất Excel Thống kê tiền điện & tiền phòng từng phòng theo tháng, quý
export const exportRoomElectricityRentReport = (
  invoices: Invoice[],
  rooms: Room[],
  ctx: RoomStatsExportContext
) => {
  const filteredByStatus =
    ctx.statusFilter === 'All'
      ? invoices
      : invoices.filter((i) => i.status === ctx.statusFilter);

  const yearInvoices = filteredByStatus.filter((i) => i.year === ctx.year);

  // Build unified room list (existing rooms + any historical roomId from invoices)
  const roomMap = new Map<string, { id: string; name: string; tenantName?: string }>();
  rooms.forEach((r) => {
    if (r.id) roomMap.set(r.id, { id: r.id, name: r.name, tenantName: r.tenantName });
  });
  yearInvoices.forEach((inv) => {
    if (!roomMap.has(inv.roomId)) {
      roomMap.set(inv.roomId, {
        id: inv.roomId,
        name: inv.roomId.slice(0, 6),
        tenantName: inv.tenantName,
      });
    }
  });

  const sortedRooms = Array.from(roomMap.values()).sort((a, b) => naturalCompare(a.name, b.name));
  const selectedRooms =
    ctx.roomId === 'all' ? sortedRooms : sortedRooms.filter((r) => r.id === ctx.roomId);

  // Sheet 1: Bảng chi tiết theo bộ lọc hiện tại
  const currentRows: Record<string, any>[] = [];
  let sumRent = 0;
  let sumElecKwh = 0;
  let sumElecCost = 0;

  if (ctx.roomId === 'all') {
    const targetMonths = ctx.periodMode === 'month' ? [ctx.month] : getQuarterMonths(ctx.quarter);
    const periodLabel =
      ctx.periodMode === 'month'
        ? `Tháng ${ctx.month}/${ctx.year}`
        : `Quý ${ctx.quarter}/${ctx.year} (T${targetMonths[0]}-T${targetMonths[2]})`;

    selectedRooms.forEach((room, idx) => {
      const rInvs = yearInvoices.filter(
        (i) => i.roomId === room.id && targetMonths.includes(i.month)
      );
      const rentCost = rInvs.reduce((acc, i) => acc + (i.rentCost || 0), 0);
      const elecKwh = rInvs.reduce((acc, i) => acc + (i.electricityUsage || 0), 0);
      const elecCost = rInvs.reduce((acc, i) => acc + (i.electricityCost || 0), 0);
      const combined = rentCost + elecCost;

      sumRent += rentCost;
      sumElecKwh += elecKwh;
      sumElecCost += elecCost;

      const row: Record<string, any> = {
        'STT': idx + 1,
        'Phòng': `Phòng ${room.name}`,
        'Người thuê': rInvs[0]?.tenantName || room.tenantName || '',
        'Kỳ thống kê': periodLabel,
      };
      if (ctx.periodMode === 'quarter') {
        row['Số tháng có HĐ'] = `${new Set(rInvs.map((i) => i.month)).size}/3`;
      }
      row['Tiền phòng (VNĐ)'] = rentCost;
      row['Điện tiêu thụ (kWh)'] = elecKwh;
      row['Tiền điện (VNĐ)'] = elecCost;
      row['Tổng Phòng + Điện (VNĐ)'] = combined;
      currentRows.push(row);
    });

    if (currentRows.length > 0) {
      const totalRow: Record<string, any> = {
        'STT': '',
        'Phòng': 'TỔNG CỘNG',
        'Người thuê': '',
        'Kỳ thống kê': periodLabel,
      };
      if (ctx.periodMode === 'quarter') {
        totalRow['Số tháng có HĐ'] = '';
      }
      totalRow['Tiền phòng (VNĐ)'] = sumRent;
      totalRow['Điện tiêu thụ (kWh)'] = sumElecKwh;
      totalRow['Tiền điện (VNĐ)'] = sumElecCost;
      totalRow['Tổng Phòng + Điện (VNĐ)'] = sumRent + sumElecCost;
      currentRows.push(totalRow);
    }
  } else {
    const room = selectedRooms[0];
    if (room) {
      if (ctx.periodMode === 'month') {
        for (let m = 1; m <= 12; m++) {
          const rInvs = yearInvoices.filter((i) => i.roomId === room.id && i.month === m);
          const rentCost = rInvs.reduce((acc, i) => acc + (i.rentCost || 0), 0);
          const elecKwh = rInvs.reduce((acc, i) => acc + (i.electricityUsage || 0), 0);
          const elecCost = rInvs.reduce((acc, i) => acc + (i.electricityCost || 0), 0);
          sumRent += rentCost;
          sumElecKwh += elecKwh;
          sumElecCost += elecCost;
          currentRows.push({
            'Phòng': `Phòng ${room.name}`,
            'Tháng': `Tháng ${m}/${ctx.year}`,
            'Tiền phòng (VNĐ)': rentCost,
            'Điện tiêu thụ (kWh)': elecKwh,
            'Tiền điện (VNĐ)': elecCost,
            'Tổng Phòng + Điện (VNĐ)': rentCost + elecCost,
            'Trạng thái':
              rInvs.length === 0
                ? 'Chưa có HĐ'
                : rInvs.every((i) => i.status === 'Paid')
                ? 'Đã thu'
                : 'Chưa thu',
          });
        }
      } else {
        for (let q = 1; q <= 4; q++) {
          const qMonths = getQuarterMonths(q);
          const rInvs = yearInvoices.filter(
            (i) => i.roomId === room.id && qMonths.includes(i.month)
          );
          const rentCost = rInvs.reduce((acc, i) => acc + (i.rentCost || 0), 0);
          const elecKwh = rInvs.reduce((acc, i) => acc + (i.electricityUsage || 0), 0);
          const elecCost = rInvs.reduce((acc, i) => acc + (i.electricityCost || 0), 0);
          sumRent += rentCost;
          sumElecKwh += elecKwh;
          sumElecCost += elecCost;
          currentRows.push({
            'Phòng': `Phòng ${room.name}`,
            'Quý': `Quý ${q}/${ctx.year} (T${qMonths[0]}-T${qMonths[2]})`,
            'Số tháng có HĐ': `${new Set(rInvs.map((i) => i.month)).size}/3`,
            'Tiền phòng (VNĐ)': rentCost,
            'Điện tiêu thụ (kWh)': elecKwh,
            'Tiền điện (VNĐ)': elecCost,
            'Tổng Phòng + Điện (VNĐ)': rentCost + elecCost,
          });
        }
      }
      currentRows.push({
        'Phòng': `Phòng ${room.name}`,
        [ctx.periodMode === 'month' ? 'Tháng' : 'Quý']: `TỔNG NĂM ${ctx.year}`,
        ...(ctx.periodMode === 'quarter' ? { 'Số tháng có HĐ': '' } : {}),
        'Tiền phòng (VNĐ)': sumRent,
        'Điện tiêu thụ (kWh)': sumElecKwh,
        'Tiền điện (VNĐ)': sumElecCost,
        'Tổng Phòng + Điện (VNĐ)': sumRent + sumElecCost,
        ...(ctx.periodMode === 'month' ? { 'Trạng thái': '' } : {}),
      });
    }
  }

  // Sheet 2: Chi tiết tất cả phòng theo từng tháng trong năm
  const monthlyAllRows: Record<string, any>[] = [];
  sortedRooms.forEach((room) => {
    for (let m = 1; m <= 12; m++) {
      const rInvs = yearInvoices.filter((i) => i.roomId === room.id && i.month === m);
      if (rInvs.length === 0) continue;
      const rentCost = rInvs.reduce((acc, i) => acc + (i.rentCost || 0), 0);
      const elecKwh = rInvs.reduce((acc, i) => acc + (i.electricityUsage || 0), 0);
      const elecCost = rInvs.reduce((acc, i) => acc + (i.electricityCost || 0), 0);
      monthlyAllRows.push({
        'Phòng': `Phòng ${room.name}`,
        'Tháng': `Tháng ${m}/${ctx.year}`,
        'Quý': `Quý ${Math.ceil(m / 3)}`,
        'Tiền phòng (VNĐ)': rentCost,
        'Điện tiêu thụ (kWh)': elecKwh,
        'Tiền điện (VNĐ)': elecCost,
        'Tổng Phòng + Điện (VNĐ)': rentCost + elecCost,
        'Trạng thái': rInvs.every((i) => i.status === 'Paid') ? 'Đã thu' : 'Chưa thu',
      });
    }
  });

  // Sheet 3: Tổng hợp tất cả phòng theo Quý trong năm
  const quarterlyAllRows: Record<string, any>[] = [];
  sortedRooms.forEach((room) => {
    for (let q = 1; q <= 4; q++) {
      const qMonths = getQuarterMonths(q);
      const rInvs = yearInvoices.filter(
        (i) => i.roomId === room.id && qMonths.includes(i.month)
      );
      if (rInvs.length === 0) continue;
      const rentCost = rInvs.reduce((acc, i) => acc + (i.rentCost || 0), 0);
      const elecKwh = rInvs.reduce((acc, i) => acc + (i.electricityUsage || 0), 0);
      const elecCost = rInvs.reduce((acc, i) => acc + (i.electricityCost || 0), 0);
      quarterlyAllRows.push({
        'Phòng': `Phòng ${room.name}`,
        'Quý': `Quý ${q}/${ctx.year} (T${qMonths[0]}-T${qMonths[2]})`,
        'Số tháng có HĐ': `${new Set(rInvs.map((i) => i.month)).size}/3`,
        'Tiền phòng (VNĐ)': rentCost,
        'Điện tiêu thụ (kWh)': elecKwh,
        'Tiền điện (VNĐ)': elecCost,
        'Tổng Phòng + Điện (VNĐ)': rentCost + elecCost,
      });
    }
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(currentRows.length > 0 ? currentRows : [{ 'Thông báo': 'Chưa có dữ liệu hóa đơn trong kỳ chọn' }]),
    'ThongKe_KyChon'
  );
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(monthlyAllRows.length > 0 ? monthlyAllRows : [{ 'Thông báo': `Chưa có dữ liệu năm ${ctx.year}` }]),
    `TheoThang_${ctx.year}`
  );
  XLSX.utils.book_append_sheet(
    wb,
    autoFitSheet(quarterlyAllRows.length > 0 ? quarterlyAllRows : [{ 'Thông báo': `Chưa có dữ liệu năm ${ctx.year}` }]),
    `TheoQuy_${ctx.year}`
  );

  const periodSlug =
    ctx.roomId !== 'all'
      ? `Phong_${selectedRooms[0]?.name || 'ChiTiet'}_${ctx.periodMode === 'month' ? 'TheoThang' : 'TheoQuy'}_${ctx.year}`
      : ctx.periodMode === 'month'
      ? `Thang${ctx.month}_${ctx.year}`
      : `Quy${ctx.quarter}_${ctx.year}`;

  XLSX.writeFile(wb, `ThongKe_Dien_TienPhong_${periodSlug}_${getTodayStamp()}.xlsx`);
};
