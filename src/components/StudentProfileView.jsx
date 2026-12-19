import React, { useState } from 'react';
import { useCampus } from '../context/CampusContext';

export function StudentProfileView() {
  const { students, role, selectedStudentId, setView, addAdvisorNote, showToast, activeSchool } = useCampus();
  const student = students.find((s) => s.id === selectedStudentId) || students[0];
  const isViewer = role === 'student' || role === 'parent';
  const canAdvise = role === 'school_admin' || role === 'admin' || role === 'faculty';
  const courses = student?.courses || [];
  const attendanceHistory = student?.attendanceHistory || [];
  const guardians = student?.guardians || [];
  const advisorNotes = student?.advisorNotes || [];

  const [activeTab, setActiveTab] = useState('academics');
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [msgSent, setMsgSent] = useState(false);

  if (!student) {
    return (
      <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col items-center justify-center gap-gutter-md text-center">
        <span className="material-symbols-outlined text-[40px] text-light-on-surface-variant" aria-hidden="true">
          school
        </span>
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          {isViewer ? 'No profile linked yet' : `No students enrolled yet in ${activeSchool?.shortName || 'this school'}`}
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
          {isViewer
            ? 'Contact your School Admin to link your student profile.'
            : 'Enroll your first scholar from the Student Directory to view their academic history, attendance, and guardian details.'}
        </p>
        <button
          type="button"
          onClick={() => setView(isViewer ? 'overview' : 'students')}
          className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer"
        >
          {isViewer ? 'Back to home' : 'Go to Student Directory'}
        </button>
      </main>
    );
  }

  const handleSaveNote = (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    addAdvisorNote(student.id, `${noteText.trim()} (Dec 17)`);
    setNoteText('');
    setNoteOpen(false);
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-md md:gap-gutter-lg">
      {/* Desktop Breadcrumb + Contextual Actions */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-gutter-md">
        <button
          type="button"
          onClick={() => setView(isViewer ? 'overview' : 'students')}
          className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span className="font-body text-label-md">
            {isViewer ? 'Back to home' : 'Back to Student directory'}
          </span>
        </button>

        {canAdvise && (
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setNoteOpen((o) => !o)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                edit_note
              </span>
              <span className="font-body text-label-lg">Add advisor note</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMsgSent(true);
                showToast(`Message sent to ${guardians[0]?.name || 'guardian'}.`);
              }}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                chat
              </span>
              <span className="font-body text-label-lg">
                {msgSent ? 'Message sent' : 'Message guardians'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Inline Advisor Note Composer */}
      {canAdvise && noteOpen && (
        <form
          onSubmit={handleSaveNote}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex flex-col sm:flex-row gap-gutter-sm"
        >
          <input
            type="text"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder={`Add advisor note for ${student.name}...`}
            className="flex-1 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
          />
          <button
            type="submit"
            className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
          >
            Save note
          </button>
        </form>
      )}

      {/* Student Hero Banner */}
      <section
        aria-label="Student summary"
        className="bg-light-primary text-light-on-primary rounded-xl p-gutter-lg md:p-gutter-xl flex flex-col md:grid md:grid-cols-12 gap-gutter-md md:gap-gutter-lg md:items-center"
      >
        <div className="md:col-span-7 flex items-center gap-gutter-md md:gap-gutter-lg">
          <div className="w-12 h-12 md:w-16 md:h-16 rounded-full bg-light-surface-container-lowest text-light-primary flex items-center justify-center shrink-0">
            <span className="font-headline text-title-md md:text-headline-md">{student.initials}</span>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <div className="hidden md:flex items-center gap-gutter-sm">
              <span className="font-mono text-mono-sm text-light-on-primary-container">
                {student.id}
              </span>
              <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md">
                {student.statusBadgeText === 'Present' ? 'Present · 8:14 AM' : student.statusBadgeText}
              </span>
            </div>
            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-primary">
              {student.name}
            </h1>
            <p className="font-mono md:font-body text-mono-sm md:text-body-md text-light-on-primary-container">
              Class {student.grade} · {student.campusName} · Class Teacher: {student.advisor}
            </p>
          </div>
        </div>

        <div className="md:col-span-5 grid grid-cols-3 gap-gutter-xs md:gap-gutter-sm">
          <div className="bg-light-primary-container rounded-md md:rounded-lg p-gutter-sm md:p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-body text-body-sm text-light-on-primary-container">CGPA / Index</span>
            <p className="font-headline text-title-md md:text-headline-lg text-light-on-primary tabular-nums">
              {student.gpa}
            </p>
          </div>
          <div className="bg-light-primary-container rounded-md md:rounded-lg p-gutter-sm md:p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-body text-body-sm text-light-on-primary-container">Attendance</span>
            <p className="font-headline text-title-md md:text-headline-lg text-light-on-primary tabular-nums">
              {student.termAttendance}
            </p>
          </div>
          <div className="bg-light-primary-container rounded-md md:rounded-lg p-gutter-sm md:p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-body text-body-sm text-light-on-primary-container">Bus route</span>
            <p className="font-headline text-title-md md:text-headline-lg text-light-on-primary tabular-nums">
              {student.busRoute}
            </p>
          </div>
        </div>
      </section>

      {/* Mobile Section Switcher Tabs */}
      <div role="tablist" aria-label="Profile details" className="flex md:hidden items-center gap-gutter-xs overflow-x-auto">
        {['academics', 'attendance', 'guardians'].map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab)}
              className={`px-gutter-md py-gutter-xs rounded-full font-body text-label-md capitalize ${
                active
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* 12-Col Detail Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
        <section
          aria-label="Student records"
          className="md:col-span-8 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden"
        >
          <div className="hidden md:flex px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high items-center justify-between gap-gutter-md">
            <div
              role="tablist"
              aria-label="Profile sections"
              className="inline-flex items-center gap-gutter-xs p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'academics'}
                onClick={() => setActiveTab('academics')}
                className={`px-gutter-md py-gutter-xs rounded-full font-body text-label-md cursor-pointer ${
                  activeTab === 'academics'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Academic history
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'attendance'}
                onClick={() => setActiveTab('attendance')}
                className={`px-gutter-md py-gutter-xs rounded-full font-body text-label-md cursor-pointer ${
                  activeTab === 'attendance'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Attendance log
              </button>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              TERM II · 2026
            </span>
          </div>

          {activeTab === 'academics' && (
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {courses.length === 0 ? (
                <p className="p-gutter-lg font-body text-body-sm text-light-on-surface-variant">
                  Academic records are restricted or not yet posted for this account.
                </p>
              ) : (
                courses.map((c) => (
                  <div
                    key={c.code}
                    className="px-gutter-md md:px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md"
                  >
                    <div>
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {c.course}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {c.teacher} · {c.room} · {c.period}
                      </p>
                    </div>
                    <div className="flex items-center gap-gutter-md">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {c.score}%
                      </span>
                      <span
                        className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-md ${
                          c.letter.startsWith('A')
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        {c.letter}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {attendanceHistory.length === 0 ? (
                <p className="p-gutter-lg font-body text-body-sm text-light-on-surface-variant">
                  Attendance logs are restricted or not yet posted for this account.
                </p>
              ) : (
                attendanceHistory.map((entry, idx) => (
                  <div
                    key={idx}
                    className="px-gutter-md md:px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md"
                  >
                    <div>
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {entry.date}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {entry.detail}
                      </p>
                    </div>
                    <span
                      className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-md ${
                        entry.status === 'Present'
                          ? 'bg-success-container text-on-success-container'
                          : entry.status === 'Late'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      {entry.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'guardians' && (
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {guardians.length === 0 ? (
                <p className="p-gutter-lg font-body text-body-sm text-light-on-surface-variant">
                  Guardian contact details are not available for this account view.
                </p>
              ) : (
                guardians.map((g) => (
                  <div key={g.phone} className="p-gutter-md flex items-center justify-between gap-gutter-sm">
                    <div>
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {g.name}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {g.relation}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {g.phone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => showToast(`Calling ${g.name} at ${g.phone}...`)}
                      aria-label={`Call ${g.name}`}
                      className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        call
                      </span>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* Right 4 Cols: Guardian Contacts + Care & Medical Summary */}
        <aside aria-label="Guardian contacts and care" className="hidden md:flex md:col-span-4 flex-col gap-gutter-md">
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Guardian contacts
              </h2>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {guardians.length} VERIFIED
              </span>
            </div>

            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {guardians.map((g, idx) => (
                <div
                  key={g.phone}
                  className={`${idx === 0 ? 'pb-gutter-sm' : 'pt-gutter-sm'} flex items-center justify-between gap-gutter-sm`}
                >
                  <div>
                    <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      {g.name}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {g.relation}
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {g.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => showToast(`Calling ${g.name} at ${g.phone}...`)}
                    aria-label={`Call ${g.name}`}
                    className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0 cursor-pointer hover:bg-light-surface-variant transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      call
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Care &amp; transport
            </h2>
            <div className="flex items-center justify-between">
              <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                MI Room status
              </span>
              <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md">
                {student.clinicStatus}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Allergies
              </span>
              <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
                {student.allergies}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Afternoon bus
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {student.afternoonBus}
              </span>
            </div>
            {advisorNotes.map((note, idx) => (
              <p
                key={idx}
                className="mt-gutter-xs p-gutter-sm rounded-md bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-body-sm"
              >
                {note}
              </p>
            ))}
          </section>
        </aside>
      </div>
    </main>
  );
}
