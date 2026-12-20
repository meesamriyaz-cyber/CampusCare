import React, { useState } from 'react';
import { useCampus } from '../context/CampusContext';

export function CareDeskView() {
  const {
    activeSchool,
    role,
    careItems,
    addCareLogItem,
    updateCareItemStatus,
    deleteCareItem,
    isMutating,
    setView,
  } = useCampus();
  const canConfigure = role === 'school_admin' || role === 'admin';
  const canLogEntry = role === 'school_admin' || role === 'admin' || role === 'faculty' || role === 'finance';
  const [filter, setFilter] = useState('All');
  const [composerOpen, setComposerOpen] = useState(false);
  const [category, setCategory] = useState('Note');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);

  const busCount = activeSchool?.metrics?.busFleetCount ?? 4;

  const visibleItems = careItems.filter(
    (item) => filter === 'All' || item.category === filter
  );

  const handleCreate = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    addCareLogItem({
      category,
      title: title.trim(),
      subtitle: subtitle.trim() || 'Logged at School Care Desk',
      campusName: activeSchool?.name || 'School Campus',
      status: 'Open',
    });
    setTitle('');
    setSubtitle('');
    setComposerOpen(false);
  };

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            BUSES, MI ROOM &amp; GATE DISPATCH · {activeSchool?.name?.toUpperCase()}
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            School Care desk
          </h1>
        </div>

        {(canConfigure || canLogEntry) && (
          <div className="flex items-center gap-gutter-sm flex-wrap">
            {canConfigure && (
              <button
                type="button"
                onClick={() => setView('settings')}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  tune
                </span>
                <span>School setup</span>
              </button>
            )}

            {canLogEntry && (
              <button
                type="button"
                onClick={() => setComposerOpen((o) => !o)}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container cursor-pointer font-body text-label-lg"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add_circle
                </span>
                <span>Log care entry</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        <article className="bg-light-primary text-light-on-primary rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-label-md text-light-on-primary-container">
            Active bus fleet
          </span>
          <p className="font-display text-display-lg text-light-on-primary tabular-nums">
            {busCount} / {busCount}
          </p>
          <span className="font-body text-body-sm text-light-on-primary-container">
            Winter-ready routes verified
          </span>
        </article>
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            MI Room &amp; medical
          </span>
          <p className="font-display text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {careItems.filter((i) => i.category === 'Clinic').length}
          </p>
          <span className="font-body text-body-sm text-success">Action plans cleared</span>
        </article>
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Digital gate passes
          </span>
          <p className="font-display text-display-lg text-light-secondary dark:text-dark-secondary tabular-nums">
            {careItems.filter((i) => i.category === 'Gate').length}
          </p>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Digital QR active until 4:30 PM
          </span>
        </article>
      </div>

      {composerOpen && (
        <form
          onSubmit={handleCreate}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              >
                <option value="Note">Parent Note</option>
                <option value="Clinic">MI Room Log</option>
                <option value="Bus">Bus Dispatch</option>
                <option value="Gate">Gate Pass</option>
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Summary</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Early winter pass"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">Details</span>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Gate, time, or MI Room nurse note"
                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
          </div>
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-gutter-md py-gutter-xs rounded-full font-body text-label-md text-light-on-surface-variant cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
            >
              Add entry
            </button>
          </div>
        </form>
      )}

      {/* Care Stream */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden">
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
            Live care feed
          </span>
          <div className="flex items-center gap-gutter-xs p-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
            {['All', 'Bus', 'Clinic', 'Note', 'Gate'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-gutter-sm py-1 rounded-full font-body text-label-md cursor-pointer transition-colors ${
                  filter === cat
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
          {visibleItems.length === 0 ? (
            <div className="p-gutter-xl text-center">
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {filter === 'All'
                  ? 'No care desk entries logged yet.'
                  : `No ${filter} entries in the live care feed right now.`}
              </p>
            </div>
          ) : (
            visibleItems.map((item) => (
              <div
                key={item.id}
                className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md"
              >
                <div className="min-w-0">
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface break-words">
                    {item.title}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                    {item.subtitle} · {item.campusName}
                  </p>
                </div>
                <div className="flex items-center gap-gutter-sm shrink-0">
                  <span className="hidden sm:inline font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {item.timestamp}
                  </span>
                  {canLogEntry ? (
                    <>
                      <select
                        aria-label={`Status for ${item.title}`}
                        disabled={isMutating}
                        value={item.status}
                        onChange={(e) => updateCareItemStatus(item.id, e.target.value)}
                        className={`rounded-full px-gutter-sm py-1 font-body text-label-md cursor-pointer border border-transparent ${
                          item.status === 'Open'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-success-container text-on-success-container'
                        }`}
                      >
                        <option value="Open">Open</option>
                        <option value="Verified">Verified</option>
                        <option value="Cleared">Cleared</option>
                        <option value="On Schedule">On Schedule</option>
                      </select>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => setPendingDelete(item)}
                        aria-label={`Remove ${item.title}`}
                        className="w-8 h-8 rounded-full text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </>
                  ) : (
                    <span
                      className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-md ${
                        item.status === 'Open'
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-success-container text-on-success-container'
                      }`}
                    >
                      {item.status}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-care-title"
          className="no-print fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl flex flex-col gap-gutter-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-1">
              <h2
                id="delete-care-title"
                className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface"
              >
                Remove care desk entry?
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                "{pendingDelete.title}" will be permanently removed from the Care Desk feed.
              </p>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-gutter-lg py-gutter-xs rounded-full border border-light-outline-variant text-light-on-surface font-body text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={async () => {
                  try {
                    await deleteCareItem(pendingDelete.id);
                    setPendingDelete(null);
                  } catch {
                    // toast handled by mutation
                  }
                }}
                className="px-gutter-lg py-gutter-xs rounded-full bg-light-error text-light-on-error font-body text-label-md cursor-pointer disabled:opacity-60"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
