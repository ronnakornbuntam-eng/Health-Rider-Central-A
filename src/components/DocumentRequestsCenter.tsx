import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  FileCheck2,
  Send,
  Truck,
  Plus,
  Search,
  MapPin,
  Phone,
  User,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Upload,
  Paperclip,
  ShieldCheck,
  AlertCircle,
  X,
  PenTool,
  Mail,
  ChevronRight,
  Download,
  Receipt,
  Calculator,
  Landmark,
  FileDown,
} from 'lucide-react';
import {
  HospitalContract,
  RoleConfig,
  DocumentDispatchRequest,
  DocumentRequestStatus,
  CompanySupportingDocsChecklist,
  StampDutyRequestInfo,
  BankGuaranteeRequestInfo,
  formatTableHospitalName,
} from '../data/contractsData';

interface DocumentRequestsCenterProps {
  requests: DocumentDispatchRequest[];
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  preselectedHospital?: HospitalContract | null;
  onClearPreselectedHospital?: () => void;
  initialSelectedRequestId?: string | null;
  onClearInitialSelectedRequestId?: () => void;
  onCreateRequest: (newReq: DocumentDispatchRequest) => void;
  onUpdateRequest: (updatedReq: DocumentDispatchRequest, toastMessage: string) => void;
  onSelectHospital: (hospital: HospitalContract) => void;
}

const REQUEST_TYPE_LABELS: Record<DocumentDispatchRequest['requestType'], string> = {
  contract_and_po: 'ลงนามสัญญา + ใบสั่งจ้าง (PO)',
  po_signing: 'ลงนามใบสั่งจ้าง (PO)',
  contract_signing: 'ลงนามสัญญาจ้างหลัก',
  company_docs_only: 'ขอชุดเอกสารบริษัท & มอบอำนาจ',
  stamp_duty_only: 'ขออากรแสตมป์ (ติดสัญญา / มอบอำนาจ)',
  bg_request: 'ขอออกหนังสือค้ำประกัน (BG)',
};

const BG_PURPOSE_LABELS: Record<BankGuaranteeRequestInfo['bgPurpose'], string> = {
  contract_guarantee: 'ค้ำประกันสัญญา (Performance BG)',
  bid_guarantee: 'ค้ำประกันซองเสนอราคา (Bid Bond)',
  advance_guarantee: 'ค้ำประกันรับเงินล่วงหน้า (Advance BG)',
};

const BG_STATUS_LABELS: Record<BankGuaranteeRequestInfo['fulfillmentStatus'], { label: string; cls: string }> = {
  pending: { label: 'รอส่วนกลางยื่นธนาคาร', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  applying_bank: { label: 'กำลังยื่นออก BG ธนาคาร', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  issued: { label: 'ออก BG แล้ว', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  sent: { label: 'ส่งมอบ BG แล้ว', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

const STAMP_TYPE_LABELS: Record<StampDutyRequestInfo['stampType'], string> = {
  physical_stamp: 'ดวงอากรแสตมป์จริง (ส่งไปรษณีย์)',
  e_stamp: 'ชำระ e-Stamp อ.ส.9 (กรมสรรพากร)',
  both: 'ดวงอากรจริง + ใบเสร็จ อ.ส.9',
};

const STAMP_STATUS_LABELS: Record<StampDutyRequestInfo['fulfillmentStatus'], { label: string; cls: string }> = {
  pending: { label: 'รอเตรียมอากร', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  prepared: { label: 'เตรียมอากร / ชำระ อ.ส.9 แล้ว', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  sent: { label: 'แนบส่งอากรแล้ว', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

const STATUS_META: Record<
  DocumentRequestStatus,
  { label: string; badgeClass: string; dotClass: string; stepIndex: number }
> = {
  requested: {
    label: 'รอส่วนกลางรับเรื่อง',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
    dotClass: 'bg-amber-500',
    stepIndex: 0,
  },
  signing: {
    label: 'กำลังลงนาม & จัดชุดเอกสาร',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-300',
    dotClass: 'bg-blue-600',
    stepIndex: 1,
  },
  ready_to_ship: {
    label: 'ลงนามครบ · พร้อมส่งไปรษณีย์',
    badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-300',
    dotClass: 'bg-indigo-600',
    stepIndex: 2,
  },
  shipped: {
    label: 'จัดส่งไปรษณีย์แล้ว',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    dotClass: 'bg-emerald-600',
    stepIndex: 3,
  },
};

const CORE_SUPPORTING_DOC_LABELS: Array<{
  key: keyof Omit<CompanySupportingDocsChecklist, 'otherDocsNote' | 'otherDocsEnabled' | 'bgDocument'>;
  label: string;
  desc: string;
}> = [
  { key: 'companyCert', label: 'หนังสือรับรองบริษัท', desc: 'ไม่เกิน 6 เดือน · ประทับตรา' },
  { key: 'vatRegPP20', label: 'ใบทะเบียน ภ.พ.20', desc: 'สำเนารับรองถูกต้อง' },
  { key: 'powerOfAttorney', label: 'หนังสือมอบอำนาจ', desc: 'ลงนาม + อากร 10/30 บ.' },
  { key: 'authorizedIdCopy', label: 'สำเนาบัตรประชาชน', desc: 'ผู้มีอำนาจ / ผู้รับมอบ' },
  { key: 'bankAccountCopy', label: 'สำเนาบัญชีธนาคาร', desc: 'ตั้งเจ้าหนี้รับชำระ รพ.' },
];

const PIPELINE_STEPS: Array<{ status: DocumentRequestStatus; label: string }> = [
  { status: 'requested', label: '1. AM แจ้งขอเอกสาร' },
  { status: 'signing', label: '2. ลงนาม & เตรียมชุดบริษัท' },
  { status: 'ready_to_ship', label: '3. พร้อมส่งไปรษณีย์' },
  { status: 'shipped', label: '4. ส่งไปรษณีย์แล้ว' },
];

function formatThaiNow(): string {
  const now = new Date();
  const thaiMonths = [
    'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
    'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
  ];
  return `${now.getDate()} ${thaiMonths[now.getMonth()]} ${now.getFullYear() + 543} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น.`;
}

function countCheckedDocs(docs: CompanySupportingDocsChecklist): number {
  let c = 0;
  if (docs.companyCert) c++;
  if (docs.vatRegPP20) c++;
  if (docs.powerOfAttorney) c++;
  if (docs.authorizedIdCopy) c++;
  if (docs.bankAccountCopy) c++;
  if (docs.bgDocument) c++;
  if (docs.otherDocsEnabled || (docs.otherDocsNote && docs.otherDocsNote.trim())) c++;
  return c;
}

export const DocumentRequestsCenter: React.FC<DocumentRequestsCenterProps> = ({
  requests,
  hospitals,
  currentRole,
  preselectedHospital,
  onClearPreselectedHospital,
  initialSelectedRequestId,
  onClearInitialSelectedRequestId,
  onCreateRequest,
  onUpdateRequest,
  onSelectHospital,
}) => {
  const isCentral = currentRole.isCentralAdmin;

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | DocumentRequestStatus | 'in_progress'>('all');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [onlyWithStamp, setOnlyWithStamp] = useState<boolean>(false);
  const [onlyWithBg, setOnlyWithBg] = useState<boolean>(false);
  const [onlyDigital, setOnlyDigital] = useState<boolean>(false);

  // Create Request Modal
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [hospitalSearch, setHospitalSearch] = useState<string>('');
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>('');
  const [reqType, setReqType] = useState<DocumentDispatchRequest['requestType']>('contract_and_po');
  const [deliveryMode, setDeliveryMode] = useState<'postal_shipping' | 'digital_only'>('postal_shipping');
  const [digitalRecipientEmail, setDigitalRecipientEmail] = useState<string>('');
  const [refDocNo, setRefDocNo] = useState<string>('');
  const [urgentLevel, setUrgentLevel] = useState<'normal' | 'urgent'>('normal');
  const [urgentReason, setUrgentReason] = useState<string>('');
  const [recipientName, setRecipientName] = useState<string>('');
  const [recipientPhone, setRecipientPhone] = useState<string>('');
  const [shippingAddress, setShippingAddress] = useState<string>('');
  const [amAttachedFileName, setAmAttachedFileName] = useState<string>('');
  const [amNotes, setAmNotes] = useState<string>('');
  const [createDocsChecklist, setCreateDocsChecklist] = useState<CompanySupportingDocsChecklist>({
    companyCert: true,
    vatRegPP20: true,
    powerOfAttorney: true,
    authorizedIdCopy: true,
    bankAccountCopy: true,
    bgDocument: false,
    otherDocsEnabled: false,
    otherDocsNote: '',
  });
  // Stamp Duty Request State (Create Modal)
  const [needStampDuty, setNeedStampDuty] = useState<boolean>(true);
  const [stampType, setStampType] = useState<StampDutyRequestInfo['stampType']>('physical_stamp');
  const [stampContractBasis, setStampContractBasis] = useState<number>(500000);
  const [contractStampAmt, setContractStampAmt] = useState<number>(500);
  const [poaStampAmt, setPoaStampAmt] = useState<number>(30);
  const [dupStampAmt, setDupStampAmt] = useState<number>(5);
  const [stampReqNotes, setStampReqNotes] = useState<string>('');

  // Bank Guarantee (BG) Request State (Unified single control — prevents duplicate BG requests)
  const [bgActionMode, setBgActionMode] = useState<'none' | 'use_existing' | 'issue_new'>('none');
  const [confirmDuplicateBg, setConfirmDuplicateBg] = useState<boolean>(false);
  const [bgPurpose, setBgPurpose] = useState<BankGuaranteeRequestInfo['bgPurpose']>('contract_guarantee');
  const [bgPreferredBank, setBgPreferredBank] = useState<string>('ธนาคารกรุงไทย จำกัด (มหาชน)');
  const [bgContractBasis, setBgContractBasis] = useState<number>(1000000);
  const [bgPercent, setBgPercent] = useState<number>(5);
  const [bgAmount, setBgAmount] = useState<number>(50000);
  const [bgInvitationDocNo, setBgInvitationDocNo] = useState<string>('');
  const [bgBeneficiaryName, setBgBeneficiaryName] = useState<string>('');
  const [bgStartDate, setBgStartDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [bgExpiryDate, setBgExpiryDate] = useState<string>('2027-10-30');
  const [bgReqNotes, setBgReqNotes] = useState<string>('');

  const [isHospitalPickerOpen, setIsHospitalPickerOpen] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Detail / Central Processing Modal
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  // Editable Central processing state synced to activeRequest
  const [editChecklist, setEditChecklist] = useState<CompanySupportingDocsChecklist>({
    companyCert: true,
    vatRegPP20: true,
    powerOfAttorney: true,
    authorizedIdCopy: true,
    bankAccountCopy: false,
    bgDocument: false,
    otherDocsEnabled: false,
    otherDocsNote: '',
  });
  const [editSignedBy, setEditSignedBy] = useState<string>('นายกิตติพงษ์ ผู้มีอำนาจลงนามบริษัท');
  const [editCentralFile, setEditCentralFile] = useState<string>('');
  const [editCentralNotes, setEditCentralNotes] = useState<string>('');
  const [editCourier, setEditCourier] = useState<NonNullable<DocumentDispatchRequest['courierName']>>('ไปรษณีย์ไทย EMS');
  const [editTracking, setEditTracking] = useState<string>('');
  const [editStampStatus, setEditStampStatus] = useState<StampDutyRequestInfo['fulfillmentStatus']>('pending');
  const [editStampPaymentMethod, setEditStampPaymentMethod] = useState<NonNullable<StampDutyRequestInfo['paymentMethod']>>('e_stamp_rd');
  const [editStampPaidAmount, setEditStampPaidAmount] = useState<number>(0);
  const [editStampReceipt, setEditStampReceipt] = useState<string>('');
  const [editStampFile, setEditStampFile] = useState<string>('');
  const [editStampOs9FileName, setEditStampOs9FileName] = useState<string>('');
  const [editStampOs9DataUrl, setEditStampOs9DataUrl] = useState<string | undefined>(undefined);
  const [editStampReceiptFileName, setEditStampReceiptFileName] = useState<string>('');
  const [editStampReceiptDataUrl, setEditStampReceiptDataUrl] = useState<string | undefined>(undefined);
  const [editBgStatus, setEditBgStatus] = useState<BankGuaranteeRequestInfo['fulfillmentStatus']>('pending');
  const [editBgNumber, setEditBgNumber] = useState<string>('');
  const [editBgBankName, setEditBgBankName] = useState<string>('');
  const [editBgFile, setEditBgFile] = useState<string>('');
  const [processError, setProcessError] = useState<string | null>(null);

  // Role-scoped hospitals available for selection
  const availableHospitals = useMemo(() => {
    return hospitals.filter(
      (h) => isCentral || currentRole.allowedRegions.includes(h.region)
    );
  }, [hospitals, isCentral, currentRole]);

  const selectedHospitalForCreate = useMemo(
    () => hospitals.find((h) => h.id === selectedHospitalId) || null,
    [hospitals, selectedHospitalId]
  );

  const filteredHospitalsForPicker = useMemo(() => {
    const q = hospitalSearch.toLowerCase().trim();
    const sorted = [...hospitals].sort((a, b) => {
      const aAllowed = isCentral || currentRole.allowedRegions.includes(a.region) ? 0 : 1;
      const bAllowed = isCentral || currentRole.allowedRegions.includes(b.region) ? 0 : 1;
      if (aAllowed !== bAllowed) return aAllowed - bAllowed;
      return a.name.localeCompare(b.name, 'th');
    });
    if (!q) return sorted.slice(0, 40);
    return sorted
      .filter(
        (h) =>
          h.name.toLowerCase().includes(q) ||
          h.hcode.includes(q) ||
          h.province.toLowerCase().includes(q) ||
          h.region.toLowerCase().includes(q) ||
          h.contractNumber.toLowerCase().includes(q) ||
          h.address.postalCode.includes(q) ||
          h.documents.po.docNumber.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [hospitals, hospitalSearch, isCentral, currentRole]);

  const applyHospitalToForm = (hosp: HospitalContract, type: DocumentDispatchRequest['requestType']) => {
    setSelectedHospitalId(hosp.id);
    setRecipientName(`${hosp.hospitalCoordinator} (กลุ่มงานเภสัชกรรม / งานพัสดุ)`);
    setRecipientPhone(hosp.hospitalPhone);
    setShippingAddress(`${hosp.name} ${hosp.address.fullAddress} ${hosp.address.postalCode}`);
    setDigitalRecipientEmail(hosp.amEmail || '');
    if (type === 'po_signing') {
      setRefDocNo(hosp.documents.po.docNumber && hosp.documents.po.docNumber !== '-' ? hosp.documents.po.docNumber : '');
    } else if (type === 'contract_signing' || type === 'bg_request') {
      setRefDocNo(hosp.contractNumber && hosp.contractNumber !== '-' ? hosp.contractNumber : '');
    } else if (type === 'contract_and_po') {
      const parts = [hosp.contractNumber, hosp.documents.po.docNumber].filter((v) => v && v !== '-');
      setRefDocNo(parts.join(' / '));
    } else {
      setRefDocNo(hosp.contractNumber && hosp.contractNumber !== '-' ? hosp.contractNumber : '');
    }
    const existingActiveReq = requests.find(
      (r) => r.hospitalId === hosp.id && r.bgRequest?.required && r.status !== 'shipped'
    );
    const hasExistingSystemBg = !!(hosp.hasBankGuarantee && hosp.bankGuarantee);
    const nextBgMode: 'none' | 'use_existing' | 'issue_new' =
      type === 'bg_request'
        ? 'issue_new'
        : hasExistingSystemBg
        ? 'use_existing'
        : 'none';

    setBgActionMode(nextBgMode);
    setConfirmDuplicateBg(false);
    setCreateDocsChecklist((prev) => ({
      ...prev,
      bgDocument: nextBgMode !== 'none',
    }));

    const basis = hosp.totalBudget > 0 ? hosp.totalBudget : hosp.poAmount > 0 ? hosp.poAmount : 500000;
    setStampContractBasis(basis);
    setContractStampAmt(Math.ceil(basis / 1000));
    if (type === 'stamp_duty_only' || type === 'contract_and_po' || type === 'contract_signing') {
      setNeedStampDuty(true);
    } else if (type === 'bg_request' || type === 'company_docs_only') {
      setNeedStampDuty(false);
    }

    // Pre-fill BG defaults
    setBgContractBasis(basis);
    const defaultPct = hosp.bankGuarantee?.guaranteePercent || 5;
    setBgPercent(defaultPct);
    setBgAmount(Math.round((basis * defaultPct) / 100));
    setBgBeneficiaryName(`${hosp.name} ${hosp.province}`);
    setBgPreferredBank(hosp.bankGuarantee?.bankName || 'ธนาคารกรุงไทย จำกัด (มหาชน)');
    setBgInvitationDocNo(hosp.bankGuarantee?.invitationDocNumber || '');
    setBgExpiryDate(hosp.bankGuarantee?.expiryDate || hosp.contractExpiryDate || '2027-10-30');
    if (existingActiveReq && type === 'bg_request') {
      setCreateError(null);
    }
  };

  const existingActiveBgRequest = useMemo(() => {
    if (!selectedHospitalId) return null;
    return (
      requests.find(
        (r) =>
          r.hospitalId === selectedHospitalId &&
          r.bgRequest?.required &&
          r.status !== 'shipped'
      ) || null
    );
  }, [requests, selectedHospitalId]);

  const existingSystemBg = useMemo(() => {
    if (selectedHospitalForCreate?.hasBankGuarantee && selectedHospitalForCreate.bankGuarantee) {
      return selectedHospitalForCreate.bankGuarantee;
    }
    return null;
  }, [selectedHospitalForCreate]);

  // Auto-open create modal if navigated from HospitalDetailModal
  useEffect(() => {
    if (preselectedHospital) {
      setIsCreateOpen(true);
      setReqType('contract_and_po');
      setDeliveryMode('postal_shipping');
      setUrgentLevel('normal');
      setUrgentReason('');
      setCreateDocsChecklist({
        companyCert: true,
        vatRegPP20: true,
        powerOfAttorney: true,
        authorizedIdCopy: true,
        bankAccountCopy: true,
        bgDocument: false,
        otherDocsEnabled: false,
        otherDocsNote: '',
      });
      applyHospitalToForm(preselectedHospital, 'contract_and_po');
      setHospitalSearch('');
      setIsHospitalPickerOpen(false);
      setCreateError(null);
      if (onClearPreselectedHospital) onClearPreselectedHospital();
    }
  }, [preselectedHospital]);

  const openBlankCreateModal = () => {
    const defaultHosp = availableHospitals[0] || hospitals[0];
    setReqType('contract_and_po');
    setDeliveryMode('postal_shipping');
    setUrgentLevel('normal');
    setUrgentReason('');
    setAmAttachedFileName('');
    setAmNotes('');
    setStampReqNotes('');
    setBgReqNotes('');
    setConfirmDuplicateBg(false);
    setCreateDocsChecklist({
      companyCert: true,
      vatRegPP20: true,
      powerOfAttorney: true,
      authorizedIdCopy: true,
      bankAccountCopy: true,
      bgDocument: false,
      otherDocsEnabled: false,
      otherDocsNote: '',
    });
    setHospitalSearch('');
    setIsHospitalPickerOpen(false);
    setCreateError(null);
    if (defaultHosp) {
      applyHospitalToForm(defaultHosp, 'contract_and_po');
    }
    setIsCreateOpen(true);
  };

  // Sync detail modal local fields when selecting a request
  const activeRequest = useMemo(
    () => requests.find((r) => r.id === activeRequestId) || null,
    [requests, activeRequestId]
  );

  const handleOpenDetail = (req: DocumentDispatchRequest) => {
    setActiveRequestId(req.id);
    setEditChecklist({
      ...req.supportingDocs,
      otherDocsEnabled: !!req.supportingDocs.otherDocsEnabled || !!req.supportingDocs.otherDocsNote?.trim(),
    });
    setEditSignedBy(req.signedBy || 'นายกิตติพงษ์ ผู้มีอำนาจลงนามบริษัท');
    setEditCentralFile(req.centralAttachedPackageFile || '');
    setEditCentralNotes(req.centralNotes || '');
    setEditCourier(req.courierName || 'ไปรษณีย์ไทย EMS');
    setEditTracking(req.trackingNumber || '');
    setEditStampStatus(req.stampDutyRequest?.fulfillmentStatus || 'pending');
    setEditStampPaymentMethod(
      req.stampDutyRequest?.paymentMethod ||
        (req.stampDutyRequest?.stampType === 'physical_stamp' ? 'physical_stamp' : 'e_stamp_rd')
    );
    setEditStampPaidAmount(
      req.stampDutyRequest?.paidAmount ?? req.stampDutyRequest?.totalStampAmount ?? 0
    );
    setEditStampReceipt(req.stampDutyRequest?.receiptOrSerialNumber || '');
    setEditStampFile(req.stampDutyRequest?.stampFileName || '');
    setEditStampOs9FileName(req.stampDutyRequest?.os9FileName || '');
    setEditStampOs9DataUrl(req.stampDutyRequest?.os9FileDataUrl);
    setEditStampReceiptFileName(req.stampDutyRequest?.receiptFileName || '');
    setEditStampReceiptDataUrl(req.stampDutyRequest?.receiptFileDataUrl);
    setEditBgStatus(req.bgRequest?.fulfillmentStatus || 'pending');
    setEditBgNumber(req.bgRequest?.issuedBgNumber || '');
    setEditBgBankName(req.bgRequest?.issuedBankName || req.bgRequest?.preferredBank || 'ธนาคารกรุงไทย จำกัด (มหาชน)');
    setEditBgFile(req.bgRequest?.bgFileName || '');
    setProcessError(null);
  };

  // Auto-open specific request detail modal when navigated from Central Hub
  useEffect(() => {
    if (!initialSelectedRequestId) return;
    const target = requests.find((r) => r.id === initialSelectedRequestId);
    if (target) {
      handleOpenDetail(target);
      onClearInitialSelectedRequestId?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSelectedRequestId, requests]);

  // Scoped requests list (Central sees all, AM sees their allowed regions)
  const scopedRequests = useMemo(() => {
    return requests.filter(
      (r) => isCentral || currentRole.allowedRegions.includes(r.region)
    );
  }, [requests, isCentral, currentRole]);

  const kpiCounts = useMemo(() => {
    return {
      total: scopedRequests.length,
      requested: scopedRequests.filter((r) => r.status === 'requested').length,
      inProgress: scopedRequests.filter((r) => r.status === 'signing' || r.status === 'ready_to_ship').length,
      shipped: scopedRequests.filter((r) => r.status === 'shipped').length,
    };
  }, [scopedRequests]);

  const filteredRequests = useMemo(() => {
    return scopedRequests.filter((r) => {
      if (statusFilter === 'in_progress') {
        if (r.status !== 'signing' && r.status !== 'ready_to_ship') return false;
      } else if (statusFilter !== 'all' && r.status !== statusFilter) {
        return false;
      }

      if (onlyWithStamp && !r.stampDutyRequest?.required) {
        return false;
      }

      if (onlyWithBg && !r.bgRequest?.required) {
        return false;
      }

      if (onlyDigital && r.deliveryMode !== 'digital_only') {
        return false;
      }

      if (regionFilter !== 'all' && r.region !== regionFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const match =
          r.requestNumber.toLowerCase().includes(q) ||
          r.hospitalName.toLowerCase().includes(q) ||
          r.hcode.includes(q) ||
          r.referenceDocNumber.toLowerCase().includes(q) ||
          r.requesterName.toLowerCase().includes(q) ||
          (r.trackingNumber && r.trackingNumber.toLowerCase().includes(q)) ||
          (r.bgRequest?.issuedBgNumber && r.bgRequest.issuedBgNumber.toLowerCase().includes(q)) ||
          (r.bgRequest?.preferredBank && r.bgRequest.preferredBank.toLowerCase().includes(q)) ||
          (r.stampDutyRequest?.receiptOrSerialNumber &&
            r.stampDutyRequest.receiptOrSerialNumber.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [scopedRequests, statusFilter, onlyWithStamp, onlyWithBg, onlyDigital, regionFilter, searchQuery]);

  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLabel(label);
    setTimeout(() => setCopiedLabel(null), 2500);
  };

  const handleReadEvidenceFile = (
    file: File,
    onLoaded: (name: string, dataUrl?: string) => void
  ) => {
    if (file.size <= 2 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        onLoaded(file.name, typeof reader.result === 'string' ? reader.result : undefined);
      };
      reader.readAsDataURL(file);
    } else {
      onLoaded(file.name, undefined);
    }
  };

  const handleDownloadOrCopyEvidence = (fileName: string, dataUrl: string | undefined, label: string) => {
    if (dataUrl) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setCopiedLabel(label);
      setTimeout(() => setCopiedLabel(null), 2500);
      return;
    }
    handleCopyText(fileName, label);
  };

  const totalStampCalculated = Math.max(0, contractStampAmt) + Math.max(0, poaStampAmt) + Math.max(0, dupStampAmt);

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const targetHosp = hospitals.find((h) => h.id === selectedHospitalId);
    if (!targetHosp) {
      setCreateError('กรุณาค้นหาและกดเลือกโรงพยาบาลที่ต้องการขอเอกสาร');
      return;
    }
    if (urgentLevel === 'urgent' && !urgentReason.trim()) {
      setCreateError('กรุณาระบุเหตุผลความเร่งด่วนเมื่อเลือกคำขอด่วน');
      return;
    }
    if (createDocsChecklist.otherDocsEnabled && !(createDocsChecklist.otherDocsNote || '').trim()) {
      setCreateError('กรุณาเขียนระบุรายละเอียดเอกสารอื่นๆ ที่ต้องการ');
      return;
    }
    if (needStampDuty && totalStampCalculated <= 0) {
      setCreateError('กรุณาระบุยอดเงินอากรแสตมป์ที่ต้องการขอเบิก (อย่างน้อย 1 บาท)');
      return;
    }
    if (bgActionMode === 'issue_new') {
      if (existingActiveBgRequest && !confirmDuplicateBg) {
        setCreateError(
          `โรงพยาบาลนี้มีคำขอ BG ค้างดำเนินการอยู่แล้ว (${existingActiveBgRequest.requestNumber}) กรุณายืนยันว่าต้องการขอออก BG เพิ่มเติม หรือสลับไปใช้ไฟล์ BG เดิม`
        );
        return;
      }
      if (bgAmount <= 0) {
        setCreateError('กรุณาระบุวงเงินค้ำประกัน (BG) ที่ต้องการขอให้มากกว่า 0 บาท');
        return;
      }
      if (!bgBeneficiaryName.trim()) {
        setCreateError('กรุณาระบุชื่อผู้รับผลประโยชน์ในหนังสือค้ำประกัน (BG)');
        return;
      }
      if (!bgExpiryDate) {
        setCreateError('กรุณาระบุวันที่สิ้นสุดการค้ำประกัน (BG)');
        return;
      }
    }
    if (deliveryMode === 'postal_shipping' && !shippingAddress.trim()) {
      setCreateError('กรุณาระบุที่อยู่โรงพยาบาลสำหรับจัดส่งไปรษณีย์');
      return;
    }

    const nextNum = requests.length + 1;
    const reqNum = `DOC-2569-${String(nextNum).padStart(3, '0')}`;
    const existingBgNote =
      bgActionMode === 'use_existing' && existingSystemBg
        ? `ใช้ไฟล์ BG เดิมในระบบ (${existingSystemBg.bgNumber} · ${existingSystemBg.bankName})`
        : '';
    const customOtherNote = createDocsChecklist.otherDocsEnabled
      ? (createDocsChecklist.otherDocsNote || '').trim()
      : '';
    const combinedOtherNote = [customOtherNote, existingBgNote].filter(Boolean).join(' · ');

    const newReq: DocumentDispatchRequest = {
      id: `doc-req-${Date.now()}`,
      requestNumber: reqNum,
      hospitalId: targetHosp.id,
      hospitalName: targetHosp.name,
      hcode: targetHosp.hcode,
      province: targetHosp.province,
      region: targetHosp.region,
      requestType: reqType,
      deliveryMode,
      digitalRecipientEmail: deliveryMode === 'digital_only' ? digitalRecipientEmail.trim() || undefined : undefined,
      referenceDocNumber: refDocNo.trim() || '-',
      urgentLevel,
      urgentReason: urgentLevel === 'urgent' ? urgentReason.trim() : undefined,
      requesterName: currentRole.amName || currentRole.name,
      requesterRoleId: currentRole.id,
      requestedAt: formatThaiNow(),
      amAttachedFileName: amAttachedFileName.trim() || undefined,
      amNotes: amNotes.trim() || undefined,
      recipientName:
        deliveryMode === 'digital_only'
          ? `${currentRole.amName || currentRole.name} (รับไฟล์ดิจิทัล)`
          : recipientName.trim() || targetHosp.hospitalCoordinator,
      recipientPhone: recipientPhone.trim() || targetHosp.hospitalPhone,
      shippingAddress:
        deliveryMode === 'digital_only'
          ? 'ไม่ต้องจัดส่ง (รับไฟล์ดิจิทัลทางระบบ)'
          : shippingAddress.trim(),
      status: 'requested',
      supportingDocs: {
        ...createDocsChecklist,
        bgDocument: bgActionMode !== 'none',
        otherDocsEnabled: !!createDocsChecklist.otherDocsEnabled,
        otherDocsNote: combinedOtherNote || undefined,
      },
      stampDutyRequest: needStampDuty
        ? {
            required: true,
            stampType,
            contractValueBasis: stampContractBasis,
            contractStampAmount: contractStampAmt,
            poaStampAmount: poaStampAmt,
            duplicateStampAmount: dupStampAmt,
            totalStampAmount: totalStampCalculated,
            fulfillmentStatus: 'pending',
            stampNotes: stampReqNotes.trim() || undefined,
          }
        : undefined,
      bgRequest:
        bgActionMode === 'issue_new'
          ? {
              required: true,
              bgPurpose,
              preferredBank: bgPreferredBank.trim() || 'ธนาคารกรุงไทย จำกัด (มหาชน)',
              contractValueBasis: bgContractBasis,
              guaranteePercent: bgPercent,
              guaranteeAmount: bgAmount,
              invitationDocNumber: bgInvitationDocNo.trim() || undefined,
              beneficiaryName: bgBeneficiaryName.trim(),
              bgStartDate: bgStartDate || undefined,
              bgExpiryDate,
              bgNotes: bgReqNotes.trim() || undefined,
              fulfillmentStatus: 'pending',
            }
          : undefined,
    };

    onCreateRequest(newReq);
    setIsCreateOpen(false);
  };

  const handleTransitionStatus = (nextStatus: DocumentRequestStatus, isSaveOnly = false) => {
    if (!activeRequest) return;
    setProcessError(null);

    const isDigital = activeRequest.deliveryMode === 'digital_only';

    if (!isSaveOnly && !isDigital && nextStatus === 'shipped' && !editTracking.trim()) {
      setProcessError('กรุณากรอกเลขพัสดุ (Tracking Number) ก่อนบันทึกการจัดส่งไปรษณีย์');
      return;
    }

    const isStampCompleting =
      activeRequest.stampDutyRequest?.required &&
      (editStampStatus === 'prepared' ||
        editStampStatus === 'sent' ||
        (!isSaveOnly && (nextStatus === 'ready_to_ship' || nextStatus === 'shipped')));

    if (isStampCompleting) {
      const hasLegacyStamp = !!activeRequest.stampDutyRequest?.stampFileName && !editStampOs9FileName && !editStampReceiptFileName;
      if (!editStampReceipt.trim()) {
        setProcessError('กรุณากรอกเลขที่ใบเสร็จ อ.ส.9 / เลขคุมอากร ก่อนบันทึกการชำระอากร');
        return;
      }
      if (!hasLegacyStamp && (!editStampOs9FileName.trim() || !editStampReceiptFileName.trim())) {
        setProcessError('กรุณาแนบหลักฐาน อ.ส.9 และใบเสร็จรับเงินค่าอากรให้ครบทั้ง 2 ไฟล์ก่อนปิดงาน');
        return;
      }
    }

    const nowStr = formatThaiNow();
    const nextStampStatus: StampDutyRequestInfo['fulfillmentStatus'] =
      !isSaveOnly && nextStatus === 'shipped'
        ? 'sent'
        : editStampStatus;

    const nextBgStatus: BankGuaranteeRequestInfo['fulfillmentStatus'] =
      !isSaveOnly && nextStatus === 'shipped'
        ? 'sent'
        : editBgStatus;

    const updated: DocumentDispatchRequest = {
      ...activeRequest,
      status: isSaveOnly ? activeRequest.status : nextStatus,
      supportingDocs: editChecklist,
      signedBy: editSignedBy.trim() || activeRequest.signedBy,
      signedAt:
        nextStatus === 'ready_to_ship' || nextStatus === 'shipped'
          ? activeRequest.signedAt || nowStr
          : activeRequest.signedAt,
      centralAttachedPackageFile: editCentralFile.trim() || activeRequest.centralAttachedPackageFile,
      centralNotes: editCentralNotes.trim() || activeRequest.centralNotes,
      courierName: !isDigital && nextStatus === 'shipped' ? editCourier : activeRequest.courierName,
      trackingNumber: !isDigital && nextStatus === 'shipped' ? editTracking.trim() : activeRequest.trackingNumber,
      shippedAt: nextStatus === 'shipped' ? nowStr : activeRequest.shippedAt,
      shippedBy: nextStatus === 'shipped' ? `${currentRole.name}` : activeRequest.shippedBy,
      stampDutyRequest: activeRequest.stampDutyRequest
        ? {
            ...activeRequest.stampDutyRequest,
            fulfillmentStatus: nextStampStatus,
            paymentMethod: editStampPaymentMethod,
            paidAmount:
              editStampPaidAmount > 0
                ? editStampPaidAmount
                : activeRequest.stampDutyRequest.totalStampAmount,
            paidAt:
              nextStampStatus !== 'pending'
                ? activeRequest.stampDutyRequest.paidAt || nowStr
                : activeRequest.stampDutyRequest.paidAt,
            paidBy:
              nextStampStatus !== 'pending'
                ? activeRequest.stampDutyRequest.paidBy || currentRole.name
                : activeRequest.stampDutyRequest.paidBy,
            receiptOrSerialNumber: editStampReceipt.trim() || activeRequest.stampDutyRequest.receiptOrSerialNumber,
            stampFileName:
              editStampReceiptFileName.trim() ||
              editStampOs9FileName.trim() ||
              editStampFile.trim() ||
              activeRequest.stampDutyRequest.stampFileName,
            os9FileName: editStampOs9FileName.trim() || activeRequest.stampDutyRequest.os9FileName,
            os9FileDataUrl: editStampOs9DataUrl ?? activeRequest.stampDutyRequest.os9FileDataUrl,
            receiptFileName: editStampReceiptFileName.trim() || activeRequest.stampDutyRequest.receiptFileName,
            receiptFileDataUrl: editStampReceiptDataUrl ?? activeRequest.stampDutyRequest.receiptFileDataUrl,
          }
        : undefined,
      bgRequest: activeRequest.bgRequest
        ? {
            ...activeRequest.bgRequest,
            fulfillmentStatus: nextBgStatus,
            issuedBgNumber: editBgNumber.trim() || activeRequest.bgRequest.issuedBgNumber,
            issuedBankName: editBgBankName.trim() || activeRequest.bgRequest.issuedBankName,
            bgFileName: editBgFile.trim() || activeRequest.bgRequest.bgFileName,
          }
        : undefined,
    };

    if (isSaveOnly) {
      onUpdateRequest(updated, `บันทึกความคืบหน้าเอกสาร / BG / อากร (${updated.requestNumber}) เรียบร้อยแล้ว`);
      return;
    }

    const toastMap: Record<DocumentRequestStatus, string> = {
      requested: `บันทึกคำขอ ${updated.requestNumber} เรียบร้อยแล้ว`,
      signing: `ส่วนกลางรับเรื่อง ${updated.requestNumber} เข้าสู่ขั้นตอนดำเนินการแล้ว`,
      ready_to_ship: `ดำเนินการลงนามและเตรียมเอกสารครบชุดแล้ว (${updated.requestNumber}) พร้อมส่งไปรษณีย์`,
      shipped: isDigital
        ? `ส่งมอบไฟล์เอกสาร (${updated.requestNumber}) ให้ AM เรียบร้อยแล้ว`
        : `บันทึกจัดส่งไปรษณีย์ให้ ${updated.hospitalName} แล้ว (Tracking: ${updated.trackingNumber})`,
    };

    onUpdateRequest(updated, toastMap[nextStatus]);
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-10">
      {/* 1. Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 font-semibold rounded-md bg-teal-50 text-teal-800 border border-teal-200">
            {isCentral ? 'ส่วนกลาง: ลงนาม · BG · อากร · ส่งไปรษณีย์' : `${currentRole.name}`}
          </span>
          <span className="text-slate-500">ทั้งหมด {kpiCounts.total} คำขอ</span>
        </div>

        <button
          onClick={openBlankCreateModal}
          className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>แจ้งขอเอกสาร / BG / อากร</span>
        </button>
      </div>

      {/* 2. 3 KPI Cards (Pipeline Filter) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <button
          onClick={() => setStatusFilter(statusFilter === 'requested' ? 'all' : 'requested')}
          className={`text-left p-4 rounded-xl border transition-all bg-white ${
            statusFilter === 'requested'
              ? 'border-amber-500 ring-1 ring-amber-400 shadow-sm'
              : 'border-slate-200 hover:border-amber-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-semibold">รอส่วนกลางรับเรื่อง</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{kpiCounts.requested} คำขอ</div>
        </button>

        <button
          onClick={() => setStatusFilter(statusFilter === 'in_progress' ? 'all' : 'in_progress')}
          className={`text-left p-4 rounded-xl border transition-all bg-white ${
            statusFilter === 'in_progress'
              ? 'border-blue-500 ring-1 ring-blue-400 shadow-sm'
              : 'border-slate-200 hover:border-blue-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-semibold">กำลังลงนาม &amp; เตรียมชุด</span>
            <PenTool className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{kpiCounts.inProgress} คำขอ</div>
        </button>

        <button
          onClick={() => setStatusFilter(statusFilter === 'shipped' ? 'all' : 'shipped')}
          className={`text-left p-4 rounded-xl border transition-all bg-white ${
            statusFilter === 'shipped'
              ? 'border-emerald-600 ring-1 ring-emerald-500 shadow-sm'
              : 'border-slate-200 hover:border-emerald-300 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-semibold">ส่งไปรษณีย์ / ส่งมอบไฟล์แล้ว</span>
            <Truck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{kpiCounts.shipped} คำขอ</div>
        </button>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาเลขคำขอ, รพ., สัญญา/PO, AM, เลขพัสดุ..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-teal-600 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isCentral && (
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="p-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium"
            >
              <option value="all">ทุกภูมิภาค</option>
              <option value="ภาคกลาง">ภาคกลาง</option>
              <option value="ภาคเหนือ">ภาคเหนือ</option>
              <option value="ภาคตะวันออกเฉียงเหนือ">ภาคตะวันออกเฉียงเหนือ</option>
              <option value="ภาคตะวันออก">ภาคตะวันออก</option>
              <option value="ภาคตะวันตก">ภาคตะวันตก</option>
              <option value="ภาคใต้">ภาคใต้</option>
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="p-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium"
          >
            <option value="all">ทุกสถานะ ({kpiCounts.total})</option>
            <option value="requested">รอส่วนกลางรับเรื่อง ({kpiCounts.requested})</option>
            <option value="in_progress">กำลังลงนาม / พร้อมส่ง ({kpiCounts.inProgress})</option>
            <option value="shipped">ส่งไปรษณีย์ / ส่งมอบไฟล์แล้ว ({kpiCounts.shipped})</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyWithStamp((v) => !v)}
            className={`px-3 py-2 text-xs rounded-lg border font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              onlyWithStamp
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>เฉพาะขออากร</span>
          </button>

          <button
            type="button"
            onClick={() => setOnlyWithBg((v) => !v)}
            className={`px-3 py-2 text-xs rounded-lg border font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              onlyWithBg
                ? 'bg-indigo-700 text-white border-indigo-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>เฉพาะขอ BG</span>
          </button>

          <button
            type="button"
            onClick={() => setOnlyDigital((v) => !v)}
            className={`px-3 py-2 text-xs rounded-lg border font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              onlyDigital
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>เฉพาะขอไฟล์ (ไม่จัดส่ง)</span>
          </button>
        </div>
      </div>

      {/* 4. Requests Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-100/90 text-slate-700 font-bold border-b border-slate-200">
                <th className="py-3 px-3.5 whitespace-nowrap">เลขที่คำขอ</th>
                <th className="py-3 px-3.5 whitespace-nowrap">โรงพยาบาลปลายทาง</th>
                <th className="py-3 px-3.5 whitespace-nowrap">รายการ / เอกสารอ้างอิง</th>
                <th className="py-3 px-3 whitespace-nowrap">เอกสารบริษัท / อากร</th>
                <th className="py-3 px-3 whitespace-nowrap">ผู้ขอ / วันที่ยื่น</th>
                <th className="py-3 px-3 whitespace-nowrap">สถานะ / พัสดุ</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRequests.length > 0 ? (
                filteredRequests.map((req) => {
                  const meta = STATUS_META[req.status];
                  const docsCount = countCheckedDocs(req.supportingDocs);

                  return (
                    <tr
                      key={req.id}
                      onClick={() => handleOpenDetail(req)}
                      className="hover:bg-teal-50/40 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-3.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 group-hover:text-teal-700">
                          {req.requestNumber}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              req.urgentLevel === 'urgent'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {req.urgentLevel === 'urgent' ? 'ด่วนมาก' : 'ปกติ'}
                          </span>
                        </div>
                        {req.urgentLevel === 'urgent' && req.urgentReason && (
                          <div
                            className="text-[10px] text-rose-700 mt-0.5 max-w-[165px] truncate"
                            title={req.urgentReason}
                          >
                            {req.urgentReason}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3.5">
                        <div className="font-bold text-slate-900">{formatTableHospitalName(req.hospitalName)}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono bg-slate-100 text-slate-700 px-1.5 rounded text-[10px] font-bold">
                            H:{req.hcode}
                          </span>
                          <span>{req.province}</span>
                          <span>·</span>
                          <span className="text-slate-600 font-medium">{req.region}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3.5">
                        <div className="font-semibold text-slate-800">
                          {REQUEST_TYPE_LABELS[req.requestType]}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          อ้างอิง: {req.referenceDocNumber && req.referenceDocNumber !== '-' ? req.referenceDocNumber : 'ไม่ระบุ'}
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex flex-col items-start gap-1">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-[11px] whitespace-nowrap">
                            <FileCheck2 className="w-3.5 h-3.5 text-teal-700" />
                            <span>แนบ {docsCount} รายการ</span>
                          </span>
                          {req.supportingDocs.otherDocsNote && (
                            <span
                              className="inline-block max-w-[180px] truncate px-2 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200 text-[10px]"
                              title={`อื่นๆ: ${req.supportingDocs.otherDocsNote}`}
                            >
                              อื่นๆ: {req.supportingDocs.otherDocsNote}
                            </span>
                          )}
                          {req.stampDutyRequest?.required && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-semibold text-[10px] whitespace-nowrap ${
                                STAMP_STATUS_LABELS[req.stampDutyRequest.fulfillmentStatus].cls
                              }`}
                            >
                              <Receipt className="w-3 h-3" />
                              <span className="tabular-nums">
                                ขออากร {req.stampDutyRequest.totalStampAmount.toLocaleString()} บ.
                              </span>
                            </span>
                          )}
                          {req.bgRequest?.required && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-semibold text-[10px] whitespace-nowrap ${
                                BG_STATUS_LABELS[req.bgRequest.fulfillmentStatus].cls
                              }`}
                            >
                              <Landmark className="w-3 h-3" />
                              <span className="tabular-nums">
                                ขอ BG {req.bgRequest.guaranteeAmount.toLocaleString()} บ.
                              </span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-800">{req.requesterName}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          ยื่นเมื่อ {req.requestedAt}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}
                          >
                            <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                            <span>
                              {req.deliveryMode === 'digital_only' && req.status === 'shipped'
                                ? 'ส่งมอบไฟล์แล้ว'
                                : req.deliveryMode === 'digital_only' && req.status === 'signing'
                                ? 'กำลังเตรียมไฟล์'
                                : meta.label}
                            </span>
                          </span>
                          {req.deliveryMode === 'digital_only' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.2 rounded">
                              <FileDown className="w-3 h-3" />
                              <span>รับไฟล์เท่านั้น · ไม่จัดส่ง รพ.</span>
                            </span>
                          ) : (
                            req.trackingNumber && (
                              <div className="text-[11px] font-mono text-teal-800 font-bold">
                                {req.courierName}: {req.trackingNumber}
                              </div>
                            )
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(req);
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md inline-flex items-center gap-1"
                        >
                          <span>{isCentral ? 'ดำเนินการ' : 'ติดตามสถานะ'}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                    ไม่พบรายการคำขอเอกสารตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Create New Document Request Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[92vh]">
            <div className="p-4 sm:p-5 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
                  <Send className="w-4 h-4" />
                </div>
                  <h3 className="font-bold text-base text-slate-900">
                    แจ้งขอเอกสาร &amp; ลงนามส่วนกลาง
                  </h3>
              </div>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCreate} className="p-5 space-y-5 overflow-y-auto text-xs flex-1">
              {createError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              {/* Step 1: Select Hospital from System Database */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 gap-2">
                  <label className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-teal-700" />
                    <span>1. ค้นหาและเลือกโรงพยาบาลจากฐานระบบ</span>
                  </label>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    ฐานข้อมูลระบบ {hospitals.length.toLocaleString()} แห่ง
                  </span>
                </div>

                {/* Search Box + Clickable Results List */}
                <div className="relative space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={hospitalSearch}
                        onFocus={() => setIsHospitalPickerOpen(true)}
                        onChange={(e) => {
                          setHospitalSearch(e.target.value);
                          setIsHospitalPickerOpen(true);
                        }}
                        placeholder="พิมพ์ค้นหาชื่อโรงพยาบาล, H-Code, จังหวัด หรือเลขที่สัญญา..."
                        className="w-full pl-8 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-teal-600 focus:bg-white text-slate-900"
                      />
                      {hospitalSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setHospitalSearch('');
                            setIsHospitalPickerOpen(true);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                          title="ล้างคำค้นหา"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsHospitalPickerOpen((v) => !v)}
                      className="px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg font-semibold text-slate-700 shrink-0 whitespace-nowrap"
                    >
                      {isHospitalPickerOpen ? 'ซ่อนรายการ' : 'เลือกรายชื่อ รพ.'}
                    </button>
                  </div>

                  {/* Clickable Hospital Picker List */}
                  {(isHospitalPickerOpen || hospitalSearch.trim().length > 0) && (
                    <div className="border border-teal-300 rounded-xl bg-white shadow-md overflow-hidden">
                      <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
                        <span>
                          {hospitalSearch.trim()
                            ? `ผลการค้นหา "${hospitalSearch.trim()}" (${filteredHospitalsForPicker.length} รายการ)`
                            : `รายชื่อโรงพยาบาลในระบบ (แสดง ${filteredHospitalsForPicker.length} จาก ${hospitals.length} แห่ง)`}
                        </span>
                        <span className="text-teal-700 font-semibold">คลิกเพื่อเลือกโรงพยาบาล</span>
                      </div>

                      {filteredHospitalsForPicker.length > 0 ? (
                        <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                          {filteredHospitalsForPicker.map((h) => {
                            const isSelected = h.id === selectedHospitalId;
                            return (
                              <button
                                key={h.id}
                                type="button"
                                onClick={() => {
                                  applyHospitalToForm(h, reqType);
                                  setHospitalSearch('');
                                  setIsHospitalPickerOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                                  isSelected ? 'bg-teal-50/90' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-slate-900">{h.name}</span>
                                    <span className="font-mono text-[10px] bg-slate-900 text-white px-1.5 py-0.2 rounded font-bold">
                                      H:{h.hcode}
                                    </span>
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                      {h.region}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                    <span>{h.province}</span>
                                    <span>·</span>
                                    <span className="font-mono text-slate-600">
                                      สัญญา: {h.contractNumber || '-'}
                                    </span>
                                  </div>
                                </div>
                                <span
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold shrink-0 whitespace-nowrap ${
                                    isSelected
                                      ? 'bg-teal-700 text-white'
                                      : 'bg-teal-50 text-teal-800 border border-teal-200'
                                  }`}
                                >
                                  {isSelected ? 'เลือกอยู่' : 'เลือก'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-4 text-center text-slate-500">
                          ไม่พบโรงพยาบาลที่ตรงกับคำค้นหา "{hospitalSearch}"
                        </div>
                      )}
                    </div>
                  )}

                  {/* Selected Hospital Preview Pill */}
                  {selectedHospitalForCreate && (
                    <div className="p-3 bg-teal-50/60 border border-teal-200 rounded-xl flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-teal-800 uppercase tracking-wide">
                          โรงพยาบาลที่เลือก
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="font-bold text-slate-900 text-sm">
                            {selectedHospitalForCreate.name}
                          </span>
                          <span className="font-mono text-[10px] bg-slate-900 text-white px-1.5 py-0.2 rounded font-bold">
                            H:{selectedHospitalForCreate.hcode}
                          </span>
                          <span className="text-[11px] text-slate-600">
                            {selectedHospitalForCreate.province} · {selectedHospitalForCreate.region}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsHospitalPickerOpen(true)}
                        className="px-2.5 py-1 bg-white hover:bg-teal-50 border border-teal-300 rounded-lg text-[11px] font-semibold text-teal-800 shrink-0 whitespace-nowrap"
                      >
                        เปลี่ยน รพ.
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Step 2: Request Details */}
              <div className="space-y-3">
                <label className="font-bold text-slate-900 text-sm flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
                  <FileText className="w-4 h-4 text-teal-700" />
                  <span>2. รายละเอียดสัญญา / ใบสั่งจ้าง</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ประเภทคำขอ</label>
                    <select
                      value={reqType}
                      onChange={(e) => {
                        const nextType = e.target.value as DocumentDispatchRequest['requestType'];
                        setReqType(nextType);
                        const hosp = hospitals.find((h) => h.id === selectedHospitalId);
                        if (hosp) applyHospitalToForm(hosp, nextType);
                      }}
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md focus:outline-teal-600"
                    >
                      <option value="contract_and_po">ลงนามสัญญาจ้าง + ใบสั่งจ้าง (PO)</option>
                      <option value="po_signing">ลงนามใบสั่งจ้าง (PO) อย่างเดียว</option>
                      <option value="contract_signing">ลงนามสัญญาจ้างหลักอย่างเดียว</option>
                      <option value="company_docs_only">ขอชุดเอกสารบริษัท &amp; มอบอำนาจ</option>
                      <option value="bg_request">ขอออกหนังสือค้ำประกัน (BG)</option>
                      <option value="stamp_duty_only">ขออากรแสตมป์อย่างเดียว (ติดสัญญา / มอบอำนาจ)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      เลขที่สัญญา / เลขที่ใบสั่งจ้าง (PO) อ้างอิง <span className="text-slate-400 font-normal">(ไม่บังคับ)</span>
                    </label>
                    <input
                      type="text"
                      value={refDocNo}
                      onChange={(e) => setRefDocNo(e.target.value)}
                      placeholder="ระบุถ้ามี เช่น CNT-2569-xxx / PO-xxx (เว้นว่างได้)"
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-mono focus:outline-teal-600 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ระดับความเร่งด่วน</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setUrgentLevel('normal');
                          setUrgentReason('');
                        }}
                        className={`py-2 px-2.5 rounded-md border text-center font-semibold transition-all ${
                          urgentLevel === 'normal'
                            ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-white'
                        }`}
                      >
                        ปกติ (3-5 วันทำการ)
                      </button>
                      <button
                        type="button"
                        onClick={() => setUrgentLevel('urgent')}
                        className={`py-2 px-2.5 rounded-md border text-center font-semibold transition-all ${
                          urgentLevel === 'urgent'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-rose-50 hover:text-rose-700'
                        }`}
                      >
                        ด่วนมาก (เร่งดำเนินการ)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">แนบไฟล์ร่างสัญญา/ใบสั่งจ้าง (.PDF/.PNG)</label>
                    <label className="w-full p-2 bg-white hover:bg-teal-50 border border-dashed border-teal-400 rounded-md cursor-pointer flex items-center justify-center gap-1.5 text-teal-800 font-semibold">
                      <Upload className="w-3.5 h-3.5" />
                      <span className="truncate">
                        {amAttachedFileName ? amAttachedFileName : 'เลือกไฟล์แนบ'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.png,application/pdf,image/png"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setAmAttachedFileName(file.name);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {urgentLevel === 'urgent' && (
                  <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-lg space-y-2">
                    <label className="block font-bold text-rose-900">
                      เหตุผลความเร่งด่วน <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={urgentReason}
                      onChange={(e) => setUrgentReason(e.target.value)}
                      placeholder="ระบุเหตุผลที่ต้องเร่งดำเนินการ เช่น รพ. นัดเซ็นสัญญาวันศุกร์ / ใกล้ปิดรับเอกสาร e-GP..."
                      className="w-full p-2 bg-white border border-rose-300 rounded-md focus:outline-rose-600 text-slate-900"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'รพ. นัดลงนามสัญญาด่วน',
                        'ใกล้กำหนดปิดยื่นเอกสาร e-GP',
                        'รพ. เร่งเบิกจ่ายงวดงบประมาณ',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setUrgentReason(preset)}
                          className="px-2 py-0.5 text-[11px] bg-white hover:bg-rose-100 text-rose-800 border border-rose-200 rounded font-medium transition-colors"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Step 3: Requested Supporting Docs Checklist + Explicit Other Option */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 gap-2">
                  <label className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-teal-700" />
                    <span>3. เอกสารที่ต้องการ (เอกสารบริษัท &amp; มอบอำนาจ)</span>
                  </label>
                  <span className="text-[11px] text-slate-500">
                    เลือกแล้ว {countCheckedDocs({ ...createDocsChecklist, bgDocument: false })} รายการ
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CORE_SUPPORTING_DOC_LABELS.map((item) => (
                    <label
                      key={item.key}
                      className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2.5 transition-all ${
                        createDocsChecklist[item.key]
                          ? 'bg-teal-50/70 border-teal-300'
                          : 'bg-slate-50 border-slate-200 hover:bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={!!createDocsChecklist[item.key]}
                        onChange={(e) =>
                          setCreateDocsChecklist((prev) => ({
                            ...prev,
                            [item.key]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 rounded text-teal-600 focus:ring-teal-500"
                      />
                      <div>
                        <div className="font-bold text-slate-900">{item.label}</div>
                        <div className="text-[11px] text-slate-500">{item.desc}</div>
                      </div>
                    </label>
                  ))}

                  {/* Explicit 'อื่นๆ' option with custom text input */}
                  <label
                    className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2.5 transition-all ${
                      createDocsChecklist.otherDocsEnabled
                        ? 'bg-teal-50/70 border-teal-400 ring-1 ring-teal-300'
                        : 'bg-slate-50 border-slate-200 hover:bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={!!createDocsChecklist.otherDocsEnabled}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setCreateDocsChecklist((prev) => ({
                          ...prev,
                          otherDocsEnabled: checked,
                          otherDocsNote: checked ? prev.otherDocsNote || '' : '',
                        }));
                      }}
                      className="mt-0.5 rounded text-teal-600 focus:ring-teal-500"
                    />
                    <div>
                      <div className="font-bold text-slate-900">อื่นๆ (ระบุข้อความเพิ่มเติม)</div>
                      <div className="text-[11px] text-slate-500">พิมพ์ชื่อเอกสารหรือรายละเอียดที่ต้องการเพิ่ม</div>
                    </div>
                  </label>
                </div>

                {createDocsChecklist.otherDocsEnabled && (
                  <div className="p-3 bg-teal-50/50 border border-teal-200 rounded-xl space-y-2">
                    <label className="block font-bold text-teal-950">
                      ระบุรายละเอียดเอกสารอื่นๆ ที่ต้องการ <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={createDocsChecklist.otherDocsNote || ''}
                      onChange={(e) =>
                        setCreateDocsChecklist((prev) => ({ ...prev, otherDocsNote: e.target.value }))
                      }
                      placeholder="พิมพ์ชื่อเอกสารที่ต้องการ เช่น สำเนา ภ.พ.09, หนังสือรับรองผลงาน, แคตตาล็อกสินค้า, ใบเสนอราคาที่ลงนามแล้ว..."
                      className="w-full p-2.5 bg-white border border-teal-300 rounded-lg focus:outline-teal-600 text-slate-900"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'สำเนา ภ.พ.09',
                        'หนังสือรับรองผลงาน',
                        'ใบเสนอราคาลงนามประทับตรา',
                        'แคตตาล็อก / สเปคสินค้า',
                      ].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            setCreateDocsChecklist((prev) => {
                              const current = (prev.otherDocsNote || '').trim();
                              if (current.includes(chip)) return prev;
                              return {
                                ...prev,
                                otherDocsNote: current ? `${current}, ${chip}` : chip,
                              };
                            })
                          }
                          className="px-2 py-0.5 text-[11px] bg-white hover:bg-teal-100 text-teal-800 border border-teal-200 rounded font-medium transition-colors"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Step 3.5: Stamp Duty Request (ขออากรแสตมป์ติดสัญญา & มอบอำนาจ) */}
              <div className="p-4 bg-amber-50/40 rounded-xl border border-amber-200 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        4. ขออากรแสตมป์
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        สัญญา 0.1% (ขั้นต่ำ 1 บ.) · มอบอำนาจ 10/30 บ. · คู่ฉบับ 5 บ.
                      </p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded-lg border border-amber-300 shadow-2xs">
                    <input
                      type="checkbox"
                      checked={needStampDuty}
                      onChange={(e) => setNeedStampDuty(e.target.checked)}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span className="font-bold text-amber-950">
                      {needStampDuty ? 'ต้องการขออากรแสตมป์ด้วย' : 'ไม่ขออากรแสตมป์'}
                    </span>
                  </label>
                </div>

                {needStampDuty && (
                  <div className="space-y-3 pt-2 border-t border-amber-200/70">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">รูปแบบอากรแสตมป์ที่ต้องการ</label>
                        <select
                          value={stampType}
                          onChange={(e) =>
                            setStampType(e.target.value as StampDutyRequestInfo['stampType'])
                          }
                          className="w-full p-2 bg-white border border-slate-300 rounded-md focus:outline-teal-600"
                        >
                          <option value="physical_stamp">ดวงอากรแสตมป์จริง (ส่งไปรษณีย์พร้อมสัญญา)</option>
                          <option value="e_stamp">ชำระอากรอิเล็กทรอนิกส์ อ.ส.9 (e-Stamp)</option>
                          <option value="both">ทั้งดวงอากรจริง + ใบเสร็จ อ.ส.9</option>
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold text-slate-700">มูลค่าสัญญาฐานคำนวณ (บาท)</label>
                          <button
                            type="button"
                            onClick={() => setContractStampAmt(Math.ceil(Math.max(0, stampContractBasis) / 1000))}
                            className="text-[10px] font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 px-2 py-0.5 rounded flex items-center gap-1"
                          >
                            <Calculator className="w-3 h-3" />
                            <span>คำนวณ 0.1%</span>
                          </button>
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={stampContractBasis || ''}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setStampContractBasis(val);
                            setContractStampAmt(Math.ceil(Math.max(0, val) / 1000));
                          }}
                          className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono font-semibold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">อากรติดสัญญา (บาท)</label>
                        <input
                          type="number"
                          min={0}
                          value={contractStampAmt}
                          onChange={(e) => setContractStampAmt(Number(e.target.value))}
                          className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono font-bold text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">อากรหนังสือมอบอำนาจ</label>
                        <div className="flex gap-1">
                          {[0, 10, 30].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setPoaStampAmt(amt)}
                              className={`flex-1 py-2 rounded-md border font-mono font-bold transition-colors ${
                                poaStampAmt === amt
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {amt} บ.
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">อากรคู่ฉบับสัญญา</label>
                        <div className="flex gap-1">
                          {[0, 5].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setDupStampAmt(amt)}
                              className={`flex-1 py-2 rounded-md border font-mono font-bold transition-colors ${
                                dupStampAmt === amt
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {amt === 0 ? 'ไม่ใช้' : `${amt} บ.`}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-amber-200 flex items-center justify-between flex-wrap gap-2">
                      <span className="text-slate-600 font-medium">
                        ยอดรวมอากรแสตมป์:
                      </span>
                      <span className="text-base font-extrabold text-amber-900 font-mono">
                        {totalStampCalculated.toLocaleString()} บาท
                      </span>
                    </div>

                    <input
                      type="text"
                      value={stampReqNotes}
                      onChange={(e) => setStampReqNotes(e.target.value)}
                      placeholder="หมายเหตุอากร (ถ้ามี)..."
                      className="w-full p-2 bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                )}
              </div>

              {/* Step 5: Bank Guarantee (BG) Request — Unified Control + Anti-Duplicate Guard */}
              <div className="p-4 bg-indigo-50/40 rounded-xl border border-indigo-200 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-800 flex items-center justify-center shrink-0">
                      <Landmark className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        5. หนังสือค้ำประกัน (Bank Guarantee : BG)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        จัดการในจุดเดียว — ตรวจสอบ BG เดิมในระบบอัตโนมัติเพื่อลดการกดขอซ้ำซ้อน
                      </p>
                    </div>
                  </div>
                  {reqType === 'bg_request' && (
                    <span className="px-2.5 py-1 rounded-md bg-indigo-700 text-white text-[11px] font-bold">
                      เปิดขอออก BG อัตโนมัติตามประเภทคำขอ
                    </span>
                  )}
                </div>

                {/* Alert if hospital ALREADY has an active/pending BG request in pipeline */}
                {existingActiveBgRequest && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div className="text-[11px] text-amber-950 space-y-0.5">
                        <div className="font-bold">
                          พบคำขอออก BG ที่กำลังดำเนินการอยู่แล้ว ({existingActiveBgRequest.requestNumber})
                        </div>
                        <div className="text-amber-800">
                          สถานะ: {BG_STATUS_LABELS[existingActiveBgRequest.bgRequest!.fulfillmentStatus].label} · วงเงิน{' '}
                          {existingActiveBgRequest.bgRequest!.guaranteeAmount.toLocaleString()} บาท · ยื่นเมื่อ{' '}
                          {existingActiveBgRequest.requestedAt}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreateOpen(false);
                        handleOpenDetail(existingActiveBgRequest);
                      }}
                      className="px-2.5 py-1.5 bg-white hover:bg-amber-100 border border-amber-400 rounded-lg text-[11px] font-bold text-amber-950 shrink-0"
                    >
                      เปิดดูคำขอเดิม ({existingActiveBgRequest.requestNumber})
                    </button>
                  </div>
                )}

                {/* Existing System BG Info (when hospital already has BG on file) */}
                {existingSystemBg && (
                  <div className="p-3 bg-white border border-indigo-200 rounded-xl flex items-center justify-between gap-3 flex-wrap">
                    <div className="text-[11px] space-y-0.5">
                      <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>รพ. มีหนังสือค้ำประกันในระบบแล้ว: {existingSystemBg.bgNumber}</span>
                      </div>
                      <div className="text-slate-600">
                        {existingSystemBg.bankName} · วงเงิน{' '}
                        <strong className="text-slate-900">{existingSystemBg.guaranteeAmount.toLocaleString()} บาท</strong> ·
                        หมดอายุ {existingSystemBg.expiryDate}
                      </div>
                    </div>
                  </div>
                )}

                {/* Unified BG Selection (skip redundant toggle when reqType is already 'bg_request') */}
                {reqType !== 'bg_request' && (
                  <div className={`grid grid-cols-1 ${existingSystemBg ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2.5`}>
                    <button
                      type="button"
                      onClick={() => {
                        setBgActionMode('none');
                        setConfirmDuplicateBg(false);
                        setCreateDocsChecklist((prev) => ({ ...prev, bgDocument: false }));
                      }}
                      className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                        bgActionMode === 'none'
                          ? 'bg-white border-slate-700 ring-1 ring-slate-600 shadow-2xs'
                          : 'bg-white/60 border-slate-200 hover:bg-white'
                      }`}
                    >
                      <X className={`w-4 h-4 mt-0.5 shrink-0 ${bgActionMode === 'none' ? 'text-slate-800' : 'text-slate-400'}`} />
                      <div>
                        <div className="font-bold text-slate-900">ไม่ใช้ / ไม่ขอ BG</div>
                        <div className="text-[11px] text-slate-500">ไม่ต้องแนบหรือยื่นขอ BG</div>
                      </div>
                    </button>

                    {existingSystemBg && (
                      <button
                        type="button"
                        onClick={() => {
                          setBgActionMode('use_existing');
                          setConfirmDuplicateBg(false);
                          setCreateDocsChecklist((prev) => ({ ...prev, bgDocument: true }));
                        }}
                        className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                          bgActionMode === 'use_existing'
                            ? 'bg-white border-emerald-700 ring-1 ring-emerald-600 shadow-2xs'
                            : 'bg-white/60 border-emerald-200 hover:bg-white'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            bgActionMode === 'use_existing' ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        />
                        <div>
                          <div className="font-bold text-emerald-950">ใช้ BG เดิมในระบบ</div>
                          <div className="text-[11px] text-slate-500">แนบสำเนาเดิม ไม่ต้องขอออกใหม่</div>
                        </div>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setBgActionMode('issue_new');
                        setCreateDocsChecklist((prev) => ({ ...prev, bgDocument: true }));
                      }}
                      className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                        bgActionMode === 'issue_new'
                          ? 'bg-white border-indigo-700 ring-1 ring-indigo-600 shadow-2xs'
                          : 'bg-white/60 border-indigo-200/80 hover:bg-white'
                      }`}
                    >
                      <Landmark
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          bgActionMode === 'issue_new' ? 'text-indigo-700' : 'text-slate-400'
                        }`}
                      />
                      <div>
                        <div className="font-bold text-indigo-950">ขอออก BG ใหม่กับธนาคาร</div>
                        <div className="text-[11px] text-slate-500">ส่งส่วนกลางดำเนินการออก BG ใหม่</div>
                      </div>
                    </button>
                  </div>
                )}

                {bgActionMode === 'use_existing' && existingSystemBg && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-900 flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      ระบบจะอ้างอิงหนังสือค้ำประกันเดิม <strong>{existingSystemBg.bgNumber}</strong> (
                      {existingSystemBg.fileName || existingSystemBg.bankName}) แนบในคำขอนี้โดยไม่ส่งคำขอออก BG ซ้ำซ้อน
                    </span>
                  </div>
                )}

                {bgActionMode === 'issue_new' && (
                  <div className="space-y-3 pt-2 border-t border-indigo-200/70">
                    {existingActiveBgRequest && (
                      <label className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-amber-950">
                        <input
                          type="checkbox"
                          checked={confirmDuplicateBg}
                          onChange={(e) => setConfirmDuplicateBg(e.target.checked)}
                          className="rounded text-amber-600 focus:ring-amber-500"
                        />
                        <span>
                          ยืนยันต้องการขอออก BG เพิ่มอีกฉบับ (คนละสัญญา/ซองกับคำขอเดิม {existingActiveBgRequest.requestNumber})
                        </span>
                      </label>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">วัตถุประสงค์การค้ำประกัน</label>
                        <select
                          value={bgPurpose}
                          onChange={(e) =>
                            setBgPurpose(e.target.value as BankGuaranteeRequestInfo['bgPurpose'])
                          }
                          className="w-full p-2 bg-white border border-slate-300 rounded-md focus:outline-teal-600"
                        >
                          <option value="contract_guarantee">ค้ำประกันสัญญา (Performance BG)</option>
                          <option value="bid_guarantee">ค้ำประกันซองเสนอราคา (Bid Bond)</option>
                          <option value="advance_guarantee">ค้ำประกันรับเงินล่วงหน้า (Advance BG)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">ธนาคารที่ต้องการออก BG</label>
                        <select
                          value={bgPreferredBank}
                          onChange={(e) => setBgPreferredBank(e.target.value)}
                          className="w-full p-2 bg-white border border-slate-300 rounded-md focus:outline-teal-600"
                        >
                          <option value="ธนาคารกรุงไทย จำกัด (มหาชน)">ธนาคารกรุงไทย จำกัด (มหาชน)</option>
                          <option value="ธนาคารกสิกรไทย จำกัด (มหาชน)">ธนาคารกสิกรไทย จำกัด (มหาชน)</option>
                          <option value="ธนาคารไทยพาณิชย์ จำกัด (มหาชน)">ธนาคารไทยพาณิชย์ จำกัด (มหาชน)</option>
                          <option value="ธนาคารกรุงเทพ จำกัด (มหาชน)">ธนาคารกรุงเทพ จำกัด (มหาชน)</option>
                          <option value="ธนาคารกรุงศรีอยุธยา จำกัด (มหาชน)">ธนาคารกรุงศรีอยุธยา จำกัด (มหาชน)</option>
                          <option value="ตามความเหมาะสม (ให้ส่วนกลางเลือก)">ตามความเหมาะสม (ให้ส่วนกลางเลือก)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">มูลค่าสัญญาฐานคำนวณ (บาท)</label>
                        <input
                          type="number"
                          min={0}
                          value={bgContractBasis || ''}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value));
                            setBgContractBasis(val);
                            setBgAmount(Math.round((val * bgPercent) / 100));
                          }}
                          className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">อัตราค้ำประกัน (%)</label>
                        <div className="flex items-center gap-1">
                          {[5, 10].map((pctVal) => (
                            <button
                              key={pctVal}
                              type="button"
                              onClick={() => {
                                setBgPercent(pctVal);
                                setBgAmount(Math.round((bgContractBasis * pctVal) / 100));
                              }}
                              className={`px-2.5 py-2 rounded-md border font-mono font-bold transition-colors ${
                                bgPercent === pctVal
                                  ? 'bg-indigo-700 text-white border-indigo-700'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {pctVal}%
                            </button>
                          ))}
                          <input
                            type="number"
                            min={0.5}
                            max={100}
                            step="0.5"
                            value={bgPercent}
                            onChange={(e) => {
                              const pctVal = Math.max(0, Number(e.target.value));
                              setBgPercent(pctVal);
                              setBgAmount(Math.round((bgContractBasis * pctVal) / 100));
                            }}
                            className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono font-bold text-center"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">วงเงิน BG ที่ขอออก (บาท)</label>
                        <input
                          type="number"
                          min={1}
                          value={bgAmount || ''}
                          onChange={(e) => setBgAmount(Math.max(0, Number(e.target.value)))}
                          className="w-full p-2 bg-white border border-indigo-300 rounded-md font-mono font-bold text-indigo-950"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">ชื่อผู้รับผลประโยชน์ (รพ. / หน่วยงาน)</label>
                        <input
                          type="text"
                          value={bgBeneficiaryName}
                          onChange={(e) => setBgBeneficiaryName(e.target.value)}
                          placeholder="เช่น โรงพยาบาล..."
                          className="w-full p-2 bg-white border border-slate-300 rounded-md"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">เลขที่หนังสือเชิญชวน / ประกาศ e-GP</label>
                        <input
                          type="text"
                          value={bgInvitationDocNo}
                          onChange={(e) => setBgInvitationDocNo(e.target.value)}
                          placeholder="เช่น สธ 0207/ว xxxx"
                          className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">วันเริ่มต้นค้ำประกัน</label>
                        <input
                          type="date"
                          value={bgStartDate}
                          onChange={(e) => setBgStartDate(e.target.value)}
                          className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">วันสิ้นสุดการค้ำประกัน</label>
                        <input
                          type="date"
                          value={bgExpiryDate}
                          onChange={(e) => setBgExpiryDate(e.target.value)}
                          className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                    </div>

                    <input
                      type="text"
                      value={bgReqNotes}
                      onChange={(e) => setBgReqNotes(e.target.value)}
                      placeholder="เงื่อนไขพิเศษหรือแบบฟอร์ม BG ของ รพ. (ถ้ามี)..."
                      className="w-full p-2 bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                )}
              </div>

              {/* Step 6: Delivery Mode (Postal Shipping vs Digital File Only) */}
              <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <label className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-teal-700" />
                  <span>6. รูปแบบการรับเอกสาร</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('postal_shipping')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                      deliveryMode === 'postal_shipping'
                        ? 'bg-white border-teal-700 ring-1 ring-teal-600'
                        : 'bg-white/60 border-slate-200 hover:bg-white'
                    }`}
                  >
                    <Truck className={`w-4 h-4 mt-0.5 shrink-0 ${deliveryMode === 'postal_shipping' ? 'text-teal-700' : 'text-slate-400'}`} />
                    <div>
                      <div className="font-bold text-slate-900">จัดส่งไปรษณีย์ไปยัง รพ.</div>
                      <div className="text-[11px] text-slate-500">ส่วนกลางส่งตัวจริงทางไปรษณีย์ / ขนส่ง</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryMode('digital_only')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                      deliveryMode === 'digital_only'
                        ? 'bg-white border-teal-700 ring-1 ring-teal-600'
                        : 'bg-white/60 border-slate-200 hover:bg-white'
                    }`}
                  >
                    <FileDown className={`w-4 h-4 mt-0.5 shrink-0 ${deliveryMode === 'digital_only' ? 'text-teal-700' : 'text-slate-400'}`} />
                    <div>
                      <div className="font-bold text-slate-900">ขอเป็นไฟล์เท่านั้น (ไม่ต้องจัดส่ง รพ.)</div>
                      <div className="text-[11px] text-slate-500">รับไฟล์สแกน PDF ผ่านระบบ / อีเมล ไม่ส่งพัสดุ</div>
                    </div>
                  </button>
                </div>

                {deliveryMode === 'postal_shipping' ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">ผู้รับ / แผนก</label>
                        <input
                          type="text"
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          className="w-full p-2 bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">เบอร์โทร</label>
                        <input
                          type="text"
                          value={recipientPhone}
                          onChange={(e) => setRecipientPhone(e.target.value)}
                          className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">ที่อยู่จัดส่ง</label>
                      <textarea
                        rows={2}
                        required
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        className="w-full p-2 bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                  </>
                ) : (
                  <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-lg space-y-2">
                    <div className="text-[11px] font-semibold text-teal-900">
                      ไม่ต้องจัดส่งเอกสารตัวจริงไปยังโรงพยาบาล — ส่วนกลางจะแนบไฟล์สแกนให้ดาวน์โหลดในคำขอนี้
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">อีเมลสำหรับรับไฟล์ (ถ้ามี)</label>
                      <input
                        type="email"
                        value={digitalRecipientEmail}
                        onChange={(e) => setDigitalRecipientEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">หมายเหตุถึงส่วนกลาง</label>
                  <textarea
                    rows={2}
                    value={amNotes}
                    onChange={(e) => setAmNotes(e.target.value)}
                    placeholder="รายละเอียดเพิ่มเติม..."
                    className="w-full p-2 bg-white border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-1.5 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>ส่งคำขอไปยังส่วนกลาง</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Detail & Central Processing Modal */}
      {activeRequest && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-white border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-sm font-bold px-2.5 py-0.5 rounded bg-slate-900 text-white">
                    {activeRequest.requestNumber}
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    {activeRequest.hospitalName}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_META[activeRequest.status].badgeClass}`}
                  >
                    <span className={`w-2 h-2 rounded-full ${STATUS_META[activeRequest.status].dotClass}`} />
                    <span>{STATUS_META[activeRequest.status].label}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  ผู้แจ้งขอ: <strong className="text-slate-700">{activeRequest.requesterName}</strong> · ยื่นเมื่อ {activeRequest.requestedAt}
                </p>
              </div>

              <button
                onClick={() => setActiveRequestId(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Progress Pipeline */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 overflow-x-auto shrink-0">
              {activeRequest.deliveryMode === 'digital_only' ? (
                <div className="flex items-center justify-between gap-2">
                  {[
                    { key: 'requested', label: '1. AM แจ้งขอไฟล์' },
                    { key: 'signing', label: '2. ส่วนกลางเตรียมไฟล์ / BG' },
                    { key: 'shipped', label: '3. ส่งมอบไฟล์แล้ว' },
                  ].map((step, idx) => {
                    const currentDigitalIdx =
                      activeRequest.status === 'shipped'
                        ? 2
                        : activeRequest.status === 'signing' || activeRequest.status === 'ready_to_ship'
                        ? 1
                        : 0;
                    const isDone = idx <= currentDigitalIdx;
                    const isCurrent = idx === currentDigitalIdx;
                    return (
                      <div key={step.key} className="flex-1">
                        <div
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold ${
                            isCurrent
                              ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                              : isDone
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-white text-slate-400 border-slate-200'
                          }`}
                        >
                          {isDone && !isCurrent ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isCurrent ? 'bg-white' : 'bg-slate-300'
                              }`}
                            />
                          )}
                          <span className="truncate">{step.label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center justify-between min-w-[600px] gap-2">
                  {PIPELINE_STEPS.map((step, idx) => {
                    const currentIdx = STATUS_META[activeRequest.status].stepIndex;
                    const isDone = idx <= currentIdx;
                    const isCurrent = idx === currentIdx;

                    return (
                      <div key={step.status} className="flex items-center gap-2 flex-1">
                        <div
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold w-full ${
                            isCurrent
                              ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                              : isDone
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-white text-slate-400 border-slate-200'
                          }`}
                        >
                          {isDone && !isCurrent ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isCurrent ? 'bg-white' : 'bg-slate-300'
                              }`}
                            />
                          )}
                          <span className="truncate">{step.label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Body */}
            <div className="p-5 space-y-5 overflow-y-auto text-xs flex-1">
              {processError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{processError}</span>
                </div>
              )}

              {/* Grid: Request Info & Shipping Label */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-teal-700" />
                      <span>ข้อมูลคำขอและเอกสารอ้างอิง</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        const h = hospitals.find((item) => item.id === activeRequest.hospitalId);
                        if (h) {
                          setActiveRequestId(null);
                          onSelectHospital(h);
                        }
                      }}
                      className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 underline"
                    >
                      ดูแฟ้ม รพ.
                    </button>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">ประเภทคำขอ:</span>
                      <span className="font-bold text-slate-900">
                        {REQUEST_TYPE_LABELS[activeRequest.requestType]}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">เลขที่อ้างอิง (สัญญา/PO):</span>
                      <span className="font-mono font-bold text-teal-800">
                        {activeRequest.referenceDocNumber && activeRequest.referenceDocNumber !== '-'
                          ? activeRequest.referenceDocNumber
                          : 'ไม่ระบุ'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">ความเร่งด่วน:</span>
                      <span className={activeRequest.urgentLevel === 'urgent' ? 'font-bold text-rose-600' : 'text-slate-700'}>
                        {activeRequest.urgentLevel === 'urgent' ? 'ด่วนมาก' : 'ปกติ'}
                      </span>
                    </div>
                  </div>

                  {activeRequest.urgentLevel === 'urgent' && activeRequest.urgentReason && (
                    <div className="p-2.5 bg-rose-50 rounded-lg border border-rose-200 text-rose-900 leading-relaxed">
                      <span className="font-bold block mb-0.5">เหตุผลความเร่งด่วน:</span>
                      {activeRequest.urgentReason}
                    </div>
                  )}

                  {activeRequest.amAttachedFileName && (
                    <div className="p-2 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <Paperclip className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        <span className="font-medium text-slate-800 truncate">
                          ไฟล์จาก AM: {activeRequest.amAttachedFileName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyText(activeRequest.amAttachedFileName || '', 'amFile')}
                        className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 shrink-0 flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>{copiedLabel === 'amFile' ? 'โหลดแล้ว' : 'เปิดไฟล์'}</span>
                      </button>
                    </div>
                  )}

                  {activeRequest.amNotes && (
                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 text-slate-700 leading-relaxed">
                      <span className="font-bold text-slate-900 block mb-0.5">หมายเหตุจาก AM:</span>
                      {activeRequest.amNotes}
                    </div>
                  )}
                </div>

                {/* Postal Shipping Address OR Digital File Delivery Block */}
                {activeRequest.deliveryMode === 'digital_only' ? (
                  <div className="p-4 bg-teal-50/50 rounded-xl border border-teal-200 space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                          <FileDown className="w-4 h-4 text-teal-700" />
                          <span>รูปแบบการส่งมอบ: ขอเป็นไฟล์เท่านั้น</span>
                        </h4>
                        <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-900 text-[10px] font-bold border border-teal-300">
                          ไม่ต้องส่ง รพ.
                        </span>
                      </div>

                      <div className="p-3 bg-white rounded-lg border border-teal-200/80 space-y-1.5">
                        <div className="text-slate-700 font-semibold">
                          ไม่ต้องจัดส่งไปรษณีย์ไปยังโรงพยาบาล (รับไฟล์สแกน PDF ผ่านระบบ)
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>ผู้รับไฟล์: {activeRequest.requesterName}</span>
                        </div>
                        {activeRequest.digitalRecipientEmail && (
                          <div className="flex items-center gap-1.5 text-slate-700 font-mono">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            <span>{activeRequest.digitalRecipientEmail}</span>
                          </div>
                        )}
                        {activeRequest.status === 'shipped' && activeRequest.shippedAt && (
                          <div className="text-[11px] text-emerald-700 font-semibold pt-1 border-t border-slate-100">
                            ส่งมอบไฟล์เมื่อ {activeRequest.shippedAt}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-rose-600" />
                          <span>ที่อยู่จัดส่งไปรษณีย์ปลายทาง (รพ.)</span>
                        </h4>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `ผู้รับ: ${activeRequest.recipientName}\nโทร: ${activeRequest.recipientPhone}\nที่อยู่: ${activeRequest.shippingAddress}`,
                              'shippingLabel'
                            )
                          }
                          className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 flex items-center gap-1"
                        >
                          {copiedLabel === 'shippingLabel' ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedLabel === 'shippingLabel' ? 'คัดลอกแล้ว' : 'คัดลอกจ่าหน้าซอง'}</span>
                        </button>
                      </div>

                      <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>{activeRequest.recipientName}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-700 font-mono">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          <span>{activeRequest.recipientPhone}</span>
                        </div>
                        <p className="text-slate-700 leading-relaxed pt-1 border-t border-slate-100">
                          {activeRequest.shippingAddress}
                        </p>
                      </div>
                    </div>

                    {activeRequest.trackingNumber && (
                      <div className="p-2.5 bg-teal-50 border border-teal-200 rounded-lg flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-teal-800 uppercase block">
                            จัดส่งแล้วผ่าน {activeRequest.courierName}
                          </span>
                          <span className="font-mono text-sm font-bold text-teal-950">
                            {activeRequest.trackingNumber}
                          </span>
                          {activeRequest.shippedAt && (
                            <span className="text-[10px] text-teal-700 block">
                              ส่งเมื่อ {activeRequest.shippedAt}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText(activeRequest.trackingNumber || '', 'tracking')}
                          className="px-2.5 py-1 bg-white border border-teal-300 rounded text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          {copiedLabel === 'tracking' ? 'คัดลอกแล้ว' : 'คัดลอกเลขพัสดุ'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Supporting Docs Checklist (Company Cert, PP.20, Power of Attorney, Other) */}
              <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-teal-700" />
                    <span>เอกสารที่ต้องการ (เอกสารบริษัท &amp; มอบอำนาจ)</span>
                  </h4>
                  {editChecklist.bgDocument && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-bold">
                      <Landmark className="w-3 h-3" />
                      <span>รวมหนังสือค้ำประกัน (BG)</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {CORE_SUPPORTING_DOC_LABELS.map((item) => {
                    const checked = !!editChecklist[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`p-2.5 rounded-lg border flex items-start gap-2 ${
                          isCentral ? 'cursor-pointer' : 'cursor-default'
                        } ${
                          checked
                            ? 'bg-emerald-50/70 border-emerald-200 text-slate-900'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!isCentral}
                          checked={checked}
                          onChange={(e) =>
                            setEditChecklist((prev) => ({
                              ...prev,
                              [item.key]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 disabled:opacity-70"
                        />
                        <div>
                          <div className="font-bold">{item.label}</div>
                          <div className="text-[10px] text-slate-500">{item.desc}</div>
                        </div>
                      </label>
                    );
                  })}

                  <label
                    className={`p-2.5 rounded-lg border flex items-start gap-2 ${
                      isCentral ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      editChecklist.otherDocsEnabled || editChecklist.otherDocsNote
                        ? 'bg-emerald-50/70 border-emerald-200 text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!isCentral}
                      checked={!!(editChecklist.otherDocsEnabled || editChecklist.otherDocsNote)}
                      onChange={(e) =>
                        setEditChecklist((prev) => ({
                          ...prev,
                          otherDocsEnabled: e.target.checked,
                          otherDocsNote: e.target.checked ? prev.otherDocsNote || '' : '',
                        }))
                      }
                      className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 disabled:opacity-70"
                    />
                    <div>
                      <div className="font-bold">อื่นๆ (ระบุข้อความ)</div>
                      <div className="text-[10px] text-slate-500">เอกสารเพิ่มเติมตามคำขอ</div>
                    </div>
                  </label>
                </div>

                {(editChecklist.otherDocsEnabled || editChecklist.otherDocsNote) && (
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 space-y-1">
                    <strong className="text-[11px] text-slate-800 block">รายละเอียดเอกสารอื่นๆ ที่ต้องการ:</strong>
                    {isCentral ? (
                      <input
                        type="text"
                        value={editChecklist.otherDocsNote || ''}
                        onChange={(e) =>
                          setEditChecklist((prev) => ({ ...prev, otherDocsNote: e.target.value }))
                        }
                        placeholder="ระบุเอกสารอื่นๆ..."
                        className="w-full p-2 bg-white border border-slate-300 rounded-md text-slate-900"
                      />
                    ) : (
                      <div>{editChecklist.otherDocsNote}</div>
                    )}
                  </div>
                )}
              </div>

              {/* Stamp Duty Request Summary Card */}
              {activeRequest.stampDutyRequest?.required && (
                <div className="p-4 bg-amber-50/50 rounded-xl border border-amber-200 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-amber-700" />
                      <span>รายละเอียดคำขออากรแสตมป์ประกอบสัญญา</span>
                    </h4>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        STAMP_STATUS_LABELS[activeRequest.stampDutyRequest.fulfillmentStatus].cls
                      }`}
                    >
                      <span>{STAMP_STATUS_LABELS[activeRequest.stampDutyRequest.fulfillmentStatus].label}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-2.5 bg-white rounded-lg border border-amber-200/80">
                      <span className="text-[10px] text-slate-500 block">รูปแบบอากร</span>
                      <span className="font-bold text-slate-900 text-[11px]">
                        {STAMP_TYPE_LABELS[activeRequest.stampDutyRequest.stampType]}
                      </span>
                    </div>
                    <div className="p-2.5 bg-white rounded-lg border border-amber-200/80">
                      <span className="text-[10px] text-slate-500 block">อากรสัญญา (0.1%)</span>
                      <span className="font-mono font-bold text-slate-900">
                        {activeRequest.stampDutyRequest.contractStampAmount.toLocaleString()} บาท
                      </span>
                    </div>
                    <div className="p-2.5 bg-white rounded-lg border border-amber-200/80">
                      <span className="text-[10px] text-slate-500 block">มอบอำนาจ + คู่ฉบับ</span>
                      <span className="font-mono font-bold text-slate-900">
                        {(
                          activeRequest.stampDutyRequest.poaStampAmount +
                          activeRequest.stampDutyRequest.duplicateStampAmount
                        ).toLocaleString()}{' '}
                        บาท
                      </span>
                    </div>
                    <div className="p-2.5 bg-amber-100/70 rounded-lg border border-amber-300">
                      <span className="text-[10px] text-amber-900 font-semibold block">ยอดอากรรวมทั้งหมด</span>
                      <span className="font-mono font-extrabold text-amber-950 text-sm">
                        {activeRequest.stampDutyRequest.totalStampAmount.toLocaleString()} บาท
                      </span>
                    </div>
                  </div>

                  {(activeRequest.stampDutyRequest.receiptOrSerialNumber ||
                    activeRequest.stampDutyRequest.os9FileName ||
                    activeRequest.stampDutyRequest.receiptFileName ||
                    activeRequest.stampDutyRequest.stampFileName ||
                    activeRequest.stampDutyRequest.stampNotes) && (
                    <div className="p-3 bg-white rounded-lg border border-amber-200/80 space-y-2 text-xs">
                      <div className="flex items-start justify-between flex-wrap gap-2">
                        <div className="space-y-0.5">
                          {activeRequest.stampDutyRequest.receiptOrSerialNumber && (
                            <div className="font-mono font-bold text-teal-800">
                              เลขที่ใบเสร็จ อ.ส.9 / เลขคุมอากร: {activeRequest.stampDutyRequest.receiptOrSerialNumber}
                            </div>
                          )}
                          {(activeRequest.stampDutyRequest.paidAt || activeRequest.stampDutyRequest.paymentMethod) && (
                            <div className="text-[11px] text-slate-500">
                              {activeRequest.stampDutyRequest.paymentMethod === 'e_stamp_rd'
                                ? 'ชำระออนไลน์ อ.ส.9 (กรมสรรพากร)'
                                : activeRequest.stampDutyRequest.paymentMethod === 'physical_stamp'
                                ? 'ซื้อดวงอากรแสตมป์'
                                : 'โอนชำระค่าอากร'}
                              {activeRequest.stampDutyRequest.paidAmount
                                ? ` · ยอดชำระ ${activeRequest.stampDutyRequest.paidAmount.toLocaleString()} บาท`
                                : ''}
                              {activeRequest.stampDutyRequest.paidAt ? ` · ${activeRequest.stampDutyRequest.paidAt}` : ''}
                            </div>
                          )}
                          {activeRequest.stampDutyRequest.stampNotes && (
                            <div className="text-slate-600">{activeRequest.stampDutyRequest.stampNotes}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {activeRequest.stampDutyRequest.os9FileName && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadOrCopyEvidence(
                                activeRequest.stampDutyRequest?.os9FileName || '',
                                activeRequest.stampDutyRequest?.os9FileDataUrl,
                                'os9File'
                              )
                            }
                            className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded text-[11px] font-semibold text-amber-900 flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>
                              {copiedLabel === 'os9File'
                                ? 'ดาวน์โหลด อ.ส.9 แล้ว'
                                : `หลักฐาน อ.ส.9: ${activeRequest.stampDutyRequest.os9FileName}`}
                            </span>
                          </button>
                        )}
                        {activeRequest.stampDutyRequest.receiptFileName && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadOrCopyEvidence(
                                activeRequest.stampDutyRequest?.receiptFileName || '',
                                activeRequest.stampDutyRequest?.receiptFileDataUrl,
                                'receiptFile'
                              )
                            }
                            className="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded text-[11px] font-semibold text-teal-800 flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>
                              {copiedLabel === 'receiptFile'
                                ? 'ดาวน์โหลดใบเสร็จแล้ว'
                                : `ใบเสร็จรับเงิน: ${activeRequest.stampDutyRequest.receiptFileName}`}
                            </span>
                          </button>
                        )}
                        {!activeRequest.stampDutyRequest.os9FileName &&
                          !activeRequest.stampDutyRequest.receiptFileName &&
                          activeRequest.stampDutyRequest.stampFileName && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(activeRequest.stampDutyRequest?.stampFileName || '', 'stampFile')
                              }
                              className="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded text-[11px] font-semibold text-teal-800 flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>
                                {copiedLabel === 'stampFile'
                                  ? 'ดาวน์โหลดแล้ว'
                                  : `โหลดหลักฐาน: ${activeRequest.stampDutyRequest.stampFileName}`}
                              </span>
                            </button>
                          )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Bank Guarantee (BG) Request Summary Card */}
              {activeRequest.bgRequest?.required && (
                <div className="p-4 bg-indigo-50/50 rounded-xl border border-indigo-200 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                      <Landmark className="w-4 h-4 text-indigo-700" />
                      <span>รายละเอียดคำขอออกหนังสือค้ำประกัน (BG)</span>
                    </h4>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        BG_STATUS_LABELS[activeRequest.bgRequest.fulfillmentStatus].cls
                      }`}
                    >
                      <span>{BG_STATUS_LABELS[activeRequest.bgRequest.fulfillmentStatus].label}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-2.5 bg-white rounded-lg border border-indigo-200/80">
                      <span className="text-[10px] text-slate-500 block">วัตถุประสงค์</span>
                      <span className="font-bold text-slate-900 text-[11px]">
                        {BG_PURPOSE_LABELS[activeRequest.bgRequest.bgPurpose]}
                      </span>
                    </div>
                    <div className="p-2.5 bg-white rounded-lg border border-indigo-200/80">
                      <span className="text-[10px] text-slate-500 block">ธนาคารที่ขอออก</span>
                      <span className="font-bold text-slate-900 text-[11px]">
                        {activeRequest.bgRequest.issuedBankName || activeRequest.bgRequest.preferredBank}
                      </span>
                    </div>
                    <div className="p-2.5 bg-white rounded-lg border border-indigo-200/80">
                      <span className="text-[10px] text-slate-500 block">อัตรา / ระยะเวลาค้ำประกัน</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {activeRequest.bgRequest.guaranteePercent}% · ถึง {activeRequest.bgRequest.bgExpiryDate}
                      </span>
                    </div>
                    <div className="p-2.5 bg-indigo-100/70 rounded-lg border border-indigo-300">
                      <span className="text-[10px] text-indigo-900 font-semibold block">วงเงินค้ำประกัน BG</span>
                      <span className="font-mono font-extrabold text-indigo-950 text-sm tabular-nums">
                        {activeRequest.bgRequest.guaranteeAmount.toLocaleString()} บาท
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 bg-white rounded-lg border border-indigo-200/80 space-y-1 text-xs">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-slate-500">ผู้รับผลประโยชน์:</span>
                      <span className="font-semibold text-slate-900">{activeRequest.bgRequest.beneficiaryName}</span>
                    </div>
                    {activeRequest.bgRequest.invitationDocNumber && (
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="text-slate-500">หนังสือเชิญชวน / e-GP:</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {activeRequest.bgRequest.invitationDocNumber}
                        </span>
                      </div>
                    )}
                    {activeRequest.bgRequest.bgNotes && (
                      <div className="text-slate-600 pt-1 border-t border-slate-100">
                        {activeRequest.bgRequest.bgNotes}
                      </div>
                    )}
                    {(activeRequest.bgRequest.issuedBgNumber || activeRequest.bgRequest.bgFileName) && (
                      <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                        {activeRequest.bgRequest.issuedBgNumber && (
                          <span className="font-mono font-bold text-teal-800">
                            เลขที่ BG ที่ออกแล้ว: {activeRequest.bgRequest.issuedBgNumber}
                          </span>
                        )}
                        {activeRequest.bgRequest.bgFileName && (
                          <button
                            type="button"
                            onClick={() => handleCopyText(activeRequest.bgRequest?.bgFileName || '', 'bgFile')}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded text-[11px] font-semibold text-indigo-800 flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>
                              {copiedLabel === 'bgFile'
                                ? 'ดาวน์โหลดแล้ว'
                                : `โหลดไฟล์ BG: ${activeRequest.bgRequest.bgFileName}`}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Central Signing & Postal/Digital Dispatch Control Panel */}
              {isCentral ? (
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-300 space-y-4">
                  <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    {activeRequest.deliveryMode === 'digital_only' ? (
                      <FileDown className="w-4 h-4 text-teal-700" />
                    ) : (
                      <Truck className="w-4 h-4 text-teal-700" />
                    )}
                    <span>
                      {activeRequest.deliveryMode === 'digital_only'
                        ? 'ดำเนินการส่วนกลาง (ลงนาม · เตรียมไฟล์ดิจิทัล)'
                        : 'ดำเนินการส่วนกลาง (ลงนาม · BG · อากร · ส่งไปรษณีย์)'}
                    </span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">ผู้มีอำนาจลงนามของบริษัท</label>
                      <input
                        type="text"
                        value={editSignedBy}
                        onChange={(e) => setEditSignedBy(e.target.value)}
                        className="w-full p-2 bg-white border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        แนบไฟล์สแกนชุดเอกสารที่ลงนามแล้ว (.PDF/.PNG)
                      </label>
                      <label className="w-full p-2 bg-white hover:bg-teal-50 border border-dashed border-teal-400 rounded-md cursor-pointer flex items-center justify-center gap-1.5 text-teal-800 font-semibold">
                        <Upload className="w-3.5 h-3.5" />
                        <span className="truncate">
                          {editCentralFile ? editCentralFile : 'อัปโหลดไฟล์สแกนฉบับลงนามแล้ว'}
                        </span>
                        <input
                          type="file"
                          accept=".pdf,.png,application/pdf,image/png"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) setEditCentralFile(f.name);
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Central BG Processing Controls */}
                  {activeRequest.bgRequest?.required && (
                    <div className="p-3 bg-white rounded-lg border border-indigo-200 space-y-2.5">
                      <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-indigo-700" />
                        <span>การดำเนินการออกหนังสือค้ำประกัน BG ({activeRequest.bgRequest.guaranteeAmount.toLocaleString()} บาท)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">สถานะออก BG</label>
                          <select
                            value={editBgStatus}
                            onChange={(e) =>
                              setEditBgStatus(e.target.value as BankGuaranteeRequestInfo['fulfillmentStatus'])
                            }
                            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md"
                          >
                            <option value="pending">รอส่วนกลางยื่นธนาคาร</option>
                            <option value="applying_bank">กำลังยื่นออก BG ธนาคาร</option>
                            <option value="issued">ออก BG แล้ว</option>
                            <option value="sent">ส่งมอบ BG แล้ว</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">เลขที่ BG ที่ธนาคารออก</label>
                          <input
                            type="text"
                            value={editBgNumber}
                            onChange={(e) => setEditBgNumber(e.target.value)}
                            placeholder="เช่น BG-KTB-2569-xxxx"
                            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">ธนาคารผู้ออก</label>
                          <input
                            type="text"
                            value={editBgBankName}
                            onChange={(e) => setEditBgBankName(e.target.value)}
                            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">แนบไฟล์ BG (.PDF/.PNG)</label>
                          <label className="w-full p-2 bg-slate-50 hover:bg-indigo-50 border border-dashed border-indigo-400 rounded-md cursor-pointer flex items-center justify-center gap-1.5 text-indigo-900 font-semibold">
                            <Upload className="w-3.5 h-3.5" />
                            <span className="truncate">{editBgFile ? editBgFile : 'เลือกไฟล์ BG'}</span>
                            <input
                              type="file"
                              accept=".pdf,.png,application/pdf,image/png"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) setEditBgFile(f.name);
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Central Stamp Duty Payment & Evidence Upload (Os.9 + Receipt) */}
                  {activeRequest.stampDutyRequest?.required && (
                    <div className="p-3.5 bg-white rounded-lg border border-amber-200 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="font-bold text-amber-950 flex items-center gap-1.5">
                          <Receipt className="w-3.5 h-3.5 text-amber-700" />
                          <span>
                            ระบบชำระค่าอากรแสตมป์ &amp; แนบหลักฐาน อ.ส.9 / ใบเสร็จ ({activeRequest.stampDutyRequest.totalStampAmount.toLocaleString()} บาท)
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-rose-700">
                          * ต้องแนบ อ.ส.9 และใบเสร็จรับเงินครบทั้ง 2 ไฟล์
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">สถานะการชำระอากร</label>
                          <select
                            value={editStampStatus}
                            onChange={(e) =>
                              setEditStampStatus(e.target.value as StampDutyRequestInfo['fulfillmentStatus'])
                            }
                            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md"
                          >
                            <option value="pending">รอชำระอากร</option>
                            <option value="prepared">ชำระอากร + แนบ อ.ส.9/ใบเสร็จแล้ว</option>
                            <option value="sent">แนบส่งพร้อมซองไปรษณีย์แล้ว</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">ช่องทางการชำระ</label>
                          <select
                            value={editStampPaymentMethod}
                            onChange={(e) =>
                              setEditStampPaymentMethod(
                                e.target.value as NonNullable<StampDutyRequestInfo['paymentMethod']>
                              )
                            }
                            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md"
                          >
                            <option value="e_stamp_rd">ยื่นออนไลน์ อ.ส.9 (กรมสรรพากร)</option>
                            <option value="physical_stamp">ซื้อดวงอากรแสตมป์</option>
                            <option value="bank_transfer">ชำระผ่านธนาคาร / E-Payment</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            เลขที่ใบเสร็จ อ.ส.9 / เลขคุมอากร *
                          </label>
                          <input
                            type="text"
                            value={editStampReceipt}
                            onChange={(e) => setEditStampReceipt(e.target.value)}
                            placeholder="เช่น OS9-2569-xxxx"
                            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-mono"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">ยอดเงินที่ชำระจริง (บาท)</label>
                          <input
                            type="number"
                            min={0}
                            value={editStampPaidAmount}
                            onChange={(e) => setEditStampPaidAmount(Number(e.target.value) || 0)}
                            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md font-mono tabular-nums"
                          />
                        </div>
                      </div>

                      {/* Two Mandatory Upload Slots: Os.9 & Receipt */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            1. แนบหลักฐาน อ.ส.9 (.PDF/.PNG/.JPG) *
                          </label>
                          <label
                            className={`w-full p-2.5 border border-dashed rounded-md cursor-pointer flex items-center justify-center gap-1.5 font-semibold transition-colors ${
                              editStampOs9FileName
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                : 'bg-slate-50 hover:bg-amber-50 border-amber-400 text-amber-900'
                            }`}
                          >
                            <Upload className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {editStampOs9FileName ? editStampOs9FileName : 'เลือกไฟล์แบบ อ.ส.9'}
                            </span>
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/*"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  handleReadEvidenceFile(f, (name, dataUrl) => {
                                    setEditStampOs9FileName(name);
                                    setEditStampOs9DataUrl(dataUrl);
                                  });
                                }
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            2. แนบใบเสร็จรับเงินค่าอากร (.PDF/.PNG/.JPG) *
                          </label>
                          <label
                            className={`w-full p-2.5 border border-dashed rounded-md cursor-pointer flex items-center justify-center gap-1.5 font-semibold transition-colors ${
                              editStampReceiptFileName
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                : 'bg-slate-50 hover:bg-amber-50 border-amber-400 text-amber-900'
                            }`}
                          >
                            <Upload className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {editStampReceiptFileName ? editStampReceiptFileName : 'เลือกไฟล์ใบเสร็จรับเงิน'}
                            </span>
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/*"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  handleReadEvidenceFile(f, (name, dataUrl) => {
                                    setEditStampReceiptFileName(name);
                                    setEditStampReceiptDataUrl(dataUrl);
                                  });
                                }
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeRequest.deliveryMode !== 'digital_only' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">ช่องทางจัดส่งไปรษณีย์ / ขนส่ง</label>
                        <select
                          value={editCourier}
                          onChange={(e) =>
                            setEditCourier(e.target.value as NonNullable<DocumentDispatchRequest['courierName']>)
                          }
                          className="w-full p-2 bg-white border border-slate-300 rounded-md"
                        >
                          <option value="ไปรษณีย์ไทย EMS">ไปรษณีย์ไทย EMS</option>
                          <option value="ไปรษณีย์ไทย ลงทะเบียน">ไปรษณีย์ไทย ลงทะเบียน</option>
                          <option value="Kerry Express">Kerry Express</option>
                          <option value="Flash Express">Flash Express</option>
                          <option value="แมสเซนเจอร์บริษัท">แมสเซนเจอร์บริษัท</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          เลขพัสดุ / Tracking Number (จำเป็นเมื่อกดส่งไปรษณีย์)
                        </label>
                        <input
                          type="text"
                          value={editTracking}
                          onChange={(e) => setEditTracking(e.target.value)}
                          placeholder="เช่น ED123456789TH"
                          className="w-full p-2 bg-white border border-slate-300 rounded-md font-mono font-bold text-teal-900"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">บันทึกการดำเนินงานของส่วนกลาง</label>
                    <textarea
                      rows={2}
                      value={editCentralNotes}
                      onChange={(e) => setEditCentralNotes(e.target.value)}
                      placeholder="เช่น ลงนามครบถ้วน แนบไฟล์สแกน / BG / อากรแสตมป์เรียบร้อย..."
                      className="w-full p-2 bg-white border border-slate-300 rounded-md"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 flex-wrap pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => handleTransitionStatus(activeRequest.status, true)}
                      className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg font-semibold"
                    >
                      บันทึกข้อมูลเอกสาร / BG / อากร
                    </button>

                    {activeRequest.status === 'requested' && (
                      <button
                        type="button"
                        onClick={() => handleTransitionStatus('signing')}
                        className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold"
                      >
                        {activeRequest.deliveryMode === 'digital_only'
                          ? 'รับเรื่องเตรียมไฟล์'
                          : 'รับเรื่องเข้าสู่ขั้นตอนลงนาม'}
                      </button>
                    )}

                    {activeRequest.deliveryMode === 'digital_only' ? (
                      activeRequest.status !== 'shipped' && (
                        <button
                          type="button"
                          onClick={() => handleTransitionStatus('shipped')}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center gap-1.5"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>ส่งมอบไฟล์เรียบร้อยแล้ว</span>
                        </button>
                      )
                    ) : (
                      <>
                        {(activeRequest.status === 'requested' || activeRequest.status === 'signing') && (
                          <button
                            type="button"
                            onClick={() => handleTransitionStatus('ready_to_ship')}
                            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold"
                          >
                            เตรียมครบชุด (พร้อมส่ง)
                          </button>
                        )}

                        {activeRequest.status !== 'shipped' && (
                          <button
                            type="button"
                            onClick={() => handleTransitionStatus('shipped')}
                            className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-bold flex items-center gap-1.5"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>บันทึกส่งไปรษณีย์ไปยัง รพ.</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ) : (
                /* AM Read-only Summary */
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-bold text-slate-900">สถานะจากส่วนกลาง</h4>
                      <p className="text-slate-600 mt-0.5">
                        {activeRequest.centralNotes || 'ส่งคำขอถึงส่วนกลางแล้ว'}
                      </p>
                      {activeRequest.signedBy && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          ผู้ลงนาม: {activeRequest.signedBy} {activeRequest.signedAt ? `(${activeRequest.signedAt})` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeRequest.centralAttachedPackageFile && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(activeRequest.centralAttachedPackageFile || '', 'centralScan')
                          }
                          className="px-3 py-1.5 bg-white hover:bg-teal-50 border border-teal-300 rounded-lg text-teal-800 font-semibold flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {copiedLabel === 'centralScan'
                              ? 'ดาวน์โหลดสำเนาแล้ว'
                              : `ไฟล์เอกสาร: ${activeRequest.centralAttachedPackageFile}`}
                          </span>
                        </button>
                      )}
                      {activeRequest.bgRequest?.bgFileName && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(activeRequest.bgRequest?.bgFileName || '', 'bgScanAm')
                          }
                          className="px-3 py-1.5 bg-white hover:bg-indigo-50 border border-indigo-300 rounded-lg text-indigo-800 font-semibold flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {copiedLabel === 'bgScanAm'
                              ? 'ดาวน์โหลดไฟล์ BG แล้ว'
                              : `ไฟล์ BG: ${activeRequest.bgRequest.bgFileName}`}
                          </span>
                        </button>
                      )}
                      {activeRequest.stampDutyRequest?.os9FileName && (
                        <button
                          type="button"
                          onClick={() =>
                            handleDownloadOrCopyEvidence(
                              activeRequest.stampDutyRequest?.os9FileName || '',
                              activeRequest.stampDutyRequest?.os9FileDataUrl,
                              'os9ScanAm'
                            )
                          }
                          className="px-3 py-1.5 bg-white hover:bg-amber-50 border border-amber-300 rounded-lg text-amber-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {copiedLabel === 'os9ScanAm'
                              ? 'ดาวน์โหลด อ.ส.9 แล้ว'
                              : `อ.ส.9: ${activeRequest.stampDutyRequest.os9FileName}`}
                          </span>
                        </button>
                      )}
                      {activeRequest.stampDutyRequest?.receiptFileName && (
                        <button
                          type="button"
                          onClick={() =>
                            handleDownloadOrCopyEvidence(
                              activeRequest.stampDutyRequest?.receiptFileName || '',
                              activeRequest.stampDutyRequest?.receiptFileDataUrl,
                              'receiptScanAm'
                            )
                          }
                          className="px-3 py-1.5 bg-white hover:bg-teal-50 border border-teal-300 rounded-lg text-teal-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {copiedLabel === 'receiptScanAm'
                              ? 'ดาวน์โหลดใบเสร็จแล้ว'
                              : `ใบเสร็จ: ${activeRequest.stampDutyRequest.receiptFileName}`}
                          </span>
                        </button>
                      )}
                      {!activeRequest.stampDutyRequest?.os9FileName &&
                        !activeRequest.stampDutyRequest?.receiptFileName &&
                        activeRequest.stampDutyRequest?.stampFileName && (
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(activeRequest.stampDutyRequest?.stampFileName || '', 'stampScanAm')
                            }
                            className="px-3 py-1.5 bg-white hover:bg-amber-50 border border-amber-300 rounded-lg text-amber-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {copiedLabel === 'stampScanAm'
                                ? 'ดาวน์โหลดหลักฐานอากรแล้ว'
                                : `ไฟล์อากร: ${activeRequest.stampDutyRequest.stampFileName}`}
                            </span>
                          </button>
                        )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
