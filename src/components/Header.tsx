import React, { useState, useRef, useEffect } from 'react';
import { 
  ShieldCheck, 
  RefreshCw,
  Search,
  ChevronRight,
  Menu,
  Clock,
  Building2,
  ExternalLink,
  Activity,
  Layers,
  FileSpreadsheet,
  Scale,
  History,
  Lock,
  X,
  Mail,
  Wallet,
  BarChart3,
  FileText,
  Inbox,
  Users,
  UserCheck,
  LogOut,
  MapPin,
  Settings,
} from 'lucide-react';
import { RoleConfig, HospitalContract } from '../data/contractsData';
import { RbacUserProfile, RBAC_ROLE_LABELS, RBAC_REGION_LABELS, isCentralOrSuperAdmin } from '../types/rbac';
import { ViewType } from './Sidebar';

interface HeaderProps {
  currentView: ViewType;
  setCurrentView: (view: ViewType) => void;
  currentRole: RoleConfig;
  setCurrentRole: (role: RoleConfig) => void;
  userProfile?: RbacUserProfile | null;
  onRefresh: () => void;
  isRefreshing: boolean;
  lastUpdatedTime: string;
  hospitals: HospitalContract[];
  onSelectHospital: (hospital: HospitalContract) => void;
  userEmail?: string;
  onLogout?: () => void;
  onToggleMobileSidebar: () => void;
  pendingCount?: number;
  onOpenPendingReviews?: () => void;
}

const VIEW_TITLES: Record<ViewType, { title: string; icon: React.ElementType }> = {
  command: {
    title: 'ภาพรวมผู้บริหาร',
    icon: Activity,
  },
  central_inbox: {
    title: 'ศูนย์รวมคำขอและอัปเดตส่วนกลาง',
    icon: Inbox,
  },
  analytics: {
    title: 'แดชบอร์ดปีงบ · สัญญา & PO · สถานะ รพ.',
    icon: BarChart3,
  },
  pillars: {
    title: 'สรุปตามแกนสาระ',
    icon: Layers,
  },
  directory: {
    title: 'จัดการโรงพยาบาลและสัญญา',
    icon: Building2,
  },
  finance: {
    title: 'การเงินวางบิล & งบประมาณวงเงิน',
    icon: Wallet,
  },
  doc_requests: {
    title: 'ขอเอกสาร, BG และอากรส่วนกลาง',
    icon: Mail,
  },
  quotation: {
    title: 'สร้างใบเสนอราคา (Health Rider Quotation)',
    icon: FileText,
  },
  tasks: {
    title: 'ติดตามงานสัญญา AM',
    icon: FileSpreadsheet,
  },
  legal: {
    title: 'นิติการ & อากรแสตมป์',
    icon: Scale,
  },
  audit: {
    title: 'Activity Logs & ประวัติแก้ไข',
    icon: History,
  },
  users: {
    title: 'จัดการผู้ใช้งานและสิทธิ์ (RBAC)',
    icon: Users,
  },
  registrations: {
    title: 'อนุมัติการสมัครใช้งาน (Registration Approval)',
    icon: UserCheck,
  },
  auth: {
    title: 'ตั้งค่าบัญชีและสิทธิ์',
    icon: Settings,
  },
};

export const Header: React.FC<HeaderProps> = ({
  currentView,
  setCurrentView,
  currentRole,
  userProfile,
  onRefresh,
  isRefreshing,
  lastUpdatedTime,
  hospitals,
  onSelectHospital,
  userEmail,
  onLogout,
  onToggleMobileSidebar,
  pendingCount = 0,
  onOpenPendingReviews,
}) => {
  const [headerSearch, setHeaderSearch] = useState<string>('');
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Close search dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchSuggestions = React.useMemo(() => {
    if (!headerSearch.trim()) return [];
    const q = headerSearch.toLowerCase().trim();
    return hospitals.filter((h) => {
      return (
        h.name.toLowerCase().includes(q) ||
        h.hcode.includes(q) ||
        h.province.toLowerCase().includes(q) ||
        h.address.postalCode.includes(q) ||
        h.contractNumber.toLowerCase().includes(q) ||
        h.amName.toLowerCase().includes(q) ||
        h.documents.po.docNumber.toLowerCase().includes(q)
      );
    }).slice(0, 6);
  }, [headerSearch, hospitals]);

  const currentViewInfo = VIEW_TITLES[currentView] || VIEW_TITLES.command;
  const ViewIcon = currentViewInfo.icon;

  return (
    <header className="sticky top-0 z-30 luxury-emerald-bar text-white border-b border-emerald-200/20 shadow-sm relative">
      {/* Subtle ambient glow & hairline highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(167,243,208,0.14),transparent_55%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-emerald-200/45 to-transparent"
      />

      <div className="relative px-3 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-6">
        {/* Left: Mobile Toggle & Page Title */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            onClick={onToggleMobileSidebar}
            className="lg:hidden p-2 text-emerald-100 hover:text-white hover:bg-white/12 rounded-lg transition-colors shrink-0 cursor-pointer"
            title="เปิดเมนูนำทาง"
          >
            <Menu className="w-5 h-5" />
          </button>

          <img
            src="/assets/aistudio/local_life_pin_transparent.png"
            alt="Local Life Platform"
            referrerPolicy="no-referrer"
            className="lg:hidden h-6 w-6 object-contain shrink-0"
          />

          <div className="min-w-0">
            <div className="flex items-center gap-2.5 group">
              <span className="hidden sm:flex w-8 h-8 rounded-lg bg-white/12 border border-emerald-200/25 text-emerald-100 items-center justify-center shrink-0 shadow-inner transition-transform duration-200 group-hover:scale-105">
                <ViewIcon className="w-4 h-4" />
              </span>
              <h1 className="text-sm sm:text-base font-bold text-white truncate leading-relaxed">
                {currentViewInfo.title}
              </h1>
            </div>
          </div>
        </div>

        {/* Center: Frosted Emerald-Glass Instant Search */}
        <div ref={searchContainerRef} className="relative flex-1 max-w-xs lg:max-w-md hidden sm:block">
          <div className="relative group">
            <Search className="w-4 h-4 text-emerald-100/80 group-focus-within:text-teal-700 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none transition-colors duration-200" />
            <input
              type="text"
              value={headerSearch}
              onChange={(e) => {
                setHeaderSearch(e.target.value);
                setIsDropdownOpen(true);
              }}
              onFocus={() => setIsDropdownOpen(true)}
              placeholder="ค้นหา รพ., H-Code, เลขสัญญา, PO..."
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-white/12 hover:bg-white/18 focus:bg-white border border-white/20 focus:border-emerald-200 rounded-lg text-white focus:text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-200/45 transition-all duration-200 placeholder:text-emerald-100/75 focus:placeholder:text-slate-400 shadow-inner"
            />
            {headerSearch && (
              <button
                onClick={() => setHeaderSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-emerald-100 hover:text-white group-focus-within:text-slate-400 group-focus-within:hover:text-slate-700 p-0.5 rounded cursor-pointer"
                aria-label="ล้างคำค้นหา"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick suggestions dropdown */}
          {isDropdownOpen && searchSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 mt-2 bg-white rounded-xl border border-emerald-900/10 shadow-xl overflow-hidden z-50 text-xs text-slate-900 animate-in fade-in zoom-in-95 duration-100">
              <div className="p-2.5 bg-emerald-50/70 border-b border-emerald-100 text-[11px] font-semibold text-emerald-900 flex items-center justify-between">
                <span>ผลการค้นหา</span>
                <span className="text-teal-800 font-bold tabular-nums">{searchSuggestions.length} รายการ</span>
              </div>
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {searchSuggestions.map((hosp) => (
                  <div
                    key={hosp.id}
                    onClick={() => {
                      onSelectHospital(hosp);
                      setIsDropdownOpen(false);
                      setHeaderSearch('');
                    }}
                    className="p-2.5 hover:bg-emerald-50/60 cursor-pointer flex items-center justify-between group transition-colors"
                  >
                    <div className="space-y-0.5 min-w-0 pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong className="text-slate-900 group-hover:text-teal-800 font-semibold truncate leading-relaxed">
                          {hosp.name}
                        </strong>
                        <span className="font-mono text-[10px] text-slate-500 font-semibold shrink-0">
                          {hosp.hcode}
                        </span>
                        <span className="text-[11px] text-teal-800 font-medium shrink-0">
                          · {hosp.contractBillingType === 'monthly_billing' ? 'รายเดือน' : `${(hosp.totalBudget / 1000).toLocaleString()}k ฿`}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                        <span className="text-slate-700 font-medium">{hosp.province}</span>
                        <span>·</span>
                        <span className="font-mono text-slate-600">{hosp.documents.po.docNumber}</span>
                        <span>·</span>
                        <span>{hosp.amName}</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-700 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </div>
                ))}
              </div>
              <div className="p-2 bg-slate-50 border-t border-slate-100 text-center">
                <button
                  onClick={() => {
                    setCurrentView('directory');
                    setIsDropdownOpen(false);
                  }}
                  className="text-teal-700 hover:text-teal-800 font-semibold text-[11px] flex items-center justify-center gap-1 mx-auto cursor-pointer"
                >
                  <span>ดูทั้งหมด ({hospitals.length})</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Action Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {onOpenPendingReviews && (
            <button
              onClick={onOpenPendingReviews}
              className={`luxury-btn-sheen flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 border whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-0.5 active:translate-y-0 ${
                pendingCount > 0
                  ? 'bg-amber-100/95 hover:bg-amber-50 text-amber-950 border-amber-200/80 shadow-xs'
                  : 'bg-white/12 hover:bg-white/20 text-emerald-50 border-white/20'
              }`}
              title="ศูนย์รวมงานรอส่วนกลาง"
            >
              <Inbox className={`w-3.5 h-3.5 ${pendingCount > 0 ? 'text-amber-800' : 'text-emerald-100'}`} />
              <span className="hidden xl:inline">งานรอส่วนกลาง</span>
              <span className={`text-[11px] font-bold px-1.5 py-0.2 rounded tabular-nums ${
                pendingCount > 0 ? 'bg-amber-200/90 text-amber-950' : 'bg-white/15 text-white'
              }`}>
                {pendingCount}
              </span>
            </button>
          )}

          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            title={`อัปเดตล่าสุด: ${lastUpdatedTime}`}
            className="luxury-btn-sheen flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-emerald-50 bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg active:scale-95 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-100 ${isRefreshing ? 'animate-spin text-white' : ''}`} />
            <span className="hidden md:inline">รีเฟรช</span>
          </button>

          <div className="hidden lg:flex items-center gap-2.5 pl-2.5 border-l border-white/20 whitespace-nowrap shrink-0">
            <div className="text-right leading-tight">
              <div className="text-xs font-bold text-white truncate max-w-[160px]">
                {userProfile?.name || userEmail || currentRole.badge}
              </div>
              <div className="text-[10px] text-emerald-100/90 flex items-center justify-end gap-1">
                <span>
                  {userProfile ? RBAC_ROLE_LABELS[userProfile.role].shortLabel : currentRole.badge}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="w-2.5 h-2.5" />
                  {userProfile
                    ? isCentralOrSuperAdmin(userProfile.role)
                      ? 'ทุกภูมิภาค'
                      : RBAC_REGION_LABELS[userProfile.region].shortLabel
                    : currentRole.tagline}
                </span>
              </div>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="ออกจากระบบ"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-emerald-50 hover:text-white border border-white/20 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
