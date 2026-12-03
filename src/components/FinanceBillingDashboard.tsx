import React, { useMemo, useState } from 'react';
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
}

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
  const [billingPageSize, setBillingPageSize] = useState<number>(25);
  const [billingPage, setBillingPage] = useState<number>(1);

  // Manual Billing Modal State
  const [manualModalOpen, setManualModalOpen] = useState<boolean>(false);
  const [manualHospitalId, setManualHospitalId] = useState<string>('');
  const [manualHospitalSearch, setManualHospitalSearch] = useState<string>('');
  const [manualMonth, setManualMonth] = useState<string>('ตุลาคม 2569');
  const [manualDate, setManualDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [manualInvoice, setManualInvoice] = useState<string>('');
  const [manualTrips, setManualTrips] = useState<string>('1000');
  const [manualAmount, setManualAmount] = useState<string>('50000');
  const [manualNotes, setManualNotes] = useState<string>('');
  const [manualError, setManualError] = useState<string>('');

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
    return Array.from(set);
  }, [allBillingRows]);

  const filteredBillingRows = useMemo(() => {
    return allBillingRows.filter(({ bill, hospital }) => {
      if (billingSource !== 'all' && bill.source !== billingSource) return false;
      const isMonthly = hospital.contractBillingType === 'monthly_billing';
      if (billingContractKind === 'annual' && isMonthly) return false;
      if (billingContractKind === 'monthly' && !isMonthly) return false;
      if (billingMonthFilter !== 'all' && bill.month !== billingMonthFilter) return false;

      if (billingSearch.trim()) {
        const q = billingSearch.toLowerCase().trim();
        const match =
          bill.invoiceNumber.toLowerCase().includes(q) ||
          bill.month.toLowerCase().includes(q) ||
          hospital.name.toLowerCase().includes(q) ||
          hospital.hcode.toLowerCase().includes(q) ||
          hospital.contractNumber.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [allBillingRows, billingSource, billingContractKind, billingMonthFilter, billingSearch]);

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

  // Open Manual Billing Modal
  const openManualBillingModal = (preselectHospital?: HospitalContract) => {
    const target = preselectHospital || scopedHospitals[0];
    setManualHospitalId(target?.id || '');
    setManualHospitalSearch('');
    setManualInvoice(`INV-${new Date().toISOString().slice(2, 7).replace('-', '')}-${String(Math.floor(1000 + Math.random() * 9000))}`);
    setManualAmount('50000');
    setManualTrips('1000');
    setManualNotes('');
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
          h.contractNumber.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [scopedHospitals, manualHospitalSearch]);

  const selectedManualHospital = useMemo(
    () => scopedHospitals.find((h) => h.id === manualHospitalId) || null,
    [scopedHospitals, manualHospitalId]
  );

  const handleSaveManualBilling = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedManualHospital) {
      setManualError('กรุณาเลือกโรงพยาบาล');
      return;
    }
    const inv = manualInvoice.trim();
    if (!inv) {
      setManualError('กรุณาระบุเลขที่ใบแจ้งหนี้ (Invoice)');
      return;
    }
    if (selectedManualHospital.monthlyBillings?.some((b) => b.invoiceNumber === inv)) {
      setManualError(`เลขที่ใบแจ้งหนี้ ${inv} มีในระบบแล้ว`);
      return;
    }
    const amountNum = Number(manualAmount);
    const tripsNum = Math.max(0, Number(manualTrips) || 0);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setManualError('กรุณาระบุยอดวางบิลที่มากกว่า 0 บาท');
      return;
    }

    const isMonthly = selectedManualHospital.contractBillingType === 'monthly_billing';
    const newSpent = isMonthly
      ? selectedManualHospital.spentBudget
      : selectedManualHospital.spentBudget + amountNum;
    const newRemaining = isMonthly
      ? selectedManualHospital.remainingBudget
      : selectedManualHospital.totalBudget - newSpent;
    const newSpentPercent =
      !isMonthly && selectedManualHospital.totalBudget > 0
        ? Math.round((newSpent / selectedManualHospital.totalBudget) * 1000) / 10
        : selectedManualHospital.spentPercent;

    const newRecord: MonthlyBillingRecord = {
      id: `bill-manual-${Date.now()}`,
      month: manualMonth.trim() || 'ไม่ระบุรอบบิล',
      invoiceNumber: inv,
      billingDate: manualDate,
      amount: amountNum,
      tripsCount: tripsNum,
      status: 'หักจากวงเงินแล้ว',
      source: 'manual',
      deductedAt: new Date().toLocaleString('th-TH'),
      deductedBy: `${currentRole.badge} (${currentRole.name})`,
      notes: manualNotes.trim() || undefined,
    };

    const auditEntry: AuditLogEntry = {
      id: `audit-manual-bill-${Date.now()}`,
      timestamp: new Date().toLocaleString('th-TH'),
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
        spentBudget: isMonthly ? selectedManualHospital.spentBudget + amountNum : newSpent,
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
      csv += 'รอบบิล,วันที่วางบิล,เลขที่ใบแจ้งหนี้,H-Code,โรงพยาบาล,ภูมิภาค,รูปแบบสัญญา,จำนวน Transaction,ยอดวางบิล(บาท),แหล่งที่มา,ผู้บันทึก,สถานะ\n';
      filteredBillingRows.forEach(({ bill, hospital }) => {
        const isMonthly = hospital.contractBillingType === 'monthly_billing';
        csv += `"${bill.month}","${bill.billingDate}","${bill.invoiceNumber}","${hospital.hcode}","${
          hospital.name
        }","${hospital.region}","${isMonthly ? 'รายเดือน' : 'หักวงเงินรายปี'}",${
          bill.tripsCount
        },${bill.amount},"${bill.source === 'google_sheet' ? 'Google Sheet' : 'บันทึกตรง'}","${
          bill.deductedBy || '-'
        }","${bill.status}"\n`;
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute(
      'download',
      `${activeTab === 'budget' ? 'Budget_Usage_Remaining' : 'Billing_Ledger'}_${new Date()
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
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>ซิงค์ Google Sheet ตัดยอด</span>
          </button>

          <button
            type="button"
            onClick={() => openManualBillingModal()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>บันทึกวางบิลตรง</span>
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
          <span>2. รายการวางบิล &amp; ตัดยอด (Invoice)</span>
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
          PART 2: รายการวางบิล & ตัดยอด (Invoice Ledger)
          =================================================================== */}
      {activeTab === 'billing' && (
        <div className="space-y-4">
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
                  placeholder="ค้นหาเลข Invoice, ชื่อ รพ., H-Code..."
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
                <option value="all">ทุกรอบบิล</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={billingContractKind}
                onChange={(e) => {
                  setBillingContractKind(e.target.value as 'all' | 'annual' | 'monthly');
                  setBillingPage(1);
                }}
                className="p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-800 focus:outline-teal-600"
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
                className="p-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-800 focus:outline-teal-600"
              >
                <option value="all">ทุกแหล่งที่มา</option>
                <option value="google_sheet">Google Sheet</option>
                <option value="manual">บันทึกตรง</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setBillingSearch('');
                  setBillingMonthFilter('all');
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
                  พบ <strong className="text-slate-900 font-mono">{filteredBillingRows.length.toLocaleString()}</strong> บิล
                </span>
                <span>·</span>
                <span>
                  ยอดรวม{' '}
                  <strong className="text-emerald-700 font-mono">
                    {formatTHB(filteredBillingTotals.amount)}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  <strong className="text-slate-900 font-mono">
                    {filteredBillingTotals.trips.toLocaleString()}
                  </strong>{' '}
                  Transaction
                </span>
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

          {/* Billing Ledger Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3.5 whitespace-nowrap">รอบบิล / วันที่</th>
                    <th className="py-3 px-3 whitespace-nowrap">เลขที่ใบแจ้งหนี้</th>
                    <th className="py-3 px-3 whitespace-nowrap">โรงพยาบาล</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">จำนวน Transaction</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">ยอดวางบิล</th>
                    <th className="py-3 px-3 whitespace-nowrap">ผลต่อวงเงิน</th>
                    <th className="py-3 px-3 whitespace-nowrap">แหล่งที่มา / ผู้บันทึก</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedBillingRows.length > 0 ? (
                    paginatedBillingRows.map(({ bill, hospital }) => {
                      const isMonthly = hospital.contractBillingType === 'monthly_billing';
                      return (
                        <tr
                          key={`${hospital.id}-${bill.id}`}
                          onClick={() => onSelectHospital(hospital)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <div className="font-semibold text-slate-900">{bill.month}</div>
                            <div className="text-[11px] font-mono text-slate-500">{bill.billingDate}</div>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {bill.invoiceNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{formatTableHospitalName(hospital.name)}</div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              H:{hospital.hcode} · {getRegionShort(hospital.region)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {bill.tripsCount.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                            {formatTHB(bill.amount)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                isMonthly
                                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                                  : 'bg-teal-50 text-teal-800 border-teal-200'
                              }`}
                            >
                              {isMonthly ? 'บิลรายเดือน' : 'หักวงเงินรายปี'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-medium text-slate-800">
                              {bill.source === 'google_sheet' ? 'Google Sheet' : 'บันทึกตรง'}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[180px]">
                              {bill.deductedBy || '-'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{bill.status}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 text-xs">
                        <div className="space-y-2">
                          <p>ยังไม่มีรายการวางบิลตามเงื่อนไขที่เลือก</p>
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={onOpenGoogleSheetsSync}
                              className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold"
                            >
                              ซิงค์ Google Sheet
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
              </table>
            </div>
          </div>

          {/* Pagination */}
          {filteredBillingRows.length > 0 && (
            <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-slate-600 font-mono tabular-nums">
                หน้า {safeBillingPage} / {billingTotalPages} (ทั้งหมด {filteredBillingRows.length.toLocaleString()} บิล)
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
          MANUAL BILLING & BUDGET DEDUCTION MODAL
          =================================================================== */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-teal-700" />
                <h3 className="font-bold text-slate-900 text-sm">บันทึกรายการวางบิล &amp; ตัดวงเงิน</h3>
              </div>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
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

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700 block">ค้นหาและเลือกโรงพยาบาล</label>
                <input
                  type="text"
                  value={manualHospitalSearch}
                  onChange={(e) => setManualHospitalSearch(e.target.value)}
                  placeholder="พิมพ์ชื่อ รพ. หรือ H-Code เพื่อกรองรายการ..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-teal-600 focus:bg-white"
                />
                <select
                  value={manualHospitalId}
                  onChange={(e) => setManualHospitalId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-medium text-slate-900 focus:outline-teal-600"
                >
                  {manualCandidateHospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      [{h.hcode}] {h.name} ({h.contractBillingType === 'monthly_billing' ? 'รายเดือน' : `คงเหลือ ${h.remainingBudget.toLocaleString()} บ.`})
                    </option>
                  ))}
                </select>
              </div>

              {selectedManualHospital && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <span className="text-[10px] text-slate-500 block">รูปแบบสัญญา</span>
                    <strong className="text-slate-900">
                      {selectedManualHospital.contractBillingType === 'monthly_billing' ? 'รายเดือน' : 'รายปี'}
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
                    <span className="text-[10px] text-slate-500 block">คงเหลือปัจจุบัน</span>
                    <strong className="font-mono tabular-nums text-emerald-700">
                      {selectedManualHospital.contractBillingType === 'monthly_billing'
                        ? '-'
                        : formatTHB(selectedManualHospital.remainingBudget)}
                    </strong>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">เลขที่ใบแจ้งหนี้ (Invoice)</label>
                  <input
                    type="text"
                    value={manualInvoice}
                    onChange={(e) => setManualInvoice(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono focus:outline-teal-600"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">รอบบิล</label>
                  <input
                    type="text"
                    value={manualMonth}
                    onChange={(e) => setManualMonth(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-teal-600"
                    required
                  />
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
                  <label className="font-semibold text-slate-700 block mb-1">จำนวน Transaction</label>
                  <input
                    type="number"
                    min={0}
                    value={manualTrips}
                    onChange={(e) => setManualTrips(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono focus:outline-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">ยอดเงินวางบิล (บาท)</label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900 focus:outline-teal-600"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">หมายเหตุ (ถ้ามี)</label>
                <input
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="ระบุรายละเอียดเพิ่มเติม..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-teal-600"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold"
                >
                  บันทึกและตัดยอด
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
