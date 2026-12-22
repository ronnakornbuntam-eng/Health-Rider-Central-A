import React, { useState, useMemo } from 'react';
import { 
  Building2, 
  ShieldCheck, 
  AlertTriangle, 
  TrendingUp, 
  Receipt, 
  Flame, 
  ChevronRight, 
  Search, 
  PieChart as PieChartIcon,
  BarChart3,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  FileText,
  CalendarRange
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

interface ExecutiveDashboardProps {
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  lastUpdated: string;
  onRefresh: () => void;
  isRefreshing: boolean;
  onSelectHospital: (hospital: HospitalContract) => void;
  onOpenImportModal?: () => void;
  onOpenExportModal?: () => void;
  onOpenDispatchAlert?: (hospital: HospitalContract, alertType: string) => void;
  onNavigateToView: (view: ViewType) => void;
  onOpenAnalyticsTab?: (tab: 'fiscal' | 'procurement' | 'service_status') => void;
  selectedFiscalYear?: '2570';
  onFiscalYearChange?: (fy: '2570') => void;
  onOpenAddHospital?: () => void;
  onEditHospital?: (hospital: HospitalContract) => void;
  pendingReviewsCount?: number;
  onOpenPendingReviews?: () => void;
}

const REGION_ORDER: Array<{ key: HospitalContract['region']; short: string }> = [
  { key: 'ภาคกลาง', short: 'กลาง' },
  { key: 'ภาคเหนือ', short: 'เหนือ' },
  { key: 'ภาคตะวันออกเฉียงเหนือ', short: 'อีสาน' },
  { key: 'ภาคตะวันออก', short: 'ตะวันออก' },
  { key: 'ภาคตะวันตก', short: 'ตะวันตก' },
  { key: 'ภาคใต้', short: 'ใต้' },
];

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  hospitals,
  currentRole,
  lastUpdated,
  onRefresh,
  isRefreshing,
  onSelectHospital,
  onOpenImportModal,
  onOpenExportModal,
  onNavigateToView,
  onOpenAnalyticsTab,
  selectedFiscalYear: controlledFiscalYear,
  onEditHospital,
}) => {
  const selectedFiscalYear: '2570' = controlledFiscalYear ?? '2570';

  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedDocKind, setSelectedDocKind] = useState<'all' | 'contract' | 'po' | 'memo'>('all');
  const [selectedServiceStatus, setSelectedServiceStatus] = useState<'all' | 'active' | 'cancelled'>('all');
  const [selectedAm, setSelectedAm] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedBillingSource, setSelectedBillingSource] = useState<'all' | 'google_sheet' | 'manual'>('all');

  // Dashboard Chart controls
  const [donutMode, setDonutMode] = useState<'budget' | 'type' | 'expiry'>('budget');
  const [hoveredSliceIdx, setHoveredSliceIdx] = useState<number | null>(null);
  const [barMode, setBarMode] = useState<'budget' | 'count'>('budget');
  const [hoveredRegionKey, setHoveredRegionKey] = useState<string | null>(null);

  // Embedded Fiscal / PO-Memo / Active-Cancelled visual dashboard states
  const [fiscalChartMode, setFiscalChartMode] = useState<'contract_vs_billed' | 'billing_source'>('contract_vs_billed');
  const [hoveredFySlice, setHoveredFySlice] = useState<number | null>(null);
  const [hoveredFyRegion, setHoveredFyRegion] = useState<string | null>(null);
  const [procWidgetMode, setProcWidgetMode] = useState<'kind' | 'po_status'>('kind');
  const [hoveredProcSlice, setHoveredProcSlice] = useState<number | null>(null);
  const [svcWidgetMode, setSvcWidgetMode] = useState<'status' | 'reason'>('status');
  const [hoveredSvcSlice, setHoveredSvcSlice] = useState<number | null>(null);

  // Watchlist table filter & search & pagination
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [watchlistFilter, setWatchlistFilter] = useState<'all' | 'over' | 'expiring' | 'pending_doc'>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 6;

  const hasActiveFilter =
    selectedRegion !== 'all' ||
    selectedDocKind !== 'all' ||
    selectedServiceStatus !== 'all' ||
    selectedAm !== 'all' ||
    selectedType !== 'all' ||
    selectedStatus !== 'all' ||
    selectedBillingSource !== 'all';

  const resetAllFilters = () => {
    setSelectedRegion('all');
    setSelectedDocKind('all');
    setSelectedServiceStatus('all');
    setSelectedAm('all');
    setSelectedType('all');
    setSelectedStatus('all');
    setSelectedBillingSource('all');
    setCurrentPage(1);
  };

  // Total hospitals scoped by role (FY 2570)
  const yearRoleScopedCount = useMemo(() => {
    return hospitals.filter((h) => {
      if (currentRole.allowedRegions && !currentRole.allowedRegions.includes(h.region)) {
        return false;
      }
      return true;
    }).length;
  }, [hospitals, currentRole]);

  // Filtered hospitals
  const filteredHospitals = useMemo(() => {
    return hospitals.filter((h) => {
      // Role-based filtering if role has restrictions (e.g. AM ภาคเหนือ)
      if (currentRole.allowedRegions && !currentRole.allowedRegions.includes(h.region)) {
        return false;
      }
      if (selectedRegion !== 'all' && h.region !== selectedRegion) return false;
      if (selectedDocKind !== 'all') {
        const kind = h.procurementDocKind || 'contract';
        if (kind !== selectedDocKind) return false;
      }
      if (selectedServiceStatus !== 'all') {
        const isActiveSystem = isHospitalActiveOnSystem(h);
        if (selectedServiceStatus === 'cancelled' && isActiveSystem) return false;
        if (selectedServiceStatus === 'active' && !isActiveSystem) return false;
      }
      if (selectedAm !== 'all' && h.amName !== selectedAm) return false;
      if (selectedType !== 'all' && h.hospitalType !== selectedType) return false;
      if (selectedStatus !== 'all') {
        if (selectedStatus === 'over' && h.spentPercent < 100) return false;
        if (selectedStatus === 'warning' && (h.spentPercent < 80 || h.spentPercent >= 100)) return false;
        if (selectedStatus === 'expiring' && h.daysUntilExpiry > 60) return false;
        if (selectedStatus === 'normal' && (h.spentPercent >= 80 || h.daysUntilExpiry <= 60)) return false;
      }
      if (selectedBillingSource !== 'all') {
        const hasSourceBill = (h.monthlyBillings || []).some(
          (b) => b.status !== 'ยกเลิก' && b.source === selectedBillingSource
        );
        if (!hasSourceBill) return false;
      }
      return true;
    });
  }, [
    hospitals,
    currentRole,
    selectedFiscalYear,
    selectedRegion,
    selectedDocKind,
    selectedServiceStatus,
    selectedAm,
    selectedType,
    selectedStatus,
    selectedBillingSource,
  ]);

  // Dynamic KPI & Chart aggregations (strictly for selectedFiscalYear)
  const dashboardStats = useMemo(() => {
    let totalBudget = 0;
    let totalSpent = 0;
    let overCount = 0;
    let overAmount = 0;
    let warningCount = 0;
    let normalBudgetCount = 0;
    let monthlyCount = 0;
    let expiring60Count = 0;
    let expiring90Count = 0;
    let expiryNormalCount = 0;
    let highRiskCount = 0;
    let activeContractCount = 0;
    let typeACount = 0;
    let typeSCount = 0;
    let typeMCount = 0;

    let fyContractValue = 0;
    let fyBilledAmount = 0;
    let fyRemainingBudget = 0;
    let fyContractCount = 0;
    let billedSheetTotal = 0;
    let billedManualTotal = 0;
    let totalInvoicesCount = 0;
    let totalTripsCount = 0;

    let poCount = 0;
    let poAmountSum = 0;
    let poIssuedCount = 0;
    let poInstallmentCount = 0;
    let poPendingCount = 0;
    let memoCount = 0;
    let memoAmountSum = 0;
    let memoApprovedCount = 0;
    let memoPendingCount = 0;
    let kindContractCount = 0;
    let kindPoCount = 0;
    let kindMemoCount = 0;

    let activeServiceCount = 0;
    let activeHealthyCount = 0;
    let activeExpiringCount = 0;
    let activePendingCount = 0;
    let cancelledServiceCount = 0;
    let cancelledBudgetSum = 0;
    const cancelReasonMap = new Map<string, number>();

    let activeByPoCount = 0;
    let activeByMemoCount = 0;
    let activeByContractCount = 0;

    filteredHospitals.forEach((h) => {
      const isActiveSystem = isHospitalActiveOnSystem(h);
      const hasPo = hasHospitalPo(h);
      const hasMemo = hasHospitalMemo(h);
      const hasContractNo = hasHospitalContractNo(h);

      const validBills = (h.monthlyBillings || []).filter(
        (b) =>
          b.status !== 'ยกเลิก' &&
          (selectedBillingSource === 'all' || b.source === selectedBillingSource)
      );
      let billedAmt = 0;
      validBills.forEach((b) => {
        const amt = b.amount || 0;
        billedAmt += amt;
        totalInvoicesCount += 1;
        totalTripsCount += b.tripsCount || 0;
        if (b.source === 'google_sheet') billedSheetTotal += amt;
        else billedManualTotal += amt;
      });

      const contractVal =
        h.contractBillingType === 'monthly_billing'
          ? h.poAmount > 0
            ? h.poAmount
            : billedAmt
          : h.totalBudget;

      if (!isActiveSystem) {
        cancelledServiceCount += 1;
        cancelledBudgetSum += contractVal;
        const r =
          h.contractStatus === 'ยกเลิกบริการ'
            ? h.cancelledReason || 'ยกเลิกบริการ'
            : 'ยังไม่ขึ้นระบบ (ไม่มี PO / บันทึก / สัญญา)';
        cancelReasonMap.set(r, (cancelReasonMap.get(r) || 0) + 1);
      } else {
        activeServiceCount += 1;
        activeContractCount += 1;
        if (hasPo) activeByPoCount += 1;
        if (hasMemo) activeByMemoCount += 1;
        if (hasContractNo) activeByContractCount += 1;

        if (h.contractStatus === 'รอตรวจสอบ' || h.contractStatus === 'ร่างสัญญา') {
          activePendingCount += 1;
        } else if (h.contractStatus === 'ใกล้หมดอายุ' || h.daysUntilExpiry <= 60) {
          activeExpiringCount += 1;
        } else {
          activeHealthyCount += 1;
        }
      }

      fyContractCount += 1;
      fyContractValue += contractVal;
      fyBilledAmount += billedAmt;
      if (h.contractBillingType !== 'monthly_billing') {
        fyRemainingBudget += Math.max(0, h.remainingBudget || 0);
      }

      const kind = h.procurementDocKind || 'contract';
      if (kind === 'po') kindPoCount += 1;
      else if (kind === 'memo') kindMemoCount += 1;
      else kindContractCount += 1;

      if (hasPo) {
        poCount += 1;
        poAmountSum += h.poAmount > 0 ? h.poAmount : h.documents.po.amount;
        if (h.documents.po.status === 'ออกใบสั่งซื้อแล้ว') poIssuedCount += 1;
        else if (h.documents.po.status === 'เบิกจ่ายตามงวด') poInstallmentCount += 1;
        else poPendingCount += 1;
      }

      if (hasMemo && h.documents.memo) {
        memoCount += 1;
        memoAmountSum += h.documents.memo.amount;
        if (h.documents.memo.status === 'อนุมัติแล้ว') memoApprovedCount += 1;
        else memoPendingCount += 1;
      }
      if (h.daysUntilExpiry <= 60) {
        expiring60Count += 1;
      } else if (h.daysUntilExpiry <= 90) {
        expiring90Count += 1;
      } else {
        expiryNormalCount += 1;
      }

      if (h.contractBillingType === 'monthly_billing') {
        monthlyCount += 1;
      } else {
        totalBudget += h.totalBudget;
        totalSpent += h.spentBudget;
        if (h.spentPercent >= 100) {
          overCount += 1;
          overAmount += Math.max(0, h.spentBudget - h.totalBudget);
        } else if (h.spentPercent >= 80) {
          warningCount += 1;
        } else {
          normalBudgetCount += 1;
        }
      }

      if (h.spentPercent >= 90 || h.daysUntilExpiry <= 30) {
        highRiskCount += 1;
      }

      if (h.hospitalType.includes('(A)')) typeACount += 1;
      else if (h.hospitalType.includes('(S/M1)')) typeSCount += 1;
      else typeMCount += 1;
    });

    const totalCount = filteredHospitals.length;

    const donutSeries =
      donutMode === 'budget'
        ? [
            { label: 'ปกติ (<80%)', value: normalBudgetCount, color: '#10b981' },
            { label: 'ใกล้เต็ม (80-99%)', value: warningCount, color: '#f59e0b' },
            { label: 'เกินวงเงิน (>=100%)', value: overCount, color: '#ef4444' },
            { label: 'สัญญารายเดือน', value: monthlyCount, color: '#6366f1' },
          ]
        : donutMode === 'type'
        ? [
            { label: 'รพ.ศูนย์ (A)', value: typeACount, color: '#0f766e' },
            { label: 'รพ.ทั่วไป (S/M1)', value: typeSCount, color: '#0284c7' },
            { label: 'รพ.ชุมชน (M2/F)', value: typeMCount, color: '#64748b' },
          ]
        : [
            { label: 'อายุ >90 วัน', value: expiryNormalCount, color: '#10b981' },
            { label: 'เหลือ 61-90 วัน', value: expiring90Count, color: '#f59e0b' },
            { label: 'ใกล้หมด <=60 วัน', value: expiring60Count, color: '#ef4444' },
          ];

    // Compute SVG Donut arcs
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let cumulativeFraction = 0;
    const donutArcs = donutSeries.map((item) => {
      const fraction = totalCount > 0 ? item.value / totalCount : 0;
      const strokeDasharray = `${fraction * circumference} ${circumference}`;
      const strokeDashoffset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;
      return {
        ...item,
        percent: totalCount > 0 ? (item.value / totalCount) * 100 : 0,
        strokeDasharray,
        strokeDashoffset,
      };
    });

    // Regional aggregation (strictly within selectedFiscalYear)
    const regionRows = REGION_ORDER.map((r) => {
      const list = filteredHospitals.filter((h) => h.region === r.key);
      let regBudget = 0;
      let regSpent = 0;
      let regOver = 0;
      let regExp = 0;
      let regContractVal = 0;
      let regBilled = 0;
      let regSheetBilled = 0;
      let regManualBilled = 0;
      list.forEach((h) => {
        const bills = (h.monthlyBillings || []).filter(
          (b) =>
            b.status !== 'ยกเลิก' &&
            (selectedBillingSource === 'all' || b.source === selectedBillingSource)
        );
        let billedAmt = 0;
        bills.forEach((b) => {
          const amt = b.amount || 0;
          billedAmt += amt;
          if (b.source === 'google_sheet') regSheetBilled += amt;
          else regManualBilled += amt;
        });
        const cVal =
          h.contractBillingType === 'monthly_billing'
            ? h.poAmount > 0
              ? h.poAmount
              : billedAmt
            : h.totalBudget;
        regContractVal += cVal;
        regBilled += billedAmt;

        if (h.contractBillingType !== 'monthly_billing') {
          regBudget += h.totalBudget;
          regSpent += h.spentBudget;
          if (h.spentPercent >= 100) regOver += 1;
        }
        if (h.daysUntilExpiry <= 60) regExp += 1;
      });
      const util = regBudget > 0 ? Math.round((regSpent / regBudget) * 1000) / 10 : 0;
      return {
        region: r.key,
        short: r.short,
        hospitalsCount: list.length,
        contractsCount: list.filter((h) => h.contractNumber && h.contractNumber !== '-').length,
        totalBudget: regBudget,
        spentBudget: regSpent,
        utilizationRate: util,
        overBudgetCount: regOver,
        expiringCount: regExp,
        contractValTotal: regContractVal,
        billedTotal: regBilled,
        sheetBilled: regSheetBilled,
        manualBilled: regManualBilled,
      };
    });

    const maxUtil = Math.max(...regionRows.map((x) => x.utilizationRate), 0);
    const maxRegionBudget = Math.max(...regionRows.map((x) => x.totalBudget), 1);
    const maxRegionCount = Math.max(...regionRows.map((x) => x.hospitalsCount), 1);
    const maxFyRegionVal = Math.max(
      ...regionRows.map((x) =>
        Math.max(x.contractValTotal, x.billedTotal, x.sheetBilled, x.manualBilled)
      ),
      1
    );

    // Helper for small SVG donuts (r=48, circ=301.59)
    const makeSmallDonut = (items: Array<{ label: string; value: number; color: string; filterKey?: string }>) => {
      const sum = items.reduce((s, it) => s + Math.max(0, it.value), 0);
      const r = 48;
      const c = 2 * Math.PI * r;
      let acc = 0;
      return {
        total: sum,
        arcs: items.map((it) => {
          const frac = sum > 0 ? Math.max(0, it.value) / sum : 0;
          const dash = `${frac * c} ${c}`;
          const offset = -acc * c;
          acc += frac;
          return {
            ...it,
            percent: sum > 0 ? (Math.max(0, it.value) / sum) * 100 : 0,
            strokeDasharray: dash,
            strokeDashoffset: offset,
          };
        }),
      };
    };

    const unbilledBalance = Math.max(0, fyContractValue - fyBilledAmount);
    const fyDonut = makeSmallDonut(
      fiscalChartMode === 'contract_vs_billed'
        ? [
            { label: `ใช้ไปจากการวางบิล (${selectedFiscalYear})`, value: fyBilledAmount, color: '#0f766e' },
            { label: `คงเหลือตามสัญญา (${selectedFiscalYear})`, value: unbilledBalance, color: '#cbd5e1' },
          ]
        : [
            { label: 'Google Sheet Sync', value: billedSheetTotal, color: '#0f766e', filterKey: 'google_sheet' },
            { label: 'บันทึก Manual', value: billedManualTotal, color: '#f59e0b', filterKey: 'manual' },
          ]
    );

    const procDonut = makeSmallDonut(
      procWidgetMode === 'kind'
        ? [
            { label: 'สัญญาจ้างหลัก', value: kindContractCount, color: '#0f766e', filterKey: 'contract' },
            { label: 'ใบสั่งจ้าง (PO)', value: kindPoCount, color: '#0284c7', filterKey: 'po' },
            { label: 'บันทึกข้อความ', value: kindMemoCount, color: '#d97706', filterKey: 'memo' },
          ]
        : [
            { label: 'ออก PO แล้ว', value: poIssuedCount, color: '#10b981' },
            { label: 'เบิกตามงวด', value: poInstallmentCount, color: '#0284c7' },
            { label: 'รออนุมัติ PO', value: poPendingCount, color: '#f59e0b' },
          ]
    );

    const cancelReasons = Array.from(cancelReasonMap.entries()).sort((a, b) => b[1] - a[1]);

    const svcDonut = makeSmallDonut(
      svcWidgetMode === 'status'
        ? [
            { label: 'Active (ขึ้นระบบ — ปกติ)', value: activeHealthyCount, color: '#10b981', filterKey: 'active' },
            { label: 'Active (ขึ้นระบบ — ใกล้หมดอายุ)', value: activeExpiringCount, color: '#f59e0b', filterKey: 'active' },
            { label: 'Active (ขึ้นระบบ — รอตรวจสอบ)', value: activePendingCount, color: '#0284c7', filterKey: 'active' },
            { label: 'Non-Active (ยังไม่ขึ้นระบบ)', value: cancelledServiceCount, color: '#ef4444', filterKey: 'cancelled' },
          ]
        : [
            { label: 'มีใบสั่งจ้าง (PO)', value: activeByPoCount, color: '#0f766e', filterKey: 'active' },
            { label: 'มีบันทึกข้อความ (Memo)', value: activeByMemoCount, color: '#0284c7', filterKey: 'active' },
            { label: 'มีเลขที่สัญญา', value: activeByContractCount, color: '#10b981', filterKey: 'active' },
            { label: 'Non-Active (ไม่มีเอกสาร)', value: cancelledServiceCount, color: '#ef4444', filterKey: 'cancelled' },
          ]
    );

    return {
      totalCount,
      activeContractCount,
      totalBudget,
      totalSpent,
      overCount,
      overAmount,
      warningCount,
      normalBudgetCount,
      monthlyCount,
      expiring60Count,
      highRiskCount,
      donutArcs,
      regionRows: regionRows.map((r) => ({ ...r, isHighest: maxUtil > 0 && r.utilizationRate === maxUtil })),
      maxRegionBudget,
      maxRegionCount,
      maxFyRegionVal,
      fyContractValue,
      fyBilledAmount,
      fyRemainingBudget,
      fyContractCount,
      billedSheetTotal,
      billedManualTotal,
      totalInvoicesCount,
      totalTripsCount,
      fyDonut,
      poCount,
      poAmountSum,
      poIssuedCount,
      poInstallmentCount,
      poPendingCount,
      memoCount,
      memoAmountSum,
      memoApprovedCount,
      memoPendingCount,
      procDonut,
      activeServiceCount,
      cancelledServiceCount,
      cancelledBudgetSum,
      cancelReasons,
      svcDonut,
    };
  }, [filteredHospitals, donutMode, fiscalChartMode, procWidgetMode, svcWidgetMode, selectedBillingSource, selectedFiscalYear]);

  // Watchlist matrix filtered
  const watchlistItems = useMemo(() => {
    return filteredHospitals.filter((h) => {
      // tab filter
      if (watchlistFilter === 'over' && h.spentPercent < 100) return false;
      if (watchlistFilter === 'expiring' && h.daysUntilExpiry > 30) return false;
      if (watchlistFilter === 'pending_doc' && !h.legalStatus.includes('ค้าง') && !h.legalStatus.includes('รอ')) return false;

      // search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = h.name.toLowerCase().includes(q);
        const matchHcode = h.hcode.toLowerCase().includes(q);
        const matchCus = h.cusCode.toLowerCase().includes(q);
        const matchContract = h.contractNumber.toLowerCase().includes(q);
        const matchProvince = h.province.toLowerCase().includes(q);
        const matchPostal = h.address.postalCode.includes(q);
        const matchAm = h.amName.toLowerCase().includes(q);
        const matchCategory = h.contractCategory.toLowerCase().includes(q);
        if (!matchName && !matchHcode && !matchCus && !matchContract && !matchProvince && !matchPostal && !matchAm && !matchCategory) return false;
      }
      return true;
    });
  }, [filteredHospitals, watchlistFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(watchlistItems.length / pageSize));
  const paginatedWatchlist = watchlistItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Unique AMs list
  const amList = useMemo(() => {
    const set = new Set<string>();
    hospitals.forEach((h) => set.add(h.amName));
    return Array.from(set);
  }, [hospitals]);

  return (
    <div className="w-full max-w-full min-w-0 space-y-6 pb-12">
      {/* 1. Compact Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs text-slate-500">
          อัปเดตล่าสุด {lastUpdated}
        </span>

        {/* Action buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 active:scale-95 transition-all shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${isRefreshing ? 'animate-spin text-teal-600' : ''}`} />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>

      {/* 2. Global Multi-Filter Bar (FY 2570) */}
      <div className="bg-gradient-to-b from-teal-50/35 to-white p-3.5 rounded-lg border border-slate-200 border-t-2 border-t-teal-600 shadow-2xs space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              ภูมิภาค
            </label>
            <select
              value={selectedRegion}
              onChange={(e) => {
                setSelectedRegion(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-teal-600 focus:bg-white transition-colors"
            >
              <option value="all">ทุกภูมิภาค</option>
              <option value="ภาคกลาง">ภาคกลาง</option>
              <option value="ภาคเหนือ">ภาคเหนือ</option>
              <option value="ภาคตะวันออกเฉียงเหนือ">ภาคตะวันออกเฉียงเหนือ</option>
              <option value="ภาคตะวันออก">ภาคตะวันออก</option>
              <option value="ภาคตะวันตก">ภาคตะวันตก</option>
              <option value="ภาคใต้">ภาคใต้</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              ประเภทเอกสารจัดจ้าง
            </label>
            <select
              value={selectedDocKind}
              onChange={(e) => {
                setSelectedDocKind(e.target.value as 'all' | 'contract' | 'po' | 'memo');
                setCurrentPage(1);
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
              สถานะขึ้นระบบ (Active / Non-Active)
            </label>
            <select
              value={selectedServiceStatus}
              onChange={(e) => {
                setSelectedServiceStatus(e.target.value as 'all' | 'active' | 'cancelled');
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-teal-600 focus:bg-white transition-colors"
            >
              <option value="all">ทั้งหมด (ขึ้นระบบ &amp; ยังไม่ขึ้นระบบ)</option>
              <option value="active">Active (ขึ้นระบบแล้ว)</option>
              <option value="cancelled">Non-Active (ยังไม่ขึ้นระบบ)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              ผู้รับผิดชอบ (AM)
            </label>
            <select
              value={selectedAm}
              onChange={(e) => {
                setSelectedAm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-teal-600 focus:bg-white transition-colors"
            >
              <option value="all">ทุกคน</option>
              {amList.map((am) => (
                <option key={am} value={am}>
                  {am}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              สถานะวงเงิน &amp; อายุสัญญา
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-md px-2.5 py-1.5 focus:outline-teal-600 focus:bg-white transition-colors"
            >
              <option value="all">ทุกสถานะวงเงิน</option>
              <option value="over">เกิน 100%</option>
              <option value="warning">ใกล้เต็ม (80-99%)</option>
              <option value="expiring">ใกล้หมดอายุ (&lt; 60 วัน)</option>
              <option value="normal">ปกติ (&lt; 80%)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex-wrap gap-2">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-medium text-slate-700 tabular-nums">
              ปีงบ {selectedFiscalYear}: แสดงผล {dashboardStats.totalCount.toLocaleString()} / {yearRoleScopedCount.toLocaleString()} แห่ง
            </span>
            <select
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-slate-50 border border-slate-200 text-slate-700 rounded px-2 py-0.5 text-[11px] focus:outline-teal-600"
            >
              <option value="all">ระดับ รพ.: ทุกประเภท</option>
              <option value="รพ.ศูนย์ (A)">รพ.ศูนย์ (A)</option>
              <option value="รพ.ทั่วไป (S/M1)">รพ.ทั่วไป (S/M1)</option>
              <option value="รพ.ชุมชน (M2/F)">รพ.ชุมชน (M2/F)</option>
            </select>
            <select
              value={selectedBillingSource}
              onChange={(e) => {
                setSelectedBillingSource(e.target.value as 'all' | 'google_sheet' | 'manual');
                setCurrentPage(1);
              }}
              className="bg-slate-50 border border-slate-200 text-slate-700 rounded px-2 py-0.5 text-[11px] focus:outline-teal-600"
            >
              <option value="all">วางบิล: ทุกแหล่ง</option>
              <option value="google_sheet">วางบิล: Google Sheet</option>
              <option value="manual">วางบิล: Manual</option>
            </select>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-teal-700 hover:text-teal-900 font-semibold flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>ล้างตัวกรองทั้งหมด</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Seven KPI Cards Row (Computed from filtered hospitals) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {/* 1. รพ. ในระบบ */}
        <div className="bg-gradient-to-b from-teal-50/45 to-white p-3 rounded-lg border border-slate-200 border-t-2 border-t-teal-600 shadow-2xs hover:border-teal-300 transition-all">
          <div className="flex items-center justify-between text-slate-600 text-xs mb-1">
            <span className="font-semibold text-[11px] text-teal-900">รพ. ในระบบ</span>
            <span className="w-6 h-6 rounded-md bg-teal-100/80 text-teal-700 flex items-center justify-center shrink-0">
              <Building2 className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {dashboardStats.totalCount.toLocaleString()}
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            ตามตัวกรองปัจจุบัน
          </p>
        </div>

        {/* 2. Active (ขึ้นระบบ) */}
        <div className="bg-gradient-to-b from-sky-50/45 to-white p-3 rounded-lg border border-slate-200 border-t-2 border-t-sky-600 shadow-2xs hover:border-sky-300 transition-all">
          <div className="flex items-center justify-between text-slate-600 text-xs mb-1">
            <span className="font-semibold text-[11px] text-sky-900">Active (ขึ้นระบบ)</span>
            <span className="w-6 h-6 rounded-md bg-sky-100/80 text-sky-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {dashboardStats.activeContractCount.toLocaleString()}
          </div>
          <p className="text-[11px] text-sky-700 font-medium mt-1 tabular-nums">
            Non-Active {dashboardStats.cancelledServiceCount.toLocaleString()} แห่ง · {(dashboardStats.totalBudget / 1_000_000).toFixed(1)}M
          </p>
        </div>

        {/* 3. ใกล้หมดอายุ */}
        <div className="bg-gradient-to-b from-rose-50/45 to-white p-3 rounded-lg border border-rose-200/80 border-t-2 border-t-rose-500 shadow-2xs hover:border-rose-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
            <span className="font-semibold text-[11px] text-rose-800">ใกล้หมดอายุ</span>
            <span className="text-rose-700 text-[10px] font-bold">
              &lt;60 วัน
            </span>
          </div>
          <div className="text-2xl font-bold text-rose-600 tabular-nums">
            {dashboardStats.expiring60Count} <span className="text-xs font-normal text-slate-500">สัญญา</span>
          </div>
          <p className="text-[11px] text-rose-700 font-medium mt-1">
            เตรียมต่อสัญญาใหม่
          </p>
        </div>

        {/* 4. เกิน 100% */}
        <div className="bg-gradient-to-b from-red-50/45 to-white p-3 rounded-lg border border-red-200/80 border-t-2 border-t-red-600 shadow-2xs hover:border-red-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
            <span className="font-semibold text-[11px] text-red-800">เกิน 100%</span>
            <span className="w-6 h-6 rounded-md bg-red-100/80 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-red-600 tabular-nums">
            {dashboardStats.overCount} <span className="text-xs font-normal text-slate-500">รพ.</span>
          </div>
          <p className="text-[11px] text-red-700 font-medium mt-1 tabular-nums">
            เกิน {(dashboardStats.overAmount / 1_000_000).toFixed(2)}M บาท
          </p>
        </div>

        {/* 5. ใกล้เต็ม (80-99%) */}
        <div className="bg-gradient-to-b from-amber-50/45 to-white p-3 rounded-lg border border-amber-200/80 border-t-2 border-t-amber-500 shadow-2xs hover:border-amber-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
            <span className="font-semibold text-[11px] text-amber-900">ใกล้เต็ม (80-99%)</span>
            <span className="text-amber-700 text-[10px] font-bold">
              เฝ้าระวัง
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {dashboardStats.warningCount} <span className="text-xs font-normal text-slate-500">แห่ง</span>
          </div>
          <p className="text-[11px] text-amber-700 font-medium mt-1">
            วิเคราะห์ Burn Rate
          </p>
        </div>

        {/* 6. ยอดใช้จ่ายสะสม */}
        <div className="bg-gradient-to-b from-emerald-50/45 to-white p-3 rounded-lg border border-slate-200 border-t-2 border-t-emerald-600 shadow-2xs hover:border-emerald-300 transition-all">
          <div className="flex items-center justify-between text-slate-600 text-xs mb-1">
            <span className="font-semibold text-[11px] text-emerald-900">เบิกจ่ายสะสม</span>
            <span className="w-6 h-6 rounded-md bg-emerald-100/80 text-emerald-700 flex items-center justify-center shrink-0">
              <Receipt className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {(dashboardStats.totalSpent / 1_000_000).toFixed(1)}M
          </div>
          <p className="text-[11px] text-emerald-700 font-medium mt-1 flex items-center gap-0.5 tabular-nums">
            <TrendingUp className="w-3 h-3" />
            {dashboardStats.totalBudget > 0
              ? `${Math.round((dashboardStats.totalSpent / dashboardStats.totalBudget) * 100)}% ของวงเงิน`
              : '0% ของวงเงิน'}
          </p>
        </div>

        {/* 7. กลุ่มเฝ้าระวังสูง */}
        <div className="bg-gradient-to-b from-rose-50/50 to-white p-3 rounded-lg border border-red-200/90 border-t-2 border-t-rose-600 shadow-2xs hover:border-red-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
            <span className="font-semibold text-[11px] text-red-800">กลุ่มเสี่ยงสูง</span>
            <span className="w-6 h-6 rounded-md bg-rose-100/80 text-rose-600 flex items-center justify-center shrink-0">
              <Flame className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-red-700 tabular-nums">
            {dashboardStats.highRiskCount} <span className="text-xs font-normal text-slate-500">แห่ง</span>
          </div>
          <p className="text-[11px] text-red-700 font-medium mt-1">
            ติดตามใกล้ชิด (&ge;90% / &le;30 วัน)
          </p>
        </div>
      </div>

      {/* 4. Executive Analytics Charts (Pie/Donut Chart + Regional Bar Chart) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left (5 cols): Interactive Donut / Pie Chart */}
        <div className="lg:col-span-5 bg-white p-4 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-teal-100/80">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center shrink-0">
                  <PieChartIcon className="w-4 h-4" />
                </span>
                <h2 className="text-sm font-bold text-slate-900">
                  สัดส่วนพอร์ตสัญญา
                </h2>
              </div>

              <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setDonutMode('budget');
                    setHoveredSliceIdx(null);
                  }}
                  className={`px-2 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                    donutMode === 'budget'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  สถานะวงเงิน
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDonutMode('type');
                    setHoveredSliceIdx(null);
                  }}
                  className={`px-2 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                    donutMode === 'type'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ระดับ รพ.
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDonutMode('expiry');
                    setHoveredSliceIdx(null);
                  }}
                  className={`px-2 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                    donutMode === 'expiry'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  อายุสัญญา
                </button>
              </div>
            </div>

            {dashboardStats.totalCount > 0 ? (
              <div className="flex flex-col sm:flex-row items-center gap-5 py-1">
                {/* SVG Donut Chart */}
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
                    {dashboardStats.donutArcs.map((arc, idx) => (
                      <circle
                        key={arc.label}
                        cx="80"
                        cy="80"
                        r="56"
                        fill="transparent"
                        stroke={arc.color}
                        strokeWidth={hoveredSliceIdx === idx ? 26 : 22}
                        strokeDasharray={arc.strokeDasharray}
                        strokeDashoffset={arc.strokeDashoffset}
                        className="transition-all duration-200 cursor-pointer"
                        style={{
                          opacity:
                            hoveredSliceIdx === null || hoveredSliceIdx === idx ? 1 : 0.35,
                        }}
                        onMouseEnter={() => setHoveredSliceIdx(idx)}
                        onMouseLeave={() => setHoveredSliceIdx(null)}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                    <span className="text-[11px] font-semibold text-slate-500 truncate max-w-[92px]">
                      {hoveredSliceIdx !== null
                        ? dashboardStats.donutArcs[hoveredSliceIdx]?.label
                        : 'ทั้งหมด'}
                    </span>
                    <span className="text-xl font-bold text-slate-900 tabular-nums leading-tight">
                      {hoveredSliceIdx !== null
                        ? dashboardStats.donutArcs[hoveredSliceIdx]?.value.toLocaleString()
                        : dashboardStats.totalCount.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {hoveredSliceIdx !== null
                        ? `${dashboardStats.donutArcs[hoveredSliceIdx]?.percent.toFixed(1)}%`
                        : 'โรงพยาบาล'}
                    </span>
                  </div>
                </div>

                {/* Legend Breakdown */}
                <div className="flex-1 w-full divide-y divide-slate-100 text-xs">
                  {dashboardStats.donutArcs.map((arc, idx) => (
                    <div
                      key={arc.label}
                      onMouseEnter={() => setHoveredSliceIdx(idx)}
                      onMouseLeave={() => setHoveredSliceIdx(null)}
                      className={`py-2 px-1.5 flex items-center justify-between gap-2 rounded transition-colors cursor-pointer ${
                        hoveredSliceIdx === idx ? 'bg-slate-50' : ''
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
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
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
                ไม่มีข้อมูลสำหรับสร้างกราฟตามตัวกรองนี้
              </div>
            )}
          </div>

          <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>ชี้ที่กราฟเพื่อดูรายละเอียดแต่ละสัดส่วน</span>
            <button
              type="button"
              onClick={() => onNavigateToView('pillars')}
              className="text-teal-700 hover:text-teal-800 font-semibold flex items-center gap-0.5"
            >
              <span>ดูสรุป 5 แกนสาระ</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right (7 cols): Interactive Regional Bar Chart */}
        <div className="lg:col-span-7 bg-white p-4 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-teal-100/80">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </span>
                <h2 className="text-sm font-bold text-slate-900">
                  แผนภูมิเปรียบเทียบรายภูมิภาค
                </h2>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setBarMode('budget')}
                    className={`px-2.5 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                      barMode === 'budget'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    วงเงิน vs ใช้ไป (ล้านบาท)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBarMode('count')}
                    className={`px-2.5 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
                      barMode === 'count'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    จำนวน รพ. รายภาค
                  </button>
                </div>
              </div>
            </div>

            {/* Chart Area */}
            <div className="pt-2">
              {/* Legend Row */}
              <div className="flex items-center justify-between text-[11px] text-slate-600 mb-3 flex-wrap gap-2">
                {barMode === 'budget' ? (
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
                      วงเงินสัญญาทั้งหมด
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-teal-700" />
                      เบิกจ่ายสะสมแล้ว
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-teal-700" />
                      จำนวนโรงพยาบาลในภูมิภาค
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                      ใกล้หมดอายุ (&le;60 วัน)
                    </span>
                  </div>
                )}

                {selectedRegion !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRegion('all');
                      setCurrentPage(1);
                    }}
                    className="text-teal-700 hover:text-teal-900 font-semibold underline"
                  >
                    ล้างตัวกรองภูมิภาค ({selectedRegion})
                  </button>
                )}
              </div>

              {/* Column Bars */}
              <div className="relative h-44 flex items-end justify-between gap-2 sm:gap-4 px-2 pt-6 pb-1 border-b border-slate-200 bg-slate-50/40 rounded-t-lg">
                {/* Horizontal reference gridlines */}
                <div className="pointer-events-none absolute inset-x-0 top-6 bottom-1 flex flex-col justify-between">
                  <div className="border-t border-dashed border-slate-200/80 w-full" />
                  <div className="border-t border-dashed border-slate-200/80 w-full" />
                  <div className="border-t border-dashed border-slate-200/80 w-full" />
                </div>

                {dashboardStats.regionRows.map((reg) => {
                  const isActiveRegion = selectedRegion === reg.region;
                  const isHovered = hoveredRegionKey === reg.region;

                  if (barMode === 'budget') {
                    const totalPct = Math.max(
                      reg.totalBudget > 0 ? 6 : 0,
                      Math.round((reg.totalBudget / dashboardStats.maxRegionBudget) * 100)
                    );
                    const spentPct = Math.max(
                      reg.spentBudget > 0 ? 4 : 0,
                      Math.round((reg.spentBudget / dashboardStats.maxRegionBudget) * 100)
                    );
                    return (
                      <button
                        key={reg.region}
                        type="button"
                        onClick={() => {
                          setSelectedRegion(isActiveRegion ? 'all' : reg.region);
                          setCurrentPage(1);
                        }}
                        onMouseEnter={() => setHoveredRegionKey(reg.region)}
                        onMouseLeave={() => setHoveredRegionKey(null)}
                        className={`relative z-10 flex-1 h-full flex flex-col items-center justify-end group rounded-t-md transition-colors px-1 ${
                          isActiveRegion ? 'bg-teal-50/80' : ''
                        }`}
                        title={`${reg.region}: วงเงิน ${(reg.totalBudget / 1_000_000).toFixed(1)}M / ใช้ไป ${(reg.spentBudget / 1_000_000).toFixed(1)}M (${reg.utilizationRate}%)`}
                      >
                        <div className="text-[10px] font-bold text-slate-700 tabular-nums mb-1 whitespace-nowrap">
                          {(reg.totalBudget / 1_000_000).toFixed(1)}M
                        </div>
                        <div className="w-full max-w-[46px] h-28 flex items-end justify-center gap-1">
                          <div
                            className="w-1/2 bg-slate-300 group-hover:bg-slate-400 rounded-t transition-all duration-300"
                            style={{ height: `${totalPct}%` }}
                          />
                          <div
                            className={`w-1/2 rounded-t transition-all duration-300 ${
                              reg.utilizationRate >= 90
                                ? 'bg-rose-500'
                                : isHovered || isActiveRegion
                                ? 'bg-teal-600'
                                : 'bg-teal-700'
                            }`}
                            style={{ height: `${spentPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  }

                  const countPct = Math.max(
                    reg.hospitalsCount > 0 ? 6 : 0,
                    Math.round((reg.hospitalsCount / dashboardStats.maxRegionCount) * 100)
                  );
                  const expPct = Math.max(
                    reg.expiringCount > 0 ? 4 : 0,
                    Math.round((reg.expiringCount / dashboardStats.maxRegionCount) * 100)
                  );
                  return (
                    <button
                      key={reg.region}
                      type="button"
                      onClick={() => {
                        setSelectedRegion(isActiveRegion ? 'all' : reg.region);
                        setCurrentPage(1);
                      }}
                      onMouseEnter={() => setHoveredRegionKey(reg.region)}
                      onMouseLeave={() => setHoveredRegionKey(null)}
                      className={`relative z-10 flex-1 h-full flex flex-col items-center justify-end group rounded-t-md transition-colors px-1 ${
                        isActiveRegion ? 'bg-teal-50/80' : ''
                      }`}
                      title={`${reg.region}: ${reg.hospitalsCount} รพ. (ใกล้หมดอายุ ${reg.expiringCount} แห่ง)`}
                    >
                      <div className="text-[10px] font-bold text-slate-700 tabular-nums mb-1 whitespace-nowrap">
                        {reg.hospitalsCount}
                      </div>
                      <div className="w-full max-w-[46px] h-28 flex items-end justify-center gap-1">
                        <div
                          className={`w-1/2 rounded-t transition-all duration-300 ${
                            isHovered || isActiveRegion ? 'bg-teal-600' : 'bg-teal-700'
                          }`}
                          style={{ height: `${countPct}%` }}
                        />
                        <div
                          className="w-1/2 bg-rose-500/90 group-hover:bg-rose-600 rounded-t transition-all duration-300"
                          style={{ height: `${expPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* X-Axis Labels */}
              <div className="flex items-center justify-between gap-2 sm:gap-4 px-2 pt-2 text-[11px]">
                {dashboardStats.regionRows.map((reg) => {
                  const isActiveRegion = selectedRegion === reg.region;
                  return (
                    <button
                      key={reg.region}
                      type="button"
                      onClick={() => {
                        setSelectedRegion(isActiveRegion ? 'all' : reg.region);
                        setCurrentPage(1);
                      }}
                      className={`flex-1 text-center truncate transition-colors ${
                        isActiveRegion
                          ? 'font-bold text-teal-800'
                          : 'font-medium text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {reg.short}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {hoveredRegionKey
                ? (() => {
                    const row = dashboardStats.regionRows.find((r) => r.region === hoveredRegionKey);
                    return row
                      ? `${row.region}: ${row.hospitalsCount} รพ. · วงเงิน ${(row.totalBudget / 1_000_000).toFixed(1)}M · ใช้ไป ${row.utilizationRate}%`
                      : 'คลิกที่แท่งกราฟเพื่อกรองดูรายภูมิภาค';
                  })()
                : 'คลิกที่แท่งกราฟเพื่อกรองข้อมูลตามภูมิภาค'}
            </span>
            <span className="tabular-nums font-medium text-slate-600">
              {dashboardStats.regionRows.filter((r) => r.hospitalsCount > 0).length} ภูมิภาคที่มีข้อมูล
            </span>
          </div>
        </div>
      </div>

      {/* 4.5 Embedded Visual Dashboards: (A) Selected Fiscal Year + Linked Billing, (B) PO & Memo, (C) Active vs Cancelled Hospitals */}
      <div className="space-y-5">
        {/* (A) Dashboard มูลค่าสัญญาเฉพาะปีงบที่เลือก (เชื่อมการวางบิล) */}
        <div className="bg-white p-4 rounded-lg border border-teal-200/80 border-t-2 border-t-teal-600 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-teal-100/80">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
                <CalendarRange className="w-4 h-4" />
              </span>
              <h2 className="text-sm font-bold text-teal-950">
                แดชบอร์ดมูลค่าสัญญา ปีงบประมาณ {selectedFiscalYear} (เชื่อมยอดใช้ไปจากการวางบิล)
              </h2>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setFiscalChartMode('contract_vs_billed');
                    setHoveredFySlice(null);
                  }}
                  className={`px-2.5 py-1 rounded font-semibold whitespace-nowrap transition-colors ${
                    fiscalChartMode === 'contract_vs_billed'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  มูลค่าสัญญา vs ยอดวางบิล
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFiscalChartMode('billing_source');
                    setHoveredFySlice(null);
                  }}
                  className={`px-2.5 py-1 rounded font-semibold whitespace-nowrap transition-colors ${
                    fiscalChartMode === 'billing_source'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  แยกแหล่งวางบิล
                </button>
              </div>

              {onOpenAnalyticsTab && (
                <button
                  type="button"
                  onClick={() => onOpenAnalyticsTab('fiscal')}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-900 flex items-center gap-0.5 whitespace-nowrap"
                >
                  <span>ดูตารางเชื่อมวางบิลราย รพ.</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            {/* Left (5 cols): Single-Year Donut + Contract & Billing Linkage Stats */}
            <div className="lg:col-span-5 flex flex-col sm:flex-row items-center gap-4">
              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 136 136" className="w-36 h-36 -rotate-90">
                  <circle cx="68" cy="68" r="48" fill="transparent" stroke="#f1f5f9" strokeWidth="18" />
                  {dashboardStats.fyDonut.arcs.map((arc, idx) => (
                    <circle
                      key={arc.label}
                      cx="68"
                      cy="68"
                      r="48"
                      fill="transparent"
                      stroke={arc.color}
                      strokeWidth={hoveredFySlice === idx ? 22 : 18}
                      strokeDasharray={arc.strokeDasharray}
                      strokeDashoffset={arc.strokeDashoffset}
                      className="transition-all duration-200 cursor-pointer"
                      style={{ opacity: hoveredFySlice === null || hoveredFySlice === idx ? 1 : 0.35 }}
                      onMouseEnter={() => setHoveredFySlice(idx)}
                      onMouseLeave={() => setHoveredFySlice(null)}
                      onClick={() => {
                        if (arc.filterKey === 'google_sheet' || arc.filterKey === 'manual') {
                          setSelectedBillingSource(
                            selectedBillingSource === arc.filterKey ? 'all' : arc.filterKey
                          );
                          setCurrentPage(1);
                        }
                      }}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
                  <span className="text-[10px] font-semibold text-slate-500 truncate max-w-[82px]">
                    {hoveredFySlice !== null
                      ? dashboardStats.fyDonut.arcs[hoveredFySlice]?.label
                      : `ปีงบ ${selectedFiscalYear}`}
                  </span>
                  <span className="text-base font-bold text-slate-900 font-mono tabular-nums leading-tight">
                    {hoveredFySlice !== null
                      ? `${((dashboardStats.fyDonut.arcs[hoveredFySlice]?.value || 0) / 1_000_000).toFixed(1)}M`
                      : `${(dashboardStats.fyDonut.total / 1_000_000).toFixed(1)}M`}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                    {hoveredFySlice !== null
                      ? `${dashboardStats.fyDonut.arcs[hoveredFySlice]?.percent.toFixed(1)}%`
                      : `${dashboardStats.totalInvoicesCount.toLocaleString()} บิล`}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2 text-xs">
                <div className="w-full p-2.5 rounded-md border border-teal-200 bg-teal-50/40">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      มูลค่าสัญญา ปีงบ {selectedFiscalYear}
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {(dashboardStats.fyContractValue / 1_000_000).toFixed(2)}M
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums">
                    <span>{dashboardStats.fyContractCount.toLocaleString()} สัญญา</span>
                    <span>คงเหลือ {(dashboardStats.fyRemainingBudget / 1_000_000).toFixed(2)}M</span>
                  </div>
                </div>

                <div className="w-full p-2.5 rounded-md border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      ใช้ไปจากวางบิล ปีงบ {selectedFiscalYear}
                    </span>
                    <span className="font-mono font-bold text-teal-700 tabular-nums">
                      {(dashboardStats.fyBilledAmount / 1_000_000).toFixed(2)}M
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>
                      สัดส่วน{' '}
                      {dashboardStats.fyContractValue > 0
                        ? `${((dashboardStats.fyBilledAmount / dashboardStats.fyContractValue) * 100).toFixed(1)}%`
                        : '0%'}
                    </span>
                    <span>{dashboardStats.totalTripsCount.toLocaleString()} Transaction</span>
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                  <span>Sheet {(dashboardStats.billedSheetTotal / 1_000_000).toFixed(2)}M</span>
                  <span>Manual {(dashboardStats.billedManualTotal / 1_000_000).toFixed(2)}M</span>
                  <span>{dashboardStats.totalInvoicesCount.toLocaleString()} บิล</span>
                </div>
              </div>
            </div>

            {/* Right (7 cols): Regional Column Bar Chart strictly for selectedFiscalYear */}
            <div className="lg:col-span-7 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-600">
                {fiscalChartMode === 'contract_vs_billed' ? (
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
                      มูลค่าสัญญา ปีงบ {selectedFiscalYear}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-teal-700" />
                      ยอดใช้ไปจากการวางบิล ปีงบ {selectedFiscalYear}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-teal-700" />
                      Google Sheet Sync (ปีงบ {selectedFiscalYear})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                      บันทึก Manual (ปีงบ {selectedFiscalYear})
                    </span>
                  </div>
                )}
                <span className="text-slate-500 font-mono tabular-nums">
                  {hoveredFyRegion
                    ? (() => {
                        const r = dashboardStats.regionRows.find((x) => x.region === hoveredFyRegion);
                        return r
                          ? `${r.short}: สัญญา=${(r.contractValTotal / 1_000_000).toFixed(1)}M · บิล=${(r.billedTotal / 1_000_000).toFixed(1)}M`
                          : '';
                      })()
                    : 'คลิกแท่งเพื่อกรองภูมิภาค'}
                </span>
              </div>

              <div className="relative h-36 flex items-end justify-between gap-2 sm:gap-4 px-2 pt-5 pb-1 border-b border-slate-200 bg-slate-50/40 rounded-t-lg">
                {dashboardStats.regionRows.map((reg) => {
                  const leftVal =
                    fiscalChartMode === 'contract_vs_billed' ? reg.contractValTotal : reg.sheetBilled;
                  const rightVal =
                    fiscalChartMode === 'contract_vs_billed' ? reg.billedTotal : reg.manualBilled;
                  const leftPct = Math.max(
                    leftVal > 0 ? 6 : 0,
                    Math.round((leftVal / dashboardStats.maxFyRegionVal) * 100)
                  );
                  const rightPct = Math.max(
                    rightVal > 0 ? 5 : 0,
                    Math.round((rightVal / dashboardStats.maxFyRegionVal) * 100)
                  );
                  const isActive = selectedRegion === reg.region;

                  return (
                    <button
                      key={reg.region}
                      type="button"
                      onClick={() => {
                        setSelectedRegion(isActive ? 'all' : reg.region);
                        setCurrentPage(1);
                      }}
                      onMouseEnter={() => setHoveredFyRegion(reg.region)}
                      onMouseLeave={() => setHoveredFyRegion(null)}
                      className={`flex-1 h-full flex flex-col items-center justify-end group rounded-t transition-colors px-1 ${
                        isActive ? 'bg-teal-50/80' : ''
                      }`}
                    >
                      <span className="text-[10px] font-bold text-slate-700 font-mono tabular-nums mb-1">
                        {((fiscalChartMode === 'contract_vs_billed' ? leftVal : leftVal + rightVal) / 1_000_000).toFixed(1)}M
                      </span>
                      <div className="w-full max-w-[42px] h-24 flex items-end justify-center gap-1">
                        <div
                          className={`w-1/2 rounded-t transition-all duration-300 ${
                            fiscalChartMode === 'contract_vs_billed'
                              ? 'bg-slate-300 group-hover:bg-slate-400'
                              : 'bg-teal-700 group-hover:bg-teal-600'
                          }`}
                          style={{ height: `${leftPct}%` }}
                        />
                        <div
                          className={`w-1/2 rounded-t transition-all duration-300 ${
                            fiscalChartMode === 'contract_vs_billed'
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

              <div className="flex items-center justify-between gap-2 sm:gap-4 px-2 text-[11px]">
                {dashboardStats.regionRows.map((reg) => (
                  <button
                    key={reg.region}
                    type="button"
                    onClick={() => {
                      setSelectedRegion(selectedRegion === reg.region ? 'all' : reg.region);
                      setCurrentPage(1);
                    }}
                    className={`flex-1 text-center truncate ${
                      selectedRegion === reg.region
                        ? 'font-bold text-teal-800'
                        : 'font-medium text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {reg.short}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* (B) & (C) Side-by-Side Visual Dashboards: PO & Memo (Left) + Active & Cancelled Hospitals (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* (B) Left (6 cols): Dashboard ใบสั่งจ้าง (PO) & บันทึกข้อความ */}
          <div className="lg:col-span-6 bg-white p-4 rounded-lg border border-sky-200/80 border-t-2 border-t-sky-600 shadow-2xs flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-sky-100/80">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-sky-700 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </span>
                <h2 className="text-sm font-bold text-slate-900">
                  แดชบอร์ดใบสั่งจ้าง (PO) &amp; บันทึกข้อความ
                </h2>
              </div>

              <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setProcWidgetMode('kind');
                    setHoveredProcSlice(null);
                  }}
                  className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                    procWidgetMode === 'kind'
                      ? 'bg-sky-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ประเภทเอกสาร
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProcWidgetMode('po_status');
                    setHoveredProcSlice(null);
                  }}
                  className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                    procWidgetMode === 'po_status'
                      ? 'bg-sky-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  สถานะ PO
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setSelectedDocKind(selectedDocKind === 'po' ? 'all' : 'po');
                  setCurrentPage(1);
                }}
                className={`text-left p-2.5 rounded-md border transition-colors ${
                  selectedDocKind === 'po'
                    ? 'border-sky-600 bg-sky-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="text-[11px] text-slate-500">ใบสั่งจ้าง (PO) ทั้งหมด</span>
                <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {dashboardStats.poCount.toLocaleString()} ฉบับ
                </div>
                <span className="text-[11px] font-mono text-sky-700 font-semibold tabular-nums">
                  มูลค่า {(dashboardStats.poAmountSum / 1_000_000).toFixed(1)}M บาท
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedDocKind(selectedDocKind === 'memo' ? 'all' : 'memo');
                  setCurrentPage(1);
                }}
                className={`text-left p-2.5 rounded-md border transition-colors ${
                  selectedDocKind === 'memo'
                    ? 'border-amber-600 bg-amber-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="text-[11px] text-slate-500">บันทึกข้อความ (Memo)</span>
                <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {dashboardStats.memoCount.toLocaleString()} ฉบับ
                </div>
                <span className="text-[11px] font-mono text-amber-700 font-semibold tabular-nums">
                  กรอบงบ {(dashboardStats.memoAmountSum / 1_000_000).toFixed(1)}M บาท
                </span>
              </button>
            </div>

            {/* Donut + Breakdown */}
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 136 136" className="w-32 h-32 -rotate-90">
                  <circle cx="68" cy="68" r="48" fill="transparent" stroke="#f1f5f9" strokeWidth="18" />
                  {dashboardStats.procDonut.arcs.map((arc, idx) => (
                    <circle
                      key={arc.label}
                      cx="68"
                      cy="68"
                      r="48"
                      fill="transparent"
                      stroke={arc.color}
                      strokeWidth={hoveredProcSlice === idx ? 21 : 18}
                      strokeDasharray={arc.strokeDasharray}
                      strokeDashoffset={arc.strokeDashoffset}
                      className="transition-all duration-200 cursor-pointer"
                      style={{ opacity: hoveredProcSlice === null || hoveredProcSlice === idx ? 1 : 0.35 }}
                      onMouseEnter={() => setHoveredProcSlice(idx)}
                      onMouseLeave={() => setHoveredProcSlice(null)}
                      onClick={() => {
                        if (
                          arc.filterKey === 'contract' ||
                          arc.filterKey === 'po' ||
                          arc.filterKey === 'memo'
                        ) {
                          setSelectedDocKind(
                            selectedDocKind === arc.filterKey ? 'all' : arc.filterKey
                          );
                          setCurrentPage(1);
                        }
                      }}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
                  <span className="text-[10px] font-semibold text-slate-500 truncate max-w-[78px]">
                    {hoveredProcSlice !== null
                      ? dashboardStats.procDonut.arcs[hoveredProcSlice]?.label
                      : 'รวม'}
                  </span>
                  <span className="text-base font-bold text-slate-900 font-mono tabular-nums">
                    {hoveredProcSlice !== null
                      ? dashboardStats.procDonut.arcs[hoveredProcSlice]?.value.toLocaleString()
                      : dashboardStats.procDonut.total.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2 text-xs">
                {dashboardStats.procDonut.arcs.map((arc, idx) => (
                  <div
                    key={arc.label}
                    onMouseEnter={() => setHoveredProcSlice(idx)}
                    onMouseLeave={() => setHoveredProcSlice(null)}
                    className="space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-700 flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: arc.color }}
                        />
                        {arc.label}
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {arc.value.toLocaleString()} ({arc.percent.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${arc.percent}%`, backgroundColor: arc.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>
                อนุมัติแล้ว: PO {dashboardStats.poIssuedCount + dashboardStats.poInstallmentCount} · บค.{' '}
                {dashboardStats.memoApprovedCount}
              </span>
              {onOpenAnalyticsTab && (
                <button
                  type="button"
                  onClick={() => onOpenAnalyticsTab('procurement')}
                  className="text-sky-700 hover:text-sky-900 font-semibold flex items-center gap-0.5"
                >
                  <span>เปิดทะเบียน PO &amp; บันทึกข้อความ</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* (C) Right (6 cols): Dashboard สถานะขึ้นระบบ (Active vs Non-Active) */}
          <div className="lg:col-span-6 bg-white p-4 rounded-lg border border-emerald-200/80 border-t-2 border-t-emerald-600 shadow-2xs flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-emerald-100/80">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </span>
                <h2 className="text-sm font-bold text-emerald-950">
                  สถานะขึ้นระบบ รพ. (Active vs Non-Active)
                </h2>
              </div>

              <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setSvcWidgetMode('status');
                    setHoveredSvcSlice(null);
                  }}
                  className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                    svcWidgetMode === 'status'
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ขึ้นระบบ vs ยังไม่ขึ้น
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSvcWidgetMode('reason');
                    setHoveredSvcSlice(null);
                  }}
                  className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                    svcWidgetMode === 'reason'
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  เอกสารอ้างอิง
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setSelectedServiceStatus(selectedServiceStatus === 'active' ? 'all' : 'active');
                  setCurrentPage(1);
                }}
                className={`text-left p-2.5 rounded-md border transition-colors ${
                  selectedServiceStatus === 'active'
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="text-[11px] text-slate-500">Active (ขึ้นระบบแล้ว)</span>
                <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
                  {dashboardStats.activeServiceCount.toLocaleString()} แห่ง
                </div>
                <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                  มี PO/บันทึก/สัญญา ({dashboardStats.totalCount > 0
                    ? `${((dashboardStats.activeServiceCount / dashboardStats.totalCount) * 100).toFixed(1)}%`
                    : '0%'})
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedServiceStatus(
                    selectedServiceStatus === 'cancelled' ? 'all' : 'cancelled'
                  );
                  setCurrentPage(1);
                }}
                className={`text-left p-2.5 rounded-md border transition-colors ${
                  selectedServiceStatus === 'cancelled'
                    ? 'border-rose-600 bg-rose-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="text-[11px] text-slate-500">Non-Active (ยังไม่ขึ้นระบบ)</span>
                <div className="text-lg font-bold text-rose-600 font-mono tabular-nums mt-0.5">
                  {dashboardStats.cancelledServiceCount.toLocaleString()} แห่ง
                </div>
                <span className="text-[11px] font-mono text-rose-600 tabular-nums">
                  ไม่มี PO/บันทึก/สัญญา ({dashboardStats.totalCount > 0
                    ? `${((dashboardStats.cancelledServiceCount / dashboardStats.totalCount) * 100).toFixed(1)}%`
                    : '0%'})
                </span>
              </button>
            </div>

            {/* Donut + Breakdown */}
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 136 136" className="w-32 h-32 -rotate-90">
                  <circle cx="68" cy="68" r="48" fill="transparent" stroke="#f1f5f9" strokeWidth="18" />
                  {dashboardStats.svcDonut.arcs.map((arc, idx) => (
                    <circle
                      key={arc.label}
                      cx="68"
                      cy="68"
                      r="48"
                      fill="transparent"
                      stroke={arc.color}
                      strokeWidth={hoveredSvcSlice === idx ? 21 : 18}
                      strokeDasharray={arc.strokeDasharray}
                      strokeDashoffset={arc.strokeDashoffset}
                      className="transition-all duration-200 cursor-pointer"
                      style={{ opacity: hoveredSvcSlice === null || hoveredSvcSlice === idx ? 1 : 0.35 }}
                      onMouseEnter={() => setHoveredSvcSlice(idx)}
                      onMouseLeave={() => setHoveredSvcSlice(null)}
                      onClick={() => {
                        if (arc.filterKey === 'active' || arc.filterKey === 'cancelled') {
                          setSelectedServiceStatus(
                            selectedServiceStatus === arc.filterKey ? 'all' : arc.filterKey
                          );
                          setCurrentPage(1);
                        }
                      }}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
                  <span className="text-[10px] font-semibold text-slate-500 truncate max-w-[78px]">
                    {hoveredSvcSlice !== null
                      ? dashboardStats.svcDonut.arcs[hoveredSvcSlice]?.label
                      : svcWidgetMode === 'status'
                      ? 'รพ. รวม'
                      : 'อ้างอิง'}
                  </span>
                  <span className="text-base font-bold text-slate-900 font-mono tabular-nums">
                    {hoveredSvcSlice !== null
                      ? dashboardStats.svcDonut.arcs[hoveredSvcSlice]?.value.toLocaleString()
                      : dashboardStats.totalCount.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2 text-xs">
                {dashboardStats.svcDonut.arcs.map((arc, idx) => (
                  <div
                    key={arc.label}
                    onMouseEnter={() => setHoveredSvcSlice(idx)}
                    onMouseLeave={() => setHoveredSvcSlice(null)}
                    className="space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-700 flex items-center gap-1.5 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: arc.color }}
                        />
                        <span className="truncate">{arc.label}</span>
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                        {arc.value.toLocaleString()} ({arc.percent.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${arc.percent}%`, backgroundColor: arc.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>คลิกการ์ดเพื่อกรอง Active / Non-Active</span>
              {onOpenAnalyticsTab && (
                <button
                  type="button"
                  onClick={() => onOpenAnalyticsTab('service_status')}
                  className="text-emerald-700 hover:text-emerald-900 font-semibold flex items-center gap-0.5"
                >
                  <span>ดูรายชื่อ Active &amp; Non-Active</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Mid Section: Regional Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Full Width Regional Matrix (12 cols) */}
        <div className="lg:col-span-12 bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-teal-600 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-teal-100/80">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </span>
                <h3 className="font-bold text-teal-950 text-sm">
                  สถานะวงเงินรายภูมิภาค
                </h3>
              </div>
              <span className="text-xs text-slate-500 font-medium tabular-nums">
                {dashboardStats.regionRows.filter((r) => r.hospitalsCount > 0).length} ภูมิภาค
              </span>
            </div>

            {/* Overall Distribution Bar */}
            <div className="space-y-1.5 mb-4 p-3 bg-slate-50 rounded-lg border border-slate-200/80">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-semibold text-slate-800">
                  สัดส่วนวงเงิน ({dashboardStats.totalCount.toLocaleString()} แห่ง)
                </span>
              </div>

              {/* Progress bar stack */}
              <div className="h-2.5 w-full bg-slate-200 rounded-full overflow-hidden flex">
                <div
                  style={{
                    width: `${dashboardStats.totalCount > 0 ? (dashboardStats.normalBudgetCount / dashboardStats.totalCount) * 100 : 0}%`,
                  }}
                  className="bg-emerald-500"
                  title={`ปกติ <80% (${dashboardStats.normalBudgetCount} รพ.)`}
                />
                <div
                  style={{
                    width: `${dashboardStats.totalCount > 0 ? (dashboardStats.warningCount / dashboardStats.totalCount) * 100 : 0}%`,
                  }}
                  className="bg-amber-500"
                  title={`ใกล้เต็ม 80-99% (${dashboardStats.warningCount} รพ.)`}
                />
                <div
                  style={{
                    width: `${dashboardStats.totalCount > 0 ? (dashboardStats.overCount / dashboardStats.totalCount) * 100 : 0}%`,
                  }}
                  className="bg-rose-500"
                  title={`เกินวงเงิน (${dashboardStats.overCount} รพ.)`}
                />
                <div
                  style={{
                    width: `${dashboardStats.totalCount > 0 ? (dashboardStats.monthlyCount / dashboardStats.totalCount) * 100 : 0}%`,
                  }}
                  className="bg-indigo-500"
                  title={`รายเดือน (${dashboardStats.monthlyCount} รพ.)`}
                />
              </div>

              {/* Legend */}
              <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 pt-1 tabular-nums">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  ปกติ &lt;80% ({dashboardStats.normalBudgetCount})
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  ใกล้เต็ม 80-99% ({dashboardStats.warningCount})
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                  เกินวงเงิน ({dashboardStats.overCount})
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                  รายเดือน ({dashboardStats.monthlyCount})
                </span>
              </div>
            </div>

            {/* Regional Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-teal-50/55 text-[11px] text-teal-950 border-b border-teal-200/70">
                  <tr>
                    <th className="py-2.5 px-2 font-semibold">ภูมิภาค</th>
                    <th className="py-2.5 text-center font-semibold">รพ.</th>
                    <th className="py-2.5 text-center font-semibold">สัญญา</th>
                    <th className="py-2.5 font-semibold pl-2">อัตราการใช้วงเงิน</th>
                    <th className="py-2.5 text-center font-semibold">เกินวงเงิน</th>
                    <th className="py-2.5 text-center font-semibold">ใกล้หมดอายุ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboardStats.regionRows.map((reg) => (
                    <tr 
                      key={reg.region} 
                      onClick={() => {
                        setSelectedRegion(selectedRegion === reg.region ? 'all' : reg.region);
                        setCurrentPage(1);
                      }}
                      className={`hover:bg-slate-50 cursor-pointer transition-colors ${
                        selectedRegion === reg.region ? 'bg-teal-50/70' : ''
                      }`}
                    >
                      <td className={`py-2.5 px-2 font-medium ${reg.isHighest ? 'text-rose-700 font-semibold' : 'text-slate-800'}`}>
                        {reg.region}
                      </td>
                      <td className="py-2.5 text-center text-slate-600 tabular-nums">
                        {reg.hospitalsCount}
                      </td>
                      <td className="py-2.5 text-center text-slate-600 tabular-nums">
                        {reg.contractsCount}
                      </td>
                      <td className="py-2.5 pl-2">
                        <div className="flex items-center gap-2">
                          <div className="w-28 bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${
                                reg.utilizationRate >= 90 
                                  ? 'bg-rose-500' 
                                  : reg.utilizationRate >= 80 
                                  ? 'bg-blue-600' 
                                  : 'bg-teal-500'
                              }`} 
                              style={{ width: `${Math.min(100, reg.utilizationRate)}%` }}
                            />
                          </div>
                          <span className={`font-semibold tabular-nums ${reg.isHighest ? 'text-rose-600' : 'text-slate-700'}`}>
                            {reg.utilizationRate}% {reg.isHighest && <span className="text-[10px] text-rose-600 font-bold">(สูงสุด)</span>}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                          reg.overBudgetCount > 0 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {reg.overBudgetCount}
                        </span>
                      </td>
                      <td className="py-2.5 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                          reg.expiringCount > 0 ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {reg.expiringCount}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="text-[11px]">
              เกณฑ์ &gt;90% ต้องเตรียมงบสำรอง
            </span>
            <div className="flex items-center gap-3">
              {currentRole.canImport && onOpenImportModal && (
                <button
                  type="button"
                  onClick={onOpenImportModal}
                  className="text-emerald-700 hover:text-emerald-800 font-semibold underline text-xs cursor-pointer"
                >
                  นำเข้า Excel (.xlsx)
                </button>
              )}
              <button 
                onClick={onOpenExportModal}
                className="text-teal-700 hover:text-teal-800 font-semibold underline text-xs cursor-pointer"
              >
                ส่งออก Data Sheet
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Bottom Section: High-Priority Hospital Watchlist */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 border-t-2 border-t-amber-500 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 border border-amber-200/80 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <h3 className="font-bold text-slate-900 text-sm">
              โรงพยาบาลกลุ่มเฝ้าระวัง
            </h3>
          </div>

          {/* Search Box & Segmented Filter Tabs */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="ค้นหา รพ., เลขสัญญา หรือ CUS..."
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md w-56 focus:outline-teal-600 focus:bg-white transition-all"
              />
            </div>

            <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 text-xs">
              <button
                onClick={() => {
                  setWatchlistFilter('all');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-all ${
                  watchlistFilter === 'all'
                    ? 'bg-teal-700 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ทั้งหมด
              </button>
              <button
                onClick={() => {
                  setWatchlistFilter('over');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-all ${
                  watchlistFilter === 'over'
                    ? 'bg-rose-600 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                เกินวงเงิน
              </button>
              <button
                onClick={() => {
                  setWatchlistFilter('expiring');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-all ${
                  watchlistFilter === 'expiring'
                    ? 'bg-amber-600 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                &lt;30 วัน
              </button>
              <button
                onClick={() => {
                  setWatchlistFilter('pending_doc');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-all ${
                  watchlistFilter === 'pending_doc'
                    ? 'bg-teal-700 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ค้างเอกสาร
              </button>
            </div>
          </div>
        </div>

        {/* Watchlist Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-teal-50/55 text-[11px] text-teal-950 border-b border-teal-200/70">
              <tr>
                <th className="py-2.5 px-3 font-semibold">รพ. / เลขสัญญา</th>
                <th className="py-2.5 px-3 font-semibold">ภูมิภาค &amp; ประเภท</th>
                <th className="py-2.5 px-3 font-semibold">วงเงิน &amp; อัตราการใช้</th>
                <th className="py-2.5 px-3 font-semibold">วงเงินคงเหลือ</th>
                <th className="py-2.5 px-3 font-semibold">วันสิ้นสุดสัญญา</th>
                <th className="py-2.5 px-3 font-semibold">สถานะนิติกรรม / อากร</th>
                <th className="py-2.5 px-3 font-semibold">AM ผู้ดูแล</th>
                <th className="py-2.5 px-3 text-right font-semibold">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedWatchlist.length > 0 ? (
                paginatedWatchlist.map((hosp) => (
                  <tr 
                    key={hosp.id}
                    className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                    onClick={() => onSelectHospital(hosp)}
                  >
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-slate-900 group-hover:text-teal-700 transition-colors">
                          {formatTableHospitalName(hosp.name)}
                        </span>
                        <span className="text-[10px] font-mono font-bold bg-slate-900 text-white px-1.5 py-0.2 rounded">
                          H:{hosp.hcode}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                        {hosp.cusCode} • {hosp.contractNumber}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="text-slate-800 font-medium">
                        {hosp.province} ({hosp.address.postalCode})
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[170px]" title={hosp.contractCategory}>
                        {hosp.contractCategory}
                      </div>
                    </td>

                    <td className="py-3 px-3 min-w-[150px]">
                      {hosp.contractBillingType === 'monthly_billing' ? (
                        <div>
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                            สัญญารายเดือน
                          </span>
                          <div className="text-[10px] text-slate-500 mt-1">
                            เก็บตาม Invoice รายเดือน
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-mono text-slate-700">
                              {hosp.spentBudget.toLocaleString()} / {hosp.totalBudget.toLocaleString()}
                            </span>
                            <span className={`font-bold ${
                              hosp.spentPercent >= 100 ? 'text-red-600' : hosp.spentPercent >= 80 ? 'text-amber-600' : 'text-emerald-600'
                            }`}>
                              {hosp.spentPercent}%
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${
                                hosp.spentPercent >= 100 ? 'bg-red-500' : hosp.spentPercent >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.min(100, hosp.spentPercent)}%` }}
                            />
                          </div>
                        </>
                      )}
                    </td>

                    <td className="py-3 px-3 font-mono font-medium">
                      {hosp.contractBillingType === 'monthly_billing' ? (
                        <span className="text-slate-500 text-xs font-sans">
                          รายเดือน (ไม่คำนวณวงเงิน)
                        </span>
                      ) : (
                        <>
                          <span className={hosp.remainingBudget < 0 ? 'text-red-600 font-bold' : 'text-slate-800'}>
                            {hosp.remainingBudget.toLocaleString()} บาท
                          </span>
                          {hosp.estimatedRunoutDays > 0 && hosp.estimatedRunoutDays < 30 && (
                            <div className="text-[10px] text-rose-600 font-sans font-bold">
                              เบิร์นหมดใน ~{hosp.estimatedRunoutDays} วัน
                            </div>
                          )}
                        </>
                      )}
                    </td>

                    <td className="py-3 px-3">
                      <div className="text-slate-800 font-medium">
                        {hosp.contractExpiryDate}
                      </div>
                      <div className={`text-[11px] font-semibold ${
                        hosp.daysUntilExpiry <= 30 ? 'text-rose-600' : 'text-slate-500'
                      }`}>
                        เหลือ {hosp.daysUntilExpiry} วัน
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium ${
                        hosp.legalStatus.includes('ค้าง') 
                          ? 'bg-rose-100 text-rose-800 font-bold' 
                          : hosp.legalStatus.includes('ปกติ') 
                          ? 'bg-emerald-100 text-emerald-800' 
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {hosp.legalStatus}
                      </span>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {hosp.stampDutyStatus}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-800">{hosp.amName}</div>
                      <div className="text-[10px] text-slate-500">{hosp.amPhone}</div>
                    </td>

                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {onEditHospital && (currentRole.isCentralAdmin || currentRole.allowedRegions.includes(hosp.region)) && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditHospital(hosp);
                            }}
                            className="px-2 py-1 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded hover:bg-teal-100 transition-colors shadow-2xs"
                            title="แก้ไขข้อมูล รพ."
                          >
                            แก้ไข
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectHospital(hosp);
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 transition-colors shadow-2xs"
                        >
                          ดูข้อมูล
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 text-xs">
                    ไม่พบข้อมูลโรงพยาบาลตามเงื่อนไขการค้นหา
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 pt-2">
          <span>
            แสดง {watchlistItems.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} -{' '}
            {Math.min(currentPage * pageSize, watchlistItems.length)} จาก {watchlistItems.length.toLocaleString()} รายการ
          </span>

          <div className="flex items-center gap-1 self-end sm:self-center">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-2.5 py-1 text-xs rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ก่อนหน้า
            </button>
            {Array.from({ length: totalPages }).map((_, idx) => (
              <button
                key={idx + 1}
                onClick={() => setCurrentPage(idx + 1)}
                className={`w-7 h-7 text-xs rounded border transition-colors ${
                  currentPage === idx + 1
                    ? 'bg-teal-700 text-white font-bold border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {idx + 1}
              </button>
            ))}
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 text-xs rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ถัดไป
            </button>
          </div>
        </div>
      </div>

      {/* 7. Bottom Banner: AM Task Pipeline */}
      <div className="bg-white p-4 rounded-xl border border-blue-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-blue-50/40 via-white to-sky-50/30">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <h4 className="font-bold text-slate-900 text-sm">
            สรุปงานติดตามสัญญา AM
          </h4>
        </div>

        {/* 4 Pipeline Stat Boxes */}
        <div className="flex items-center gap-2 sm:gap-4 flex-wrap">
          <div className="bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-2xs text-center min-w-[70px]">
            <p className="text-[10px] text-slate-500 font-medium">ต่อสัญญา</p>
            <p className="text-base font-bold text-slate-900 tabular-nums">12</p>
          </div>

          <div className="bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-2xs text-center min-w-[70px]">
            <p className="text-[10px] text-slate-500 font-medium">ตีตราสารค้าง</p>
            <p className="text-base font-bold text-amber-600 tabular-nums">5</p>
          </div>

          <div className="bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-2xs text-center min-w-[70px]">
            <p className="text-[10px] text-slate-500 font-medium">รอรับ PO</p>
            <p className="text-base font-bold text-slate-900 tabular-nums">8</p>
          </div>

          <div className="bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-2xs text-center min-w-[70px]">
            <p className="text-[10px] text-slate-500 font-medium">เสร็จสิ้น</p>
            <p className="text-base font-bold text-emerald-600 tabular-nums">42</p>
          </div>

          <button
            onClick={() => onNavigateToView('tasks')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm transition-all active:scale-95 whitespace-nowrap"
          >
            <span>เปิด Task Flow</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
