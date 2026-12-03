import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Download,
  UploadCloud,
  Check,
  DollarSign,
  Sparkles,
  Link,
} from 'lucide-react';
import {
  HospitalContract,
  MonthlyBillingRecord,
  AuditLogEntry,
  RoleConfig,
  formatTableHospitalName,
  enrichHospitalAnalytics,
} from '../data/contractsData';
import {
  parseExcelDateToIso,
  parseBudgetNumber,
} from '../utils/excelHospitalImport';

export interface BillingSheetRow {
  rowIndex: number;
  month: string;
  billingDate: string;
  hcode: string;
  hospitalName: string;
  invoiceNumber: string;
  amount: number;
  tripsCount: number;
  matchedHospital?: HospitalContract;
  matchStatus: 'matched' | 'not_found' | 'already_deducted' | 'exceeds_budget';
  alreadyDeducted?: boolean;
  selected: boolean;
  notes?: string;
}

interface GoogleSheetsBillingModalProps {
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  onClose: () => void;
  onApplyDeductions: (
    updatedHospitals: HospitalContract[],
    summary: { count: number; totalAmount: number; hospitalNames: string[] }
  ) => void;
}

interface RawBillingSheetRow {
  month: string;
  date: string;
  hcode: string;
  hospitalName: string;
  inv: string;
  amount: number;
  trips: number;
  notes: string;
}

const SAMPLE_SHEET_DATA: RawBillingSheetRow[] = [
  {
    month: 'ตุลาคม 2569',
    date: '2026-10-05',
    hcode: '10492',
    hospitalName: 'โรงพยาบาลขลุง',
    inv: 'INV-6910-0042',
    amount: 145000,
    trips: 2900,
    notes: 'รอบวางบิลครึ่งเดือนแรก ต.ค. 69 ส่งยา 2,900 Transaction',
  },
  {
    month: 'ตุลาคม 2569',
    date: '2026-10-05',
    hcode: '20184',
    hospitalName: 'โรงพยาบาลชลบุรี',
    inv: 'INV-6910-0043',
    amount: 280000,
    trips: 5600,
    notes: 'รอบวางบิลบริการจัดส่งยาถึงบ้านผู้ป่วยนอก NCDs',
  },
  {
    month: 'ตุลาคม 2569',
    date: '2026-10-05',
    hcode: '10738',
    hospitalName: 'โรงพยาบาลเชียงใหม่',
    inv: 'INV-6910-0044',
    amount: 195000,
    trips: 3900,
    notes: 'วางบิลส่งยาเคมีบำบัดและยาโรคเรื้อรังถึงบ้าน',
  },
];

function normalizeBillingHeader(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-./()]+/g, '');
}

const BILLING_HEADER_ALIASES: Record<string, string[]> = {
  month: ['รอบบิล', 'เดือน', 'เดือนปี', 'month', 'period'],
  date: ['วันที่วางบิล', 'วันที่', 'billingdate', 'date', 'invoicedate'],
  hcode: ['hcode', 'รหัสสถานพยาบาล', 'รหัสhcode', 'รพcode'],
  hospitalName: ['ชื่อโรงพยาบาล', 'โรงพยาบาล', 'hospitalname', 'name'],
  inv: ['เลขที่ใบแจ้งหนี้', 'เลขที่invoice', 'ใบแจ้งหนี้', 'invoice', 'inv', 'invoicenumber'],
  amount: ['ยอดวางบิล', 'ยอดเงิน', 'ยอดใช้จ่าย', 'จำนวนเงิน', 'amount', 'total'],
  trips: ['จำนวนtransaction', 'transaction', 'transactions', 'จำนวนorder', 'order', 'orders', 'จำนวนเที่ยว', 'เที่ยวจัดส่ง', 'เที่ยว', 'trips', 'tripscount'],
  notes: ['หมายเหตุ', 'notes', 'note', 'remark'],
};

function pickBillingField(row: Record<string, unknown>, key: keyof typeof BILLING_HEADER_ALIASES): unknown {
  for (const alias of BILLING_HEADER_ALIASES[key]) {
    if (alias in row && row[alias] !== undefined && row[alias] !== null && String(row[alias]).trim() !== '') {
      return row[alias];
    }
  }
  return '';
}

function getCurrentThaiMonthLabel(): string {
  const now = new Date();
  const thaiMonths = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
  ];
  return `${thaiMonths[now.getMonth()]} ${now.getFullYear() + 543}`;
}

export const GoogleSheetsBillingModal: React.FC<GoogleSheetsBillingModalProps> = ({
  hospitals,
  currentRole,
  onClose,
  onApplyDeductions,
}) => {
  const [sheetUrl, setSheetUrl] = useState<string>(
    'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
  );
  const [sheetTabName, setSheetTabName] = useState<string>('รอบวางบิลรายเดือน');
  const [sourceLabel, setSourceLabel] = useState<string>('อัปโหลดไฟล์ Excel / Google Sheet');
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [isDeducting, setIsDeducting] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [rawRows, setRawRows] = useState<RawBillingSheetRow[]>(() =>
    hospitals.some((h) => h.hcode === '10492') ? SAMPLE_SHEET_DATA : []
  );
  const [selectedRowIndices, setSelectedRowIndices] = useState<Set<number>>(() =>
    hospitals.some((h) => h.hcode === '10492')
      ? new Set(SAMPLE_SHEET_DATA.map((_, i) => i))
      : new Set()
  );
  const [activeStep, setActiveStep] = useState<'preview' | 'confirm' | 'success'>('preview');
  const [deductionSummary, setDeductionSummary] = useState<{
    count: number;
    totalAmount: number;
    hospitalNames: string[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Map parsed rows to hospitals in database
  const mappedRows: BillingSheetRow[] = useMemo(() => {
    return rawRows.map((row, index) => {
      const targetHcode = (row.hcode || '').trim().toLowerCase();
      const targetName = (row.hospitalName || '')
        .replace(/^(?:โรงพยาบาล|รพ\.)\s*/u, '')
        .trim()
        .toLowerCase();

      const matched = hospitals.find((h) => {
        if (targetHcode && (h.hcode || '').trim().toLowerCase() === targetHcode) {
          return true;
        }
        if (targetName) {
          const hNameClean = (h.name || '')
            .replace(/^(?:โรงพยาบาล|รพ\.)\s*/u, '')
            .trim()
            .toLowerCase();
          return hNameClean === targetName || hNameClean.includes(targetName) || targetName.includes(hNameClean);
        }
        return false;
      });

      let matchStatus: BillingSheetRow['matchStatus'] = 'matched';
      let alreadyDeducted = false;

      if (!matched) {
        matchStatus = 'not_found';
      } else {
        if (
          row.inv &&
          matched.monthlyBillings?.some(
            (b) => b.status !== 'ยกเลิก' && b.invoiceNumber === row.inv
          )
        ) {
          matchStatus = 'already_deducted';
          alreadyDeducted = true;
        } else if (
          matched.contractBillingType !== 'monthly_billing' &&
          row.amount > matched.remainingBudget
        ) {
          matchStatus = 'exceeds_budget';
        }
      }

      return {
        rowIndex: index,
        month: row.month,
        billingDate: row.date,
        hcode: row.hcode,
        hospitalName: row.hospitalName || matched?.name || '-',
        invoiceNumber: row.inv,
        amount: row.amount,
        tripsCount: row.trips,
        matchedHospital: matched,
        matchStatus,
        alreadyDeducted,
        selected: selectedRowIndices.has(index) && matchStatus !== 'already_deducted' && Boolean(matched) && row.amount > 0,
        notes: row.notes,
      };
    });
  }, [rawRows, hospitals, selectedRowIndices]);

  const toggleSelectRow = (idx: number) => {
    const next = new Set(selectedRowIndices);
    if (next.has(idx)) {
      next.delete(idx);
    } else {
      next.add(idx);
    }
    setSelectedRowIndices(next);
  };

  const selectableIndices = useMemo(
    () =>
      mappedRows
        .filter((r) => r.matchStatus !== 'already_deducted' && r.matchStatus !== 'not_found' && r.amount > 0)
        .map((r) => r.rowIndex),
    [mappedRows]
  );

  const toggleSelectAll = () => {
    if (selectableIndices.length > 0 && selectableIndices.every((idx) => selectedRowIndices.has(idx))) {
      setSelectedRowIndices(new Set());
    } else {
      setSelectedRowIndices(new Set(selectableIndices));
    }
  };

  const selectedRows = mappedRows.filter((r) => r.selected && r.matchedHospital);
  const totalDeductionAmount = selectedRows.reduce((sum, r) => sum + r.amount, 0);

  // Download pre-filled Excel billing template matching imported hospitals
  const handleDownloadBillingTemplate = () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const monthLabel = getCurrentThaiMonthLabel();
    const invPrefix = `INV-${todayIso.slice(2, 7).replace('-', '')}`;

    const rows =
      hospitals.length > 0
        ? hospitals.slice(0, 500).map((h, idx) => ({
            รอบบิล: monthLabel,
            วันที่วางบิล: todayIso,
            HCODE: h.hcode,
            ชื่อโรงพยาบาล: h.name,
            เลขที่ใบแจ้งหนี้: `${invPrefix}-${String(idx + 1).padStart(4, '0')}`,
            ยอดวางบิล: 0,
            'จำนวน Transaction': 0,
            หมายเหตุ: '',
          }))
        : [
            {
              รอบบิล: monthLabel,
              วันที่วางบิล: todayIso,
              HCODE: '11079',
              ชื่อโรงพยาบาล: 'โรงพยาบาลเขาวง',
              เลขที่ใบแจ้งหนี้: `${invPrefix}-0001`,
              ยอดวางบิล: 50000,
              'จำนวน Transaction': 1000,
              หมายเหตุ: 'รอบวางบิลประจำเดือน',
            },
          ];

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 18 },
      { wch: 14 },
      { wch: 10 },
      { wch: 28 },
      { wch: 18 },
      { wch: 14 },
      { wch: 18 },
      { wch: 24 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'วางบิลตัดวงเงิน');
    XLSX.writeFile(wb, `HealthRider_Billing_Template_${todayIso}.xlsx`);
  };

  // Upload real Excel / CSV billing usage sheet
  const handleUploadBillingFile = async (file: File) => {
    setUploadError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setUploadError('รองรับเฉพาะไฟล์ .xlsx, .xls หรือ .csv เท่านั้น');
      return;
    }

    try {
      setIsConnecting(true);
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        setUploadError('ไม่พบข้อมูลในไฟล์ Excel');
        return;
      }
      const ws = wb.Sheets[firstSheet];
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
        defval: '',
        raw: true,
      });

      const todayIso = new Date().toISOString().slice(0, 10);
      const defaultMonth = getCurrentThaiMonthLabel();

      const parsed: RawBillingSheetRow[] = jsonRows
        .map((raw, idx) => {
          const norm: Record<string, unknown> = {};
          Object.entries(raw).forEach(([k, v]) => {
            norm[normalizeBillingHeader(k)] = v;
          });
          const hcode = String(pickBillingField(norm, 'hcode') || '').trim();
          const hospitalName = String(pickBillingField(norm, 'hospitalName') || '').trim();
          const amountVal = parseBudgetNumber(pickBillingField(norm, 'amount')) ?? 0;
          const tripsVal = Math.max(0, Math.round(parseBudgetNumber(pickBillingField(norm, 'trips')) ?? 0));
          const parsedDate = parseExcelDateToIso(pickBillingField(norm, 'date')) || todayIso;
          const monthStr = String(pickBillingField(norm, 'month') || '').trim() || defaultMonth;
          const invStr =
            String(pickBillingField(norm, 'inv') || '').trim() ||
            `INV-${parsedDate.slice(2, 7).replace('-', '')}-${String(idx + 1).padStart(4, '0')}`;
          const notesStr = String(pickBillingField(norm, 'notes') || '').trim();

          return {
            month: monthStr,
            date: parsedDate,
            hcode,
            hospitalName,
            inv: invStr,
            amount: amountVal,
            trips: tripsVal,
            notes: notesStr,
          };
        })
        .filter((r) => (r.hcode || r.hospitalName) && r.amount > 0);

      if (parsed.length === 0) {
        setUploadError('ไม่พบรายการที่มี HCODE/ชื่อโรงพยาบาล และยอดวางบิลมากกว่า 0 บาทในไฟล์');
        return;
      }

      setRawRows(parsed);
      setSourceLabel(`ไฟล์ Excel: ${file.name}`);
      setSheetTabName(firstSheet);
      setSelectedRowIndices(new Set(parsed.map((_, i) => i)));
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ยอดวางบิลได้'
      );
    } finally {
      setIsConnecting(false);
    }
  };

  // Handle Load Sample Data (uses imported hospitals if available)
  const handleLoadSample = () => {
    setUploadError(null);
    setIsConnecting(true);
    setTimeout(() => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const monthLabel = getCurrentThaiMonthLabel();

      const dynamicSample: RawBillingSheetRow[] =
        hospitals.length > 0 && !hospitals.some((h) => h.hcode === '10492')
          ? hospitals.slice(0, 5).map((h, i) => {
              const estAmount =
                h.totalBudget > 0
                  ? Math.max(10000, Math.round((h.totalBudget * 0.1) / 1000) * 1000)
                  : 50000;
              return {
                month: monthLabel,
                date: todayIso,
                hcode: h.hcode,
                hospitalName: h.name,
                inv: `INV-${todayIso.slice(2, 7).replace('-', '')}-${String(i + 1).padStart(4, '0')}`,
                amount: estAmount,
                trips: Math.round(estAmount / 50),
                notes: 'จำลองยอดวางบิลจากทะเบียน รพ. ที่นำเข้า',
              };
            })
          : SAMPLE_SHEET_DATA;

      setRawRows(dynamicSample);
      setSelectedRowIndices(new Set(dynamicSample.map((_, i) => i)));
      setIsConnecting(false);
    }, 300);
  };

  // Simulate Google Sheet Re-sync
  const handleSyncFromSheet = () => {
    setIsConnecting(true);
    setTimeout(() => {
      setIsConnecting(false);
    }, 500);
  };

  // Execute Deduction
  const handleExecuteDeduction = () => {
    if (selectedRows.length === 0) return;

    setIsDeducting(true);

    setTimeout(() => {
      const updatedHospitalsMap = new Map<string, HospitalContract>();
      const affectedNames: string[] = [];

      selectedRows.forEach((row) => {
        const hosp = row.matchedHospital;
        if (!hosp) return;

        const currentHosp = updatedHospitalsMap.get(hosp.id) || { ...hosp };
        affectedNames.push(currentHosp.name);

        const isMonthly = currentHosp.contractBillingType === 'monthly_billing';
        const newSpent = isMonthly
          ? currentHosp.spentBudget + row.amount
          : currentHosp.spentBudget + row.amount;
        const newRemaining = isMonthly ? 0 : currentHosp.totalBudget - newSpent;
        const newSpentPercent =
          !isMonthly && currentHosp.totalBudget > 0
            ? Math.round((newSpent / currentHosp.totalBudget) * 1000) / 10
            : 0;

        const newBillingRecord: MonthlyBillingRecord = {
          id: `bill-${Date.now()}-${row.rowIndex}`,
          month: row.month,
          invoiceNumber: row.invoiceNumber,
          billingDate: row.billingDate,
          amount: row.amount,
          tripsCount: row.tripsCount,
          status: 'หักจากวงเงินแล้ว',
          source: 'google_sheet',
          deductedAt: new Date().toLocaleString('th-TH'),
          deductedBy: `${currentRole.badge} (${currentRole.name})`,
          sheetRowIndex: row.rowIndex + 1,
          notes: row.notes,
        };

        const newAuditLog: AuditLogEntry = {
          id: `audit-bill-${Date.now()}-${row.rowIndex}`,
          timestamp: new Date().toLocaleString('th-TH'),
          editorName: currentRole.name,
          editorRole: currentRole.badge,
          action: 'ตัดยอดวางบิลรายเดือน',
          changesSummary: isMonthly
            ? `บันทึกวางบิลรายเดือน ${row.month} (${sourceLabel}) เลขที่ ${row.invoiceNumber} จำนวน ${row.amount.toLocaleString()} บาท (${currentHosp.name})`
            : `ตัดยอดวางบิลประจำเดือน ${row.month} (${sourceLabel}) เลขที่ ${row.invoiceNumber} จำนวน ${row.amount.toLocaleString()} บาท (วงเงินคงเหลือ ${newRemaining.toLocaleString()} บาท)`,
          details: isMonthly
            ? undefined
            : {
                billingDeduction: {
                  oldVal: currentHosp.remainingBudget,
                  newVal: newRemaining,
                },
              },
        };

        const updatedHosp = enrichHospitalAnalytics(
          {
            ...currentHosp,
            spentBudget: newSpent,
            remainingBudget: newRemaining,
            spentPercent: newSpentPercent,
            monthlyBillings: [newBillingRecord, ...(currentHosp.monthlyBillings || [])],
            auditLogs: [newAuditLog, ...(currentHosp.auditLogs || [])],
            lastUpdated: 'เพิ่งอัปเดตเมื่อสักครู่',
          },
          row.rowIndex
        );

        updatedHospitalsMap.set(hosp.id, updatedHosp);
      });

      const nextHospitals = hospitals.map((h) => updatedHospitalsMap.get(h.id) || h);

      const summary = {
        count: selectedRows.length,
        totalAmount: totalDeductionAmount,
        hospitalNames: Array.from(new Set(affectedNames)),
      };

      setDeductionSummary(summary);
      setIsDeducting(false);
      setActiveStep('success');

      onApplyDeductions(nextHospitals, summary);
    }, 500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full border border-slate-200 overflow-hidden my-4 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        {/* Top Header - Clean White Theme */}
        <div className="p-5 bg-white border-b border-slate-200 text-slate-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                นำเข้ายอดวางบิล / คำนวณการใช้วงเงินจากไฟล์ Excel หรือ Google Sheet
              </h2>
              <p className="text-[11px] text-slate-500">
                จับคู่ HCODE / ชื่อโรงพยาบาลจากทะเบียนที่นำเข้า เพื่อหักยอดใช้วงเงินสัญญาอัตโนมัติ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex items-center justify-between text-xs font-medium text-slate-600 shrink-0 flex-wrap gap-2">
          <div className="flex items-center gap-4">
            <span className={`flex items-center gap-1.5 ${activeStep === 'preview' ? 'text-teal-700 font-bold' : ''}`}>
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                activeStep === 'preview' ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-700'
              }`}>1</span>
              <span>เลือกรายการ ({mappedRows.length})</span>
            </span>
            <span className="text-slate-300">→</span>
            <span className={`flex items-center gap-1.5 ${activeStep === 'confirm' ? 'text-teal-700 font-bold' : ''}`}>
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                activeStep === 'confirm' ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-700'
              }`}>2</span>
              <span>ยืนยันตัดยอด</span>
            </span>
            <span className="text-slate-300">→</span>
            <span className={`flex items-center gap-1.5 ${activeStep === 'success' ? 'text-emerald-700 font-bold' : ''}`}>
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                activeStep === 'success' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
              }`}>3</span>
              <span>เสร็จสิ้น</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadBillingTemplate}
              className="text-xs text-slate-700 hover:text-slate-900 font-medium flex items-center gap-1 bg-white hover:bg-slate-100 px-2.5 py-1 rounded-md border border-slate-300 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-teal-700" />
              <span>ดาวน์โหลดเทมเพลตตัดยอด (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={isConnecting}
              className="text-xs text-teal-700 hover:text-teal-900 font-medium flex items-center gap-1 bg-teal-50 hover:bg-teal-100 px-2.5 py-1 rounded-md border border-teal-200 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
              <span>โหลดข้อมูลตัวอย่าง</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white">
          {activeStep === 'preview' && (
            <>
              {/* Excel / CSV Billing Upload Box */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <UploadCloud className="w-4 h-4 text-emerald-700" />
                      <span className="text-xs font-bold text-slate-900">
                        อัปโหลดไฟล์ยอดวางบิล / การใช้งาน (.xlsx / .xls / .csv)
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    ระบบจะจับคู่ HCODE หรือชื่อโรงพยาบาลกับทะเบียนที่นำเข้า แล้วคำนวณยอดใช้ไปและคงเหลือให้ทันที
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadBillingFile(f);
                      e.target.value = '';
                    }}
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isConnecting}
                      className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>เลือกไฟล์ยอดวางบิล (.xlsx / .csv)</span>
                    </button>
                  </div>
                  {uploadError && (
                    <div className="text-[11px] text-rose-700 font-medium bg-rose-50 border border-rose-200 rounded-md px-2.5 py-1.5">
                      {uploadError}
                    </div>
                  )}
                </div>

                {/* Google Sheet Connection Box */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Link className="w-4 h-4 text-emerald-600" />
                      <span className="text-xs font-bold text-slate-800">
                        ลิงก์ Google Sheet วางบิล
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-md font-semibold border border-emerald-200">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      <span>พร้อมใช้งาน</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={sheetUrl}
                      onChange={(e) => setSheetUrl(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="sm:col-span-2 w-full text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={sheetTabName}
                        onChange={(e) => setSheetTabName(e.target.value)}
                        placeholder="ชื่อ Tab"
                        className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                      <button
                        type="button"
                        onClick={handleSyncFromSheet}
                        disabled={isConnecting}
                        className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isConnecting ? 'animate-spin' : ''}`} />
                        <span>ซิงค์</span>
                      </button>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500">
                    คอลัมน์ที่รองรับ: รอบบิล, วันที่วางบิล, HCODE, ชื่อโรงพยาบาล, เลขที่ใบแจ้งหนี้, ยอดวางบิล, จำนวน Transaction
                  </div>
                </div>
              </div>

              {/* Data Table */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      รายการวางบิลที่ตรวจพบ ({sourceLabel})
                    </h3>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                      พบ {mappedRows.length} รายการ
                    </span>
                  </div>

                  {mappedRows.length > 0 && (
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="text-teal-700 hover:text-teal-800 font-semibold underline underline-offset-2"
                      >
                        {selectableIndices.length > 0 && selectableIndices.every((idx) => selectedRowIndices.has(idx))
                          ? 'ยกเลิกการเลือกทั้งหมด'
                          : 'เลือกทั้งหมดที่ตัดยอดได้'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                        <tr>
                          <th className="py-3 px-3 text-center w-10">
                            <input
                              type="checkbox"
                              checked={selectableIndices.length > 0 && selectableIndices.every((idx) => selectedRowIndices.has(idx))}
                              onChange={toggleSelectAll}
                              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                            />
                          </th>
                          <th className="py-3 px-3">รอบบิล / วันที่</th>
                          <th className="py-3 px-3">รหัส / โรงพยาบาล</th>
                          <th className="py-3 px-3">เลขที่ใบแจ้งหนี้</th>
                          <th className="py-3 px-3 text-right">จำนวน Transaction</th>
                          <th className="py-3 px-3 text-right">ยอดวางบิล (บาท)</th>
                          <th className="py-3 px-3 text-right">วงเงินคงเหลือก่อนตัด</th>
                          <th className="py-3 px-3 text-right">คงเหลือหลังตัด</th>
                          <th className="py-3 px-3 text-center">สถานะการตัดยอด</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-sans">
                        {mappedRows.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-10 px-4 text-center text-slate-500 text-xs">
                              ยังไม่มีรายการวางบิล กรุณากด <strong>เลือกไฟล์ยอดวางบิล (.xlsx / .csv)</strong> หรือดาวน์โหลดเทมเพลตที่ดึงรายชื่อ รพ. ของคุณไปกรอกยอด
                            </td>
                          </tr>
                        ) : mappedRows.map((row) => {
                          const hosp = row.matchedHospital;
                          const currentRem = hosp?.remainingBudget || 0;
                          const estAfter = currentRem - row.amount;
                          const isMonthly = hosp?.contractBillingType === 'monthly_billing';

                          return (
                            <tr 
                              key={row.rowIndex}
                              className={`transition-colors ${
                                row.selected 
                                  ? 'bg-teal-50/40 hover:bg-teal-50/70' 
                                  : 'hover:bg-slate-50/80'
                              } ${row.alreadyDeducted ? 'opacity-60 bg-slate-50' : ''}`}
                            >
                              <td className="py-3 px-3 text-center">
                                <input
                                  type="checkbox"
                                  disabled={row.alreadyDeducted || row.matchStatus === 'not_found'}
                                  checked={row.selected}
                                  onChange={() => toggleSelectRow(row.rowIndex)}
                                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer disabled:cursor-not-allowed"
                                />
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <div className="font-semibold text-slate-800">{row.month}</div>
                                <div className="text-[11px] text-slate-500">{row.billingDate}</div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                  <span>{formatTableHospitalName(row.hospitalName)}</span>
                                  {hosp && (
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-mono">
                                      {hosp.hcode}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {hosp ? `${hosp.province} (${hosp.region})` : 'ไม่พบข้อมูลในระบบ'}
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                                {row.invoiceNumber}
                              </td>
                              <td className="py-3 px-3 text-right font-medium text-slate-700">
                                {row.tripsCount.toLocaleString()} Transaction
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-emerald-800 whitespace-nowrap">
                                {row.amount.toLocaleString()} ฿
                              </td>
                              <td className="py-3 px-3 text-right font-medium text-slate-600 whitespace-nowrap">
                                {isMonthly ? (
                                  <span className="text-blue-600 font-semibold">รายเดือน (ตามจริง)</span>
                                ) : (
                                  `${currentRem.toLocaleString()} ฿`
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-bold whitespace-nowrap">
                                {isMonthly ? (
                                  <span className="text-blue-600 font-semibold">รายเดือน</span>
                                ) : (
                                  <span className={estAfter < 0 ? 'text-rose-600' : estAfter < 100000 ? 'text-amber-600' : 'text-slate-800'}>
                                    {estAfter.toLocaleString()} ฿
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                {row.alreadyDeducted ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                    <Check className="w-3 h-3 text-slate-500" />
                                    <span>เคยตัดยอดแล้ว</span>
                                  </span>
                                ) : row.matchStatus === 'not_found' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 border border-rose-200">
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>ไม่พบ รพ.</span>
                                  </span>
                                ) : row.matchStatus === 'exceeds_budget' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>งบไม่พอตัด</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>พร้อมตัดยอด</span>
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Bottom Summary Bar */}
              <div className="p-4 bg-teal-50 border border-teal-200 rounded-xl flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold text-sm">
                    {selectedRows.length}
                  </div>
                  <div>
                    <div className="text-xs text-teal-800 font-semibold">
                      เลือก {selectedRows.length} / {mappedRows.length} รายการ
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="text-[11px] text-slate-600 block">ยอดรวมตัดวงเงิน</span>
                    <span className="text-lg font-bold text-teal-900 font-mono">
                      {totalDeductionAmount.toLocaleString()} บาท
                    </span>
                  </div>

                  <button
                    onClick={() => setActiveStep('confirm')}
                    disabled={selectedRows.length === 0}
                    className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all active:scale-95"
                  >
                    <span>ดำเนินการตัดยอด ({selectedRows.length})</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}

          {activeStep === 'confirm' && (
            <div className="max-w-2xl mx-auto py-6 space-y-6">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-teal-100 text-teal-800 mx-auto flex items-center justify-center border border-teal-200">
                  <DollarSign className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  ยืนยันตัดยอดวางบิลจากวงเงินสัญญา
                </h3>
              </div>

              <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 space-y-3">
                <div className="flex justify-between text-xs py-1 border-b border-slate-200">
                  <span className="text-slate-600">จำนวนโรงพยาบาลที่ตัดยอด:</span>
                  <span className="font-bold text-slate-900">{selectedRows.length} แห่ง</span>
                </div>
                <div className="flex justify-between text-xs py-1 border-b border-slate-200">
                  <span className="text-slate-600">ยอดเงินรวมทั้งหมด:</span>
                  <span className="font-bold text-emerald-700 text-sm font-mono">
                    {totalDeductionAmount.toLocaleString()} บาท
                  </span>
                </div>
                <div className="flex justify-between text-xs py-1 border-b border-slate-200">
                  <span className="text-slate-600">ผู้ดำเนินการ:</span>
                  <span className="font-medium text-slate-900">{currentRole.name} ({currentRole.badge})</span>
                </div>
                <div className="flex justify-between text-xs py-1">
                  <span className="text-slate-600">แหล่งที่มา:</span>
                  <span className="font-mono text-slate-700">{sourceLabel} ({sheetTabName})</span>
                </div>
              </div>

              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => setActiveStep('preview')}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold transition-colors"
                >
                  ย้อนกลับแก้ไข
                </button>
                <button
                  onClick={handleExecuteDeduction}
                  disabled={isDeducting}
                  className="px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all active:scale-95"
                >
                  {isDeducting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>กำลังประมวลผลตัดยอด...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>ยืนยันตัดยอด {totalDeductionAmount.toLocaleString()} บาท</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {activeStep === 'success' && deductionSummary && (
            <div className="max-w-xl mx-auto py-8 text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center border-2 border-emerald-300 shadow-sm">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900">
                  ตัดยอดวางบิลเรียบร้อยแล้ว
                </h3>
              </div>

              <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-emerald-800 font-medium">โรงพยาบาลที่ตัดยอด:</span>
                  <span className="font-bold text-emerald-950">{deductionSummary.count} แห่ง</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-800 font-medium">ยอดเงินที่ตัดรวม:</span>
                  <span className="font-bold text-emerald-950 font-mono">
                    {deductionSummary.totalAmount.toLocaleString()} บาท
                  </span>
                </div>
                <div className="pt-2 border-t border-emerald-200 text-[11px] text-emerald-700">
                  รายชื่อโรงพยาบาล: {deductionSummary.hospitalNames.join(', ')}
                </div>
              </div>

              <button
                onClick={onClose}
                className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                ปิดหน้าต่างและกลับสู่ระบบ
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
