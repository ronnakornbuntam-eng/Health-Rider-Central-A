import { PDFDocument, PDFFont, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const TEMPLATE_PDF_URL =
  './assets/aistudio/___________HealthRider________________QT69-1180_7d1eb5ca.pdf';
const REGULAR_FONT_URL = './fonts/NotoLoopedThai-Regular.ttf';
const BOLD_FONT_URL = './fonts/NotoLoopedThai-Bold.ttf';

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

export function getNextQuotationSequence(existingSequences: number[]): {
  sequenceNumber: number;
  quotationNumber: string;
} {
  const baseline = 1180;
  const maxSeq = existingSequences.reduce(
    (max, n) => (Number.isFinite(n) && n > max ? n : max),
    baseline
  );
  const nextSeq = maxSeq + 1;
  return {
    sequenceNumber: nextSeq,
    quotationNumber: `QT69/${String(nextSeq).padStart(4, '0')}`,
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
  issueDate: getTodayThaiFormattedDate(),
  agencyName: '',
  serviceName: 'ค่าขนส่งจัดส่งยาและเวชภัณฑ์ (Health Rider)',
  unitName: 'ธุรกรรม',
  serviceVolumeText: 'ตามการใช้งานจริงในแต่ละเดือน',
  servicePeriodText: '',
  deliveryMethodText: 'จัดส่งผ่านระบบพัสดุหรือไรเดอร์',
  contractTypeText: 'ราคาคงที่ไม่จำกัดปริมาณ',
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
    subtotalNum = Number.isFinite(manualRaw) && manualRaw >= 0
      ? Math.round(manualRaw * 100) / 100
      : 0;
  }

  let vatNum = 0;
  if (data.vatMode === 'vat7') {
    vatNum = Math.round(subtotalNum * 0.07 * 100) / 100;
  } else if (data.vatMode === 'custom') {
    const customVatRaw = parseSafeNumber(data.customVatAmount);
    vatNum = Number.isFinite(customVatRaw) && customVatRaw >= 0
      ? Math.round(customVatRaw * 100) / 100
      : 0;
  }

  const grandTotalNum = Math.round((subtotalNum + vatNum) * 100) / 100;

  const budgetRaw = parseSafeNumber(data.budgetLimit);
  const budgetLimitNum =
    data.budgetLimit.trim() !== '' && Number.isFinite(budgetRaw) && budgetRaw >= 0
      ? Math.round(budgetRaw * 100) / 100
      : null;

  return {
    qtyNum,
    unitPriceNum,
    subtotalNum,
    vatNum,
    grandTotalNum,
    budgetLimitNum,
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

  // Required text fields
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

  if (!data.issueDate.trim()) {
    errors.issueDate = 'กรุณากรอกวันที่ออกเอกสาร';
  } else if (data.issueDate.trim().length > 40) {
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

  // Numeric & Pricing checks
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

  if (data.budgetLimit.trim() !== '') {
    const budget = parseSafeNumber(data.budgetLimit);
    if (!Number.isFinite(budget) || budget < 0) {
      errors.budgetLimit = 'วงเงินต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป';
    }
  }

  if (data.vatMode === 'custom') {
    const vat = parseSafeNumber(data.customVatAmount);
    if (!Number.isFinite(vat) || vat < 0) {
      errors.customVatAmount = 'ภาษีมูลค่าเพิ่มต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป';
    }
  }

  // Account Manager validation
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
        if (!res.ok) throw new Error('ไม่สามารถโหลดฟอนต์ภาษาไทย (Regular) ได้');
        return res.arrayBuffer();
      }),
      fetch(BOLD_FONT_URL).then((res) => {
        if (!res.ok) throw new Error('ไม่สามารถโหลดฟอนต์ภาษาไทย (Bold) ได้');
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
  minSize: number = 11
): number {
  if (!text) return preferredSize;
  let size = preferredSize;
  while (size > minSize && font.widthOfTextAtSize(text, size) > maxWidth) {
    size -= 0.5;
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
  if (font.widthOfTextAtSize(normalized, fontSize) <= maxWidth) {
    return [normalized];
  }

  // Segment using Thai word boundaries when supported by browser
  let tokens: string[] = [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const SegmenterClass = (Intl as unknown as { Segmenter: new (locale: string, opts: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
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
    if (font.widthOfTextAtSize(candidate.trimEnd(), fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current.trim()) {
        lines.push(current.trim());
        current = token.trimStart();
      } else {
        // Token itself is wider than maxWidth, split by character
        let slice = '';
        for (const ch of token) {
          if (font.widthOfTextAtSize(slice + ch, fontSize) <= maxWidth) {
            slice += ch;
          } else {
            if (slice) lines.push(slice);
            slice = ch;
          }
        }
        current = slice;
      }

      if (lines.length === maxLines - 1) {
        // Gather remaining into final line and let caller shrink or fit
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
}

export async function generateQuotationPdfBytes(
  data: QuotationFormData,
  options: QuotationPdfRenderOptions = {}
): Promise<Uint8Array> {
  const { templateBytes, regularFontBytes, boldFontBytes } = await loadTemplateAssets();

  const pdfDoc = await PDFDocument.load(templateBytes);
  pdfDoc.registerFontkit(fontkit);

  const regularFont = await pdfDoc.embedFont(regularFontBytes);
  const boldFont = await pdfDoc.embedFont(boldFontBytes);

  const page = pdfDoc.getPage(0);
  const WHITE = rgb(1, 1, 1);
  // Exact gray shading extracted from original PDF stream (`0.906 0.902 0.902 rg`)
  const TEMPLATE_SHADE = rgb(0.906, 0.902, 0.902);
  const TEXT_DARK = rgb(0.05, 0.06, 0.08);
  const TEXT_MUTED = rgb(0.42, 0.46, 0.52);

  const pricing = computeQuotationPricing(data);

  // =========================================================================
  // 1. TOP DETAILS BOX (Left side: Recipient / Hospital / Address)
  // =========================================================================

  // Row 1: เรียน (y = 1692.24) - Clear value area inside borders [265..1072, y: 1682..1711]
  page.drawRectangle({ x: 265, y: 1682, width: 806, height: 29, color: WHITE });
  const agencyText = data.agencyName.trim();
  if (agencyText) {
    const agencySize = fitTextFontSize(agencyText, boldFont, 795, 18.15, 13);
    page.drawText(agencyText, {
      x: 267.76,
      y: 1692.24,
      size: agencySize,
      font: boldFont,
      color: TEXT_DARK,
    });
  }

  // Row 2: ถึง (y = 1663.31) - Clear value area inside [265..1072, y: 1654..1681]
  page.drawRectangle({ x: 265, y: 1654, width: 806, height: 27, color: WHITE });
  const hospitalText = data.hospitalName.trim();
  if (hospitalText) {
    const hospSize = fitTextFontSize(hospitalText, boldFont, 795, 18.15, 13);
    page.drawText(hospitalText, {
      x: 267.76,
      y: 1663.31,
      size: hospSize,
      font: boldFont,
      color: TEXT_DARK,
    });
  }

  // Row 3: ที่อยู่ (+ เลขประจำตัวผู้เสียภาษี ถ้ามี) - Clear inside [265..1072, y: 1618..1653]
  page.drawRectangle({ x: 265, y: 1618, width: 806, height: 35, color: WHITE });
  const addrBase = data.hospitalAddress.trim();
  const taxPart = data.hospitalTaxId.trim()
    ? `เลขประจำตัวผู้เสียภาษี ${data.hospitalTaxId.trim()}`
    : '';
  const combinedAddress = addrBase && taxPart ? `${addrBase} (${taxPart})` : addrBase || taxPart;

  if (combinedAddress) {
    const singleLineWidth = regularFont.widthOfTextAtSize(combinedAddress, 18.15);
    if (singleLineWidth <= 795) {
      page.drawText(combinedAddress, {
        x: 267.76,
        y: 1636.5,
        size: 18.15,
        font: regularFont,
        color: TEXT_DARK,
      });
    } else if (addrBase && taxPart && regularFont.widthOfTextAtSize(addrBase, 16.5) <= 795) {
      // Clean 2-line split: line 1 address, line 2 tax ID
      page.drawText(addrBase, {
        x: 267.76,
        y: 1639.5,
        size: 16.5,
        font: regularFont,
        color: TEXT_DARK,
      });
      page.drawText(taxPart, {
        x: 267.76,
        y: 1621.5,
        size: 15,
        font: regularFont,
        color: TEXT_DARK,
      });
    } else {
      const wrapped = wrapThaiText(combinedAddress, regularFont, 16, 795, 2);
      if (wrapped[0]) {
        page.drawText(wrapped[0], {
          x: 267.76,
          y: wrapped.length > 1 ? 1639.5 : 1636.5,
          size: 16,
          font: regularFont,
          color: TEXT_DARK,
        });
      }
      if (wrapped[1]) {
        const line2Size = fitTextFontSize(wrapped[1], regularFont, 795, 16, 11.5);
        page.drawText(wrapped[1], {
          x: 267.76,
          y: 1621.5,
          size: line2Size,
          font: regularFont,
          color: TEXT_DARK,
        });
      }
    }
  }

  // =========================================================================
  // 2. TOP DETAILS BOX (Right side: Document No, Date, Account Manager)
  // =========================================================================

  // เลขที่ (y = 1692.85) - inside [1171..1414, y: 1685..1711]
  page.drawRectangle({ x: 1171, y: 1685, width: 243, height: 26, color: WHITE });
  if (data.quotationNumber.trim()) {
    const qtSize = fitTextFontSize(data.quotationNumber.trim(), regularFont, 234, 18.15, 12);
    page.drawText(data.quotationNumber.trim(), {
      x: 1173.78,
      y: 1692.85,
      size: qtSize,
      font: regularFont,
      color: TEXT_DARK,
    });
  }

  // วันที่ (y = 1663.31) - inside [1171..1414, y: 1656..1683]
  page.drawRectangle({ x: 1171, y: 1656, width: 243, height: 27, color: WHITE });
  if (data.issueDate.trim()) {
    const dateSize = fitTextFontSize(data.issueDate.trim(), regularFont, 234, 17.5, 11.5);
    page.drawText(data.issueDate.trim(), {
      x: 1173.78,
      y: 1663.31,
      size: dateSize,
      font: regularFont,
      color: TEXT_DARK,
    });
  }

  // ผู้แทนขาย (y = 1634.98) - inside [1171..1414, y: 1627..1654]
  page.drawRectangle({ x: 1171, y: 1627, width: 243, height: 27, color: WHITE });
  if (data.amName.trim()) {
    const amSize = fitTextFontSize(data.amName.trim(), regularFont, 234, 18.15, 11.5);
    page.drawText(data.amName.trim(), {
      x: 1173.78,
      y: 1634.98,
      size: amSize,
      font: regularFont,
      color: TEXT_DARK,
    });
  }

  // เบอร์โทร (y = 1603.91) - inside [1171..1414, y: 1596..1623]
  page.drawRectangle({ x: 1171, y: 1596, width: 243, height: 27, color: WHITE });
  if (data.amPhone.trim()) {
    const phoneSize = fitTextFontSize(data.amPhone.trim(), regularFont, 234, 18.15, 12);
    page.drawText(data.amPhone.trim(), {
      x: 1173.78,
      y: 1603.91,
      size: phoneSize,
      font: regularFont,
      color: TEXT_DARK,
    });
  }

  // อีเมล (y = 1574.98) - inside [1171..1414, y: 1568..1594]
  page.drawRectangle({ x: 1171, y: 1568, width: 243, height: 26, color: WHITE });
  if (data.amEmail.trim()) {
    const emailSize = fitTextFontSize(data.amEmail.trim(), regularFont, 234, 18.15, 11);
    page.drawText(data.amEmail.trim(), {
      x: 1173.78,
      y: 1574.98,
      size: emailSize,
      font: regularFont,
      color: TEXT_DARK,
    });
  }

  // =========================================================================
  // 3. LINE ITEMS TABLE HEADER UNIT & ITEM ROW
  // =========================================================================

  // Unit Header `(หน่วยนับ)` inside shaded header box [1076..1168, y: 1500..1523]
  page.drawRectangle({ x: 1076, y: 1500, width: 92, height: 23, color: TEMPLATE_SHADE });
  const unitLabel = `(${data.unitName.trim() || 'ธุรกรรม'})`;
  const unitSize = fitTextFontSize(unitLabel, boldFont, 86, 17.5, 11);
  const unitW = boldFont.widthOfTextAtSize(unitLabel, unitSize);
  page.drawText(unitLabel, {
    x: 1074.21 + (96.03 - unitW) / 2,
    y: 1503.5,
    size: unitSize,
    font: boldFont,
    color: TEXT_DARK,
  });

  // Service Name (y = 1478.98) inside [266..1072, y: 1472..1496]
  page.drawRectangle({ x: 266, y: 1472, width: 805, height: 24, color: WHITE });
  if (data.serviceName.trim()) {
    const svcSize = fitTextFontSize(data.serviceName.trim(), boldFont, 795, 18.15, 12.5);
    page.drawText(data.serviceName.trim(), {
      x: 267.76,
      y: 1478.98,
      size: svcSize,
      font: boldFont,
      color: TEXT_DARK,
    });
  }

  // Sub-row values at x = 712.14 (right column of item description)
  // Mask [708..1072, y: 1380..1471] for the 4 detail value lines
  page.drawRectangle({ x: 708, y: 1380, width: 363, height: 91, color: WHITE });
  const subDetails: Array<{ text: string; y: number }> = [
    { text: data.serviceVolumeText.trim(), y: 1455.27 },
    { text: data.servicePeriodText.trim(), y: 1432.5 },
    { text: data.deliveryMethodText.trim(), y: 1409.73 },
    { text: data.contractTypeText.trim(), y: 1386.96 },
  ];
  for (const row of subDetails) {
    if (!row.text) continue;
    const sz = fitTextFontSize(row.text, regularFont, 355, 18.15, 11.5);
    page.drawText(row.text, {
      x: 712.14,
      y: row.y,
      size: sz,
      font: regularFont,
      color: TEXT_DARK,
    });
  }

  // Optional วงเงิน (Budget Cap) sub-row cleanly below contractTypeText at y = 1364.19
  page.drawRectangle({ x: 270, y: 1350, width: 800, height: 24, color: WHITE });
  if (pricing.budgetLimitNum !== null && pricing.budgetLimitNum > 0) {
    page.drawText('วงเงินสัญญา / งบประมาณ :', {
      x: 275.15,
      y: 1363.8,
      size: 18.15,
      font: boldFont,
      color: TEXT_DARK,
    });
    const budgetStr = `${formatThaiCurrency(pricing.budgetLimitNum)} บาท`;
    const budgetSize = fitTextFontSize(budgetStr, regularFont, 355, 18.15, 12);
    page.drawText(budgetStr, {
      x: 712.14,
      y: 1364.1,
      size: budgetSize,
      font: regularFont,
      color: TEXT_DARK,
    });
  }

  // Quantity Cell (Col 3: x 1074.21..1170.24, y 1478.98)
  page.drawRectangle({ x: 1076, y: 1470, width: 92, height: 26, color: WHITE });
  const qtyStr = formatQuantityDisplay(pricing.qtyNum);
  const qtySize = fitTextFontSize(qtyStr, regularFont, 84, 18.15, 11.5);
  const qtyW = regularFont.widthOfTextAtSize(qtyStr, qtySize);
  page.drawText(qtyStr, {
    x: 1170.24 - 9.14 - qtyW,
    y: 1478.98,
    size: qtySize,
    font: regularFont,
    color: TEXT_DARK,
  });

  // Unit Price Cell (Col 4: x 1170.24..1277.34, y 1478.98)
  page.drawRectangle({ x: 1172, y: 1470, width: 103, height: 26, color: WHITE });
  const unitPriceStr = formatThaiCurrency(pricing.unitPriceNum);
  const upSize = fitTextFontSize(unitPriceStr, regularFont, 94, 18.15, 11.5);
  const upW = regularFont.widthOfTextAtSize(unitPriceStr, upSize);
  page.drawText(unitPriceStr, {
    x: 1277.34 - 9.24 - upW,
    y: 1478.98,
    size: upSize,
    font: regularFont,
    color: TEXT_DARK,
  });

  // Line Total Cell (Col 5: x 1277.34..1416.44, y 1478.98)
  page.drawRectangle({ x: 1279, y: 1470, width: 135, height: 26, color: WHITE });
  const lineTotalStr = formatThaiCurrency(pricing.subtotalNum);
  const ltSize = fitTextFontSize(lineTotalStr, regularFont, 124, 18.15, 11.5);
  const ltW = regularFont.widthOfTextAtSize(lineTotalStr, ltSize);
  page.drawText(lineTotalStr, {
    x: 1416.44 - 9.24 - ltW,
    y: 1478.98,
    size: ltSize,
    font: regularFont,
    color: TEXT_DARK,
  });

  // =========================================================================
  // 4. SUMMARY & TOTALS SECTION (y: 1003.68 .. 1113.55)
  // =========================================================================

  // Thai Baht Words Box (x: 264.69..1074.21, y: 1003.68..1113.55) - Shaded gray
  page.drawRectangle({ x: 267, y: 1007, width: 804, height: 104, color: TEMPLATE_SHADE });
  const bahtText = pricing.thaiBahtText;
  const bahtSize = fitTextFontSize(bahtText, boldFont, 780, 20, 12.5);
  const bahtW = boldFont.widthOfTextAtSize(bahtText, bahtSize);
  page.drawText(bahtText, {
    x: 264.22 + (809.99 - bahtW) / 2,
    y: 1051.53,
    size: bahtSize,
    font: boldFont,
    color: TEXT_DARK,
  });

  // Subtotal Cell (รวมเงิน, y: 1076.91..1113.55, white)
  page.drawRectangle({ x: 1279, y: 1079, width: 135, height: 32, color: WHITE });
  const subStr = formatThaiCurrency(pricing.subtotalNum);
  const subSize = fitTextFontSize(subStr, regularFont, 124, 18.15, 11.5);
  const subW = regularFont.widthOfTextAtSize(subStr, subSize);
  page.drawText(subStr, {
    x: 1416.44 - 9.24 - subW,
    y: 1088.45,
    size: subSize,
    font: regularFont,
    color: TEXT_DARK,
  });

  // VAT Cell (ภาษีมูลค่าเพิ่ม, y: 1040.3..1076.91, white)
  page.drawRectangle({ x: 1279, y: 1042, width: 135, height: 32, color: WHITE });
  if (data.vatMode !== 'exempt' || pricing.vatNum > 0) {
    const vatStr = formatThaiCurrency(pricing.vatNum);
    const vatSize = fitTextFontSize(vatStr, regularFont, 124, 18.15, 11.5);
    const vatW = regularFont.widthOfTextAtSize(vatStr, vatSize);
    page.drawText(vatStr, {
      x: 1416.44 - 9.24 - vatW,
      y: 1052.14,
      size: vatSize,
      font: regularFont,
      color: TEXT_DARK,
    });
  }

  // Grand Total Cell (จำนวนเงินทั้งสิ้น, y: 1003.68..1040.3, shaded gray)
  page.drawRectangle({ x: 1279, y: 1005.5, width: 135, height: 32, color: TEMPLATE_SHADE });
  const grandStr = formatThaiCurrency(pricing.grandTotalNum);
  const grandSize = fitTextFontSize(grandStr, boldFont, 124, 20, 12);
  const grandW = boldFont.widthOfTextAtSize(grandStr, grandSize);
  page.drawText(grandStr, {
    x: 1416.44 - 9.24 - grandW,
    y: 1014.6,
    size: grandSize,
    font: boldFont,
    color: TEXT_DARK,
  });

  // =========================================================================
  // 5. CENTRAL SIGNATORY GATING (ผู้จัดทำ & ผู้อนุมัติ จากส่วนกลางเท่านั้น)
  // =========================================================================
  const preparerName = (options.centralPreparerName || DEFAULT_CENTRAL_PREPARER).trim();
  const approverName = (options.centralApproverName || DEFAULT_CENTRAL_APPROVER).trim();

  if (!options.isApproved) {
    // Before Central Admin approval: hide Central signatures & show pending approval notice
    page.drawRectangle({ x: 711, y: 393, width: 361, height: 110, color: WHITE });
    page.drawRectangle({ x: 1077, y: 393, width: 337, height: 110, color: WHITE });
    page.drawRectangle({ x: 711, y: 364, width: 361, height: 24, color: WHITE });
    page.drawRectangle({ x: 1077, y: 364, width: 337, height: 24, color: WHITE });

    const pendingSigLabel = 'รอส่วนกลางลงนามอนุมัติ';
    const pendingW = regularFont.widthOfTextAtSize(pendingSigLabel, 15);
    page.drawText(pendingSigLabel, {
      x: 708.6 + (365.61 - pendingW) / 2,
      y: 444,
      size: 15,
      font: regularFont,
      color: TEXT_MUTED,
    });
    page.drawText(pendingSigLabel, {
      x: 1074.21 + (342.23 - pendingW) / 2,
      y: 444,
      size: 15,
      font: regularFont,
      color: TEXT_MUTED,
    });

    const prepPreviewSize = fitTextFontSize(preparerName, regularFont, 340, 17, 12);
    const prepPreviewW = regularFont.widthOfTextAtSize(preparerName, prepPreviewSize);
    page.drawText(preparerName, {
      x: 708.6 + (365.61 - prepPreviewW) / 2,
      y: 370.2,
      size: prepPreviewSize,
      font: regularFont,
      color: TEXT_MUTED,
    });

    const appPreviewSize = fitTextFontSize(approverName, regularFont, 320, 17, 12);
    const appPreviewW = regularFont.widthOfTextAtSize(approverName, appPreviewSize);
    page.drawText(approverName, {
      x: 1074.21 + (342.23 - appPreviewW) / 2,
      y: 370.2,
      size: appPreviewSize,
      font: regularFont,
      color: TEXT_MUTED,
    });

    // Subtle unapproved preview notice above the details table
    const draftNotice = 'ตัวอย่างร่างเอกสาร — รอส่วนกลางกดอนุมัติ (Approve) ก่อนดาวน์โหลด';
    const dnW = boldFont.widthOfTextAtSize(draftNotice, 16);
    page.drawText(draftNotice, {
      x: 119.1 + (1297.8 - dnW) / 2,
      y: 1756,
      size: 16,
      font: boldFont,
      color: rgb(0.75, 0.22, 0.17),
    });
  } else {
    // Approved by Central: preserve original signature artwork & allow updated Central names if customized
    if (preparerName && preparerName !== DEFAULT_CENTRAL_PREPARER) {
      page.drawRectangle({ x: 711, y: 364, width: 361, height: 24, color: WHITE });
      const prepSize = fitTextFontSize(preparerName, regularFont, 340, 18.15, 12);
      const prepW = regularFont.widthOfTextAtSize(preparerName, prepSize);
      page.drawText(preparerName, {
        x: 708.6 + (365.61 - prepW) / 2,
        y: 370.2,
        size: prepSize,
        font: regularFont,
        color: TEXT_DARK,
      });
    }
    if (approverName && approverName !== DEFAULT_CENTRAL_APPROVER) {
      page.drawRectangle({ x: 1077, y: 364, width: 337, height: 24, color: WHITE });
      const appSize = fitTextFontSize(approverName, regularFont, 320, 18.15, 12);
      const appW = regularFont.widthOfTextAtSize(approverName, appSize);
      page.drawText(approverName, {
        x: 1074.21 + (342.23 - appW) / 2,
        y: 370.2,
        size: appSize,
        font: regularFont,
        color: TEXT_DARK,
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
