import React, { useState } from 'react';
import { formatINR, getInitials, getSchoolRoleProfiles, ROLE_META } from '../data/campusData';
import { useCampus } from '../context/CampusContext';
import { AccountantWorkspace } from './workspaces/AccountantWorkspace';
import { SchoolAdminWorkspace } from './workspaces/SchoolAdminWorkspace';
import { StudentWorkspace } from './workspaces/StudentWorkspace';
import { TeacherWorkspace } from './workspaces/TeacherWorkspace';
import { ParentPortalView } from './ParentPortalView';
import { LeaveStatusBadge, NoticesFeed } from './workspaces/SharedWorkflowPanels';
import {
  formatCutoffLabel,
  formatHeaderDateLabel,
  formatShortDateLabel,
  getCurrentTimetableDay,
} from '../utils/dates';

export function OverviewView() {
  const {
    activeSchool,
    currentUser,
    students,
    staffDirectory,
    role,
    setView,
    triageItems,
    nudgeHomeroom,
    verifyAllHomerooms,
    careItems,
    assignments,
    leaveRequests,
    notices,
    decideLeaveRequest,
    createNotice,
    deleteNotice,
    isMutating,
    settings,
  } = useCampus();

  const [leaveNoteDrafts, setLeaveNoteDrafts] = useState({});

  if (role === 'school_admin') {
    return <SchoolAdminWorkspace />;
  }
  if (role === 'faculty') {
    return <TeacherWorkspace />;
  }
  if (role === 'finance') {
    return <AccountantWorkspace />;
  }
  if (role === 'student') {
    return <StudentWorkspace />;
  }
  if (role === 'parent') {
    return <ParentPortalView />;
  }

  const metrics = activeSchool?.metrics || {
    studentCount: 0,
    checkedInCount: 0,
    attendancePct: '0.0%',
    attendanceDelta: '+0.0% vs Tue',
    collectedAmount: 0,
    targetAmount: 250000,
    feesPct: 0,
    overdueCount: 0,
    busFleetCount: 4,
  };

  const roleProfiles = getSchoolRoleProfiles(activeSchool, students[0]);
  const profile = roleProfiles[role] || roleProfiles.admin;
  const openCount = triageItems.filter((t) => !t.nudged).length;
  const pendingLeaves = leaveRequests.filter((lv) => lv.status === 'Pending');
  const totalSubmissions = assignments.reduce((sum, a) => sum + (a.submissions?.length || 0), 0);
  const gradedSubmissions = assignments.reduce(
    (sum, a) => sum + (a.submissions || []).filter((s) => s.status === 'Graded').length,
    0
  );
  const greetingName = currentUser?.name
    ? `Good morning, ${currentUser.name}`
    : profile.greetingName;
  const headerDateLabel = formatHeaderDateLabel();
  const shortDateLabel = formatShortDateLabel().toUpperCase();
  const cutoffLabel = formatCutoffLabel(settings?.rollCutoff);
  const todayDayKey = getCurrentTimetableDay();

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-md md:gap-gutter-xl">
      {/* Mobile Greeting (no role-switcher tabs) */}
      <div className="flex items-baseline justify-between md:hidden">
        <h1 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">
          Good morning
        </h1>
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {activeSchool?.board} · {shortDateLabel}
        </span>
      </div>

      {/* Desktop Expressive Editorial Greeting */}
      <div className="hidden md:flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {headerDateLabel} · {activeSchool?.name?.toUpperCase()} ({activeSchool?.board}) ·{' '}
            {settings?.termName?.toUpperCase()}
          </span>
          <h1 className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface">
            {greetingName}
          </h1>
        </div>
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setView('messages')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chat
            </span>
            <span className="font-body text-label-lg">Messages</span>
          </button>
          <button
            type="button"
            onClick={verifyAllHomerooms}
            className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors duration-state-change cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              bolt
            </span>
            <span className="font-body text-label-lg">
              {openCount === 0 ? 'All rolls verified' : 'Verify open rolls'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Chinar Pine Hero Card with SVG Sparkline */}
      <article className="md:hidden bg-light-primary text-light-on-primary rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-gutter-sm">
          <div>
            <span className="font-body text-label-md text-light-on-primary-container">
              Morning attendance · {activeSchool?.shortName}
            </span>
            <p className="font-display text-display-lg-mobile text-light-on-primary tabular-nums mt-0.5">
              {metrics.attendancePct}
            </p>
            <p className="font-body text-body-sm text-light-on-primary-container tabular-nums">
              {metrics.checkedInCount.toLocaleString('en-IN')} /{' '}
              {metrics.studentCount.toLocaleString('en-IN')} checked in
            </p>
          </div>
          <button
            type="button"
            onClick={verifyAllHomerooms}
            className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary shrink-0 font-body text-label-md"
          >
            {openCount === 0 ? 'Verified' : 'Verify all'}
          </button>
        </div>

        <svg viewBox="0 0 320 56" className="w-full h-14 overflow-visible" aria-hidden="true">
          <path
            d="M0,48 C50,44 90,34 140,26 C190,18 240,12 310,6"
            fill="none"
            stroke="#9AD5C5"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="310" cy="6" r="4.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      </article>

      {/* Mobile Horizontal Quick-Care Bento Strip */}
      <div className="flex md:hidden gap-gutter-sm overflow-x-auto pb-gutter-xs snap-x">
        <button
          type="button"
          onClick={() => setView('attendance-roll')}
          className="snap-start shrink-0 w-36 text-left bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs"
        >
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Open rolls
          </span>
          <p className="font-headline text-headline-lg text-light-secondary dark:text-dark-secondary tabular-nums">
            {openCount}
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Morning cutoff
          </span>
        </button>

        <button
          type="button"
          onClick={() => setView('fees')}
          className="snap-start shrink-0 w-36 text-left bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs"
        >
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Term II fees
          </span>
          <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {formatINR(metrics.collectedAmount)}
          </p>
          <span className="font-body text-body-sm text-light-error dark:text-dark-error tabular-nums">
            {metrics.overdueCount} open
          </span>
        </button>

        <button
          type="button"
          onClick={() => setView('care')}
          className="snap-start shrink-0 w-36 text-left bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs"
        >
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Bus fleet
          </span>
          <p className="font-headline text-headline-lg text-success tabular-nums">
            {metrics.busFleetCount}/{metrics.busFleetCount}
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            On schedule
          </span>
        </button>
      </div>

      {/* Desktop Top Bento Row */}
      <div className="hidden md:grid grid-cols-12 gap-gutter-lg items-stretch">
        <article className="col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-xl flex flex-col justify-between gap-gutter-lg">
          <div className="flex items-start justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Morning attendance curve
              </span>
              <div className="flex items-baseline gap-gutter-sm">
                <p className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {metrics.attendancePct}
                </p>
                <span
                  role="status"
                  className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md"
                >
                  {metrics.attendanceDelta}
                </span>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {metrics.checkedInCount.toLocaleString('en-IN')} of{' '}
                {metrics.studentCount.toLocaleString('en-IN')} students checked in at{' '}
                {activeSchool?.name}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView('attendance-roll')}
              className="font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary cursor-pointer"
            >
              {activeSchool?.rollSectionLabel || 'Morning'} · Roll
            </button>
          </div>

          <div className="w-full h-36 flex flex-col justify-end">
            <svg viewBox="0 0 600 120" className="w-full h-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="ccGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#143C33" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#143C33" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path
                d="M0,108 C70,102 120,88 180,72 C240,56 300,44 360,32 C420,22 490,16 580,12 L580,120 L0,120 Z"
                fill="url(#ccGrad)"
              />
              <path
                d="M0,108 C70,102 120,88 180,72 C240,56 300,44 360,32 C420,22 490,16 580,12"
                fill="none"
                stroke="#143C33"
                strokeWidth="3.5"
                strokeLinecap="round"
                className="dark:stroke-[#9AD5C5]"
              />
              <circle cx="580" cy="12" r="6" fill="#B44318" stroke="#FFFFFF" strokeWidth="2.5" />
            </svg>
            <div className="flex justify-between pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                8:00 AM
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                8:15 AM
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Cutoff {cutoffLabel}
              </span>
              <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                8:45 AM
              </span>
            </div>
          </div>
        </article>

        {/* High-Contrast Action Deck */}
        <article className="col-span-5 bg-light-primary text-light-on-primary rounded-lg p-gutter-xl flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-primary">
                Morning roll triage
              </h2>
              <p className="font-body text-body-sm text-light-on-primary-container">
                {openCount === 0
                  ? 'All homerooms verified'
                  : `${openCount} homeroom${openCount === 1 ? '' : 's'} awaiting verification`}
              </p>
            </div>
            <span
              role="status"
              className="inline-flex items-center justify-center min-w-[28px] h-[28px] px-gutter-sm rounded-full bg-light-secondary-container text-light-on-secondary-container tabular-nums font-body text-label-md"
            >
              {openCount}
            </span>
          </header>

          <div className="flex flex-col gap-gutter-sm">
            {triageItems.length === 0 ? (
              <div className="p-gutter-md rounded-md bg-light-primary-container flex items-center justify-between">
                <span className="font-body text-body-md text-light-on-primary">
                  All rolls cleared for {activeSchool?.shortName}
                </span>
                <span className="material-symbols-outlined text-success-container" aria-hidden="true">
                  check_circle
                </span>
              </div>
            ) : (
              triageItems.map((item) => (
                <div
                  key={item.id}
                  className="p-gutter-md rounded-md bg-light-primary-container flex items-center justify-between gap-gutter-sm"
                >
                  <button
                    type="button"
                    onClick={() => setView('attendance-roll')}
                    className="text-left hover:opacity-90 cursor-pointer focus:outline-none"
                  >
                    <p className="font-body text-label-lg text-light-on-primary">{item.section}</p>
                    <p className="font-mono text-mono-sm text-light-on-primary-container tabular-nums">
                      {item.campusLabel}
                    </p>
                  </button>
                  {item.nudged ? (
                    <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md shrink-0">
                      Nudged
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => nudgeHomeroom(item.id)}
                      className="shrink-0 px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-variant transition-colors duration-state-change font-body text-label-md cursor-pointer"
                    >
                      Nudge
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </article>
      </div>

      {/* Mobile Roll Triage List */}
      <section
        aria-label="Morning roll triage"
        className="md:hidden bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            Needs a nudge
          </h2>
          <button
            type="button"
            onClick={() => setView('attendance-roll')}
            className="font-mono text-mono-sm text-light-primary dark:text-dark-primary"
          >
            Open roll
          </button>
        </div>

        <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {triageItems.map((item) => (
            <div key={item.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
              <button
                type="button"
                onClick={() => setView('attendance-roll')}
                className="text-left"
              >
                <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  {item.section}
                </p>
                <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {item.campusLabel}
                </p>
              </button>
              {item.nudged ? (
                <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md">
                  Nudged
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => nudgeHomeroom(item.id)}
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md"
                >
                  Nudge
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Desktop Bottom 3-Column Bento Row */}
      <div className="hidden md:grid grid-cols-3 gap-gutter-lg items-stretch">
        <article
          onClick={() => setView('timetable')}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md cursor-pointer hover:border-light-primary transition-colors duration-state-change"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                {todayDayKey} timetable
              </h2>
              <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                4 scheduled periods
              </p>
            </div>
            <span
              role="status"
              className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-label-md"
            >
              Open grid
            </span>
          </div>
          <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-between">
            <div>
              <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                {activeSchool?.shortName} schedule
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {activeSchool?.grades} · {activeSchool?.board}
              </p>
            </div>
            <span className="material-symbols-outlined text-success text-[20px]" aria-hidden="true">
              check_circle
            </span>
          </div>
        </article>

        <article
          onClick={() => setView('fees')}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md cursor-pointer hover:border-light-primary transition-colors duration-state-change"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Term II fees
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {metrics.feesPct}% of {formatINR(metrics.targetAmount)} target
              </p>
            </div>
            <span
              role="status"
              className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-body text-label-md"
            >
              {metrics.overdueCount} open
            </span>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {formatINR(metrics.collectedAmount)}
            </p>
            <div className="w-full h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-light-primary dark:bg-dark-primary"
                style={{ width: `${Math.min(100, metrics.feesPct)}%` }}
              />
            </div>
          </div>
        </article>

        <article
          onClick={() => setView('care')}
          className="bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md cursor-pointer hover:border-light-primary transition-colors duration-state-change"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                School Care desk
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Buses, MI Room &amp; parent notes
              </p>
            </div>
            <span
              className="material-symbols-outlined text-light-secondary dark:text-dark-secondary text-[22px]"
              aria-hidden="true"
            >
              health_and_safety
            </span>
          </div>
          <div className="grid grid-cols-3 gap-gutter-sm">
            <div className="p-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-center">
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {metrics.busFleetCount}/{metrics.busFleetCount}
              </p>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Buses
              </span>
            </div>
            <div className="p-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-center">
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {careItems.filter((c) => c.category === 'Clinic').length}
              </p>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                MI Room
              </span>
            </div>
            <div className="p-gutter-sm rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-center">
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {careItems.length}
              </p>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Logs
              </span>
            </div>
          </div>
        </article>
      </div>

      {/* Principal Day-to-Day Ops: Leave Approvals & School Circulars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section
          aria-label="Leave and early pickup approvals"
          className="lg:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Leave &amp; gate-pass approvals
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Review staff duty leave and student early-pickup requests
              </p>
            </div>
            <span className="font-mono text-mono-sm text-light-secondary tabular-nums shrink-0">
              {pendingLeaves.length} PENDING
            </span>
          </div>

          {leaveRequests.length === 0 ? (
            <p className="py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
              No leave requests logged today.
            </p>
          ) : (
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {leaveRequests.slice(0, 6).map((lv) => (
                <div key={lv.id} className="py-gutter-sm flex flex-col gap-gutter-xs">
                  <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                          {lv.applicantName}
                        </p>
                        <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-body text-label-md text-light-on-surface-variant">
                          {lv.type === 'staff' ? 'Staff' : 'Student'} · {lv.category}
                        </span>
                        <LeaveStatusBadge status={lv.status} />
                      </div>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant">
                        {lv.dateRange} · {lv.createdLabel}
                      </p>
                    </div>
                    {lv.status === 'Pending' && (
                      <div className="flex items-center gap-gutter-xs shrink-0 flex-wrap">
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
                              (leaveNoteDrafts[lv.id] || '').trim() || 'Approved by Principal'
                            )
                          }
                          className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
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
                              (leaveNoteDrafts[lv.id] || '').trim() || 'Please reschedule or contact office'
                            )
                          }
                          className="px-gutter-md py-1 rounded-full border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-pointer disabled:opacity-60"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{lv.reason}</p>
                  {lv.reviewedBy && (
                    <p className="font-mono text-mono-sm text-light-on-surface-variant">
                      Reviewed by {lv.reviewedBy}
                      {lv.decisionNote ? ` · ${lv.decisionNote}` : ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Homework Tracking Strip inside Principal Ops */}
          <div className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-3 gap-gutter-sm">
            <div className="p-gutter-sm rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high">
              <span className="font-body text-body-sm text-light-on-surface-variant">Homework</span>
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {assignments.length} active
              </p>
            </div>
            <div className="p-gutter-sm rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high">
              <span className="font-body text-body-sm text-light-on-surface-variant">Submitted</span>
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {totalSubmissions}
              </p>
            </div>
            <div className="p-gutter-sm rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high">
              <span className="font-body text-body-sm text-light-on-surface-variant">Graded</span>
              <p className="font-headline text-title-md text-success tabular-nums">
                {gradedSubmissions}
              </p>
            </div>
          </div>
        </section>

        <div className="lg:col-span-6">
          <NoticesFeed
            title="School circulars & notices"
            subtitle={`Broadcast updates to ${activeSchool?.shortName} staff, students, and families`}
            notices={notices}
            canCompose
            canDeleteAll
            currentUserId={currentUser?.id || ''}
            isMutating={isMutating}
            onPublish={createNotice}
            onDelete={deleteNotice}
          />
        </div>
      </div>

      {/* Read-Only Staff Directory for Principal Oversight */}
      <section
        aria-label="School staff directory"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Faculty &amp; staff directory
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Read-only roster of active leadership, teachers, and accounts staff at {activeSchool?.shortName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setView('messages')}
            className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
          >
            Message staff
          </button>
        </div>

        {staffDirectory.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant">
            No staff accounts found for this school.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
            {staffDirectory.map((member) => (
              <div
                key={member.id}
                className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center gap-gutter-sm"
              >
                <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 font-body text-label-md">
                  {getInitials(member.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                    {member.name}
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                    {ROLE_META[member.role]?.label || member.role}
                    {member.role === 'faculty' && Array.isArray(member.assignedSections) && member.assignedSections.length > 0
                      ? ` · ${member.assignedSections.map((s) => (s === '10b' ? 'X-B' : 'XI-A')).join(', ')}`
                      : ''}
                  </p>
                  {member.email && (
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {member.email}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
