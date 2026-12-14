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
import {
  ROLES_CONFIG,
  SELECTABLE_ROLES,
  RoleConfig,
  HospitalContract,
  AuditLogEntry,
  PendingChangeRequest,
  INITIAL_PENDING_REQUESTS,
  DocumentDispatchRequest,
  INITIAL_DOCUMENT_REQUESTS,
  RegionAccessScope,
  getRoleForRegionScope,
  getRegionScopeFromRole,
  enrichHospitalAnalytics,
} from './data/contractsData';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  isGmailAccount,
  loadUserRegionProfile,
  saveUserRegionProfile,
  signOutUser,
  QuotationFirestoreRecord,
  subscribeQuotations,
  subscribeHospitals,
  saveHospitalsBatchToFirestore,
  saveSingleHospitalToFirestore,
  deleteAllHospitalsFromFirestore,
  sanitizeHospitalDocId,
  formatFirestoreErrorThai,
} from './firebase';

const STORAGE_KEY = 'healthrider_hospitals_data_v5';
const PENDING_KEY = 'healthrider_pending_requests_v4';
const DOC_REQUESTS_KEY = 'medicomm_doc_requests_v1';
const AUTH_ROLE_KEY = 'healthrider_auth_role_v3';

export default function App() {
  // Login Gate: Require verified Gmail account via Firebase Auth
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loggedInEmail, setLoggedInEmail] = useState<string>('');
  const [loggedInDisplayName, setLoggedInDisplayName] = useState<string>('');

  const [currentRole, setCurrentRole] = useState<RoleConfig>(() => {
    try {
      const savedRoleId = localStorage.getItem(AUTH_ROLE_KEY);
      if (savedRoleId && SELECTABLE_ROLES.some((r) => r.id === savedRoleId)) {
        return ROLES_CONFIG[savedRoleId as keyof typeof ROLES_CONFIG];
      }
    } catch {
      // default
    }
    return ROLES_CONFIG.admin;
  });

  const [currentView, setCurrentView] = useState<ViewType>(() =>
    currentRole.isCentralAdmin ? 'central_inbox' : 'command'
  );
  const [analyticsInitialTab, setAnalyticsInitialTab] = useState<AnalyticsTab>('all');
  const [selectedFiscalYear, setSelectedFiscalYear] = useState<'2570'>('2570');
  
  // Initialize hospitals from localStorage (starts clean at 0 ready for Excel import)
  const [hospitals, setHospitals] = useState<HospitalContract[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((h: HospitalContract, idx: number) =>
            enrichHospitalAnalytics(
              {
                ...h,
                contractCategory: typeof h.contractCategory === 'string'
                  ? h.contractCategory.replace(/Health Rider\s*/gi, '')
                  : h.contractCategory,
              },
              idx
            )
          );
        }
      }
    } catch (e) {
      console.warn('Could not read hospitals from localStorage', e);
    }
    return [];
  });

  // Initialize pending change requests
  const [pendingRequests, setPendingRequests] = useState<PendingChangeRequest[]>(() => {
    try {
      const saved = localStorage.getItem(PENDING_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((req: PendingChangeRequest) => ({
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

  // Document & Postal Dispatch Requests State
  const [documentRequests, setDocumentRequests] = useState<DocumentDispatchRequest[]>(() => {
    try {
      const saved = localStorage.getItem(DOC_REQUESTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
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

  // Sync hospitals to localStorage only when compact enough to fit comfortably within browser quota
  useEffect(() => {
    try {
      const serialized = JSON.stringify(hospitals);
      if (serialized.length > 1_500_000) {
        localStorage.removeItem(STORAGE_KEY);
        return;
      }
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage cleanup errors when quota is full
      }
    }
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

  // Sync role to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(AUTH_ROLE_KEY, currentRole.id);
    } catch (e) {
      console.warn(e);
    }
  }, [currentRole]);

  // Listen to Firebase Auth state & enforce @gmail.com
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setIsAuthenticated(false);
        setLoggedInEmail('');
        setLoggedInDisplayName('');
        setIsAuthReady(true);
        return;
      }

      const email = firebaseUser.email || '';
      if (!isGmailAccount(email) || !firebaseUser.emailVerified) {
        await signOutUser().catch(() => {});
        setIsAuthenticated(false);
        setLoggedInEmail('');
        setLoggedInDisplayName('');
        setIsAuthReady(true);
        triggerToast('อนุญาตเฉพาะบัญชี @gmail.com ที่ยืนยันแล้วเท่านั้น');
        return;
      }

      setLoggedInEmail(email);
      setLoggedInDisplayName(firebaseUser.displayName || '');
      setIsAuthenticated(true);

      try {
        const stored = await loadUserRegionProfile(firebaseUser.uid);
        if (stored?.regionScope) {
          setCurrentRole(getRoleForRegionScope(stored.regionScope));
        }
      } catch (err) {
        console.warn('Could not load user region profile from Firestore', err);
      } finally {
        setIsAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // Subscribe to Firestore quotations once authenticated
  useEffect(() => {
    const uid = auth.currentUser?.uid;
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
  }, [isAuthReady, isAuthenticated, currentRole.isCentralAdmin]);

  // Subscribe to Firestore hospitals once authenticated so registry persists across reloads
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!isAuthReady || !isAuthenticated || !uid) {
      setHospitalsLoading(false);
      return;
    }

    setHospitalsLoading(true);
    const unsub = subscribeHospitals(
      uid,
      currentRole.isCentralAdmin,
      (remoteItems) => {
        setHospitalsLoading(false);
        if (remoteItems.length > 0) {
          hasClearedHospitalsRef.current = false;
          const enriched = remoteItems.map((h, idx) => enrichHospitalAnalytics(h, idx));
          setHospitals(enriched);
          setHasUnsavedHospitalChanges(false);
          setSelectedHospital((prev) =>
            prev ? enriched.find((item) => item.id === prev.id) || prev : null
          );
        } else if (hasClearedHospitalsRef.current) {
          setHospitals([]);
          setHasUnsavedHospitalChanges(false);
        } else if (hospitalsRef.current.length > 0) {
          setHasUnsavedHospitalChanges(true);
        }
      },
      (errMsg) => {
        setHospitalsLoading(false);
        console.warn('Could not sync hospitals from Firestore:', errMsg);
      }
    );

    return () => unsub();
  }, [isAuthReady, isAuthenticated, currentRole.isCentralAdmin]);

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
    if (!isAuthenticated || !auth.currentUser) {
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
        console.error('Failed to persist hospital to Firestore:', err);
        setHasUnsavedHospitalChanges(true);
        triggerToast('อัปเดตบนหน้าจอแล้ว แต่ไม่สามารถบันทึกถาวรลง Cloud ได้ กรุณากดปุ่ม "บันทึกข้อมูล" อีกครั้ง');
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

    const byId = new Map<string, number>();
    const byHcode = new Map<string, number>();
    const byCusCode = new Map<string, number>();
    const nextList = [...hospitals];

    nextList.forEach((h, idx) => {
      byId.set(h.id, idx);
      if (h.hcode) byHcode.set(h.hcode.trim().toLowerCase(), idx);
      if (h.cusCode) byCusCode.set(h.cusCode.trim().toLowerCase(), idx);
    });

    let updatedCount = 0;
    let addedCount = 0;
    const newOnes: HospitalContract[] = [];
    const updatedOnes: HospitalContract[] = [];
    const newByHcode = new Map<string, number>();
    const newByCusCode = new Map<string, number>();

    importedHospitals.forEach((rawItem, idx) => {
      const enriched = enrichHospitalAnalytics(rawItem, idx);
      const hcKey = enriched.hcode ? enriched.hcode.trim().toLowerCase() : '';
      const cusKey = enriched.cusCode ? enriched.cusCode.trim().toLowerCase() : '';

      const existingIdx =
        byId.get(enriched.id) ??
        (hcKey ? byHcode.get(hcKey) : undefined) ??
        (cusKey ? byCusCode.get(cusKey) : undefined);

      if (existingIdx !== undefined && existingIdx >= 0) {
        const preservedId = sanitizeHospitalDocId(nextList[existingIdx].id, idx);
        const mergedItem = { ...enriched, id: preservedId };
        nextList[existingIdx] = mergedItem;
        updatedOnes.push(mergedItem);
        updatedCount++;
      } else {
        const safeItem = { ...enriched, id: sanitizeHospitalDocId(enriched.id, idx) };
        const dupNewIdx =
          (hcKey ? newByHcode.get(hcKey) : undefined) ??
          (cusKey ? newByCusCode.get(cusKey) : undefined);
        if (dupNewIdx !== undefined && dupNewIdx >= 0) {
          newOnes[dupNewIdx] = safeItem;
        } else {
          const newIdx = newOnes.length;
          newOnes.push(safeItem);
          if (hcKey) newByHcode.set(hcKey, newIdx);
          if (cusKey) newByCusCode.set(cusKey, newIdx);
          addedCount++;
        }
      }
    });

    hasClearedHospitalsRef.current = false;
    const mergedHospitals = [...newOnes, ...nextList];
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
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      setHasUnsavedHospitalChanges(false);
      setHospitalsSavedAtLabel(formatCurrentThaiTime());
      triggerToast('ลบข้อมูลโรงพยาบาลทั้งหมดออกจากฐานข้อมูลเหลือ 0 แห่งแล้ว');
    } catch (err) {
      console.error('Failed to delete hospitals from Firestore:', err);
      setHasUnsavedHospitalChanges(true);
      triggerToast('ล้างข้อมูลหน้าจอแล้ว แต่ไม่สามารถลบออกจากฐานข้อมูลได้ กรุณาลองอีกครั้ง');
    } finally {
      setHospitalsSaving(false);
    }
  };

  const handleRoleChange = (newRole: RoleConfig) => {
    setCurrentRole(newRole);
    try {
      localStorage.setItem(AUTH_ROLE_KEY, newRole.id);
    } catch (e) {
      console.warn(e);
    }
    if (auth.currentUser && isAuthenticated) {
      const nextScope = getRegionScopeFromRole(newRole);
      void saveUserRegionProfile(auth.currentUser, nextScope).catch((err) => {
        console.warn('Failed to update region scope in Firestore', err);
      });
    }
  };

  const handleLoginSuccess = (
    email: string,
    selectedScope: RegionAccessScope,
    displayName?: string
  ) => {
    const chosenRole = getRoleForRegionScope(selectedScope);
    setCurrentRole(chosenRole);
    setLoggedInEmail(email);
    setLoggedInDisplayName(displayName || '');
    setIsAuthenticated(true);
    try {
      localStorage.setItem(AUTH_ROLE_KEY, chosenRole.id);
    } catch (e) {
      console.warn(e);
    }
    if (auth.currentUser) {
      void saveUserRegionProfile(auth.currentUser, selectedScope).catch((err) => {
        console.warn('Failed to persist region profile in Firestore', err);
      });
    }
    triggerToast(`เข้าสู่ระบบสำเร็จ (${email} · ${chosenRole.badge})`);
    setCurrentView(chosenRole.isCentralAdmin ? 'central_inbox' : 'command');
  };

  const handleLogout = async () => {
    try {
      await signOutUser();
    } catch (e) {
      console.warn(e);
    }
    setIsAuthenticated(false);
    setLoggedInEmail('');
    setLoggedInDisplayName('');
    triggerToast('ออกจากระบบแล้ว');
  };

  const handleOpenAddHospital = () => {
    setEditingHospital(null);
    setIsAddingHospital(true);
  };

  const handleOpenEditHospital = (hospital: HospitalContract) => {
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
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center items-center p-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-6 flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-teal-700 border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-slate-600">กำลังตรวจสอบสิทธิ์เข้าใช้งาน Health Rider Center...</p>
        </div>
      </div>
    );
  }

  // BEFORE LOGIN: Simple Gmail & Region Permission Gate
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center items-center p-4 sm:p-6">
        {notificationBanner && (
          <div className="fixed top-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-xl text-xs font-medium flex items-center gap-2 border border-slate-700">
            <span>{notificationBanner}</span>
          </div>
        )}

        <div className="max-w-md w-full bg-white text-slate-900 rounded-2xl shadow-sm p-6 sm:p-8 border border-slate-200">
          <EnterpriseGateway
            currentRole={currentRole}
            onSelectRole={handleRoleChange}
            onLoginSuccess={handleLoginSuccess}
          />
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
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-slate-50">
        {/* Top Header Bar */}
        <Header
          currentView={currentView}
          setCurrentView={setCurrentView}
          currentRole={currentRole}
          setCurrentRole={handleRoleChange}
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
                onSelectHospital={setSelectedHospital}
              />
            )}

            {currentView === 'auth' && (
              <div className="max-w-xl bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
                <EnterpriseGateway
                  currentRole={currentRole}
                  onSelectRole={handleRoleChange}
                  onLoginSuccess={handleLoginSuccess}
                  isAuthenticatedView
                  userEmail={loggedInEmail}
                  userDisplayName={loggedInDisplayName}
                  onLogout={handleLogout}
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

      {/* Google Sheets Monthly Billing Sync Modal */}
      {isGoogleSheetsSyncOpen && (
        <GoogleSheetsBillingModal
          hospitals={hospitals}
          currentRole={currentRole}
          onClose={() => setIsGoogleSheetsSyncOpen(false)}
          onApplyDeductions={(updatedHospitals, summary) => {
            const changed = updatedHospitals.filter((uh) => {
              const prev = hospitals.find((ph) => ph.id === uh.id);
              return !prev || prev !== uh;
            });
            setHospitals(updatedHospitals);
            if (changed.length > 0 && isAuthenticated && auth.currentUser) {
              setHospitalsSaving(true);
              void saveHospitalsBatchToFirestore(changed)
                .then(() => {
                  setHasUnsavedHospitalChanges(false);
                  setHospitalsSavedAtLabel(formatCurrentThaiTime());
                })
                .catch((err) => {
                  console.error('Failed to persist billing deductions:', err);
                  setHasUnsavedHospitalChanges(true);
                })
                .finally(() => setHospitalsSaving(false));
            }
            triggerToast(`ตัดยอดวางบิลสำเร็จ ${summary.count} โรงพยาบาล รวมยอดเงิน ${summary.totalAmount.toLocaleString()} บาท เรียบร้อยแล้ว`);
          }}
        />
      )}
    </div>
  );
}
