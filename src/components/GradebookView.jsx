import React, { useState } from 'react';
import { useCampus } from '../context/CampusContext';
import { downloadSafeCsv } from '../utils/csv';

export function GradebookView() {
  const {
    activeSchool,
    role,
    currentUser,
    gradebook,
    publishedSections,
    publishGradebookSection,
    updateGradebookScore,
    updateGradebookRemark,
    openStudentProfile,
    setView,
    showToast,
  } = useCampus();

  const isViewer = role === 'student' || role === 'parent';
  const isFaculty = role === 'faculty';
  const assignedSections = Array.isArray(currentUser?.assignedSections)
    ? currentUser.assignedSections.filter((sec) => sec === '10b' || sec === '11a')
    : [];
  const allSections = [
    { key: '10b', label: 'Class X-B · Core Sciences' },
    { key: '11a', label: 'Class XI-A · Senior Track' },
  ];
  const allowedSections = isFaculty
    ? allSections.filter((sec) => assignedSections.includes(sec.key))
    : allSections;
  const hasAllowedSections = isViewer || allowedSections.length > 0;

  const initialSection =
    isViewer
      ? (gradebook['10b'] || []).length > 0
        ? '10b'
        : '11a'
      : allowedSections[0]?.key || '';

  const [section, setSection] = useState(initialSection);
  const [remarkDrafts, setRemarkDrafts] = useState({});
  const viewerRows = [...(gradebook['10b'] || []), ...(gradebook['11a'] || [])];
  const effectiveSection = allowedSections.some((s) => s.key === section)
    ? section
    : allowedSections[0]?.key || '';
  const rows = isViewer
    ? viewerRows
    : effectiveSection
      ? gradebook[effectiveSection] || []
      : [];
  const isPublished = isViewer
    ? Boolean(
        ((gradebook['10b'] || []).length > 0 && publishedSections['10b']) ||
          ((gradebook['11a'] || []).length > 0 && publishedSections['11a'])
      )
    : Boolean(effectiveSection && publishedSections[effectiveSection]);
  const classAvg =
    rows.length > 0
      ? (rows.reduce((sum, r) => sum + r.termAvg, 0) / rows.length).toFixed(1)
      : '0.0';

  const handleExportGradebookCsv = () => {
    const headers = ['Student ID', 'Student Name', 'Section', 'Unit 4 Lab', 'Midterm', 'Term Avg %', 'Grade', 'Remark'];
    const secLabel = isViewer ? 'Report Card' : effectiveSection === '11a' ? 'XI-A' : 'X-B';
    const csvRows = rows.map((r) => [
      r.studentId,
      r.name,
      secLabel,
      r.unit4Lab,
      r.midterm,
      r.termAvg,
      r.letter,
      r.remark || '',
    ]);
    downloadSafeCsv(
      `${activeSchool?.id || 'school'}-gradebook-${isViewer ? 'report' : effectiveSection}.csv`,
      headers,
      csvRows
    );
    if (showToast) {
      showToast(`Exported ${csvRows.length} gradebook record(s) to CSV.`);
    }
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Page Header + Publish CTA */}
      <div className="no-print flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setView(isViewer ? 'overview' : 'students')}
              className="inline-flex items-center gap-1 font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>{isViewer ? 'Back to home' : 'Students'}</span>
            </button>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              · {activeSchool?.shortName?.toUpperCase()} · {activeSchool?.board} · TERM II
            </span>
          </div>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            {isViewer ? 'My report card' : 'Gradebook & report cards'}
          </h1>
        </div>

        <div className="flex items-center gap-gutter-sm flex-wrap">
          {!isViewer && hasAllowedSections && (
            <div className="relative">
              <select
                aria-label="Select section"
                value={effectiveSection}
                onChange={(e) => setSection(e.target.value)}
                className="appearance-none rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant pl-gutter-md pr-8 py-gutter-sm font-body text-label-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
              >
                {allowedSections.map((sec) => (
                  <option key={sec.key} value={sec.key}>
                    {sec.label}
                  </option>
                ))}
              </select>
              <span
                className="material-symbols-outlined text-[16px] text-light-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                expand_more
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={rows.length === 0}
            onClick={handleExportGradebookCsv}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low disabled:opacity-50 transition-colors cursor-pointer font-body text-label-md"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low disabled:opacity-50 transition-colors cursor-pointer font-body text-label-md"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              print
            </span>
            <span>{isViewer ? 'Print report card' : 'Print sheet'}</span>
          </button>

          {!isViewer && hasAllowedSections && (
            <button
              type="button"
              disabled={!effectiveSection || rows.length === 0}
              onClick={() => effectiveSection && publishGradebookSection(effectiveSection)}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container disabled:opacity-50 transition-colors duration-state-change cursor-pointer font-body text-label-lg"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isPublished ? 'check_circle' : 'publish'}
              </span>
              <span>{isPublished ? 'Published' : 'Publish report cards'}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <section aria-label="Gradebook summary" className={`grid grid-cols-2 ${isViewer ? 'md:grid-cols-3' : 'md:grid-cols-4'} gap-gutter-md`}>
        <article className="bg-light-primary text-light-on-primary rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-primary-container">
            {isViewer ? 'Personal term average' : 'Section average'}
          </span>
          <p className="font-headline text-headline-lg text-light-on-primary tabular-nums">
            {classAvg}%
          </p>
        </article>
        {!isViewer && (
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Graded entries
            </span>
            <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {rows.length}
            </p>
          </article>
        )}
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Report status
          </span>
          <p
            className={`font-headline text-headline-lg ${
              isPublished ? 'text-success' : 'text-light-secondary dark:text-dark-secondary'
            }`}
          >
            {isPublished ? 'Published' : 'Draft'}
          </p>
        </article>
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Board affiliation
          </span>
          <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {activeSchool?.board}
          </p>
        </article>
      </section>

      {/* Gradebook Data Table */}
      <section
        aria-label="Student gradebook"
        className="print-surface bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden"
      >
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-between">
          <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            Term II scores &amp; advisor remarks
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {activeSchool?.board} · {activeSchool?.name?.toUpperCase()}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="p-gutter-xl text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              {isViewer
                ? 'Your Term II report card entries will appear here once published by your class teacher.'
                : !hasAllowedSections
                  ? 'No class sections are assigned to your account yet. Ask your School Admin to assign your class section(s).'
                  : `No gradebook records recorded in this section yet for ${activeSchool?.name}.`}
            </p>
          </div>
        ) : (
          <>
          <div className="md:hidden divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {rows.map((row) => {
              const remarkKey = `${effectiveSection}:${row.studentId}`;
              const hasDraft = Object.prototype.hasOwnProperty.call(remarkDrafts, remarkKey);
              const draftVal = hasDraft ? remarkDrafts[remarkKey] : row.remark || '';
              return (
                <article key={row.studentId} className="p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex items-start justify-between gap-gutter-sm">
                    {isViewer ? (
                      <div className="min-w-0">
                        <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface break-words">
                          {row.name}
                        </p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant">
                          {row.code}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openStudentProfile(row.studentId)}
                        className="text-left hover:underline cursor-pointer min-w-0"
                      >
                        <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface break-words">
                          {row.name}
                        </p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant">
                          {row.code}
                        </p>
                      </button>
                    )}
                    <div className="flex items-center gap-gutter-xs shrink-0">
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {row.termAvg}%
                      </span>
                      <span
                        className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-md ${
                          row.letter.startsWith('A')
                            ? 'bg-success-container text-on-success-container'
                            : row.letter.startsWith('B')
                              ? 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                              : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {row.letter}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <label className="flex flex-col gap-1 bg-light-surface-container-low/70 dark:bg-dark-surface-container-high/60 rounded-md p-gutter-sm">
                      <span className="font-body text-body-sm text-light-on-surface-variant">Unit 4 Lab</span>
                      {isViewer ? (
                        <span className="font-mono text-mono-sm tabular-nums">{row.unit4Lab}</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`${row.name} Unit 4 Lab score`}
                          value={row.unit4Lab}
                          onChange={(e) =>
                            updateGradebookScore(effectiveSection, row.studentId, 'unit4Lab', Number(e.target.value))
                          }
                          className="w-full rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-2 py-1 font-mono text-mono-sm tabular-nums"
                        />
                      )}
                    </label>
                    <label className="flex flex-col gap-1 bg-light-surface-container-low/70 dark:bg-dark-surface-container-high/60 rounded-md p-gutter-sm">
                      <span className="font-body text-body-sm text-light-on-surface-variant">Midterm</span>
                      {isViewer ? (
                        <span className="font-mono text-mono-sm tabular-nums">{row.midterm}</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`${row.name} Midterm score`}
                          value={row.midterm}
                          onChange={(e) =>
                            updateGradebookScore(effectiveSection, row.studentId, 'midterm', Number(e.target.value))
                          }
                          className="w-full rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-2 py-1 font-mono text-mono-sm tabular-nums"
                        />
                      )}
                    </label>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-body text-body-sm text-light-on-surface-variant">Report remark</span>
                    {isViewer ? (
                      <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{row.remark}</p>
                    ) : (
                      <div className="flex items-center gap-gutter-xs">
                        <input
                          type="text"
                          maxLength={240}
                          aria-label={`Report remark for ${row.name}`}
                          value={draftVal}
                          onChange={(e) =>
                            setRemarkDrafts((prev) => ({
                              ...prev,
                              [remarkKey]: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-0 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-2 py-1.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                        />
                        {hasDraft && draftVal.trim() !== String(row.remark || '').trim() && (
                          <button
                            type="button"
                            onClick={async () => {
                              const val = (remarkDrafts[remarkKey] || '').trim();
                              if (!val) return;
                              await updateGradebookRemark(effectiveSection, row.studentId, val);
                              setRemarkDrafts((prev) => {
                                const next = { ...prev };
                                delete next[remarkKey];
                                return next;
                              });
                            }}
                            className="px-gutter-sm py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0"
                          >
                            Save
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high">
                  <th className="px-gutter-lg py-gutter-sm font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Student
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Unit 4 Lab
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Midterm
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Term Avg
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Grade
                  </th>
                  <th className="px-gutter-lg py-gutter-sm font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Report remark
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {rows.map((row) => (
                  <tr key={row.studentId} className="hover:bg-light-surface-container-low/50 dark:hover:bg-dark-surface-container-high/40">
                    <td className="px-gutter-lg py-gutter-md">
                      {isViewer ? (
                        <div>
                          <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                            {row.name}
                          </p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {row.code}
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openStudentProfile(row.studentId)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                            {row.name}
                          </p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {row.code}
                          </p>
                        </button>
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      {isViewer ? (
                        <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                          {row.unit4Lab}
                        </span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`${row.name} Unit 4 Lab score`}
                          value={row.unit4Lab}
                          onChange={(e) =>
                            updateGradebookScore(effectiveSection, row.studentId, 'unit4Lab', Number(e.target.value))
                          }
                          className="w-16 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-transparent focus:border-light-outline-variant px-2 py-1 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums"
                        />
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      {isViewer ? (
                        <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                          {row.midterm}
                        </span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`${row.name} Midterm score`}
                          value={row.midterm}
                          onChange={(e) =>
                            updateGradebookScore(effectiveSection, row.studentId, 'midterm', Number(e.target.value))
                          }
                          className="w-16 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-transparent focus:border-light-outline-variant px-2 py-1 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums"
                        />
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {row.termAvg}%
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <span
                        className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-md ${
                          row.letter.startsWith('A')
                            ? 'bg-success-container text-on-success-container'
                            : row.letter.startsWith('B')
                              ? 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                              : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {row.letter}
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {isViewer ? (
                        row.remark
                      ) : (
                        <div className="flex items-center gap-gutter-xs min-w-[210px]">
                          <input
                            type="text"
                            maxLength={240}
                            aria-label={`Report remark for ${row.name}`}
                            value={
                              Object.prototype.hasOwnProperty.call(
                                remarkDrafts,
                                `${effectiveSection}:${row.studentId}`
                              )
                                ? remarkDrafts[`${effectiveSection}:${row.studentId}`]
                                : row.remark || ''
                            }
                            onChange={(e) =>
                              setRemarkDrafts((prev) => ({
                                ...prev,
                                [`${effectiveSection}:${row.studentId}`]: e.target.value,
                              }))
                            }
                            className="flex-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-transparent focus:border-light-outline-variant px-2 py-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                          />
                          {Object.prototype.hasOwnProperty.call(
                            remarkDrafts,
                            `${effectiveSection}:${row.studentId}`
                          ) &&
                            remarkDrafts[`${effectiveSection}:${row.studentId}`].trim() !==
                              String(row.remark || '').trim() && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const key = `${effectiveSection}:${row.studentId}`;
                                  const val = (remarkDrafts[key] || '').trim();
                                  if (!val) return;
                                  await updateGradebookRemark(effectiveSection, row.studentId, val);
                                  setRemarkDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[key];
                                    return next;
                                  });
                                }}
                                className="px-gutter-sm py-0.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0"
                              >
                                Save
                              </button>
                            )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </main>
  );
}
