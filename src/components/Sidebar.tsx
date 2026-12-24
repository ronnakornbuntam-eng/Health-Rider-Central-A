import React, { useState } from 'react';
import {
  Activity,
  Search,
  FileSpreadsheet,
  Scale,
  History,
  Lock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  LogOut,
  ShieldCheck,
  Briefcase,
  Mail,
  Wallet,
  BarChart3,
  FileText,
  Inbox,
  Layers,
  Users,
  UserCheck,
  Settings,
} from 'lucide-react';
import { RoleConfig } from '../data/contractsData';
import { RbacUserProfile, RBAC_ROLE_LABELS, RBAC_REGION_LABELS } from '../types/rbac';

export type ViewType =
  | 'command'
  | 'central_inbox'
  | 'analytics'
  | 'pillars'
  | 'directory'
  | 'finance'
  | 'doc_requests'
  | 'quotation'
  | 'tasks'
  | 'legal'
  | 'audit'
  | 'users'
  | 'registrations'
  | 'auth';

interface SidebarProps {
  currentView: ViewType;
  setCurrentView: (view: ViewType) => void;
  currentRole: RoleConfig;
  setCurrentRole: (role: RoleConfig) => void;
  userProfile?: RbacUserProfile | null;
  pendingCount: number;
  onOpenPendingReviews: () => void;
  userEmail: string;
  onLogout: () => void;
  totalHospitalsCount: number;
  isMobileOpen: boolean;
  setIsMobileOpen: (open: boolean) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  onOpenGoogleSheetsSync?: () => void;
  docRequestsPendingCount?: number;
  quotationPendingCount?: number;
  centralInboxCount?: number;
  registrationPendingCount?: number;
}

type NavGroup = 'overview' | 'docs_finance' | 'reports' | 'system';

interface NavItem {
  id: ViewType;
  label: string;
  icon: React.ElementType;
  badge?: string | number;
  badgeTone?: 'amber' | 'neutral';
  group: NavGroup;
}

const REPORT_VIEWS: ViewType[] = ['pillars', 'tasks', 'legal', 'audit'];
const SYSTEM_VIEWS: ViewType[] = ['registrations', 'users', 'auth'];

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  setCurrentView,
  currentRole,
  userProfile,
  pendingCount,
  userEmail,
  onLogout,
  totalHospitalsCount,
  isMobileOpen,
  setIsMobileOpen,
  isCollapsed,
  setIsCollapsed,
  onOpenGoogleSheetsSync,
  docRequestsPendingCount = 0,
  quotationPendingCount = 0,
  centralInboxCount,
  registrationPendingCount = 0,
}) => {
  const unifiedPendingTotal = centralInboxCount ?? pendingCount;
  const isSuperAdmin = userProfile?.role === 'super_admin' || currentRole.isCentralAdmin;
  const [showReportsMenu, setShowReportsMenu] = useState<boolean>(() =>
    REPORT_VIEWS.includes(currentView)
  );
  const [showSystemMenu, setShowSystemMenu] = useState<boolean>(() =>
    SYSTEM_VIEWS.includes(currentView) || registrationPendingCount > 0
  );

  const navItems: NavItem[] = [
    // 1. ภาพรวมและข้อมูลหลัก
    {
      id: 'command',
      label: 'Dashboard (ภาพรวม)',
      icon: Activity,
      group: 'overview',
    },
    {
      id: 'central_inbox',
      label: isSuperAdmin ? 'งานรอส่วนกลาง' : 'ติดตามคำขอของฉัน',
      icon: Inbox,
      badge: unifiedPendingTotal > 0 ? unifiedPendingTotal : undefined,
      badgeTone: 'amber',
      group: 'overview',
    },
    {
      id: 'directory',
      label: 'จัดการโรงพยาบาล',
      icon: Search,
      badge: totalHospitalsCount.toLocaleString(),
      badgeTone: 'neutral',
      group: 'overview',
    },
    {
      id: 'analytics',
      label: 'จัดการสัญญา & PO',
      icon: BarChart3,
      group: 'overview',
    },
    // 2. เอกสารและการเงิน
    {
      id: 'quotation',
      label: 'ใบเสนอราคา (PDF)',
      icon: FileText,
      badge: quotationPendingCount > 0 ? quotationPendingCount : undefined,
      badgeTone: 'amber',
      group: 'docs_finance',
    },
    {
      id: 'doc_requests',
      label: 'ขอเอกสาร · BG · อากร',
      icon: Mail,
      badge: docRequestsPendingCount > 0 ? docRequestsPendingCount : undefined,
      badgeTone: 'amber',
      group: 'docs_finance',
    },
    {
      id: 'finance',
      label: 'การเงิน & วางบิล',
      icon: Wallet,
      group: 'docs_finance',
    },
    // 3. รายงานและติดตามงาน
    {
      id: 'pillars',
      label: 'รายงานสรุป 5 แกน',
      icon: Layers,
      group: 'reports',
    },
    {
      id: 'tasks',
      label: 'ติดตามงาน AM',
      icon: FileSpreadsheet,
      group: 'reports',
    },
    {
      id: 'legal',
      label: 'นิติการ & อากร',
      icon: Scale,
      group: 'reports',
    },
    {
      id: 'audit',
      label: 'Activity Logs',
      icon: History,
      group: 'reports',
    },
    // 4. ระบบและผู้ใช้งาน
    ...(isSuperAdmin
      ? [
          {
            id: 'registrations' as ViewType,
            label: 'อนุมัติสมัครใช้งาน',
            icon: UserCheck,
            badge: registrationPendingCount > 0 ? registrationPendingCount : undefined,
            badgeTone: 'amber' as const,
            group: 'system' as const,
          },
          {
            id: 'users' as ViewType,
            label: 'จัดการผู้ใช้งาน (RBAC)',
            icon: Users,
            group: 'system' as const,
          },
        ]
      : []),
    {
      id: 'auth',
      label: 'ตั้งค่าบัญชีของฉัน',
      icon: Settings,
      group: 'system',
    },
  ];

  const handleNavClick = (viewId: ViewType) => {
    setCurrentView(viewId);
    if (isMobileOpen) {
      setIsMobileOpen(false);
    }
  };

  const renderNavButton = (item: NavItem, compact = false) => {
    const isActive = currentView === item.id;
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        onClick={() => handleNavClick(item.id)}
        className={`w-full text-left rounded-xl transition-all duration-150 flex items-center cursor-pointer ${
          isCollapsed
            ? 'justify-center p-2.5'
            : compact
            ? 'px-3 py-2 gap-2.5'
            : 'px-3 py-2.5 gap-2.5'
        } ${
          isActive
            ? 'bg-teal-700 text-white font-semibold'
            : compact
            ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
            : 'text-slate-700 hover:text-slate-900 hover:bg-slate-50 font-medium'
        }`}
        title={item.label}
      >
        <Icon
          className={`w-4 h-4 shrink-0 ${
            isActive ? 'text-white' : 'text-slate-400'
          }`}
        />
        {!isCollapsed && (
          <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
            <span
              className={`text-xs truncate ${
                isActive
                  ? 'font-bold text-white'
                  : compact
                  ? 'font-medium text-slate-700'
                  : 'font-semibold text-slate-800'
              }`}
            >
              {item.label}
            </span>
            {item.badge !== undefined && (
              <span
                className={`text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 tabular-nums ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : item.badgeTone === 'amber'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {item.badge}
              </span>
            )}
          </div>
        )}
      </button>
    );
  };

  return (
    <>
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-40 lg:hidden transition-opacity"
        />
      )}

      <aside
        className={`fixed lg:static top-0 bottom-0 left-0 z-50 flex flex-col bg-white text-slate-800 border-r border-slate-200 transition-all duration-300 ease-in-out shadow-lg lg:shadow-none select-none ${
          isCollapsed ? 'w-20' : 'w-68 xl:w-72'
        } ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* 1. Brand Bar (Unified Luxury Emerald Top Strip + Transparent Company Logo) */}
        <div className="h-16 shrink-0 px-3.5 flex items-center justify-between luxury-emerald-sidebar-cap border-b border-emerald-200/20 text-white relative">
          {!isCollapsed ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/assets/aistudio/local_life_logo_light.png"
                alt="Local Life Platform"
                referrerPolicy="no-referrer"
                className="h-7 w-auto object-contain shrink-0"
              />
              <div className="h-5 w-px bg-emerald-200/25 shrink-0" />
              <span className="font-semibold text-emerald-100 text-xs truncate">
                Health Rider
              </span>
            </div>
          ) : (
            <div className="mx-auto flex items-center justify-center">
              <img
                src="/assets/aistudio/local_life_pin_transparent.png"
                alt="Local Life Platform"
                referrerPolicy="no-referrer"
                className="w-7 h-7 object-contain"
              />
            </div>
          )}

          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsMobileOpen(false)}
              className="lg:hidden p-1.5 text-emerald-100/80 hover:text-white hover:bg-white/12 rounded-lg transition-colors cursor-pointer"
              title="ปิดเมนู"
            >
              <X className="w-5 h-5" />
            </button>

            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="hidden lg:flex p-1.5 text-emerald-100/80 hover:text-white hover:bg-white/12 rounded-lg transition-colors cursor-pointer"
              title={isCollapsed ? 'ขยายแถบเมนู' : 'ย่อแถบเมนู'}
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-emerald-200/35 to-transparent"
          />
        </div>

        {/* 2. Read-only Assigned RBAC Role & Team Badge */}
        {!isCollapsed && (
          <div className="px-3.5 py-2.5 border-b border-slate-200/80 bg-slate-50/70 space-y-1">
            <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
              <span>สิทธิ์และทีมที่ได้รับมอบหมาย</span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
              <div className="text-xs font-bold text-slate-900 truncate">
                {userProfile ? RBAC_ROLE_LABELS[userProfile.role].shortLabel : currentRole.badge}
              </div>
              <div className="text-[11px] font-medium text-sky-700 truncate">
                {userProfile
                  ? userProfile.role === 'super_admin' || userProfile.role === 'central_admin'
                    ? 'ทุกภูมิภาค (Central)'
                    : RBAC_REGION_LABELS[userProfile.region].label
                  : currentRole.tagline}
              </div>
            </div>
          </div>
        )}

        {/* 3. Categorized Navigation Menu */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-4">
          {/* Group 1: ภาพรวมและข้อมูลหลัก */}
          <div className="space-y-1">
            {!isCollapsed && (
              <p className="px-2 text-[11px] font-bold text-slate-400 mb-1.5">
                ภาพรวมและข้อมูลหลัก
              </p>
            )}
            {navItems
              .filter((i) => i.group === 'overview')
              .map((item) => renderNavButton(item))}
          </div>

          {/* Group 2: เอกสารและการเงิน */}
          <div className="pt-2.5 border-t border-slate-100 space-y-1">
            {!isCollapsed && (
              <p className="px-2 text-[11px] font-bold text-slate-400 mb-1.5">
                เอกสารและการเงิน
              </p>
            )}
            {navItems
              .filter((i) => i.group === 'docs_finance')
              .map((item) => renderNavButton(item))}

            {onOpenGoogleSheetsSync && (
              <button
                onClick={() => {
                  onOpenGoogleSheetsSync();
                  if (isMobileOpen) setIsMobileOpen(false);
                }}
                className={`w-full text-left rounded-xl transition-all duration-150 flex items-center cursor-pointer ${
                  isCollapsed ? 'justify-center p-2.5' : 'px-3 py-2 gap-2.5'
                } text-emerald-800 hover:bg-emerald-50 font-medium`}
                title="นำเข้า Excel วางบิลรายเดือน"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                {!isCollapsed && (
                  <span className="text-xs font-semibold truncate">
                    นำเข้า Excel วางบิล
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Group 3: รายงานและติดตามงาน (Collapsible) */}
          <div className="pt-2.5 border-t border-slate-100">
            {!isCollapsed ? (
              <button
                type="button"
                onClick={() => setShowReportsMenu(!showReportsMenu)}
                className="w-full px-2 py-1 flex items-center justify-between text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <span>รายงานและติดตามงาน</span>
                {showReportsMenu ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            ) : null}

            {(showReportsMenu || isCollapsed) && (
              <div className="space-y-1 mt-1">
                {navItems
                  .filter((i) => i.group === 'reports')
                  .map((item) => renderNavButton(item, true))}
              </div>
            )}
          </div>

          {/* Group 4: ระบบและผู้ใช้งาน (Collapsible) */}
          <div className="pt-2.5 border-t border-slate-100">
            {!isCollapsed ? (
              <button
                type="button"
                onClick={() => setShowSystemMenu(!showSystemMenu)}
                className="w-full px-2 py-1 flex items-center justify-between text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <span>ระบบและผู้ใช้งาน</span>
                  {!showSystemMenu && isSuperAdmin && registrationPendingCount > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 tabular-nums">
                      {registrationPendingCount}
                    </span>
                  )}
                </span>
                {showSystemMenu ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            ) : null}

            {(showSystemMenu || isCollapsed) && (
              <div className="space-y-1 mt-1">
                {navItems
                  .filter((i) => i.group === 'system')
                  .map((item) => renderNavButton(item, true))}
              </div>
            )}
          </div>
        </div>

        {/* 4. User Profile Footer */}
        <div className="p-3 border-t border-slate-200 bg-slate-50/80 shrink-0">
          {!isCollapsed ? (
            <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-slate-200/90">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold text-white shrink-0 ${
                  currentRole.isCentralAdmin ? 'bg-amber-600' : 'bg-teal-700'
                }`}
              >
                {currentRole.isCentralAdmin ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : (
                  <Briefcase className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 truncate leading-relaxed">
                  {userProfile?.name || userEmail}
                </p>
                <p className="text-[11px] text-sky-700 font-semibold truncate leading-relaxed mt-0.5">
                  {userProfile
                    ? `${RBAC_ROLE_LABELS[userProfile.role].shortLabel} · ${userProfile.role === 'super_admin' || userProfile.role === 'central_admin' ? 'ทุกภูมิภาค' : RBAC_REGION_LABELS[userProfile.region].shortLabel}`
                    : currentRole.badge}
                </p>
              </div>
              <button
                onClick={onLogout}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                title="ออกจากระบบ"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold text-white ${
                  currentRole.isCentralAdmin ? 'bg-amber-600' : 'bg-teal-700'
                }`}
                title={`${userEmail} (${currentRole.name})`}
              >
                {currentRole.isCentralAdmin ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : (
                  <Briefcase className="w-4 h-4" />
                )}
              </div>
              <button
                onClick={onLogout}
                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                title="ออกจากระบบ"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
