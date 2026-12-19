import React, { useMemo, useState } from 'react';
import { useCampus } from '../context/CampusContext';
import {
  buildAttendanceExportData,
  exportAttendanceCsv,
} from '../utils/attendanceExport';
import { GoogleSheetsExportModal } from './GoogleSheetsExportModal';

const SECTION_LABELS = {
  '10b': 'Class X-B',
  '11a': 'Class XI-A',
};

export function AttendanceRollView() {
  const {
    activeSchool,
    role,
    currentUser,
    rollStudents,
    rollSubmitted,
    rollSubmittedAt,
    setRollStudentStatus,
    markRemainingPresent,
    submitRoll,
    setView,
    showToast,
  } = useCampus();
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);

  const isFaculty = role === 'faculty';
  const assignedSections = Array.isArray(currentUser?.assignedSections)
    ? currentUser.assignedSections.filter((sec) => sec === '10b' || sec === '11a')
    : [];
  const allowedSectionOptions = isFaculty ? assignedSections : ['10b', '11a'];
  const hasAssignedClasses = !isFaculty || allowedSectionOptions.length > 0;

  const [selectedSection, setSelectedSection] = useState(
    allowedSectionOptions.length === 1 ? allowedSectionOptions[0] : 'all'
  );
  const effectiveSection =
    !hasAssignedClasses
      ? 'none'
      : selectedSection === 'all' && allowedSectionOptions.length > 1
        ? 'all'
        : allowedSectionOptions.includes(selectedSection)
          ? selectedSection
          : allowedSectionOptions[0];
  const isSpecificSection = effectiveSection === '10b' || effectiveSection === '11a';

  const visibleRollStudents = !hasAssignedClasses
    ? []
    : rollStudents.filter((s) => {
        if (isFaculty && (!s.section || !allowedSectionOptions.includes(s.section))) return false;
        if (isSpecificSection && s.section !== effectiveSection) return false;
        return true;
      });

  const presentCount = visibleRollStudents.filter((s) => s.status === 'present').length;
  const lateCount = visibleRollStudents.filter((s) => s.status === 'late').length;
  const absentCount = visibleRollStudents.filter((s) => s.status === 'absent').length;
  const sectionLabel = isSpecificSection
    ? SECTION_LABELS[effectiveSection]
    : hasAssignedClasses
      ? isFaculty
        ? allowedSectionOptions.map((sec) => SECTION_LABELS[sec]).join(' · ')
        : activeSchool?.rollSectionLabel || 'Morning Class'
      : 'Unassigned';

  const exportPayload = useMemo(
    () =>
      buildAttendanceExportData({
        school: activeSchool,
        sectionLabel,
        rollStudents: visibleRollStudents,
        rollSubmitted,
        rollSubmittedAt,
        teacherName: currentUser?.name || '',
      }),
    [
      activeSchool,
      sectionLabel,
      visibleRollStudents,
      rollSubmitted,
      rollSubmittedAt,
      currentUser?.name,
    ]
  );

  const handleExportCsv = () => {
    if (visibleRollStudents.length === 0) return;
    exportAttendanceCsv(exportPayload);
    if (showToast) {
      showToast(`Downloaded ${sectionLabel} attendance roll as CSV.`);
    }
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Page Header + Quick Actions */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setView('overview')}
              className="inline-flex items-center gap-1 font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>Overview</span>
            </button>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              · {activeSchool?.shortName?.toUpperCase()} · {activeSchool?.rollTeacherRoom?.toUpperCase()}
            </span>
          </div>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            {sectionLabel} Attendance roll
          </h1>
        </div>

        <div className="flex items-center gap-gutter-sm flex-wrap">
          <button
            type="button"
            disabled={!hasAssignedClasses || visibleRollStudents.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low disabled:opacity-50 cursor-pointer font-body text-label-md"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            disabled={!hasAssignedClasses || visibleRollStudents.length === 0}
            onClick={() => setSheetsModalOpen(true)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low disabled:opacity-50 cursor-pointer font-body text-label-md"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              table_view
            </span>
            <span>Google Sheet</span>
          </button>
          <button
            type="button"
            disabled={!hasAssignedClasses || visibleRollStudents.length === 0}
            onClick={() => markRemainingPresent(isSpecificSection ? effectiveSection : undefined)}
            className="px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low disabled:opacity-50 cursor-pointer font-body text-label-lg"
          >
            {isSpecificSection
              ? `Mark ${SECTION_LABELS[effectiveSection]} present`
              : 'Mark remaining present'}
          </button>
          <button
            type="button"
            disabled={!hasAssignedClasses}
            onClick={submitRoll}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container disabled:opacity-50 cursor-pointer font-body text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              fact_check
            </span>
            <span>{rollSubmitted ? 'Roll submitted' : 'Submit roll'}</span>
          </button>
        </div>
      </div>

      {/* Assigned Class Switcher */}
      {hasAssignedClasses ? (
        <div
          aria-label="Filter attendance roll by class section"
          className="flex flex-wrap items-center gap-gutter-xs"
        >
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">
            {isFaculty ? 'MY CLASSES:' : 'CLASS:'}
          </span>
          {allowedSectionOptions.length > 1 && (
            <button
              type="button"
              onClick={() => setSelectedSection('all')}
              className={`px-gutter-md py-1 rounded-full font-body text-label-md transition-colors cursor-pointer ${
                effectiveSection === 'all'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant'
              }`}
            >
              {isFaculty ? 'All assigned' : 'All classes'}
            </button>
          )}
          {allowedSectionOptions.map((sec) => {
            const count = rollStudents.filter((s) => s.section === sec).length;
            const active = effectiveSection === sec;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => setSelectedSection(sec)}
                className={`px-gutter-md py-1 rounded-full font-body text-label-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant'
                }`}
              >
                {SECTION_LABELS[sec]} ({count})
              </button>
            );
          })}
        </div>
      ) : (
        <div className="bg-warning-container/40 border border-light-outline-variant rounded-lg p-gutter-lg text-center">
          <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
            No class sections are assigned to your account yet
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            Ask your School Admin to assign your class section(s) to take morning attendance.
          </p>
        </div>
      )}

      {/* Summary Strip */}
      <section aria-label="Roll summary" className="grid grid-cols-2 md:grid-cols-4 gap-gutter-md">
        <article className="bg-light-primary text-light-on-primary rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-primary-container">Roster size</span>
          <p className="font-headline text-headline-lg text-light-on-primary tabular-nums">
            {visibleRollStudents.length}
          </p>
        </article>
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Present
          </span>
          <p className="font-headline text-headline-lg text-success tabular-nums">{presentCount}</p>
        </article>
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Late
          </span>
          <p className="font-headline text-headline-lg text-warning tabular-nums">{lateCount}</p>
        </article>
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Absent / Excused
          </span>
          <p className="font-headline text-headline-lg text-light-secondary dark:text-dark-secondary tabular-nums">
            {absentCount}
          </p>
        </article>
      </section>

      {/* Interactive Student Roll List */}
      <section
        aria-label="Student attendance list"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden"
      >
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-between gap-gutter-sm">
          <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            Morning homeroom roster
          </span>
          <span
            className={`font-mono text-mono-sm ${
              rollSubmitted ? 'text-success' : 'text-light-secondary dark:text-dark-secondary'
            }`}
          >
            {rollSubmitted ? `VERIFIED · ${rollSubmittedAt || '8:32 AM'}` : 'CUTOFF 8:30 AM · OPEN'}
          </span>
        </div>

        {visibleRollStudents.length === 0 ? (
          <div className="p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
            <p className="font-body text-body-md text-light-on-surface-variant">
              {hasAssignedClasses
                ? `No students on today's roll for ${sectionLabel}.`
                : 'Your attendance roll will appear once a class section is assigned.'}
            </p>
            <button
              type="button"
              onClick={() => setView('students')}
              className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
            >
              Go to Student directory
            </button>
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {visibleRollStudents.map((student) => {
              const isAbsent = student.status === 'absent';
              return (
                <div
                  key={student.id}
                  className="px-gutter-md md:px-gutter-lg py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                >
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        isAbsent
                          ? 'bg-light-error-container text-light-on-error-container'
                          : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                      }`}
                    >
                      <span className="font-body text-label-md">{student.initials}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-gutter-xs flex-wrap">
                        <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                          {student.name}
                        </p>
                        {student.section && SECTION_LABELS[student.section] && (
                          <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-mono text-[10px] text-light-on-surface-variant">
                            {SECTION_LABELS[student.section]}
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums break-words">
                        {student.code}
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-gutter-xs p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high self-start sm:self-auto">
                    {['present', 'late', 'absent'].map((state) => {
                      const active = student.status === state;
                      let activeClass =
                        'text-light-on-surface-variant dark:text-dark-on-surface-variant';
                      if (active && state === 'present') activeClass = 'bg-success text-on-success';
                      if (active && state === 'late') activeClass = 'bg-warning text-on-warning';
                      if (active && state === 'absent')
                        activeClass = 'bg-light-error text-light-on-error';
                      return (
                        <button
                          key={state}
                          type="button"
                          onClick={() => setRollStudentStatus(student.id, state)}
                          className={`px-gutter-md py-gutter-xs rounded-full font-body text-label-md capitalize transition-colors duration-state-change cursor-pointer ${activeClass}`}
                        >
                          {state}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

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
