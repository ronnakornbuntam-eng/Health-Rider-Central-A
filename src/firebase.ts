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
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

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
    vatMode:
      formData.vatMode === 'vat7' || formData.vatMode === 'custom'
        ? formData.vatMode
        : 'exempt',
    customVatAmount: String(formData.customVatAmount || '0').trim().slice(0, 30),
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
