import React, { useMemo, useState } from 'react';
import { useCampus } from '../context/CampusContext';
import { downloadSafeCsv } from '../utils/csv';

const SECTION_META = {
  '10b': { label: 'Class X-B', defaultGrade: 'X-B' },
  '11a': { label: 'Class XI-A', defaultGrade: 'XI-A' },
};

function studentSectionOf(grade) {
  const g = String(grade || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (g.includes('xi') || g.includes('11') || g.includes('viii') || g.includes('vb')) return '11a';
  if (g.includes('xb') || g.includes('10b') || g.includes('vii') || g.includes('iv') || g.includes('10a')) return '10b';
  return '10b';
}

export function StudentsView() {
  const {
    activeSchool,
    role,
    currentUser,
    students,
    selectedStudentId,
    setSelectedStudentId,
    openStudentProfile,
    enrollStudent,
    setView,
    showToast,
  } = useCampus();

  const isFaculty = role === 'faculty';
  const assignedSections = Array.isArray(currentUser?.assignedSections)
    ? currentUser.assignedSections.filter((sec) => sec === '10b' || sec === '11a')
    : [];
  const allowedSectionOptions = isFaculty ? assignedSections : ['10b', '11a'];
  const hasAssignedClasses = !isFaculty || allowedSectionOptions.length > 0;
  const canEnroll =
    role === 'school_admin' || role === 'admin' || (isFaculty && allowedSectionOptions.length > 0);
  const canAcademic = role === 'school_admin' || role === 'admin' || role === 'faculty';
  const isViewer = role === 'student' || role === 'parent';

  const [query, setQuery] = useState('');
  const [selectedSection, setSelectedSection] = useState(
    allowedSectionOptions.length === 1 ? allowedSectionOptions[0] : 'all'
  );
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newGrade, setNewGrade] = useState(
    allowedSectionOptions[0] ? SECTION_META[allowedSectionOptions[0]].defaultGrade : 'X-B'
  );
  const [newGuardian, setNewGuardian] = useState('');
  const [newParentEmail, setNewParentEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newBusRoute, setNewBusRoute] = useState('');
  const [newAllergies, setNewAllergies] = useState('');
  const [newOpeningFeeAmount, setNewOpeningFeeAmount] = useState('');
  const [newOpeningFeeHead, setNewOpeningFeeHead] = useState('Admission & Term II Tuition');
  const [newCare, setNewCare] = useState('');

  const effectiveSection =
    !hasAssignedClasses
      ? 'none'
      : selectedSection === 'all' && allowedSectionOptions.length > 1
        ? 'all'
        : allowedSectionOptions.includes(selectedSection)
          ? selectedSection
          : allowedSectionOptions[0];

  const scopedStudents = useMemo(() => {
    if (isViewer) return students;
    if (!hasAssignedClasses) return [];
    return students.filter((s) => {
      const sec = studentSectionOf(s.grade);
      if (isFaculty && !allowedSectionOptions.includes(sec)) return false;
      if (effectiveSection !== 'all' && sec !== effectiveSection) return false;
      return true;
    });
  }, [students, isViewer, hasAssignedClasses, isFaculty, allowedSectionOptions, effectiveSection]);

  const filteredStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedStudents.filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.grade.toLowerCase().includes(q)
      );
    });
  }, [scopedStudents, query]);

  const activeStudent =
    filteredStudents.find((s) => s.id === selectedStudentId) ||
    filteredStudents[0] ||
    scopedStudents[0];

  const totalEnrolled = isFaculty
    ? scopedStudents.length
    : activeSchool?.metrics?.studentCount ?? students.length;

  const effectiveNewGrade =
    isFaculty && allowedSectionOptions.length > 0
      ? allowedSectionOptions.includes(studentSectionOf(newGrade))
        ? newGrade
        : SECTION_META[allowedSectionOptions[0]].defaultGrade
      : newGrade;

  const handleEnrollSubmit = (e) => {
    e.preventDefault();
    if (!newName.trim() || !newGuardian.trim()) return;
    enrollStudent({
      name: newName,
      studentEmail: newEmail.trim(),
      parentEmail: newParentEmail.trim(),
      grade: effectiveNewGrade,
      guardianName: newGuardian,
      guardianPhone: newPhone.trim(),
      busRoute: newBusRoute.trim(),
      allergies: newAllergies.trim(),
      openingFeeAmount: Number(newOpeningFeeAmount) > 0 ? Number(newOpeningFeeAmount) : 0,
      openingFeeHead: newOpeningFeeHead.trim(),
      careNote: newCare.trim(),
    });
    setNewName('');
    setNewEmail('');
    setNewParentEmail('');
    setNewGuardian('');
    setNewPhone('');
    setNewBusRoute('');
    setNewAllergies('');
    setNewOpeningFeeAmount('');
    setNewCare('');
    setEnrollOpen(false);
  };

  const handleExportStudentsCsv = () => {
    const headers = [
      'Student ID',
      'Name',
      'Class',
      'Status Today',
      'Attendance',
      'CGPA / Index',
      'Bus Route',
      'Fee Status',
      'Guardian Summary',
      'Allergies',
    ];
    const rows = filteredStudents.map((s) => [
      s.id,
      s.name,
      s.grade,
      s.statusToday,
      s.termAttendance,
      s.gpa,
      s.busRoute,
      s.feeStatus,
      s.guardianSummary,
      s.allergies,
    ]);
    downloadSafeCsv(`${activeSchool?.id || 'school'}-students.csv`, headers, rows);
    if (showToast) {
      showToast(`Exported ${rows.length} student record(s) to CSV.`);
    }
  };

  const renderStatusPill = (status, text) => {
    if (status === 'Late') {
      return (
        <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-body text-label-md shrink-0">
          {text}
        </span>
      );
    }
    if (status === 'Excused') {
      return (
        <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-body text-label-md shrink-0">
          {text}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md shrink-0">
        {text}
      </span>
    );
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-md md:gap-gutter-lg">
      {/* Mobile Header */}
      <div className="flex md:hidden items-baseline justify-between">
        <h1 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">
          Students
        </h1>
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          {totalEnrolled.toLocaleString('en-IN')} enrolled
        </span>
      </div>

      {/* Desktop Header */}
      <div className="hidden md:flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {totalEnrolled.toLocaleString('en-IN')} ENROLLED · {activeSchool?.name?.toUpperCase()} ·{' '}
            {activeSchool?.board}
          </span>
          <h1 className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface">
            Student directory
          </h1>
        </div>

        <div className="flex items-center gap-gutter-sm">
          {canAcademic && (
            <>
              <button
                type="button"
                onClick={() => setView('attendance-roll')}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change cursor-pointer font-body text-label-md"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  fact_check
                </span>
                <span>Attendance roll</span>
              </button>

              <button
                type="button"
                onClick={() => setView('gradebook')}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change cursor-pointer font-body text-label-md"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  school
                </span>
                <span>Gradebook</span>
              </button>

              <button
                type="button"
                disabled={filteredStudents.length === 0}
                onClick={handleExportStudentsCsv}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change cursor-pointer font-body text-label-md disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  download
                </span>
                <span>Export CSV</span>
              </button>
            </>
          )}

          {!isViewer && (
            <div className="relative">
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                placeholder="Search name or ID..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9 pr-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary w-60"
              />
            </div>
          )}

          {canEnroll && (
            <button
              type="button"
              onClick={() => setEnrollOpen((o) => !o)}
              className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors duration-state-change cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                person_add
              </span>
              <span className="font-body text-label-lg">Enroll student</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Search Pill & Quick Actions */}
      <div className="flex md:hidden flex-col gap-gutter-sm">
        {!isViewer && (
          <div className="relative">
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              placeholder="Search student or ID..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9 pr-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none"
            />
          </div>
        )}
        {(canAcademic || canEnroll) && (
          <div className="flex items-center gap-gutter-xs overflow-x-auto">
            {canAcademic && (
              <>
                <button
                  type="button"
                  onClick={() => setView('attendance-roll')}
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container font-body text-label-md whitespace-nowrap"
                >
                  Morning Roll
                </button>
                <button
                  type="button"
                  onClick={() => setView('gradebook')}
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container font-body text-label-md whitespace-nowrap"
                >
                  Gradebook
                </button>
              </>
            )}
            {canEnroll && (
              <button
                type="button"
                onClick={() => setEnrollOpen((o) => !o)}
                className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md whitespace-nowrap"
              >
                + Enroll
              </button>
            )}
          </div>
        )}
      </div>

      {/* Class / Section Filter Chips */}
      {!isViewer && hasAssignedClasses && (
        <div
          aria-label="Filter students by class section"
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
            const count = students.filter((s) => studentSectionOf(s.grade) === sec).length;
            const active = effectiveSection === sec;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => {
                  setSelectedSection(sec);
                  if (isFaculty) setNewGrade(SECTION_META[sec].defaultGrade);
                }}
                className={`px-gutter-md py-1 rounded-full font-body text-label-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant'
                }`}
              >
                {SECTION_META[sec].label} ({count})
              </button>
            );
          })}
        </div>
      )}

      {!isViewer && !hasAssignedClasses && (
        <div className="bg-warning-container/40 border border-light-outline-variant rounded-lg p-gutter-lg text-center">
          <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
            No class sections are assigned to your account yet
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            Contact your School Admin to assign your class section(s) before viewing students.
          </p>
        </div>
      )}

      {/* Inline Enroll Student Form */}
      {canEnroll && enrollOpen && (
        <form
          onSubmit={handleEnrollSubmit}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-title-md">
              Enroll student at {activeSchool?.shortName}
            </h2>
            <button
              type="button"
              onClick={() => setEnrollOpen(false)}
              className="font-body text-label-md text-light-on-surface-variant cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Full name</span>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Aariz Lone"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Student email (creates login)
              </span>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="e.g. aariz@school.edu.in"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Class / Section</span>
              {isFaculty ? (
                <select
                  value={effectiveNewGrade}
                  onChange={(e) => setNewGrade(e.target.value)}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                >
                  {allowedSectionOptions.map((sec) => (
                    <option key={sec} value={SECTION_META[sec].defaultGrade}>
                      {SECTION_META[sec].label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={newGrade}
                  onChange={(e) => setNewGrade(e.target.value)}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
              )}
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Guardian name</span>
              <input
                type="text"
                required
                value={newGuardian}
                onChange={(e) => setNewGuardian(e.target.value)}
                placeholder="Parent or guardian"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Parent email (links portal login)
              </span>
              <input
                type="email"
                value={newParentEmail}
                onChange={(e) => setNewParentEmail(e.target.value)}
                placeholder="e.g. parent@home.in"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Phone</span>
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+91 94190 XXXXX"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-sm"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Bus route</span>
              <input
                type="text"
                value={newBusRoute}
                onChange={(e) => setNewBusRoute(e.target.value)}
                placeholder="e.g. #03 Boulevard Route"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Allergies / medical</span>
              <input
                type="text"
                value={newAllergies}
                onChange={(e) => setNewAllergies(e.target.value)}
                placeholder="None reported"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Opening fee challan (₹ INR)</span>
              <input
                type="number"
                min={0}
                value={newOpeningFeeAmount}
                onChange={(e) => setNewOpeningFeeAmount(e.target.value)}
                placeholder="Optional, e.g. 14500"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-sm"
              />
            </label>
            {Number(newOpeningFeeAmount) > 0 && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">Opening fee head</span>
                <input
                  type="text"
                  value={newOpeningFeeHead}
                  onChange={(e) => setNewOpeningFeeHead(e.target.value)}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
              </label>
            )}
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Care / admission note</span>
              <input
                type="text"
                value={newCare}
                onChange={(e) => setNewCare(e.target.value)}
                placeholder="Optional intake note"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Admitting a student automatically adds them to today&apos;s attendance roll and gradebook roster for their class section.
          </p>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer"
            >
              Complete enrollment
            </button>
          </div>
        </form>
      )}

      {/* Mobile Featured Student Care Card */}
      {activeStudent && (
        <article className="md:hidden bg-light-primary text-light-on-primary rounded-xl p-gutter-lg flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => openStudentProfile(activeStudent.id)}
            className="flex items-center gap-gutter-sm text-left min-w-0"
          >
            <div className="w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-primary flex items-center justify-center shrink-0">
              <span className="font-body text-label-lg">{activeStudent.initials}</span>
            </div>
            <div className="min-w-0">
              <p className="font-headline text-title-md text-light-on-primary truncate">
                {activeStudent.name}
              </p>
              <p className="font-mono text-mono-sm text-light-on-primary-container truncate">
                Class {activeStudent.grade} · {activeStudent.busRoute} · {activeStudent.termAttendance}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => openStudentProfile(activeStudent.id)}
            className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary shrink-0 font-body text-label-md"
          >
            Profile
          </button>
        </article>
      )}

      {/* 12-Col Split: Student Roster (7 cols) + Live Student Profile Inspector (5 cols) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
        <section
          aria-label="Student roster"
          className="md:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden"
        >
          <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-between">
            <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Active students
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              Showing {filteredStudents.length} record{filteredStudents.length === 1 ? '' : 's'}
            </span>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
              <p className="font-body text-body-md text-light-on-surface-variant">
                {query
                  ? `No students match “${query}” at ${activeSchool?.shortName}.`
                  : `No students enrolled yet at ${activeSchool?.name}.`}
              </p>
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container font-body text-label-md cursor-pointer"
                >
                  Clear search
                </button>
              ) : canEnroll ? (
                <button
                  type="button"
                  onClick={() => setEnrollOpen(true)}
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
                >
                  Enroll first student
                </button>
              ) : null}
            </div>
          ) : (
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {filteredStudents.map((s) => {
                const isSelected = activeStudent?.id === s.id;
                const isExcused = s.statusToday === 'Excused';
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedStudentId(s.id);
                    }}
                    onDoubleClick={() => openStudentProfile(s.id)}
                    className={`w-full text-left px-gutter-md md:px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md transition-colors duration-state-change cursor-pointer ${
                      isSelected
                        ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high'
                        : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                    }`}
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          isExcused
                            ? 'bg-light-error-container text-light-on-error-container'
                            : isSelected
                              ? 'bg-light-primary text-light-on-primary'
                              : 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                        }`}
                      >
                        <span className="font-body text-label-md">{s.initials}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                          {s.name}
                        </p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {s.id} · Class {s.grade} · {s.campusName}
                        </p>
                      </div>
                    </div>
                    {renderStatusPill(s.statusToday, s.statusBadgeText)}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Desktop Student Profile Inspector */}
        {activeStudent ? (
          <aside
            aria-label="Student profile details"
            className="hidden md:flex md:col-span-5 bg-light-primary text-light-on-primary rounded-lg p-gutter-xl flex-col gap-gutter-lg"
          >
            <div className="flex items-center gap-gutter-md">
              <div className="w-14 h-14 rounded-full bg-light-surface-container-lowest text-light-primary flex items-center justify-center shrink-0">
                <span className="font-headline text-headline-md">{activeStudent.initials}</span>
              </div>
              <div>
                <h2 className="font-headline text-headline-md text-light-on-primary">
                  {activeStudent.name}
                </h2>
                <p className="font-mono text-mono-sm text-light-on-primary-container">
                  {activeStudent.id} · {activeStudent.campusName} · Class {activeStudent.grade}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <div className="p-gutter-md rounded-md bg-light-primary-container">
                <span className="font-body text-body-sm text-light-on-primary-container">
                  Term attendance
                </span>
                <p className="font-headline text-headline-md text-light-on-primary tabular-nums mt-gutter-xs">
                  {activeStudent.termAttendance}
                </p>
              </div>
              <div className="p-gutter-md rounded-md bg-light-primary-container">
                <span className="font-body text-body-sm text-light-on-primary-container">
                  Term II fees
                </span>
                <p className="font-headline text-headline-md text-light-on-primary tabular-nums mt-gutter-xs">
                  {activeStudent.feeStatus}
                </p>
              </div>
            </div>

            <div className="p-gutter-md rounded-md bg-light-primary-container flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-primary-container">
                Guardian &amp; Care Notes
              </span>
              <p className="font-body text-body-md text-light-on-primary">
                {activeStudent.guardianSummary}
              </p>
              <p className="font-body text-body-sm text-light-on-primary-container">
                {activeStudent.careNote}
              </p>
            </div>

            <div className="flex items-center gap-gutter-sm">
              {canAcademic && (
                <button
                  type="button"
                  onClick={() =>
                    showToast(`Message thread opened with ${(activeStudent.guardianSummary || '').split(' · ')[0] || 'guardian'}.`)
                  }
                  className="flex-1 py-gutter-sm rounded-full bg-light-surface-container-lowest text-light-primary font-body text-label-md cursor-pointer hover:bg-light-surface-variant transition-colors duration-state-change"
                >
                  Message guardian
                </button>
              )}
              <button
                type="button"
                onClick={() => openStudentProfile(activeStudent.id)}
                className="flex-1 py-gutter-sm rounded-full bg-light-primary-container text-light-on-primary border border-light-on-primary-container font-body text-label-md cursor-pointer hover:opacity-90 transition-opacity duration-state-change"
              >
                {role === 'finance' ? 'View summary' : 'View transcript'}
              </button>
            </div>
          </aside>
        ) : (
          <aside className="hidden md:flex md:col-span-5 bg-light-primary text-light-on-primary rounded-lg p-gutter-xl flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md text-light-on-primary">
              Ready for student admissions
            </h2>
            <p className="font-body text-body-md text-light-on-primary-container">
              Click &ldquo;Enroll student&rdquo; to admit your first student into{' '}
              {activeSchool?.name}. IDs will automatically use prefix {activeSchool?.code || 'SC'}.
            </p>
          </aside>
        )}
      </div>
    </main>
  );
}
