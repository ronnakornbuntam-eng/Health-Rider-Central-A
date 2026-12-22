import React, { useState, useMemo } from 'react';
import { 
  Search, 
  Building2, 
  MapPin, 
  FileText, 
  User, 
  Phone, 
  ChevronRight, 
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Filter, 
  Hospital, 
  Plus, 
  Edit3,
  Calendar,
  DollarSign,
  Download,
  Eye,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  SlidersHorizontal,
  Table as TableIcon,
  LayoutGrid,
  Landmark,
  ShieldCheck as ShieldIcon,
  Wallet,
  FileSpreadsheet,
  Trash2,
  Save,
  Loader2,
  Mail,
  X,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  HospitalContract,
  RoleConfig,
  formatTableHospitalName,
  isHospitalActiveOnSystem,
  hasHospitalPo,
  hasHospitalMemo,
  hasValidDocNumber,
} from '../data/contractsData';

export type QuickContractFilter = 'all' | 'has_po' | 'has_mou' | 'annual' | 'monthly' | 'has_bg';

export interface QuickContactUpdatePayload {
  address: HospitalContract['address'];
  amName: string;
  amPhone: string;
  amEmail: string;
}

interface HospitalDirectorySearchProps {
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  onSelectHospital: (hospital: HospitalContract) => void;
  onAddNewHospital: () => void;
  onEditHospital: (hospital: HospitalContract) => void;
  onQuickUpdateHospitalInfo?: (
    hospital: HospitalContract,
    updates: QuickContactUpdatePayload
  ) => void;
  onNavigateToFinance?: () => void;
  onOpenImportModal?: () => void;
  onOpenExportModal?: () => void;
  onClearAllHospitals?: () => void;
  onSaveHospitalsToCloud?: () => Promise<void> | void;
  isSavingHospitals?: boolean;
  isLoadingHospitals?: boolean;
  hasUnsavedChanges?: boolean;
  lastSavedLabel?: string | null;
}

export const HospitalDirectorySearch: React.FC<HospitalDirectorySearchProps> = ({
  hospitals,
  currentRole,
  onSelectHospital,
  onAddNewHospital,
  onEditHospital,
  onQuickUpdateHospitalInfo,
  onNavigateToFinance,
  onOpenImportModal,
  onOpenExportModal,
  onClearAllHospitals,
  onSaveHospitalsToCloud,
  isSavingHospitals = false,
  isLoadingHospitals = false,
  hasUnsavedChanges = false,
  lastSavedLabel = null,
}) => {
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);
  // Quick-fill Address & Responsible Person Modal state
  const [quickEditTarget, setQuickEditTarget] = useState<HospitalContract | null>(null);
  const [qeFullAddress, setQeFullAddress] = useState<string>('');
  const [qeSubdistrict, setQeSubdistrict] = useState<string>('');
  const [qeDistrict, setQeDistrict] = useState<string>('');
  const [qeProvince, setQeProvince] = useState<string>('');
  const [qePostalCode, setQePostalCode] = useState<string>('');
  const [qeAmName, setQeAmName] = useState<string>('');
  const [qeAmEmail, setQeAmEmail] = useState<string>('');
  const [qeAmPhone, setQeAmPhone] = useState<string>('');
  const [qeError, setQeError] = useState<string | null>(null);

  const cleanText = (v?: string) => (!v || v.trim() === '-' ? '' : v.trim());

  const openQuickEditModal = (hosp: HospitalContract) => {
    setQuickEditTarget(hosp);
    setQeFullAddress(cleanText(hosp.address?.fullAddress));
    setQeSubdistrict(cleanText(hosp.address?.subdistrict));
    setQeDistrict(cleanText(hosp.address?.district));
    setQeProvince(cleanText(hosp.address?.province || hosp.province));
    setQePostalCode(cleanText(hosp.address?.postalCode));
    setQeAmName(cleanText(hosp.amName));
    setQeAmEmail(cleanText(hosp.amEmail));
    setQeAmPhone(cleanText(hosp.amPhone));
    setQeError(null);
  };

  const handleQuickEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickEditTarget) return;
    setQeError(null);

    if (qeAmEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(qeAmEmail.trim())) {
      setQeError('รูปแบบ Email ของผู้รับผิดชอบไม่ถูกต้อง (เช่น name@company.com)');
      return;
    }

    const nextProvince = qeProvince.trim() || quickEditTarget.province || '-';
    const updates: QuickContactUpdatePayload = {
      address: {
        fullAddress:
          qeFullAddress.trim() ||
          (nextProvince !== '-' ? `จังหวัด${nextProvince}` : '-'),
        subdistrict: qeSubdistrict.trim() || '-',
        district: qeDistrict.trim() || '-',
        province: nextProvince,
        postalCode: qePostalCode.trim() || '-',
      },
      amName: qeAmName.trim() || quickEditTarget.amName || 'ส่วนกลาง',
      amPhone: qeAmPhone.trim() || '-',
      amEmail: qeAmEmail.trim() || '-',
    };

    if (onQuickUpdateHospitalInfo) {
      onQuickUpdateHospitalInfo(quickEditTarget, updates);
    } else {
      onEditHospital({
        ...quickEditTarget,
        province: nextProvince,
        address: updates.address,
        amName: updates.amName,
        amPhone: updates.amPhone,
        amEmail: updates.amEmail,
      });
    }
    setQuickEditTarget(null);
  };

  const hasCustomAddress = (hosp: HospitalContract) => {
    const addr = (hosp.address?.fullAddress || '').trim();
    if (!addr || addr === '-') return false;
    if (hosp.province && addr === `จังหวัด${hosp.province}`) return false;
    return true;
  };

  // Search and Filter states
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedHospitalType, setSelectedHospitalType] = useState<string>('all');
  const [selectedContractType, setSelectedContractType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const [quickFilter, setQuickFilter] = useState<QuickContractFilter>('all');

  // Pagination states (25 / 50 / 100 as requested)
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Unique lists for dropdowns
  const provinces = useMemo(() => {
    const set = new Set<string>();
    hospitals.forEach((h) => {
      if (h.province) set.add(h.province);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [hospitals]);

  // Quick filter counts based on scoped hospitals
  const scopedHospitals = useMemo(() => {
    return hospitals.filter((h) => currentRole.isCentralAdmin || currentRole.allowedRegions.includes(h.region));
  }, [hospitals, currentRole]);

  const quickFilterCounts = useMemo(() => {
    return {
      all: scopedHospitals.length,
      has_po: scopedHospitals.filter((h) => hasHospitalPo(h)).length,
      has_mou: scopedHospitals.filter(
        (h) =>
          hasHospitalMemo(h) ||
          hasValidDocNumber(h.documents.contractAgreement?.contractNumber) ||
          h.contractCategory.includes('ข้อตกลง') ||
          h.contractCategory.includes('สัญญา')
      ).length,
      annual: scopedHospitals.filter((h) => h.contractBillingType !== 'monthly_billing').length,
      monthly: scopedHospitals.filter((h) => h.contractBillingType === 'monthly_billing').length,
      has_bg: scopedHospitals.filter((h) => !!h.hasBankGuarantee).length,
    };
  }, [scopedHospitals]);

  // Main Filter Logic supporting:
  // - Partial string search across Hospital Name, Contract No, PO No, Province, Region, Hospital Type, Contract Category, AM Name
  // - Region filter (เหนือ, กลาง, ตะวันออก, ตะวันตก, อีสาน, ใต้)
  // - Hospital Type filter (ศูนย์, ทั่วไป, ชุมชน, อื่นๆ)
  // - Contract Type filter (รายปี, รายเดือน, อื่น ๆ)
  // - Contract Status filter (Active ขึ้นระบบ, Non-Active ยังไม่ขึ้นระบบ, ปกติ, ใกล้หมดอายุ, หมดอายุ, รายเดือน, รอตรวจสอบ)
  // - Quick filter: มีใบสั่งจ้าง (PO), มีบันทึกข้อตกลง, สัญญารายปี, สัญญารายเดือน, มีหนังสือค้ำประกัน (BG)
  // - Role-based scoping for AM
  const filteredHospitals = useMemo(() => {
    return hospitals.filter((h) => {
      // Role scope restriction for regional AMs
      if (!currentRole.isCentralAdmin && !currentRole.allowedRegions.includes(h.region)) {
        return false;
      }

      // Quick filter criteria (PO, MOU/Agreement, Annual, Monthly, Bank Guarantee BG)
      if (quickFilter !== 'all') {
        if (quickFilter === 'has_po') {
          if (!hasHospitalPo(h)) return false;
        } else if (quickFilter === 'has_mou') {
          if (
            !hasHospitalMemo(h) &&
            !hasValidDocNumber(h.documents.contractAgreement?.contractNumber) &&
            !h.contractCategory.includes('ข้อตกลง') &&
            !h.contractCategory.includes('สัญญา')
          ) {
            return false;
          }
        } else if (quickFilter === 'annual') {
          if (h.contractBillingType === 'monthly_billing') return false;
        } else if (quickFilter === 'monthly') {
          if (h.contractBillingType !== 'monthly_billing') return false;
        } else if (quickFilter === 'has_bg') {
          if (!h.hasBankGuarantee) return false;
        }
      }

      // Region filter
      if (selectedRegion !== 'all') {
        if (selectedRegion === 'อีสาน' && h.region !== 'ภาคตะวันออกเฉียงเหนือ') return false;
        if (selectedRegion === 'เหนือ' && h.region !== 'ภาคเหนือ') return false;
        if (selectedRegion === 'กลาง' && h.region !== 'ภาคกลาง') return false;
        if (selectedRegion === 'ตะวันออก' && h.region !== 'ภาคตะวันออก') return false;
        if (selectedRegion === 'ตะวันตก' && h.region !== 'ภาคตะวันตก') return false;
        if (selectedRegion === 'ใต้' && h.region !== 'ภาคใต้') return false;
      }

      // Hospital Type filter
      if (selectedHospitalType !== 'all') {
        if (selectedHospitalType === 'center' && !h.hospitalType.includes('ศูนย์')) return false;
        if (selectedHospitalType === 'general' && !h.hospitalType.includes('ทั่วไป')) return false;
        if (selectedHospitalType === 'community' && !h.hospitalType.includes('ชุมชน')) return false;
      }

      // Contract Type filter (รายปี vs รายเดือน vs อื่นๆ)
      if (selectedContractType !== 'all') {
        if (selectedContractType === 'annual' && h.contractBillingType === 'monthly_billing') return false;
        if (selectedContractType === 'monthly' && h.contractBillingType !== 'monthly_billing') return false;
        if (selectedContractType === 'other' && (h.contractBillingType === 'monthly_billing' || h.contractBillingType === 'annual_budget')) {
          if (!h.contractCategory.includes('อื่น') && !h.contractCategory.includes('MOU')) return false;
        }
      }

      // Contract Status filter (Active ขึ้นระบบ, Non-Active ยังไม่ขึ้นระบบ, ปกติ, ใกล้หมดอายุ, หมดอายุ, รายเดือน, รอตรวจสอบ)
      if (selectedStatus !== 'all') {
        if (selectedStatus === 'active_system' && !isHospitalActiveOnSystem(h)) return false;
        if (selectedStatus === 'non_active_system' && isHospitalActiveOnSystem(h)) return false;
        if (selectedStatus === 'normal' && (!isHospitalActiveOnSystem(h) || h.contractStatus !== 'มีผลบังคับใช้ (Active)' || h.contractBillingType === 'monthly_billing')) return false;
        if (selectedStatus === 'expiring' && (!isHospitalActiveOnSystem(h) || h.contractStatus !== 'ใกล้หมดอายุ')) return false;
        if (selectedStatus === 'expired' && (!isHospitalActiveOnSystem(h) || h.contractStatus !== 'สิ้นสุดสัญญา')) return false;
        if (selectedStatus === 'monthly' && (!isHospitalActiveOnSystem(h) || h.contractBillingType !== 'monthly_billing')) return false;
        if (selectedStatus === 'pending' && h.contractStatus !== 'รอตรวจสอบ') return false;
      }

      // Province filter
      if (selectedProvince !== 'all' && h.province !== selectedProvince) {
        return false;
      }

      // Partial substring search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = h.name.toLowerCase().includes(q);
        const matchHcode = h.hcode.toLowerCase().includes(q);
        const matchCus = (h.cusCode || '').toLowerCase().includes(q);
        const matchDistrict = (h.healthDistrict || '').toLowerCase().includes(q);
        const matchContract = h.contractNumber.toLowerCase().includes(q);
        const matchPo = h.documents.po.docNumber.toLowerCase().includes(q);
        const matchProvince = h.province.toLowerCase().includes(q);
        const matchRegion = h.region.toLowerCase().includes(q);
        const matchType = h.hospitalType.toLowerCase().includes(q);
        const matchCategory = h.contractCategory.toLowerCase().includes(q);
        const matchAm = h.amName.toLowerCase().includes(q);
        const matchAmEmail = (h.amEmail || '').toLowerCase().includes(q);
        const matchAmPhone = (h.amPhone || '').toLowerCase().includes(q);
        const matchAddress = h.address.fullAddress.toLowerCase().includes(q);
        const matchSubdistrict = (h.address.subdistrict || '').toLowerCase().includes(q);
        const matchAddrDistrict = (h.address.district || '').toLowerCase().includes(q);
        const matchPostal = h.address.postalCode.includes(q);
        const matchBg = h.bankGuarantee?.bgNumber?.toLowerCase().includes(q) || h.bankGuarantee?.bankName?.toLowerCase().includes(q);

        if (
          !matchName &&
          !matchHcode &&
          !matchCus &&
          !matchDistrict &&
          !matchContract &&
          !matchPo &&
          !matchProvince &&
          !matchRegion &&
          !matchType &&
          !matchCategory &&
          !matchAm &&
          !matchAmEmail &&
          !matchAmPhone &&
          !matchAddress &&
          !matchSubdistrict &&
          !matchAddrDistrict &&
          !matchPostal &&
          !matchBg
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    hospitals,
    searchQuery,
    quickFilter,
    selectedRegion,
    selectedHospitalType,
    selectedContractType,
    selectedStatus,
    selectedProvince,
    currentRole,
  ]);

  // Reset to page 1 whenever filters change
  const handleFilterChange = (setter: (val: any) => void, val: any) => {
    setter(val);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedRegion('all');
    setSelectedHospitalType('all');
    setSelectedContractType('all');
    setSelectedStatus('all');
    setSelectedProvince('all');
    setQuickFilter('all');
    setCurrentPage(1);
  };

  // Pagination calculations
  const totalItems = filteredHospitals.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedHospitals = filteredHospitals.slice(startIndex, endIndex);

  // Status Badge Helper:
  // Active (ขึ้นระบบ) vs Non-Active (ยังไม่ขึ้นระบบ)
  const renderStatusBadge = (hosp: HospitalContract) => {
    if (hosp.contractStatus === 'ยกเลิกบริการ') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-900 border border-rose-300">
          <span className="w-2 h-2 rounded-full bg-rose-600" />
          <span>ยกเลิกบริการ</span>
        </span>
      );
    }

    if (!isHospitalActiveOnSystem(hosp)) {
      return (
        <span
          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300"
          title="ยังไม่มีใบสั่งจ้าง บันทึกข้อความ และเลขที่สัญญา"
        >
          <span className="w-2 h-2 rounded-full bg-slate-400" />
          <span>Non-Active (ยังไม่ขึ้นระบบ)</span>
        </span>
      );
    }

    if (hosp.contractStatus === 'รอตรวจสอบ') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300">
          <span className="w-2 h-2 rounded-full bg-amber-500" />
          <span>Active · รอตรวจสอบ</span>
        </span>
      );
    }

    if (hosp.contractBillingType === 'monthly_billing') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-900 border border-blue-300">
          <span className="w-2 h-2 rounded-full bg-blue-600" />
          <span>Active (รายเดือน)</span>
        </span>
      );
    }

    if (hosp.contractStatus === 'สิ้นสุดสัญญา' || hosp.daysUntilExpiry <= 0) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-900 border border-red-300">
          <span className="w-2 h-2 rounded-full bg-red-600" />
          <span>Active (หมดอายุ)</span>
        </span>
      );
    }

    if (hosp.contractStatus === 'ใกล้หมดอายุ' || hosp.daysUntilExpiry <= 60) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-900 border border-yellow-300">
          <span className="w-2 h-2 rounded-full bg-yellow-500" />
          <span>Active (ใกล้หมดอายุ {hosp.daysUntilExpiry} วัน)</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300">
        <span className="w-2 h-2 rounded-full bg-emerald-600" />
        <span>Active (ขึ้นระบบ)</span>
      </span>
    );
  };

  // Region Badge helper
  const getRegionShort = (reg: string) => {
    if (reg.includes('ตะวันออกเฉียงเหนือ')) return 'อีสาน';
    if (reg.includes('เหนือ')) return 'เหนือ';
    if (reg.includes('กลาง')) return 'กลาง';
    if (reg.includes('ตะวันออก')) return 'ตะวันออก';
    if (reg.includes('ตะวันตก')) return 'ตะวันตก';
    if (reg.includes('ใต้')) return 'ใต้';
    return reg;
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 pb-10">
      {/* 1. Compact Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            {currentRole.isCentralAdmin && <ShieldIcon className="w-3.5 h-3.5 text-teal-700" />}
            <span>{currentRole.isCentralAdmin ? 'ทุกภูมิภาค' : currentRole.name}</span>
            <span>·</span>
            <strong className="text-slate-900 font-mono tabular-nums">{totalItems.toLocaleString()}</strong> แห่ง
          </span>
          {isLoadingHospitals ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-teal-700">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>กำลังซิงค์ข้อมูล...</span>
            </span>
          ) : hasUnsavedChanges ? (
            <span className="text-[11px] font-semibold text-amber-700">
              · มีข้อมูลที่รอการบันทึกถาวร
            </span>
          ) : lastSavedLabel ? (
            <span className="text-[11px] text-emerald-700">
              · บันทึกถาวรล่าสุด {lastSavedLabel}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium transition-all ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="มุมมองตาราง"
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ตาราง</span>
            </button>
            <button
              onClick={() => setViewMode('cards')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium transition-all ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="มุมมองการ์ด"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">การ์ด</span>
            </button>
          </div>

          {onNavigateToFinance && (
            <button
              onClick={onNavigateToFinance}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-teal-800 border border-teal-300 rounded-lg text-xs font-semibold shadow-2xs transition-all shrink-0 whitespace-nowrap"
            >
              <Wallet className="w-4 h-4 text-teal-700" />
              <span>การเงิน &amp; วงเงิน</span>
            </button>
          )}

          {(currentRole.canImport || currentRole.isCentralAdmin) && onSaveHospitalsToCloud && (
            <button
              type="button"
              disabled={isSavingHospitals}
              onClick={() => void onSaveHospitalsToCloud()}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-2xs transition-all shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60 border ${
                hasUnsavedChanges
                  ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700'
                  : 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-800'
              }`}
              title="บันทึกข้อมูลทะเบียนโรงพยาบาลทั้งหมดเข้าสู่ฐานข้อมูลถาวร"
            >
              {isSavingHospitals ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>{hasUnsavedChanges ? 'บันทึกข้อมูล (รอบันทึก)' : 'บันทึกข้อมูล'}</span>
                </>
              )}
            </button>
          )}

          {currentRole.canImport && onOpenImportModal && (
            <button
              type="button"
              onClick={onOpenImportModal}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-semibold shadow-2xs transition-all shrink-0 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>นำเข้า Excel</span>
            </button>
          )}

          {currentRole.canExport && onOpenExportModal && (
            <button
              type="button"
              onClick={onOpenExportModal}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-2xs transition-all shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>ส่งออก Excel</span>
            </button>
          )}

          {currentRole.canImport && onClearAllHospitals && hospitals.length > 0 && (
            confirmClearAll ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-300 text-xs shrink-0">
                <span className="text-rose-800 font-semibold whitespace-nowrap">ยืนยันลบเหลือ 0?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllHospitals();
                    setConfirmClearAll(false);
                  }}
                  className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                >
                  ลบทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold shadow-2xs transition-all shrink-0 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>ล้างข้อมูล (0)</span>
              </button>
            )
          )}

          <button
            onClick={onAddNewHospital}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-all active:scale-95 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่มโรงพยาบาล</span>
          </button>
        </div>
      </div>

      {/* 2. Search & Filter Panel */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleFilterChange(setSearchQuery, e.target.value)}
            placeholder="ค้นหาชื่อ รพ., H-Code, เลขสัญญา, จังหวัด, ที่อยู่, ผู้รับผิดชอบ, Email..."
            className="w-full pl-10 pr-20 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-teal-600 focus:bg-white transition-all shadow-inner"
          />
          {searchQuery && (
            <button
              onClick={() => handleFilterChange(setSearchQuery, '')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-700 font-semibold px-2 py-1 bg-slate-200 hover:bg-slate-300 rounded"
            >
              ล้าง
            </button>
          )}
        </div>

        {/* Filters Controls Row (Contract quick filters tucked into Dropdown) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs pt-1">
          {/* 1. ตัวกรองสัญญา (Dropdown) */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
              <Filter className="w-3 h-3 text-teal-700" />
              <span>ตัวกรองสัญญา:</span>
            </label>
            <select
              value={quickFilter}
              onChange={(e) => handleFilterChange(setQuickFilter, e.target.value as QuickContractFilter)}
              className={`w-full p-2 border rounded-md font-medium focus:outline-teal-600 transition-colors ${
                quickFilter !== 'all'
                  ? 'bg-teal-50 border-teal-400 text-teal-900 font-semibold'
                  : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              <option value="all">ทั้งหมด ({quickFilterCounts.all.toLocaleString()})</option>
              <option value="has_po">มีใบสั่งจ้าง (PO) ({quickFilterCounts.has_po.toLocaleString()})</option>
              <option value="has_mou">มีบันทึกข้อตกลง ({quickFilterCounts.has_mou.toLocaleString()})</option>
              <option value="annual">สัญญารายปี ({quickFilterCounts.annual.toLocaleString()})</option>
              <option value="monthly">สัญญารายเดือน ({quickFilterCounts.monthly.toLocaleString()})</option>
              <option value="has_bg">มีหนังสือค้ำประกัน (BG) ({quickFilterCounts.has_bg.toLocaleString()})</option>
            </select>
          </div>

          {/* 2. ภูมิภาค (Region) */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              ภูมิภาค:
            </label>
            <select
              value={selectedRegion}
              onChange={(e) => handleFilterChange(setSelectedRegion, e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-medium text-slate-800 focus:outline-teal-600"
            >
              <option value="all">ทุกภูมิภาค</option>
              <option value="เหนือ">ภาคเหนือ</option>
              <option value="กลาง">ภาคกลาง</option>
              <option value="อีสาน">ภาคอีสาน (ตะวันออกเฉียงเหนือ)</option>
              <option value="ตะวันออก">ภาคตะวันออก</option>
              <option value="ตะวันตก">ภาคตะวันตก</option>
              <option value="ใต้">ภาคใต้</option>
            </select>
          </div>

          {/* 3. ประเภทโรงพยาบาล (Hospital Type) */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              ประเภท รพ.:
            </label>
            <select
              value={selectedHospitalType}
              onChange={(e) => handleFilterChange(setSelectedHospitalType, e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-medium text-slate-800 focus:outline-teal-600"
            >
              <option value="all">ทุกประเภท รพ.</option>
              <option value="center">โรงพยาบาลศูนย์ (ระดับ A)</option>
              <option value="general">โรงพยาบาลทั่วไป (ระดับ S/M1)</option>
              <option value="community">โรงพยาบาลชุมชน (ระดับ M2/F)</option>
            </select>
          </div>

          {/* 4. ประเภทสัญญา (Contract Billing Type) */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              ประเภทสัญญา:
            </label>
            <select
              value={selectedContractType}
              onChange={(e) => handleFilterChange(setSelectedContractType, e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-medium text-slate-800 focus:outline-teal-600"
            >
              <option value="all">ทุกประเภทสัญญา</option>
              <option value="annual">สัญญารายปี (มีวงเงิน)</option>
              <option value="monthly">สัญญารายเดือน</option>
              <option value="other">อื่น ๆ / MOU</option>
            </select>
          </div>

          {/* 5. สถานะสัญญา (Contract Status) */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              สถานะสัญญา:
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => handleFilterChange(setSelectedStatus, e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-medium text-slate-800 focus:outline-teal-600"
            >
              <option value="all">ทุกสถานะ</option>
              <option value="active_system">Active (ขึ้นระบบแล้ว)</option>
              <option value="non_active_system">Non-Active (ยังไม่ขึ้นระบบ)</option>
              <option value="normal">ปกติ</option>
              <option value="expiring">ใกล้หมดอายุ (&lt;60 วัน)</option>
              <option value="expired">หมดอายุ</option>
              <option value="monthly">รายเดือน</option>
              <option value="pending">รอตรวจสอบ</option>
            </select>
          </div>

          {/* 6. กรองตามจังหวัด */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              จังหวัด:
            </label>
            <select
              value={selectedProvince}
              onChange={(e) => handleFilterChange(setSelectedProvince, e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-medium text-slate-800 focus:outline-teal-600"
            >
              <option value="all">ทุกจังหวัด ({provinces.length} จังหวัด)</option>
              {provinces.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Filter Summary & Total Count */}
        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-semibold text-slate-700">
              พบ <strong className="text-slate-900 tabular-nums">{totalItems.toLocaleString()}</strong> จาก {hospitals.length.toLocaleString()} แห่ง
            </span>
            <button
              onClick={handleResetFilters}
              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-md font-medium text-[11px] flex items-center gap-1 transition-all"
            >
              <RotateCcw className="w-3 h-3 text-slate-500" />
              <span>รีเซ็ตตัวกรอง</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-slate-500 text-[11px]">
            <span>แสดง</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-white border border-slate-300 rounded px-2 py-1 font-semibold text-slate-800"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span>รายการ</span>
          </div>
        </div>
      </div>

      {/* 3. Main Data Presentation: Table View (Requested as Primary Back Office View) */}
      {viewMode === 'table' ? (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-100/90 text-slate-700 font-bold border-b border-slate-200">
                  <th className="py-3 px-3.5 whitespace-nowrap">โรงพยาบาล / ที่อยู่ รพ.</th>
                  <th className="py-3 px-3 whitespace-nowrap">ผู้รับผิดชอบ / Email</th>
                  <th className="py-3 px-3 whitespace-nowrap">ภูมิภาค</th>
                  <th className="py-3 px-3 whitespace-nowrap">ประเภท รพ.</th>
                  <th className="py-3 px-3 whitespace-nowrap">ประเภทสัญญา</th>
                  <th className="py-3 px-3 whitespace-nowrap">เลขที่สัญญา</th>
                  <th className="py-3 px-3 whitespace-nowrap">เริ่มสัญญา</th>
                  <th className="py-3 px-3 whitespace-nowrap">สิ้นสุดสัญญา</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">วงเงินสัญญา</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">สถานะ</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">การจัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedHospitals.length > 0 ? (
                  paginatedHospitals.map((hosp) => {
                    const isMonthly = hosp.contractBillingType === 'monthly_billing';
                    const canManage =
                      currentRole.isCentralAdmin || currentRole.allowedRegions.includes(hosp.region);
                    const hasFullAddr = hasCustomAddress(hosp);
                    const hasEmail = Boolean(hosp.amEmail && hosp.amEmail.trim() !== '-');

                    return (
                      <tr
                        key={hosp.id}
                        onClick={() => onSelectHospital(hosp)}
                        className="hover:bg-teal-50/40 transition-colors cursor-pointer group"
                      >
                        {/* 1. โรงพยาบาล & ที่อยู่ รพ. */}
                        <td className="py-3 px-3.5 max-w-[260px]">
                          <div className="font-semibold text-slate-900 group-hover:text-teal-700 transition-colors flex items-center gap-1.5">
                            <span>{formatTableHospitalName(hosp.name)}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span className="bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded text-[10px] font-bold">
                              H:{hosp.hcode}
                            </span>
                            <span>•</span>
                            <span>{hosp.province}</span>
                            {hosp.healthDistrict && (
                              <>
                                <span>•</span>
                                <span className="text-teal-700 font-sans font-medium">{hosp.healthDistrict}</span>
                              </>
                            )}
                            {hosp.hasBankGuarantee && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold" title={`หนังสือค้ำประกัน ${hosp.bankGuarantee?.bankName || ''} วงเงิน ${hosp.bankGuarantee?.guaranteeAmount?.toLocaleString() || ''} บ.`}>
                                <Landmark className="w-2.5 h-2.5 text-amber-700" />
                                <span>BG {hosp.bankGuarantee?.guaranteeAmount ? `${(hosp.bankGuarantee.guaranteeAmount / 1000).toFixed(0)}k฿` : 'มี BG'}</span>
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-1 text-[11px]" onClick={(e) => e.stopPropagation()}>
                            <MapPin className={`w-3 h-3 shrink-0 ${hasFullAddr ? 'text-rose-600' : 'text-slate-400'}`} />
                            {hasFullAddr ? (
                              <span className="text-slate-600 truncate" title={hosp.address.fullAddress}>
                                {hosp.address.fullAddress}
                                {hosp.address.postalCode && hosp.address.postalCode !== '-' ? ` ${hosp.address.postalCode}` : ''}
                              </span>
                            ) : canManage ? (
                              <button
                                type="button"
                                onClick={() => openQuickEditModal(hosp)}
                                className="text-teal-700 hover:text-teal-900 hover:underline font-medium cursor-pointer"
                              >
                                + เติมที่อยู่ รพ.
                              </button>
                            ) : (
                              <span className="text-slate-400">ยังไม่ระบุที่อยู่</span>
                            )}
                          </div>
                        </td>

                        {/* 2. ผู้รับผิดชอบ / Email */}
                        <td className="py-3 px-3 max-w-[200px]" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5 font-medium text-slate-900">
                            <User className="w-3 h-3 text-teal-700 shrink-0" />
                            <span className="truncate">{hosp.amName || '-'}</span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 text-[11px]">
                            <Mail className={`w-3 h-3 shrink-0 ${hasEmail ? 'text-slate-500' : 'text-slate-400'}`} />
                            {hasEmail ? (
                              <span className="text-slate-600 font-mono truncate" title={hosp.amEmail}>
                                {hosp.amEmail}
                              </span>
                            ) : canManage ? (
                              <button
                                type="button"
                                onClick={() => openQuickEditModal(hosp)}
                                className="text-teal-700 hover:text-teal-900 hover:underline font-medium cursor-pointer"
                              >
                                + เติม Email ผู้รับผิดชอบ
                              </button>
                            ) : (
                              <span className="text-slate-400">ยังไม่ระบุ Email</span>
                            )}
                          </div>
                        </td>

                        {/* 3. ภูมิภาค */}
                        <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-700">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-semibold">
                            {getRegionShort(hosp.region)}
                          </span>
                        </td>

                        {/* 4. ประเภท รพ. */}
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                          {hosp.hospitalType.includes('ศูนย์') ? (
                            <span className="text-indigo-800 font-semibold">รพ.ศูนย์</span>
                          ) : hosp.hospitalType.includes('ทั่วไป') ? (
                            <span className="text-blue-800 font-semibold">รพ.ทั่วไป</span>
                          ) : (
                            <span className="text-slate-700 font-medium">รพ.ชุมชน</span>
                          )}
                        </td>

                        {/* 5. ประเภทสัญญา */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          {isMonthly ? (
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                              รายเดือน
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              รายปี
                            </span>
                          )}
                        </td>

                        {/* 6. เลขที่สัญญา / PO / บันทึก */}
                        <td className="py-3 px-3 whitespace-nowrap font-mono text-slate-700 font-medium">
                          <div>{hosp.contractNumber || '-'}</div>
                          <div className="text-[10px] text-slate-500">
                            PO: {hosp.documents?.po?.docNumber || '-'}
                            {hosp.documents?.memo?.docNumber ? ` · บค: ${hosp.documents.memo.docNumber}` : ''}
                          </div>
                        </td>

                        {/* 7. เริ่มสัญญา */}
                        <td className="py-3 px-3 whitespace-nowrap font-mono text-slate-600">
                          {hosp.contractStartDate || '-'}
                        </td>

                        {/* 8. สิ้นสุดสัญญา */}
                        <td className="py-3 px-3 whitespace-nowrap font-mono font-medium text-slate-800">
                          {hosp.contractExpiryDate || '-'}
                        </td>

                        {/* 9. วงเงิน */}
                        <td className="py-3 px-3.5 text-right whitespace-nowrap font-mono font-bold">
                          {isMonthly ? (
                            <span className="text-blue-700 text-xs font-semibold bg-blue-50 px-2 py-0.5 rounded">
                              รายเดือน
                            </span>
                          ) : (
                            <span className="text-slate-900 text-xs">
                              {hosp.totalBudget.toLocaleString()} ฿
                            </span>
                          )}
                        </td>

                        {/* 10. สถานะ */}
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          {renderStatusBadge(hosp)}
                        </td>

                        {/* 11. การจัดการ / ดูรายละเอียด */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => onSelectHospital(hosp)}
                              className="px-2.5 py-1 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-all shadow-2xs flex items-center gap-1 whitespace-nowrap"
                            >
                              <span>ดูข้อมูล</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>

                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openQuickEditModal(hosp)}
                                  className="px-2 py-1 text-xs font-medium text-teal-700 hover:text-teal-900 hover:bg-teal-50 rounded border border-teal-200 flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                  title="เติม/แก้ไขที่อยู่ รพ., ผู้รับผิดชอบ และ Email"
                                >
                                  <MapPin className="w-3 h-3" />
                                  <span className="hidden xl:inline">ที่อยู่/ผู้ดูแล</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditHospital(hosp)}
                                  className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded border border-slate-200 cursor-pointer"
                                  title="แก้ไขข้อมูลสัญญาทั้งหมด"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-slate-400 text-xs">
                      ไม่พบข้อมูลโรงพยาบาลตามเงื่อนไขการค้นหา
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Alternative Card View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {paginatedHospitals.map((hosp) => {
            const isMonthly = hosp.contractBillingType === 'monthly_billing';
            const canManage =
              currentRole.isCentralAdmin || currentRole.allowedRegions.includes(hosp.region);
            const hasFullAddr = hasCustomAddress(hosp);
            const hasEmail = Boolean(hosp.amEmail && hosp.amEmail.trim() !== '-');

            return (
              <div
                key={hosp.id}
                onClick={() => onSelectHospital(hosp)}
                className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs hover:border-teal-500 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-1.5">
                    <div>
                      <h3 className="font-bold text-slate-900 group-hover:text-teal-700 transition-colors text-sm">
                        {hosp.name}
                      </h3>
                      <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1 mt-0.5 flex-wrap">
                        <span className="font-bold text-slate-700 bg-slate-100 px-1 rounded">
                          H:{hosp.hcode}
                        </span>
                        <span>•</span>
                        <span>{hosp.province} ({getRegionShort(hosp.region)})</span>
                        {hosp.healthDistrict && (
                          <span className="font-sans text-teal-700 font-medium">· {hosp.healthDistrict}</span>
                        )}
                      </div>
                    </div>
                    {renderStatusBadge(hosp)}
                  </div>

                  <div className="p-2.5 bg-slate-50 rounded-lg text-xs space-y-1 border border-slate-100">
                    <div className="flex justify-between">
                      <span className="text-slate-500">เลขที่สัญญา:</span>
                      <span className="font-mono font-semibold text-slate-800">{hosp.contractNumber}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">ประเภทสัญญา:</span>
                      <span className="font-bold text-slate-800">
                        {isMonthly ? 'รายเดือน' : 'รายปี (มีวงเงิน)'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">วงเงินสัญญา:</span>
                      <span className="font-mono font-bold text-teal-800">
                        {isMonthly ? 'รายเดือน (ตาม Invoice)' : `${hosp.totalBudget.toLocaleString()} ฿`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">วันสิ้นสุดสัญญา:</span>
                      <span className="font-mono text-slate-700">{hosp.contractExpiryDate}</span>
                    </div>
                    <div className="pt-1 border-t border-slate-200/60 space-y-1">
                      <div className="flex items-start gap-1.5 text-[11px] text-slate-600">
                        <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">
                          {hasFullAddr
                            ? `${hosp.address.fullAddress}${hosp.address.postalCode && hosp.address.postalCode !== '-' ? ` ${hosp.address.postalCode}` : ''}`
                            : 'ยังไม่ระบุที่อยู่ รพ.'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-700">
                        <User className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        <span className="font-semibold truncate">{hosp.amName || '-'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                        <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="font-mono truncate">
                          {hasEmail ? hosp.amEmail : 'ยังไม่ระบุ Email ผู้รับผิดชอบ'}
                        </span>
                      </div>
                    </div>
                    {hosp.hasBankGuarantee && (
                      <div className="flex justify-between pt-1 border-t border-slate-200/60 text-amber-900 font-medium">
                        <span className="flex items-center gap-1 text-[11px]">
                          <Landmark className="w-3 h-3 text-amber-700" />
                          <span>หนังสือค้ำประกัน (BG):</span>
                        </span>
                        <span className="font-mono font-bold text-amber-800 text-[11px]">
                          {hosp.bankGuarantee?.guaranteeAmount?.toLocaleString()} ฿ (5%)
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs" onClick={(e) => e.stopPropagation()}>
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() => openQuickEditModal(hosp)}
                      className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>เติมที่อยู่ / ผู้รับผิดชอบ</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500 truncate">
                      ผู้ดูแล: <strong>{hosp.amName}</strong>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectHospital(hosp)}
                    className="font-semibold text-teal-700 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform whitespace-nowrap"
                  >
                    <span>ดูรายละเอียด</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Pagination Controls Bar (Scale to 927+ Hospitals: 25 / 50 / 100 per page) */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="text-slate-600 font-medium">
          แสดงรายการที่ <strong>{totalItems > 0 ? startIndex + 1 : 0}</strong> - <strong>{endIndex}</strong> จากทั้งหมด <strong>{totalItems.toLocaleString()}</strong> แห่ง
        </div>

        {/* Page buttons */}
        <div className="flex items-center gap-1 justify-center">
          {/* First Page */}
          <button
            onClick={() => setCurrentPage(1)}
            disabled={safeCurrentPage <= 1}
            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            title="หน้าแรก"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>

          {/* Previous Page */}
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={safeCurrentPage <= 1}
            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            title="หน้าก่อนหน้า"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Page numbers window */}
          <div className="flex items-center gap-1 px-1">
            {(() => {
              const pages: number[] = [];
              const maxButtons = 5;
              let start = Math.max(1, safeCurrentPage - 2);
              let end = Math.min(totalPages, start + maxButtons - 1);
              if (end - start < maxButtons - 1) {
                start = Math.max(1, end - maxButtons + 1);
              }

              for (let i = start; i <= end; i++) {
                pages.push(i);
              }

              return pages.map((pageNum) => (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-8 h-8 rounded text-xs font-semibold transition-all ${
                    safeCurrentPage === pageNum
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {pageNum}
                </button>
              ));
            })()}
          </div>

          {/* Next Page */}
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={safeCurrentPage >= totalPages}
            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            title="หน้าถัดไป"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* Last Page */}
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={safeCurrentPage >= totalPages}
            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            title="หน้าสุดท้าย"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>

          <span className="text-slate-400 ml-2 font-mono text-[11px]">
            หน้า {safeCurrentPage} / {totalPages}
          </span>
        </div>
      </div>

      {/* Quick-Fill Modal: ที่อยู่ รพ., ผู้รับผิดชอบ และ Email */}
      {quickEditTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setQuickEditTarget(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-xl w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 bg-white border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-slate-900">
                    เติมที่อยู่ รพ. และข้อมูลผู้รับผิดชอบ
                  </h3>
                  <p className="text-xs text-slate-500">
                    {quickEditTarget.name} (H:{quickEditTarget.hcode} · {quickEditTarget.province})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickEditTarget(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickEditSubmit} className="p-5 space-y-4 text-xs">
              {qeError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{qeError}</span>
                </div>
              )}

              {/* ที่อยู่ รพ. */}
              <div className="space-y-2.5">
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 border-b border-slate-100 pb-1.5">
                  <MapPin className="w-3.5 h-3.5 text-rose-600" />
                  <span>ที่อยู่โรงพยาบาล</span>
                </h4>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ที่อยู่ รพ. (เลขที่, หมู่, ถนน)
                  </label>
                  <textarea
                    rows={2}
                    value={qeFullAddress}
                    onChange={(e) => setQeFullAddress(e.target.value)}
                    placeholder="เช่น 84 หมู่ที่ 1 ถนนเทศบาล 4 ตำบลขลุง อำเภอขลุง จังหวัดจันทบุรี 22110"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg focus:outline-teal-600 focus:bg-white"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ตำบล/แขวง</label>
                    <input
                      type="text"
                      value={qeSubdistrict}
                      onChange={(e) => setQeSubdistrict(e.target.value)}
                      placeholder="ตำบล/แขวง"
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md focus:outline-teal-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">อำเภอ/เขต</label>
                    <input
                      type="text"
                      value={qeDistrict}
                      onChange={(e) => setQeDistrict(e.target.value)}
                      placeholder="อำเภอ/เขต"
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md focus:outline-teal-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">จังหวัด</label>
                    <input
                      type="text"
                      value={qeProvince}
                      onChange={(e) => setQeProvince(e.target.value)}
                      placeholder="จังหวัด"
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md focus:outline-teal-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">รหัสไปรษณีย์</label>
                    <input
                      type="text"
                      value={qePostalCode}
                      onChange={(e) => setQePostalCode(e.target.value)}
                      placeholder="เช่น 10100"
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-mono font-bold text-teal-800 focus:outline-teal-600 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* ผู้รับผิดชอบ & Email */}
              <div className="space-y-2.5 p-3.5 bg-teal-50/40 rounded-xl border border-teal-200/80">
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-teal-700" />
                  <span>ผู้รับผิดชอบ &amp; Email</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      ผู้รับผิดชอบ (AM)
                    </label>
                    <input
                      type="text"
                      value={qeAmName}
                      onChange={(e) => setQeAmName(e.target.value)}
                      placeholder="เช่น คุณสมชาย ใจดี"
                      className="w-full p-2 bg-white border border-slate-300 rounded-md focus:outline-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Email ของผู้รับผิดชอบ
                    </label>
                    <input
                      type="email"
                      value={qeAmEmail}
                      onChange={(e) => setQeAmEmail(e.target.value)}
                      placeholder="เช่น name@company.com"
                      className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono focus:outline-teal-600"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    เบอร์โทรผู้รับผิดชอบ (ถ้ามี)
                  </label>
                  <input
                    type="tel"
                    value={qeAmPhone}
                    onChange={(e) => setQeAmPhone(e.target.value)}
                    placeholder="เช่น 081-234-5678"
                    className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono focus:outline-teal-600"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickEditTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-4 h-4" />
                  <span>{currentRole.isCentralAdmin ? 'บันทึกข้อมูล' : 'ส่งคำขอแก้ไข'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
