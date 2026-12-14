import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  getDocFromServer,
  serverTimestamp,
  collection,
  query,
  where,
  onSnapshot,
  writeBatch,
  getDocs,
  deleteDoc,
  deleteField,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  HospitalContract,
  AttachedFileItem,
  AuditLogEntry,
  MonthlyBillingRecord,
  BankGuaranteeInfo,
  StampPaymentEvidence,
} from './data/contractsData';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function isGmailAccount(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith('@gmail.com');
}

export type RegionScopeValue =
  | 'all'
  | 'ภาคกลาง'
  | 'ภาคเหนือ'
  | 'ภาคตะวันออกเฉียงเหนือ'
  | 'ภาคตะวันออก'
  | 'ภาคตะวันตก'
  | 'ภาคใต้';

export type ThaiRegionName =
  | 'ภาคกลาง'
  | 'ภาคเหนือ'
  | 'ภาคตะวันออกเฉียงเหนือ'
  | 'ภาคตะวันออก'
  | 'ภาคตะวันตก'
  | 'ภาคใต้';

export interface StoredUserAccessProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  regionScope: RegionScopeValue;
}

export async function signInWithGmailPopup(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  const user = credential.user;
  const email = user.email || '';

  if (!isGmailAccount(email)) {
    await signOut(auth);
    throw new Error(
      `อนุญาตเฉพาะบัญชี @gmail.com เท่านั้น (บัญชีที่เลือกคือ ${email || 'ไม่ระบุอีเมล'})`
    );
  }

  if (!user.emailVerified) {
    await signOut(auth);
    throw new Error('บัญชี Gmail นี้ยังไม่ได้ยืนยันอีเมล กรุณาใช้บัญชีที่ยืนยันแล้ว');
  }

  return user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function loadUserRegionProfile(
  uid: string
): Promise<StoredUserAccessProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid || uid),
      email: String(data.email || ''),
      displayName: String(data.displayName || 'ผู้ใช้งาน'),
      photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
      regionScope: (data.regionScope as RegionScopeValue) || 'all',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserRegionProfile(
  user: User,
  regionScope: RegionScopeValue
): Promise<void> {
  const path = `users/${user.uid}`;
  const safeDisplayName = (user.displayName || user.email?.split('@')[0] || 'ผู้ใช้งาน').slice(0, 120);
  const safeEmail = (user.email || '').slice(0, 160);
  const safePhoto = user.photoURL ? user.photoURL.slice(0, 500) : undefined;

  try {
    const docRef = doc(db, 'users', user.uid);
    const existing = await getDoc(docRef);

    if (existing.exists()) {
      const updatePayload: Record<string, unknown> = {
        displayName: safeDisplayName,
        regionScope,
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) {
        updatePayload.photoURL = safePhoto;
      }
      await updateDoc(docRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        uid: user.uid,
        email: safeEmail,
        displayName: safeDisplayName,
        regionScope,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) {
        createPayload.photoURL = safePhoto;
      }
      await setDoc(docRef, createPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type QuotationApprovalStatus =
  | 'pending_approval'
  | 'approved'
  | 'revision_requested';

export interface QuotationStoredFormData {
  hospitalName: string;
  hospitalAddress: string;
  hospitalTaxId: string;
  quotationNumber: string;
  issueDate: string;
  agencyName: string;
  serviceName: string;
  unitName: string;
  serviceVolumeText: string;
  servicePeriodText: string;
  deliveryMethodText: string;
  contractTypeText: string;
  quantity: string;
  unitPrice: string;
  manualSubtotalEnabled: boolean;
  manualSubtotal: string;
  budgetLimit: string;
  vatMode: 'exempt' | 'vat7' | 'custom';
  customVatAmount: string;
  amName: string;
  amPhone: string;
  amEmail: string;
}

export interface QuotationFirestoreRecord {
  id: string;
  quotationNumber: string;
  sequenceNumber: number;
  region: ThaiRegionName;
  createdByUid: string;
  createdByEmail: string;
  createdByName: string;
  status: QuotationApprovalStatus;
  formData: QuotationStoredFormData;
  centralPreparerName: string;
  centralApproverName: string;
  reviewNote?: string;
  approvedByEmail?: string;
  approvedByName?: string;
  approvedAtLabel?: string;
}

function sanitizeQuotationFormData(
  formData: QuotationStoredFormData
): QuotationStoredFormData {
  return {
    hospitalName: String(formData.hospitalName || '').trim().slice(0, 160),
    hospitalAddress: String(formData.hospitalAddress || '').trim().slice(0, 300),
    hospitalTaxId: String(formData.hospitalTaxId || '').trim().slice(0, 30),
    quotationNumber: String(formData.quotationNumber || '').trim().slice(0, 40),
    issueDate: String(formData.issueDate || '').trim().slice(0, 60),
    agencyName: String(formData.agencyName || '').trim().slice(0, 160),
    serviceName: String(formData.serviceName || '').trim().slice(0, 160),
    unitName: String(formData.unitName || '').trim().slice(0, 30),
    serviceVolumeText: String(formData.serviceVolumeText || '').trim().slice(0, 120),
    servicePeriodText: String(formData.servicePeriodText || '').trim().slice(0, 120),
    deliveryMethodText: String(formData.deliveryMethodText || '').trim().slice(0, 120),
    contractTypeText: String(formData.contractTypeText || '').trim().slice(0, 120),
    quantity: String(formData.quantity || '1').trim().slice(0, 30),
    unitPrice: String(formData.unitPrice || '0').trim().slice(0, 30),
    manualSubtotalEnabled: Boolean(formData.manualSubtotalEnabled),
    manualSubtotal: String(formData.manualSubtotal || '').trim().slice(0, 30),
    budgetLimit: String(formData.budgetLimit || '').trim().slice(0, 30),
    vatMode: 'exempt',
    customVatAmount: '0.00',
    amName: String(formData.amName || '').trim().slice(0, 120),
    amPhone: String(formData.amPhone || '').trim().slice(0, 40),
    amEmail: String(formData.amEmail || '').trim().slice(0, 160),
  };
}

export function subscribeQuotations(
  uid: string,
  canListAll: boolean,
  onData: (records: QuotationFirestoreRecord[]) => void,
  onError?: (errorMessage: string) => void
): () => void {
  const path = 'quotations';
  let activeUnsub: (() => void) | null = null;
  let isDisposed = false;

  const attachListener = (useListAll: boolean) => {
    if (isDisposed) return;
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }

    const q = useListAll
      ? query(collection(db, path))
      : query(collection(db, path), where('createdByUid', '==', uid));

    activeUnsub = onSnapshot(
      q,
      (snapshot) => {
        const items: QuotationFirestoreRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id || docSnap.id),
            quotationNumber: String(d.quotationNumber || ''),
            sequenceNumber: Number(d.sequenceNumber || 0),
            region: (d.region as ThaiRegionName) || 'ภาคกลาง',
            createdByUid: String(d.createdByUid || ''),
            createdByEmail: String(d.createdByEmail || ''),
            createdByName: String(d.createdByName || ''),
            status: (d.status as QuotationApprovalStatus) || 'pending_approval',
            formData: d.formData as QuotationStoredFormData,
            centralPreparerName: String(d.centralPreparerName || 'ชัยวัฒน์ โฉมศรี'),
            centralApproverName: String(d.centralApproverName || 'คุณภาณุพล นฤสิงห์สำราญ'),
            reviewNote: typeof d.reviewNote === 'string' ? d.reviewNote : undefined,
            approvedByEmail:
              typeof d.approvedByEmail === 'string' ? d.approvedByEmail : undefined,
            approvedByName:
              typeof d.approvedByName === 'string' ? d.approvedByName : undefined,
            approvedAtLabel:
              typeof d.approvedAtLabel === 'string' ? d.approvedAtLabel : undefined,
          };
        });
        items.sort((a, b) => b.sequenceNumber - a.sequenceNumber);
        onData(items);
      },
      (error) => {
        const errCode = (error as { code?: string })?.code || '';
        if (useListAll && errCode === 'permission-denied') {
          attachListener(false);
          return;
        }
        console.error('Quotation subscription error:', error);
        onError?.(error.message);
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Already surfaced via onError callback without crashing snapshot listener
        }
      }
    );
  };

  attachListener(canListAll);

  return () => {
    isDisposed = true;
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }
  };
}

export async function submitQuotationToCentral(params: {
  existingId?: string;
  quotationNumber: string;
  sequenceNumber: number;
  region: ThaiRegionName;
  formData: QuotationStoredFormData;
  centralPreparerName?: string;
  centralApproverName?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชี Gmail ก่อนส่งคำขออนุมัติ');
  }

  const recordId = params.existingId || `qt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `quotations/${recordId}`;
  const docRef = doc(db, 'quotations', recordId);
  const cleanForm = sanitizeQuotationFormData(params.formData);

  try {
    const existingSnap = params.existingId ? await getDoc(docRef) : null;
    if (existingSnap && existingSnap.exists()) {
      await updateDoc(docRef, {
        quotationNumber: params.quotationNumber.slice(0, 40),
        sequenceNumber: Math.max(1, Math.floor(params.sequenceNumber)),
        region: params.region,
        status: 'pending_approval',
        formData: cleanForm,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: recordId,
        quotationNumber: params.quotationNumber.slice(0, 40),
        sequenceNumber: Math.max(1, Math.floor(params.sequenceNumber)),
        region: params.region,
        createdByUid: user.uid,
        createdByEmail: user.email.slice(0, 160),
        createdByName: (user.displayName || user.email.split('@')[0] || 'AM ภูมิภาค').slice(0, 120),
        status: 'pending_approval',
        formData: cleanForm,
        centralPreparerName: (params.centralPreparerName || 'ชัยวัฒน์ โฉมศรี').slice(0, 120),
        centralApproverName: (params.centralApproverName || 'คุณภาณุพล นฤสิงห์สำราญ').slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return recordId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function approveQuotationByCentral(params: {
  id: string;
  centralPreparerName: string;
  centralApproverName: string;
  approvedAtLabel: string;
  reviewNote?: string;
  formData?: QuotationStoredFormData;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชี Gmail ส่วนกลาง');
  }
  const path = `quotations/${params.id}`;
  try {
    const payload: Record<string, unknown> = {
      status: 'approved',
      centralPreparerName: params.centralPreparerName.trim().slice(0, 120) || 'ชัยวัฒน์ โฉมศรี',
      centralApproverName: params.centralApproverName.trim().slice(0, 120) || 'คุณภาณุพล นฤสิงห์สำราญ',
      approvedByEmail: user.email.slice(0, 160),
      approvedByName: (user.displayName || user.email.split('@')[0] || 'Admin ส่วนกลาง').slice(0, 120),
      approvedAtLabel: params.approvedAtLabel.slice(0, 80),
      reviewNote: (params.reviewNote || '').trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    };
    if (params.formData) {
      payload.formData = sanitizeQuotationFormData(params.formData);
    }
    await updateDoc(doc(db, 'quotations', params.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestQuotationRevisionByCentral(params: {
  id: string;
  reviewNote: string;
}): Promise<void> {
  const path = `quotations/${params.id}`;
  try {
    await updateDoc(doc(db, 'quotations', params.id), {
      status: 'revision_requested',
      reviewNote: params.reviewNote.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const VALID_THAI_REGIONS: ReadonlyArray<ThaiRegionName> = [
  'ภาคกลาง',
  'ภาคเหนือ',
  'ภาคตะวันออกเฉียงเหนือ',
  'ภาคตะวันออก',
  'ภาคตะวันตก',
  'ภาคใต้',
];

const VALID_STATUS_RISKS: ReadonlyArray<HospitalContract['statusRisk']> = [
  'critical',
  'warning',
  'normal',
  'over_budget',
];

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export function sanitizeHospitalDocId(rawId: string, fallbackIndex = 0): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned.length > 0) return cleaned;
  return `hosp-${Date.now()}-${fallbackIndex}`;
}

function safeNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function safeStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.slice(0, maxLen);
}

function buildHospitalFirestorePayload(
  hospital: HospitalContract,
  ownerUid: string,
  ownerEmail: string,
  createdAtValue: unknown,
  fallbackIndex = 0
): { docId: string; payload: Record<string, unknown> } {
  const docId = sanitizeHospitalDocId(hospital.id, fallbackIndex);
  const region: ThaiRegionName = VALID_THAI_REGIONS.includes(hospital.region)
    ? hospital.region
    : 'ภาคกลาง';
  const statusRisk: HospitalContract['statusRisk'] = VALID_STATUS_RISKS.includes(hospital.statusRisk)
    ? hospital.statusRisk
    : 'normal';

  const cleanAttachedFiles: AttachedFileItem[] = (Array.isArray(hospital.attachedFiles)
    ? hospital.attachedFiles
    : []
  )
    .slice(0, 50)
    .map((f, idx) =>
      stripUndefinedDeep({
        id: safeStr(f?.id, 128, `file-${idx}`),
        name: safeStr(f?.name, 200, 'document'),
        category: f?.category || 'เอกสารแนบท้ายอื่น ๆ',
        fileSize: safeStr(f?.fileSize, 40, '-'),
        uploadDate: safeStr(f?.uploadDate, 60, '-'),
        uploadedBy: safeStr(f?.uploadedBy, 120, 'Admin'),
        ...(typeof f?.fileUrl === 'string' && f.fileUrl.length <= 200000
          ? { fileUrl: f.fileUrl }
          : {}),
      })
    );

  const cleanAuditLogs: AuditLogEntry[] = (Array.isArray(hospital.auditLogs)
    ? hospital.auditLogs
    : []
  )
    .slice(0, 100)
    .map((log, idx) =>
      stripUndefinedDeep({
        id: safeStr(log?.id, 128, `audit-${idx}`),
        timestamp: safeStr(log?.timestamp, 80, '-'),
        editorName: safeStr(log?.editorName, 160, 'Admin'),
        editorRole: safeStr(log?.editorRole, 120, 'Admin'),
        action: log?.action || 'แก้ไขข้อมูลสัญญา',
        changesSummary: safeStr(log?.changesSummary, 500, '-'),
        ...(log?.details ? { details: stripUndefinedDeep(log.details) } : {}),
      })
    );

  const docsQt = hospital.documents?.qt;
  const docsPo = hospital.documents?.po;
  const docsTor = hospital.documents?.tor;
  const docsContract = hospital.documents?.contractAgreement;
  const docsMemo = hospital.documents?.memo;

  const cleanDocuments: Record<string, unknown> = {
    qt: {
      docNumber: safeStr(docsQt?.docNumber, 80, '-'),
      date: safeStr(docsQt?.date, 40, '-'),
      amount: safeNum(docsQt?.amount),
      title: safeStr(docsQt?.title, 200, '-'),
      status: docsQt?.status || 'อนุมัติแล้ว',
      approvedBy: safeStr(docsQt?.approvedBy, 120, '-'),
      itemsCount: safeNum(docsQt?.itemsCount),
      unitPricePerTrip: safeNum(docsQt?.unitPricePerTrip),
    },
    po: {
      docNumber: safeStr(docsPo?.docNumber, 80, '-'),
      date: safeStr(docsPo?.date, 40, '-'),
      amount: safeNum(docsPo?.amount),
      title: safeStr(docsPo?.title, 200, '-'),
      status: docsPo?.status || 'ออกใบสั่งซื้อแล้ว',
      disbursementPeriod: safeStr(docsPo?.disbursementPeriod, 80, '-'),
      paymentTerms: safeStr(docsPo?.paymentTerms, 120, '-'),
    },
    tor: {
      docNumber: safeStr(docsTor?.docNumber, 80, '-'),
      version: safeStr(docsTor?.version, 40, '-'),
      effectiveDate: safeStr(docsTor?.effectiveDate, 40, '-'),
      scopeSummary: safeStr(docsTor?.scopeSummary, 400, '-'),
      serviceRadiusKm: safeNum(docsTor?.serviceRadiusKm),
      slaHours: safeNum(docsTor?.slaHours),
      penaltyPerLateHour: safeNum(docsTor?.penaltyPerLateHour),
    },
    contractAgreement: {
      contractNumber: safeStr(docsContract?.contractNumber, 80, '-'),
      signedDate: safeStr(docsContract?.signedDate, 40, '-'),
      effectiveStartDate: safeStr(docsContract?.effectiveStartDate, 40, '-'),
      effectiveEndDate: safeStr(docsContract?.effectiveEndDate, 40, '-'),
      stampDutyNumber: safeStr(docsContract?.stampDutyNumber, 80, '-'),
    },
  };

  if (docsMemo) {
    cleanDocuments.memo = stripUndefinedDeep({
      docNumber: safeStr(docsMemo.docNumber, 80, '-'),
      date: safeStr(docsMemo.date, 40, '-'),
      subject: safeStr(docsMemo.subject, 200, '-'),
      department: safeStr(docsMemo.department, 120, '-'),
      amount: safeNum(docsMemo.amount),
      status: docsMemo.status || 'อนุมัติแล้ว',
      ...(docsMemo.approvedBy !== undefined
        ? { approvedBy: safeStr(docsMemo.approvedBy, 120) }
        : {}),
    });
  }

  const payload: Record<string, unknown> = {
    id: docId,
    ownerUid,
    ownerEmail,
    hcode: safeStr(hospital.hcode, 40),
    cusCode: safeStr(hospital.cusCode, 60),
    contractNumber: safeStr(hospital.contractNumber, 80),
    name: safeStr(hospital.name, 200) || 'ไม่ระบุชื่อโรงพยาบาล',
    hospitalType: safeStr(hospital.hospitalType, 60, 'รพ.ทั่วไป (S/M1)'),
    contractCategory: safeStr(hospital.contractCategory, 120, 'สัญญาจ้าง'),
    contractStartDate: safeStr(hospital.contractStartDate, 40),
    contractExpiryDate: safeStr(hospital.contractExpiryDate, 40),
    contractDuration: safeStr(hospital.contractDuration, 60),
    daysUntilExpiry: safeNum(hospital.daysUntilExpiry),
    contractStatus: safeStr(hospital.contractStatus, 60, 'มีผลบังคับใช้ (Active)'),
    province: safeStr(hospital.province, 80),
    region,
    address: {
      fullAddress: safeStr(hospital.address?.fullAddress, 400),
      subdistrict: safeStr(hospital.address?.subdistrict, 100),
      district: safeStr(hospital.address?.district, 100),
      province: safeStr(hospital.address?.province || hospital.province, 80),
      postalCode: safeStr(hospital.address?.postalCode, 20),
    },
    hospitalPhone: safeStr(hospital.hospitalPhone, 60),
    hospitalDirector: safeStr(hospital.hospitalDirector, 120),
    hospitalCoordinator: safeStr(hospital.hospitalCoordinator, 120),
    totalBudget: safeNum(hospital.totalBudget),
    spentBudget: safeNum(hospital.spentBudget),
    remainingBudget: safeNum(hospital.remainingBudget),
    spentPercent: safeNum(hospital.spentPercent),
    poAmount: safeNum(hospital.poAmount),
    dailyBurnRate: safeNum(hospital.dailyBurnRate),
    estimatedRunoutDays: safeNum(hospital.estimatedRunoutDays),
    amName: safeStr(hospital.amName, 120),
    amPhone: safeStr(hospital.amPhone, 60),
    amEmail: safeStr(hospital.amEmail, 160),
    statusRisk,
    legalStatus: safeStr(hospital.legalStatus, 80, 'ปกติ (สมบูรณ์)'),
    stampDutyStatus: safeStr(hospital.stampDutyStatus, 80, 'รอชำระอากร'),
    monthlyTransactions: safeNum(hospital.monthlyTransactions),
    lastUpdated: safeStr(hospital.lastUpdated, 80, 'อัปเดตล่าสุด'),
    documents: cleanDocuments,
    createdAt: createdAtValue,
    updatedAt: serverTimestamp(),
  };

  if (cleanAttachedFiles.length > 0) {
    payload.attachedFiles = cleanAttachedFiles;
  }
  if (cleanAuditLogs.length > 0) {
    payload.auditLogs = cleanAuditLogs;
  }

  if (hospital.healthDistrict !== undefined) {
    payload.healthDistrict = safeStr(hospital.healthDistrict, 60);
  }
  if (
    hospital.contractBillingType === 'annual_budget' ||
    hospital.contractBillingType === 'monthly_billing'
  ) {
    payload.contractBillingType = hospital.contractBillingType;
  }
  if (hospital.fiscalYear === '2570') {
    payload.fiscalYear = '2570';
  }
  if (
    hospital.procurementDocKind === 'contract' ||
    hospital.procurementDocKind === 'po' ||
    hospital.procurementDocKind === 'memo'
  ) {
    payload.procurementDocKind = hospital.procurementDocKind;
  }
  if (typeof hospital.hasPendingChanges === 'boolean') {
    payload.hasPendingChanges = hospital.hasPendingChanges;
  }
  if (hospital.pendingChangeId !== undefined) {
    payload.pendingChangeId = safeStr(hospital.pendingChangeId, 128);
  }
  if (
    hospital.serviceUsageStatus === 'active' ||
    hospital.serviceUsageStatus === 'cancelled'
  ) {
    payload.serviceUsageStatus = hospital.serviceUsageStatus;
  }
  if (hospital.cancelledDate !== undefined) {
    payload.cancelledDate = safeStr(hospital.cancelledDate, 40);
  }
  if (hospital.cancelledReason !== undefined) {
    payload.cancelledReason = safeStr(hospital.cancelledReason, 300);
  }
  if (hospital.alertType !== undefined) {
    payload.alertType = safeStr(hospital.alertType, 80);
  }
  if (hospital.alertDescription !== undefined) {
    payload.alertDescription = safeStr(hospital.alertDescription, 400);
  }
  if (hospital.systemRecommendation !== undefined) {
    payload.systemRecommendation = safeStr(hospital.systemRecommendation, 400);
  }
  if (typeof hospital.hasBankGuarantee === 'boolean') {
    payload.hasBankGuarantee = hospital.hasBankGuarantee;
  }
  if (hospital.bankGuarantee) {
    const bg: BankGuaranteeInfo = hospital.bankGuarantee;
    payload.bankGuarantee = stripUndefinedDeep({
      bgNumber: safeStr(bg.bgNumber, 80),
      bankName: safeStr(bg.bankName, 120),
      guaranteeAmount: safeNum(bg.guaranteeAmount),
      guaranteePercent: safeNum(bg.guaranteePercent),
      ...(bg.invitationDocNumber !== undefined
        ? { invitationDocNumber: safeStr(bg.invitationDocNumber, 120) }
        : {}),
      issueDate: safeStr(bg.issueDate, 40),
      expiryDate: safeStr(bg.expiryDate, 40),
      status: bg.status,
      ...(bg.fileName !== undefined ? { fileName: safeStr(bg.fileName, 200) } : {}),
      ...(bg.fileSize !== undefined ? { fileSize: safeStr(bg.fileSize, 40) } : {}),
      ...(bg.fileUrl !== undefined && bg.fileUrl.length <= 200000
        ? { fileUrl: bg.fileUrl }
        : {}),
      ...(bg.uploadedAt !== undefined ? { uploadedAt: safeStr(bg.uploadedAt, 80) } : {}),
      ...(bg.uploadedBy !== undefined ? { uploadedBy: safeStr(bg.uploadedBy, 120) } : {}),
      ...(bg.notes !== undefined ? { notes: safeStr(bg.notes, 300) } : {}),
    });
  }
  if (hospital.stampPaymentEvidence) {
    const ev: StampPaymentEvidence = hospital.stampPaymentEvidence;
    payload.stampPaymentEvidence = stripUndefinedDeep({
      paymentMethod: ev.paymentMethod,
      receiptOrSerialNumber: safeStr(ev.receiptOrSerialNumber, 120),
      paidAmount: safeNum(ev.paidAmount),
      paidAt: safeStr(ev.paidAt, 80),
      paidBy: safeStr(ev.paidBy, 120),
      os9FileName: safeStr(ev.os9FileName, 200),
      ...(ev.os9FileDataUrl !== undefined && ev.os9FileDataUrl.length <= 200000
        ? { os9FileDataUrl: ev.os9FileDataUrl }
        : {}),
      receiptFileName: safeStr(ev.receiptFileName, 200),
      ...(ev.receiptFileDataUrl !== undefined && ev.receiptFileDataUrl.length <= 200000
        ? { receiptFileDataUrl: ev.receiptFileDataUrl }
        : {}),
      ...(ev.notes !== undefined ? { notes: safeStr(ev.notes, 300) } : {}),
    });
  }
  if (Array.isArray(hospital.monthlyBillings)) {
    const cleanBillings: MonthlyBillingRecord[] = hospital.monthlyBillings
      .slice(0, 200)
      .map((b, idx) =>
        stripUndefinedDeep({
          id: safeStr(b?.id, 128, `bill-${idx}`),
          month: safeStr(b?.month, 40),
          invoiceNumber: safeStr(b?.invoiceNumber, 80),
          billingDate: safeStr(b?.billingDate, 40),
          amount: safeNum(b?.amount),
          tripsCount: safeNum(b?.tripsCount),
          status: b?.status || 'หักจากวงเงินแล้ว',
          source: b?.source || 'manual',
          ...(b?.deductedAt !== undefined ? { deductedAt: safeStr(b.deductedAt, 80) } : {}),
          ...(b?.deductedBy !== undefined ? { deductedBy: safeStr(b.deductedBy, 120) } : {}),
          ...(b?.sheetRowIndex !== undefined ? { sheetRowIndex: safeNum(b.sheetRowIndex) } : {}),
          ...(b?.notes !== undefined ? { notes: safeStr(b.notes, 300) } : {}),
        })
      );
    if (cleanBillings.length > 0) {
      payload.monthlyBillings = cleanBillings;
    }
  }

  return { docId, payload };
}

function docDataToHospitalContract(docId: string, d: Record<string, unknown>): HospitalContract {
  const {
    ownerUid: _ownerUid,
    ownerEmail: _ownerEmail,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...rest
  } = d;
  return {
    ...(rest as unknown as HospitalContract),
    attachedFiles: Array.isArray(rest.attachedFiles)
      ? (rest.attachedFiles as AttachedFileItem[])
      : [],
    monthlyBillings: Array.isArray(rest.monthlyBillings)
      ? (rest.monthlyBillings as MonthlyBillingRecord[])
      : [],
    auditLogs: Array.isArray(rest.auditLogs) ? (rest.auditLogs as AuditLogEntry[]) : [],
    id: String(rest.id || docId),
  };
}

export function subscribeHospitals(
  uid: string,
  canListAll: boolean,
  onData: (records: HospitalContract[]) => void,
  onError?: (errorMessage: string) => void
): () => void {
  const path = 'hospitals';
  let activeUnsub: (() => void) | null = null;
  let isDisposed = false;

  const attachListener = (useListAll: boolean) => {
    if (isDisposed) return;
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }

    const q = useListAll
      ? query(collection(db, path))
      : query(collection(db, path), where('ownerUid', '==', uid));

    activeUnsub = onSnapshot(
      q,
      (snapshot) => {
        const mapped = snapshot.docs.map((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          const updatedAtObj = d.updatedAt as { toMillis?: () => number } | undefined;
          const sortTs =
            updatedAtObj && typeof updatedAtObj.toMillis === 'function'
              ? updatedAtObj.toMillis()
              : 0;
          return {
            sortTs,
            hospital: docDataToHospitalContract(docSnap.id, d),
          };
        });
        mapped.sort((a, b) => b.sortTs - a.sortTs || a.hospital.name.localeCompare(b.hospital.name, 'th'));
        onData(mapped.map((m) => m.hospital));
      },
      (error) => {
        const errCode = (error as { code?: string })?.code || '';
        if (useListAll && errCode === 'permission-denied') {
          attachListener(false);
          return;
        }
        console.error('Hospitals subscription error:', error);
        onError?.(error.message);
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Already surfaced via onError callback
        }
      }
    );
  };

  attachListener(canListAll);

  return () => {
    isDisposed = true;
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }
  };
}

const CENTRAL_ADMIN_EMAILS = new Set([
  'ronnakorn2558@gmail.com',
  'ronnakornbuntam@gmail.com',
]);

export function isCentralAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return CENTRAL_ADMIN_EMAILS.has(email.trim().toLowerCase());
}

async function fetchExistingHospitalMetaMap(
  uid: string
): Promise<Map<string, { ownerUid: string; ownerEmail: string; createdAt: unknown }>> {
  const metaMap = new Map<string, { ownerUid: string; ownerEmail: string; createdAt: unknown }>();
  const colRef = collection(db, 'hospitals');
  let snap;
  try {
    snap = await getDocs(query(colRef));
  } catch (listErr) {
    console.warn('Admin list query failed, falling back to ownerUid filter:', listErr);
    if (isCentralAdminEmail(auth.currentUser?.email)) {
      handleFirestoreError(listErr, OperationType.LIST, 'hospitals');
    }
    snap = await getDocs(query(colRef, where('ownerUid', '==', uid)));
  }
  snap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    metaMap.set(docSnap.id, {
      ownerUid: String(d.ownerUid || uid),
      ownerEmail: String(d.ownerEmail || auth.currentUser?.email || ''),
      createdAt: d.createdAt,
    });
  });
  return metaMap;
}

function toHospitalUpdatePayload(payload: Record<string, unknown>): Record<string, unknown> {
  const { id: _id, ownerUid: _ownerUid, ownerEmail: _ownerEmail, createdAt: _createdAt, ...updatable } =
    payload;
  if (!('attachedFiles' in updatable)) {
    updatable.attachedFiles = deleteField();
  }
  if (!('monthlyBillings' in updatable)) {
    updatable.monthlyBillings = deleteField();
  }
  if (!('auditLogs' in updatable)) {
    updatable.auditLogs = deleteField();
  }
  return updatable;
}

export async function saveSingleHospitalToFirestore(
  hospital: HospitalContract
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชี Gmail ก่อนบันทึกข้อมูลโรงพยาบาล');
  }

  const docId = sanitizeHospitalDocId(hospital.id);
  const path = `hospitals/${docId}`;
  const docRef = doc(db, 'hospitals', docId);

  try {
    const existingSnap = await getDoc(docRef);
    const existingData = existingSnap.exists() ? existingSnap.data() : null;
    const ownerUid = existingData ? String(existingData.ownerUid || user.uid) : user.uid;
    const ownerEmail = existingData
      ? String(existingData.ownerEmail || user.email)
      : user.email.slice(0, 160);
    const createdAtValue = existingData?.createdAt ?? serverTimestamp();

    const { payload } = buildHospitalFirestorePayload(
      { ...hospital, id: docId },
      ownerUid,
      ownerEmail,
      createdAtValue
    );

    if (existingSnap.exists()) {
      await updateDoc(docRef, toHospitalUpdatePayload(payload));
    } else {
      await setDoc(docRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function formatFirestoreErrorThai(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  if (raw.startsWith('ไม่มีสิทธิ์บันทึกข้อมูลลงฐานข้อมูล') || raw.startsWith('ยังไม่ได้ยืนยันตัวตน Firebase Auth')) {
    return raw;
  }
  let innerMsg = raw;
  let opInfo = '';
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string;
      authInfo?: { emailVerified?: boolean | null };
    };
    if (parsed && typeof parsed.error === 'string') {
      innerMsg = parsed.error;
      const parts = [
        parsed.operationType ? `op=${parsed.operationType}` : '',
        parsed.path ? `path=${parsed.path}` : '',
        parsed.authInfo?.emailVerified !== undefined
          ? `verified=${String(parsed.authInfo.emailVerified)}`
          : '',
      ].filter(Boolean);
      if (parts.length > 0) {
        opInfo = ` [${parts.join(', ')}]`;
      }
    }
  } catch {
    // raw is already plain text
  }

  const lower = innerMsg.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return `ไม่มีสิทธิ์บันทึกข้อมูลลงฐานข้อมูล (permission-denied) — กรุณาตรวจสอบว่าเข้าสู่ระบบด้วยบัญชี Gmail ส่วนกลางที่ยืนยันอีเมลแล้ว (${auth.currentUser?.email || 'ยังไม่เข้าสู่ระบบ'})${opInfo}`;
  }
  if (lower.includes('unauthenticated') || lower.includes('เข้าสู่ระบบด้วยบัญชี gmail')) {
    return 'ยังไม่ได้ยืนยันตัวตน Firebase Auth กรุณาออกจากระบบแล้วเข้าสู่ระบบด้วย Gmail ใหม่อีกครั้ง (unauthenticated)';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network') || lower.includes('failed to fetch')) {
    return 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ฐานข้อมูลได้ในขณะนี้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง (unavailable)';
  }
  if (lower.includes('resource-exhausted') || lower.includes('maximum') || lower.includes('too large')) {
    return `ขนาดข้อมูลหรือจำนวนรายการเกินขีดจำกัดต่อรอบ (${innerMsg})`;
  }
  if (lower.includes('invalid-argument') || lower.includes('unsupported field value')) {
    return `รูปแบบข้อมูลบางคอลัมน์ไม่ถูกต้องสำหรับการบันทึก (${innerMsg})`;
  }
  return `บันทึกข้อมูลเข้าสู่ฐานข้อมูลไม่สำเร็จ (${innerMsg || 'unknown error'})`;
}

function diagnoseHospitalCreateChecks(
  payload: Record<string, unknown>,
  hospitalId: string,
  authUid: string,
  authEmail: string
): string[] {
  const failures: string[] = [];
  const checkStr = (key: string, max: number, min = 0) => {
    const v = payload[key];
    if (typeof v !== 'string') failures.push(`${key}:not-string(${typeof v})`);
    else if (v.length < min || v.length > max) failures.push(`${key}:len=${v.length}(expected ${min}..${max})`);
  };
  const checkOptStr = (key: string, max: number) => {
    if (!(key in payload)) return;
    const v = payload[key];
    if (typeof v !== 'string') failures.push(`${key}:not-string(${typeof v})`);
    else if (v.length > max) failures.push(`${key}:len=${v.length}(expected <=${max})`);
  };
  const checkNum = (key: string) => {
    const v = payload[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) failures.push(`${key}:not-num(${String(v)})`);
  };

  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(hospitalId)) failures.push(`hospitalId:invalid(${hospitalId})`);
  if (payload.id !== hospitalId) failures.push(`id!=hospitalId(${String(payload.id)})`);
  if (payload.ownerUid !== authUid) failures.push(`ownerUid!=authUid(${String(payload.ownerUid)} vs ${authUid})`);
  if (String(payload.ownerEmail || '').toLowerCase() !== authEmail.toLowerCase()) {
    failures.push(`ownerEmail!=authEmail(${String(payload.ownerEmail)} vs ${authEmail})`);
  }
  checkStr('ownerEmail', 160, 11);
  checkStr('hcode', 40);
  checkStr('cusCode', 60);
  checkStr('contractNumber', 80);
  checkStr('name', 200, 1);
  checkStr('hospitalType', 60);
  checkOptStr('healthDistrict', 60);
  checkStr('contractCategory', 120);
  checkStr('contractStartDate', 40);
  checkStr('contractExpiryDate', 40);
  checkStr('contractDuration', 60);
  checkNum('daysUntilExpiry');
  checkStr('contractStatus', 60);
  checkStr('province', 80);
  if (!VALID_THAI_REGIONS.includes(payload.region as ThaiRegionName)) {
    failures.push(`region:invalid(${String(payload.region)})`);
  }
  const addr = payload.address as Record<string, unknown> | undefined;
  if (!addr || typeof addr !== 'object') {
    failures.push('address:not-map');
  } else {
    if (typeof addr.fullAddress !== 'string' || addr.fullAddress.length > 400) failures.push(`address.fullAddress:len=${String(addr.fullAddress).length}`);
    if (typeof addr.subdistrict !== 'string' || addr.subdistrict.length > 100) failures.push(`address.subdistrict:len=${String(addr.subdistrict).length}`);
    if (typeof addr.district !== 'string' || addr.district.length > 100) failures.push(`address.district:len=${String(addr.district).length}`);
    if (typeof addr.province !== 'string' || addr.province.length > 80) failures.push(`address.province:len=${String(addr.province).length}`);
    if (typeof addr.postalCode !== 'string' || addr.postalCode.length > 20) failures.push(`address.postalCode:len=${String(addr.postalCode).length}`);
  }
  checkStr('hospitalPhone', 60);
  checkStr('hospitalDirector', 120);
  checkStr('hospitalCoordinator', 120);
  checkNum('totalBudget');
  checkNum('spentBudget');
  checkNum('remainingBudget');
  checkNum('spentPercent');
  checkNum('poAmount');
  checkNum('dailyBurnRate');
  checkNum('estimatedRunoutDays');
  checkStr('amName', 120);
  checkStr('amPhone', 60);
  checkStr('amEmail', 160);
  if (!VALID_STATUS_RISKS.includes(payload.statusRisk as HospitalContract['statusRisk'])) {
    failures.push(`statusRisk:invalid(${String(payload.statusRisk)})`);
  }
  checkStr('legalStatus', 80);
  checkStr('stampDutyStatus', 80);
  checkNum('monthlyTransactions');
  checkStr('lastUpdated', 80);
  if ('contractBillingType' in payload && payload.contractBillingType !== 'annual_budget' && payload.contractBillingType !== 'monthly_billing') {
    failures.push(`contractBillingType:invalid(${String(payload.contractBillingType)})`);
  }
  if ('fiscalYear' in payload && payload.fiscalYear !== '2570') {
    failures.push(`fiscalYear:invalid(${String(payload.fiscalYear)})`);
  }
  if ('procurementDocKind' in payload && !['contract', 'po', 'memo'].includes(String(payload.procurementDocKind))) {
    failures.push(`procurementDocKind:invalid(${String(payload.procurementDocKind)})`);
  }
  if ('serviceUsageStatus' in payload && payload.serviceUsageStatus !== 'active' && payload.serviceUsageStatus !== 'cancelled') {
    failures.push(`serviceUsageStatus:invalid(${String(payload.serviceUsageStatus)})`);
  }
  if (!/^[^@]+@gmail\.com$/i.test(String(payload.ownerEmail || ''))) {
    failures.push(`ownerEmail:regex-mismatch(${String(payload.ownerEmail)})`);
  }
  const docs = payload.documents as Record<string, unknown> | undefined;
  if (!docs || typeof docs !== 'object') {
    failures.push('documents:not-map');
  } else {
    const docExpected: Record<string, string[]> = {
      qt: ['docNumber', 'date', 'amount', 'title', 'status', 'approvedBy', 'itemsCount', 'unitPricePerTrip'],
      po: ['docNumber', 'date', 'amount', 'title', 'status', 'disbursementPeriod', 'paymentTerms'],
      tor: ['docNumber', 'version', 'effectiveDate', 'scopeSummary', 'serviceRadiusKm', 'slaHours', 'penaltyPerLateHour'],
      contractAgreement: ['contractNumber', 'signedDate', 'effectiveStartDate', 'effectiveEndDate', 'stampDutyNumber'],
    };
    Object.entries(docExpected).forEach(([k, allowed]) => {
      const sub = docs[k] as Record<string, unknown> | undefined;
      if (!sub || typeof sub !== 'object') {
        failures.push(`documents.${k}:missing`);
      } else {
        const extra = Object.keys(sub).filter((sk) => !allowed.includes(sk));
        if (extra.length > 0) failures.push(`documents.${k}:extra(${extra.join(',')})`);
      }
    });
  }
  if ('attachedFiles' in payload) {
    if (!Array.isArray(payload.attachedFiles) || payload.attachedFiles.length < 1 || payload.attachedFiles.length > 50 || typeof payload.attachedFiles[0] !== 'object') {
      failures.push(`attachedFiles:invalid(len=${Array.isArray(payload.attachedFiles) ? payload.attachedFiles.length : 'not-array'})`);
    }
  }
  if ('monthlyBillings' in payload) {
    if (!Array.isArray(payload.monthlyBillings) || payload.monthlyBillings.length < 1 || payload.monthlyBillings.length > 200 || typeof payload.monthlyBillings[0] !== 'object') {
      failures.push(`monthlyBillings:invalid(len=${Array.isArray(payload.monthlyBillings) ? payload.monthlyBillings.length : 'not-array'})`);
    }
  }
  if ('auditLogs' in payload) {
    if (!Array.isArray(payload.auditLogs) || payload.auditLogs.length < 1 || payload.auditLogs.length > 100 || typeof payload.auditLogs[0] !== 'object') {
      failures.push(`auditLogs:invalid(len=${Array.isArray(payload.auditLogs) ? payload.auditLogs.length : 'not-array'})`);
    }
  }
  return failures;
}

export async function saveHospitalsBatchToFirestore(
  hospitalsList: HospitalContract[]
): Promise<number> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชี Gmail ก่อนบันทึกข้อมูลโรงพยาบาล');
  }
  if (hospitalsList.length === 0) return 0;

  const path = 'hospitals';
  try {
    // Refresh ID token so latest auth claims/email_verified state are sent cleanly
    await user.getIdToken();

    // Deduplicate by sanitized docId (last write wins) to prevent duplicate writes in the same batch
    const dedupedMap = new Map<string, { hospital: HospitalContract; idx: number }>();
    hospitalsList.forEach((hosp, idx) => {
      const docId = sanitizeHospitalDocId(hosp.id, idx);
      dedupedMap.set(docId, { hospital: { ...hosp, id: docId }, idx });
    });
    const dedupedEntries = Array.from(dedupedMap.entries());

    const existingMetaMap = await fetchExistingHospitalMetaMap(user.uid);
    const BATCH_LIMIT = 100;
    let savedCount = 0;

    for (let i = 0; i < dedupedEntries.length; i += BATCH_LIMIT) {
      const chunk = dedupedEntries.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);

      chunk.forEach(([docId, entry]) => {
        const existingMeta = existingMetaMap.get(docId);
        const ownerUid = existingMeta ? existingMeta.ownerUid : user.uid;
        const ownerEmail = existingMeta
          ? existingMeta.ownerEmail
          : user.email!.slice(0, 160);
        const createdAtValue = existingMeta?.createdAt ?? serverTimestamp();

        const { payload } = buildHospitalFirestorePayload(
          entry.hospital,
          ownerUid,
          ownerEmail,
          createdAtValue,
          entry.idx
        );

        const docRef = doc(db, 'hospitals', docId);
        if (existingMeta) {
          batch.update(docRef, toHospitalUpdatePayload(payload));
        } else {
          batch.set(docRef, payload);
        }
        savedCount++;
      });

      try {
        await batch.commit();
      } catch (batchErr) {
        const code = (batchErr as { code?: string })?.code || '';
        const msg = batchErr instanceof Error ? batchErr.message.toLowerCase() : '';
        if (code !== 'permission-denied' && !msg.includes('permission') && !msg.includes('insufficient')) {
          throw batchErr;
        }

        // Refresh auth token once and verify each document against the server so stale meta/token heals or exact failing doc/op surfaces
        await user.getIdToken(true);
        for (const [docId, entry] of chunk) {
          const docRef = doc(db, 'hospitals', docId);
          let serverSnap = null;
          try {
            serverSnap = await getDocFromServer(docRef);
          } catch {
            try {
              serverSnap = await getDoc(docRef);
            } catch {
              serverSnap = null;
            }
          }
          const existsOnServer = Boolean(serverSnap && serverSnap.exists());
          const existingData = serverSnap && serverSnap.exists() ? serverSnap.data() : null;
          const ownerUid = existingData ? String(existingData.ownerUid || user.uid) : user.uid;
          const ownerEmail = existingData
            ? String(existingData.ownerEmail || user.email)
            : user.email!.slice(0, 160);
          const createdAtValue = existingData?.createdAt ?? serverTimestamp();

          const { payload } = buildHospitalFirestorePayload(
            entry.hospital,
            ownerUid,
            ownerEmail,
            createdAtValue,
            entry.idx
          );

          try {
            if (existsOnServer) {
              await updateDoc(docRef, toHospitalUpdatePayload(payload));
            } else {
              await setDoc(docRef, payload);
            }
          } catch (singleErr) {
            const ruleFailures = diagnoseHospitalCreateChecks(payload, docId, user.uid, user.email || '');
            console.error(
              'Failing hospital write docId:',
              docId,
              'existsOnServer:',
              existsOnServer,
              'ruleFailures:',
              ruleFailures,
              'payloadSample:',
              JSON.stringify({
                id: payload.id,
                ownerUid: payload.ownerUid,
                ownerEmail: payload.ownerEmail,
                name: payload.name,
                region: payload.region,
                statusRisk: payload.statusRisk,
                fiscalYear: payload.fiscalYear,
                contractBillingType: payload.contractBillingType,
                procurementDocKind: payload.procurementDocKind,
                serviceUsageStatus: payload.serviceUsageStatus,
                address: payload.address,
                docKeys: payload.documents && typeof payload.documents === 'object' ? Object.keys(payload.documents as object) : null,
                auditLogsLen: Array.isArray(payload.auditLogs) ? payload.auditLogs.length : -1,
                attachedFilesLen: Array.isArray(payload.attachedFiles) ? payload.attachedFiles.length : -1,
                monthlyBillingsLen: Array.isArray(payload.monthlyBillings) ? payload.monthlyBillings.length : -1,
              })
            );
            const enrichedErr =
              ruleFailures.length > 0 && singleErr instanceof Error
                ? new Error(`${singleErr.message} | ruleChecks=${ruleFailures.join(';')}`)
                : singleErr;
            handleFirestoreError(
              enrichedErr,
              existsOnServer ? OperationType.UPDATE : OperationType.CREATE,
              `hospitals/${docId}`
            );
          }
        }
      }
    }

    return savedCount;
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : '';
    if (rawMsg.startsWith('{') && rawMsg.includes('"operationType"')) {
      throw error;
    }
    console.error('saveHospitalsBatchToFirestore unexpected error:', error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteHospitalFromFirestore(hospitalId: string): Promise<void> {
  const docId = sanitizeHospitalDocId(hospitalId);
  const path = `hospitals/${docId}`;
  try {
    await deleteDoc(doc(db, 'hospitals', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllHospitalsFromFirestore(
  hospitalIds: string[]
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชี Gmail ก่อนล้างข้อมูลโรงพยาบาล');
  }
  const path = 'hospitals';
  try {
    const colRef = collection(db, 'hospitals');
    let idsToDelete = hospitalIds.map((id, idx) => sanitizeHospitalDocId(id, idx));
    try {
      const snap = await getDocs(query(colRef));
      const remoteIds = snap.docs.map((d) => d.id);
      idsToDelete = Array.from(new Set([...idsToDelete, ...remoteIds]));
    } catch {
      const snap = await getDocs(query(colRef, where('ownerUid', '==', user.uid)));
      const remoteIds = snap.docs.map((d) => d.id);
      idsToDelete = Array.from(new Set([...idsToDelete, ...remoteIds]));
    }

    const BATCH_LIMIT = 400;
    for (let i = 0; i < idsToDelete.length; i += BATCH_LIMIT) {
      const chunk = idsToDelete.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((docId) => {
        batch.delete(doc(db, 'hospitals', docId));
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
