/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Sidebar, ViewType } from './components/Sidebar';
import { Header } from './components/Header';
import { ExecutiveDashboard } from './components/ExecutiveDashboard';
import {
  HospitalDirectorySearch,
  QuickContactUpdatePayload,
} from './components/HospitalDirectorySearch';
import { EnterpriseGateway } from './components/EnterpriseGateway';
import { AmTaskPipeline } from './components/AmTaskPipeline';
import { LegalStampDashboard } from './components/LegalStampDashboard';
import { HospitalDetailModal } from './components/HospitalDetailModal';
import { HospitalFormModal } from './components/HospitalFormModal';
import { PendingReviewsModal } from './components/PendingReviewsModal';
import { AuditLogDashboard } from './components/AuditLogDashboard';
import { DispatchAlertModal } from './components/DispatchAlertModal';
import { ExcelModal } from './components/ExcelModal';
import { GoogleSheetsBillingModal } from './components/GoogleSheetsBillingModal';
import { PillarSummaryDashboard } from './components/PillarSummaryDashboard';
import { DocumentRequestsCenter } from './components/DocumentRequestsCenter';
import { FinanceBillingDashboard } from './components/FinanceBillingDashboard';
import { ContractAnalyticsDashboard, AnalyticsTab } from './components/ContractAnalyticsDashboard';
import { QuotationGeneratorDashboard } from './components/QuotationGeneratorDashboard';
import { CentralRequestsHub } from './components/CentralRequestsHub';
import { UserManagementDashboard } from './components/UserManagementDashboard';
import { RegistrationApprovalDashboard } from './components/RegistrationApprovalDashboard';
import {
  ROLES_CONFIG,
  RoleConfig,
  HospitalContract,
  AuditLogEntry,
  PendingChangeRequest,
  INITIAL_PENDING_REQUESTS,
  DocumentDispatchRequest,
  INITIAL_DOCUMENT_REQUESTS,
  enrichHospitalAnalytics,
} from './data/contractsData';
import { findMatchingHospitalIndex } from './utils/excelHospitalImport';
import {
  RbacUserProfile,
  AuthRegistrationGateState,
  RegistrationRequestRecord,
  buildRoleConfigFromRbac,
  getRbacPermissions,
  isApprovedUserStatus,
  isCentralOrSuperAdmin,
} from './types/rbac';
import {
  getCurrentAuthorizedUser,
  subscribeToAuthState,
  signOutUser,
  QuotationFirestoreRecord,
  subscribeQuotations,
  subscribeHospitals,
  subscribeRegistrationRequests,
  saveHospitalsBatchToFirestore,
  saveSingleHospitalToFirestore,
  deleteAllHospitalsFromFirestore,
  sanitizeHospitalDocId,
  formatFirestoreErrorThai,
} from './firebase';

const PENDING_KEY = 'healthrider_pending_requests_v4';
const DOC_REQUESTS_KEY = 'medicomm_doc_requests_v1';
const AUTH_ROLE_KEY = 'healthrider_auth_role_v3';

export default function App() {
  // Firebase Authentication & RBAC Profile Gate
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [userProfile, setUserProfile] = useState<RbacUserProfile | null>(null);
  const [authGateError, setAuthGateError] = useState<string | null>(null);
  const [authGateState, setAuthGateState] = useState<AuthRegistrationGateState | null>(null);
  const [registrationRequests, setRegistrationRequests] = useState<RegistrationRequestRecord[]>([]);
  const [registrationsLoading, setRegistrationsLoading] = useState<boolean>(false);
  const [registrationsError, setRegistrationsError] = useState<string | null>(null);

  const isAuthenticated = Boolean(userProfile && isApprovedUserStatus(userProfile.status));
  const loggedInEmail = userProfile?.email || '';
  const loggedInDisplayName = userProfile?.name || '';
  const rbacPerms = userProfile ? getRbacPermissions(userProfile.role) : null;

  const currentRole: RoleConfig = React.useMemo(
    () => (userProfile ? buildRoleConfigFromRbac(userProfile) : ROLES_CONFIG.admin),
    [userProfile]
  );

  const [currentView, setCurrentView] = useState<ViewType>('command');
  const [analyticsInitialTab, setAnalyticsInitialTab] = useState<AnalyticsTab>('all');
  const [selectedFiscalYear, setSelectedFiscalYear] = useState<'2570'>('2570');

  // Hospitals load directly from IndexedDB via subscribeHospitals (zero localStorage quota issues)
  const [hospitals, setHospitals] = useState<HospitalContract[]>([]);

  // Initialize pending change requests (without legacy seed mock records)
  const [pendingRequests, setPendingRequests] = useState<PendingChangeRequest[]>(() => {
    try {
      const saved = localStorage.getItem(PENDING_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
            .filter((req: PendingChangeRequest) => !/^req-00[12]$/.test(req.id))
            .map((req: PendingChangeRequest) => ({
              ...req,
              reviewNotes: typeof req.reviewNotes === 'string'
                ? req.reviewNotes.replace(/Health Rider\s*/gi, '')
                : req.reviewNotes,
              proposedData: req.proposedData
                ? {
                    ...req.proposedData,
                    contractCategory: typeof req.proposedData.contractCategory === 'string'
                      ? req.proposedData.contractCategory.replace(/Health Rider\s*/gi, '')
                      : req.proposedData.contractCategory,
                  }
                : req.proposedData,
            }));
        }
      }
    } catch (e) {
      console.warn('Could not read pending requests from localStorage', e);
    }
    return INITIAL_PENDING_REQUESTS;
  });

  const [selectedHospital, setSelectedHospital] = useState<HospitalContract | null>(null);
  const [editingHospital, setEditingHospital] = useState<HospitalContract | null>(null);
  const [isAddingHospital, setIsAddingHospital] = useState<boolean>(false);
  const [isPendingReviewsOpen, setIsPendingReviewsOpen] = useState<boolean>(false);
  const [isGoogleSheetsSyncOpen, setIsGoogleSheetsSyncOpen] = useState<boolean>(false);
  const [dispatchAlertState, setDispatchAlertState] = useState<{ hospital: HospitalContract; alertType: string } | null>(null);
  const [excelModalMode, setExcelModalMode] = useState<'import' | 'export' | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>('05 ต.ค. 2569 15:00 น.');
  const [notificationBanner, setNotificationBanner] = useState<string | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  // Document & Postal Dispatch Requests State (without legacy seed mock records)
  const [documentRequests, setDocumentRequests] = useState<DocumentDispatchRequest[]>(() => {
    try {
      const saved = localStorage.getItem(DOC_REQUESTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter(
            (req: DocumentDispatchRequest) => !/^doc-req-[1-4]$/.test(req.id)
          );
        }
      }
    } catch (e) {
      console.warn('Could not read document requests from localStorage', e);
    }
    return INITIAL_DOCUMENT_REQUESTS;
  });
  const [docRequestPreselectedHospital, setDocRequestPreselectedHospital] = useState<HospitalContract | null>(null);
  const [selectedDocRequestIdForCenter, setSelectedDocRequestIdForCenter] = useState<string | null>(null);
  const [selectedHospitalReviewId, setSelectedHospitalReviewId] = useState<string | null>(null);
  const [quotationPreselectedHospital, setQuotationPreselectedHospital] = useState<HospitalContract | null>(null);
  const [selectedQuotationIdForGenerator, setSelectedQuotationIdForGenerator] = useState<string | null>(null);

  // Shared Firestore Quotation Approval Queue
  const [quotations, setQuotations] = useState<QuotationFirestoreRecord[]>([]);
  const [quotationsLoading, setQuotationsLoading] = useState<boolean>(true);
  const [quotationsError, setQuotationsError] = useState<string | null>(null);

  // Firestore Hospital Registry Persistence States
  const [hospitalsLoading, setHospitalsLoading] = useState<boolean>(false);
  const [hospitalsSaving, setHospitalsSaving] = useState<boolean>(false);
  const [hasUnsavedHospitalChanges, setHasUnsavedHospitalChanges] = useState<boolean>(false);
  const [hospitalsSavedAtLabel, setHospitalsSavedAtLabel] = useState<string | null>(null);
  const hasClearedHospitalsRef = useRef<boolean>(false);
  const hospitalsRef = useRef<HospitalContract[]>(hospitals);
  useEffect(() => {
    hospitalsRef.current = hospitals;
  }, [hospitals]);

  // Sync pending requests to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify(pendingRequests));
    } catch (e) {
      console.warn('Could not save pending requests to localStorage', e);
    }
  }, [pendingRequests]);

  // Sync document requests to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(DOC_REQUESTS_KEY, JSON.stringify(documentRequests));
    } catch (e) {
      console.warn('Could not save document requests to localStorage', e);
    }
  }, [documentRequests]);

  // Persist session via Firebase Auth onAuthStateChanged & enforce RBAC status == 'active'
  useEffect(() => {
    const unsub = subscribeToAuthState((profile, errMsg, gateState) => {
      if (profile && isApprovedUserStatus(profile.status)) {
        setUserProfile(profile);
        setAuthGateError(null);
        setAuthGateState(null);
      } else {
        setUserProfile(null);
        setAuthGateError(errMsg || null);
        setAuthGateState(gateState || null);
      }
      setIsAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Subscribe to registration approval queue ONLY for active Super Admins
  useEffect(() => {
    if (!isAuthReady || !isAuthenticated || userProfile?.role !== 'super_admin') {
      setRegistrationRequests([]);
      setRegistrationsLoading(false);
      setRegistrationsError(null);
      return;
    }
    setRegistrationsLoading(true);
    setRegistrationsError(null);
    const unsub = subscribeRegistrationRequests(
      (items) => {
        setRegistrationRequests(items);
        setRegistrationsLoading(false);
      },
      (errMsg) => {
        setRegistrationsError(errMsg);
        setRegistrationsLoading(false);
      }
    );
    return () => unsub();
  }, [isAuthReady, isAuthenticated, userProfile?.role]);

  // Subscribe to Firestore quotations once authenticated
  useEffect(() => {
    const uid = userProfile?.uid;
    if (!isAuthReady || !isAuthenticated || !uid) {
      setQuotations([]);
      setQuotationsLoading(false);
      return;
    }
    setQuotationsLoading(true);
    setQuotationsError(null);
    const unsub = subscribeQuotations(
      uid,
      currentRole.isCentralAdmin,
      (items) => {
        setQuotations(items);
        setQuotationsLoading(false);
      },
      (errMsg) => {
        setQuotationsError(errMsg);
        setQuotationsLoading(false);
      }
    );
    return () => unsub();
  }, [isAuthReady, isAuthenticated, userProfile?.uid, userProfile?.role, userProfile?.region, currentRole.isCentralAdmin]);

  // Subscribe to Firestore hospitals once authenticated (regional RBAC enforced server-side)
  useEffect(() => {
    const uid = userProfile?.uid;
    if (!isAuthReady || !isAuthenticated || !uid) {
      setHospitals([]);
      setHospitalsLoading(false);
      return;
    }

    setHospitalsLoading(true);
    const unsub = subscribeHospitals(
      uid,
      currentRole.isCentralAdmin,
      (remoteItems) => {
        setHospitalsLoading(false);
        hasClearedHospitalsRef.current = false;
        const enriched = remoteItems.map((h, idx) => enrichHospitalAnalytics(h, idx));
        setHospitals(enriched);
        setHasUnsavedHospitalChanges(false);
        setSelectedHospital((prev) =>
          prev ? enriched.find((item) => item.id === prev.id) || null : null
        );
      },
      (errMsg) => {
        setHospitalsLoading(false);
        console.warn('Could not sync hospitals from Firestore:', errMsg);
      }
    );

    return () => unsub();
  }, [isAuthReady, isAuthenticated, userProfile?.uid, userProfile?.role, userProfile?.region, currentRole.isCentralAdmin]);

  const triggerToast = (msg: string) => {
    setNotificationBanner(msg);
    setTimeout(() => setNotificationBanner(null), 4500);
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      const now = new Date();
      const thaiMonths = [
        'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
        'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
      ];
      const thaiYear = now.getFullYear() + 543;
      const formatted = `${now.getDate()} ${thaiMonths[now.getMonth()]} ${thaiYear} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น.`;
      setLastUpdated(formatted);
      setIsRefreshing(false);
      triggerToast(`รีเฟรชข้อมูลล่าสุดแล้ว (${formatted})`);
    }, 600);
  };

  const handleNavigateToHospital = (hospitalName: string) => {
    const found = hospitals.find((h) => h.name.includes(hospitalName) || hospitalName.includes(h.name));
    if (found) {
      setSelectedHospital(found);
    } else {
      triggerToast(`เปิดข้อมูล ${hospitalName}`);
    }
  };

  const formatCurrentThaiTime = () => {
    const now = new Date();
    const thaiMonths = [
      'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
      'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
    ];
    return `${now.getDate()} ${thaiMonths[now.getMonth()]} ${now.getFullYear() + 543} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น.`;
  };

  const persistSingleHospitalAsync = (hospital: HospitalContract) => {
    const currentUser = getCurrentAuthorizedUser();
    if (!isAuthenticated || !currentUser) {
      setHasUnsavedHospitalChanges(true);
      return;
    }
    setHospitalsSaving(true);
    void saveSingleHospitalToFirestore(hospital)
      .then(() => {
        setHasUnsavedHospitalChanges(false);
        setHospitalsSavedAtLabel(formatCurrentThaiTime());
      })
      .catch((err) => {
        console.error('Failed to persist hospital:', err);
        setHasUnsavedHospitalChanges(true);
        triggerToast('อัปเดตบนหน้าจอแล้ว แต่ไม่สามารถบันทึกข้อมูลถาวรได้ กรุณากดปุ่ม "บันทึกข้อมูล" อีกครั้ง');
      })
      .finally(() => {
        setHospitalsSaving(false);
      });
  };

  const handleImportHospitals = async (importedHospitals: HospitalContract[]) => {
    if (!currentRole.canImport) {
      triggerToast('เฉพาะ Admin ส่วนกลางเท่านั้นที่ Import Excel ได้');
      return;
    }

    const nextList = [...hospitals];
    let updatedCount = 0;
    let addedCount = 0;
    const newOnes: HospitalContract[] = [];
    const updatedOnes: HospitalContract[] = [];

    importedHospitals.forEach((rawItem, idx) => {
      const enriched = enrichHospitalAnalytics(rawItem, idx);

      // Match primarily by HCODE and ชื่อโรงพยาบาล against existing hospitals
      const existingIdx = findMatchingHospitalIndex(
        enriched.hcode,
        enriched.name,
        nextList
      );

      if (existingIdx >= 0) {
        const preservedId = sanitizeHospitalDocId(nextList[existingIdx].id, idx);
        const mergedItem = { ...enriched, id: preservedId };
        nextList[existingIdx] = mergedItem;
        const alreadyUpdatedIdx = updatedOnes.findIndex((u) => u.id === preservedId);
        if (alreadyUpdatedIdx >= 0) {
          updatedOnes[alreadyUpdatedIdx] = mergedItem;
        } else {
          updatedOnes.push(mergedItem);
          updatedCount++;
        }
      } else {
        // Also check duplicates within newly added Excel rows by HCODE and ชื่อโรงพยาบาล
        const dupNewIdx = findMatchingHospitalIndex(
          enriched.hcode,
          enriched.name,
          newOnes
        );
        if (dupNewIdx >= 0) {
          const preservedNewId = sanitizeHospitalDocId(newOnes[dupNewIdx].id, idx);
          newOnes[dupNewIdx] = { ...enriched, id: preservedNewId };
        } else {
          const safeItem = {
            ...enriched,
            id: sanitizeHospitalDocId(enriched.id, idx),
          };
          newOnes.push(safeItem);
          addedCount++;
        }
      }
    });

    hasClearedHospitalsRef.current = false;
    const mergedHospitals = [...nextList, ...newOnes];
    const affectedHospitals = [...newOnes, ...updatedOnes];
    setHospitals(mergedHospitals);

    const formattedNow = formatCurrentThaiTime();
    setLastUpdated(formattedNow);

    setHospitalsSaving(true);
    try {
      await saveHospitalsBatchToFirestore(affectedHospitals);
      setHasUnsavedHospitalChanges(false);
      setHospitalsSavedAtLabel(formattedNow);
      triggerToast(
        `นำเข้าและบันทึกข้อมูลถาวรสำเร็จ (เพิ่มใหม่ ${addedCount} แห่ง · อัปเดต ${updatedCount} แห่ง)`
      );
    } catch (err) {
      setHasUnsavedHospitalChanges(true);
      const reason = formatFirestoreErrorThai(err);
      triggerToast(reason);
      throw new Error(reason);
    } finally {
      setHospitalsSaving(false);
    }
  };

  const handleSaveAllHospitalsToFirestore = async () => {
    if (!currentRole.canImport && !currentRole.isCentralAdmin) {
      triggerToast('เฉพาะ Admin ส่วนกลางเท่านั้นที่บันทึกข้อมูลทะเบียนได้');
      return;
    }
    setHospitalsSaving(true);
    try {
      if (hospitals.length === 0) {
        await deleteAllHospitalsFromFirestore([]);
      } else {
        await saveHospitalsBatchToFirestore(hospitals);
      }
      const formattedNow = formatCurrentThaiTime();
      setLastUpdated(formattedNow);
      setHospitalsSavedAtLabel(formattedNow);
      setHasUnsavedHospitalChanges(false);
      triggerToast(
        `บันทึกข้อมูลทะเบียนโรงพยาบาล ${hospitals.length.toLocaleString()} แห่งเข้าสู่ระบบถาวรสำเร็จ`
      );
    } catch (err) {
      console.error('Explicit hospital batch save failed:', err);
      triggerToast(formatFirestoreErrorThai(err));
    } finally {
      setHospitalsSaving(false);
    }
  };

  const handleClearAllHospitals = async () => {
    if (!currentRole.canImport) {
      triggerToast('เฉพาะ Admin ส่วนกลางเท่านั้นที่ล้างข้อมูลทะเบียนได้');
      return;
    }
    const idsToDelete = hospitals.map((h) => h.id);
    hasClearedHospitalsRef.current = true;
    setHospitals([]);
    setSelectedHospital(null);
    setHospitalsSaving(true);
    try {
      await deleteAllHospitalsFromFirestore(idsToDelete);
      setHasUnsavedHospitalChanges(false);
      setHospitalsSavedAtLabel(formatCurrentThaiTime());
      triggerToast('ลบข้อมูลโรงพยาบาลทั้งหมดออกจากฐานข้อมูลเหลือ 0 แห่งแล้ว');
    } catch (err) {
      console.error('Failed to delete hospitals from storage:', err);
      setHasUnsavedHospitalChanges(true);
      triggerToast('ล้างข้อมูลหน้าจอแล้ว แต่ไม่สามารถลบออกจากฐานข้อมูลได้ กรุณาลองอีกครั้ง');
    } finally {
      setHospitalsSaving(false);
    }
  };

  const handleRoleChange = (_newRole: RoleConfig) => {
    // Role & region are strictly controlled by Super Admin via Firestore RBAC.
    triggerToast('สิทธิ์และภูมิภาคถูกกำหนดโดย Super Admin ส่วนกลางเท่านั้น');
  };

  const handleAuthSuccess = (profile: RbacUserProfile) => {
    setUserProfile(profile);
    setAuthGateError(null);
    setAuthGateState(null);
    setIsAuthReady(true);
    triggerToast(`เข้าสู่ระบบสำเร็จ (${profile.name} · ${profile.role})`);
    setCurrentView(isCentralOrSuperAdmin(profile.role) ? 'central_inbox' : 'command');
  };

  const handleLogout = async () => {
    try {
      await signOutUser();
    } catch (e) {
      console.warn(e);
    }
    setUserProfile(null);
    setHospitals([]);
    setQuotations([]);
    setRegistrationRequests([]);
    setAuthGateError(null);
    setAuthGateState(null);
    triggerToast('ออกจากระบบแล้ว');
  };

  const handleOpenAddHospital = () => {
    if (rbacPerms?.isReadOnly) {
      triggerToast('สิทธิ์ Viewer เป็นโหมดอ่านอย่างเดียว ไม่สามารถเพิ่มโรงพยาบาลได้');
      return;
    }
    setEditingHospital(null);
    setIsAddingHospital(true);
  };

  const handleOpenEditHospital = (hospital: HospitalContract) => {
    if (rbacPerms?.isReadOnly) {
      triggerToast('สิทธิ์ Viewer เป็นโหมดอ่านอย่างเดียว ไม่สามารถแก้ไขข้อมูลได้');
      return;
    }
    // Check regional permission
    if (!currentRole.isCentralAdmin && !currentRole.allowedRegions.includes(hospital.region)) {
      triggerToast(`แก้ไขได้เฉพาะโรงพยาบาลใน ${currentRole.allowedRegions.join(', ')}`);
      return;
    }
    setEditingHospital(hospital);
    setIsAddingHospital(false);
  };

  // 1. Direct Save: ONLY for Central Admin
  const handleDirectSave = (savedHospital: HospitalContract, _auditEntry: AuditLogEntry) => {
    const normalizedHospital = enrichHospitalAnalytics(
      { ...savedHospital, id: sanitizeHospitalDocId(savedHospital.id) },
      0
    );
    hasClearedHospitalsRef.current = false;
    setHospitals((prev) => {
      const existingIdx = prev.findIndex((h) => h.id === normalizedHospital.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = normalizedHospital;
        return copy;
      } else {
        return [normalizedHospital, ...prev];
      }
    });

    setEditingHospital(null);
    setIsAddingHospital(false);

    if (selectedHospital && selectedHospital.id === normalizedHospital.id) {
      setSelectedHospital(normalizedHospital);
    }

    persistSingleHospitalAsync(normalizedHospital);
    triggerToast(`บันทึกข้อมูล ${normalizedHospital.name} สำเร็จ`);
  };

  // 2. Submit for Review: For Regional AMs
  const handleSubmitPendingReview = (changeRequest: PendingChangeRequest) => {
    if (rbacPerms?.isReadOnly) {
      triggerToast('สิทธิ์ Viewer เป็นโหมดอ่านอย่างเดียว ไม่สามารถส่งคำขอแก้ไขได้');
      return;
    }
    setPendingRequests((prev) => [changeRequest, ...prev]);

    setEditingHospital(null);
    setIsAddingHospital(false);

    triggerToast(`ส่งคำขอ ${changeRequest.hospitalName} ให้ส่วนกลางตรวจสอบแล้ว`);
  };

  // Quick update Address, Responsible Person & Email from Hospital Directory
  const handleQuickUpdateHospitalInfo = (
    hospital: HospitalContract,
    updates: QuickContactUpdatePayload
  ) => {
    if (rbacPerms?.isReadOnly) {
      triggerToast('สิทธิ์ Viewer เป็นโหมดอ่านอย่างเดียว ไม่สามารถแก้ไขข้อมูลได้');
      return;
    }
    const timestampStr = formatCurrentThaiTime();
    const updatedHospital: HospitalContract = {
      ...hospital,
      province: updates.address.province || hospital.province,
      address: updates.address,
      amName: updates.amName,
      amPhone: updates.amPhone,
      amEmail: updates.amEmail,
      lastUpdated: currentRole.isCentralAdmin ? timestampStr : 'รอตรวจสอบจากส่วนกลาง',
    };

    const auditEntry: AuditLogEntry = {
      id: `audit-${Date.now()}`,
      timestamp: timestampStr,
      editorName: currentRole.name,
      editorRole: currentRole.name,
      action: 'ปรับปรุงที่อยู่',
      changesSummary: `อัปเดตที่อยู่ รพ. / ผู้รับผิดชอบ (${updates.amName}) / Email (${updates.amEmail})`,
    };

    if (currentRole.isCentralAdmin) {
      updatedHospital.auditLogs = [auditEntry, ...(hospital.auditLogs || [])];
      handleDirectSave(updatedHospital, auditEntry);
    } else {
      const changeRequest: PendingChangeRequest = {
        id: `req-${Date.now()}`,
        hospitalId: hospital.id,
        hospitalName: hospital.name,
        hcode: hospital.hcode,
        region: hospital.region,
        proposerName: currentRole.amName || currentRole.name,
        proposerRole: currentRole.id,
        proposerEmail: loggedInEmail || `${currentRole.id}@gmail.com`,
        submittedAt: timestampStr,
        requestType: 'update_contract',
        status: 'pending',
        reviewNotes: `AM ขอปรับปรุงที่อยู่ รพ. และข้อมูลผู้รับผิดชอบ (${updates.amName} / ${updates.amEmail})`,
        originalData: {
          contractNumber: hospital.contractNumber,
          contractStartDate: hospital.contractStartDate,
          contractExpiryDate: hospital.contractExpiryDate,
          contractDuration: hospital.contractDuration,
          contractCategory: hospital.contractCategory,
          contractBillingType: hospital.contractBillingType,
          totalBudget: hospital.totalBudget,
          poAmount: hospital.poAmount,
          contractStatus: hospital.contractStatus,
        },
        proposedData: updatedHospital,
      };
      handleSubmitPendingReview(changeRequest);
    }
  };

  // 3. Central Admin Decision Actions:
  // - อนุมัติ → นำข้อมูลที่ AM เสนอมาอัปเดตใน Database หลัก
  const handleApproveRequest = (requestId: string, notes?: string) => {
    const req = pendingRequests.find((r) => r.id === requestId);
    if (!req) return;

    const now = new Date();
    const thaiMonths = [
      'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
      'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
    ];
    const timestampStr = `${now.getDate()} ${thaiMonths[now.getMonth()]} ${now.getFullYear() + 543} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น.`;

    // Audit log for this approval
    const auditEntry: AuditLogEntry = {
      id: `audit-${Date.now()}`,
      timestamp: timestampStr,
      editorName: `${currentRole.name} (${loggedInEmail})`,
      editorRole: currentRole.name,
      action: 'ส่วนกลางอนุมัติคำขอ',
      changesSummary: `ส่วนกลางอนุมัติคำขอแก้ไขจาก ${req.proposerName}: เลขที่สัญญา ${req.proposedData.contractNumber} วงเงิน ${req.proposedData.contractBillingType === 'monthly_billing' ? 'รายเดือน' : req.proposedData.totalBudget.toLocaleString() + ' บาท'}${notes ? ' (หมายเหตุ: ' + notes + ')' : ''}`,
    };

    const finalHospitalToSave = enrichHospitalAnalytics(
      {
        ...req.proposedData,
        id: sanitizeHospitalDocId(req.proposedData.id),
        lastUpdated: 'อนุมัติโดยส่วนกลาง',
        auditLogs: [auditEntry, ...(req.proposedData.auditLogs || [])],
      },
      0
    );

    hasClearedHospitalsRef.current = false;
    // Update main database
    setHospitals((prev) => {
      const idx = prev.findIndex((h) => h.id === req.hospitalId || h.hcode === req.hcode);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = finalHospitalToSave;
        return copy;
      } else {
        return [finalHospitalToSave, ...prev];
      }
    });
    persistSingleHospitalAsync(finalHospitalToSave);

    // Update request status to approved
    setPendingRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'approved' as const,
              reviewedBy: currentRole.name,
              reviewedAt: timestampStr,
              reviewNotes: notes || r.reviewNotes,
            }
          : r
      )
    );

    triggerToast(`อนุมัติคำขอ ${req.hospitalName} สำเร็จ`);
  };

  // - ไม่อนุมัติ → คงข้อมูลเดิมไว้
  const handleRejectRequest = (requestId: string, reason: string) => {
    const req = pendingRequests.find((r) => r.id === requestId);
    if (!req) return;

    const now = new Date();
    const thaiMonths = [
      'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
      'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
    ];
    const timestampStr = `${now.getDate()} ${thaiMonths[now.getMonth()]} ${now.getFullYear() + 543} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น.`;

    setPendingRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'rejected' as const,
              reviewedBy: currentRole.name,
              reviewedAt: timestampStr,
              reviewNotes: `[ไม่อนุมัติ] ${reason}`,
            }
          : r
      )
    );

    triggerToast(`ไม่อนุมัติคำขอ ${req.hospitalName}`);
  };

  // - ส่งกลับให้แก้ไข → ให้ AM แก้ไขข้อมูลและส่งเข้ามาตรวจสอบใหม่
  const handleRequestRevision = (requestId: string, instructions: string) => {
    const req = pendingRequests.find((r) => r.id === requestId);
    if (!req) return;

    const now = new Date();
    const thaiMonths = [
      'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
      'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
    ];
    const timestampStr = `${now.getDate()} ${thaiMonths[now.getMonth()]} ${now.getFullYear() + 543} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น.`;

    setPendingRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'revision_requested' as const,
              reviewedBy: currentRole.name,
              reviewedAt: timestampStr,
              reviewNotes: `[ส่งกลับให้แก้ไข] ${instructions}`,
            }
          : r
      )
    );

    triggerToast(`ส่งคำขอ ${req.hospitalName} กลับให้แก้ไขแล้ว`);
  };

  const activePendingCount = pendingRequests.filter((r) => {
    if (r.status !== 'pending') return false;
    if (!currentRole.isCentralAdmin) {
      return currentRole.allowedRegions.includes(r.region);
    }
    return true;
  }).length;

  const activeDocRequestsCount = documentRequests.filter((r) => {
    if (r.status === 'shipped') return false;
    if (!currentRole.isCentralAdmin) {
      return currentRole.allowedRegions.includes(r.region);
    }
    return true;
  }).length;

  const activeQuotationPendingCount = quotations.filter((q) => {
    if (q.status === 'approved') return false;
    if (!currentRole.isCentralAdmin) {
      return currentRole.allowedRegions.includes(q.region);
    }
    return true;
  }).length;

  const totalCentralInboxCount =
    activePendingCount + activeDocRequestsCount + activeQuotationPendingCount;

  const registrationPendingCount = registrationRequests.filter(
    (r) => r.status === 'pending'
  ).length;

  const handleCreateDocumentRequest = (newReq: DocumentDispatchRequest) => {
    setDocumentRequests((prev) => [newReq, ...prev]);
    const stampText = newReq.stampDutyRequest?.required
      ? ` + ขออากรแสตมป์ ${newReq.stampDutyRequest.totalStampAmount.toLocaleString()} บาท`
      : '';
    const bgText = newReq.bgRequest?.required
      ? ` + ขอออก BG ${newReq.bgRequest.guaranteeAmount.toLocaleString()} บาท (${newReq.bgRequest.preferredBank})`
      : '';
    const deliveryText =
      newReq.deliveryMode === 'digital_only'
        ? ' (ขอเป็นไฟล์ดิจิทัล ไม่ต้องจัดส่ง รพ.)'
        : ` ส่งไปรษณีย์ถึง ${newReq.hospitalName}`;
    const refText =
      newReq.referenceDocNumber && newReq.referenceDocNumber !== '-'
        ? ` อ้างอิง ${newReq.referenceDocNumber}`
        : '';
    const auditEntry: AuditLogEntry = {
      id: `audit-doc-${Date.now()}`,
      timestamp: newReq.requestedAt,
      editorName: newReq.requesterName,
      editorRole: currentRole.name,
      action: 'แจ้งขอเอกสารจากส่วนกลาง',
      changesSummary: `แจ้งขอเอกสาร (${newReq.requestNumber})${refText}${stampText}${bgText}${deliveryText}`,
    };
    const targetHosp = hospitals.find((h) => h.id === newReq.hospitalId);
    if (targetHosp) {
      const updatedTargetHosp: HospitalContract = {
        ...targetHosp,
        auditLogs: [auditEntry, ...(targetHosp.auditLogs || [])],
      };
      setHospitals((prev) =>
        prev.map((h) => (h.id === newReq.hospitalId ? updatedTargetHosp : h))
      );
      persistSingleHospitalAsync(updatedTargetHosp);
    }
    triggerToast(`ส่งคำขอ ${newReq.requestNumber} (${newReq.hospitalName}) สำเร็จ`);
  };

  const handleUpdateDocumentRequest = (updatedReq: DocumentDispatchRequest, toastMessage: string) => {
    setDocumentRequests((prev) =>
      prev.map((r) => (r.id === updatedReq.id ? updatedReq : r))
    );
    const stampInfo = updatedReq.stampDutyRequest;
    const shouldSyncStampStatus =
      stampInfo?.required &&
      (stampInfo.fulfillmentStatus === 'prepared' || stampInfo.fulfillmentStatus === 'sent');

    const bgInfo = updatedReq.bgRequest;
    const shouldSyncBgStatus =
      bgInfo?.required &&
      (bgInfo.fulfillmentStatus === 'issued' || bgInfo.fulfillmentStatus === 'sent');

    if (
      updatedReq.status === 'shipped' ||
      shouldSyncStampStatus ||
      shouldSyncBgStatus
    ) {
      const stampNote = stampInfo?.required
        ? ` (อากรแสตมป์ ${stampInfo.totalStampAmount.toLocaleString()} บ.${stampInfo.receiptOrSerialNumber ? ' เลขที่ ' + stampInfo.receiptOrSerialNumber : ''})`
        : '';
      const bgNote = bgInfo?.required
        ? ` (BG ${bgInfo.guaranteeAmount.toLocaleString()} บ.${bgInfo.issuedBgNumber ? ' เลขที่ ' + bgInfo.issuedBgNumber : ''})`
        : '';
      const auditEntry: AuditLogEntry = {
        id: `audit-doc-upd-${Date.now()}`,
        timestamp: updatedReq.shippedAt || updatedReq.requestedAt,
        editorName: currentRole.name,
        editorRole: currentRole.name,
        action: shouldSyncBgStatus ? 'อัปเดตหนังสือค้ำประกัน BG' : 'ลงนามและจัดส่งเอกสาร',
        changesSummary:
          updatedReq.deliveryMode === 'digital_only' && updatedReq.status === 'shipped'
            ? `ส่งมอบไฟล์ดิจิทัล (${updatedReq.requestNumber})${stampNote}${bgNote} สำหรับ ${updatedReq.hospitalName} เรียบร้อยแล้ว`
            : updatedReq.status === 'shipped'
            ? `ลงนามและจัดส่งไปรษณีย์ ${updatedReq.courierName} (${updatedReq.trackingNumber})${stampNote}${bgNote} ถึง ${updatedReq.hospitalName}`
            : `อัปเดตเอกสาร/อากร/BG (${updatedReq.requestNumber})${stampNote}${bgNote} แล้ว`,
      };
      const targetHosp = hospitals.find((h) => h.id === updatedReq.hospitalId);
      if (targetHosp) {
        const updatedTargetHosp: HospitalContract = {
          ...targetHosp,
          stampDutyStatus: shouldSyncStampStatus ? 'ชำระ e-Stamp แล้ว' : targetHosp.stampDutyStatus,
          hasBankGuarantee: shouldSyncBgStatus ? true : targetHosp.hasBankGuarantee,
          bankGuarantee:
            shouldSyncBgStatus && bgInfo
              ? {
                  bgNumber:
                    bgInfo.issuedBgNumber ||
                    targetHosp.bankGuarantee?.bgNumber ||
                    `BG-${updatedReq.hcode}`,
                  bankName: bgInfo.issuedBankName || bgInfo.preferredBank,
                  guaranteeAmount: bgInfo.guaranteeAmount,
                  guaranteePercent: bgInfo.guaranteePercent,
                  invitationDocNumber:
                    bgInfo.invitationDocNumber || targetHosp.bankGuarantee?.invitationDocNumber,
                  issueDate: bgInfo.bgStartDate || new Date().toISOString().slice(0, 10),
                  expiryDate: bgInfo.bgExpiryDate,
                  status: 'ค้ำประกันอยู่ (Active)',
                  fileName: bgInfo.bgFileName || targetHosp.bankGuarantee?.fileName,
                  uploadedAt: updatedReq.shippedAt || updatedReq.requestedAt,
                  uploadedBy: currentRole.name,
                  notes: bgInfo.bgNotes || targetHosp.bankGuarantee?.notes,
                }
              : targetHosp.bankGuarantee,
          auditLogs: [auditEntry, ...(targetHosp.auditLogs || [])],
        };
        setHospitals((prev) =>
          prev.map((h) => (h.id === updatedReq.hospitalId ? updatedTargetHosp : h))
        );
        persistSingleHospitalAsync(updatedTargetHosp);
      }
    }
    triggerToast(toastMessage);
  };

  const handleOpenImportModal = () => {
    if (!currentRole.canImport) {
      triggerToast('เฉพาะ Admin ส่วนกลางเท่านั้นที่ Import Excel ได้');
      return;
    }
    setExcelModalMode('import');
  };

  const handleOpenExportModal = () => {
    if (!currentRole.canExport) {
      triggerToast('เฉพาะ Admin ส่วนกลางเท่านั้นที่ Export Excel ได้');
      return;
    }
    setExcelModalMode('export');
  };

  // INITIALIZING FIREBASE AUTH SESSION
  if (!isAuthReady) {
    return (
      <div className="relative min-h-screen w-screen overflow-hidden bg-[#f6f8fb] text-slate-900 flex flex-col justify-center items-center p-6">
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none bg-[radial-gradient(60%_50%_at_18%_15%,rgba(14,165,233,0.08)_0%,transparent_70%),radial-gradient(55%_45%_at_85%_88%,rgba(15,23,42,0.05)_0%,transparent_72%)]"
        />
        <div className="relative z-10 bg-white rounded-2xl border border-slate-200/80 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.14)] px-8 py-6 flex flex-col items-center gap-3">
          <div className="w-7 h-7 rounded-full border-2 border-sky-600 border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-slate-600">กำลังตรวจสอบสิทธิ์เข้าใช้งาน Health Rider Center...</p>
        </div>
      </div>
    );
  }

  // BEFORE LOGIN: Firebase Auth Email + Password Login Gate
  if (!isAuthenticated) {
    return (
      <div className="relative h-screen w-screen overflow-y-auto bg-[#f6f8fb] text-slate-900">
        {/* Ultra-minimal Modern Canvas: soft tonal washes + hairline grid */}
        <div aria-hidden="true" className="fixed inset-0 overflow-hidden pointer-events-none">
          <div className="absolute inset-0 bg-[radial-gradient(65%_55%_at_15%_12%,rgba(14,165,233,0.09)_0%,transparent_68%),radial-gradient(60%_50%_at_88%_90%,rgba(51,65,85,0.06)_0%,transparent_70%),radial-gradient(45%_40%_at_82%_16%,rgba(2,132,199,0.05)_0%,transparent_65%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(15,23,42,0.032)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.032)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_50%,black_25%,transparent_88%)]" />
        </div>

        {notificationBanner && (
          <div className="fixed top-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-xl text-xs font-medium flex items-center gap-2 border border-slate-700">
            <span>{notificationBanner}</span>
          </div>
        )}

        <div className="relative z-10 min-h-full flex flex-col justify-center items-center p-4 sm:p-6 py-10 gap-5">
          <div className="max-w-[468px] w-full bg-white text-slate-900 rounded-2xl shadow-[0_24px_60px_-24px_rgba(15,23,42,0.12),0_4px_16px_-6px_rgba(15,23,42,0.05)] p-6 sm:p-9 border border-slate-200/80">
            <EnterpriseGateway
              onAuthSuccess={handleAuthSuccess}
              gateState={authGateState}
              onGateStateChange={setAuthGateState}
              initialError={authGateError}
            />
          </div>
          <p className="text-[11px] font-medium tracking-wide text-slate-400 select-none">
            Local Life Platform · Health Rider Enterprise
          </p>
        </div>
      </div>
    );
  }

  // AFTER LOGIN: Full Dashboard Experience with Clean White Left Sidebar Tabbar
  return (
    <div className="h-screen w-screen flex bg-slate-50 overflow-hidden text-slate-900">
      {/* Left Sidebar Tabbar Navigation */}
      <Sidebar
        currentView={currentView}
        setCurrentView={setCurrentView}
        currentRole={currentRole}
        setCurrentRole={handleRoleChange}
        userProfile={userProfile}
        pendingCount={activePendingCount}
        onOpenPendingReviews={() => {
          setCurrentView('central_inbox');
          setIsMobileSidebarOpen(false);
        }}
        userEmail={loggedInEmail}
        onLogout={handleLogout}
        totalHospitalsCount={hospitals.length}
        isMobileOpen={isMobileSidebarOpen}
        setIsMobileOpen={setIsMobileSidebarOpen}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        onOpenGoogleSheetsSync={() => setIsGoogleSheetsSyncOpen(true)}
        docRequestsPendingCount={activeDocRequestsCount}
        quotationPendingCount={activeQuotationPendingCount}
        centralInboxCount={totalCentralInboxCount}
        registrationPendingCount={registrationPendingCount}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-slate-50">
        {/* Top Header Bar */}
        <Header
          currentView={currentView}
          setCurrentView={setCurrentView}
          currentRole={currentRole}
          setCurrentRole={handleRoleChange}
          userProfile={userProfile}
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
          lastUpdatedTime={lastUpdated}
          hospitals={hospitals}
          onSelectHospital={setSelectedHospital}
          userEmail={loggedInEmail}
          onLogout={handleLogout}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
          pendingCount={totalCentralInboxCount}
          onOpenPendingReviews={() => setCurrentView('central_inbox')}
        />

        {/* Global Toast Notification */}
        {notificationBanner && (
          <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-xl text-xs font-medium flex items-center gap-2 border border-slate-700 animate-in slide-in-from-top-2 duration-200">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>{notificationBanner}</span>
          </div>
        )}

        {/* Scrollable Viewport Container - Ensures Perfect Fit & No Overflow */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5 lg:p-6 min-w-0">
          <div className="max-w-7xl mx-auto w-full min-w-0 space-y-5">
            {currentView === 'command' && (
              <ExecutiveDashboard
                hospitals={hospitals}
                currentRole={currentRole}
                lastUpdated={lastUpdated}
                onRefresh={handleRefresh}
                isRefreshing={isRefreshing}
                onSelectHospital={setSelectedHospital}
                onOpenImportModal={handleOpenImportModal}
                onOpenExportModal={handleOpenExportModal}
                onOpenDispatchAlert={(hosp, alertType) => setDispatchAlertState({ hospital: hosp, alertType })}
                onNavigateToView={setCurrentView}
                onOpenAnalyticsTab={(tab) => {
                  setAnalyticsInitialTab(tab);
                  setCurrentView('analytics');
                }}
                selectedFiscalYear={selectedFiscalYear}
                onFiscalYearChange={setSelectedFiscalYear}
                onOpenAddHospital={handleOpenAddHospital}
                onEditHospital={handleOpenEditHospital}
                pendingReviewsCount={totalCentralInboxCount}
                onOpenPendingReviews={() => setCurrentView('central_inbox')}
              />
            )}

            {currentView === 'central_inbox' && (
              <CentralRequestsHub
                hospitals={hospitals}
                currentRole={currentRole}
                pendingHospitalRequests={pendingRequests}
                documentRequests={documentRequests}
                quotations={quotations}
                quotationsLoading={quotationsLoading}
                quotationsError={quotationsError}
                onSelectHospital={setSelectedHospital}
                onNavigateToView={setCurrentView}
                onOpenDocRequest={(reqId) => {
                  setSelectedDocRequestIdForCenter(reqId);
                  setCurrentView('doc_requests');
                }}
                onOpenHospitalReview={(reqId) => {
                  setSelectedHospitalReviewId(reqId || null);
                  setIsPendingReviewsOpen(true);
                }}
                onOpenQuotationInGenerator={(qtId) => {
                  setSelectedQuotationIdForGenerator(qtId);
                  setCurrentView('quotation');
                }}
                onNotify={triggerToast}
              />
            )}

            {currentView === 'analytics' && (
              <ContractAnalyticsDashboard
                hospitals={hospitals}
                currentRole={currentRole}
                initialTab={analyticsInitialTab}
                selectedFiscalYear={selectedFiscalYear}
                onFiscalYearChange={setSelectedFiscalYear}
                onSelectHospital={setSelectedHospital}
                onNavigateToView={setCurrentView}
                onOpenGoogleSheetsSync={() => setIsGoogleSheetsSyncOpen(true)}
              />
            )}

            {currentView === 'pillars' && (
              <PillarSummaryDashboard
                hospitals={hospitals}
                pendingRequests={pendingRequests}
                currentRole={currentRole}
                onSelectHospital={setSelectedHospital}
                onNavigateToView={setCurrentView}
                onOpenGoogleSheetsSync={() => setIsGoogleSheetsSyncOpen(true)}
                onOpenPendingReviews={() => setIsPendingReviewsOpen(true)}
              />
            )}

            {currentView === 'directory' && (
              <HospitalDirectorySearch
                hospitals={hospitals}
                currentRole={currentRole}
                onSelectHospital={setSelectedHospital}
                onAddNewHospital={handleOpenAddHospital}
                onEditHospital={handleOpenEditHospital}
                onQuickUpdateHospitalInfo={handleQuickUpdateHospitalInfo}
                onNavigateToFinance={() => setCurrentView('finance')}
                onOpenImportModal={handleOpenImportModal}
                onOpenExportModal={handleOpenExportModal}
                onClearAllHospitals={handleClearAllHospitals}
                onSaveHospitalsToCloud={handleSaveAllHospitalsToFirestore}
                isSavingHospitals={hospitalsSaving}
                isLoadingHospitals={hospitalsLoading}
                hasUnsavedChanges={hasUnsavedHospitalChanges}
                lastSavedLabel={hospitalsSavedAtLabel}
              />
            )}

            {currentView === 'finance' && (
              <FinanceBillingDashboard
                hospitals={hospitals}
                currentRole={currentRole}
                onSelectHospital={setSelectedHospital}
                onOpenGoogleSheetsSync={() => setIsGoogleSheetsSyncOpen(true)}
                onApplyBillingRecord={(updatedHospital, toastMessage) => {
                  setHospitals((prev) =>
                    prev.map((h) => (h.id === updatedHospital.id ? updatedHospital : h))
                  );
                  if (selectedHospital?.id === updatedHospital.id) {
                    setSelectedHospital(updatedHospital);
                  }
                  persistSingleHospitalAsync(updatedHospital);
                  triggerToast(toastMessage);
                }}
                onBatchUpdateHospitals={async (updatedHospitals, toastMessage, onProgress) => {
                  const changed = updatedHospitals.filter((uh) => {
                    const prev = hospitals.find((ph) => ph.id === uh.id);
                    return !prev || prev !== uh;
                  });
                  if (changed.length > 0 && isAuthenticated && getCurrentAuthorizedUser()) {
                    setHospitalsSaving(true);
                    try {
                      await saveHospitalsBatchToFirestore(changed, onProgress);
                      setHospitals(updatedHospitals);
                      if (selectedHospital) {
                        const refreshed = updatedHospitals.find((h) => h.id === selectedHospital.id);
                        if (refreshed) setSelectedHospital(refreshed);
                      }
                      setHasUnsavedHospitalChanges(false);
                      setHospitalsSavedAtLabel(formatCurrentThaiTime());
                    } catch (err) {
                      console.error('Failed to batch persist billing deletion:', err);
                      setHasUnsavedHospitalChanges(true);
                      throw err;
                    } finally {
                      setHospitalsSaving(false);
                    }
                  } else {
                    setHospitals(updatedHospitals);
                    onProgress?.(changed.length, changed.length);
                  }
                  triggerToast(toastMessage);
                }}
              />
            )}

            {currentView === 'doc_requests' && (
              <DocumentRequestsCenter
                requests={documentRequests}
                hospitals={hospitals}
                currentRole={currentRole}
                preselectedHospital={docRequestPreselectedHospital}
                onClearPreselectedHospital={() => setDocRequestPreselectedHospital(null)}
                initialSelectedRequestId={selectedDocRequestIdForCenter}
                onClearInitialSelectedRequestId={() => setSelectedDocRequestIdForCenter(null)}
                onCreateRequest={handleCreateDocumentRequest}
                onUpdateRequest={handleUpdateDocumentRequest}
                onSelectHospital={setSelectedHospital}
              />
            )}

            {currentView === 'quotation' && (
              <QuotationGeneratorDashboard
                hospitals={hospitals}
                currentRole={currentRole}
                userProfile={userProfile}
                preselectedHospital={quotationPreselectedHospital}
                onClearPreselectedHospital={() => setQuotationPreselectedHospital(null)}
                quotations={quotations}
                quotationsLoading={quotationsLoading}
                quotationsError={quotationsError}
                initialSelectedQuotationId={selectedQuotationIdForGenerator}
                onClearInitialSelectedQuotationId={() => setSelectedQuotationIdForGenerator(null)}
                onNotify={triggerToast}
              />
            )}

            {currentView === 'tasks' && (
              <AmTaskPipeline
                currentRole={currentRole}
                onNavigateToHospital={handleNavigateToHospital}
              />
            )}

            {currentView === 'legal' && (
              <LegalStampDashboard
                hospitals={hospitals}
                currentRole={currentRole}
                onSelectHospital={setSelectedHospital}
                onRecordStampPayment={(hospitalId, evidence) => {
                  const target = hospitals.find((h) => h.id === hospitalId);
                  if (!target) return;
                  const updatedHosp: HospitalContract = {
                    ...target,
                    stampDutyStatus: 'ชำระ e-Stamp แล้ว',
                    stampPaymentEvidence: evidence,
                    documents: {
                      ...target.documents,
                      contractAgreement: {
                        ...target.documents.contractAgreement,
                        stampDutyNumber: evidence.receiptOrSerialNumber,
                      },
                    },
                    auditLogs: [
                      {
                        id: `LOG-STAMP-${Date.now()}`,
                        timestamp: evidence.paidAt,
                        editorName: evidence.paidBy,
                        editorRole: currentRole.badge,
                        action: 'ชำระอากรแสตมป์ & แนบ อ.ส.9',
                        changesSummary: `ชำระอากรแสตมป์ ${evidence.paidAmount.toLocaleString()} บาท (เลขที่ ${evidence.receiptOrSerialNumber}) พร้อมแนบ อ.ส.9 (${evidence.os9FileName}) และใบเสร็จ (${evidence.receiptFileName})`,
                      },
                      ...target.auditLogs,
                    ],
                  };
                  setHospitals((prev) =>
                    prev.map((h) => (h.id === hospitalId ? updatedHosp : h))
                  );
                  persistSingleHospitalAsync(updatedHosp);
                  triggerToast(`บันทึกการชำระอากรแสตมป์และหลักฐาน อ.ส.9 + ใบเสร็จเรียบร้อยแล้ว`);
                }}
              />
            )}

            {currentView === 'audit' && (
              <AuditLogDashboard
                hospitals={hospitals}
                currentRole={currentRole}
                userProfile={userProfile}
                onSelectHospital={setSelectedHospital}
              />
            )}

            {currentView === 'users' && userProfile && (
              <UserManagementDashboard
                currentUserProfile={userProfile}
                onNotify={triggerToast}
              />
            )}

            {currentView === 'registrations' && userProfile && (
              <RegistrationApprovalDashboard
                currentUserProfile={userProfile}
                requests={registrationRequests}
                loading={registrationsLoading}
                error={registrationsError}
                onNotify={triggerToast}
              />
            )}

            {currentView === 'auth' && (
              <div className="max-w-2xl bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
                <EnterpriseGateway
                  onAuthSuccess={handleAuthSuccess}
                  isAuthenticatedView
                  userProfile={userProfile}
                  onUserProfileUpdate={(updated) => setUserProfile(updated)}
                  onLogout={handleLogout}
                  onOpenUserManagement={() => setCurrentView('users')}
                />
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Hospital Detail Modal (Shows H-Code, Category, QT, PO, TOR, Address & Postal Code) */}
      {selectedHospital && (
        <HospitalDetailModal
          hospital={selectedHospital}
          currentRole={currentRole}
          onClose={() => setSelectedHospital(null)}
          onOpenDispatchAlert={(hosp, alertType) => {
            setSelectedHospital(null);
            setDispatchAlertState({ hospital: hosp, alertType });
          }}
          onNavigateToFinance={() => {
            setSelectedHospital(null);
            setCurrentView('finance');
          }}
          onEditHospital={handleOpenEditHospital}
          onRequestCentralDocs={(hosp) => {
            setDocRequestPreselectedHospital(hosp);
            setCurrentView('doc_requests');
          }}
        />
      )}

      {/* Add / Edit Hospital Modal (With 2-step workflow: Propose to Pending Review or Direct Save) */}
      {(isAddingHospital || editingHospital) && (
        <HospitalFormModal
          hospital={editingHospital}
          currentRole={currentRole}
          userProfile={userProfile}
          onClose={() => {
            setEditingHospital(null);
            setIsAddingHospital(false);
          }}
          onSaveDirect={handleDirectSave}
          onSubmitPendingReview={handleSubmitPendingReview}
        />
      )}

      {/* Pending Reviews Modal (Side-by-side Comparison & Central Approval) */}
      {isPendingReviewsOpen && (
        <PendingReviewsModal
          pendingRequests={pendingRequests}
          currentRole={currentRole}
          hospitals={hospitals}
          initialSelectedRequestId={selectedHospitalReviewId}
          onClose={() => {
            setIsPendingReviewsOpen(false);
            setSelectedHospitalReviewId(null);
          }}
          onApproveRequest={handleApproveRequest}
          onRejectRequest={handleRejectRequest}
          onRequestRevision={handleRequestRevision}
        />
      )}

      {/* Dispatch Alert Modal */}
      {dispatchAlertState && (
        <DispatchAlertModal
          hospital={dispatchAlertState.hospital}
          alertType={dispatchAlertState.alertType}
          onClose={() => setDispatchAlertState(null)}
        />
      )}

      {/* Excel Import / Export Modal */}
      {excelModalMode && (
        <ExcelModal
          mode={excelModalMode}
          hospitals={hospitals}
          onClose={() => setExcelModalMode(null)}
          onImportHospitals={handleImportHospitals}
        />
      )}

      {/* Excel Batch Monthly Billing Import Modal */}
      {isGoogleSheetsSyncOpen && (
        <GoogleSheetsBillingModal
          hospitals={hospitals}
          currentRole={currentRole}
          onClose={() => setIsGoogleSheetsSyncOpen(false)}
          onApplyDeductions={async (updatedHospitals, summary, onProgress) => {
            const changed = updatedHospitals.filter((uh) => {
              const prev = hospitals.find((ph) => ph.id === uh.id);
              return !prev || prev !== uh;
            });
            if (changed.length > 0 && isAuthenticated && getCurrentAuthorizedUser()) {
              setHospitalsSaving(true);
              try {
                await saveHospitalsBatchToFirestore(changed, onProgress);
                setHospitals(updatedHospitals);
                setHasUnsavedHospitalChanges(false);
                setHospitalsSavedAtLabel(formatCurrentThaiTime());
              } catch (err) {
                console.error('Failed to persist billing deductions:', err);
                setHasUnsavedHospitalChanges(true);
                throw err;
              } finally {
                setHospitalsSaving(false);
              }
            } else {
              setHospitals(updatedHospitals);
              onProgress?.(changed.length, changed.length);
            }
            triggerToast(
              `นำเข้ายอดวางบิลสำเร็จ ${summary.count.toLocaleString()} รายการ (${summary.hospitalNames.length.toLocaleString()} โรงพยาบาล) รวม ${summary.totalAmount.toLocaleString()} บาท`
            );
          }}
        />
      )}
    </div>
  );
}
