import React, { useState } from 'react';
import { formatINR, getSchoolRoleProfiles, TIMETABLE_BY_DAY } from '../../data/campusData';
import { useCampus } from '../../context/CampusContext';
import { LeaveStatusBadge, NoticesFeed } from './SharedWorkflowPanels';
import { getCurrentTimetableDay } from '../../utils/dates';

export function StudentWorkspace() {
  const {
    activeSchool,
    currentUser,
    students,
    invoices,
    assignments,
    leaveRequests,
    notices,
    settings,
    timetable,
    isMutating,
    submitAssignment,
    createLeaveRequest,
    withdrawLeaveRequest,
    setView,
  } = useCampus();

  // Strictly isolated: server returns only the authenticated student's single record.
  const student = students[0] || null;
  const studentProfile = getSchoolRoleProfiles(activeSchool, student).student;
  const displayName = student?.name || currentUser?.name || studentProfile.name;
  const firstWord = displayName.split(' ')[0] || displayName;

  // Per-assignment submission draft text
  const [submissionDrafts, setSubmissionDrafts] = useState({});
  const [activeSubmitId, setActiveSubmitId] = useState('');

  // Leave request form state
  const [leaveCategory, setLeaveCategory] = useState('Sick Leave');
  const [leaveDateRange, setLeaveDateRange] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  const pendingHomeworkCount = assignments.filter(
    (a) => !(a.submissions || []).some((sub) => sub.studentId === student?.id)
  ).length;
  const studentDueAmount = invoices
    .filter((inv) => inv.status !== 'Paid')
    .reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
  const studentOpenChallans = invoices.filter((inv) => inv.status !== 'Paid').length;

  const handleTurnIn = async (e, assignmentId) => {
    e.preventDefault();
    const text = (submissionDrafts[assignmentId] || '').trim();
    if (!text) return;
    try {
      await submitAssignment(assignmentId, text);
      setSubmissionDrafts((prev) => ({ ...prev, [assignmentId]: '' }));
      setActiveSubmitId('');
    } catch {
      // toast shown by mutation
    }
  };

  const handleLeaveSubmit = async (e) => {
    e.preventDefault();
    if (!student || !leaveDateRange.trim() || !leaveReason.trim()) return;
    try {
      await createLeaveRequest({
        studentId: student.id,
        category: leaveCategory,
        dateRange: leaveDateRange.trim(),
        reason: leaveReason.trim(),
      });
      setLeaveDateRange('');
      setLeaveReason('');
    } catch {
      // toast shown by mutation
    }
  };

  return (
    <main className="flex-1 max-w-[1140px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Personal Student Header (NO cross-student switcher) */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            STUDENT PORTAL · {activeSchool?.shortName?.toUpperCase()} ({activeSchool?.board}) ·{' '}
            {settings?.termName?.toUpperCase()}
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            Assalam-o-Alaikum, {firstWord}
          </h1>
        </div>

        <div className="flex items-center gap-gutter-sm flex-wrap">
          <button
            type="button"
            onClick={() => setView('messages')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              chat
            </span>
            <span>Message teacher</span>
          </button>
          {student && (
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {student.id} · Class {student.grade}
            </span>
          )}
        </div>
      </div>

      {!student ? (
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
          <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Your scholar profile is not linked yet
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Contact your School Admin at {activeSchool?.shortName} to link your student admission ID to this login account.
          </p>
        </section>
      ) : (
        <>
          {/* Student Hero Summary */}
          <section
            aria-label="My academic summary"
            className="bg-light-primary text-light-on-primary rounded-xl p-gutter-lg md:p-gutter-xl grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-center"
          >
            <div className="md:col-span-6 flex items-center gap-gutter-md">
              <div className="w-14 h-14 rounded-full bg-light-surface-container-lowest text-light-primary flex items-center justify-center shrink-0">
                <span className="font-headline text-headline-md">{student.initials}</span>
              </div>
              <div className="min-w-0">
                <p className="font-mono text-mono-sm text-light-on-primary-container">
                  {student.id} · {student.statusBadgeText}
                </p>
                <h2 className="font-headline text-headline-lg text-light-on-primary truncate">
                  {student.name}
                </h2>
                <p className="font-body text-body-sm text-light-on-primary-container truncate">
                  Class {student.grade} · Advisor: {student.advisor}
                </p>
              </div>
            </div>

            <div className="md:col-span-6 grid grid-cols-3 gap-gutter-sm">
              <div className="bg-light-primary-container rounded-md p-gutter-sm md:p-gutter-md">
                <span className="font-body text-body-sm text-light-on-primary-container">
                  Attendance
                </span>
                <p className="font-headline text-title-md md:text-headline-md text-light-on-primary tabular-nums mt-0.5">
                  {student.termAttendance}
                </p>
              </div>
              <div className="bg-light-primary-container rounded-md p-gutter-sm md:p-gutter-md">
                <span className="font-body text-body-sm text-light-on-primary-container">
                  Score Index
                </span>
                <p className="font-headline text-title-md md:text-headline-md text-light-on-primary tabular-nums mt-0.5">
                  {student.gpa}
                </p>
              </div>
              <div className="bg-light-primary-container rounded-md p-gutter-sm md:p-gutter-md">
                <span className="font-body text-body-sm text-light-on-primary-container">
                  Homework Due
                </span>
                <p className="font-headline text-title-md md:text-headline-md text-light-on-primary tabular-nums mt-0.5">
                  {pendingHomeworkCount}
                </p>
              </div>
            </div>
          </section>

          {/* My Assignments & Homework Submission */}
          <section
            aria-label="My homework and assignments"
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  My homework &amp; assignments
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Submit answers or work links and view marks and teacher feedback
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-secondary tabular-nums">
                {pendingHomeworkCount === 0 ? 'ALL SUBMITTED' : `${pendingHomeworkCount} DUE`}
              </span>
            </div>

            {assignments.length === 0 ? (
              <p className="py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
                No homework assigned to Class {student.grade} right now.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {assignments.map((asg) => {
                  const mySub = (asg.submissions || []).find((s) => s.studentId === student.id);
                  const isOpen = activeSubmitId === asg.id;
                  return (
                    <article key={asg.id} className="py-gutter-md flex flex-col gap-gutter-xs">
                      <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                        <div className="min-w-0">
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            {asg.subject.toUpperCase()} · DUE {asg.dueDate.toUpperCase()} · {asg.createdByName}
                          </span>
                          <h3 className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface mt-0.5">
                            {asg.title}
                          </h3>
                          {asg.instructions && (
                            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                              {asg.instructions}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-gutter-xs shrink-0">
                          {mySub?.status === 'Graded' ? (
                            <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-md">
                              Graded · {mySub.marks}/{asg.maxMarks}
                            </span>
                          ) : mySub ? (
                            <div className="flex items-center gap-gutter-xs">
                              <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-body text-label-md">
                                Submitted
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isOpen) {
                                    setActiveSubmitId('');
                                  } else {
                                    setSubmissionDrafts((prev) => ({
                                      ...prev,
                                      [asg.id]: mySub.text || '',
                                    }));
                                    setActiveSubmitId(asg.id);
                                  }
                                }}
                                className="px-gutter-sm py-0.5 rounded-full border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
                              >
                                {isOpen ? 'Cancel' : 'Edit'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveSubmitId(isOpen ? '' : asg.id)}
                              className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
                            >
                              {isOpen ? 'Cancel' : 'Submit work'}
                            </button>
                          )}
                        </div>
                      </div>

                      {mySub && (
                        <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high p-gutter-sm flex flex-col gap-1">
                          <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                            Your submission ({mySub.submittedAt}): {mySub.text}
                          </p>
                          {mySub.feedback && (
                            <p className="font-body text-body-sm text-light-primary dark:text-dark-primary">
                              Teacher feedback: {mySub.feedback}
                            </p>
                          )}
                        </div>
                      )}

                      {isOpen && mySub?.status !== 'Graded' && (
                        <form
                          onSubmit={(e) => handleTurnIn(e, asg.id)}
                          className="flex flex-col gap-gutter-xs pt-1"
                        >
                          <textarea
                            required
                            rows={2}
                            value={submissionDrafts[asg.id] || ''}
                            onChange={(e) =>
                              setSubmissionDrafts((prev) => ({ ...prev, [asg.id]: e.target.value }))
                            }
                            placeholder="Write your answer summary or paste a safe Google Drive/notebook link..."
                            className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm resize-none"
                          />
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={isMutating}
                              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
                            >
                              {mySub ? 'Update submission' : 'Turn in homework'}
                            </button>
                          </div>
                        </form>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Courses / Marks + Today's Timetable */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
            <section
              aria-label="My subjects and report card"
              className="md:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  My subjects &amp; Term II progress
                </h2>
                <button
                  type="button"
                  onClick={() => setView('gradebook')}
                  className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  My report card
                </button>
              </div>

              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {(student.courses || []).map((c) => (
                  <div key={c.code} className="py-gutter-sm flex items-center justify-between gap-gutter-md">
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                        {c.course}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {c.teacher} · {c.room} · {c.remark}
                      </p>
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {c.score}%
                      </span>
                      <span className="font-headline text-title-md text-light-primary dark:text-dark-primary tabular-nums">
                        {c.letter}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <aside className="md:col-span-5 flex flex-col gap-gutter-md">
              <section
                aria-label="Today's classes"
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Today&apos;s timetable
                  </h2>
                  <button
                    type="button"
                    onClick={() => setView('timetable')}
                    className="font-body text-label-md text-light-primary hover:underline cursor-pointer"
                  >
                    Weekly grid
                  </button>
                </div>
                <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {(timetable?.[getCurrentTimetableDay()] || TIMETABLE_BY_DAY[getCurrentTimetableDay()] || TIMETABLE_BY_DAY.Mon).map((slot) => (
                    <div key={slot.period} className="py-gutter-xs flex items-center justify-between gap-gutter-sm">
                      <div className="min-w-0">
                        <div className="flex items-center gap-gutter-xs min-w-0">
                          <p
                            className={`font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate ${
                              slot.classes[0]?.badge === 'Cancelled' ? 'line-through opacity-70' : ''
                            }`}
                          >
                            {slot.classes[0]?.title || 'Free period'}
                          </p>
                          {slot.classes[0]?.badge && (
                            <span
                              className={`px-1.5 py-0.5 rounded-full font-body text-[10px] leading-none shrink-0 ${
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
                        <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                          {slot.classes[0]?.detail}
                        </p>
                      </div>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums shrink-0">
                        {slot.time}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section
                aria-label="Fee status summary"
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex items-center justify-between gap-gutter-md"
              >
                <div>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    My Term II fee status
                  </span>
                  <p
                    className={`font-headline text-headline-md tabular-nums ${
                      studentDueAmount > 0 ? 'text-light-secondary' : 'text-success'
                    }`}
                  >
                    {studentDueAmount > 0 ? `${formatINR(studentDueAmount)} due` : 'All cleared'}
                  </p>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    {studentOpenChallans > 0
                      ? `${studentOpenChallans} open challan${studentOpenChallans === 1 ? '' : 's'}`
                      : `${invoices.length} receipt${invoices.length === 1 ? '' : 's'} settled`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setView('fees')}
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer shrink-0"
                >
                  View fees
                </button>
              </section>

              <section
                aria-label="Transport and advisor feedback"
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
              >
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Transport &amp; advisor notes
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Morning: {student.busRoute} · Afternoon: {student.afternoonBus}
                </p>
                <div className="p-gutter-sm rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  {student.advisorNotes?.[0] || student.careNote}
                </div>
              </section>
            </aside>
          </div>

          {/* My Leave Requests + School Circulars */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
            <section
              aria-label="My leave requests"
              className="md:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Apply for leave
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Sent to your class teacher ({student.advisor})
                </p>
              </div>
              <form onSubmit={handleLeaveSubmit} className="flex flex-col gap-gutter-sm">
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <select
                    aria-label="Leave category"
                    value={leaveCategory}
                    onChange={(e) => setLeaveCategory(e.target.value)}
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                  >
                    <option value="Sick Leave">Sick Leave</option>
                    <option value="Family Leave">Family Leave</option>
                    <option value="Early Pickup">Early Pickup</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={leaveDateRange}
                    onChange={(e) => setLeaveDateRange(e.target.value)}
                    placeholder="e.g. Dec 20, 2026"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Short reason for leave..."
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm resize-none"
                />
                <button
                  type="submit"
                  disabled={isMutating}
                  className="self-end px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
                >
                  Submit leave
                </button>
              </form>

              {leaveRequests.length > 0 && (
                <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant pt-1 border-t border-light-outline-variant">
                  {leaveRequests.map((lv) => (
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

            <div className="md:col-span-7">
              <NoticesFeed
                title="School & class notices"
                subtitle={`Announcements relevant to Class ${student.grade}`}
                notices={notices}
                canCompose={false}
              />
            </div>
          </div>
        </>
      )}
    </main>
  );
}
