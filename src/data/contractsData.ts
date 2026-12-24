export function formatTableHospitalName(name: string): string {
  const trimmed = (name || '').trim();
  const stripped = trimmed.replace(/^(?:โรงพยาบาล|รพ\.(?!สต\.))\s*/u, '').trim();
  return stripped || trimmed;
}

export interface DocumentQT {
  docNumber: string;
  date: string;
  amount: number;
  title: string;
  status: 'อนุมัติแล้ว' | 'รออนุมัติ' | 'ปรับปรุง';
  approvedBy: string;
  itemsCount: number;
  unitPricePerTrip: number;
}

export interface DocumentPO {
  docNumber: string;
  date: string;
  amount: number;
  title: string;
  status: 'ออกใบสั่งซื้อแล้ว' | 'รออนุมัติงบ' | 'เบิกจ่ายตามงวด' | 'รอลงนาม';
  disbursementPeriod: string;
  paymentTerms: string;
}

export interface DocumentTOR {
  docNumber: string;
  version: string;
  effectiveDate: string;
  scopeSummary: string;
  serviceRadiusKm: number;
  slaHours: number;
  penaltyPerLateHour: number;
}

export interface ContractAgreementDoc {
  contractNumber: string;
  signedDate: string;
  effectiveStartDate: string;
  effectiveEndDate: string;
  stampDutyNumber: string;
}

export interface DocumentMemo {
  docNumber: string;
  date: string;
  subject: string;
  department: string;
  amount: number;
  status: 'อนุมัติแล้ว' | 'รอลงนาม' | 'อยู่ระหว่างเสนอ';
  approvedBy?: string;
}

export interface BankGuaranteeInfo {
  bgNumber: string; // เลขที่หนังสือค้ำประกัน เช่น BG-KTB-2569-00918
  bankName: string; // ธนาคารผู้ออก เช่น ธนาคารกรุงไทย, ธนาคารกสิกรไทย, ธนาคารไทยพาณิชย์
  guaranteeAmount: number; // วงเงินค้ำประกัน (บาท) เช่น 5% ของมูลค่าสัญญา
  guaranteePercent: number; // ร้อยละ 5%
  invitationDocNumber?: string; // เลขที่หนังสือเชิญชวน รพ./e-GP เช่น สธ 0207/ว 4512
  issueDate: string; // วันที่ออกหนังสือค้ำประกัน
  expiryDate: string; // วันที่สิ้นสุดการค้ำประกัน
  status: 'ค้ำประกันอยู่ (Active)' | 'ใกล้หมดอายุ' | 'คืนหนังสือค้ำประกันแล้ว (Released)' | 'หมดอายุ';
  fileName?: string; // ชื่อไฟล์แนบ เช่น หนังสือค้ำประกัน_ธนาคารกรุงไทย_CNT2567-089.pdf
  fileSize?: string;
  fileUrl?: string;
  uploadedAt?: string;
  uploadedBy?: string;
  notes?: string;
}

export interface MonthlyBillingRecord {
  id: string;
  month: string; // e.g. "ตุลาคม 2569" or "2026-10"
  cusId?: string; // รหัสลูกค้า Cus ID ประจำรอบบิล (fallback: hospital.cusCode)
  invoiceNumber: string; // เลขที่ใบแจ้งหนี้ / ใบวางบิล เช่น "INV-2569-10-0042"
  billingDate: string; // วันที่วางบิล เช่น "2026-10-05"
  caretakerName?: string; // ผู้ดูแลประจำรอบบิล (fallback: hospital.amName)
  amount: number; // ยอดวางบิลรวม (บาท)
  tripsCount: number; // จำนวนเที่ยวส่งยา
  status: 'หักจากวงเงินแล้ว' | 'รอตัดวงเงิน' | 'ยกเลิก';
  source: 'google_sheet' | 'manual';
  deductedAt?: string;
  deductedBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  importBatchId?: string; // รหัสชุดไฟล์ที่นำเข้า (ใช้ลบทั้งไฟล์ได้หากนำเข้าผิด)
  importFileName?: string; // ชื่อไฟล์ Excel ที่นำเข้า
  sheetRowIndex?: number;
  notes?: string;
}

export interface AttachedFileItem {
  id: string;
  name: string;
  category: 'สัญญาหลัก' | 'ใบสั่งจ้าง PO' | 'ใบเสนอราคา QT' | 'TOR ขอบเขต' | 'หนังสือค้ำประกัน BG' | 'เอกสารแนบท้ายอื่น ๆ';
  fileSize: string;
  uploadDate: string;
  uploadedBy: string;
  fileUrl?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  editorName: string;
  editorRole: string;
  action: 
    | 'เพิ่มโรงพยาบาลใหม่' 
    | 'แก้ไขข้อมูลสัญญา' 
    | 'อัปเดตใบสั่งจ้าง PO' 
    | 'ปรับปรุงที่อยู่' 
    | 'อนุมัติวงเงินโดยส่วนกลาง'
    | 'เสนอแก้ไขสัญญา (รอส่วนกลาง)'
    | 'ส่วนกลางอนุมัติคำขอ'
    | 'ส่วนกลางไม่อนุมัติคำขอ'
    | 'ส่งกลับให้ AM แก้ไข'
    | 'ตัดยอดวางบิลรายเดือน'
    | 'แก้ไขข้อมูลวางบิลย้อนหลัง'
    | 'ลบข้อมูลวางบิล'
    | 'อัปเดตหนังสือค้ำประกัน BG'
    | 'แจ้งขอเอกสารจากส่วนกลาง'
    | 'ลงนามและจัดส่งเอกสาร'
    | 'ชำระอากรแสตมป์ & แนบ อ.ส.9'
    | 'นำเข้าข้อมูลจาก Excel';
  changesSummary: string;
  details?: Record<string, { oldVal: any; newVal: any }>;
}

export type DocumentRequestStatus =
  | 'requested'
  | 'signing'
  | 'ready_to_ship'
  | 'shipped';

export interface CompanySupportingDocsChecklist {
  companyCert: boolean;
  vatRegPP20: boolean;
  powerOfAttorney: boolean;
  authorizedIdCopy: boolean;
  bankAccountCopy: boolean;
  bgDocument: boolean;
  otherDocsEnabled?: boolean;
  otherDocsNote?: string;
}

export interface StampDutyRequestInfo {
  required: boolean;
  stampType: 'physical_stamp' | 'e_stamp' | 'both';
  contractValueBasis: number;
  contractStampAmount: number;
  poaStampAmount: number;
  duplicateStampAmount: number;
  totalStampAmount: number;
  fulfillmentStatus: 'pending' | 'prepared' | 'sent';
  paymentMethod?: 'e_stamp_rd' | 'physical_stamp' | 'bank_transfer';
  paidAmount?: number;
  paidAt?: string;
  paidBy?: string;
  receiptOrSerialNumber?: string;
  stampFileName?: string;
  os9FileName?: string;
  os9FileDataUrl?: string;
  receiptFileName?: string;
  receiptFileDataUrl?: string;
  stampNotes?: string;
}

export interface StampPaymentEvidence {
  paymentMethod: 'e_stamp_rd' | 'physical_stamp' | 'bank_transfer';
  receiptOrSerialNumber: string;
  paidAmount: number;
  paidAt: string;
  paidBy: string;
  os9FileName: string;
  os9FileDataUrl?: string;
  receiptFileName: string;
  receiptFileDataUrl?: string;
  notes?: string;
}

export interface BankGuaranteeRequestInfo {
  required: boolean;
  bgPurpose: 'contract_guarantee' | 'bid_guarantee' | 'advance_guarantee';
  preferredBank: string;
  contractValueBasis: number;
  guaranteePercent: number;
  guaranteeAmount: number;
  invitationDocNumber?: string;
  beneficiaryName: string;
  bgStartDate?: string;
  bgExpiryDate: string;
  bgNotes?: string;
  fulfillmentStatus: 'pending' | 'applying_bank' | 'issued' | 'sent';
  issuedBgNumber?: string;
  issuedBankName?: string;
  bgFileName?: string;
}

export interface DocumentDispatchRequest {
  id: string;
  requestNumber: string;
  hospitalId: string;
  hospitalName: string;
  hcode: string;
  province: string;
  region: 'ภาคกลาง' | 'ภาคเหนือ' | 'ภาคตะวันออกเฉียงเหนือ' | 'ภาคตะวันออก' | 'ภาคตะวันตก' | 'ภาคใต้';
  requestType:
    | 'contract_signing'
    | 'po_signing'
    | 'contract_and_po'
    | 'company_docs_only'
    | 'stamp_duty_only'
    | 'bg_request';
  deliveryMode?: 'postal_shipping' | 'digital_only';
  digitalRecipientEmail?: string;
  referenceDocNumber: string;
  urgentLevel: 'normal' | 'urgent';
  urgentReason?: string;
  neededByDate?: string;
  requesterName: string;
  requesterRoleId: string;
  requestedAt: string;
  amAttachedFileName?: string;
  amNotes?: string;
  recipientName: string;
  recipientPhone: string;
  shippingAddress: string;
  status: DocumentRequestStatus;
  signedBy?: string;
  signedAt?: string;
  supportingDocs: CompanySupportingDocsChecklist;
  stampDutyRequest?: StampDutyRequestInfo;
  bgRequest?: BankGuaranteeRequestInfo;
  centralAttachedPackageFile?: string;
  centralNotes?: string;
  courierName?: 'ไปรษณีย์ไทย EMS' | 'ไปรษณีย์ไทย ลงทะเบียน' | 'Kerry Express' | 'Flash Express' | 'แมสเซนเจอร์บริษัท';
  trackingNumber?: string;
  shippedAt?: string;
  shippedBy?: string;
}

export interface PendingChangeRequest {
  id: string;
  hospitalId: string;
  hospitalName: string;
  hcode: string;
  region: 'ภาคกลาง' | 'ภาคเหนือ' | 'ภาคตะวันออกเฉียงเหนือ' | 'ภาคตะวันออก' | 'ภาคตะวันตก' | 'ภาคใต้';
  proposerName: string;
  proposerRole: string;
  proposerEmail: string;
  submittedAt: string;
  requestType: 'new_hospital' | 'update_contract';
  status: 'pending' | 'approved' | 'rejected' | 'revision_requested';
  reviewNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  originalData?: Partial<HospitalContract>;
  proposedData: HospitalContract;
}

export interface HospitalContract {
  id: string;
  hcode: string; // 5-digit official hospital code (รหัสสถานพยาบาล ควบคุมโดยส่วนกลาง)
  cusCode: string;
  contractNumber: string; // เลขที่สัญญา
  name: string; // ชื่อโรงพยาบาล
  hospitalType: 'รพ.ศูนย์ (A)' | 'รพ.ทั่วไป (S/M1)' | 'รพ.ชุมชน (M2/F)' | 'รพ.สต. เครือข่าย';
  healthDistrict?: string; // เขตโรงพยาบาล / เขตสุขภาพ (เช่น เขต 1-13)
  contractCategory: string; // ประเภทสัญญา เช่น สัญญาจ้าง / ใบสั่งจ้าง / อื่น ๆ
  contractBillingType?: 'annual_budget' | 'monthly_billing'; // สัญญารายปี/มีวงเงิน vs สัญญารายเดือน
  fiscalYear?: '2570'; // ปีงบประมาณ 2570 (1 ต.ค. 69 - 30 ก.ย. 70)
  procurementDocKind?: 'contract' | 'po' | 'memo'; // รูปแบบหลัก: สัญญาจ้าง / ใบสั่งจ้าง (PO) / บันทึกข้อความ
  hasPendingChanges?: boolean; // ป้ายสถานะว่ามีคำขอรอตรวจสอบจากส่วนกลาง
  pendingChangeId?: string;
  
  // Contract Dates & Duration (วันที่เริ่มต้น, สิ้นสุด, ระยะเวลา)
  contractStartDate: string; // วันที่เริ่มต้นสัญญา
  contractExpiryDate: string; // วันที่สิ้นสุดสัญญา
  contractDuration: string; // ระยะเวลาของสัญญา
  daysUntilExpiry: number; // days until contract ends
  contractStatus:
    | 'มีผลบังคับใช้ (Active)'
    | 'ยังไม่ขึ้นระบบ (Non-Active)'
    | 'รอตรวจสอบ'
    | 'ร่างสัญญา'
    | 'ใกล้หมดอายุ'
    | 'สิ้นสุดสัญญา'
    | 'ยกเลิกบริการ';
  serviceUsageStatus?: 'active' | 'non_active' | 'cancelled';
  cancelledDate?: string;
  cancelledReason?: string;

  // Physical Location & Contact (ที่อยู่, รหัสไปรษณีย์, จังหวัด)
  province: string;
  region: 'ภาคกลาง' | 'ภาคเหนือ' | 'ภาคตะวันออกเฉียงเหนือ' | 'ภาคตะวันออก' | 'ภาคตะวันตก' | 'ภาคใต้';
  address: {
    fullAddress: string;
    subdistrict: string; // ตำบล/แขวง
    district: string; // อำเภอ/เขต
    province: string; // จังหวัด
    postalCode: string; // รหัสไปรษณีย์
  };
  hospitalPhone: string;
  hospitalDirector: string; // ผู้อำนวยการ รพ.
  hospitalCoordinator: string; // ผู้ประสานงานหลัก

  // Budget & Numbers (วงเงินตามสัญญา / วงเงินใบสั่งจ้าง)
  totalBudget: number; // วงเงินตามสัญญา (ควบคุมโดยส่วนกลาง)
  spentBudget: number; // in THB
  remainingBudget: number; // in THB
  spentPercent: number; // e.g. 91.8
  poAmount: number; // วงเงินใบสั่งจ้าง
  dailyBurnRate: number; // THB/day
  estimatedRunoutDays: number;

  // Responsible AM Team
  amName: string; // Account Manager ผู้รับผิดชอบ
  amPhone: string;
  amEmail: string;

  // Status & Alerts
  statusRisk: 'critical' | 'warning' | 'normal' | 'over_budget';
  legalStatus: 'ปกติ (สมบูรณ์)' | 'ตีตราสารค้าง (>7 วัน)' | 'รอเอกสารแนบท้าย' | 'รอนิติการตรวจสอบ' | 'ร่างสัญญาปี 68';
  stampDutyStatus: 'ชำระ e-Stamp แล้ว' | 'รอชำระอากร' | 'ค้างดำเนินการ';
  stampPaymentEvidence?: StampPaymentEvidence;
  monthlyTransactions: number;
  lastUpdated: string;
  alertType?: 'CRITICAL EXPIRY & BURN' | 'Quota Warning' | 'Legal Bottleneck';
  alertDescription?: string;
  systemRecommendation?: string;

  // Official Documents (QT, PO, TOR, Contract, Memo)
  documents: {
    qt: DocumentQT;
    po: DocumentPO;
    tor: DocumentTOR;
    contractAgreement: ContractAgreementDoc;
    memo?: DocumentMemo;
  };

  // Attached files
  attachedFiles: AttachedFileItem[];

  // Bank Guarantee (หนังสือค้ำประกันสัญญา - BG)
  hasBankGuarantee?: boolean;
  bankGuarantee?: BankGuaranteeInfo;

  // Monthly Billings (บันทึกการวางบิลและตัดวงเงินรายเดือน)
  monthlyBillings?: MonthlyBillingRecord[];

  // Change History & Audit Logs
  auditLogs: AuditLogEntry[];
}

export interface RegionSummary {
  region: string;
  hospitalsCount: number;
  contractsCount: number;
  utilizationRate: number; // %
  overBudgetCount: number;
  expiringCount: number;
  isHighest?: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  hospitalName: string;
  contractCode: string;
  column: 'renewal' | 'stamp' | 'po' | 'done';
  priority: 'high' | 'medium' | 'low';
  assignedTo: string;
  dueDate: string;
  tag: string;
  budgetAmount: number;
  notes?: string;
}

export const REGIONS_DATA: RegionSummary[] = [];

export const INITIAL_HOSPITALS: HospitalContract[] = [];

export const INITIAL_TASKS: TaskItem[] = [];

export type RegionAccessScope =
  | 'all'
  | 'ภาคกลาง'
  | 'ภาคเหนือ'
  | 'ภาคตะวันออกเฉียงเหนือ'
  | 'ภาคตะวันออก'
  | 'ภาคตะวันตก'
  | 'ภาคใต้';

export type RoleId =
  | 'admin'
  | 'am_central'
  | 'am_north_only'
  | 'am_northeast'
  | 'am_east'
  | 'am_west'
  | 'am_south_only'
  | 'am_north'
  | 'am_south';

export interface RoleConfig {
  id: RoleId;
  name: string;
  badge: string;
  tagline: string;
  description: string;
  tier: string;
  isCentralAdmin: boolean;
  allowedRegions: Array<'ภาคกลาง' | 'ภาคเหนือ' | 'ภาคตะวันออกเฉียงเหนือ' | 'ภาคตะวันออก' | 'ภาคตะวันตก' | 'ภาคใต้'>;
  regionScope: RegionAccessScope;
  amName?: string;
  canEditRestrictedFields: boolean; // เช่น วงเงินเพดานหลัก, H-Code
  canExport: boolean; // เฉพาะ Admin ส่วนกลางเท่านั้นที่ Export Excel ได้
  canImport: boolean; // เฉพาะ Admin ส่วนกลางเท่านั้นที่ Import Excel ได้
  canApproveBudget: boolean;
}

export const ROLES_CONFIG: Record<RoleId, RoleConfig> = {
  admin: {
    id: 'admin',
    name: 'ส่วนกลาง (ทุกภูมิภาค)',
    badge: 'ทุกภูมิภาค · Admin',
    tagline: 'ทุกภูมิภาค',
    description: 'เข้าถึงได้ทั้ง 6 ภูมิภาค อนุมัติคำขอ และจัดการข้อมูลส่วนกลาง',
    tier: 'TIER 1',
    isCentralAdmin: true,
    allowedRegions: ['ภาคเหนือ', 'ภาคกลาง', 'ภาคตะวันออกเฉียงเหนือ', 'ภาคตะวันออก', 'ภาคตะวันตก', 'ภาคใต้'],
    regionScope: 'all',
    canEditRestrictedFields: true,
    canExport: true,
    canImport: true,
    canApproveBudget: true,
  },
  am_central: {
    id: 'am_central',
    name: 'ภาคกลาง',
    badge: 'ภาคกลาง',
    tagline: 'ภาคกลาง',
    description: 'เข้าถึงและจัดการโรงพยาบาลในเขตภาคกลาง',
    tier: 'TIER 2',
    isCentralAdmin: false,
    allowedRegions: ['ภาคกลาง'],
    regionScope: 'ภาคกลาง',
    amName: 'ผู้ดูแลเขตภาคกลาง',
    canEditRestrictedFields: false,
    canExport: false,
    canImport: false,
    canApproveBudget: false,
  },
  am_north_only: {
    id: 'am_north_only',
    name: 'ทีมเหนือ',
    badge: 'ทีมเหนือ',
    tagline: 'ภาคเหนือ',
    description: 'เข้าถึงและจัดการโรงพยาบาลในเขตภาคเหนือ',
    tier: 'TIER 2',
    isCentralAdmin: false,
    allowedRegions: ['ภาคเหนือ'],
    regionScope: 'ภาคเหนือ',
    amName: 'ทีมเหนือ',
    canEditRestrictedFields: false,
    canExport: false,
    canImport: false,
    canApproveBudget: false,
  },
  am_northeast: {
    id: 'am_northeast',
    name: 'ทีมอีสาน',
    badge: 'ทีมอีสาน',
    tagline: 'ภาคตะวันออกเฉียงเหนือ',
    description: 'เข้าถึงและจัดการโรงพยาบาลในภาคตะวันออกเฉียงเหนือ',
    tier: 'TIER 2',
    isCentralAdmin: false,
    allowedRegions: ['ภาคตะวันออกเฉียงเหนือ'],
    regionScope: 'ภาคตะวันออกเฉียงเหนือ',
    amName: 'ทีมอีสาน',
    canEditRestrictedFields: false,
    canExport: false,
    canImport: false,
    canApproveBudget: false,
  },
  am_east: {
    id: 'am_east',
    name: 'ภาคตะวันออก',
    badge: 'ภาคตะวันออก',
    tagline: 'ภาคตะวันออก',
    description: 'เข้าถึงและจัดการโรงพยาบาลในเขตภาคตะวันออก',
    tier: 'TIER 2',
    isCentralAdmin: false,
    allowedRegions: ['ภาคตะวันออก'],
    regionScope: 'ภาคตะวันออก',
    amName: 'ผู้ดูแลเขตภาคตะวันออก',
    canEditRestrictedFields: false,
    canExport: false,
    canImport: false,
    canApproveBudget: false,
  },
  am_west: {
    id: 'am_west',
    name: 'ภาคตะวันตก',
    badge: 'ภาคตะวันตก',
    tagline: 'ภาคตะวันตก',
    description: 'เข้าถึงและจัดการโรงพยาบาลในเขตภาคตะวันตก',
    tier: 'TIER 2',
    isCentralAdmin: false,
    allowedRegions: ['ภาคตะวันตก'],
    regionScope: 'ภาคตะวันตก',
    amName: 'ผู้ดูแลเขตภาคตะวันตก',
    canEditRestrictedFields: false,
    canExport: false,
    canImport: false,
    canApproveBudget: false,
  },
  am_south_only: {
    id: 'am_south_only',
    name: 'ทีมใต้',
    badge: 'ทีมใต้',
    tagline: 'ภาคใต้',
    description: 'เข้าถึงและจัดการโรงพยาบาลในเขตภาคใต้',
    tier: 'TIER 2',
    isCentralAdmin: false,
    allowedRegions: ['ภาคใต้'],
    regionScope: 'ภาคใต้',
    amName: 'ทีมใต้',
    canEditRestrictedFields: false,
    canExport: false,
    canImport: false,
    canApproveBudget: false,
  },
  am_north: {
    id: 'am_north',
    name: 'AM ภาคเหนือ & กลาง',
    badge: 'AM เหนือ & กลาง',
    tagline: 'เหนือ · กลาง',
    description: 'ดูแลภาคเหนือและภาคกลาง อัปเดตเอกสารสัญญา (PDF/PNG)',
    tier: 'TIER 2',
    isCentralAdmin: false,
    allowedRegions: ['ภาคเหนือ', 'ภาคกลาง'],
    regionScope: 'ภาคเหนือ',
    amName: 'ชนาภร ว. (AM เหนือ-กลาง)',
    canEditRestrictedFields: false,
    canExport: false,
    canImport: false,
    canApproveBudget: false,
  },
  am_south: {
    id: 'am_south',
    name: 'AM ภาคใต้ & ตะวันออก-ตก',
    badge: 'AM ตะวันออก-ตก-ใต้',
    tagline: 'ตะวันออก · ตก · ใต้',
    description: 'ดูแลภาคตะวันออก ตะวันตก และใต้ อัปเดตเอกสารสัญญา (PDF/PNG)',
    tier: 'TIER 2',
    isCentralAdmin: false,
    allowedRegions: ['ภาคตะวันออก', 'ภาคตะวันตก', 'ภาคใต้'],
    regionScope: 'ภาคใต้',
    amName: 'สมโภช บ. (AM ตะวันออก-ตก-ใต้)',
    canEditRestrictedFields: false,
    canExport: false,
    canImport: false,
    canApproveBudget: false,
  },
};

export interface LoginRegionOption {
  scope: RegionAccessScope;
  roleId: RoleId;
  label: string;
  shortDesc: string;
  isCentral?: boolean;
}

export const LOGIN_REGION_OPTIONS: LoginRegionOption[] = [
  {
    scope: 'all',
    roleId: 'admin',
    label: 'ส่วนกลาง (ทุกภูมิภาค)',
    shortDesc: 'เข้าถึงและอนุมัติข้อมูลทุกภูมิภาค',
    isCentral: true,
  },
  {
    scope: 'ภาคเหนือ',
    roleId: 'am_north_only',
    label: 'ทีมเหนือ',
    shortDesc: 'เฉพาะ รพ. ภาคเหนือ',
  },
  {
    scope: 'ภาคตะวันออกเฉียงเหนือ',
    roleId: 'am_northeast',
    label: 'ทีมอีสาน',
    shortDesc: 'เฉพาะ รพ. ภาคอีสาน',
  },
  {
    scope: 'ภาคใต้',
    roleId: 'am_south_only',
    label: 'ทีมใต้',
    shortDesc: 'เฉพาะ รพ. ภาคใต้',
  },
];

export const SELECTABLE_ROLES: RoleConfig[] = LOGIN_REGION_OPTIONS.map(
  (opt) => ROLES_CONFIG[opt.roleId]
);

export function getRoleForRegionScope(scope?: string | null): RoleConfig {
  const matched = LOGIN_REGION_OPTIONS.find((opt) => opt.scope === scope);
  if (matched) return ROLES_CONFIG[matched.roleId];
  return ROLES_CONFIG.admin;
}

export function getRegionScopeFromRole(role: RoleConfig): RegionAccessScope {
  if (role.isCentralAdmin) return 'all';
  const matched = LOGIN_REGION_OPTIONS.find((opt) => opt.roleId === role.id);
  return matched ? matched.scope : 'all';
}

export const INITIAL_PENDING_REQUESTS: PendingChangeRequest[] = [];

export const INITIAL_DOCUMENT_REQUESTS: DocumentDispatchRequest[] = [];

function computeIsoDaysUntil(expiryIso?: string, fallbackDays = 180): number {
  if (!expiryIso) return fallbackDays;
  const expiryMs = new Date(`${expiryIso}T00:00:00`).getTime();
  if (Number.isNaN(expiryMs)) return fallbackDays;
  const now = new Date();
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((expiryMs - todayMs) / (1000 * 60 * 60 * 24));
}

function computeElapsedDaysSince(startIso?: string): number {
  if (!startIso) return 30;
  const startMs = new Date(`${startIso}T00:00:00`).getTime();
  if (Number.isNaN(startMs)) return 30;
  const now = new Date();
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.round((todayMs - startMs) / (1000 * 60 * 60 * 24));
  return Math.max(1, Math.min(3650, diffDays));
}

const EMPTY_DOC_VALUES = new Set([
  '',
  '-',
  '--',
  'ไม่มี',
  'ไม่มีข้อมูล',
  'ไม่มีสัญญา',
  'ไม่มีเลขที่สัญญา',
  'ไม่มี po',
  'ไม่มีใบสั่งจ้าง',
  'ไม่มีบันทึก',
  'ไม่มีบันทึกข้อความ',
  'ยังไม่บันทึก',
  'ยังไม่มี',
  'ยังไม่ทำ',
  'ยังไม่ขึ้นระบบ',
  'รอดำเนินการ',
  'non-active',
  'nonactive',
  'none',
  'no',
  'false',
  'n/a',
  'na',
  'null',
  'undefined',
  '0',
]);

export function hasValidDocNumber(raw?: string | null): boolean {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  return Boolean(cleaned) && !EMPTY_DOC_VALUES.has(cleaned);
}

export function hasHospitalPo(
  h: Pick<HospitalContract, 'documents'>
): boolean {
  return hasValidDocNumber(h.documents?.po?.docNumber);
}

export function hasHospitalMemo(
  h: Pick<HospitalContract, 'documents'>
): boolean {
  return hasValidDocNumber(h.documents?.memo?.docNumber);
}

export function hasHospitalContractNo(
  h: Pick<HospitalContract, 'contractNumber' | 'documents'>
): boolean {
  return (
    hasValidDocNumber(h.contractNumber) ||
    hasValidDocNumber(h.documents?.contractAgreement?.contractNumber)
  );
}

// Active (ขึ้นระบบ) = มีใบสั่งจ้าง, บันทึก แล้ว หรือมีเลขที่สัญญา
// Non-Active (ยังไม่ขึ้นระบบ) = ไม่มีเลยสักอย่าง
export function hasHospitalActiveDocs(
  h: Pick<HospitalContract, 'contractNumber' | 'documents'>
): boolean {
  return hasHospitalPo(h) || hasHospitalMemo(h) || hasHospitalContractNo(h);
}

export function isHospitalActiveOnSystem(
  h: Pick<HospitalContract, 'contractNumber' | 'documents' | 'contractStatus' | 'serviceUsageStatus'>
): boolean {
  if (h.contractStatus === 'ยกเลิกบริการ') return false;
  return hasHospitalActiveDocs(h);
}

export const enrichHospitalAnalytics = (
  h: HospitalContract,
  _index: number
): HospitalContract => {
  const fiscalYear: '2570' = '2570';
  const isMonthly = h.contractBillingType === 'monthly_billing';
  const monthlyBillings = Array.isArray(h.monthlyBillings) ? h.monthlyBillings : [];
  const activeBills = monthlyBillings.filter((b) => b.status !== 'ยกเลิก');
  const billedSum = activeBills.reduce((sum, b) => sum + (b.amount || 0), 0);
  const totalTrips = activeBills.reduce((sum, b) => sum + (b.tripsCount || 0), 0);

  const totalBudget = isMonthly ? 0 : Math.max(0, Number(h.totalBudget) || 0);
  const spentBudget = isMonthly
    ? billedSum
    : billedSum > 0 && !(h.spentBudget > 0)
    ? billedSum
    : Math.max(0, Number(h.spentBudget) || 0);
  const remainingBudget = isMonthly ? 0 : totalBudget - spentBudget;
  const spentPercent =
    !isMonthly && totalBudget > 0
      ? Math.round((spentBudget / totalBudget) * 1000) / 10
      : 0;

  const daysUntilExpiry = computeIsoDaysUntil(
    h.contractExpiryDate,
    h.daysUntilExpiry ?? 180
  );

  const elapsedDays = computeElapsedDaysSince(h.contractStartDate);
  const dailyBurnRate =
    spentBudget > 0 ? Math.round(spentBudget / elapsedDays) : 0;
  const estimatedRunoutDays = isMonthly
    ? 0
    : dailyBurnRate > 0
    ? remainingBudget <= 0
      ? 0
      : Math.max(1, Math.round(remainingBudget / dailyBurnRate))
    : Math.max(0, daysUntilExpiry);

  const hasActiveDocs = hasHospitalActiveDocs(h);

  let contractStatus: HospitalContract['contractStatus'];
  if (h.contractStatus === 'ยกเลิกบริการ') {
    contractStatus = 'ยกเลิกบริการ';
  } else if (!hasActiveDocs) {
    contractStatus = 'ยังไม่ขึ้นระบบ (Non-Active)';
  } else if (h.contractStatus === 'รอตรวจสอบ' || h.contractStatus === 'ร่างสัญญา') {
    contractStatus = h.contractStatus;
  } else if (daysUntilExpiry <= 0) {
    contractStatus = 'สิ้นสุดสัญญา';
  } else if (daysUntilExpiry <= 60) {
    contractStatus = 'ใกล้หมดอายุ';
  } else {
    contractStatus = 'มีผลบังคับใช้ (Active)';
  }

  const serviceUsageStatus: 'active' | 'non_active' | 'cancelled' =
    contractStatus === 'ยกเลิกบริการ'
      ? 'cancelled'
      : hasActiveDocs
      ? 'active'
      : 'non_active';

  const statusRisk: HospitalContract['statusRisk'] =
    !isMonthly && remainingBudget < 0
      ? 'over_budget'
      : (!isMonthly && spentPercent >= 90) || daysUntilExpiry <= 30
      ? 'critical'
      : (!isMonthly && spentPercent >= 80) || daysUntilExpiry <= 60
      ? 'warning'
      : 'normal';

  return {
    ...h,
    fiscalYear,
    totalBudget,
    spentBudget,
    remainingBudget,
    spentPercent,
    daysUntilExpiry,
    dailyBurnRate,
    estimatedRunoutDays,
    contractStatus,
    serviceUsageStatus,
    statusRisk,
    monthlyTransactions: totalTrips > 0 ? totalTrips : h.monthlyTransactions || 0,
    monthlyBillings,
  };
};


