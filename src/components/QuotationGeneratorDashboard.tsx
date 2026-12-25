import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileText,
  Download,
  RotateCcw,
  Eraser,
  Eye,
  ZoomIn,
  ZoomOut,
  Building2,
  Calendar,
  Calculator,
  UserCheck,
  AlertCircle,
  CheckCircle2,
  X,
  Maximize2,
  Loader2,
  Send,
  Lock,
  ShieldCheck,
  Plus,
  Clock,
  Undo2,
  Stamp,
  Crosshair,
  Upload,
  Search,
  MapPin,
} from 'lucide-react';
import { HospitalContract, RoleConfig } from '../data/contractsData';
import { RbacUserProfile } from '../types/rbac';
import {
  QuotationFormData,
  EMPTY_QUOTATION_DATA,
  LOCKED_CONTRACT_TYPE_TEXT,
  DEFAULT_CENTRAL_PREPARER,
  DEFAULT_CENTRAL_APPROVER,
  A4_PAGE_SIZE,
  QUOTATION_OVERLAY_FIELD_LIST,
  OverlayFieldKey,
  OverlayFieldOffsets,
  getOverlayFieldA4Position,
  computeQuotationPricing,
  validateQuotationData,
  formatThaiCurrency,
  getTodayThaiFormattedDate,
  getNextQuotationSequence,
  generateQuotationPdfBytes,
  renderPdfBytesToCanvas,
} from '../utils/quotationPdf';
import {
  getCurrentAuthorizedUser,
  ThaiRegionName,
  QuotationFirestoreRecord,
  subscribeQuotations,
  subscribeQuotationCounter,
  syncQuotationCounterIfBehind,
  submitQuotationToCentral,
  approveQuotationByCentral,
  requestQuotationRevisionByCentral,
  formatFirestoreErrorThai,
} from '../firebase';

interface QuotationGeneratorDashboardProps {
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  userProfile?: RbacUserProfile | null;
  preselectedHospital?: HospitalContract | null;
  onClearPreselectedHospital?: () => void;
  quotations?: QuotationFirestoreRecord[];
  quotationsLoading?: boolean;
  quotationsError?: string | null;
  initialSelectedQuotationId?: string | null;
  onClearInitialSelectedQuotationId?: () => void;
  onNotify?: (message: string) => void;
}

const ZOOM_LEVELS = [0.6, 0.75, 0.9, 1.0, 1.15, 1.3];

const VALID_THAI_REGIONS: ThaiRegionName[] = [
  'ภาคกลาง',
  'ภาคเหนือ',
  'ภาคตะวันออกเฉียงเหนือ',
  'ภาคตะวันออก',
  'ภาคตะวันตก',
  'ภาคใต้',
];

function formatApprovalTimestamp(): string {
  const now = new Date();
  const thaiMonths = [
    'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
    'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
  ];
  return `${now.getDate()} ${thaiMonths[now.getMonth()]} ${now.getFullYear() + 543} ${String(
    now.getHours()
  ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น.`;
}

function getStatusMeta(status: QuotationFirestoreRecord['status']) {
  if (status === 'approved') {
    return {
      label: 'ส่วนกลางอนุมัติแล้ว (พร้อม Download)',
      shortLabel: 'อนุมัติแล้ว',
      textClass: 'text-emerald-700',
      borderClass: 'border-emerald-200 bg-emerald-50/70',
    };
  }
  if (status === 'revision_requested') {
    return {
      label: 'ส่งกลับให้ AM แก้ไข',
      shortLabel: 'ส่งกลับแก้ไข',
      textClass: 'text-rose-700',
      borderClass: 'border-rose-200 bg-rose-50/70',
    };
  }
  return {
    label: 'รอส่วนกลางอนุมัติ (Approve)',
    shortLabel: 'รออนุมัติ',
    textClass: 'text-amber-700',
    borderClass: 'border-amber-200 bg-amber-50/70',
  };
}

const DIRECTOR_PREFIX = 'ผู้อำนวยการโรงพยาบาล';

function cleanValOrEmpty(v?: string): string {
  const trimmed = (v || '').trim();
  return trimmed === '-' ? '' : trimmed;
}

function parseAgencyValue(raw: string): { mode: 'director' | 'other'; namePart: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { mode: 'director', namePart: '' };
  if (trimmed.startsWith(DIRECTOR_PREFIX)) {
    return { mode: 'director', namePart: trimmed.slice(DIRECTOR_PREFIX.length).trim() };
  }
  const altPrefix = 'ผู้อำนวยการ โรงพยาบาล';
  if (trimmed.startsWith(altPrefix)) {
    return { mode: 'director', namePart: trimmed.slice(altPrefix.length).trim() };
  }
  return { mode: 'other', namePart: trimmed };
}

function extractHospitalShortName(hospitalOrSuffix: string): string {
  return hospitalOrSuffix
    .trim()
    .replace(/^ผู้อำนวยการ\s*โรงพยาบาล\s*/, '')
    .replace(/^ผู้อำนวยการ\s*รพ\.?\s*/, '')
    .replace(/^ผู้อำนวยการ\s*/, '')
    .replace(/^โรงพยาบาล\s*/, '')
    .replace(/^รพ\.?\s*/, '')
    .trim();
}

function formatDirectorAgency(hospitalOrSuffix: string): string {
  const cleaned = extractHospitalShortName(hospitalOrSuffix);
  return cleaned ? `${DIRECTOR_PREFIX}${cleaned}` : '';
}

function normalizeHospitalQuery(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^(โรงพยาบาล|รพ\.?|hospital)\s*/i, '')
    .replace(/[\s.\-_]/g, '');
}

function formatHospitalAddressFromRecord(hosp: HospitalContract): string {
  const fullAddr = cleanValOrEmpty(hosp.address?.fullAddress);
  if (fullAddr) return fullAddr;
  const sub = cleanValOrEmpty(hosp.address?.subdistrict);
  const dist = cleanValOrEmpty(hosp.address?.district);
  const prov = cleanValOrEmpty(hosp.province) || cleanValOrEmpty(hosp.address?.province);
  const postal = cleanValOrEmpty(hosp.address?.postalCode);
  return [
    sub ? `ตำบล${sub.replace(/^ต\./, '')}` : '',
    dist ? `อำเภอ${dist.replace(/^อ\./, '')}` : '',
    prov ? `จังหวัด${prov.replace(/^จ\./, '')}` : '',
    postal,
  ]
    .filter(Boolean)
    .join(' ');
}

export const QuotationGeneratorDashboard: React.FC<QuotationGeneratorDashboardProps> = ({
  hospitals,
  currentRole,
  userProfile,
  preselectedHospital,
  onClearPreselectedHospital,
  quotations: externalQuotations,
  quotationsLoading: externalLoading,
  quotationsError: externalError,
  initialSelectedQuotationId,
  onClearInitialSelectedQuotationId,
  onNotify,
}) => {
  const initialAuto = useMemo(() => getNextQuotationSequence([]), []);

  const defaultAmName = useMemo(
    () => cleanValOrEmpty(userProfile?.name) || cleanValOrEmpty(currentRole.amName),
    [userProfile?.name, currentRole.amName]
  );
  const defaultAmPhone = useMemo(
    () => cleanValOrEmpty(userProfile?.phone),
    [userProfile?.phone]
  );
  const defaultAmEmail = useMemo(
    () => cleanValOrEmpty(userProfile?.email),
    [userProfile?.email]
  );

  const [internalRecords, setInternalRecords] = useState<QuotationFirestoreRecord[]>([]);
  const [internalLoading, setInternalLoading] = useState<boolean>(externalQuotations === undefined);
  const [internalError, setInternalError] = useState<string | null>(null);
  const [globalCounterSeq, setGlobalCounterSeq] = useState<number | null>(null);
  const [counterLoaded, setCounterLoaded] = useState<boolean>(false);
  const [justSubmittedMeta, setJustSubmittedMeta] = useState<{
    id: string;
    quotationNumber: string;
    sequenceNumber: number;
  } | null>(null);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_approval' | 'approved' | 'revision_requested'>('all');

  const [formData, setFormData] = useState<QuotationFormData>(() => ({
    ...EMPTY_QUOTATION_DATA,
    quotationNumber: initialAuto.quotationNumber,
    issueDate: getTodayThaiFormattedDate(),
    unitName: 'ธุรกรรม',
    contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
    amName: cleanValOrEmpty(userProfile?.name) || cleanValOrEmpty(currentRole.amName),
    amPhone: cleanValOrEmpty(userProfile?.phone),
    amEmail: cleanValOrEmpty(userProfile?.email),
  }));
  const [agencyMode, setAgencyMode] = useState<'director' | 'other'>('director');
  const [directorSuffix, setDirectorSuffix] = useState<string>('');
  const [hasManualDirectorOverride, setHasManualDirectorOverride] = useState<boolean>(false);
  const [isHospitalSuggestOpen, setIsHospitalSuggestOpen] = useState<boolean>(false);
  const hospitalSuggestBoxRef = useRef<HTMLDivElement | null>(null);
  const [unitMode, setUnitMode] = useState<'transaction' | 'other'>('transaction');
  const [centralPreparerName, setCentralPreparerName] = useState<string>(DEFAULT_CENTRAL_PREPARER);
  const [centralApproverName, setCentralApproverName] = useState<string>(DEFAULT_CENTRAL_APPROVER);
  const [centralReviewNote, setCentralReviewNote] = useState<string>('');

  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState<boolean>(false);
  const [selectedPresetHospitalId, setSelectedPresetHospitalId] = useState<string>('');
  const [centralRegionChoice, setCentralRegionChoice] = useState<ThaiRegionName>('ภาคกลาง');

  // Close inline hospital autocomplete when clicking outside
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        hospitalSuggestBoxRef.current &&
        !hospitalSuggestBoxRef.current.contains(event.target as Node)
      ) {
        setIsHospitalSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Action loading states
  const [isSubmittingToCentral, setIsSubmittingToCentral] = useState<boolean>(false);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [isReturningRevision, setIsReturningRevision] = useState<boolean>(false);

  // PDF Overlay configuration & preview state
  const OVERLAY_OFFSETS_KEY = 'healthrider_qt_overlay_offsets_v1';
  const [zoom, setZoom] = useState<number>(0.85);
  const [isRenderingPreview, setIsRenderingPreview] = useState<boolean>(true);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isModalPreviewOpen, setIsModalPreviewOpen] = useState<boolean>(false);
  const [latestPdfBytes, setLatestPdfBytes] = useState<Uint8Array | null>(null);

  const [showOverlayPanel, setShowOverlayPanel] = useState<boolean>(false);
  const [showFieldGuides, setShowFieldGuides] = useState<boolean>(false);
  const [maskTemplateSampleText, setMaskTemplateSampleText] = useState<boolean>(true);
  const [customTemplateName, setCustomTemplateName] = useState<string | null>(null);
  const [customTemplateBytes, setCustomTemplateBytes] = useState<ArrayBuffer | null>(null);
  const [selectedOverlayField, setSelectedOverlayField] = useState<OverlayFieldKey>('hospitalName');
  const [fieldOffsets, setFieldOffsets] = useState<OverlayFieldOffsets>(() => {
    try {
      const saved = localStorage.getItem(OVERLAY_OFFSETS_KEY);
      if (saved) return JSON.parse(saved) as OverlayFieldOffsets;
    } catch {
      // ignore invalid localStorage data
    }
    return {};
  });

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const modalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const templateFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(OVERLAY_OFFSETS_KEY, JSON.stringify(fieldOffsets));
    } catch {
      // ignore quota errors
    }
  }, [fieldOffsets]);

  const records = externalQuotations ?? internalRecords;
  const recordsLoading = externalQuotations !== undefined ? Boolean(externalLoading) : internalLoading;
  const recordsError = externalQuotations !== undefined ? (externalError ?? null) : internalError;

  // Subscribe to local Quotation Approval Queue only if parent did not supply shared quotations
  useEffect(() => {
    if (externalQuotations !== undefined) return;
    const uid = getCurrentAuthorizedUser()?.uid;
    if (!uid) {
      setInternalLoading(false);
      return;
    }

    setInternalLoading(true);
    setInternalError(null);
    const unsub = subscribeQuotations(
      uid,
      currentRole.isCentralAdmin,
      (items) => {
        setInternalRecords(items);
        setInternalLoading(false);
      },
      (errMsg) => {
        setInternalError(errMsg);
        setInternalLoading(false);
      }
    );

    return () => unsub();
  }, [currentRole.isCentralAdmin, externalQuotations]);

  // Subscribe to global atomic quotation counter so all regions share one sequence
  useEffect(() => {
    const uid = getCurrentAuthorizedUser()?.uid;
    if (!uid) {
      setCounterLoaded(true);
      return;
    }
    const unsub = subscribeQuotationCounter(
      (lastSeq) => {
        setGlobalCounterSeq(lastSeq);
        setCounterLoaded(true);
      },
      () => {
        setCounterLoaded(true);
      }
    );
    return () => unsub();
  }, []);

  const syncModesFromFormData = (fd: QuotationFormData) => {
    const parsedAgency = parseAgencyValue(fd.agencyName);
    setAgencyMode(parsedAgency.mode);
    setDirectorSuffix(parsedAgency.mode === 'director' ? parsedAgency.namePart : '');
    setUnitMode((fd.unitName || '').trim() === 'ธุรกรรม' || !(fd.unitName || '').trim() ? 'transaction' : 'other');
  };

  // Auto-fill sales rep profile on new drafts when userProfile loads/updates
  useEffect(() => {
    if (activeRecordId !== null) return;
    if (!defaultAmName && !defaultAmPhone && !defaultAmEmail) return;
    setFormData((prev) => {
      const nextAmName = prev.amName.trim() ? prev.amName : defaultAmName;
      const nextAmPhone = prev.amPhone.trim() ? prev.amPhone : defaultAmPhone;
      const nextAmEmail = prev.amEmail.trim() ? prev.amEmail : defaultAmEmail;
      if (
        nextAmName === prev.amName &&
        nextAmPhone === prev.amPhone &&
        nextAmEmail === prev.amEmail
      ) {
        return prev;
      }
      return {
        ...prev,
        amName: nextAmName,
        amPhone: nextAmPhone,
        amEmail: nextAmEmail,
      };
    });
  }, [activeRecordId, defaultAmName, defaultAmPhone, defaultAmEmail]);

  // Open specific quotation when navigated from Central Requests Hub
  useEffect(() => {
    if (!initialSelectedQuotationId) return;
    const target = records.find((r) => r.id === initialSelectedQuotationId);
    if (target) {
      const normalizedData: QuotationFormData = {
        ...target.formData,
        vatMode: 'exempt',
        customVatAmount: '0.00',
        contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
      };
      setActiveRecordId(target.id);
      setFormData(normalizedData);
      syncModesFromFormData(normalizedData);
      setCentralPreparerName(target.centralPreparerName || DEFAULT_CENTRAL_PREPARER);
      setCentralApproverName(target.centralApproverName || DEFAULT_CENTRAL_APPROVER);
      setCentralReviewNote(target.reviewNote || '');
      setHasAttemptedSubmit(false);
      onClearInitialSelectedQuotationId?.();
    }
  }, [initialSelectedQuotationId, records, onClearInitialSelectedQuotationId]);

  const maxVisibleSeq = useMemo(
    () =>
      records.reduce(
        (max, r) => (Number.isFinite(r.sequenceNumber) && r.sequenceNumber > max ? Math.floor(r.sequenceNumber) : max),
        1180
      ),
    [records]
  );

  // One-time silent sync by Central/Super Admin if global counter is behind existing records
  const hasSyncedCounterRef = useRef<number>(0);
  useEffect(() => {
    if (!currentRole.isCentralAdmin || recordsLoading || !counterLoaded) return;
    const currentCounter = globalCounterSeq ?? 0;
    if (maxVisibleSeq > currentCounter && hasSyncedCounterRef.current !== maxVisibleSeq) {
      hasSyncedCounterRef.current = maxVisibleSeq;
      void syncQuotationCounterIfBehind(maxVisibleSeq);
    }
  }, [currentRole.isCentralAdmin, recordsLoading, counterLoaded, globalCounterSeq, maxVisibleSeq]);

  const nextAutoSeq = useMemo(
    () =>
      getNextQuotationSequence(
        records.map((r) => r.sequenceNumber),
        globalCounterSeq
      ),
    [records, globalCounterSeq]
  );

  const activeRecord = useMemo(
    () => records.find((r) => r.id === activeRecordId) || null,
    [records, activeRecordId]
  );

  // Clear temporary just-submitted pin once Firestore onSnapshot delivers the matching record
  useEffect(() => {
    if (justSubmittedMeta && activeRecord?.id === justSubmittedMeta.id) {
      setJustSubmittedMeta(null);
    }
  }, [justSubmittedMeta, activeRecord]);

  const isSequenceReady = !recordsLoading && counterLoaded;
  const isOfficialLockedNumber = Boolean(
    activeRecord || (justSubmittedMeta && justSubmittedMeta.id === activeRecordId)
  );

  // Single Source of Truth for quotation number across UI, input, badge, PDF paper & downloads
  const effectiveQuotationNumber = activeRecord
    ? activeRecord.quotationNumber
    : justSubmittedMeta && justSubmittedMeta.id === activeRecordId
    ? justSubmittedMeta.quotationNumber
    : nextAutoSeq.quotationNumber;

  const effectiveSequenceNumber = activeRecord
    ? activeRecord.sequenceNumber
    : justSubmittedMeta && justSubmittedMeta.id === activeRecordId
    ? justSubmittedMeta.sequenceNumber
    : nextAutoSeq.sequenceNumber;

  const effectiveFormData = useMemo<QuotationFormData>(
    () =>
      formData.quotationNumber === effectiveQuotationNumber
        ? formData
        : { ...formData, quotationNumber: effectiveQuotationNumber },
    [formData, effectiveQuotationNumber]
  );

  // Strict approval flag: Download PDF is strictly locked unless Central Admin approved in Firestore
  const isApproved = activeRecord?.status === 'approved';
  const isFormLockedForUser = Boolean(
    activeRecord?.status === 'approved' && !currentRole.isCentralAdmin
  );

  // Keep stored formData.quotationNumber aligned with the single source of truth
  useEffect(() => {
    setFormData((prev) =>
      prev.quotationNumber === effectiveQuotationNumber
        ? prev
        : { ...prev, quotationNumber: effectiveQuotationNumber }
    );
  }, [effectiveQuotationNumber]);

  const allowedHospitals = useMemo(
    () =>
      hospitals.filter(
        (h) => currentRole.isCentralAdmin || currentRole.allowedRegions.includes(h.region)
      ),
    [hospitals, currentRole]
  );

  // Inline autocomplete suggestions directly under Section 1 "ชื่อโรงพยาบาล"
  const inlineHospitalSuggestions = useMemo(() => {
    const raw = formData.hospitalName.trim();
    if (!raw) return allowedHospitals.slice(0, 8);
    const qLower = raw.toLowerCase();
    const qNorm = normalizeHospitalQuery(raw);

    const scored: Array<{ hosp: HospitalContract; score: number }> = [];
    for (const h of allowedHospitals) {
      const nameLower = h.name.toLowerCase();
      const nameNorm = normalizeHospitalQuery(h.name);
      const provLower = (h.province || '').toLowerCase();
      const distLower = (h.address?.district || '').toLowerCase();
      const subLower = (h.address?.subdistrict || '').toLowerCase();
      const hcode = (h.hcode || '').toLowerCase();

      let score = 0;
      if (qNorm && nameNorm === qNorm) score = 100;
      else if (qNorm && nameNorm.startsWith(qNorm)) score = 80;
      else if (nameLower.startsWith(qLower)) score = 75;
      else if (qNorm && nameNorm.includes(qNorm)) score = 60;
      else if (nameLower.includes(qLower)) score = 55;
      else if (hcode && hcode !== '-' && hcode.includes(qLower)) score = 50;
      else if (provLower.includes(qLower) || distLower.includes(qLower) || subLower.includes(qLower)) score = 35;

      if (score > 0) {
        scored.push({ hosp: h, score });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.hosp.name.localeCompare(b.hosp.name, 'th'));
    return scored.slice(0, 10).map((x) => x.hosp);
  }, [allowedHospitals, formData.hospitalName]);

  const filteredQueueRecords = useMemo(() => {
    const currentUid = getCurrentAuthorizedUser()?.uid;
    return records.filter((rec) => {
      if (!currentRole.isCentralAdmin && !currentRole.allowedRegions.includes(rec.region)) {
        if (rec.createdByUid !== currentUid) return false;
      }
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      return true;
    });
  }, [records, currentRole, statusFilter]);

  const queueCounts = useMemo(() => {
    let pending = 0;
    let revision = 0;
    let approved = 0;
    for (const r of records) {
      if (r.status === 'pending_approval') pending++;
      else if (r.status === 'revision_requested') revision++;
      else if (r.status === 'approved') approved++;
    }
    return { pending, revision, approved, total: records.length };
  }, [records]);

  const applyHospitalToForm = (hosp: HospitalContract) => {
    if (isFormLockedForUser) {
      onNotify?.('ใบเสนอราคานี้อนุมัติแล้ว กรุณากด "+ สร้างใบเสนอราคาใหม่" เพื่อดึงข้อมูลโรงพยาบาลใหม่');
      return;
    }
    const resolvedAddress = formatHospitalAddressFromRecord(hosp);
    const cleanedSuffix = extractHospitalShortName(hosp.name);
    const autoDirectorAgency = formatDirectorAgency(hosp.name);

    setAgencyMode('director');
    setDirectorSuffix(cleanedSuffix);
    setHasManualDirectorOverride(false);
    setIsHospitalSuggestOpen(false);

    setFormData((prev) => ({
      ...prev,
      hospitalName: hosp.name,
      hospitalAddress: resolvedAddress,
      agencyName: autoDirectorAgency || `${DIRECTOR_PREFIX}${hosp.name.trim()}`,
      budgetLimit: '',
      contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
      amName: cleanValOrEmpty(hosp.amName) || prev.amName || defaultAmName,
      amPhone: cleanValOrEmpty(hosp.amPhone) || prev.amPhone || defaultAmPhone,
      amEmail: cleanValOrEmpty(hosp.amEmail) || prev.amEmail || defaultAmEmail,
    }));
    setSelectedPresetHospitalId(hosp.id);
    onNotify?.(
      resolvedAddress
        ? `ดึงข้อมูลและที่อยู่ ${hosp.name} เข้าสู่แบบฟอร์มแล้ว`
        : `ดึงข้อมูล ${hosp.name} แล้ว (ไม่พบที่อยู่ในระบบ กรุณากรอกเพิ่มเติม)`
    );
  };

  useEffect(() => {
    if (preselectedHospital) {
      setActiveRecordId(null);
      setCentralPreparerName(DEFAULT_CENTRAL_PREPARER);
      setCentralApproverName(DEFAULT_CENTRAL_APPROVER);
      setCentralReviewNote('');
      applyHospitalToForm(preselectedHospital);
      onClearPreselectedHospital?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedHospital]);

  const handleSelectRecord = (rec: QuotationFirestoreRecord) => {
    const normalizedData: QuotationFormData = {
      ...rec.formData,
      quotationNumber: rec.quotationNumber,
      budgetLimit: '',
      vatMode: 'exempt',
      customVatAmount: '0.00',
      contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
    };
    setJustSubmittedMeta(null);
    setActiveRecordId(rec.id);
    setFormData(normalizedData);
    syncModesFromFormData(normalizedData);
    setHasManualDirectorOverride(false);
    setIsHospitalSuggestOpen(false);
    setCentralPreparerName(rec.centralPreparerName || DEFAULT_CENTRAL_PREPARER);
    setCentralApproverName(rec.centralApproverName || DEFAULT_CENTRAL_APPROVER);
    setCentralReviewNote(rec.reviewNote || '');
    setHasAttemptedSubmit(false);
    setSelectedPresetHospitalId('');
  };

  const handleStartNewQuotation = () => {
    setJustSubmittedMeta(null);
    setActiveRecordId(null);
    setFormData({
      ...EMPTY_QUOTATION_DATA,
      quotationNumber: nextAutoSeq.quotationNumber,
      issueDate: getTodayThaiFormattedDate(),
      unitName: 'ธุรกรรม',
      contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
      amName: defaultAmName,
      amPhone: defaultAmPhone,
      amEmail: defaultAmEmail,
    });
    setAgencyMode('director');
    setDirectorSuffix('');
    setHasManualDirectorOverride(false);
    setIsHospitalSuggestOpen(false);
    setUnitMode('transaction');
    setCentralPreparerName(DEFAULT_CENTRAL_PREPARER);
    setCentralApproverName(DEFAULT_CENTRAL_APPROVER);
    setCentralReviewNote('');
    setSelectedPresetHospitalId('');
    setHasAttemptedSubmit(false);
    onNotify?.(
      isSequenceReady
        ? `สร้างร่างใบเสนอราคาใหม่ (เลขที่คาดการณ์ ${nextAutoSeq.quotationNumber})`
        : 'สร้างร่างใบเสนอราคาใหม่ — กำลังดึงเลขที่ล่าสุดจากฐานข้อมูล'
    );
  };

  const pricing = useMemo(() => computeQuotationPricing(effectiveFormData), [effectiveFormData]);
  const validation = useMemo(() => validateQuotationData(effectiveFormData), [effectiveFormData]);

  // Real-time debounced PDF Overlay generation & canvas rendering onto A4 (always uses effectiveFormData)
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setPreviewError(null);
        setIsRenderingPreview(true);
        const bytes = await generateQuotationPdfBytes(effectiveFormData, {
          isApproved,
          centralPreparerName,
          centralApproverName,
          customTemplateBytes,
          maskTemplateSampleText,
          fieldOffsets,
          showFieldGuides,
        });
        if (cancelled) return;
        setLatestPdfBytes(bytes);

        if (previewCanvasRef.current) {
          const containerWidth = previewContainerRef.current?.clientWidth || 680;
          const baseWidth = Math.max(420, Math.min(containerWidth - 40, 740));
          await renderPdfBytesToCanvas(bytes, previewCanvasRef.current, baseWidth * zoom);
        }
      } catch (err) {
        if (!cancelled) {
          setPreviewError(
            err instanceof Error ? err.message : 'ไม่สามารถสร้างตัวอย่าง PDF Overlay ได้'
          );
        }
      } finally {
        if (!cancelled) setIsRenderingPreview(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    effectiveFormData,
    zoom,
    isApproved,
    centralPreparerName,
    centralApproverName,
    customTemplateBytes,
    maskTemplateSampleText,
    fieldOffsets,
    showFieldGuides,
  ]);

  // Render full-page modal canvas when modal preview opens
  useEffect(() => {
    if (!isModalPreviewOpen || !latestPdfBytes || !modalCanvasRef.current) return;
    let cancelled = false;
    void renderPdfBytesToCanvas(latestPdfBytes, modalCanvasRef.current, 880).catch((err) => {
      if (!cancelled) console.warn('Modal PDF render error:', err);
    });
    return () => {
      cancelled = true;
    };
  }, [isModalPreviewOpen, latestPdfBytes]);

  const updateField = <K extends keyof QuotationFormData>(
    key: K,
    value: QuotationFormData[K]
  ) => {
    if (isFormLockedForUser || key === 'quotationNumber' || key === 'contractTypeText') return;
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const resolveSubmissionRegion = (): ThaiRegionName => {
    // Regional users strictly submit under their assigned profile region
    if (!currentRole.isCentralAdmin) {
      const roleRegion = currentRole.allowedRegions[0];
      if (roleRegion && VALID_THAI_REGIONS.includes(roleRegion as ThaiRegionName)) {
        return roleRegion as ThaiRegionName;
      }
      return 'ภาคกลาง';
    }
    const matchedHosp = hospitals.find(
      (h) =>
        (selectedPresetHospitalId && h.id === selectedPresetHospitalId) ||
        h.name.trim() === formData.hospitalName.trim()
    );
    if (matchedHosp && VALID_THAI_REGIONS.includes(matchedHosp.region as ThaiRegionName)) {
      return matchedHosp.region as ThaiRegionName;
    }
    return centralRegionChoice;
  };

  const handleSubmitToCentral = async () => {
    setHasAttemptedSubmit(true);
    if (!validation.isValid) {
      onNotify?.('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วนและถูกต้องก่อนส่งให้ส่วนกลางอนุมัติ');
      return;
    }

    const previewedDocNum = effectiveQuotationNumber;
    const seqNum = effectiveSequenceNumber;
    const isCreatingNew = !activeRecord;

    try {
      setIsSubmittingToCentral(true);
      const result = await submitQuotationToCentral({
        existingId: activeRecord?.id,
        quotationNumber: previewedDocNum,
        sequenceNumber: seqNum,
        minExistingLastSequence: Math.max(maxVisibleSeq, globalCounterSeq ?? 1180),
        region: resolveSubmissionRegion(),
        formData: {
          ...effectiveFormData,
          quotationNumber: previewedDocNum,
          contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
        },
        centralPreparerName,
        centralApproverName,
      });

      // Immediately pin official server-allocated number so UI and A4 paper never drift before onSnapshot
      setJustSubmittedMeta(result);
      setActiveRecordId(result.id);
      setFormData((prev) => ({ ...prev, quotationNumber: result.quotationNumber }));

      if (isCreatingNew && result.quotationNumber !== previewedDocNum) {
        onNotify?.(
          `ส่งใบเสนอราคาสำเร็จ · ระบบจัดสรรเลขที่ทางการเป็น ${result.quotationNumber} (แทนเลขคาดการณ์ ${previewedDocNum} เพื่อไม่ให้เลขซ้ำ)`
        );
      } else {
        onNotify?.(
          `ส่งใบเสนอราคา ${result.quotationNumber} ให้ส่วนกลางกดอนุมัติ (Approve) เรียบร้อยแล้ว`
        );
      }
    } catch (err) {
      const msg = formatFirestoreErrorThai(err);
      onNotify?.(`ส่งคำขอไม่สำเร็จ: ${msg}`);
    } finally {
      setIsSubmittingToCentral(false);
    }
  };

  const handleCentralApprove = async () => {
    if (!currentRole.isCentralAdmin) {
      onNotify?.('เฉพาะ Admin ส่วนกลางเท่านั้นที่กดอนุมัติ (Approve) ได้');
      return;
    }
    if (!activeRecord) {
      onNotify?.('กรุณาเลือกรายการใบเสนอราคาที่ส่งเข้ามา หรือบันทึกข้อมูลเข้าระบบก่อนกดอนุมัติ');
      return;
    }
    setHasAttemptedSubmit(true);
    if (!validation.isValid) {
      onNotify?.('ข้อมูลใบเสนอราคายังไม่สมบูรณ์ กรุณาตรวจสอบก่อนอนุมัติ');
      return;
    }

    try {
      setIsApproving(true);
      await approveQuotationByCentral({
        id: activeRecord.id,
        centralPreparerName: centralPreparerName.trim() || DEFAULT_CENTRAL_PREPARER,
        centralApproverName: centralApproverName.trim() || DEFAULT_CENTRAL_APPROVER,
        approvedAtLabel: formatApprovalTimestamp(),
        reviewNote: centralReviewNote,
        formData: {
          ...formData,
          contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
        },
      });
      onNotify?.(
        `ส่วนกลางอนุมัติใบเสนอราคา ${activeRecord.quotationNumber} แล้ว — ปลดล็อก Download PDF สำเร็จ`
      );
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
        onNotify?.('บัญชีอีเมลนี้ยังไม่มีสิทธิ์ Central Admin ในระบบ');
      } else {
        onNotify?.(`อนุมัติไม่สำเร็จ: ${raw}`);
      }
    } finally {
      setIsApproving(false);
    }
  };

  const handleCentralRequestRevision = async () => {
    if (!currentRole.isCentralAdmin || !activeRecord) return;
    const note =
      centralReviewNote.trim() || 'กรุณาตรวจสอบรายละเอียดและแก้ไขข้อมูลตามคำแนะนำส่วนกลาง';
    try {
      setIsReturningRevision(true);
      await requestQuotationRevisionByCentral({
        id: activeRecord.id,
        reviewNote: note,
      });
      onNotify?.(`ส่งใบเสนอราคา ${activeRecord.quotationNumber} กลับให้ AM แก้ไขแล้ว`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      onNotify?.(`ส่งกลับแก้ไขไม่สำเร็จ: ${raw}`);
    } finally {
      setIsReturningRevision(false);
    }
  };

  const handlePreviewDocument = async () => {
    setHasAttemptedSubmit(true);
    if (!validation.isValid) {
      onNotify?.('กรุณาตรวจสอบและกรอกข้อมูลที่จำเป็นให้ถูกต้องก่อนแสดงตัวอย่างเอกสาร');
      return;
    }
    try {
      setIsRenderingPreview(true);
      const bytes = await generateQuotationPdfBytes(effectiveFormData, {
        isApproved,
        centralPreparerName,
        centralApproverName,
        customTemplateBytes,
        maskTemplateSampleText,
        fieldOffsets,
        showFieldGuides: false,
      });
      setLatestPdfBytes(bytes);
      setIsModalPreviewOpen(true);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'ไม่สามารถแสดงตัวอย่างเอกสารได้');
    } finally {
      setIsRenderingPreview(false);
    }
  };

  const handleDownloadPdf = async () => {
    // STRICT GUARD: Never allow Download PDF unless Central Admin has approved
    if (!isApproved) {
      onNotify?.('ไม่สามารถดาวน์โหลด PDF ได้ ต้องส่งข้อมูลให้ส่วนกลางกด Approve ก่อนเท่านั้น');
      return;
    }

    setHasAttemptedSubmit(true);
    if (!validation.isValid) {
      onNotify?.('กรุณาแก้ไขข้อมูลที่ไม่ถูกต้องก่อนดาวน์โหลด PDF');
      return;
    }

    try {
      setIsDownloading(true);
      const bytes = await generateQuotationPdfBytes(effectiveFormData, {
        isApproved: true,
        centralPreparerName,
        centralApproverName,
        customTemplateBytes,
        maskTemplateSampleText,
        fieldOffsets,
        showFieldGuides: false, // Never draw debug guides on final downloaded PDF
      });
      setLatestPdfBytes(bytes);

      const safeDocNo = (effectiveFormData.quotationNumber.trim() || 'Quotation')
        .replace(/[\\/:*?"<>|]+/g, '-');
      const blob = new Blob([bytes.slice()], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `HealthRider_Quotation_${safeDocNo}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);

      onNotify?.(`ดาวน์โหลดใบเสนอราคา ${safeDocNo}.pdf สำเร็จ`);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'ดาวน์โหลด PDF ไม่สำเร็จ');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleResetForm = () => {
    if (isFormLockedForUser) {
      handleStartNewQuotation();
      return;
    }
    const preservedDocNo = activeRecord
      ? activeRecord.quotationNumber
      : nextAutoSeq.quotationNumber;
    setFormData({
      ...EMPTY_QUOTATION_DATA,
      quotationNumber: preservedDocNo,
      issueDate: getTodayThaiFormattedDate(),
      unitName: 'ธุรกรรม',
      contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
      amName: defaultAmName,
      amPhone: defaultAmPhone,
      amEmail: defaultAmEmail,
    });
    setAgencyMode('director');
    setDirectorSuffix('');
    setHasManualDirectorOverride(false);
    setIsHospitalSuggestOpen(false);
    setUnitMode('transaction');
    setSelectedPresetHospitalId('');
    setHasAttemptedSubmit(false);
    onNotify?.(`รีเซ็ตข้อมูลกลับเป็นค่าเริ่มต้น (คงเลขที่ ${preservedDocNo})`);
  };

  const handleClearForm = () => {
    if (isFormLockedForUser) {
      handleStartNewQuotation();
      return;
    }
    const preservedDocNo = activeRecord
      ? activeRecord.quotationNumber
      : nextAutoSeq.quotationNumber;
    setFormData({
      ...EMPTY_QUOTATION_DATA,
      quotationNumber: preservedDocNo,
      unitName: 'ธุรกรรม',
      contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
      amName: defaultAmName,
      amPhone: defaultAmPhone,
      amEmail: defaultAmEmail,
    });
    setAgencyMode('director');
    setDirectorSuffix('');
    setHasManualDirectorOverride(false);
    setIsHospitalSuggestOpen(false);
    setUnitMode('transaction');
    setSelectedPresetHospitalId('');
    setHasAttemptedSubmit(false);
    onNotify?.(`ล้างข้อมูลแบบฟอร์มเรียบร้อยแล้ว (คงเลขที่ ${preservedDocNo})`);
  };

  const stepZoom = (direction: 'in' | 'out') => {
    if (direction === 'in') {
      const next = ZOOM_LEVELS.find((z) => z > zoom + 0.01) || 1.3;
      setZoom(next);
    } else {
      const prev = [...ZOOM_LEVELS].reverse().find((z) => z < zoom - 0.01) || 0.6;
      setZoom(prev);
    }
  };

  const showError = (field: keyof QuotationFormData) =>
    hasAttemptedSubmit || formData[field] !== '' ? validation.errors[field] : undefined;

  const handleUploadCustomTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify?.('กรุณาเลือกไฟล์ต้นฉบับนามสกุล .pdf เท่านั้น');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      setCustomTemplateBytes(buf);
      setCustomTemplateName(file.name);
      onNotify?.(`เปลี่ยนพื้นหลัง PDF ต้นฉบับเป็น "${file.name}" แล้ว (คงขนาด A4)`);
    } catch {
      onNotify?.('ไม่สามารถอ่านไฟล์ PDF ที่อัปโหลดได้');
    } finally {
      if (templateFileInputRef.current) templateFileInputRef.current.value = '';
    }
  };

  const handleNudgeField = (key: OverlayFieldKey, dxDelta: number, dyDelta: number) => {
    setFieldOffsets((prev) => {
      const curr = prev[key] || { dx: 0, dy: 0 };
      const nextDx = Math.round((curr.dx + dxDelta) * 10) / 10;
      const nextDy = Math.round((curr.dy + dyDelta) * 10) / 10;
      return {
        ...prev,
        [key]: { dx: nextDx, dy: nextDy },
      };
    });
  };

  const handleResetFieldOffsets = (onlySelected?: boolean) => {
    if (onlySelected) {
      setFieldOffsets((prev) => {
        const next = { ...prev };
        delete next[selectedOverlayField];
        return next;
      });
      onNotify?.('คืนค่าพิกัด X/Y ของช่องที่เลือกเป็นค่าเริ่มต้นแล้ว');
    } else {
      setFieldOffsets({});
      onNotify?.('คืนค่าพิกัด X/Y ทุกช่องเป็นค่าเริ่มต้นแล้ว');
    }
  };

  const hasCustomOffsets = Object.values(fieldOffsets).some(
    (off) => off && (off.dx !== 0 || off.dy !== 0)
  );
  const selectedFieldPos = getOverlayFieldA4Position(selectedOverlayField, fieldOffsets);
  const selectedFieldOffset = fieldOffsets[selectedOverlayField] || { dx: 0, dy: 0 };

  const errorCount = Object.keys(validation.errors).length;

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 pb-10">
      {/* Top Action & Status Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shadow-2xs">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-slate-900 leading-tight">
              Health Rider Quotation Generator
            </h2>
            <span className="text-xs font-mono font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
              {isSequenceReady || isOfficialLockedNumber ? effectiveQuotationNumber : 'กำลังดึงเลข...'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            ระบบออกเลขที่ใบเสนอราคาอัตโนมัติ · AM ภูมิภาคกรอกและส่งให้ส่วนกลางอนุมัติ (Approve) ก่อนดาวน์โหลด PDF
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleResetForm}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Form</span>
          </button>

          <button
            type="button"
            onClick={handleClearForm}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Clear Form</span>
          </button>

          <button
            type="button"
            onClick={handlePreviewDocument}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-600 bg-white hover:bg-teal-50 text-teal-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Document</span>
          </button>

          <button
            type="button"
            disabled={!isApproved || isDownloading}
            onClick={handleDownloadPdf}
            title={
              isApproved
                ? 'ดาวน์โหลดไฟล์ PDF ที่ส่วนกลางอนุมัติแล้ว'
                : 'ต้องให้ส่วนกลางกด Approve ก่อนจึงจะดาวน์โหลด PDF ได้'
            }
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors shadow-2xs whitespace-nowrap shrink-0 ${
              isApproved
                ? 'bg-teal-700 hover:bg-teal-800 text-white cursor-pointer disabled:opacity-60'
                : 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
            }`}
          >
            {isDownloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isApproved ? (
              <Download className="w-3.5 h-3.5" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            <span>
              {isDownloading
                ? 'กำลังสร้าง PDF...'
                : isApproved
                ? 'Download PDF'
                : 'รอส่วนกลาง Approve'}
            </span>
          </button>
        </div>
      </div>

      {/* Approval Queue Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
              รายการคำขอใบเสนอราคา (Approval Queue)
            </h3>
            <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
              <span>
                รออนุมัติ <strong className="text-amber-700">{queueCounts.pending}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                ส่งกลับแก้ไข <strong className="text-rose-700">{queueCounts.revision}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                อนุมัติแล้ว <strong className="text-emerald-700">{queueCounts.approved}</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as 'all' | 'pending_approval' | 'approved' | 'revision_requested'
                )
              }
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-700 focus:outline-teal-600"
            >
              <option value="all">ทุกสถานะ ({queueCounts.total})</option>
              <option value="pending_approval">รออนุมัติ ({queueCounts.pending})</option>
              <option value="revision_requested">ส่งกลับแก้ไข ({queueCounts.revision})</option>
              <option value="approved">อนุมัติแล้ว ({queueCounts.approved})</option>
            </select>

            <button
              type="button"
              onClick={handleStartNewQuotation}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeRecordId === null
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {activeRecordId === null
                  ? 'สร้างฉบับใหม่'
                  : `สร้างฉบับใหม่ (${isSequenceReady ? `ถัดไป ${nextAutoSeq.quotationNumber}` : 'กำลังดึงเลข...'})`}
              </span>
            </button>
          </div>
        </div>

        {recordsError && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
            ไม่สามารถโหลดคิวอนุมัติจากฐานข้อมูลได้: {recordsError}
          </div>
        )}

        {recordsLoading ? (
          <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
            <span>กำลังโหลดรายการใบเสนอราคา...</span>
          </div>
        ) : filteredQueueRecords.length === 0 ? (
          <div className="text-xs text-slate-500 py-2 border-t border-slate-100">
            ยังไม่มีคำขอในสถานะที่เลือก — กรอกแบบฟอร์มด้านล่างแล้วกด{' '}
            <strong className="text-slate-700">"ส่งให้ส่วนกลางอนุมัติ"</strong> เพื่อสร้างคำขอเลขที่{' '}
            <span className="font-mono font-semibold text-teal-800">{nextAutoSeq.quotationNumber}</span>
          </div>
        ) : (
          <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 pt-0.5">
            {filteredQueueRecords.map((rec) => {
              const meta = getStatusMeta(rec.status);
              const isSelected = activeRecordId === rec.id;
              const recPricing = computeQuotationPricing(rec.formData);
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => handleSelectRecord(rec)}
                  className={`min-w-[230px] max-w-[260px] text-left p-3 rounded-lg border transition-all shrink-0 cursor-pointer ${
                    isSelected
                      ? 'border-teal-600 bg-teal-50/50 ring-1 ring-teal-600'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-slate-900">
                      {rec.quotationNumber}
                    </span>
                    <span className={`text-[11px] font-semibold ${meta.textClass}`}>
                      {meta.shortLabel}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-800 truncate mt-1">
                    {rec.formData.hospitalName || 'ไม่ระบุโรงพยาบาล'}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-500">
                    <span className="truncate">
                      {rec.region} · {rec.createdByName}
                    </span>
                    <span className="font-mono font-semibold text-slate-700 tabular-nums shrink-0">
                      {formatThaiCurrency(recPricing.grandTotalNum)} บ.
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Active Record Workflow Status Banner */}
      {activeRecord ? (
        <div
          className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs ${
            getStatusMeta(activeRecord.status).borderClass
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {activeRecord.status === 'approved' ? (
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : activeRecord.status === 'revision_requested' ? (
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            ) : (
              <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 min-w-0">
              <div className="font-bold text-slate-900">
                เอกสาร {activeRecord.quotationNumber} · {getStatusMeta(activeRecord.status).label}
              </div>
              <div className="text-slate-600">
                ผู้ส่งคำขอ: {activeRecord.createdByName} ({activeRecord.region})
                {activeRecord.status === 'approved' && activeRecord.approvedByName && (
                  <span>
                    {' '}
                    · อนุมัติโดยส่วนกลาง: <strong>{activeRecord.approvedByName}</strong> (
                    {activeRecord.approvedAtLabel})
                  </span>
                )}
              </div>
              {activeRecord.reviewNote && (
                <div className="text-slate-800 pt-0.5">
                  <strong>หมายเหตุส่วนกลาง:</strong> {activeRecord.reviewNote}
                </div>
              )}
            </div>
          </div>

          {activeRecord.status === 'approved' && (
            <button
              type="button"
              onClick={handleStartNewQuotation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>สร้างใบเสนอราคาใหม่</span>
            </button>
          )}
        </div>
      ) : (
        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3 text-xs text-slate-700">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              กำลังจัดทำร่างฉบับใหม่เลขที่คาดการณ์{' '}
              <strong className="font-mono text-slate-900">
                {isSequenceReady ? effectiveQuotationNumber : 'กำลังดึงเลขล่าสุด...'}
              </strong>{' '}
              — เลขที่ทางการจะถูกล็อกอัตโนมัติไม่ให้ซ้ำทุกภูมิภาคเมื่อกด <strong>"ส่งให้ส่วนกลางอนุมัติ (Approve)"</strong>
            </span>
          </div>
        </div>
      )}

      {/* Validation Alert Summary */}
      {hasAttemptedSubmit && !validation.isValid && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-900">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">
              พบข้อมูลไม่ครบถ้วนหรือไม่ถูกต้อง ({errorCount} รายการ)
            </div>
            <div className="text-rose-700">
              {Object.values(validation.errors).slice(0, 4).join(' · ')}
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Structured Data Entry Form (5 cols) */}
        <div className="xl:col-span-5 space-y-4">
          {/* Section 1: ข้อมูลโรงพยาบาล */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 flex-wrap">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">1. ข้อมูลโรงพยาบาล</h3>
              </div>
              {currentRole.isCentralAdmin ? (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <select
                    disabled={isFormLockedForUser}
                    value={centralRegionChoice}
                    onChange={(e) => setCentralRegionChoice(e.target.value as ThaiRegionName)}
                    className="px-2 py-1 text-[11px] font-semibold bg-teal-50/70 border border-teal-200 rounded-lg text-teal-900 focus:outline-teal-600 disabled:opacity-60"
                  >
                    {VALID_THAI_REGIONS.map((reg) => (
                      <option key={reg} value={reg}>{reg}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                  <MapPin className="w-3 h-3 text-teal-700" />
                  <span>ภูมิภาค: {currentRole.tagline}</span>
                </span>
              )}
            </div>

            <div ref={hospitalSuggestBoxRef} className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  ชื่อโรงพยาบาล <span className="text-rose-600">*</span>
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {formData.hospitalName.length}/120
                </span>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoComplete="off"
                  disabled={isFormLockedForUser}
                  value={formData.hospitalName}
                  onFocus={() => {
                    if (!isFormLockedForUser) setIsHospitalSuggestOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setIsHospitalSuggestOpen(false);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (isFormLockedForUser) return;
                    setIsHospitalSuggestOpen(true);
                    setSelectedPresetHospitalId('');
                    if (agencyMode === 'director' && !hasManualDirectorOverride) {
                      const autoSuffix = extractHospitalShortName(val);
                      setDirectorSuffix(autoSuffix);
                      setFormData((prev) => ({
                        ...prev,
                        hospitalName: val,
                        agencyName: formatDirectorAgency(val),
                      }));
                    } else {
                      setFormData((prev) => ({ ...prev, hospitalName: val }));
                    }
                  }}
                  placeholder="พิมพ์ชื่อโรงพยาบาลบางส่วนเพื่อค้นหา เช่น เขาวง, ขลุง, รพ.สต...."
                  className={`w-full pl-8 pr-8 py-2 text-xs rounded-lg border focus:outline-teal-600 transition-colors disabled:opacity-70 ${
                    showError('hospitalName')
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300 bg-slate-50 focus:bg-white'
                  }`}
                />
                {!isFormLockedForUser && formData.hospitalName && (
                  <button
                    type="button"
                    title="ล้างชื่อโรงพยาบาล"
                    onClick={() => {
                      setFormData((prev) => ({
                        ...prev,
                        hospitalName: '',
                        ...(agencyMode === 'director' && !hasManualDirectorOverride
                          ? { agencyName: '' }
                          : {}),
                      }));
                      if (agencyMode === 'director' && !hasManualDirectorOverride) {
                        setDirectorSuffix('');
                      }
                      setSelectedPresetHospitalId('');
                      setIsHospitalSuggestOpen(true);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Inline Autocomplete Suggestions Dropdown */}
              {!isFormLockedForUser && isHospitalSuggestOpen && inlineHospitalSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-teal-200 bg-white shadow-lg divide-y divide-slate-100">
                  <div className="px-3 py-1.5 bg-teal-50/70 text-[10px] font-semibold text-teal-800 flex items-center justify-between">
                    <span>เลือกโรงพยาบาลใกล้เคียงเพื่อดึงที่อยู่อัตโนมัติ ({inlineHospitalSuggestions.length} รายการ)</span>
                    <button
                      type="button"
                      onClick={() => setIsHospitalSuggestOpen(false)}
                      className="text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      ปิด
                    </button>
                  </div>
                  {inlineHospitalSuggestions.map((h) => {
                    const addrPreview = formatHospitalAddressFromRecord(h);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onMouseDown={(e) => {
                          // Prevent blur before click selection
                          e.preventDefault();
                        }}
                        onClick={() => applyHospitalToForm(h)}
                        className="w-full text-left px-3 py-2 hover:bg-teal-50 transition-colors flex flex-col gap-0.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {h.name}
                          </span>
                          <span className="text-[10px] font-medium text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded shrink-0">
                            {cleanValOrEmpty(h.province) || h.region}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {addrPreview || 'ยังไม่มีข้อมูลที่อยู่ในระบบ'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {!isFormLockedForUser &&
                isHospitalSuggestOpen &&
                formData.hospitalName.trim() !== '' &&
                inlineHospitalSuggestions.length === 0 && (
                  <div className="absolute left-0 right-0 z-30 mt-1 rounded-xl border border-slate-200 bg-white shadow-md px-3 py-2.5 text-[11px] text-slate-500">
                    ไม่พบโรงพยาบาลที่ใกล้เคียงกับ &ldquo;{formData.hospitalName.trim()}&rdquo; ในระบบ — สามารถพิมพ์ชื่อและที่อยู่เองได้ทันที
                  </div>
                )}

              {/* Live Auto-Synced Director Preview inside Section 1 */}
              {agencyMode === 'director' && (
                <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-teal-50/70 border border-teal-100 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-teal-900 truncate">
                    <span className="font-semibold">เรียน (อัตโนมัติ):</span>{' '}
                    {formData.agencyName ? (
                      <span className="font-bold">{formData.agencyName}</span>
                    ) : (
                      <span className="text-slate-500">กรอกชื่อโรงพยาบาลด้านบน ระบบจะเติมให้ทันที</span>
                    )}
                  </span>
                  {hasManualDirectorOverride && formData.hospitalName.trim() && (
                    <button
                      type="button"
                      disabled={isFormLockedForUser}
                      onClick={() => {
                        setHasManualDirectorOverride(false);
                        setDirectorSuffix(extractHospitalShortName(formData.hospitalName));
                        updateField('agencyName', formatDirectorAgency(formData.hospitalName));
                      }}
                      className="text-[10px] font-semibold text-teal-700 hover:underline shrink-0 cursor-pointer"
                    >
                      ซิงค์ตามชื่อ รพ.
                    </button>
                  )}
                </div>
              )}

              {showError('hospitalName') && (
                <p className="text-[11px] text-rose-600 mt-1">{showError('hospitalName')}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  ที่อยู่โรงพยาบาล <span className="text-rose-600">*</span>
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {formData.hospitalAddress.length}/220
                </span>
              </div>
              <textarea
                rows={2}
                disabled={isFormLockedForUser}
                value={formData.hospitalAddress}
                onChange={(e) => updateField('hospitalAddress', e.target.value)}
                placeholder="เลขที่ หมู่ ตำบล อำเภอ จังหวัด รหัสไปรษณีย์"
                className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-teal-600 transition-colors resize-none disabled:opacity-70 ${
                  showError('hospitalAddress')
                    ? 'border-rose-400 bg-rose-50/40'
                    : 'border-slate-300 bg-slate-50 focus:bg-white'
                }`}
              />
              {showError('hospitalAddress') && (
                <p className="text-[11px] text-rose-600 mt-1">{showError('hospitalAddress')}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เลขประจำตัวผู้เสียภาษี (ถ้ามี)
              </label>
              <input
                type="text"
                disabled={isFormLockedForUser}
                value={formData.hospitalTaxId}
                onChange={(e) => updateField('hospitalTaxId', e.target.value)}
                placeholder="ตัวเลข 13 หลัก (ไม่บังคับ)"
                className={`w-full px-3 py-2 text-xs rounded-lg border font-mono focus:outline-teal-600 transition-colors disabled:opacity-70 ${
                  showError('hospitalTaxId')
                    ? 'border-rose-400 bg-rose-50/40'
                    : 'border-slate-300 bg-slate-50 focus:bg-white'
                }`}
              />
              {showError('hospitalTaxId') && (
                <p className="text-[11px] text-rose-600 mt-1">{showError('hospitalTaxId')}</p>
              )}
            </div>
          </div>

          {/* Section 2: ข้อมูลเอกสาร */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <FileText className="w-4 h-4 text-teal-700 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900">2. ข้อมูลเอกสาร</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    เลขที่เอกสาร (อัตโนมัติ)
                  </label>
                  <span
                    className={`text-[11px] font-medium ${
                      isOfficialLockedNumber ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {isOfficialLockedNumber ? 'ล็อกแล้ว' : 'คาดการณ์'}
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  value={isSequenceReady || isOfficialLockedNumber ? effectiveQuotationNumber : 'กำลังดึงเลขล่าสุด...'}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-100 text-slate-900 font-mono font-bold cursor-default"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {isOfficialLockedNumber
                    ? 'เลขที่ทางการที่บันทึกแล้ว ตรงกับเอกสาร A4 ทุกประการ'
                    : 'อ้างอิงตัวนับกลางทุกภูมิภาค · ระบบจะยืนยันและล็อกเลขทันทีที่กดส่ง'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    วันที่ออกเอกสาร (ไม่บังคับ)
                  </label>
                  <button
                    type="button"
                    disabled={isFormLockedForUser}
                    onClick={() => updateField('issueDate', getTodayThaiFormattedDate())}
                    className="text-[11px] text-teal-700 hover:underline font-medium inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    <Calendar className="w-3 h-3" />
                    <span>วันนี้</span>
                  </button>
                </div>
                <input
                  type="text"
                  disabled={isFormLockedForUser}
                  value={formData.issueDate}
                  onChange={(e) => updateField('issueDate', e.target.value)}
                  placeholder="เว้นว่างได้ หรือเช่น 27 พฤศจิกายน 2569"
                  className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-teal-600 disabled:opacity-70 ${
                    showError('issueDate')
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300 bg-slate-50 focus:bg-white'
                  }`}
                />
                {showError('issueDate') && (
                  <p className="text-[11px] text-rose-600 mt-1">{showError('issueDate')}</p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <label className="text-xs font-semibold text-slate-700">
                  เรียน หน่วยงาน <span className="text-rose-600">*</span>
                </label>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    disabled={isFormLockedForUser}
                    onClick={() => {
                      setAgencyMode('director');
                      setHasManualDirectorOverride(false);
                      const fallbackSuffix = extractHospitalShortName(
                        formData.hospitalName || directorSuffix
                      );
                      setDirectorSuffix(fallbackSuffix);
                      updateField('agencyName', formatDirectorAgency(fallbackSuffix));
                    }}
                    className={`px-2.5 py-1 rounded-md transition-colors disabled:opacity-50 cursor-pointer ${
                      agencyMode === 'director'
                        ? 'bg-teal-700 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    ผู้อำนวยการโรงพยาบาล...
                  </button>
                  <button
                    type="button"
                    disabled={isFormLockedForUser}
                    onClick={() => {
                      setAgencyMode('other');
                      if (formData.agencyName.startsWith(DIRECTOR_PREFIX)) {
                        updateField('agencyName', '');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md transition-colors disabled:opacity-50 cursor-pointer ${
                      agencyMode === 'other'
                        ? 'bg-teal-700 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    อื่นๆ (กรอกเอง)
                  </button>
                </div>
              </div>

              {agencyMode === 'director' ? (
                <div className="space-y-1">
                  <div
                    className={`flex items-stretch rounded-lg border overflow-hidden ${
                      showError('agencyName')
                        ? 'border-rose-400 bg-rose-50/40'
                        : 'border-slate-300 bg-slate-50 focus-within:bg-white focus-within:border-teal-600'
                    }`}
                  >
                    <span className="px-2.5 py-2 text-xs font-semibold text-teal-900 bg-teal-50 border-r border-slate-200 flex items-center shrink-0">
                      {DIRECTOR_PREFIX}
                    </span>
                    <input
                      type="text"
                      disabled={isFormLockedForUser}
                      value={directorSuffix}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDirectorSuffix(val);
                        setHasManualDirectorOverride(
                          extractHospitalShortName(val) !==
                            extractHospitalShortName(formData.hospitalName)
                        );
                        updateField('agencyName', formatDirectorAgency(val));
                      }}
                      placeholder="เติมอัตโนมัติจากชื่อโรงพยาบาลในข้อ 1"
                      className="w-full px-3 py-2 text-xs bg-transparent focus:outline-none disabled:opacity-70"
                    />
                  </div>
                  {!hasManualDirectorOverride && formData.hospitalName.trim() && (
                    <p className="text-[10px] text-teal-700">
                      เติมอัตโนมัติจากชื่อโรงพยาบาลด้านบน (แก้ไขเพิ่มเติมได้)
                    </p>
                  )}
                </div>
              ) : (
                <input
                  type="text"
                  disabled={isFormLockedForUser}
                  value={formData.agencyName}
                  onChange={(e) => updateField('agencyName', e.target.value)}
                  placeholder="ระบุผู้รับเอกสารหรือหน่วยงาน เช่น นายแพทย์สาธารณสุขจังหวัด..."
                  className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-teal-600 disabled:opacity-70 ${
                    showError('agencyName')
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300 bg-slate-50 focus:bg-white'
                  }`}
                />
              )}
              {showError('agencyName') && (
                <p className="text-[11px] text-rose-600 mt-1">{showError('agencyName')}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  ชื่อบริการ <span className="text-rose-600">*</span>
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {formData.serviceName.length}/110
                </span>
              </div>
              <input
                type="text"
                disabled={isFormLockedForUser}
                value={formData.serviceName}
                onChange={(e) => updateField('serviceName', e.target.value)}
                placeholder="ค่าขนส่งจัดส่งยาและเวชภัณฑ์ (Health Rider)"
                className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-teal-600 disabled:opacity-70 ${
                  showError('serviceName')
                    ? 'border-rose-400 bg-rose-50/40'
                    : 'border-slate-300 bg-slate-50 focus:bg-white'
                }`}
              />
              {showError('serviceName') && (
                <p className="text-[11px] text-rose-600 mt-1">{showError('serviceName')}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <label className="text-xs font-semibold text-slate-700">
                  หน่วยนับ <span className="text-rose-600">*</span>
                </label>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    disabled={isFormLockedForUser}
                    onClick={() => {
                      setUnitMode('transaction');
                      updateField('unitName', 'ธุรกรรม');
                    }}
                    className={`px-2.5 py-1 rounded-md transition-colors disabled:opacity-50 cursor-pointer ${
                      unitMode === 'transaction'
                        ? 'bg-teal-700 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    ธุรกรรม
                  </button>
                  <button
                    type="button"
                    disabled={isFormLockedForUser}
                    onClick={() => {
                      setUnitMode('other');
                      if (formData.unitName === 'ธุรกรรม') {
                        updateField('unitName', '');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md transition-colors disabled:opacity-50 cursor-pointer ${
                      unitMode === 'other'
                        ? 'bg-teal-700 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    อื่นๆ (กรอกเอง)
                  </button>
                </div>
              </div>
              {unitMode === 'transaction' ? (
                <div className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-100 text-slate-800 font-semibold flex items-center justify-between">
                  <span>ธุรกรรม</span>
                  <span className="text-[11px] font-normal text-slate-500">ค่ามาตรฐาน</span>
                </div>
              ) : (
                <input
                  type="text"
                  maxLength={16}
                  disabled={isFormLockedForUser}
                  value={formData.unitName}
                  onChange={(e) => updateField('unitName', e.target.value)}
                  placeholder="ระบุหน่วยนับเอง (ไม่เกิน 16 ตัวอักษร)"
                  className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-teal-600 disabled:opacity-70 ${
                    showError('unitName')
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300 bg-slate-50 focus:bg-white'
                  }`}
                />
              )}
              {showError('unitName') && (
                <p className="text-[11px] text-rose-600 mt-1">{showError('unitName')}</p>
              )}
            </div>

            {/* Sub-rows (always visible) */}
            <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
              <div className="text-xs font-semibold text-slate-700">
                รายละเอียดบริการย่อยในตาราง (แก้ไขได้)
              </div>

              <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      ปริมาณการให้บริการ
                    </label>
                    <input
                      type="text"
                      disabled={isFormLockedForUser}
                      value={formData.serviceVolumeText}
                      onChange={(e) => updateField('serviceVolumeText', e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:outline-teal-600 disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      ระยะเวลาให้บริการ
                    </label>
                    <input
                      type="text"
                      disabled={isFormLockedForUser}
                      value={formData.servicePeriodText}
                      onChange={(e) => updateField('servicePeriodText', e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:outline-teal-600 disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      รูปแบบการจัดส่ง
                    </label>
                    <input
                      type="text"
                      disabled={isFormLockedForUser}
                      value={formData.deliveryMethodText}
                      onChange={(e) => updateField('deliveryMethodText', e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:outline-teal-600 disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        รูปแบบใบสั่งจ้าง/สัญญา
                      </label>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                        <Lock className="w-3 h-3" />
                        ล็อกตามเงื่อนไขระบบ
                      </span>
                    </div>
                    <input
                      type="text"
                      readOnly
                      disabled
                      value={LOCKED_CONTRACT_TYPE_TEXT}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-100 text-slate-800 font-semibold cursor-not-allowed"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      ล็อกไว้เป็น &ldquo;{LOCKED_CONTRACT_TYPE_TEXT}&rdquo; เท่านั้น
                    </p>
                  </div>
              </div>
            </div>
          </div>

          {/* Section 3: ข้อมูลราคา */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Calculator className="w-4 h-4 text-teal-700 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900">3. ข้อมูลราคา</h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  จำนวน ({formData.unitName || 'หน่วย'}) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  disabled={isFormLockedForUser}
                  value={formData.quantity}
                  onChange={(e) => updateField('quantity', e.target.value)}
                  className={`w-full px-3 py-2 text-xs rounded-lg border font-mono tabular-nums focus:outline-teal-600 disabled:opacity-70 ${
                    showError('quantity')
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300 bg-slate-50 focus:bg-white'
                  }`}
                />
                {showError('quantity') && (
                  <p className="text-[11px] text-rose-600 mt-1">{showError('quantity')}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ราคาต่อหน่วย (บาท) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={isFormLockedForUser}
                  value={formData.unitPrice}
                  onChange={(e) => updateField('unitPrice', e.target.value)}
                  className={`w-full px-3 py-2 text-xs rounded-lg border font-mono tabular-nums focus:outline-teal-600 disabled:opacity-70 ${
                    showError('unitPrice')
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300 bg-slate-50 focus:bg-white'
                  }`}
                />
                {showError('unitPrice') && (
                  <p className="text-[11px] text-rose-600 mt-1">{showError('unitPrice')}</p>
                )}
              </div>
            </div>

            {/* Subtotal */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  ราคารวม (บาท)
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isFormLockedForUser}
                    checked={formData.manualSubtotalEnabled}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setFormData((prev) => ({
                        ...prev,
                        manualSubtotalEnabled: checked,
                        manualSubtotal: checked
                          ? String(computeQuotationPricing(prev).subtotalNum)
                          : prev.manualSubtotal,
                      }));
                    }}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <span>แก้ไขราคารวมเอง</span>
                </label>
              </div>
              {formData.manualSubtotalEnabled ? (
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={isFormLockedForUser}
                  value={formData.manualSubtotal}
                  onChange={(e) => updateField('manualSubtotal', e.target.value)}
                  className={`w-full px-3 py-2 text-xs rounded-lg border font-mono tabular-nums focus:outline-teal-600 disabled:opacity-70 ${
                    showError('manualSubtotal')
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300 bg-white'
                  }`}
                />
              ) : (
                <div className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 font-mono font-semibold text-slate-900 tabular-nums">
                  {formatThaiCurrency(pricing.subtotalNum)}
                </div>
              )}
              {showError('manualSubtotal') && (
                <p className="text-[11px] text-rose-600 mt-1">{showError('manualSubtotal')}</p>
              )}
            </div>

            {/* Grand Total Readout */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">ภาษีมูลค่าเพิ่ม</span>
                <span className="text-slate-600 font-medium">
                  ยกเว้นภาษีมูลค่าเพิ่ม (0.00)
                </span>
              </div>
              <div className="flex items-center justify-between text-sm pt-1 border-t border-slate-200">
                <span className="font-bold text-slate-900">จำนวนเงินทั้งสิ้น</span>
                <span className="font-mono font-bold text-teal-800 tabular-nums">
                  {formatThaiCurrency(pricing.grandTotalNum)} บาท
                </span>
              </div>
              <div className="text-xs text-slate-600 pt-0.5">
                ตัวอักษร: <span className="font-semibold text-slate-900">{pricing.thaiBahtText}</span>
              </div>
            </div>
          </div>

          {/* Section 4: ข้อมูลผู้รับผิดชอบ */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 flex-wrap">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">
                  4. ข้อมูลผู้แทนขาย / ผู้รับผิดชอบ (AM)
                </h3>
              </div>
              {!isFormLockedForUser && (defaultAmName || defaultAmPhone || defaultAmEmail) && (
                <button
                  type="button"
                  onClick={() => {
                    setFormData((prev) => ({
                      ...prev,
                      amName: defaultAmName || prev.amName,
                      amPhone: defaultAmPhone || prev.amPhone,
                      amEmail: defaultAmEmail || prev.amEmail,
                    }));
                    onNotify?.('ดึงข้อมูลผู้แทนขายจากบัญชีของคุณแล้ว');
                  }}
                  className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 hover:underline cursor-pointer"
                >
                  ใช้ข้อมูลผู้แทนขายของฉัน
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ชื่อผู้รับผิดชอบ <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                disabled={isFormLockedForUser}
                value={formData.amName}
                onChange={(e) => updateField('amName', e.target.value)}
                placeholder="เช่น เจนจิรา ยอจำปา"
                className={`w-full px-3 py-2 text-xs rounded-lg border focus:outline-teal-600 disabled:opacity-70 ${
                  showError('amName')
                    ? 'border-rose-400 bg-rose-50/40'
                    : 'border-slate-300 bg-slate-50 focus:bg-white'
                }`}
              />
              {showError('amName') && (
                <p className="text-[11px] text-rose-600 mt-1">{showError('amName')}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เบอร์โทรศัพท์ <span className="text-rose-600">*</span>
                </label>
                <input
                  type="tel"
                  disabled={isFormLockedForUser}
                  value={formData.amPhone}
                  onChange={(e) => updateField('amPhone', e.target.value)}
                  placeholder="090-4500241"
                  className={`w-full px-3 py-2 text-xs rounded-lg border font-mono focus:outline-teal-600 disabled:opacity-70 ${
                    showError('amPhone')
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300 bg-slate-50 focus:bg-white'
                  }`}
                />
                {showError('amPhone') && (
                  <p className="text-[11px] text-rose-600 mt-1">{showError('amPhone')}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  อีเมล <span className="text-rose-600">*</span>
                </label>
                <input
                  type="email"
                  disabled={isFormLockedForUser}
                  value={formData.amEmail}
                  onChange={(e) => updateField('amEmail', e.target.value)}
                  placeholder="name@company.com"
                  className={`w-full px-3 py-2 text-xs rounded-lg border font-mono focus:outline-teal-600 disabled:opacity-70 ${
                    showError('amEmail')
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-300 bg-slate-50 focus:bg-white'
                  }`}
                />
                {showError('amEmail') && (
                  <p className="text-[11px] text-rose-600 mt-1">{showError('amEmail')}</p>
                )}
              </div>
            </div>
          </div>

          {/* Section 5: ส่วนลงนามส่วนกลาง & การส่งขออนุมัติ / กด Approve */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Stamp className="w-4 h-4 text-teal-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">
                  5. ส่วนลงนามและอนุมัติ (ส่วนกลาง)
                </h3>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                {currentRole.isCentralAdmin ? 'สิทธิ์ Admin ส่วนกลาง' : 'ควบคุมโดยส่วนกลาง'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ผู้จัดทำ (ส่วนกลาง)
                </label>
                <input
                  type="text"
                  readOnly={!currentRole.isCentralAdmin}
                  value={centralPreparerName}
                  onChange={(e) => setCentralPreparerName(e.target.value)}
                  className={`w-full px-3 py-2 text-xs rounded-lg border ${
                    currentRole.isCentralAdmin
                      ? 'border-slate-300 bg-white focus:outline-teal-600 text-slate-900'
                      : 'border-slate-200 bg-slate-100 text-slate-700 cursor-default'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ผู้อนุมัติ (ส่วนกลาง)
                </label>
                <input
                  type="text"
                  readOnly={!currentRole.isCentralAdmin}
                  value={centralApproverName}
                  onChange={(e) => setCentralApproverName(e.target.value)}
                  className={`w-full px-3 py-2 text-xs rounded-lg border ${
                    currentRole.isCentralAdmin
                      ? 'border-slate-300 bg-white focus:outline-teal-600 text-slate-900'
                      : 'border-slate-200 bg-slate-100 text-slate-700 cursor-default'
                  }`}
                />
              </div>
            </div>

            {!currentRole.isCentralAdmin && (
              <p className="text-[11px] text-slate-500">
                ชื่อผู้จัดทำและผู้อนุมัติเป็นของทีมส่วนกลางและลงนามโดยส่วนกลางเท่านั้น ลายเซ็นจะเปิดใช้งานทันทีหลังส่วนกลางกด Approve
              </p>
            )}

            {currentRole.isCentralAdmin && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  หมายเหตุการอนุมัติ / ส่งกลับแก้ไข (ส่วนกลาง)
                </label>
                <textarea
                  rows={2}
                  value={centralReviewNote}
                  onChange={(e) => setCentralReviewNote(e.target.value)}
                  placeholder="ระบุความเห็นเพิ่มเติมถึง AM ภูมิภาค (ถ้ามี)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:outline-teal-600 resize-none"
                />
              </div>
            )}

            {/* Submit / Approve Action Controls */}
            <div className="pt-1 flex flex-col gap-2">
              {(!activeRecord || activeRecord.status !== 'approved') && (
                <button
                  type="button"
                  disabled={isSubmittingToCentral}
                  onClick={handleSubmitToCentral}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isSubmittingToCentral ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>
                    {isSubmittingToCentral
                      ? 'กำลังส่งข้อมูลและล็อกเลขที่เอกสาร...'
                      : activeRecord
                      ? `อัปเดตข้อมูล (${activeRecord.quotationNumber}) และส่งขออนุมัติใหม่`
                      : `ส่งข้อมูล (${isSequenceReady ? effectiveQuotationNumber : '...'}) ให้ส่วนกลางอนุมัติ`}
                  </span>
                </button>
              )}

              {currentRole.isCentralAdmin && activeRecord && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isApproving || activeRecord.status === 'approved'}
                    onClick={handleCentralApprove}
                    className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeRecord.status === 'approved'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-700 cursor-default'
                        : 'bg-teal-700 hover:bg-teal-800 text-white cursor-pointer disabled:opacity-60'
                    }`}
                  >
                    {isApproving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>
                      {activeRecord.status === 'approved'
                        ? 'อนุมัติเรียบร้อยแล้ว'
                        : isApproving
                        ? 'กำลังอนุมัติ...'
                        : 'อนุมัติใบเสนอราคา (Approve)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isReturningRevision}
                    onClick={handleCentralRequestRevision}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 disabled:opacity-60 text-rose-700 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {isReturningRevision ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Undo2 className="w-4 h-4" />
                    )}
                    <span>ส่งกลับให้ AM แก้ไข</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Real-Time PDF Preview Workbench (7 cols) */}
        <div className="xl:col-span-7 xl:sticky xl:top-20 space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            {/* Preview Toolbar */}
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-slate-800 whitespace-nowrap">
                  ตัวอย่าง PDF Overlay (A4)
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                {isApproved ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>อนุมัติแล้ว · พร้อมดาวน์โหลด</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 whitespace-nowrap">
                    <Lock className="w-3.5 h-3.5" />
                    <span>ร่างเอกสาร · รอส่วนกลาง Approve</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowOverlayPanel((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    showOverlayPanel || showFieldGuides
                      ? 'bg-teal-50 border-teal-600 text-teal-800'
                      : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}
                  title="ตั้งค่า PDF Overlay และพิกัด X/Y"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>พิกัด X/Y</span>
                </button>
                <button
                  type="button"
                  onClick={() => stepZoom('out')}
                  disabled={zoom <= 0.6}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 transition-colors cursor-pointer"
                  title="ซูมออก"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono font-semibold text-slate-700 w-12 text-center tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => stepZoom('in')}
                  disabled={zoom >= 1.3}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 transition-colors cursor-pointer"
                  title="ซูมเข้า"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(0.85)}
                  className="px-2 py-1 text-[11px] font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                >
                  พอดีหน้า
                </button>
                <button
                  type="button"
                  onClick={handlePreviewDocument}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                  title="ขยายเต็มจอ"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Collapsible PDF Overlay Config & X/Y Coordinate Calibration Panel */}
            {showOverlayPanel && (
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-600">
                    พื้นหลัง:{' '}
                    <strong className="text-slate-900">
                      {customTemplateName || 'PDF ต้นฉบับ Health Rider (ไม่แก้โครงสร้าง)'}
                    </strong>{' '}
                    · กระดาษ <strong className="font-mono text-slate-800">A4 ({A4_PAGE_SIZE.widthMm}×{A4_PAGE_SIZE.heightMm} มม.)</strong> · ฟอนต์ฝัง{' '}
                    <strong className="text-slate-800">Sarabun (ไทย/อังกฤษ/ตัวเลข)</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={templateFileInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={handleUploadCustomTemplate}
                    />
                    <button
                      type="button"
                      onClick={() => templateFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>เปลี่ยน PDF พื้นหลัง</span>
                    </button>
                    {customTemplateBytes && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomTemplateBytes(null);
                          setCustomTemplateName(null);
                          setMaskTemplateSampleText(true);
                          onNotify?.('คืนค่าพื้นหลังเป็น PDF ต้นฉบับเริ่มต้นแล้ว');
                        }}
                        className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 text-slate-600 text-[11px] font-medium cursor-pointer"
                      >
                        ใช้ไฟล์เดิม
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-slate-200/70">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showFieldGuides}
                      onChange={(e) => setShowFieldGuides(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    <span>แสดงกรอบพิกัด X/Y บนตัวอย่าง (ไม่แสดงในไฟล์ที่ดาวน์โหลด)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={maskTemplateSampleText}
                      onChange={(e) => setMaskTemplateSampleText(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    <span>ปิดทับข้อความตัวอย่างเดิม (ปิดเมื่อใช้ไฟล์แบบฟอร์มเปล่า)</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
                  <select
                    value={selectedOverlayField}
                    onChange={(e) => setSelectedOverlayField(e.target.value as OverlayFieldKey)}
                    className="px-2.5 py-1.5 text-[11px] bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-teal-600"
                  >
                    {QUOTATION_OVERLAY_FIELD_LIST.map((f) => {
                      const pos = getOverlayFieldA4Position(f.key, fieldOffsets);
                      return (
                        <option key={f.key} value={f.key}>
                          {f.label} (X:{pos.xPt} Y:{pos.yPt} pt)
                        </option>
                      );
                    })}
                  </select>

                  <span className="text-[11px] font-mono text-slate-600 bg-white border border-slate-200 rounded px-2 py-1 tabular-nums">
                    A4: X {selectedFieldPos.xPt} pt ({selectedFieldPos.xMm} มม.) · Y {selectedFieldPos.yPt} pt ({selectedFieldPos.yMm} มม.)
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleNudgeField(selectedOverlayField, -0.5, 0)}
                      className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-mono cursor-pointer"
                      title="เลื่อนซ้าย 0.5 pt"
                    >
                      X−
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudgeField(selectedOverlayField, 0.5, 0)}
                      className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-mono cursor-pointer"
                      title="เลื่อนขวา 0.5 pt"
                    >
                      X+
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudgeField(selectedOverlayField, 0, -0.5)}
                      className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-mono cursor-pointer"
                      title="เลื่อนลง 0.5 pt"
                    >
                      Y−
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudgeField(selectedOverlayField, 0, 0.5)}
                      className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-mono cursor-pointer"
                      title="เลื่อนขึ้น 0.5 pt"
                    >
                      Y+
                    </button>
                  </div>

                  {(selectedFieldOffset.dx !== 0 || selectedFieldOffset.dy !== 0) && (
                    <span className="text-[11px] font-mono text-teal-800 tabular-nums">
                      ปรับแล้ว ({selectedFieldOffset.dx > 0 ? `+${selectedFieldOffset.dx}` : selectedFieldOffset.dx},{' '}
                      {selectedFieldOffset.dy > 0 ? `+${selectedFieldOffset.dy}` : selectedFieldOffset.dy})
                    </span>
                  )}

                  {hasCustomOffsets && (
                    <button
                      type="button"
                      onClick={() => handleResetFieldOffsets(false)}
                      className="ml-auto px-2 py-1 rounded border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 text-[11px] font-medium text-slate-600 cursor-pointer"
                    >
                      รีเซ็ตพิกัดทั้งหมด
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Canvas Viewport */}
            <div
              ref={previewContainerRef}
              className="bg-slate-200/75 p-4 sm:p-6 overflow-auto max-h-[calc(100vh-14rem)] min-h-[540px] flex justify-center items-start relative"
            >
              {isRenderingPreview && !latestPdfBytes && (
                <div className="flex flex-col items-center gap-2 py-24 text-slate-600">
                  <Loader2 className="w-6 h-6 animate-spin text-teal-700" />
                  <span className="text-xs font-medium">กำลังโหลดไฟล์ PDF ต้นฉบับ...</span>
                </div>
              )}

              {previewError && (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 max-w-md text-center">
                  {previewError}
                </div>
              )}

              <div className="relative bg-white shadow-lg border border-slate-300/80">
                {isRenderingPreview && latestPdfBytes && (
                  <div className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-md bg-slate-900/80 text-white text-[11px] font-medium flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>กำลังอัปเดต...</span>
                  </div>
                )}
                <canvas
                  ref={previewCanvasRef}
                  className="block max-w-none"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Size Modal Preview */}
      {isModalPreviewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  ตัวอย่างใบเสนอราคา {effectiveQuotationNumber || 'Quotation'}
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {formData.hospitalName || 'โรงพยาบาล'} · {formatThaiCurrency(pricing.grandTotalNum)} บาท
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!isApproved || isDownloading}
                  onClick={handleDownloadPdf}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    isApproved
                      ? 'bg-teal-700 hover:bg-teal-800 text-white cursor-pointer disabled:opacity-60'
                      : 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
                  }`}
                >
                  {isApproved ? <Download className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{isApproved ? 'Download PDF' : 'รอส่วนกลาง Approve'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsModalPreviewOpen(false)}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                  aria-label="ปิดหน้าต่างตัวอย่าง"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-200/80 p-4 sm:p-6 flex justify-center items-start">
              <div className="bg-white shadow-xl border border-slate-300">
                <canvas ref={modalCanvasRef} className="block" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
