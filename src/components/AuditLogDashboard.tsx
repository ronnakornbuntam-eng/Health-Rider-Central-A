import React, { useState, useEffect, useMemo } from 'react';
import {
  History,
  Search,
  Clock,
  UserCheck,
  ExternalLink,
  ShieldCheck,
  Loader2,
  AlertOctagon,
  Activity,
} from 'lucide-react';
import { HospitalContract, RoleConfig, AuditLogEntry } from '../data/contractsData';
import {
  RbacUserProfile,
  ActivityLogRecord,
  RBAC_REGION_LABELS,
  RBAC_REGIONS,
} from '../types/rbac';
import { subscribeActivityLogs } from '../firebase';

interface AuditLogDashboardProps {
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  userProfile?: RbacUserProfile | null;
  onSelectHospital: (hospital: HospitalContract) => void;
}

function formatThaiDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('th-TH', {
      year: '2-digit',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AuditLogDashboard: React.FC<AuditLogDashboardProps> = ({
  hospitals,
  currentRole,
  userProfile,
  onSelectHospital,
}) => {
  const [activeTab, setActiveTab] = useState<'system' | 'hospital'>('system');
  const [filterQuery, setFilterQuery] = useState<string>('');
  const [selectedEditor, setSelectedEditor] = useState<string>('all');
  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [selectedRegionFilter, setSelectedRegionFilter] = useState<string>('all');

  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [logsLoading, setLogsLoading] = useState<boolean>(true);
  const [logsError, setLogsError] = useState<string | null>(null);

  useEffect(() => {
    if (!userProfile) {
      setActivityLogs([]);
      setLogsLoading(false);
      return;
    }
    setLogsLoading(true);
    setLogsError(null);
    const unsub = subscribeActivityLogs(
      userProfile,
      (records) => {
        setActivityLogs(records);
        setLogsLoading(false);
      },
      (err) => {
        setLogsError(err);
        setLogsLoading(false);
      }
    );
    return () => unsub();
  }, [userProfile]);

  const isSuperAdmin = userProfile?.role === 'super_admin' || currentRole.isCentralAdmin;

  const modules = useMemo(() => {
    const s = new Set<string>();
    activityLogs.forEach((l) => s.add(l.module));
    return Array.from(s).sort();
  }, [activityLogs]);

  const filteredSystemLogs = useMemo(() => {
    const q = filterQuery.toLowerCase().trim();
    return activityLogs.filter((l) => {
      if (selectedModule !== 'all' && l.module !== selectedModule) return false;
      if (isSuperAdmin && selectedRegionFilter !== 'all' && l.region !== selectedRegionFilter) {
        return false;
      }
      if (q) {
        return (
          l.userName.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.module.toLowerCase().includes(q) ||
          l.targetId.toLowerCase().includes(q) ||
          (l.details || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activityLogs, filterQuery, selectedModule, selectedRegionFilter, isSuperAdmin]);

  // Existing hospital-level audit logs
  const allHospitalLogs = useMemo(() => {
    const list: Array<AuditLogEntry & { hospitalName: string; hospitalId: string; hcode: string; region: string }> = [];
    hospitals.forEach((h) => {
      if (!currentRole.isCentralAdmin && !currentRole.allowedRegions.includes(h.region)) {
        return;
      }
      (h.auditLogs || []).forEach((log) => {
        list.push({
          ...log,
          hospitalName: h.name,
          hospitalId: h.id,
          hcode: h.hcode,
          region: h.region,
        });
      });
    });
    return list;
  }, [hospitals, currentRole]);

  const editors = useMemo(() => {
    const set = new Set<string>();
    allHospitalLogs.forEach((l) => set.add(l.editorName));
    return Array.from(set);
  }, [allHospitalLogs]);

  const filteredHospitalLogs = useMemo(() => {
    return allHospitalLogs.filter((l) => {
      if (selectedEditor !== 'all' && l.editorName !== selectedEditor) return false;
      if (filterQuery.trim()) {
        const q = filterQuery.toLowerCase().trim();
        return (
          l.hospitalName.toLowerCase().includes(q) ||
          l.hcode.includes(q) ||
          l.editorName.toLowerCase().includes(q) ||
          l.changesSummary.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allHospitalLogs, filterQuery, selectedEditor]);

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-12">
      {/* Header & Tabs */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('system')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'system'
                ? 'bg-sky-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>บันทึกกิจกรรมระบบ ({filteredSystemLogs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('hospital')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'hospital'
                ? 'bg-sky-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>ประวัติแก้ไขสัญญา รพ. ({filteredHospitalLogs.length})</span>
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-800 bg-sky-50 px-2.5 py-1 rounded-lg border border-sky-200 w-fit">
          <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
          <span>
            {isSuperAdmin
              ? 'เห็นข้อมูลทุกภูมิภาค (Super Admin)'
              : `เฉพาะพื้นที่ ${userProfile ? RBAC_REGION_LABELS[userProfile.region].shortLabel : currentRole.allowedRegions.join(', ')}`}
          </span>
        </span>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={
              activeTab === 'system'
                ? 'ค้นหาชื่อผู้ใช้งาน, action, module, รายละเอียด...'
                : 'ค้นหา รพ., H-Code, ผู้แก้ไข, รายละเอียด...'
            }
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-sky-600 focus:bg-white"
          />
        </div>

        {activeTab === 'system' ? (
          <div className="flex items-center gap-2">
            <select
              value={selectedModule}
              onChange={(e) => setSelectedModule(e.target.value)}
              className="p-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-sky-600"
            >
              <option value="all">ทุก Module</option>
              {modules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            {isSuperAdmin && (
              <select
                value={selectedRegionFilter}
                onChange={(e) => setSelectedRegionFilter(e.target.value)}
                className="p-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-sky-600"
              >
                <option value="all">ทุกภูมิภาค</option>
                {RBAC_REGIONS.map((reg) => (
                  <option key={reg} value={reg}>
                    {RBAC_REGION_LABELS[reg].shortLabel}
                  </option>
                ))}
              </select>
            )}
          </div>
        ) : (
          <div className="sm:w-60">
            <select
              value={selectedEditor}
              onChange={(e) => setSelectedEditor(e.target.value)}
              className="w-full p-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-sky-600"
            >
              <option value="all">ผู้แก้ไขทั้งหมด (ทุกคน)</option>
              {editors.map((ed) => (
                <option key={ed} value={ed}>
                  {ed}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* SYSTEM ACTIVITY LOGS TAB */}
      {activeTab === 'system' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {logsError && (
            <div className="p-4 m-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 shrink-0" />
              <span>{logsError}</span>
            </div>
          )}

          {logsLoading ? (
            <div className="p-12 flex flex-col items-center gap-2 text-slate-500 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
              <span>กำลังโหลดบันทึกกิจกรรม...</span>
            </div>
          ) : filteredSystemLogs.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <Activity className="w-7 h-7 text-slate-300 mx-auto" />
              <h4 className="font-bold text-slate-900 text-sm">ยังไม่มีบันทึกกิจกรรม</h4>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">เวลา</th>
                    <th className="px-4 py-3">ผู้ดำเนินการ</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Module</th>
                    <th className="px-4 py-3">ภูมิภาค</th>
                    <th className="px-4 py-3">รายละเอียด / Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSystemLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatThaiDateTime(log.timestamp)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                        {log.userName}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 font-mono text-[10px] font-bold">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 font-medium">{log.module}</td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {log.region === 'all'
                          ? 'ทั้งหมด'
                          : RBAC_REGION_LABELS[log.region]?.shortLabel || log.region}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div>{log.details || '-'}</div>
                        {log.targetId && (
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            Target: {log.targetId}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* HOSPITAL AUDIT LOGS TAB */}
      {activeTab === 'hospital' && (
        <div className="space-y-3">
          {filteredHospitalLogs.length > 0 ? (
            filteredHospitalLogs.map((log) => {
              const parentHospital = hospitals.find((h) => h.id === log.hospitalId);
              return (
                <div
                  key={log.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 hover:border-slate-300 transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm">{log.hospitalName}</span>
                      <span className="text-[10px] font-mono font-bold bg-slate-900 text-white px-1.5 py-0.5 rounded">
                        H:{log.hcode}
                      </span>
                      <span className="text-xs text-slate-500">({log.region})</span>
                      <span className="text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded">
                        {log.action}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{log.timestamp}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80 text-xs text-slate-700 font-medium leading-relaxed">
                    {log.changesSummary}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-teal-700" />
                      <span>
                        ผู้บันทึก: <strong className="text-slate-800">{log.editorName}</strong>{' '}
                        <span className="text-slate-400">({log.editorRole})</span>
                      </span>
                    </div>

                    {parentHospital && (
                      <button
                        type="button"
                        onClick={() => onSelectHospital(parentHospital)}
                        className="text-sky-700 hover:text-sky-800 font-semibold flex items-center gap-1 text-[11px] cursor-pointer"
                      >
                        <span>ดูแฟ้ม รพ.</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-10 bg-white rounded-xl border border-slate-200 text-center space-y-1.5">
              <History className="w-7 h-7 text-slate-400 mx-auto" />
              <h4 className="font-bold text-slate-900 text-sm">ไม่พบประวัติการแก้ไข</h4>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
