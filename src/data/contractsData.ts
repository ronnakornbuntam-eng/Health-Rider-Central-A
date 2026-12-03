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
  invoiceNumber: string; // เลขที่ใบแจ้งหนี้ / ใบวางบิล เช่น "INV-2569-10-0042"
  billingDate: string; // วันที่วางบิล เช่น "2026-10-05"
  amount: number; // ยอดวางบิล (บาท)
  tripsCount: number; // จำนวนเที่ยวส่งยา
  status: 'หักจากวงเงินแล้ว' | 'รอตัดวงเงิน' | 'ยกเลิก';
  source: 'google_sheet' | 'manual';
  deductedAt?: string;
  deductedBy?: string;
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
  contractStatus: 'มีผลบังคับใช้ (Active)' | 'รอตรวจสอบ' | 'ร่างสัญญา' | 'ใกล้หมดอายุ' | 'สิ้นสุดสัญญา' | 'ยกเลิกบริการ';
  serviceUsageStatus?: 'active' | 'cancelled';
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

export const REGIONS_DATA: RegionSummary[] = [
  {
    region: 'ภาคตะวันออก',
    hospitalsCount: 14,
    contractsCount: 16,
    utilizationRate: 91.4,
    overBudgetCount: 0,
    expiringCount: 0,
    isHighest: true,
  },
  {
    region: 'ภาคกลาง',
    hospitalsCount: 58,
    contractsCount: 82,
    utilizationRate: 88.5,
    overBudgetCount: 1,
    expiringCount: 4,
  },
  {
    region: 'ภาคเหนือ',
    hospitalsCount: 39,
    contractsCount: 52,
    utilizationRate: 84.0,
    overBudgetCount: 1,
    expiringCount: 3,
  },
  {
    region: 'ภาคตะวันออกเฉียงเหนือ',
    hospitalsCount: 46,
    contractsCount: 61,
    utilizationRate: 79.2,
    overBudgetCount: 1,
    expiringCount: 5,
  },
  {
    region: 'ภาคใต้',
    hospitalsCount: 28,
    contractsCount: 37,
    utilizationRate: 72.1,
    overBudgetCount: 0,
    expiringCount: 2,
  },
];

export const INITIAL_HOSPITALS: HospitalContract[] = [
  {
    id: 'hosp-1',
    hcode: '10492',
    cusCode: 'CUS-10492',
    contractNumber: 'CNT-2567-089',
    name: 'โรงพยาบาลขลุง',
    hospitalType: 'รพ.ชุมชน (M2/F)',
    contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้าน (สัญญารายปี)',
    contractStartDate: '2025-11-01',
    contractExpiryDate: '2026-10-30',
    contractDuration: '12 เดือน (365 วัน)',
    daysUntilExpiry: 25,
    contractStatus: 'ใกล้หมดอายุ',
    province: 'จ.จันทบุรี',
    region: 'ภาคตะวันออก',
    address: {
      fullAddress: '84 หมู่ที่ 1 ถนนเทศบาล 4 ตำบลขลุง อำเภอขลุง จังหวัดจันทบุรี 22110',
      subdistrict: 'ตำบลขลุง',
      district: 'อำเภอขลุง',
      province: 'จันทบุรี',
      postalCode: '22110',
    },
    hospitalPhone: '039-441-345',
    hospitalDirector: 'นพ. ชัยรัตน์ พงษ์ศิริ (ผู้อำนวยการ)',
    hospitalCoordinator: 'ภญ. พรรณนิภา จันทร์ดี (หัวหน้ากลุ่มงานเภสัชกรรม)',
    totalBudget: 2000000,
    spentBudget: 1836000,
    remainingBudget: 164000,
    spentPercent: 91.8,
    poAmount: 2000000,
    dailyBurnRate: 9100,
    estimatedRunoutDays: 18,
    amName: 'กิตติศักดิ์ พ.',
    amPhone: '081-445-9821',
    amEmail: 'kittisak.p@company.com',
    statusRisk: 'critical',
    legalStatus: 'ร่างสัญญาปี 68',
    stampDutyStatus: 'รอชำระอากร',
    monthlyTransactions: 1240,
    lastUpdated: '10 นาทีที่แล้ว',
    alertType: 'CRITICAL EXPIRY & BURN',
    alertDescription: 'สัญญาจะหมดอายุใน 25 วัน | วงเงินคงเหลือเพียง 8.2% (164,000 บาท) | อัตราบริโภคกรรมชี้ว่าจะหมดเกลี้ยงภายใน 18 วัน (ก่อนสิ้นสัญญา)',
    systemRecommendation: 'มอบหมาย AM กิตติศักดิ์ พ. เร่งจัดส่งบันทึกขออนุมัติขยายเพดานวงเงินและต่อสัญญาปี 2568 ล่วงหน้าทันที',
    documents: {
      qt: {
        docNumber: 'QT-2567-089-V2',
        date: '2025-10-15',
        amount: 2000000,
        title: 'ใบเสนอราคาบริการโลจิสติกส์ส่งยาถึงบ้าน ประจำปีงบประมาณ 2567',
        status: 'อนุมัติแล้ว',
        approvedBy: 'นพ. ชัยรัตน์ พงษ์ศิริ',
        itemsCount: 40000,
        unitPricePerTrip: 50,
      },
      po: {
        docNumber: 'PO-KLUNG-67-0044',
        date: '2025-10-28',
        amount: 2000000,
        title: 'ใบสั่งจ้างบริการส่งยาถึงบ้านผู้ป่วยเรื้อรัง NCDs เครือข่าย อ.ขลุง',
        status: 'ออกใบสั่งซื้อแล้ว',
        disbursementPeriod: 'เบิกจ่ายรายเดือนตามยอดส่งจริง (e-Billing)',
        paymentTerms: 'เครดิตเทอม 30 วัน',
      },
      tor: {
        docNumber: 'TOR-KLUNG-HR-2567',
        version: 'ฉบับปรับปรุงครั้งที่ 2',
        effectiveDate: '2025-11-01',
        scopeSummary: 'จัดส่งยาเคมีบำบัด ยาโรคเรื้อรัง ในรัศมี 25 กิโลเมตรจาก รพ. ควบคุมอุณหภูมิ 2-8°C และ 15-25°C',
        serviceRadiusKm: 25,
        slaHours: 4,
        penaltyPerLateHour: 50,
      },
      contractAgreement: {
        contractNumber: 'CNT-2567-089',
        signedDate: '2025-11-01',
        effectiveStartDate: '2025-11-01',
        effectiveEndDate: '2026-10-30',
        stampDutyNumber: 'ESM-2567-089-KLG (ตราสารข้อ 4)',
      },
    },
    attachedFiles: [
      {
        id: 'att-1',
        name: 'สัญญาจ้างฉบับลงนาม_CNT-2567-089.pdf',
        category: 'สัญญาหลัก',
        fileSize: '4.2 MB',
        uploadDate: '2025-11-01 10:15',
        uploadedBy: 'Admin ส่วนกลาง',
      },
      {
        id: 'att-2',
        name: 'ใบสั่งจ้างราชการ_PO-KLUNG-67-0044.pdf',
        category: 'ใบสั่งจ้าง PO',
        fileSize: '1.8 MB',
        uploadDate: '2025-10-28 14:20',
        uploadedBy: 'กิตติศักดิ์ พ. (AM ภาคตะวันออก)',
      },
      {
        id: 'att-3',
        name: 'TOR_ข้อกำหนดการจัดส่งยาขลุง_v2.pdf',
        category: 'TOR ขอบเขต',
        fileSize: '2.5 MB',
        uploadDate: '2025-10-20 09:30',
        uploadedBy: 'กิตติศักดิ์ พ. (AM ภาคตะวันออก)',
      },
      {
        id: 'att-4',
        name: 'หนังสือค้ำประกันสัญญา_ธ.กรุงไทย_BG-KTB-2567-00441.pdf',
        category: 'หนังสือค้ำประกัน BG',
        fileSize: '1.2 MB',
        uploadDate: '2025-10-26 11:00',
        uploadedBy: 'กิตติศักดิ์ พ. (AM ภาคตะวันออก)',
      },
    ],
    hasBankGuarantee: true,
    bankGuarantee: {
      bgNumber: 'BG-KTB-2567-00441',
      bankName: 'ธนาคารกรุงไทย จำกัด (มหาชน)',
      guaranteeAmount: 100000,
      guaranteePercent: 5,
      invitationDocNumber: 'สธ 0207/ว 4512 (ประกาศประกวดราคา e-Bidding)',
      issueDate: '2025-10-25',
      expiryDate: '2026-11-30',
      status: 'ค้ำประกันอยู่ (Active)',
      fileName: 'หนังสือค้ำประกันสัญญา_ธ.กรุงไทย_BG-KTB-2567-00441.pdf',
      fileSize: '1.2 MB',
      uploadedAt: '2025-10-26 11:00',
      uploadedBy: 'กิตติศักดิ์ พ. (AM ภาคตะวันออก)',
      notes: 'ค้ำประกันการปฏิบัติตามสัญญา 5% ของวงเงินสัญญา 2,000,000 บาท คืนเมื่อสิ้นสุดภาระผูกพัน',
    },
    monthlyBillings: [
      {
        id: 'bill-1',
        month: 'พฤษภาคม 2569',
        invoiceNumber: 'INV-6905-0112',
        billingDate: '2026-05-31',
        amount: 152000,
        tripsCount: 3040,
        status: 'หักจากวงเงินแล้ว',
        source: 'google_sheet',
        deductedAt: '2026-06-05 09:30',
        deductedBy: 'Admin ส่วนกลาง (Google Sheet Sync)'
      },
      {
        id: 'bill-2',
        month: 'มิถุนายน 2569',
        invoiceNumber: 'INV-6906-0158',
        billingDate: '2026-06-30',
        amount: 168000,
        tripsCount: 3360,
        status: 'หักจากวงเงินแล้ว',
        source: 'google_sheet',
        deductedAt: '2026-07-04 10:15',
        deductedBy: 'Admin ส่วนกลาง (Google Sheet Sync)'
      },
      {
        id: 'bill-3',
        month: 'กรกฎาคม 2569',
        invoiceNumber: 'INV-6907-0204',
        billingDate: '2026-07-31',
        amount: 175000,
        tripsCount: 3500,
        status: 'หักจากวงเงินแล้ว',
        source: 'google_sheet',
        deductedAt: '2026-08-03 14:00',
        deductedBy: 'Admin ส่วนกลาง (Google Sheet Sync)'
      },
      {
        id: 'bill-4',
        month: 'สิงหาคม 2569',
        invoiceNumber: 'INV-6908-0249',
        billingDate: '2026-08-31',
        amount: 182000,
        tripsCount: 3640,
        status: 'หักจากวงเงินแล้ว',
        source: 'google_sheet',
        deductedAt: '2026-09-04 11:20',
        deductedBy: 'Admin ส่วนกลาง (Google Sheet Sync)'
      },
      {
        id: 'bill-5',
        month: 'กันยายน 2569',
        invoiceNumber: 'INV-6909-0291',
        billingDate: '2026-09-30',
        amount: 189000,
        tripsCount: 3780,
        status: 'หักจากวงเงินแล้ว',
        source: 'google_sheet',
        deductedAt: '2026-10-04 15:45',
        deductedBy: 'Admin ส่วนกลาง (Google Sheet Sync)'
      }
    ],
    auditLogs: [
      {
        id: 'log-1',
        timestamp: '2026-10-05 10:15 น.',
        editorName: 'กิตติศักดิ์ พ.',
        editorRole: 'AM ภาคตะวันออก',
        action: 'แก้ไขข้อมูลสัญญา',
        changesSummary: 'อัปเดตบันทึกการส่งมอบงานงวดที่ 11 และปรับสถานะเฝ้าระวังวงเงินคงเหลือ 8.2%',
      },
      {
        id: 'log-2',
        timestamp: '2026-08-15 14:30 น.',
        editorName: 'Admin ส่วนกลาง (admin.ops)',
        editorRole: 'Admin ส่วนกลาง',
        action: 'อนุมัติวงเงินโดยส่วนกลาง',
        changesSummary: 'อนุมัติวงเงินเพดานงบประมาณสัญญาหลัก 2,000,000 บาท',
      },
    ],
  },
  {
    id: 'hosp-2',
    hcode: '20184',
    cusCode: 'CUS-20184',
    contractNumber: 'CNT-2567-142',
    name: 'โรงพยาบาลน้ำยืน',
    hospitalType: 'รพ.ชุมชน (M2/F)',
    contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้าน (สัญญารายปี)',
    contractStartDate: '2025-11-20',
    contractExpiryDate: '2026-11-20',
    contractDuration: '12 เดือน (365 วัน)',
    daysUntilExpiry: 46,
    contractStatus: 'มีผลบังคับใช้ (Active)',
    province: 'จ.อุบลราชธานี',
    region: 'ภาคตะวันออกเฉียงเหนือ',
    address: {
      fullAddress: '159 หมู่ 2 ถนนวารินชำราบ-เดชอุดม ตำบลโซง อำเภอน้ำยืน จังหวัดอุบลราชธานี 34260',
      subdistrict: 'ตำบลโซง',
      district: 'อำเภอน้ำยืน',
      province: 'อุบลราชธานี',
      postalCode: '34260',
    },
    hospitalPhone: '045-371-088',
    hospitalDirector: 'นพ. วรุตม์ เกียรติอนันต์ (ผู้อำนวยการ)',
    hospitalCoordinator: 'ภก. ธนกร พลอยแก้ว (หัวหน้าห้องจ่ายยาผู้ป่วยนอก)',
    totalBudget: 1000000,
    spentBudget: 924000,
    remainingBudget: 76000,
    spentPercent: 92.4,
    poAmount: 1000000,
    dailyBurnRate: 3450,
    estimatedRunoutDays: 22,
    amName: 'ปวีณา ส.',
    amPhone: '089-762-1134',
    amEmail: 'paweena.s@hospital-network.org',
    statusRisk: 'warning',
    legalStatus: 'ปกติ (สมบูรณ์)',
    stampDutyStatus: 'ชำระ e-Stamp แล้ว',
    monthlyTransactions: 620,
    lastUpdated: '25 นาทีที่แล้ว',
    alertType: 'Quota Warning',
    alertDescription: 'ใช้วงเงินไปแล้ว 92.4% (คงเหลือ 76,000 บาท) คำนวณตาม Velocity ปัจจุบันจะเต็มวงเงินก่อนสิ้นรอบบิลประจำเดือน 11 วัน',
    systemRecommendation: 'จัดทำหนังสือขอเพิ่มวงเงินสัญญาระหว่างปี และประสานงานฝ่ายจัดซื้อโรงพยาบาลเตรียมออก PO เสริม',
    documents: {
      qt: {
        docNumber: 'QT-2567-142-NYN',
        date: '2025-11-05',
        amount: 1000000,
        title: 'ใบเสนอราคาจัดส่งยาถึงบ้านโครงการผู้ป่วยรับยาใกล้บ้าน',
        status: 'อนุมัติแล้ว',
        approvedBy: 'นพ. วรุตม์ เกียรติอนันต์',
        itemsCount: 20000,
        unitPricePerTrip: 50,
      },
      po: {
        docNumber: 'PO-NYN-67-0118',
        date: '2025-11-15',
        amount: 1000000,
        title: 'ใบสั่งจ้างระบบจัดส่งยา รพ.น้ำยืน ประจำปี 2567',
        status: 'ออกใบสั่งซื้อแล้ว',
        disbursementPeriod: 'แบ่งจ่าย 4 งวดตามผลการส่งมอบงาน',
        paymentTerms: 'เครดิตเทอม 30 วัน',
      },
      tor: {
        docNumber: 'TOR-NYN-HR-2567',
        version: 'ฉบับหลัก 1.0',
        effectiveDate: '2025-11-20',
        scopeSummary: 'บริการจัดส่งยาถึงบ้านในเขตพื้นที่ชายแดนและห่างไกล รัศมี 35 กิโลเมตร มีระบบ OTP ยืนยันตัวตนผู้ป่วย',
        serviceRadiusKm: 35,
        slaHours: 6,
        penaltyPerLateHour: 40,
      },
      contractAgreement: {
        contractNumber: 'CNT-2567-142',
        signedDate: '2025-11-20',
        effectiveStartDate: '2025-11-20',
        effectiveEndDate: '2026-11-20',
        stampDutyNumber: 'ESM-2567-142-UBON-901',
      },
    },
    attachedFiles: [
      {
        id: 'att-ny-1',
        name: 'สัญญาจ้างส่งยา_CNT-2567-142.pdf',
        category: 'สัญญาหลัก',
        fileSize: '3.1 MB',
        uploadDate: '2025-11-20 11:00',
        uploadedBy: 'Admin ส่วนกลาง',
      },
      {
        id: 'att-ny-2',
        name: 'ใบPO_รพ.น้ำยืน_67-0118.pdf',
        category: 'ใบสั่งจ้าง PO',
        fileSize: '1.2 MB',
        uploadDate: '2025-11-15 15:00',
        uploadedBy: 'ปวีณา ส. (AM ภาคอีสาน)',
      },
    ],
    auditLogs: [
      {
        id: 'log-ny-1',
        timestamp: '2026-10-04 16:40 น.',
        editorName: 'ปวีณา ส.',
        editorRole: 'AM ภาคตะวันออกเฉียงเหนือ',
        action: 'แก้ไขข้อมูลสัญญา',
        changesSummary: 'อัปเดตแจ้งเตือนวงเงินใกล้เต็ม 92.4% และส่งร่างขอ PO เสริม 500,000 บาท',
      },
    ],
  },
  {
    id: 'hosp-3',
    hcode: '10738',
    cusCode: 'CUS-00812',
    contractNumber: 'CNT-2567-015',
    name: 'รพ. ชลบุรี',
    hospitalType: 'รพ.ศูนย์ (A)',
    contractCategory: 'สัญญาจ้างระบบบริหารงานโลจิสติกส์และส่งยาการแพทย์ครบวงจร',
    contractStartDate: '2025-12-15',
    contractExpiryDate: '2026-12-15',
    contractDuration: '12 เดือน (365 วัน)',
    daysUntilExpiry: 71,
    contractStatus: 'มีผลบังคับใช้ (Active)',
    province: 'จ.ชลบุรี',
    region: 'ภาคตะวันออก',
    address: {
      fullAddress: '69 หมู่ 2 ถนนสุขุมวิท ตำบลบ้านสวน อำเภอเมืองชลบุรี จังหวัดชลบุรี 20000',
      subdistrict: 'ตำบลบ้านสวน',
      district: 'อำเภอเมืองชลบุรี',
      province: 'ชลบุรี',
      postalCode: '20000',
    },
    hospitalPhone: '038-931-000',
    hospitalDirector: 'นพ. ชัยณรงค์ บัณฑิตกุล (ผู้อำนวยการ)',
    hospitalCoordinator: 'ภญ. นภาพร สินธุเจริญ (ผช.ผอ. ด้านพัฒนาระบบยาและเวชภัณฑ์)',
    totalBudget: 8500000,
    spentBudget: 7420000,
    remainingBudget: 1080000,
    spentPercent: 87.3,
    poAmount: 8500000,
    dailyBurnRate: 14200,
    estimatedRunoutDays: 76,
    amName: 'กิตติศักดิ์ พ.',
    amPhone: '081-445-9821',
    amEmail: 'kittisak.p@company.com',
    statusRisk: 'warning',
    legalStatus: 'ตีตราสารค้าง (>7 วัน)',
    stampDutyStatus: 'ค้างดำเนินการ',
    monthlyTransactions: 3150,
    lastUpdated: '1 ชั่วโมงที่แล้ว',
    alertType: 'Legal Bottleneck',
    alertDescription: 'มีเอกสารแนบท้ายสัญญาและตีตราสารค้างดำเนินการเกิน 7 วันทำการ ณ ฝ่ายนิติการ (Legal Dept) ส่งผลให้เบิกจ่ายงวด 3 ล่าช้า',
    systemRecommendation: 'ประสานงานฝ่ายนิติการเพื่อเร่งรัดการลงนามผู้มีอำนาจและชำระอากรแสตมป์อิเล็กทรอนิกส์ (อ.ส.๙) ทันที',
    documents: {
      qt: {
        docNumber: 'QT-2567-015-CBR-CENTRAL',
        date: '2025-11-10',
        amount: 8500000,
        title: 'ใบเสนอราคาบริการขนส่งยาเวชภัณฑ์และเชื่อมต่อ API ระบบ HIS รพ.ชลบุรี',
        status: 'อนุมัติแล้ว',
        approvedBy: 'นพ. ชัยณรงค์ บัณฑิตกุล',
        itemsCount: 170000,
        unitPricePerTrip: 50,
      },
      po: {
        docNumber: 'PO-CBR-MED-67-088',
        date: '2025-12-01',
        amount: 8500000,
        title: 'ใบสั่งจ้างผู้ให้บริการจัดส่งยาและตรวจเลือดก่อนพบแพทย์ รพ.ชลบุรี',
        status: 'เบิกจ่ายตามงวด',
        disbursementPeriod: 'งวดที่ 1-2 ผ่านแล้ว, งวดที่ 3 ชะลอเนื่องจากตีตราสารค้าง',
        paymentTerms: 'เครดิตเทอม 30 วัน',
      },
      tor: {
        docNumber: 'TOR-CHONBURI-LOGISTICS-2567',
        version: 'ฉบับสมบูรณ์ (e-GP)',
        effectiveDate: '2025-12-15',
        scopeSummary: 'ขนส่งยาครอบคลุม อ.เมือง, อ.ศรีราชา, อ.บ้านบึง พร้อมห้องควบคุมอุณหภูมิตามมาตรฐาน GSDP',
        serviceRadiusKm: 40,
        slaHours: 3,
        penaltyPerLateHour: 100,
      },
      contractAgreement: {
        contractNumber: 'CNT-2567-015',
        signedDate: '2025-12-15',
        effectiveStartDate: '2025-12-15',
        effectiveEndDate: '2026-12-15',
        stampDutyNumber: 'รอชำระ อ.ส.๙ (ค้าง ณ นิติการ)',
      },
    },
    attachedFiles: [],
    auditLogs: [],
  },
  {
    id: 'hosp-4',
    hcode: '11422',
    cusCode: 'CUS-05118',
    contractNumber: 'CNT-2567-063',
    name: 'รพ. สมเด็จพระยุพราชเด่นชัย',
    hospitalType: 'รพ.ชุมชน (M2/F)',
    contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้าน (สัญญารายปี)',
    contractStartDate: '2025-11-15',
    contractExpiryDate: '2026-11-15',
    contractDuration: '12 เดือน (365 วัน)',
    daysUntilExpiry: 41,
    contractStatus: 'มีผลบังคับใช้ (Active)',
    province: 'จ.แพร่',
    region: 'ภาคเหนือ',
    address: {
      fullAddress: '235 หมู่ 10 ถนนยันตรกิจโกศล ตำบลเด่นชัย อำเภอเด่นชัย จังหวัดแพร่ 54110',
      subdistrict: 'ตำบลเด่นชัย',
      district: 'อำเภอเด่นชัย',
      province: 'แพร่',
      postalCode: '54110',
    },
    hospitalPhone: '054-613-111',
    hospitalDirector: 'นพ. สิทธิชัย วงศ์สุวรรณ (ผู้อำนวยการ)',
    hospitalCoordinator: 'ภญ. พัชรี แสนสุข (หัวหน้างานเภสัชกรรม)',
    totalBudget: 1500000,
    spentBudget: 1263000,
    remainingBudget: 237000,
    spentPercent: 84.2,
    poAmount: 1500000,
    dailyBurnRate: 1650,
    estimatedRunoutDays: 29,
    amName: 'ชนาภร ว.',
    amPhone: '086-339-4412',
    amEmail: 'chanaporn.w@company.com',
    statusRisk: 'warning',
    legalStatus: 'ปกติ (สมบูรณ์)',
    stampDutyStatus: 'ชำระ e-Stamp แล้ว',
    monthlyTransactions: 780,
    lastUpdated: '40 นาทีที่แล้ว',
    documents: {
      qt: {
        docNumber: 'QT-2567-063-DC',
        date: '2025-11-01',
        amount: 1500000,
        title: 'ใบเสนอราคาบริการจัดส่งยาถึงบ้าน เครือข่าย รพ.สมเด็จพระยุพราชเด่นชัย',
        status: 'อนุมัติแล้ว',
        approvedBy: 'นพ. สิทธิชัย วงศ์สุวรรณ',
        itemsCount: 30000,
        unitPricePerTrip: 50,
      },
      po: {
        docNumber: 'PO-DCH-67-0091',
        date: '2025-11-15',
        amount: 1500000,
        title: 'ใบสั่งจ้างขนส่งเวชภัณฑ์ทางไปรษณีย์และพนักงานจัดส่งพื้นที่สูง',
        status: 'ออกใบสั่งซื้อแล้ว',
        disbursementPeriod: 'เบิกจ่ายรายเดือน',
        paymentTerms: 'เครดิตเทอม 30 วัน',
      },
      tor: {
        docNumber: 'TOR-DCH-YUP-2567',
        version: 'ฉบับมาตรฐาน สปสช.',
        effectiveDate: '2025-11-15',
        scopeSummary: 'ส่งมอบยาถึงบ้านผู้ป่วยติดเตียงและผู้สูงอายุในหุบเขา',
        serviceRadiusKm: 30,
        slaHours: 5,
        penaltyPerLateHour: 50,
      },
      contractAgreement: {
        contractNumber: 'CNT-2567-063',
        signedDate: '2025-11-15',
        effectiveStartDate: '2025-11-15',
        effectiveEndDate: '2026-11-15',
        stampDutyNumber: 'ESM-2567-063-PHRAE',
      },
    },
    attachedFiles: [],
    auditLogs: [],
  },
  {
    id: 'hosp-5',
    hcode: '10915',
    cusCode: 'CUS-03229',
    contractNumber: 'CNT-2567-109',
    name: 'รพ. ปากช่องนานา',
    hospitalType: 'รพ.ทั่วไป (S/M1)',
    contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้านและจุดบริการใกล้บ้าน (สัญญารายปี)',
    contractStartDate: '2025-11-28',
    contractExpiryDate: '2026-11-28',
    contractDuration: '12 เดือน (365 วัน)',
    daysUntilExpiry: 54,
    contractStatus: 'มีผลบังคับใช้ (Active)',
    province: 'จ.นครราชสีมา',
    region: 'ภาคตะวันออกเฉียงเหนือ',
    address: {
      fullAddress: '112 ถนนมิตรภาพ ตำบลปากช่อง อำเภอปากช่อง จังหวัดนครราชสีมา 30130',
      subdistrict: 'ตำบลปากช่อง',
      district: 'อำเภอปากช่อง',
      province: 'นครราชสีมา',
      postalCode: '30130',
    },
    hospitalPhone: '044-311-855',
    hospitalDirector: 'นพ. ณรงค์ศักดิ์ บำรุงจิตต์ (ผู้อำนวยการ)',
    hospitalCoordinator: 'ภก. วิทวัส มิ่งขวัญ (หัวหน้ากลุ่มงานเภสัชกรรม)',
    totalBudget: 3200000,
    spentBudget: 2608000,
    remainingBudget: 592000,
    spentPercent: 81.5,
    poAmount: 3200000,
    dailyBurnRate: 4800,
    estimatedRunoutDays: 34,
    amName: 'ศศิธร ม.',
    amPhone: '084-129-9943',
    amEmail: 'sasithorn.m@company.com',
    statusRisk: 'warning',
    legalStatus: 'ปกติ (สมบูรณ์)',
    stampDutyStatus: 'ชำระ e-Stamp แล้ว',
    monthlyTransactions: 1650,
    lastUpdated: '2 ชั่วโมงที่แล้ว',
    documents: {
      qt: {
        docNumber: 'QT-2567-109-PKC',
        date: '2025-11-20',
        amount: 3200000,
        title: 'ใบเสนอราคาจัดส่งยาถึงบ้านโครงการโซนเขาใหญ่-ปากช่อง',
        status: 'อนุมัติแล้ว',
        approvedBy: 'นพ. ณรงค์ศักดิ์ บำรุงจิตต์',
        itemsCount: 64000,
        unitPricePerTrip: 50,
      },
      po: {
        docNumber: 'PO-PKC-67-0245',
        date: '2025-11-28',
        amount: 3200000,
        title: 'ใบสั่งจ้างบริการส่งยาถึงบ้านผู้ป่วย รพ.ปากช่องนานา',
        status: 'ออกใบสั่งซื้อแล้ว',
        disbursementPeriod: 'เบิกจ่ายรายเดือน',
        paymentTerms: 'เครดิตเทอม 30 วัน',
      },
      tor: {
        docNumber: 'TOR-PKC-2567-V1',
        version: 'ฉบับสมบูรณ์',
        effectiveDate: '2025-11-28',
        scopeSummary: 'จัดส่งยาครอบคลุมพื้นที่ อ.ปากช่อง และเขตอุทยานแห่งชาติเขาใหญ่',
        serviceRadiusKm: 45,
        slaHours: 4,
        penaltyPerLateHour: 50,
      },
      contractAgreement: {
        contractNumber: 'CNT-2567-109',
        signedDate: '2025-11-28',
        effectiveStartDate: '2025-11-28',
        effectiveEndDate: '2026-11-28',
        stampDutyNumber: 'ESM-2567-109-KORAT-PKC',
      },
    },
    attachedFiles: [],
    auditLogs: [],
  },
  {
    id: 'hosp-6',
    hcode: '10668',
    cusCode: 'CUS-01004',
    contractNumber: 'CNT-2567-004',
    name: 'รพ. มหาราชนครราชสีมา',
    hospitalType: 'รพ.ศูนย์ (A)',
    contractCategory: 'สัญญาจ้างบริการขนส่งยาและระบบโลจิสติกส์การแพทย์ศูนย์ความเป็นเลิศ',
    contractStartDate: '2025-10-25',
    contractExpiryDate: '2026-10-25',
    contractDuration: '12 เดือน (365 วัน)',
    daysUntilExpiry: 20,
    contractStatus: 'มีผลบังคับใช้ (Active)',
    province: 'จ.นครราชสีมา',
    region: 'ภาคตะวันออกเฉียงเหนือ',
    address: {
      fullAddress: '49 ถนนช้างเผือก ตำบลในเมือง อำเภอเมืองนครราชสีมา จังหวัดนครราชสีมา 30000',
      subdistrict: 'ตำบลในเมือง',
      district: 'อำเภอเมืองนครราชสีมา',
      province: 'นครราชสีมา',
      postalCode: '30000',
    },
    hospitalPhone: '044-235-000',
    hospitalDirector: 'นพ. ประวีณ ตัณฑประภา (ผู้อำนวยการ)',
    hospitalCoordinator: 'ภญ. รัตนาภรณ์ ธนากุล (หน.ฝ่ายบริหารจัดการระบบยา)',
    totalBudget: 9000000,
    spentBudget: 9640000,
    remainingBudget: -640000,
    spentPercent: 107.1,
    poAmount: 9000000,
    dailyBurnRate: 18500,
    estimatedRunoutDays: 0,
    amName: 'ศศิธร ม.',
    amPhone: '084-129-9943',
    amEmail: 'sasithorn.m@company.com',
    statusRisk: 'over_budget',
    legalStatus: 'รอนิติการตรวจสอบ',
    stampDutyStatus: 'ค้างดำเนินการ',
    monthlyTransactions: 4200,
    lastUpdated: '15 นาทีที่แล้ว',
    documents: {
      qt: {
        docNumber: 'QT-2567-004-MAHARAJ',
        date: '2025-10-18',
        amount: 9000000,
        title: 'ใบเสนอราคาบริการระบบขนส่งยาและเวชภัณฑ์ผู้ป่วยนอก รพ.มหาราชนครราชสีมา',
        status: 'อนุมัติแล้ว',
        approvedBy: 'นพ. ประวีณ ตัณฑประภา',
        itemsCount: 180000,
        unitPricePerTrip: 50,
      },
      po: {
        docNumber: 'PO-MHR-67-0012',
        date: '2025-10-25',
        amount: 9000000,
        title: 'ใบสั่งจ้างบริการส่งยา รพ.ศูนย์มหาราชนครราชสีมา',
        status: 'เบิกจ่ายตามงวด',
        disbursementPeriod: 'เบิกจ่ายเกินเพดานงบประมาณ รอใบ PO เสริมฉุกเฉิน',
        paymentTerms: 'เครดิตเทอม 30 วัน',
      },
      tor: {
        docNumber: 'TOR-MHR-EXP-2567',
        version: 'ฉบับสมบูรณ์ (e-GP)',
        effectiveDate: '2025-10-25',
        scopeSummary: 'จัดส่งยาในเขตเมืองนครราชสีมาและอำเภอเครือข่าย 8 อำเภอ',
        serviceRadiusKm: 50,
        slaHours: 3,
        penaltyPerLateHour: 100,
      },
      contractAgreement: {
        contractNumber: 'CNT-2567-004',
        signedDate: '2025-10-25',
        effectiveStartDate: '2025-10-25',
        effectiveEndDate: '2026-10-25',
        stampDutyNumber: 'ESM-2567-004-MHR-KORAT',
      },
    },
    attachedFiles: [],
    auditLogs: [],
  },
  {
    id: 'hosp-7',
    hcode: '10744',
    cusCode: 'CUS-08912',
    contractNumber: 'CNT-2567-058',
    name: 'รพ. นครพิงค์',
    hospitalType: 'รพ.ศูนย์ (A)',
    contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้าน (สัญญารายปี)',
    contractStartDate: '2025-11-05',
    contractExpiryDate: '2026-11-05',
    contractDuration: '12 เดือน (365 วัน)',
    daysUntilExpiry: 31,
    contractStatus: 'มีผลบังคับใช้ (Active)',
    province: 'จ.เชียงใหม่',
    region: 'ภาคเหนือ',
    address: {
      fullAddress: '199 หมู่ 10 ถนนโชตนา ตำบลดอนแก้ว อำเภอแม่ริม จังหวัดเชียงใหม่ 50180',
      subdistrict: 'ตำบลดอนแก้ว',
      district: 'อำเภอแม่ริม',
      province: 'เชียงใหม่',
      postalCode: '50180',
    },
    hospitalPhone: '053-999-200',
    hospitalDirector: 'นพ. วรเชษฐ เต๋ชะรัก (ผู้อำนวยการ)',
    hospitalCoordinator: 'ภญ. อรอุมา ศรีวิชัย (หัวหน้ากลุ่มงานเภสัชกรรม)',
    totalBudget: 7500000,
    spentBudget: 8100000,
    remainingBudget: -600000,
    spentPercent: 108.0,
    poAmount: 7500000,
    dailyBurnRate: 15200,
    estimatedRunoutDays: 0,
    amName: 'ชนาภร ว.',
    amPhone: '086-339-4412',
    amEmail: 'chanaporn.w@company.com',
    statusRisk: 'over_budget',
    legalStatus: 'ร่างสัญญาปี 68',
    stampDutyStatus: 'รอชำระอากร',
    monthlyTransactions: 2890,
    lastUpdated: '1 ชั่วโมงที่แล้ว',
    documents: {
      qt: {
        docNumber: 'QT-2567-058-NKP',
        date: '2025-10-20',
        amount: 7500000,
        title: 'ใบเสนอราคาบริการระบบส่งยาถึงบ้าน เชียงใหม่-แม่ริม',
        status: 'อนุมัติแล้ว',
        approvedBy: 'นพ. วรเชษฐ เต๋ชะรัก',
        itemsCount: 150000,
        unitPricePerTrip: 50,
      },
      po: {
        docNumber: 'PO-NKP-67-0301',
        date: '2025-11-05',
        amount: 7500000,
        title: 'ใบสั่งจ้างบริการส่งยาถึงบ้าน รพ.นครพิงค์',
        status: 'เบิกจ่ายตามงวด',
        disbursementPeriod: 'เบิกจ่ายงวดเกินเพดาน รอส่วนขยาย',
        paymentTerms: 'เครดิตเทอม 30 วัน',
      },
      tor: {
        docNumber: 'TOR-NKP-HR-2567',
        version: 'ฉบับสมบูรณ์',
        effectiveDate: '2025-11-05',
        scopeSummary: 'จัดส่งยาครอบคลุม อ.แม่ริม, อ.สันทราย, อ.เมืองเชียงใหม่ และหางดง',
        serviceRadiusKm: 35,
        slaHours: 4,
        penaltyPerLateHour: 60,
      },
      contractAgreement: {
        contractNumber: 'CNT-2567-058',
        signedDate: '2025-11-05',
        effectiveStartDate: '2025-11-05',
        effectiveEndDate: '2026-11-05',
        stampDutyNumber: 'ESM-2567-058-NKP-CNX',
      },
    },
    attachedFiles: [],
    auditLogs: [],
  },
  {
    id: 'hosp-8',
    hcode: '10708',
    cusCode: 'CUS-04218',
    contractNumber: 'CNT-2567-033',
    name: 'รพ. สระบุรี',
    hospitalType: 'รพ.ศูนย์ (A)',
    contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้าน (สัญญารายปี)',
    contractStartDate: '2025-11-12',
    contractExpiryDate: '2026-11-12',
    contractDuration: '12 เดือน (365 วัน)',
    daysUntilExpiry: 38,
    contractStatus: 'มีผลบังคับใช้ (Active)',
    province: 'จ.สระบุรี',
    region: 'ภาคกลาง',
    address: {
      fullAddress: '18 ถนนเทศบาล 4 ตำบลปากเพรียว อำเภอเมืองสระบุรี จังหวัดสระบุรี 18000',
      subdistrict: 'ตำบลปากเพรียว',
      district: 'อำเภอเมืองสระบุรี',
      province: 'สระบุรี',
      postalCode: '18000',
    },
    hospitalPhone: '036-343-500',
    hospitalDirector: 'นพ. อนันต์ กมลเนตร (ผู้อำนวยการ)',
    hospitalCoordinator: 'ภก. ประสิทธิ์ รัตนกิตติ (หัวหน้ากลุ่มงานเภสัชกรรม)',
    totalBudget: 6000000,
    spentBudget: 6600000,
    remainingBudget: -600000,
    spentPercent: 110.0,
    poAmount: 6000000,
    dailyBurnRate: 11800,
    estimatedRunoutDays: 0,
    amName: 'วรพจน์ ท.',
    amPhone: '085-778-9012',
    amEmail: 'worapot.t@company.com',
    statusRisk: 'over_budget',
    legalStatus: 'รอเอกสารแนบท้าย',
    stampDutyStatus: 'รอชำระอากร',
    monthlyTransactions: 2100,
    lastUpdated: '3 ชั่วโมงที่แล้ว',
    documents: {
      qt: {
        docNumber: 'QT-2567-033-SRB',
        date: '2025-10-30',
        amount: 6000000,
        title: 'ใบเสนอราคาจัดส่งยาถึงบ้าน รพ.สระบุรี',
        status: 'อนุมัติแล้ว',
        approvedBy: 'นพ. อนันต์ กมลเนตร',
        itemsCount: 120000,
        unitPricePerTrip: 50,
      },
      po: {
        docNumber: 'PO-SRB-67-0199',
        date: '2025-11-12',
        amount: 6000000,
        title: 'ใบสั่งจ้างบริการส่งยาถึงบ้านผู้ป่วยเรื้อรัง รพ.สระบุรี',
        status: 'เบิกจ่ายตามงวด',
        disbursementPeriod: 'เบิกจ่ายตามผลงาน',
        paymentTerms: 'เครดิตเทอม 30 วัน',
      },
      tor: {
        docNumber: 'TOR-SRB-HR-2567',
        version: 'ฉบับสมบูรณ์',
        effectiveDate: '2025-11-12',
        scopeSummary: 'ขนส่งยาในรัศมี 30 กม. และมีตู้ควบคุมความเย็นสำหรับยาฉีดเบาหวาน',
        serviceRadiusKm: 30,
        slaHours: 4,
        penaltyPerLateHour: 50,
      },
      contractAgreement: {
        contractNumber: 'CNT-2567-033',
        signedDate: '2025-11-12',
        effectiveStartDate: '2025-11-12',
        effectiveEndDate: '2026-11-12',
        stampDutyNumber: 'ESM-2567-033-SRB-CENTRAL',
      },
    },
    attachedFiles: [],
    auditLogs: [],
  },
];

export const INITIAL_TASKS: TaskItem[] = [
  {
    id: 'tsk-1',
    title: 'จัดส่งบันทึกขอขยายเพดานวงเงินและต่อสัญญาปี 2568',
    hospitalName: 'โรงพยาบาลขลุง',
    contractCode: 'CNT-2567-089',
    column: 'renewal',
    priority: 'high',
    assignedTo: 'กิตติศักดิ์ พ.',
    dueDate: '2026-10-12',
    tag: 'ด่วนที่สุด (<25 วัน)',
    budgetAmount: 2000000,
    notes: 'วงเงินเหลือ 8.2% เบิร์นเฉลี่ยวันละ 9,100 บาท จะหมดใน 18 วัน',
  },
  {
    id: 'tsk-2',
    title: 'จัดทำร่างสัญญาต่ออายุประจำปี 2568 เครือข่ายสุขภาพที่ 2',
    hospitalName: 'รพ. นครพิงค์',
    contractCode: 'CNT-2567-058',
    column: 'renewal',
    priority: 'high',
    assignedTo: 'ชนาภร ว.',
    dueDate: '2026-10-15',
    tag: 'งบเกิน 100%',
    budgetAmount: 7500000,
    notes: 'เกินเพดาน 600,000 บาท รอลงนามฉบับแก้ไข',
  },
  {
    id: 'tsk-3',
    title: 'ร่างสัญญาต่ออายุและปรับเพดานวงเงิน',
    hospitalName: 'รพ. พุทธชินราช',
    contractCode: 'CNT-2567-210',
    column: 'renewal',
    priority: 'medium',
    assignedTo: 'ชนาภร ว.',
    dueDate: '2026-10-18',
    tag: 'หมดอายุใน 28 วัน',
    budgetAmount: 8000000,
  },
  {
    id: 'tsk-4',
    title: 'เร่งรัดตีตราสารอากรแสตมป์อิเล็กทรอนิกส์ (อ.ส.๙) งวด 3',
    hospitalName: 'รพ. ชลบุรี',
    contractCode: 'CNT-2567-015',
    column: 'stamp',
    priority: 'high',
    assignedTo: 'กิตติศักดิ์ พ. / Legal Dept',
    dueDate: '2026-10-10',
    tag: 'ค้าง >7 วันทำการ',
    budgetAmount: 8500000,
    notes: 'ส่งผลให้การเบิกจ่ายงวดที่ 3 ล่าช้า นิติการนัดตรวจเอกสารบ่ายนี้',
  },
  {
    id: 'tsk-5',
    title: 'ตรวจสอบเอกสารมอบอำนาจและตีตราสารสัญญาแนบท้าย',
    hospitalName: 'รพ. พระนครศรีอยุธยา',
    contractCode: 'CNT-2567-201',
    column: 'stamp',
    priority: 'medium',
    assignedTo: 'วรพจน์ ท. / ฝ่ายนิติการ',
    dueDate: '2026-10-14',
    tag: 'รอตีตราสาร',
    budgetAmount: 4200000,
  },
  {
    id: 'tsk-6',
    title: 'รอรับใบสั่งจ้าง (PO) วงเงินส่วนต่อขยาย 500,000 บาท',
    hospitalName: 'โรงพยาบาลน้ำยืน',
    contractCode: 'CNT-2567-142',
    column: 'po',
    priority: 'high',
    assignedTo: 'ปวีณา ส.',
    dueDate: '2026-10-11',
    tag: 'งบใกล้เต็ม 92.4%',
    budgetAmount: 1000000,
    notes: 'ฝ่ายการเงิน รพ. เสนอ ผอ. เซ็นรับทราบแล้ว รอเลข PO ทางราชการ',
  },
  {
    id: 'tsk-7',
    title: 'ติดตามใบ PO งวดเงินไตรมาส 4 ประจำปีงบประมาณ',
    hospitalName: 'รพ. สระบุรี',
    contractCode: 'CNT-2567-033',
    column: 'po',
    priority: 'high',
    assignedTo: 'วรพจน์ ท.',
    dueDate: '2026-10-13',
    tag: 'จัดซื้อรอดำเนินการ',
    budgetAmount: 6000000,
  },
  {
    id: 'tsk-8',
    title: 'ตรวจรับงานและออกใบเสร็จรับเงินงวดสุดท้าย',
    hospitalName: 'รพ. ตรัง',
    contractCode: 'CNT-2567-084',
    column: 'done',
    priority: 'low',
    assignedTo: 'สมโภช บ.',
    dueDate: '2026-10-02',
    tag: 'เสร็จสมบูรณ์',
    budgetAmount: 4500000,
    notes: 'ปิดรอบส่งมอบเรียบร้อย ตราสารอากรครบถ้วน',
  },
];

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

export const INITIAL_PENDING_REQUESTS: PendingChangeRequest[] = [
  {
    id: 'req-001',
    hospitalId: 'hosp-1',
    hospitalName: 'โรงพยาบาลขลุง',
    hcode: '10492',
    region: 'ภาคตะวันออก',
    proposerName: 'สมโภช บ. (AM ตะวันออก-ตก-ใต้)',
    proposerRole: 'am_south',
    proposerEmail: 'am.south.east.west@gmail.com',
    submittedAt: '05 ต.ค. 2569 09:30 น.',
    requestType: 'update_contract',
    status: 'pending',
    reviewNotes: 'ขอเสนอขยายเพดานวงเงินสัญญาหลักจาก 2,000,000 บาท เป็น 2,500,000 บาท เนื่องจากยอดผู้ป่วยรับยาที่บ้านสูงกว่าเป้าหมาย 40% และแนบใบเสนอราคา QT ฉบับปรับปรุงใหม่แล้ว',
    originalData: {
      contractNumber: 'CNT-2567-089',
      contractStartDate: '2025-11-01',
      contractExpiryDate: '2026-10-30',
      contractDuration: '12 เดือน (365 วัน)',
      contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้าน (สัญญารายปี)',
      contractBillingType: 'annual_budget',
      totalBudget: 2000000,
      poAmount: 2000000,
      contractStatus: 'ใกล้หมดอายุ',
    },
    proposedData: {
      id: 'hosp-1',
      hcode: '10492',
      cusCode: 'CUS-10492',
      contractNumber: 'CNT-2567-089/V2',
      name: 'โรงพยาบาลขลุง',
      hospitalType: 'รพ.ชุมชน (M2/F)',
      contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้าน (สัญญารายปี)',
      contractBillingType: 'annual_budget',
      contractStartDate: '2025-11-01',
      contractExpiryDate: '2026-10-30',
      contractDuration: '12 เดือน (365 วัน)',
      daysUntilExpiry: 25,
      contractStatus: 'ใกล้หมดอายุ',
      province: 'จ.จันทบุรี',
      region: 'ภาคตะวันออก',
      address: {
        fullAddress: '84 หมู่ที่ 1 ถนนเทศบาล 4 ตำบลขลุง อำเภอขลุง จังหวัดจันทบุรี 22110',
        subdistrict: 'ตำบลขลุง',
        district: 'อำเภอขลุง',
        province: 'จันทบุรี',
        postalCode: '22110',
      },
      hospitalPhone: '039-441-345',
      hospitalDirector: 'นพ. ชัยรัตน์ พงษ์ศิริ (ผู้อำนวยการ)',
      hospitalCoordinator: 'ภญ. พรรณนิภา จันทร์ดี (หัวหน้ากลุ่มงานเภสัชกรรม)',
      totalBudget: 2500000,
      spentBudget: 1836000,
      remainingBudget: 664000,
      spentPercent: 73.44,
      poAmount: 2500000,
      dailyBurnRate: 9100,
      estimatedRunoutDays: 73,
      amName: 'สมโภช บ. (AM ตะวันออก-ตก-ใต้)',
      amPhone: '081-445-9821',
      amEmail: 'am.south.east.west@gmail.com',
      statusRisk: 'normal',
      legalStatus: 'ร่างสัญญาปี 68',
      stampDutyStatus: 'รอชำระอากร',
      monthlyTransactions: 1240,
      lastUpdated: 'รอส่วนกลางอนุมัติ',
      documents: {
        qt: {
          docNumber: 'QT-2567-089-V2',
          date: '2026-10-02',
          amount: 2500000,
          title: 'ใบเสนอราคาปรับปรุงวงเงินจัดส่งยาถึงบ้าน - รพ.ขลุง',
          status: 'รออนุมัติ',
          approvedBy: 'นพ. ชัยรัตน์ พงษ์ศิริ',
          itemsCount: 50000,
          unitPricePerTrip: 50,
        },
        po: {
          docNumber: 'PO-KLUNG-67-0044',
          date: '2025-11-01',
          amount: 2500000,
          title: 'ใบสั่งจ้างบริการส่งยาถึงบ้านผู้ป่วย รพ.ขลุง',
          status: 'รออนุมัติงบ',
          disbursementPeriod: 'แบ่งจ่าย 12 งวด (รายเดือน)',
          paymentTerms: 'เครดิตเทอม 30 วัน',
        },
        tor: {
          docNumber: 'TOR-KLUNG-2567-V1',
          version: 'ฉบับปรับปรุง 2.0',
          effectiveDate: '2025-11-01',
          scopeSummary: 'บริการจัดส่งยาถึงบ้านผู้ป่วยสิทธิบัตรทอง/ข้าราชการ ครอบคลุม 4 ตำบล รัศมี 25 กม.',
          serviceRadiusKm: 25,
          slaHours: 4,
          penaltyPerLateHour: 50,
        },
        contractAgreement: {
          contractNumber: 'CNT-2567-089',
          signedDate: '2025-10-28',
          effectiveStartDate: '2025-11-01',
          effectiveEndDate: '2026-10-30',
          stampDutyNumber: 'ESM-2567-089-CHAN-001',
        },
      },
      attachedFiles: [
        {
          id: 'att-klung-new',
          name: 'ใบเสนอราคาQT_ขอเพิ่มวงเงิน_2.5M.pdf',
          category: 'ใบเสนอราคา QT',
          fileSize: '1.8 MB',
          uploadDate: '05 ต.ค. 2569 09:28 น.',
          uploadedBy: 'สมโภช บ. (AM ตะวันออก-ตก-ใต้)',
        }
      ],
      auditLogs: [],
    }
  },
  {
    id: 'req-002',
    hospitalId: 'hosp-2',
    hospitalName: 'โรงพยาบาลน้ำยืน',
    hcode: '20184',
    region: 'ภาคตะวันออกเฉียงเหนือ',
    proposerName: 'ปวีณา ส. (AM อีสาน)',
    proposerRole: 'am_northeast',
    proposerEmail: 'am.northeast@gmail.com',
    submittedAt: '05 ต.ค. 2569 10:15 น.',
    requestType: 'update_contract',
    status: 'pending',
    reviewNotes: 'ขอขยายวงเงินสัญญาและใบสั่งจ้าง PO เป็น 1,500,000 บาท เนื่องจากเข้าสู่ช่วงฤดูฝน อัตราจัดส่งยาเพิ่มขึ้นเท่าตัว พร้อมแนบเอกสาร TOR ฉบับปรับปรุง (PDF)',
    originalData: {
      contractNumber: 'CNT-2567-142',
      contractStartDate: '2025-11-20',
      contractExpiryDate: '2026-11-20',
      contractDuration: '12 เดือน (365 วัน)',
      contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้าน (สัญญารายปี)',
      contractBillingType: 'annual_budget',
      totalBudget: 1000000,
      poAmount: 1000000,
      contractStatus: 'มีผลบังคับใช้ (Active)',
    },
    proposedData: {
      id: 'hosp-2',
      hcode: '20184',
      cusCode: 'CUS-20184',
      contractNumber: 'CNT-2567-142/REV',
      name: 'โรงพยาบาลน้ำยืน',
      hospitalType: 'รพ.ชุมชน (M2/F)',
      contractCategory: 'สัญญาจ้างบริการจัดส่งยาถึงบ้าน (สัญญารายปี)',
      contractBillingType: 'annual_budget',
      contractStartDate: '2025-11-20',
      contractExpiryDate: '2026-11-20',
      contractDuration: '12 เดือน (365 วัน)',
      daysUntilExpiry: 46,
      contractStatus: 'มีผลบังคับใช้ (Active)',
      province: 'จ.อุบลราชธานี',
      region: 'ภาคตะวันออกเฉียงเหนือ',
      address: {
        fullAddress: '254 หมู่ 4 ตำบลสีวิเชียร อำเภอน้ำยืน จังหวัดอุบลราชธานี 34260',
        subdistrict: 'ตำบลสีวิเชียร',
        district: 'อำเภอน้ำยืน',
        province: 'อุบลราชธานี',
        postalCode: '34260',
      },
      hospitalPhone: '045-371-089',
      hospitalDirector: 'นพ. วรุตม์ เกียรติอนันต์',
      hospitalCoordinator: 'ภก. ธีระศักดิ์ สุขเกษม',
      totalBudget: 1500000,
      spentBudget: 924000,
      remainingBudget: 576000,
      spentPercent: 61.6,
      poAmount: 1500000,
      dailyBurnRate: 3450,
      estimatedRunoutDays: 167,
      amName: 'ปวีณา ส. (AM อีสาน)',
      amPhone: '089-223-1190',
      amEmail: 'am.northeast@gmail.com',
      statusRisk: 'normal',
      legalStatus: 'ปกติ (สมบูรณ์)',
      stampDutyStatus: 'ชำระ e-Stamp แล้ว',
      monthlyTransactions: 690,
      lastUpdated: 'รอส่วนกลางอนุมัติ',
      documents: {
        qt: {
          docNumber: 'QT-2567-142-NYN-V2',
          date: '2026-10-03',
          amount: 1500000,
          title: 'ใบเสนอราคาจัดส่งยาถึงบ้านโครงการผู้ป่วยรับยาใกล้บ้าน (งบขยาย)',
          status: 'รออนุมัติ',
          approvedBy: 'นพ. วรุตม์ เกียรติอนันต์',
          itemsCount: 30000,
          unitPricePerTrip: 50,
        },
        po: {
          docNumber: 'PO-NYN-67-0118-REV',
          date: '2026-10-03',
          amount: 1500000,
          title: 'ใบสั่งจ้างระบบจัดส่งยา รพ.น้ำยืน ส่วนเพิ่ม',
          status: 'รออนุมัติงบ',
          disbursementPeriod: 'แบ่งจ่ายตามผลการส่งมอบงาน',
          paymentTerms: 'เครดิตเทอม 30 วัน',
        },
        tor: {
          docNumber: 'TOR-NYN-HR-2567-V2',
          version: 'ฉบับเพิ่มเติม 2.0',
          effectiveDate: '2026-10-03',
          scopeSummary: 'บริการจัดส่งยาถึงบ้านในเขตพื้นที่ชายแดนและห่างไกล รัศมี 35 กิโลเมตร มีระบบ OTP ยืนยันตัวตนผู้ป่วย',
          serviceRadiusKm: 35,
          slaHours: 6,
          penaltyPerLateHour: 40,
        },
        contractAgreement: {
          contractNumber: 'CNT-2567-142',
          signedDate: '2025-11-20',
          effectiveStartDate: '2025-11-20',
          effectiveEndDate: '2026-11-20',
          stampDutyNumber: 'ESM-2567-142-UBON-901',
        },
      },
      attachedFiles: [
        {
          id: 'att-ny-new',
          name: 'TOR_ฉบับปรับปรุงวงเงิน_1.5M.pdf',
          category: 'TOR ขอบเขต',
          fileSize: '2.4 MB',
          uploadDate: '05 ต.ค. 2569 10:10 น.',
          uploadedBy: 'ปวีณา ส. (AM อีสาน)',
        }
      ],
      auditLogs: [],
    }
  }
];

export const INITIAL_DOCUMENT_REQUESTS: DocumentDispatchRequest[] = [
  {
    id: 'doc-req-1',
    requestNumber: 'DOC-2569-001',
    hospitalId: 'hosp-1',
    hospitalName: 'โรงพยาบาลขลุง',
    hcode: '10492',
    province: 'จ.จันทบุรี',
    region: 'ภาคตะวันออก',
    requestType: 'contract_and_po',
    referenceDocNumber: 'CNT-2567-089 / PO-KLUNG-67-0044',
    urgentLevel: 'normal',
    requesterName: 'ธีรพงษ์ ภ. (AM ตะวันออก)',
    requesterRoleId: 'am_east',
    requestedAt: '05 ต.ค. 2569 09:30 น.',
    amAttachedFileName: 'ร่างสัญญา_และ_PO_รพ_ขลุง_2569.pdf',
    amNotes: 'ทางกลุ่มงานพัสดุ รพ.ขลุง ขอให้ส่วนกลางลงนามผู้มีอำนาจในสัญญาและใบสั่งจ้าง PO พร้อมแนบหนังสือรับรองบริษัท ภ.พ.20 และหนังสือมอบอำนาจตัวจริง ส่งไปรษณีย์ EMS กลับมาที่โรงพยาบาลด่วนครับ',
    recipientName: 'ภญ. สุดารัตน์ พงษ์พัฒน์ (กลุ่มงานเภสัชกรรม / งานพัสดุ)',
    recipientPhone: '039-441-688',
    shippingAddress: 'โรงพยาบาลขลุง 84 หมู่ที่ 1 ถนนเทศบาล 4 ตำบลขลุง อำเภอขลุง จังหวัดจันทบุรี 22110',
    status: 'requested',
    supportingDocs: {
      companyCert: true,
      vatRegPP20: true,
      powerOfAttorney: true,
      authorizedIdCopy: true,
      bankAccountCopy: true,
      bgDocument: false,
      otherDocsNote: 'ขอประทับตราบริษัททุกหน้าของสำเนาเอกสาร',
    },
    stampDutyRequest: {
      required: true,
      stampType: 'physical_stamp',
      contractValueBasis: 1200000,
      contractStampAmount: 1200,
      poaStampAmount: 30,
      duplicateStampAmount: 5,
      totalStampAmount: 1235,
      fulfillmentStatus: 'pending',
      stampNotes: 'ขอเบิกดวงอากรแสตมป์จริง 1,235 บาท สำหรับติดสัญญาจ้าง 1,200 บ. + หนังสือมอบอำนาจ 30 บ. + คู่ฉบับ 5 บ.',
    },
  },
  {
    id: 'doc-req-2',
    requestNumber: 'DOC-2569-002',
    hospitalId: 'hosp-2',
    hospitalName: 'โรงพยาบาลน้ำยืน',
    hcode: '20184',
    province: 'จ.อุบลราชธานี',
    region: 'ภาคตะวันออกเฉียงเหนือ',
    requestType: 'po_signing',
    referenceDocNumber: 'PO-NYN-67-0118',
    urgentLevel: 'normal',
    neededByDate: '2026-10-15',
    requesterName: 'ปวีณา ส. (AM อีสาน)',
    requesterRoleId: 'am_northeast',
    requestedAt: '04 ต.ค. 2569 14:20 น.',
    amAttachedFileName: 'ใบสั่งจ้าง_PO_รพ_น้ำยืน_งวดใหม่.pdf',
    amNotes: 'ขอลงนามใบสั่งจ้าง PO และแนบหนังสือมอบอำนาจสำหรับยื่นเบิกจ่ายรอบใหม่',
    recipientName: 'ภก. ธีระศักดิ์ สุขเกษม (งานพัสดุ รพ.น้ำยืน)',
    recipientPhone: '045-371-089',
    shippingAddress: 'โรงพยาบาลน้ำยืน 254 หมู่ 4 ตำบลสีวิเชียร อำเภอน้ำยืน จังหวัดอุบลราชธานี 34260',
    status: 'signing',
    signedBy: 'นายกิตติพงษ์ ผู้มีอำนาจลงนามบริษัท',
    supportingDocs: {
      companyCert: true,
      vatRegPP20: true,
      powerOfAttorney: true,
      authorizedIdCopy: true,
      bankAccountCopy: false,
      bgDocument: false,
    },
    stampDutyRequest: {
      required: true,
      stampType: 'both',
      contractValueBasis: 1000000,
      contractStampAmount: 1000,
      poaStampAmount: 10,
      duplicateStampAmount: 0,
      totalStampAmount: 1010,
      fulfillmentStatus: 'prepared',
      receiptOrSerialNumber: 'ESM-2569-20184-01',
      stampNotes: 'ชำระ e-Stamp สัญญาและเตรียมดวงอากร 10 บ. ติดมอบอำนาจแล้ว',
    },
    centralNotes: 'ฝ่ายนิติการตรวจสอบข้อความในใบสั่งจ้างแล้ว อยู่ระหว่างรอผู้มีอำนาจลงนามและติดอากรแสตมป์หนังสือมอบอำนาจ',
  },
  {
    id: 'doc-req-3',
    requestNumber: 'DOC-2569-003',
    hospitalId: 'hosp-3',
    hospitalName: 'โรงพยาบาลมหาราชนครเชียงใหม่',
    hcode: '10738',
    province: 'จ.เชียงใหม่',
    region: 'ภาคเหนือ',
    requestType: 'contract_signing',
    referenceDocNumber: 'CNT-2569-CMU-019',
    urgentLevel: 'normal',
    neededByDate: '2026-10-10',
    requesterName: 'วิชัย ก. (AM ภาคเหนือ)',
    requesterRoleId: 'am_north',
    requestedAt: '01 ต.ค. 2569 11:05 น.',
    amAttachedFileName: 'สัญญาจ้างบริการส่งยา_มหาราชเชียงใหม่_2569.pdf',
    amNotes: 'แนบคู่กับหนังสือค้ำประกันสัญญา (BG) ธนาคารกรุงไทย จัดส่งตรงถึงหน่วยพัสดุอาคารเฉลิมพระบารมี',
    recipientName: 'หัวหน้าหน่วยพัสดุและการจัดซื้อ อาคารเฉลิมพระบารมี',
    recipientPhone: '053-935-555',
    shippingAddress: 'โรงพยาบาลมหาราชนครเชียงใหม่ 110 ถนนอินทวโรรส ตำบลศรีภูมิ อำเภอเมืองเชียงใหม่ จังหวัดเชียงใหม่ 50200',
    status: 'shipped',
    signedBy: 'นายกิตติพงษ์ ผู้มีอำนาจลงนามบริษัท',
    signedAt: '02 ต.ค. 2569 16:40 น.',
    supportingDocs: {
      companyCert: true,
      vatRegPP20: true,
      powerOfAttorney: true,
      authorizedIdCopy: true,
      bankAccountCopy: true,
      bgDocument: true,
      otherDocsNote: 'แนบ BG ฉบับจริง + อากรแสตมป์ 30 บาท',
    },
    stampDutyRequest: {
      required: true,
      stampType: 'e_stamp',
      contractValueBasis: 2500000,
      contractStampAmount: 2500,
      poaStampAmount: 30,
      duplicateStampAmount: 5,
      totalStampAmount: 2535,
      fulfillmentStatus: 'sent',
      receiptOrSerialNumber: 'ESM-2569-CMU-0881',
      stampFileName: 'ใบเสร็จรับเงิน_อส9_มหาราชเชียงใหม่.pdf',
      stampNotes: 'ชำระ อ.ส.9 ผ่านระบบกรมสรรพากรเรียบร้อย และแนบใบเสร็จพร้อมซองเอกสารแล้ว',
    },
    centralAttachedPackageFile: 'ชุดสัญญาลงนามครบ_มหาราชเชียงใหม่_Scan.pdf',
    centralNotes: 'ลงนามสัญญาครบ 2 ฉบับ พร้อมประทับตราและแนบเอกสารบริษัทตัวจริงครบชุด บรรจุซองกันกระแทกส่ง EMS แล้ว',
    courierName: 'ไปรษณีย์ไทย EMS',
    trackingNumber: 'ED849201442TH',
    shippedAt: '03 ต.ค. 2569 10:15 น.',
    shippedBy: 'Admin ส่วนกลาง (ฝ่ายเอกสารสัญญา)',
  },
  {
    id: 'doc-req-4',
    requestNumber: 'DOC-2569-004',
    hospitalId: 'hosp-5',
    hospitalName: 'รพ. ปากช่องนานา',
    hcode: '10915',
    province: 'จ.นครราชสีมา',
    region: 'ภาคตะวันออกเฉียงเหนือ',
    requestType: 'bg_request',
    deliveryMode: 'digital_only',
    digitalRecipientEmail: 'sasithorn.m@company.com',
    referenceDocNumber: 'CNT-2567-109',
    urgentLevel: 'normal',
    requesterName: 'ศศิธร ม. (AM อีสาน)',
    requesterRoleId: 'am_northeast',
    requestedAt: '05 ต.ค. 2569 13:45 น.',
    amAttachedFileName: 'หนังสือเชิญชวน_eGP_ปากช่องนานา.pdf',
    amNotes: 'ขอไฟล์หนังสือค้ำประกัน BG (5%) และหนังสือรับรองบริษัทเพื่อยื่นระบบ e-GP ออนไลน์ ไม่ต้องส่งไปรษณีย์ให้โรงพยาบาล',
    recipientName: 'ศศิธร ม. (รับไฟล์ดิจิทัล)',
    recipientPhone: '084-129-9943',
    shippingAddress: 'ไม่ต้องจัดส่ง (รับไฟล์ดิจิทัล)',
    status: 'requested',
    supportingDocs: {
      companyCert: true,
      vatRegPP20: true,
      powerOfAttorney: false,
      authorizedIdCopy: false,
      bankAccountCopy: false,
      bgDocument: true,
      otherDocsNote: 'ขอไฟล์ PDF สแกนสี 300 DPI สำหรับอัปโหลด e-GP',
    },
    bgRequest: {
      required: true,
      bgPurpose: 'contract_guarantee',
      preferredBank: 'ธนาคารกรุงไทย จำกัด (มหาชน)',
      contractValueBasis: 3200000,
      guaranteePercent: 5,
      guaranteeAmount: 160000,
      invitationDocNumber: 'สธ 0411/ว 2190 (e-GP)',
      beneficiaryName: 'โรงพยาบาลปากช่องนานา จังหวัดนครราชสีมา',
      bgStartDate: '2026-10-18',
      bgExpiryDate: '2027-11-30',
      bgNotes: 'ค้ำประกันการปฏิบัติตามสัญญา 5% ระยะเวลา 1 ปี + 30 วันหลังสิ้นสุดสัญญา',
      fulfillmentStatus: 'pending',
    },
  },
];

const CANCELLATION_REASONS = [
  'ไม่ต่อสัญญาหลังครบกำหนด',
  'ปรับระบบจัดส่งยาภายในโรงพยาบาล',
  'งบประมาณจัดจ้างไม่เพียงพอในปีงบใหม่',
  'ชะลอโครงการชั่วคราวตามนโยบายจังหวัด',
  'เปลี่ยนผู้ให้บริการตามผลประกวดราคา',
];

const MEMO_STATUSES: Array<DocumentMemo['status']> = [
  'อนุมัติแล้ว',
  'อนุมัติแล้ว',
  'อนุมัติแล้ว',
  'รอลงนาม',
  'อยู่ระหว่างเสนอ',
];

const PO_STATUSES: Array<DocumentPO['status']> = [
  'ออกใบสั่งซื้อแล้ว',
  'เบิกจ่ายตามงวด',
  'ออกใบสั่งซื้อแล้ว',
  'รออนุมัติงบ',
  'รอลงนาม',
];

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

export const enrichHospitalAnalytics = (
  h: HospitalContract,
  index: number
): HospitalContract => {
  const isSyntheticSeed =
    /^hosp-\d{1,3}$/.test(h.id) || h.id.startsWith('hosp-gen-');

  // For Excel-imported or manually created hospitals, NEVER fabricate fake billings,
  // fake memos, fake cancellations, or overwrite fiscal year / budgets.
  // Instead, compute live usage, remaining budget, burn rate, and expiry metrics from real data.
  if (!isSyntheticSeed) {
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

    const preserveCustomStatus =
      h.contractStatus === 'ยกเลิกบริการ' ||
      h.contractStatus === 'รอตรวจสอบ' ||
      h.contractStatus === 'ร่างสัญญา';
    const contractStatus: HospitalContract['contractStatus'] = preserveCustomStatus
      ? h.contractStatus
      : daysUntilExpiry <= 0
      ? 'สิ้นสุดสัญญา'
      : daysUntilExpiry <= 60
      ? 'ใกล้หมดอายุ'
      : 'มีผลบังคับใช้ (Active)';

    const serviceUsageStatus: 'active' | 'cancelled' =
      h.serviceUsageStatus ||
      (contractStatus === 'ยกเลิกบริการ' || contractStatus === 'สิ้นสุดสัญญา'
        ? 'cancelled'
        : 'active');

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
  }

  const isFlagshipSeed = !h.id.startsWith('hosp-gen-');
  const numericSeed =
    parseInt(h.hcode.replace(/\D/g, ''), 10) || index + 1;

  const fiscalYear: '2570' = '2570';
  const contractStartDate = h.contractStartDate;
  const contractExpiryDate = h.contractExpiryDate;

  // Service Usage Status: Active vs Cancelled (~5.5% cancelled across generated hospitals)
  let contractStatus = h.contractStatus;
  let serviceUsageStatus: 'active' | 'cancelled' =
    h.serviceUsageStatus ||
    (contractStatus === 'ยกเลิกบริการ' || contractStatus === 'สิ้นสุดสัญญา'
      ? 'cancelled'
      : 'active');

  let cancelledDate = h.cancelledDate;
  let cancelledReason = h.cancelledReason;

  if (!isFlagshipSeed && !h.serviceUsageStatus && numericSeed % 18 === 0) {
    serviceUsageStatus = 'cancelled';
    contractStatus = 'ยกเลิกบริการ';
  }

  if (serviceUsageStatus === 'cancelled') {
    if (!cancelledDate) {
      const d = String(((numericSeed * 2) % 27) + 1).padStart(2, '0');
      cancelledDate = `2026-11-${d}`;
    }
    if (!cancelledReason) {
      cancelledReason = CANCELLATION_REASONS[numericSeed % CANCELLATION_REASONS.length];
    }
  }

  // Procurement document classification: Contract vs PO vs Memo
  let procurementDocKind: 'contract' | 'po' | 'memo' =
    h.procurementDocKind ||
    (numericSeed % 6 === 0
      ? 'memo'
      : numericSeed % 3 === 1
      ? 'po'
      : 'contract');

  if (isFlagshipSeed && !h.procurementDocKind) {
    procurementDocKind = index === 1 || index === 4 ? 'po' : index === 6 ? 'memo' : 'contract';
  }

  // Ensure PO status has realistic variety for Dashboard 2
  const poStatus: DocumentPO['status'] =
    h.documents?.po?.status && h.documents.po.status !== 'ออกใบสั่งซื้อแล้ว'
      ? h.documents.po.status
      : isFlagshipSeed
      ? h.documents.po.status
      : PO_STATUSES[numericSeed % PO_STATUSES.length];

  // Ensure Memo doc exists for memo-tracked contracts & approval memos (~45% of hospitals have an official memo)
  const shouldHaveMemo =
    Boolean(h.documents?.memo) ||
    procurementDocKind === 'memo' ||
    numericSeed % 3 === 0 ||
    isFlagshipSeed;

  const memoAmount =
    h.totalBudget > 0
      ? procurementDocKind === 'memo'
        ? h.totalBudget
        : Math.round(h.totalBudget * 0.25)
      : Math.max(120000, (h.monthlyTransactions || 400) * 50 * 3);

  const memoDoc: DocumentMemo | undefined = shouldHaveMemo
    ? h.documents?.memo || {
        docNumber: `บค.${fiscalYear.slice(-2)}/${String(100 + (numericSeed % 899)).padStart(3, '0')}-${h.hcode.slice(-3)}`,
        date: '2026-10-08',
        subject:
          procurementDocKind === 'memo'
            ? `บันทึกข้อความขออนุมัติจ้างบริการจัดส่งยาถึงบ้าน ปีงบประมาณ ${fiscalYear}`
            : h.spentPercent >= 85
            ? `บันทึกข้อความขออนุมัติขยายกรอบวงเงินและต่อสัญญา ปีงบประมาณ ${fiscalYear}`
            : `บันทึกข้อความขออนุมัติหลักการจัดบริการส่งยาเครือข่าย รพ. ปีงบ ${fiscalYear}`,
        department: `กลุ่มงานเภสัชกรรม / งานพัสดุ ${h.name}`,
        amount: memoAmount,
        status: MEMO_STATUSES[numericSeed % MEMO_STATUSES.length],
        approvedBy: h.hospitalDirector,
      }
    : undefined;

  let monthlyBillings = h.monthlyBillings && h.monthlyBillings.length > 0 ? h.monthlyBillings : undefined;
  if (!monthlyBillings) {
    const baseAmt =
      h.spentBudget > 0
        ? h.spentBudget
        : h.contractBillingType === 'monthly_billing'
        ? (h.monthlyTransactions || 500) * 50 * 2
        : 240000;
    const part1 = Math.round(baseAmt * 0.48);
    const part2 = Math.max(0, baseAmt - part1);
    monthlyBillings = [
      {
        id: `bill-fy70-1-${h.id}`,
        month: 'ตุลาคม 2569',
        invoiceNumber: `INV-7010-${h.hcode}`,
        billingDate: '2026-10-31',
        amount: part1,
        tripsCount: Math.max(1, Math.round(part1 / 50)),
        status: 'หักจากวงเงินแล้ว',
        source: 'google_sheet',
        deductedAt: '2026-11-04 10:15',
        deductedBy: 'Admin ส่วนกลาง (Google Sheet Sync)',
      },
      {
        id: `bill-fy70-2-${h.id}`,
        month: 'พฤศจิกายน 2569',
        invoiceNumber: `INV-7011-${h.hcode}`,
        billingDate: '2026-11-22',
        amount: part2,
        tripsCount: Math.max(1, Math.round(part2 / 50)),
        status: 'หักจากวงเงินแล้ว',
        source: numericSeed % 4 === 0 ? 'manual' : 'google_sheet',
        deductedAt: '2026-11-23 14:20',
        deductedBy: numericSeed % 4 === 0 ? h.amName : 'Admin ส่วนกลาง (Google Sheet Sync)',
      },
    ];
  }

  return {
    ...h,
    fiscalYear,
    procurementDocKind,
    contractStartDate,
    contractExpiryDate,
    contractStatus,
    serviceUsageStatus,
    cancelledDate,
    cancelledReason,
    monthlyBillings,
    documents: {
      ...h.documents,
      po: {
        ...h.documents.po,
        status: poStatus,
      },
      memo: memoDoc,
    },
  };
};


