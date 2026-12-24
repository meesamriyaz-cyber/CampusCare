import React, { useMemo, useState } from 'react';
import {
  computeBillingBreakdown,
  formatINR,
  getBillingCycleLabel,
  getBillingStatusClasses,
  getPlanDisplayName,
  getSchoolRoleProfiles,
  ROLE_META,
} from '../../data/campusData';
import { getLicensedAddonDetails } from '../../data/moduleCatalog';
import { useCampus } from '../../context/CampusContext';
import { SchoolLogo } from '../SchoolLogo';
import { downloadSafeCsv } from '../../utils/csv';
import { LeaveStatusBadge, NoticesFeed } from './SharedWorkflowPanels';

const ACCOUNT_ROLES = ['school_admin', 'admin', 'faculty', 'finance', 'student', 'parent'];
const ADMIN_TABS = [
  { key: 'users', label: 'Users & Access' },
  { key: 'notices', label: 'Circulars & Alerts' },
  { key: 'leaves', label: 'Gate & Leaves' },
  { key: 'system', label: 'Automation & License' },
];

export function SchoolAdminWorkspace() {
  const {
    activeSchool,
    currentUser,
    schoolUsers,
    settings,
    careItems,
    students,
    leaveRequests,
    notices,
    dataUpdatedAt,
    isFetchingWorkspace,
    isMutating,
    refreshWorkspace,
    updateSettings,
    createSchoolUser,
    updateSchoolUser,
    resetSchoolUserPassword,
    toggleSchoolUserStatus,
    deleteSchoolUser,
    decideLeaveRequest,
    createNotice,
    deleteNotice,
    addCareLogItem,
    setView,
    showToast,
  } = useCampus();

  const [activeTab, setActiveTab] = useState('users');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [userSearch, setUserSearch] = useState('');
  const [addFormOpen, setAddFormOpen] = useState(false);

  // Add account form state
  const [newRole, setNewRole] = useState('faculty');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newLinkedIds, setNewLinkedIds] = useState('');
  const [newSections, setNewSections] = useState(['10b']);

  // Reset password inline state
  const [resetUserId, setResetUserId] = useState('');
  const [resetPasswordDraft, setResetPasswordDraft] = useState('');

  // Edit account inline state
  const [editUserId, setEditUserId] = useState('');
  const [editDraft, setEditDraft] = useState({
    name: '',
    role: 'faculty',
    title: '',
    linkedStudentIds: '',
    assignedSections: ['10b'],
  });

  const primaryStudent = students[0] || null;
  const adminProfile = getSchoolRoleProfiles(activeSchool, primaryStudent).school_admin;
  const adminGreeting = currentUser?.name
    ? `Good morning, ${currentUser.name}`
    : adminProfile.greetingName;

  const billing = activeSchool?.billing || {
    planType: 'subscription',
    billingCycle: 'annual',
    planTier: 'Growth',
    amountINR: 96000,
    status: 'Active',
    renewalDate: 'Oct 2027',
    seatLimit: 1500,
  };
  const billingBreakdown = computeBillingBreakdown(
    billing,
    activeSchool?.moduleEntitlements || {}
  );
  const licensedAddons = getLicensedAddonDetails(activeSchool?.moduleEntitlements || {});
  const planTitle = getPlanDisplayName(billing);
  const cycleLabel = getBillingCycleLabel(billing);
  const branding = activeSchool?.branding || {};

  const configuredCount = schoolUsers.filter((u) => u.hasPassword).length;
  const activeCount = schoolUsers.filter((u) => u.status !== 'Disabled').length;

  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    return schoolUsers.filter((u) => {
      if (
        roleFilter === 'Staff' &&
        !['school_admin', 'admin', 'faculty', 'finance'].includes(u.role)
      ) {
        return false;
      }
      if (roleFilter === 'Students' && u.role !== 'student') return false;
      if (roleFilter === 'Parents' && u.role !== 'parent') return false;
      if (roleFilter === 'Pending Setup' && u.hasPassword) return false;
      if (roleFilter === 'Disabled' && u.status !== 'Disabled') return false;
      if (!query) return true;
      return (
        String(u.name || '').toLowerCase().includes(query) ||
        String(u.email || '').toLowerCase().includes(query) ||
        (u.linkedStudentIds || []).some((id) => id.toLowerCase().includes(query))
      );
    });
  }, [schoolUsers, roleFilter, userSearch]);

  const pendingLeavesCount = leaveRequests.filter((lv) => lv.status === 'Pending').length;

  const syncedLabel = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Synced';

  const toggleSettingPolicy = (key) => {
    updateSettings({
      ...settings,
      [key]: !settings[key],
      schoolName: activeSchool?.name,
      district: activeSchool?.district,
      board: activeSchool?.board,
      grades: activeSchool?.grades,
    });
  };

  const toggleNewSection = (secKey) => {
    setNewSections((prev) =>
      prev.includes(secKey) ? prev.filter((k) => k !== secKey) : [...prev, secKey]
    );
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    const trimmedEmail = newEmail.trim().toLowerCase();
    if (!trimmedName || !trimmedEmail) {
      showToast('Name and email are required.');
      return;
    }
    if (newPassword && newPassword.trim().length < 6) {
      showToast('Initial password must be at least 6 characters (or leave blank).');
      return;
    }

    const linkedStudentIds =
      newRole === 'student' || newRole === 'parent'
        ? newLinkedIds
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        : [];
    const assignedSections = newRole === 'faculty' ? newSections : [];

    try {
      await createSchoolUser({
        role: newRole,
        name: trimmedName,
        email: trimmedEmail,
        title: newTitle.trim() || undefined,
        password: newPassword.trim() || undefined,
        linkedStudentIds,
        assignedSections,
      });
      setNewName('');
      setNewEmail('');
      setNewTitle('');
      setNewPassword('');
      setNewLinkedIds('');
      setNewSections(['10b']);
      setAddFormOpen(false);
    } catch {
      // toast shown by mutation onError
    }
  };

  const handleSaveResetPassword = async (userId) => {
    const trimmed = resetPasswordDraft.trim();
    if (trimmed.length < 6) {
      showToast('New password must be at least 6 characters.');
      return;
    }
    try {
      await resetSchoolUserPassword(userId, trimmed);
      setResetUserId('');
      setResetPasswordDraft('');
    } catch {
      // toast shown by mutation onError
    }
  };

  const openEditUser = (user) => {
    if (editUserId === user.id) {
      setEditUserId('');
      return;
    }
    setResetUserId('');
    setEditUserId(user.id);
    setEditDraft({
      name: user.name || '',
      role: user.role || 'faculty',
      title: user.title || '',
      linkedStudentIds: Array.isArray(user.linkedStudentIds)
        ? user.linkedStudentIds.join(', ')
        : '',
      assignedSections: Array.isArray(user.assignedSections) ? user.assignedSections : ['10b'],
    });
  };

  const handleSaveEditUser = async (userId) => {
    if (!editDraft.name.trim()) {
      showToast('Account name cannot be empty.');
      return;
    }
    const linkedStudentIds =
      editDraft.role === 'student' || editDraft.role === 'parent'
        ? editDraft.linkedStudentIds
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        : [];
    const assignedSections = editDraft.role === 'faculty' ? editDraft.assignedSections : [];
    try {
      await updateSchoolUser(userId, {
        name: editDraft.name.trim(),
        role: editDraft.role,
        title: editDraft.title.trim(),
        linkedStudentIds,
        assignedSections,
      });
      setEditUserId('');
    } catch {
      // toast handled by mutation
    }
  };

  const handleExportUsersCsv = () => {
    const headers = ['Name', 'Email', 'Role', 'Title', 'Status', 'Password Configured', 'Linked IDs', 'Sections'];
    const rows = filteredUsers.map((u) => [
      u.name,
      u.email,
      ROLE_META[u.role]?.label || u.role,
      u.title || '',
      u.status || 'Active',
      u.hasPassword ? 'Yes' : 'Pending Setup',
      (u.linkedStudentIds || []).join(' | '),
      (u.assignedSections || []).map((s) => (s === '10b' ? 'X-B' : 'XI-A')).join(' | '),
    ]);
    downloadSafeCsv(`${activeSchool?.id || 'school'}-users.csv`, headers, rows);
    showToast(`Exported ${rows.length} user account(s) to CSV.`);
  };

  const handleLogSystemNotice = (e) => {
    e.preventDefault();
    if (!noticeTitle.trim()) return;
    addCareLogItem({
      category: 'Gate',
      title: noticeTitle.trim(),
      subtitle: `Logged by ${currentUser?.name || adminProfile.name} · School Admin`,
      status: 'Verified',
    });
    setNoticeTitle('');
  };

  const getInitials = (name) =>
    String(name || 'U')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'U';

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <SchoolLogo
            logoUrl={branding.logoUrl}
            primaryColor={branding.primaryColor}
            logoShape={branding.logoShape}
            logoFit={branding.logoFit}
            schoolName={activeSchool?.name}
            size="lg"
          />
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              SCHOOL ADMIN CONSOLE · {activeSchool?.name?.toUpperCase()} · {activeSchool?.board}
            </span>
            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
              {adminGreeting}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-gutter-sm flex-wrap">
          <button
            type="button"
            onClick={() => setView('messages')}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chat
            </span>
            <span>Messages</span>
          </button>
          <button
            type="button"
            onClick={refreshWorkspace}
            disabled={isFetchingWorkspace}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low cursor-pointer font-body text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              sync
            </span>
            <span>{isFetchingWorkspace ? 'Syncing...' : `Refresh (${syncedLabel})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setView('settings')}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container cursor-pointer font-body text-label-lg whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              tune
            </span>
            <span>School &amp; Term Setup</span>
          </button>
        </div>
      </div>

      {/* School Summary & Commercial Contract KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-xs">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              SaaS license plan
            </span>
            <span
              className={`px-2 py-0.5 rounded-full font-body text-[11px] ${getBillingStatusClasses(
                billing.status || 'Active'
              )}`}
            >
              {billing.status || 'Active'}
            </span>
          </div>
          <p className="font-headline text-headline-lg text-light-primary dark:text-dark-primary">
            {planTitle} ({cycleLabel})
          </p>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {billingBreakdown.planType === 'one_time' ? (
              <>
                <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Total {formatINR(billingBreakdown.oneTimeIncGstINR)}
                </span>
                {billingBreakdown.recurringMonthlyExGstINR > 0
                  ? ` + ${formatINR(billingBreakdown.recurringMonthlyIncGstINR)}/mo`
                  : ''}
              </>
            ) : (
              <>
                <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Total {formatINR(billingBreakdown.recurringMonthlyIncGstINR)}/mo
                </span>
                {billingBreakdown.cycleMonths === 12
                  ? ` (${formatINR(billingBreakdown.recurringAnnualIncGstINR)}/yr)`
                  : billingBreakdown.cycleMonths > 1
                    ? ` (${formatINR(
                        billingBreakdown.recurringMonthlyIncGstINR * billingBreakdown.cycleMonths
                      )}/${billingBreakdown.cycleMonths === 3 ? 'qtr' : '6mo'})`
                    : ''}
                {billingBreakdown.oneTimeExGstINR > 0
                  ? ` + ${formatINR(billingBreakdown.oneTimeIncGstINR)} upfront`
                  : ''}
              </>
            )}
            {billingBreakdown.licensedAddonCount > 0
              ? ` · incl. ${billingBreakdown.licensedAddonCount} add-on${
                  billingBreakdown.licensedAddonCount > 1 ? 's' : ''
                }`
              : ''}
            {billingBreakdown.gstRate > 0 ? ` · incl. ${billingBreakdown.gstRate}% GST` : ''} ·{' '}
            {billing.status === 'Trial' && billing.trialEndsAt
              ? `Trial ends ${billing.trialEndsAt}`
              : billing.renewalIsoDate || billing.renewalDate}
          </span>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            User accounts
          </span>
          <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {activeCount} / {schoolUsers.length} active
          </p>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {configuredCount} password set · {schoolUsers.length - configuredCount} pending setup
          </span>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Active scholar capacity
          </span>
          <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {(activeSchool?.metrics?.studentCount || students.length).toLocaleString('en-IN')} /{' '}
            {Number(billing.seatLimit || 1500).toLocaleString('en-IN')}
          </p>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            {settings?.digitalGatePass ? 'QR Gate Passes enabled' : 'QR Passes paused'}
          </span>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            White-label theme
          </span>
          <div className="flex items-center gap-gutter-sm pt-1">
            <span
              className="w-6 h-6 rounded-full border border-light-outline-variant"
              style={{ backgroundColor: branding.primaryColor || '#143C33' }}
            />
            <span
              className="w-6 h-6 rounded-full border border-light-outline-variant"
              style={{ backgroundColor: branding.accentColor || '#B44318' }}
            />
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
              {branding.primaryColor}
            </span>
          </div>
          <span className="font-body text-body-sm text-light-on-surface-variant truncate">
            Isolated tenant workspace
          </span>
        </article>
      </div>

      {/* Operational Tab Switcher */}
      <div
        role="tablist"
        aria-label="School admin console sections"
        className="flex flex-wrap items-center gap-gutter-xs"
      >
        {ADMIN_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const badgeCount =
            tab.key === 'leaves' && pendingLeavesCount > 0 ? pendingLeavesCount : 0;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`px-gutter-lg py-gutter-xs rounded-full font-body text-label-md transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                isActive
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span>{tab.label}</span>
              {badgeCount > 0 && (
                <span className="px-1.5 rounded-full bg-light-secondary text-light-on-primary text-[11px] tabular-nums">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Users & Access Manager */}
      {activeTab === 'users' && (
        <section
          aria-label="School user accounts and access manager"
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                School user accounts &amp; access
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Every staff member, student, and parent signs in with their own isolated account.
              </p>
            </div>
            <div className="flex items-center gap-gutter-xs shrink-0 flex-wrap">
              <button
                type="button"
                onClick={handleExportUsersCsv}
                disabled={filteredUsers.length === 0}
                className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  download
                </span>
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setAddFormOpen((o) => !o)}
                className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {addFormOpen ? 'close' : 'person_add'}
                </span>
                <span>{addFormOpen ? 'Close form' : 'Add account'}</span>
              </button>
            </div>
          </div>

          {/* Role Filter Pills + Search */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-xs">
              {['All', 'Staff', 'Students', 'Parents', 'Pending Setup', 'Disabled'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRoleFilter(tab)}
                  className={`px-gutter-md py-1 rounded-full font-body text-label-md cursor-pointer transition-colors ${
                    roleFilter === tab
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search name, email, or student ID..."
              aria-label="Search school user accounts"
              className="w-full sm:w-64 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant px-gutter-md py-1.5 font-body text-body-sm"
            />
          </div>

          {/* Inline Add Account Form */}
          {addFormOpen && (
            <form
              onSubmit={handleCreateAccount}
              className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">Role</span>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-md"
                  >
                    {ACCOUNT_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r]?.label || r}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">Full name</span>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Ms. Saima Nabi"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">Email</span>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="user@school.edu.in"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    Initial password (optional)
                  </span>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Blank = user sets on first sign-in"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    Title / Designation (optional)
                  </span>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Mathematics Faculty"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-md"
                  />
                </label>

                {(newRole === 'student' || newRole === 'parent') && (
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-label-md text-light-on-surface-variant">
                      Linked student IDs (comma separated)
                    </span>
                    <input
                      type="text"
                      value={newLinkedIds}
                      onChange={(e) => setNewLinkedIds(e.target.value)}
                      placeholder={students[0]?.id || 'e.g. CV-1042'}
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                    />
                  </label>
                )}

                {newRole === 'faculty' && (
                  <div className="flex flex-col gap-1">
                    <span className="font-body text-label-md text-light-on-surface-variant">
                      Assigned sections
                    </span>
                    <div className="flex items-center gap-gutter-md pt-1">
                      {[
                        { key: '10b', label: 'Class X-B' },
                        { key: '11a', label: 'Class XI-A' },
                      ].map((sec) => (
                        <label
                          key={sec.key}
                          className="inline-flex items-center gap-1.5 font-body text-body-sm cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={newSections.includes(sec.key)}
                            onChange={() => toggleNewSection(sec.key)}
                          />
                          <span>{sec.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setAddFormOpen(false)}
                  className="px-gutter-md py-gutter-xs rounded-full font-body text-label-md text-light-on-surface-variant cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isMutating}
                  className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
                >
                  Create account
                </button>
              </div>
            </form>
          )}

          {/* Accounts List */}
          {filteredUsers.length === 0 ? (
            <p className="py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
              No accounts found in this category.
            </p>
          ) : (
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {filteredUsers.map((user) => {
                const isSelf = currentUser?.id === user.id;
                const isDisabled = user.status === 'Disabled';
                const isResetting = resetUserId === user.id;
                const roleLabel = ROLE_META[user.role]?.label || user.role;
                const scopeDetail =
                  user.role === 'faculty' && Array.isArray(user.assignedSections) && user.assignedSections.length > 0
                    ? `Sections: ${user.assignedSections.map((s) => (s === '10b' ? 'X-B' : 'XI-A')).join(', ')}`
                    : (user.role === 'student' || user.role === 'parent') &&
                        Array.isArray(user.linkedStudentIds) &&
                        user.linkedStudentIds.length > 0
                      ? `Linked: ${user.linkedStudentIds.join(', ')}`
                      : '';

                return (
                  <div key={user.id} className="py-gutter-sm flex flex-col gap-gutter-sm">
                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <div className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0 font-body text-label-md">
                          {getInitials(user.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-gutter-xs flex-wrap">
                            <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                              {user.name}
                              {isSelf ? ' (You)' : ''}
                            </p>
                            <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md">
                              {roleLabel}
                            </span>
                            <span
                              className={`px-gutter-sm py-0.5 rounded-full font-body text-label-md ${
                                user.hasPassword
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-warning-container text-on-warning-container'
                              }`}
                            >
                              {user.hasPassword ? 'Password Set' : 'Pending Setup'}
                            </span>
                            {isDisabled && (
                              <span className="px-gutter-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-md">
                                Disabled
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                            {user.email}
                            {scopeDetail ? ` · ${scopeDetail}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-gutter-xs shrink-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openEditUser(user)}
                          className="px-gutter-sm py-1 rounded-full border border-light-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
                        >
                          {editUserId === user.id ? 'Close' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditUserId('');
                            setResetUserId(isResetting ? '' : user.id);
                            setResetPasswordDraft('');
                          }}
                          className="px-gutter-sm py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer"
                        >
                          {isResetting ? 'Cancel' : 'Set / Reset Password'}
                        </button>
                        <button
                          type="button"
                          disabled={isSelf || isMutating}
                          onClick={() =>
                            toggleSchoolUserStatus(user.id, isDisabled ? 'Active' : 'Disabled')
                          }
                          className="px-gutter-sm py-1 rounded-full border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-pointer disabled:opacity-40"
                        >
                          {isDisabled ? 'Enable' : 'Disable'}
                        </button>
                        <button
                          type="button"
                          disabled={isSelf || isMutating}
                          onClick={() => deleteSchoolUser(user.id)}
                          className="px-gutter-sm py-1 rounded-full border border-light-error-container text-light-error font-body text-label-md cursor-pointer disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    {editUserId === user.id && (
                      <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm ml-0 sm:ml-11">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
                          <label className="flex flex-col gap-1">
                            <span className="font-body text-label-md text-light-on-surface-variant">Full name</span>
                            <input
                              type="text"
                              value={editDraft.name}
                              onChange={(e) => setEditDraft((p) => ({ ...p, name: e.target.value }))}
                              className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-1 font-body text-body-sm"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="font-body text-label-md text-light-on-surface-variant">Role</span>
                            <select
                              disabled={isSelf}
                              value={editDraft.role}
                              onChange={(e) => setEditDraft((p) => ({ ...p, role: e.target.value }))}
                              className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-1 font-body text-body-sm disabled:opacity-60"
                            >
                              {ACCOUNT_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_META[r]?.label || r}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="font-body text-label-md text-light-on-surface-variant">Title</span>
                            <input
                              type="text"
                              value={editDraft.title}
                              onChange={(e) => setEditDraft((p) => ({ ...p, title: e.target.value }))}
                              className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-1 font-body text-body-sm"
                            />
                          </label>
                          {(editDraft.role === 'student' || editDraft.role === 'parent') && (
                            <label className="flex flex-col gap-1">
                              <span className="font-body text-label-md text-light-on-surface-variant">Linked student IDs</span>
                              <input
                                type="text"
                                value={editDraft.linkedStudentIds}
                                onChange={(e) =>
                                  setEditDraft((p) => ({ ...p, linkedStudentIds: e.target.value }))
                                }
                                className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-1 font-mono text-mono-sm"
                              />
                            </label>
                          )}
                          {editDraft.role === 'faculty' && (
                            <div className="flex flex-col gap-1">
                              <span className="font-body text-label-md text-light-on-surface-variant">Sections</span>
                              <div className="flex items-center gap-gutter-sm pt-1">
                                {[
                                  { key: '10b', label: 'X-B' },
                                  { key: '11a', label: 'XI-A' },
                                ].map((sec) => (
                                  <label key={sec.key} className="inline-flex items-center gap-1 font-body text-body-sm cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={editDraft.assignedSections.includes(sec.key)}
                                      onChange={() =>
                                        setEditDraft((p) => ({
                                          ...p,
                                          assignedSections: p.assignedSections.includes(sec.key)
                                            ? p.assignedSections.filter((s) => s !== sec.key)
                                            : [...p.assignedSections, sec.key],
                                        }))
                                      }
                                    />
                                    <span>{sec.label}</span>
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="flex justify-end gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() => setEditUserId('')}
                            className="px-gutter-md py-1 rounded-full font-body text-label-md text-light-on-surface-variant cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => handleSaveEditUser(user.id)}
                            className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
                          >
                            Save changes
                          </button>
                        </div>
                      </div>
                    )}

                    {isResetting && (
                      <div className="flex flex-wrap items-center gap-gutter-sm sm:pl-11">
                        <input
                          type="password"
                          value={resetPasswordDraft}
                          onChange={(e) => setResetPasswordDraft(e.target.value)}
                          placeholder={`New password for ${user.name} (min 6 chars)`}
                          className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
                        />
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => handleSaveResetPassword(user.id)}
                          className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0 disabled:opacity-60"
                        >
                          Save Password
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Circulars & Alerts */}
      {activeTab === 'notices' && (
        <NoticesFeed
          title="School circulars & system alerts"
          subtitle={`Publish announcements to staff, students, or families at ${activeSchool?.shortName}`}
          notices={notices}
          canCompose
          canDeleteAll
          currentUserId={currentUser?.id || ''}
          isMutating={isMutating}
          onPublish={createNotice}
          onDelete={deleteNotice}
        />
      )}

      {/* Tab 3: Gate & Leave Log */}
      {activeTab === 'leaves' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <section
            aria-label="Leave and gate pass log"
            className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Leave &amp; early-pickup log
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Approve or decline student gate-pass and staff duty leave requests
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-secondary tabular-nums">
                {pendingLeavesCount} PENDING
              </span>
            </div>

            {leaveRequests.length === 0 ? (
              <p className="py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
                No leave requests submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {leaveRequests.map((lv) => (
                  <div key={lv.id} className="py-gutter-sm flex flex-col gap-1">
                    <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                          {lv.applicantName}
                        </p>
                        <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-body text-label-md text-light-on-surface-variant">
                          {lv.type === 'staff' ? 'Staff' : 'Student'} · {lv.category}
                        </span>
                        <LeaveStatusBadge status={lv.status} />
                      </div>
                      {lv.status === 'Pending' && (
                        <div className="flex items-center gap-gutter-xs">
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => decideLeaveRequest(lv.id, 'Approved', 'Cleared by School Admin')}
                            className="px-gutter-md py-1 rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => decideLeaveRequest(lv.id, 'Declined', 'Contact school desk')}
                            className="px-gutter-md py-1 rounded-full border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{lv.reason}</p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant">
                      {lv.dateRange} · {lv.createdLabel}
                      {lv.reviewedBy ? ` · Reviewed by ${lv.reviewedBy}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section
            aria-label="Recent infrastructure and gate activity"
            className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Gate &amp; campus desk logs
              </h2>
              <button
                type="button"
                onClick={() => setView('care')}
                className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
              >
                Care Desk
              </button>
            </div>
            <form onSubmit={handleLogSystemNotice} className="flex gap-gutter-sm pt-1">
              <input
                type="text"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="Log gate or maintenance event..."
                className="flex-1 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm"
              />
              <button
                type="submit"
                className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer shrink-0"
              >
                Log
              </button>
            </form>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {careItems.slice(0, 6).map((item) => (
                <div key={item.id} className="py-gutter-sm flex items-center justify-between gap-gutter-md">
                  <div className="min-w-0">
                    <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                      {item.title}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {item.category} · {item.timestamp}
                    </p>
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0">
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 4: Automation & License */}
      {activeTab === 'system' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
          <section
            aria-label="Automated school system policies"
            className="md:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Campus automation policies
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Synced live to {activeSchool?.shortName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView('settings')}
                className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
              >
                Full Settings
              </button>
            </div>

            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {[
                {
                  key: 'autoNudgeRolls',
                  title: 'Auto-nudge morning cutoff',
                  desc: `WhatsApp alert past cutoff (${settings?.rollCutoff || '830'})`,
                },
                {
                  key: 'busDelayAlerts',
                  title: 'Winter fog & bus alerts',
                  desc: 'Parent SMS updates on late Valley routes',
                },
                {
                  key: 'digitalGatePass',
                  title: 'Digital QR Gate Passes',
                  desc: 'Rotating release codes for parent portals',
                },
              ].map((item) => {
                const enabled = Boolean(settings?.[item.key]);
                return (
                  <div key={item.key} className="py-gutter-sm flex items-center justify-between gap-gutter-md">
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {item.title}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {item.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() => toggleSettingPolicy(item.key)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                        enabled
                          ? 'bg-light-primary dark:bg-dark-primary'
                          : 'bg-light-outline-variant dark:bg-dark-outline-variant'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                          enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section
            aria-label="Subscription license details"
            className="md:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
          >
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Tenant license &amp; branding
            </h2>
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-body text-body-sm">
              <div className="py-gutter-xs flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Plan</span>
                <span className="font-medium text-light-on-surface dark:text-dark-on-surface text-right">
                  {planTitle} ({cycleLabel})
                </span>
              </div>
              <div className="py-gutter-xs flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Base contract fee</span>
                <span className="font-mono text-mono-sm tabular-nums text-right">
                  {formatINR(billingBreakdown.baseNetINR)}
                  {billingBreakdown.discountINR > 0
                    ? ` (after ${formatINR(billingBreakdown.discountINR)} disc.)`
                    : ''}
                </span>
              </div>
              {billingBreakdown.amcMonthlyINR > 0 && (
                <div className="py-gutter-xs flex justify-between gap-2">
                  <span className="text-light-on-surface-variant">
                    Annual AMC ({formatINR(billingBreakdown.amcAnnualINR)}/yr)
                  </span>
                  <span className="font-mono text-mono-sm tabular-nums text-right">
                    {formatINR(billingBreakdown.amcMonthlyINR)} / mo eq.
                  </span>
                </div>
              )}
              {billingBreakdown.licensedAddonCount > 0 && (
                <div className="py-gutter-xs flex flex-col gap-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-light-on-surface-variant">
                      Add-on modules ({billingBreakdown.licensedAddonCount})
                    </span>
                    <span className="font-mono text-mono-sm tabular-nums text-right">
                      {billingBreakdown.addonMonthlyINR > 0
                        ? `${formatINR(billingBreakdown.addonMonthlyINR)} / mo eq.`
                        : ''}
                      {billingBreakdown.addonMonthlyINR > 0 && billingBreakdown.addonOneTimeINR > 0
                        ? ' + '
                        : ''}
                      {billingBreakdown.addonOneTimeINR > 0
                        ? `${formatINR(billingBreakdown.addonOneTimeINR)} one-time`
                        : ''}
                      {billingBreakdown.addonMonthlyINR === 0 &&
                      billingBreakdown.addonOneTimeINR === 0
                        ? 'Included'
                        : ''}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 pl-2">
                    {licensedAddons.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between gap-2 font-mono text-[11px] text-light-on-surface-variant tabular-nums"
                      >
                        <span>{item.name}</span>
                        <span>
                          {item.priceINR > 0
                            ? `${formatINR(item.priceINR)}${item.cycleSuffix}`
                            : 'Included (₹0)'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {billingBreakdown.setupFeeINR > 0 && (
                <div className="py-gutter-xs flex justify-between gap-2">
                  <span className="text-light-on-surface-variant">Setup / onboarding fee</span>
                  <span className="font-mono text-mono-sm tabular-nums text-right">
                    {formatINR(billingBreakdown.setupFeeINR)} one-time
                  </span>
                </div>
              )}
              {billingBreakdown.gstRate > 0 &&
                (billingBreakdown.recurringMonthlyGstINR > 0 ||
                  billingBreakdown.oneTimeGstINR > 0) && (
                  <div className="py-gutter-xs flex justify-between gap-2">
                    <span className="text-light-on-surface-variant">
                      GST ({billingBreakdown.gstRate}%)
                    </span>
                    <span className="font-mono text-mono-sm tabular-nums text-right">
                      {billingBreakdown.recurringMonthlyGstINR > 0
                        ? `${formatINR(billingBreakdown.recurringMonthlyGstINR)} / mo eq.`
                        : ''}
                      {billingBreakdown.recurringMonthlyGstINR > 0 &&
                      billingBreakdown.oneTimeGstINR > 0
                        ? ' + '
                        : ''}
                      {billingBreakdown.oneTimeGstINR > 0
                        ? `${formatINR(billingBreakdown.oneTimeGstINR)} one-time`
                        : ''}
                    </span>
                  </div>
                )}
              {billingBreakdown.recurringMonthlyExGstINR > 0 && (
                <div className="py-gutter-xs flex justify-between gap-2 font-semibold text-light-primary dark:text-dark-primary">
                  <span>
                    Total recurring
                    {billingBreakdown.gstRate > 0
                      ? ` (incl. ${billingBreakdown.gstRate}% GST)`
                      : ''}
                  </span>
                  <span className="font-mono text-mono-sm tabular-nums text-right">
                    {formatINR(billingBreakdown.recurringMonthlyIncGstINR)} / mo
                    {billingBreakdown.cycleMonths === 12
                      ? ` (${formatINR(billingBreakdown.recurringAnnualIncGstINR)}/yr)`
                      : billingBreakdown.cycleMonths > 1
                        ? ` (${formatINR(
                            billingBreakdown.recurringMonthlyIncGstINR * billingBreakdown.cycleMonths
                          )}/${billingBreakdown.cycleMonths === 3 ? 'qtr' : '6mo'})`
                        : ''}
                  </span>
                </div>
              )}
              {billingBreakdown.oneTimeExGstINR > 0 && (
                <div className="py-gutter-xs flex justify-between gap-2 font-semibold text-light-on-surface dark:text-dark-on-surface">
                  <span>
                    Total upfront / one-time
                    {billingBreakdown.gstRate > 0
                      ? ` (incl. ${billingBreakdown.gstRate}% GST)`
                      : ''}
                  </span>
                  <span className="font-mono text-mono-sm tabular-nums text-right">
                    {formatINR(billingBreakdown.oneTimeIncGstINR)}
                  </span>
                </div>
              )}
              <div className="py-gutter-xs flex justify-between gap-2">
                <span className="text-light-on-surface-variant">
                  {billing.status === 'Trial' ? 'Trial ends' : 'Renewal / Term'}
                </span>
                <span className="font-mono text-mono-sm text-right">
                  {billing.status === 'Trial' && billing.trialEndsAt
                    ? billing.trialEndsAt
                    : billing.renewalIsoDate || billing.renewalDate}
                </span>
              </div>
              <div className="py-gutter-xs flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Seat &amp; staff limits</span>
                <span className="font-mono text-mono-sm tabular-nums text-right">
                  {Number(billing.seatLimit || 1500).toLocaleString('en-IN')} students
                  {billing.staffSeatLimit > 0 ? ` · ${billing.staffSeatLimit} staff` : ''}
                </span>
              </div>
              <div className="py-gutter-xs flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Support tier</span>
                <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                  {billing.supportTier || 'Standard'}
                </span>
              </div>
              {billing.contractRef && (
                <div className="py-gutter-xs flex justify-between gap-2">
                  <span className="text-light-on-surface-variant">Contract ref</span>
                  <span className="font-mono text-mono-sm">{billing.contractRef}</span>
                </div>
              )}
              {billing.includedFeatures && (
                <div className="py-gutter-xs flex flex-col gap-0.5">
                  <span className="text-light-on-surface-variant">Included features</span>
                  <span className="text-light-on-surface dark:text-dark-on-surface">
                    {billing.includedFeatures}
                  </span>
                </div>
              )}
              <div className="py-gutter-xs flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Portal URL slug</span>
                <span className="font-mono text-mono-sm">/{activeSchool?.id}</span>
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
