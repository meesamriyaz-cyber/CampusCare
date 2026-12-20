import React, { useMemo, useState } from 'react';
import { getSchoolRoleProfiles, TIMETABLE_BY_DAY } from '../../data/campusData';
import { useCampus } from '../../context/CampusContext';
import {
  buildAttendanceExportData,
  exportAttendanceCsv,
} from '../../utils/attendanceExport';
import {
  formatCutoffLabel,
  formatIsoDateForDisplay,
  formatShortDateLabel,
  getCurrentTimetableDay,
  getFutureIsoDate,
} from '../../utils/dates';
import { GoogleSheetsExportModal } from '../GoogleSheetsExportModal';
import { LeaveStatusBadge, NoticesFeed } from './SharedWorkflowPanels';

const TEACHER_TABS = [
  { key: 'today', label: 'Today & Leaves' },
  { key: 'homework', label: 'Homework & Grading' },
  { key: 'circulars', label: 'Class Circulars' },
];

const SECTION_LABELS = {
  '10b': 'Class X-B',
  '11a': 'Class XI-A',
};

function studentSectionOf(grade) {
  const g = String(grade || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (g.includes('xi') || g.includes('11') || g.includes('viii') || g.includes('vb')) return '11a';
  if (g.includes('xb') || g.includes('10b') || g.includes('vii') || g.includes('iv') || g.includes('10a')) return '10b';
  return '10b';
}

export function TeacherWorkspace() {
  const {
    activeSchool,
    currentUser,
    todayIso,
    students,
    rollStudents,
    rollSubmissions,
    rollSubmittedAt,
    gradebook,
    publishedSections,
    assignments,
    leaveRequests,
    notices,
    settings,
    timetable,
    isMutating,
    setView,
    openStudentProfile,
    markRemainingPresent,
    submitRoll,
    publishGradebookSection,
    addAdvisorNote,
    createAssignment,
    gradeSubmission,
    deleteAssignment,
    createLeaveRequest,
    decideLeaveRequest,
    withdrawLeaveRequest,
    createNotice,
    deleteNotice,
    showToast,
  } = useCampus();

  const [activeTab, setActiveTab] = useState('today');
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [noteStudentId, setNoteStudentId] = useState(students[0]?.id || '');
  const [noteText, setNoteText] = useState('');

  // Teacher staff leave form state
  const [leaveCategory, setLeaveCategory] = useState('Duty Leave');
  const [leaveDateRange, setLeaveDateRange] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  // Assignment composer state (fail-closed: strictly assigned sections only)
  const assignedSections = Array.isArray(currentUser?.assignedSections)
    ? currentUser.assignedSections.filter((sec) => sec === '10b' || sec === '11a')
    : [];
  const allowedSectionOptions = assignedSections;
  const hasAssignedClasses = allowedSectionOptions.length > 0;
  const [selectedSection, setSelectedSection] = useState(
    allowedSectionOptions.length === 1 ? allowedSectionOptions[0] : 'all'
  );
  const effectiveSelectedSection =
    !hasAssignedClasses
      ? 'none'
      : selectedSection === 'all' && allowedSectionOptions.length > 1
        ? 'all'
        : allowedSectionOptions.includes(selectedSection)
          ? selectedSection
          : allowedSectionOptions[0];
  const isSpecificSection =
    effectiveSelectedSection === '10b' || effectiveSelectedSection === '11a';

  const [hwOpen, setHwOpen] = useState(false);
  const [hwSection, setHwSection] = useState(allowedSectionOptions[0] || '');
  const [hwSubject, setHwSubject] = useState('Biology · CBSE-086');
  const [hwTitle, setHwTitle] = useState('');
  const [hwInstructions, setHwInstructions] = useState('');
  const [hwDueDate, setHwDueDate] = useState(formatIsoDateForDisplay(getFutureIsoDate(4)));
  const [hwMaxMarks, setHwMaxMarks] = useState('20');

  // Inline grading state: keyed by `${assignmentId}:${studentId}`
  const [gradeDrafts, setGradeDrafts] = useState({});
  const [leaveNoteDrafts, setLeaveNoteDrafts] = useState({});

  const teacherProfile = getSchoolRoleProfiles(activeSchool).faculty;
  const teacherGreeting = currentUser?.name
    ? `Good morning, ${currentUser.name}`
    : teacherProfile.greetingName;

  const activeSections = isSpecificSection
    ? [effectiveSelectedSection]
    : allowedSectionOptions;
  const show10b = activeSections.includes('10b');
  const show11a = activeSections.includes('11a');

  const scopedStudents = students.filter((s) =>
    !hasAssignedClasses
      ? false
      : !isSpecificSection || studentSectionOf(s.grade) === effectiveSelectedSection
  );
  const scopedRollStudents = rollStudents.filter((r) =>
    !hasAssignedClasses
      ? false
      : !isSpecificSection || r.section === effectiveSelectedSection
  );
  const scopedAssignments = assignments.filter((a) =>
    !hasAssignedClasses
      ? false
      : !isSpecificSection || a.section === effectiveSelectedSection
  );
  const scopedNotices = notices.filter(
    (nt) =>
      nt.section === 'all' ||
      (hasAssignedClasses &&
        (!isSpecificSection
          ? allowedSectionOptions.includes(nt.section)
          : nt.section === effectiveSelectedSection))
  );

  const presentCount = scopedRollStudents.filter((s) => s.status === 'present').length;
  const lateCount = scopedRollStudents.filter((s) => s.status === 'late').length;
  const absentCount = scopedRollStudents.filter((s) => s.status === 'absent').length;

  const sec10b = gradebook['10b'] || [];
  const sec11a = gradebook['11a'] || [];
  const avg10b = sec10b.length
    ? Math.round(sec10b.reduce((acc, r) => acc + r.termAvg, 0) / sec10b.length)
    : 0;
  const avg11a = sec11a.length
    ? Math.round(sec11a.reduce((acc, r) => acc + r.termAvg, 0) / sec11a.length)
    : 0;

  const studentLeaves = leaveRequests.filter(
    (lv) =>
      lv.type === 'student' &&
      hasAssignedClasses &&
      (!isSpecificSection
        ? allowedSectionOptions.includes(lv.section)
        : lv.section === effectiveSelectedSection)
  );
  const myStaffLeaves = leaveRequests.filter(
    (lv) => lv.type === 'staff' && lv.applicantId === currentUser?.id
  );
  const pendingStudentLeavesCount = studentLeaves.filter((lv) => lv.status === 'Pending').length;
  const pendingGradesCount = scopedAssignments.reduce(
    (sum, a) => sum + (a.submissions || []).filter((s) => s.status !== 'Graded').length,
    0
  );

  const activeNoteTarget =
    scopedStudents.find((s) => s.id === noteStudentId)?.id || scopedStudents[0]?.id || '';
  const effectiveHwSection = allowedSectionOptions.includes(hwSection)
    ? hwSection
    : isSpecificSection
      ? effectiveSelectedSection
      : allowedSectionOptions[0] || '';
  const selectedSectionLabel = isSpecificSection
    ? SECTION_LABELS[effectiveSelectedSection]
    : allowedSectionOptions.map((sec) => SECTION_LABELS[sec]).join(' · ');

  const activeSectionMeta = isSpecificSection ? rollSubmissions?.[effectiveSelectedSection] : null;
  const activeRollSubmitted = isSpecificSection
    ? Boolean(activeSectionMeta?.submitted)
    : activeSections.length > 0 &&
      activeSections.every((sec) => Boolean(rollSubmissions?.[sec]?.submitted));
  const activeRollSubmittedAt = isSpecificSection
    ? activeSectionMeta?.submittedAt || ''
    : activeSections.map((sec) => rollSubmissions?.[sec]?.submittedAt).find(Boolean) ||
      rollSubmittedAt ||
      '';
  const activeRollTeacherRoom = isSpecificSection
    ? [
        activeSectionMeta?.teacherName || currentUser?.name,
        activeSectionMeta?.room,
      ]
        .filter(Boolean)
        .join(' · ')
    : currentUser?.name || activeSchool?.rollTeacherRoom || 'Period 1';
  const cutoffLabel = formatCutoffLabel(settings?.rollCutoff);
  const todayDayKey = getCurrentTimetableDay();
  const todaySlots =
    timetable?.[todayDayKey] || TIMETABLE_BY_DAY[todayDayKey] || TIMETABLE_BY_DAY.Mon;
  const dayNames = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday' };

  const exportPayload = useMemo(
    () =>
      buildAttendanceExportData({
        school: activeSchool,
        sectionLabel: hasAssignedClasses ? selectedSectionLabel : 'Unassigned',
        rollStudents: scopedRollStudents,
        rollSubmitted: activeRollSubmitted,
        rollSubmittedAt: activeRollSubmittedAt,
        teacherName: currentUser?.name || '',
        dateStr: todayIso,
      }),
    [
      activeSchool,
      hasAssignedClasses,
      selectedSectionLabel,
      scopedRollStudents,
      activeRollSubmitted,
      activeRollSubmittedAt,
      currentUser?.name,
      todayIso,
    ]
  );

  const handleExportCsv = () => {
    if (!hasAssignedClasses || scopedRollStudents.length === 0) return;
    exportAttendanceCsv(exportPayload);
    if (showToast) {
      showToast(`Downloaded ${selectedSectionLabel} attendance roll as CSV.`);
    }
  };

  const handleSelectSection = (nextSec) => {
    setSelectedSection(nextSec);
    if (nextSec === '10b' || nextSec === '11a') {
      setHwSection(nextSec);
    }
  };

  const handleSaveNote = (e) => {
    e.preventDefault();
    if (!activeNoteTarget || !noteText.trim()) return;
    addAdvisorNote(
      activeNoteTarget,
      `${noteText.trim()} (${currentUser?.name || 'Faculty'} · ${formatShortDateLabel()})`
    );
    setNoteText('');
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    if (!effectiveHwSection || !hwTitle.trim() || !hwSubject.trim()) return;
    try {
      await createAssignment({
        section: effectiveHwSection,
        subject: hwSubject.trim(),
        title: hwTitle.trim(),
        instructions: hwInstructions.trim(),
        dueDate: hwDueDate.trim() || formatIsoDateForDisplay(getFutureIsoDate(4)),
        maxMarks: Number(hwMaxMarks) || 20,
      });
      setHwTitle('');
      setHwInstructions('');
      setHwOpen(false);
    } catch {
      // toast handled by mutation
    }
  };

  const handleGradeSubmit = async (assignment, sub) => {
    const key = `${assignment.id}:${sub.studentId}`;
    const draft = gradeDrafts[key] || {
      marks: sub.marks ?? Math.round((assignment.maxMarks || 20) * 0.85),
      feedback: sub.feedback || '',
    };
    try {
      await gradeSubmission(assignment.id, sub.studentId, Number(draft.marks), draft.feedback);
    } catch {
      // toast handled by mutation
    }
  };

  const handleSubmitOwnLeave = async (e) => {
    e.preventDefault();
    if (!leaveDateRange.trim() || !leaveReason.trim()) return;
    try {
      await createLeaveRequest({
        category: leaveCategory,
        dateRange: leaveDateRange.trim(),
        reason: leaveReason.trim(),
      });
      setLeaveDateRange('');
      setLeaveReason('');
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Editorial Teacher Header */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            TEACHER WORKSPACE · {activeSchool?.shortName?.toUpperCase()} ({activeSchool?.board}) ·{' '}
            {settings?.termName?.toUpperCase()}
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            {teacherGreeting}
          </h1>
        </div>
        <div className="flex items-center gap-gutter-sm flex-wrap">
          <button
            type="button"
            onClick={() => setView('messages')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chat
            </span>
            <span>Messages</span>
          </button>
          <button
            type="button"
            onClick={() => setView('gradebook')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              school
            </span>
            <span>Open Gradebook</span>
          </button>
          <button
            type="button"
            onClick={() => setView('attendance-roll')}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container cursor-pointer font-body text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              fact_check
            </span>
            <span>{activeSchool?.rollSectionLabel || 'Morning'} Roll</span>
          </button>
        </div>
      </div>

      {/* Assigned Class Switcher */}
      {hasAssignedClasses ? (
        <div
          aria-label="Filter workspace by assigned class"
          className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg px-gutter-md py-gutter-sm"
        >
          <div className="flex items-center gap-gutter-xs flex-wrap">
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">
              ASSIGNED CLASSES:
            </span>
            {allowedSectionOptions.length > 1 && (
              <button
                type="button"
                onClick={() => handleSelectSection('all')}
                className={`px-gutter-md py-1 rounded-full font-body text-label-md transition-colors cursor-pointer ${
                  effectiveSelectedSection === 'all'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                All assigned ({students.length})
              </button>
            )}
            {allowedSectionOptions.map((sec) => {
              const secCount = students.filter((s) => studentSectionOf(s.grade) === sec).length;
              const isSelected = effectiveSelectedSection === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => handleSelectSection(sec)}
                  className={`px-gutter-md py-1 rounded-full font-body text-label-md transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {SECTION_LABELS[sec]} ({secCount})
                </button>
              );
            })}
          </div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Showing {scopedStudents.length} student{scopedStudents.length === 1 ? '' : 's'} ·{' '}
            {scopedRollStudents.length} on roll
          </span>
        </div>
      ) : (
        <div className="bg-warning-container/40 border border-light-outline-variant rounded-lg px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
              No class sections assigned yet
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Ask your School Admin to assign your class section(s) so students, attendance roll, gradebook, and homework appear here.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('messages')}
            className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
          >
            Message admin
          </button>
        </div>
      )}

      {/* Tab Switcher */}
      <div role="tablist" aria-label="Teacher workspace sections" className="flex flex-wrap items-center gap-gutter-xs">
        {TEACHER_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const badgeCount =
            tab.key === 'today'
              ? pendingStudentLeavesCount
              : tab.key === 'homework'
                ? pendingGradesCount
                : 0;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`px-gutter-lg py-gutter-xs rounded-full font-body text-label-md transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                isActive
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span>{tab.label}</span>
              {badgeCount > 0 && (
                <span className="px-1.5 rounded-full bg-light-secondary text-light-on-primary text-[11px] tabular-nums">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TODAY, ROLL, GRADEBOOK, NOTES & LEAVES */}
      {activeTab === 'today' && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-stretch">
            <article className="md:col-span-6 bg-light-primary text-light-on-primary rounded-lg p-gutter-xl flex flex-col justify-between gap-gutter-lg">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <span className="font-mono text-mono-sm text-light-on-primary-container">
                    HOMEROOM ATTENDANCE ROLL
                  </span>
                  <h2 className="font-headline text-headline-lg text-light-on-primary mt-1">
                    {hasAssignedClasses ? selectedSectionLabel : 'Unassigned'}
                  </h2>
                  <p className="font-body text-body-sm text-light-on-primary-container">
                    {hasAssignedClasses
                      ? `${scopedRollStudents.length} on roll · ${activeRollTeacherRoom}`
                      : 'Waiting for section assignment'}
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-light-on-primary-container shrink-0">
                  {activeRollSubmitted
                    ? `Submitted${activeRollSubmittedAt ? ` ${activeRollSubmittedAt}` : ''}`
                    : `Cutoff ${cutoffLabel}`}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-gutter-sm">
                <div className="bg-light-primary-container rounded-md p-gutter-md">
                  <span className="font-body text-body-sm text-light-on-primary-container">Present</span>
                  <p className="font-headline text-headline-lg text-light-on-primary tabular-nums mt-0.5">
                    {presentCount}
                  </p>
                </div>
                <div className="bg-light-primary-container rounded-md p-gutter-md">
                  <span className="font-body text-body-sm text-light-on-primary-container">Late</span>
                  <p className="font-headline text-headline-lg text-light-on-primary tabular-nums mt-0.5">
                    {lateCount}
                  </p>
                </div>
                <div className="bg-light-primary-container rounded-md p-gutter-md">
                  <span className="font-body text-body-sm text-light-on-primary-container">Absent</span>
                  <p className="font-headline text-headline-lg text-light-on-primary tabular-nums mt-0.5">
                    {absentCount}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  disabled={!hasAssignedClasses || scopedRollStudents.length === 0}
                  onClick={() =>
                    markRemainingPresent(isSpecificSection ? effectiveSelectedSection : undefined)
                  }
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-primary-container text-light-on-primary hover:opacity-90 disabled:opacity-50 font-body text-label-md cursor-pointer"
                >
                  {isSpecificSection
                    ? `Mark ${SECTION_LABELS[effectiveSelectedSection]} present`
                    : 'Mark all present'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    submitRoll(isSpecificSection ? effectiveSelectedSection : undefined, todayIso)
                  }
                  disabled={!hasAssignedClasses || activeRollSubmitted}
                  className="px-gutter-lg py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-variant disabled:opacity-70 font-body text-label-md cursor-pointer"
                >
                  {activeRollSubmitted ? 'Roll submitted' : 'Submit morning roll'}
                </button>
                <button
                  type="button"
                  disabled={!hasAssignedClasses || scopedRollStudents.length === 0}
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-primary-container text-light-on-primary hover:opacity-90 disabled:opacity-50 font-body text-label-md cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    download
                  </span>
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  disabled={!hasAssignedClasses || scopedRollStudents.length === 0}
                  onClick={() => setSheetsModalOpen(true)}
                  className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-primary-container text-light-on-primary hover:opacity-90 disabled:opacity-50 font-body text-label-md cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    table_view
                  </span>
                  <span>Google Sheet</span>
                </button>
              </div>
            </article>

            {/* Today's Periods Card */}
            <article className="md:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-xl flex flex-col justify-between gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Today&apos;s teaching periods
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {dayNames[todayDayKey] || todayDayKey} schedule · {activeSchool?.shortName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('timetable')}
                  className="font-mono text-mono-sm text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  Full timetable
                </button>
              </div>

              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {todaySlots.map((slot) => (
                  <div key={slot.period} className="py-gutter-sm flex items-center justify-between gap-gutter-md">
                    <div className="min-w-0">
                      <div className="flex items-center gap-gutter-xs min-w-0">
                        <p
                          className={`font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate ${
                            slot.classes[0]?.badge === 'Cancelled' ? 'line-through opacity-70' : ''
                          }`}
                        >
                          {slot.classes[0]?.title || 'Free period'}
                        </p>
                        {slot.classes[0]?.badge && (
                          <span
                            className={`px-gutter-xs py-0.5 rounded-full font-body text-[10px] leading-none shrink-0 ${
                              slot.classes[0].badge === 'Cancelled'
                                ? 'bg-light-error-container text-light-on-error-container'
                                : slot.classes[0].badge === 'Cover'
                                  ? 'bg-warning-container text-on-warning-container'
                                  : 'bg-light-secondary-container text-light-on-secondary-container'
                            }`}
                          >
                            {slot.classes[0].badge}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {slot.classes[0]?.detail}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-mono-sm ${
                          slot.isLive
                            ? 'text-light-secondary dark:text-dark-secondary font-medium'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {slot.period}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {slot.time}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </div>

          {/* Student Leave Approvals + My Staff Leave */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
            <section
              aria-label="Student leave requests in assigned classes"
              className="md:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Student leave &amp; early pickup
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Requests from families in your assigned class sections
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-light-secondary tabular-nums">
                  {pendingStudentLeavesCount} PENDING
                </span>
              </div>

              {studentLeaves.length === 0 ? (
                <p className="py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
                  No student leave requests right now.
                </p>
              ) : (
                <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {studentLeaves.map((lv) => (
                    <div key={lv.id} className="py-gutter-sm flex flex-col gap-1">
                      <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                            {lv.applicantName} ({lv.studentId})
                          </p>
                          <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container font-body text-label-md text-light-on-surface-variant">
                            {lv.category}
                          </span>
                          <LeaveStatusBadge status={lv.status} />
                        </div>
                        {lv.status === 'Pending' && (
                          <div className="flex items-center gap-gutter-xs flex-wrap">
                            <input
                              type="text"
                              value={leaveNoteDrafts[lv.id] || ''}
                              onChange={(e) =>
                                setLeaveNoteDrafts((p) => ({ ...p, [lv.id]: e.target.value }))
                              }
                              placeholder="Optional note…"
                              aria-label={`Decision note for ${lv.applicantName}`}
                              className="w-36 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-1 font-body text-body-sm"
                            />
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() =>
                                decideLeaveRequest(
                                  lv.id,
                                  'Approved',
                                  (leaveNoteDrafts[lv.id] || '').trim() || 'Cleared by class teacher'
                                )
                              }
                              className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() =>
                                decideLeaveRequest(
                                  lv.id,
                                  'Declined',
                                  (leaveNoteDrafts[lv.id] || '').trim() || 'Please speak with homeroom teacher'
                                )
                              }
                              className="px-gutter-md py-1 rounded-full border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant">{lv.reason}</p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant">
                        {lv.dateRange} · Class {lv.section === '11a' ? 'XI-A' : 'X-B'}
                        {lv.reviewedBy ? ` · Reviewed by ${lv.reviewedBy}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Apply for Staff Duty / Casual Leave */}
            <section
              aria-label="My staff leave requests"
              className="md:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Apply for staff leave
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Sent directly to the Principal for approval
                </p>
              </div>
              <form onSubmit={handleSubmitOwnLeave} className="flex flex-col gap-gutter-sm">
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <select
                    aria-label="Leave type"
                    value={leaveCategory}
                    onChange={(e) => setLeaveCategory(e.target.value)}
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                  >
                    <option value="Duty Leave">Duty Leave</option>
                    <option value="Sick Leave">Sick Leave</option>
                    <option value="Family Leave">Family Leave</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={leaveDateRange}
                    onChange={(e) => setLeaveDateRange(e.target.value)}
                    placeholder="e.g. Dec 23, 2026"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Reason & substitution handover note..."
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm resize-none"
                />
                <button
                  type="submit"
                  disabled={isMutating}
                  className="self-end px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
                >
                  Submit request
                </button>
              </form>

              {myStaffLeaves.length > 0 && (
                <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant pt-1 border-t border-light-outline-variant">
                  {myStaffLeaves.map((lv) => (
                    <div key={lv.id} className="py-gutter-xs flex items-center justify-between gap-gutter-sm">
                      <div className="min-w-0">
                        <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {lv.category} · {lv.dateRange}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                          {lv.decisionNote || lv.reason}
                        </p>
                      </div>
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <LeaveStatusBadge status={lv.status} />
                        {lv.status === 'Pending' && (
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => withdrawLeaveRequest(lv.id)}
                            className="px-2 py-0.5 rounded-full border border-light-outline-variant text-light-on-surface-variant hover:text-light-error hover:border-light-error/40 font-body text-body-sm cursor-pointer disabled:opacity-50"
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Gradebook Sections + Quick Advisor Note */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
            <section
              aria-label="Gradebook section overview"
              className="md:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {activeSchool?.board || 'CBSE'} Gradebook sections
                </h2>
                <button
                  type="button"
                  onClick={() => setView('gradebook')}
                  className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  Edit marks
                </button>
              </div>

              {!hasAssignedClasses ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No gradebook sections assigned yet.
                </p>
              ) : (
              <div className={`grid grid-cols-1 ${show10b && show11a ? 'sm:grid-cols-2' : ''} gap-gutter-md`}>
                {show10b && (
                  <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col justify-between gap-gutter-sm">
                    <div>
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        Class X-B · Science
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {sec10b.length} scholars · Avg {avg10b}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => publishGradebookSection('10b')}
                      disabled={publishedSections['10b'] || sec10b.length === 0}
                      className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary disabled:opacity-60 font-body text-label-md cursor-pointer self-start"
                    >
                      {publishedSections['10b'] ? 'Published' : 'Publish X-B'}
                    </button>
                  </div>
                )}

                {show11a && (
                  <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col justify-between gap-gutter-sm">
                    <div>
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        Class XI-A · Biology
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {sec11a.length} scholars · Avg {avg11a}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => publishGradebookSection('11a')}
                      disabled={publishedSections['11a'] || sec11a.length === 0}
                      className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary disabled:opacity-60 font-body text-label-md cursor-pointer self-start"
                    >
                      {publishedSections['11a'] ? 'Published' : 'Publish XI-A'}
                    </button>
                  </div>
                )}
              </div>
              )}
            </section>

            <section
              aria-label="Advisor note composer and roster"
              className="md:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Log student advisor note
                </h2>
                <button
                  type="button"
                  onClick={() => setView('students')}
                  className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  My students ({scopedStudents.length})
                </button>
              </div>

              {scopedStudents.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {hasAssignedClasses
                    ? `No students found in ${selectedSectionLabel}.`
                    : 'No students assigned yet.'}
                </p>
              ) : (
                <>
                  <form onSubmit={handleSaveNote} className="flex flex-col sm:flex-row gap-gutter-sm">
                    <select
                      aria-label="Select student for advisor note"
                      value={activeNoteTarget}
                      onChange={(e) => setNoteStudentId(e.target.value)}
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                    >
                      {scopedStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.grade})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Write classroom or parent feedback..."
                      className="flex-1 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                    />
                    <button
                      type="submit"
                      className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0"
                    >
                      Save note
                    </button>
                  </form>

                  <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {scopedStudents.slice(0, 5).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => openStudentProfile(s.id)}
                        className="w-full py-gutter-sm flex items-center justify-between gap-gutter-sm text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high px-1 rounded cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                            {s.name} · {s.grade}
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                            {s.advisorNotes[0] || s.careNote}
                          </p>
                        </div>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums shrink-0">
                          {s.termAttendance}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
        </>
      )}

      {/* TAB 2: HOMEWORK & GRADING */}
      {activeTab === 'homework' && (
        <section
          aria-label="Homework assignments and student submission grading"
          className="flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Homework &amp; submissions
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Assign tasks to your sections and grade student submissions with feedback
              </p>
            </div>
            {hasAssignedClasses && (
              <button
                type="button"
                onClick={() => {
                  if (!hwOpen && isSpecificSection) setHwSection(effectiveSelectedSection);
                  setHwOpen((o) => !o);
                }}
                className="inline-flex items-center gap-1 px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {hwOpen ? 'close' : 'add_task'}
                </span>
                <span>{hwOpen ? 'Close form' : 'Post homework'}</span>
              </button>
            )}
          </div>

          {hasAssignedClasses && hwOpen && (
            <form
              onSubmit={handleCreateAssignment}
              className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">Section</span>
                  <select
                    value={effectiveHwSection}
                    onChange={(e) => setHwSection(e.target.value)}
                    className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                  >
                    {allowedSectionOptions.map((sec) => (
                      <option key={sec} value={sec}>
                        {SECTION_LABELS[sec]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">Subject</span>
                  <input
                    type="text"
                    required
                    value={hwSubject}
                    onChange={(e) => setHwSubject(e.target.value)}
                    className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">Due Date</span>
                  <input
                    type="text"
                    required
                    value={hwDueDate}
                    onChange={(e) => setHwDueDate(e.target.value)}
                    placeholder="e.g. Dec 22, 2026"
                    className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">Max Marks</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={hwMaxMarks}
                    onChange={(e) => setHwMaxMarks(e.target.value)}
                    className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  />
                </label>
              </div>
              <input
                type="text"
                required
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                placeholder="Assignment title (e.g. NCERT Ch 6 Respiration Short Notes)"
                className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
              <textarea
                rows={3}
                value={hwInstructions}
                onChange={(e) => setHwInstructions(e.target.value)}
                placeholder="Instructions for students and parents..."
                className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md resize-none"
              />
              <div className="flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setHwOpen(false)}
                  className="px-gutter-md py-gutter-xs rounded-full font-body text-label-md text-light-on-surface-variant cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isMutating}
                  className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
                >
                  Assign homework
                </button>
              </div>
            </form>
          )}

          {scopedAssignments.length === 0 ? (
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
              {hasAssignedClasses
                ? 'No homework posted for this section yet. Click "Post homework" to create one.'
                : 'Assign a class section via School Admin before posting homework.'}
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              {scopedAssignments.map((asg) => {
                const subs = asg.submissions || [];
                const submittedIds = new Set(subs.map((s) => s.studentId));
                const sectionStudents = scopedStudents.filter(
                  (st) => studentSectionOf(st.grade) === asg.section
                );
                const missingStudents = sectionStudents.filter((st) => !submittedIds.has(st.id));
                return (
                  <article
                    key={asg.id}
                    className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                      <div>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                          CLASS {asg.section === '11a' ? 'XI-A' : 'X-B'} · {asg.subject.toUpperCase()} · DUE {asg.dueDate.toUpperCase()}
                        </span>
                        <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface mt-0.5">
                          {asg.title}
                        </h3>
                        {asg.instructions && (
                          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                            {asg.instructions}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container font-mono text-mono-sm text-light-on-surface">
                          {subs.length} submitted · /{asg.maxMarks}
                        </span>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => deleteAssignment(asg.id)}
                          className="px-gutter-sm py-0.5 rounded-full border border-light-error-container text-light-error font-body text-label-md cursor-pointer disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {missingStudents.length > 0 && (
                      <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high px-gutter-md py-gutter-xs flex flex-wrap items-center gap-gutter-xs">
                        <span className="font-mono text-mono-sm text-light-secondary">
                          NOT SUBMITTED ({missingStudents.length}):
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {missingStudents.map((st) => `${st.name} (${st.id})`).join(', ')}
                        </span>
                      </div>
                    )}

                    {subs.length === 0 ? (
                      <p className="font-body text-body-sm text-light-on-surface-variant border-t border-light-outline-variant pt-gutter-sm">
                        Awaiting student submissions.
                      </p>
                    ) : (
                      <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant border-t border-light-outline-variant">
                        {subs.map((sub) => {
                          const key = `${asg.id}:${sub.studentId}`;
                          const draft = gradeDrafts[key] || {
                            marks: sub.marks ?? Math.round((asg.maxMarks || 20) * 0.85),
                            feedback: sub.feedback || '',
                          };
                          return (
                            <div key={sub.studentId} className="py-gutter-sm flex flex-col gap-gutter-xs">
                              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                                <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                                  {sub.studentName}{' '}
                                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                                    ({sub.studentId}) · {sub.submittedAt}
                                  </span>
                                </p>
                                <span
                                  className={`px-gutter-sm py-0.5 rounded-full font-body text-label-md ${
                                    sub.status === 'Graded'
                                      ? 'bg-success-container text-on-success-container'
                                      : 'bg-warning-container text-on-warning-container'
                                  }`}
                                >
                                  {sub.status === 'Graded'
                                    ? `Graded · ${sub.marks}/${asg.maxMarks}`
                                    : 'Awaiting grade'}
                                </span>
                              </div>
                              <p className="font-body text-body-sm text-light-on-surface-variant bg-light-surface-container-low dark:bg-dark-surface-container-high p-gutter-sm rounded-md">
                                {sub.text}
                              </p>
                              <div className="flex flex-wrap items-center gap-gutter-sm pt-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={asg.maxMarks || 100}
                                  aria-label={`Marks for ${sub.studentName}`}
                                  value={draft.marks}
                                  onChange={(e) =>
                                    setGradeDrafts((prev) => ({
                                      ...prev,
                                      [key]: { ...draft, marks: e.target.value },
                                    }))
                                  }
                                  className="w-20 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-1 font-mono text-mono-sm"
                                />
                                <input
                                  type="text"
                                  aria-label={`Feedback for ${sub.studentName}`}
                                  value={draft.feedback}
                                  onChange={(e) =>
                                    setGradeDrafts((prev) => ({
                                      ...prev,
                                      [key]: { ...draft, feedback: e.target.value },
                                    }))
                                  }
                                  placeholder="Short constructive feedback..."
                                  className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-1.5 font-body text-body-sm"
                                />
                                <button
                                  type="button"
                                  disabled={isMutating}
                                  onClick={() => handleGradeSubmit(asg, sub)}
                                  className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0 disabled:opacity-60"
                                >
                                  {sub.status === 'Graded' ? 'Update grade' : 'Save grade'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: CLASS CIRCULARS */}
      {activeTab === 'circulars' && (
        <NoticesFeed
          key={isSpecificSection ? effectiveSelectedSection : 'all'}
          title="Class circulars & announcements"
          subtitle="Post updates directly to students and parents in your assigned sections"
          notices={scopedNotices}
          canCompose={hasAssignedClasses}
          allowedAudiences={['students', 'parents', 'all']}
          allowedSections={allowedSectionOptions}
          defaultAudience="students"
          defaultSection={isSpecificSection ? effectiveSelectedSection : allowedSectionOptions[0] || ''}
          currentUserId={currentUser?.id || ''}
          isMutating={isMutating}
          onPublish={createNotice}
          onDelete={deleteNotice}
        />
      )}

      <GoogleSheetsExportModal
        open={sheetsModalOpen}
        onClose={() => setSheetsModalOpen(false)}
        payload={exportPayload}
        onExported={(result) => {
          if (showToast) {
            showToast(`Exported "${result.title}" to Google Sheets.`);
          }
        }}
      />
    </main>
  );
}
