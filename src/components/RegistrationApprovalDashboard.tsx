import React, { useState, useMemo } from 'react';
import {
  UserCheck,
  Search,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
  Mail,
  MapPin,
  X,
  Loader2,
  AlertOctagon,
  ShieldCheck,
} from 'lucide-react';
import {
  RbacUserProfile,
  RbacRegion,
  RbacRole,
  RegistrationRequestRecord,
  RBAC_REGIONS,
  RBAC_ROLES,
  RBAC_REGION_LABELS,
  RBAC_ROLE_LABELS,
  REGISTRATION_STATUS_LABELS,
} from '../types/rbac';
import {
  approveRegistrationRequest,
  rejectRegistrationRequest,
} from '../firebase';

interface RegistrationApprovalDashboardProps {
  currentUserProfile: RbacUserProfile;
  requests: RegistrationRequestRecord[];
  loading: boolean;
  error: string | null;
  onNotify: (message: string) => void;
}

function formatThaiDateTime(iso?: string | null): string {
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

export const RegistrationApprovalDashboard: React.FC<RegistrationApprovalDashboardProps> = ({
  currentUserProfile,
  requests,
  loading,
  error,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('pending');
  const [filterRegion, setFilterRegion] = useState<string>('all');

  const [viewingReq, setViewingReq] = useState<RegistrationRequestRecord | null>(null);
  const [approvingReq, setApprovingReq] = useState<RegistrationRequestRecord | null>(null);
  const [rejectingReq, setRejectingReq] = useState<RegistrationRequestRecord | null>(null);

  const [selectedApproveRegion, setSelectedApproveRegion] = useState<RbacRegion>('central');
  const [selectedApproveRole, setSelectedApproveRole] = useState<RbacRole>('regional_user');
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const isSuperAdmin = currentUserProfile.role === 'super_admin';

  const stats = useMemo(() => {
    return {
      total: requests.length,
      pending: requests.filter((r) => r.status === 'pending').length,
      approved: requests.filter((r) => r.status === 'approved').length,
      rejected: requests.filter((r) => r.status === 'rejected').length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      if (filterRegion !== 'all' && r.requestedRegion !== filterRegion) return false;
      if (q) {
        return (
          r.name.toLowerCase().includes(q) ||
          (r.username || '').toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.phone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [requests, searchQuery, filterStatus, filterRegion]);

  const openApproveModal = (req: RegistrationRequestRecord) => {
    setApprovingReq(req);
    setSelectedApproveRegion(req.approvedRegion || req.requestedRegion);
    setSelectedApproveRole(req.role || 'regional_user');
    setModalError(null);
  };

  const openRejectModal = (req: RegistrationRequestRecord) => {
    setRejectingReq(req);
    setRejectionReason(req.rejectionReason || '');
    setModalError(null);
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingReq) return;
    setModalError(null);
    setIsProcessing(true);
    try {
      await approveRegistrationRequest({
        requestId: approvingReq.id,
        uid: approvingReq.uid,
        name: approvingReq.name,
        username: approvingReq.username,
        phone: approvingReq.phone,
        department: approvingReq.department,
        email: approvingReq.email,
        approvedRegion: selectedApproveRegion,
        role: selectedApproveRole,
      });
      onNotify(
        `อนุมัติคำขอของ ${approvingReq.name} (${RBAC_ROLE_LABELS[selectedApproveRole].shortLabel} · ${RBAC_REGION_LABELS[selectedApproveRegion].shortLabel}) เรียบร้อยแล้ว`
      );
      setApprovingReq(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'ไม่สามารถอนุมัติคำขอได้');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingReq) return;
    setModalError(null);
    setIsProcessing(true);
    try {
      await rejectRegistrationRequest({
        requestId: rejectingReq.id,
        name: rejectingReq.name,
        email: rejectingReq.email,
        requestedRegion: rejectingReq.requestedRegion,
        rejectionReason,
      });
      onNotify(`ปฏิเสธคำขอของ ${rejectingReq.name} แล้ว`);
      setRejectingReq(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'ไม่สามารถปฏิเสธคำขอได้');
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-2">
        <AlertOctagon className="w-8 h-8 text-rose-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">ไม่มีสิทธิ์เข้าถึงหน้าอนุมัติการสมัคร</h3>
        <p className="text-xs text-slate-500">เมนูนี้จำกัดเฉพาะผู้ดูแลระบบส่วนกลาง (Super Admin) เท่านั้น</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-12">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
          <UserCheck className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">
            อนุมัติการสมัครใช้งานครั้งแรก (Registration Approval)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ตรวจสอบข้อมูลผู้สมัครใหม่ ปรับเปลี่ยนภูมิภาค กำหนดบทบาท (ค่าเริ่มต้น regional_user) และบันทึกประวัติการอนุมัติ
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-amber-200 p-4">
          <div className="text-[11px] font-semibold text-amber-700">รออนุมัติ (Pending)</div>
          <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{stats.pending}</div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-4">
          <div className="text-[11px] font-semibold text-emerald-700">อนุมัติแล้ว (Approved)</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{stats.approved}</div>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 p-4">
          <div className="text-[11px] font-semibold text-rose-700">ไม่อนุมัติ (Rejected)</div>
          <div className="text-2xl font-bold text-rose-700 mt-1 tabular-nums">{stats.rejected}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-[11px] font-semibold text-slate-500">คำขอทั้งหมด</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.total}</div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาชื่อ, อีเมล, เบอร์โทร, รหัสพนักงาน..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-sky-600 focus:bg-white"
          />
        </div>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-sky-600"
        >
          <option value="all">ทุกสถานะ</option>
          <option value="pending">Pending (รอการอนุมัติ)</option>
          <option value="approved">Approved (อนุมัติแล้ว)</option>
          <option value="rejected">Rejected (ไม่อนุมัติ)</option>
        </select>

        <select
          value={filterRegion}
          onChange={(e) => setFilterRegion(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-sky-600"
        >
          <option value="all">ทุกทีม / ภูมิภาค</option>
          {RBAC_REGIONS.map((reg) => (
            <option key={reg} value={reg}>
              {RBAC_REGION_LABELS[reg].shortLabel}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* List Table / Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-12 flex flex-col items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
            <span>กำลังโหลดคำขอสมัครใช้งาน...</span>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="p-12 text-center space-y-1.5">
            <UserCheck className="w-7 h-7 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-800">ไม่พบคำขอสมัครใช้งาน</div>
            <div className="text-xs text-slate-500">ไม่มีรายการที่ตรงกับเงื่อนไขการค้นหา</div>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3">ผู้สมัคร / Username</th>
                    <th className="px-4 py-3">เบอร์โทรศัพท์</th>
                    <th className="px-4 py-3">ทีม / ภูมิภาค</th>
                    <th className="px-4 py-3">วันที่สมัคร</th>
                    <th className="px-4 py-3">สถานะ</th>
                    <th className="px-4 py-3 text-right">การดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRequests.map((req) => {
                    const statusMeta = REGISTRATION_STATUS_LABELS[req.status];
                    return (
                      <tr key={req.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{req.name}</div>
                          {req.username && (
                            <div className="text-[11px] font-mono font-semibold text-sky-700">@{req.username}</div>
                          )}
                          <div className="text-[11px] font-mono text-slate-500">{req.email}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <div>{req.phone}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">
                            {RBAC_REGION_LABELS[req.approvedRegion || req.requestedRegion].shortLabel}
                          </div>
                          {req.approvedRegion && req.approvedRegion !== req.requestedRegion && (
                            <div className="text-[10px] text-amber-700">
                              (ขอมา: {RBAC_REGION_LABELS[req.requestedRegion].shortLabel})
                            </div>
                          )}
                          {req.role && (
                            <div className="text-[10px] text-sky-700 font-semibold">
                              Role: {RBAC_ROLE_LABELS[req.role].shortLabel}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {formatThaiDateTime(req.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${statusMeta.badgeClass}`}>
                            {req.status === 'pending' && <Clock className="w-3 h-3" />}
                            {req.status === 'approved' && <CheckCircle2 className="w-3 h-3" />}
                            {req.status === 'rejected' && <XCircle className="w-3 h-3" />}
                            <span>{req.status.toUpperCase()}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingReq(req)}
                              title="ดูรายละเอียด"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-sky-700 hover:bg-sky-50 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {req.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openApproveModal(req)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRejectModal(req)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Reject</span>
                                </button>
                              </>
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
              {filteredRequests.map((req) => {
                const statusMeta = REGISTRATION_STATUS_LABELS[req.status];
                return (
                  <div key={req.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">{req.name}</div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">{req.email}</div>
                      </div>
                      <span className={`shrink-0 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${statusMeta.badgeClass}`}>
                        {req.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 flex items-center gap-3 flex-wrap">
                      <span>{req.phone}</span>
                      <span>· {RBAC_REGION_LABELS[req.requestedRegion].shortLabel}</span>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setViewingReq(req)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold"
                      >
                        รายละเอียด
                      </button>
                      {req.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => openApproveModal(req)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => openRejectModal(req)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* VIEW DETAILS MODAL */}
      {viewingReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">รายละเอียดผู้สมัคร</h3>
              <button type="button" onClick={() => setViewingReq(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-sm text-slate-900">{viewingReq.name}</div>
                {viewingReq.username && (
                  <div className="text-xs font-mono font-semibold text-sky-700">@{viewingReq.username}</div>
                )}
                <div className="flex items-center gap-2 text-slate-600">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono">{viewingReq.email}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-600">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{viewingReq.phone}</span>
                </div>
                <div className="flex items-center gap-2 text-sky-800 font-semibold">
                  <MapPin className="w-3.5 h-3.5 text-sky-600" />
                  <span>ภูมิภาคที่เลือก: {RBAC_REGION_LABELS[viewingReq.requestedRegion].label}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-lg border border-slate-200">
                  <div className="text-slate-500">วันที่สมัคร</div>
                  <div className="font-mono font-semibold text-slate-800">{formatThaiDateTime(viewingReq.createdAt)}</div>
                </div>
                <div className="p-2.5 rounded-lg border border-slate-200">
                  <div className="text-slate-500">ผู้ตรวจสอบล่าสุด</div>
                  <div className="font-semibold text-slate-800 truncate">{viewingReq.reviewedBy || '-'}</div>
                </div>
              </div>
              {viewingReq.rejectionReason && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                  <strong>เหตุผลที่ไม่อนุมัติ:</strong> {viewingReq.rejectionReason}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                {viewingReq.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const r = viewingReq;
                        setViewingReq(null);
                        openRejectModal(r);
                      }}
                      className="px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const r = viewingReq;
                        setViewingReq(null);
                        openApproveModal(r);
                      }}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setViewingReq(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  ปิด
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* APPROVE MODAL (With Change Region & Role Assignment) */}
      {approvingReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>อนุมัติคำขอสมัครใช้งาน</span>
              </h3>
              <button type="button" onClick={() => setApprovingReq(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmApprove} className="p-5 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">{modalError}</div>
              )}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-900">{approvingReq.name}</div>
                <div className="font-mono text-slate-500">{approvingReq.email}</div>
                <div className="text-[11px] text-slate-600 mt-1">
                  ภูมิภาคที่ผู้สมัครเลือก: <strong>{RBAC_REGION_LABELS[approvingReq.requestedRegion].label}</strong>
                </div>
                {approvingReq.department && (
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    หน่วยงาน / ทีม: <strong>{approvingReq.department}</strong>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ภูมิภาคที่อนุมัติ (สามารถเปลี่ยนก่อนอนุมัติได้)
                </label>
                <select
                  value={selectedApproveRegion}
                  onChange={(e) => setSelectedApproveRegion(e.target.value as RbacRegion)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-emerald-600"
                >
                  {RBAC_REGIONS.map((reg) => (
                    <option key={reg} value={reg}>
                      {RBAC_REGION_LABELS[reg].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  บทบาท (Role — ค่าเริ่มต้น regional_user)
                </label>
                <select
                  value={selectedApproveRole}
                  onChange={(e) => setSelectedApproveRole(e.target.value as RbacRole)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-emerald-600"
                >
                  {RBAC_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {RBAC_ROLE_LABELS[r].label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  {RBAC_ROLE_LABELS[selectedApproveRole].description}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApprovingReq(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>ยืนยันการอนุมัติ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REJECT MODAL */}
      {rejectingReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-600" />
                <span>ปฏิเสธคำขอสมัครใช้งาน</span>
              </h3>
              <button type="button" onClick={() => setRejectingReq(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReject} className="p-5 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">{modalError}</div>
              )}
              <div className="text-slate-700">
                ระบุเหตุผลการไม่อนุมัติสำหรับ <strong>{rejectingReq.name}</strong> ({rejectingReq.email})
              </div>
              <textarea
                required
                rows={3}
                maxLength={400}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="เช่น ไม่พบชื่อในรายชื่อพนักงานของภูมิภาคนี้ หรือใช้อีเมลส่วนตัว..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:border-rose-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectingReq(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>ยืนยันปฏิเสธ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
