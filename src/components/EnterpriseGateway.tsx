import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ShieldCheck,
  AlertOctagon,
  CheckCircle2,
  LogOut,
  Loader2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  KeyRound,
  UserCheck,
  MapPin,
  Clock,
  UserPlus,
  Phone,
  RefreshCw,
  Send,
  XCircle,
  User,
  ChevronUp,
  ChevronDown,
  AtSign,
} from 'lucide-react';
import {
  signInWithEmailPassword,
  signInWithGoogleAccount,
  sendPasswordReset,
  registerFirstTimeAccount,
  registerGoogleFirstTimeAccount,
  resendVerificationEmailForCurrentUser,
  refreshCurrentAuthStatus,
  signOutUser,
  updateMySalesRepPhone,
} from '../firebase';
import {
  RbacUserProfile,
  RbacRegion,
  AuthRegistrationGateState,
  RBAC_ROLE_LABELS,
  RBAC_REGION_LABELS,
  RBAC_REGIONS,
  REGISTRATION_STATUS_LABELS,
  isCentralOrSuperAdmin,
  normalizeUsername,
  validateUsernameThai,
  USERNAME_REGEX,
} from '../types/rbac';

interface EnterpriseGatewayProps {
  onAuthSuccess: (profile: RbacUserProfile) => void;
  onGateStateChange?: (gateState: AuthRegistrationGateState | null) => void;
  gateState?: AuthRegistrationGateState | null;
  initialError?: string | null;
  isAuthenticatedView?: boolean;
  userProfile?: RbacUserProfile | null;
  onUserProfileUpdate?: (profile: RbacUserProfile) => void;
  onLogout?: () => void;
  onOpenUserManagement?: () => void;
}

function formatThaiDateTime(iso?: string | null): string {
  if (!iso) return 'ยังไม่เคยเข้าสู่ระบบ';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

const REGISTER_REGION_CARDS: Array<{ id: RbacRegion; title: string; subtitle: string }> = [
  { id: 'central', title: 'ส่วนกลาง (Central)', subtitle: 'ภาคกลาง · ตะวันออก · ตะวันตก' },
  { id: 'north', title: 'ภาคเหนือ (North)', subtitle: 'โรงพยาบาลพื้นที่ภาคเหนือ' },
  { id: 'isan', title: 'ภาคตะวันออกเฉียงเหนือ (Northeast)', subtitle: 'พื้นที่ภาคอีสาน' },
  { id: 'south', title: 'ภาคใต้ (South)', subtitle: 'โรงพยาบาลพื้นที่ภาคใต้' },
];

export const EnterpriseGateway: React.FC<EnterpriseGatewayProps> = ({
  onAuthSuccess,
  onGateStateChange,
  gateState = null,
  initialError = null,
  isAuthenticatedView = false,
  userProfile,
  onUserProfileUpdate,
  onLogout,
  onOpenUserManagement,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [emailInput, setEmailInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(initialError);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState<boolean>(false);
  const [isSendingReset, setIsSendingReset] = useState<boolean>(false);

  // Registration Form state
  const [regName, setRegName] = useState<string>('');
  const [regUsername, setRegUsername] = useState<string>('');
  const [regEmail, setRegEmail] = useState<string>('');
  const [regPhone, setRegPhone] = useState<string>('');
  const [regRegion, setRegRegion] = useState<RbacRegion>('central');
  const [regPassword, setRegPassword] = useState<string>('');
  const [regConfirmPassword, setRegConfirmPassword] = useState<string>('');
  const [showRegPassword, setShowRegPassword] = useState<boolean>(false);

  // Status page action states
  const [isRefreshingStatus, setIsRefreshingStatus] = useState<boolean>(false);
  const [isResendingVerify, setIsResendingVerify] = useState<boolean>(false);

  // Google First-Time Registration Form state
  const [googleRegName, setGoogleRegName] = useState<string>(gateState?.displayName || '');
  const [googleRegDepartment, setGoogleRegDepartment] = useState<string>('');
  const [googleRegRegion, setGoogleRegRegion] = useState<RbacRegion>('central');
  const [googleRegPhone, setGoogleRegPhone] = useState<string>('');

  useEffect(() => {
    if (gateState?.status === 'needs_registration' && gateState.displayName) {
      setGoogleRegName((prev) => prev || gateState.displayName || '');
    }
  }, [gateState?.status, gateState?.displayName]);

  // Authenticated sales rep phone editor
  const [salesPhoneInput, setSalesPhoneInput] = useState<string>(userProfile?.phone || '');
  const [isSavingSalesPhone, setIsSavingSalesPhone] = useState<boolean>(false);

  useEffect(() => {
    setSalesPhoneInput(userProfile?.phone || '');
  }, [userProfile?.phone]);

  // Registration form scroll controls
  const regScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState<boolean>(false);
  const [canScrollDown, setCanScrollDown] = useState<boolean>(false);

  const updateRegScrollState = useCallback(() => {
    const el = regScrollRef.current;
    if (!el) {
      setCanScrollUp(false);
      setCanScrollDown(false);
      return;
    }
    setCanScrollUp(el.scrollTop > 4);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  }, []);

  useEffect(() => {
    if (mode !== 'register') return;
    const el = regScrollRef.current;
    if (!el) return;
    updateRegScrollState();
    const ro = new ResizeObserver(() => updateRegScrollState());
    ro.observe(el);
    window.addEventListener('resize', updateRegScrollState);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateRegScrollState);
    };
  }, [mode, updateRegScrollState]);

  const scrollRegForm = (direction: 'up' | 'down') => {
    const el = regScrollRef.current;
    if (!el) return;
    if (direction === 'up') {
      el.scrollBy({ top: -240, behavior: 'smooth' });
    } else {
      el.scrollBy({ top: 240, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (initialError) setAuthError(initialError);
  }, [initialError]);

  const handleSaveSalesPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    setAuthError(null);
    setInfoMessage(null);
    const cleaned = salesPhoneInput.trim();
    if (!cleaned) {
      setAuthError('กรุณากรอกเบอร์โทรศัพท์ผู้แทนขาย');
      return;
    }
    setIsSavingSalesPhone(true);
    try {
      const savedPhone = await updateMySalesRepPhone(userProfile.uid, cleaned);
      setSalesPhoneInput(savedPhone);
      onUserProfileUpdate?.({ ...userProfile, phone: savedPhone });
      setInfoMessage('บันทึกเบอร์โทรศัพท์ผู้แทนขายเรียบร้อยแล้ว — ระบบจะนำไปกรอกอัตโนมัติในใบเสนอราคาและโรงพยาบาลใหม่');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกเบอร์โทรศัพท์ได้');
    } finally {
      setIsSavingSalesPhone(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setInfoMessage(null);
    setIsSubmitting(true);
    try {
      const result = await signInWithEmailPassword(emailInput, passwordInput);
      if (result.profile) {
        onAuthSuccess(result.profile);
      } else if (result.gateState) {
        onGateStateChange?.(result.gateState);
        if (result.errorMessage) setAuthError(result.errorMessage);
      } else if (result.errorMessage) {
        setAuthError(result.errorMessage);
      }
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error ? error.message : 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setInfoMessage(null);

    const normalizedRegUsername = normalizeUsername(regUsername);
    const usernameErr = validateUsernameThai(normalizedRegUsername);
    if (usernameErr) {
      setAuthError(usernameErr);
      return;
    }
    const normalizedRegEmail = regEmail.trim().toLowerCase();
    if (!normalizedRegEmail.endsWith('@gmail.com')) {
      setAuthError('กรุณาใช้อีเมล @gmail.com ในการสมัครใช้งานเท่านั้น');
      return;
    }
    const letterCount = (regPassword.match(/[A-Za-z]/g) || []).length;
    if (regPassword.length < 8) {
      setAuthError('รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร');
      return;
    }
    if (letterCount < 3) {
      setAuthError('รหัสผ่านต้องมีตัวอักษรภาษาอังกฤษอย่างน้อย 3 ตัว');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setAuthError('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง');
      return;
    }

    setIsSubmitting(true);
    try {
      const nextGate = await registerFirstTimeAccount({
        name: regName,
        username: normalizedRegUsername,
        email: normalizedRegEmail,
        phone: regPhone,
        requestedRegion: regRegion,
        password: regPassword,
      });
      setRegPassword('');
      setRegConfirmPassword('');
      onGateStateChange?.(nextGate);
      setInfoMessage('ส่งคำขอสมัครใช้งานเรียบร้อยแล้ว และระบบได้ส่งอีเมลยืนยันตัวตนไปยัง Gmail ของคุณแล้ว');
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error ? error.message : 'ไม่สามารถส่งคำขอสมัครใช้งานได้'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setInfoMessage(null);
    setIsSubmitting(true);
    try {
      const nextGate = await registerGoogleFirstTimeAccount({
        name: googleRegName,
        department: googleRegDepartment,
        requestedRegion: googleRegRegion,
        phone: googleRegPhone,
      });
      onGateStateChange?.(nextGate);
      setInfoMessage('ส่งคำขอลงทะเบียนเรียบร้อยแล้ว กรุณารอ Super Admin อนุมัติก่อนเข้าใช้งานระบบ');
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error ? error.message : 'ไม่สามารถส่งคำขอลงทะเบียนได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setInfoMessage(null);
    setIsGoogleLoading(true);
    try {
      const result = await signInWithGoogleAccount();
      if (result.profile) {
        onAuthSuccess(result.profile);
      } else if (result.gateState) {
        onGateStateChange?.(result.gateState);
        if (result.errorMessage) setAuthError(result.errorMessage);
      } else if (result.errorMessage) {
        setAuthError(result.errorMessage);
      }
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error ? error.message : 'ไม่สามารถเข้าสู่ระบบด้วย Google ได้'
      );
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setInfoMessage(null);
    setIsSendingReset(true);
    try {
      await sendPasswordReset(emailInput);
      setInfoMessage(
        `ส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปยังอีเมล ${emailInput.trim()} เรียบร้อยแล้ว กรุณาตรวจสอบกล่องจดหมาย (รวมถึงโฟลเดอร์สแปม)`
      );
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error ? error.message : 'ไม่สามารถส่งอีเมลรีเซ็ตรหัสผ่านได้'
      );
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleAuthenticatedPasswordReset = async () => {
    if (!userProfile?.email) return;
    setAuthError(null);
    setInfoMessage(null);
    setIsSendingReset(true);
    try {
      await sendPasswordReset(userProfile.email);
      setInfoMessage(
        `ส่งลิงก์เปลี่ยนรหัสผ่านไปยัง ${userProfile.email} เรียบร้อยแล้ว`
      );
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error ? error.message : 'ไม่สามารถส่งอีเมลรีเซ็ตรหัสผ่านได้'
      );
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleResendVerification = async () => {
    setAuthError(null);
    setInfoMessage(null);
    setIsResendingVerify(true);
    try {
      await resendVerificationEmailForCurrentUser();
      setInfoMessage('ส่งอีเมลยืนยันตัวตนอีกครั้งเรียบร้อยแล้ว กรุณาตรวจสอบกล่องจดหมายของคุณ');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ไม่สามารถส่งอีเมลยืนยันได้');
    } finally {
      setIsResendingVerify(false);
    }
  };

  const handleRefreshStatus = async () => {
    setAuthError(null);
    setInfoMessage(null);
    setIsRefreshingStatus(true);
    try {
      const result = await refreshCurrentAuthStatus();
      if (result.profile) {
        onGateStateChange?.(null);
        onAuthSuccess(result.profile);
      } else if (result.gateState) {
        onGateStateChange?.(result.gateState);
        setInfoMessage('อัปเดตสถานะล่าสุดเรียบร้อยแล้ว');
      } else {
        onGateStateChange?.(null);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ไม่สามารถตรวจสอบสถานะล่าสุดได้');
    } finally {
      setIsRefreshingStatus(false);
    }
  };

  const handleBackToLogin = async () => {
    setAuthError(null);
    setInfoMessage(null);
    try {
      await signOutUser();
    } catch {
      // ignore
    }
    onGateStateChange?.(null);
    setMode('login');
  };

  // =========================================================================
  // AUTHENTICATED VIEW (Settings / My Account)
  // =========================================================================
  if (isAuthenticatedView && userProfile) {
    const roleMeta = RBAC_ROLE_LABELS[userProfile.role];
    const regionMeta = RBAC_REGION_LABELS[userProfile.region];

    return (
      <div className="w-full space-y-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center text-lg font-bold shrink-0">
              {(userProfile.name || userProfile.email).charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 truncate">{userProfile.name}</h2>
              <p className="text-xs text-slate-500 font-mono truncate">{userProfile.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {userProfile.role === 'super_admin' && onOpenUserManagement && (
              <button
                type="button"
                onClick={onOpenUserManagement}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>จัดการผู้ใช้งาน</span>
              </button>
            )}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ออกจากระบบ</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <UserCheck className="w-3.5 h-3.5 text-sky-600" />
              <span>บทบาทและสิทธิ์ (Role)</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2.5 py-1 rounded-md border text-xs font-bold ${roleMeta.badgeClass}`}>
                {roleMeta.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
              {roleMeta.description}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <MapPin className="w-3.5 h-3.5 text-sky-600" />
              <span>ทีม / ภูมิภาคที่ได้รับมอบหมาย</span>
            </div>
            <div className="text-sm font-bold text-slate-900">
              {isCentralOrSuperAdmin(userProfile.role) ? 'ทุกภูมิภาค (All Regions)' : regionMeta.label}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {isCentralOrSuperAdmin(userProfile.role)
                ? 'สามารถเข้าถึง ภาคกลาง เหนือ ตะวันออกเฉียงเหนือ ตะวันออก ตะวันตก และใต้'
                : `ครอบคลุมพื้นที่: ${regionMeta.thaiRegions.join(', ')}`}
            </p>
            {userProfile.department && (
              <p className="text-[11px] text-slate-600 pt-0.5">
                หน่วยงาน/ทีม: <strong className="text-slate-800">{userProfile.department}</strong>
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <div>
              <div className="text-[11px] text-slate-500">เข้าสู่ระบบล่าสุด</div>
              <div className="font-semibold text-slate-800">{formatThaiDateTime(userProfile.lastLoginAt)}</div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              <div>
                <div className="text-[11px] text-slate-500">สถานะบัญชี</div>
                <div className="font-semibold text-emerald-700">อนุมัติแล้ว / ใช้งานปกติ</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleAuthenticatedPasswordReset}
              disabled={isSendingReset}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {isSendingReset ? <Loader2 className="w-3 h-3 animate-spin" /> : <KeyRound className="w-3 h-3" />}
              <span>เปลี่ยนรหัสผ่าน</span>
            </button>
          </div>
        </div>

        {/* Sales Representative Profile Card */}
        <form
          onSubmit={handleSaveSalesPhone}
          className="p-4 rounded-xl bg-teal-50/50 border border-teal-200 space-y-3"
        >
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                ข้อมูลผู้แทนขายประจำตัว (Auto-fill ใบเสนอราคา &amp; เพิ่มโรงพยาบาล)
              </h3>
              <p className="text-[11px] text-slate-600">
                ระบบจะนำชื่อ เบอร์โทรศัพท์ และอีเมลนี้ไปกรอกในใบเสนอราคาและแบบฟอร์มโรงพยาบาลใหม่อัตโนมัติ
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="text-[11px] text-slate-500">ชื่อผู้แทนขาย</div>
              <div className="font-semibold text-slate-900 mt-0.5">{userProfile.name}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-slate-200">
              <div className="text-[11px] text-slate-500">อีเมลผู้แทนขาย</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5 truncate">{userProfile.email}</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-slate-700">
              เบอร์โทรศัพท์ผู้แทนขาย
            </label>
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <div className="relative flex-1 min-w-[200px]">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  value={salesPhoneInput}
                  onChange={(e) => setSalesPhoneInput(e.target.value)}
                  placeholder="เช่น 081-234-5678"
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono focus:outline-teal-600"
                />
              </div>
              <button
                type="submit"
                disabled={isSavingSalesPhone}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 shrink-0"
              >
                {isSavingSalesPhone ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>บันทึกเบอร์โทร</span>
              </button>
            </div>
          </div>
        </form>

        {authError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
            <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}
        {infoMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{infoMessage}</span>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-100 text-[11px] text-sky-900 leading-relaxed">
          <strong className="font-semibold">ความปลอดภัยของสิทธิ์การใช้งาน:</strong>{' '}
          บทบาท (Role) ทีมภูมิภาค และสถานะบัญชี ถูกควบคุมโดย Super Admin และบังคับใช้ผ่าน Firestore Security Rules
          ผู้ใช้งานไม่สามารถปรับเปลี่ยนสิทธิ์ของตนเองได้
        </div>
      </div>
    );
  }

  // =========================================================================
  // FIRST-TIME GOOGLE LOGIN REGISTRATION FORM
  // =========================================================================
  if (gateState?.status === 'needs_registration') {
    return (
      <form onSubmit={handleGoogleRegistrationSubmit} className="w-full space-y-4">
        <div className="flex flex-col items-center text-center gap-2 pb-3 border-b border-slate-100">
          <img
            src="/assets/aistudio/local_life_logo_transparent.png"
            alt="Local Life Platform Co., Ltd."
            referrerPolicy="no-referrer"
            className="h-9 w-auto object-contain"
          />
          <h1 className="text-lg font-bold text-slate-900">ลงทะเบียนเข้าใช้งานครั้งแรก</h1>
          <p className="text-xs text-slate-500">
            กรอกข้อมูลทีมและภูมิภาคเพื่อส่งคำขออนุมัติไปยัง Super Admin ก่อนเข้าใช้งานระบบ
          </p>
        </div>

        {authError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
            <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              ชื่อ-นามสกุล <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={googleRegName}
              onChange={(e) => setGoogleRegName(e.target.value)}
              placeholder="เช่น สมชาย ใจดี"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-sky-600"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Email (ดึงจากบัญชี Google อัตโนมัติ)
            </label>
            <input
              type="email"
              disabled
              value={gateState.email}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 font-mono"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              หน่วยงาน / ทีม <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={googleRegDepartment}
              onChange={(e) => setGoogleRegDepartment(e.target.value)}
              placeholder="เช่น ทีมขายโรงพยาบาลภาคเหนือ / ส่วนกลาง"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-sky-600"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">
              ภูมิภาคที่สังกัด <span className="text-rose-600">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {REGISTER_REGION_CARDS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setGoogleRegRegion(card.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    googleRegRegion === card.id
                      ? 'border-sky-600 bg-sky-50 text-sky-900 ring-1 ring-sky-500/30'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                  }`}
                >
                  <div className="font-bold text-xs">{card.title}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{card.subtitle}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              เบอร์ติดต่อ <span className="text-rose-600">*</span>
            </label>
            <input
              type="tel"
              required
              value={googleRegPhone}
              onChange={(e) => setGoogleRegPhone(e.target.value)}
              placeholder="เช่น 081-234-5678"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            <span>ส่งคำขอสมัครใช้งาน (รอการอนุมัติ)</span>
          </button>
          <button
            type="button"
            onClick={handleBackToLogin}
            className="w-full py-2 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ยกเลิกและกลับไปหน้าเข้าสู่ระบบ</span>
          </button>
        </div>
      </form>
    );
  }

  // =========================================================================
  // REGISTRATION STATUS PAGE (Pending / Approved / Rejected / Suspended)
  // =========================================================================
  if (gateState) {
    const isPending = gateState.status === 'pending';
    const isApproved = gateState.status === 'approved';
    const isRejected = gateState.status === 'rejected';
    const isSuspended = gateState.status === 'suspended';
    const req = gateState.request;

    const statusMeta =
      gateState.status !== 'suspended'
        ? REGISTRATION_STATUS_LABELS[gateState.status]
        : null;

    return (
      <div className="w-full space-y-5">
        <div className="flex flex-col items-center text-center gap-2.5 pb-4 border-b border-slate-100">
          <img
            src="/assets/aistudio/local_life_logo_transparent.png"
            alt="Local Life Platform Co., Ltd."
            referrerPolicy="no-referrer"
            className="h-9 w-auto object-contain"
          />
          <h1 className="text-lg font-bold text-slate-900">สถานะคำขอใช้งานระบบ</h1>
        </div>

        {/* Status Banner */}
        <div
          className={`p-5 rounded-2xl border text-center space-y-2.5 ${
            isPending
              ? 'bg-amber-50/80 border-amber-200 text-amber-900'
              : isApproved
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
              : 'bg-rose-50/80 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex justify-center">
            {isPending && <Clock className="w-10 h-10 text-amber-600" />}
            {isApproved && <CheckCircle2 className="w-10 h-10 text-emerald-600" />}
            {(isRejected || isSuspended) && <XCircle className="w-10 h-10 text-rose-600" />}
          </div>
          <div className="text-base font-bold">
            {isSuspended
              ? 'บัญชีถูกระงับการใช้งาน (Suspended)'
              : statusMeta?.label}
          </div>
          <p className="text-xs leading-relaxed">
            {isSuspended
              ? gateState.message || 'บัญชีผู้ใช้งานนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบส่วนกลาง'
              : statusMeta?.message}
          </p>
        </div>

        {/* Request Details */}
        {req && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">ชื่อผู้สมัคร:</span>
              <span className="font-bold text-slate-900">{req.name}</span>
            </div>
            {req.username && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Username:</span>
                <span className="font-mono font-semibold text-sky-700">@{req.username}</span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">อีเมล:</span>
              <span className="font-mono text-slate-800">{req.email}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">ภูมิภาคที่ร้องขอ:</span>
              <span className="font-semibold text-sky-800">
                {RBAC_REGION_LABELS[req.requestedRegion]?.label || req.requestedRegion}
              </span>
            </div>
            {req.department && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">หน่วยงาน / ทีม:</span>
                <span className="font-semibold text-slate-800">{req.department}</span>
              </div>
            )}
            {req.createdAt && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">วันที่ส่งคำขอ:</span>
                <span className="font-mono text-slate-700">{formatThaiDateTime(req.createdAt)}</span>
              </div>
            )}
            {isRejected && req.rejectionReason && (
              <div className="pt-2 mt-2 border-t border-slate-200 text-left">
                <div className="text-[11px] font-semibold text-rose-700">เหตุผลการไม่อนุมัติ:</div>
                <div className="text-xs text-rose-800 mt-0.5">{req.rejectionReason}</div>
              </div>
            )}
          </div>
        )}

        {/* Email Verification Status (Pending/Rejected only) */}
        {isPending && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 flex-wrap ${
              gateState.emailVerified
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {gateState.emailVerified ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Mail className="w-4 h-4 text-sky-600 shrink-0" />
              )}
              <span className="leading-snug">
                {gateState.emailVerified
                  ? 'ยืนยันอีเมลเรียบร้อยแล้ว'
                  : 'กรุณากดลิงก์ยืนยันใน Gmail ของคุณ'}
              </span>
            </div>
            {!gateState.emailVerified && (
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={isResendingVerify}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-sky-300 text-sky-800 text-[11px] font-semibold hover:bg-sky-100 cursor-pointer disabled:opacity-60 shrink-0"
              >
                {isResendingVerify ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                <span>ส่งอีกครั้ง</span>
              </button>
            )}
          </div>
        )}

        {authError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
            <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        {infoMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{infoMessage}</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {(isPending || isApproved) && (
            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={isRefreshingStatus}
              className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isRefreshingStatus ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>{isApproved ? 'เข้าสู่ระบบ Dashboard' : 'ตรวจสอบสถานะล่าสุด'}</span>
            </button>
          )}
          {(isPending || isRejected) && req && (
            <button
              type="button"
              onClick={async () => {
                setRegName(req.name || '');
                setRegUsername(req.username || '');
                setRegEmail(req.email || '');
                setRegPhone(req.phone || '');
                setRegRegion(req.requestedRegion || 'central');
                setAuthError(null);
                setInfoMessage('กรอกข้อมูลและรหัสผ่านเดิมเพื่อส่งคำขอสมัครใหม่ได้ทันที');
                try {
                  await signOutUser();
                } catch {
                  // ignore sign-out error
                }
                onGateStateChange?.(null);
                setMode('register');
              }}
              className="w-full py-2.5 px-4 bg-white hover:bg-sky-50 border border-sky-300 text-sky-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>สมัครใหม่ / แก้ไขคำขอด้วยอีเมลนี้</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleBackToLogin}
            className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>กลับไปหน้าเข้าสู่ระบบ</span>
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // UNAUTHENTICATED VIEW (Login / First-Time Register / Forgot Password)
  // =========================================================================
  return (
    <div className="w-full space-y-5">
      {/* Brand Header */}
      <div className="flex flex-col items-center text-center gap-2 pb-4 border-b border-slate-100">
        <img
          src="/assets/aistudio/local_life_logo_transparent.png"
          alt="Local Life Platform Co., Ltd."
          referrerPolicy="no-referrer"
          className="h-10 w-auto object-contain"
        />
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Health Rider WebApp
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ระบบบริหารสัญญาโรงพยาบาลและสิทธิ์การเข้าถึงระดับองค์กร
          </p>
        </div>
      </div>

      {/* Two Primary Mode Buttons */}
      {mode !== 'forgot' && (
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setAuthError(null);
              setInfoMessage(null);
            }}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>เข้าสู่ระบบ (Login)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setAuthError(null);
              setInfoMessage(null);
            }}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>สมัครใช้งานครั้งแรก</span>
          </button>
        </div>
      )}

      {authError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 space-y-2">
          <div className="flex items-start gap-2">
            <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{authError}</span>
          </div>
          {authError.includes('Email/Password') && authError.includes('Firebase Console') && (
            <div className="ml-6 p-2.5 rounded-lg bg-white/80 border border-rose-200/80 text-[11px] text-slate-700 space-y-1">
              <div className="font-bold text-slate-900">วิธีเปิดใช้งานสำหรับผู้ดูแลระบบ:</div>
              <ol className="list-decimal list-inside space-y-0.5">
                <li>เปิด Firebase Console → เลือกโปรเจกต์ <strong className="font-mono">sonic-benefit-x4cnq</strong></li>
                <li>ไปที่เมนู <strong>Authentication → Sign-in method</strong></li>
                <li>กดเลือก <strong>Email/Password</strong> → เปิด <strong>Enable</strong> → กด <strong>Save</strong></li>
              </ol>
              <div className="text-[10px] text-slate-500 pt-0.5">
                * ระหว่างรอเปิดใช้งาน ผู้ดูแลที่ผูกบัญชี Google ไว้แล้วสามารถกด “เข้าสู่ระบบด้วย Google” ด้านล่างได้
              </div>
            </div>
          )}
        </div>
      )}

      {infoMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{infoMessage}</span>
        </div>
      )}

      {/* ---------------- LOGIN FORM ---------------- */}
      {mode === 'login' && (
        <form onSubmit={handleLoginSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="hr-login-email" className="block text-xs font-semibold text-slate-700">
              อีเมล (Email)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="hr-login-email"
                type="email"
                autoComplete="email"
                required
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (authError) setAuthError(null);
                }}
                placeholder="name@company.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="hr-login-password" className="block text-xs font-semibold text-slate-700">
                รหัสผ่าน (Password)
              </label>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setAuthError(null);
                  setInfoMessage(null);
                }}
                className="text-xs font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
              >
                ลืมรหัสผ่าน?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="hr-login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  if (authError) setAuthError(null);
                }}
                placeholder="กรอกรหัสผ่านของคุณ"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="p-1 text-slate-400 hover:text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || isGoogleLoading}
            className="w-full py-3 px-4 bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>กำลังตรวจสอบบัญชีและสิทธิ์...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>เข้าสู่ระบบ</span>
              </>
            )}
          </button>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-[11px]">
              <span className="bg-white px-2.5 text-slate-400">
                หรือเข้าสู่ระบบ / ลงทะเบียนครั้งแรกด้วย Google
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isSubmitting || isGoogleLoading}
            className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {isGoogleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            )}
            <span>เข้าสู่ระบบด้วย Google</span>
          </button>
        </form>
      )}

      {/* ---------------- FIRST-TIME REGISTRATION FORM ---------------- */}
      {mode === 'register' && (
        <form onSubmit={handleRegisterSubmit} className="space-y-3">
          {/* Scroll navigation bar */}
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-medium text-slate-500">
              กรอกข้อมูล 1–3 ให้ครบถ้วน
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollRegForm('up')}
                disabled={!canScrollUp}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                aria-label="เลื่อนขึ้น"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>เลื่อนขึ้น</span>
              </button>
              <button
                type="button"
                onClick={() => scrollRegForm('down')}
                disabled={!canScrollDown}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                aria-label="เลื่อนลง"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>เลื่อนลง</span>
              </button>
            </div>
          </div>

          <div
            ref={regScrollRef}
            onScroll={updateRegScrollState}
            className="max-h-[50vh] overflow-y-auto pr-1.5 space-y-4 scroll-smooth"
          >
            {/* Section 1: Personal Info */}
            <div className="space-y-3">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-sky-600" />
                <span>1. ข้อมูลส่วนบุคคล</span>
              </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ชื่อ-นามสกุล <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="เช่น สมชาย ใจดี"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Username เฉพาะ (ไม่ซ้ำกับผู้อื่น) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={30}
                  value={regUsername}
                  onChange={(e) => setRegUsername(normalizeUsername(e.target.value))}
                  placeholder="เช่น somchai.hr"
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 font-mono text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>
              <p
                className={`text-[10px] mt-1 ${
                  regUsername
                    ? USERNAME_REGEX.test(regUsername)
                      ? 'text-emerald-700 font-semibold'
                      : 'text-rose-600'
                    : 'text-slate-500'
                }`}
              >
                {regUsername && USERNAME_REGEX.test(regUsername)
                  ? `✓ รูปแบบถูกต้อง (@${regUsername}) — ระบบจะตรวจสอบไม่ให้ซ้ำเมื่อกดส่งคำขอ`
                  : '4–30 ตัวอักษร ใช้ภาษาอังกฤษพิมพ์เล็ก (a-z), ตัวเลข (0-9), จุด (.), _ หรือ -'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                อีเมล Gmail (@gmail.com) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                รองรับเฉพาะบัญชี @gmail.com เท่านั้น
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เบอร์โทรศัพท์ <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="08X-XXX-XXXX"
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Regional Team Selection (NO Role selector!) */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-sky-600" />
              <span>2. เลือกทีม / ภูมิภาคที่สังกัด</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {REGISTER_REGION_CARDS.map((opt) => {
                const selected = regRegion === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRegRegion(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-sky-50 border-sky-600 ring-1 ring-sky-600/30'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`text-xs font-bold ${selected ? 'text-sky-900' : 'text-slate-800'}`}>
                        {opt.title}
                      </span>
                      {selected && <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{opt.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 3: Account Password */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-sky-600" />
              <span>3. ตั้งค่ารหัสผ่าน</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รหัสผ่าน <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="อย่างน้อย 8 ตัวอักษร"
                    className="w-full px-3 pr-9 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword(!showRegPassword)}
                    className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showRegPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ยืนยันรหัสผ่าน <span className="text-rose-500">*</span>
                </label>
                <input
                  type={showRegPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px]">
              <span className={regPassword.length >= 8 ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                {regPassword.length >= 8 ? '✓' : '•'} ความยาวอย่างน้อย 8 ตัวอักษร
              </span>
              <span className={(regPassword.match(/[A-Za-z]/g) || []).length >= 3 ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                {(regPassword.match(/[A-Za-z]/g) || []).length >= 3 ? '✓' : '•'} ตัวอักษรภาษาอังกฤษอย่างน้อย 3 ตัว
              </span>
            </div>
          </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2.5">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 px-4 bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>กำลังส่งคำขอสมัครใช้งาน...</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>ส่งคำขอสมัครใช้งาน</span>
              </>
            )}
          </button>

          <p className="text-[11px] text-slate-500 text-center leading-relaxed">
            หลังส่งคำขอ บัญชีจะมีสถานะ <strong className="text-amber-700">รอการอนุมัติ (Pending)</strong>{' '}
            โดยทีมส่วนกลางจะตรวจสอบและกำหนดสิทธิ์การใช้งานให้ (รหัสผ่านไม่ถูกจัดเก็บในฐานข้อมูล)
          </p>
          </div>
        </form>
      )}

      {/* ---------------- FORGOT PASSWORD FORM ---------------- */}
      {mode === 'forgot' && (
        <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-sky-600" />
              <span>รีเซ็ตรหัสผ่านผ่านอีเมล</span>
            </h2>
            <p className="text-xs text-slate-500">
              กรอกอีเมลที่ลงทะเบียนไว้ ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้ทันที
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="hr-reset-email" className="block text-xs font-semibold text-slate-700">
              อีเมลผู้ใช้งาน
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="hr-reset-email"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="name@company.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSendingReset}
            className="w-full py-3 px-4 bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isSendingReset ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>กำลังส่งอีเมล...</span>
              </>
            ) : (
              <span>ส่งลิงก์รีเซ็ตรหัสผ่าน</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('login');
              setAuthError(null);
              setInfoMessage(null);
            }}
            className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>กลับไปหน้าเข้าสู่ระบบ</span>
          </button>
        </form>
      )}
    </div>
  );
};
