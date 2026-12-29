import React, { useEffect, useRef, useState } from 'react';
import { getInitials, getSchoolRoleProfiles, NAV_ITEMS_BY_ROLE } from '../data/campusData';
import { isSchoolModuleActive } from '../data/moduleCatalog';
import { useCampus } from '../context/CampusContext';
import { SchoolLogo } from './SchoolLogo';
import { OfflineSyncBar } from './OfflineSyncBar';

export function AppShell({ children }) {
  const {
    activeSchool,
    currentUser,
    students,
    selectedStudentId,
    role,
    view,
    setView,
    darkMode,
    toggleDarkMode,
    resetDemoData,
    refreshWorkspace,
    isFetchingWorkspace,
    isMutating,
    triageItems,
    notifications,
    unreadMessagesCount,
    isOnline,
    pendingCount,
    failedMutations,
    logout,
  } = useCampus();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [syncDrawerOpen, setSyncDrawerOpen] = useState(false);
  const menuRef = useRef(null);
  const notifRef = useRef(null);
  const desktopBellRef = useRef(null);
  const mobileBellRef = useRef(null);
  const selectedStudent = students.find((s) => s.id === selectedStudentId) || students[0];
  const primaryGuardianPhone = selectedStudent?.guardians?.[0]?.phone || '';

  useEffect(() => {
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      const inDesktopBell = desktopBellRef.current && desktopBellRef.current.contains(e.target);
      const inMobileBell = mobileBellRef.current && mobileBellRef.current.contains(e.target);
      if (!inDesktopBell && !inMobileBell) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const roleProfiles = getSchoolRoleProfiles(activeSchool, students[0]);
  const fallbackProfile = roleProfiles[role] || roleProfiles.student;
  const profileName = currentUser?.name || fallbackProfile.name;
  const profileEmail = currentUser?.email || fallbackProfile.email;
  const profileLabel = fallbackProfile.label;
  const profileInitials = getInitials(profileName, fallbackProfile.initials);
  const accountingModuleActive = isSchoolModuleActive(activeSchool, 'accounting');
  const transportModuleActive = isSchoolModuleActive(activeSchool, 'transport');
  const navItems = (NAV_ITEMS_BY_ROLE[role] || NAV_ITEMS_BY_ROLE.student).filter(
    (item) =>
      (item.id !== 'accounting' || accountingModuleActive) && // [ACCOUNTING_MODULE]
      (item.id !== 'transport' || transportModuleActive) // [TRANSPORT_MODULE]
  );
  const openTriageCount = triageItems.filter((t) => !t.nudged).length;
  const scopedNotifications = [
    ...(unreadMessagesCount > 0
      ? [
          {
            id: 'notif-unread-messages',
            category: 'Messages',
            title: `${unreadMessagesCount} unread message${unreadMessagesCount === 1 ? '' : 's'}`,
            detail: 'Open Messages to read and reply',
            tone: 'info',
            targetView: 'messages',
          },
        ]
      : []),
    ...(Array.isArray(notifications) ? notifications : []),
  ];
  const notifCount = scopedNotifications.length;
  const branding = activeSchool?.branding || {};

  const getToneDot = (tone) => {
    if (tone === 'error') return 'bg-light-error';
    if (tone === 'warning') return 'bg-light-secondary';
    return 'bg-light-primary';
  };

  const isStaff = role === 'school_admin' || role === 'admin' || role === 'faculty' || role === 'finance';

  const isNavActive = (itemId) => {
    if (itemId === view) return true;
    if (itemId === 'students' && view === 'student-profile') {
      return true;
    }
    if (
      itemId === 'students' &&
      role === 'admin' &&
      (view === 'gradebook' || view === 'attendance-roll')
    ) {
      return true;
    }
    return false;
  };

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col overflow-x-clip bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface pb-24 md:pb-0">
      {/* Desktop White-Labeled Single-School Header */}
      <header className="hidden md:block sticky top-0 z-20 bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-xl py-gutter-md">
        <div className="max-w-[1240px] mx-auto flex items-center justify-between gap-gutter-md">
          {/* Isolated Customer School Identity */}
          <button
            type="button"
            onClick={() => setView('overview')}
            className="flex items-center gap-gutter-sm text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-md min-w-0 max-w-[300px] cursor-pointer"
          >
            <SchoolLogo
              logoUrl={branding.logoUrl}
              primaryColor={branding.primaryColor}
              logoShape={branding.logoShape}
              logoFit={branding.logoFit}
              schoolName={activeSchool?.name}
              size="md"
            />
            <div className="min-w-0">
              <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                {activeSchool?.shortName || activeSchool?.name}
              </p>
              <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {activeSchool?.board} · {activeSchool?.district}
              </p>
            </div>
          </button>

          {/* Centered Role-Specific Navigation */}
          <nav
            aria-label="Main navigation"
            className="flex items-center gap-gutter-xs p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
          >
            {navItems.map((item) => {
              const active = isNavActive(item.id);
              const badge = item.id === 'messages' ? unreadMessagesCount : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`px-gutter-md py-gutter-xs rounded-full transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                    active
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span className="font-body text-label-md">{item.label}</span>
                  {badge > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-light-secondary text-light-on-secondary font-mono text-[10px] leading-none flex items-center justify-center tabular-nums">
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Signed-in Account Badge & Menu (NO role-switcher dropdown) */}
          <div className="flex items-center gap-gutter-sm shrink-0">
            <div className="hidden lg:flex flex-col items-end leading-tight max-w-[180px]">
              <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate w-full text-right">
                {profileName}
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate w-full text-right">
                {profileLabel}
              </span>
            </div>

            <div className="relative" ref={desktopBellRef}>
              <button
                type="button"
                aria-label="Activity notifications"
                aria-expanded={bellOpen}
                onClick={() => {
                  setMenuOpen(false);
                  setBellOpen((o) => !o);
                }}
                className="relative w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  notifications
                </span>
                {notifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-light-secondary text-light-on-secondary font-mono text-[10px] leading-none flex items-center justify-center tabular-nums">
                    {notifCount > 9 ? '9+' : notifCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-lg z-40 overflow-hidden">
                  <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
                    <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      Alerts &amp; activity
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {notifCount}
                    </span>
                  </div>
                  {notifCount === 0 ? (
                    <p className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                      All caught up — no pending alerts.
                    </p>
                  ) : (
                    <div className="max-h-80 overflow-y-auto divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                      {scopedNotifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setView(item.targetView || 'overview');
                            setBellOpen(false);
                          }}
                          className="w-full text-left px-gutter-md py-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high flex items-start gap-gutter-sm cursor-pointer"
                        >
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${getToneDot(item.tone)}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <span className="font-mono text-[10px] uppercase text-light-on-surface-variant block">
                              {item.category}
                            </span>
                            <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                              {item.title}
                            </p>
                            {item.detail && (
                              <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                                {item.detail}
                              </p>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                aria-label="Account menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-state-change bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <span className="font-body text-label-md">{profileInitials}</span>
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-lg py-gutter-sm z-40">
                  <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                      {profileName}
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {profileLabel} · {profileEmail}
                    </p>
                  </div>

                  <div className="py-gutter-xs">
                    {(role === 'admin' || role === 'faculty') && (
                      <button
                        type="button"
                        onClick={() => {
                          setView('attendance-roll');
                          setMenuOpen(false);
                        }}
                        className="w-full text-left px-gutter-md py-gutter-sm flex items-center gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-body text-body-md cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          fact_check
                        </span>
                        <span>{activeSchool?.rollSectionLabel || 'Morning'} Attendance Roll</span>
                      </button>
                    )}

                    {(role === 'admin' || role === 'faculty' || role === 'student' || role === 'parent') && (
                      <button
                        type="button"
                        onClick={() => {
                          setView('gradebook');
                          setMenuOpen(false);
                        }}
                        className="w-full text-left px-gutter-md py-gutter-sm flex items-center gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-body text-body-md cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          school
                        </span>
                        <span>
                          {role === 'student' || role === 'parent'
                            ? 'Report Card'
                            : `${activeSchool?.board || 'CBSE'} Gradebook`}
                        </span>
                      </button>
                    )}

                    {(role === 'school_admin' || role === 'admin') && (
                      <button
                        type="button"
                        onClick={() => {
                          setView('settings');
                          setMenuOpen(false);
                        }}
                        className="w-full text-left px-gutter-md py-gutter-sm flex items-center gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-body text-body-md cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          tune
                        </span>
                        <span>School &amp; Term Setup</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setSyncDrawerOpen(true);
                      }}
                      className="w-full text-left px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-body text-body-md cursor-pointer"
                    >
                      <span className="flex items-center gap-gutter-sm">
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {isOnline ? 'cloud_done' : 'cloud_off'}
                        </span>
                        <span>Sync queue</span>
                      </span>
                      {(pendingCount > 0 || failedMutations.length > 0) && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100 font-mono text-[10px] tabular-nums">
                          {pendingCount + failedMutations.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        refreshWorkspace();
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-gutter-md py-gutter-sm flex items-center gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-body text-body-md cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        sync
                      </span>
                      <span>{isFetchingWorkspace ? 'Syncing...' : 'Refresh data'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        toggleDarkMode();
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-gutter-md py-gutter-sm flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-body text-body-md cursor-pointer"
                    >
                      <span className="flex items-center gap-gutter-sm">
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {darkMode ? 'light_mode' : 'dark_mode'}
                        </span>
                        <span>{darkMode ? 'Light surface' : 'Dark surface'}</span>
                      </span>
                    </button>
                  </div>

                  <div className="pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
                    {(role === 'school_admin' || role === 'admin') && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setResetModalOpen(true);
                        }}
                        className="w-full text-left px-gutter-md py-gutter-sm flex items-center gap-gutter-sm hover:bg-light-error-container/40 font-body text-body-sm text-light-error dark:text-dark-error cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          restart_alt
                        </span>
                        <span>Reset school snapshot</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                      className="w-full text-left px-gutter-md py-gutter-sm flex items-center gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-body text-body-md text-light-primary dark:text-dark-primary cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        logout
                      </span>
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Branded Header */}
      <header className="md:hidden sticky top-0 z-20 bg-light-surface dark:bg-dark-surface px-gutter-md safe-top pb-gutter-sm flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
        {view === 'student-profile' ? (
          <>
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => setView(isStaff ? 'students' : 'overview')}
                aria-label="Back"
                className="w-8 h-8 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface dark:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_back
                </span>
              </button>
              <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Student Profile
              </span>
            </div>
            {isStaff && primaryGuardianPhone && primaryGuardianPhone !== 'Not provided' && (
              <a
                href={`tel:${String(primaryGuardianPhone).replace(/[^+\d]/g, '')}`}
                className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md"
              >
                Call parent
              </a>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setView('overview')}
              className="flex items-center gap-gutter-sm min-w-0"
            >
              <SchoolLogo
                logoUrl={branding.logoUrl}
                primaryColor={branding.primaryColor}
                logoShape={branding.logoShape}
                logoFit={branding.logoFit}
                schoolName={activeSchool?.name}
                size="sm"
              />
              <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                {activeSchool?.shortName || 'School Portal'}
              </span>
            </button>

            <div className="flex items-center gap-gutter-xs shrink-0">
              <div className="relative" ref={mobileBellRef}>
                <button
                  type="button"
                  aria-label="Activity notifications"
                  aria-expanded={bellOpen}
                  onClick={() => {
                    setNotifOpen(false);
                    setBellOpen((o) => !o);
                  }}
                  className="relative w-8 h-8 rounded-full flex items-center justify-center border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    notifications
                  </span>
                  {notifCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-light-secondary text-light-on-secondary font-mono text-[10px] leading-none flex items-center justify-center tabular-nums">
                      {notifCount > 9 ? '9+' : notifCount}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-lg z-40 overflow-hidden">
                    <div className="px-gutter-md py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
                      <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        Alerts &amp; activity
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {notifCount}
                      </span>
                    </div>
                    {notifCount === 0 ? (
                      <p className="px-gutter-md py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                        All caught up — no pending alerts.
                      </p>
                    ) : (
                      <div className="max-h-72 overflow-y-auto divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                        {scopedNotifications.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setView(item.targetView || 'overview');
                              setBellOpen(false);
                            }}
                            className="w-full text-left px-gutter-md py-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high flex items-start gap-gutter-sm"
                          >
                            <span
                              className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${getToneDot(item.tone)}`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="font-mono text-[10px] uppercase text-light-on-surface-variant block">
                                {item.category}
                              </span>
                              <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                                {item.title}
                              </p>
                              {item.detail && (
                                <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                                  {item.detail}
                                </p>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                aria-label="Messages"
                onClick={() => setView('messages')}
                className={`relative w-8 h-8 rounded-full flex items-center justify-center border border-light-outline-variant dark:border-dark-outline-variant ${
                  view === 'messages'
                    ? 'bg-light-primary text-light-on-primary border-transparent'
                    : 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  chat
                </span>
                {unreadMessagesCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-light-secondary text-light-on-secondary font-mono text-[10px] leading-none flex items-center justify-center tabular-nums">
                    {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                  </span>
                )}
              </button>

              <span className="hidden sm:inline-flex px-gutter-sm py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-body text-label-md text-light-on-surface-variant shrink-0">
                {profileLabel}
              </span>

              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  aria-label="Account menu"
                  onClick={() => setNotifOpen((n) => !n)}
                  className="w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center text-label-md"
                >
                  {profileInitials}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-lg p-gutter-md z-40 flex flex-col gap-gutter-sm">
                    <div>
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                        {profileName}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                        {profileEmail}
                      </p>
                    </div>
                    {(role === 'admin' || role === 'faculty') && openTriageCount > 0 && (
                      <p className="font-body text-body-sm text-light-secondary">
                        {openTriageCount} homerooms past roll cutoff.
                      </p>
                    )}
                    <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
                      {(role === 'parent' || role === 'student') && (
                        <button
                          type="button"
                          onClick={() => {
                            setView('gradebook');
                            setNotifOpen(false);
                          }}
                          className="text-left font-body text-label-md text-light-on-surface py-1"
                        >
                          Report Card
                        </button>
                      )}
                      {role === 'finance' && (
                        <button
                          type="button"
                          onClick={() => {
                            setView('timetable');
                            setNotifOpen(false);
                          }}
                          className="text-left font-body text-label-md text-light-on-surface py-1"
                        >
                          Schedule
                        </button>
                      )}
                      {(role === 'school_admin' || role === 'admin') && (
                        <button
                          type="button"
                          onClick={() => {
                            setView('settings');
                            setNotifOpen(false);
                          }}
                          className="text-left font-body text-label-md text-light-on-surface py-1"
                        >
                          School &amp; Term Setup
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          setSyncDrawerOpen(true);
                        }}
                        className="text-left font-body text-label-md text-light-on-surface py-1 flex items-center justify-between"
                      >
                        <span>{isOnline ? 'Sync queue' : 'Offline · Sync queue'}</span>
                        {(pendingCount > 0 || failedMutations.length > 0) && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono text-[10px] tabular-nums">
                            {pendingCount + failedMutations.length}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          refreshWorkspace();
                          setNotifOpen(false);
                        }}
                        className="text-left font-body text-label-md text-light-on-surface py-1"
                      >
                        {isFetchingWorkspace ? 'Syncing...' : 'Refresh data'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          toggleDarkMode();
                          setNotifOpen(false);
                        }}
                        className="text-left font-body text-label-md text-light-on-surface py-1"
                      >
                        {darkMode ? 'Light surface' : 'Dark surface'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          logout();
                        }}
                        className="text-left font-body text-label-md text-light-primary dark:text-dark-primary py-1"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </header>

      <OfflineSyncBar
        externalOpen={syncDrawerOpen ? true : undefined}
        onExternalClose={() => setSyncDrawerOpen(false)}
      />

      {/* Main Content */}
      <div className="flex-1">{children}</div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-light-surface-container-lowest dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant px-gutter-xs sm:px-gutter-sm pt-gutter-xs safe-bottom grid grid-cols-4 gap-gutter-xs"
      >
        {(role === 'parent'
          ? [
              { id: 'overview', label: 'Portal', icon: 'home' },
              { id: 'care', label: 'Pickup', icon: 'directions_bus' },
              { id: 'fees', label: 'Fees', icon: 'payments' },
              { id: 'timetable', label: 'Schedule', icon: 'calendar_month' },
            ]
          : role === 'student'
            ? [
                { id: 'overview', label: 'Portal', icon: 'home' },
                { id: 'timetable', label: 'Classes', icon: 'calendar_month' },
                { id: 'gradebook', label: 'Marks', icon: 'school' },
                { id: 'fees', label: 'Fees', icon: 'payments' },
              ]
            : role === 'faculty'
              ? [
                  { id: 'overview', label: 'Desk', icon: 'home' },
                  { id: 'attendance-roll', label: 'Roll', icon: 'fact_check' },
                  { id: 'gradebook', label: 'Marks', icon: 'school' },
                  { id: 'students', label: 'Students', icon: 'groups' },
                ]
              : role === 'finance'
                ? [
                    { id: 'overview', label: 'Desk', icon: 'home' },
                    { id: 'fees', label: 'Fees', icon: 'payments' },
                    { id: 'messages', label: 'Messages', icon: 'chat' },
                    { id: 'care', label: 'Care', icon: 'directions_bus' },
                  ]
                : role === 'school_admin'
                  ? [
                      { id: 'overview', label: 'Admin', icon: 'admin_panel_settings' },
                      { id: 'settings', label: 'Setup', icon: 'tune' },
                      { id: 'care', label: 'Gate', icon: 'directions_bus' },
                      { id: 'students', label: 'Directory', icon: 'groups' },
                    ]
                  : [
                      { id: 'overview', label: 'Home', icon: 'home' },
                      { id: 'students', label: 'Students', icon: 'groups' },
                      { id: 'timetable', label: 'Schedule', icon: 'calendar_month' },
                      { id: 'fees', label: 'Fees', icon: 'payments' },
                    ]
        ).map((tab) => {
          const active = isNavActive(tab.id);
          const badge = tab.id === 'messages' ? unreadMessagesCount : 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-w-0 py-1.5 px-1 rounded-full transition-colors duration-state-change ${
                active
                  ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <span
                className="material-symbols-outlined text-[20px]"
                style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                aria-hidden="true"
              >
                {tab.icon}
              </span>
              {badge > 0 && (
                <span className="absolute top-0.5 right-3 min-w-[16px] h-[16px] px-1 rounded-full bg-light-secondary text-light-on-secondary font-mono text-[10px] leading-none flex items-center justify-center tabular-nums">
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
              <span className="font-body text-[11px] sm:text-label-md leading-tight truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* In-app Reset School Snapshot Confirmation Modal (no window.confirm) */}
      {resetModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-snapshot-title"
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
                  id="reset-snapshot-title"
                  className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Reset {activeSchool?.shortName || 'school'} snapshot?
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  This replaces all students, attendance rolls, attendance history, gradebook marks, fee challans, notices, and leave requests for this school with the initial sample snapshot. This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="px-gutter-lg py-gutter-xs rounded-full border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => {
                  resetDemoData();
                  setResetModalOpen(false);
                }}
                className="px-gutter-lg py-gutter-xs rounded-full bg-light-error text-light-on-error font-body text-label-md cursor-pointer disabled:opacity-60"
              >
                Confirm reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
