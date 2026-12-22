import React, { useState, useRef } from 'react';
import {
  X,
  FileSpreadsheet,
  Download,
  UploadCloud,
  CheckCircle2,
  FileCheck,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { HospitalContract, isHospitalActiveOnSystem } from '../data/contractsData';
import { formatFirestoreErrorThai } from '../firebase';
import {
  HOSPITAL_EXCEL_COLUMNS,
  ExcelWorkbookPreview,
  readExcelWorkbook,
  downloadHospitalExcelTemplate,
  exportHospitalsToXlsx,
} from '../utils/excelHospitalImport';

interface ExcelModalProps {
  mode: 'import' | 'export';
  hospitals: HospitalContract[];
  onClose: () => void;
  onImportHospitals: (importedHospitals: HospitalContract[]) => Promise<void> | void;
}

export const ExcelModal: React.FC<ExcelModalProps> = ({
  mode,
  hospitals,
  onClose,
  onImportHospitals,
}) => {
  const [activeTab, setActiveTab] = useState<'import' | 'export'>(mode);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [isSavingImport, setIsSavingImport] = useState<boolean>(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [workbookBuffer, setWorkbookBuffer] = useState<ArrayBuffer | null>(null);
  const [preview, setPreview] = useState<ExcelWorkbookPreview | null>(null);
  const [importDoneSummary, setImportDoneSummary] = useState<{
    created: number;
    updated: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setParseError('รองรับเฉพาะไฟล์ .xlsx, .xls หรือ .csv เท่านั้น');
      return;
    }

    setParseError(null);
    setImportDoneSummary(null);
    setIsParsing(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = readExcelWorkbook(buffer, file.name, hospitals);
      if (parsed.rows.length === 0) {
        setParseError('ไม่พบแถวข้อมูลในไฟล์ Excel กรุณาตรวจสอบว่ามีหัวตารางและข้อมูลอย่างน้อย 1 แถว');
        setPreview(null);
        setWorkbookBuffer(null);
      } else {
        setWorkbookBuffer(buffer);
        setPreview(parsed);
      }
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ Excel ได้ กรุณาตรวจสอบรูปแบบไฟล์'
      );
      setPreview(null);
      setWorkbookBuffer(null);
    } finally {
      setIsParsing(false);
    }
  };

  const handleChangeSheet = (sheetName: string) => {
    if (!workbookBuffer || !preview) return;
    try {
      setParseError(null);
      const parsed = readExcelWorkbook(workbookBuffer, preview.fileName, hospitals, sheetName);
      setPreview(parsed);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'ไม่สามารถสลับ Sheet ได้');
    }
  };

  const handleConfirmImport = async () => {
    if (!preview || isSavingImport) return;
    const validHospitals = preview.rows
      .filter((r) => r.action !== 'skip' && r.hospital !== null)
      .map((r) => r.hospital as HospitalContract);

    if (validHospitals.length === 0) {
      setParseError('ไม่มีแถวข้อมูลที่สมบูรณ์สำหรับนำเข้า');
      return;
    }

    setParseError(null);
    setIsSavingImport(true);
    try {
      await onImportHospitals(validHospitals);
      setImportDoneSummary({
        created: preview.createCount,
        updated: preview.updateCount,
      });
    } catch (err) {
      setParseError(formatFirestoreErrorThai(err));
    } finally {
      setIsSavingImport(false);
    }
  };

  const handleResetImport = () => {
    setPreview(null);
    setWorkbookBuffer(null);
    setParseError(null);
    setImportDoneSummary(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Export CSV fallback (UTF-8 BOM)
  const handleExportCSV = (dataType: 'hospitals' | 'regions' | 'watchlist') => {
    let csvContent = '\uFEFF';

    if (dataType === 'regions') {
      csvContent += 'ภูมิภาค,จำนวนรพ,จำนวนสัญญา,อัตราการใช้วงเงิน(%),เกินวงเงิน,ใกล้หมดอายุ\n';
      const regions: HospitalContract['region'][] = [
        'ภาคกลาง',
        'ภาคเหนือ',
        'ภาคตะวันออกเฉียงเหนือ',
        'ภาคตะวันออก',
        'ภาคตะวันตก',
        'ภาคใต้',
      ];
      regions.forEach((regName) => {
        const regList = hospitals.filter((h) => h.region === regName);
        const totalB = regList.reduce((s, h) => s + (h.totalBudget || 0), 0);
        const totalS = regList.reduce((s, h) => s + (h.spentBudget || 0), 0);
        const util = totalB > 0 ? Math.round((totalS / totalB) * 1000) / 10 : 0;
        const overCnt = regList.filter((h) => h.spentPercent >= 100).length;
        const expCnt = regList.filter((h) => h.daysUntilExpiry <= 60).length;
        csvContent += `"${regName}",${regList.length},${regList.length},${util},${overCnt},${expCnt}\n`;
      });
    } else {
      csvContent +=
        'HCODE,ชื่อโรงพยาบาล,Model,จังหวัด,CUS-ID,ประเภทโรงพยาบาล,เขตโรงพยาบาล,Update AM,ภาค,ใบสั่งจ้างเลขที่,บันทึกข้อความ,เลขที่สัญญา,สถานะขึ้นระบบ,วันเริ่มต้นสัญญา,วันสิ้นสุดสัญญา,วงเงินในใบสั่งจ้าง,ที่อยู่ รพ.,รหัสไปรษณีย์,Email ผู้รับผิดชอบ,เบอร์ผู้รับผิดชอบ\n';
      const list =
        dataType === 'watchlist'
          ? hospitals.filter((h) => h.spentPercent >= 80 || h.daysUntilExpiry <= 60)
          : hospitals;

      list.forEach((h) => {
        const sysStatus = isHospitalActiveOnSystem(h)
          ? 'Active (ขึ้นระบบ)'
          : h.contractStatus === 'ยกเลิกบริการ'
          ? 'ยกเลิกบริการ'
          : 'Non-Active (ยังไม่ขึ้นระบบ)';
        csvContent += `"${h.hcode}","${h.name}","${h.contractCategory}","${h.province}","${h.cusCode}","${h.hospitalType}","${h.healthDistrict || '-'}","${h.amName}","${h.region}","${h.documents?.po?.docNumber || '-'}","${h.documents?.memo?.docNumber || '-'}","${h.contractNumber || '-'}","${sysStatus}","${h.contractStartDate}","${h.contractExpiryDate}",${h.poAmount || h.totalBudget},"${h.address?.fullAddress || '-'}","${h.address?.postalCode || '-'}","${h.amEmail || '-'}","${h.amPhone || '-'}"\n`;
      });
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `HospitalContracts_${dataType}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 bg-white border-b border-slate-200 text-slate-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                นำเข้า / ส่งออกทะเบียนโรงพยาบาลและสัญญา (.xlsx / .csv)
              </h3>
              <p className="text-[11px] text-slate-500">
                รองรับการเพิ่มโรงพยาบาลใหม่และอัปเดตข้อมูลเดิมอัตโนมัติด้วย HCODE และชื่อโรงพยาบาลเป็นหลัก
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switch */}
        <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`flex-1 py-3 text-center border-b-2 transition-all cursor-pointer ${
              activeTab === 'import'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'text-slate-600 hover:text-slate-900 border-transparent'
            }`}
          >
            นำเข้าไฟล์ Excel (.xlsx / .xls / .csv)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`flex-1 py-3 text-center border-b-2 transition-all cursor-pointer ${
              activeTab === 'export'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'text-slate-600 hover:text-slate-900 border-transparent'
            }`}
          >
            ส่งออกข้อมูล Excel (.xlsx / .csv)
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {activeTab === 'import' ? (
            <div className="space-y-4">
              {importDoneSummary ? (
                <div className="py-10 text-center space-y-3">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h4 className="font-bold text-slate-900 text-base">
                    นำเข้าและบันทึกข้อมูลถาวรสำเร็จ!
                  </h4>
                  <p className="text-slate-600 text-xs">
                    เพิ่มโรงพยาบาลใหม่{' '}
                    <strong className="text-emerald-700">{importDoneSummary.created}</strong> แห่ง
                    {' · '}
                    อัปเดตข้อมูลเดิม{' '}
                    <strong className="text-teal-700">{importDoneSummary.updated}</strong> แห่ง
                  </p>
                  <p className="text-[11px] text-emerald-700 font-medium">
                    ข้อมูลถูกบันทึกเข้าสู่ระบบเรียบร้อยแล้ว เมื่อเปิดเว็บใหม่ข้อมูลจะยังคงอยู่ไม่เปลี่ยนแปลง
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleResetImport}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                    >
                      นำเข้าไฟล์อื่นเพิ่ม
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold cursor-pointer"
                    >
                      เสร็จสิ้นและดูทะเบียน
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Hidden file input */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFile(f);
                    }}
                  />

                  {!preview ? (
                    <>
                      {/* Dropzone */}
                      <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDragging(true);
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDragging(false);
                          const f = e.dataTransfer.files?.[0];
                          if (f) void handleFile(f);
                        }}
                        className={`border-2 border-dashed p-7 rounded-xl text-center cursor-pointer transition-colors space-y-2.5 ${
                          isDragging
                            ? 'border-teal-600 bg-teal-50/70'
                            : 'border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50/70'
                        }`}
                      >
                        {isParsing ? (
                          <Loader2 className="w-8 h-8 text-teal-700 mx-auto animate-spin" />
                        ) : (
                          <UploadCloud className="w-8 h-8 text-emerald-600 mx-auto" />
                        )}
                        <div>
                          <span className="font-bold text-slate-800 block text-sm">
                            {isParsing
                              ? 'กำลังอ่านไฟล์ Excel...'
                              : 'คลิกเพื่อเลือกไฟล์ หรือลากไฟล์ Excel (.xlsx, .xls, .csv) มาวางที่นี่'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            รองรับทั้งวันที่ พ.ศ./ค.ศ. และเลขทศนิยม/ลูกน้ำในช่องวงเงิน
                          </span>
                        </div>
                      </div>

                      {/* Supported 17-Column Spec + Download Template */}
                      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="font-bold text-slate-800 flex items-center gap-1.5">
                            <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>โครงสร้าง {HOSPITAL_EXCEL_COLUMNS.length} คอลัมน์มาตรฐาน (รวมที่อยู่ รพ., ผู้รับผิดชอบ และ Email)</span>
                          </div>
                          <button
                            type="button"
                            onClick={downloadHospitalExcelTemplate}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-600 bg-white hover:bg-teal-50 text-teal-800 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>ดาวน์โหลดไฟล์ตัวอย่าง (.xlsx)</span>
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {HOSPITAL_EXCEL_COLUMNS.map((col, i) => (
                            <span
                              key={col}
                              className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                                i >= 13
                                  ? 'bg-teal-50 border-teal-200 text-teal-900 font-semibold'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              {i + 1}. {col}
                            </span>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    /* Parsed Preview */
                    <div className="space-y-3">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span className="font-bold text-slate-900 truncate">
                            {preview.fileName}
                          </span>
                          {preview.sheetNames.length > 1 && (
                            <select
                              value={preview.selectedSheet}
                              onChange={(e) => handleChangeSheet(e.target.value)}
                              className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded-md text-slate-700"
                            >
                              {preview.sheetNames.map((s) => (
                                <option key={s} value={s}>
                                  Sheet: {s}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleResetImport}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer shrink-0"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>เลือกไฟล์ใหม่</span>
                        </button>
                      </div>

                      {/* Summary Counters */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
                          <span className="text-[11px] text-slate-500 block">อ่านได้ทั้งหมด</span>
                          <strong className="text-base font-mono text-slate-900 tabular-nums">
                            {preview.rows.length} แถว
                          </strong>
                        </div>
                        <div className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50/60">
                          <span className="text-[11px] text-emerald-800 block">เพิ่มโรงพยาบาลใหม่</span>
                          <strong className="text-base font-mono text-emerald-700 tabular-nums">
                            {preview.createCount} แห่ง
                          </strong>
                        </div>
                        <div className="p-2.5 rounded-lg border border-teal-200 bg-teal-50/60">
                          <span className="text-[11px] text-teal-800 block">อัปเดตข้อมูลเดิม</span>
                          <strong className="text-base font-mono text-teal-700 tabular-nums">
                            {preview.updateCount} แห่ง
                          </strong>
                        </div>
                        <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                          <span className="text-[11px] text-slate-500 block">แถวที่ข้าม</span>
                          <strong className="text-base font-mono text-slate-700 tabular-nums">
                            {preview.skipCount} แถว
                          </strong>
                        </div>
                      </div>

                      {/* Preview Table */}
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <div className="max-h-72 overflow-auto">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10 border-b border-slate-200">
                              <tr>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">สถานะ</th>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">HCODE</th>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">ชื่อโรงพยาบาล</th>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">ที่อยู่ รพ.</th>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">ผู้รับผิดชอบ / Email</th>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">Model</th>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">จังหวัด / ภาค</th>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">ใบสั่งจ้าง / บันทึก / เลขที่สัญญา</th>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">สถานะขึ้นระบบ</th>
                                <th className="py-2 px-2.5 font-semibold whitespace-nowrap">เริ่ม - สิ้นสุด</th>
                                <th className="py-2 px-2.5 font-semibold text-right whitespace-nowrap">วงเงิน</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                              {preview.rows.slice(0, 150).map((row) => (
                                <tr key={row.rowNumber} className="hover:bg-slate-50">
                                  <td className="py-2 px-2.5 whitespace-nowrap">
                                    {row.action === 'create' ? (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                                        เพิ่มใหม่
                                      </span>
                                    ) : row.action === 'update' ? (
                                      <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-semibold">
                                        อัปเดต
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
                                        ข้าม
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-2.5 font-mono text-slate-700 whitespace-nowrap">
                                    {row.hcode || '-'}
                                  </td>
                                  <td className="py-2 px-2.5 font-semibold text-slate-900 max-w-[170px] truncate">
                                    {row.hospitalName || '-'}
                                    {row.warnings.length > 0 && (
                                      <span className="block text-[10px] font-normal text-amber-700">
                                        {row.warnings.join(', ')}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-2.5 text-slate-600 max-w-[180px] truncate" title={row.address}>
                                    <span>{row.address || '-'}</span>
                                    {row.postalCode && row.postalCode !== '-' && (
                                      <span className="ml-1 font-mono text-teal-700">{row.postalCode}</span>
                                    )}
                                  </td>
                                  <td className="py-2 px-2.5 text-slate-700 max-w-[170px]">
                                    <div className="font-medium text-slate-900 truncate">{row.updateAm || '-'}</div>
                                    <div className="text-[10px] font-mono text-slate-500 truncate">
                                      {row.amEmail && row.amEmail !== '-' ? row.amEmail : '-'}
                                    </div>
                                  </td>
                                  <td className="py-2 px-2.5 text-slate-700 whitespace-nowrap">
                                    {row.model || '-'}
                                  </td>
                                  <td className="py-2 px-2.5 text-slate-600 whitespace-nowrap">
                                    {row.province} · {row.regionRaw}
                                  </td>
                                  <td className="py-2 px-2.5 font-mono text-slate-700 whitespace-nowrap">
                                    <div>PO: {row.poNumber || '-'}</div>
                                    <div className="text-[10px] text-slate-500">
                                      บค.: {row.memoNumber || '-'} · สัญญา: {row.contractNumber || '-'}
                                    </div>
                                  </td>
                                  <td className="py-2 px-2.5 whitespace-nowrap">
                                    {row.isSystemActive ? (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                                        Active (ขึ้นระบบ)
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                                        Non-Active (ยังไม่ขึ้นระบบ)
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-2.5 font-mono text-slate-600 whitespace-nowrap">
                                    {row.startDateIso || '-'} → {row.endDateIso || '-'}
                                  </td>
                                  <td className="py-2 px-2.5 font-mono font-semibold text-slate-900 text-right tabular-nums whitespace-nowrap">
                                    {row.poBudget !== null ? row.poBudget.toLocaleString('en-US') : '-'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        {preview.rows.length > 150 && (
                          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
                            แสดงตัวอย่าง 150 แถวแรกจากทั้งหมด {preview.rows.length} แถว (นำเข้าครบทุกแถวเมื่อกดยืนยัน)
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {parseError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{parseError}</span>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={isSavingImport}
                      onClick={onClose}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50 font-semibold cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="button"
                      disabled={!preview || preview.createCount + preview.updateCount === 0 || isSavingImport}
                      onClick={() => void handleConfirmImport()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-45 text-white font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {isSavingImport ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>กำลังนำเข้าและบันทึกข้อมูล...</span>
                        </>
                      ) : preview ? (
                        `ยืนยันนำเข้าและบันทึกข้อมูล (${preview.createCount + preview.updateCount} แห่ง)`
                      ) : (
                        'เลือกไฟล์ Excel เพื่อนำเข้า'
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* EXPORT TAB */
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 block">
                      1. ทะเบียนโรงพยาบาลและสัญญาทั้งหมด ({hospitals.length.toLocaleString()} แห่ง)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      ครบ {HOSPITAL_EXCEL_COLUMNS.length} คอลัมน์มาตรฐาน (รวมข้อมูลสัญญา, ที่อยู่ รพ., รหัสไปรษณีย์, ผู้รับผิดชอบ, Email และเบอร์โทร)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => exportHospitalsToXlsx(hospitals, 'HospitalContracts_All')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.xlsx</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCSV('hospitals')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.csv</span>
                    </button>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-rose-700 block">
                      2. สัญญาเฝ้าระวังสูงสุด
                    </span>
                    <span className="text-[11px] text-slate-500">
                      ใช้วงเงิน ≥ 80% หรือหมดอายุ ≤ 60 วัน
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        exportHospitalsToXlsx(
                          hospitals.filter((h) => h.spentPercent >= 80 || h.daysUntilExpiry <= 60),
                          'HospitalContracts_Watchlist'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.xlsx</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCSV('watchlist')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.csv</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleExportCSV('regions')}
                  className="w-full p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left flex items-center justify-between group transition-colors cursor-pointer"
                >
                  <div>
                    <span className="font-bold text-slate-900 block">
                      3. สรุปสถานะวงเงินรายภูมิภาค (.csv)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      สัดส่วนความเสี่ยงและงบประมาณรายภาค
                    </span>
                  </div>
                  <Download className="w-4 h-4 text-teal-600 group-hover:translate-y-0.5 transition-transform" />
                </button>
              </div>

              <div className="flex justify-end pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  เสร็จสิ้น
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
