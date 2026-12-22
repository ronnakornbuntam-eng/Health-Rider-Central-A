import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Filter,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  ArrowUpDown,
  RotateCcw,
  ClipboardList,
  Clock,
  AlertTriangle,
  FileSignature,
  Receipt,
  X,
} from 'lucide-react';
import { TaskItem, INITIAL_TASKS, RoleConfig } from '../data/contractsData';

interface AmTaskPipelineProps {
  currentRole: RoleConfig;
  onNavigateToHospital: (hospitalName: string) => void;
}

type StageId = 'renewal' | 'stamp' | 'po' | 'done';
type SortField = 'dueDate' | 'budgetAmount' | 'priority' | 'column';
type SortDirection = 'asc' | 'desc';

const STAGE_META: Record<
  StageId,
  {
    id: StageId;
    title: string;
    shortTitle: string;
    description: string;
    topBorder: string;
    surfaceTint: string;
    textColor: string;
    selectTone: string;
    order: number;
  }
> = {
  renewal: {
    id: 'renewal',
    title: 'งานต่อสัญญา',
    shortTitle: 'ต่อสัญญา',
    description: 'สัญญาใกล้หมดอายุและต้องจัดทำฉบับใหม่',
    topBorder: 'border-t-rose-500',
    surfaceTint: 'from-rose-50/45 to-white',
    textColor: 'text-rose-700',
    selectTone: 'bg-rose-50/70 border-rose-200 text-rose-800',
    order: 1,
  },
  stamp: {
    id: 'stamp',
    title: 'ตีตราสารค้าง',
    shortTitle: 'ตีตราสาร',
    description: 'รอนิติการตรวจสอบและชำระ e-Stamp Duty',
    topBorder: 'border-t-amber-500',
    surfaceTint: 'from-amber-50/45 to-white',
    textColor: 'text-amber-700',
    selectTone: 'bg-amber-50/70 border-amber-200 text-amber-800',
    order: 2,
  },
  po: {
    id: 'po',
    title: 'รอรับใบ PO',
    shortTitle: 'รอรับ PO',
    description: 'ติดตามเอกสารงวดเงินและใบสั่งจ้างจาก รพ.',
    topBorder: 'border-t-sky-600',
    surfaceTint: 'from-sky-50/45 to-white',
    textColor: 'text-sky-700',
    selectTone: 'bg-sky-50/70 border-sky-200 text-sky-800',
    order: 3,
  },
  done: {
    id: 'done',
    title: 'สัญญาเสร็จสิ้น',
    shortTitle: 'เสร็จสิ้น',
    description: 'ลงนามสมบูรณ์และพร้อมเบิกจ่ายตามรอบ',
    topBorder: 'border-t-emerald-600',
    surfaceTint: 'from-emerald-50/45 to-white',
    textColor: 'text-emerald-700',
    selectTone: 'bg-emerald-50/70 border-emerald-200 text-emerald-800',
    order: 4,
  },
};

const PRIORITY_META: Record<
  'high' | 'medium' | 'low',
  { label: string; textClass: string; weight: number }
> = {
  high: { label: 'ด่วนที่สุด', textClass: 'text-rose-700 font-semibold', weight: 3 },
  medium: { label: 'ปานกลาง', textClass: 'text-amber-700 font-semibold', weight: 2 },
  low: { label: 'ปกติ', textClass: 'text-slate-600 font-medium', weight: 1 },
};

const STAGE_ORDER: StageId[] = ['renewal', 'stamp', 'po', 'done'];

const AM_OPTIONS = [
  'กิตติศักดิ์ พ.',
  'ปวีณา ส.',
  'ชนาภร ว.',
  'ศศิธร ม.',
  'วรพจน์ ท.',
  'สมโภช บ.',
];

export const AmTaskPipeline: React.FC<AmTaskPipelineProps> = ({
  currentRole,
  onNavigateToHospital,
}) => {
  const [tasks, setTasks] = useState<TaskItem[]>(INITIAL_TASKS);
  const [selectedStage, setSelectedStage] = useState<'all' | StageId>('all');
  const [selectedPriority, setSelectedPriority] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [selectedAm, setSelectedAm] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('dueDate');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [isAddingTask, setIsAddingTask] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // New task form state
  const [newTitle, setNewTitle] = useState('');
  const [newHospital, setNewHospital] = useState('');
  const [newContractCode, setNewContractCode] = useState('');
  const [newColumn, setNewColumn] = useState<StageId>('renewal');
  const [newPriority, setNewPriority] = useState<'high' | 'medium' | 'low'>('high');
  const [newAssignedTo, setNewAssignedTo] = useState('');
  const [newDueDate, setNewDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newBudgetAmount, setNewBudgetAmount] = useState('');
  const [newTag, setNewTag] = useState('เร่งด่วน');
  const [newNotes, setNewNotes] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleMoveTask = (taskId: string, direction: 'next' | 'prev') => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const currentIndex = STAGE_ORDER.indexOf(t.column);
        const nextIndex =
          direction === 'next'
            ? Math.min(STAGE_ORDER.length - 1, currentIndex + 1)
            : Math.max(0, currentIndex - 1);
        return { ...t, column: STAGE_ORDER[nextIndex] };
      })
    );
    showToast('อัปเดตขั้นตอนสถานะงานเรียบร้อยแล้ว');
  };

  const handleChangeTaskStage = (taskId: string, targetStage: StageId) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, column: targetStage } : t))
    );
    showToast(`ย้ายงานไปยังขั้นตอน "${STAGE_META[targetStage].title}" เรียบร้อยแล้ว`);
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const parsedBudget = Number(newBudgetAmount.replace(/,/g, '')) || 0;
    const newTask: TaskItem = {
      id: `tsk-${Date.now()}`,
      title: newTitle.trim(),
      hospitalName: newHospital.trim() || 'ไม่ระบุโรงพยาบาล',
      contractCode: newContractCode.trim() || '-',
      column: newColumn,
      priority: newPriority,
      assignedTo: newAssignedTo.trim() || 'ทีม AM',
      dueDate: newDueDate,
      tag: newTag.trim() || PRIORITY_META[newPriority].label,
      budgetAmount: parsedBudget,
      notes: newNotes.trim() || undefined,
    };

    setTasks((prev) => [newTask, ...prev]);
    setIsAddingTask(false);
    setNewTitle('');
    setNewHospital('');
    setNewContractCode('');
    setNewBudgetAmount('');
    setNewNotes('');
    showToast(`เพิ่มงานติดตาม "${newTask.title}" เรียบร้อยแล้ว`);
  };

  const handleToggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'priority' || field === 'budgetAmount' ? 'desc' : 'asc');
    }
  };

  const resetAllFilters = () => {
    setSelectedStage('all');
    setSelectedPriority('all');
    setSelectedAm('all');
    setSearchQuery('');
  };

  const hasActiveFilters =
    selectedStage !== 'all' ||
    selectedPriority !== 'all' ||
    selectedAm !== 'all' ||
    searchQuery.trim() !== '';

  // Stage counts computed after AM & search & priority filters (or overall for summary cards)
  const stageStats = useMemo(() => {
    return STAGE_ORDER.map((stageId) => {
      const items = tasks.filter((t) => t.column === stageId);
      const totalBudget = items.reduce((sum, item) => sum + item.budgetAmount, 0);
      return {
        ...STAGE_META[stageId],
        count: items.length,
        totalBudget,
      };
    });
  }, [tasks]);

  // Filtered and sorted tasks for the table
  const filteredAndSortedTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = tasks.filter((t) => {
      if (selectedStage !== 'all' && t.column !== selectedStage) return false;
      if (selectedPriority !== 'all' && t.priority !== selectedPriority) return false;
      if (selectedAm !== 'all' && !t.assignedTo.includes(selectedAm)) return false;
      if (q) {
        const haystack = [
          t.title,
          t.hospitalName,
          t.contractCode,
          t.assignedTo,
          t.tag,
          t.notes || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'dueDate') {
        cmp = a.dueDate.localeCompare(b.dueDate);
      } else if (sortField === 'budgetAmount') {
        cmp = a.budgetAmount - b.budgetAmount;
      } else if (sortField === 'priority') {
        cmp = PRIORITY_META[a.priority].weight - PRIORITY_META[b.priority].weight;
      } else if (sortField === 'column') {
        cmp = STAGE_META[a.column].order - STAGE_META[b.column].order;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [tasks, selectedStage, selectedPriority, selectedAm, searchQuery, sortField, sortDirection]);

  const totalFilteredBudget = useMemo(
    () => filteredAndSortedTasks.reduce((sum, t) => sum + t.budgetAmount, 0),
    [filteredAndSortedTasks]
  );

  const stageIcons: Record<StageId, React.ReactNode> = {
    renewal: <AlertTriangle className="w-3.5 h-3.5" />,
    stamp: <FileSignature className="w-3.5 h-3.5" />,
    po: <Receipt className="w-3.5 h-3.5" />,
    done: <CheckCircle2 className="w-3.5 h-3.5" />,
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 pb-12">
      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium rounded-lg flex items-center gap-2 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 4 Stage Summary Cards (Click to filter stage) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {stageStats.map((stage) => {
          const isSelected = selectedStage === stage.id;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setSelectedStage(isSelected ? 'all' : stage.id)}
              className={`text-left p-4 rounded-xl border border-t-2 ${stage.topBorder} bg-gradient-to-b ${stage.surfaceTint} transition-all ${
                isSelected
                  ? 'border-teal-600 ring-1 ring-teal-600/30 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold ${stage.textColor}`}>
                  {stage.title}
                </span>
                <span className={`${stage.textColor} opacity-80 shrink-0`}>
                  {stageIcons[stage.id]}
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {stage.count.toLocaleString()}{' '}
                  <span className="text-xs font-normal text-slate-500 font-sans">งาน</span>
                </span>
                <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                  {(stage.totalBudget / 1_000_000).toFixed(2)} ลบ.
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 truncate">
                {stage.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-xl border border-slate-200 border-t-2 border-t-teal-600 overflow-hidden">
        {/* Highlighted Header Bar */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-teal-50/85 via-teal-50/35 to-white border-b border-teal-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-teal-950">
                ตารางติดตามงานสัญญา &amp; เอกสารรายโรงพยาบาล
              </h2>
              <p className="text-[11px] text-slate-600 tabular-nums">
                {currentRole.isCentralAdmin ? 'มุมมองส่วนกลาง (ทุกภูมิภาค)' : currentRole.name} · แสดง{' '}
                <strong className="text-teal-900">{filteredAndSortedTasks.length}</strong> จาก{' '}
                {tasks.length} งาน · มูลค่าสัญญาที่ติดตามรวม{' '}
                <strong className="font-mono text-teal-900">
                  {totalFilteredBudget.toLocaleString()} บาท
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsAddingTask(true)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>สร้างงานติดตามใหม่</span>
          </button>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="p-3.5 border-b border-slate-200 bg-slate-50/60 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Stage Segmented Filter */}
            <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto gap-1">
              <button
                type="button"
                onClick={() => setSelectedStage('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedStage === 'all'
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                ทั้งหมด ({tasks.length})
              </button>
              {stageStats.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStage(st.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedStage === st.id
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  {st.title} ({st.count})
                </button>
              ))}
            </div>

            {/* Search + Priority + AM Filter */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหางาน, ชื่อ รพ., เลขสัญญา..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-full sm:w-56 focus:outline-teal-600"
                />
              </div>

              <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-md border border-slate-300 text-xs">
                <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={selectedPriority}
                  onChange={(e) => setSelectedPriority(e.target.value as any)}
                  className="bg-transparent text-slate-700 focus:outline-hidden py-0.5 text-xs"
                >
                  <option value="all">ความสำคัญ: ทั้งหมด</option>
                  <option value="high">ด่วนที่สุด</option>
                  <option value="medium">ปานกลาง</option>
                  <option value="low">ปกติ</option>
                </select>
              </div>

              <select
                value={selectedAm}
                onChange={(e) => setSelectedAm(e.target.value)}
                className="bg-white border border-slate-300 text-slate-700 rounded-md px-2.5 py-1.5 text-xs focus:outline-teal-600"
              >
                <option value="all">ผู้รับผิดชอบ (AM): ทั้งหมด</option>
                {AM_OPTIONS.map((am) => (
                  <option key={am} value={am}>
                    {am}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900 hover:bg-teal-50 rounded-md flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>ล้างตัวกรอง</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-teal-50/60 border-b border-teal-100 text-[11px] font-semibold text-teal-950">
              <tr>
                <th className="py-3 px-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('column')}
                    className="inline-flex items-center gap-1 hover:text-teal-700 cursor-pointer"
                  >
                    <span>ขั้นตอนปัจจุบัน</span>
                    <ArrowUpDown className="w-3 h-3 text-teal-700/70" />
                  </button>
                </th>
                <th className="py-3 px-3.5 whitespace-nowrap">โรงพยาบาล / เลขที่สัญญา</th>
                <th className="py-3 px-3.5 min-w-[260px]">รายการงานที่ต้องติดตาม</th>
                <th className="py-3 px-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('priority')}
                    className="inline-flex items-center gap-1 hover:text-teal-700 cursor-pointer"
                  >
                    <span>ความเร่งด่วน</span>
                    <ArrowUpDown className="w-3 h-3 text-teal-700/70" />
                  </button>
                </th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('budgetAmount')}
                    className="inline-flex items-center gap-1 hover:text-teal-700 cursor-pointer ml-auto"
                  >
                    <span>วงเงินสัญญา</span>
                    <ArrowUpDown className="w-3 h-3 text-teal-700/70" />
                  </button>
                </th>
                <th className="py-3 px-3.5 whitespace-nowrap">ผู้รับผิดชอบ (AM)</th>
                <th className="py-3 px-3.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('dueDate')}
                    className="inline-flex items-center gap-1 hover:text-teal-700 cursor-pointer"
                  >
                    <span>กำหนดเสร็จ</span>
                    <ArrowUpDown className="w-3 h-3 text-teal-700/70" />
                  </button>
                </th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">เปลี่ยนขั้นตอน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAndSortedTasks.length > 0 ? (
                filteredAndSortedTasks.map((task) => {
                  const stage = STAGE_META[task.column];
                  const priority = PRIORITY_META[task.priority];

                  return (
                    <tr
                      key={task.id}
                      className="hover:bg-teal-50/30 transition-colors align-top"
                    >
                      {/* Stage Selector */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <select
                          aria-label={`เปลี่ยนขั้นตอนของ ${task.title}`}
                          value={task.column}
                          onChange={(e) =>
                            handleChangeTaskStage(task.id, e.target.value as StageId)
                          }
                          className={`text-[11px] font-semibold px-2 py-1 rounded-md border focus:outline-teal-600 cursor-pointer ${stage.selectTone}`}
                        >
                          {STAGE_ORDER.map((sid) => (
                            <option key={sid} value={sid}>
                              {STAGE_META[sid].title}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Hospital & Contract Code */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onNavigateToHospital(task.hospitalName)}
                          className="font-semibold text-teal-800 hover:text-teal-950 hover:underline text-left block cursor-pointer"
                        >
                          {task.hospitalName}
                        </button>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                          {task.contractCode}
                        </div>
                      </td>

                      {/* Task Title + Tag + Notes */}
                      <td className="py-3 px-3.5 max-w-md">
                        <div className="font-semibold text-slate-900 leading-snug">
                          {task.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          <span className="font-medium text-slate-700">{task.tag}</span>
                          {task.notes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-500 leading-relaxed">
                                {task.notes}
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className={`text-xs ${priority.textClass}`}>
                          {priority.label}
                        </span>
                      </td>

                      {/* Budget Amount */}
                      <td className="py-3 px-3.5 text-right whitespace-nowrap font-mono tabular-nums font-semibold text-slate-800">
                        {task.budgetAmount.toLocaleString()} ฿
                      </td>

                      {/* Assigned AM */}
                      <td className="py-3 px-3.5 whitespace-nowrap text-slate-700">
                        {task.assignedTo}
                      </td>

                      {/* Due Date */}
                      <td className="py-3 px-3.5 whitespace-nowrap font-mono tabular-nums text-slate-700">
                        <div className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{task.dueDate}</span>
                        </div>
                      </td>

                      {/* Quick Stage Step Controls */}
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {task.column !== 'renewal' && (
                            <button
                              type="button"
                              onClick={() => handleMoveTask(task.id, 'prev')}
                              className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-600 inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="ย้อนกลับขั้นตอนก่อนหน้า"
                            >
                              <ArrowLeft className="w-3 h-3" />
                              <span>ย้อน</span>
                            </button>
                          )}

                          {task.column !== 'done' ? (
                            <button
                              type="button"
                              onClick={() => handleMoveTask(task.id, 'next')}
                              className="px-2.5 py-1 rounded-md bg-teal-50 hover:bg-teal-100 border border-teal-200 text-[11px] font-semibold text-teal-800 inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="เลื่อนไปขั้นตอนถัดไป"
                            >
                              <span>ขั้นตอนถัดไป</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 px-2 py-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>เรียบร้อย</span>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <div className="max-w-sm mx-auto space-y-2">
                      <p className="text-sm font-semibold text-slate-700">
                        ไม่พบรายการติดตามงานที่ตรงกับเงื่อนไข
                      </p>
                      <p className="text-xs text-slate-500">
                        ลองปรับคำค้นหาหรือล้างตัวกรอง เพื่อดูรายการติดตามงานทั้งหมด
                      </p>
                      <div className="pt-2 flex items-center justify-center gap-2">
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={resetAllFilters}
                            className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md cursor-pointer"
                          >
                            ล้างตัวกรองทั้งหมด
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsAddingTask(true)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                        >
                          สร้างงานติดตามใหม่
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Add Task */}
      {isAddingTask && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-gradient-to-r from-teal-50/85 to-white border-b border-teal-100 flex items-center justify-between">
              <h3 className="font-bold text-teal-950 text-base">สร้างงานติดตามใหม่</h3>
              <button
                type="button"
                onClick={() => setIsAddingTask(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ชื่องาน / รายละเอียดงาน
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="เช่น ส่งหนังสือขยายเพดานวงเงิน"
                  className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    โรงพยาบาล
                  </label>
                  <input
                    type="text"
                    required
                    value={newHospital}
                    onChange={(e) => setNewHospital(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    เลขที่สัญญา
                  </label>
                  <input
                    type="text"
                    required
                    value={newContractCode}
                    onChange={(e) => setNewContractCode(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ขั้นตอน</label>
                  <select
                    value={newColumn}
                    onChange={(e) => setNewColumn(e.target.value as StageId)}
                    className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600"
                  >
                    <option value="renewal">งานต่อสัญญา</option>
                    <option value="stamp">ตีตราสารค้าง</option>
                    <option value="po">รอรับใบ PO</option>
                    <option value="done">สัญญาเสร็จสิ้น</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ความเร่งด่วน</label>
                  <select
                    value={newPriority}
                    onChange={(e) =>
                      setNewPriority(e.target.value as 'high' | 'medium' | 'low')
                    }
                    className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600"
                  >
                    <option value="high">ด่วนที่สุด</option>
                    <option value="medium">ปานกลาง</option>
                    <option value="low">ปกติ</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    วงเงินสัญญา (บาท)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={newBudgetAmount}
                    onChange={(e) => setNewBudgetAmount(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600 font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    AM ผู้รับผิดชอบ
                  </label>
                  <input
                    type="text"
                    value={newAssignedTo}
                    onChange={(e) => setNewAssignedTo(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">กำหนดเสร็จ</label>
                  <input
                    type="date"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    หัวข้อเร่งด่วน / สถานะย่อย
                  </label>
                  <input
                    type="text"
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    placeholder="เช่น หมดอายุใน 25 วัน"
                    className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  หมายเหตุเพิ่มเติม (ถ้ามี)
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="ระบุข้อมูลประกอบการติดตาม เช่น เหลือวงเงินหรือผู้ประสานงาน รพ."
                  className="w-full p-2 border border-slate-300 rounded-md focus:outline-teal-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddingTask(false)}
                  className="px-3.5 py-2 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-teal-700 text-white font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  บันทึกงานติดตาม
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
