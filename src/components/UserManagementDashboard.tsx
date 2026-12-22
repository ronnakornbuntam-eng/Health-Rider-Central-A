import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  UserPlus,
  Search,
  ShieldCheck,
  Edit3,
  Power,
  Trash2,
  KeyRound,
  X,
  Loader2,
  CheckCircle2,
  AlertOctagon,
  Clock,
  Mail,
  Link2,
} from 'lucide-react';
import {
  RbacUserProfile,
  RbacRole,
  RbacRegion,
  RbacUserStatus,
  RBAC_ROLES,
  RBAC_REGIONS,
  RBAC_ROLE_LABELS,
  RBAC_REGION_LABELS,
  isApprovedUserStatus,
} from '../types/rbac';
import {
  subscribeRbacUsers,
  createRbacUserAccount,
  linkExistingAuthUserProfile,
  updateRbacUserProfile,
  deleteRbacUserProfile,
  sendPasswordReset,
} from '../firebase';

interface UserManagementDashboardProps {
  currentUserProfile: RbacUserProfile;
  onNotify: (message: string) => void;
}

function formatThaiTimestamp(iso?: string | null): string {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('th-TH', {
      year: '2-digit',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const UserManagementDashboard: React.FC<UserManagementDashboardProps> = ({
  currentUserProfile,
  onNotify,
}) => {
  const [users, setUsers] = useState<RbacUserProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterRegion, setFilterRegion] = useState<string>('all');
  const [filterRole, setFilterRole] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Add / Edit Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [addMode, setAddMode] = useState<'create' | 'link_uid'>('create');
  const [editingUser, setEditingUser] = useState<RbacUserProfile | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<RbacUserProfile | null>(null);

  const [formUid, setFormUid] = useState<string>('');
  const [formName, setFormName] = useState<string>('');
  const [formEmail, setFormEmail] = useState<string>('');
  const [formRole, setFormRole] = useState<RbacRole>('regional_user');
  const [formRegion, setFormRegion] = useState<RbacRegion>('north');
  const [formStatus, setFormStatus] = useState<RbacUserStatus>('active');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const isSuperAdmin = currentUserProfile.role === 'super_admin';

  useEffect(() => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeRbacUsers(
      (list) => {
        setUsers(list);
        setLoading(false);
      },
      (err) => {
        setLoadError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [isSuperAdmin]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filterRegion !== 'all' && u.region !== filterRegion) return false;
      if (filterRole !== 'all' && u.role !== filterRole) return false;
      if (filterStatus !== 'all') {
        if (filterStatus === 'approved_group') {
          if (!isApprovedUserStatus(u.status)) return false;
        } else if (u.status !== filterStatus) {
          return false;
        }
      }
      if (q) {
        const matchName = u.name.toLowerCase().includes(q);
        const matchEmail = u.email.toLowerCase().includes(q);
        const matchUsername = (u.username || '').toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchUsername) return false;
      }
      return true;
    });
  }, [users, searchQuery, filterRegion, filterRole, filterStatus]);

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => isApprovedUserStatus(u.status)).length;
    const inactive = users.filter((u) => !isApprovedUserStatus(u.status)).length;
    const superAdmins = users.filter((u) => u.role === 'super_admin').length;
    return { total, active, inactive, superAdmins };
  }, [users]);

  const openAddModal = () => {
    setAddMode('create');
    setFormUid('');
    setFormName('');
    setFormEmail('');
    setFormRole('regional_user');
    setFormRegion('north');
    setFormStatus('active');
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const openEditModal = (user: RbacUserProfile) => {
    setEditingUser(user);
    setFormName(user.name);
    setFormEmail(user.email);
    setFormRole(user.role);
    setFormRegion(user.region);
    setFormStatus(user.status);
    setFormError(null);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);
    try {
      if (addMode === 'create') {
        const res = await createRbacUserAccount({
          name: formName,
          email: formEmail,
          role: formRole,
          region: formRegion,
          status: formStatus,
        });
        onNotify(
          res.emailSent
            ? `สร้างบัญชี ${formEmail} สำเร็จ และส่งอีเมลให้พนักงานตั้งรหัสผ่านแล้ว`
            : `สร้างบัญชี ${formEmail} สำเร็จ (กรุณาส่งลิงก์รีเซ็ตรหัสผ่านให้พนักงาน)`
        );
      } else {
        await linkExistingAuthUserProfile({
          uid: formUid,
          name: formName,
          email: formEmail,
          role: formRole,
          region: formRegion,
          status: formStatus,
        });
        onNotify(`ผูกสิทธิ์ผู้ใช้งาน ${formEmail} สำเร็จ`);
      }
      setIsAddModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกผู้ใช้งานได้');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFormError(null);
    setIsSaving(true);
    try {
      await updateRbacUserProfile(editingUser.uid, {
        name: formName,
        role: formRole,
        region: formRegion,
        status: formStatus,
      });
      onNotify(`อัปเดตข้อมูลและสิทธิ์ของ ${formName} เรียบร้อยแล้ว`);
      setEditingUser(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ไม่สามารถแก้ไขผู้ใช้งานได้');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (user: RbacUserProfile) => {
    if (user.uid === currentUserProfile.uid) {
      onNotify('ไม่สามารถระงับบัญชีของตนเองที่กำลังใช้งานอยู่ได้');
      return;
    }
    const nextStatus: RbacUserStatus = isApprovedUserStatus(user.status) ? 'inactive' : 'approved';
    setBusyUid(user.uid);
    try {
      await updateRbacUserProfile(user.uid, {
        name: user.name,
        role: user.role,
        region: user.region,
        status: nextStatus,
      });
      onNotify(
        nextStatus === 'inactive'
          ? `ระงับการใช้งานบัญชี ${user.name} แล้ว`
          : `เปิดใช้งานบัญชี ${user.name} แล้ว`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'เปลี่ยนสถานะไม่สำเร็จ');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSendResetLink = async (user: RbacUserProfile) => {
    setBusyUid(user.uid);
    try {
      await sendPasswordReset(user.email);
      onNotify(`ส่งลิงก์ตั้งรหัสผ่านใหม่ไปยัง ${user.email} เรียบร้อยแล้ว`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ส่งอีเมลรีเซ็ตรหัสผ่านไม่สำเร็จ');
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteUser) return;
    setBusyUid(confirmDeleteUser.uid);
    try {
      await deleteRbacUserProfile(
        confirmDeleteUser.uid,
        confirmDeleteUser.name,
        confirmDeleteUser.region
      );
      onNotify(`ลบสิทธิ์ผู้ใช้งาน ${confirmDeleteUser.name} แล้ว`);
      setConfirmDeleteUser(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ลบผู้ใช้งานไม่สำเร็จ');
    } finally {
      setBusyUid(null);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-2">
        <AlertOctagon className="w-8 h-8 text-rose-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">ไม่มีสิทธิ์เข้าถึงหน้าจัดการผู้ใช้งาน</h3>
        <p className="text-xs text-slate-500">
          หน้านี้จำกัดเฉพาะผู้ดูแลระบบส่วนกลาง (Super Admin) เท่านั้น
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-12">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              จัดการผู้ใช้งานและสิทธิ์ (User Management &amp; RBAC)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              สร้างบัญชีพนักงาน กำหนดบทบาท แบ่งทีมภูมิภาค และระงับ/เปิดใช้งานบัญชีได้ทันที
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>เพิ่มผู้ใช้งานใหม่</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-[11px] font-semibold text-slate-500">ผู้ใช้งานทั้งหมด</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.total}</div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200/80 p-4">
          <div className="text-[11px] font-semibold text-emerald-700">ใช้งานอยู่ (Active)</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{stats.active}</div>
        </div>
        <div className="bg-white rounded-xl border border-rose-200/80 p-4">
          <div className="text-[11px] font-semibold text-rose-700">ถูกระงับ (Inactive)</div>
          <div className="text-2xl font-bold text-rose-700 mt-1 tabular-nums">{stats.inactive}</div>
        </div>
        <div className="bg-white rounded-xl border border-sky-200/80 p-4">
          <div className="text-[11px] font-semibold text-sky-700">Super Admin</div>
          <div className="text-2xl font-bold text-sky-700 mt-1 tabular-nums">{stats.superAdmins}</div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาชื่อ หรืออีเมลผู้ใช้งาน..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 focus:bg-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:w-auto">
          <select
            value={filterRegion}
            onChange={(e) => setFilterRegion(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-sky-600"
          >
            <option value="all">ทุกทีม / ภูมิภาค</option>
            {RBAC_REGIONS.map((reg) => (
              <option key={reg} value={reg}>
                {RBAC_REGION_LABELS[reg].label}
              </option>
            ))}
          </select>

          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-sky-600"
          >
            <option value="all">ทุกบทบาท (Role)</option>
            {RBAC_ROLES.map((r) => (
              <option key={r} value={r}>
                {RBAC_ROLE_LABELS[r].shortLabel}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-sky-600"
          >
            <option value="all">ทุกสถานะ</option>
            <option value="approved_group">ใช้งานได้ (Approved / Active)</option>
            <option value="pending">รออนุมัติ (Pending)</option>
            <option value="rejected">ถูกปฏิเสธ (Rejected)</option>
            <option value="inactive">ระงับ (Inactive)</option>
          </select>
        </div>
      </div>

      {/* Security info note */}
      <div className="px-4 py-3 rounded-xl bg-sky-50/70 border border-sky-200/70 text-[11px] text-sky-900 flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
        <span className="leading-relaxed">
          เมื่อเพิ่มผู้ใช้ใหม่ ระบบจะสร้างบัญชีใน Firebase Authentication ด้วยรหัสผ่านสุ่มปลอดภัย
          และส่งอีเมลตั้งรหัสผ่านให้พนักงานโดยตรง (ไม่มีการเก็บรหัสผ่านใน Firestore)
          การระงับบัญชี (<strong className="font-semibold">Inactive</strong>) จะบล็อกการเข้าสู่ระบบและการอ่าน/เขียนฐานข้อมูลผ่าน Firestore Security Rules ทันที
        </span>
      </div>

      {/* Error State */}
      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Users Table (Desktop) & Cards (Mobile) */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-12 flex flex-col items-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
            <span>กำลังโหลดรายชื่อผู้ใช้งาน...</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center space-y-1.5">
            <Users className="w-7 h-7 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-800">ไม่พบรายชื่อผู้ใช้งาน</div>
            <div className="text-xs text-slate-500">ลองเปลี่ยนคำค้นหาหรือตัวกรอง หรือกดเพิ่มผู้ใช้งานใหม่</div>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">ผู้ใช้งาน</th>
                    <th className="px-4 py-3">บทบาท (Role)</th>
                    <th className="px-4 py-3">ทีม / ภูมิภาค</th>
                    <th className="px-4 py-3">สถานะ</th>
                    <th className="px-4 py-3">วันที่สร้าง</th>
                    <th className="px-4 py-3">เข้าสู่ระบบล่าสุด</th>
                    <th className="px-4 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const roleMeta = RBAC_ROLE_LABELS[u.role];
                    const regionMeta = RBAC_REGION_LABELS[u.region];
                    const isSelf = u.uid === currentUserProfile.uid;
                    const isBusy = busyUid === u.uid;
                    return (
                      <tr key={u.uid} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{u.name}</span>
                            {isSelf && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                                คุณ
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1 mt-0.5">
                            <Mail className="w-3 h-3 text-slate-400" />
                            <span>{u.email}</span>
                            {u.username && (
                              <span className="ml-1.5 font-mono font-semibold text-sky-700">· @{u.username}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold ${roleMeta.badgeClass}`}>
                            {roleMeta.shortLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700 font-medium">
                          {regionMeta.shortLabel}
                        </td>
                        <td className="px-4 py-3">
                          {isApprovedUserStatus(u.status) ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{u.status === 'approved' ? 'Approved' : 'Active'}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                              <AlertOctagon className="w-3 h-3" />
                              <span>{u.status === 'pending' ? 'Pending' : u.status === 'rejected' ? 'Rejected' : 'Inactive'}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                          {formatThaiTimestamp(u.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {formatThaiTimestamp(u.lastLoginAt)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              disabled={isBusy}
                              title="แก้ไขชื่อ / Role / ภูมิภาค"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-sky-700 hover:bg-sky-50 cursor-pointer disabled:opacity-50"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendResetLink(u)}
                              disabled={isBusy}
                              title="ส่งอีเมลตั้ง/รีเซ็ตรหัสผ่าน"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 cursor-pointer disabled:opacity-50"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(u)}
                              disabled={isBusy || isSelf}
                              title={isApprovedUserStatus(u.status) ? 'ระงับบัญชี' : 'เปิดใช้งานบัญชี'}
                              className={`p-1.5 rounded-lg cursor-pointer disabled:opacity-30 ${
                                isApprovedUserStatus(u.status)
                                  ? 'text-slate-500 hover:text-rose-700 hover:bg-rose-50'
                                  : 'text-emerald-600 hover:bg-emerald-50'
                              }`}
                            >
                              <Power className="w-4 h-4" />
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUser(u)}
                                disabled={isBusy}
                                title="ลบสิทธิ์ผู้ใช้งาน"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const roleMeta = RBAC_ROLE_LABELS[u.role];
                const regionMeta = RBAC_REGION_LABELS[u.region];
                const isSelf = u.uid === currentUserProfile.uid;
                return (
                  <div key={u.uid} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">{u.name}</div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {u.username ? `@${u.username} · ` : ''}{u.email}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          isApprovedUserStatus(u.status)
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {isApprovedUserStatus(u.status)
                          ? u.status === 'approved' ? 'Approved' : 'Active'
                          : u.status === 'pending' ? 'Pending' : u.status === 'rejected' ? 'Rejected' : 'Inactive'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${roleMeta.badgeClass}`}>
                        {roleMeta.shortLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                        {regionMeta.shortLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1">
                      <span>ล่าสุด: {formatThaiTimestamp(u.lastLoginAt)}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold"
                        >
                          แก้ไข
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u)}
                            className={`px-2 py-1 rounded text-[11px] font-semibold ${
                              isApprovedUserStatus(u.status)
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {isApprovedUserStatus(u.status) ? 'ระงับ' : 'เปิดใช้'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* ADD USER MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-sky-600" />
                <span>เพิ่มผู้ใช้งานใหม่</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-5 space-y-4">
              {/* Toggle create new vs link existing UID */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('create');
                    setFormError(null);
                  }}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    addMode === 'create' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>สร้างบัญชีใหม่</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('link_uid');
                    setFormError(null);
                  }}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    addMode === 'link_uid' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>ผูก UID ที่มีอยู่แล้ว</span>
                </button>
              </div>

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                  {formError}
                </div>
              )}

              {addMode === 'link_uid' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Firebase Auth UID
                  </label>
                  <input
                    type="text"
                    required
                    value={formUid}
                    onChange={(e) => setFormUid(e.target.value)}
                    placeholder="เช่น MsXLLd09Vmb8PpjCNfnJqtkjD4X2"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:border-sky-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อ-นามสกุล (Full Name)</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="เช่น สมชาย ใจดี"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">อีเมล (Email)</label>
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="staff@company.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-sky-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ทีม / ภูมิภาค</label>
                  <select
                    value={formRegion}
                    onChange={(e) => setFormRegion(e.target.value as RbacRegion)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:border-sky-600"
                  >
                    {RBAC_REGIONS.map((reg) => (
                      <option key={reg} value={reg}>
                        {RBAC_REGION_LABELS[reg].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">สถานะบัญชี</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as RbacUserStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:border-sky-600"
                  >
                    <option value="approved">Approved (อนุมัติแล้ว)</option>
                    <option value="active">Active (ใช้งานได้)</option>
                    <option value="pending">Pending (รออนุมัติ)</option>
                    <option value="rejected">Rejected (ปฏิเสธ)</option>
                    <option value="inactive">Inactive (ระงับ)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">บทบาท / สิทธิ์ (Role)</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as RbacRole)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:border-sky-600"
                >
                  {RBAC_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {RBAC_ROLE_LABELS[r].label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {RBAC_ROLE_LABELS[formRole].description}
                </p>
              </div>

              {addMode === 'create' && (
                <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-100 text-[11px] text-sky-800">
                  ระบบจะส่งลิงก์ตั้งรหัสผ่านไปยังอีเมลของพนักงานโดยอัตโนมัติ ผู้ดูแลไม่จำเป็นต้องกำหนดรหัสผ่านแทนพนักงาน
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{addMode === 'create' ? 'สร้างผู้ใช้งานและส่งอีเมล' : 'บันทึกสิทธิ์ผู้ใช้งาน'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-sky-600" />
                <span>แก้ไขสิทธิ์ผู้ใช้งาน</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">อีเมล (แก้ไขไม่ได้)</label>
                <input
                  type="email"
                  disabled
                  value={formEmail}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อ-นามสกุล</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-sky-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ทีม / ภูมิภาค</label>
                  <select
                    value={formRegion}
                    onChange={(e) => setFormRegion(e.target.value as RbacRegion)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:border-sky-600"
                  >
                    {RBAC_REGIONS.map((reg) => (
                      <option key={reg} value={reg}>
                        {RBAC_REGION_LABELS[reg].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">สถานะบัญชี</label>
                  <select
                    value={formStatus}
                    disabled={editingUser.uid === currentUserProfile.uid}
                    onChange={(e) => setFormStatus(e.target.value as RbacUserStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-sky-600"
                  >
                    <option value="approved">Approved (อนุมัติแล้ว)</option>
                    <option value="active">Active (ใช้งานได้)</option>
                    <option value="pending">Pending (รออนุมัติ)</option>
                    <option value="rejected">Rejected (ปฏิเสธ)</option>
                    <option value="inactive">Inactive (ระงับ)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">บทบาท / สิทธิ์ (Role)</label>
                <select
                  value={formRole}
                  disabled={editingUser.uid === currentUserProfile.uid}
                  onChange={(e) => setFormRole(e.target.value as RbacRole)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-sky-600"
                >
                  {RBAC_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {RBAC_ROLE_LABELS[r].label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {RBAC_ROLE_LABELS[formRole].description}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>บันทึกการเปลี่ยนแปลง</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">ยืนยันการลบสิทธิ์ผู้ใช้งาน</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  ต้องการลบโปรไฟล์สิทธิ์ของ <strong className="text-slate-800">{confirmDeleteUser.name}</strong> ({confirmDeleteUser.email}) ใช่หรือไม่? หลังลบผู้ใช้นี้จะไม่สามารถเข้าถึงข้อมูลได้ทันที
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={busyUid === confirmDeleteUser.uid}
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {busyUid === confirmDeleteUser.uid && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>ลบผู้ใช้งาน</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
