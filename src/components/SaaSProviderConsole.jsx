import React, { useMemo, useState } from 'react';
import {
  formatINR,
  LOGO_PRESETS,
  PLAN_CATALOG,
  THEME_PRESETS,
} from '../data/campusData';
import { createDefaultEntitlements, MODULE_CATALOG } from '../data/moduleCatalog';
import { useCampus } from '../context/CampusContext';
import { SchoolLogo } from './SchoolLogo';
import {
  buildSchoolPortalUrl,
  PROVIDER_FRONTEND_HOST,
  PROVIDER_LOGO_URL,
  PROVIDER_NAME,
  PROVIDER_PLATFORM_NAME,
} from '../data/providerConfig';

const EMPTY_ONBOARD_FORM = {
  name: '',
  shortName: '',
  code: '',
  district: 'Anantnag',
  board: 'CBSE',
  grades: 'Nursery–Class XII',
  principalName: '',
  schoolAdminName: '',
  schoolAdminEmail: '',
  schoolAdminPasscode: '',
  principalPasscode: '',
  branding: {
    primaryColor: '#143C33',
    accentColor: '#B44318',
    surfaceTone: 'parchment',
    logoUrl: 'preset:chinar',
    tagline: 'Academic Excellence & Student Care',
  },
  billing: {
    planType: 'subscription',
    billingCycle: 'annual',
    planTier: 'Growth',
    amountINR: 96000,
    status: 'Active',
    renewalDate: 'Dec 2027',
    seatLimit: 1500,
  },
  modules: {
    paymentsEnabled: true,
    accountingEnabled: true,
    aiChatEnabled: true,
    transportEnabled: false,
  },
  moduleEntitlements: createDefaultEntitlements(),
};

export function SaaSProviderConsole() {
  const {
    platformOverview,
    isLoadingPlatform,
    isFetchingPlatform,
    refreshPlatform,
    onboardCustomerSchool,
    updateCustomerSchool,
    switchSchool,
    setView,
    darkMode,
    toggleDarkMode,
    showToast,
    isMutating,
  } = useCampus();

  const [filterMode, setFilterMode] = useState('all');
  const [search, setSearch] = useState('');
  const [panelMode, setPanelMode] = useState('onboard'); // 'onboard' | 'edit'
  const [editingSchoolId, setEditingSchoolId] = useState('');
  const [onboardForm, setOnboardForm] = useState(EMPTY_ONBOARD_FORM);
  const [editForm, setEditForm] = useState(null);

  const summary = platformOverview?.summary || {
    totalSchools: 0,
    activeSchools: 0,
    suspendedSchools: 0,
    subscriptionCount: 0,
    oneTimeCount: 0,
    mrrINR: 0,
    oneTimeRevenueINR: 0,
    totalSeats: 0,
  };
  const customerSchools = platformOverview?.schools || [];

  const filteredSchools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customerSchools.filter((s) => {
      if (filterMode === 'subscription' && s.billing?.planType !== 'subscription') return false;
      if (filterMode === 'one_time' && s.billing?.planType !== 'one_time') return false;
      if (filterMode === 'suspended' && s.billing?.status !== 'Suspended') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.district.toLowerCase().includes(q) ||
        s.board.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q)
      );
    });
  }, [customerSchools, filterMode, search]);

  const startEditingSchool = (school) => {
    setPanelMode('edit');
    setEditingSchoolId(school.id);
    setEditForm({
      name: school.name,
      shortName: school.shortName,
      district: school.district,
      board: school.board,
      grades: school.grades,
      principalName: school.principalName,
      schoolAdminName: school.schoolAdminName,
      schoolAdminEmail: school.schoolAdminEmail,
      branding: { ...school.branding },
      billing: { ...school.billing },
      modules: {
        paymentsEnabled: school.modules?.paymentsEnabled !== false,
        accountingEnabled: school.modules?.accountingEnabled !== false,
        aiChatEnabled: school.modules?.aiChatEnabled !== false,
        transportEnabled: Boolean(school.modules?.transportEnabled),
      },
      moduleEntitlements: {
        ...createDefaultEntitlements(),
        ...(school.moduleEntitlements || {}),
      },
    });
  };

  const applyPlanPreset = (target, setTarget, presetId) => {
    const plan = PLAN_CATALOG.find((p) => p.id === presetId);
    if (!plan) return;
    setTarget((prev) => ({
      ...prev,
      billing: {
        ...prev.billing,
        planType: plan.planType,
        billingCycle: plan.billingCycle,
        planTier: plan.planTier,
        amountINR: plan.amountINR,
        seatLimit: plan.seatLimit,
        renewalDate: plan.renewalDate,
      },
    }));
  };

  const applyColorPreset = (setTarget, preset) => {
    setTarget((prev) => ({
      ...prev,
      branding: {
        ...prev.branding,
        primaryColor: preset.primaryColor,
        accentColor: preset.accentColor,
        surfaceTone: preset.surfaceTone,
      },
    }));
  };

  const handleLogoFileUpload = (e, setTarget) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      showToast('Upload a PNG, JPEG, or WebP raster logo image.');
      return;
    }
    if (file.size > 160 * 1024) {
      showToast('Logo image must be under 160 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setTarget((prev) => ({
          ...prev,
          branding: { ...prev.branding, logoUrl: reader.result },
        }));
        showToast('School raster logo attached to theme spec.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleOnboardSubmit = async (e) => {
    e.preventDefault();
    if (!onboardForm.name.trim() || !onboardForm.principalName.trim()) {
      showToast('Enter school name and Principal name.');
      return;
    }
    if (
      onboardForm.schoolAdminPasscode.trim() &&
      onboardForm.schoolAdminPasscode.trim().length < 6
    ) {
      showToast('School Admin passcode must be at least 6 characters (or leave blank).');
      return;
    }
    if (
      onboardForm.principalPasscode.trim() &&
      onboardForm.principalPasscode.trim().length < 6
    ) {
      showToast('Principal passcode must be at least 6 characters (or leave blank).');
      return;
    }

    const res = await onboardCustomerSchool(onboardForm);
    setOnboardForm(EMPTY_ONBOARD_FORM);
    if (res?.school) {
      startEditingSchool(res.school);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingSchoolId || !editForm) return;
    await updateCustomerSchool({
      schoolId: editingSchoolId,
      ...editForm,
    });
  };

  const handleToggleSuspend = async (school) => {
    const nextStatus = school.billing?.status === 'Suspended' ? 'Active' : 'Suspended';
    await updateCustomerSchool({
      schoolId: school.id,
      billing: { ...school.billing, status: nextStatus },
    });
    if (editingSchoolId === school.id && editForm) {
      setEditForm((prev) => ({
        ...prev,
        billing: { ...prev.billing, status: nextStatus },
      }));
    }
  };

  const activePreview = panelMode === 'edit' && editForm ? editForm : onboardForm;
  const setPreviewTarget = panelMode === 'edit' && editForm ? setEditForm : setOnboardForm;

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Isolated Firm Control Plane Top Header */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-md md:px-gutter-xl py-gutter-md">
        <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <img
              src={PROVIDER_LOGO_URL}
              alt={`${PROVIDER_NAME} logo`}
              className="w-10 h-10 rounded-full object-cover bg-white border border-light-outline-variant shrink-0"
            />
            <div>
              <div className="flex items-center gap-gutter-sm flex-wrap">
                <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                  {PROVIDER_NAME}
                </span>
                <span className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap">
                  {PROVIDER_PLATFORM_NAME}
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hidden sm:block">
                {PROVIDER_FRONTEND_HOST}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm flex-wrap">
            <button
              type="button"
              onClick={refreshPlatform}
              disabled={isFetchingPlatform}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                sync
              </span>
              <span>{isFetchingPlatform ? 'Syncing...' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle dark mode"
              className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface dark:text-dark-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {darkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPanelMode('onboard');
                setEditingSchoolId('');
              }}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-[#143C33] text-white font-body text-label-md cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                domain_add
              </span>
              <span>Onboard school</span>
            </button>

            <button
              type="button"
              onClick={() => setView('signin')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                login
              </span>
              <span>Sign-In</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-xl">
        {/* Commercial & Tenant KPI Strip */}
        <section aria-label="SaaS platform portfolio metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Schools
            </span>
            <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {summary.activeSchools} active / {summary.totalSchools} total
            </p>
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              {summary.suspendedSchools > 0
                ? `${summary.suspendedSchools} suspended`
                : 'All active'}
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Monthly recurring
            </span>
            <p className="font-headline text-headline-lg text-[#143C33] dark:text-[#9AD5C5] tabular-nums">
              {formatINR(summary.mrrINR)} / mo
            </p>
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
              Base {formatINR(summary.baseMrrINR ?? summary.mrrINR)} + Add-ons {formatINR(summary.addonMrrINR || 0)}
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              One-time licenses
            </span>
            <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {formatINR(summary.oneTimeRevenueINR)}
            </p>
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
              {summary.oneTimeCount} {summary.oneTimeCount === 1 ? 'school' : 'schools'}
            </span>
          </article>

          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Total seats
            </span>
            <p className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {Number(summary.totalSeats || 0).toLocaleString('en-IN')}
            </p>
          </article>
        </section>

        {/* Main 12-Col SaaS Management Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Customer Schools Registry (7 cols) */}
          <section
            aria-label="Schools portfolio"
            className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Schools
                </h1>
              </div>
              <div className="flex items-center gap-gutter-xs flex-wrap">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'subscription', label: 'Subscriptions' },
                  { id: 'one_time', label: 'One-Time' },
                  { id: 'suspended', label: 'Suspended' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={`px-gutter-sm py-gutter-xs rounded-full font-body text-label-md cursor-pointer ${
                      filterMode === tab.id
                        ? 'bg-[#143C33] text-white'
                        : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer school by name, district, or board..."
                className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant pl-10 pr-gutter-md py-gutter-sm font-body text-body-md"
              />
            </div>

            {isLoadingPlatform ? (
              <div className="py-10 text-center font-body text-body-md text-light-on-surface-variant">
                Loading SaaS customer portfolio...
              </div>
            ) : filteredSchools.length === 0 ? (
              <div className="py-10 text-center font-body text-body-md text-light-on-surface-variant">
                No customer schools match this filter.
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {filteredSchools.map((school) => {
                  const isEditing = panelMode === 'edit' && editingSchoolId === school.id;
                  const isSuspended = school.billing?.status === 'Suspended';
                  const isOneTime = school.billing?.planType === 'one_time';
                  return (
                    <article
                      key={school.id}
                      className={`rounded-lg border p-gutter-md flex flex-col gap-gutter-sm transition-colors ${
                        isEditing
                          ? 'border-[#143C33] bg-light-surface-container-low dark:bg-dark-surface-container-high'
                          : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                        <div className="flex items-start gap-gutter-sm min-w-0">
                          <SchoolLogo
                            logoUrl={school.branding?.logoUrl}
                            primaryColor={school.branding?.primaryColor}
                            schoolName={school.name}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-gutter-xs flex-wrap">
                              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                                {school.name}
                              </h2>
                              <span
                                className={`px-gutter-sm py-0.5 rounded-full font-body text-label-md ${
                                  isSuspended
                                    ? 'bg-light-error-container text-light-on-error-container'
                                    : 'bg-success-container text-on-success-container'
                                }`}
                              >
                                {school.billing?.status || 'Active'}
                              </span>
                            </div>
                            <p className="font-mono text-mono-sm text-light-on-surface-variant">
                              /{school.id} · {school.district} · {school.board} · Admin:{' '}
                              {school.schoolAdminName}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-gutter-xs shrink-0">
                          <span
                            title={`Primary ${school.branding?.primaryColor}`}
                            className="w-5 h-5 rounded-full border border-light-outline-variant"
                            style={{ backgroundColor: school.branding?.primaryColor || '#143C33' }}
                          />
                          <span
                            title={`Accent ${school.branding?.accentColor}`}
                            className="w-5 h-5 rounded-full border border-light-outline-variant"
                            style={{ backgroundColor: school.branding?.accentColor || '#B44318' }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
                        <div className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                          <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {school.billing?.planTier}
                          </span>{' '}
                          ·{' '}
                          {isOneTime
                            ? `One-Time License (${formatINR(school.billing?.amountINR)})`
                            : `${school.billing?.billingCycle === 'monthly' ? 'Monthly' : 'Annual'} Sub (${formatINR(school.billing?.amountINR)})`}{' '}
                          · {school.billing?.seatLimit?.toLocaleString('en-IN')} seats ·{' '}
                          {school.billing?.renewalDate}
                        </div>

                        <div className="flex items-center gap-gutter-xs flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              const fullUrl = buildSchoolPortalUrl(school.id);
                              if (navigator.clipboard?.writeText) {
                                navigator.clipboard.writeText(fullUrl);
                              }
                              showToast(`Copied school link: ${fullUrl}`);
                            }}
                            className="px-gutter-sm py-1 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm cursor-pointer hover:opacity-90 inline-flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              content_copy
                            </span>
                            <span>/{school.id}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditingSchool(school)}
                            className="px-gutter-sm py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-body text-label-md cursor-pointer hover:opacity-90"
                          >
                            Theme &amp; Plan
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => handleToggleSuspend(school)}
                            className={`px-gutter-sm py-1 rounded-full font-body text-label-md cursor-pointer ${
                              isSuspended
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-light-error-container text-light-on-error-container'
                            }`}
                          >
                            {isSuspended ? 'Reactivate' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            disabled={isSuspended}
                            onClick={() => switchSchool(school.id, 'school_admin')}
                            className="px-gutter-sm py-1 rounded-full bg-[#143C33] text-white disabled:opacity-40 font-body text-label-md cursor-pointer"
                          >
                            Open Site
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Panel: White-Label Theme & Onboarding Studio (5 cols) */}
          <aside
            aria-label="School setup and branding"
            className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {panelMode === 'edit' && editForm
                    ? `Edit ${editForm.shortName}`
                    : 'Add school'}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Set branding, admin contact, and plan.
                </p>
              </div>
              {panelMode === 'edit' && (
                <button
                  type="button"
                  onClick={() => {
                    setPanelMode('onboard');
                    setEditingSchoolId('');
                  }}
                  className="px-gutter-sm py-1 rounded-full bg-light-surface-container text-light-on-surface font-body text-label-md cursor-pointer shrink-0"
                >
                  + New school
                </button>
              )}
            </div>

            {/* Live White-Label Preview Card */}
            <div
              className="rounded-lg border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm"
              style={{
                backgroundColor:
                  activePreview.branding?.surfaceTone === 'crisp'
                    ? '#F8FAFC'
                    : activePreview.branding?.surfaceTone === 'ivory'
                      ? '#FCFBF8'
                      : '#FAF8F5',
              }}
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <SchoolLogo
                  logoUrl={activePreview.branding?.logoUrl}
                  primaryColor={activePreview.branding?.primaryColor}
                  schoolName={activePreview.name || 'School Preview'}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="font-headline text-title-md text-[#1A1C1A] truncate">
                    {activePreview.name || 'New Customer School'}
                  </p>
                  <p className="font-body text-body-sm text-[#4B4E4A] truncate">
                    {activePreview.branding?.tagline || 'Custom School Tagline'}
                  </p>
                </div>
              </div>
              <span
                className="px-gutter-sm py-1 rounded-full text-white font-body text-label-md shrink-0"
                style={{ backgroundColor: activePreview.branding?.accentColor || '#B44318' }}
              >
                {activePreview.billing?.planType === 'one_time' ? 'One-Time' : 'Sub'}
              </span>
            </div>

            <form
              onSubmit={panelMode === 'edit' ? handleSaveEdit : handleOnboardSubmit}
              className="flex flex-col gap-gutter-md"
            >
              {/* Identity Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    Official school name
                  </span>
                  <input
                    type="text"
                    required
                    value={activePreview.name}
                    onChange={(e) =>
                      setPreviewTarget((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="e.g. Gulmarg Alpine Public School"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    Short name
                  </span>
                  <input
                    type="text"
                    value={activePreview.shortName}
                    onChange={(e) =>
                      setPreviewTarget((prev) => ({ ...prev, shortName: e.target.value }))
                    }
                    placeholder="e.g. Gulmarg Alpine"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    District / Town
                  </span>
                  <input
                    type="text"
                    required
                    value={activePreview.district}
                    onChange={(e) =>
                      setPreviewTarget((prev) => ({ ...prev, district: e.target.value }))
                    }
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    Board
                  </span>
                  <select
                    value={activePreview.board}
                    onChange={(e) =>
                      setPreviewTarget((prev) => ({ ...prev, board: e.target.value }))
                    }
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                  >
                    <option value="CBSE">CBSE</option>
                    <option value="JKBOSE">JKBOSE</option>
                    <option value="ICSE">ICSE</option>
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    Principal name
                  </span>
                  <input
                    type="text"
                    required
                    value={activePreview.principalName}
                    onChange={(e) =>
                      setPreviewTarget((prev) => ({ ...prev, principalName: e.target.value }))
                    }
                    placeholder="Dr. Irfan Ahmad"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    School Admin name
                  </span>
                  <input
                    type="text"
                    value={activePreview.schoolAdminName}
                    onChange={(e) =>
                      setPreviewTarget((prev) => ({ ...prev, schoolAdminName: e.target.value }))
                    }
                    placeholder="Mr. Bilal Sheikh"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    School Admin email
                  </span>
                  <input
                    type="email"
                    value={activePreview.schoolAdminEmail}
                    onChange={(e) =>
                      setPreviewTarget((prev) => ({ ...prev, schoolAdminEmail: e.target.value }))
                    }
                    placeholder="admin@school.edu.in"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                  />
                </label>
              </div>

              {/* White-Label Theme & Logo Customizer */}
              <div className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    School theme &amp; logo
                  </span>
                  <div className="flex items-center gap-gutter-xs">
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.name}
                        onClick={() => applyColorPreset(setPreviewTarget, preset)}
                        className="w-6 h-6 rounded-full border border-light-outline-variant cursor-pointer"
                        style={{ backgroundColor: preset.primaryColor }}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Primary
                    </span>
                    <div className="flex items-center gap-gutter-xs rounded-md border border-light-outline-variant px-2 py-1">
                      <input
                        type="color"
                        value={activePreview.branding?.primaryColor || '#143C33'}
                        onChange={(e) =>
                          setPreviewTarget((prev) => ({
                            ...prev,
                            branding: {
                              ...prev.branding,
                              primaryColor: e.target.value.toUpperCase(),
                            },
                          }))
                        }
                        className="w-6 h-6 border-0 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono text-mono-sm">
                        {activePreview.branding?.primaryColor}
                      </span>
                    </div>
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Accent
                    </span>
                    <div className="flex items-center gap-gutter-xs rounded-md border border-light-outline-variant px-2 py-1">
                      <input
                        type="color"
                        value={activePreview.branding?.accentColor || '#B44318'}
                        onChange={(e) =>
                          setPreviewTarget((prev) => ({
                            ...prev,
                            branding: {
                              ...prev.branding,
                              accentColor: e.target.value.toUpperCase(),
                            },
                          }))
                        }
                        className="w-6 h-6 border-0 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono text-mono-sm">
                        {activePreview.branding?.accentColor}
                      </span>
                    </div>
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Surface
                    </span>
                    <select
                      value={activePreview.branding?.surfaceTone || 'parchment'}
                      onChange={(e) =>
                        setPreviewTarget((prev) => ({
                          ...prev,
                          branding: { ...prev.branding, surfaceTone: e.target.value },
                        }))
                      }
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-2 py-1.5 font-body text-body-sm"
                    >
                      <option value="parchment">Parchment</option>
                      <option value="crisp">Crisp Cool</option>
                      <option value="ivory">Warm Ivory</option>
                    </select>
                  </label>
                </div>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    School header tagline
                  </span>
                  <input
                    type="text"
                    value={activePreview.branding?.tagline || ''}
                    onChange={(e) =>
                      setPreviewTarget((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, tagline: e.target.value },
                      }))
                    }
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-sm"
                  />
                </label>

                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    School emblem preset or custom PNG/JPEG upload
                  </span>
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    {LOGO_PRESETS.map((lp) => {
                      const active = activePreview.branding?.logoUrl === lp.id;
                      return (
                        <button
                          key={lp.id}
                          type="button"
                          onClick={() =>
                            setPreviewTarget((prev) => ({
                              ...prev,
                              branding: { ...prev.branding, logoUrl: lp.id },
                            }))
                          }
                          className={`px-gutter-sm py-1 rounded-full font-body text-label-md cursor-pointer ${
                            active
                              ? 'bg-[#143C33] text-white'
                              : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant'
                          }`}
                        >
                          {lp.label}
                        </button>
                      );
                    })}
                    <label className="px-gutter-sm py-1 rounded-full border border-light-outline-variant font-body text-label-md cursor-pointer hover:bg-light-surface-container-low">
                      Upload Logo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleLogoFileUpload(e, setPreviewTarget)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Subscription or One-Time Purchase Section */}
              <div className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-xs">
                  <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Plan &amp; licensing
                  </span>
                  <div className="flex items-center gap-gutter-xs flex-wrap">
                    {PLAN_CATALOG.map((plan) => (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => applyPlanPreset(activePreview, setPreviewTarget, plan.id)}
                        className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface font-body text-label-md cursor-pointer hover:opacity-90"
                      >
                        {plan.planTier}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Payment model
                    </span>
                    <select
                      value={activePreview.billing?.planType || 'subscription'}
                      onChange={(e) => {
                        const planType = e.target.value;
                        setPreviewTarget((prev) => ({
                          ...prev,
                          billing: {
                            ...prev.billing,
                            planType,
                            billingCycle: planType === 'one_time' ? 'one_time' : 'annual',
                            renewalDate:
                              planType === 'one_time' ? 'Perpetual License' : 'Oct 2027',
                          },
                        }));
                      }}
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                    >
                      <option value="subscription">Subscription (Recurring)</option>
                      <option value="one_time">One-Time Purchase</option>
                    </select>
                  </label>

                  {activePreview.billing?.planType !== 'one_time' && (
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        Billing cycle
                      </span>
                      <select
                        value={
                          activePreview.billing?.billingCycle === 'monthly'
                            ? 'monthly'
                            : 'annual'
                        }
                        onChange={(e) => {
                          const billingCycle = e.target.value;
                          setPreviewTarget((prev) => ({
                            ...prev,
                            billing: {
                              ...prev.billing,
                              billingCycle,
                              renewalDate:
                                billingCycle === 'monthly'
                                  ? 'Monthly Auto-Renew'
                                  : prev.billing?.renewalDate === 'Monthly Auto-Renew' ||
                                      prev.billing?.renewalDate === 'Perpetual License'
                                    ? 'Oct 2027'
                                    : prev.billing?.renewalDate || 'Oct 2027',
                            },
                          }));
                        }}
                        className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                      >
                        <option value="monthly">Monthly</option>
                        <option value="annual">Annual</option>
                      </select>
                    </label>
                  )}

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Amount (INR)
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={activePreview.billing?.amountINR || 0}
                      onChange={(e) =>
                        setPreviewTarget((prev) => ({
                          ...prev,
                          billing: { ...prev.billing, amountINR: Number(e.target.value) },
                        }))
                      }
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Seat limit
                    </span>
                    <input
                      type="number"
                      min="50"
                      value={activePreview.billing?.seatLimit || 500}
                      onChange={(e) =>
                        setPreviewTarget((prev) => ({
                          ...prev,
                          billing: { ...prev.billing, seatLimit: Number(e.target.value) },
                        }))
                      }
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Billing status
                    </span>
                    <select
                      value={activePreview.billing?.status || 'Active'}
                      onChange={(e) =>
                        setPreviewTarget((prev) => ({
                          ...prev,
                          billing: { ...prev.billing, status: e.target.value },
                        }))
                      }
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                    >
                      <option value="Active">Active</option>
                      <option value="Trial">Trial</option>
                      <option value="Suspended">Suspended</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Renewal / license note
                    </span>
                    <input
                      type="text"
                      value={activePreview.billing?.renewalDate || ''}
                      placeholder={
                        activePreview.billing?.planType === 'one_time'
                          ? 'Perpetual License'
                          : 'e.g. Oct 2027'
                      }
                      onChange={(e) =>
                        setPreviewTarget((prev) => ({
                          ...prev,
                          billing: { ...prev.billing, renewalDate: e.target.value },
                        }))
                      }
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                    />
                  </label>
                </div>
              </div>

              {/* Paid Add-On Modules Licensing & Extra Charges */}
              <div className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Paid Add-On Modules (Core App included in base plan)
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    Tenant Entitlements
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  {MODULE_CATALOG.map((meta) => {
                    const ent =
                      activePreview.moduleEntitlements?.[meta.id] || {
                        licensed: false,
                        priceINR: meta.defaultPriceINR,
                        billingCycle: meta.defaultCycle,
                      };
                    const comingSoon = meta.status === 'coming_soon';
                    const serverDisabled =
                      !comingSoon && platformOverview?.globalModules?.[meta.id] === false;
                    const toggleKey = `${meta.id}Enabled`;
                    const isRuntimeOn =
                      !comingSoon &&
                      Boolean(ent.licensed) &&
                      activePreview.modules?.[toggleKey] !== false;
                    return (
                      <div
                        key={meta.id}
                        className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-gutter-sm">
                          <label className="inline-flex items-center gap-gutter-xs cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={comingSoon}
                              checked={!comingSoon && Boolean(ent.licensed)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setPreviewTarget((prev) => ({
                                  ...prev,
                                  modules: {
                                    ...(prev.modules || {}),
                                    [toggleKey]: checked,
                                  },
                                  moduleEntitlements: {
                                    ...createDefaultEntitlements(),
                                    ...(prev.moduleEntitlements || {}),
                                    [meta.id]: {
                                      ...ent,
                                      licensed: checked,
                                    },
                                  },
                                }));
                              }}
                              className="accent-light-primary"
                            />
                            <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
                              {meta.name}
                            </span>
                          </label>
                          <div className="flex items-center gap-1.5">
                            {serverDisabled && (
                              <span className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-mono text-[10px]">
                                Server off
                              </span>
                            )}
                            {!comingSoon && ent.licensed && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewTarget((prev) => ({
                                    ...prev,
                                    modules: {
                                      ...(prev.modules || {}),
                                      [toggleKey]: !isRuntimeOn,
                                    },
                                  }))
                                }
                                className={`px-2 py-0.5 rounded-full font-mono text-[10px] cursor-pointer transition-colors ${
                                  isRuntimeOn && !serverDisabled
                                    ? 'bg-success-container text-on-success-container'
                                    : 'bg-light-surface-container-high text-light-on-surface-variant'
                                }`}
                              >
                                {isRuntimeOn ? 'ON' : 'OFF'}
                              </button>
                            )}
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              {comingSoon ? 'Roadmap' : ent.licensed ? 'Licensed' : 'Locked'}
                            </span>
                          </div>
                        </div>
                        {serverDisabled && (
                          <p className="font-mono text-[10px] text-light-error">
                            Disabled in backend environment ({meta.envFlag || meta.envKey?.replace(/^VITE_/, '')}=false).
                          </p>
                        )}
                        {!comingSoon && (
                          <div className="grid grid-cols-2 gap-gutter-xs">
                            <input
                              type="number"
                              min="0"
                              aria-label={`${meta.name} extra charge INR`}
                              value={ent.priceINR}
                              onChange={(e) =>
                                setPreviewTarget((prev) => ({
                                  ...prev,
                                  moduleEntitlements: {
                                    ...createDefaultEntitlements(),
                                    ...(prev.moduleEntitlements || {}),
                                    [meta.id]: {
                                      ...ent,
                                      priceINR: Math.max(0, Number(e.target.value) || 0),
                                    },
                                  },
                                }))
                              }
                              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2 py-1 font-mono text-[11px] tabular-nums"
                            />
                            <select
                              aria-label={`${meta.name} billing cycle`}
                              value={ent.billingCycle}
                              onChange={(e) =>
                                setPreviewTarget((prev) => ({
                                  ...prev,
                                  moduleEntitlements: {
                                    ...createDefaultEntitlements(),
                                    ...(prev.moduleEntitlements || {}),
                                    [meta.id]: {
                                      ...ent,
                                      billingCycle: e.target.value,
                                    },
                                  },
                                }))
                              }
                              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2 py-1 font-body text-[11px]"
                            >
                              <option value="monthly">₹/mo</option>
                              <option value="annual">₹/yr</option>
                              <option value="one_time">One-time</option>
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {panelMode === 'onboard' && (
                <div className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Initial School Admin passcode (optional)
                    </span>
                    <input
                      type="password"
                      value={onboardForm.schoolAdminPasscode}
                      onChange={(e) =>
                        setOnboardForm((prev) => ({ ...prev, schoolAdminPasscode: e.target.value }))
                      }
                      placeholder="Min 6 chars"
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                    />
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Initial Principal passcode (optional)
                    </span>
                    <input
                      type="password"
                      value={onboardForm.principalPasscode}
                      onChange={(e) =>
                        setOnboardForm((prev) => ({ ...prev, principalPasscode: e.target.value }))
                      }
                      placeholder="Min 6 chars"
                      className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-sm py-gutter-xs font-body text-body-sm"
                    />
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={isMutating}
                className="w-full py-gutter-sm rounded-full bg-[#143C33] text-white font-body text-label-lg cursor-pointer hover:opacity-95 disabled:opacity-50"
              >
                {panelMode === 'edit'
                  ? 'Save theme, plan & school settings'
                  : 'Onboard school & provision workspace'}
              </button>
            </form>
          </aside>
        </div>
      </main>
    </div>
  );
}
