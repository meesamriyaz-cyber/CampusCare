import React, { useState } from 'react';
import { useCampus } from '../context/CampusContext';
import { formatShortDateLabel } from '../utils/dates';

export function StudentProfileView() {
  const {
    students,
    role,
    selectedStudentId,
    setView,
    addAdvisorNote,
    updateStudent,
    deleteStudent,
    isMutating,
    showToast,
    activeSchool,
    messageContacts,
    createConversation,
  } = useCampus();
  const student = students.find((s) => s.id === selectedStudentId) || students[0];
  const isViewer = role === 'student' || role === 'parent';
  const canAdvise = role === 'school_admin' || role === 'admin' || role === 'faculty';
  const canWithdraw = role === 'school_admin' || role === 'admin';
  const courses = student?.courses || [];
  const attendanceHistory = student?.attendanceHistory || [];
  const guardians = student?.guardians || [];
  const advisorNotes = student?.advisorNotes || [];

  const [activeTab, setActiveTab] = useState('academics');
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [openingChat, setOpeningChat] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [editDraft, setEditDraft] = useState({});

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
    addAdvisorNote(student.id, `${noteText.trim()} (${formatShortDateLabel()})`);
    setNoteText('');
    setNoteOpen(false);
  };

  const openEditForm = () => {
    if (editOpen) {
      setEditOpen(false);
      return;
    }
    setEditDraft({
      name: student.name || '',
      grade: student.grade || 'X-B',
      advisor: student.advisor || '',
      guardianName: guardians[0]?.name || '',
      guardianPhone: guardians[0]?.phone || '',
      busRoute: student.busRoute || '',
      allergies: student.allergies || '',
      clinicStatus: student.clinicStatus || 'Cleared',
      careNote: student.careNote || '',
    });
    setNoteOpen(false);
    setEditOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editDraft.name?.trim()) return;
    try {
      await updateStudent(student.id, editDraft);
      setEditOpen(false);
    } catch {
      // toast handled by mutation
    }
  };

  const handleConfirmWithdraw = async () => {
    try {
      await deleteStudent(student.id);
      setWithdrawModalOpen(false);
      setView('students');
    } catch {
      // toast handled by mutation
    }
  };

  const handleMessageGuardian = async () => {
    const guardianName = String(guardians[0]?.name || '').trim().toLowerCase();
    const matched = (messageContacts || []).find((c) => {
      const linked = Array.isArray(c.linkedStudentIds) ? c.linkedStudentIds : [];
      if (linked.includes(student.id)) return true;
      if (
        c.role === 'parent' &&
        guardianName &&
        String(c.name || '').toLowerCase().includes(guardianName.split(' ')[0])
      ) {
        return true;
      }
      return false;
    });

    if (!matched) {
      showToast(
        `No parent login is linked to ${student.name} yet. Opening Messages instead.`
      );
      setView('messages');
      return;
    }

    setOpeningChat(true);
    try {
      await createConversation({ recipientIds: [matched.id], type: 'direct' });
      setView('messages');
    } catch (err) {
      showToast(err?.message || 'Unable to open guardian conversation.');
    } finally {
      setOpeningChat(false);
    }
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
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <button
              type="button"
              onClick={openEditForm}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {editOpen ? 'close' : 'edit'}
              </span>
              <span className="font-body text-label-lg">{editOpen ? 'Close edit' : 'Edit student'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditOpen(false);
                setNoteOpen((o) => !o);
              }}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                edit_note
              </span>
              <span className="font-body text-label-lg">Add advisor note</span>
            </button>

            <button
              type="button"
              disabled={openingChat}
              onClick={handleMessageGuardian}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container cursor-pointer disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                chat
              </span>
              <span className="font-body text-label-lg">
                {openingChat ? 'Opening chat…' : 'Message guardians'}
              </span>
            </button>

            {canWithdraw && (
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(true)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full border border-light-error/40 text-light-error hover:bg-light-error-container cursor-pointer font-body text-label-md"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  person_remove
                </span>
                <span>Withdraw</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Mobile Back & Action Bar */}
      <div className="flex md:hidden flex-wrap items-center justify-between gap-gutter-xs">
        <button
          type="button"
          onClick={() => setView(isViewer ? 'overview' : 'students')}
          className="inline-flex items-center gap-1 text-light-on-surface-variant font-body text-label-md"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span>{isViewer ? 'Home' : 'Students'}</span>
        </button>
        {canAdvise && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={openEditForm}
              className="px-gutter-sm py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-label-md"
            >
              {editOpen ? 'Close' : 'Edit'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditOpen(false);
                setNoteOpen((o) => !o);
              }}
              className="px-gutter-sm py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-label-md"
            >
              Note
            </button>
            <button
              type="button"
              disabled={openingChat}
              onClick={handleMessageGuardian}
              className="px-gutter-sm py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md"
            >
              Message
            </button>
          </div>
        )}
      </div>

      {/* Inline Student Edit Form */}
      {canAdvise && editOpen && (
        <form
          onSubmit={handleSaveEdit}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Edit student record · {student.id}
            </h2>
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              Syncs roll &amp; gradebook
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Full name</span>
              <input
                type="text"
                required
                value={editDraft.name || ''}
                onChange={(e) => setEditDraft((d) => ({ ...d, name: e.target.value }))}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Class / section</span>
              <select
                value={editDraft.grade || 'X-B'}
                onChange={(e) => setEditDraft((d) => ({ ...d, grade: e.target.value }))}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              >
                <option value="X-B">Class X-B</option>
                <option value="XI-A">Class XI-A</option>
                <option value="IX-A">Class IX-A</option>
                <option value="XII-A">Class XII-A</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Class teacher</span>
              <input
                type="text"
                value={editDraft.advisor || ''}
                onChange={(e) => setEditDraft((d) => ({ ...d, advisor: e.target.value }))}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Guardian name</span>
              <input
                type="text"
                value={editDraft.guardianName || ''}
                onChange={(e) => setEditDraft((d) => ({ ...d, guardianName: e.target.value }))}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Guardian phone</span>
              <input
                type="text"
                value={editDraft.guardianPhone || ''}
                onChange={(e) => setEditDraft((d) => ({ ...d, guardianPhone: e.target.value }))}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Bus route</span>
              <input
                type="text"
                value={editDraft.busRoute || ''}
                onChange={(e) => setEditDraft((d) => ({ ...d, busRoute: e.target.value }))}
                placeholder="#04 Lal Chowk or Parent Pickup"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Allergies</span>
              <input
                type="text"
                value={editDraft.allergies || ''}
                onChange={(e) => setEditDraft((d) => ({ ...d, allergies: e.target.value }))}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">MI Room status</span>
              <select
                value={editDraft.clinicStatus || 'Cleared'}
                onChange={(e) => setEditDraft((d) => ({ ...d, clinicStatus: e.target.value }))}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              >
                <option value="Cleared">Cleared</option>
                <option value="Monitoring">Monitoring</option>
                <option value="Action Plan">Action Plan</option>
                <option value="MI Room">MI Room</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Care note</span>
              <input
                type="text"
                value={editDraft.careNote || ''}
                onChange={(e) => setEditDraft((d) => ({ ...d, careNote: e.target.value }))}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
              />
            </label>
          </div>
          <div className="flex items-center justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant text-light-on-surface font-body text-label-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMutating}
              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
            >
              {isMutating ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      )}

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
                {student.statusBadgeText}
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
                    {g.phone && g.phone !== 'Not provided' ? (
                      <a
                        href={`tel:${String(g.phone).replace(/[^+\d]/g, '')}`}
                        aria-label={`Call ${g.name}`}
                        className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          call
                        </span>
                      </a>
                    ) : null}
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
                  {g.phone && g.phone !== 'Not provided' ? (
                    <a
                      href={`tel:${String(g.phone).replace(/[^+\d]/g, '')}`}
                      aria-label={`Call ${g.name}`}
                      className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0 cursor-pointer hover:bg-light-surface-variant transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        call
                      </span>
                    </a>
                  ) : null}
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

      {/* In-app Withdraw Student Confirmation Modal (no window.confirm) */}
      {withdrawModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="withdraw-student-title"
          className="no-print fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md"
          onClick={() => setWithdrawModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-gutter-sm">
              <div className="w-10 h-10 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  person_remove
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <h2
                  id="withdraw-student-title"
                  className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Withdraw {student.name}?
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  This removes {student.id} from the directory, attendance roll, and gradebook, and unlinks them from any connected family accounts. Fee receipts stay archived for accounting.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(false)}
                className="px-gutter-lg py-gutter-xs rounded-full border border-light-outline-variant text-light-on-surface font-body text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={handleConfirmWithdraw}
                className="px-gutter-lg py-gutter-xs rounded-full bg-light-error text-light-on-error font-body text-label-md cursor-pointer disabled:opacity-60"
              >
                Confirm withdraw
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
