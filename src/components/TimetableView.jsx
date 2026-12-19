import React, { useState } from 'react';
import { TIMETABLE_BY_DAY } from '../data/campusData';
import { useCampus } from '../context/CampusContext';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export function TimetableView() {
  const { activeSchool } = useCampus();
  const [selectedDay, setSelectedDay] = useState('Wed');

  const schoolLabel = `${activeSchool?.name?.toUpperCase() || 'SCHOOL'} (${activeSchool?.board || 'CBSE'})`;
  const periods = TIMETABLE_BY_DAY[selectedDay];
  const livePeriod = periods.find((p) => p.isLive) || periods[1];

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-md md:gap-gutter-lg">
      {/* Mobile Header */}
      <div className="flex md:hidden items-baseline justify-between">
        <h1 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface">
          Schedule
        </h1>
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {selectedDay.toUpperCase()} · DEC 17
        </span>
      </div>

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

      {/* Mobile Live Period Card */}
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
          {livePeriod.classes[0]?.title}
        </h2>
        <div className="flex items-center justify-between">
          <span className="font-body text-body-sm text-light-on-primary-container">
            {livePeriod.classes[0]?.detail}
          </span>
          <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-md">
            {livePeriod.classes[0]?.badge ? 'Covered' : 'Live'}
          </span>
        </div>
      </article>

      {/* Mobile Timeline Periods */}
      <div className="flex md:hidden flex-col gap-gutter-sm">
        {periods
          .filter((p) => !p.isLive)
          .map((p, idx) => {
            const statusLabel = idx === 0 ? 'Done' : idx === 1 ? 'Next' : 'Later';
            return (
              <div
                key={p.period}
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex items-center justify-between"
              >
                <div>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {p.time}
                  </p>
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {p.classes[0]?.title} · {p.classes[0]?.detail.split(' · ')[0]}
                  </p>
                </div>
                <span
                  className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-md ${
                    statusLabel === 'Done'
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {statusLabel}
                </span>
              </div>
            );
          })}
      </div>

      {/* Desktop Header */}
      <div className="hidden md:flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {schoolLabel} · PERIOD 2 IN SESSION
          </span>
          <h1 className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface">
            Master timetable
          </h1>
        </div>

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
                    : day === 'Wed'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Weekly Period Matrix */}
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

              {period.classes.map((cls) => (
                <div
                  key={cls.title}
                  className={`rounded-md p-gutter-md flex flex-col gap-gutter-xs ${
                    live
                      ? 'bg-light-primary-container'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-body text-label-lg ${
                        live
                          ? 'text-light-on-primary'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {cls.title}
                    </span>
                    {cls.badge && (
                      <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-md">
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
              ))}
            </section>
          );
        })}
      </div>
    </main>
  );
}
