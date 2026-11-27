import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  Clock,
  CheckCircle2,
  ShieldCheck,
  Receipt,
  Upload,
  Download,
  Search,
  X,
  FileCheck2,
} from 'lucide-react';
import {
  HospitalContract,
  RoleConfig,
  StampPaymentEvidence,
  formatTableHospitalName,
} from '../data/contractsData';

interface LegalStampDashboardProps {
  hospitals: HospitalContract[];
  currentRole: RoleConfig;
  onSelectHospital: (hospital: HospitalContract) => void;
  onRecordStampPayment?: (hospitalId: string, evidence: StampPaymentEvidence) => void;
}

const PAYMENT_METHOD_LABELS: Record<StampPaymentEvidence['paymentMethod'], string> = {
  e_stamp_rd: 'ยื่นออนไลน์ อ.ส.9 (กรมสรรพากร)',
  physical_stamp: 'ซื้อดวงอากรแสตมป์',
  bank_transfer: 'โอนชำระผ่านธนาคาร / E-Payment',
};

function formatThaiTimestamp(): string {
  const now = new Date();
  const thaiMonths = [
    'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
    'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
  ];
  return `${now.getDate()} ${thaiMonths[now.getMonth()]} ${now.getFullYear() + 543} ${String(
    now.getHours()
  ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น.`;
}

export const LegalStampDashboard: React.FC<LegalStampDashboardProps> = ({
  hospitals,
  currentRole,
  onSelectHospital,
  onRecordStampPayment,
}) => {
  const [stampFilter, setStampFilter] = useState<'all' | 'pending_stamp' | 'done'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Payment & Evidence Modal State
  const [payingHospital, setPayingHospital] = useState<HospitalContract | null>(null);
  const [paymentMethod, setPaymentMethod] =
    useState<StampPaymentEvidence['paymentMethod']>('e_stamp_rd');
  const [receiptNumber, setReceiptNumber] = useState<string>('');
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [os9FileName, setOs9FileName] = useState<string>('');
  const [os9FileDataUrl, setOs9FileDataUrl] = useState<string | undefined>(undefined);
  const [receiptFileName, setReceiptFileName] = useState<string>('');
  const [receiptFileDataUrl, setReceiptFileDataUrl] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  const scopedHospitals = useMemo(() => {
    return hospitals.filter(
      (h) => currentRole.isCentralAdmin || currentRole.allowedRegions.includes(h.region)
    );
  }, [hospitals, currentRole]);

  const counts = useMemo(() => {
    const paid = scopedHospitals.filter((h) => h.stampDutyStatus === 'ชำระ e-Stamp แล้ว').length;
    const waiting = scopedHospitals.filter((h) => h.stampDutyStatus !== 'ชำระ e-Stamp แล้ว').length;
    const withEvidence = scopedHospitals.filter((h) => !!h.stampPaymentEvidence).length;
    return { total: scopedHospitals.length, paid, waiting, withEvidence };
  }, [scopedHospitals]);

  const filteredContracts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedHospitals
      .filter((h) => {
        if (stampFilter === 'pending_stamp' && h.stampDutyStatus === 'ชำระ e-Stamp แล้ว') {
          return false;
        }
        if (stampFilter === 'done' && h.stampDutyStatus !== 'ชำระ e-Stamp แล้ว') {
          return false;
        }
        if (q) {
          const hay = `${h.name} ${h.hcode} ${h.contractNumber} ${h.amName} ${h.province} ${h.documents.contractAgreement.stampDutyNumber}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice(0, 80);
  }, [scopedHospitals, stampFilter, searchQuery]);

  const openPaymentModal = (hosp: HospitalContract) => {
    const existing = hosp.stampPaymentEvidence;
    const estimatedStamp =
      hosp.totalBudget > 0 ? Math.ceil(hosp.totalBudget / 1000) + 35 : 535;
    setPayingHospital(hosp);
    setPaymentMethod(existing?.paymentMethod || 'e_stamp_rd');
    setReceiptNumber(
      existing?.receiptOrSerialNumber ||
        (hosp.documents.contractAgreement.stampDutyNumber &&
        !hosp.documents.contractAgreement.stampDutyNumber.includes('รอ')
          ? hosp.documents.contractAgreement.stampDutyNumber
          : '')
    );
    setPaidAmount(existing?.paidAmount || estimatedStamp);
    setOs9FileName(existing?.os9FileName || '');
    setOs9FileDataUrl(existing?.os9FileDataUrl);
    setReceiptFileName(existing?.receiptFileName || '');
    setReceiptFileDataUrl(existing?.receiptFileDataUrl);
    setNotes(existing?.notes || '');
    setFormError(null);
  };

  const handleReadFile = (
    file: File,
    onLoaded: (name: string, dataUrl?: string) => void
  ) => {
    if (file.size <= 2 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        onLoaded(file.name, typeof reader.result === 'string' ? reader.result : undefined);
      };
      reader.readAsDataURL(file);
    } else {
      onLoaded(file.name, undefined);
    }
  };

  const handleDownloadEvidence = (fileName: string, dataUrl?: string) => {
    if (dataUrl) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setToastMessage(`ดาวน์โหลด ${fileName} สำเร็จ`);
      setTimeout(() => setToastMessage(null), 3000);
      return;
    }
    navigator.clipboard.writeText(fileName);
    setToastMessage(`คัดลอกชื่อไฟล์หลักฐาน "${fileName}" แล้ว`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSubmitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingHospital) return;
    setFormError(null);

    if (!receiptNumber.trim()) {
      setFormError('กรุณาระบุเลขที่ใบเสร็จ อ.ส.9 / เลขคุมอากร');
      return;
    }
    if (paidAmount <= 0) {
      setFormError('กรุณาระบุยอดเงินค่าอากรที่ชำระให้ถูกต้อง');
      return;
    }
    if (!os9FileName.trim()) {
      setFormError('กรุณาแนบไฟล์หลักฐานแบบ อ.ส.9');
      return;
    }
    if (!receiptFileName.trim()) {
      setFormError('กรุณาแนบไฟล์ใบเสร็จรับเงินค่าอากร');
      return;
    }

    const evidence: StampPaymentEvidence = {
      paymentMethod,
      receiptOrSerialNumber: receiptNumber.trim(),
      paidAmount,
      paidAt: formatThaiTimestamp(),
      paidBy: currentRole.name,
      os9FileName: os9FileName.trim(),
      os9FileDataUrl,
      receiptFileName: receiptFileName.trim(),
      receiptFileDataUrl,
      notes: notes.trim() || undefined,
    };

    onRecordStampPayment?.(payingHospital.id, evidence);
    setToastMessage(
      `บันทึกการชำระอากร + แนบ อ.ส.9 และใบเสร็จ สำหรับ ${formatTableHospitalName(
        payingHospital.name
      )} แล้ว`
    );
    setTimeout(() => setToastMessage(null), 4000);
    setPayingHospital(null);
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-12">
      {/* Top Filter & Search Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              ระบบชำระการเสียอากรแสตมป์ &amp; แนบหลักฐาน อ.ส.9 / ใบเสร็จ
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              บันทึกการเสียอากร พร้อมแนบไฟล์แบบ อ.ส.9 และใบเสร็จรับเงินเข้าสู่ระบบเพื่อตรวจสอบย้อนหลัง
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setStampFilter('all')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                stampFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทั้งหมด ({counts.total})
            </button>
            <button
              type="button"
              onClick={() => setStampFilter('pending_stamp')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                stampFilter === 'pending_stamp'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              รอชำระอากร ({counts.waiting})
            </button>
            <button
              type="button"
              onClick={() => setStampFilter('done')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                stampFilter === 'done'
                  ? 'bg-teal-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ชำระแล้ว ({counts.paid})
            </button>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาชื่อโรงพยาบาล, เลขสัญญา, เลขที่ใบเสร็จ อ.ส.9..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-teal-600 focus:bg-white"
          />
        </div>
      </div>

      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top 3 KPI stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-semibold">รอชำระอากร / ค้างแนบ อ.ส.9</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums">
            {counts.waiting.toLocaleString()} สัญญา
          </div>
          <p className="text-[11px] text-slate-500 mt-1">ต้องชำระและแนบ อ.ส.9 + ใบเสร็จ</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-semibold">ชำระ e-Stamp / อากรแล้ว</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {counts.paid.toLocaleString()} สัญญา
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {counts.total > 0 ? ((counts.paid / counts.total) * 100).toFixed(1) : '0.0'}% ของทั้งหมด
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-semibold">มีไฟล์หลักฐาน อ.ส.9 + ใบเสร็จ</span>
            <FileCheck2 className="w-4 h-4 text-teal-700" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {counts.withEvidence.toLocaleString()} รายการ
          </div>
          <p className="text-[11px] text-slate-500 mt-1">ดาวน์โหลดตรวจสอบย้อนหลังได้</p>
        </div>
      </div>

      {/* Contracts & Stamp Payment Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm">
            ทะเบียนชำระอากรแสตมป์ &amp; หลักฐาน อ.ส.9 / ใบเสร็จ
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            แสดง {filteredContracts.length} รายการ
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-[11px] text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">โรงพยาบาล / เลขที่สัญญา</th>
                <th className="py-2.5 px-4 font-semibold">สถานะอากรแสตมป์</th>
                <th className="py-2.5 px-4 font-semibold">หลักฐาน อ.ส.9 และใบเสร็จ</th>
                <th className="py-2.5 px-4 font-semibold">ผู้รับผิดชอบ (AM)</th>
                <th className="py-2.5 px-4 text-right font-semibold">การดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredContracts.map((hosp) => {
                const isPaid = hosp.stampDutyStatus === 'ชำระ e-Stamp แล้ว';
                const ev = hosp.stampPaymentEvidence;

                return (
                  <tr key={hosp.id} className="hover:bg-slate-50/70 transition-colors align-top">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectHospital(hosp)}
                        className="font-bold text-slate-900 hover:text-teal-700 text-left cursor-pointer"
                      >
                        {formatTableHospitalName(hosp.name)}
                      </button>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                        {hosp.region} · {hosp.contractNumber}
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isPaid ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {isPaid ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{hosp.stampDutyStatus}</span>
                      </span>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                        {ev?.receiptOrSerialNumber ||
                          hosp.documents.contractAgreement.stampDutyNumber ||
                          'รอชำระ อ.ส.9'}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      {ev ? (
                        <div className="space-y-1">
                          <div className="text-[11px] text-slate-600">
                            {PAYMENT_METHOD_LABELS[ev.paymentMethod]} ·{' '}
                            <strong className="font-mono text-slate-900 tabular-nums">
                              {ev.paidAmount.toLocaleString()} บาท
                            </strong>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadEvidence(ev.os9FileName, ev.os9FileDataUrl)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>อ.ส.9: {ev.os9FileName}</span>
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadEvidence(ev.receiptFileName, ev.receiptFileDataUrl)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 hover:underline cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>ใบเสร็จ: {ev.receiptFileName}</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {isPaid ? 'บันทึกสถานะเดิม (ยังไม่มีไฟล์แนบ)' : 'ยังไม่ได้แนบ อ.ส.9 และใบเสร็จ'}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{hosp.amName}</div>
                      <div className="text-[11px] text-slate-500">
                        วงเงิน {hosp.totalBudget.toLocaleString()} บ.
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPaymentModal(hosp)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            isPaid && ev
                              ? 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                              : 'bg-teal-700 hover:bg-teal-800 text-white'
                          }`}
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>{isPaid && ev ? 'แก้ไข / ดูหลักฐาน' : 'ชำระอากร & แนบ อ.ส.9'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stamp Duty Payment & Evidence Upload Modal (Os.9 + Receipt) */}
      {payingHospital && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitPayment}
            className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden my-4"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  บันทึกการชำระค่าอากรแสตมป์ &amp; แนบหลักฐาน อ.ส.9 / ใบเสร็จ
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {payingHospital.name} · สัญญา {payingHospital.contractNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingHospital(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">
                    ช่องทางการชำระค่าอากรแสตมป์
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as StampPaymentEvidence['paymentMethod'])
                    }
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-teal-600"
                  >
                    <option value="e_stamp_rd">ยื่นชำระออนไลน์ อ.ส.9 (e-Stamp กรมสรรพากร)</option>
                    <option value="physical_stamp">ซื้อดวงอากรแสตมป์</option>
                    <option value="bank_transfer">โอนชำระผ่านธนาคาร / E-Payment</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    เลขที่ใบเสร็จ อ.ส.9 / เลขคุมตราสารอากร *
                  </label>
                  <input
                    type="text"
                    value={receiptNumber}
                    onChange={(e) => setReceiptNumber(e.target.value)}
                    placeholder="เช่น OS9-2569-00142"
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-lg font-mono text-slate-900 focus:outline-teal-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ยอดเงินที่ชำระ (บาท) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(Number(e.target.value) || 0)}
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-lg font-mono tabular-nums text-slate-900 focus:outline-teal-600"
                  />
                </div>
              </div>

              {/* Mandatory Evidence Files: Os.9 & Receipt */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    1. แนบหลักฐานแบบ อ.ส.9 (.PDF / .PNG / .JPG) *
                  </label>
                  <label
                    className={`w-full p-3 border border-dashed rounded-xl cursor-pointer flex items-center justify-center gap-2 font-semibold transition-colors ${
                      os9FileName
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                        : 'bg-slate-50 hover:bg-amber-50 border-amber-400 text-amber-900'
                    }`}
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {os9FileName ? os9FileName : 'อัปโหลดไฟล์ อ.ส.9'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          handleReadFile(f, (name, url) => {
                            setOs9FileName(name);
                            setOs9FileDataUrl(url);
                          });
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    2. แนบใบเสร็จรับเงินค่าอากร (.PDF / .PNG / .JPG) *
                  </label>
                  <label
                    className={`w-full p-3 border border-dashed rounded-xl cursor-pointer flex items-center justify-center gap-2 font-semibold transition-colors ${
                      receiptFileName
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                        : 'bg-slate-50 hover:bg-amber-50 border-amber-400 text-amber-900'
                    }`}
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {receiptFileName ? receiptFileName : 'อัปโหลดใบเสร็จรับเงิน'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          handleReadFile(f, (name, url) => {
                            setReceiptFileName(name);
                            setReceiptFileDataUrl(url);
                          });
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">หมายเหตุเพิ่มเติม</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ระบุหมายเหตุ เช่น ชำระรวมค่าคู่ฉบับและหนังสือมอบอำนาจเรียบร้อย..."
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-teal-600"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayingHospital(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                บันทึกการชำระอากร &amp; แนบหลักฐาน
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
