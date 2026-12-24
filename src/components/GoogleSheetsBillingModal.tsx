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
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileWarning,
  Layers,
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
  findMatchingHospitalIndex,
  parseExcelDateToIso,
  parseBudgetNumber,
} from '../utils/excelHospitalImport';

export interface BillingSheetRow {
  rowIndex: number;
  month: string;
  monthName: string;
  year: string;
  billingDate: string;
  hcode: string;
  cusId?: string;
  hospitalName: string;
  invoiceNumber: string;
  caretakerName?: string;
  amount: number;
  tripsCount: number;
  matchedHospital?: HospitalContract;
  existingBill?: MonthlyBillingRecord;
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
    summary: { count: number; addedCount: number; updatedCount: number; totalAmount: number; hospitalNames: string[] },
    onProgress?: (saved: number, total: number) => void
  ) => Promise<void> | void;
}

interface RawBillingSheetRow {
  month: string;
  monthName: string;
  year: string;
  date: string;
  hcode: string;
  cusId: string;
  hospitalName: string;
  inv: string;
  caretaker: string;
  amount: number;
  trips: number;
  notes: string;
}

function normalizeBillingHeader(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-./()]+/g, '');
}

function normalizeLookupCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-_]+/g, '');
}

function stripLeadingZeros(raw: string): string {
  return normalizeLookupCode(raw).replace(/^0+/, '');
}

const BILLING_HEADER_ALIASES: Record<string, string[]> = {
  month: ['รอบบริการเดือน', 'รอบบริการ', 'รอบบิล', 'รอบเดือน', 'เดือน', 'เดือนปี', 'month', 'period'],
  year: ['ปี', 'ปีพศ', 'ปีคศ', 'year', 'fiscalyear', 'fy'],
  date: ['วันที่วางบิล', 'วันที่', 'billingdate', 'date', 'invoicedate'],
  hcode: ['hcode', 'รหัสสถานพยาบาล', 'รหัสhcode', 'รพcode'],
  cusId: ['cusid', 'cuscode', 'cus', 'customerid', 'รหัสลูกค้า', 'รหัสcus'],
  hospitalName: ['รายชื่อโรงพยาบาล', 'ชื่อโรงพยาบาล', 'โรงพยาบาล', 'hospitalname', 'name'],
  inv: ['เลขinvoice', 'เลขที่invoice', 'เลขที่ใบแจ้งหนี้', 'ใบแจ้งหนี้', 'invoice', 'inv', 'invoicenumber'],
  caretaker: ['ผู้ดูแล', 'ผู้รับผิดชอบ', 'caretaker', 'amname', 'am', 'accountmanager', 'owner'],
  amount: ['จำนวนเงินรวม', 'ยอดเงินรวม', 'ยอดวางบิล', 'ยอดเงิน', 'ยอดใช้จ่าย', 'จำนวนเงิน', 'รวมเงิน', 'amount', 'total', 'totalamount'],
  trips: ['จำนวนtransaction', 'transaction', 'transactions', 'จำนวนorder', 'order', 'orders', 'จำนวนเที่ยว', 'เที่ยวจัดส่ง', 'เที่ยว', 'trips', 'tripscount'],
  notes: ['หมายเหตุ', 'notes', 'note', 'remark'],
};

const THAI_MONTH_NAMES = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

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
  return `${THAI_MONTH_NAMES[now.getMonth()]} ${now.getFullYear() + 543}`;
}

function combineServiceMonthAndYear(
  rawMonth: unknown,
  rawYear: unknown,
  fallbackMonth: string
): { label: string; monthName: string; year: string } {
  const mStr = String(rawMonth ?? '').trim();
  const yStr = String(rawYear ?? '').trim();

  if (!mStr && !yStr) {
    const parts = fallbackMonth.split(/\s+/);
    return {
      label: fallbackMonth,
      monthName: parts[0] || THAI_MONTH_NAMES[new Date().getMonth()],
      year: parts[1] || String(new Date().getFullYear() + 543),
    };
  }

  let normalizedMonth = mStr;
  if (/^\d{1,2}$/.test(mStr)) {
    const idx = Number(mStr) - 1;
    if (idx >= 0 && idx < 12) normalizedMonth = THAI_MONTH_NAMES[idx];
  }

  // Extract year if already embedded inside month column (e.g. "ธันวาคม 2569")
  const embeddedYearMatch = normalizedMonth.match(/(\d{4})/);
  if (embeddedYearMatch) {
    const embeddedMonthIdx = THAI_MONTH_NAMES.findIndex((m) => normalizedMonth.includes(m));
    const yr = Number(embeddedYearMatch[1]);
    const beYear = yr < 2400 ? String(yr + 543) : String(yr);
    const cleanMonth = embeddedMonthIdx >= 0 ? THAI_MONTH_NAMES[embeddedMonthIdx] : normalizedMonth;
    return {
      label: `${cleanMonth} ${beYear}`,
      monthName: cleanMonth,
      year: beYear,
    };
  }

  let normalizedYear = yStr;
  if (/^\d{4}$/.test(yStr)) {
    const yr = Number(yStr);
    normalizedYear = yr < 2400 ? String(yr + 543) : String(yr);
  } else if (/^\d{2}$/.test(yStr)) {
    normalizedYear = `25${yStr}`;
  } else if (!normalizedYear) {
    const fallbackYearMatch = fallbackMonth.match(/(\d{4})/);
    normalizedYear = fallbackYearMatch ? fallbackYearMatch[1] : String(new Date().getFullYear() + 543);
  }

  if (!normalizedMonth) {
    const fallbackMonthName = THAI_MONTH_NAMES.find((m) => fallbackMonth.includes(m)) || THAI_MONTH_NAMES[new Date().getMonth()];
    normalizedMonth = fallbackMonthName;
  }

  return {
    label: `${normalizedMonth} ${normalizedYear}`.trim(),
    monthName: normalizedMonth,
    year: normalizedYear,
  };
}

type DuplicateMode = 'skip' | 'update';
type MonthAssignMode = 'override' | 'fallback';
type PreviewStatusFilter = 'all' | 'ready' | 'duplicate' | 'not_found' | 'exceeds_budget';

export const GoogleSheetsBillingModal: React.FC<GoogleSheetsBillingModalProps> = ({
  hospitals,
  currentRole,
  onClose,
  onApplyDeductions,
}) => {
  const initialNow = new Date();
  const [selectedMonthName, setSelectedMonthName] = useState<string>(
    () => THAI_MONTH_NAMES[initialNow.getMonth()]
  );
  const [selectedYearBE, setSelectedYearBE] = useState<string>(
    () => String(initialNow.getFullYear() + 543)
  );
  const [monthAssignMode, setMonthAssignMode] = useState<MonthAssignMode>('override');

  const selectableYearsBE = useMemo(() => {
    const cur = new Date().getFullYear() + 543;
    return [cur - 2, cur - 1, cur, cur + 1, cur + 2].map(String);
  }, []);

  const selectedPeriodLabel = `${selectedMonthName} ${selectedYearBE}`;

  const [sourceLabel, setSourceLabel] = useState<string>('');
  const [workbookRef, setWorkbookRef] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheetName, setActiveSheetName] = useState<string>('');
  const [skippedZeroRows, setSkippedZeroRows] = useState<number>(0);

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveProgress, setSaveProgress] = useState<{ saved: number; total: number }>({ saved: 0, total: 0 });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [rawRows, setRawRows] = useState<RawBillingSheetRow[]>([]);
  const [selectedRowIndices, setSelectedRowIndices] = useState<Set<number>>(() => new Set());
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('skip');
  const [previewFilter, setPreviewFilter] = useState<PreviewStatusFilter>('all');
  const [previewSearch, setPreviewSearch] = useState<string>('');
  const [previewPage, setPreviewPage] = useState<number>(1);
  const [previewPageSize, setPreviewPageSize] = useState<number>(50);

  const [activeStep, setActiveStep] = useState<'preview' | 'confirm' | 'success'>('preview');
  const [deductionSummary, setDeductionSummary] = useState<{
    count: number;
    addedCount: number;
    updatedCount: number;
    totalAmount: number;
    hospitalNames: string[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Fast O(1) lookup maps for matching 500+ rows instantaneously
  const hospitalIndexes = useMemo(() => {
    const byHcode = new Map<string, HospitalContract>();
    const byHcodeNoZero = new Map<string, HospitalContract>();
    const byCusId = new Map<string, HospitalContract>();

    hospitals.forEach((h) => {
      if (h.hcode) {
        const key = normalizeLookupCode(h.hcode);
        if (key && !byHcode.has(key)) byHcode.set(key, h);
        const noZero = stripLeadingZeros(h.hcode);
        if (noZero && !byHcodeNoZero.has(noZero)) byHcodeNoZero.set(noZero, h);
      }
      if (h.cusCode) {
        const cKey = normalizeLookupCode(h.cusCode);
        if (cKey && !byCusId.has(cKey)) byCusId.set(cKey, h);
      }
    });

    return { byHcode, byHcodeNoZero, byCusId };
  }, [hospitals]);

  // Parse a specific worksheet inside an already-loaded workbook
  const parseWorksheet = (wb: XLSX.WorkBook, sheetName: string, fileLabel: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) {
      setUploadError('ไม่พบข้อมูลในชีทที่เลือก');
      return;
    }

    const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: '',
      raw: true,
    });

    const todayIso = new Date().toISOString().slice(0, 10);
    const fallbackMonth = selectedPeriodLabel || getCurrentThaiMonthLabel();

    let zeroSkipped = 0;
    const parsed: RawBillingSheetRow[] = [];

    jsonRows.forEach((raw, idx) => {
      const norm: Record<string, unknown> = {};
      Object.entries(raw).forEach(([k, v]) => {
        norm[normalizeBillingHeader(k)] = v;
      });
      const hcode = String(pickBillingField(norm, 'hcode') || '').trim();
      const cusId = String(pickBillingField(norm, 'cusId') || '').trim();
      const hospitalName = String(pickBillingField(norm, 'hospitalName') || '').trim();
      const caretaker = String(pickBillingField(norm, 'caretaker') || '').trim();
      const amountVal = parseBudgetNumber(pickBillingField(norm, 'amount')) ?? 0;
      const tripsVal = Math.max(0, Math.round(parseBudgetNumber(pickBillingField(norm, 'trips')) ?? 0));
      const parsedDate = parseExcelDateToIso(pickBillingField(norm, 'date')) || todayIso;
      const period = combineServiceMonthAndYear(
        pickBillingField(norm, 'month'),
        pickBillingField(norm, 'year'),
        fallbackMonth
      );
      const invStr =
        String(pickBillingField(norm, 'inv') || '').trim() ||
        `INV-${parsedDate.slice(2, 7).replace('-', '')}-${String(idx + 1).padStart(4, '0')}`;
      const notesStr = String(pickBillingField(norm, 'notes') || '').trim();

      if (!hcode && !cusId && !hospitalName) return;
      if (amountVal <= 0) {
        zeroSkipped++;
        return;
      }

      parsed.push({
        month: period.label,
        monthName: period.monthName,
        year: period.year,
        date: parsedDate,
        hcode,
        cusId,
        hospitalName,
        inv: invStr,
        caretaker,
        amount: amountVal,
        trips: tripsVal,
        notes: notesStr,
      });
    });

    setSkippedZeroRows(zeroSkipped);

    if (parsed.length === 0) {
      setRawRows([]);
      setSelectedRowIndices(new Set());
      setUploadError(
        'ไม่พบรายการที่มียอดจำนวนเงินรวมมากกว่า 0 บาท (ตรวจสอบชื่อหัวคอลัมน์: Hcode, Cus ID, รายชื่อโรงพยาบาล, เลข Invoice, จำนวนเงินรวม, รอบบริการ(เดือน), ปี)'
      );
      return;
    }

    setUploadError(null);
    setSaveError(null);
    setRawRows(parsed);
    setSourceLabel(fileLabel);
    setActiveSheetName(sheetName);
    setSelectedRowIndices(new Set(parsed.map((_, i) => i)));
    setPreviewFilter('all');
    setPreviewSearch('');
    setPreviewPage(1);
  };

  // Match all parsed rows to hospitals using O(1) indexes + fuzzy fallback
  const mappedRows: BillingSheetRow[] = useMemo(() => {
    return rawRows.map((row, index) => {
      let matched: HospitalContract | undefined;

      if (row.hcode) {
        matched =
          hospitalIndexes.byHcode.get(normalizeLookupCode(row.hcode)) ||
          hospitalIndexes.byHcodeNoZero.get(stripLeadingZeros(row.hcode));
      }
      if (!matched && row.cusId) {
        matched = hospitalIndexes.byCusId.get(normalizeLookupCode(row.cusId));
      }
      if (!matched && (row.hcode || row.hospitalName)) {
        const matchedIdx = findMatchingHospitalIndex(row.hcode, row.hospitalName, hospitals);
        if (matchedIdx >= 0) matched = hospitals[matchedIdx];
      }

      let matchStatus: BillingSheetRow['matchStatus'] = 'matched';
      let alreadyDeducted = false;
      let existingBill: MonthlyBillingRecord | undefined;

      if (!matched) {
        matchStatus = 'not_found';
      } else {
        existingBill = row.inv
          ? matched.monthlyBillings?.find(
              (b) => b.status !== 'ยกเลิก' && b.invoiceNumber === row.inv
            )
          : undefined;

        if (existingBill) {
          matchStatus = 'already_deducted';
          alreadyDeducted = true;
        } else if (
          matched.contractBillingType !== 'monthly_billing' &&
          row.amount > matched.remainingBudget
        ) {
          matchStatus = 'exceeds_budget';
        }
      }

      const canSelect =
        Boolean(matched) &&
        row.amount > 0 &&
        (duplicateMode === 'update' || !alreadyDeducted);

      const effectiveMonth =
        monthAssignMode === 'override' ? selectedPeriodLabel : row.month;
      const effectiveMonthName =
        monthAssignMode === 'override' ? selectedMonthName : row.monthName;
      const effectiveYear =
        monthAssignMode === 'override' ? selectedYearBE : row.year;

      return {
        rowIndex: index,
        month: effectiveMonth,
        monthName: effectiveMonthName,
        year: effectiveYear,
        billingDate: row.date,
        hcode: row.hcode || matched?.hcode || '',
        cusId: row.cusId || matched?.cusCode || '',
        hospitalName: row.hospitalName || matched?.name || '-',
        invoiceNumber: row.inv,
        caretakerName: row.caretaker || matched?.amName || '',
        amount: row.amount,
        tripsCount: row.trips,
        matchedHospital: matched,
        existingBill,
        matchStatus,
        alreadyDeducted,
        selected: selectedRowIndices.has(index) && canSelect,
        notes: row.notes,
      };
    });
  }, [
    rawRows,
    hospitals,
    hospitalIndexes,
    selectedRowIndices,
    duplicateMode,
    monthAssignMode,
    selectedPeriodLabel,
    selectedMonthName,
    selectedYearBE,
  ]);

  // Summary counts for preview filter chips
  const statusCounts = useMemo(() => {
    let ready = 0;
    let duplicate = 0;
    let notFound = 0;
    let exceeds = 0;

    mappedRows.forEach((r) => {
      if (r.matchStatus === 'not_found') notFound++;
      else if (r.matchStatus === 'already_deducted') duplicate++;
      else if (r.matchStatus === 'exceeds_budget') {
        exceeds++;
        ready++;
      } else ready++;
    });

    return { total: mappedRows.length, ready, duplicate, notFound, exceeds };
  }, [mappedRows]);

  const filteredPreviewRows = useMemo(() => {
    return mappedRows.filter((r) => {
      if (previewFilter === 'ready' && r.matchStatus !== 'matched' && r.matchStatus !== 'exceeds_budget')
        return false;
      if (previewFilter === 'duplicate' && r.matchStatus !== 'already_deducted') return false;
      if (previewFilter === 'not_found' && r.matchStatus !== 'not_found') return false;
      if (previewFilter === 'exceeds_budget' && r.matchStatus !== 'exceeds_budget') return false;

      if (previewSearch.trim()) {
        const q = previewSearch.toLowerCase().trim();
        const hit =
          r.hcode.toLowerCase().includes(q) ||
          (r.cusId || '').toLowerCase().includes(q) ||
          r.hospitalName.toLowerCase().includes(q) ||
          r.invoiceNumber.toLowerCase().includes(q) ||
          r.month.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [mappedRows, previewFilter, previewSearch]);

  const previewTotalPages = Math.max(1, Math.ceil(filteredPreviewRows.length / previewPageSize));
  const safePreviewPage = Math.min(previewPage, previewTotalPages);
  const paginatedPreviewRows = filteredPreviewRows.slice(
    (safePreviewPage - 1) * previewPageSize,
    safePreviewPage * previewPageSize
  );

  const selectableIndices = useMemo(
    () =>
      mappedRows
        .filter(
          (r) =>
            Boolean(r.matchedHospital) &&
            r.amount > 0 &&
            (duplicateMode === 'update' || !r.alreadyDeducted)
        )
        .map((r) => r.rowIndex),
    [mappedRows, duplicateMode]
  );

  const toggleSelectRow = (idx: number) => {
    setSelectedRowIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectableIndices.length > 0 && selectableIndices.every((idx) => selectedRowIndices.has(idx))) {
      setSelectedRowIndices(new Set());
    } else {
      setSelectedRowIndices(new Set(selectableIndices));
    }
  };

  const selectedRows = mappedRows.filter((r) => r.selected && r.matchedHospital);
  const selectedAddCount = selectedRows.filter((r) => !r.alreadyDeducted).length;
  const selectedUpdateCount = selectedRows.filter((r) => r.alreadyDeducted).length;
  const selectedUniqueHospitals = useMemo(
    () => new Set(selectedRows.map((r) => r.matchedHospital?.id).filter(Boolean)).size,
    [selectedRows]
  );
  const totalDeductionAmount = selectedRows.reduce((sum, r) => sum + r.amount, 0);

  // Download pre-filled Excel billing template containing ALL hospitals (no 500 cap!)
  const handleDownloadBillingTemplate = () => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const currentMonthName = THAI_MONTH_NAMES[now.getMonth()];
    const currentBuddhistYear = now.getFullYear() + 543;
    const invPrefix = `INV-${todayIso.slice(2, 7).replace('-', '')}`;

    const rows =
      hospitals.length > 0
        ? hospitals.map((h, idx) => ({
            Hcode: h.hcode,
            'Cus ID': h.cusCode || '',
            รายชื่อโรงพยาบาล: h.name,
            'เลข Invoice': `${invPrefix}-${String(idx + 1).padStart(4, '0')}`,
            จำนวนเงินรวม: 0,
            'รอบบริการ(เดือน)': currentMonthName,
            ปี: currentBuddhistYear,
          }))
        : [
            {
              Hcode: '',
              'Cus ID': '',
              รายชื่อโรงพยาบาล: '',
              'เลข Invoice': `${invPrefix}-0001`,
              จำนวนเงินรวม: 0,
              'รอบบริการ(เดือน)': currentMonthName,
              ปี: currentBuddhistYear,
            },
          ];

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 14 },
      { wch: 34 },
      { wch: 20 },
      { wch: 16 },
      { wch: 18 },
      { wch: 10 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'เทมเพลตการวางบิล');
    XLSX.writeFile(wb, `HealthRider_Billing_Template_${hospitals.length}Hosp_${todayIso}.xlsx`);
  };

  // Export unmatched rows so finance can quickly fix Hcode / Cus ID and re-upload
  const handleExportUnmatched = () => {
    const unmatched = mappedRows.filter((r) => r.matchStatus === 'not_found');
    if (unmatched.length === 0) return;

    const rows = unmatched.map((r) => ({
      Hcode: r.hcode,
      'Cus ID': r.cusId || '',
      รายชื่อโรงพยาบาล: r.hospitalName,
      'เลข Invoice': r.invoiceNumber,
      จำนวนเงินรวม: r.amount,
      'รอบบริการ(เดือน)': r.monthName,
      ปี: r.year,
      สาเหตุ: 'ไม่พบ Hcode / Cus ID / ชื่อโรงพยาบาล ในระบบ',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 14 },
      { wch: 32 },
      { wch: 20 },
      { wch: 16 },
      { wch: 18 },
      { wch: 10 },
      { wch: 36 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'รายการไม่พบโรงพยาบาล');
    XLSX.writeFile(wb, `Billing_Unmatched_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // Handle Excel / CSV file upload
  const handleUploadBillingFile = async (file: File) => {
    setUploadError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setUploadError('รองรับเฉพาะไฟล์ .xlsx, .xls หรือ .csv เท่านั้น');
      return;
    }

    try {
      setIsParsing(true);
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
      if (!wb.SheetNames || wb.SheetNames.length === 0) {
        setUploadError('ไม่พบข้อมูลในไฟล์ Excel');
        return;
      }

      setWorkbookRef(wb);
      setSheetNames(wb.SheetNames);
      parseWorksheet(wb, wb.SheetNames[0], file.name);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ยอดวางบิลได้'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleChangeSheet = (nextSheet: string) => {
    if (!workbookRef) return;
    setActiveSheetName(nextSheet);
    parseWorksheet(workbookRef, nextSheet, sourceLabel);
  };

  // Execute batch import & await real Firestore save with live progress
  const handleExecuteImport = async () => {
    if (selectedRows.length === 0) return;

    setIsSaving(true);
    setSaveError(null);
    setSaveProgress({ saved: 0, total: selectedUniqueHospitals });

    try {
      const updatedHospitalsMap = new Map<string, HospitalContract>();
      const affectedNames: string[] = [];
      let addedCount = 0;
      let updatedCount = 0;
      const nowLabel = new Date().toLocaleString('th-TH');
      const editorLabel = `${currentRole.badge} (${currentRole.name})`;
      const importBatchId = `batch-${Date.now()}`;
      const importFileLabel = sourceLabel || `Excel_${selectedPeriodLabel}`;

      selectedRows.forEach((row) => {
        const hosp = row.matchedHospital;
        if (!hosp) return;

        const currentHosp = updatedHospitalsMap.get(hosp.id) || {
          ...hosp,
          monthlyBillings: [...(hosp.monthlyBillings || [])],
          auditLogs: [...(hosp.auditLogs || [])],
        };
        affectedNames.push(currentHosp.name);

        const isMonthly = currentHosp.contractBillingType === 'monthly_billing';
        const existingIdx = (currentHosp.monthlyBillings || []).findIndex(
          (b) => b.status !== 'ยกเลิก' && b.invoiceNumber === row.invoiceNumber
        );

        let nextBillings = currentHosp.monthlyBillings || [];
        let delta = row.amount;
        let auditAction: AuditLogEntry['action'] = 'ตัดยอดวางบิลรายเดือน';
        let auditSummary = '';

        if (existingIdx >= 0 && duplicateMode === 'update') {
          const oldBill = nextBillings[existingIdx];
          delta = row.amount - (oldBill.amount || 0);
          const mergedBill: MonthlyBillingRecord = {
            ...oldBill,
            month: row.month,
            cusId: row.cusId || oldBill.cusId || currentHosp.cusCode || undefined,
            billingDate: row.billingDate || oldBill.billingDate,
            caretakerName: row.caretakerName || oldBill.caretakerName || currentHosp.amName || undefined,
            amount: row.amount,
            tripsCount: row.tripsCount > 0 ? row.tripsCount : oldBill.tripsCount,
            notes: row.notes || oldBill.notes,
            updatedAt: nowLabel,
            updatedBy: editorLabel,
            importBatchId,
            importFileName: importFileLabel,
          };
          nextBillings = nextBillings.map((b, i) => (i === existingIdx ? mergedBill : b));
          updatedCount++;
          auditAction = 'แก้ไขข้อมูลวางบิลย้อนหลัง';
          auditSummary = `นำเข้า Excel (${importFileLabel}) อัปเดตบิลเดิม ${row.invoiceNumber} (${row.month}) จาก ${(oldBill.amount || 0).toLocaleString()} → ${row.amount.toLocaleString()} บาท`;
        } else {
          const newBillingRecord: MonthlyBillingRecord = {
            id: `bill-${Date.now()}-${row.rowIndex}`,
            month: row.month,
            cusId: row.cusId || currentHosp.cusCode || undefined,
            invoiceNumber: row.invoiceNumber,
            billingDate: row.billingDate,
            caretakerName: row.caretakerName || currentHosp.amName || undefined,
            amount: row.amount,
            tripsCount: row.tripsCount,
            status: 'หักจากวงเงินแล้ว',
            source: 'google_sheet',
            deductedAt: nowLabel,
            deductedBy: editorLabel,
            importBatchId,
            importFileName: importFileLabel,
            sheetRowIndex: row.rowIndex + 1,
            notes: row.notes || undefined,
          };
          nextBillings = [newBillingRecord, ...nextBillings];
          addedCount++;
          auditSummary = isMonthly
            ? `นำเข้า Excel วางบิล ${row.month} (${importFileLabel}) เลขที่ ${row.invoiceNumber} จำนวน ${row.amount.toLocaleString()} บาท`
            : `นำเข้า Excel ตัดยอด ${row.month} (${importFileLabel}) เลขที่ ${row.invoiceNumber} จำนวน ${row.amount.toLocaleString()} บาท`;
        }

        const newSpent = isMonthly
          ? Math.max(0, currentHosp.spentBudget + delta)
          : Math.max(0, currentHosp.spentBudget + delta);
        const newRemaining = isMonthly ? 0 : currentHosp.totalBudget - newSpent;
        const newSpentPercent =
          !isMonthly && currentHosp.totalBudget > 0
            ? Math.round((newSpent / currentHosp.totalBudget) * 1000) / 10
            : 0;

        const newAuditLog: AuditLogEntry = {
          id: `audit-bill-${Date.now()}-${row.rowIndex}`,
          timestamp: nowLabel,
          editorName: currentRole.name,
          editorRole: currentRole.badge,
          action: auditAction,
          changesSummary: auditSummary,
          details:
            !isMonthly && delta !== 0
              ? {
                  billingDeduction: {
                    oldVal: currentHosp.remainingBudget,
                    newVal: newRemaining,
                  },
                }
              : undefined,
        };

        const updatedHosp = enrichHospitalAnalytics(
          {
            ...currentHosp,
            spentBudget: newSpent,
            remainingBudget: newRemaining,
            spentPercent: newSpentPercent,
            monthlyBillings: nextBillings,
            auditLogs: [newAuditLog, ...(currentHosp.auditLogs || [])].slice(0, 100),
            lastUpdated: 'เพิ่งอัปเดตเมื่อสักครู่',
          },
          row.rowIndex
        );

        updatedHospitalsMap.set(hosp.id, updatedHosp);
      });

      const nextHospitals = hospitals.map((h) => updatedHospitalsMap.get(h.id) || h);
      const summary = {
        count: selectedRows.length,
        addedCount,
        updatedCount,
        totalAmount: totalDeductionAmount,
        hospitalNames: Array.from(new Set(affectedNames)),
      };

      setSaveProgress({ saved: 0, total: updatedHospitalsMap.size });
      await onApplyDeductions(nextHospitals, summary, (saved, total) => {
        setSaveProgress({ saved, total });
      });

      setDeductionSummary(summary);
      setActiveStep('success');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างบันทึกข้อมูลวางบิลลงระบบ'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const progressPct =
    saveProgress.total > 0
      ? Math.min(100, Math.round((saveProgress.saved / saveProgress.total) * 100))
      : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 bg-white border-b border-slate-200 text-slate-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                นำเข้าไฟล์ Excel การวางบิลรายเดือน (รองรับ 500+ โรงพยาบาลในครั้งเดียว)
              </h2>
              <p className="text-[11px] text-slate-500">
                จับคู่อัตโนมัติด้วย Hcode, Cus ID และรายชื่อโรงพยาบาล · บันทึกสะสมรายเดือนและอัปเดตยอดย้อนหลังได้
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex items-center justify-between text-xs font-medium text-slate-600 shrink-0 flex-wrap gap-2">
          <div className="flex items-center gap-4">
            <span className={`flex items-center gap-1.5 ${activeStep === 'preview' ? 'text-teal-700 font-bold' : ''}`}>
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                  activeStep === 'preview' ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                1
              </span>
              <span>อัปโหลดและตรวจสอบ ({mappedRows.length.toLocaleString()})</span>
            </span>
            <span className="text-slate-300">→</span>
            <span className={`flex items-center gap-1.5 ${activeStep === 'confirm' ? 'text-teal-700 font-bold' : ''}`}>
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                  activeStep === 'confirm' ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                2
              </span>
              <span>ยืนยันและบันทึก</span>
            </span>
            <span className="text-slate-300">→</span>
            <span className={`flex items-center gap-1.5 ${activeStep === 'success' ? 'text-emerald-700 font-bold' : ''}`}>
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                  activeStep === 'success' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                3
              </span>
              <span>เสร็จสิ้น</span>
            </span>
          </div>

          <button
            type="button"
            onClick={handleDownloadBillingTemplate}
            className="text-xs text-slate-800 hover:text-slate-950 font-semibold flex items-center gap-1.5 bg-white hover:bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-300 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-teal-700" />
            <span>ดาวน์โหลดเทมเพลตวางบิล (.xlsx ครบ {hospitals.length.toLocaleString()} รพ.)</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white">
          {activeStep === 'preview' && (
            <>
              {/* Full-width Drag & Drop Excel Upload Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleUploadBillingFile(f);
                }}
                className={`rounded-xl border-2 border-dashed p-5 transition-colors ${
                  isDragging
                    ? 'border-emerald-600 bg-emerald-50'
                    : 'border-emerald-300 bg-emerald-50/40'
                }`}
              >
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

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl bg-white border border-emerald-200 flex items-center justify-center shrink-0 text-emerald-700">
                      <UploadCloud className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900">
                        ลากไฟล์ Excel (.xlsx / .xls / .csv) มาวางที่นี่ หรือกดเลือกไฟล์
                      </div>
                      <div className="text-[11px] text-slate-600">
                        หัวคอลัมน์มาตรฐาน:{' '}
                        <span className="font-mono font-semibold text-slate-800">
                          Hcode · Cus ID · รายชื่อโรงพยาบาล · เลข Invoice · จำนวนเงินรวม · รอบบริการ(เดือน) · ปี
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        * หากใช้ Google Sheet ให้ดาวน์โหลดเป็นไฟล์ .xlsx หรือ .csv แล้วนำเข้าที่นี่ได้เลย
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                    {rawRows.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setRawRows([]);
                          setWorkbookRef(null);
                          setSheetNames([]);
                          setActiveSheetName('');
                          setSourceLabel('');
                          setSkippedZeroRows(0);
                          setSelectedRowIndices(new Set());
                          setUploadError(null);
                        }}
                        className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        ล้างไฟล์ที่เลือก
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isParsing}
                      className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      {isParsing ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <UploadCloud className="w-4 h-4" />
                      )}
                      <span>{sourceLabel ? 'เลือกไฟล์อื่น' : 'เลือกไฟล์ Excel วางบิล'}</span>
                    </button>
                  </div>
                </div>

                {/* Explicit Billing Month & Year Selector */}
                <div className="mt-4 pt-3 border-t border-emerald-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white/80 rounded-lg p-3 border border-emerald-200">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-bold text-slate-900 whitespace-nowrap">
                      วางบิลของรอบเดือน:
                    </span>
                    <select
                      value={selectedMonthName}
                      onChange={(e) => setSelectedMonthName(e.target.value)}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-bold text-teal-900 focus:outline-teal-600"
                    >
                      {THAI_MONTH_NAMES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <select
                      value={selectedYearBE}
                      onChange={(e) => setSelectedYearBE(e.target.value)}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono font-bold text-teal-900 focus:outline-teal-600"
                    >
                      {selectableYearsBE.map((yr) => (
                        <option key={yr} value={yr}>
                          พ.ศ. {yr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap text-[11px]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-teal-900">
                      <input
                        type="radio"
                        name="monthAssignMode"
                        checked={monthAssignMode === 'override'}
                        onChange={() => setMonthAssignMode('override')}
                        className="text-teal-600"
                      />
                      <span>ใช้ {selectedPeriodLabel} กับทุกรายการในไฟล์นี้</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                      <input
                        type="radio"
                        name="monthAssignMode"
                        checked={monthAssignMode === 'fallback'}
                        onChange={() => setMonthAssignMode('fallback')}
                        className="text-teal-600"
                      />
                      <span>ใช้เดือน/ปีจากคอลัมน์ในไฟล์ (ถ้ามี)</span>
                    </label>
                  </div>
                </div>

                {/* Multi-sheet picker + options when file is loaded */}
                {(sheetNames.length > 1 || rawRows.length > 0) && (
                  <div className="mt-4 pt-3 border-t border-emerald-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 flex-wrap">
                      {sheetNames.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-emerald-700" />
                          <span className="text-slate-700 font-semibold">เลือกชีท:</span>
                          <select
                            value={activeSheetName}
                            onChange={(e) => handleChangeSheet(e.target.value)}
                            className="px-2.5 py-1 bg-white border border-slate-300 rounded-md font-medium text-slate-900 focus:outline-teal-600"
                          >
                            {sheetNames.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {skippedZeroRows > 0 && (
                        <span className="text-[11px] text-slate-600 bg-white border border-slate-200 px-2.5 py-1 rounded-md">
                          ข้ามแถวที่ยอดเงินเป็น 0 หรือว่างจำนวน{' '}
                          <strong className="font-mono">{skippedZeroRows.toLocaleString()}</strong> แถว
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-[11px] font-semibold text-slate-700">หากพบเลข Invoice เดิม:</span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-800">
                        <input
                          type="radio"
                          name="duplicateMode"
                          checked={duplicateMode === 'skip'}
                          onChange={() => setDuplicateMode('skip')}
                          className="text-teal-600"
                        />
                        <span>ข้ามรายการซ้ำ</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-amber-800 font-semibold">
                        <input
                          type="radio"
                          name="duplicateMode"
                          checked={duplicateMode === 'update'}
                          onChange={() => setDuplicateMode('update')}
                          className="text-amber-600"
                        />
                        <span>อัปเดตยอดทับรายการเดิม</span>
                      </label>
                    </div>
                  </div>
                )}

                {uploadError && (
                  <div className="mt-3 text-xs text-rose-700 font-medium bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}
              </div>

              {/* Preview Filters & Actions */}
              {mappedRows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-1.5 flex-wrap text-xs">
                      {(
                        [
                          { id: 'all', label: `ทั้งหมด (${statusCounts.total.toLocaleString()})`, tone: 'slate' },
                          { id: 'ready', label: `พร้อมนำเข้า (${statusCounts.ready.toLocaleString()})`, tone: 'emerald' },
                          { id: 'duplicate', label: `Invoice เดิม (${statusCounts.duplicate.toLocaleString()})`, tone: 'amber' },
                          { id: 'not_found', label: `ไม่พบ รพ. (${statusCounts.notFound.toLocaleString()})`, tone: 'rose' },
                          ...(statusCounts.exceeds > 0
                            ? [{ id: 'exceeds_budget', label: `เกินวงเงิน (${statusCounts.exceeds.toLocaleString()})`, tone: 'amber' }]
                            : []),
                        ] as Array<{ id: PreviewStatusFilter; label: string; tone: string }>
                      ).map((chip) => {
                        const active = previewFilter === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() => {
                              setPreviewFilter(chip.id);
                              setPreviewPage(1);
                            }}
                            className={`px-2.5 py-1 rounded-md border font-semibold transition-colors ${
                              active
                                ? 'bg-teal-700 border-teal-700 text-white'
                                : chip.tone === 'rose' && statusCounts.notFound > 0
                                ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                                : chip.tone === 'emerald'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                : chip.tone === 'amber' && (chip.id === 'exceeds_budget' || statusCounts.duplicate > 0)
                                ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {statusCounts.notFound > 0 && (
                        <button
                          type="button"
                          onClick={handleExportUnmatched}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold"
                        >
                          <FileWarning className="w-3.5 h-3.5" />
                          <span>ส่งออกแถวที่ไม่พบ รพ. (.xlsx)</span>
                        </button>
                      )}
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={previewSearch}
                          onChange={(e) => {
                            setPreviewSearch(e.target.value);
                            setPreviewPage(1);
                          }}
                          placeholder="ค้นหา Hcode, Cus ID, รพ., Invoice..."
                          className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:outline-teal-600 focus:bg-white w-56"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="text-xs text-teal-700 hover:text-teal-900 font-semibold underline underline-offset-2 whitespace-nowrap"
                      >
                        {selectableIndices.length > 0 &&
                        selectableIndices.every((idx) => selectedRowIndices.has(idx))
                          ? 'ยกเลิกเลือกทั้งหมด'
                          : `เลือกทั้งหมด (${selectableIndices.length.toLocaleString()})`}
                      </button>
                    </div>
                  </div>

                  {/* Preview Table (7-column template order + status) */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                          <tr>
                            <th className="py-2.5 px-3 text-center w-10">
                              <input
                                type="checkbox"
                                checked={
                                  selectableIndices.length > 0 &&
                                  selectableIndices.every((idx) => selectedRowIndices.has(idx))
                                }
                                onChange={toggleSelectAll}
                                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                              />
                            </th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Hcode</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Cus ID</th>
                            <th className="py-2.5 px-3 min-w-[200px]">รายชื่อโรงพยาบาล</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">เลข Invoice</th>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">จำนวนเงินรวม</th>
                            <th className="py-2.5 px-3 text-center whitespace-nowrap">รอบบริการ(เดือน)</th>
                            <th className="py-2.5 px-3 text-center whitespace-nowrap">ปี</th>
                            <th className="py-2.5 px-3 text-center whitespace-nowrap">สถานะ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {paginatedPreviewRows.map((row) => {
                            const hosp = row.matchedHospital;
                            const disabled =
                              !hosp || (duplicateMode === 'skip' && Boolean(row.alreadyDeducted));

                            return (
                              <tr
                                key={row.rowIndex}
                                className={`transition-colors ${
                                  row.selected
                                    ? 'bg-teal-50/35 hover:bg-teal-50/70'
                                    : 'hover:bg-slate-50'
                                } ${disabled ? 'opacity-65 bg-slate-50/60' : ''}`}
                              >
                                <td className="py-2 px-3 text-center">
                                  <input
                                    type="checkbox"
                                    disabled={disabled}
                                    checked={row.selected}
                                    onChange={() => toggleSelectRow(row.rowIndex)}
                                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer disabled:cursor-not-allowed"
                                  />
                                </td>
                                <td className="py-2 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                                  {row.hcode || '-'}
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                                  {row.cusId || '-'}
                                </td>
                                <td className="py-2 px-3">
                                  <div className="font-semibold text-slate-900">
                                    {formatTableHospitalName(row.hospitalName)}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {hosp
                                      ? hosp.contractBillingType === 'monthly_billing'
                                        ? `${hosp.province} · รายเดือน`
                                        : `${hosp.province} · คงเหลือ ${hosp.remainingBudget.toLocaleString()} ฿`
                                      : 'ไม่พบในทะเบียนโรงพยาบาล'}
                                  </div>
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                                  {row.invoiceNumber}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-800 whitespace-nowrap">
                                  {row.amount.toLocaleString()} ฿
                                  {row.alreadyDeducted && row.existingBill && duplicateMode === 'update' && (
                                    <div className="text-[10px] font-normal text-amber-700">
                                      เดิม {row.existingBill.amount.toLocaleString()} ฿
                                    </div>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-center text-teal-800 font-medium whitespace-nowrap">
                                  {row.monthName}
                                </td>
                                <td className="py-2 px-3 text-center font-mono text-slate-700 whitespace-nowrap">
                                  {row.year}
                                </td>
                                <td className="py-2 px-3 text-center whitespace-nowrap">
                                  {row.alreadyDeducted ? (
                                    duplicateMode === 'update' ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                                        <RefreshCw className="w-3 h-3" />
                                        <span>จะอัปเดตทับ</span>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                        <Check className="w-3 h-3" />
                                        <span>มีแล้ว (ข้าม)</span>
                                      </span>
                                    )
                                  ) : row.matchStatus === 'not_found' ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-700 border border-rose-200">
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>ไม่พบ รพ.</span>
                                    </span>
                                  ) : row.matchStatus === 'exceeds_budget' ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>เกินงบคงเหลือ</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      <span>พร้อมนำเข้า</span>
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Preview Pagination */}
                    <div className="bg-slate-50 border-t border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 font-mono tabular-nums">
                        หน้า {safePreviewPage} / {previewTotalPages} (แสดง {filteredPreviewRows.length.toLocaleString()} แถว)
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          value={previewPageSize}
                          onChange={(e) => {
                            setPreviewPageSize(Number(e.target.value));
                            setPreviewPage(1);
                          }}
                          className="border border-slate-300 rounded px-2 py-0.5 text-slate-700 bg-white text-[11px]"
                        >
                          <option value={50}>50 แถว/หน้า</option>
                          <option value={100}>100 แถว/หน้า</option>
                        </select>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewPage(1)}
                            disabled={safePreviewPage <= 1}
                            className="p-1 rounded border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100"
                          >
                            <ChevronsLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                            disabled={safePreviewPage <= 1}
                            className="p-1 rounded border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewPage((p) => Math.min(previewTotalPages, p + 1))}
                            disabled={safePreviewPage >= previewTotalPages}
                            className="p-1 rounded border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewPage(previewTotalPages)}
                            disabled={safePreviewPage >= previewTotalPages}
                            className="p-1 rounded border border-slate-300 bg-white disabled:opacity-40 hover:bg-slate-100"
                          >
                            <ChevronsRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Summary Bar */}
              <div className="p-4 bg-teal-50 border border-teal-200 rounded-xl flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                  <div className="px-3 h-10 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-sm font-mono tabular-nums">
                    {selectedRows.length.toLocaleString()}
                  </div>
                  <div className="text-xs">
                    <div className="text-teal-900 font-bold">
                      เลือกนำเข้า {selectedRows.length.toLocaleString()} รายการ ({selectedUniqueHospitals.toLocaleString()} โรงพยาบาล)
                    </div>
                    <div className="text-[11px] text-teal-700">
                      เพิ่มใหม่ {selectedAddCount.toLocaleString()} · อัปเดตทับ {selectedUpdateCount.toLocaleString()} รายการ
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="text-[11px] text-slate-600 block">จำนวนเงินรวมสุทธิ</span>
                    <span className="text-lg font-bold text-teal-950 font-mono tabular-nums">
                      {totalDeductionAmount.toLocaleString()} บาท
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSaveError(null);
                      setActiveStep('confirm');
                    }}
                    disabled={selectedRows.length === 0}
                    className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                  >
                    <span>ดำเนินการนำเข้า ({selectedRows.length.toLocaleString()})</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}

          {activeStep === 'confirm' && (
            <div className="max-w-2xl mx-auto py-6 space-y-6">
              <div className="text-center space-y-1.5">
                <div className="w-12 h-12 rounded-full bg-teal-100 text-teal-800 mx-auto flex items-center justify-center border border-teal-200">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  ยืนยันนำเข้าข้อมูลวางบิลจากไฟล์ Excel
                </h3>
                <p className="text-xs text-slate-500">
                  ระบบจะบันทึกข้อมูลแบบแบ่งชุด (Batch) ลงฐานข้อมูล Firestore พร้อมแสดงความคืบหน้าจริง
                </p>
              </div>

              <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 space-y-3 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-600">ไฟล์ต้นทาง:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {sourceLabel} ({activeSheetName})
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-600">รอบเดือนที่วางบิล:</span>
                  <span className="font-bold text-teal-800">
                    {monthAssignMode === 'override'
                      ? `${selectedPeriodLabel} (ใช้กับทุกรายการ)`
                      : `ตามไฟล์ Excel (ค่าเริ่มต้น ${selectedPeriodLabel})`}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-600">จำนวนโรงพยาบาลที่อัปเดต:</span>
                  <span className="font-bold text-slate-900 font-mono tabular-nums">
                    {selectedUniqueHospitals.toLocaleString()} แห่ง
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-600">เพิ่มใหม่ / อัปเดตทับบิลเดิม:</span>
                  <span className="font-semibold text-slate-900 font-mono tabular-nums">
                    +{selectedAddCount.toLocaleString()} / อัปเดต {selectedUpdateCount.toLocaleString()} รายการ
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-600">จำนวนเงินรวมทั้งหมด:</span>
                  <span className="font-bold text-emerald-700 text-sm font-mono tabular-nums">
                    {totalDeductionAmount.toLocaleString()} บาท
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">ผู้ดำเนินการ:</span>
                  <span className="font-medium text-slate-900">
                    {currentRole.name} ({currentRole.badge})
                  </span>
                </div>
              </div>

              {isSaving && (
                <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-teal-900">
                    <span className="flex items-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-teal-700" />
                      <span>กำลังบันทึกลงฐานข้อมูล Firestore...</span>
                    </span>
                    <span className="font-mono tabular-nums">
                      {saveProgress.saved.toLocaleString()} / {saveProgress.total.toLocaleString()} ({progressPct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-teal-200">
                    <div
                      className="h-full bg-teal-600 transition-all duration-200"
                      style={{ width: `${Math.max(4, progressPct)}%` }}
                    />
                  </div>
                </div>
              )}

              {saveError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <div>
                    <div className="font-bold">บันทึกไม่สำเร็จ</div>
                    <div className="mt-0.5 break-all">{saveError}</div>
                  </div>
                </div>
              )}

              <div className="flex gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => setActiveStep('preview')}
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold transition-colors"
                >
                  ย้อนกลับตรวจสอบ
                </button>
                <button
                  type="button"
                  onClick={() => void handleExecuteImport()}
                  disabled={isSaving}
                  className="px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>กำลังบันทึก...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>ยืนยันนำเข้า {selectedRows.length.toLocaleString()} รายการ</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {activeStep === 'success' && deductionSummary && (
            <div className="max-w-xl mx-auto py-8 text-center space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center border-2 border-emerald-300">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900">
                  นำเข้าข้อมูลวางบิลรายเดือนสำเร็จแล้ว
                </h3>
                <p className="text-xs text-slate-500">
                  ข้อมูลถูกบันทึกสะสมลงฐานข้อมูล Firestore และสามารถตรวจสอบหรือแก้ไขย้อนหลังได้ในตารางวางบิลรายเดือน
                </p>
              </div>

              <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-emerald-800 font-medium">จำนวนรายการที่นำเข้า:</span>
                  <span className="font-bold text-emerald-950 font-mono tabular-nums">
                    {deductionSummary.count.toLocaleString()} รายการ
                    (เพิ่มใหม่ {deductionSummary.addedCount.toLocaleString()} · อัปเดต {deductionSummary.updatedCount.toLocaleString()})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-800 font-medium">โรงพยาบาลที่ได้รับข้อมูล:</span>
                  <span className="font-bold text-emerald-950 font-mono tabular-nums">
                    {deductionSummary.hospitalNames.length.toLocaleString()} แห่ง
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-800 font-medium">ยอดเงินรวมสุทธิ:</span>
                  <span className="font-bold text-emerald-950 font-mono tabular-nums">
                    {deductionSummary.totalAmount.toLocaleString()} บาท
                  </span>
                </div>
                <div className="pt-2 border-t border-emerald-200 text-[11px] text-emerald-800">
                  ตัวอย่างโรงพยาบาล: {deductionSummary.hospitalNames.slice(0, 8).join(', ')}
                  {deductionSummary.hospitalNames.length > 8
                    ? ` และอีก ${(deductionSummary.hospitalNames.length - 8).toLocaleString()} แห่ง`
                    : ''}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                ปิดหน้าต่างและดูตารางวางบิลรายเดือน
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
