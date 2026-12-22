import * as XLSX from 'xlsx';
import {
  HospitalContract,
  AuditLogEntry,
  enrichHospitalAnalytics,
  hasValidDocNumber,
  hasHospitalActiveDocs,
} from '../data/contractsData';

export const HOSPITAL_EXCEL_COLUMNS = [
  'HCODE',
  'ชื่อโรงพยาบาล',
  'Model',
  'จังหวัด',
  'CUS-ID',
  'ประเภทโรงพยาบาล',
  'เขตโรงพยาบาล',
  'Update AM',
  'ภาค',
  'ใบสั่งจ้างเลขที่',
  'บันทึกข้อความ',
  'เลขที่สัญญา',
  'วันเริ่มต้นสัญญา',
  'วันสิ้นสุดสัญญา',
  'วงเงินในใบสั่งจ้าง',
  'ที่อยู่ รพ.',
  'รหัสไปรษณีย์',
  'Email ผู้รับผิดชอบ',
  'เบอร์ผู้รับผิดชอบ',
] as const;

export interface ParsedExcelHospitalRow {
  rowNumber: number;
  hcode: string;
  hospitalName: string;
  model: string;
  province: string;
  cusId: string;
  hospitalTypeRaw: string;
  healthDistrict: string;
  updateAm: string;
  amPhone: string;
  amEmail: string;
  address: string;
  postalCode: string;
  regionRaw: string;
  poNumber: string;
  memoNumber: string;
  contractNumber: string;
  isSystemActive: boolean;
  startDateIso: string;
  endDateIso: string;
  poBudget: number | null;
  action: 'update' | 'create' | 'skip';
  matchedHospitalId?: string;
  warnings: string[];
  hospital: HospitalContract | null;
}

export interface ExcelWorkbookPreview {
  fileName: string;
  sheetNames: string[];
  selectedSheet: string;
  rows: ParsedExcelHospitalRow[];
  createCount: number;
  updateCount: number;
  skipCount: number;
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';

export function toAsciiDigits(raw: string): string {
  return raw.replace(/[๐-๙]/g, (ch) => String(THAI_DIGITS.indexOf(ch)));
}

export function normalizeHcodeKey(raw?: string | null): string {
  const cleaned = toAsciiDigits(String(raw ?? ''))
    .trim()
    .replace(/\s+/g, '')
    .toLowerCase();
  if (
    !cleaned ||
    cleaned === '-' ||
    cleaned === 'ไม่มี' ||
    cleaned === 'n/a' ||
    cleaned === 'na' ||
    cleaned === 'null' ||
    cleaned === 'undefined' ||
    cleaned === '0'
  ) {
    return '';
  }
  return cleaned;
}

export function normalizeHospitalNameKey(raw?: string | null): string {
  let s = toAsciiDigits(String(raw ?? ''))
    .trim()
    .replace(/\s+/g, ' ');
  if (!s || s === '-' || s === 'ไม่มี') return '';

  s = s
    .replace(/^โรงพยาบาลส่งเสริมสุขภาพตำบล\s*/u, 'รพ.สต.')
    .replace(/^(?:โรงพยาบาล|รพ\.(?!สต\.))\s*/u, '')
    .replace(/\s*\(\s*/g, '(')
    .replace(/\s*\)\s*/g, ')')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  return s;
}

export function findMatchingHospitalIndex(
  hcode: string,
  hospitalName: string,
  list: HospitalContract[]
): number {
  const hcKey = normalizeHcodeKey(hcode);
  const nameKey = normalizeHospitalNameKey(hospitalName);

  // 1. Exact HCODE + Name match (highest priority)
  if (hcKey && nameKey) {
    const exactBothIdx = list.findIndex(
      (h) =>
        normalizeHcodeKey(h.hcode) === hcKey &&
        normalizeHospitalNameKey(h.name) === nameKey
    );
    if (exactBothIdx >= 0) return exactBothIdx;
  }

  // 2. Primary HCODE match
  if (hcKey) {
    const hcodeIdx = list.findIndex((h) => normalizeHcodeKey(h.hcode) === hcKey);
    if (hcodeIdx >= 0) return hcodeIdx;
  }

  // 3. Primary Hospital Name match (when HCODE is omitted or previously blank,
  //    avoiding false merges between two hospitals that explicitly have different valid HCODEs)
  if (nameKey) {
    const nameIdx = list.findIndex((h) => {
      if (normalizeHospitalNameKey(h.name) !== nameKey) return false;
      const existingHc = normalizeHcodeKey(h.hcode);
      return !hcKey || !existingHc || existingHc === hcKey;
    });
    if (nameIdx >= 0) return nameIdx;
  }

  return -1;
}

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-./()]+/g, '');
}

const HEADER_ALIASES: Record<string, string[]> = {
  hcode: [
    'hcode',
    'hospcode',
    'hospitalcode',
    'รหัสสถานพยาบาล',
    'รหัสโรงพยาบาล',
    'รหัสรพ',
    'รหัสหน่วยบริการ',
    'รพcode',
    'รหัสhcode',
    'รหัส5หลัก',
    'รหัส9หลัก',
  ],
  hospitalName: [
    'ชื่อโรงพยาบาล',
    'hospitalname',
    'โรงพยาบาล',
    'สถานพยาบาล',
    'ชื่อสถานพยาบาล',
    'ชื่อหน่วยบริการ',
    'ชื่อรพ',
    'รพ',
    'name',
  ],
  model: ['model', 'รูปแบบสัญญา', 'ประเภทสัญญา', 'โมเดล'],
  province: ['จังหวัด', 'จว', 'province'],
  cusId: ['cusid', 'cuscode', 'รหัสcus', 'รหัสลูกค้า'],
  hospitalType: ['ประเภทโรงพยาบาล', 'ประเภทสถานพยาบาล', 'hospitaltype', 'ระดับรพ'],
  healthDistrict: ['เขตโรงพยาบาล', 'เขตสุขภาพ', 'เขตบริการสุขภาพ', 'เขต', 'healthdistrict', 'zone'],
  updateAm: [
    'updateam',
    'am',
    'amผู้รับผิดชอบ',
    'ผู้รับผิดชอบam',
    'ผู้รับผิดชอบ',
    'ชื่อผู้รับผิดชอบ',
    'ผู้ดูแล',
    'ผู้ดูแลสัญญา',
    'accountmanager',
  ],
  amPhone: [
    'เบอร์ผู้รับผิดชอบ',
    'เบอร์โทรผู้รับผิดชอบ',
    'โทรผู้รับผิดชอบ',
    'เบอร์am',
    'amphone',
    'phoneam',
  ],
  amEmail: [
    'emailผู้รับผิดชอบ',
    'อีเมลผู้รับผิดชอบ',
    'emailของผู้รับผิดชอบ',
    'อีเมลของผู้รับผิดชอบ',
    'amemail',
    'emailam',
    'อีเมลam',
    'email',
    'อีเมล',
    'mail',
  ],
  address: [
    'ที่อยู่รพ',
    'ที่อยู่โรงพยาบาล',
    'ที่ตั้งรพ',
    'ที่ตั้งโรงพยาบาล',
    'ที่อยู่',
    'address',
    'fulladdress',
  ],
  subdistrict: ['ตำบล', 'แขวง', 'ตำบลแขวง', 'subdistrict'],
  district: ['อำเภอ', 'อำเภอเขต', 'district'],
  postalCode: ['รหัสไปรษณีย์', 'ไปรษณีย์', 'postalcode', 'zipcode', 'zip'],
  region: ['ภาค', 'ภูมิภาค', 'region'],
  poNumber: ['ใบสั่งจ้างเลขที่', 'เลขที่ใบสั่งจ้าง', 'เลขที่po', 'ponumber', 'po', 'ใบสั่งจ้าง'],
  memoNumber: ['บันทึกข้อความ', 'เลขที่บันทึก', 'บันทึกเลขที่', 'เลขที่บันทึกข้อความ', 'บันทึกข้อความเลขที่', 'บันทึก', 'memonumber', 'memono', 'memo'],
  contractNumber: ['เลขที่สัญญา', 'สัญญาเลขที่', 'contractno', 'contractnumber', 'เลขสัญญา'],
  startDate: ['วันเริ่มต้นสัญญา', 'วันที่เริ่มสัญญา', 'วันเริ่มสัญญา', 'startdate', 'contractstartdate'],
  endDate: ['วันสิ้นสุดสัญญา', 'วันหมดอายุ', 'วันหมดอายุสัญญา', 'enddate', 'expirydate', 'contractexpirydate'],
  poBudget: ['วงเงินในใบสั่งจ้าง', 'วงเงินใบสั่งจ้าง', 'วงเงินสัญญา', 'วงเงิน', 'งบประมาณ', 'totalbudget', 'pobudget', 'budget'],
  spentBudget: ['ยอดใช้ไปแล้ว', 'ใช้ไปแล้ว', 'ใช้ไปสะสม', 'เบิกจ่ายแล้ว', 'ยอดวางบิลสะสม', 'spentbudget', 'spent'],
};

const ALL_KNOWN_HEADER_KEYS = new Set(Object.values(HEADER_ALIASES).flat());

function sheetToRowObjects(sheet: XLSX.WorkSheet): Record<string, unknown>[] {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  if (matrix.length === 0) return [];

  let bestHeaderRowIdx = 0;
  let bestScore = -1;
  const maxScan = Math.min(matrix.length, 15);

  for (let r = 0; r < maxScan; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    let score = 0;
    for (const cell of row) {
      const norm = normalizeHeaderKey(String(cell ?? ''));
      if (norm && ALL_KNOWN_HEADER_KEYS.has(norm)) {
        score += norm === 'hcode' || norm === 'ชื่อโรงพยาบาล' || norm === 'hospitalname' ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestHeaderRowIdx = r;
    }
  }

  const headerRow = Array.isArray(matrix[bestHeaderRowIdx]) ? matrix[bestHeaderRowIdx] : [];
  const headers = headerRow.map((cell, colIdx) => {
    const raw = String(cell ?? '').trim();
    return raw || `__EMPTY_${colIdx}`;
  });

  const objects: Record<string, unknown>[] = [];
  for (let r = bestHeaderRowIdx + 1; r < matrix.length; r++) {
    const cells = Array.isArray(matrix[r]) ? matrix[r] : [];
    const hasAnyValue = cells.some((c) => String(c ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!(key in obj) || String(obj[key] ?? '').trim() === '') {
        obj[key] = cells[c] ?? '';
      }
    }
    objects.push(obj);
  }

  return objects;
}

function getFieldValue(normalizedRow: Record<string, unknown>, fieldKey: keyof typeof HEADER_ALIASES): string {
  const aliases = HEADER_ALIASES[fieldKey];
  for (const alias of aliases) {
    if (alias in normalizedRow && normalizedRow[alias] !== undefined && normalizedRow[alias] !== null) {
      const val = String(normalizedRow[alias]).trim();
      if (val !== '') return val;
    }
  }
  return '';
}

function getRawCellValue(normalizedRow: Record<string, unknown>, fieldKey: keyof typeof HEADER_ALIASES): unknown {
  const aliases = HEADER_ALIASES[fieldKey];
  for (const alias of aliases) {
    if (alias in normalizedRow && normalizedRow[alias] !== undefined && normalizedRow[alias] !== null) {
      const val = normalizedRow[alias];
      if (String(val).trim() !== '') return val;
    }
  }
  return '';
}

const THAI_MONTH_MAP: Record<string, number> = {
  'ม.ค.': 1, 'มกราคม': 1, 'มค': 1,
  'ก.พ.': 2, 'กุมภาพันธ์': 2, 'กพ': 2,
  'มี.ค.': 3, 'มีนาคม': 3, 'มีค': 3,
  'เม.ย.': 4, 'เมษายน': 4, 'เมย': 4,
  'พ.ค.': 5, 'พฤษภาคม': 5, 'พค': 5,
  'มิ.ย.': 6, 'มิถุนายน': 6, 'มิย': 6,
  'ก.ค.': 7, 'กรกฎาคม': 7, 'กค': 7,
  'ส.ค.': 8, 'สิงหาคม': 8, 'สค': 8,
  'ก.ย.': 9, 'กันยายน': 9, 'กย': 9,
  'ต.ค.': 10, 'ตุลาคม': 10, 'ตค': 10,
  'พ.ย.': 11, 'พฤศจิกายน': 11, 'พย': 11,
  'ธ.ค.': 12, 'ธันวาคม': 12, 'ธค': 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function normalizeYear(y: number): number {
  if (y < 100) {
    return y >= 50 ? 2500 + y - 543 : 2000 + y;
  }
  return y > 2400 ? y - 543 : y;
}

export function parseExcelDateToIso(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = normalizeYear(raw.getFullYear());
    return `${y}-${pad2(raw.getMonth() + 1)}-${pad2(raw.getDate())}`;
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const y = normalizeYear(parsed.y);
      return `${y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }

  const str = toAsciiDigits(String(raw)).trim();
  if (!str || str === '-') return '';

  // Numeric serial passed as string
  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const parsed = XLSX.SSF.parse_date_code(Number(str));
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const y = normalizeYear(parsed.y);
      return `${y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD (including ISO timestamps)
  const ymd = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (ymd) {
    const y = normalizeYear(Number(ymd[1]));
    const m = Number(ymd[2]);
    const d = Number(ymd[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\s.*)?$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = normalizeYear(Number(dmy[3]));
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  // Thai text date: e.g. "1 ต.ค. 2569", "1 ต.ค.2569", "1 ตุลาคม พ.ศ. 2569"
  const cleanedThai = str.replace(/พ\.ศ\.?\s*/g, '').trim();
  const thaiMatch = cleanedThai.match(/^(\d{1,2})\s*([^\s\d]+)\s*(\d{2,4})$/);
  if (thaiMatch) {
    const d = Number(thaiMatch[1]);
    const monthKey = thaiMatch[2].trim();
    const m = THAI_MONTH_MAP[monthKey];
    const y = normalizeYear(Number(thaiMatch[3]));
    if (m && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  return '';
}

export function parseBudgetNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) / 100 : null;
  }
  const cleaned = toAsciiDigits(String(raw))
    .replace(/บาท|THB|฿|,|\s/gi, '')
    .trim();
  if (!cleaned || cleaned === '-') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : null;
}

const PROVINCE_REGION_MAP: Record<string, HospitalContract['region']> = {
  // ภาคเหนือ
  'เชียงใหม่': 'ภาคเหนือ', 'เชียงราย': 'ภาคเหนือ', 'ลำปาง': 'ภาคเหนือ', 'ลำพูน': 'ภาคเหนือ',
  'แม่ฮ่องสอน': 'ภาคเหนือ', 'น่าน': 'ภาคเหนือ', 'พะเยา': 'ภาคเหนือ', 'แพร่': 'ภาคเหนือ',
  'อุตรดิตถ์': 'ภาคเหนือ', 'ตาก': 'ภาคเหนือ', 'สุโขทัย': 'ภาคเหนือ', 'พิษณุโลก': 'ภาคเหนือ',
  'พิจิตร': 'ภาคเหนือ', 'เพชรบูรณ์': 'ภาคเหนือ', 'กำแพงเพชร': 'ภาคเหนือ', 'นครสวรรค์': 'ภาคเหนือ',
  'อุทัยธานี': 'ภาคเหนือ',
  // ภาคตะวันออกเฉียงเหนือ
  'ขอนแก่น': 'ภาคตะวันออกเฉียงเหนือ', 'อุดรธานี': 'ภาคตะวันออกเฉียงเหนือ', 'เลย': 'ภาคตะวันออกเฉียงเหนือ',
  'หนองคาย': 'ภาคตะวันออกเฉียงเหนือ', 'หนองบัวลำภู': 'ภาคตะวันออกเฉียงเหนือ', 'บึงกาฬ': 'ภาคตะวันออกเฉียงเหนือ',
  'สกลนคร': 'ภาคตะวันออกเฉียงเหนือ', 'นครพนม': 'ภาคตะวันออกเฉียงเหนือ', 'มุกดาหาร': 'ภาคตะวันออกเฉียงเหนือ',
  'กาฬสินธุ์': 'ภาคตะวันออกเฉียงเหนือ', 'มหาสารคาม': 'ภาคตะวันออกเฉียงเหนือ', 'ร้อยเอ็ด': 'ภาคตะวันออกเฉียงเหนือ',
  'ยโสธร': 'ภาคตะวันออกเฉียงเหนือ', 'อำนาจเจริญ': 'ภาคตะวันออกเฉียงเหนือ', 'อุบลราชธานี': 'ภาคตะวันออกเฉียงเหนือ',
  'ศรีสะเกษ': 'ภาคตะวันออกเฉียงเหนือ', 'สุรินทร์': 'ภาคตะวันออกเฉียงเหนือ', 'บุรีรัมย์': 'ภาคตะวันออกเฉียงเหนือ',
  'นครราชสีมา': 'ภาคตะวันออกเฉียงเหนือ', 'ชัยภูมิ': 'ภาคตะวันออกเฉียงเหนือ',
  // ภาคตะวันออก
  'ชลบุรี': 'ภาคตะวันออก', 'ระยอง': 'ภาคตะวันออก', 'จันทบุรี': 'ภาคตะวันออก', 'ตราด': 'ภาคตะวันออก',
  'ฉะเชิงเทรา': 'ภาคตะวันออก', 'ปราจีนบุรี': 'ภาคตะวันออก', 'สระแก้ว': 'ภาคตะวันออก', 'นครนายก': 'ภาคตะวันออก',
  // ภาคตะวันตก
  'กาญจนบุรี': 'ภาคตะวันตก', 'ราชบุรี': 'ภาคตะวันตก', 'เพชรบุรี': 'ภาคตะวันตก',
  'ประจวบคีรีขันธ์': 'ภาคตะวันตก', 'สมุทรสงคราม': 'ภาคตะวันตก', 'สุพรรณบุรี': 'ภาคตะวันตก',
  'นครปฐม': 'ภาคตะวันตก', 'สมุทรสาคร': 'ภาคตะวันตก',
  // ภาคใต้
  'ชุมพร': 'ภาคใต้', 'ระนอง': 'ภาคใต้', 'สุราษฎร์ธานี': 'ภาคใต้', 'พังงา': 'ภาคใต้',
  'ภูเก็ต': 'ภาคใต้', 'กระบี่': 'ภาคใต้', 'นครศรีธรรมราช': 'ภาคใต้', 'ตรัง': 'ภาคใต้',
  'พัทลุง': 'ภาคใต้', 'สตูล': 'ภาคใต้', 'สงขลา': 'ภาคใต้', 'ปัตตานี': 'ภาคใต้',
  'ยะลา': 'ภาคใต้', 'นราธิวาส': 'ภาคใต้',
  // ภาคกลาง
  'กรุงเทพมหานคร': 'ภาคกลาง', 'กทม': 'ภาคกลาง', 'นนทบุรี': 'ภาคกลาง', 'ปทุมธานี': 'ภาคกลาง',
  'สมุทรปราการ': 'ภาคกลาง', 'พระนครศรีอยุธยา': 'ภาคกลาง', 'อ่างทอง': 'ภาคกลาง', 'ลพบุรี': 'ภาคกลาง',
  'สิงห์บุรี': 'ภาคกลาง', 'ชัยนาท': 'ภาคกลาง', 'สระบุรี': 'ภาคกลาง',
};

export function inferRegionFromProvince(provinceRaw?: string): HospitalContract['region'] | null {
  const cleaned = String(provinceRaw || '')
    .replace(/^(?:จ\.|จังหวัด)\s*/u, '')
    .trim();
  if (!cleaned || cleaned === '-') return null;
  if (PROVINCE_REGION_MAP[cleaned]) return PROVINCE_REGION_MAP[cleaned];
  for (const [prov, reg] of Object.entries(PROVINCE_REGION_MAP)) {
    if (cleaned.includes(prov)) return reg;
  }
  return null;
}

export function normalizeRegion(raw: string): HospitalContract['region'] {
  const s = (raw || '').trim();
  if (s.includes('ตะวันออกเฉียงเหนือ') || s.includes('อีสาน')) return 'ภาคตะวันออกเฉียงเหนือ';
  if (s.includes('เหนือ')) return 'ภาคเหนือ';
  if (s.includes('ตะวันออก')) return 'ภาคตะวันออก';
  if (s.includes('ตะวันตก')) return 'ภาคตะวันตก';
  if (s.includes('ใต้')) return 'ภาคใต้';
  return 'ภาคกลาง';
}

export function normalizeHospitalType(raw: string): HospitalContract['hospitalType'] {
  const s = (raw || '').trim().toLowerCase();
  if (s.includes('ศูนย์') || s === 'a' || s.includes('(a)')) return 'รพ.ศูนย์ (A)';
  if (s.includes('ทั่วไป') || s.includes('s/m1') || s === 's' || s === 'm1') return 'รพ.ทั่วไป (S/M1)';
  if (s.includes('สต') || s.includes('เครือข่าย') || s.includes('pcu')) return 'รพ.สต. เครือข่าย';
  return 'รพ.ชุมชน (M2/F)';
}

function computeDaysUntil(expiryIso: string): number {
  if (!expiryIso) return 180;
  const expiryMs = new Date(`${expiryIso}T00:00:00`).getTime();
  if (Number.isNaN(expiryMs)) return 180;
  const now = new Date();
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((expiryMs - todayMs) / (1000 * 60 * 60 * 24));
}

function computeDurationLabel(startIso: string, endIso: string): string {
  if (!startIso || !endIso) return '1 ปี (12 เดือน)';
  const s = new Date(`${startIso}T00:00:00`).getTime();
  const e = new Date(`${endIso}T00:00:00`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return '1 ปี (12 เดือน)';
  const days = Math.round((e - s) / (1000 * 60 * 60 * 24));
  const months = Math.max(1, Math.round(days / 30));
  return months >= 12 ? `${Math.round(months / 12)} ปี (${months} เดือน)` : `${months} เดือน`;
}

function inferFiscalYear(_startIso: string, _endIso: string): '2570' {
  return '2570';
}

export function readExcelWorkbook(
  buffer: ArrayBuffer,
  fileName: string,
  existingHospitals: HospitalContract[],
  sheetNameOverride?: string
): ExcelWorkbookPreview {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetNames = workbook.SheetNames;
  const selectedSheet =
    sheetNameOverride && sheetNames.includes(sheetNameOverride)
      ? sheetNameOverride
      : sheetNames[0] || '';

  if (!selectedSheet) {
    throw new Error('ไม่พบ Sheet ข้อมูลในไฟล์ Excel');
  }

  const sheet = workbook.Sheets[selectedSheet];
  const rawObjects = sheetToRowObjects(sheet);

  // Working copy so duplicate rows within the same Excel merge cleanly by Hcode & Hospital Name
  const workingList: HospitalContract[] = [...existingHospitals];

  const nowThai = new Date().toLocaleDateString('th-TH', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const rows: ParsedExcelHospitalRow[] = rawObjects.map((rawRow, idx) => {
    const normalizedRow: Record<string, unknown> = {};
    Object.entries(rawRow).forEach(([k, v]) => {
      normalizedRow[normalizeHeaderKey(k)] = v;
    });

    const hcodeRaw = toAsciiDigits(getFieldValue(normalizedRow, 'hcode')).trim();
    const hcodeKey = normalizeHcodeKey(hcodeRaw);
    const hospitalNameRaw = getFieldValue(normalizedRow, 'hospitalName').trim();
    const model = getFieldValue(normalizedRow, 'model');
    const province = getFieldValue(normalizedRow, 'province');
    const cusId = getFieldValue(normalizedRow, 'cusId');
    const hospitalTypeRaw = getFieldValue(normalizedRow, 'hospitalType');
    const healthDistrict = getFieldValue(normalizedRow, 'healthDistrict');
    const updateAm = getFieldValue(normalizedRow, 'updateAm');
    const amPhoneRaw = getFieldValue(normalizedRow, 'amPhone');
    const amEmailRaw = getFieldValue(normalizedRow, 'amEmail');
    const addressRaw = getFieldValue(normalizedRow, 'address');
    const subdistrictRaw = getFieldValue(normalizedRow, 'subdistrict');
    const districtRaw = getFieldValue(normalizedRow, 'district');
    const postalCodeRaw = getFieldValue(normalizedRow, 'postalCode');
    const regionRaw = getFieldValue(normalizedRow, 'region');
    const poNumber = getFieldValue(normalizedRow, 'poNumber');
    const memoNumber = getFieldValue(normalizedRow, 'memoNumber');
    const contractNumberRaw = getFieldValue(normalizedRow, 'contractNumber');
    const startDateRaw = getRawCellValue(normalizedRow, 'startDate');
    const endDateRaw = getRawCellValue(normalizedRow, 'endDate');
    const poBudgetRaw = getRawCellValue(normalizedRow, 'poBudget');
    const spentBudgetRaw = getRawCellValue(normalizedRow, 'spentBudget');

    const startDateIso = parseExcelDateToIso(startDateRaw);
    const endDateIso = parseExcelDateToIso(endDateRaw);
    const poBudget = parseBudgetNumber(poBudgetRaw);
    const importedSpent = parseBudgetNumber(spentBudgetRaw);

    const warnings: string[] = [];
    if (!hcodeKey && !hospitalNameRaw) {
      warnings.push('ไม่พบ HCODE และชื่อโรงพยาบาล');
      return {
        rowNumber: idx + 2,
        hcode: hcodeRaw,
        hospitalName: hospitalNameRaw,
        model,
        province,
        cusId,
        hospitalTypeRaw,
        healthDistrict,
        updateAm,
        amPhone: amPhoneRaw,
        amEmail: amEmailRaw,
        address: addressRaw,
        postalCode: postalCodeRaw,
        regionRaw,
        poNumber,
        memoNumber,
        contractNumber: contractNumberRaw,
        isSystemActive: false,
        startDateIso,
        endDateIso,
        poBudget,
        action: 'skip',
        warnings,
        hospital: null,
      };
    }

    if (String(startDateRaw || '').trim() && !startDateIso) {
      warnings.push(`แปลงวันเริ่มต้นไม่ได้ ("${String(startDateRaw)}")`);
    }
    if (String(endDateRaw || '').trim() && !endDateIso) {
      warnings.push(`แปลงวันสิ้นสุดไม่ได้ ("${String(endDateRaw)}")`);
    }

    // Match primarily by HCODE and ชื่อโรงพยาบาล
    const matchedIdx = findMatchingHospitalIndex(hcodeRaw, hospitalNameRaw, workingList);
    const matched = matchedIdx >= 0 ? workingList[matchedIdx] : undefined;
    const isUpdatingExisting = matchedIdx >= 0 && matchedIdx < existingHospitals.length;

    const resolvedHcode = hcodeRaw || matched?.hcode || '-';
    // Preserve exact hospital name as uploaded in Excel
    const resolvedName = hospitalNameRaw || matched?.name || `รหัสสถานพยาบาล ${resolvedHcode}`;
    const resolvedProvince = province || matched?.province || '-';
    const resolvedRegion = regionRaw
      ? normalizeRegion(regionRaw)
      : inferRegionFromProvince(resolvedProvince) || matched?.region || 'ภาคกลาง';
    const resolvedType = hospitalTypeRaw
      ? normalizeHospitalType(hospitalTypeRaw)
      : matched?.hospitalType || 'รพ.ชุมชน (M2/F)';
    const resolvedStart = startDateIso || matched?.contractStartDate || new Date().toISOString().slice(0, 10);
    const resolvedEnd = endDateIso || matched?.contractExpiryDate || '2027-09-30';
    const daysLeft = computeDaysUntil(resolvedEnd);
    const resolvedBillingType: 'annual_budget' | 'monthly_billing' =
      model.toLowerCase().includes('รายเดือน') || model.toLowerCase().includes('monthly')
        ? 'monthly_billing'
        : matched?.contractBillingType || 'annual_budget';
    const resolvedModel = model || matched?.contractCategory || 'ใบสั่งจ้าง (PO)';
    const resolvedPoNumber = poNumber || matched?.documents?.po?.docNumber || '-';
    const resolvedContractNumber =
      contractNumberRaw || matched?.contractNumber || '-';
    const resolvedMemoNumber =
      memoNumber || matched?.documents?.memo?.docNumber || '';
    const resolvedPoAmount =
      poBudget !== null ? poBudget : matched?.poAmount ?? matched?.totalBudget ?? 0;
    const resolvedBudget =
      resolvedBillingType === 'monthly_billing'
        ? 0
        : poBudget !== null
        ? poBudget
        : matched?.totalBudget ?? resolvedPoAmount;
    const resolvedSpent =
      importedSpent !== null ? importedSpent : matched?.spentBudget ?? 0;
    const resolvedRemaining =
      resolvedBillingType === 'monthly_billing' ? 0 : resolvedBudget - resolvedSpent;
    const resolvedSpentPct =
      resolvedBillingType !== 'monthly_billing' && resolvedBudget > 0
        ? Math.round((resolvedSpent / resolvedBudget) * 1000) / 10
        : 0;

    const resolvedMemoDoc = hasValidDocNumber(resolvedMemoNumber)
      ? {
          docNumber: resolvedMemoNumber,
          date: resolvedStart,
          subject: matched?.documents?.memo?.subject || `บันทึกข้อความ (${resolvedName})`,
          department: matched?.documents?.memo?.department || 'ฝ่ายบริหารทั่วไป/งานพัสดุ',
          amount: resolvedPoAmount,
          status: (matched?.documents?.memo?.status || 'อนุมัติแล้ว') as
            | 'อนุมัติแล้ว'
            | 'รอลงนาม'
            | 'อยู่ระหว่างเสนอ',
        }
      : matched?.documents?.memo;

    const hasActiveDocs = hasHospitalActiveDocs({
      contractNumber: resolvedContractNumber,
      documents: {
        po: { docNumber: resolvedPoNumber } as HospitalContract['documents']['po'],
        memo: resolvedMemoDoc,
        contractAgreement: {
          contractNumber: resolvedContractNumber,
        } as HospitalContract['documents']['contractAgreement'],
      } as HospitalContract['documents'],
    });

    const resolvedProcurementDocKind: 'contract' | 'po' | 'memo' =
      hasValidDocNumber(resolvedMemoNumber) &&
      !hasValidDocNumber(resolvedPoNumber) &&
      !hasValidDocNumber(resolvedContractNumber)
        ? 'memo'
        : hasValidDocNumber(resolvedPoNumber) && !hasValidDocNumber(resolvedContractNumber)
        ? 'po'
        : model.toLowerCase().includes('บันทึก')
        ? 'memo'
        : model.toLowerCase().includes('ใบสั่งจ้าง') || model.toLowerCase().includes('po')
        ? 'po'
        : matched?.procurementDocKind || 'contract';

    const resolvedContractStatus: HospitalContract['contractStatus'] = !hasActiveDocs
      ? 'ยังไม่ขึ้นระบบ (Non-Active)'
      : daysLeft <= 0
      ? 'สิ้นสุดสัญญา'
      : daysLeft <= 60
      ? 'ใกล้หมดอายุ'
      : 'มีผลบังคับใช้ (Active)';

    const auditEntry: AuditLogEntry = {
      id: `aud-xlsx-${Date.now()}-${idx}`,
      timestamp: nowThai,
      editorName: 'นำเข้าจาก Excel (.xlsx)',
      editorRole: 'Admin ส่วนกลาง',
      action: 'นำเข้าข้อมูลจาก Excel',
      changesSummary: matched
        ? `อัปเดตทะเบียน รพ. (${resolvedHcode} · ${resolvedName}) จากไฟล์ ${fileName}`
        : `เพิ่มทะเบียนโรงพยาบาลใหม่ (${resolvedHcode} · ${resolvedName}) จากไฟล์ ${fileName}`,
    };

    const generatedId = hcodeKey
      ? `hosp-hc-${hcodeKey.replace(/[^a-z0-9_-]/g, '_')}`
      : `hosp-xlsx-${Date.now()}-${idx}`;

    const baseHospital: HospitalContract = matched
      ? {
          ...matched,
          hcode: resolvedHcode,
          cusCode: cusId || matched.cusCode,
          name: resolvedName,
          contractCategory: resolvedModel,
          contractBillingType: resolvedBillingType,
          procurementDocKind: resolvedProcurementDocKind,
          fiscalYear: inferFiscalYear(resolvedStart, resolvedEnd),
          province: resolvedProvince,
          hospitalType: resolvedType,
          healthDistrict: healthDistrict || matched.healthDistrict,
          amName: updateAm || matched.amName,
          amPhone: amPhoneRaw || matched.amPhone,
          amEmail: amEmailRaw || matched.amEmail,
          region: resolvedRegion,
          contractNumber: resolvedContractNumber,
          contractStartDate: resolvedStart,
          contractExpiryDate: resolvedEnd,
          contractDuration: computeDurationLabel(resolvedStart, resolvedEnd),
          daysUntilExpiry: daysLeft,
          contractStatus: resolvedContractStatus,
          serviceUsageStatus: hasActiveDocs ? 'active' : 'non_active',
          totalBudget: resolvedBudget,
          spentBudget: resolvedSpent,
          poAmount: resolvedPoAmount,
          remainingBudget: resolvedRemaining,
          spentPercent: resolvedSpentPct,
          lastUpdated: nowThai,
          address: {
            ...matched.address,
            fullAddress: addressRaw || matched.address.fullAddress,
            subdistrict: subdistrictRaw || matched.address.subdistrict,
            district: districtRaw || matched.address.district,
            province: resolvedProvince,
            postalCode: postalCodeRaw || matched.address.postalCode,
          },
          documents: {
            ...matched.documents,
            qt: {
              ...matched.documents.qt,
              amount: resolvedPoAmount,
            },
            po: {
              ...matched.documents.po,
              docNumber: resolvedPoNumber,
              amount: resolvedPoAmount,
              date: resolvedStart,
            },
            contractAgreement: {
              ...matched.documents.contractAgreement,
              contractNumber: resolvedContractNumber,
              effectiveStartDate: resolvedStart,
              effectiveEndDate: resolvedEnd,
            },
            ...(resolvedMemoDoc ? { memo: resolvedMemoDoc } : {}),
          },
          auditLogs: [auditEntry, ...(matched.auditLogs || [])],
        }
      : {
          id: generatedId,
          hcode: resolvedHcode,
          cusCode: cusId || (hcodeKey ? `CUS-${resolvedHcode}` : '-'),
          contractNumber: resolvedContractNumber,
          name: resolvedName,
          hospitalType: resolvedType,
          healthDistrict: healthDistrict || undefined,
          contractCategory: resolvedModel,
          contractBillingType: resolvedBillingType,
          procurementDocKind: resolvedProcurementDocKind,
          fiscalYear: inferFiscalYear(resolvedStart, resolvedEnd),
          contractStartDate: resolvedStart,
          contractExpiryDate: resolvedEnd,
          contractDuration: computeDurationLabel(resolvedStart, resolvedEnd),
          daysUntilExpiry: daysLeft,
          contractStatus: resolvedContractStatus,
          serviceUsageStatus: hasActiveDocs ? 'active' : 'non_active',
          province: resolvedProvince,
          region: resolvedRegion,
          address: {
            fullAddress: addressRaw || (resolvedProvince !== '-' ? `จังหวัด${resolvedProvince}` : '-'),
            subdistrict: subdistrictRaw || '-',
            district: districtRaw || '-',
            province: resolvedProvince,
            postalCode: postalCodeRaw || '-',
          },
          hospitalPhone: '-',
          hospitalDirector: `ผู้อำนวยการ ${resolvedName}`,
          hospitalCoordinator: '-',
          totalBudget: resolvedBudget,
          spentBudget: resolvedSpent,
          remainingBudget: resolvedRemaining,
          spentPercent: resolvedSpentPct,
          poAmount: resolvedPoAmount,
          dailyBurnRate: 0,
          estimatedRunoutDays: Math.max(0, daysLeft),
          amName: updateAm || '-',
          amPhone: amPhoneRaw || '-',
          amEmail: amEmailRaw || '-',
          statusRisk:
            resolvedBillingType !== 'monthly_billing' && resolvedRemaining < 0
              ? 'over_budget'
              : daysLeft <= 30 || resolvedSpentPct >= 90
              ? 'critical'
              : daysLeft <= 60 || resolvedSpentPct >= 80
              ? 'warning'
              : 'normal',
          legalStatus: 'ปกติ (สมบูรณ์)',
          stampDutyStatus: 'รอชำระอากร',
          monthlyTransactions: 0,
          monthlyBillings: [],
          lastUpdated: nowThai,
          documents: {
            qt: {
              docNumber: '-',
              date: resolvedStart,
              amount: resolvedPoAmount,
              title: `ใบเสนอราคาค่าขนส่งเวชภัณฑ์ (${resolvedName})`,
              status: 'อนุมัติแล้ว',
              approvedBy: 'ส่วนกลาง',
              itemsCount: 0,
              unitPricePerTrip: 40,
            },
            po: {
              docNumber: resolvedPoNumber,
              date: resolvedStart,
              amount: resolvedPoAmount,
              title: `ใบสั่งจ้าง (${resolvedModel})`,
              status: 'ออกใบสั่งซื้อแล้ว',
              disbursementPeriod: 'รายเดือน',
              paymentTerms: 'เครดิต 30 วัน',
            },
            tor: {
              docNumber: '-',
              version: 'v1.0',
              effectiveDate: resolvedStart,
              scopeSummary: 'บริการจัดส่งยาและเวชภัณฑ์ถึงบ้านผู้ป่วย (Health Rider)',
              serviceRadiusKm: 15,
              slaHours: 4,
              penaltyPerLateHour: 0,
            },
            contractAgreement: {
              contractNumber: resolvedContractNumber,
              signedDate: resolvedStart,
              effectiveStartDate: resolvedStart,
              effectiveEndDate: resolvedEnd,
              stampDutyNumber: '-',
            },
            ...(resolvedMemoDoc ? { memo: resolvedMemoDoc } : {}),
          },
          attachedFiles: [],
          auditLogs: [auditEntry],
        };

    const enriched = enrichHospitalAnalytics(baseHospital, idx);
    if (matchedIdx >= 0) {
      workingList[matchedIdx] = enriched;
    } else {
      workingList.push(enriched);
    }

    return {
      rowNumber: idx + 2,
      hcode: baseHospital.hcode,
      hospitalName: baseHospital.name,
      model: resolvedModel,
      province: resolvedProvince,
      cusId: baseHospital.cusCode,
      hospitalTypeRaw: resolvedType,
      healthDistrict: baseHospital.healthDistrict || '-',
      updateAm: baseHospital.amName,
      amPhone: baseHospital.amPhone || '-',
      amEmail: baseHospital.amEmail || '-',
      address: baseHospital.address?.fullAddress || '-',
      postalCode: baseHospital.address?.postalCode || '-',
      regionRaw: resolvedRegion,
      poNumber: resolvedPoNumber,
      memoNumber: resolvedMemoDoc?.docNumber || '-',
      contractNumber: resolvedContractNumber,
      isSystemActive: hasActiveDocs,
      startDateIso: resolvedStart,
      endDateIso: resolvedEnd,
      poBudget: resolvedPoAmount,
      action: isUpdatingExisting ? 'update' : 'create',
      matchedHospitalId: matched?.id,
      warnings,
      hospital: enriched,
    };
  });

  return {
    fileName,
    sheetNames,
    selectedSheet,
    rows,
    createCount: rows.filter((r) => r.action === 'create').length,
    updateCount: rows.filter((r) => r.action === 'update').length,
    skipCount: rows.filter((r) => r.action === 'skip').length,
  };
}

export function downloadHospitalExcelTemplate(): void {
  const sampleRows = [
    {
      HCODE: '11079',
      'ชื่อโรงพยาบาล': 'โรงพยาบาลเขาวง',
      Model: 'ใบสั่งจ้างรายปี',
      'จังหวัด': 'กาฬสินธุ์',
      'CUS-ID': 'CUS-11079',
      'ประเภทโรงพยาบาล': 'รพ.ชุมชน (M2/F)',
      'เขตโรงพยาบาล': 'เขต 7',
      'Update AM': 'คุณสมชาย ใจดี (ทีมอีสาน)',
      'ภาค': 'ภาคตะวันออกเฉียงเหนือ',
      'ใบสั่งจ้างเลขที่': 'PO-2570-0118',
      'บันทึกข้อความ': '',
      'เลขที่สัญญา': 'CNT-2570-0118',
      'วันเริ่มต้นสัญญา': '2026-10-01',
      'วันสิ้นสุดสัญญา': '2027-09-30',
      'วงเงินในใบสั่งจ้าง': 500000,
      'ที่อยู่ รพ.': '165 หมู่ 5 ตำบลคุ้มเก่า อำเภอเขาวง จังหวัดกาฬสินธุ์',
      'รหัสไปรษณีย์': '46160',
      'Email ผู้รับผิดชอบ': 'somchai.am@company.com',
      'เบอร์ผู้รับผิดชอบ': '081-234-5678',
    },
    {
      HCODE: '10670',
      'ชื่อโรงพยาบาล': 'โรงพยาบาลนครพิงค์',
      Model: 'สัญญาจ้างรายปี',
      'จังหวัด': 'เชียงใหม่',
      'CUS-ID': 'CUS-10670',
      'ประเภทโรงพยาบาล': 'รพ.ศูนย์ (A)',
      'เขตโรงพยาบาล': 'เขต 1',
      'Update AM': 'คุณวิภา รักบริการ (ทีมเหนือ)',
      'ภาค': 'ภาคเหนือ',
      'ใบสั่งจ้างเลขที่': '',
      'บันทึกข้อความ': 'บค.0032/2570',
      'เลขที่สัญญา': '',
      'วันเริ่มต้นสัญญา': '2026-11-01',
      'วันสิ้นสุดสัญญา': '2027-10-31',
      'วงเงินในใบสั่งจ้าง': 1200000,
      'ที่อยู่ รพ.': '159 หมู่ 10 ตำบลดอนแก้ว อำเภอแม่ริม จังหวัดเชียงใหม่',
      'รหัสไปรษณีย์': '50180',
      'Email ผู้รับผิดชอบ': 'wipa.am@company.com',
      'เบอร์ผู้รับผิดชอบ': '089-876-5432',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...HOSPITAL_EXCEL_COLUMNS],
  });
  worksheet['!cols'] = [
    { wch: 10 },
    { wch: 28 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
    { wch: 20 },
    { wch: 14 },
    { wch: 24 },
    { wch: 24 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 42 },
    { wch: 14 },
    { wch: 26 },
    { wch: 16 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'ทะเบียนโรงพยาบาล');
  XLSX.writeFile(workbook, 'HealthRider_Hospital_Import_Template.xlsx');
}

export function exportHospitalsToXlsx(hospitals: HospitalContract[], filePrefix: string): void {
  const rows = hospitals.map((h) => ({
    HCODE: h.hcode,
    'ชื่อโรงพยาบาล': h.name,
    Model: h.contractCategory,
    'จังหวัด': h.province,
    'CUS-ID': h.cusCode,
    'ประเภทโรงพยาบาล': h.hospitalType,
    'เขตโรงพยาบาล': h.healthDistrict || '-',
    'Update AM': h.amName,
    'ภาค': h.region,
    'ใบสั่งจ้างเลขที่': h.documents?.po?.docNumber || '-',
    'บันทึกข้อความ': h.documents?.memo?.docNumber || '-',
    'เลขที่สัญญา': h.contractNumber || '-',
    'วันเริ่มต้นสัญญา': h.contractStartDate,
    'วันสิ้นสุดสัญญา': h.contractExpiryDate,
    'วงเงินในใบสั่งจ้าง': h.poAmount || h.totalBudget,
    'ที่อยู่ รพ.': h.address?.fullAddress || '-',
    'รหัสไปรษณีย์': h.address?.postalCode || '-',
    'Email ผู้รับผิดชอบ': h.amEmail || '-',
    'เบอร์ผู้รับผิดชอบ': h.amPhone || '-',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows, {
    header: [...HOSPITAL_EXCEL_COLUMNS],
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'ทะเบียนโรงพยาบาล');
  XLSX.writeFile(workbook, `${filePrefix}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
