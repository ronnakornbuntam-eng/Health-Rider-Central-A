import { PDFDocument, PDFFont, PageSizes, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const TEMPLATE_PDF_URL =
  './assets/aistudio/___________HealthRider________________QT69-1180_7d1eb5ca.pdf';
// Sarabun includes complete Thai + Latin + Digits + punctuation glyphs (unlike Thai-only subsets)
const REGULAR_FONT_URL = './fonts/Sarabun-Regular.ttf';
const BOLD_FONT_URL = './fonts/Sarabun-Bold.ttf';

export const A4_PAGE_SIZE = {
  width: PageSizes.A4[0], // 595.28 pt (210 mm)
  height: PageSizes.A4[1], // 841.89 pt (297 mm)
  widthMm: 210,
  heightMm: 297,
} as const;

export const PT_TO_MM = 25.4 / 72;

export const DEFAULT_TEMPLATE_SIZE = {
  width: 1525.54,
  height: 2159.08,
} as const;

export type VatConditionMode = 'exempt' | 'vat7' | 'custom';

export interface QuotationFormData {
  // Hospital Info
  hospitalName: string;
  hospitalAddress: string;
  hospitalTaxId: string;

  // Document Info
  quotationNumber: string;
  issueDate: string;
  agencyName: string;
  serviceName: string;
  unitName: string;

  // Service Detail Lines (preserving template structure, optional editing)
  serviceVolumeText: string;
  servicePeriodText: string;
  deliveryMethodText: string;
  contractTypeText: string;

  // Pricing & Budget Info
  quantity: string;
  unitPrice: string;
  manualSubtotalEnabled: boolean;
  manualSubtotal: string;
  budgetLimit: string;
  vatMode: VatConditionMode;
  customVatAmount: string;

  // Account Manager Info
  amName: string;
  amPhone: string;
  amEmail: string;
}

export const DEFAULT_CENTRAL_PREPARER = 'ชัยวัฒน์ โฉมศรี';
export const DEFAULT_CENTRAL_APPROVER = 'คุณภาณุพล นฤสิงห์สำราญ';
export const LOCKED_CONTRACT_TYPE_TEXT = 'ราคาไม่จำกัดปริมาณ';

// ============================================================================
// DECLARATIVE PDF OVERLAY FIELD COORDINATE MAP (in Template Units)
// All coordinates are automatically projected onto exact A4 (595.28 x 841.89 pt)
// without modifying the original PDF background structure.
// ============================================================================

export type OverlayFieldKey =
  | 'agencyName'
  | 'hospitalName'
  | 'hospitalAddress'
  | 'quotationNumber'
  | 'issueDate'
  | 'amName'
  | 'amPhone'
  | 'amEmail'
  | 'unitName'
  | 'serviceName'
  | 'serviceVolumeText'
  | 'servicePeriodText'
  | 'deliveryMethodText'
  | 'contractTypeText'
  | 'quantity'
  | 'unitPrice'
  | 'lineTotal'
  | 'thaiBahtText'
  | 'subtotal'
  | 'grandTotal'
  | 'centralPreparerName'
  | 'centralApproverName';

export interface OverlayMaskRect {
  x: number;
  y: number;
  width: number;
  height: number;
  fill: 'white' | 'shade';
}

export interface OverlayFieldConfig {
  key: OverlayFieldKey;
  label: string;
  group: 'header_left' | 'header_right' | 'table' | 'summary' | 'signatory';
  /** Anchor X in template coordinate space (left edge, center X, or right edge per `align`) */
  x: number;
  /** Text baseline Y in template coordinate space (origin bottom-left) */
  y: number;
  maxWidth: number;
  fontSize: number;
  minFontSize: number;
  align: 'left' | 'center' | 'right';
  weight: 'regular' | 'bold';
  maskRect?: OverlayMaskRect;
}

export type OverlayFieldOffsets = Partial<Record<OverlayFieldKey, { dx: number; dy: number }>>;

export const QUOTATION_OVERLAY_FIELDS: Record<OverlayFieldKey, OverlayFieldConfig> = {
  // --- Top Details Box (Left: Recipient / Hospital / Address) ---
  agencyName: {
    key: 'agencyName',
    label: 'เรียน (หน่วยงาน)',
    group: 'header_left',
    x: 267.76,
    y: 1692.24,
    maxWidth: 795,
    fontSize: 18.15,
    minFontSize: 12.5,
    align: 'left',
    weight: 'bold',
    maskRect: { x: 265, y: 1685.5, width: 806, height: 26.5, fill: 'white' },
  },
  hospitalName: {
    key: 'hospitalName',
    label: 'ถึง (โรงพยาบาล)',
    group: 'header_left',
    x: 267.76,
    y: 1663.31,
    maxWidth: 795,
    fontSize: 18.15,
    minFontSize: 12.5,
    align: 'left',
    weight: 'bold',
    maskRect: { x: 265, y: 1656.5, width: 806, height: 26.5, fill: 'white' },
  },
  hospitalAddress: {
    key: 'hospitalAddress',
    label: 'ที่อยู่โรงพยาบาล',
    group: 'header_left',
    x: 267.76,
    y: 1637.5,
    maxWidth: 795,
    fontSize: 17.5,
    minFontSize: 11.5,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 265.2, y: 1625.2, width: 806, height: 29.2, fill: 'white' },
  },

  // --- Top Details Box (Right: Document No / Date / Account Manager) ---
  quotationNumber: {
    key: 'quotationNumber',
    label: 'เลขที่ใบเสนอราคา',
    group: 'header_right',
    x: 1173.78,
    y: 1692.85,
    maxWidth: 234,
    fontSize: 18.15,
    minFontSize: 12,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 1171.2, y: 1685.5, width: 243, height: 26.5, fill: 'white' },
  },
  issueDate: {
    key: 'issueDate',
    label: 'วันที่ออกเอกสาร',
    group: 'header_right',
    x: 1173.78,
    y: 1663.31,
    maxWidth: 234,
    fontSize: 17.5,
    minFontSize: 11.5,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 1171.2, y: 1656.5, width: 243, height: 26.5, fill: 'white' },
  },
  amName: {
    key: 'amName',
    label: 'ผู้แทนขาย (AM)',
    group: 'header_right',
    x: 1173.78,
    y: 1634.98,
    maxWidth: 234,
    fontSize: 18.15,
    minFontSize: 11.5,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 1171.2, y: 1627.5, width: 243, height: 26.5, fill: 'white' },
  },
  amPhone: {
    key: 'amPhone',
    label: 'เบอร์โทร (AM)',
    group: 'header_right',
    x: 1173.78,
    y: 1603.91,
    maxWidth: 234,
    fontSize: 18.15,
    minFontSize: 12,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 1171.2, y: 1596.5, width: 243, height: 26.5, fill: 'white' },
  },
  amEmail: {
    key: 'amEmail',
    label: 'อีเมล (AM)',
    group: 'header_right',
    x: 1173.78,
    y: 1574.98,
    maxWidth: 234,
    fontSize: 18.15,
    minFontSize: 11,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 1171.2, y: 1568, width: 243, height: 26, fill: 'white' },
  },

  // --- Line Items Table ---
  unitName: {
    key: 'unitName',
    label: 'หน่วยนับ (หัวตาราง)',
    group: 'table',
    x: 1074.21 + 96.03 / 2,
    y: 1503.5,
    maxWidth: 86,
    fontSize: 17.5,
    minFontSize: 11,
    align: 'center',
    weight: 'bold',
    maskRect: { x: 1076, y: 1500, width: 92, height: 23, fill: 'shade' },
  },
  serviceName: {
    key: 'serviceName',
    label: 'ชื่อรายการบริการ',
    group: 'table',
    x: 267.76,
    y: 1478.98,
    maxWidth: 795,
    fontSize: 18.15,
    minFontSize: 12.5,
    align: 'left',
    weight: 'bold',
    maskRect: { x: 266, y: 1472, width: 805, height: 24, fill: 'white' },
  },
  serviceVolumeText: {
    key: 'serviceVolumeText',
    label: 'ปริมาณการให้บริการ',
    group: 'table',
    x: 712.14,
    y: 1455.27,
    maxWidth: 355,
    fontSize: 18.15,
    minFontSize: 11.5,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 708, y: 1448, width: 363, height: 23, fill: 'white' },
  },
  servicePeriodText: {
    key: 'servicePeriodText',
    label: 'ระยะเวลาให้บริการ',
    group: 'table',
    x: 712.14,
    y: 1432.5,
    maxWidth: 355,
    fontSize: 18.15,
    minFontSize: 11.5,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 708, y: 1425, width: 363, height: 23, fill: 'white' },
  },
  deliveryMethodText: {
    key: 'deliveryMethodText',
    label: 'รูปแบบการจัดส่ง',
    group: 'table',
    x: 712.14,
    y: 1409.73,
    maxWidth: 355,
    fontSize: 18.15,
    minFontSize: 11.5,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 708, y: 1402, width: 363, height: 23, fill: 'white' },
  },
  contractTypeText: {
    key: 'contractTypeText',
    label: 'รูปแบบใบสั่งจ้าง/สัญญา',
    group: 'table',
    x: 712.14,
    y: 1386.96,
    maxWidth: 355,
    fontSize: 18.15,
    minFontSize: 11.5,
    align: 'left',
    weight: 'regular',
    maskRect: { x: 708, y: 1380, width: 363, height: 22, fill: 'white' },
  },
  quantity: {
    key: 'quantity',
    label: 'จำนวน',
    group: 'table',
    x: 1170.24 - 9.14,
    y: 1478.98,
    maxWidth: 84,
    fontSize: 18.15,
    minFontSize: 11.5,
    align: 'right',
    weight: 'regular',
    maskRect: { x: 1076, y: 1470, width: 92, height: 26, fill: 'white' },
  },
  unitPrice: {
    key: 'unitPrice',
    label: 'ราคาต่อหน่วย',
    group: 'table',
    x: 1277.34 - 9.24,
    y: 1478.98,
    maxWidth: 94,
    fontSize: 18.15,
    minFontSize: 11.5,
    align: 'right',
    weight: 'regular',
    maskRect: { x: 1172, y: 1470, width: 103, height: 26, fill: 'white' },
  },
  lineTotal: {
    key: 'lineTotal',
    label: 'จำนวนเงิน (แถวรายการ)',
    group: 'table',
    x: 1416.44 - 9.24,
    y: 1478.98,
    maxWidth: 124,
    fontSize: 18.15,
    minFontSize: 11.5,
    align: 'right',
    weight: 'regular',
    maskRect: { x: 1279, y: 1470, width: 135, height: 26, fill: 'white' },
  },

  // --- Summary & Totals Section ---
  thaiBahtText: {
    key: 'thaiBahtText',
    label: 'จำนวนเงิน (ตัวอักษรไทย)',
    group: 'summary',
    x: 264.22 + 809.99 / 2,
    y: 1051.53,
    maxWidth: 780,
    fontSize: 20.5,
    minFontSize: 12.5,
    align: 'center',
    weight: 'bold',
    maskRect: { x: 267, y: 1007, width: 804, height: 104, fill: 'shade' },
  },
  subtotal: {
    key: 'subtotal',
    label: 'รวมเงิน',
    group: 'summary',
    x: 1416.44 - 9.24,
    y: 1088.45,
    maxWidth: 124,
    fontSize: 18.15,
    minFontSize: 11.5,
    align: 'right',
    weight: 'regular',
    maskRect: { x: 1279, y: 1079, width: 135, height: 32, fill: 'white' },
  },
  grandTotal: {
    key: 'grandTotal',
    label: 'จำนวนเงินทั้งสิ้น',
    group: 'summary',
    x: 1416.44 - 9.24,
    y: 1014.6,
    maxWidth: 124,
    fontSize: 20,
    minFontSize: 12,
    align: 'right',
    weight: 'bold',
    maskRect: { x: 1279, y: 1005.5, width: 135, height: 32, fill: 'shade' },
  },

  // --- Central Signatories ---
  centralPreparerName: {
    key: 'centralPreparerName',
    label: 'ผู้จัดทำ (ส่วนกลาง)',
    group: 'signatory',
    x: 708.6 + 365.61 / 2,
    y: 370.2,
    maxWidth: 340,
    fontSize: 18.15,
    minFontSize: 12,
    align: 'center',
    weight: 'regular',
    maskRect: { x: 711, y: 364, width: 361, height: 24, fill: 'white' },
  },
  centralApproverName: {
    key: 'centralApproverName',
    label: 'ผู้อนุมัติ (ส่วนกลาง)',
    group: 'signatory',
    x: 1074.21 + 342.23 / 2,
    y: 370.2,
    maxWidth: 320,
    fontSize: 18.15,
    minFontSize: 12,
    align: 'center',
    weight: 'regular',
    maskRect: { x: 1077, y: 364, width: 337, height: 24, fill: 'white' },
  },
};

export const QUOTATION_OVERLAY_FIELD_LIST: OverlayFieldConfig[] = Object.values(
  QUOTATION_OVERLAY_FIELDS
);

export function computeA4FitTransform(srcWidth: number, srcHeight: number) {
  const scale = Math.min(A4_PAGE_SIZE.width / srcWidth, A4_PAGE_SIZE.height / srcHeight);
  const drawWidth = srcWidth * scale;
  const drawHeight = srcHeight * scale;
  const offsetX = (A4_PAGE_SIZE.width - drawWidth) / 2;
  const offsetY = (A4_PAGE_SIZE.height - drawHeight) / 2;
  return { scale, drawWidth, drawHeight, offsetX, offsetY };
}

export function getOverlayFieldA4Position(
  fieldKey: OverlayFieldKey,
  offsets?: OverlayFieldOffsets,
  srcSize: { width: number; height: number } = DEFAULT_TEMPLATE_SIZE
) {
  const cfg = QUOTATION_OVERLAY_FIELDS[fieldKey];
  const { scale, offsetX, offsetY } = computeA4FitTransform(srcSize.width, srcSize.height);
  const extra = offsets?.[fieldKey];
  const xPt = offsetX + cfg.x * scale + (extra?.dx || 0);
  const yPt = offsetY + cfg.y * scale + (extra?.dy || 0);
  return {
    xPt: Math.round(xPt * 10) / 10,
    yPt: Math.round(yPt * 10) / 10,
    xMm: Math.round(xPt * PT_TO_MM * 10) / 10,
    yMm: Math.round(yPt * PT_TO_MM * 10) / 10,
    fontSizePt: Math.round(cfg.fontSize * scale * 10) / 10,
    align: cfg.align,
    weight: cfg.weight,
    label: cfg.label,
  };
}

export const QUOTATION_BASELINE_SEQUENCE = 1180;
export const QUOTATION_DOC_PREFIX = 'QT69';

export function formatQuotationNumber(sequenceNumber: number, prefix = QUOTATION_DOC_PREFIX): string {
  const safeSeq = Number.isFinite(sequenceNumber) ? Math.max(1, Math.floor(sequenceNumber)) : QUOTATION_BASELINE_SEQUENCE + 1;
  return `${prefix}/${String(safeSeq).padStart(4, '0')}`;
}

export function getNextQuotationSequence(
  existingSequences: number[],
  globalLastSequence?: number | null
): {
  sequenceNumber: number;
  quotationNumber: string;
} {
  const baseWithGlobal =
    typeof globalLastSequence === 'number' && Number.isFinite(globalLastSequence) && globalLastSequence > QUOTATION_BASELINE_SEQUENCE
      ? Math.floor(globalLastSequence)
      : QUOTATION_BASELINE_SEQUENCE;
  const maxSeq = existingSequences.reduce(
    (max, n) => (Number.isFinite(n) && n > max ? Math.floor(n) : max),
    baseWithGlobal
  );
  const nextSeq = maxSeq + 1;
  return {
    sequenceNumber: nextSeq,
    quotationNumber: formatQuotationNumber(nextSeq),
  };
}

export function getTodayThaiFormattedDate(): string {
  const thaiMonths = [
    'มกราคม',
    'กุมภาพันธ์',
    'มีนาคม',
    'เมษายน',
    'พฤษภาคม',
    'มิถุนายน',
    'กรกฎาคม',
    'สิงหาคม',
    'กันยายน',
    'ตุลาคม',
    'พฤศจิกายน',
    'ธันวาคม',
  ];
  const now = new Date();
  return `${now.getDate()} ${thaiMonths[now.getMonth()]} ${now.getFullYear() + 543}`;
}

export const DEFAULT_QUOTATION_DATA: QuotationFormData = {
  hospitalName: 'โรงพยาบาลเขาวง',
  hospitalAddress: 'เลขที่ 249 หมู่ที่ 16 ตำบลคุ้มเก่า อำเภอเขาวง จังหวัดกาฬสินธุ์ 46160',
  hospitalTaxId: '',
  quotationNumber: 'QT69/1180',
  issueDate: getTodayThaiFormattedDate(),
  agencyName: 'ผู้อำนวยการ โรงพยาบาลเขาวง',
  serviceName: 'ค่าขนส่งจัดส่งยาและเวชภัณฑ์ (Health Rider)',
  unitName: 'ธุรกรรม',
  serviceVolumeText: 'ตามการใช้งานจริงในแต่ละเดือน',
  servicePeriodText: '1 ธันวาคม 2569 - 30 กันยายน 2570',
  deliveryMethodText: 'จัดส่งผ่านระบบพัสดุหรือไรเดอร์',
  contractTypeText: 'ราคาคงที่ไม่จำกัดปริมาณ',
  quantity: '1',
  unitPrice: '40.00',
  manualSubtotalEnabled: false,
  manualSubtotal: '40.00',
  budgetLimit: '',
  vatMode: 'exempt',
  customVatAmount: '0.00',
  amName: 'เจนจิรา ยอจำปา',
  amPhone: '090-4500241',
  amEmail: 'Janjira.yo@inet.co.th',
};

export const EMPTY_QUOTATION_DATA: QuotationFormData = {
  hospitalName: '',
  hospitalAddress: '',
  hospitalTaxId: '',
  quotationNumber: '',
  issueDate: '',
  agencyName: '',
  serviceName: 'ค่าขนส่งจัดส่งยาและเวชภัณฑ์ (Health Rider)',
  unitName: 'ธุรกรรม',
  serviceVolumeText: 'ตามการใช้งานจริงในแต่ละเดือน',
  servicePeriodText: '',
  deliveryMethodText: 'จัดส่งผ่านระบบพัสดุหรือไรเดอร์',
  contractTypeText: LOCKED_CONTRACT_TYPE_TEXT,
  quantity: '1',
  unitPrice: '',
  manualSubtotalEnabled: false,
  manualSubtotal: '',
  budgetLimit: '',
  vatMode: 'exempt',
  customVatAmount: '0.00',
  amName: '',
  amPhone: '',
  amEmail: '',
};

export interface ComputedQuotationPricing {
  qtyNum: number;
  unitPriceNum: number;
  subtotalNum: number;
  vatNum: number;
  grandTotalNum: number;
  budgetLimitNum: number | null;
  thaiBahtText: string;
}

function parseSafeNumber(val: string): number {
  const cleaned = String(val || '').replace(/,/g, '').trim();
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

export function computeQuotationPricing(
  data: QuotationFormData
): ComputedQuotationPricing {
  const qtyRaw = parseSafeNumber(data.quantity);
  const priceRaw = parseSafeNumber(data.unitPrice);
  const qtyNum = Number.isFinite(qtyRaw) && qtyRaw >= 0 ? qtyRaw : 0;
  const unitPriceNum = Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : 0;

  let subtotalNum = Math.round(qtyNum * unitPriceNum * 100) / 100;
  if (data.manualSubtotalEnabled) {
    const manualRaw = parseSafeNumber(data.manualSubtotal);
    subtotalNum =
      Number.isFinite(manualRaw) && manualRaw >= 0
        ? Math.round(manualRaw * 100) / 100
        : 0;
  }

  const vatNum = 0;
  const grandTotalNum = subtotalNum;

  return {
    qtyNum,
    unitPriceNum,
    subtotalNum,
    vatNum,
    grandTotalNum,
    budgetLimitNum: null,
    thaiBahtText: numberToThaiBahtText(grandTotalNum),
  };
}

export function formatThaiCurrency(num: number): string {
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatQuantityDisplay(num: number): string {
  if (Number.isInteger(num)) {
    return num.toLocaleString('en-US');
  }
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function numberToThaiBahtText(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return 'ศูนย์บาทถ้วน';
  const rounded = Math.round(amount * 100) / 100;
  const fixedStr = rounded.toFixed(2);
  const [intPartStr, decPartStr] = fixedStr.split('.');

  const thaiDigits = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const thaiPositions = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];

  const readGroup = (digitsStr: string): string => {
    let out = '';
    const len = digitsStr.length;
    for (let i = 0; i < len; i++) {
      const digit = Number(digitsStr[i]);
      const pos = len - i - 1;
      if (digit === 0) continue;
      if (pos === 0 && digit === 1 && len > 1) {
        out += 'เอ็ด';
      } else if (pos === 1 && digit === 2) {
        out += 'ยี่';
      } else if (pos === 1 && digit === 1) {
        out += '';
      } else {
        out += thaiDigits[digit];
      }
      out += thaiPositions[pos];
    }
    return out;
  };

  const readInteger = (numStr: string): string => {
    const clean = numStr.replace(/^0+/, '') || '0';
    if (clean === '0') return 'ศูนย์';
    const chunks: string[] = [];
    let idx = clean.length;
    while (idx > 0) {
      const start = Math.max(0, idx - 6);
      chunks.unshift(clean.slice(start, idx));
      idx = start;
    }
    let result = '';
    for (let c = 0; c < chunks.length; c++) {
      const partText = readGroup(chunks[c]);
      if (partText) {
        result += partText;
        if (c < chunks.length - 1) result += 'ล้าน';
      } else if (c < chunks.length - 1 && result) {
        result += 'ล้าน';
      }
    }
    return result;
  };

  const intVal = Number(intPartStr);
  const decVal = Number(decPartStr);

  if (intVal === 0 && decVal === 0) return 'ศูนย์บาทถ้วน';

  let text = '';
  if (intVal > 0) {
    text += `${readInteger(intPartStr)}บาท`;
  }
  if (decVal === 0) {
    text += 'ถ้วน';
  } else {
    text += `${readGroup(decPartStr)}สตางค์`;
  }
  return text;
}

export type QuotationValidationErrors = Partial<Record<keyof QuotationFormData, string>>;

export function validateQuotationData(data: QuotationFormData): {
  isValid: boolean;
  errors: QuotationValidationErrors;
} {
  const errors: QuotationValidationErrors = {};

  if (!data.hospitalName.trim()) {
    errors.hospitalName = 'กรุณากรอกชื่อโรงพยาบาล';
  } else if (data.hospitalName.trim().length > 120) {
    errors.hospitalName = 'ชื่อโรงพยาบาลยาวเกิน 120 ตัวอักษร อาจล้นช่องเอกสาร';
  }

  if (!data.hospitalAddress.trim()) {
    errors.hospitalAddress = 'กรุณากรอกที่อยู่โรงพยาบาล';
  } else if (data.hospitalAddress.trim().length > 220) {
    errors.hospitalAddress = 'ที่อยู่โรงพยาบาลยาวเกิน 220 ตัวอักษร อาจล้นช่องตาราง';
  }

  if (data.hospitalTaxId.trim()) {
    const taxDigits = data.hospitalTaxId.replace(/[\s-]/g, '');
    if (!/^\d{13}$/.test(taxDigits)) {
      errors.hospitalTaxId = 'เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก';
    }
  }

  if (!data.quotationNumber.trim()) {
    errors.quotationNumber = 'กรุณากรอกเลขที่เอกสาร (Quotation Number)';
  } else if (data.quotationNumber.trim().length > 30) {
    errors.quotationNumber = 'เลขที่เอกสารยาวเกิน 30 ตัวอักษร';
  }

  if (data.issueDate.trim().length > 40) {
    errors.issueDate = 'วันที่ออกเอกสารยาวเกิน 40 ตัวอักษร';
  }

  if (!data.agencyName.trim()) {
    errors.agencyName = 'กรุณากรอกชื่อหน่วยงาน / ผู้รับเอกสาร';
  } else if (data.agencyName.trim().length > 120) {
    errors.agencyName = 'ชื่อหน่วยงานยาวเกิน 120 ตัวอักษร';
  }

  if (!data.serviceName.trim()) {
    errors.serviceName = 'กรุณากรอกชื่อบริการ';
  } else if (data.serviceName.trim().length > 110) {
    errors.serviceName = 'ชื่อบริการยาวเกิน 110 ตัวอักษร อาจล้นตาราง';
  }

  if (!data.unitName.trim()) {
    errors.unitName = 'กรุณากรอกหน่วยนับ เช่น ธุรกรรม / ครั้ง / เดือน';
  } else if (data.unitName.trim().length > 16) {
    errors.unitName = 'หน่วยนับยาวเกิน 16 ตัวอักษร อาจล้นหัวตาราง';
  }

  const qty = parseSafeNumber(data.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    errors.quantity = 'จำนวนต้องเป็นตัวเลขมากกว่า 0';
  }

  const price = parseSafeNumber(data.unitPrice);
  if (!Number.isFinite(price) || price < 0) {
    errors.unitPrice = 'ราคาต่อหน่วยต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป';
  }

  if (data.manualSubtotalEnabled) {
    const manualSub = parseSafeNumber(data.manualSubtotal);
    if (!Number.isFinite(manualSub) || manualSub < 0) {
      errors.manualSubtotal = 'ราคารวมต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป';
    }
  }

  if (!data.amName.trim()) {
    errors.amName = 'กรุณากรอกชื่อผู้รับผิดชอบ (Account Manager)';
  } else if (data.amName.trim().length > 45) {
    errors.amName = 'ชื่อผู้รับผิดชอบยาวเกิน 45 ตัวอักษร';
  }

  if (!data.amPhone.trim()) {
    errors.amPhone = 'กรุณากรอกเบอร์โทรศัพท์';
  } else {
    const phoneDigits = data.amPhone.replace(/[\s\-()+]/g, '');
    if (!/^0\d{8,9}$/.test(phoneDigits)) {
      errors.amPhone = 'รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง (เช่น 090-4500241 หรือ 02-257-7000)';
    }
  }

  if (!data.amEmail.trim()) {
    errors.amEmail = 'กรุณากรอกอีเมล';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.amEmail.trim())) {
    errors.amEmail = 'รูปแบบอีเมลไม่ถูกต้อง (เช่น name@company.com)';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Normalize Thai text for consistent glyph shaping & PDF ToUnicode extraction:
 * - NFC canonical composition
 * - Decompose sara-am (U+0E33) -> nikhahit (U+0E4D) + sara-aa (U+0E32) so OpenType GSUB
 *   stacks tone marks cleanly above nikhahit (e.g. น้ำ, อำ, จำ, ทำ) with zero floating glyphs.
 */
export function normalizeThaiForPdf(text: string): string {
  return String(text || '')
    .normalize('NFC')
    .replace(/\u0E33/g, '\u0E4D\u0E32');
}

// Cache template PDF & fonts in memory for ultra-fast real-time preview generation
let cachedAssetsPromise: Promise<{
  templateBytes: ArrayBuffer;
  regularFontBytes: ArrayBuffer;
  boldFontBytes: ArrayBuffer;
}> | null = null;

async function loadTemplateAssets() {
  if (!cachedAssetsPromise) {
    cachedAssetsPromise = Promise.all([
      fetch(TEMPLATE_PDF_URL).then((res) => {
        if (!res.ok) throw new Error('ไม่สามารถโหลดไฟล์ PDF ต้นฉบับได้');
        return res.arrayBuffer();
      }),
      fetch(REGULAR_FONT_URL).then((res) => {
        if (!res.ok) throw new Error('ไม่สามารถโหลดฟอนต์ภาษาไทย (Sarabun Regular) ได้');
        return res.arrayBuffer();
      }),
      fetch(BOLD_FONT_URL).then((res) => {
        if (!res.ok) throw new Error('ไม่สามารถโหลดฟอนต์ภาษาไทย (Sarabun Bold) ได้');
        return res.arrayBuffer();
      }),
    ]).then(([templateBytes, regularFontBytes, boldFontBytes]) => ({
      templateBytes,
      regularFontBytes,
      boldFontBytes,
    }));
  }
  return cachedAssetsPromise;
}

function fitTextFontSize(
  text: string,
  font: PDFFont,
  maxWidth: number,
  preferredSize: number,
  minSize: number = 4
): number {
  const clean = normalizeThaiForPdf(text);
  if (!clean) return preferredSize;
  let size = preferredSize;
  while (size > minSize && font.widthOfTextAtSize(clean, size) > maxWidth) {
    size -= 0.25;
  }
  return size;
}

function wrapThaiText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  maxLines: number = 2
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (font.widthOfTextAtSize(normalizeThaiForPdf(normalized), fontSize) <= maxWidth) {
    return [normalized];
  }

  let tokens: string[] = [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const SegmenterClass = (
      Intl as unknown as {
        Segmenter: new (
          locale: string,
          opts: { granularity: string }
        ) => { segment: (s: string) => Iterable<{ segment: string }> };
      }
    ).Segmenter;
    const segmenter = new SegmenterClass('th', { granularity: 'word' });
    for (const part of segmenter.segment(normalized)) {
      tokens.push(part.segment);
    }
  } else {
    tokens = normalized.split(/(\s+)/);
  }

  const lines: string[] = [];
  let current = '';

  for (const token of tokens) {
    const candidate = current + token;
    if (font.widthOfTextAtSize(normalizeThaiForPdf(candidate.trimEnd()), fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current.trim()) {
        lines.push(current.trim());
        current = token.trimStart();
      } else {
        let slice = '';
        for (const ch of token) {
          if (font.widthOfTextAtSize(normalizeThaiForPdf(slice + ch), fontSize) <= maxWidth) {
            slice += ch;
          } else {
            if (slice) lines.push(slice);
            slice = ch;
          }
        }
        current = slice;
      }

      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  const usedCount = lines.join('').length;
  const remaining = normalized.slice(usedCount).trim();
  if (lines.length < maxLines && (current.trim() || remaining)) {
    const lastLine = remaining.length > current.trim().length ? remaining : current.trim();
    if (lastLine) lines.push(lastLine);
  }

  return lines.slice(0, maxLines);
}

export interface QuotationPdfRenderOptions {
  isApproved?: boolean;
  centralPreparerName?: string;
  centralApproverName?: string;
  /** Optional custom original PDF background uploaded by user (keeps structure untouched) */
  customTemplateBytes?: ArrayBuffer | Uint8Array | null;
  /** Mask sample text baked into the built-in template PDF (disable for blank templates) */
  maskTemplateSampleText?: boolean;
  /** Optional fine X/Y calibration offsets per field (in A4 pt) */
  fieldOffsets?: OverlayFieldOffsets;
  /** Preview-only visual coordinate boxes (NEVER enable when downloading final PDF) */
  showFieldGuides?: boolean;
}

/**
 * Generates an exact **A4 (595.28 × 841.89 pt)** Quotation PDF using **PDF Overlay**:
 * 1. Creates a fresh A4 PDF document.
 * 2. Embeds page 1 of the original PDF template as an immutable vector background (`embedPdf`).
 * 3. Embeds full Thai + Latin + Digit fonts (`Sarabun-Regular` & `Sarabun-Bold`, subsetted).
 * 4. Projects every field from `QUOTATION_OVERLAY_FIELDS` to exact X/Y coordinates on A4.
 */
export async function generateQuotationPdfBytes(
  data: QuotationFormData,
  options: QuotationPdfRenderOptions = {}
): Promise<Uint8Array> {
  const { templateBytes, regularFontBytes, boldFontBytes } = await loadTemplateAssets();
  const bgSourceBytes = options.customTemplateBytes ?? templateBytes;
  const maskEnabled = options.maskTemplateSampleText ?? true;

  // Create fresh A4 PDF without mutating the original template structure
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  pdfDoc.setTitle(`ใบเสนอราคา ${data.quotationNumber.trim() || 'Quotation'}`);
  pdfDoc.setSubject('Health Rider Quotation (A4 PDF Overlay)');
  pdfDoc.setCreator('Health Rider Contract Center');
  pdfDoc.setProducer('pdf-lib + @pdf-lib/fontkit (Sarabun Embedded Thai)');

  // Embed original template page 1 untouched as a vector XObject background
  const [backgroundPage] = await pdfDoc.embedPdf(bgSourceBytes, [0]);

  // Always preserve standard A4 paper size (595.28 x 841.89 pt / 210 x 297 mm)
  const page = pdfDoc.addPage([A4_PAGE_SIZE.width, A4_PAGE_SIZE.height]);
  const { scale, drawWidth, drawHeight, offsetX, offsetY } = computeA4FitTransform(
    backgroundPage.width,
    backgroundPage.height
  );

  // Place untouched original PDF background scaled proportionally to fit A4
  page.drawPage(backgroundPage, {
    x: offsetX,
    y: offsetY,
    width: drawWidth,
    height: drawHeight,
  });

  // Coordinate projection helpers (if user uploads a template with different dimensions,
  // map relative to our canonical template box dimensions so overlay stays aligned!)
  const coordScaleX = backgroundPage.width / DEFAULT_TEMPLATE_SIZE.width;
  const coordScaleY = backgroundPage.height / DEFAULT_TEMPLATE_SIZE.height;
  const toA4X = (tx: number) => offsetX + tx * coordScaleX * scale;
  const toA4Y = (ty: number) => offsetY + ty * coordScaleY * scale;
  const toA4W = (tw: number) => tw * coordScaleX * scale;
  const toA4H = (th: number) => th * coordScaleY * scale;
  const toA4Size = (ts: number) => ts * ((coordScaleX + coordScaleY) / 2) * scale;

  // Embed subsetted Thai + Latin + Digit fonts so Thai vowels & tone marks never break
  const regularFont = await pdfDoc.embedFont(regularFontBytes, { subset: true });
  const boldFont = await pdfDoc.embedFont(boldFontBytes, { subset: true });

  const WHITE = rgb(1, 1, 1);
  // Exact gray shading extracted from original PDF stream (`0.906 0.902 0.902 rg`)
  const TEMPLATE_SHADE = rgb(0.906, 0.902, 0.902);
  const TEXT_DARK = rgb(0.05, 0.06, 0.08);
  const TEXT_MUTED = rgb(0.42, 0.46, 0.52);
  const GUIDE_COLOR = rgb(0.06, 0.46, 0.43);

  const maskArea = (rect: OverlayMaskRect) => {
    if (!maskEnabled) return;
    page.drawRectangle({
      x: toA4X(rect.x),
      y: toA4Y(rect.y),
      width: toA4W(rect.width),
      height: toA4H(rect.height),
      color: rect.fill === 'shade' ? TEMPLATE_SHADE : WHITE,
    });
  };

  const drawGuide = (cfg: OverlayFieldConfig, dxPt: number, dyPt: number) => {
    if (!options.showFieldGuides) return;
    if (cfg.maskRect) {
      page.drawRectangle({
        x: toA4X(cfg.maskRect.x) + dxPt,
        y: toA4Y(cfg.maskRect.y) + dyPt,
        width: toA4W(cfg.maskRect.width),
        height: toA4H(cfg.maskRect.height),
        borderColor: GUIDE_COLOR,
        borderWidth: 0.5,
        borderDashArray: [2, 2],
        color: GUIDE_COLOR,
        opacity: 0.06,
        borderOpacity: 0.75,
      });
    }
    const anchorX = toA4X(cfg.x) + dxPt;
    const anchorY = toA4Y(cfg.y) + dyPt;
    page.drawCircle({
      x: anchorX,
      y: anchorY,
      size: 1.5,
      color: rgb(0.85, 0.15, 0.25),
    });
    const tag = `${Math.round(anchorX)},${Math.round(anchorY)}`;
    page.drawText(normalizeThaiForPdf(tag), {
      x: Math.min(A4_PAGE_SIZE.width - 30, Math.max(4, anchorX + 2)),
      y: Math.min(A4_PAGE_SIZE.height - 8, anchorY + 2),
      size: 4.5,
      font: regularFont,
      color: GUIDE_COLOR,
    });
  };

  const drawFieldText = (
    key: OverlayFieldKey,
    rawText: string,
    extra?: { color?: ReturnType<typeof rgb>; skipMask?: boolean; yOverride?: number; fontSizeOverride?: number }
  ) => {
    const cfg = QUOTATION_OVERLAY_FIELDS[key];
    const offset = options.fieldOffsets?.[key];
    const dxPt = offset?.dx || 0;
    const dyPt = offset?.dy || 0;

    if (!extra?.skipMask && cfg.maskRect) {
      maskArea(cfg.maskRect);
    }

    drawGuide(cfg, dxPt, dyPt);

    const trimmed = String(rawText || '').trim();
    if (!trimmed) return;

    const font = cfg.weight === 'bold' ? boldFont : regularFont;
    const maxWidthPt = toA4W(cfg.maxWidth);
    const preferredSizePt = toA4Size(extra?.fontSizeOverride ?? cfg.fontSize);
    const minSizePt = toA4Size(cfg.minFontSize);

    const fitSize = fitTextFontSize(trimmed, font, maxWidthPt, preferredSizePt, minSizePt);
    const pdfText = normalizeThaiForPdf(trimmed);
    const textWidth = font.widthOfTextAtSize(pdfText, fitSize);

    const baseAnchorX = toA4X(cfg.x) + dxPt;
    const drawX =
      cfg.align === 'center'
        ? baseAnchorX - textWidth / 2
        : cfg.align === 'right'
        ? baseAnchorX - textWidth
        : baseAnchorX;
    const drawY = toA4Y(extra?.yOverride ?? cfg.y) + dyPt;

    page.drawText(pdfText, {
      x: drawX,
      y: drawY,
      size: fitSize,
      font,
      color: extra?.color ?? TEXT_DARK,
    });
  };

  const pricing = computeQuotationPricing(data);

  // =========================================================================
  // 1. TOP DETAILS BOX (Left side: Recipient / Hospital / Address)
  // =========================================================================
  drawFieldText('agencyName', data.agencyName);
  drawFieldText('hospitalName', data.hospitalName);

  // Address supports clean 1-line or 2-line Thai word wrap within the address box
  {
    const cfg = QUOTATION_OVERLAY_FIELDS.hospitalAddress;
    const offset = options.fieldOffsets?.hospitalAddress;
    const dxPt = offset?.dx || 0;
    const dyPt = offset?.dy || 0;
    if (cfg.maskRect) maskArea(cfg.maskRect);
    drawGuide(cfg, dxPt, dyPt);

    const addrBase = data.hospitalAddress.trim();
    const taxPart = data.hospitalTaxId.trim()
      ? `เลขประจำตัวผู้เสียภาษี ${data.hospitalTaxId.trim()}`
      : '';
    const combinedAddress = addrBase && taxPart ? `${addrBase} (${taxPart})` : addrBase || taxPart;

    if (combinedAddress) {
      const maxWidthPt = toA4W(cfg.maxWidth);
      const singleSizePt = toA4Size(17.5);
      const singleWidth = regularFont.widthOfTextAtSize(
        normalizeThaiForPdf(combinedAddress),
        singleSizePt
      );

      if (singleWidth <= maxWidthPt) {
        page.drawText(normalizeThaiForPdf(combinedAddress), {
          x: toA4X(cfg.x) + dxPt,
          y: toA4Y(1636.5) + dyPt,
          size: singleSizePt,
          font: regularFont,
          color: TEXT_DARK,
        });
      } else if (
        addrBase &&
        taxPart &&
        regularFont.widthOfTextAtSize(normalizeThaiForPdf(addrBase), toA4Size(13.5)) <= maxWidthPt
      ) {
        page.drawText(normalizeThaiForPdf(addrBase), {
          x: toA4X(cfg.x) + dxPt,
          y: toA4Y(1640.5) + dyPt,
          size: toA4Size(13.5),
          font: regularFont,
          color: TEXT_DARK,
        });
        page.drawText(normalizeThaiForPdf(taxPart), {
          x: toA4X(cfg.x) + dxPt,
          y: toA4Y(1627.5) + dyPt,
          size: toA4Size(12.5),
          font: regularFont,
          color: TEXT_DARK,
        });
      } else {
        const lineSizePt = toA4Size(13.2);
        const wrapped = wrapThaiText(combinedAddress, regularFont, lineSizePt, maxWidthPt, 2);
        if (wrapped[0]) {
          page.drawText(normalizeThaiForPdf(wrapped[0]), {
            x: toA4X(cfg.x) + dxPt,
            y: toA4Y(wrapped.length > 1 ? 1640.5 : 1636.5) + dyPt,
            size: lineSizePt,
            font: regularFont,
            color: TEXT_DARK,
          });
        }
        if (wrapped[1]) {
          const line2SizePt = fitTextFontSize(
            wrapped[1],
            regularFont,
            maxWidthPt,
            lineSizePt,
            toA4Size(10.5)
          );
          page.drawText(normalizeThaiForPdf(wrapped[1]), {
            x: toA4X(cfg.x) + dxPt,
            y: toA4Y(1627.5) + dyPt,
            size: line2SizePt,
            font: regularFont,
            color: TEXT_DARK,
          });
        }
      }
    }
  }

  // =========================================================================
  // 2. TOP DETAILS BOX (Right side: Document No, Date, Account Manager)
  // =========================================================================
  drawFieldText('quotationNumber', data.quotationNumber);
  drawFieldText('issueDate', data.issueDate);
  drawFieldText('amName', data.amName);
  drawFieldText('amPhone', data.amPhone);
  drawFieldText('amEmail', data.amEmail);

  // =========================================================================
  // 3. LINE ITEMS TABLE HEADER UNIT & ITEM ROW
  // =========================================================================
  drawFieldText('unitName', `(${data.unitName.trim() || 'ธุรกรรม'})`);
  drawFieldText('serviceName', data.serviceName);
  drawFieldText('serviceVolumeText', data.serviceVolumeText);
  drawFieldText('servicePeriodText', data.servicePeriodText);
  drawFieldText('deliveryMethodText', data.deliveryMethodText);
  drawFieldText('contractTypeText', LOCKED_CONTRACT_TYPE_TEXT);

  // Mask optional extra budget note row embedded in original PDF template
  if (maskEnabled) {
    maskArea({ x: 270, y: 1350, width: 800, height: 24, fill: 'white' });
  }

  drawFieldText('quantity', formatQuantityDisplay(pricing.qtyNum));
  drawFieldText('unitPrice', formatThaiCurrency(pricing.unitPriceNum));
  drawFieldText('lineTotal', formatThaiCurrency(pricing.subtotalNum));

  // =========================================================================
  // 4. SUMMARY & TOTALS SECTION
  // =========================================================================
  drawFieldText('thaiBahtText', pricing.thaiBahtText);
  drawFieldText('subtotal', formatThaiCurrency(pricing.subtotalNum));

  // VAT Cell (ภาษีมูลค่าเพิ่ม — ยกเว้นภาษีมูลค่าเพิ่มตามต้นฉบับ)
  if (maskEnabled) {
    maskArea({ x: 1279, y: 1042, width: 135, height: 32, fill: 'white' });
  }

  drawFieldText('grandTotal', formatThaiCurrency(pricing.grandTotalNum));

  // =========================================================================
  // 5. CENTRAL SIGNATORY GATING (ผู้จัดทำ & ผู้อนุมัติ จากส่วนกลางเท่านั้น)
  // =========================================================================
  const preparerName = (options.centralPreparerName || DEFAULT_CENTRAL_PREPARER).trim();
  const approverName = (options.centralApproverName || DEFAULT_CENTRAL_APPROVER).trim();

  if (!options.isApproved) {
    // Before Central Admin approval: mask Central signature artwork & show pending notice
    if (maskEnabled) {
      maskArea({ x: 711, y: 393, width: 361, height: 110, fill: 'white' });
      maskArea({ x: 1077, y: 393, width: 337, height: 110, fill: 'white' });
    }

    const pendingSigLabel = normalizeThaiForPdf('รอส่วนกลางลงนามอนุมัติ');
    const pendingSizePt = toA4Size(15);
    const pendingW = regularFont.widthOfTextAtSize(pendingSigLabel, pendingSizePt);
    page.drawText(pendingSigLabel, {
      x: toA4X(708.6 + 365.61 / 2) - pendingW / 2,
      y: toA4Y(444),
      size: pendingSizePt,
      font: regularFont,
      color: TEXT_MUTED,
    });
    page.drawText(pendingSigLabel, {
      x: toA4X(1074.21 + 342.23 / 2) - pendingW / 2,
      y: toA4Y(444),
      size: pendingSizePt,
      font: regularFont,
      color: TEXT_MUTED,
    });

    drawFieldText('centralPreparerName', preparerName, { color: TEXT_MUTED, fontSizeOverride: 17 });
    drawFieldText('centralApproverName', approverName, { color: TEXT_MUTED, fontSizeOverride: 17 });

    // Subtle unapproved preview notice above the details table
    const draftNotice = normalizeThaiForPdf(
      'ตัวอย่างร่างเอกสาร — รอส่วนกลางกดอนุมัติ (Approve) ก่อนดาวน์โหลด'
    );
    const draftSizePt = toA4Size(16);
    const dnW = boldFont.widthOfTextAtSize(draftNotice, draftSizePt);
    page.drawText(draftNotice, {
      x: toA4X(119.1 + 1297.8 / 2) - dnW / 2,
      y: toA4Y(1756),
      size: draftSizePt,
      font: boldFont,
      color: rgb(0.75, 0.22, 0.17),
    });
  } else {
    // Approved by Central: preserve original signature artwork untouched & overlay custom names if changed
    if (preparerName && preparerName !== DEFAULT_CENTRAL_PREPARER) {
      drawFieldText('centralPreparerName', preparerName);
    } else if (options.showFieldGuides) {
      const cfg = QUOTATION_OVERLAY_FIELDS.centralPreparerName;
      drawGuide(cfg, options.fieldOffsets?.centralPreparerName?.dx || 0, options.fieldOffsets?.centralPreparerName?.dy || 0);
    }

    if (approverName && approverName !== DEFAULT_CENTRAL_APPROVER) {
      drawFieldText('centralApproverName', approverName);
    } else if (options.showFieldGuides) {
      const cfg = QUOTATION_OVERLAY_FIELDS.centralApproverName;
      drawGuide(cfg, options.fieldOffsets?.centralApproverName?.dx || 0, options.fieldOffsets?.centralApproverName?.dy || 0);
    }
  }

  // Optional subtle A4 ruler ticks in preview-only guide mode
  if (options.showFieldGuides) {
    for (let x = 50; x < A4_PAGE_SIZE.width; x += 50) {
      page.drawLine({
        start: { x, y: A4_PAGE_SIZE.height - 6 },
        end: { x, y: A4_PAGE_SIZE.height },
        thickness: 0.4,
        color: GUIDE_COLOR,
        opacity: 0.5,
      });
      page.drawText(String(x), {
        x: x + 1,
        y: A4_PAGE_SIZE.height - 7,
        size: 4,
        font: regularFont,
        color: GUIDE_COLOR,
      });
    }
    for (let y = 50; y < A4_PAGE_SIZE.height; y += 50) {
      page.drawLine({
        start: { x: 0, y },
        end: { x: 6, y },
        thickness: 0.4,
        color: GUIDE_COLOR,
        opacity: 0.5,
      });
      page.drawText(String(y), {
        x: 7,
        y: y - 1.5,
        size: 4,
        font: regularFont,
        color: GUIDE_COLOR,
      });
    }
  }

  return pdfDoc.save();
}

export async function renderPdfBytesToCanvas(
  pdfBytes: Uint8Array,
  canvas: HTMLCanvasElement,
  targetCssWidth: number
): Promise<void> {
  // Pass a copy of Uint8Array because pdf.js worker transfers the underlying buffer
  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes.slice(),
    useWorkerFetch: false,
  });
  const pdfDoc = await loadingTask.promise;
  const page = await pdfDoc.getPage(1);

  const unscaledViewport = page.getViewport({ scale: 1 });
  const cssScale = targetCssWidth / unscaledViewport.width;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const renderViewport = page.getViewport({ scale: cssScale * dpr });
  const cssViewport = page.getViewport({ scale: cssScale });

  canvas.width = Math.floor(renderViewport.width);
  canvas.height = Math.floor(renderViewport.height);
  canvas.style.width = `${Math.floor(cssViewport.width)}px`;
  canvas.style.height = `${Math.floor(cssViewport.height)}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  await page.render({
    canvasContext: ctx,
    viewport: renderViewport,
    canvas,
  }).promise;

  await loadingTask.destroy();
}
