import React, { useState } from 'react';
import { TIMETABLE_BY_DAY } from '../data/campusData';
import { useCampus } from '../context/CampusContext';
import { formatShortDateLabel, getCurrentTimetableDay } from '../utils/dates';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const BADGE_OPTIONS = [
  { value: '', label: 'Regular' },
  { value: 'Sub', label: 'Sub' },
  { value: 'Cover', label: 'Cover' },
  { value: 'Cancelled', label: 'Cancelled' },
];

function cloneTimetable(source) {
  const result = {};
  for (const day of DAYS) {
    const rawPeriods = Array.isArray(source?.[day]) && source[day].length > 0
      ? source[day]
      : TIMETABLE_BY_DAY[day] || [];
    result[day] = rawPeriods.map((period) => ({
      period: period.period,
      time: period.time || '',
      isLive: Boolean(period.isLive),
      classes: Array.isArray(period.classes)
        ? period.classes.map((cls) => ({
            title: cls.title || '',
            detail: cls.detail || '',
            badge: cls.badge || '',
          }))
        : [],
    }));
  }
  return result;
}

function getBadgeClasses(badge) {
  if (badge === 'Cancelled') {
    return 'bg-light-error-container text-light-on-error-container';
  }
  if (badge === 'Cover') {
    return 'bg-warning-container text-on-warning-container';
  }
  return 'bg-light-secondary-container text-light-on-secondary-container';
}

export function TimetableView() {
  const { activeSchool, role, timetable, updateTimetable, resetTimetable, isMutating } = useCampus();
  const currentDay = getCurrentTimetableDay();
  const [selectedDay, setSelectedDay] = useState(currentDay);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const shortDateLabel = formatShortDateLabel().toUpperCase();

  const canEdit = role === 'school_admin' || role === 'admin';
  const activeTimetable = timetable && typeof timetable === 'object' ? timetable : TIMETABLE_BY_DAY;
  const shownTimetable = editing && draft ? draft : activeTimetable;

  const schoolLabel = `${activeSchool?.name?.toUpperCase() || 'SCHOOL'} (${activeSchool?.board || 'CBSE'})`;
  const periods =
    Array.isArray(shownTimetable[selectedDay]) && shownTimetable[selectedDay].length > 0
      ? shownTimetable[selectedDay]
      : TIMETABLE_BY_DAY[selectedDay] || [];
  const livePeriod = periods.find((p) => p.isLive) || periods[1] || periods[0];

  const startEditing = () => {
    setDraft(cloneTimetable(activeTimetable));
    setEditing(true);
  };

  const cancelEditing = () => {
    setDraft(null);
    setEditing(false);
  };

  const updatePeriodTime = (day, periodIdx, nextTime) => {
    setDraft((prev) => {
      const next = cloneTimetable(prev);
      if (next[day]?.[periodIdx]) {
        next[day][periodIdx].time = nextTime;
      }
      return next;
    });
  };

  const updateClassField = (day, periodIdx, classIdx, field, value) => {
    setDraft((prev) => {
      const next = cloneTimetable(prev);
      const cls = next[day]?.[periodIdx]?.classes?.[classIdx];
      if (cls) {
        cls[field] = value;
      }
      return next;
    });
  };

  const addClassRow = (day, periodIdx) => {
    setDraft((prev) => {
      const next = cloneTimetable(prev);
      if (next[day]?.[periodIdx]) {
        next[day][periodIdx].classes.push({
          title: 'Substitution Class',
          detail: 'Room TBA · Cover Teacher',
          badge: 'Sub',
        });
      }
      return next;
    });
  };

  const removeClassRow = (day, periodIdx, classIdx) => {
    setDraft((prev) => {
      const next = cloneTimetable(prev);
      if (next[day]?.[periodIdx]?.classes) {
        next[day][periodIdx].classes.splice(classIdx, 1);
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!draft) return;
    try {
      await updateTimetable(draft);
      setEditing(false);
      setDraft(null);
    } catch {
      // toast handled by mutation
    }
  };

  const handleConfirmReset = async () => {
    try {
      await resetTimetable();
      setResetModalOpen(false);
      setEditing(false);
      setDraft(null);
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-md md:gap-gutter-lg">
      {/* Mobile Header */}
      <div className="flex md:hidden items-center justify-between gap-gutter-sm">
        <div>
          <h1 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">
            Schedule
          </h1>
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {selectedDay.toUpperCase()} · {shortDateLabel}
          </span>
        </div>
        {canEdit && !editing && (
          <button
            type="button"
            onClick={startEditing}
            className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              edit_calendar
            </span>
            <span>Edit</span>
          </button>
        )}
      </div>

      {/* Mobile Edit Action Bar */}
      {canEdit && editing && (
        <div className="flex md:hidden items-center justify-between gap-gutter-xs p-gutter-sm rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant">
          <button
            type="button"
            disabled={isMutating}
            onClick={() => setResetModalOpen(true)}
            className="px-gutter-sm py-1 rounded-full font-body text-label-md text-light-error cursor-pointer"
          >
            Reset
          </button>
          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              disabled={isMutating}
              onClick={cancelEditing}
              className="px-gutter-md py-1 rounded-full border border-light-outline-variant font-body text-label-md text-light-on-surface-variant cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isMutating}
              onClick={handleSave}
              className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* Mobile Day Strip */}
      <div className="grid md:hidden grid-cols-5 gap-gutter-xs">
        {DAYS.map((day) => {
          const active = selectedDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`py-gutter-xs rounded-md font-body text-label-md transition-colors duration-state-change ${
                active
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>

      {/* Mobile View Mode */}
      {!editing && livePeriod && (
        <>
          <article className="md:hidden bg-light-primary text-light-on-primary rounded-xl p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-mono text-mono-sm text-light-on-primary-container">
                NOW · {activeSchool?.shortName?.toUpperCase()}
              </span>
              <span className="font-mono text-mono-sm text-light-on-primary-container">
                {livePeriod.time}
              </span>
            </div>
            <h2 className="font-headline text-headline-md text-light-on-primary">
              {livePeriod.classes[0]?.title || 'Free period'}
            </h2>
            <div className="flex items-center justify-between gap-2">
              <span className="font-body text-body-sm text-light-on-primary-container truncate">
                {livePeriod.classes[0]?.detail || 'No class scheduled'}
              </span>
              <span
                className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-md shrink-0 ${
                  livePeriod.classes[0]?.badge
                    ? getBadgeClasses(livePeriod.classes[0].badge)
                    : 'bg-light-secondary-container text-light-on-secondary-container'
                }`}
              >
                {livePeriod.classes[0]?.badge || 'Live'}
              </span>
            </div>
          </article>

          <div className="flex md:hidden flex-col gap-gutter-sm">
            {periods
              .filter((p) => p.period !== livePeriod.period)
              .map((p, idx) => {
                const statusLabel = idx === 0 ? 'Done' : idx === 1 ? 'Next' : 'Later';
                const firstClass = p.classes[0];
                return (
                  <div
                    key={p.period}
                    className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {p.period} · {p.time}
                      </p>
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                        {firstClass?.title || 'Open period'}
                        {firstClass?.detail ? ` · ${firstClass.detail.split(' · ')[0]}` : ''}
                      </p>
                    </div>
                    <span
                      className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-md shrink-0 ${
                        firstClass?.badge
                          ? getBadgeClasses(firstClass.badge)
                          : statusLabel === 'Done'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {firstClass?.badge || statusLabel}
                    </span>
                  </div>
                );
              })}
          </div>
        </>
      )}

      {/* Desktop Header */}
      <div className="hidden md:flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {schoolLabel} · {selectedDay.toUpperCase()} SCHEDULE
          </span>
          <h1 className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface">
            Master timetable
          </h1>
        </div>

        <div className="flex items-center gap-gutter-sm flex-wrap">
          <div className="flex items-center gap-gutter-xs p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
            {DAYS.map((day) => {
              const active = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`px-gutter-md py-gutter-xs rounded-full font-body text-label-md transition-colors duration-state-change cursor-pointer ${
                    active
                      ? 'bg-light-primary text-light-on-primary'
                      : day === currentDay
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {canEdit && !editing && (
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low font-body text-label-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                edit_calendar
              </span>
              <span>Edit schedule</span>
            </button>
          )}

          {canEdit && editing && (
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setResetModalOpen(true)}
                className="inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant text-light-error hover:bg-light-error-container/30 font-body text-label-md cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  restart_alt
                </span>
                <span>Reset default</span>
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={cancelEditing}
                className="px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface font-body text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={handleSave}
                className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  save
                </span>
                <span>Save timetable</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Edit Mode Notice Banner */}
      {canEdit && editing && (
        <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Editing <span className="font-medium text-light-on-surface dark:text-dark-on-surface">{selectedDay}</span> schedule. Changes across all weekdays save together and sync live to Teacher and Student dashboards.
          </p>
        </div>
      )}

      {/* Editable Period Grid (Desktop + Mobile Edit) */}
      {editing ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
          {periods.map((period, periodIdx) => (
            <section
              key={period.period}
              className="rounded-lg p-gutter-md flex flex-col gap-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <div className="flex flex-col gap-1">
                <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {period.period}
                </span>
                <input
                  type="text"
                  value={period.time}
                  onChange={(e) => updatePeriodTime(selectedDay, periodIdx, e.target.value)}
                  aria-label={`${period.period} time`}
                  placeholder="e.g. 9:00–9:45 AM"
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-sm py-1 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </div>

              <div className="flex flex-col gap-gutter-sm flex-1">
                {period.classes.map((cls, classIdx) => (
                  <div
                    key={`${period.period}-${classIdx}`}
                    className="rounded-md p-gutter-sm flex flex-col gap-gutter-xs bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] text-light-on-surface-variant uppercase">
                        Slot {classIdx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeClassRow(selectedDay, periodIdx, classIdx)}
                        aria-label={`Remove slot ${classIdx + 1} from ${period.period}`}
                        className="text-light-on-surface-variant hover:text-light-error cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={cls.title}
                      onChange={(e) =>
                        updateClassField(selectedDay, periodIdx, classIdx, 'title', e.target.value)
                      }
                      placeholder="Class & subject"
                      className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                    />
                    <input
                      type="text"
                      value={cls.detail}
                      onChange={(e) =>
                        updateClassField(selectedDay, periodIdx, classIdx, 'detail', e.target.value)
                      }
                      placeholder="Room · Teacher / notes"
                      className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                    />
                    <select
                      value={cls.badge || ''}
                      onChange={(e) =>
                        updateClassField(selectedDay, periodIdx, classIdx, 'badge', e.target.value)
                      }
                      aria-label={`Status badge for slot ${classIdx + 1}`}
                      className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                    >
                      {BADGE_OPTIONS.map((opt) => (
                        <option key={opt.value || 'regular'} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => addClassRow(selectedDay, periodIdx)}
                className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-full border border-dashed border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:border-light-primary font-body text-label-md cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add
                </span>
                <span>Add class</span>
              </button>
            </section>
          ))}
        </div>
      ) : (
        /* Desktop Read-Only Weekly Period Matrix */
        <div className="hidden md:grid grid-cols-4 gap-gutter-md items-stretch">
          {periods.map((period) => {
            const live = Boolean(period.isLive);
            return (
              <section
                key={period.period}
                className={`rounded-lg p-gutter-md flex flex-col gap-gutter-sm ${
                  live
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-headline text-title-md ${
                      live
                        ? 'text-light-on-primary'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    {period.period}
                  </span>
                  <span
                    className={`font-mono text-mono-sm ${
                      live
                        ? 'text-light-on-primary-container'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {period.time}
                  </span>
                </div>

                {period.classes.length === 0 ? (
                  <p
                    className={`font-body text-body-sm ${
                      live ? 'text-light-on-primary-container' : 'text-light-on-surface-variant'
                    }`}
                  >
                    No classes scheduled.
                  </p>
                ) : (
                  period.classes.map((cls, idx) => (
                    <div
                      key={`${cls.title}-${idx}`}
                      className={`rounded-md p-gutter-md flex flex-col gap-gutter-xs ${
                        live
                          ? 'bg-light-primary-container'
                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-body text-label-lg ${
                            cls.badge === 'Cancelled' ? 'line-through opacity-75' : ''
                          } ${
                            live
                              ? 'text-light-on-primary'
                              : 'text-light-on-surface dark:text-dark-on-surface'
                          }`}
                        >
                          {cls.title}
                        </span>
                        {cls.badge && (
                          <span
                            className={`px-gutter-sm py-0.5 rounded-full font-body text-label-md shrink-0 ${getBadgeClasses(
                              cls.badge
                            )}`}
                          >
                            {cls.badge}
                          </span>
                        )}
                      </div>
                      <span
                        className={`font-body text-body-sm ${
                          live
                            ? 'text-light-on-primary-container'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {cls.detail}
                      </span>
                    </div>
                  ))
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* In-app Reset Timetable Confirmation Modal (no window.confirm) */}
      {resetModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-timetable-title"
          className="no-print fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md"
          onClick={() => setResetModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-gutter-sm">
              <div className="w-10 h-10 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  warning
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <h2
                  id="reset-timetable-title"
                  className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Reset weekly timetable?
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  This restores the default Mon–Fri master schedule for {activeSchool?.shortName || 'this school'} and removes any custom substitutions or cancelled period badges.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="px-gutter-lg py-gutter-xs rounded-full border border-light-outline-variant text-light-on-surface font-body text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={handleConfirmReset}
                className="px-gutter-lg py-gutter-xs rounded-full bg-light-error text-light-on-error font-body text-label-md cursor-pointer disabled:opacity-60"
              >
                Confirm reset
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
