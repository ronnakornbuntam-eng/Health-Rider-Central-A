import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Wallet,
  Receipt,
  FileSpreadsheet,
  Download,
  Search,
  Plus,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  Calendar,
  Clock,
  Ban,
  Trash2,
  RefreshCw,
  History,
  X,
} from 'lucide-react';
import {
  HospitalContract,
  MonthlyBillingRecord,
  AuditLogEntry,
  RoleConfig,
  formatTableHospitalName,
  enrichHospitalAnalytics,
} from '../data/contractsData';

interface FinanceBillingDashboardProps {
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  onSelectHospital: (hospital: HospitalContract) => void;
  onOpenGoogleSheetsSync: () => void;
  onApplyBillingRecord: (
    updatedHospital: HospitalContract,
    toastMessage: string
  ) => void;
  onBatchUpdateHospitals?: (
    updatedHospitals: HospitalContract[],
    toastMessage: string,
    onProgress?: (saved: number, total: number) => void
  ) => Promise<void>;
}

type DeleteTarget =
  | { kind: 'single'; hospital: HospitalContract; bill: MonthlyBillingRecord }
  | {
      kind: 'batch';
      batchId: string;
      fileName: string;
      months: string[];
      count: number;
      hospitalCount: number;
      totalAmount: number;
    }
  | {
      kind: 'month';
      month: string;
      count: number;
      hospitalCount: number;
      totalAmount: number;
    }
  | {
      kind: 'months';
      months: string[];
      isAll: boolean;
      count: number;
      hospitalCount: number;
      totalAmount: number;
    };

type FinanceTab = 'budget' | 'billing';

interface FlattenedBillingRow {
  bill: MonthlyBillingRecord;
  hospital: HospitalContract;
  billedTotalForHospital: number;
}

const ALL_REGIONS: Array<HospitalContract['region']> = [
  'ภาคกลาง',
  'ภาคเหนือ',
  'ภาคตะวันออกเฉียงเหนือ',
  'ภาคตะวันออก',
  'ภาคตะวันตก',
  'ภาคใต้',
];

const formatTHB = (val: number) => `${Math.round(val).toLocaleString('th-TH')} ฿`;
const formatMillionTHB = (val: number) =>
  Math.abs(val) >= 1_000_000
    ? `${(val / 1_000_000).toFixed(2)} ล้านบาท`
    : `${Math.round(val).toLocaleString('th-TH')} บาท`;

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const getCurrentThaiMonthLabel = (): string => {
  const now = new Date();
  return `${THAI_MONTHS[now.getMonth()]} ${now.getFullYear() + 543}`;
};

const getMonthSortKey = (label: string): number => {
  const clean = (label || '').trim();
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    return year * 100 + month;
  }
  const monthIdx = THAI_MONTHS.findIndex((m) => clean.includes(m));
  const yearMatch = clean.match(/(\d{4})/);
  if (monthIdx >= 0 && yearMatch) {
    const rawYear = Number(yearMatch[1]);
    const ceYear = rawYear >= 2400 ? rawYear - 543 : rawYear;
    return ceYear * 100 + (monthIdx + 1);
  }
  return 0;
};

const splitServiceMonthYear = (label: string): { monthName: string; year: string } => {
  const clean = (label || '').trim();
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})/);
  if (isoMatch) {
    const rawYear = Number(isoMatch[1]);
    const monthIdx = Number(isoMatch[2]) - 1;
    return {
      monthName: monthIdx >= 0 && monthIdx < 12 ? THAI_MONTHS[monthIdx] : clean,
      year: String(rawYear < 2400 ? rawYear + 543 : rawYear),
    };
  }
  const monthIdx = THAI_MONTHS.findIndex((m) => clean.includes(m));
  const yearMatch = clean.match(/(\d{4})/);
  if (monthIdx >= 0) {
    const yr = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear() + 543;
    return {
      monthName: THAI_MONTHS[monthIdx],
      year: String(yr < 2400 ? yr + 543 : yr),
    };
  }
  return {
    monthName: clean || '-',
    year: yearMatch ? yearMatch[1] : '-',
  };
};

const getSuggestedBillingMonths = (existing: string[]): string[] => {
  const now = new Date();
  const generated: string[] = [];
  for (let offset = 2; offset >= -12; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    generated.push(`${THAI_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`);
  }
  const merged = new Set<string>([...existing, ...generated]);
  return Array.from(merged).sort((a, b) => getMonthSortKey(b) - getMonthSortKey(a));
};

const getRegionShort = (reg: string) => {
  if (reg.includes('ตะวันออกเฉียงเหนือ')) return 'อีสาน';
  if (reg.includes('เหนือ')) return 'เหนือ';
  if (reg.includes('กลาง')) return 'กลาง';
  if (reg.includes('ตะวันออก')) return 'ตะวันออก';
  if (reg.includes('ตะวันตก')) return 'ตะวันตก';
  if (reg.includes('ใต้')) return 'ใต้';
  return reg;
};

export const FinanceBillingDashboard: React.FC<FinanceBillingDashboardProps> = ({
  hospitals,
  currentRole,
  onSelectHospital,
  onOpenGoogleSheetsSync,
  onApplyBillingRecord,
  onBatchUpdateHospitals,
}) => {
  const [activeTab, setActiveTab] = useState<FinanceTab>('budget');

  // Shared / Budget Tab Filters
  const [budgetSearch, setBudgetSearch] = useState<string>('');
  const [budgetRegion, setBudgetRegion] = useState<string>('all');
  const [budgetBillingType, setBudgetBillingType] = useState<'all' | 'annual' | 'monthly'>('all');
  const [budgetHealth, setBudgetHealth] = useState<'all' | 'normal' | 'warning' | 'critical'>('all');
  const [budgetPageSize, setBudgetPageSize] = useState<number>(25);
  const [budgetPage, setBudgetPage] = useState<number>(1);

  // Billing Ledger Tab Filters
  const [billingSearch, setBillingSearch] = useState<string>('');
  const [billingSource, setBillingSource] = useState<'all' | 'google_sheet' | 'manual'>('all');
  const [billingContractKind, setBillingContractKind] = useState<'all' | 'annual' | 'monthly'>('all');
  const [billingMonthFilter, setBillingMonthFilter] = useState<string>('all');
  const [billingCaretakerFilter, setBillingCaretakerFilter] = useState<string>('all');
  const [billingStatusFilter, setBillingStatusFilter] = useState<
    'all' | 'active' | 'หักจากวงเงินแล้ว' | 'รอตัดวงเงิน' | 'ยกเลิก'
  >('all');
  const [billingPageSize, setBillingPageSize] = useState<number>(25);
  const [billingPage, setBillingPage] = useState<number>(1);

  // Add / Retroactive Edit Billing Modal State
  const [manualModalOpen, setManualModalOpen] = useState<boolean>(false);
  const [editingTarget, setEditingTarget] = useState<{
    hospital: HospitalContract;
    bill: MonthlyBillingRecord;
  } | null>(null);
  const [manualHospitalId, setManualHospitalId] = useState<string>('');
  const [manualHospitalSearch, setManualHospitalSearch] = useState<string>('');
  const [manualCusId, setManualCusId] = useState<string>('');
  const [manualCaretaker, setManualCaretaker] = useState<string>('');
  const [manualMonth, setManualMonth] = useState<string>(() => getCurrentThaiMonthLabel());
  const [manualDate, setManualDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [manualInvoice, setManualInvoice] = useState<string>('');
  const [manualTrips, setManualTrips] = useState<string>('0');
  const [manualAmount, setManualAmount] = useState<string>('');
  const [manualStatus, setManualStatus] = useState<MonthlyBillingRecord['status']>('หักจากวงเงินแล้ว');
  const [manualNotes, setManualNotes] = useState<string>('');
  const [manualError, setManualError] = useState<string>('');

  // Delete Confirmation Modal State (supports single row, imported Excel batch, or single/multi-month clear)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteProgress, setDeleteProgress] = useState<{ saved: number; total: number }>({
    saved: 0,
    total: 0,
  });
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showImportHistory, setShowImportHistory] = useState<boolean>(true);
  const [clearMonthsModalOpen, setClearMonthsModalOpen] = useState<boolean>(false);
  const [selectedClearMonths, setSelectedClearMonths] = useState<string[]>([]);

  // Role-scoped hospitals
  const scopedHospitals = useMemo(() => {
    return hospitals.filter(
      (h) => currentRole.isCentralAdmin || currentRole.allowedRegions.includes(h.region)
    );
  }, [hospitals, currentRole]);

  // Top Summary Metrics (Strictly separating Annual Capped Budgets from Monthly Invoice Billing)
  const summary = useMemo(() => {
    let annualCount = 0;
    let monthlyCount = 0;
    let totalBudget = 0;
    let spentBudget = 0;
    let remainingBudget = 0;
    let criticalOrOverCount = 0;
    let warningCount = 0;

    let invoiceCount = 0;
    let invoiceTotalAmount = 0;
    let invoiceTotalTrips = 0;
    let monthlyBilledTotal = 0;

    scopedHospitals.forEach((h) => {
      const isMonthly = h.contractBillingType === 'monthly_billing';
      if (isMonthly) {
        monthlyCount++;
      } else {
        annualCount++;
        totalBudget += h.totalBudget || 0;
        spentBudget += h.spentBudget || 0;
        remainingBudget += h.remainingBudget || 0;
        if (h.spentPercent >= 90 || h.remainingBudget < 0) criticalOrOverCount++;
        else if (h.spentPercent >= 80) warningCount++;
      }

      (h.monthlyBillings || []).forEach((b) => {
        if (b.status !== 'ยกเลิก') {
          invoiceCount++;
          invoiceTotalAmount += b.amount || 0;
          invoiceTotalTrips += b.tripsCount || 0;
          if (isMonthly) {
            monthlyBilledTotal += b.amount || 0;
          }
        }
      });
    });

    const utilizationPct =
      totalBudget > 0 ? Math.round((spentBudget / totalBudget) * 1000) / 10 : 0;

    return {
      annualCount,
      monthlyCount,
      totalBudget,
      spentBudget,
      remainingBudget,
      utilizationPct,
      criticalOrOverCount,
      warningCount,
      invoiceCount,
      invoiceTotalAmount,
      invoiceTotalTrips,
      monthlyBilledTotal,
    };
  }, [scopedHospitals]);

  // Budget Tab: Filtered Hospitals
  const filteredBudgetHospitals = useMemo(() => {
    return scopedHospitals
      .filter((h) => {
        if (budgetRegion !== 'all' && h.region !== budgetRegion) return false;
        const isMonthly = h.contractBillingType === 'monthly_billing';
        if (budgetBillingType === 'annual' && isMonthly) return false;
        if (budgetBillingType === 'monthly' && !isMonthly) return false;

        if (budgetHealth !== 'all') {
          if (isMonthly) return false;
          if (budgetHealth === 'normal' && h.spentPercent >= 80) return false;
          if (budgetHealth === 'warning' && (h.spentPercent < 80 || h.spentPercent >= 90)) return false;
          if (budgetHealth === 'critical' && h.spentPercent < 90 && h.remainingBudget >= 0) return false;
        }

        if (budgetSearch.trim()) {
          const q = budgetSearch.toLowerCase().trim();
          const match =
            h.name.toLowerCase().includes(q) ||
            h.hcode.toLowerCase().includes(q) ||
            h.contractNumber.toLowerCase().includes(q) ||
            h.province.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Prioritize highest utilization among annual contracts, monthly at bottom
        const aMonthly = a.contractBillingType === 'monthly_billing' ? 1 : 0;
        const bMonthly = b.contractBillingType === 'monthly_billing' ? 1 : 0;
        if (aMonthly !== bMonthly) return aMonthly - bMonthly;
        return b.spentPercent - a.spentPercent;
      });
  }, [scopedHospitals, budgetRegion, budgetBillingType, budgetHealth, budgetSearch]);

  const budgetTotalPages = Math.max(1, Math.ceil(filteredBudgetHospitals.length / budgetPageSize));
  const safeBudgetPage = Math.min(budgetPage, budgetTotalPages);
  const paginatedBudgetHospitals = filteredBudgetHospitals.slice(
    (safeBudgetPage - 1) * budgetPageSize,
    safeBudgetPage * budgetPageSize
  );

  // Billing Tab: Flattened Invoices across Scoped Hospitals
  const allBillingRows = useMemo<FlattenedBillingRow[]>(() => {
    const rows: FlattenedBillingRow[] = [];
    scopedHospitals.forEach((h) => {
      const bills = h.monthlyBillings || [];
      const hospTotal = bills.reduce((s, b) => (b.status !== 'ยกเลิก' ? s + b.amount : s), 0);
      bills.forEach((bill) => {
        rows.push({ bill, hospital: h, billedTotalForHospital: hospTotal });
      });
    });
    return rows.sort((a, b) => b.bill.billingDate.localeCompare(a.bill.billingDate));
  }, [scopedHospitals]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    allBillingRows.forEach((r) => {
      if (r.bill.month) set.add(r.bill.month);
    });
    return Array.from(set).sort((a, b) => getMonthSortKey(b) - getMonthSortKey(a));
  }, [allBillingRows]);

  const suggestedMonths = useMemo(
    () => getSuggestedBillingMonths(availableMonths),
    [availableMonths]
  );

  const availableCaretakers = useMemo(() => {
    const set = new Set<string>();
    allBillingRows.forEach((r) => {
      const name = (r.bill.caretakerName || r.hospital.amName || '').trim();
      if (name) set.add(name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [allBillingRows]);

  // Month-by-month cumulative breakdown (ignores month filter so user can switch rounds easily)
  const monthlySummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        month: string;
        activeCount: number;
        cancelledCount: number;
        totalCount: number;
        hospitalIds: Set<string>;
        totalAmount: number;
        totalTrips: number;
      }
    >();
    allBillingRows.forEach(({ bill, hospital }) => {
      const key = (bill.month || 'ไม่ระบุรอบบิล').trim();
      const entry = map.get(key) || {
        month: key,
        activeCount: 0,
        cancelledCount: 0,
        totalCount: 0,
        hospitalIds: new Set<string>(),
        totalAmount: 0,
        totalTrips: 0,
      };
      entry.totalCount++;
      entry.hospitalIds.add(hospital.id);
      if (bill.status === 'ยกเลิก') {
        entry.cancelledCount++;
      } else {
        entry.activeCount++;
        entry.totalAmount += bill.amount || 0;
        entry.totalTrips += bill.tripsCount || 0;
      }
      map.set(key, entry);
    });
    return Array.from(map.values())
      .map((entry) => ({
        month: entry.month,
        activeCount: entry.activeCount,
        cancelledCount: entry.cancelledCount,
        totalCount: entry.totalCount,
        hospitalCount: entry.hospitalIds.size,
        totalAmount: entry.totalAmount,
        totalTrips: entry.totalTrips,
      }))
      .sort((a, b) => getMonthSortKey(b.month) - getMonthSortKey(a.month));
  }, [allBillingRows]);

  // Group imported Excel billing rows by importBatchId so entire wrong files can be deleted in 1 click
  const importBatchSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        batchId: string;
        fileName: string;
        months: Set<string>;
        count: number;
        hospitalIds: Set<string>;
        totalAmount: number;
        importedAt: string;
        importedBy: string;
        sortTs: number;
      }
    >();

    allBillingRows.forEach(({ bill, hospital }) => {
      if (!bill.importBatchId) return;
      const tsMatch = bill.importBatchId.match(/(\d{10,})/);
      const entry = map.get(bill.importBatchId) || {
        batchId: bill.importBatchId,
        fileName: bill.importFileName || 'ไฟล์ Excel ที่นำเข้า',
        months: new Set<string>(),
        count: 0,
        hospitalIds: new Set<string>(),
        totalAmount: 0,
        importedAt: bill.updatedAt || bill.deductedAt || '-',
        importedBy: bill.updatedBy || bill.deductedBy || '-',
        sortTs: tsMatch ? Number(tsMatch[1]) : 0,
      };
      if (bill.month) entry.months.add(bill.month);
      entry.count++;
      entry.hospitalIds.add(hospital.id);
      if (bill.status !== 'ยกเลิก') entry.totalAmount += bill.amount || 0;
      map.set(bill.importBatchId, entry);
    });

    return Array.from(map.values())
      .map((item) => ({
        batchId: item.batchId,
        fileName: item.fileName,
        months: Array.from(item.months),
        count: item.count,
        hospitalCount: item.hospitalIds.size,
        totalAmount: item.totalAmount,
        importedAt: item.importedAt,
        importedBy: item.importedBy,
        sortTs: item.sortTs,
      }))
      .sort((a, b) => b.sortTs - a.sortTs);
  }, [allBillingRows]);

  const allMonthsGrandTotal = useMemo(() => {
    return monthlySummaries.reduce(
      (acc, m) => {
        acc.activeCount += m.activeCount;
        acc.totalAmount += m.totalAmount;
        acc.totalTrips += m.totalTrips;
        return acc;
      },
      { activeCount: 0, totalAmount: 0, totalTrips: 0 }
    );
  }, [monthlySummaries]);

  const filteredBillingRows = useMemo(() => {
    return allBillingRows.filter(({ bill, hospital }) => {
      if (billingSource !== 'all' && bill.source !== billingSource) return false;
      const isMonthly = hospital.contractBillingType === 'monthly_billing';
      if (billingContractKind === 'annual' && isMonthly) return false;
      if (billingContractKind === 'monthly' && !isMonthly) return false;
      if (billingMonthFilter !== 'all' && (bill.month || 'ไม่ระบุรอบบิล').trim() !== billingMonthFilter)
        return false;

      const caretaker = (bill.caretakerName || hospital.amName || '').trim();
      if (billingCaretakerFilter !== 'all' && caretaker !== billingCaretakerFilter) return false;

      if (billingStatusFilter === 'active' && bill.status === 'ยกเลิก') return false;
      if (
        billingStatusFilter !== 'all' &&
        billingStatusFilter !== 'active' &&
        bill.status !== billingStatusFilter
      )
        return false;

      if (billingSearch.trim()) {
        const q = billingSearch.toLowerCase().trim();
        const cusId = (bill.cusId || hospital.cusCode || '').toLowerCase();
        const match =
          bill.invoiceNumber.toLowerCase().includes(q) ||
          bill.month.toLowerCase().includes(q) ||
          hospital.name.toLowerCase().includes(q) ||
          hospital.hcode.toLowerCase().includes(q) ||
          cusId.includes(q) ||
          caretaker.toLowerCase().includes(q) ||
          hospital.contractNumber.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    allBillingRows,
    billingSource,
    billingContractKind,
    billingMonthFilter,
    billingCaretakerFilter,
    billingStatusFilter,
    billingSearch,
  ]);

  const filteredBillingTotals = useMemo(() => {
    return filteredBillingRows.reduce(
      (acc, r) => {
        if (r.bill.status !== 'ยกเลิก') {
          acc.amount += r.bill.amount || 0;
          acc.trips += r.bill.tripsCount || 0;
        }
        return acc;
      },
      { amount: 0, trips: 0 }
    );
  }, [filteredBillingRows]);

  const billingTotalPages = Math.max(1, Math.ceil(filteredBillingRows.length / billingPageSize));
  const safeBillingPage = Math.min(billingPage, billingTotalPages);
  const paginatedBillingRows = filteredBillingRows.slice(
    (safeBillingPage - 1) * billingPageSize,
    safeBillingPage * billingPageSize
  );

  // Open Add Billing Modal
  const openManualBillingModal = (preselectHospital?: HospitalContract, preselectMonth?: string) => {
    const target = preselectHospital || scopedHospitals[0];
    setEditingTarget(null);
    setManualHospitalId(target?.id || '');
    setManualHospitalSearch('');
    setManualCusId(target?.cusCode || '');
    setManualCaretaker(target?.amName || '');
    setManualMonth(
      preselectMonth ||
        (billingMonthFilter !== 'all' ? billingMonthFilter : getCurrentThaiMonthLabel())
    );
    setManualDate(new Date().toISOString().slice(0, 10));
    setManualInvoice(
      `INV-${new Date().toISOString().slice(2, 7).replace('-', '')}-${String(
        Math.floor(1000 + Math.random() * 9000)
      )}`
    );
    setManualAmount('');
    setManualTrips('0');
    setManualStatus('หักจากวงเงินแล้ว');
    setManualNotes('');
    setManualError('');
    setManualModalOpen(true);
  };

  // Open Retroactive Edit Billing Modal
  const openEditBillingModal = (hospital: HospitalContract, bill: MonthlyBillingRecord) => {
    setEditingTarget({ hospital, bill });
    setManualHospitalId(hospital.id);
    setManualHospitalSearch('');
    setManualCusId(bill.cusId ?? hospital.cusCode ?? '');
    setManualCaretaker(bill.caretakerName ?? hospital.amName ?? '');
    setManualMonth(bill.month || getCurrentThaiMonthLabel());
    setManualDate(bill.billingDate || new Date().toISOString().slice(0, 10));
    setManualInvoice(bill.invoiceNumber || '');
    setManualTrips(String(bill.tripsCount ?? 0));
    setManualAmount(String(bill.amount ?? 0));
    setManualStatus(bill.status || 'หักจากวงเงินแล้ว');
    setManualNotes(bill.notes || '');
    setManualError('');
    setManualModalOpen(true);
  };

  const manualCandidateHospitals = useMemo(() => {
    if (!manualHospitalSearch.trim()) return scopedHospitals.slice(0, 60);
    const q = manualHospitalSearch.toLowerCase().trim();
    return scopedHospitals
      .filter(
        (h) =>
          h.name.toLowerCase().includes(q) ||
          h.hcode.toLowerCase().includes(q) ||
          (h.cusCode || '').toLowerCase().includes(q) ||
          h.contractNumber.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [scopedHospitals, manualHospitalSearch]);

  const selectedManualHospital = useMemo(
    () => editingTarget?.hospital || scopedHospitals.find((h) => h.id === manualHospitalId) || null,
    [editingTarget, scopedHospitals, manualHospitalId]
  );

  const handleSelectManualHospital = (nextId: string) => {
    setManualHospitalId(nextId);
    const nextHosp = scopedHospitals.find((h) => h.id === nextId);
    if (nextHosp && !editingTarget) {
      setManualCusId(nextHosp.cusCode || '');
      setManualCaretaker(nextHosp.amName || '');
    }
  };

  const handleSaveManualBilling = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedManualHospital) {
      setManualError('กรุณาเลือกโรงพยาบาล');
      return;
    }
    const inv = manualInvoice.trim();
    if (!inv) {
      setManualError('กรุณาระบุเลข Invoice');
      return;
    }
    const amountNum = Number(manualAmount);
    const tripsNum = Math.max(0, Math.round(Number(manualTrips) || 0));
    if (!Number.isFinite(amountNum) || amountNum < 0) {
      setManualError('กรุณาระบุจำนวนเงินรวมที่ถูกต้อง (0 ขึ้นไป)');
      return;
    }
    if (!editingTarget && amountNum <= 0) {
      setManualError('กรุณาระบุจำนวนเงินรวมที่มากกว่า 0 บาท');
      return;
    }

    const monthLabel = manualMonth.trim() || getCurrentThaiMonthLabel();
    const cusIdTrimmed = manualCusId.trim() || undefined;
    const caretakerTrimmed = manualCaretaker.trim() || undefined;
    const notesTrimmed = manualNotes.trim() || undefined;
    const nowLabel = new Date().toLocaleString('th-TH');
    const editorLabel = `${currentRole.badge} (${currentRole.name})`;

    // Duplicate invoice check (exclude current record when editing)
    const duplicate = selectedManualHospital.monthlyBillings?.some(
      (b) =>
        b.invoiceNumber === inv &&
        b.status !== 'ยกเลิก' &&
        (!editingTarget || b.id !== editingTarget.bill.id)
    );
    if (duplicate && manualStatus !== 'ยกเลิก') {
      setManualError(`เลข Invoice ${inv} มีอยู่ในระบบแล้วสำหรับโรงพยาบาลนี้`);
      return;
    }

    const isMonthly = selectedManualHospital.contractBillingType === 'monthly_billing';

    if (editingTarget) {
      // --- RETROACTIVE EDIT MODE ---
      const oldBill = editingTarget.bill;
      const oldEffective = oldBill.status === 'ยกเลิก' ? 0 : oldBill.amount || 0;
      const newEffective = manualStatus === 'ยกเลิก' ? 0 : amountNum;
      const delta = newEffective - oldEffective;

      const updatedBill: MonthlyBillingRecord = {
        ...oldBill,
        month: monthLabel,
        cusId: cusIdTrimmed,
        invoiceNumber: inv,
        billingDate: manualDate,
        caretakerName: caretakerTrimmed,
        amount: amountNum,
        tripsCount: tripsNum,
        status: manualStatus,
        notes: notesTrimmed,
        updatedAt: nowLabel,
        updatedBy: editorLabel,
      };

      const nextBillings = (selectedManualHospital.monthlyBillings || []).map((b) =>
        b.id === oldBill.id ? updatedBill : b
      );

      const nextSpentAnnual = Math.max(0, (selectedManualHospital.spentBudget || 0) + delta);
      const nextRemainingAnnual = isMonthly
        ? 0
        : (selectedManualHospital.totalBudget || 0) - nextSpentAnnual;
      const nextSpentPctAnnual =
        !isMonthly && selectedManualHospital.totalBudget > 0
          ? Math.round((nextSpentAnnual / selectedManualHospital.totalBudget) * 1000) / 10
          : 0;

      const diffParts: string[] = [];
      if (oldBill.month !== monthLabel) diffParts.push(`รอบบิล: ${oldBill.month} → ${monthLabel}`);
      if (oldBill.invoiceNumber !== inv)
        diffParts.push(`Invoice: ${oldBill.invoiceNumber} → ${inv}`);
      if ((oldBill.amount || 0) !== amountNum)
        diffParts.push(
          `จำนวนเงินรวม: ${(oldBill.amount || 0).toLocaleString()} → ${amountNum.toLocaleString()} บาท`
        );
      if ((oldBill.caretakerName || selectedManualHospital.amName || '') !== (caretakerTrimmed || ''))
        diffParts.push(
          `ผู้ดูแล: ${oldBill.caretakerName || selectedManualHospital.amName || '-'} → ${caretakerTrimmed || '-'}`
        );
      if (oldBill.status !== manualStatus)
        diffParts.push(`สถานะ: ${oldBill.status} → ${manualStatus}`);
      if ((oldBill.cusId || selectedManualHospital.cusCode || '') !== (cusIdTrimmed || ''))
        diffParts.push(
          `Cus ID: ${oldBill.cusId || selectedManualHospital.cusCode || '-'} → ${cusIdTrimmed || '-'}`
        );

      const auditEntry: AuditLogEntry = {
        id: `audit-edit-bill-${Date.now()}`,
        timestamp: nowLabel,
        editorName: currentRole.name,
        editorRole: currentRole.badge,
        action: 'แก้ไขข้อมูลวางบิลย้อนหลัง',
        changesSummary:
          diffParts.length > 0
            ? `แก้ไขบิล ${inv} (${selectedManualHospital.name}) · ${diffParts.join(' | ')}`
            : `ปรับปรุงรายละเอียดบิล ${inv} (${selectedManualHospital.name})`,
        details:
          !isMonthly && delta !== 0
            ? {
                billingDeduction: {
                  oldVal: selectedManualHospital.remainingBudget,
                  newVal: nextRemainingAnnual,
                },
              }
            : undefined,
      };

      const updatedHospital = enrichHospitalAnalytics(
        {
          ...selectedManualHospital,
          spentBudget: isMonthly ? selectedManualHospital.spentBudget : nextSpentAnnual,
          remainingBudget: isMonthly ? 0 : nextRemainingAnnual,
          spentPercent: isMonthly ? 0 : nextSpentPctAnnual,
          statusRisk: isMonthly
            ? selectedManualHospital.statusRisk
            : nextRemainingAnnual < 0
            ? 'over_budget'
            : nextSpentPctAnnual >= 90
            ? 'critical'
            : nextSpentPctAnnual >= 80
            ? 'warning'
            : 'normal',
          monthlyBillings: nextBillings,
          auditLogs: [auditEntry, ...(selectedManualHospital.auditLogs || [])],
          lastUpdated: 'เพิ่งอัปเดตเมื่อสักครู่',
        },
        0
      );

      onApplyBillingRecord(
        updatedHospital,
        `แก้ไขรายการวางบิล ${inv} (${selectedManualHospital.name}) เรียบร้อยแล้ว`
      );
      setManualModalOpen(false);
      setEditingTarget(null);
      return;
    }

    // --- ADD NEW BILLING MODE ---
    const effectiveAdd = manualStatus === 'ยกเลิก' ? 0 : amountNum;
    const newSpent = isMonthly
      ? selectedManualHospital.spentBudget
      : selectedManualHospital.spentBudget + effectiveAdd;
    const newRemaining = isMonthly
      ? selectedManualHospital.remainingBudget
      : selectedManualHospital.totalBudget - newSpent;
    const newSpentPercent =
      !isMonthly && selectedManualHospital.totalBudget > 0
        ? Math.round((newSpent / selectedManualHospital.totalBudget) * 1000) / 10
        : selectedManualHospital.spentPercent;

    const newRecord: MonthlyBillingRecord = {
      id: `bill-manual-${Date.now()}`,
      month: monthLabel,
      cusId: cusIdTrimmed,
      invoiceNumber: inv,
      billingDate: manualDate,
      caretakerName: caretakerTrimmed,
      amount: amountNum,
      tripsCount: tripsNum,
      status: manualStatus,
      source: 'manual',
      deductedAt: nowLabel,
      deductedBy: editorLabel,
      notes: notesTrimmed,
    };

    const auditEntry: AuditLogEntry = {
      id: `audit-manual-bill-${Date.now()}`,
      timestamp: nowLabel,
      editorName: currentRole.name,
      editorRole: currentRole.badge,
      action: 'ตัดยอดวางบิลรายเดือน',
      changesSummary: isMonthly
        ? `บันทึกวางบิลรายเดือน ${newRecord.month} เลขที่ ${inv} จำนวน ${amountNum.toLocaleString()} บาท (${selectedManualHospital.name})`
        : `บันทึกวางบิล ${newRecord.month} เลขที่ ${inv} จำนวน ${amountNum.toLocaleString()} บาท (คงเหลือ ${newRemaining.toLocaleString()} บาท)`,
      details: isMonthly
        ? undefined
        : {
            billingDeduction: {
              oldVal: selectedManualHospital.remainingBudget,
              newVal: newRemaining,
            },
          },
    };

    const updatedHospital = enrichHospitalAnalytics(
      {
        ...selectedManualHospital,
        spentBudget: isMonthly ? selectedManualHospital.spentBudget + effectiveAdd : newSpent,
        remainingBudget: newRemaining,
        spentPercent: newSpentPercent,
        statusRisk: isMonthly
          ? selectedManualHospital.statusRisk
          : newRemaining < 0
          ? 'over_budget'
          : newSpentPercent >= 90
          ? 'critical'
          : newSpentPercent >= 80
          ? 'warning'
          : 'normal',
        monthlyBillings: [newRecord, ...(selectedManualHospital.monthlyBillings || [])],
        auditLogs: [auditEntry, ...(selectedManualHospital.auditLogs || [])],
        lastUpdated: 'เพิ่งอัปเดตเมื่อสักครู่',
      },
      0
    );

    onApplyBillingRecord(
      updatedHospital,
      `บันทึกวางบิล ${inv} (${selectedManualHospital.name}) ${amountNum.toLocaleString()} บาท เรียบร้อย`
    );
    setManualModalOpen(false);
  };

  // Helper to prompt deletion of an entire month
  const handlePromptDeleteMonth = (monthLabel: string) => {
    const matching = allBillingRows.filter(
      (r) => (r.bill.month || 'ไม่ระบุรอบบิล').trim() === monthLabel
    );
    if (matching.length === 0) return;
    const hospitalIds = new Set(matching.map((r) => r.hospital.id));
    const totalAmount = matching.reduce(
      (s, r) => (r.bill.status !== 'ยกเลิก' ? s + (r.bill.amount || 0) : s),
      0
    );
    setDeleteError(null);
    setDeleteTarget({
      kind: 'month',
      month: monthLabel,
      count: matching.length,
      hospitalCount: hospitalIds.size,
      totalAmount,
    });
  };

  // Open the Month Clear Picker modal (supports clearing 1 month, multiple months, or all months at once)
  const openClearMonthsModal = () => {
    if (monthlySummaries.length === 0) return;
    if (
      billingMonthFilter !== 'all' &&
      monthlySummaries.some((m) => m.month === billingMonthFilter)
    ) {
      setSelectedClearMonths([billingMonthFilter]);
    } else {
      setSelectedClearMonths([]);
    }
    setClearMonthsModalOpen(true);
  };

  const toggleClearMonthSelection = (monthLabel: string) => {
    setSelectedClearMonths((prev) =>
      prev.includes(monthLabel) ? prev.filter((m) => m !== monthLabel) : [...prev, monthLabel]
    );
  };

  const toggleSelectAllClearMonths = () => {
    if (selectedClearMonths.length === monthlySummaries.length) {
      setSelectedClearMonths([]);
    } else {
      setSelectedClearMonths(monthlySummaries.map((m) => m.month));
    }
  };

  const selectedClearStats = useMemo(() => {
    const monthSet = new Set(selectedClearMonths);
    let count = 0;
    let totalAmount = 0;
    const hospitalIds = new Set<string>();
    allBillingRows.forEach(({ bill, hospital }) => {
      const m = (bill.month || 'ไม่ระบุรอบบิล').trim();
      if (!monthSet.has(m)) return;
      count++;
      hospitalIds.add(hospital.id);
      if (bill.status !== 'ยกเลิก') totalAmount += bill.amount || 0;
    });
    return { count, hospitalCount: hospitalIds.size, totalAmount };
  }, [allBillingRows, selectedClearMonths]);

  const handleProceedClearSelectedMonths = () => {
    if (selectedClearMonths.length === 0 || selectedClearStats.count === 0) return;
    const orderedMonths = monthlySummaries
      .map((m) => m.month)
      .filter((m) => selectedClearMonths.includes(m));
    setDeleteError(null);
    setClearMonthsModalOpen(false);
    if (orderedMonths.length === 1) {
      setDeleteTarget({
        kind: 'month',
        month: orderedMonths[0],
        count: selectedClearStats.count,
        hospitalCount: selectedClearStats.hospitalCount,
        totalAmount: selectedClearStats.totalAmount,
      });
    } else {
      setDeleteTarget({
        kind: 'months',
        months: orderedMonths,
        isAll: orderedMonths.length === monthlySummaries.length,
        count: selectedClearStats.count,
        hospitalCount: selectedClearStats.hospitalCount,
        totalAmount: selectedClearStats.totalAmount,
      });
    }
  };

  // Execute confirmed deletion (single row, Excel batch, single month, or multiple/all months)
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    setIsDeleting(true);
    setDeleteError(null);
    const nowLabel = new Date().toLocaleString('th-TH');
    const editorLabel = currentRole.name;

    try {
      if (deleteTarget.kind === 'single') {
        const { hospital, bill } = deleteTarget;
        const isMonthly = hospital.contractBillingType === 'monthly_billing';
        const refundAmount = bill.status === 'ยกเลิก' ? 0 : bill.amount || 0;
        const nextBillings = (hospital.monthlyBillings || []).filter((b) => b.id !== bill.id);
        const nextSpent = isMonthly
          ? hospital.spentBudget
          : Math.max(0, (hospital.spentBudget || 0) - refundAmount);
        const nextRemaining = isMonthly ? 0 : (hospital.totalBudget || 0) - nextSpent;
        const nextSpentPct =
          !isMonthly && hospital.totalBudget > 0
            ? Math.round((nextSpent / hospital.totalBudget) * 1000) / 10
            : 0;

        const auditEntry: AuditLogEntry = {
          id: `audit-del-bill-${Date.now()}`,
          timestamp: nowLabel,
          editorName: editorLabel,
          editorRole: currentRole.badge,
          action: 'ลบข้อมูลวางบิล',
          changesSummary: `ลบบิล ${bill.invoiceNumber} (${bill.month}) จำนวน ${(bill.amount || 0).toLocaleString()} บาท ออกจากระบบ`,
          details:
            !isMonthly && refundAmount > 0
              ? {
                  billingDeduction: {
                    oldVal: hospital.remainingBudget,
                    newVal: nextRemaining,
                  },
                }
              : undefined,
        };

        const updatedHospital = enrichHospitalAnalytics(
          {
            ...hospital,
            spentBudget: nextSpent,
            remainingBudget: nextRemaining,
            spentPercent: nextSpentPct,
            monthlyBillings: nextBillings,
            auditLogs: [auditEntry, ...(hospital.auditLogs || [])].slice(0, 100),
            lastUpdated: 'เพิ่งอัปเดตเมื่อสักครู่',
          },
          0
        );

        onApplyBillingRecord(
          updatedHospital,
          `ลบรายการวางบิล ${bill.invoiceNumber} (${hospital.name}) เรียบร้อยแล้ว`
        );
        setDeleteTarget(null);
        setManualModalOpen(false);
        setEditingTarget(null);
        return;
      }

      // Batch delete (by importBatchId, single month, or multiple/all months)
      const targetMonthSet =
        deleteTarget.kind === 'months' ? new Set(deleteTarget.months) : null;
      const shouldRemove = (bill: MonthlyBillingRecord) => {
        if (deleteTarget.kind === 'batch') {
          return bill.importBatchId === deleteTarget.batchId;
        }
        const m = (bill.month || 'ไม่ระบุรอบบิล').trim();
        if (deleteTarget.kind === 'months') {
          return targetMonthSet ? targetMonthSet.has(m) : false;
        }
        return m === deleteTarget.month;
      };

      const affectedIds = new Set(
        scopedHospitals
          .filter((h) => (h.monthlyBillings || []).some(shouldRemove))
          .map((h) => h.id)
      );

      if (affectedIds.size === 0) {
        setDeleteTarget(null);
        return;
      }

      let removedRows = 0;
      const updatedAll = hospitals.map((h, idx) => {
        if (!affectedIds.has(h.id)) return h;
        const origBills = h.monthlyBillings || [];
        const removed = origBills.filter(shouldRemove);
        const kept = origBills.filter((b) => !shouldRemove(b));
        removedRows += removed.length;

        const isMonthly = h.contractBillingType === 'monthly_billing';
        const refundAmount = removed.reduce(
          (s, b) => (b.status !== 'ยกเลิก' ? s + (b.amount || 0) : s),
          0
        );
        const nextSpent = isMonthly
          ? h.spentBudget
          : Math.max(0, (h.spentBudget || 0) - refundAmount);
        const nextRemaining = isMonthly ? 0 : (h.totalBudget || 0) - nextSpent;
        const nextSpentPct =
          !isMonthly && h.totalBudget > 0
            ? Math.round((nextSpent / h.totalBudget) * 1000) / 10
            : 0;

        const reason =
          deleteTarget.kind === 'batch'
            ? `ลบชุดไฟล์ที่นำเข้า "${deleteTarget.fileName}" (${removed.length} รายการ)`
            : deleteTarget.kind === 'months'
            ? deleteTarget.isAll
              ? `ล้างข้อมูลวางบิลทุกเดือนทั้งหมด (${deleteTarget.months.length} เดือน / ${removed.length} รายการ)`
              : `ล้างข้อมูลวางบิล ${deleteTarget.months.join(', ')} (${removed.length} รายการ)`
            : `ลบข้อมูลวางบิลทั้งเดือน ${deleteTarget.month} (${removed.length} รายการ)`;

        const auditEntry: AuditLogEntry = {
          id: `audit-del-batch-${Date.now()}-${idx}`,
          timestamp: nowLabel,
          editorName: editorLabel,
          editorRole: currentRole.badge,
          action: 'ลบข้อมูลวางบิล',
          changesSummary: `${reason} คืนยอด ${refundAmount.toLocaleString()} บาท`,
          details:
            !isMonthly && refundAmount > 0
              ? {
                  billingDeduction: {
                    oldVal: h.remainingBudget,
                    newVal: nextRemaining,
                  },
                }
              : undefined,
        };

        return enrichHospitalAnalytics(
          {
            ...h,
            spentBudget: nextSpent,
            remainingBudget: nextRemaining,
            spentPercent: nextSpentPct,
            monthlyBillings: kept,
            auditLogs: [auditEntry, ...(h.auditLogs || [])].slice(0, 100),
            lastUpdated: 'เพิ่งอัปเดตเมื่อสักครู่',
          },
          idx
        );
      });

      const toastMsg =
        deleteTarget.kind === 'batch'
          ? `ลบไฟล์ "${deleteTarget.fileName}" สำเร็จ ${removedRows.toLocaleString()} รายการ (${affectedIds.size.toLocaleString()} โรงพยาบาล)`
          : deleteTarget.kind === 'months'
          ? deleteTarget.isAll
            ? `ล้างข้อมูลวางบิลทุกเดือนสำเร็จ ${removedRows.toLocaleString()} รายการ (${affectedIds.size.toLocaleString()} โรงพยาบาล)`
            : `ล้างข้อมูลวางบิล ${deleteTarget.months.length} เดือน สำเร็จ ${removedRows.toLocaleString()} รายการ (${affectedIds.size.toLocaleString()} โรงพยาบาล)`
          : `ลบข้อมูลวางบิลเดือน ${deleteTarget.month} สำเร็จ ${removedRows.toLocaleString()} รายการ (${affectedIds.size.toLocaleString()} โรงพยาบาล)`;

      setDeleteProgress({ saved: 0, total: affectedIds.size });

      if (onBatchUpdateHospitals) {
        await onBatchUpdateHospitals(updatedAll, toastMsg, (saved, total) => {
          setDeleteProgress({ saved, total });
        });
      } else {
        updatedAll.forEach((h) => {
          if (affectedIds.has(h.id)) onApplyBillingRecord(h, toastMsg);
        });
      }

      if (
        (deleteTarget.kind === 'month' && billingMonthFilter === deleteTarget.month) ||
        (deleteTarget.kind === 'months' &&
          (deleteTarget.isAll || deleteTarget.months.includes(billingMonthFilter)))
      ) {
        setBillingMonthFilter('all');
      }
      setSelectedClearMonths([]);
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างลบข้อมูลวางบิล'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  // Download Excel Billing Template matching exact 7 columns requested
  const handleDownloadBillingTemplate = () => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const activePeriod =
      billingMonthFilter !== 'all'
        ? splitServiceMonthYear(billingMonthFilter)
        : { monthName: THAI_MONTHS[now.getMonth()], year: String(now.getFullYear() + 543) };
    const invPrefix = `INV-${todayIso.slice(2, 7).replace('-', '')}`;

    const rows =
      scopedHospitals.length > 0
        ? scopedHospitals.map((h, idx) => ({
            Hcode: h.hcode,
            'Cus ID': h.cusCode || '',
            รายชื่อโรงพยาบาล: h.name,
            'เลข Invoice': `${invPrefix}-${String(idx + 1).padStart(4, '0')}`,
            จำนวนเงินรวม: 0,
            'รอบบริการ(เดือน)': activePeriod.monthName,
            ปี: Number(activePeriod.year) || now.getFullYear() + 543,
          }))
        : [
            {
              Hcode: '',
              'Cus ID': '',
              รายชื่อโรงพยาบาล: '',
              'เลข Invoice': `${invPrefix}-0001`,
              จำนวนเงินรวม: 0,
              'รอบบริการ(เดือน)': activePeriod.monthName,
              ปี: Number(activePeriod.year) || now.getFullYear() + 543,
            },
          ];

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 14 },
      { wch: 32 },
      { wch: 20 },
      { wch: 16 },
      { wch: 18 },
      { wch: 10 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'เทมเพลตการวางบิล');
    XLSX.writeFile(wb, `HealthRider_Billing_Template_${todayIso}.xlsx`);
  };

  // Excel Export for Billing Table (exact 7 template columns first + extra info)
  const handleExportBillingExcel = () => {
    const rows = filteredBillingRows.map(({ bill, hospital }) => {
      const { monthName, year } = splitServiceMonthYear(bill.month);
      return {
        Hcode: hospital.hcode,
        'Cus ID': bill.cusId || hospital.cusCode || '',
        รายชื่อโรงพยาบาล: hospital.name,
        'เลข Invoice': bill.invoiceNumber,
        จำนวนเงินรวม: bill.amount,
        'รอบบริการ(เดือน)': monthName,
        ปี: year,
        ผู้ดูแล: bill.caretakerName || hospital.amName || '',
        วันที่วางบิล: bill.billingDate,
        'จำนวน Transaction': bill.tripsCount,
        สถานะ: bill.status,
        แก้ไขล่าสุด: bill.updatedAt || bill.deductedAt || '',
        ผู้บันทึกหรือแก้ไข: bill.updatedBy || bill.deductedBy || '',
        หมายเหตุ: bill.notes || '',
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 14 },
      { wch: 32 },
      { wch: 20 },
      { wch: 16 },
      { wch: 18 },
      { wch: 10 },
      { wch: 18 },
      { wch: 14 },
      { wch: 16 },
      { wch: 16 },
      { wch: 20 },
      { wch: 24 },
      { wch: 24 },
    ];
    const wb = XLSX.utils.book_new();
    const safeMonth = billingMonthFilter === 'all' ? 'AllMonths' : billingMonthFilter.replace(/\s+/g, '_');
    XLSX.utils.book_append_sheet(wb, ws, 'ตารางวางบิลรายเดือน');
    XLSX.writeFile(wb, `Monthly_Billing_${safeMonth}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // CSV Export (Context-aware per active tab)
  const handleExportCSV = () => {
    let csv = '\uFEFF';
    if (activeTab === 'budget') {
      csv += 'H-Code,โรงพยาบาล,ภูมิภาค,เลขที่สัญญา,รูปแบบสัญญา,วงเงินสัญญา(บาท),ใช้ไปแล้ว(บาท),คงเหลือ(บาท),ใช้ไป(%),คาดการณ์หมด(วัน)\n';
      filteredBudgetHospitals.forEach((h) => {
        const isMonthly = h.contractBillingType === 'monthly_billing';
        const monthlySum = (h.monthlyBillings || []).reduce(
          (s, b) => (b.status !== 'ยกเลิก' ? s + b.amount : s),
          0
        );
        csv += `"${h.hcode}","${h.name}","${h.region}","${h.contractNumber}","${
          isMonthly ? 'รายเดือน' : 'รายปี'
        }",${isMonthly ? 0 : h.totalBudget},${isMonthly ? monthlySum : h.spentBudget},${
          isMonthly ? 0 : h.remainingBudget
        },${isMonthly ? 0 : h.spentPercent},${isMonthly ? 0 : h.estimatedRunoutDays}\n`;
      });
    } else {
      csv += 'Hcode,Cus ID,รายชื่อโรงพยาบาล,เลข Invoice,จำนวนเงินรวม,รอบบริการ(เดือน),ปี,ผู้ดูแล,วันที่วางบิล,จำนวน Transaction,สถานะ,แก้ไขล่าสุด,ผู้บันทึก/แก้ไข,หมายเหตุ\n';
      filteredBillingRows.forEach(({ bill, hospital }) => {
        const { monthName, year } = splitServiceMonthYear(bill.month);
        csv += `"${hospital.hcode}","${bill.cusId || hospital.cusCode || ''}","${hospital.name}","${
          bill.invoiceNumber
        }",${bill.amount},"${monthName}","${year}","${
          bill.caretakerName || hospital.amName || ''
        }","${bill.billingDate}",${bill.tripsCount},"${bill.status}","${
          bill.updatedAt || bill.deductedAt || ''
        }","${bill.updatedBy || bill.deductedBy || '-'}","${(bill.notes || '').replace(/"/g, '""')}"\n`;
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute(
      'download',
      `${activeTab === 'budget' ? 'Budget_Usage_Remaining' : 'Monthly_Billing_Ledger'}_${new Date()
        .toISOString()
        .slice(0, 10)}.csv`
    );
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-12">
      {/* 1. Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-600">
          {currentRole.isCentralAdmin ? 'ทุกภูมิภาค' : currentRole.name} · สัญญามีวงเงิน{' '}
          <strong className="text-slate-900 font-mono tabular-nums">
            {summary.annualCount.toLocaleString()}
          </strong>{' '}
          แห่ง · รายเดือน{' '}
          <strong className="text-slate-900 font-mono tabular-nums">
            {summary.monthlyCount.toLocaleString()}
          </strong>{' '}
          แห่ง
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={onOpenGoogleSheetsSync}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>นำเข้าไฟล์ Excel วางบิล</span>
          </button>

          <button
            type="button"
            onClick={() => openManualBillingModal()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-teal-50 text-teal-800 border border-teal-300 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มรายรายการ (แมนนวล)</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออก CSV</span>
          </button>
        </div>
      </div>

      {/* 2. Top 4 Summary Cards — Strictly Separating Budget Ceilings from Invoice Billing */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold">วงเงินสัญญารวม (รายปี)</span>
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatMillionTHB(summary.totalBudget)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {summary.annualCount.toLocaleString()} สัญญา (ไม่รวมรายเดือน)
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold">งบใช้ไปแล้วสะสม</span>
            <span className="text-[11px] font-bold font-mono tabular-nums text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
              {summary.utilizationPct}%
            </span>
          </div>
          <div className="text-xl font-bold text-teal-800 font-mono tabular-nums mt-1.5">
            {formatMillionTHB(summary.spentBudget)}
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
            <div
              className={`h-full rounded-full ${
                summary.utilizationPct >= 90
                  ? 'bg-rose-600'
                  : summary.utilizationPct >= 80
                  ? 'bg-amber-500'
                  : 'bg-teal-600'
              }`}
              style={{ width: `${Math.min(100, summary.utilizationPct)}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold">วงเงินคงเหลือสุทธิ</span>
            {summary.criticalOrOverCount > 0 && (
              <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 tabular-nums">
                วิกฤต {summary.criticalOrOverCount}
              </span>
            )}
          </div>
          <div
            className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${
              summary.remainingBudget < 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {formatMillionTHB(summary.remainingBudget)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            เฝ้าระวัง 80–89%: {summary.warningCount} แห่ง
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold">ยอดวางบิลทั้งหมด (Invoice)</span>
            <Receipt className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatMillionTHB(summary.invoiceTotalAmount)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {summary.invoiceCount.toLocaleString()} บิล · {summary.invoiceTotalTrips.toLocaleString()} Transaction
          </div>
        </div>
      </div>

      {/* 3. Explicit Two-Part Switcher */}
      <div className="bg-white rounded-xl border border-slate-200 p-1.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('budget')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
            activeTab === 'budget'
              ? 'bg-teal-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Wallet className="w-4 h-4 shrink-0" />
          <span>1. งบประมาณวงเงิน (ใช้ไป / คงเหลือ)</span>
          <span
            className={`text-[11px] px-1.5 py-0.2 rounded font-mono tabular-nums ${
              activeTab === 'budget' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {filteredBudgetHospitals.length.toLocaleString()}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('billing')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
            activeTab === 'billing'
              ? 'bg-teal-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Receipt className="w-4 h-4 shrink-0" />
          <span>2. ตารางวางบิลรายเดือน (สะสม &amp; แก้ไขได้)</span>
          <span
            className={`text-[11px] px-1.5 py-0.2 rounded font-mono tabular-nums ${
              activeTab === 'billing' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {filteredBillingRows.length.toLocaleString()}
          </span>
        </button>
      </div>

      {/* ===================================================================
          PART 1: งบประมาณวงเงิน (ใช้ไปแล้ว / คงเหลือ)
          =================================================================== */}
      {activeTab === 'budget' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="lg:col-span-2 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={budgetSearch}
                  onChange={(e) => {
                    setBudgetSearch(e.target.value);
                    setBudgetPage(1);
                  }}
                  placeholder="ค้นหาชื่อ รพ., H-Code, เลขสัญญา..."
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:outline-teal-600 focus:bg-white"
                />
              </div>

              <select
                value={budgetRegion}
                onChange={(e) => {
                  setBudgetRegion(e.target.value);
                  setBudgetPage(1);
                }}
                className="p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-800 focus:outline-teal-600"
              >
                <option value="all">ทุกภูมิภาค</option>
                {ALL_REGIONS.filter(
                  (r) => currentRole.isCentralAdmin || currentRole.allowedRegions.includes(r)
                ).map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>

              <select
                value={budgetBillingType}
                onChange={(e) => {
                  setBudgetBillingType(e.target.value as 'all' | 'annual' | 'monthly');
                  setBudgetPage(1);
                }}
                className="p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-800 focus:outline-teal-600"
              >
                <option value="all">ทุกประเภทสัญญา</option>
                <option value="annual">รายปี (มีวงเงิน)</option>
                <option value="monthly">รายเดือน (ตาม Invoice)</option>
              </select>

              <select
                value={budgetHealth}
                onChange={(e) => {
                  setBudgetHealth(e.target.value as 'all' | 'normal' | 'warning' | 'critical');
                  setBudgetPage(1);
                }}
                className="p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-800 focus:outline-teal-600"
              >
                <option value="all">ทุกสถานะงบ</option>
                <option value="normal">ปกติ (&lt; 80%)</option>
                <option value="warning">เฝ้าระวัง (80–89%)</option>
                <option value="critical">วิกฤต / เกินงบ (&ge; 90%)</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setBudgetSearch('');
                  setBudgetRegion('all');
                  setBudgetBillingType('all');
                  setBudgetHealth('all');
                  setBudgetPage(1);
                }}
                className="p-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-slate-700 font-semibold flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>รีเซ็ต</span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>
                แสดง <strong className="text-slate-900 font-mono tabular-nums">{filteredBudgetHospitals.length.toLocaleString()}</strong> รายการ
              </span>
              <div className="flex items-center gap-1.5">
                <span>แสดงหน้าละ</span>
                <select
                  value={budgetPageSize}
                  onChange={(e) => {
                    setBudgetPageSize(Number(e.target.value));
                    setBudgetPage(1);
                  }}
                  className="border border-slate-300 rounded px-2 py-1 text-slate-800 font-semibold bg-white"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>
          </div>

          {/* Budget Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3.5 whitespace-nowrap">โรงพยาบาล</th>
                    <th className="py-3 px-3 whitespace-nowrap">เลขที่สัญญา / รูปแบบ</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">วงเงินสัญญา</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">ใช้ไปแล้ว</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">คงเหลือ</th>
                    <th className="py-3 px-3 whitespace-nowrap">สัดส่วนใช้ไป</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">หมดใน</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedBudgetHospitals.length > 0 ? (
                    paginatedBudgetHospitals.map((h) => {
                      const isMonthly = h.contractBillingType === 'monthly_billing';
                      const monthlyBilledSum = (h.monthlyBillings || []).reduce(
                        (s, b) => (b.status !== 'ยกเลิก' ? s + b.amount : s),
                        0
                      );
                      const isOver = !isMonthly && h.remainingBudget < 0;
                      const isCritical = !isMonthly && h.spentPercent >= 90;
                      const isWarning = !isMonthly && h.spentPercent >= 80 && h.spentPercent < 90;

                      return (
                        <tr
                          key={h.id}
                          onClick={() => onSelectHospital(h)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-slate-900">{formatTableHospitalName(h.name)}</div>
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                              H:{h.hcode} · {h.province} ({getRegionShort(h.region)})
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-mono text-slate-800 font-medium">{h.contractNumber}</div>
                            <span
                              className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold border ${
                                isMonthly
                                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {isMonthly ? 'รายเดือน' : 'รายปี'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {isMonthly ? (
                              <span className="text-slate-400">ตาม Invoice</span>
                            ) : (
                              formatTHB(h.totalBudget)
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                            {isMonthly ? (
                              <div>
                                <span>{formatTHB(monthlyBilledSum)}</span>
                                <span className="block text-[10px] font-normal text-slate-400">ยอดบิลสะสม</span>
                              </div>
                            ) : (
                              formatTHB(h.spentBudget)
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                            {isMonthly ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              <span
                                className={
                                  isOver || isCritical
                                    ? 'text-rose-700'
                                    : isWarning
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }
                              >
                                {formatTHB(h.remainingBudget)}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap min-w-[140px]">
                            {isMonthly ? (
                              <span className="text-[11px] text-blue-700 font-medium">คิดตามจริง/เดือน</span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden shrink-0">
                                  <div
                                    className={`h-full rounded-full ${
                                      isOver || isCritical
                                        ? 'bg-rose-600'
                                        : isWarning
                                        ? 'bg-amber-500'
                                        : 'bg-teal-600'
                                    }`}
                                    style={{ width: `${Math.min(100, Math.max(0, h.spentPercent))}%` }}
                                  />
                                </div>
                                <span
                                  className={`font-mono tabular-nums font-bold ${
                                    isOver || isCritical
                                      ? 'text-rose-700'
                                      : isWarning
                                      ? 'text-amber-700'
                                      : 'text-slate-800'
                                  }`}
                                >
                                  {h.spentPercent}%
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {isMonthly ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              <span
                                className={
                                  h.estimatedRunoutDays <= 20
                                    ? 'text-rose-700 font-bold'
                                    : h.estimatedRunoutDays <= 45
                                    ? 'text-amber-700 font-semibold'
                                    : 'text-slate-600'
                                }
                              >
                                {h.estimatedRunoutDays} วัน
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div
                              className="inline-flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => openManualBillingModal(h)}
                                className="px-2.5 py-1 rounded border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 font-semibold text-[11px] whitespace-nowrap"
                              >
                                + ตัดยอด
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectHospital(h)}
                                className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-medium whitespace-nowrap"
                              >
                                ดูแฟ้ม
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 text-xs">
                        ไม่พบข้อมูลงบประมาณตามเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination */}
          <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-slate-600 font-mono tabular-nums">
              หน้า {safeBudgetPage} / {budgetTotalPages} (ทั้งหมด {filteredBudgetHospitals.length.toLocaleString()} แห่ง)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setBudgetPage(1)}
                disabled={safeBudgetPage <= 1}
                className="p-1.5 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setBudgetPage((p) => Math.max(1, p - 1))}
                disabled={safeBudgetPage <= 1}
                className="p-1.5 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setBudgetPage((p) => Math.min(budgetTotalPages, p + 1))}
                disabled={safeBudgetPage >= budgetTotalPages}
                className="p-1.5 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setBudgetPage(budgetTotalPages)}
                disabled={safeBudgetPage >= budgetTotalPages}
                className="p-1.5 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          PART 2: ตารางวางบิลรายเดือน (สะสม & แก้ไขย้อนหลังได้)
          =================================================================== */}
      {activeTab === 'billing' && (
        <div className="space-y-4">
          {/* Cumulative Month-by-Month Summary Strip */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-teal-700" />
                <h3 className="text-xs font-bold text-slate-900">
                  สรุปยอดวางบิลสะสมแยกตามเดือน (กดเลือกเดือนเพื่อดูหรือแก้ไขย้อนหลัง)
                </h3>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleDownloadBillingTemplate}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold"
                >
                  <Download className="w-3.5 h-3.5 text-teal-700" />
                  <span>ดาวน์โหลดเทมเพลต (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportBillingExcel}
                  disabled={filteredBillingRows.length === 0}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-[11px] font-semibold"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>ส่งออก Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openManualBillingModal()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {billingMonthFilter === 'all'
                      ? 'เพิ่มบิลใหม่'
                      : `เพิ่มบิล (${billingMonthFilter})`}
                  </span>
                </button>
                {monthlySummaries.length > 0 && (
                  <button
                    type="button"
                    onClick={openClearMonthsModal}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ล้างข้อมูลรายเดือน</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setBillingMonthFilter('all');
                  setBillingPage(1);
                }}
                className={`shrink-0 min-w-[168px] text-left rounded-lg border p-3 transition-colors ${
                  billingMonthFilter === 'all'
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="text-[11px] font-semibold opacity-90">ทุกเดือน (ยอดสะสมรวม)</div>
                <div className="text-sm font-bold font-mono tabular-nums mt-1">
                  {formatTHB(allMonthsGrandTotal.totalAmount)}
                </div>
                <div className="text-[10px] opacity-80 mt-0.5 tabular-nums">
                  {allMonthsGrandTotal.activeCount.toLocaleString()} รายการ · {monthlySummaries.length} รอบเดือน
                </div>
              </button>

              {monthlySummaries.map((ms) => {
                const isSelected = billingMonthFilter === ms.month;
                return (
                  <div
                    key={ms.month}
                    onClick={() => {
                      setBillingMonthFilter(ms.month);
                      setBillingPage(1);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setBillingMonthFilter(ms.month);
                        setBillingPage(1);
                      }
                    }}
                    className={`group relative shrink-0 min-w-[160px] text-left rounded-lg border p-3 pr-8 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-teal-50 border-teal-600 text-teal-950 ring-1 ring-teal-500'
                        : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-[11px] font-bold truncate">{ms.month}</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-emerald-700 mt-1">
                      {formatTHB(ms.totalAmount)}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                      {ms.activeCount.toLocaleString()} บิล
                      {ms.cancelledCount > 0 ? ` (ยกเลิก ${ms.cancelledCount})` : ''}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePromptDeleteMonth(ms.month);
                      }}
                      title={`ล้างข้อมูลเดือน ${ms.month}`}
                      className="absolute top-2 right-2 p-1 rounded border border-transparent hover:border-rose-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}

              {monthlySummaries.length === 0 && (
                <div className="flex items-center px-3 text-xs text-slate-400">
                  ยังไม่มีรอบบิลที่บันทึก กด &ldquo;นำเข้าไฟล์ Excel วางบิล&rdquo; เพื่ออัปโหลดทีเดียว 500+ โรงพยาบาล
                </div>
              )}
            </div>
          </div>

          {/* Imported Excel File History (Rollback / Delete Entire Wrong File) */}
          {importBatchSummaries.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <History className="w-4 h-4 text-slate-600" />
                  <span>ประวัติไฟล์ Excel ที่นำเข้า ({importBatchSummaries.length} ไฟล์) — ลบยกเลิกทั้งไฟล์ได้หากนำเข้าผิด</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportHistory((v) => !v)}
                  className="text-[11px] font-semibold text-teal-700 hover:underline"
                >
                  {showImportHistory ? 'ซ่อนรายการ' : 'แสดงรายการ'}
                </button>
              </div>

              {showImportHistory && (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {importBatchSummaries.map((batch) => (
                    <div
                      key={batch.batchId}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-bold text-slate-900 truncate" title={batch.fileName}>
                          {batch.fileName}
                        </div>
                        <div className="text-[11px] text-teal-800 font-semibold">
                          รอบเดือน: {batch.months.join(', ') || '-'}
                        </div>
                        <div className="text-[11px] text-slate-600 tabular-nums">
                          {batch.count.toLocaleString()} รายการ ({batch.hospitalCount.toLocaleString()} รพ.) ·{' '}
                          <strong className="font-mono text-emerald-700">
                            {formatTHB(batch.totalAmount)}
                          </strong>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          นำเข้าเมื่อ {batch.importedAt} · {batch.importedBy}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget({
                            kind: 'batch',
                            batchId: batch.batchId,
                            fileName: batch.fileName,
                            months: batch.months,
                            count: batch.count,
                            hospitalCount: batch.hospitalCount,
                            totalAmount: batch.totalAmount,
                          });
                        }}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-semibold transition-colors"
                        title="ลบข้อมูลทั้งหมดจากไฟล์นี้"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ลบทั้งไฟล์</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Filter Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="lg:col-span-2 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={billingSearch}
                  onChange={(e) => {
                    setBillingSearch(e.target.value);
                    setBillingPage(1);
                  }}
                  placeholder="ค้นหา Hcode, Cus ID, รายชื่อ รพ., เลข Invoice, ผู้ดูแล..."
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:outline-teal-600 focus:bg-white"
                />
              </div>

              <select
                value={billingMonthFilter}
                onChange={(e) => {
                  setBillingMonthFilter(e.target.value);
                  setBillingPage(1);
                }}
                className="p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-800 focus:outline-teal-600"
              >
                <option value="all">ทุกเดือน (สะสม)</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={billingCaretakerFilter}
                onChange={(e) => {
                  setBillingCaretakerFilter(e.target.value);
                  setBillingPage(1);
                }}
                className="p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-800 focus:outline-teal-600"
              >
                <option value="all">ผู้ดูแลทั้งหมด</option>
                {availableCaretakers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={billingStatusFilter}
                onChange={(e) => {
                  setBillingStatusFilter(
                    e.target.value as 'all' | 'active' | 'หักจากวงเงินแล้ว' | 'รอตัดวงเงิน' | 'ยกเลิก'
                  );
                  setBillingPage(1);
                }}
                className="p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-800 focus:outline-teal-600"
              >
                <option value="all">ทุกสถานะ (รวมยกเลิก)</option>
                <option value="active">เฉพาะรายการใช้งาน</option>
                <option value="หักจากวงเงินแล้ว">หักจากวงเงินแล้ว</option>
                <option value="รอตัดวงเงิน">รอตัดวงเงิน</option>
                <option value="ยกเลิก">ยกเลิก</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setBillingSearch('');
                  setBillingMonthFilter('all');
                  setBillingCaretakerFilter('all');
                  setBillingStatusFilter('all');
                  setBillingContractKind('all');
                  setBillingSource('all');
                  setBillingPage(1);
                }}
                className="p-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-slate-700 font-semibold flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>รีเซ็ต</span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-3 flex-wrap tabular-nums">
                <span>
                  พบ <strong className="text-slate-900 font-mono">{filteredBillingRows.length.toLocaleString()}</strong> รายการ
                </span>
                <span>·</span>
                <span>
                  จำนวนเงินรวมสุทธิ{' '}
                  <strong className="text-emerald-700 font-mono">
                    {formatTHB(filteredBillingTotals.amount)}
                  </strong>
                  <span className="text-[11px] text-slate-400 ml-1">(ไม่รวมรายการยกเลิก)</span>
                </span>
                <span>·</span>
                <select
                  value={billingContractKind}
                  onChange={(e) => {
                    setBillingContractKind(e.target.value as 'all' | 'annual' | 'monthly');
                    setBillingPage(1);
                  }}
                  className="text-[11px] border border-slate-200 rounded px-2 py-0.5 bg-slate-50 text-slate-700"
                >
                  <option value="all">ทุกประเภทสัญญา</option>
                  <option value="annual">หักวงเงินรายปี</option>
                  <option value="monthly">บิลรายเดือน</option>
                </select>
                <select
                  value={billingSource}
                  onChange={(e) => {
                    setBillingSource(e.target.value as 'all' | 'google_sheet' | 'manual');
                    setBillingPage(1);
                  }}
                  className="text-[11px] border border-slate-200 rounded px-2 py-0.5 bg-slate-50 text-slate-700"
                >
                  <option value="all">ทุกแหล่งที่มา</option>
                  <option value="google_sheet">นำเข้า Excel/Sheet</option>
                  <option value="manual">บันทึกตรง</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span>แสดงหน้าละ</span>
                <select
                  value={billingPageSize}
                  onChange={(e) => {
                    setBillingPageSize(Number(e.target.value));
                    setBillingPage(1);
                  }}
                  className="border border-slate-300 rounded px-2 py-1 text-slate-800 font-semibold bg-white"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>
          </div>

          {/* 7-Column Monthly Billing Table Matching Template */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3 whitespace-nowrap">Hcode</th>
                    <th className="py-3 px-3 whitespace-nowrap">Cus ID</th>
                    <th className="py-3 px-3 whitespace-nowrap min-w-[220px]">รายชื่อโรงพยาบาล</th>
                    <th className="py-3 px-3 whitespace-nowrap">เลข Invoice</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">จำนวนเงินรวม</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">รอบบริการ(เดือน)</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">ปี</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">สถานะ</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedBillingRows.length > 0 ? (
                    paginatedBillingRows.map(({ bill, hospital }) => {
                      const isCancelled = bill.status === 'ยกเลิก';
                      const isPending = bill.status === 'รอตัดวงเงิน';
                      const displayCusId = bill.cusId || hospital.cusCode || '-';
                      const displayCaretaker = bill.caretakerName || hospital.amName || '-';
                      const { monthName, year } = splitServiceMonthYear(bill.month);

                      return (
                        <tr
                          key={`${hospital.id}-${bill.id}`}
                          className={`transition-colors ${
                            isCancelled ? 'bg-slate-50/70 opacity-70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {hospital.hcode}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                            {displayCusId}
                          </td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => onSelectHospital(hospital)}
                              className="font-semibold text-slate-900 hover:text-teal-700 hover:underline text-left"
                            >
                              {formatTableHospitalName(hospital.name)}
                            </button>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span>ผู้ดูแล: {displayCaretaker}</span>
                              <span>·</span>
                              <span>{getRegionShort(hospital.region)}</span>
                              {bill.updatedAt && (
                                <>
                                  <span>·</span>
                                  <span
                                    className="text-amber-700"
                                    title={`แก้ไขล่าสุดโดย ${bill.updatedBy || '-'}`}
                                  >
                                    แก้ไข {bill.updatedAt}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {bill.invoiceNumber}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                              isCancelled
                                ? 'text-slate-400 line-through'
                                : 'text-emerald-700'
                            }`}
                          >
                            {formatTHB(bill.amount)}
                          </td>
                          <td className="py-2.5 px-3 text-center font-medium text-teal-800 whitespace-nowrap">
                            {monthName}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-700 whitespace-nowrap">
                            {year}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                isCancelled
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : isPending
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {isCancelled ? (
                                <Ban className="w-3 h-3" />
                              ) : isPending ? (
                                <Clock className="w-3 h-3" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              <span>{bill.status}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditBillingModal(hospital, bill)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white hover:bg-teal-50 hover:border-teal-400 hover:text-teal-800 text-slate-700 text-[11px] font-semibold transition-colors"
                                title="แก้ไขข้อมูลวางบิลย้อนหลัง"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>แก้ไข</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget({ kind: 'single', hospital, bill });
                                }}
                                className="inline-flex items-center p-1 rounded border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 transition-colors"
                                title="ลบรายการวางบิลนี้"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400 text-xs">
                        <div className="space-y-2">
                          <p>ยังไม่มีรายการวางบิลตามเงื่อนไขที่เลือก</p>
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={handleDownloadBillingTemplate}
                              className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold"
                            >
                              ดาวน์โหลดเทมเพลต (.xlsx)
                            </button>
                            <button
                              type="button"
                              onClick={onOpenGoogleSheetsSync}
                              className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold"
                            >
                              นำเข้า Excel / Google Sheet
                            </button>
                            <button
                              type="button"
                              onClick={() => openManualBillingModal()}
                              className="px-3 py-1.5 bg-teal-700 text-white rounded-lg text-xs font-semibold"
                            >
                              บันทึกวางบิลตรง
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
                {filteredBillingRows.length > 0 && (
                  <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                    <tr>
                      <td
                        colSpan={4}
                        className="py-3 px-3 text-right font-bold text-slate-800 text-xs"
                      >
                        รวมสะสม{billingMonthFilter === 'all' ? 'ทั้งหมด' : `รอบ ${billingMonthFilter}`} (ไม่รวมรายการยกเลิก)
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-sm text-emerald-800 whitespace-nowrap">
                        {formatTHB(filteredBillingTotals.amount)}
                      </td>
                      <td colSpan={4} className="py-3 px-3 text-center text-[11px] text-slate-500 tabular-nums">
                        {filteredBillingTotals.trips.toLocaleString()} Trans.
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* Pagination */}
          {filteredBillingRows.length > 0 && (
            <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-slate-600 font-mono tabular-nums">
                หน้า {safeBillingPage} / {billingTotalPages} (ทั้งหมด {filteredBillingRows.length.toLocaleString()} รายการ)
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBillingPage(1)}
                  disabled={safeBillingPage <= 1}
                  className="p-1.5 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setBillingPage((p) => Math.max(1, p - 1))}
                  disabled={safeBillingPage <= 1}
                  className="p-1.5 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setBillingPage((p) => Math.min(billingTotalPages, p + 1))}
                  disabled={safeBillingPage >= billingTotalPages}
                  className="p-1.5 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setBillingPage(billingTotalPages)}
                  disabled={safeBillingPage >= billingTotalPages}
                  className="p-1.5 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================
          ADD / RETROACTIVE EDIT MONTHLY BILLING MODAL
          =================================================================== */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full shadow-2xl overflow-hidden my-4">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {editingTarget ? (
                  <Pencil className="w-4 h-4 text-amber-600" />
                ) : (
                  <Receipt className="w-4 h-4 text-teal-700" />
                )}
                <h3 className="font-bold text-slate-900 text-sm">
                  {editingTarget
                    ? 'แก้ไขข้อมูลวางบิลย้อนหลัง'
                    : 'บันทึกรายการวางบิลรายเดือน & ตัดวงเงิน'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setManualModalOpen(false);
                  setEditingTarget(null);
                }}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveManualBilling} className="p-5 space-y-4 text-xs">
              {manualError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{manualError}</span>
                </div>
              )}

              {!editingTarget ? (
                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700 block">
                    ค้นหาและเลือกโรงพยาบาล (Hcode / รายชื่อโรงพยาบาล)
                  </label>
                  <input
                    type="text"
                    value={manualHospitalSearch}
                    onChange={(e) => setManualHospitalSearch(e.target.value)}
                    placeholder="พิมพ์ชื่อ รพ., Hcode หรือ Cus ID เพื่อกรองรายการ..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-teal-600 focus:bg-white"
                  />
                  <select
                    value={manualHospitalId}
                    onChange={(e) => handleSelectManualHospital(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-medium text-slate-900 focus:outline-teal-600"
                  >
                    {manualCandidateHospitals.map((h) => (
                      <option key={h.id} value={h.id}>
                        [{h.hcode}] {h.name} (
                        {h.contractBillingType === 'monthly_billing'
                          ? 'รายเดือน'
                          : `คงเหลือ ${h.remainingBudget.toLocaleString()} บ.`}
                        )
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-amber-800 font-semibold">
                      โรงพยาบาลที่แก้ไข (Hcode: <span className="font-mono">{editingTarget.hospital.hcode}</span>)
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      {editingTarget.hospital.name}
                    </div>
                    {(editingTarget.bill.updatedAt || editingTarget.bill.deductedAt) && (
                      <div className="text-[10px] text-slate-600 mt-1">
                        บันทึกล่าสุด: {editingTarget.bill.updatedAt || editingTarget.bill.deductedAt} โดย{' '}
                        {editingTarget.bill.updatedBy || editingTarget.bill.deductedBy || '-'}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {selectedManualHospital && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <span className="text-[10px] text-slate-500 block">รูปแบบสัญญา</span>
                    <strong className="text-slate-900">
                      {selectedManualHospital.contractBillingType === 'monthly_billing'
                        ? 'รายเดือน'
                        : 'รายปี'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">วงเงินสัญญา</span>
                    <strong className="font-mono tabular-nums text-slate-900">
                      {selectedManualHospital.contractBillingType === 'monthly_billing'
                        ? 'ตาม Invoice'
                        : formatTHB(selectedManualHospital.totalBudget)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">
                      {editingTarget ? 'ยอดคงเหลือเดิม' : 'คงเหลือปัจจุบัน'}
                    </span>
                    <strong className="font-mono tabular-nums text-emerald-700">
                      {selectedManualHospital.contractBillingType === 'monthly_billing'
                        ? '-'
                        : formatTHB(selectedManualHospital.remainingBudget)}
                    </strong>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Cus ID</label>
                  <input
                    type="text"
                    value={manualCusId}
                    onChange={(e) => setManualCusId(e.target.value)}
                    placeholder="เช่น CUS-00123"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono focus:outline-teal-600"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">ผู้ดูแล</label>
                  <input
                    type="text"
                    value={manualCaretaker}
                    onChange={(e) => setManualCaretaker(e.target.value)}
                    placeholder="ชื่อผู้ดูแล / AM"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-teal-600"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">เลข Invoice</label>
                  <input
                    type="text"
                    value={manualInvoice}
                    onChange={(e) => setManualInvoice(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono focus:outline-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">รอบเดือน</label>
                  <input
                    type="text"
                    list="billing-month-suggestions"
                    value={manualMonth}
                    onChange={(e) => setManualMonth(e.target.value)}
                    placeholder="เช่น ธันวาคม 2569"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-teal-600"
                    required
                  />
                  <datalist id="billing-month-suggestions">
                    {suggestedMonths.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">วันที่วางบิล</label>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono focus:outline-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">สถานะ</label>
                  <select
                    value={manualStatus}
                    onChange={(e) =>
                      setManualStatus(e.target.value as MonthlyBillingRecord['status'])
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-medium text-slate-900 focus:outline-teal-600"
                  >
                    <option value="หักจากวงเงินแล้ว">หักจากวงเงินแล้ว</option>
                    <option value="รอตัดวงเงิน">รอตัดวงเงิน</option>
                    <option value="ยกเลิก">ยกเลิก (ไม่รวมในยอดสะสม)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    จำนวนเงินรวม (บาท)
                  </label>
                  <input
                    type="number"
                    min={editingTarget ? 0 : 1}
                    step="any"
                    value={manualAmount}
                    onChange={(e) => setManualAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900 focus:outline-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    จำนวน Transaction
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={manualTrips}
                    onChange={(e) => setManualTrips(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono focus:outline-teal-600"
                  />
                </div>
              </div>

              {editingTarget && selectedManualHospital && (() => {
                const oldEff =
                  editingTarget.bill.status === 'ยกเลิก' ? 0 : editingTarget.bill.amount || 0;
                const newVal = Number(manualAmount) || 0;
                const newEff = manualStatus === 'ยกเลิก' ? 0 : newVal;
                const delta = newEff - oldEff;
                if (delta === 0) return null;
                return (
                  <div className="p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-[11px] text-teal-900 flex items-center justify-between">
                    <span>ผลต่างต่อยอดวางบิลสะสม:</span>
                    <strong className="font-mono tabular-nums">
                      {delta > 0 ? '+' : ''}
                      {delta.toLocaleString()} บาท
                      {selectedManualHospital.contractBillingType !== 'monthly_billing' && (
                        <span className="ml-2 font-normal text-teal-700">
                          (คงเหลือใหม่{' '}
                          {(selectedManualHospital.remainingBudget - delta).toLocaleString()} ฿)
                        </span>
                      )}
                    </strong>
                  </div>
                );
              })()}

              <div>
                <label className="font-semibold text-slate-700 block mb-1">หมายเหตุ (ถ้ามี)</label>
                <input
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="ระบุเหตุผลที่แก้ไขย้อนหลัง หรือรายละเอียดเพิ่มเติม..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-teal-600"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                <div>
                  {editingTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget({
                          kind: 'single',
                          hospital: editingTarget.hospital,
                          bill: editingTarget.bill,
                        });
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบรายการนี้</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setManualModalOpen(false);
                      setEditingTarget(null);
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                  >
                    ปิด
                  </button>
                  <button
                    type="submit"
                    className={`px-4 py-2 rounded-lg text-white font-semibold ${
                      editingTarget
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-teal-700 hover:bg-teal-800'
                    }`}
                  >
                    {editingTarget ? 'บันทึกการแก้ไขย้อนหลัง' : 'บันทึกและตัดยอด'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================
          CLEAR MONTHLY DATA PICKER MODAL (1 Month / Multiple / All Months)
          =================================================================== */}
      {clearMonthsModalOpen && (
        <div className="fixed inset-0 z-[55] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 border-b border-rose-100 bg-rose-50/70 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-rose-800">
                <Trash2 className="w-4 h-4" />
                <h3 className="font-bold text-sm">ล้างข้อมูลวางบิลแบบรายเดือน</h3>
              </div>
              <button
                type="button"
                onClick={() => setClearMonthsModalOpen(false)}
                className="p-1 rounded-full hover:bg-rose-100 text-rose-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs overflow-y-auto">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <span className="text-slate-600">
                  เลือกเดือนที่ต้องการลบทั้งหมดในครั้งเดียว ({monthlySummaries.length} รอบเดือน)
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAllClearMonths}
                  className="shrink-0 px-2.5 py-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-[11px]"
                >
                  {selectedClearMonths.length === monthlySummaries.length
                    ? 'ยกเลิกการเลือกทั้งหมด'
                    : 'เลือกทุกเดือนทั้งหมด'}
                </button>
              </div>

              <div className="space-y-2 max-h-[42vh] overflow-y-auto pr-1">
                {monthlySummaries.map((ms) => {
                  const checked = selectedClearMonths.includes(ms.month);
                  return (
                    <label
                      key={ms.month}
                      className={`flex items-center justify-between gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-rose-50/70 border-rose-300 text-rose-950'
                          : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleClearMonthSelection(ms.month)}
                          className="w-4 h-4 accent-rose-600 rounded shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-xs truncate">{ms.month}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {ms.totalCount.toLocaleString()} รายการ · {ms.hospitalCount.toLocaleString()} รพ.
                            {ms.cancelledCount > 0 ? ` (ยกเลิก ${ms.cancelledCount})` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="font-mono tabular-nums font-bold text-xs text-emerald-700 shrink-0">
                        {formatTHB(ms.totalAmount)}
                      </div>
                    </label>
                  );
                })}
              </div>

              {selectedClearMonths.length > 0 && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600">รอบเดือนที่เลือก:</span>
                    <span className="font-bold text-rose-700">
                      {selectedClearMonths.length === monthlySummaries.length
                        ? `ทุกเดือนทั้งหมด (${selectedClearMonths.length} เดือน)`
                        : `${selectedClearMonths.length} เดือน`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">รายการที่จะลบ:</span>
                    <span className="font-bold font-mono text-rose-700 tabular-nums">
                      {selectedClearStats.count.toLocaleString()} รายการ ({selectedClearStats.hospitalCount.toLocaleString()} รพ.)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">ยอดเงินที่จะคืนกลับ:</span>
                    <span className="font-bold font-mono text-emerald-700 tabular-nums">
                      {formatTHB(selectedClearStats.totalAmount)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0 text-xs">
              <button
                type="button"
                onClick={() => setClearMonthsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={selectedClearMonths.length === 0}
                onClick={handleProceedClearSelectedMonths}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white font-bold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {selectedClearMonths.length === 0
                    ? 'กรุณาเลือกเดือนที่จะล้าง'
                    : `ล้างข้อมูล ${selectedClearMonths.length} เดือน`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          IN-APP DELETE CONFIRMATION MODAL (Single Row / Excel Batch / Month(s))
          =================================================================== */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-rose-100 bg-rose-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-800">
                <Trash2 className="w-4 h-4" />
                <h3 className="font-bold text-sm">
                  {deleteTarget.kind === 'batch'
                    ? 'ยืนยันลบข้อมูลไฟล์ที่นำเข้าทั้งชุด'
                    : deleteTarget.kind === 'months'
                    ? deleteTarget.isAll
                      ? `ยืนยันล้างข้อมูลวางบิลทุกเดือนทั้งหมด (${deleteTarget.months.length} เดือน)`
                      : `ยืนยันล้างข้อมูลวางบิล ${deleteTarget.months.length} เดือนที่เลือก`
                    : deleteTarget.kind === 'month'
                    ? `ยืนยันลบข้อมูลวางบิลทั้งเดือน ${deleteTarget.month}`
                    : 'ยืนยันลบรายการวางบิล'}
                </h3>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="p-1 rounded-full hover:bg-rose-100 text-rose-700 disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                {deleteTarget.kind === 'batch' && (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">ชื่อไฟล์:</span>
                      <span className="font-bold text-slate-900 truncate max-w-[240px]">
                        {deleteTarget.fileName}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">รอบเดือน:</span>
                      <span className="font-semibold text-teal-800">
                        {deleteTarget.months.join(', ') || '-'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">จำนวนรายการที่จะลบ:</span>
                      <span className="font-bold font-mono text-rose-700">
                        {deleteTarget.count.toLocaleString()} รายการ ({deleteTarget.hospitalCount.toLocaleString()} รพ.)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">ยอดเงินที่จะคืนกลับ:</span>
                      <span className="font-bold font-mono text-emerald-700">
                        {formatTHB(deleteTarget.totalAmount)}
                      </span>
                    </div>
                  </>
                )}

                {deleteTarget.kind === 'months' && (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600 shrink-0">รอบเดือนที่จะล้าง:</span>
                      <span className="font-bold text-teal-800 text-right">
                        {deleteTarget.isAll
                          ? `ทุกเดือนทั้งหมด (${deleteTarget.months.length} เดือน)`
                          : deleteTarget.months.join(', ')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">จำนวนรายการที่จะลบ:</span>
                      <span className="font-bold font-mono text-rose-700">
                        {deleteTarget.count.toLocaleString()} รายการ ({deleteTarget.hospitalCount.toLocaleString()} รพ.)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">ยอดเงินที่จะคืนกลับ:</span>
                      <span className="font-bold font-mono text-emerald-700">
                        {formatTHB(deleteTarget.totalAmount)}
                      </span>
                    </div>
                  </>
                )}

                {deleteTarget.kind === 'month' && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-600">รอบเดือนที่จะลบทั้งหมด:</span>
                      <span className="font-bold text-teal-800">{deleteTarget.month}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">จำนวนรายการที่จะลบ:</span>
                      <span className="font-bold font-mono text-rose-700">
                        {deleteTarget.count.toLocaleString()} รายการ ({deleteTarget.hospitalCount.toLocaleString()} รพ.)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">ยอดเงินที่จะคืนกลับ:</span>
                      <span className="font-bold font-mono text-emerald-700">
                        {formatTHB(deleteTarget.totalAmount)}
                      </span>
                    </div>
                  </>
                )}

                {deleteTarget.kind === 'single' && (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">โรงพยาบาล:</span>
                      <span className="font-bold text-slate-900 text-right">
                        {deleteTarget.hospital.name}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">เลข Invoice:</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {deleteTarget.bill.invoiceNumber}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">รอบเดือน:</span>
                      <span className="font-semibold text-teal-800">
                        {deleteTarget.bill.month}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">จำนวนเงินรวม:</span>
                      <span className="font-bold font-mono text-rose-700">
                        {formatTHB(deleteTarget.bill.amount)}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                ระบบจะคืนยอดวงเงินสัญญาให้โรงพยาบาลที่เกี่ยวข้องโดยอัตโนมัติ และบันทึกประวัติการลบไว้ใน Audit Log จากนั้นคุณสามารถนำเข้าไฟล์ที่ถูกต้องใหม่ได้ทันที
              </p>

              {isDeleting && deleteTarget.kind !== 'single' && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-rose-900">
                    <span className="flex items-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>กำลังลบข้อมูลจากฐานข้อมูล Firestore...</span>
                    </span>
                    <span className="font-mono tabular-nums">
                      {deleteProgress.saved.toLocaleString()} / {deleteProgress.total.toLocaleString()}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-rose-200">
                    <div
                      className="h-full bg-rose-600 transition-all duration-200"
                      style={{
                        width: `${
                          deleteProgress.total > 0
                            ? Math.max(5, Math.round((deleteProgress.saved / deleteProgress.total) * 100))
                            : 10
                        }%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {deleteError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-all">{deleteError}</span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete()}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white font-bold inline-flex items-center gap-1.5"
                >
                  {isDeleting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>กำลังลบ...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ยืนยันลบข้อมูล</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
