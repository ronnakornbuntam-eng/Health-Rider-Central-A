import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  sendEmailVerification,
  createUserWithEmailAndPassword,
  reload,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  inMemoryPersistence,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  onSnapshot,
  query,
  where,
  limit,
  writeBatch,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type DocumentData,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { HospitalContract } from './data/contractsData';
import {
  type RbacUserProfile,
  type RbacRole,
  type RbacRegion,
  type RbacUserStatus,
  type ActivityLogRecord,
  type RegistrationRequestRecord,
  type RegistrationRequestStatus,
  type AuthRegistrationGateState,
  type ThaiRegionName,
  ALL_THAI_REGIONS,
  USERNAME_REGEX,
  normalizeUsername,
  validateUsernameThai,
  isBootstrappedSuperAdminEmail,
  isApprovedUserStatus,
  isCentralOrSuperAdmin,
  thaiRegionToRbacRegion,
  getThaiRegionsForRbac,
} from './types/rbac';

// ============================================================================
// Firebase Initialization (Uses Existing Connected Project & Database ID)
// ============================================================================

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Enable persistent auth session across browser reloads and await before auth actions
const authPersistenceReady = setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('Could not configure Firebase auth persistence:', err);
});

// Startup connectivity verification
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
    }
  }
}
void testConnection();

// Secondary Firebase app strictly for Super Admin user creation without
// disrupting the active Super Admin session or storing plaintext passwords.
function getProvisionerAuth() {
  const name = 'healthrider-user-provisioner';
  const secApp: FirebaseApp =
    getApps().find((a) => a.name === name) || initializeApp(firebaseConfig, name);
  const secAuth = getAuth(secApp);
  void setPersistence(secAuth, inMemoryPersistence).catch(() => {});
  return secAuth;
}

function generateSecureTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_+=?';
  const all = upper + lower + digits + symbols;
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < 24; i++) {
    chars.push(all[bytes[i] % all.length]);
  }
  return chars.join('');
}

// ============================================================================
// Structured Firestore Error Handling (Mandatory per Firebase Guidelines)
// ============================================================================

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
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

// ============================================================================
// Shared Types & Compatibility Exports
// ============================================================================

export type RegionScopeValue =
  | 'all'
  | 'ภาคกลาง'
  | 'ภาคเหนือ'
  | 'ภาคตะวันออกเฉียงเหนือ'
  | 'ภาคตะวันออก'
  | 'ภาคตะวันตก'
  | 'ภาคใต้';

export type { ThaiRegionName };

export interface AuthorizedUserSession {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  photoURL?: string;
}

export interface StoredUserAccessProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  regionScope: RegionScopeValue;
}

export const CORE_ALLOWED_EMAILS: ReadonlyArray<string> = [
  'ronnakorn2558@gmail.com',
  'ronnakornbuntam@gmail.com',
];

let cachedRbacProfile: RbacUserProfile | null = null;

function normalizeEmail(email?: string | null): string {
  return String(email || '').trim().toLowerCase();
}

function isValidEmailFormat(email?: string | null): boolean {
  const norm = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm) && norm.length <= 160;
}

export function isGmailAccount(email?: string | null): boolean {
  return isValidEmailFormat(email);
}

export function isCoreProtectedEmail(email?: string | null): boolean {
  return isBootstrappedSuperAdminEmail(email);
}

export function isCentralAdminEmail(email?: string | null): boolean {
  return isBootstrappedSuperAdminEmail(email);
}

export function getCachedRbacProfile(): RbacUserProfile | null {
  return cachedRbacProfile;
}

export function getCurrentAuthorizedUser(): AuthorizedUserSession | null {
  const u = auth.currentUser;
  if (!u || !u.email) return null;
  return {
    uid: u.uid,
    email: normalizeEmail(u.email),
    displayName: cachedRbacProfile?.name || u.displayName || u.email.split('@')[0] || 'ผู้ใช้งาน',
    emailVerified: u.emailVerified,
    photoURL: u.photoURL || cachedRbacProfile?.photoURL || undefined,
  };
}

function toIsoStringSafe(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (typeof value === 'string') return value;
  return null;
}

function mapRegionScopeFromRbac(role: RbacRole, region: RbacRegion): RegionScopeValue {
  if (isCentralOrSuperAdmin(role)) return 'all';
  if (region === 'north') return 'ภาคเหนือ';
  if (region === 'isan') return 'ภาคตะวันออกเฉียงเหนือ';
  if (region === 'south') return 'ภาคใต้';
  return 'ภาคกลาง';
}

function normalizeRbacRegionInput(raw?: unknown): RbacRegion | null {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'central' || val === 'ภาคกลาง' || val === 'ภาคตะวันออก' || val === 'ภาคตะวันตก' || val === 'ส่วนกลาง') {
    return 'central';
  }
  if (val === 'north' || val === 'northern' || val === 'ภาคเหนือ') {
    return 'north';
  }
  if (val === 'isan' || val === 'northeast' || val === 'northeastern' || val === 'ภาคตะวันออกเฉียงเหนือ' || val === 'ภาคอีสาน') {
    return 'isan';
  }
  if (val === 'south' || val === 'southern' || val === 'ภาคใต้') {
    return 'south';
  }
  return null;
}

function parseUserProfileDoc(uid: string, data: DocumentData): RbacUserProfile {
  const rawRole = String(data.role || '').trim().toLowerCase();
  const validRole: RbacRole =
    rawRole === 'super_admin' ||
    rawRole === 'central_admin' ||
    rawRole === 'regional_admin' ||
    rawRole === 'regional_user' ||
    rawRole === 'viewer'
      ? rawRole
      : isBootstrappedSuperAdminEmail(String(data.email || ''))
      ? 'super_admin'
      : 'viewer';

  const validRegion: RbacRegion =
    normalizeRbacRegionInput(data.region) ??
    normalizeRbacRegionInput(data.regionScope) ??
    'central';

  const rawStatus = String(data.status ?? '').trim().toLowerCase();
  const validStatus: RbacUserStatus =
    rawStatus === 'active' ||
    rawStatus === 'approved' ||
    rawStatus === 'pending' ||
    rawStatus === 'rejected' ||
    rawStatus === 'inactive'
      ? rawStatus
      : isBootstrappedSuperAdminEmail(String(data.email || ''))
      ? 'active'
      : 'pending';

  const name = String(data.name || data.displayName || String(data.email || '').split('@')[0] || 'ผู้ใช้งาน').trim();

  const rawUsername = typeof data.username === 'string' ? normalizeUsername(data.username) : '';
  const rawPhone = typeof data.phone === 'string' ? data.phone.trim() : '';
  const rawDepartment = typeof data.department === 'string' ? data.department.trim() : '';

  return {
    uid,
    name,
    ...(rawUsername ? { username: rawUsername } : {}),
    displayName: typeof data.displayName === 'string' ? data.displayName : name,
    email: normalizeEmail(String(data.email || '')),
    ...(rawPhone ? { phone: rawPhone } : {}),
    ...(rawDepartment ? { department: rawDepartment } : {}),
    role: validRole,
    region: validRegion,
    status: validStatus,
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
    regionScope: typeof data.regionScope === 'string' ? data.regionScope : mapRegionScopeFromRbac(validRole, validRegion),
    createdAt: toIsoStringSafe(data.createdAt),
    updatedAt: toIsoStringSafe(data.updatedAt),
    lastLoginAt: toIsoStringSafe(data.lastLoginAt),
  };
}

// ============================================================================
// Thai Error Formatters
// ============================================================================

export function formatAuthErrorThai(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error || '');

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
    case 'auth/missing-password':
      return 'กรุณากรอกรหัสผ่าน';
    case 'auth/too-many-requests':
      return 'พยายามดำเนินการหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่';
    case 'auth/user-disabled':
      return 'บัญชีนี้ถูกระงับการใช้งานจากระบบ กรุณาติดต่อผู้ดูแลระบบส่วนกลาง';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return `ยังไม่ได้เปิดใช้งานวิธีเข้าสู่ระบบด้วย Email/Password ใน Firebase Console (โปรเจกต์: ${firebaseConfig.projectId} → Authentication → Sign-in method → Email/Password → Enable)`;
    case 'auth/email-already-in-use':
      return 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบเพื่อตรวจสอบสถานะหรือกด "ลืมรหัสผ่าน"';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'รหัสผ่านไม่ตรงตามข้อกำหนด (ต้องมีความยาวอย่างน้อย 8 ตัวอักษร และมีตัวอักษรภาษาอังกฤษอย่างน้อย 3 ตัว)';
    case 'auth/popup-closed-by-user':
      return 'ยกเลิกการเข้าสู่ระบบด้วย Google';
    case 'auth/popup-blocked':
      return 'เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ กรุณาอนุญาต Pop-up แล้วลองอีกครั้ง';
    case 'auth/network-request-failed':
      return 'ไม่สามารถเชื่อมต่ออินเทอร์เน็ตได้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง';
    case 'auth/unauthorized-domain':
      return `โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase Console (โปรเจกต์: ${firebaseConfig.projectId} → Authentication → Settings → Authorized domains)`;
    default:
      if (msg.includes('PASSWORD_LOGIN_DISABLED')) {
        return `ยังไม่ได้เปิดใช้งานวิธีเข้าสู่ระบบด้วย Email/Password ใน Firebase Console (โปรเจกต์: ${firebaseConfig.projectId} → Authentication → Sign-in method → Email/Password → Enable)`;
      }
      if (msg.includes('ระงับ') || msg.includes('ไม่พบสิทธิ์') || msg.includes('Missing or insufficient')) {
        return msg;
      }
      return msg || 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  }
}

export function formatFirestoreErrorThai(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  // Preserve already-formatted diagnostic messages produced by batch import or RBAC checks
  if (raw.startsWith('ไม่มีสิทธิ์ดำเนินการในส่วนนี้')) {
    return raw;
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
    let detail = '';
    try {
      const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
      const parts: string[] = [];
      if (parsed.operationType) parts.push(`op:${parsed.operationType}`);
      if (parsed.path) parts.push(`path:${parsed.path}`);
      if (parsed.authInfo?.email) {
        parts.push(
          `email:${parsed.authInfo.email} (${parsed.authInfo.emailVerified ? 'verified' : 'unverified'})`
        );
      }
      if (parts.length > 0) detail = ` [${parts.join(' | ')}]`;
    } catch {
      // Raw SDK error string (non-JSON)
    }
    return `ไม่มีสิทธิ์ดำเนินการในส่วนนี้ (ถูกปฏิเสธโดย Firestore Security Rules)${detail}`;
  }
  if (raw.includes('Quota exceeded')) {
    return 'เกินโควต้าการใช้งานฐานข้อมูลประจำวัน กรุณาลองใหม่วันพรุ่งนี้';
  }
  if (raw.includes('the client is offline')) {
    return 'ไม่สามารถเชื่อมต่อฐานข้อมูล Firebase ได้ในขณะนี้';
  }
  return raw || 'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

// ============================================================================
// RBAC Profile Verification & Authentication Flows
// ============================================================================

// Module guard to avoid onAuthStateChanged racing with registration_requests doc creation
let registrationInProgressUid: string | null = null;

function parseRegistrationRequestDoc(
  id: string,
  data: DocumentData
): RegistrationRequestRecord {
  const rawRegion = String(data.requestedRegion || 'central');
  const requestedRegion: RbacRegion =
    rawRegion === 'central' || rawRegion === 'north' || rawRegion === 'isan' || rawRegion === 'south'
      ? rawRegion
      : 'central';

  const rawApprovedRegion = data.approvedRegion ? String(data.approvedRegion) : '';
  const approvedRegion: RbacRegion | null =
    rawApprovedRegion === 'central' ||
    rawApprovedRegion === 'north' ||
    rawApprovedRegion === 'isan' ||
    rawApprovedRegion === 'south'
      ? rawApprovedRegion
      : null;

  const rawRole = data.role ? String(data.role) : '';
  const role: RbacRole | null =
    rawRole === 'super_admin' ||
    rawRole === 'central_admin' ||
    rawRole === 'regional_admin' ||
    rawRole === 'regional_user' ||
    rawRole === 'viewer'
      ? rawRole
      : null;

  const rawStatus = String(data.status || 'pending');
  const status: RegistrationRequestStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';

  const rawUsername = typeof data.username === 'string' ? normalizeUsername(data.username) : '';
  const rawDepartment = typeof data.department === 'string' ? data.department.trim() : '';

  return {
    id,
    uid: String(data.uid || id),
    name: String(data.name || '').trim(),
    ...(rawUsername ? { username: rawUsername } : {}),
    email: normalizeEmail(String(data.email || '')),
    phone: String(data.phone || '').trim(),
    ...(rawDepartment ? { department: rawDepartment } : {}),
    employeeId: String(data.employeeId || '').trim(),
    requestedRegion,
    approvedRegion,
    role,
    status,
    rejectionReason: typeof data.rejectionReason === 'string' ? data.rejectionReason : null,
    createdAt: toIsoStringSafe(data.createdAt),
    reviewedAt: toIsoStringSafe(data.reviewedAt),
    reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : null,
  };
}

export interface AuthResolveResult {
  profile: RbacUserProfile | null;
  gateState?: AuthRegistrationGateState;
  errorMessage?: string;
}

async function resolveAndValidateRbacProfile(
  fbUser: User,
  updateLastLogin: boolean
): Promise<AuthResolveResult> {
  const userRef = doc(db, 'users', fbUser.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
  }

  const email = normalizeEmail(fbUser.email);
  const isBootstrapAdmin = isBootstrappedSuperAdminEmail(email) && fbUser.emailVerified;

  if (!snap.exists()) {
    if (!isBootstrapAdmin) {
      // Check whether this user has submitted a first-time registration request
      let regSnap = null;
      try {
        regSnap = await getDoc(doc(db, 'registration_requests', fbUser.uid));
      } catch {
        regSnap = null;
      }

      if (regSnap && regSnap.exists()) {
        const reqRecord = parseRegistrationRequestDoc(regSnap.id, regSnap.data());
        cachedRbacProfile = null;
        return {
          profile: null,
          gateState: {
            status: reqRecord.status,
            email,
            displayName: reqRecord.name || fbUser.displayName || '',
            emailVerified: fbUser.emailVerified,
            request: reqRecord,
          },
        };
      }

      // First-time Google Login: keep signed in to collect department, region & phone as pending request
      const isGoogleUser = fbUser.providerData?.some((p) => p.providerId === 'google.com');
      if (isGoogleUser) {
        cachedRbacProfile = null;
        return {
          profile: null,
          gateState: {
            status: 'needs_registration',
            email,
            displayName: fbUser.displayName || '',
            emailVerified: fbUser.emailVerified,
          },
        };
      }

      await signOut(auth);
      cachedRbacProfile = null;
      return {
        profile: null,
        errorMessage:
          'บัญชีนี้ยังไม่ได้รับสิทธิ์เข้าใช้งานระบบ — กรุณากด "สมัครใช้งานครั้งแรก" หรือติดต่อ Super Admin ส่วนกลาง',
      };
    }

    const displayName = (fbUser.displayName || email.split('@')[0] || 'Super Admin').slice(0, 120);
    const bootstrapPayload = {
      uid: fbUser.uid,
      name: displayName,
      displayName,
      email,
      role: 'super_admin' as RbacRole,
      region: 'central' as RbacRegion,
      status: 'active' as RbacUserStatus,
      regionScope: 'all' as RegionScopeValue,
      ...(fbUser.photoURL ? { photoURL: fbUser.photoURL.slice(0, 500) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, bootstrapPayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`);
    }
    const created: RbacUserProfile = {
      uid: fbUser.uid,
      name: displayName,
      displayName,
      email,
      role: 'super_admin',
      region: 'central',
      status: 'active',
      photoURL: fbUser.photoURL || undefined,
      regionScope: 'all',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    cachedRbacProfile = created;
    return { profile: created };
  }

  const data = snap.data() || {};
  const needsLegacyUpgrade =
    isBootstrapAdmin && (
      !data.name ||
      !data.role ||
      !data.region ||
      !data.status ||
      data.role !== 'super_admin' ||
      !isApprovedUserStatus(String(data.status))
    );

  if (needsLegacyUpgrade) {
    const displayName = String(
      data.name || data.displayName || fbUser.displayName || email.split('@')[0] || 'Super Admin'
    ).slice(0, 120);
    try {
      await updateDoc(userRef, {
        uid: fbUser.uid,
        name: displayName,
        displayName,
        role: 'super_admin',
        region: 'central',
        status: 'active',
        regionScope: 'all',
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Could not upgrade legacy admin profile:', err);
    }
    const upgraded: RbacUserProfile = {
      uid: fbUser.uid,
      name: displayName,
      displayName,
      email,
      role: 'super_admin',
      region: 'central',
      status: 'active',
      photoURL: typeof data.photoURL === 'string' ? data.photoURL : fbUser.photoURL || undefined,
      regionScope: 'all',
      createdAt: toIsoStringSafe(data.createdAt),
      updatedAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    cachedRbacProfile = upgraded;
    return { profile: upgraded };
  }

  const profile = parseUserProfileDoc(fbUser.uid, data);

  if (!isApprovedUserStatus(profile.status)) {
    const blockedStatus =
      profile.status === 'pending'
        ? 'pending'
        : profile.status === 'rejected'
        ? 'rejected'
        : 'suspended';
    const blockedMsg =
      blockedStatus === 'pending'
        ? 'บัญชีของคุณอยู่ระหว่างรอ Super Admin อนุมัติ ยังไม่สามารถเข้าใช้งานระบบใบเสนอราคาได้'
        : blockedStatus === 'rejected'
        ? 'คำขอใช้งานบัญชีนี้ไม่ได้รับการอนุมัติ กรุณาติดต่อผู้ดูแลระบบส่วนกลาง'
        : 'บัญชีผู้ใช้งานนี้ถูกระงับการใช้งาน (Suspended) กรุณาติดต่อผู้ดูแลระบบส่วนกลาง';
    await signOut(auth);
    cachedRbacProfile = null;
    return {
      profile: null,
      gateState: {
        status: blockedStatus,
        email,
        emailVerified: fbUser.emailVerified,
        message: blockedMsg,
      },
      errorMessage: blockedMsg,
    };
  }

  if (updateLastLogin) {
    try {
      await updateDoc(userRef, {
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile.lastLoginAt = new Date().toISOString();
    } catch (err) {
      console.warn('Could not update lastLoginAt:', err);
    }
  }

  // Backfill sales rep phone from registration request if existing user profile lacks one
  if (!profile.phone) {
    try {
      const regSnap = await getDoc(doc(db, 'registration_requests', fbUser.uid));
      const regPhone =
        regSnap.exists() && typeof regSnap.data()?.phone === 'string'
          ? String(regSnap.data()?.phone).trim()
          : '';
      if (regPhone) {
        profile.phone = regPhone;
      }
    } catch {
      // Ignore if no registration doc exists (e.g., bootstrapped admin)
    }
  }

  cachedRbacProfile = profile;
  return { profile };
}

export async function updateMySalesRepPhone(uid: string, rawPhone: string): Promise<string> {
  const phone = rawPhone.trim().slice(0, 30);
  if (phone.length < 6) {
    throw new Error('กรุณากรอกเบอร์โทรศัพท์ผู้แทนขายให้ถูกต้อง (อย่างน้อย 6 หลัก)');
  }
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      phone,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
  if (cachedRbacProfile && cachedRbacProfile.uid === uid) {
    cachedRbacProfile = { ...cachedRbacProfile, phone };
  }
  return phone;
}

export async function signInWithEmailPassword(
  rawEmail: string,
  password: string
): Promise<AuthResolveResult> {
  const email = normalizeEmail(rawEmail);
  if (!email || !isValidEmailFormat(email)) {
    throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
  }
  if (!password) {
    throw new Error('กรุณากรอกรหัสผ่าน');
  }

  let credential;
  try {
    await authPersistenceReady;
    credential = await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    throw new Error(formatAuthErrorThai(err));
  }

  const result = await resolveAndValidateRbacProfile(credential.user, true);

  if (result.profile) {
    void logActivity({
      action: 'LOGIN',
      module: 'auth',
      targetId: result.profile.uid,
      region: result.profile.role === 'super_admin' ? 'central' : result.profile.region,
      details: `เข้าสู่ระบบด้วย Email/Password (${result.profile.email})`,
    });
  }

  return result;
}

export async function signInWithGoogleAccount(): Promise<AuthResolveResult> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  let credential;
  try {
    await authPersistenceReady;
    credential = await signInWithPopup(auth, provider);
  } catch (err) {
    throw new Error(formatAuthErrorThai(err));
  }

  const result = await resolveAndValidateRbacProfile(credential.user, true);

  if (result.profile) {
    void logActivity({
      action: 'LOGIN_GOOGLE',
      module: 'auth',
      targetId: result.profile.uid,
      region: isCentralOrSuperAdmin(result.profile.role) ? 'central' : result.profile.region,
      details: `เข้าสู่ระบบด้วย Google (${result.profile.email})`,
    });
  }

  return result;
}

export async function registerGoogleFirstTimeAccount(params: {
  name: string;
  department: string;
  requestedRegion: RbacRegion;
  phone: string;
}): Promise<AuthRegistrationGateState> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new Error('กรุณาเข้าสู่ระบบด้วย Google ก่อนกรอกแบบฟอร์มลงทะเบียน');
  }

  const name = params.name.trim().slice(0, 120);
  const department = params.department.trim().slice(0, 120);
  const phone = params.phone.trim().slice(0, 30);
  const email = normalizeEmail(fbUser.email);

  if (!name) throw new Error('กรุณากรอกชื่อ-นามสกุล');
  if (!department) throw new Error('กรุณากรอกหน่วยงาน / ทีม');
  if (phone.length < 6) throw new Error('กรุณากรอกเบอร์ติดต่อให้ถูกต้อง (อย่างน้อย 6 หลัก)');

  const reqRef = doc(db, 'registration_requests', fbUser.uid);
  const existingReqSnap = await getDoc(reqRef).catch(() => null);

  const requestFields = {
    name,
    phone,
    department,
    employeeId: '',
    requestedRegion: params.requestedRegion,
    approvedRegion: null,
    role: null,
    status: 'pending' as RegistrationRequestStatus,
    rejectionReason: null,
    createdAt: serverTimestamp(),
    reviewedAt: null,
    reviewedBy: null,
  };

  try {
    if (existingReqSnap && existingReqSnap.exists()) {
      await updateDoc(reqRef, requestFields);
    } else {
      await setDoc(reqRef, {
        uid: fbUser.uid,
        email,
        ...requestFields,
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existingReqSnap && existingReqSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
      `registration_requests/${fbUser.uid}`
    );
  }

  const createdRecord: RegistrationRequestRecord = {
    id: fbUser.uid,
    uid: fbUser.uid,
    name,
    email,
    phone,
    department,
    employeeId: '',
    requestedRegion: params.requestedRegion,
    approvedRegion: null,
    role: null,
    status: 'pending',
    rejectionReason: null,
    createdAt: new Date().toISOString(),
    reviewedAt: null,
    reviewedBy: null,
  };

  cachedRbacProfile = null;
  return {
    status: 'pending',
    email,
    displayName: name,
    emailVerified: fbUser.emailVerified,
    request: createdRecord,
  };
}

export async function registerFirstTimeAccount(params: {
  name: string;
  username: string;
  email: string;
  phone: string;
  employeeId?: string;
  requestedRegion: RbacRegion;
  password: string;
}): Promise<AuthRegistrationGateState> {
  const name = params.name.trim().slice(0, 120);
  const username = normalizeUsername(params.username);
  const email = normalizeEmail(params.email);
  const phone = params.phone.trim().slice(0, 30);
  const employeeId = (params.employeeId || '').trim().slice(0, 40);

  if (!name) throw new Error('กรุณากรอกชื่อ-นามสกุล');
  const usernameError = validateUsernameThai(username);
  if (usernameError) throw new Error(usernameError);
  if (!isValidEmailFormat(email) || !email.endsWith('@gmail.com')) {
    throw new Error('กรุณาใช้อีเมล @gmail.com ในการสมัครใช้งานเท่านั้น');
  }
  if (phone.length < 6) throw new Error('กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง');
  if (params.password.length < 8) {
    throw new Error('รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร');
  }
  if ((params.password.match(/[A-Za-z]/g) || []).length < 3) {
    throw new Error('รหัสผ่านต้องมีตัวอักษรภาษาอังกฤษอย่างน้อย 3 ตัว');
  }

  let credential;
  let isResubmission = false;
  await authPersistenceReady;
  try {
    credential = await createUserWithEmailAndPassword(auth, email, params.password);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code || '')
        : '';
    if (code === 'auth/email-already-in-use') {
      // Allow previously requested emails (pending/rejected/unapproved) to resubmit anytime
      try {
        credential = await signInWithEmailAndPassword(auth, email, params.password);
        isResubmission = true;
      } catch (signInErr) {
        const signInCode =
          typeof signInErr === 'object' && signInErr !== null && 'code' in signInErr
            ? String((signInErr as { code?: string }).code || '')
            : '';
        if (
          signInCode === 'auth/invalid-credential' ||
          signInCode === 'auth/wrong-password' ||
          signInCode === 'auth/invalid-login-credentials'
        ) {
          throw new Error(
            'อีเมลนี้เคยสมัครไว้แล้วแต่รหัสผ่านไม่ตรงกับที่เคยตั้งไว้ กรุณากรอกรหัสผ่านเดิมเพื่อสมัครใหม่ หรือกด "ลืมรหัสผ่าน" เพื่อตั้งรหัสผ่านใหม่'
          );
        }
        throw new Error(formatAuthErrorThai(signInErr));
      }
    } else {
      throw new Error(formatAuthErrorThai(err));
    }
  }

  const newUid = credential.user.uid;
  registrationInProgressUid = newUid;

  try {
    // Prevent already-approved or suspended users from resetting their account to pending
    if (isResubmission) {
      const existingUserSnap = await getDoc(doc(db, 'users', newUid));
      if (existingUserSnap.exists()) {
        const existingStatus = String(existingUserSnap.data()?.status || 'active');
        await signOut(auth).catch(() => {});
        cachedRbacProfile = null;
        if (existingStatus === 'active') {
          throw new Error(
            'บัญชีอีเมลนี้ได้รับการอนุมัติแล้ว สามารถเข้าสู่ระบบได้ที่แท็บ "เข้าสู่ระบบ (Login)"'
          );
        }
        throw new Error(
          'บัญชีผู้ใช้งานนี้ถูกระงับการใช้งาน (Suspended) กรุณาติดต่อผู้ดูแลระบบส่วนกลาง'
        );
      }
    }

    const reqRef = doc(db, 'registration_requests', newUid);
    const existingReqSnap = isResubmission ? await getDoc(reqRef).catch(() => null) : null;
    const oldUsername =
      existingReqSnap && existingReqSnap.exists() && typeof existingReqSnap.data()?.username === 'string'
        ? normalizeUsername(existingReqSnap.data()?.username)
        : '';

    // Atomic username uniqueness reservation (no PII stored in /usernames/{username})
    const newUsernameRef = doc(db, 'usernames', username);
    const existingUsernameSnap = await getDoc(newUsernameRef);
    if (existingUsernameSnap.exists() && existingUsernameSnap.data()?.uid !== newUid) {
      await signOut(auth).catch(() => {});
      cachedRbacProfile = null;
      throw new Error(`Username "@${username}" ถูกใช้งานแล้ว กรุณาเลือก Username อื่น`);
    }

    const batch = writeBatch(db);
    if (!existingUsernameSnap.exists()) {
      batch.set(newUsernameRef, {
        uid: newUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(newUsernameRef, {
        uid: newUid,
        updatedAt: serverTimestamp(),
      });
    }

    if (oldUsername && oldUsername !== username) {
      batch.delete(doc(db, 'usernames', oldUsername));
    }

    // NEVER store passwords in Firestore! Role and approval fields are strictly null.
    const requestPayload = {
      name,
      username,
      phone,
      employeeId,
      requestedRegion: params.requestedRegion,
      approvedRegion: null,
      role: null,
      status: 'pending' as RegistrationRequestStatus,
      rejectionReason: null,
      createdAt: serverTimestamp(),
      reviewedAt: null,
      reviewedBy: null,
    };

    if (existingReqSnap && existingReqSnap.exists()) {
      batch.update(reqRef, requestPayload);
    } else {
      batch.set(reqRef, {
        uid: newUid,
        email,
        ...requestPayload,
      });
    }

    try {
      await batch.commit();
    } catch (commitErr) {
      // Check if a concurrent signup just claimed the same username
      const recheckSnap = await getDoc(newUsernameRef).catch(() => null);
      if (recheckSnap && recheckSnap.exists() && recheckSnap.data()?.uid !== newUid) {
        await signOut(auth).catch(() => {});
        cachedRbacProfile = null;
        throw new Error(`Username "@${username}" ถูกใช้งานแล้ว กรุณาเลือก Username อื่น`);
      }
      throw commitErr;
    }

    if (!credential.user.emailVerified) {
      try {
        await sendEmailVerification(credential.user);
      } catch (verifyErr) {
        console.warn('Could not send email verification:', verifyErr);
      }
    }

    const createdRecord: RegistrationRequestRecord = {
      id: newUid,
      uid: newUid,
      name,
      username,
      email,
      phone,
      employeeId,
      requestedRegion: params.requestedRegion,
      approvedRegion: null,
      role: null,
      status: 'pending',
      rejectionReason: null,
      createdAt: new Date().toISOString(),
      reviewedAt: null,
      reviewedBy: null,
    };

    cachedRbacProfile = null;
    return {
      status: 'pending',
      email,
      emailVerified: credential.user.emailVerified,
      request: createdRecord,
    };
  } catch (err) {
    if (err instanceof Error && (
      err.message.includes('Username') ||
      err.message.includes('ได้รับการอนุมัติแล้ว') ||
      err.message.includes('ระงับการใช้งาน')
    )) {
      throw err;
    }
    await signOut(auth).catch(() => {});
    cachedRbacProfile = null;
    handleFirestoreError(err, OperationType.CREATE, `registration_requests/${newUid}`);
  } finally {
    registrationInProgressUid = null;
  }
}

export async function resendVerificationEmailForCurrentUser(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('กรุณาเข้าสู่ระบบด้วยอีเมลที่สมัครไว้ก่อนส่งอีเมลยืนยัน');
  try {
    await sendEmailVerification(user);
  } catch (err) {
    throw new Error(formatAuthErrorThai(err));
  }
}

export async function refreshCurrentAuthStatus(): Promise<AuthResolveResult> {
  const user = auth.currentUser;
  if (!user) {
    return { profile: null };
  }
  try {
    await reload(user);
  } catch (err) {
    console.warn('Could not reload auth user:', err);
  }
  return resolveAndValidateRbacProfile(user, true);
}

export async function sendPasswordReset(rawEmail: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!email || !isValidEmailFormat(email)) {
    throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
  }
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (err) {
    throw new Error(formatAuthErrorThai(err));
  }
}

export async function signOutUser(): Promise<void> {
  if (auth.currentUser && cachedRbacProfile) {
    try {
      await logActivity({
        action: 'LOGOUT',
        module: 'auth',
        targetId: auth.currentUser.uid,
        region: cachedRbacProfile.role === 'super_admin' ? 'central' : cachedRbacProfile.region,
        details: `ออกจากระบบ (${cachedRbacProfile.email})`,
      });
    } catch {
      // Ignore log error on logout
    }
  }
  cachedRbacProfile = null;
  await signOut(auth);
}

export function subscribeToAuthState(
  onResolved: (
    profile: RbacUserProfile | null,
    errorMessage?: string,
    gateState?: AuthRegistrationGateState | null
  ) => void
): () => void {
  return onAuthStateChanged(auth, async (fbUser) => {
    if (!fbUser) {
      cachedRbacProfile = null;
      onResolved(null, undefined, null);
      return;
    }
    if (registrationInProgressUid === fbUser.uid) {
      return;
    }
    try {
      const result = await resolveAndValidateRbacProfile(fbUser, false);
      onResolved(result.profile, result.errorMessage, result.gateState || null);
    } catch (err) {
      cachedRbacProfile = null;
      const msg = err instanceof Error ? err.message : String(err);
      onResolved(null, msg, null);
    }
  });
}

// ============================================================================
// Super Admin Registration Approval Queue
// ============================================================================

export function subscribeRegistrationRequests(
  onData: (requests: RegistrationRequestRecord[]) => void,
  onError?: (errorMessage: string) => void
): () => void {
  const q = query(collection(db, 'registration_requests'), limit(300));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => parseRegistrationRequestDoc(d.id, d.data()))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(items);
    },
    (error) => {
      const msg = formatFirestoreErrorThai(error);
      console.error('Registration requests subscription error:', error);
      onError?.(msg);
    }
  );
}

export async function approveRegistrationRequest(params: {
  requestId: string;
  uid: string;
  name: string;
  username?: string;
  phone?: string;
  department?: string;
  email: string;
  approvedRegion: RbacRegion;
  role: RbacRole;
}): Promise<void> {
  if (!cachedRbacProfile || cachedRbacProfile.role !== 'super_admin') {
    throw new Error('เฉพาะ Super Admin ส่วนกลางเท่านั้นที่อนุมัติคำขอสมัครใช้งานได้');
  }

  const normalizedUsername = params.username ? normalizeUsername(params.username) : '';
  const validUsername = normalizedUsername && USERNAME_REGEX.test(normalizedUsername) ? normalizedUsername : '';
  const cleanPhone = (params.phone || '').trim().slice(0, 30);
  const cleanDepartment = (params.department || '').trim().slice(0, 120);

  const reqRef = doc(db, 'registration_requests', params.requestId);
  const userRef = doc(db, 'users', params.uid);
  const existingUserSnap = await getDoc(userRef).catch(() => null);

  const batch = writeBatch(db);
  batch.update(reqRef, {
    status: 'approved',
    approvedRegion: params.approvedRegion,
    role: params.role,
    rejectionReason: null,
    reviewedAt: serverTimestamp(),
    reviewedBy: cachedRbacProfile.email.slice(0, 160),
  });

  if (existingUserSnap && existingUserSnap.exists()) {
    batch.update(userRef, {
      name: params.name.trim().slice(0, 120),
      displayName: params.name.trim().slice(0, 120),
      ...(validUsername ? { username: validUsername } : {}),
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      ...(cleanDepartment ? { department: cleanDepartment } : {}),
      role: params.role,
      region: params.approvedRegion,
      status: 'approved',
      regionScope: mapRegionScopeFromRbac(params.role, params.approvedRegion),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(userRef, {
      uid: params.uid,
      name: params.name.trim().slice(0, 120),
      displayName: params.name.trim().slice(0, 120),
      ...(validUsername ? { username: validUsername } : {}),
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      ...(cleanDepartment ? { department: cleanDepartment } : {}),
      email: normalizeEmail(params.email),
      role: params.role,
      region: params.approvedRegion,
      status: 'approved',
      regionScope: mapRegionScopeFromRbac(params.role, params.approvedRegion),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: null,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `registration_requests/${params.requestId}`);
  }

  void logActivity({
    action: 'APPROVE_REGISTRATION',
    module: 'registrations',
    targetId: params.requestId,
    region: params.approvedRegion,
    details: `อนุมัติการสมัคร ${params.name} (${params.email}) บทบาท ${params.role} ภูมิภาค ${params.approvedRegion}`,
  });
}

export async function rejectRegistrationRequest(params: {
  requestId: string;
  name: string;
  email: string;
  requestedRegion: RbacRegion;
  rejectionReason: string;
}): Promise<void> {
  if (!cachedRbacProfile || cachedRbacProfile.role !== 'super_admin') {
    throw new Error('เฉพาะ Super Admin ส่วนกลางเท่านั้นที่ปฏิเสธคำขอได้');
  }
  const reason = params.rejectionReason.trim().slice(0, 400);
  if (!reason) {
    throw new Error('กรุณาระบุเหตุผลการไม่อนุมัติ');
  }

  try {
    await updateDoc(doc(db, 'registration_requests', params.requestId), {
      status: 'rejected',
      approvedRegion: null,
      role: null,
      rejectionReason: reason,
      reviewedAt: serverTimestamp(),
      reviewedBy: cachedRbacProfile.email.slice(0, 160),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `registration_requests/${params.requestId}`);
  }

  void logActivity({
    action: 'REJECT_REGISTRATION',
    module: 'registrations',
    targetId: params.requestId,
    region: params.requestedRegion,
    details: `ปฏิเสธการสมัคร ${params.name} (${params.email}) เหตุผล: ${reason}`,
  });
}

// ============================================================================
// Activity Logging (Immutable RBAC Audit Trail)
// ============================================================================

export async function logActivity(params: {
  action: string;
  module: string;
  targetId: string;
  region?: RbacRegion | 'all';
  details?: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  const profile = cachedRbacProfile;
  if (!currentUser || !profile) return;

  const effectiveRegion: RbacRegion | 'all' =
    isCentralOrSuperAdmin(profile.role)
      ? params.region || 'central'
      : profile.region;

  try {
    await addDoc(collection(db, 'activity_logs'), {
      userId: currentUser.uid,
      userName: String(profile.name || profile.email || 'ผู้ใช้งาน').slice(0, 120),
      action: String(params.action || 'ACTION').slice(0, 80),
      module: String(params.module || 'system').slice(0, 60),
      targetId: String(params.targetId || '').slice(0, 128),
      region: effectiveRegion,
      ...(params.details ? { details: String(params.details).slice(0, 400) } : {}),
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not write activity_logs entry:', err);
  }
}

export function subscribeActivityLogs(
  profile: RbacUserProfile,
  onData: (logs: ActivityLogRecord[]) => void,
  onError?: (errorMessage: string) => void
): () => void {
  const canViewAll = isCentralOrSuperAdmin(profile.role);
  const q = canViewAll
    ? query(collection(db, 'activity_logs'), limit(250))
    : query(
        collection(db, 'activity_logs'),
        where('region', '==', profile.region),
        limit(250)
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ActivityLogRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || ''),
          userName: String(data.userName || '-'),
          action: String(data.action || '-'),
          module: String(data.module || '-'),
          targetId: String(data.targetId || ''),
          region: (data.region as RbacRegion | 'all') || 'central',
          details: typeof data.details === 'string' ? data.details : undefined,
          timestamp: toIsoStringSafe(data.timestamp) || new Date().toISOString(),
        };
      });
      items.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      onData(items);
    },
    (error) => {
      const msg = formatFirestoreErrorThai(error);
      console.error('Activity logs subscription error:', error);
      onError?.(msg);
    }
  );
}

// ============================================================================
// User Management (Super Admin Only)
// ============================================================================

export function subscribeRbacUsers(
  onData: (users: RbacUserProfile[]) => void,
  onError?: (errorMessage: string) => void
): () => void {
  const q = query(collection(db, 'users'), limit(500));
  return onSnapshot(
    q,
    (snapshot) => {
      const users = snapshot.docs
        .map((d) => parseUserProfileDoc(d.id, d.data()))
        .sort((a, b) => a.name.localeCompare(b.name, 'th'));
      onData(users);
    },
    (error) => {
      const msg = formatFirestoreErrorThai(error);
      console.error('Users subscription error:', error);
      onError?.(msg);
    }
  );
}

export async function createRbacUserAccount(params: {
  name: string;
  email: string;
  role: RbacRole;
  region: RbacRegion;
  status: RbacUserStatus;
}): Promise<{ uid: string; emailSent: boolean }> {
  if (!cachedRbacProfile || cachedRbacProfile.role !== 'super_admin') {
    throw new Error('เฉพาะ Super Admin เท่านั้นที่สามารถสร้างบัญชีผู้ใช้งานได้');
  }
  const email = normalizeEmail(params.email);
  const name = params.name.trim().slice(0, 120);
  if (!name) throw new Error('กรุณากรอกชื่อ-นามสกุลผู้ใช้งาน');
  if (!isValidEmailFormat(email)) throw new Error('รูปแบบอีเมลไม่ถูกต้อง');

  // Create Firebase Auth account on isolated secondary app with random password,
  // then immediately email a password-setup link so Admin never knows/stores passwords.
  const secAuth = getProvisionerAuth();
  const tempPassword = generateSecureTempPassword();
  let newUid = '';
  let emailSent = false;

  try {
    const cred = await createUserWithEmailAndPassword(secAuth, email, tempPassword);
    newUid = cred.user.uid;
    try {
      await sendPasswordResetEmail(secAuth, email);
      emailSent = true;
    } catch (resetErr) {
      console.warn('Password setup email could not be sent automatically:', resetErr);
    }
    await signOut(secAuth);
  } catch (err) {
    try {
      await signOut(secAuth);
    } catch {
      // ignore
    }
    throw new Error(formatAuthErrorThai(err));
  }

  const userRef = doc(db, 'users', newUid);
  try {
    await setDoc(userRef, {
      uid: newUid,
      name,
      displayName: name,
      email,
      role: params.role,
      region: params.region,
      status: params.status,
      regionScope: mapRegionScopeFromRbac(params.role, params.region),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: null,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${newUid}`);
  }

  void logActivity({
    action: 'CREATE_USER',
    module: 'users',
    targetId: newUid,
    region: params.region,
    details: `สร้างผู้ใช้งาน ${name} (${email}) บทบาท ${params.role} สถานะ ${params.status}`,
  });

  return { uid: newUid, emailSent };
}

export async function linkExistingAuthUserProfile(params: {
  uid: string;
  name: string;
  email: string;
  role: RbacRole;
  region: RbacRegion;
  status: RbacUserStatus;
}): Promise<void> {
  if (!cachedRbacProfile || cachedRbacProfile.role !== 'super_admin') {
    throw new Error('เฉพาะ Super Admin เท่านั้นที่สามารถกำหนดสิทธิ์ผู้ใช้งานได้');
  }
  const uid = params.uid.trim();
  const email = normalizeEmail(params.email);
  const name = params.name.trim().slice(0, 120);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
    throw new Error('UID ไม่ถูกต้อง (ใช้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข _ และ -)');
  }
  if (!name) throw new Error('กรุณากรอกชื่อ-นามสกุลผู้ใช้งาน');
  if (!isValidEmailFormat(email)) throw new Error('รูปแบบอีเมลไม่ถูกต้อง');

  try {
    await setDoc(doc(db, 'users', uid), {
      uid,
      name,
      displayName: name,
      email,
      role: params.role,
      region: params.region,
      status: params.status,
      regionScope: mapRegionScopeFromRbac(params.role, params.region),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: null,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }

  void logActivity({
    action: 'LINK_USER_PROFILE',
    module: 'users',
    targetId: uid,
    region: params.region,
    details: `ผูกสิทธิ์ UID สำหรับ ${name} (${email}) บทบาท ${params.role}`,
  });
}

export async function updateRbacUserProfile(
  uid: string,
  updates: {
    name?: string;
    role?: RbacRole;
    region?: RbacRegion;
    status?: RbacUserStatus;
  }
): Promise<void> {
  if (!cachedRbacProfile || cachedRbacProfile.role !== 'super_admin') {
    throw new Error('เฉพาะ Super Admin เท่านั้นที่สามารถแก้ไขสิทธิ์ผู้ใช้งานได้');
  }

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.name !== undefined) {
    const cleanName = updates.name.trim().slice(0, 120);
    if (!cleanName) throw new Error('ชื่อ-นามสกุลห้ามว่าง');
    payload.name = cleanName;
    payload.displayName = cleanName;
  }
  if (updates.role !== undefined) payload.role = updates.role;
  if (updates.region !== undefined) payload.region = updates.region;
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.role !== undefined && updates.region !== undefined) {
    payload.regionScope = mapRegionScopeFromRbac(updates.role, updates.region);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }

  const action =
    updates.status === 'inactive'
      ? 'SUSPEND_USER'
      : updates.status && isApprovedUserStatus(updates.status)
      ? 'ACTIVATE_USER'
      : 'UPDATE_USER';

  void logActivity({
    action,
    module: 'users',
    targetId: uid,
    region: updates.region || 'central',
    details: `อัปเดตสิทธิ์ผู้ใช้งาน ${updates.name || uid} ${updates.role ? `role=${updates.role} ` : ''}${updates.region ? `region=${updates.region} ` : ''}${updates.status ? `status=${updates.status}` : ''}`.trim(),
  });
}

export async function deleteRbacUserProfile(
  uid: string,
  targetName: string,
  targetRegion: RbacRegion
): Promise<void> {
  if (!cachedRbacProfile || cachedRbacProfile.role !== 'super_admin') {
    throw new Error('เฉพาะ Super Admin เท่านั้นที่สามารถลบผู้ใช้งานได้');
  }
  if (auth.currentUser?.uid === uid) {
    throw new Error('ไม่สามารถลบบัญชีผู้ดูแลระบบที่กำลังใช้งานอยู่ได้');
  }

  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }

  void logActivity({
    action: 'DELETE_USER',
    module: 'users',
    targetId: uid,
    region: targetRegion,
    details: `ลบสิทธิ์ผู้ใช้งาน ${targetName} (${uid})`,
  });
}

// ============================================================================
// Legacy Compatibility Helpers (Keep Existing Call Sites Clean)
// ============================================================================

export async function loadUserRegionProfile(
  uid: string
): Promise<StoredUserAccessProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const profile = parseUserProfileDoc(uid, snap.data());
    return {
      uid: profile.uid,
      email: profile.email,
      displayName: profile.name,
      photoURL: profile.photoURL,
      regionScope: mapRegionScopeFromRbac(profile.role, profile.region),
    };
  } catch {
    return null;
  }
}

export async function saveUserRegionProfile(
  _user: AuthorizedUserSession,
  _regionScope: RegionScopeValue
): Promise<void> {
  // Region & role are now strictly controlled by Super Admin in Firestore RBAC.
  // Non-admin users cannot self-change regionScope/role.
}

// ============================================================================
// Quotations Firestore Engine
// ============================================================================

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
    hospitalName: String(formData.hospitalName || '-').trim().slice(0, 160) || '-',
    hospitalAddress: String(formData.hospitalAddress || '-').trim().slice(0, 300) || '-',
    hospitalTaxId: String(formData.hospitalTaxId || '').trim().slice(0, 30),
    quotationNumber: String(formData.quotationNumber || 'QT-DRAFT').trim().slice(0, 40) || 'QT-DRAFT',
    issueDate: String(formData.issueDate || '').trim().slice(0, 60),
    agencyName: String(formData.agencyName || '-').trim().slice(0, 160) || '-',
    serviceName: String(formData.serviceName || '-').trim().slice(0, 160) || '-',
    unitName: String(formData.unitName || 'งาน').trim().slice(0, 30) || 'งาน',
    serviceVolumeText: String(formData.serviceVolumeText || '').trim().slice(0, 120),
    servicePeriodText: String(formData.servicePeriodText || '').trim().slice(0, 120),
    deliveryMethodText: String(formData.deliveryMethodText || '').trim().slice(0, 120),
    contractTypeText: String(formData.contractTypeText || '').trim().slice(0, 120),
    quantity: String(formData.quantity || '1').trim().slice(0, 30) || '1',
    unitPrice: String(formData.unitPrice || '0').trim().slice(0, 30) || '0',
    manualSubtotalEnabled: Boolean(formData.manualSubtotalEnabled),
    manualSubtotal: String(formData.manualSubtotal || '').trim().slice(0, 30),
    budgetLimit: String(formData.budgetLimit || '').trim().slice(0, 30),
    vatMode: formData.vatMode === 'vat7' || formData.vatMode === 'custom' ? formData.vatMode : 'exempt',
    customVatAmount: String(formData.customVatAmount || '0.00').trim().slice(0, 30),
    amName: String(formData.amName || '-').trim().slice(0, 120) || '-',
    amPhone: String(formData.amPhone || '-').trim().slice(0, 40) || '-',
    amEmail: String(formData.amEmail || '-').trim().slice(0, 160) || '-',
  };
}

export function subscribeQuotations(
  _uid: string,
  canListAll: boolean,
  onData: (records: QuotationFirestoreRecord[]) => void,
  onError?: (errorMessage: string) => void
): () => void {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    onData([]);
    return () => {};
  }

  const profile = cachedRbacProfile;
  const isAllScope = canListAll || isCentralOrSuperAdmin(profile?.role);
  const allowedThaiRegions = profile
    ? getThaiRegionsForRbac(profile.role, profile.region)
    : ALL_THAI_REGIONS;

  const q = isAllScope
    ? query(collection(db, 'quotations'), limit(300))
    : query(
        collection(db, 'quotations'),
        where('region', 'in', allowedThaiRegions),
        limit(300)
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: QuotationFirestoreRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || data.quotationId || d.id),
          quotationNumber: String(data.quotationNumber || ''),
          sequenceNumber: Number(data.sequenceNumber || 1),
          region: (data.region as ThaiRegionName) || 'ภาคกลาง',
          createdByUid: String(data.createdByUid || data.createdBy || ''),
          createdByEmail: String(data.createdByEmail || ''),
          createdByName: String(data.createdByName || ''),
          status: (data.status as QuotationApprovalStatus) || 'pending_approval',
          formData: data.formData as QuotationStoredFormData,
          centralPreparerName: String(data.centralPreparerName || 'ชัยวัฒน์ โฉมศรี'),
          centralApproverName: String(data.centralApproverName || 'คุณภาณุพล นฤสิงห์สำราญ'),
          reviewNote: typeof data.reviewNote === 'string' ? data.reviewNote : undefined,
          approvedByEmail: typeof data.approvedByEmail === 'string' ? data.approvedByEmail : undefined,
          approvedByName: typeof data.approvedByName === 'string' ? data.approvedByName : undefined,
          approvedAtLabel: typeof data.approvedAtLabel === 'string' ? data.approvedAtLabel : undefined,
        };
      });
      records.sort((a, b) => b.sequenceNumber - a.sequenceNumber);
      onData(records);
    },
    (error) => {
      const msg = formatFirestoreErrorThai(error);
      console.error('Quotations subscription error:', error);
      onError?.(msg);
    }
  );
}

const QUOTATION_COUNTER_DOC = () => doc(db, 'quotation_counters', 'global');
const QUOTATION_COUNTER_PREFIX = 'QT69';
const QUOTATION_COUNTER_BASELINE = 1180;

function formatGlobalQuotationNo(seq: number): string {
  const safe = Number.isFinite(seq) ? Math.max(1, Math.floor(seq)) : QUOTATION_COUNTER_BASELINE + 1;
  return `${QUOTATION_COUNTER_PREFIX}/${String(safe).padStart(4, '0')}`;
}

export function subscribeQuotationCounter(
  onData: (lastSequence: number | null) => void,
  onError?: (errorMessage: string) => void
): () => void {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    QUOTATION_COUNTER_DOC(),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = Number(snap.data()?.lastSequence);
      onData(Number.isFinite(raw) && raw >= QUOTATION_COUNTER_BASELINE ? Math.floor(raw) : QUOTATION_COUNTER_BASELINE);
    },
    (error) => {
      // Non-fatal: fallback to local records if rules aren't deployed yet
      console.warn('Quotation counter subscription warning:', error);
      onError?.(formatFirestoreErrorThai(error));
    }
  );
}

export async function syncQuotationCounterIfBehind(minLastSequence: number): Promise<void> {
  const fbUser = auth.currentUser;
  const profile = cachedRbacProfile;
  if (!fbUser || !profile || !isCentralOrSuperAdmin(profile.role)) return;
  const targetMin = Math.max(QUOTATION_COUNTER_BASELINE, Math.floor(minLastSequence || QUOTATION_COUNTER_BASELINE));
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(QUOTATION_COUNTER_DOC());
      if (!snap.exists()) {
        tx.set(QUOTATION_COUNTER_DOC(), {
          lastSequence: targetMin,
          prefix: QUOTATION_COUNTER_PREFIX,
          updatedAt: serverTimestamp(),
          updatedByUid: fbUser.uid,
        });
      } else {
        const cur = Number(snap.data()?.lastSequence || QUOTATION_COUNTER_BASELINE);
        if (targetMin > cur) {
          tx.update(QUOTATION_COUNTER_DOC(), {
            lastSequence: targetMin,
            updatedAt: serverTimestamp(),
            updatedByUid: fbUser.uid,
          });
        }
      }
    });
  } catch (err) {
    console.warn('syncQuotationCounterIfBehind skipped:', err);
  }
}

export interface SubmittedQuotationResult {
  id: string;
  quotationNumber: string;
  sequenceNumber: number;
}

export async function submitQuotationToCentral(params: {
  existingId?: string;
  quotationNumber: string;
  sequenceNumber: number;
  minExistingLastSequence?: number;
  region: ThaiRegionName;
  formData: QuotationStoredFormData;
  centralPreparerName?: string;
  centralApproverName?: string;
}): Promise<SubmittedQuotationResult> {
  const fbUser = auth.currentUser;
  const profile = cachedRbacProfile;
  if (!fbUser || !fbUser.email || !profile) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนส่งใบเสนอราคา');
  }
  if (!isApprovedUserStatus(profile.status)) {
    throw new Error('บัญชีของคุณยังไม่ได้รับอนุมัติ ไม่สามารถสร้างใบเสนอราคาได้');
  }
  if (profile.role === 'viewer') {
    throw new Error('สิทธิ์ Viewer ไม่สามารถสร้างหรือแก้ไขใบเสนอราคาได้');
  }

  // Ensure regional users always submit within their own approved profile region
  const allowedThaiRegions = getThaiRegionsForRbac(profile.role, profile.region);
  const safeRegion: ThaiRegionName = isCentralOrSuperAdmin(profile.role)
    ? (ALL_THAI_REGIONS.includes(params.region) ? params.region : 'ภาคกลาง')
    : allowedThaiRegions.includes(params.region)
    ? params.region
    : allowedThaiRegions[0];

  const isExistingCandidate = Boolean(params.existingId);
  const recordId = sanitizeHospitalDocId(
    params.existingId || `qt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );
  const cleanForm = sanitizeQuotationFormData(params.formData);
  const docRef = doc(db, 'quotations', recordId);

  let isUpdate = false;
  if (isExistingCandidate) {
    try {
      const existingSnap = await getDoc(docRef);
      isUpdate = existingSnap.exists();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `quotations/${recordId}`);
    }
  }

  const safeSequence =
    Number.isFinite(params.sequenceNumber) && params.sequenceNumber >= 1
      ? Math.floor(params.sequenceNumber)
      : 1;
  const safeQuotationNumber = params.quotationNumber.trim().slice(0, 40) || 'QT-DRAFT';
  const safeCreatedByName = String(profile.name || fbUser.email).trim().slice(0, 120) || 'ผู้ใช้งาน';
  const safePreparerName = (params.centralPreparerName || '').trim().slice(0, 120) || 'ชัยวัฒน์ โฉมศรี';
  const safeApproverName = (params.centralApproverName || '').trim().slice(0, 120) || 'คุณภาณุพล นฤสิงห์สำราญ';

  let allocatedSeq = safeSequence;
  let allocatedQuotationNumber = safeQuotationNumber;

  if (isUpdate) {
    const updatePayload: Record<string, unknown> = {
      quotationNumber: safeQuotationNumber,
      sequenceNumber: safeSequence,
      status: 'pending_approval',
      formData: cleanForm,
      updatedAt: serverTimestamp(),
    };
    if (isCentralOrSuperAdmin(profile.role)) {
      updatePayload.region = safeRegion;
    }
    try {
      await updateDoc(docRef, updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `quotations/${recordId}`);
    }
  } else {
    const isAdminCreator = isCentralOrSuperAdmin(profile.role);
    const knownLastSeq = Math.max(
      QUOTATION_COUNTER_BASELINE,
      Math.floor(params.minExistingLastSequence ?? safeSequence - 1)
    );

    const runAtomicCreate = async (): Promise<{ seq: number; docNo: string }> => {
      return runTransaction(db, async (tx) => {
        const counterRef = QUOTATION_COUNTER_DOC();
        const counterSnap = await tx.get(counterRef);

        let nextSeq: number;
        if (!counterSnap.exists()) {
          nextSeq = knownLastSeq + 1;
          tx.set(counterRef, {
            lastSequence: nextSeq,
            prefix: QUOTATION_COUNTER_PREFIX,
            updatedAt: serverTimestamp(),
            updatedByUid: fbUser.uid,
          });
        } else {
          const curLast = Number(counterSnap.data()?.lastSequence || QUOTATION_COUNTER_BASELINE);
          // Regional users must increment by exactly +1 to satisfy security rules; Central/Super Admin may jump ahead if behind existing records
          nextSeq = isAdminCreator ? Math.max(curLast, knownLastSeq) + 1 : curLast + 1;
          tx.update(counterRef, {
            lastSequence: nextSeq,
            updatedAt: serverTimestamp(),
            updatedByUid: fbUser.uid,
          });
        }

        const nextDocNo = formatGlobalQuotationNo(nextSeq);
        const atomicForm = {
          ...cleanForm,
          quotationNumber: nextDocNo,
        };

        tx.set(docRef, {
          id: recordId,
          quotationId: recordId,
          quotationNumber: nextDocNo,
          sequenceNumber: nextSeq,
          region: safeRegion,
          createdByUid: fbUser.uid,
          createdBy: fbUser.uid,
          createdByEmail: normalizeEmail(fbUser.email || ''),
          createdByName: safeCreatedByName,
          status: 'pending_approval' as const,
          formData: atomicForm,
          centralPreparerName: safePreparerName,
          centralApproverName: safeApproverName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return { seq: nextSeq, docNo: nextDocNo };
      });
    };

    try {
      const committed = await runAtomicCreate();
      allocatedSeq = committed.seq;
      allocatedQuotationNumber = committed.docNo;
    } catch (firstErr) {
      const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr || '');
      const isPermErr =
        firstMsg.includes('permission-denied') || firstMsg.includes('Missing or insufficient permissions');

      let finalErr: unknown = firstErr;
      if (isPermErr) {
        // Retry once after forcing an Auth ID token refresh in case claims/email_verified were stale
        try {
          await fbUser.getIdToken(true);
          const committed = await runAtomicCreate();
          allocatedSeq = committed.seq;
          allocatedQuotationNumber = committed.docNo;
          finalErr = null;
        } catch (retryErr) {
          finalErr = retryErr;
        }
      }

      if (finalErr) {
        const finalMsg = finalErr instanceof Error ? finalErr.message : String(finalErr || '');
        if (
          finalMsg.includes('permission-denied') ||
          finalMsg.includes('Missing or insufficient permissions')
        ) {
          const idOk = /^[a-zA-Z0-9_-]{1,128}$/.test(recordId);
          const uidOk = /^[a-zA-Z0-9_-]{1,128}$/.test(fbUser.uid);
          const badFields: string[] = [];
          if (!idOk) badFields.push(`id:${recordId}`);
          if (!uidOk) badFields.push(`uid:${fbUser.uid}`);
          if (!Number.isFinite(allocatedSeq) || allocatedSeq < 0) badFields.push(`seq:${String(allocatedSeq)}`);
          if (!allocatedQuotationNumber || allocatedQuotationNumber.length > 60) badFields.push(`qtNo:${allocatedQuotationNumber.length}`);
          if (!safeCreatedByName || safeCreatedByName.length > 160) badFields.push(`createdByName:${safeCreatedByName.length}`);
          if (normalizeEmail(fbUser.email).length > 160) badFields.push(`emailLen:${normalizeEmail(fbUser.email).length}`);
          if (Object.keys(cleanForm).length > 40) badFields.push(`fdKeys:${Object.keys(cleanForm).length}`);

          let diag = `op:create | path:quotations/${recordId} | email:${normalizeEmail(fbUser.email)} (${fbUser.emailVerified ? 'verified' : 'unverified'}) | targetRegion:${safeRegion} | clientRole:${profile.role} | clientStatus:${profile.status} | clientRegion:${profile.region}`;
          if (badFields.length > 0) {
            diag += ` | badFields:${badFields.join(',')}`;
          }
          try {
            const uSnap = await getDoc(doc(db, 'users', fbUser.uid));
            if (uSnap.exists()) {
              const ud = uSnap.data() || {};
              diag += ` | dbRole:${JSON.stringify(ud.role)} | dbStatus:${JSON.stringify(ud.status)} | dbRegion:${JSON.stringify(ud.region)} | dbRegionScope:${JSON.stringify(ud.regionScope)}`;
            } else {
              diag += ' | dbUserDoc:MISSING';
            }
          } catch {
            diag += ' | dbUserDoc:UNREADABLE';
          }
          console.error('Quotation create denied — full diagnostic:', {
            uid: fbUser.uid,
            diag,
            error: finalMsg,
          });
          throw new Error(
            `ไม่มีสิทธิ์ดำเนินการในส่วนนี้ (ถูกปฏิเสธโดย Firestore Security Rules) [${diag}]`
          );
        }
        handleFirestoreError(finalErr, OperationType.CREATE, `quotations/${recordId}`);
      }
    }
  }

  void logActivity({
    action: isUpdate ? 'UPDATE_QUOTATION' : 'CREATE_QUOTATION',
    module: 'quotations',
    targetId: recordId,
    region: thaiRegionToRbacRegion(safeRegion),
    details: `ส่งใบเสนอราคา ${allocatedQuotationNumber} (${cleanForm.hospitalName})`,
  });

  return {
    id: recordId,
    quotationNumber: allocatedQuotationNumber,
    sequenceNumber: allocatedSeq,
  };
}

export async function approveQuotationByCentral(params: {
  id: string;
  centralPreparerName: string;
  centralApproverName: string;
  approvedAtLabel: string;
  reviewNote?: string;
  formData?: QuotationStoredFormData;
}): Promise<void> {
  const fbUser = auth.currentUser;
  const profile = cachedRbacProfile;
  if (!fbUser || !fbUser.email || !profile || !isCentralOrSuperAdmin(profile.role)) {
    throw new Error('เฉพาะ Central Admin หรือ Super Admin ส่วนกลางเท่านั้นที่อนุมัติใบเสนอราคาได้');
  }

  const recordId = sanitizeHospitalDocId(params.id);
  const payload: Record<string, unknown> = {
    status: 'approved',
    centralPreparerName: params.centralPreparerName.trim().slice(0, 120) || 'ชัยวัฒน์ โฉมศรี',
    centralApproverName: params.centralApproverName.trim().slice(0, 120) || 'คุณภาณุพล นฤสิงห์สำราญ',
    approvedByEmail: normalizeEmail(fbUser.email),
    approvedByName: String(profile.name || fbUser.email).slice(0, 120),
    approvedAtLabel: params.approvedAtLabel.slice(0, 80),
    reviewNote: (params.reviewNote || '').trim().slice(0, 400),
    updatedAt: serverTimestamp(),
  };
  if (params.formData) {
    payload.formData = sanitizeQuotationFormData(params.formData);
  }

  try {
    await updateDoc(doc(db, 'quotations', recordId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `quotations/${recordId}`);
  }

  void logActivity({
    action: 'APPROVE_QUOTATION',
    module: 'quotations',
    targetId: recordId,
    region: 'central',
    details: `อนุมัติใบเสนอราคา ${recordId}`,
  });
}

export async function requestQuotationRevisionByCentral(params: {
  id: string;
  reviewNote: string;
}): Promise<void> {
  if (!cachedRbacProfile || !isCentralOrSuperAdmin(cachedRbacProfile.role)) {
    throw new Error('เฉพาะ Central Admin หรือ Super Admin ส่วนกลางเท่านั้นที่ส่งกลับแก้ไขได้');
  }
  const recordId = sanitizeHospitalDocId(params.id);
  try {
    await updateDoc(doc(db, 'quotations', recordId), {
      status: 'revision_requested',
      reviewNote: params.reviewNote.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `quotations/${recordId}`);
  }

  void logActivity({
    action: 'REVISE_QUOTATION',
    module: 'quotations',
    targetId: recordId,
    region: 'central',
    details: `ส่งกลับแก้ไขใบเสนอราคา ${recordId}: ${params.reviewNote.slice(0, 120)}`,
  });
}

// ============================================================================
// Hospitals Firestore Persistence (Zero Data Loss, Strict RBAC Region Rules)
// ============================================================================

export function sanitizeHospitalDocId(rawId: string, fallbackIndex = 0): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned.length > 0) return cleaned;
  return `hosp-${Date.now()}-${fallbackIndex}`;
}

function safeStr(v: unknown, maxLen: number, fallback = ''): string {
  const s = v === undefined || v === null ? fallback : String(v);
  return s.slice(0, maxLen);
}

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeThaiRegion(v: unknown): ThaiRegionName {
  const s = String(v || '');
  if (ALL_THAI_REGIONS.includes(s as ThaiRegionName)) {
    return s as ThaiRegionName;
  }
  return 'ภาคกลาง';
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out as T;
}

function sanitizeHospitalPayload(
  hospital: HospitalContract,
  docId: string,
  ownerUid: string,
  ownerEmail: string,
  createdAtValue: unknown
): Record<string, unknown> {
  const addr = hospital.address || {
    fullAddress: '',
    subdistrict: '-',
    district: '-',
    province: hospital.province || '',
    postalCode: '',
  };

  const docs = hospital.documents || ({} as HospitalContract['documents']);
  const qt = docs.qt || ({} as NonNullable<HospitalContract['documents']['qt']>);
  const po = docs.po || ({} as NonNullable<HospitalContract['documents']['po']>);
  const tor = docs.tor || ({} as NonNullable<HospitalContract['documents']['tor']>);
  const ca = docs.contractAgreement || ({} as NonNullable<HospitalContract['documents']['contractAgreement']>);

  const documentsObj: Record<string, unknown> = {
    qt: {
      docNumber: safeStr(qt.docNumber, 80),
      date: safeStr(qt.date, 40),
      amount: safeNum(qt.amount),
      title: safeStr(qt.title, 200),
      status: safeStr(qt.status, 40, 'รออนุมัติ'),
      approvedBy: safeStr(qt.approvedBy, 120),
      itemsCount: safeNum(qt.itemsCount, 1),
      unitPricePerTrip: safeNum(qt.unitPricePerTrip),
    },
    po: {
      docNumber: safeStr(po.docNumber, 80),
      date: safeStr(po.date, 40),
      amount: safeNum(po.amount),
      title: safeStr(po.title, 200),
      status: safeStr(po.status, 40, 'รอลงนาม'),
      disbursementPeriod: safeStr(po.disbursementPeriod, 80),
      paymentTerms: safeStr(po.paymentTerms, 120),
    },
    tor: {
      docNumber: safeStr(tor.docNumber, 80),
      version: safeStr(tor.version, 40, '1.0'),
      effectiveDate: safeStr(tor.effectiveDate, 40),
      scopeSummary: safeStr(tor.scopeSummary, 500),
      serviceRadiusKm: safeNum(tor.serviceRadiusKm),
      slaHours: safeNum(tor.slaHours),
      penaltyPerLateHour: safeNum(tor.penaltyPerLateHour),
    },
    contractAgreement: {
      contractNumber: safeStr(ca.contractNumber, 80),
      signedDate: safeStr(ca.signedDate, 40),
      effectiveStartDate: safeStr(ca.effectiveStartDate, 40),
      effectiveEndDate: safeStr(ca.effectiveEndDate, 40),
      stampDutyNumber: safeStr(ca.stampDutyNumber, 80),
    },
  };

  if (docs.memo) {
    documentsObj.memo = {
      docNumber: safeStr(docs.memo.docNumber, 80),
      date: safeStr(docs.memo.date, 40),
      subject: safeStr(docs.memo.subject, 240),
      department: safeStr(docs.memo.department, 120, 'ฝ่ายบริหารทั่วไป/งานพัสดุ'),
      amount: safeNum(docs.memo.amount),
      status: safeStr(docs.memo.status, 40, 'รอลงนาม'),
      approvedBy: safeStr(docs.memo.approvedBy, 120),
    };
  }

  const riskRaw = String(hospital.statusRisk || 'normal');
  const statusRisk =
    riskRaw === 'critical' || riskRaw === 'warning' || riskRaw === 'over_budget'
      ? riskRaw
      : 'normal';

  const base: Record<string, unknown> = {
    id: docId,
    ownerUid,
    ownerEmail,
    hcode: safeStr(hospital.hcode, 40),
    cusCode: safeStr(hospital.cusCode, 60),
    contractNumber: safeStr(hospital.contractNumber, 80),
    name: safeStr(hospital.name, 200, 'โรงพยาบาล').trim() || 'โรงพยาบาล',
    hospitalType: safeStr(hospital.hospitalType, 60),
    contractCategory: safeStr(hospital.contractCategory, 120),
    contractStartDate: safeStr(hospital.contractStartDate, 40),
    contractExpiryDate: safeStr(hospital.contractExpiryDate, 40),
    contractDuration: safeStr(hospital.contractDuration, 60),
    daysUntilExpiry: safeNum(hospital.daysUntilExpiry),
    contractStatus: safeStr(hospital.contractStatus, 60),
    province: safeStr(hospital.province, 80),
    region: safeThaiRegion(hospital.region),
    address: {
      fullAddress: safeStr(addr.fullAddress, 400),
      subdistrict: safeStr(addr.subdistrict, 100, '-'),
      district: safeStr(addr.district, 100, '-'),
      province: safeStr(addr.province, 80),
      postalCode: safeStr(addr.postalCode, 20),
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
    legalStatus: safeStr(hospital.legalStatus, 80),
    stampDutyStatus: safeStr(hospital.stampDutyStatus, 80),
    monthlyTransactions: safeNum(hospital.monthlyTransactions),
    lastUpdated: safeStr(hospital.lastUpdated, 80),
    documents: documentsObj,
    createdAt: createdAtValue,
    updatedAt: serverTimestamp(),
  };

  if (hospital.healthDistrict) base.healthDistrict = safeStr(hospital.healthDistrict, 60);
  if (hospital.contractBillingType === 'annual_budget' || hospital.contractBillingType === 'monthly_billing') {
    base.contractBillingType = hospital.contractBillingType;
  }
  if (hospital.fiscalYear === '2570') base.fiscalYear = '2570';
  if (
    hospital.procurementDocKind === 'contract' ||
    hospital.procurementDocKind === 'po' ||
    hospital.procurementDocKind === 'memo'
  ) {
    base.procurementDocKind = hospital.procurementDocKind;
  }
  if (typeof hospital.hasPendingChanges === 'boolean') base.hasPendingChanges = hospital.hasPendingChanges;
  if (hospital.pendingChangeId) base.pendingChangeId = safeStr(hospital.pendingChangeId, 128);
  if (
    hospital.serviceUsageStatus === 'active' ||
    hospital.serviceUsageStatus === 'non_active' ||
    hospital.serviceUsageStatus === 'cancelled'
  ) {
    base.serviceUsageStatus = hospital.serviceUsageStatus;
  }
  if (hospital.cancelledDate) base.cancelledDate = safeStr(hospital.cancelledDate, 40);
  if (hospital.cancelledReason) base.cancelledReason = safeStr(hospital.cancelledReason, 300);
  if (hospital.alertType) base.alertType = safeStr(hospital.alertType, 80);
  if (hospital.alertDescription) base.alertDescription = safeStr(hospital.alertDescription, 400);
  if (hospital.systemRecommendation) base.systemRecommendation = safeStr(hospital.systemRecommendation, 400);
  if (typeof hospital.hasBankGuarantee === 'boolean') base.hasBankGuarantee = hospital.hasBankGuarantee;

  if (hospital.stampPaymentEvidence) {
    base.stampPaymentEvidence = stripUndefined({
      paymentMethod: hospital.stampPaymentEvidence.paymentMethod,
      receiptOrSerialNumber: hospital.stampPaymentEvidence.receiptOrSerialNumber,
      paidAmount: hospital.stampPaymentEvidence.paidAmount,
      paidAt: hospital.stampPaymentEvidence.paidAt,
      paidBy: hospital.stampPaymentEvidence.paidBy,
      os9FileName: hospital.stampPaymentEvidence.os9FileName,
      os9FileDataUrl: hospital.stampPaymentEvidence.os9FileDataUrl,
      receiptFileName: hospital.stampPaymentEvidence.receiptFileName,
      receiptFileDataUrl: hospital.stampPaymentEvidence.receiptFileDataUrl,
      notes: hospital.stampPaymentEvidence.notes,
    });
  }

  if (hospital.bankGuarantee) {
    base.bankGuarantee = stripUndefined({
      bgNumber: hospital.bankGuarantee.bgNumber,
      bankName: hospital.bankGuarantee.bankName,
      guaranteeAmount: hospital.bankGuarantee.guaranteeAmount,
      guaranteePercent: hospital.bankGuarantee.guaranteePercent,
      invitationDocNumber: hospital.bankGuarantee.invitationDocNumber,
      issueDate: hospital.bankGuarantee.issueDate,
      expiryDate: hospital.bankGuarantee.expiryDate,
      status: hospital.bankGuarantee.status,
      fileName: hospital.bankGuarantee.fileName,
      fileSize: hospital.bankGuarantee.fileSize,
      fileUrl: hospital.bankGuarantee.fileUrl,
      uploadedAt: hospital.bankGuarantee.uploadedAt,
      uploadedBy: hospital.bankGuarantee.uploadedBy,
      notes: hospital.bankGuarantee.notes,
    });
  }

  if (Array.isArray(hospital.attachedFiles)) {
    base.attachedFiles = hospital.attachedFiles.slice(0, 50).map((f) => stripUndefined({ ...f }));
  }
  if (Array.isArray(hospital.monthlyBillings)) {
    base.monthlyBillings = hospital.monthlyBillings.slice(0, 200).map((b) => stripUndefined({ ...b }));
  }
  if (Array.isArray(hospital.auditLogs)) {
    base.auditLogs = hospital.auditLogs.slice(0, 100).map((l) => stripUndefined({ ...l }));
  }

  return base;
}

export function subscribeHospitals(
  _uid: string,
  canListAll: boolean,
  onData: (records: HospitalContract[]) => void,
  onError?: (errorMessage: string) => void
): () => void {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    onData([]);
    return () => {};
  }

  const profile = cachedRbacProfile;
  const isSuper = canListAll || profile?.role === 'super_admin';
  const allowedThaiRegions = profile
    ? getThaiRegionsForRbac(profile.role, profile.region)
    : ALL_THAI_REGIONS;

  const q = isSuper
    ? query(collection(db, 'hospitals'), limit(1500))
    : query(
        collection(db, 'hospitals'),
        where('region', 'in', allowedThaiRegions),
        limit(1500)
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: HospitalContract[] = snapshot.docs.map((d) => {
        const data = d.data() as unknown as HospitalContract;
        return {
          ...data,
          id: data.id || d.id,
          attachedFiles: Array.isArray(data.attachedFiles) ? data.attachedFiles : [],
          monthlyBillings: Array.isArray(data.monthlyBillings) ? data.monthlyBillings : [],
          auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs : [],
        };
      });
      records.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'th'));
      onData(records);
    },
    (error) => {
      const msg = formatFirestoreErrorThai(error);
      console.error('Hospitals subscription error:', error);
      onError?.(msg);
    }
  );
}

export async function saveSingleHospitalToFirestore(
  hospital: HospitalContract
): Promise<void> {
  const fbUser = auth.currentUser;
  const profile = cachedRbacProfile;
  if (!fbUser || !fbUser.email || !profile) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนบันทึกข้อมูล');
  }
  if (profile.role === 'viewer') {
    throw new Error('สิทธิ์ Viewer เป็นโหมดอ่านอย่างเดียว ไม่สามารถบันทึกข้อมูลได้');
  }

  const docId = sanitizeHospitalDocId(hospital.id);
  const docRef = doc(db, 'hospitals', docId);

  let existingData: DocumentData | null = null;
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) existingData = snap.data();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `hospitals/${docId}`);
  }

  const ownerUid = existingData?.ownerUid ? String(existingData.ownerUid) : fbUser.uid;
  const ownerEmail = existingData?.ownerEmail
    ? String(existingData.ownerEmail)
    : normalizeEmail(fbUser.email);
  const createdAtValue = existingData?.createdAt ?? serverTimestamp();

  const payload = sanitizeHospitalPayload(
    hospital,
    docId,
    ownerUid,
    ownerEmail,
    createdAtValue
  );

  try {
    await setDoc(docRef, payload);
  } catch (err) {
    handleFirestoreError(
      err,
      existingData ? OperationType.UPDATE : OperationType.CREATE,
      `hospitals/${docId}`
    );
  }

  void logActivity({
    action: existingData ? 'UPDATE_HOSPITAL' : 'CREATE_HOSPITAL',
    module: 'hospitals',
    targetId: docId,
    region: thaiRegionToRbacRegion(hospital.region),
    details: `${existingData ? 'แก้ไข' : 'เพิ่ม'}ข้อมูลโรงพยาบาล ${hospital.name}`,
  });
}

export async function saveHospitalsBatchToFirestore(
  hospitalsList: HospitalContract[],
  onProgress?: (saved: number, total: number) => void
): Promise<number> {
  const fbUser = auth.currentUser;
  const profile = cachedRbacProfile;
  if (!fbUser || !fbUser.email || !profile) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนบันทึกข้อมูล');
  }
  if (profile.role === 'viewer') {
    throw new Error('สิทธิ์ Viewer ไม่สามารถบันทึกข้อมูลได้');
  }
  if (hospitalsList.length === 0) return 0;

  // Force fresh ID token claims once before batch writes
  try {
    await fbUser.getIdToken(true);
  } catch {
    try {
      await fbUser.getIdToken();
    } catch {
      // proceed with current token if offline check fails transiently
    }
  }

  const dedupedMap = new Map<string, HospitalContract>();
  hospitalsList.forEach((hosp, idx) => {
    const docId = sanitizeHospitalDocId(hosp.id, idx);
    dedupedMap.set(docId, { ...hosp, id: docId });
  });
  const dedupedItems = Array.from(dedupedMap.values());

  const CHUNK_SIZE = 25;
  const currentEmail = normalizeEmail(fbUser.email);
  const validIdRegex = /^[a-zA-Z0-9_-]{1,128}$/;

  const buildPayload = (hosp: HospitalContract, existingData: DocumentData | null) => {
    const rawExistingUid = existingData?.ownerUid ? String(existingData.ownerUid) : '';
    const rawExistingEmail = existingData?.ownerEmail
      ? normalizeEmail(String(existingData.ownerEmail))
      : '';
    const ownerUid = validIdRegex.test(rawExistingUid) ? rawExistingUid : fbUser.uid;
    const ownerEmail = isValidEmailFormat(rawExistingEmail) ? rawExistingEmail : currentEmail;
    const createdAtValue =
      existingData?.createdAt instanceof Timestamp
        ? existingData.createdAt
        : serverTimestamp();
    return sanitizeHospitalPayload(hosp, hosp.id, ownerUid, ownerEmail, createdAtValue);
  };

  let savedCount = 0;

  for (let i = 0; i < dedupedItems.length; i += CHUNK_SIZE) {
    const chunk = dedupedItems.slice(i, i + CHUNK_SIZE);
    const existingSnaps = await Promise.all(
      chunk.map(async (hosp) => {
        const ref = doc(db, 'hospitals', hosp.id);
        try {
          return await getDoc(ref);
        } catch (firstErr) {
          try {
            return await getDoc(ref);
          } catch (secondErr) {
            if (profile.role === 'super_admin') {
              return null;
            }
            handleFirestoreError(secondErr ?? firstErr, OperationType.GET, `hospitals/${hosp.id}`);
          }
        }
      })
    );
    const batch = writeBatch(db);
    const preparedPayloads = chunk.map((hosp, idx) => {
      const snap = existingSnaps[idx];
      const existingData = snap && snap.exists() ? snap.data() : null;
      return buildPayload(hosp, existingData);
    });
    chunk.forEach((hosp, idx) => {
      batch.set(doc(db, 'hospitals', hosp.id), preparedPayloads[idx]);
    });
    try {
      await batch.commit();
      savedCount += chunk.length;
      onProgress?.(savedCount, dedupedItems.length);
    } catch (err) {
      const rawErr = err instanceof Error ? err.message : String(err || '');
      if (rawErr.includes('permission-denied') || rawErr.includes('Missing or insufficient permissions')) {
        // Inspect live Firestore user profile and isolate whether all docs or specific rows failed
        let roleDiag = `clientRole:${profile.role}, email:${currentEmail}, verified:${fbUser.emailVerified}`;
        try {
          const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
          if (userSnap.exists()) {
            const ud = userSnap.data() || {};
            roleDiag += `, dbRole:${String(ud.role ?? 'missing')}, dbStatus:${String(ud.status ?? 'missing')}, dbRegion:${String(ud.region ?? 'missing')}`;
          } else {
            roleDiag += ', dbUserDoc:MISSING';
          }
        } catch {
          roleDiag += ', dbUserDoc:UNREADABLE';
        }

        const failedItems: string[] = [];
        let firstFailReason = rawErr;
        for (let idx = 0; idx < chunk.length; idx++) {
          const hosp = chunk[idx];
          try {
            await setDoc(doc(db, 'hospitals', hosp.id), preparedPayloads[idx]);
            savedCount++;
          } catch (singleErr) {
            const seMsg = singleErr instanceof Error ? singleErr.message : String(singleErr || '');
            firstFailReason = seMsg;
            failedItems.push(`${hosp.name} (${hosp.id})`);
            console.error('Hospital import row rejected:', {
              id: hosp.id,
              name: hosp.name,
              region: hosp.region,
              roleDiag,
              error: seMsg,
              payload: preparedPayloads[idx],
            });
            // If the very first 2 rows fail identically, abort early rather than hammering Firestore
            if (failedItems.length >= 2 && savedCount === 0) {
              break;
            }
          }
        }

        if (failedItems.length > 0) {
          console.error('Batch hospital import permission diagnosis:', {
            savedCount,
            total: dedupedItems.length,
            failedSample: failedItems.slice(0, 5),
            roleDiag,
            firstFailReason,
          });
          throw new Error(
            `ไม่มีสิทธิ์ดำเนินการในส่วนนี้ (ถูกปฏิเสธโดย Firestore Security Rules) — บันทึกได้ ${savedCount}/${dedupedItems.length} แห่ง · แถวที่ติด: ${failedItems.slice(0, 3).join(', ')} [${roleDiag}]`
          );
        }
        onProgress?.(savedCount, dedupedItems.length);
        continue;
      }
      handleFirestoreError(err, OperationType.WRITE, 'hospitals');
    }
  }

  void logActivity({
    action: 'BATCH_SAVE_HOSPITALS',
    module: 'hospitals',
    targetId: `batch_${dedupedItems.length}`,
    region: profile.role === 'super_admin' ? 'central' : profile.region,
    details: `นำเข้า/บันทึกข้อมูลโรงพยาบาลจำนวน ${dedupedItems.length} แห่ง`,
  });

  return savedCount;
}

export async function deleteHospitalFromFirestore(hospitalId: string): Promise<void> {
  const profile = cachedRbacProfile;
  if (!profile || (profile.role !== 'super_admin' && profile.role !== 'regional_admin')) {
    throw new Error('คุณไม่มีสิทธิ์ลบข้อมูลโรงพยาบาล');
  }
  const docId = sanitizeHospitalDocId(hospitalId);
  try {
    await deleteDoc(doc(db, 'hospitals', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `hospitals/${docId}`);
  }

  void logActivity({
    action: 'DELETE_HOSPITAL',
    module: 'hospitals',
    targetId: docId,
    region: profile.role === 'super_admin' ? 'central' : profile.region,
    details: `ลบข้อมูลโรงพยาบาล ID: ${docId}`,
  });
}

export async function deleteAllHospitalsFromFirestore(
  hospitalIds: string[]
): Promise<void> {
  const profile = cachedRbacProfile;
  if (!profile || profile.role !== 'super_admin') {
    throw new Error('เฉพาะ Super Admin เท่านั้นที่ล้างข้อมูลทะเบียนทั้งหมดได้');
  }
  const CHUNK_SIZE = 250;
  for (let i = 0; i < hospitalIds.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    hospitalIds.slice(i, i + CHUNK_SIZE).forEach((rawId, idx) => {
      batch.delete(doc(db, 'hospitals', sanitizeHospitalDocId(rawId, idx)));
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'hospitals');
    }
  }

  void logActivity({
    action: 'CLEAR_HOSPITALS',
    module: 'hospitals',
    targetId: 'all',
    region: 'central',
    details: `ล้างข้อมูลโรงพยาบาลทั้งหมด ${hospitalIds.length} รายการ`,
  });
}
