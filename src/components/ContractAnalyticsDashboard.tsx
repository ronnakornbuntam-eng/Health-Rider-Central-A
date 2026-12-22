import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  PieChart as PieChartIcon,
  CalendarRange,
  FileText,
  Building2,
  Search,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Wallet,
  XCircle,
  CheckCircle2,
  ClipboardCheck,
  Receipt,
  RotateCcw,
  LayoutGrid,
} from 'lucide-react';
import {
  HospitalContract,
  RoleConfig,
  formatTableHospitalName,
  isHospitalActiveOnSystem,
  hasHospitalPo,
  hasHospitalMemo,
  hasHospitalContractNo,
} from '../data/contractsData';
import { ViewType } from './Sidebar';

export type AnalyticsTab = 'all' | 'fiscal' | 'procurement' | 'service_status';

interface ContractAnalyticsDashboardProps {
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  initialTab?: AnalyticsTab;
  selectedFiscalYear?: '2570';
  onFiscalYearChange?: (fy: '2570') => void;
  onSelectHospital: (hospital: HospitalContract) => void;
  onNavigateToView: (view: ViewType) => void;
  onOpenGoogleSheetsSync: () => void;
}

const REGION_ORDER: Array<{ key: HospitalContract['region']; short: string }> = [
  { key: 'ภาคกลาง', short: 'กลาง' },
  { key: 'ภาคเหนือ', short: 'เหนือ' },
  { key: 'ภาคตะวันออกเฉียงเหนือ', short: 'อีสาน' },
  { key: 'ภาคตะวันออก', short: 'ตะวันออก' },
  { key: 'ภาคตะวันตก', short: 'ตะวันตก' },
  { key: 'ภาคใต้', short: 'ใต้' },
];

const formatTHB = (val: number) => `${Math.round(val).toLocaleString('th-TH')} ฿`;
const formatMillion = (val: number) => `${(val / 1_000_000).toFixed(2)}M`;

interface DonutDatum {
  label: string;
  value: number;
  displayValue?: string;
  color: string;
}

const buildDonutArcs = (series: DonutDatum[], radius = 56) => {
  const total = series.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const circumference = 2 * Math.PI * radius;
  let cumulativeFraction = 0;

  return {
    total,
    arcs: series.map((item) => {
      const safeVal = Math.max(0, item.value);
      const fraction = total > 0 ? safeVal / total : 0;
      const strokeDasharray = `${fraction * circumference} ${circumference}`;
      const strokeDashoffset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;
      return {
        ...item,
        percent: total > 0 ? (safeVal / total) * 100 : 0,
        strokeDasharray,
        strokeDashoffset,
      };
    }),
  };
};

const getHospitalFiscalYear = (_h: HospitalContract): '2570' => {
  return '2570';
};

const isHospitalNonActive = (h: HospitalContract): boolean => {
  return !isHospitalActiveOnSystem(h);
};

interface ProcurementRegisterRow {
  id: string;
  docType: 'po' | 'memo';
  docNumber: string;
  date: string;
  subject: string;
  amount: number;
  status: string;
  fiscalYear: '2570';
  hospital: HospitalContract;
}

export const ContractAnalyticsDashboard: React.FC<ContractAnalyticsDashboardProps> = ({
  hospitals,
  currentRole,
  initialTab = 'all',
  selectedFiscalYear: controlledFiscalYear,
  onSelectHospital,
  onNavigateToView,
  onOpenGoogleSheetsSync,
}) => {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Global cross-dashboard filters (FY 2570)
  const fiscalYearFilter: '2570' = controlledFiscalYear ?? '2570';

  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [docKindFilter, setDocKindFilter] = useState<'all' | 'contract' | 'po' | 'memo'>('all');
  const [serviceStatusGlobalFilter, setServiceStatusGlobalFilter] = useState<'all' | 'active' | 'non_active'>('all');
  const [amFilter, setAmFilter] = useState<string>('all');
  const [hospitalTypeFilter, setHospitalTypeFilter] = useState<string>('all');
  const [billingSourceFilter, setBillingSourceFilter] = useState<'all' | 'google_sheet' | 'manual'>('all');

  // Tab 1 (Fiscal & Billing) interactive states
  const [fiscalDonutMode, setFiscalDonutMode] = useState<'contract_vs_billed' | 'billing_source'>('contract_vs_billed');
  const [fiscalBarMode, setFiscalBarMode] = useState<'contract_vs_billed' | 'billing_source'>('contract_vs_billed');
  const [hoveredFiscalSlice, setHoveredFiscalSlice] = useState<number | null>(null);
  const [hoveredFiscalRegion, setHoveredFiscalRegion] = useState<string | null>(null);
  const [fiscalSearch, setFiscalSearch] = useState<string>('');
  const [fiscalBillingHealth, setFiscalBillingHealth] = useState<'all' | 'linked' | 'high_spend'>('all');
  const [fiscalPage, setFiscalPage] = useState<number>(1);

  // Tab 2 (PO & Memo) interactive states
  const [procDonutMode, setProcDonutMode] = useState<'kind' | 'po_status'>('kind');
  const [hoveredProcSlice, setHoveredProcSlice] = useState<number | null>(null);
  const [hoveredProcRegion, setHoveredProcRegion] = useState<string | null>(null);
  const [procDocFilter, setProcDocFilter] = useState<'all' | 'po' | 'memo'>('all');
  const [procStatusFilter, setProcStatusFilter] = useState<string>('all');
  const [procSearch, setProcSearch] = useState<string>('');
  const [procPage, setProcPage] = useState<number>(1);

  // Tab 3 (Active vs Non-Active) interactive states
  const [serviceDonutMode, setServiceDonutMode] = useState<'status' | 'reason'>('status');
  const [hoveredServiceSlice, setHoveredServiceSlice] = useState<number | null>(null);
  const [hoveredServiceRegion, setHoveredServiceRegion] = useState<string | null>(null);
  const [serviceStatusFilter, setServiceStatusFilter] = useState<'all' | 'active' | 'non_active'>('all');
  const [serviceSearch, setServiceSearch] = useState<string>('');
  const [servicePage, setServicePage] = useState<number>(1);

  const pageSize = 10;

  const resetPages = () => {
    setFiscalPage(1);
    setProcPage(1);
    setServicePage(1);
  };

  const hasAnyGlobalFilter =
    regionFilter !== 'all' ||
    docKindFilter !== 'all' ||
    serviceStatusGlobalFilter !== 'all' ||
    amFilter !== 'all' ||
    hospitalTypeFilter !== 'all' ||
    billingSourceFilter !== 'all';

  const resetAllGlobalFilters = () => {
    setRegionFilter('all');
    setDocKindFilter('all');
    setServiceStatusGlobalFilter('all');
    setAmFilter('all');
    setHospitalTypeFilter('all');
    setBillingSourceFilter('all');
    resetPages();
  };

  // Role-scoped hospitals (for selected fiscalYearFilter ONLY)
  const yearRoleScopedHospitals = useMemo(() => {
    return hospitals.filter(
      (h) =>
        (currentRole.isCentralAdmin || currentRole.allowedRegions.includes(h.region)) &&
        getHospitalFiscalYear(h) === fiscalYearFilter
    );
  }, [hospitals, currentRole, fiscalYearFilter]);

  const amList = useMemo(() => {
    const set = new Set<string>();
    yearRoleScopedHospitals.forEach((h) => set.add(h.amName));
    return Array.from(set);
  }, [yearRoleScopedHospitals]);

  // Strictly single-fiscal-year + Multi-filters
  const filteredHospitals = useMemo(() => {
    return yearRoleScopedHospitals.filter((h) => {
      if (regionFilter !== 'all' && h.region !== regionFilter) return false;
      if (docKindFilter !== 'all') {
        const kind = h.procurementDocKind || 'contract';
        if (kind !== docKindFilter) return false;
      }
      if (serviceStatusGlobalFilter !== 'all') {
        const isActive = isHospitalActiveOnSystem(h);
        if (serviceStatusGlobalFilter === 'non_active' && isActive) return false;
        if (serviceStatusGlobalFilter === 'active' && !isActive) return false;
      }
      if (amFilter !== 'all' && h.amName !== amFilter) return false;
      if (hospitalTypeFilter !== 'all' && h.hospitalType !== hospitalTypeFilter) return false;
      if (billingSourceFilter !== 'all') {
        const hasSourceBill = (h.monthlyBillings || []).some(
          (b) => b.status !== 'ยกเลิก' && b.source === billingSourceFilter
        );
        if (!hasSourceBill) return false;
      }
      return true;
    });
  }, [
    yearRoleScopedHospitals,
    regionFilter,
    docKindFilter,
    serviceStatusGlobalFilter,
    amFilter,
    hospitalTypeFilter,
    billingSourceFilter,
  ]);

  // =========================================================================
  // TAB 1 AGGREGATIONS: SELECTED FISCAL YEAR ONLY + LINKED BILLING USAGE
  // =========================================================================
  const fiscalAnalytics = useMemo(() => {
    const summary = {
      count: 0,
      annualCount: 0,
      monthlyCount: 0,
      contractValue: 0,
      spentBudget: 0,
      remainingBudget: 0,
      billedLinkedAmount: 0,
      billedGoogleSheetAmount: 0,
      billedManualAmount: 0,
      linkedHospitalsCount: 0,
      invoicesCount: 0,
      tripsCount: 0,
    };

    const extractBillingTotals = (h: HospitalContract) => {
      const bills = (h.monthlyBillings || []).filter(
        (b) =>
          b.status !== 'ยกเลิก' &&
          (billingSourceFilter === 'all' || b.source === billingSourceFilter)
      );
      let billedAmt = 0;
      let sheetAmt = 0;
      let manualAmt = 0;
      let trips = 0;
      bills.forEach((b) => {
        const amt = b.amount || 0;
        billedAmt += amt;
        trips += b.tripsCount || 0;
        if (b.source === 'google_sheet') sheetAmt += amt;
        else manualAmt += amt;
      });
      return {
        billsCount: bills.length,
        billedAmt,
        sheetAmt,
        manualAmt,
        trips,
      };
    };

    filteredHospitals.forEach((h) => {
      const isMonthly = h.contractBillingType === 'monthly_billing';
      const billInfo = extractBillingTotals(h);

      summary.count += 1;
      if (billInfo.billsCount > 0) summary.linkedHospitalsCount += 1;

      if (isMonthly) {
        summary.monthlyCount += 1;
        summary.contractValue += h.poAmount > 0 ? h.poAmount : billInfo.billedAmt;
      } else {
        summary.annualCount += 1;
        summary.contractValue += h.totalBudget || 0;
        summary.spentBudget += h.spentBudget || 0;
        summary.remainingBudget += h.remainingBudget || 0;
      }

      summary.billedLinkedAmount += billInfo.billedAmt;
      summary.billedGoogleSheetAmount += billInfo.sheetAmt;
      summary.billedManualAmount += billInfo.manualAmt;
      summary.invoicesCount += billInfo.billsCount;
      summary.tripsCount += billInfo.trips;
    });

    const unbilledBalance = Math.max(0, summary.contractValue - summary.billedLinkedAmount);

    // Donut data strictly for selected fiscalYearFilter
    const donutSeries: DonutDatum[] =
      fiscalDonutMode === 'contract_vs_billed'
        ? [
            {
              label: `ยอดวางบิลเชื่อมแล้ว (ปีงบ ${fiscalYearFilter})`,
              value: summary.billedLinkedAmount,
              displayValue: formatMillion(summary.billedLinkedAmount),
              color: '#0f766e',
            },
            {
              label: `วงเงินคงเหลือ (ปีงบ ${fiscalYearFilter})`,
              value: unbilledBalance,
              displayValue: formatMillion(unbilledBalance),
              color: '#cbd5e1',
            },
          ]
        : [
            {
              label: `Google Sheet Sync (ปีงบ ${fiscalYearFilter})`,
              value: summary.billedGoogleSheetAmount,
              displayValue: formatMillion(summary.billedGoogleSheetAmount),
              color: '#0f766e',
            },
            {
              label: `บันทึกวางบิล Manual (ปีงบ ${fiscalYearFilter})`,
              value: summary.billedManualAmount,
              displayValue: formatMillion(summary.billedManualAmount),
              color: '#f59e0b',
            },
          ];

    const donut = buildDonutArcs(donutSeries);

    // Regional breakdown for Bar Chart (strictly selected fiscalYearFilter)
    const regionBars = REGION_ORDER.filter(
      (r) => currentRole.isCentralAdmin || currentRole.allowedRegions.includes(r.key)
    ).map((r) => {
      const list = filteredHospitals.filter((h) => h.region === r.key);
      let contractTotal = 0;
      let billedTotal = 0;
      let sheetTotal = 0;
      let manualTotal = 0;

      list.forEach((h) => {
        const billInfo = extractBillingTotals(h);
        const cVal =
          h.contractBillingType === 'monthly_billing'
            ? h.poAmount > 0
              ? h.poAmount
              : billInfo.billedAmt
            : h.totalBudget || 0;

        contractTotal += cVal;
        billedTotal += billInfo.billedAmt;
        sheetTotal += billInfo.sheetAmt;
        manualTotal += billInfo.manualAmt;
      });

      return {
        region: r.key,
        short: r.short,
        contractTotal,
        billedTotal,
        sheetTotal,
        manualTotal,
      };
    });

    const maxRegionBarVal = Math.max(
      ...regionBars.map((rb) =>
        fiscalBarMode === 'contract_vs_billed'
          ? Math.max(rb.contractTotal, rb.billedTotal)
          : Math.max(rb.sheetTotal, rb.manualTotal)
      ),
      1
    );

    // Hospital rows for Billing-Linked Table
    const rows = filteredHospitals
      .map((h) => {
        const billInfo = extractBillingTotals(h);
        const fy = getHospitalFiscalYear(h);
        const contractVal =
          h.contractBillingType === 'monthly_billing' ? h.poAmount : h.totalBudget;
        const effectiveSpend =
          h.contractBillingType === 'monthly_billing'
            ? billInfo.billedAmt
            : h.spentBudget;
        const utilPct =
          contractVal > 0 ? Math.round((effectiveSpend / contractVal) * 1000) / 10 : 0;
        const latestBill = (h.monthlyBillings || []).filter((b) => b.status !== 'ยกเลิก').slice(-1)[0];

        return {
          hospital: h,
          fiscalYear: fy,
          contractVal,
          effectiveSpend,
          utilPct,
          latestBill,
          ...billInfo,
        };
      })
      .filter((row) => {
        if (fiscalBillingHealth === 'linked' && row.billsCount === 0) return false;
        if (fiscalBillingHealth === 'high_spend' && row.utilPct < 80) return false;
        if (fiscalSearch.trim()) {
          const q = fiscalSearch.toLowerCase();
          const h = row.hospital;
          if (
            !h.name.toLowerCase().includes(q) &&
            !h.hcode.includes(q) &&
            !h.contractNumber.toLowerCase().includes(q) &&
            !h.province.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      });

    return {
      summary,
      donut,
      regionBars,
      maxRegionBarVal,
      rows,
    };
  }, [
    filteredHospitals,
    fiscalDonutMode,
    fiscalBarMode,
    fiscalYearFilter,
    fiscalBillingHealth,
    fiscalSearch,
    billingSourceFilter,
    currentRole,
  ]);

  // =========================================================================
  // TAB 2 AGGREGATIONS: PO (ใบสั่งจ้าง) & MEMO (บันทึกข้อความ)
  // =========================================================================
  const procurementAnalytics = useMemo(() => {
    let poCount = 0;
    let poTotalAmount = 0;
    let poIssuedCount = 0;
    let poPendingCount = 0;
    let poInstallmentCount = 0;

    let memoCount = 0;
    let memoTotalAmount = 0;
    let memoApprovedCount = 0;
    let memoPendingCount = 0;

    let kindContractCount = 0;
    let kindPoPrimaryCount = 0;
    let kindMemoPrimaryCount = 0;

    const registerRows: ProcurementRegisterRow[] = [];

    filteredHospitals.forEach((h) => {
      const fy = getHospitalFiscalYear(h);
      const kind = h.procurementDocKind || 'contract';
      if (kind === 'po') kindPoPrimaryCount += 1;
      else if (kind === 'memo') kindMemoPrimaryCount += 1;
      else kindContractCount += 1;

      // PO row (only count when hospital actually has PO docNumber)
      const po = h.documents.po;
      if (hasHospitalPo(h)) {
        const poAmt = h.poAmount > 0 ? h.poAmount : po.amount;
        poCount += 1;
        poTotalAmount += poAmt;
        if (po.status === 'ออกใบสั่งซื้อแล้ว') poIssuedCount += 1;
        else if (po.status === 'เบิกจ่ายตามงวด') poInstallmentCount += 1;
        else poPendingCount += 1;

        registerRows.push({
          id: `po-${h.id}`,
          docType: 'po',
          docNumber: po.docNumber,
          date: po.date,
          subject: po.title,
          amount: poAmt,
          status: po.status,
          fiscalYear: fy,
          hospital: h,
        });
      }

      // Memo row (only count when hospital has memo docNumber)
      const memo = h.documents.memo;
      if (memo && hasHospitalMemo(h)) {
        memoCount += 1;
        memoTotalAmount += memo.amount;
        if (memo.status === 'อนุมัติแล้ว') memoApprovedCount += 1;
        else memoPendingCount += 1;

        registerRows.push({
          id: `memo-${h.id}`,
          docType: 'memo',
          docNumber: memo.docNumber,
          date: memo.date,
          subject: memo.subject,
          amount: memo.amount,
          status: memo.status,
          fiscalYear: fy,
          hospital: h,
        });
      }
    });

    const donutSeries: DonutDatum[] =
      procDonutMode === 'kind'
        ? [
            { label: 'สัญญาจ้างหลัก', value: kindContractCount, color: '#0f766e' },
            { label: 'ใบสั่งจ้าง (PO)', value: kindPoPrimaryCount, color: '#0284c7' },
            { label: 'บันทึกข้อความ', value: kindMemoPrimaryCount, color: '#d97706' },
          ]
        : [
            { label: 'ออกใบสั่งซื้อแล้ว', value: poIssuedCount, color: '#10b981' },
            { label: 'เบิกจ่ายตามงวด', value: poInstallmentCount, color: '#0284c7' },
            { label: 'รออนุมัติ / รอลงนาม PO', value: poPendingCount, color: '#f59e0b' },
          ];

    const donut = buildDonutArcs(donutSeries);

    const regionBars = REGION_ORDER.filter(
      (r) => currentRole.isCentralAdmin || currentRole.allowedRegions.includes(r.key)
    ).map((r) => {
      const list = filteredHospitals.filter((h) => h.region === r.key);
      let poSum = 0;
      let memoSum = 0;
      let poItems = 0;
      let memoItems = 0;
      list.forEach((h) => {
        if (hasHospitalPo(h)) {
          poItems += 1;
          poSum += h.poAmount > 0 ? h.poAmount : h.documents.po.amount;
        }
        if (hasHospitalMemo(h) && h.documents.memo) {
          memoItems += 1;
          memoSum += h.documents.memo.amount;
        }
      });
      return {
        region: r.key,
        short: r.short,
        poSum,
        memoSum,
        poItems,
        memoItems,
      };
    });

    const maxRegionAmount = Math.max(
      ...regionBars.map((rb) => Math.max(rb.poSum, rb.memoSum)),
      1
    );

    const filteredRows = registerRows.filter((row) => {
      if (procDocFilter !== 'all' && row.docType !== procDocFilter) return false;
      if (procStatusFilter !== 'all' && row.status !== procStatusFilter) return false;
      if (procSearch.trim()) {
        const q = procSearch.toLowerCase();
        if (
          !row.docNumber.toLowerCase().includes(q) &&
          !row.subject.toLowerCase().includes(q) &&
          !row.hospital.name.toLowerCase().includes(q) &&
          !row.hospital.hcode.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    return {
      poCount,
      poTotalAmount,
      poIssuedCount,
      poInstallmentCount,
      poPendingCount,
      memoCount,
      memoTotalAmount,
      memoApprovedCount,
      memoPendingCount,
      kindContractCount,
      kindPoPrimaryCount,
      kindMemoPrimaryCount,
      donut,
      regionBars,
      maxRegionAmount,
      filteredRows,
    };
  }, [
    filteredHospitals,
    procDonutMode,
    procDocFilter,
    procStatusFilter,
    procSearch,
    currentRole,
  ]);

  // =========================================================================
  // TAB 3 AGGREGATIONS: HOSPITAL SYSTEM STATUS (ACTIVE vs NON-ACTIVE)
  // =========================================================================
  const serviceAnalytics = useMemo(() => {
    let activeTotal = 0;
    let activeHealthy = 0;
    let activeExpiring = 0;
    let activePending = 0;
    let activeByPo = 0;
    let activeByMemo = 0;
    let activeByContract = 0;
    let activeBudgetSum = 0;

    let nonActiveTotal = 0;
    let cancelledBudgetSum = 0;
    const reasonMap = new Map<string, number>();

    filteredHospitals.forEach((h) => {
      const isActive = isHospitalActiveOnSystem(h);
      const cVal = h.contractBillingType === 'monthly_billing' ? h.poAmount : h.totalBudget;

      if (!isActive) {
        nonActiveTotal += 1;
        cancelledBudgetSum += cVal;
        const reason =
          h.contractStatus === 'ยกเลิกบริการ' || h.serviceUsageStatus === 'cancelled'
            ? h.cancelledReason || 'ยกเลิกบริการ'
            : 'ไม่มีใบสั่งจ้าง / บันทึกข้อความ / เลขที่สัญญา';
        reasonMap.set(reason, (reasonMap.get(reason) || 0) + 1);
      } else {
        activeTotal += 1;
        activeBudgetSum += cVal;
        if (hasHospitalPo(h)) activeByPo += 1;
        if (hasHospitalMemo(h)) activeByMemo += 1;
        if (hasHospitalContractNo(h)) activeByContract += 1;

        if (h.contractStatus === 'ใกล้หมดอายุ' || h.daysUntilExpiry <= 60) {
          activeExpiring += 1;
        } else if (h.contractStatus === 'รอตรวจสอบ' || h.contractStatus === 'ร่างสัญญา') {
          activePending += 1;
        } else {
          activeHealthy += 1;
        }
      }
    });

    const totalCount = filteredHospitals.length;
    const retentionRate = totalCount > 0 ? Math.round((activeTotal / totalCount) * 1000) / 10 : 0;
    const nonActiveRate = totalCount > 0 ? Math.round((nonActiveTotal / totalCount) * 1000) / 10 : 0;

    const reasonEntries = Array.from(reasonMap.entries()).sort((a, b) => b[1] - a[1]);

    const donutSeries: DonutDatum[] =
      serviceDonutMode === 'status'
        ? [
            { label: 'Active (ขึ้นระบบปกติ)', value: activeHealthy, color: '#10b981' },
            { label: 'Active (ใกล้หมดอายุ)', value: activeExpiring, color: '#f59e0b' },
            { label: 'Active (รอตรวจ/ร่าง)', value: activePending, color: '#0284c7' },
            { label: 'Non-Active (ยังไม่ขึ้นระบบ)', value: nonActiveTotal, color: '#ef4444' },
          ]
        : [
            { label: 'มีใบสั่งจ้าง (PO)', value: activeByPo, color: '#0284c7' },
            { label: 'มีบันทึกข้อความ', value: activeByMemo, color: '#d97706' },
            { label: 'มีเลขที่สัญญา', value: activeByContract, color: '#0f766e' },
            { label: 'Non-Active (ไม่มีเอกสารเลย)', value: nonActiveTotal, color: '#ef4444' },
          ];

    const donut = buildDonutArcs(donutSeries);

    const regionBars = REGION_ORDER.filter(
      (r) => currentRole.isCentralAdmin || currentRole.allowedRegions.includes(r.key)
    ).map((r) => {
      const list = filteredHospitals.filter((h) => h.region === r.key);
      let active = 0;
      let nonActive = 0;
      list.forEach((h) => {
        if (isHospitalActiveOnSystem(h)) active += 1;
        else nonActive += 1;
      });
      return {
        region: r.key,
        short: r.short,
        active,
        cancelled: nonActive,
        total: list.length,
      };
    });

    const maxRegionActive = Math.max(...regionBars.map((rb) => rb.active), 1);
    const maxRegionCancelled = Math.max(...regionBars.map((rb) => rb.cancelled), 1);

    const tableRows = filteredHospitals
      .filter((h) => {
        const isActive = isHospitalActiveOnSystem(h);
        if (serviceStatusFilter === 'active' && !isActive) return false;
        if (serviceStatusFilter === 'non_active' && isActive) return false;
        if (serviceSearch.trim()) {
          const q = serviceSearch.toLowerCase();
          if (
            !h.name.toLowerCase().includes(q) &&
            !h.hcode.includes(q) &&
            !h.province.toLowerCase().includes(q) &&
            !h.contractNumber.toLowerCase().includes(q) &&
            !(h.documents.po?.docNumber || '').toLowerCase().includes(q) &&
            !(h.documents.memo?.docNumber || '').toLowerCase().includes(q) &&
            !(h.cancelledReason || '').toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const aa = isHospitalActiveOnSystem(a) ? 0 : 1;
        const ba = isHospitalActiveOnSystem(b) ? 0 : 1;
        return aa - ba;
      });

    return {
      totalCount,
      activeTotal,
      activeHealthy,
      activeExpiring,
      activePending,
      activeByPo,
      activeByMemo,
      activeByContract,
      activeBudgetSum,
      cancelledTotal: nonActiveTotal,
      cancelledBudgetSum,
      retentionRate,
      cancelRate: nonActiveRate,
      reasonEntries,
      donut,
      regionBars,
      maxRegionActive,
      maxRegionCancelled,
      tableRows,
    };
  }, [
    filteredHospitals,
    serviceDonutMode,
    serviceStatusFilter,
    serviceSearch,
    currentRole,
  ]);

  // Pagination helpers
  const fiscalTotalPages = Math.max(1, Math.ceil(fiscalAnalytics.rows.length / pageSize));
  const pagedFiscalRows = fiscalAnalytics.rows.slice(
    (fiscalPage - 1) * pageSize,
    fiscalPage * pageSize
  );

  const procTotalPages = Math.max(1, Math.ceil(procurementAnalytics.filteredRows.length / pageSize));
  const pagedProcRows = procurementAnalytics.filteredRows.slice(
    (procPage - 1) * pageSize,
    procPage * pageSize
  );

  const serviceTotalPages = Math.max(1, Math.ceil(serviceAnalytics.tableRows.length / pageSize));
  const pagedServiceRows = serviceAnalytics.tableRows.slice(
    (servicePage - 1) * pageSize,
    servicePage * pageSize
  );

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-12">
      {/* Top Toolbar: 4 Dashboard View Modes + Multi-Dimensional Filters + Sync CTA */}
      <div className="bg-gradient-to-b from-teal-50/35 to-white p-3.5 rounded-lg border border-slate-200 border-t-2 border-t-teal-600 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Dashboard Mode Switcher */}
          <div className="flex items-center p-1 bg-slate-100/90 rounded-lg border border-slate-200 overflow-x-auto gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'all'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <LayoutGrid className={`w-3.5 h-3.5 ${activeTab === 'all' ? 'text-teal-100' : 'text-slate-600'}`} />
              <span>รวมทุกแดชบอร์ด (3 มิติ)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('fiscal')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'fiscal'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <CalendarRange className={`w-3.5 h-3.5 ${activeTab === 'fiscal' ? 'text-teal-100' : 'text-teal-700'}`} />
              <span>ปีงบประมาณ 2570 (วางบิล)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('procurement')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'procurement'
                  ? 'bg-sky-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <FileText className={`w-3.5 h-3.5 ${activeTab === 'procurement' ? 'text-sky-100' : 'text-sky-700'}`} />
              <span>ใบสั่งจ้าง (PO) &amp; บันทึกข้อความ</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('service_status')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'service_status'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Building2 className={`w-3.5 h-3.5 ${activeTab === 'service_status' ? 'text-emerald-100' : 'text-emerald-700'}`} />
              <span>สถานะขึ้นระบบ (Active / Non-Active)</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onOpenGoogleSheetsSync}
              className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>ซิงค์วางบิล Google Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateToView('finance')}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>จัดการการเงิน &amp; วางบิล</span>
            </button>
          </div>
        </div>

        {/* Multi-Dimensional Filter Grid (FY 2570) */}
        <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                ภูมิภาค
              </label>
              <select
                value={regionFilter}
                onChange={(e) => {
                  setRegionFilter(e.target.value);
                  resetPages();
                }}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-teal-600 focus:bg-white transition-colors"
              >
                <option value="all">ทุกภูมิภาค ({yearRoleScopedHospitals.length} รพ.)</option>
                {REGION_ORDER.filter(
                  (r) => currentRole.isCentralAdmin || currentRole.allowedRegions.includes(r.key)
                ).map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.key}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                ประเภทเอกสารจัดจ้าง
              </label>
              <select
                value={docKindFilter}
                onChange={(e) => {
                  setDocKindFilter(e.target.value as 'all' | 'contract' | 'po' | 'memo');
                  resetPages();
                }}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-teal-600 focus:bg-white transition-colors"
              >
                <option value="all">ทั้งหมด (สัญญา · PO · บค.)</option>
                <option value="contract">สัญญาจ้างหลัก</option>
                <option value="po">ใบสั่งจ้าง (PO)</option>
                <option value="memo">บันทึกข้อความ</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                สถานะขึ้นระบบ รพ.
              </label>
              <select
                value={serviceStatusGlobalFilter}
                onChange={(e) => {
                  setServiceStatusGlobalFilter(e.target.value as 'all' | 'active' | 'non_active');
                  resetPages();
                }}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-teal-600 focus:bg-white transition-colors"
              >
                <option value="all">ทั้งหมด (Active &amp; Non-Active)</option>
                <option value="active">Active (ขึ้นระบบ: มี PO/บค./สัญญา)</option>
                <option value="non_active">Non-Active (ยังไม่ขึ้นระบบ)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                ผู้รับผิดชอบ (AM)
              </label>
              <select
                value={amFilter}
                onChange={(e) => {
                  setAmFilter(e.target.value);
                  resetPages();
                }}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-teal-600 focus:bg-white transition-colors"
              >
                <option value="all">AM ทุกคน</option>
                {amList.map((am) => (
                  <option key={am} value={am}>
                    {am}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                แหล่งเชื่อมการวางบิล
              </label>
              <select
                value={billingSourceFilter}
                onChange={(e) => {
                  setBillingSourceFilter(e.target.value as 'all' | 'google_sheet' | 'manual');
                  resetPages();
                }}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-teal-600 focus:bg-white transition-colors"
              >
                <option value="all">ทุกแหล่งวางบิล</option>
                <option value="google_sheet">Google Sheet Sync</option>
                <option value="manual">บันทึก Manual</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 flex-wrap gap-2">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-slate-700 tabular-nums">
                ปีงบ {fiscalYearFilter}: แสดงผลตามตัวกรอง {filteredHospitals.length.toLocaleString()} /{' '}
                {yearRoleScopedHospitals.length.toLocaleString()} แห่ง
              </span>
              <select
                value={hospitalTypeFilter}
                onChange={(e) => {
                  setHospitalTypeFilter(e.target.value);
                  resetPages();
                }}
                className="bg-slate-50 border border-slate-200 text-slate-700 rounded px-2 py-0.5 text-[11px] focus:outline-teal-600"
              >
                <option value="all">ระดับ รพ.: ทุกประเภท</option>
                <option value="รพ.ศูนย์ (A)">รพ.ศูนย์ (A)</option>
                <option value="รพ.ทั่วไป (S/M1)">รพ.ทั่วไป (S/M1)</option>
                <option value="รพ.ชุมชน (M2/F)">รพ.ชุมชน (M2/F)</option>
              </select>
            </div>

            {hasAnyGlobalFilter && (
              <button
                type="button"
                onClick={resetAllGlobalFilters}
                className="text-teal-700 hover:text-teal-900 font-semibold flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>ล้างตัวกรองทั้งหมด</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* DASHBOARD 1: SELECTED FISCAL YEAR CONTRACT VALUE + LINKED BILLING   */}
      {/* =================================================================== */}
      {(activeTab === 'all' || activeTab === 'fiscal') && (
        <div className="space-y-4">
          {activeTab === 'all' && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-gradient-to-r from-teal-50/90 via-teal-50/40 to-white border border-teal-200/70">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
                  <CalendarRange className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-bold text-teal-950">
                  1. แดชบอร์ดมูลค่าสัญญา ปีงบประมาณ {fiscalYearFilter} (เชื่อมยอดใช้ไปจากการวางบิล)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('fiscal')}
                className="text-xs font-semibold text-teal-800 hover:text-teal-950 flex items-center gap-0.5 whitespace-nowrap shrink-0"
              >
                <span>เปิดตารางวางบิลราย รพ.</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Fiscal Year 2570 Summary Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Card 1: Total Contract Value */}
            <div className="bg-gradient-to-b from-teal-50/40 to-white p-4 rounded-lg border border-teal-200 border-t-2 border-t-teal-600">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-bold text-teal-950 text-sm">
                  มูลค่าสัญญา ปีงบ {fiscalYearFilter}
                </span>
                <span className="font-mono tabular-nums text-teal-800 font-medium">
                  1 ต.ค. 69 – 30 ก.ย. 70
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500">มูลค่าสัญญารวมทั้งปีงบ {fiscalYearFilter}</p>
                  <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                    {formatTHB(fiscalAnalytics.summary.contractValue)}
                  </p>
                </div>
                <span className="text-xs text-teal-800 font-semibold tabular-nums">
                  {fiscalAnalytics.summary.count.toLocaleString()} สัญญา
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>
                  รายปี {fiscalAnalytics.summary.annualCount.toLocaleString()} · รายเดือน{' '}
                  {fiscalAnalytics.summary.monthlyCount.toLocaleString()}
                </span>
                <span className="font-mono font-semibold text-slate-700">
                  คงเหลือ {formatTHB(fiscalAnalytics.summary.remainingBudget)}
                </span>
              </div>
            </div>

            {/* Card 2: Linked Billing Spend */}
            <div className="bg-gradient-to-b from-emerald-50/40 to-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-emerald-600">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-bold text-emerald-950 text-sm">
                  ใช้ไปจากการวางบิล (ปีงบ {fiscalYearFilter})
                </span>
                <span className="font-mono tabular-nums font-semibold text-emerald-700">
                  {fiscalAnalytics.summary.contractValue > 0
                    ? `${((fiscalAnalytics.summary.billedLinkedAmount / fiscalAnalytics.summary.contractValue) * 100).toFixed(1)}% ของสัญญา`
                    : '0%'}
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500">ยอดเชื่อมวางบิลสะสม ปีงบ {fiscalYearFilter}</p>
                  <p className="text-2xl font-bold text-teal-700 font-mono tabular-nums">
                    {formatTHB(fiscalAnalytics.summary.billedLinkedAmount)}
                  </p>
                </div>
                <span className="text-xs text-emerald-800 font-semibold tabular-nums">
                  {fiscalAnalytics.summary.linkedHospitalsCount.toLocaleString()} รพ.
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>{fiscalAnalytics.summary.invoicesCount.toLocaleString()} ใบแจ้งหนี้</span>
                <span className="font-mono">{fiscalAnalytics.summary.tripsCount.toLocaleString()} Transaction</span>
              </div>
            </div>

            {/* Card 3: Billing Source Linkage */}
            <div className="bg-gradient-to-b from-amber-50/35 to-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-amber-500 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-bold text-slate-900 text-sm">
                    แหล่งข้อมูลเชื่อมวางบิล ปีงบ {fiscalYearFilter}
                  </span>
                  <span className="tabular-nums font-medium text-amber-800">
                    {fiscalAnalytics.summary.invoicesCount.toLocaleString()} ใบ
                  </span>
                </div>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">จาก Google Sheet Sync</span>
                    <span className="font-bold text-teal-700 font-mono tabular-nums">
                      {formatTHB(fiscalAnalytics.summary.billedGoogleSheetAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">จากบันทึกวางบิล Manual</span>
                    <span className="font-bold text-amber-700 font-mono tabular-nums">
                      {formatTHB(fiscalAnalytics.summary.billedManualAmount)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>อัปเดตอัตโนมัติเมื่อตัดยอดวางบิล</span>
                <button
                  type="button"
                  onClick={onOpenGoogleSheetsSync}
                  className="font-semibold text-teal-700 hover:text-teal-900 underline"
                >
                  ซิงค์เพิ่ม
                </button>
              </div>
            </div>
          </div>

          {/* Charts Row: Donut (5 cols) + Regional Fiscal Column Chart (7 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Donut Chart */}
            <div className="lg:col-span-5 bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-teal-600 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-teal-100/80">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center shrink-0">
                      <PieChartIcon className="w-3.5 h-3.5" />
                    </div>
                    <h2 className="text-sm font-bold text-teal-950">
                      สัดส่วนมูลค่าสัญญา &amp; การวางบิล (ปีงบ {fiscalYearFilter})
                    </h2>
                  </div>

                  <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setFiscalDonutMode('contract_vs_billed');
                        setHoveredFiscalSlice(null);
                      }}
                      className={`px-2 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                        fiscalDonutMode === 'contract_vs_billed'
                          ? 'bg-teal-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      ใช้ไป vs คงเหลือ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFiscalDonutMode('billing_source');
                        setHoveredFiscalSlice(null);
                      }}
                      className={`px-2 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                        fiscalDonutMode === 'billing_source'
                          ? 'bg-teal-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      แหล่งเชื่อมวางบิล
                    </button>
                  </div>
                </div>

                {fiscalAnalytics.donut.total > 0 ? (
                  <div className="flex flex-col sm:flex-row items-center gap-5 py-1">
                    <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 160 160" className="w-40 h-40 -rotate-90">
                        <circle
                          cx="80"
                          cy="80"
                          r="56"
                          fill="transparent"
                          stroke="#f1f5f9"
                          strokeWidth="22"
                        />
                        {fiscalAnalytics.donut.arcs.map((arc, idx) => (
                          <circle
                            key={arc.label}
                            cx="80"
                            cy="80"
                            r="56"
                            fill="transparent"
                            stroke={arc.color}
                            strokeWidth={hoveredFiscalSlice === idx ? 26 : 22}
                            strokeDasharray={arc.strokeDasharray}
                            strokeDashoffset={arc.strokeDashoffset}
                            className="transition-all duration-200 cursor-pointer"
                            style={{
                              opacity:
                                hoveredFiscalSlice === null || hoveredFiscalSlice === idx
                                  ? 1
                                  : 0.35,
                            }}
                            onMouseEnter={() => setHoveredFiscalSlice(idx)}
                            onMouseLeave={() => setHoveredFiscalSlice(null)}
                          />
                        ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                        <span className="text-[10px] font-semibold text-slate-500 truncate max-w-[94px]">
                          {hoveredFiscalSlice !== null
                            ? fiscalAnalytics.donut.arcs[hoveredFiscalSlice]?.label
                            : `ปีงบ ${fiscalYearFilter}`}
                        </span>
                        <span className="text-lg font-bold text-slate-900 font-mono tabular-nums leading-tight">
                          {hoveredFiscalSlice !== null
                            ? fiscalAnalytics.donut.arcs[hoveredFiscalSlice]?.displayValue
                            : formatMillion(fiscalAnalytics.donut.total)}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                          {hoveredFiscalSlice !== null
                            ? `${fiscalAnalytics.donut.arcs[hoveredFiscalSlice]?.percent.toFixed(1)}%`
                            : 'บาท'}
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 w-full divide-y divide-slate-100 text-xs">
                      {fiscalAnalytics.donut.arcs.map((arc, idx) => (
                        <div
                          key={arc.label}
                          onMouseEnter={() => setHoveredFiscalSlice(idx)}
                          onMouseLeave={() => setHoveredFiscalSlice(null)}
                          className={`py-2.5 px-1.5 flex items-center justify-between gap-2 rounded transition-colors cursor-pointer ${
                            hoveredFiscalSlice === idx ? 'bg-slate-50' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: arc.color }}
                            />
                            <span className="font-medium text-slate-700 truncate">
                              {arc.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                            <span className="font-bold text-slate-900">{arc.displayValue}</span>
                            <span className="text-[11px] text-slate-500 w-11 text-right">
                              {arc.percent.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                    ไม่มีข้อมูลสำหรับตัวกรองนี้
                  </div>
                )}
              </div>

              <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>เชื่อมโยงยอดวางบิลเฉพาะปีงบ {fiscalYearFilter}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-700">
                  {fiscalAnalytics.summary.invoicesCount.toLocaleString()} ใบแจ้งหนี้
                </span>
              </div>
            </div>

            {/* Regional Bar Chart */}
            <div className="lg:col-span-7 bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-teal-600 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-teal-100/80">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center shrink-0">
                      <BarChart3 className="w-3.5 h-3.5" />
                    </div>
                    <h2 className="text-sm font-bold text-teal-950">
                      แผนภูมิเปรียบเทียบรายภูมิภาค ปีงบ {fiscalYearFilter} (ล้านบาท)
                    </h2>
                  </div>

                  <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFiscalBarMode('contract_vs_billed')}
                      className={`px-2.5 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                        fiscalBarMode === 'contract_vs_billed'
                          ? 'bg-teal-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      มูลค่าสัญญา vs ยอดวางบิล
                    </button>
                    <button
                      type="button"
                      onClick={() => setFiscalBarMode('billing_source')}
                      className={`px-2.5 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                        fiscalBarMode === 'billing_source'
                          ? 'bg-teal-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Google Sheet vs Manual
                    </button>
                  </div>
                </div>

                <div className="pt-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-600 mb-3 flex-wrap gap-2">
                    {fiscalBarMode === 'contract_vs_billed' ? (
                      <div className="flex items-center gap-4">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
                          มูลค่าสัญญา ปีงบ {fiscalYearFilter}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-teal-700" />
                          ยอดใช้ไปจากการวางบิล ปีงบ {fiscalYearFilter}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-4">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-teal-700" />
                          Google Sheet Sync (ปีงบ {fiscalYearFilter})
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                          บันทึก Manual (ปีงบ {fiscalYearFilter})
                        </span>
                      </div>
                    )}

                    {regionFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRegionFilter('all');
                          setFiscalPage(1);
                        }}
                        className="text-teal-700 hover:text-teal-900 font-semibold underline"
                      >
                        ล้างตัวกรองภูมิภาค ({regionFilter})
                      </button>
                    )}
                  </div>

                  <div className="relative h-44 flex items-end justify-between gap-2 sm:gap-4 px-2 pt-6 pb-1 border-b border-slate-200 bg-slate-50/40 rounded-t-lg">
                    <div className="pointer-events-none absolute inset-x-0 top-6 bottom-1 flex flex-col justify-between">
                      <div className="border-t border-dashed border-slate-200/80 w-full" />
                      <div className="border-t border-dashed border-slate-200/80 w-full" />
                      <div className="border-t border-dashed border-slate-200/80 w-full" />
                    </div>

                    {fiscalAnalytics.regionBars.map((rb) => {
                      const isActive = regionFilter === rb.region;
                      const leftVal =
                        fiscalBarMode === 'contract_vs_billed' ? rb.contractTotal : rb.sheetTotal;
                      const rightVal =
                        fiscalBarMode === 'contract_vs_billed' ? rb.billedTotal : rb.manualTotal;
                      const leftPct = Math.max(
                        leftVal > 0 ? 6 : 0,
                        Math.round((leftVal / fiscalAnalytics.maxRegionBarVal) * 100)
                      );
                      const rightPct = Math.max(
                        rightVal > 0 ? 5 : 0,
                        Math.round((rightVal / fiscalAnalytics.maxRegionBarVal) * 100)
                      );

                      return (
                        <button
                          key={rb.region}
                          type="button"
                          onClick={() => {
                            setRegionFilter(isActive ? 'all' : rb.region);
                            setFiscalPage(1);
                          }}
                          onMouseEnter={() => setHoveredFiscalRegion(rb.region)}
                          onMouseLeave={() => setHoveredFiscalRegion(null)}
                          className={`relative z-10 flex-1 h-full flex flex-col items-center justify-end group rounded-t-md transition-colors px-1 ${
                            isActive ? 'bg-teal-50/80' : ''
                          }`}
                        >
                          <div className="text-[10px] font-bold text-slate-700 font-mono tabular-nums mb-1 whitespace-nowrap">
                            {formatMillion(
                              fiscalBarMode === 'contract_vs_billed' ? leftVal : leftVal + rightVal
                            )}
                          </div>
                          <div className="w-full max-w-[46px] h-28 flex items-end justify-center gap-1">
                            <div
                              className={`w-1/2 rounded-t transition-all duration-300 ${
                                fiscalBarMode === 'contract_vs_billed'
                                  ? 'bg-slate-300 group-hover:bg-slate-400'
                                  : 'bg-teal-700 group-hover:bg-teal-600'
                              }`}
                              style={{ height: `${leftPct}%` }}
                            />
                            <div
                              className={`w-1/2 rounded-t transition-all duration-300 ${
                                fiscalBarMode === 'contract_vs_billed'
                                  ? 'bg-teal-700 group-hover:bg-teal-600'
                                  : 'bg-amber-500 group-hover:bg-amber-400'
                              }`}
                              style={{ height: `${rightPct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:gap-4 px-2 pt-2 text-[11px]">
                    {fiscalAnalytics.regionBars.map((rb) => (
                      <button
                        key={rb.region}
                        type="button"
                        onClick={() => {
                          setRegionFilter(regionFilter === rb.region ? 'all' : rb.region);
                          setFiscalPage(1);
                        }}
                        className={`flex-1 text-center truncate transition-colors ${
                          regionFilter === rb.region
                            ? 'font-bold text-teal-800'
                            : 'font-medium text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {rb.short}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {hoveredFiscalRegion
                    ? (() => {
                        const row = fiscalAnalytics.regionBars.find(
                          (x) => x.region === hoveredFiscalRegion
                        );
                        return row
                          ? `${row.region} (ปีงบ ${fiscalYearFilter}): สัญญา = ${formatMillion(row.contractTotal)} · วางบิลแล้ว = ${formatMillion(row.billedTotal)}`
                          : 'คลิกแท่งกราฟเพื่อกรองภูมิภาค';
                      })()
                    : `คลิกที่แท่งกราฟเพื่อกรองข้อมูลรายภูมิภาค (ปีงบ ${fiscalYearFilter})`}
                </span>
              </div>
            </div>
          </div>

          {/* Billing-Linked Detail Table (shown when focusing Fiscal tab) */}
          {activeTab === 'fiscal' && (
          <div className="bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-teal-600 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-teal-100/80">
              <div>
                <h3 className="text-sm font-bold text-teal-950">
                  รายละเอียดมูลค่าสัญญา &amp; การเชื่อมยอดวางบิลรายโรงพยาบาล
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  แสดงยอดจากใบวางบิลที่เชื่อมจาก Google Sheet และบันทึกวางบิลเปรียบเทียบกับวงเงินสัญญา
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fiscalSearch}
                    onChange={(e) => {
                      setFiscalSearch(e.target.value);
                      setFiscalPage(1);
                    }}
                    placeholder="ค้นหา รพ., H-Code, เลขสัญญา..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md w-56 focus:outline-teal-600 focus:bg-white"
                  />
                </div>

                <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setFiscalBillingHealth('all');
                      setFiscalPage(1);
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      fiscalBillingHealth === 'all'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    ทั้งหมด
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFiscalBillingHealth('linked');
                      setFiscalPage(1);
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      fiscalBillingHealth === 'linked'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    มีบิลเชื่อมแล้ว
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFiscalBillingHealth('high_spend');
                      setFiscalPage(1);
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      fiscalBillingHealth === 'high_spend'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    ใช้ไป &ge;80%
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-teal-50/55 text-[11px] text-teal-950 border-b border-teal-100">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">โรงพยาบาล / เลขสัญญา</th>
                    <th className="py-2.5 px-3 font-semibold text-center">ปีงบ</th>
                    <th className="py-2.5 px-3 font-semibold text-right">มูลค่าสัญญา</th>
                    <th className="py-2.5 px-3 font-semibold">เชื่อมการวางบิลล่าสุด</th>
                    <th className="py-2.5 px-3 font-semibold text-right">ยอดวางบิลเชื่อมแล้ว</th>
                    <th className="py-2.5 px-3 font-semibold text-right">คงเหลือ</th>
                    <th className="py-2.5 px-3 font-semibold text-right">เบิกจ่าย %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedFiscalRows.length > 0 ? (
                    pagedFiscalRows.map((row) => (
                      <tr
                        key={row.hospital.id}
                        onClick={() => onSelectHospital(row.hospital)}
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{formatTableHospitalName(row.hospital.name)}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {row.hospital.hcode} · {row.hospital.contractNumber} · {row.hospital.province}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-700 tabular-nums">
                          {row.fiscalYear}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {row.hospital.contractBillingType === 'monthly_billing'
                            ? 'รายเดือน'
                            : formatTHB(row.contractVal)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-slate-800 font-medium tabular-nums">
                            {row.billsCount} ใบ ({row.trips.toLocaleString()} Transaction)
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {row.latestBill
                              ? `${row.latestBill.invoiceNumber} · ${row.latestBill.month}`
                              : 'ยังไม่มีรายการวางบิล'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-teal-700 tabular-nums">
                          {formatTHB(row.billedAmt)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums ${
                            row.hospital.remainingBudget < 0 ? 'text-rose-600' : 'text-slate-800'
                          }`}
                        >
                          {row.hospital.contractBillingType === 'monthly_billing'
                            ? '-'
                            : formatTHB(row.hospital.remainingBudget)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                          <span
                            className={
                              row.utilPct >= 100
                                ? 'text-rose-600'
                                : row.utilPct >= 80
                                ? 'text-amber-600'
                                : 'text-emerald-700'
                            }
                          >
                            {row.hospital.contractBillingType === 'monthly_billing'
                              ? 'Invoice'
                              : `${row.utilPct}%`}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        ไม่พบข้อมูลสัญญาตามเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                แสดง {fiscalAnalytics.rows.length === 0 ? 0 : (fiscalPage - 1) * pageSize + 1} –{' '}
                {Math.min(fiscalPage * pageSize, fiscalAnalytics.rows.length)} จาก{' '}
                {fiscalAnalytics.rows.length.toLocaleString()} รายการ
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFiscalPage((p) => Math.max(1, p - 1))}
                  disabled={fiscalPage === 1}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  ก่อนหน้า
                </button>
                <span className="px-2 font-mono tabular-nums">
                  {fiscalPage} / {fiscalTotalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setFiscalPage((p) => Math.min(fiscalTotalPages, p + 1))}
                  disabled={fiscalPage === fiscalTotalPages}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1"
                >
                  ถัดไป
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* DASHBOARD 2: PO (ใบสั่งจ้าง) & MEMO (บันทึกข้อความ)                */}
      {/* =================================================================== */}
      {(activeTab === 'all' || activeTab === 'procurement') && (
        <div className="space-y-4">
          {activeTab === 'all' && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-gradient-to-r from-sky-50/90 via-sky-50/40 to-white border border-sky-200/70">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-sky-700 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-bold text-sky-950">
                  2. แดชบอร์ดใบสั่งจ้าง (PO) &amp; บันทึกข้อความ (ปีงบ {fiscalYearFilter})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('procurement')}
                className="text-xs font-semibold text-sky-800 hover:text-sky-950 flex items-center gap-0.5 whitespace-nowrap shrink-0"
              >
                <span>เปิดทะเบียน PO &amp; บันทึกข้อความ</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-gradient-to-b from-sky-50/40 to-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-sky-600">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-sky-950">ใบสั่งจ้าง (PO) ทั้งหมด</span>
                <div className="w-6 h-6 rounded-md bg-sky-50 text-sky-700 flex items-center justify-center">
                  <Receipt className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {procurementAnalytics.poCount.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">ฉบับ</span>
              </div>
              <p className="text-xs text-sky-700 font-mono font-semibold mt-1 tabular-nums">
                มูลค่า {formatTHB(procurementAnalytics.poTotalAmount)}
              </p>
            </div>

            <div className="bg-gradient-to-b from-emerald-50/40 to-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-emerald-600">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-emerald-950">PO ออกแล้ว &amp; เบิกตามงวด</span>
                <div className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <ClipboardCheck className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                {(
                  procurementAnalytics.poIssuedCount +
                  procurementAnalytics.poInstallmentCount
                ).toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">ฉบับ</span>
              </div>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                ออก PO {procurementAnalytics.poIssuedCount} · เบิกตามงวด{' '}
                {procurementAnalytics.poInstallmentCount}
              </p>
            </div>

            <div className="bg-gradient-to-b from-amber-50/40 to-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-amber-500">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-amber-950">บันทึกข้อความ (Memo)</span>
                <div className="w-6 h-6 rounded-md bg-amber-50 text-amber-700 flex items-center justify-center">
                  <FileText className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {procurementAnalytics.memoCount.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">ฉบับ</span>
              </div>
              <p className="text-xs text-amber-700 font-mono font-semibold mt-1 tabular-nums">
                กรอบงบ {formatTHB(procurementAnalytics.memoTotalAmount)}
              </p>
            </div>

            <div className="bg-gradient-to-b from-teal-50/35 to-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-teal-600">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-800">รออนุมัติ / รอลงนาม (PO+Memo)</span>
                <div className="w-6 h-6 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-amber-600 font-mono tabular-nums">
                {(
                  procurementAnalytics.poPendingCount +
                  procurementAnalytics.memoPendingCount
                ).toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">รายการ</span>
              </div>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                PO รอดำเนินการ {procurementAnalytics.poPendingCount} · บันทึกข้อความ{' '}
                {procurementAnalytics.memoPendingCount}
              </p>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Donut Chart */}
            <div className="lg:col-span-5 bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-sky-600 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-sky-100/80">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-700 border border-sky-100 flex items-center justify-center shrink-0">
                      <PieChartIcon className="w-3.5 h-3.5" />
                    </div>
                    <h2 className="text-sm font-bold text-sky-950">
                      สัดส่วนใบสั่งจ้าง &amp; บันทึกข้อความ
                    </h2>
                  </div>

                  <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setProcDonutMode('kind');
                        setHoveredProcSlice(null);
                      }}
                      className={`px-2 py-1 rounded font-semibold whitespace-nowrap ${
                        procDonutMode === 'kind'
                          ? 'bg-sky-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      รูปแบบนิติกรรม
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProcDonutMode('po_status');
                        setHoveredProcSlice(null);
                      }}
                      className={`px-2 py-1 rounded font-semibold whitespace-nowrap ${
                        procDonutMode === 'po_status'
                          ? 'bg-sky-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      สถานะใบสั่งจ้าง
                    </button>
                  </div>
                </div>

                {procurementAnalytics.donut.total > 0 ? (
                  <div className="flex flex-col sm:flex-row items-center gap-5 py-1">
                    <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 160 160" className="w-40 h-40 -rotate-90">
                        <circle
                          cx="80"
                          cy="80"
                          r="56"
                          fill="transparent"
                          stroke="#f1f5f9"
                          strokeWidth="22"
                        />
                        {procurementAnalytics.donut.arcs.map((arc, idx) => (
                          <circle
                            key={arc.label}
                            cx="80"
                            cy="80"
                            r="56"
                            fill="transparent"
                            stroke={arc.color}
                            strokeWidth={hoveredProcSlice === idx ? 26 : 22}
                            strokeDasharray={arc.strokeDasharray}
                            strokeDashoffset={arc.strokeDashoffset}
                            className="transition-all duration-200 cursor-pointer"
                            style={{
                              opacity:
                                hoveredProcSlice === null || hoveredProcSlice === idx ? 1 : 0.35,
                            }}
                            onMouseEnter={() => setHoveredProcSlice(idx)}
                            onMouseLeave={() => setHoveredProcSlice(null)}
                          />
                        ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                        <span className="text-[10px] font-semibold text-slate-500 truncate max-w-[92px]">
                          {hoveredProcSlice !== null
                            ? procurementAnalytics.donut.arcs[hoveredProcSlice]?.label
                            : 'ทั้งหมด'}
                        </span>
                        <span className="text-xl font-bold text-slate-900 font-mono tabular-nums leading-tight">
                          {hoveredProcSlice !== null
                            ? procurementAnalytics.donut.arcs[hoveredProcSlice]?.value.toLocaleString()
                            : procurementAnalytics.donut.total.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                          {hoveredProcSlice !== null
                            ? `${procurementAnalytics.donut.arcs[hoveredProcSlice]?.percent.toFixed(1)}%`
                            : 'รายการ'}
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 w-full divide-y divide-slate-100 text-xs">
                      {procurementAnalytics.donut.arcs.map((arc, idx) => (
                        <div
                          key={arc.label}
                          onMouseEnter={() => setHoveredProcSlice(idx)}
                          onMouseLeave={() => setHoveredProcSlice(null)}
                          className={`py-2.5 px-1.5 flex items-center justify-between gap-2 rounded transition-colors cursor-pointer ${
                            hoveredProcSlice === idx ? 'bg-slate-50' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: arc.color }}
                            />
                            <span className="font-medium text-slate-700 truncate">{arc.label}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                            <span className="font-bold text-slate-900">
                              {arc.value.toLocaleString()}
                            </span>
                            <span className="text-[11px] text-slate-500 w-11 text-right">
                              {arc.percent.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                    ไม่มีข้อมูลเอกสาร
                  </div>
                )}
              </div>

              <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>รวม PO + บันทึกข้อความ {procurementAnalytics.filteredRows.length.toLocaleString()} ฉบับ</span>
                <span>คลิกตารางด้านล่างเพื่อดูรายละเอียด</span>
              </div>
            </div>

            {/* Regional Bar Chart: PO vs Memo */}
            <div className="lg:col-span-7 bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-sky-600 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-sky-100/80">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-700 border border-sky-100 flex items-center justify-center shrink-0">
                      <BarChart3 className="w-3.5 h-3.5" />
                    </div>
                    <h2 className="text-sm font-bold text-sky-950">
                      มูลค่าใบสั่งจ้าง (PO) เทียบกับ บันทึกข้อความ รายภูมิภาค (ล้านบาท)
                    </h2>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-600 flex-wrap gap-2">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-sky-600" />
                      มูลค่าใบสั่งจ้าง (PO)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                      มูลค่าบันทึกข้อความ (Memo)
                    </span>
                  </div>
                  {regionFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setRegionFilter('all');
                        setProcPage(1);
                      }}
                      className="text-teal-700 hover:text-teal-900 font-semibold underline"
                    >
                      ล้างตัวกรองภูมิภาค ({regionFilter})
                    </button>
                  )}
                </div>

                <div className="relative h-44 flex items-end justify-between gap-2 sm:gap-4 px-2 pt-6 pb-1 border-b border-slate-200 bg-slate-50/40 rounded-t-lg">
                  <div className="pointer-events-none absolute inset-x-0 top-6 bottom-1 flex flex-col justify-between">
                    <div className="border-t border-dashed border-slate-200/80 w-full" />
                    <div className="border-t border-dashed border-slate-200/80 w-full" />
                    <div className="border-t border-dashed border-slate-200/80 w-full" />
                  </div>

                  {procurementAnalytics.regionBars.map((rb) => {
                    const poPct = Math.max(
                      rb.poSum > 0 ? 6 : 0,
                      Math.round((rb.poSum / procurementAnalytics.maxRegionAmount) * 100)
                    );
                    const memoPct = Math.max(
                      rb.memoSum > 0 ? 5 : 0,
                      Math.round((rb.memoSum / procurementAnalytics.maxRegionAmount) * 100)
                    );
                    const isActive = regionFilter === rb.region;
                    return (
                      <button
                        key={rb.region}
                        type="button"
                        onClick={() => {
                          setRegionFilter(isActive ? 'all' : rb.region);
                          setProcPage(1);
                        }}
                        onMouseEnter={() => setHoveredProcRegion(rb.region)}
                        onMouseLeave={() => setHoveredProcRegion(null)}
                        className={`relative z-10 flex-1 h-full flex flex-col items-center justify-end group rounded-t-md transition-colors px-1 ${
                          isActive ? 'bg-sky-50/80' : ''
                        }`}
                      >
                        <div className="text-[10px] font-bold text-slate-700 font-mono tabular-nums mb-1 whitespace-nowrap">
                          {formatMillion(rb.poSum)}
                        </div>
                        <div className="w-full max-w-[46px] h-28 flex items-end justify-center gap-1">
                          <div
                            className="w-1/2 bg-sky-600 group-hover:bg-sky-500 rounded-t transition-all duration-300"
                            style={{ height: `${poPct}%` }}
                          />
                          <div
                            className="w-1/2 bg-amber-500 group-hover:bg-amber-400 rounded-t transition-all duration-300"
                            style={{ height: `${memoPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 sm:gap-4 px-2 text-[11px]">
                  {procurementAnalytics.regionBars.map((rb) => (
                    <button
                      key={rb.region}
                      type="button"
                      onClick={() => {
                        setRegionFilter(regionFilter === rb.region ? 'all' : rb.region);
                        setProcPage(1);
                      }}
                      className={`flex-1 text-center truncate transition-colors ${
                        regionFilter === rb.region
                          ? 'font-bold text-sky-800'
                          : 'font-medium text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {rb.short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {hoveredProcRegion
                    ? (() => {
                        const r = procurementAnalytics.regionBars.find(
                          (x) => x.region === hoveredProcRegion
                        );
                        return r
                          ? `${r.region}: PO ${r.poItems} ฉบับ (${formatMillion(r.poSum)}) · บันทึกข้อความ ${r.memoItems} ฉบับ (${formatMillion(r.memoSum)})`
                          : 'คลิกแท่งกราฟเพื่อกรองตามภูมิภาค';
                      })()
                    : 'คลิกที่แท่งกราฟเพื่อกรองตามภูมิภาค'}
                </span>
              </div>
            </div>
          </div>

          {/* PO & Memo Register Table (shown when focusing Procurement tab) */}
          {activeTab === 'procurement' && (
          <div className="bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-sky-600 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-sky-100/80">
              <h3 className="text-sm font-bold text-sky-950">
                ทะเบียนใบสั่งจ้าง (PO) และบันทึกข้อความ
              </h3>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={procSearch}
                    onChange={(e) => {
                      setProcSearch(e.target.value);
                      setProcPage(1);
                    }}
                    placeholder="ค้นหาเลข PO, บค., ชื่อ รพ., เรื่อง..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md w-56 focus:outline-teal-600 focus:bg-white"
                  />
                </div>

                <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setProcDocFilter('all');
                      setProcPage(1);
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      procDocFilter === 'all' ? 'bg-sky-700 text-white shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    ทั้งหมด
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProcDocFilter('po');
                      setProcPage(1);
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      procDocFilter === 'po' ? 'bg-sky-700 text-white shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    ใบสั่งจ้าง (PO)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProcDocFilter('memo');
                      setProcPage(1);
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      procDocFilter === 'memo' ? 'bg-amber-600 text-white shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    บันทึกข้อความ
                  </button>
                </div>

                <select
                  value={procStatusFilter}
                  onChange={(e) => {
                    setProcStatusFilter(e.target.value);
                    setProcPage(1);
                  }}
                  className="bg-slate-50 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 text-xs focus:outline-teal-600"
                >
                  <option value="all">ทุกสถานะ</option>
                  <option value="ออกใบสั่งซื้อแล้ว">ออกใบสั่งซื้อแล้ว</option>
                  <option value="เบิกจ่ายตามงวด">เบิกจ่ายตามงวด</option>
                  <option value="รออนุมัติงบ">รออนุมัติงบ</option>
                  <option value="อนุมัติแล้ว">อนุมัติแล้ว (บันทึกข้อความ)</option>
                  <option value="รอลงนาม">รอลงนาม</option>
                  <option value="อยู่ระหว่างเสนอ">อยู่ระหว่างเสนอ</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-sky-50/55 text-[11px] text-sky-950 border-b border-sky-100">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">ประเภทเอกสาร</th>
                    <th className="py-2.5 px-3 font-semibold">เลขที่เอกสาร / วันที่</th>
                    <th className="py-2.5 px-3 font-semibold">โรงพยาบาล / ภูมิภาค</th>
                    <th className="py-2.5 px-3 font-semibold">เรื่อง / รายละเอียด</th>
                    <th className="py-2.5 px-3 font-semibold text-center">ปีงบ</th>
                    <th className="py-2.5 px-3 font-semibold text-right">มูลค่า (บาท)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedProcRows.length > 0 ? (
                    pagedProcRows.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => onSelectHospital(row.hospital)}
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                          <span
                            className={
                              row.docType === 'po' ? 'text-sky-700' : 'text-amber-700'
                            }
                          >
                            {row.docType === 'po' ? 'ใบสั่งจ้าง (PO)' : 'บันทึกข้อความ'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-semibold text-slate-900">
                            {row.docNumber}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {row.date}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{formatTableHospitalName(row.hospital.name)}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.hospital.province} · {row.hospital.region}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <p className="text-slate-700 truncate" title={row.subject}>
                            {row.subject}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-700 tabular-nums">
                          {row.fiscalYear}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatTHB(row.amount)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <span
                            className={`text-[11px] font-semibold ${
                              row.status === 'อนุมัติแล้ว' || row.status === 'ออกใบสั่งซื้อแล้ว'
                                ? 'text-emerald-700'
                                : row.status === 'เบิกจ่ายตามงวด'
                                ? 'text-sky-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        ไม่พบเอกสารใบสั่งจ้างหรือบันทึกข้อความตามเงื่อนไข
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                แสดง {procurementAnalytics.filteredRows.length === 0 ? 0 : (procPage - 1) * pageSize + 1} –{' '}
                {Math.min(procPage * pageSize, procurementAnalytics.filteredRows.length)} จาก{' '}
                {procurementAnalytics.filteredRows.length.toLocaleString()} รายการ
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setProcPage((p) => Math.max(1, p - 1))}
                  disabled={procPage === 1}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  ก่อนหน้า
                </button>
                <span className="px-2 font-mono tabular-nums">
                  {procPage} / {procTotalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setProcPage((p) => Math.min(procTotalPages, p + 1))}
                  disabled={procPage === procTotalPages}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1"
                >
                  ถัดไป
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* DASHBOARD 3: HOSPITAL SERVICE STATUS (ACTIVE vs CANCELLED)          */}
      {/* =================================================================== */}
      {(activeTab === 'all' || activeTab === 'service_status') && (
        <div className="space-y-4">
          {activeTab === 'all' && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-gradient-to-r from-emerald-50/90 via-emerald-50/40 to-white border border-emerald-200/70">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-bold text-emerald-950">
                  3. แดชบอร์ดสถานะขึ้นระบบ รพ. Active vs Non-Active (ปีงบ {fiscalYearFilter})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('service_status')}
                className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 flex items-center gap-0.5 whitespace-nowrap shrink-0"
              >
                <span>เปิดรายชื่อ Active &amp; Non-Active</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-gradient-to-b from-teal-50/35 to-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-teal-600">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-800">รพ. ในระบบทั้งหมด</span>
                <div className="w-6 h-6 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center">
                  <Building2 className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {serviceAnalytics.totalCount.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">แห่ง</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                ครอบคลุมตามสิทธิ์และตัวกรองปัจจุบัน
              </p>
            </div>

            <div className="bg-gradient-to-b from-emerald-50/45 to-white p-4 rounded-lg border border-emerald-200 border-t-2 border-t-emerald-600">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-emerald-900">Active (ขึ้นระบบแล้ว)</span>
                <div className="w-6 h-6 rounded-md bg-emerald-100/70 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                {serviceAnalytics.activeTotal.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">แห่ง</span>
              </div>
              <p className="text-xs text-emerald-700 font-mono font-semibold mt-1 tabular-nums">
                {serviceAnalytics.retentionRate}% · PO {serviceAnalytics.activeByPo} / บค. {serviceAnalytics.activeByMemo} / สัญญา {serviceAnalytics.activeByContract}
              </p>
            </div>

            <div className="bg-gradient-to-b from-amber-50/45 to-white p-4 rounded-lg border border-amber-200 border-t-2 border-t-amber-500">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-amber-900">Active (ใกล้หมดอายุ &le;60 วัน)</span>
                <div className="w-6 h-6 rounded-md bg-amber-100/70 text-amber-700 flex items-center justify-center">
                  <CalendarRange className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-amber-700 font-mono tabular-nums">
                {serviceAnalytics.activeExpiring.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">แห่ง</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                ขึ้นระบบแล้วแต่อยู่ระหว่างเตรียมต่อสัญญา
              </p>
            </div>

            <div className="bg-gradient-to-b from-rose-50/45 to-white p-4 rounded-lg border border-rose-200 border-t-2 border-t-rose-500">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-rose-900">Non-Active (ยังไม่ขึ้นระบบ)</span>
                <div className="w-6 h-6 rounded-md bg-rose-100/70 text-rose-700 flex items-center justify-center">
                  <XCircle className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-rose-600 font-mono tabular-nums">
                {serviceAnalytics.cancelledTotal.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500 font-sans">แห่ง</span>
              </div>
              <p className="text-xs text-rose-600 font-mono font-semibold mt-1 tabular-nums">
                คิดเป็น {serviceAnalytics.cancelRate}% · ยังไม่มี PO / บันทึก / เลขที่สัญญา
              </p>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Donut Chart */}
            <div className="lg:col-span-5 bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-emerald-600 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-emerald-100/80">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
                      <PieChartIcon className="w-3.5 h-3.5" />
                    </div>
                    <h2 className="text-sm font-bold text-emerald-950">
                      สัดส่วน Active (ขึ้นระบบ) vs Non-Active
                    </h2>
                  </div>

                  <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setServiceDonutMode('status');
                        setHoveredServiceSlice(null);
                      }}
                      className={`px-2 py-1 rounded font-semibold whitespace-nowrap ${
                        serviceDonutMode === 'status'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      สถานะขึ้นระบบ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setServiceDonutMode('reason');
                        setHoveredServiceSlice(null);
                      }}
                      className={`px-2 py-1 rounded font-semibold whitespace-nowrap ${
                        serviceDonutMode === 'reason'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      เอกสารอ้างอิง
                    </button>
                  </div>
                </div>

                {serviceAnalytics.donut.total > 0 ? (
                  <div className="flex flex-col sm:flex-row items-center gap-5 py-1">
                    <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 160 160" className="w-40 h-40 -rotate-90">
                        <circle
                          cx="80"
                          cy="80"
                          r="56"
                          fill="transparent"
                          stroke="#f1f5f9"
                          strokeWidth="22"
                        />
                        {serviceAnalytics.donut.arcs.map((arc, idx) => (
                          <circle
                            key={arc.label}
                            cx="80"
                            cy="80"
                            r="56"
                            fill="transparent"
                            stroke={arc.color}
                            strokeWidth={hoveredServiceSlice === idx ? 26 : 22}
                            strokeDasharray={arc.strokeDasharray}
                            strokeDashoffset={arc.strokeDashoffset}
                            className="transition-all duration-200 cursor-pointer"
                            style={{
                              opacity:
                                hoveredServiceSlice === null || hoveredServiceSlice === idx
                                  ? 1
                                  : 0.35,
                            }}
                            onMouseEnter={() => setHoveredServiceSlice(idx)}
                            onMouseLeave={() => setHoveredServiceSlice(null)}
                          />
                        ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                        <span className="text-[10px] font-semibold text-slate-500 truncate max-w-[92px]">
                          {hoveredServiceSlice !== null
                            ? serviceAnalytics.donut.arcs[hoveredServiceSlice]?.label
                            : serviceDonutMode === 'status'
                            ? 'รพ. ทั้งหมด'
                            : 'เอกสารยืนยัน'}
                        </span>
                        <span className="text-xl font-bold text-slate-900 font-mono tabular-nums leading-tight">
                          {hoveredServiceSlice !== null
                            ? serviceAnalytics.donut.arcs[hoveredServiceSlice]?.value.toLocaleString()
                            : serviceAnalytics.donut.total.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                          {hoveredServiceSlice !== null
                            ? `${serviceAnalytics.donut.arcs[hoveredServiceSlice]?.percent.toFixed(1)}%`
                            : 'แห่ง'}
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 w-full divide-y divide-slate-100 text-xs">
                      {serviceAnalytics.donut.arcs.map((arc, idx) => (
                        <div
                          key={arc.label}
                          onMouseEnter={() => setHoveredServiceSlice(idx)}
                          onMouseLeave={() => setHoveredServiceSlice(null)}
                          className={`py-2 px-1.5 flex items-center justify-between gap-2 rounded transition-colors cursor-pointer ${
                            hoveredServiceSlice === idx ? 'bg-slate-50' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: arc.color }}
                            />
                            <span className="font-medium text-slate-700 truncate">{arc.label}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                            <span className="font-bold text-slate-900">
                              {arc.value.toLocaleString()}
                            </span>
                            <span className="text-[11px] text-slate-500 w-11 text-right">
                              {arc.percent.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                    ไม่มีรายการยกเลิกบริการตามตัวกรองนี้
                  </div>
                )}
              </div>

              <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>อัตราความต่อเนื่องการให้บริการ</span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  {serviceAnalytics.retentionRate}% Active
                </span>
              </div>
            </div>

            {/* Regional Bar Chart: Active vs Cancelled */}
            <div className="lg:col-span-7 bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-emerald-600 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-emerald-100/80">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
                      <BarChart3 className="w-3.5 h-3.5" />
                    </div>
                    <h2 className="text-sm font-bold text-emerald-950">
                      จำนวน รพ. Active (ขึ้นระบบ) vs Non-Active รายภูมิภาค
                    </h2>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-600 flex-wrap gap-2">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                      Active (ขึ้นระบบ: มี PO/บันทึก/สัญญา)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                      Non-Active (ยังไม่ขึ้นระบบ)
                    </span>
                  </div>
                  {regionFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setRegionFilter('all');
                        setServicePage(1);
                      }}
                      className="text-teal-700 hover:text-teal-900 font-semibold underline"
                    >
                      ล้างตัวกรองภูมิภาค ({regionFilter})
                    </button>
                  )}
                </div>

                <div className="relative h-44 flex items-end justify-between gap-2 sm:gap-4 px-2 pt-6 pb-1 border-b border-slate-200 bg-slate-50/40 rounded-t-lg">
                  <div className="pointer-events-none absolute inset-x-0 top-6 bottom-1 flex flex-col justify-between">
                    <div className="border-t border-dashed border-slate-200/80 w-full" />
                    <div className="border-t border-dashed border-slate-200/80 w-full" />
                    <div className="border-t border-dashed border-slate-200/80 w-full" />
                  </div>

                  {serviceAnalytics.regionBars.map((rb) => {
                    const activePct = Math.max(
                      rb.active > 0 ? 8 : 0,
                      Math.round((rb.active / serviceAnalytics.maxRegionActive) * 100)
                    );
                    const cancelledPct = Math.max(
                      rb.cancelled > 0 ? 10 : 0,
                      Math.round((rb.cancelled / serviceAnalytics.maxRegionCancelled) * 70)
                    );
                    const isActive = regionFilter === rb.region;
                    return (
                      <button
                        key={rb.region}
                        type="button"
                        onClick={() => {
                          setRegionFilter(isActive ? 'all' : rb.region);
                          setServicePage(1);
                        }}
                        onMouseEnter={() => setHoveredServiceRegion(rb.region)}
                        onMouseLeave={() => setHoveredServiceRegion(null)}
                        className={`relative z-10 flex-1 h-full flex flex-col items-center justify-end group rounded-t-md transition-colors px-1 ${
                          isActive ? 'bg-emerald-50/80' : ''
                        }`}
                      >
                        <div className="text-[10px] font-bold text-slate-700 font-mono tabular-nums mb-1 whitespace-nowrap">
                          {rb.active} / <span className="text-rose-600">{rb.cancelled}</span>
                        </div>
                        <div className="w-full max-w-[46px] h-28 flex items-end justify-center gap-1">
                          <div
                            className="w-1/2 bg-emerald-600 group-hover:bg-emerald-500 rounded-t transition-all duration-300"
                            style={{ height: `${activePct}%` }}
                          />
                          <div
                            className="w-1/2 bg-rose-500 group-hover:bg-rose-600 rounded-t transition-all duration-300"
                            style={{ height: `${cancelledPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 sm:gap-4 px-2 text-[11px]">
                  {serviceAnalytics.regionBars.map((rb) => (
                    <button
                      key={rb.region}
                      type="button"
                      onClick={() => {
                        setRegionFilter(regionFilter === rb.region ? 'all' : rb.region);
                        setServicePage(1);
                      }}
                      className={`flex-1 text-center truncate transition-colors ${
                        regionFilter === rb.region
                          ? 'font-bold text-emerald-800'
                          : 'font-medium text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {rb.short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {hoveredServiceRegion
                    ? (() => {
                        const r = serviceAnalytics.regionBars.find(
                          (x) => x.region === hoveredServiceRegion
                        );
                        return r
                          ? `${r.region}: Active (ขึ้นระบบ) ${r.active} แห่ง · Non-Active (ยังไม่ขึ้นระบบ) ${r.cancelled} แห่ง (รวม ${r.total} แห่ง)`
                          : 'คลิกแท่งกราฟเพื่อกรองตามภูมิภาค';
                      })()
                    : 'ตัวเลขด้านบนแท่งกราฟแสดง Active / Non-Active'}
                </span>
              </div>
            </div>
          </div>

          {/* Hospital Active/Cancelled Table (shown when focusing Service Status tab) */}
          {activeTab === 'service_status' && (
          <div className="bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-emerald-600 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-100/80">
              <h3 className="text-sm font-bold text-emerald-950">
                รายชื่อโรงพยาบาลแยกตามสถานะการให้บริการ
              </h3>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={serviceSearch}
                    onChange={(e) => {
                      setServiceSearch(e.target.value);
                      setServicePage(1);
                    }}
                    placeholder="ค้นหา รพ., จังหวัด, สาเหตุ..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md w-56 focus:outline-teal-600 focus:bg-white"
                  />
                </div>

                <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setServiceStatusFilter('all');
                      setServicePage(1);
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      serviceStatusFilter === 'all'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    ทั้งหมด ({serviceAnalytics.totalCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServiceStatusFilter('active');
                      setServicePage(1);
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      serviceStatusFilter === 'active'
                        ? 'bg-emerald-700 text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Active ขึ้นระบบ ({serviceAnalytics.activeTotal})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServiceStatusFilter('non_active');
                      setServicePage(1);
                    }}
                    className={`px-2.5 py-1 rounded font-semibold ${
                      serviceStatusFilter === 'non_active'
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Non-Active ยังไม่ขึ้น ({serviceAnalytics.cancelledTotal})
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-emerald-50/55 text-[11px] text-emerald-950 border-b border-emerald-100">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">โรงพยาบาล / H-Code</th>
                    <th className="py-2.5 px-3 font-semibold">ภูมิภาค &amp; จังหวัด</th>
                    <th className="py-2.5 px-3 font-semibold text-center">ปีงบ</th>
                    <th className="py-2.5 px-3 font-semibold">สถานะขึ้นระบบ</th>
                    <th className="py-2.5 px-3 font-semibold">วันสิ้นสุดสัญญา</th>
                    <th className="py-2.5 px-3 font-semibold">หลักฐานขึ้นระบบ (PO / บันทึก / เลขที่สัญญา)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">มูลค่าสัญญา</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedServiceRows.length > 0 ? (
                    pagedServiceRows.map((hosp) => {
                      const isNonActive = isHospitalNonActive(hosp);
                      const isCancelledExplicit =
                        hosp.contractStatus === 'ยกเลิกบริการ' || hosp.serviceUsageStatus === 'cancelled';
                      const hasPo = hasHospitalPo(hosp);
                      const hasMemo = hasHospitalMemo(hosp);
                      const hasContract = hasHospitalContractNo(hosp);
                      const cVal =
                        hosp.contractBillingType === 'monthly_billing'
                          ? hosp.poAmount
                          : hosp.totalBudget;
                      return (
                        <tr
                          key={hosp.id}
                          onClick={() => onSelectHospital(hosp)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{formatTableHospitalName(hosp.name)}</div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {hosp.hcode} · {hasContract ? hosp.contractNumber : 'ไม่มีเลขสัญญา'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-slate-800 font-medium">{hosp.province}</div>
                            <div className="text-[11px] text-slate-500">{hosp.region}</div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-700 tabular-nums">
                            {getHospitalFiscalYear(hosp)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                isNonActive ? 'text-rose-600' : 'text-emerald-700'
                              }`}
                            >
                              {isCancelledExplicit
                                ? 'ยกเลิกบริการ'
                                : isNonActive
                                ? 'Non-Active (ยังไม่ขึ้นระบบ)'
                                : `Active · ${hosp.contractStatus}`}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                            {isCancelledExplicit ? hosp.cancelledDate || hosp.contractExpiryDate : hosp.contractExpiryDate}
                          </td>
                          <td className="py-2.5 px-3 max-w-xs">
                            {isNonActive ? (
                              <span className="text-rose-600 text-[11px] truncate block">
                                {isCancelledExplicit
                                  ? hosp.cancelledReason || 'ยกเลิกบริการ'
                                  : 'ไม่มี PO / บันทึกข้อความ / เลขที่สัญญา'}
                              </span>
                            ) : (
                              <div className="text-[11px] text-slate-600 truncate">
                                {[
                                  hasPo ? `PO: ${hosp.documents.po.docNumber}` : null,
                                  hasMemo ? `บค.: ${hosp.documents.memo?.docNumber}` : null,
                                  hasContract ? `สัญญา: ${hosp.contractNumber}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {hosp.contractBillingType === 'monthly_billing'
                              ? 'รายเดือน'
                              : formatTHB(cVal)}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        ไม่พบโรงพยาบาลตามเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                แสดง {serviceAnalytics.tableRows.length === 0 ? 0 : (servicePage - 1) * pageSize + 1} –{' '}
                {Math.min(servicePage * pageSize, serviceAnalytics.tableRows.length)} จาก{' '}
                {serviceAnalytics.tableRows.length.toLocaleString()} รายการ
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setServicePage((p) => Math.max(1, p - 1))}
                  disabled={servicePage === 1}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  ก่อนหน้า
                </button>
                <span className="px-2 font-mono tabular-nums">
                  {servicePage} / {serviceTotalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setServicePage((p) => Math.min(serviceTotalPages, p + 1))}
                  disabled={servicePage === serviceTotalPages}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1"
                >
                  ถัดไป
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
          )}
        </div>
      )}
    </div>
  );
};
