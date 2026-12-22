import type { RoleConfig } from '../data/contractsData';

export type RbacRole = 'super_admin' | 'regional_admin' | 'regional_user' | 'viewer';

export type RbacRegion = 'central' | 'north' | 'isan' | 'south';

export type RbacUserStatus = 'active' | 'inactive';

export type ThaiRegionName =
  | 'ภาคกลาง'
  | 'ภาคเหนือ'
  | 'ภาคตะวันออกเฉียงเหนือ'
  | 'ภาคตะวันออก'
  | 'ภาคตะวันตก'
  | 'ภาคใต้';

export interface RbacUserProfile {
  uid: string;
  name: string;
  username?: string;
  email: string;
  phone?: string;
  role: RbacRole;
  region: RbacRegion;
  status: RbacUserStatus;
  createdAt?: string | null;
  updatedAt?: string | null;
  lastLoginAt?: string | null;
  displayName?: string;
  photoURL?: string;
  regionScope?: string;
}

export interface ActivityLogRecord {
  id: string;
  userId: string;
  userName: string;
  action: string;
  module: string;
  targetId: string;
  region: RbacRegion | 'all';
  details?: string;
  timestamp: string;
}

export type RegistrationRequestStatus = 'pending' | 'approved' | 'rejected';

export interface RegistrationRequestRecord {
  id: string;
  uid: string;
  name: string;
  username?: string;
  email: string;
  phone: string;
  employeeId: string;
  requestedRegion: RbacRegion;
  approvedRegion: RbacRegion | null;
  role: RbacRole | null;
  status: RegistrationRequestStatus;
  rejectionReason: string | null;
  createdAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

export interface AuthRegistrationGateState {
  status: RegistrationRequestStatus | 'suspended';
  email: string;
  emailVerified: boolean;
  request?: RegistrationRequestRecord | null;
  message?: string;
}

export const USERNAME_REGEX = /^[a-z0-9._-]{4,30}$/;

export function normalizeUsername(raw: string): string {
  return String(raw || '').trim().toLowerCase().replace(/^@+/, '');
}

export function validateUsernameThai(raw: string): string | null {
  const norm = normalizeUsername(raw);
  if (!norm) return 'กรุณากำหนด Username';
  if (norm.length < 4 || norm.length > 30) {
    return 'Username ต้องมีความยาว 4–30 ตัวอักษร';
  }
  if (!USERNAME_REGEX.test(norm)) {
    return 'Username ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษพิมพ์เล็ก (a-z), ตัวเลข (0-9), จุด (.), ขีดล่าง (_) และขีดกลาง (-)';
  }
  return null;
}

export const REGISTRATION_STATUS_LABELS: Record<
  RegistrationRequestStatus,
  { label: string; badgeClass: string; message: string }
> = {
  pending: {
    label: 'รอการอนุมัติ (Pending)',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    message: 'บัญชีของคุณอยู่ระหว่างการตรวจสอบและอนุมัติโดยทีมส่วนกลาง กรุณารอการแจ้งผลก่อนเข้าใช้งาน',
  },
  approved: {
    label: 'อนุมัติแล้ว (Approved)',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    message: 'บัญชีของคุณได้รับการอนุมัติแล้ว สามารถเข้าสู่ระบบได้',
  },
  rejected: {
    label: 'ไม่อนุมัติ (Rejected)',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    message: 'คำขอสมัครใช้งานของคุณไม่ได้รับการอนุมัติ กรุณาติดต่อผู้ดูแลระบบ',
  },
};

export const RBAC_ROLES: ReadonlyArray<RbacRole> = [
  'super_admin',
  'regional_admin',
  'regional_user',
  'viewer',
];

export const RBAC_REGIONS: ReadonlyArray<RbacRegion> = [
  'central',
  'north',
  'isan',
  'south',
];

export const RBAC_ROLE_LABELS: Record<RbacRole, { label: string; shortLabel: string; description: string; badgeClass: string }> = {
  super_admin: {
    label: 'Super Admin (ส่วนกลาง)',
    shortLabel: 'Super Admin',
    description: 'เข้าถึงทุกภูมิภาค จัดการผู้ใช้งาน สัญญา PO และดูประวัติทั้งหมด',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  regional_admin: {
    label: 'Regional Admin (ผู้ดูแลภูมิภาค)',
    shortLabel: 'Regional Admin',
    description: 'จัดการโรงพยาบาล สัญญา PO และ Export ข้อมูลในภูมิภาคที่รับผิดชอบ',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  regional_user: {
    label: 'Regional User (เจ้าหน้าที่ภูมิภาค)',
    shortLabel: 'Regional User',
    description: 'เพิ่มและแก้ไขข้อมูลโรงพยาบาล สัญญา และเอกสารในภูมิภาคของตน (ห้ามลบข้อมูลสำคัญ)',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  viewer: {
    label: 'Viewer (อ่านอย่างเดียว)',
    shortLabel: 'Viewer',
    description: 'ดูข้อมูล Dashboard รายงาน และทะเบียนในภูมิภาคที่ได้รับมอบหมายเท่านั้น',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export const RBAC_REGION_LABELS: Record<RbacRegion, { label: string; shortLabel: string; thaiRegions: ThaiRegionName[] }> = {
  central: {
    label: 'ส่วนกลาง (Central)',
    shortLabel: 'ส่วนกลาง',
    thaiRegions: ['ภาคกลาง', 'ภาคตะวันออก', 'ภาคตะวันตก'],
  },
  north: {
    label: 'ภาคเหนือ (North)',
    shortLabel: 'ภาคเหนือ',
    thaiRegions: ['ภาคเหนือ'],
  },
  isan: {
    label: 'ภาคตะวันออกเฉียงเหนือ (Northeastern)',
    shortLabel: 'ภาคอีสาน',
    thaiRegions: ['ภาคตะวันออกเฉียงเหนือ'],
  },
  south: {
    label: 'ภาคใต้ (South)',
    shortLabel: 'ภาคใต้',
    thaiRegions: ['ภาคใต้'],
  },
};

export const ALL_THAI_REGIONS: ThaiRegionName[] = [
  'ภาคกลาง',
  'ภาคเหนือ',
  'ภาคตะวันออกเฉียงเหนือ',
  'ภาคตะวันออก',
  'ภาคตะวันตก',
  'ภาคใต้',
];

export const BOOTSTRAPPED_SUPER_ADMIN_EMAILS: ReadonlyArray<string> = [
  'ronnakorn2558@gmail.com',
  'ronnakornbuntam@gmail.com',
];

export function isBootstrappedSuperAdminEmail(email?: string | null): boolean {
  const norm = String(email || '').trim().toLowerCase();
  return BOOTSTRAPPED_SUPER_ADMIN_EMAILS.includes(norm);
}

export function getThaiRegionsForRbac(role: RbacRole, region: RbacRegion): ThaiRegionName[] {
  if (role === 'super_admin') {
    return ALL_THAI_REGIONS;
  }
  return RBAC_REGION_LABELS[region]?.thaiRegions || ['ภาคกลาง'];
}

export function thaiRegionToRbacRegion(thaiRegion?: string | null): RbacRegion {
  if (thaiRegion === 'ภาคเหนือ') return 'north';
  if (thaiRegion === 'ภาคตะวันออกเฉียงเหนือ') return 'isan';
  if (thaiRegion === 'ภาคใต้') return 'south';
  return 'central';
}

export function getRbacPermissions(role: RbacRole) {
  return {
    isSuperAdmin: role === 'super_admin',
    canManageUsers: role === 'super_admin',
    canManageHospitals: role === 'super_admin' || role === 'regional_admin' || role === 'regional_user',
    canDeleteCriticalData: role === 'super_admin' || role === 'regional_admin',
    canImportExcel: role === 'super_admin',
    canExportData: role === 'super_admin' || role === 'regional_admin',
    canApproveRequests: role === 'super_admin',
    canViewAllRegions: role === 'super_admin',
    canViewAllLogs: role === 'super_admin',
    isReadOnly: role === 'viewer',
  };
}

/**
 * Build a RoleConfig compatible with all existing Health Rider dashboards & views.
 */
export function buildRoleConfigFromRbac(profile: RbacUserProfile): RoleConfig {
  const perms = getRbacPermissions(profile.role);
  const roleMeta = RBAC_ROLE_LABELS[profile.role];
  const regionMeta = RBAC_REGION_LABELS[profile.region];
  const allowedRegions = getThaiRegionsForRbac(profile.role, profile.region);

  const mappedRoleId =
    profile.role === 'super_admin'
      ? 'admin'
      : profile.region === 'north'
      ? 'am_north_only'
      : profile.region === 'isan'
      ? 'am_northeast'
      : profile.region === 'south'
      ? 'am_south_only'
      : 'am_central';

  return {
    id: mappedRoleId,
    name: perms.isSuperAdmin
      ? 'ส่วนกลาง (Super Admin)'
      : `${roleMeta.shortLabel} · ${regionMeta.shortLabel}`,
    badge: perms.isSuperAdmin
      ? 'Super Admin · ทุกภูมิภาค'
      : `${roleMeta.shortLabel} · ${regionMeta.shortLabel}`,
    tagline: perms.isSuperAdmin ? 'ทุกภูมิภาค' : regionMeta.shortLabel,
    description: roleMeta.description,
    tier: perms.isSuperAdmin ? 'TIER 1' : profile.role === 'regional_admin' ? 'TIER 2' : profile.role === 'regional_user' ? 'TIER 3' : 'READ ONLY',
    isCentralAdmin: perms.isSuperAdmin,
    allowedRegions,
    regionScope: perms.isSuperAdmin ? 'all' : allowedRegions[0],
    amName: profile.name || profile.email.split('@')[0],
    canEditRestrictedFields: perms.isSuperAdmin,
    canExport: perms.canExportData,
    canImport: perms.canImportExcel,
    canApproveBudget: perms.canApproveRequests,
  };
}
