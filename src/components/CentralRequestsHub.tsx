import React, { useState, useMemo } from 'react';
import {
  Inbox,
  FileText,
  Mail,
  Building2,
  Search,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Download,
  Loader2,
  Layers,
  ListFilter,
  History,
  RotateCcw,
} from 'lucide-react';
import {
  HospitalContract,
  RoleConfig,
  PendingChangeRequest,
  DocumentDispatchRequest,
  formatTableHospitalName,
} from '../data/contractsData';
import { QuotationFirestoreRecord } from '../firebase';
import {
  computeQuotationPricing,
  formatThaiCurrency,
  generateQuotationPdfBytes,
} from '../utils/quotationPdf';
import { ViewType } from './Sidebar';

export type UnifiedRequestCategory = 'all' | 'doc_request' | 'hospital_update' | 'quotation';
export type HubTabMode = 'open' | 'history';
export type HubViewMode = 'by_hospital' | 'flat_list';

interface CentralRequestsHubProps {
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  pendingHospitalRequests: PendingChangeRequest[];
  documentRequests: DocumentDispatchRequest[];
  quotations: QuotationFirestoreRecord[];
  quotationsLoading: boolean;
  quotationsError: string | null;
  onSelectHospital: (hospital: HospitalContract) => void;
  onNavigateToView: (view: ViewType) => void;
  onOpenDocRequest: (requestId: string) => void;
  onOpenHospitalReview: (requestId?: string) => void;
  onOpenQuotationInGenerator: (quotationId: string) => void;
  onNotify?: (message: string) => void;
}

interface UnifiedItem {
  uid: string;
  category: 'doc_request' | 'hospital_update' | 'quotation';
  isOpen: boolean;
  hospitalKey: string;
  hospitalName: string;
  hcode: string;
  region: string;
  referenceCode: string;
  title: string;
  summaryLine: string;
  requesterLabel: string;
  timestampLabel: string;
  completedByLabel?: string;
  completedAtLabel?: string;
  completionDetail?: string;
  statusLabel: string;
  statusTone: 'pending' | 'progress' | 'done' | 'rejected';
  docReq?: DocumentDispatchRequest;
  hospReq?: PendingChangeRequest;
  quotationReq?: QuotationFirestoreRecord;
}

interface HospitalStoryGroup {
  hospitalKey: string;
  hospitalName: string;
  hcode: string;
  region: string;
  items: UnifiedItem[];
  openCount: number;
}

const DOC_TYPE_LABELS: Record<DocumentDispatchRequest['requestType'], string> = {
  contract_and_po: 'ขอลงนามสัญญา + PO',
  po_signing: 'ขอลงนามใบสั่งจ้าง (PO)',
  contract_signing: 'ขอลงนามสัญญาจ้างหลัก',
  company_docs_only: 'ขอชุดเอกสารบริษัท',
  stamp_duty_only: 'ขออากรแสตมป์',
  bg_request: 'ขอออกหนังสือค้ำประกัน (BG)',
};

const DOC_STATUS_LABELS: Record<DocumentDispatchRequest['status'], string> = {
  requested: 'รอส่วนกลางรับเรื่อง',
  signing: 'กำลังลงนาม & เตรียมเอกสาร',
  ready_to_ship: 'ลงนามครบ · พร้อมจัดส่ง',
  shipped: 'จัดส่ง / ส่งมอบแล้ว',
};

function getCategoryLabel(cat: UnifiedItem['category']): string {
  if (cat === 'doc_request') return 'ขอเอกสาร · BG · อากร';
  if (cat === 'hospital_update') return 'เพิ่ม / แก้ไขข้อมูล รพ.';
  return 'ใบเสนอราคา (QT PDF)';
}

function getToneTextClass(tone: UnifiedItem['statusTone']): string {
  if (tone === 'done') return 'text-emerald-700';
  if (tone === 'rejected') return 'text-rose-700';
  if (tone === 'progress') return 'text-blue-700';
  return 'text-amber-700';
}

export const CentralRequestsHub: React.FC<CentralRequestsHubProps> = ({
  hospitals,
  currentRole,
  pendingHospitalRequests,
  documentRequests,
  quotations,
  quotationsLoading,
  quotationsError,
  onSelectHospital,
  onNavigateToView,
  onOpenDocRequest,
  onOpenHospitalReview,
  onOpenQuotationInGenerator,
  onNotify,
}) => {
  const isCentral = currentRole.isCentralAdmin;

  const [hubTab, setHubTab] = useState<HubTabMode>('open');
  const [viewMode, setViewMode] = useState<HubViewMode>('by_hospital');
  const [categoryFilter, setCategoryFilter] = useState<UnifiedRequestCategory>('all');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [selectedHospitalKey, setSelectedHospitalKey] = useState<string>('');
  const [selectedItemUid, setSelectedItemUid] = useState<string>('');
  const [downloadingQtId, setDownloadingQtId] = useState<string | null>(null);

  const allUnifiedItems = useMemo<UnifiedItem[]>(() => {
    const items: UnifiedItem[] = [];

    for (const req of documentRequests) {
      if (!isCentral && !currentRole.allowedRegions.includes(req.region)) continue;
      const isOpen = req.status !== 'shipped';
      const tone: UnifiedItem['statusTone'] =
        req.status === 'shipped' ? 'done' : req.status === 'requested' ? 'pending' : 'progress';

      const extras: string[] = [];
      if (req.bgRequest?.required) extras.push(`BG ${req.bgRequest.guaranteeAmount.toLocaleString()} บ.`);
      if (req.stampDutyRequest?.required) extras.push(`อากร ${req.stampDutyRequest.totalStampAmount.toLocaleString()} บ.`);
      extras.push(req.deliveryMode === 'digital_only' ? 'ส่งไฟล์ดิจิทัล' : 'ส่งไปรษณีย์');

      const deliveryDetail =
        req.deliveryMode === 'digital_only'
          ? `ส่งไฟล์ทางอีเมล ${req.digitalRecipientEmail || '-'}`
          : req.trackingNumber
          ? `${req.courierName || 'พัสดุ'} (${req.trackingNumber})`
          : req.courierName || 'ส่งมอบเรียบร้อย';

      items.push({
        uid: `doc:${req.id}`,
        category: 'doc_request',
        isOpen,
        hospitalKey: (req.hcode || req.hospitalName).trim(),
        hospitalName: req.hospitalName,
        hcode: req.hcode || '-',
        region: req.region,
        referenceCode: req.requestNumber,
        title: DOC_TYPE_LABELS[req.requestType],
        summaryLine: extras.join(' · '),
        requesterLabel: req.requesterName,
        timestampLabel: req.requestedAt,
        completedByLabel: req.shippedBy || req.signedBy || 'ส่วนกลาง',
        completedAtLabel: req.shippedAt || req.signedAt || req.requestedAt,
        completionDetail: deliveryDetail,
        statusLabel: DOC_STATUS_LABELS[req.status],
        statusTone: tone,
        docReq: req,
      });
    }

    for (const req of pendingHospitalRequests) {
      if (!isCentral && !currentRole.allowedRegions.includes(req.region)) continue;
      const isOpen = req.status === 'pending' || req.status === 'revision_requested';
      const tone: UnifiedItem['statusTone'] =
        req.status === 'approved' ? 'done' : req.status === 'pending' ? 'pending' : 'rejected';

      const budgetLine =
        req.proposedData.contractBillingType === 'monthly_billing'
          ? 'สัญญารายเดือน'
          : `วงเงิน ${req.proposedData.totalBudget.toLocaleString()} บาท`;

      items.push({
        uid: `hosp:${req.id}`,
        category: 'hospital_update',
        isOpen,
        hospitalKey: (req.hcode || req.hospitalName).trim(),
        hospitalName: req.hospitalName,
        hcode: req.hcode || '-',
        region: req.region,
        referenceCode: req.proposedData.contractNumber || req.hcode,
        title:
          req.requestType === 'new_hospital'
            ? 'ขอเพิ่มโรงพยาบาลใหม่เข้าระบบ'
            : 'ขอแก้ไขข้อมูลสัญญา / วงเงิน',
        summaryLine: `${budgetLine} · สัญญา ${req.proposedData.contractNumber || '-'}`,
        requesterLabel: req.proposerName,
        timestampLabel: req.submittedAt,
        completedByLabel: req.reviewedBy || 'ส่วนกลาง',
        completedAtLabel: req.reviewedAt || req.submittedAt,
        completionDetail: req.reviewNotes || `${budgetLine} · สัญญา ${req.proposedData.contractNumber || '-'}`,
        statusLabel:
          req.status === 'pending'
            ? 'รอส่วนกลางตรวจสอบและอนุมัติ'
            : req.status === 'approved'
            ? 'อนุมัติอัปเดตแล้ว'
            : req.status === 'rejected'
            ? 'ไม่อนุมัติ'
            : 'ส่งกลับให้ AM แก้ไข',
        statusTone: tone,
        hospReq: req,
      });
    }

    for (const qt of quotations) {
      if (!isCentral && !currentRole.allowedRegions.includes(qt.region)) continue;
      const matchedHosp = hospitals.find(
        (h) => h.name.trim() === qt.formData.hospitalName.trim()
      );
      const hospName = qt.formData.hospitalName || 'ไม่ระบุโรงพยาบาล';
      const qtPricing = computeQuotationPricing(qt.formData);
      const isOpen = qt.status !== 'approved';
      const tone: UnifiedItem['statusTone'] =
        qt.status === 'approved'
          ? 'done'
          : qt.status === 'pending_approval'
          ? 'pending'
          : 'rejected';

      items.push({
        uid: `qt:${qt.id}`,
        category: 'quotation',
        isOpen,
        hospitalKey: (matchedHosp?.hcode || hospName).trim(),
        hospitalName: hospName,
        hcode: matchedHosp?.hcode || '-',
        region: qt.region,
        referenceCode: qt.quotationNumber,
        title: `ใบเสนอราคา ${qt.quotationNumber}`,
        summaryLine: `ยอดรวม ${formatThaiCurrency(qtPricing.grandTotalNum)} บาท · ${qt.formData.serviceName}`,
        requesterLabel: qt.createdByName,
        timestampLabel: qt.approvedAtLabel || qt.formData.issueDate || 'รอดำเนินการ',
        completedByLabel: qt.centralApproverName || qt.centralPreparerName || 'ส่วนกลาง',
        completedAtLabel: qt.approvedAtLabel || qt.formData.issueDate || '-',
        completionDetail: `ยอดรวม ${formatThaiCurrency(qtPricing.grandTotalNum)} บาท · ${qt.formData.serviceName}`,
        statusLabel:
          qt.status === 'approved'
            ? 'อนุมัติแล้ว (พร้อม Download)'
            : qt.status === 'revision_requested'
            ? 'ส่งกลับให้ AM แก้ไข'
            : 'รอส่วนกลางกด Approve',
        statusTone: tone,
        quotationReq: qt,
      });
    }

    return items.sort((a, b) => {
      if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
      if (a.statusTone === 'pending' && b.statusTone !== 'pending') return -1;
      if (b.statusTone === 'pending' && a.statusTone !== 'pending') return 1;
      return 0;
    });
  }, [documentRequests, pendingHospitalRequests, quotations, hospitals, isCentral, currentRole]);

  const counts = useMemo(() => {
    let openTotal = 0;
    let docOpen = 0;
    let hospOpen = 0;
    let qtOpen = 0;

    let closedTotal = 0;
    let docClosed = 0;
    let hospClosed = 0;
    let qtClosed = 0;

    for (const item of allUnifiedItems) {
      if (item.isOpen) {
        openTotal++;
        if (item.category === 'doc_request') docOpen++;
        else if (item.category === 'hospital_update') hospOpen++;
        else if (item.category === 'quotation') qtOpen++;
      } else {
        closedTotal++;
        if (item.category === 'doc_request') docClosed++;
        else if (item.category === 'hospital_update') hospClosed++;
        else if (item.category === 'quotation') qtClosed++;
      }
    }
    return {
      openTotal,
      docOpen,
      hospOpen,
      qtOpen,
      closedTotal,
      docClosed,
      hospClosed,
      qtClosed,
    };
  }, [allUnifiedItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allUnifiedItems.filter((item) => {
      if (hubTab === 'open' && !item.isOpen) return false;
      if (hubTab === 'history' && item.isOpen) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (regionFilter !== 'all' && item.region !== regionFilter) return false;
      if (q) {
        const hay = `${item.hospitalName} ${item.hcode} ${item.referenceCode} ${item.title} ${item.requesterLabel} ${item.completedByLabel || ''} ${item.region} ${item.completionDetail || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allUnifiedItems, hubTab, categoryFilter, regionFilter, searchQuery]);

  const hospitalGroups = useMemo<HospitalStoryGroup[]>(() => {
    const map = new Map<string, HospitalStoryGroup>();
    for (const item of filteredItems) {
      const existing = map.get(item.hospitalKey);
      if (existing) {
        existing.items.push(item);
        if (item.isOpen) existing.openCount++;
      } else {
        map.set(item.hospitalKey, {
          hospitalKey: item.hospitalKey,
          hospitalName: item.hospitalName,
          hcode: item.hcode,
          region: item.region,
          items: [item],
          openCount: item.isOpen ? 1 : 0,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.openCount - a.openCount || b.items.length - a.items.length
    );
  }, [filteredItems]);

  const activeHospitalGroup = useMemo(() => {
    if (hospitalGroups.length === 0) return null;
    return hospitalGroups.find((g) => g.hospitalKey === selectedHospitalKey) || hospitalGroups[0];
  }, [hospitalGroups, selectedHospitalKey]);

  const activeFlatItem = useMemo(() => {
    if (filteredItems.length === 0) return null;
    return filteredItems.find((i) => i.uid === selectedItemUid) || filteredItems[0];
  }, [filteredItems, selectedItemUid]);

  const itemsToDisplay = useMemo<UnifiedItem[]>(() => {
    if (viewMode === 'by_hospital') {
      return activeHospitalGroup ? activeHospitalGroup.items : [];
    }
    return activeFlatItem ? [activeFlatItem] : [];
  }, [viewMode, activeHospitalGroup, activeFlatItem]);

  const hasActiveFilters = categoryFilter !== 'all' || regionFilter !== 'all' || searchQuery.trim() !== '';

  const resetFilters = () => {
    setCategoryFilter('all');
    setRegionFilter('all');
    setSearchQuery('');
  };

  const handleOpenItemWorkspace = (item: UnifiedItem) => {
    if (item.category === 'doc_request' && item.docReq) {
      onOpenDocRequest(item.docReq.id);
    } else if (item.category === 'hospital_update' && item.hospReq) {
      onOpenHospitalReview(item.hospReq.id);
    } else if (item.category === 'quotation' && item.quotationReq) {
      onOpenQuotationInGenerator(item.quotationReq.id);
    }
  };

  const handleDownloadApprovedQuotation = async (qt: QuotationFirestoreRecord) => {
    if (qt.status !== 'approved') return;
    try {
      setDownloadingQtId(qt.id);
      const bytes = await generateQuotationPdfBytes(qt.formData, {
        isApproved: true,
        centralPreparerName: qt.centralPreparerName,
        centralApproverName: qt.centralApproverName,
      });
      const safeDocNo = (qt.quotationNumber.trim() || 'Quotation').replace(/[\\/:*?"<>|]+/g, '-');
      const blob = new Blob([bytes.slice()], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `HealthRider_Quotation_${safeDocNo}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      onNotify?.(`ดาวน์โหลด ${safeDocNo}.pdf สำเร็จ`);
    } catch (err) {
      onNotify?.(`ดาวน์โหลด PDF ไม่สำเร็จ: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setDownloadingQtId(null);
    }
  };

  const handleOpenHospitalDetail = (hcode: string, name: string) => {
    const found = hospitals.find(
      (h) => (hcode !== '-' && h.hcode === hcode) || h.name.trim() === name.trim()
    );
    if (found) {
      onSelectHospital(found);
    } else {
      onNotify?.(`ไม่พบข้อมูล ${name} ในทะเบียนหลัก (อาจเป็นโรงพยาบาลใหม่ที่รออนุมัติ)`);
    }
  };

  const isHistory = hubTab === 'history';

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 pb-10">
      {/* 1. Primary Mode Switcher + 3 Workstream Cards + Search/Filter */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isHistory
                ? 'ประวัติงานที่ปิดเสร็จสิ้นแล้ว (เช็คย้อนหลัง)'
                : isCentral
                ? 'งานส่วนกลางที่ต้องดูและอนุมัติ'
                : 'ติดตามคำขอที่ส่งให้ส่วนกลาง'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isHistory
                ? `ตรวจสอบรายการที่อนุมัติ จัดส่ง หรือปิดเรื่องเสร็จสิ้นแล้วทั้งหมด ${counts.closedTotal} รายการ พร้อมเปิดดูรายละเอียดหรือโหลดเอกสารย้อนหลัง`
                : `ดูรวมทุกเรื่องในหน้าเดียว แล้วกดเข้าไปในแต่ละงานเพื่อจัดการและอนุมัติได้ทันที (${counts.openTotal} รายการรออยู่)`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Main Switch: Pending vs Completed History */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setHubTab('open')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hubTab === 'open'
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>งานรอดำเนินการ</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    hubTab === 'open' ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  ({counts.openTotal})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHubTab('history')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hubTab === 'history'
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>ประวัติงานที่ปิดแล้ว</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    hubTab === 'history' ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  ({counts.closedTotal})
                </span>
              </button>
            </div>

            {/* Sub-mode for Pending view */}
            {!isHistory && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('by_hospital')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === 'by_hospital'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>แยกตาม รพ.</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('flat_list')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === 'flat_list'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListFilter className="w-3.5 h-3.5" />
                  <span>รายการทั้งหมด</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 3 Clear Workstream Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Workstream 1 */}
          <div
            onClick={() =>
              setCategoryFilter(categoryFilter === 'doc_request' ? 'all' : 'doc_request')
            }
            className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
              categoryFilter === 'doc_request'
                ? 'border-teal-600 bg-teal-50/40'
                : 'border-slate-200 bg-slate-50/50 hover:bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800">
                  1. ขอเอกสาร · BG · อากร
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {isHistory
                    ? 'รายการที่ลงนามและส่งมอบแล้ว'
                    : 'ลงนามสัญญา, PO, ออก BG, อากรแสตมป์'}
                </p>
              </div>
              <span
                className={`text-2xl font-bold font-mono tabular-nums leading-none ${
                  isHistory ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isHistory ? counts.docClosed : counts.docOpen}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200/80">
              <span className="text-[11px] text-slate-500">
                {categoryFilter === 'doc_request' ? 'กำลังกรองหมวดนี้' : 'คลิกเพื่อกรองด้านล่าง'}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigateToView('doc_requests');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ไปหน้าจัดการเอกสาร</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Workstream 2 */}
          <div
            onClick={() =>
              setCategoryFilter(categoryFilter === 'hospital_update' ? 'all' : 'hospital_update')
            }
            className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
              categoryFilter === 'hospital_update'
                ? 'border-teal-600 bg-teal-50/40'
                : 'border-slate-200 bg-slate-50/50 hover:bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800">
                  2. เพิ่ม / แก้ไขข้อมูล รพ.
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {isHistory
                    ? 'คำขอเพิ่ม/แก้ไขข้อมูลที่ปิดเรื่องแล้ว'
                    : 'เพิ่ม รพ. ใหม่, แก้สัญญา, ปรับวงเงิน'}
                </p>
              </div>
              <span
                className={`text-2xl font-bold font-mono tabular-nums leading-none ${
                  isHistory ? 'text-emerald-700' : 'text-blue-700'
                }`}
              >
                {isHistory ? counts.hospClosed : counts.hospOpen}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200/80">
              <span className="text-[11px] text-slate-500">
                {categoryFilter === 'hospital_update' ? 'กำลังกรองหมวดนี้' : 'คลิกเพื่อกรองด้านล่าง'}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenHospitalReview();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>เปิดตรวจ & อนุมัติข้อมูล</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Workstream 3 */}
          <div
            onClick={() =>
              setCategoryFilter(categoryFilter === 'quotation' ? 'all' : 'quotation')
            }
            className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
              categoryFilter === 'quotation'
                ? 'border-teal-600 bg-teal-50/40'
                : 'border-slate-200 bg-slate-50/50 hover:bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800">
                  3. ใบเสนอราคา (PDF)
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {isHistory
                    ? 'ใบเสนอราคาที่ Approve แล้ว (โหลดซ้ำได้)'
                    : 'รอส่วนกลางกด Approve ก่อนโหลด PDF'}
                </p>
              </div>
              <span
                className={`text-2xl font-bold font-mono tabular-nums leading-none ${
                  isHistory ? 'text-emerald-700' : 'text-teal-800'
                }`}
              >
                {quotationsLoading ? '...' : isHistory ? counts.qtClosed : counts.qtOpen}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200/80">
              <span className="text-[11px] text-slate-500">
                {categoryFilter === 'quotation' ? 'กำลังกรองหมวดนี้' : 'คลิกเพื่อกรองด้านล่าง'}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigateToView('quotation');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ไปหน้าใบเสนอราคา</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Simple Search & Filter Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isHistory
                  ? 'ค้นหาประวัติ: ชื่อ รพ., เลขเอกสาร, เลขพัสดุ, ผู้ส่ง, ผู้อนุมัติ...'
                  : 'ค้นหาชื่อ รพ., เลขเอกสาร, ชื่อ AM...'
              }
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-teal-600 focus:bg-white"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as UnifiedRequestCategory)}
            className="sm:w-56 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-teal-600"
          >
            <option value="all">
              ทุกประเภทงาน ({isHistory ? counts.closedTotal : counts.openTotal})
            </option>
            <option value="doc_request">1. ขอเอกสาร · BG · อากร</option>
            <option value="hospital_update">2. เพิ่ม / แก้ไขข้อมูล รพ.</option>
            <option value="quotation">3. ใบเสนอราคา (PDF)</option>
          </select>

          {isCentral ? (
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="sm:w-44 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-teal-600"
            >
              <option value="all">ทุกภูมิภาค</option>
              <option value="ภาคกลาง">ภาคกลาง</option>
              <option value="ภาคเหนือ">ภาคเหนือ</option>
              <option value="ภาคตะวันออกเฉียงเหนือ">ภาคตะวันออกเฉียงเหนือ</option>
              <option value="ภาคตะวันออก">ภาคตะวันออก</option>
              <option value="ภาคตะวันตก">ภาคตะวันตก</option>
              <option value="ภาคใต้">ภาคใต้</option>
            </select>
          ) : (
            <div className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-600 flex items-center whitespace-nowrap">
              สิทธิ์: {currentRole.allowedRegions.join(', ')}
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ล้างตัวกรอง</span>
            </button>
          )}
        </div>

        {quotationsError && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
            ไม่สามารถโหลดข้อมูลใบเสนอราคาได้: {quotationsError}
          </div>
        )}
      </div>

      {/* 2A. DEDICATED RETROSPECTIVE HISTORY VIEW */}
      {isHistory ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-teal-700" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                รายการงานที่ปิดเสร็จสิ้นแล้ว ({filteredItems.length} รายการ)
              </h3>
            </div>
            {quotationsLoading && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
            )}
          </div>

          {filteredItems.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <History className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                ไม่พบประวัติงานที่ปิดแล้วตามตัวกรองนี้
              </p>
              <p className="text-xs text-slate-500">
                ลองเปลี่ยนคำค้นหา หรือล้างตัวกรองเพื่อดูประวัติทั้งหมด
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>แสดงประวัติทั้งหมด</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Crisp History Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4 whitespace-nowrap">ประเภท & เลขที่เอกสาร</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">โรงพยาบาล</th>
                      <th className="py-2.5 px-4">สรุปผล / รายละเอียดงาน</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">ผู้ขอ → ผู้ปิดงาน / วันที่</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">สถานะสุดท้าย</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">ตรวจสอบย้อนหลัง</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredItems.map((item) => {
                      const isRejected = item.statusTone === 'rejected';
                      return (
                        <tr
                          key={item.uid}
                          className="hover:bg-emerald-50/30 transition-colors align-top"
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-semibold text-teal-800">
                              {getCategoryLabel(item.category)}
                            </div>
                            <div className="font-mono text-[11px] text-slate-600 mt-0.5">
                              {item.referenceCode}
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenHospitalDetail(item.hcode, item.hospitalName)
                              }
                              className="font-bold text-slate-900 hover:text-teal-700 text-left cursor-pointer"
                            >
                              {formatTableHospitalName(item.hospitalName)}
                            </button>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {item.region}
                              {item.hcode !== '-' && (
                                <span className="font-mono"> · {item.hcode}</span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-4 max-w-xs">
                            <div className="font-semibold text-slate-800">{item.title}</div>
                            <div className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                              {item.completionDetail || item.summaryLine}
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="text-slate-700">
                              <span className="text-slate-500">ขอโดย</span>{' '}
                              <span className="font-medium">{item.requesterLabel}</span>
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5">
                              <span className="text-slate-500">ปิดโดย</span>{' '}
                              <strong className="text-slate-800">
                                {item.completedByLabel || 'ส่วนกลาง'}
                              </strong>
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                              {item.completedAtLabel || item.timestampLabel}
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                isRejected ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {isRejected ? (
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{item.statusLabel}</span>
                            </span>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {item.category === 'quotation' &&
                                item.quotationReq?.status === 'approved' && (
                                  <button
                                    type="button"
                                    disabled={downloadingQtId === item.quotationReq.id}
                                    onClick={() =>
                                      handleDownloadApprovedQuotation(item.quotationReq!)
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    {downloadingQtId === item.quotationReq.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Download className="w-3.5 h-3.5" />
                                    )}
                                    <span>PDF</span>
                                  </button>
                                )}

                              <button
                                type="button"
                                onClick={() => handleOpenItemWorkspace(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <span>เปิดดูย้อนหลัง</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Friendly History List */}
              <div className="md:hidden divide-y divide-slate-200">
                {filteredItems.map((item) => {
                  const isRejected = item.statusTone === 'rejected';
                  return (
                    <div key={item.uid} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-semibold text-teal-800">
                          {getCategoryLabel(item.category)} ·{' '}
                          <span className="font-mono text-slate-700">{item.referenceCode}</span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                            isRejected ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {isRejected ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>{item.statusLabel}</span>
                        </span>
                      </div>

                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {formatTableHospitalName(item.hospitalName)}
                        </div>
                        <div className="text-xs text-slate-700 mt-0.5">{item.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {item.completionDetail || item.summaryLine}
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500">
                        {item.region} · ขอโดย {item.requesterLabel} → ปิดโดย{' '}
                        <strong className="text-slate-700">
                          {item.completedByLabel || 'ส่วนกลาง'}
                        </strong>{' '}
                        ({item.completedAtLabel || item.timestampLabel})
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenItemWorkspace(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold cursor-pointer"
                        >
                          <span>เปิดดูย้อนหลัง</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        {item.category === 'quotation' &&
                          item.quotationReq?.status === 'approved' && (
                            <button
                              type="button"
                              disabled={downloadingQtId === item.quotationReq.id}
                              onClick={() =>
                                handleDownloadApprovedQuotation(item.quotationReq!)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download PDF</span>
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : (
        /* 2B. ACTIVE OPEN REQUESTS MASTER-DETAIL */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANE */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                {viewMode === 'by_hospital'
                  ? `เลือกดูตามโรงพยาบาล (${hospitalGroups.length} เรื่อง)`
                  : `รายการทั้งหมด (${filteredItems.length} รายการ)`}
              </span>
              {quotationsLoading && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
              )}
            </div>

            <div className="divide-y divide-slate-200 max-h-[calc(100vh-20rem)] overflow-y-auto">
              {viewMode === 'by_hospital' ? (
                hospitalGroups.length > 0 ? (
                  hospitalGroups.map((group) => {
                    const isSelected = activeHospitalGroup?.hospitalKey === group.hospitalKey;
                    return (
                      <button
                        key={group.hospitalKey}
                        type="button"
                        onClick={() => setSelectedHospitalKey(group.hospitalKey)}
                        className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                          isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900 leading-relaxed">
                            {group.hospitalName}
                          </span>
                          <span
                            className={`text-xs font-semibold tabular-nums shrink-0 ${
                              group.openCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {group.openCount > 0 ? `รอ ${group.openCount} เรื่อง` : 'เรียบร้อย'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                          <span>{group.region}</span>
                          {group.hcode !== '-' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{group.hcode}</span>
                            </>
                          )}
                        </div>

                        <div className="mt-2 space-y-1">
                          {group.items.map((sub) => (
                            <div
                              key={sub.uid}
                              className="flex items-center justify-between gap-2 text-xs text-slate-700"
                            >
                              <span className="truncate">
                                {sub.title} ({sub.referenceCode})
                              </span>
                              <span
                                className={`font-medium shrink-0 ${getToneTextClass(sub.statusTone)}`}
                              >
                                {sub.statusLabel}
                              </span>
                            </div>
                          ))}
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="p-8 text-center space-y-2">
                    <Inbox className="w-7 h-7 text-slate-300 mx-auto" />
                    <p className="text-xs font-medium text-slate-600">
                      ไม่พบรายการที่ค้างดำเนินการ
                    </p>
                    <button
                      type="button"
                      onClick={() => setHubTab('history')}
                      className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                    >
                      ดูประวัติงานที่ปิดแล้วทั้งหมด ({counts.closedTotal})
                    </button>
                  </div>
                )
              ) : filteredItems.length > 0 ? (
                filteredItems.map((item) => {
                  const isSelected = activeFlatItem?.uid === item.uid;
                  return (
                    <button
                      key={item.uid}
                      type="button"
                      onClick={() => setSelectedItemUid(item.uid)}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-teal-800">
                          {getCategoryLabel(item.category)}
                        </span>
                        <span
                          className={`text-xs font-semibold shrink-0 ${getToneTextClass(item.statusTone)}`}
                        >
                          {item.statusLabel}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-1 truncate">
                        {item.hospitalName}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5 truncate">
                        {item.title} · {item.referenceCode}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {item.region} · โดย {item.requesterLabel}
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="p-8 text-center space-y-2">
                  <Inbox className="w-7 h-7 text-slate-300 mx-auto" />
                  <p className="text-xs font-medium text-slate-600">
                    ไม่พบรายการที่ค้างดำเนินการ
                  </p>
                  <button
                    type="button"
                    onClick={() => setHubTab('history')}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    ดูประวัติงานที่ปิดแล้วทั้งหมด ({counts.closedTotal})
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANE */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
            {itemsToDisplay.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-sm font-bold text-slate-800">
                  ไม่มีงานค้างในตัวกรองนี้
                </p>
                <p className="text-xs text-slate-500">
                  สามารถกดดู "ประวัติงานที่ปิดแล้ว" ด้านบนเพื่อเช็คงานย้อนหลังได้ตลอดเวลา
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {viewMode === 'by_hospital' && activeHospitalGroup && (
                  <div className="p-4 sm:p-5 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {formatTableHospitalName(activeHospitalGroup.hospitalName)}
                      </h3>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {activeHospitalGroup.region}
                        {activeHospitalGroup.hcode !== '-' &&
                          ` · H-Code ${activeHospitalGroup.hcode}`}
                        {` · มีทั้งหมด ${activeHospitalGroup.items.length} เรื่อง`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenHospitalDetail(
                          activeHospitalGroup.hcode,
                          activeHospitalGroup.hospitalName
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>ดูข้อมูลโรงพยาบาล</span>
                    </button>
                  </div>
                )}

                {itemsToDisplay.map((item) => {
                  const Icon =
                    item.category === 'doc_request'
                      ? Mail
                      : item.category === 'hospital_update'
                      ? Building2
                      : FileText;

                  const actionLabel =
                    item.category === 'doc_request'
                      ? 'เข้าไปจัดการ & ลงนามเอกสาร'
                      : item.category === 'hospital_update'
                      ? 'เข้าไปเทียบข้อมูล & อนุมัติ'
                      : item.quotationReq?.status === 'approved'
                      ? 'เปิดดูในหน้าใบเสนอราคา'
                      : 'เข้าไปตรวจ PDF & กด Approve';

                  return (
                    <div
                      key={item.uid}
                      className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/40 transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                            <Icon className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                            <span>{getCategoryLabel(item.category)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-900">{item.referenceCode}</span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                          <p className="text-xs text-slate-600">{item.summaryLine}</p>
                          <div className="text-xs text-slate-500">
                            ผู้ส่งเรื่อง:{' '}
                            <strong className="text-slate-700">{item.requesterLabel}</strong> (
                            {item.region}) · {item.timestampLabel}
                          </div>
                        </div>

                        <span
                          className={`text-xs font-bold shrink-0 ${getToneTextClass(item.statusTone)}`}
                        >
                          {item.statusLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenItemWorkspace(item)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>{actionLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>

                        {item.category === 'quotation' &&
                          item.quotationReq?.status === 'approved' && (
                            <button
                              type="button"
                              disabled={downloadingQtId === item.quotationReq.id}
                              onClick={() =>
                                handleDownloadApprovedQuotation(item.quotationReq!)
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {downloadingQtId === item.quotationReq.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              <span>Download PDF</span>
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
