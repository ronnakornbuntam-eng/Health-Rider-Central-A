import * as XLSX from 'xlsx';
import {
  HospitalContract,
  AuditLogEntry,
  enrichHospitalAnalytics,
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

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-./()]+/g, '');
}

const HEADER_ALIASES: Record<string, string[]> = {
  hcode: ['hcode', 'รหัสสถานพยาบาล', 'รพcode', 'รหัสhcode'],
  hospitalName: ['ชื่อโรงพยาบาล', 'hospitalname', 'โรงพยาบาล', 'สถานพยาบาล', 'name'],
  model: ['model', 'รูปแบบสัญญา', 'ประเภทสัญญา', 'โมเดล'],
  province: ['จังหวัด', 'province'],
  cusId: ['cusid', 'cuscode', 'รหัสcus', 'รหัสลูกค้า'],
  hospitalType: ['ประเภทโรงพยาบาล', 'ประเภทสถานพยาบาล', 'hospitaltype', 'ระดับรพ'],
  healthDistrict: ['เขตโรงพยาบาล', 'เขตสุขภาพ', 'เขตบริการสุขภาพ', 'healthdistrict', 'zone'],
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
  poNumber: ['ใบสั่งจ้างเลขที่', 'เลขที่ใบสั่งจ้าง', 'po', 'ponumber', 'contractno', 'เลขที่สัญญา'],
  startDate: ['วันเริ่มต้นสัญญา', 'วันที่เริ่มสัญญา', 'วันเริ่มสัญญา', 'startdate', 'contractstartdate'],
  endDate: ['วันสิ้นสุดสัญญา', 'วันหมดอายุ', 'วันหมดอายุสัญญา', 'enddate', 'expirydate', 'contractexpirydate'],
  poBudget: ['วงเงินในใบสั่งจ้าง', 'วงเงินใบสั่งจ้าง', 'วงเงินสัญญา', 'วงเงิน', 'งบประมาณ', 'totalbudget', 'pobudget', 'budget'],
  spentBudget: ['ยอดใช้ไปแล้ว', 'ใช้ไปแล้ว', 'ใช้ไปสะสม', 'เบิกจ่ายแล้ว', 'ยอดวางบิลสะสม', 'spentbudget', 'spent'],
};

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
    // 2-digit Thai Buddhist year (e.g., 68 -> 2568 -> 2025) or CE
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

  const str = String(raw).trim();
  if (!str || str === '-') return '';

  // Numeric serial passed as string
  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const parsed = XLSX.SSF.parse_date_code(Number(str));
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const y = normalizeYear(parsed.y);
      return `${y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const ymd = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymd) {
    const y = normalizeYear(Number(ymd[1]));
    const m = Number(ymd[2]);
    const d = Number(ymd[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = normalizeYear(Number(dmy[3]));
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  // Thai text date: e.g. "1 ต.ค. 2569" or "1 ตุลาคม 69"
  const thaiMatch = str.match(/^(\d{1,2})\s+([^\s\d]+)\s+(\d{2,4})$/);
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
  const cleaned = String(raw)
    .replace(/บาท|THB|฿|,|\s/gi, '')
    .trim();
  if (!cleaned || cleaned === '-') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : null;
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
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  // Build quick lookup maps for existing hospitals
  const byHcode = new Map<string, HospitalContract>();
  const byCusId = new Map<string, HospitalContract>();
  const byName = new Map<string, HospitalContract>();

  existingHospitals.forEach((h) => {
    const hc = (h.hcode || '').trim().toLowerCase();
    const cus = (h.cusCode || '').trim().toLowerCase();
    const nm = (h.name || '').replace(/^(?:โรงพยาบาล|รพ\.)\s*/u, '').trim().toLowerCase();
    if (hc) byHcode.set(hc, h);
    if (cus) byCusId.set(cus, h);
    if (nm) byName.set(nm, h);
  });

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

    const hcode = getFieldValue(normalizedRow, 'hcode');
    const hospitalName = getFieldValue(normalizedRow, 'hospitalName');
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
    const startDateRaw = getRawCellValue(normalizedRow, 'startDate');
    const endDateRaw = getRawCellValue(normalizedRow, 'endDate');
    const poBudgetRaw = getRawCellValue(normalizedRow, 'poBudget');
    const spentBudgetRaw = getRawCellValue(normalizedRow, 'spentBudget');

    const startDateIso = parseExcelDateToIso(startDateRaw);
    const endDateIso = parseExcelDateToIso(endDateRaw);
    const poBudget = parseBudgetNumber(poBudgetRaw);
    const importedSpent = parseBudgetNumber(spentBudgetRaw);

    const warnings: string[] = [];
    if (!hcode && !hospitalName) {
      warnings.push('ไม่พบ HCODE และชื่อโรงพยาบาล');
      return {
        rowNumber: idx + 2,
        hcode,
        hospitalName,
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

    const strippedName = hospitalName.replace(/^(?:โรงพยาบาล|รพ\.)\s*/u, '').trim().toLowerCase();
    const matched =
      (hcode && byHcode.get(hcode.toLowerCase())) ||
      (cusId && byCusId.get(cusId.toLowerCase())) ||
      (strippedName && byName.get(strippedName)) ||
      undefined;

    const resolvedName = hospitalName
      ? hospitalName.startsWith('โรงพยาบาล') || hospitalName.startsWith('รพ.')
        ? hospitalName
        : `โรงพยาบาล${hospitalName}`
      : matched?.name || `โรงพยาบาล (${hcode})`;

    const resolvedRegion = regionRaw ? normalizeRegion(regionRaw) : matched?.region || 'ภาคกลาง';
    const resolvedType = hospitalTypeRaw
      ? normalizeHospitalType(hospitalTypeRaw)
      : matched?.hospitalType || 'รพ.ชุมชน (M2/F)';
    const resolvedProvince = province || matched?.province || '-';
    const resolvedStart = startDateIso || matched?.contractStartDate || new Date().toISOString().slice(0, 10);
    const resolvedEnd = endDateIso || matched?.contractExpiryDate || '2027-09-30';
    const daysLeft = computeDaysUntil(resolvedEnd);
    const resolvedBillingType: 'annual_budget' | 'monthly_billing' =
      model.toLowerCase().includes('รายเดือน') || model.toLowerCase().includes('monthly')
        ? 'monthly_billing'
        : matched?.contractBillingType || 'annual_budget';
    const resolvedModel = model || matched?.contractCategory || 'ใบสั่งจ้าง (PO)';
    const resolvedPoNumber = poNumber || matched?.documents?.po?.docNumber || matched?.contractNumber || '-';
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

    const resolvedContractStatus: HospitalContract['contractStatus'] =
      daysLeft <= 0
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
        ? `อัปเดตทะเบียน รพ. และใบสั่งจ้างจากไฟล์ ${fileName}`
        : `เพิ่มทะเบียนโรงพยาบาลใหม่จากไฟล์ ${fileName}`,
    };

    const baseHospital: HospitalContract = matched
      ? {
          ...matched,
          hcode: hcode || matched.hcode,
          cusCode: cusId || matched.cusCode,
          name: resolvedName,
          contractCategory: resolvedModel,
          contractBillingType: resolvedBillingType,
          fiscalYear: inferFiscalYear(resolvedStart, resolvedEnd),
          province: resolvedProvince,
          hospitalType: resolvedType,
          healthDistrict: healthDistrict || matched.healthDistrict,
          amName: updateAm || matched.amName,
          amPhone: amPhoneRaw || matched.amPhone,
          amEmail: amEmailRaw || matched.amEmail,
          region: resolvedRegion,
          contractNumber:
            poNumber && (matched.contractNumber === '-' || !matched.contractNumber)
              ? poNumber
              : poNumber || matched.contractNumber,
          contractStartDate: resolvedStart,
          contractExpiryDate: resolvedEnd,
          contractDuration: computeDurationLabel(resolvedStart, resolvedEnd),
          daysUntilExpiry: daysLeft,
          contractStatus: resolvedContractStatus,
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
              contractNumber: resolvedPoNumber !== '-' ? resolvedPoNumber : matched.documents.contractAgreement.contractNumber,
              effectiveStartDate: resolvedStart,
              effectiveEndDate: resolvedEnd,
            },
          },
          auditLogs: [auditEntry, ...(matched.auditLogs || [])],
        }
      : {
          id: `hosp-xlsx-${Date.now()}-${idx}`,
          hcode: hcode || String(10000 + idx),
          cusCode: cusId || `CUS-${hcode || idx + 1}`,
          contractNumber: resolvedPoNumber,
          name: resolvedName,
          hospitalType: resolvedType,
          healthDistrict: healthDistrict || undefined,
          contractCategory: resolvedModel,
          contractBillingType: resolvedBillingType,
          fiscalYear: inferFiscalYear(resolvedStart, resolvedEnd),
          procurementDocKind: 'po',
          contractStartDate: resolvedStart,
          contractExpiryDate: resolvedEnd,
          contractDuration: computeDurationLabel(resolvedStart, resolvedEnd),
          daysUntilExpiry: daysLeft,
          contractStatus: resolvedContractStatus,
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
          amName: updateAm || 'ส่วนกลาง',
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
              contractNumber: resolvedPoNumber,
              signedDate: resolvedStart,
              effectiveStartDate: resolvedStart,
              effectiveEndDate: resolvedEnd,
              stampDutyNumber: '-',
            },
          },
          attachedFiles: [],
          auditLogs: [auditEntry],
        };

    const enriched = enrichHospitalAnalytics(baseHospital, idx);
    // Update maps so subsequent duplicate rows in the same Excel file merge cleanly
    if (enriched.hcode) byHcode.set(enriched.hcode.trim().toLowerCase(), enriched);
    if (enriched.cusCode) byCusId.set(enriched.cusCode.trim().toLowerCase(), enriched);
    const enrichedStripped = enriched.name.replace(/^(?:โรงพยาบาล|รพ\.)\s*/u, '').trim().toLowerCase();
    if (enrichedStripped) byName.set(enrichedStripped, enriched);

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
      startDateIso: resolvedStart,
      endDateIso: resolvedEnd,
      poBudget: resolvedPoAmount,
      action: matched ? 'update' : 'create',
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
      'ใบสั่งจ้างเลขที่': 'PO-2570-0245',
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
    'ใบสั่งจ้างเลขที่': h.documents?.po?.docNumber || h.contractNumber,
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
