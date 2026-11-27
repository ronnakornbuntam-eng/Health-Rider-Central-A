import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertOctagon,
  MapPin,
  LogOut,
  Loader2,
  Globe2,
} from 'lucide-react';
import {
  ROLES_CONFIG,
  RoleConfig,
  LOGIN_REGION_OPTIONS,
  RegionAccessScope,
  getRegionScopeFromRole,
} from '../data/contractsData';
import { signInWithGmailPopup } from '../firebase';

interface EnterpriseGatewayProps {
  currentRole: RoleConfig;
  onSelectRole: (role: RoleConfig) => void;
  onLoginSuccess: (
    email: string,
    selectedScope: RegionAccessScope,
    displayName?: string,
    photoURL?: string
  ) => void;
  isAuthenticatedView?: boolean;
  userEmail?: string;
  userDisplayName?: string;
  onLogout?: () => void;
}

export const EnterpriseGateway: React.FC<EnterpriseGatewayProps> = ({
  currentRole,
  onSelectRole,
  onLoginSuccess,
  isAuthenticatedView = false,
  userEmail,
  userDisplayName,
  onLogout,
}) => {
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);

  const selectedScope = getRegionScopeFromRole(currentRole);

  const handleSelectRegionOption = (scope: RegionAccessScope, roleId: RoleConfig['id']) => {
    setAuthError(null);
    const targetRole = ROLES_CONFIG[roleId];
    if (targetRole) {
      onSelectRole(targetRole);
    }
  };

  const handleGmailSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const user = await signInWithGmailPopup();
      const email = user.email || '';
      onLoginSuccess(
        email,
        selectedScope,
        user.displayName || undefined,
        user.photoURL || undefined
      );
    } catch (error: unknown) {
      const errObj = error as { code?: string; message?: string };
      const code = errObj?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('ยกเลิกการเข้าสู่ระบบ กรุณากดปุ่มเข้าสู่ระบบด้วย Gmail อีกครั้ง');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาต Pop-up สำหรับเว็บไซต์นี้แล้วลองใหม่');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase Authentication กรุณาติดต่อผู้ดูแลระบบ');
      } else {
        setAuthError(errObj?.message || 'ไม่สามารถเข้าสู่ระบบด้วย Gmail ได้ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const centralOption = LOGIN_REGION_OPTIONS[0];
  const regionalOptions = LOGIN_REGION_OPTIONS.slice(1);

  return (
    <div className="w-full space-y-6">
      {/* Brand Header with Transparent Company Logo */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 flex-wrap">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src="/assets/aistudio/local_life_logo_transparent.png"
            alt="Local Life Platform Co., Ltd."
            referrerPolicy="no-referrer"
            className="h-9 w-auto object-contain shrink-0"
          />
          <div className="h-8 w-px bg-slate-200 shrink-0 hidden sm:block" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-tight">
              Health Rider Center
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              บริษัท โลคอล ไลฟ์ แพลตฟอร์ม จำกัด · ระบบบริหารสัญญาโรงพยาบาล
            </p>
          </div>
        </div>
      </div>

      {/* Logged-in Account Summary (when viewed inside app sidebar) */}
      {isAuthenticatedView && userEmail && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500">บัญชี Gmail ที่เข้าสู่ระบบอยู่</div>
            <div className="text-sm font-bold text-slate-900 truncate mt-0.5">
              {userDisplayName ? `${userDisplayName} · ` : ''}
              {userEmail}
            </div>
            <div className="text-xs text-teal-700 font-medium mt-0.5">
              สิทธิ์ปัจจุบัน: {currentRole.name}
            </div>
          </div>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ</span>
            </button>
          )}
        </div>
      )}

      {/* Step 1: Region Permission Selection */}
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            {isAuthenticatedView ? 'เปลี่ยนสิทธิ์การเข้าถึงตามภูมิภาค' : '1. เลือกสิทธิ์การเข้าถึงภูมิภาค'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            กำหนดขอบเขตข้อมูลโรงพยาบาลและสัญญาที่ต้องการเข้าใช้งาน
          </p>
        </div>

        {/* Central Admin (All Regions) */}
        <button
          type="button"
          onClick={() => handleSelectRegionOption(centralOption.scope, centralOption.roleId)}
          className={`w-full p-3.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
            selectedScope === centralOption.scope
              ? 'bg-amber-50/80 border-amber-500 text-slate-900'
              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                selectedScope === centralOption.scope
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Globe2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900">{centralOption.label}</div>
              <div className="text-xs text-slate-500">{centralOption.shortDesc}</div>
            </div>
          </div>
          {selectedScope === centralOption.scope && (
            <CheckCircle2 className="w-5 h-5 text-amber-600 shrink-0" />
          )}
        </button>

        {/* 3 Regional Team Options (ทีมเหนือ, ทีมอีสาน, ทีมใต้) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {regionalOptions.map((option) => {
            const isSelected = selectedScope === option.scope;
            return (
              <button
                key={option.scope}
                type="button"
                onClick={() => handleSelectRegionOption(option.scope, option.roleId)}
                className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  isSelected
                    ? 'bg-teal-50/80 border-teal-600 text-slate-900'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin
                    className={`w-4 h-4 shrink-0 ${
                      isSelected ? 'text-teal-700' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate block">
                      {option.label}
                    </span>
                    <span className="text-[11px] text-slate-500 truncate block">
                      {option.shortDesc}
                    </span>
                  </div>
                </div>
                {isSelected && (
                  <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Mandatory Gmail Login */}
      {!isAuthenticatedView && (
        <div className="space-y-3 pt-2 border-t border-slate-200">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              2. เข้าสู่ระบบด้วยบัญชี Gmail
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              บังคับยืนยันตัวตนด้วยบัญชี <span className="font-semibold text-slate-700">@gmail.com</span> เท่านั้น
            </p>
          </div>

          {authError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isSigningIn}
            onClick={handleGmailSignIn}
            className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-3 transition-colors shadow-sm cursor-pointer"
          >
            {isSigningIn ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>กำลังเชื่อมต่อ Gmail...</span>
              </>
            ) : (
              <>
                <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.64v3.02h3.88c2.27-2.09 3.665-5.17 3.665-9.1z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.02c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.12C3.26 21.36 7.33 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.3c-.24-.72-.38-1.49-.38-2.3s.14-1.58.38-2.3V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.12z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.12c.95-2.83 3.6-4.95 6.72-4.95z"
                    />
                  </svg>
                </span>
                <span className="whitespace-nowrap">
                  เข้าสู่ระบบด้วย Gmail ({currentRole.badge})
                </span>
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
            <span>สิทธิ์ที่เลือก: {currentRole.name}</span>
          </div>
        </div>
      )}
    </div>
  );
};
