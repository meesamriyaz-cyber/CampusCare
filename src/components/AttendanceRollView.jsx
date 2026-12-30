import React, { useEffect, useMemo, useState } from 'react';
import { useCampus } from '../context/CampusContext';
import {
  buildAttendanceExportData,
  exportAttendanceCsv,
} from '../utils/attendanceExport';
import {
  formatCutoffLabel,
  formatIsoDateForDisplay,
  getTodayIsoDate,
} from '../utils/dates';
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
    todayIso,
    rollStudents,
    rollSubmissions,
    rollSubmittedAt,
    settings,
    fetchAttendanceByDate,
    setRollStudentStatus,
    markRemainingPresent,
    submitRoll,
    setView,
    showToast,
  } = useCampus();
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const resolvedTodayIso = todayIso || getTodayIsoDate();
  const [selectedDate, setSelectedDate] = useState(resolvedTodayIso);
  const [historicalData, setHistoricalData] = useState(null);
  const [loadingDate, setLoadingDate] = useState(false);

  const isViewingToday = selectedDate === resolvedTodayIso;

  useEffect(() => {
    if (isViewingToday) {
      setHistoricalData(null);
      setLoadingDate(false);
      return;
    }
    let cancelled = false;
    setLoadingDate(true);
    fetchAttendanceByDate(selectedDate)
      .then((res) => {
        if (!cancelled) setHistoricalData(res);
      })
      .catch((err) => {
        if (!cancelled && showToast) {
          showToast(err?.message || 'Unable to load attendance log for that date.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDate(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDate, isViewingToday, fetchAttendanceByDate, showToast]);

  const activeRollStudents = isViewingToday
    ? rollStudents
    : historicalData?.rollStudents || [];
  const activeRollSubmissions = isViewingToday
    ? rollSubmissions || {}
    : historicalData?.rollSubmissions || {};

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
    : activeRollStudents.filter((s) => {
        if (isFaculty && (!s.section || !allowedSectionOptions.includes(s.section))) return false;
        if (isSpecificSection && s.section !== effectiveSection) return false;
        return true;
      });

  const relevantSections = isSpecificSection ? [effectiveSection] : allowedSectionOptions;
  const activeSubmissionMeta = isSpecificSection
    ? activeRollSubmissions[effectiveSection] || null
    : null;
  const currentRollSubmitted = isSpecificSection
    ? Boolean(activeSubmissionMeta?.submitted)
    : relevantSections.length > 0 &&
      relevantSections.every((sec) => Boolean(activeRollSubmissions[sec]?.submitted));
  const currentRollSubmittedAt = isSpecificSection
    ? activeSubmissionMeta?.submittedAt || ''
    : relevantSections
        .map((sec) => activeRollSubmissions[sec]?.submittedAt)
        .find(Boolean) || (isViewingToday ? rollSubmittedAt : '');
  const currentRoomLine = isSpecificSection
    ? [
        rollSubmissions?.[effectiveSection]?.teacherName || activeSubmissionMeta?.submittedByName,
        rollSubmissions?.[effectiveSection]?.room,
      ]
        .filter(Boolean)
        .join(' · ')
    : activeSchool?.rollTeacherRoom || '';
  const cutoffLabel = formatCutoffLabel(settings?.rollCutoff);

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

  const reloadHistoricalIfNeeded = async () => {
    if (isViewingToday) return;
    try {
      const fresh = await fetchAttendanceByDate(selectedDate);
      setHistoricalData(fresh);
    } catch {
      // handled elsewhere
    }
  };

  const handleSetStatus = async (student, status) => {
    try {
      await setRollStudentStatus(
        student.id,
        status,
        selectedDate,
        student.section || (isSpecificSection ? effectiveSection : undefined)
      );
      await reloadHistoricalIfNeeded();
    } catch {
      // toast handled by mutation
    }
  };

  const handleMarkAllPresent = async () => {
    try {
      await markRemainingPresent(
        isSpecificSection ? effectiveSection : undefined,
        selectedDate
      );
      await reloadHistoricalIfNeeded();
    } catch {
      // toast handled by mutation
    }
  };

  const handleSubmitRoll = async () => {
    try {
      await submitRoll(isSpecificSection ? effectiveSection : undefined, selectedDate);
      await reloadHistoricalIfNeeded();
    } catch {
      // toast handled by mutation
    }
  };

  const exportPayload = useMemo(
    () =>
      buildAttendanceExportData({
        school: activeSchool,
        sectionLabel,
        rollStudents: visibleRollStudents,
        rollSubmitted: currentRollSubmitted,
        rollSubmittedAt: currentRollSubmittedAt,
        teacherName:
          activeSubmissionMeta?.submittedByName ||
          rollSubmissions?.[effectiveSection]?.teacherName ||
          currentUser?.name ||
          '',
        dateStr: selectedDate,
      }),
    [
      activeSchool,
      sectionLabel,
      visibleRollStudents,
      currentRollSubmitted,
      currentRollSubmittedAt,
      activeSubmissionMeta?.submittedByName,
      rollSubmissions,
      effectiveSection,
      currentUser?.name,
      selectedDate,
    ]
  );

  const handleExportCsv = () => {
    if (visibleRollStudents.length === 0) return;
    exportAttendanceCsv(exportPayload);
    if (showToast) {
      showToast(`Downloaded ${sectionLabel} attendance roll (${selectedDate}) as CSV.`);
    }
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Page Header + Quick Actions */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center gap-gutter-sm flex-wrap">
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
              · {activeSchool?.shortName?.toUpperCase()}
              {currentRoomLine ? ` · ${currentRoomLine.toUpperCase()}` : ''}
            </span>
          </div>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            {sectionLabel} Attendance roll
          </h1>
          <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {isViewingToday
              ? `Today · ${formatIsoDateForDisplay(selectedDate)}`
              : `Register archive · ${formatIsoDateForDisplay(selectedDate)}`}
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm flex-wrap">
          <label className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              calendar_today
            </span>
            <input
              type="date"
              aria-label="Attendance date"
              value={selectedDate}
              max={resolvedTodayIso}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="bg-transparent focus:outline-none cursor-pointer font-mono text-mono-sm"
            />
          </label>
          <button
            type="button"
            disabled={!hasAssignedClasses || visibleRollStudents.length === 0 || loadingDate}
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
            disabled={!hasAssignedClasses || visibleRollStudents.length === 0 || loadingDate}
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
            disabled={!hasAssignedClasses || visibleRollStudents.length === 0 || loadingDate}
            onClick={handleMarkAllPresent}
            className="px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low disabled:opacity-50 cursor-pointer font-body text-label-lg"
          >
            {isSpecificSection
              ? `Mark ${SECTION_LABELS[effectiveSection]} present`
              : 'Mark remaining present'}
          </button>
          <button
            type="button"
            disabled={!hasAssignedClasses || loadingDate}
            onClick={handleSubmitRoll}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container disabled:opacity-50 cursor-pointer font-body text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              fact_check
            </span>
            <span>
              {currentRollSubmitted
                ? isSpecificSection
                  ? `${SECTION_LABELS[effectiveSection]} submitted`
                  : 'All rolls submitted'
                : isSpecificSection
                  ? `Submit ${SECTION_LABELS[effectiveSection]} roll`
                  : 'Submit roll'}
            </span>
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
              {isFaculty ? 'All assigned' : 'All classes'} (
              {activeRollStudents.filter(
                (s) => !isFaculty || (s.section && allowedSectionOptions.includes(s.section))
              ).length}
              )
            </button>
          )}
          {allowedSectionOptions.map((sec) => {
            const count = activeRollStudents.filter((s) => s.section === sec).length;
            const secSubmitted = Boolean(activeRollSubmissions[sec]?.submitted);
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
                {SECTION_LABELS[sec]} ({count}){secSubmitted ? ' · ✓' : ''}
              </button>
            );
          })}
          {!isViewingToday && (
            <button
              type="button"
              onClick={() => setSelectedDate(resolvedTodayIso)}
              className="ml-auto font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
            >
              Return to today
            </button>
          )}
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
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            {isViewingToday ? 'Morning homeroom roster' : `Attendance register · ${formatIsoDateForDisplay(selectedDate)}`}
          </span>
          <span
            className={`font-mono text-mono-sm ${
              currentRollSubmitted ? 'text-success' : 'text-light-secondary dark:text-dark-secondary'
            }`}
          >
            {loadingDate
              ? 'LOADING REGISTER…'
              : currentRollSubmitted
                ? `VERIFIED${currentRollSubmittedAt ? ` · ${currentRollSubmittedAt}` : ''}${
                    activeSubmissionMeta?.submittedByName ? ` · ${activeSubmissionMeta.submittedByName.toUpperCase()}` : ''
                  }`
                : isViewingToday
                  ? `CUTOFF ${cutoffLabel.toUpperCase()} · OPEN`
                  : 'NOT SUBMITTED'}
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
                          onClick={() => handleSetStatus(student, state)}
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
