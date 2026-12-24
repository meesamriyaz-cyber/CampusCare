import React, { useEffect, useState } from 'react';
import {
  computeBillingBreakdown,
  formatINR,
  getBillingCycleLabel,
  getPlanDisplayName,
  ROLE_META,
} from '../data/campusData';
import {
  formatAddonCycleSuffix,
  getLicensedAddonDetails,
  isSchoolModuleLicensed,
  MODULE_CATALOG,
} from '../data/moduleCatalog';
import { useCampus } from '../context/CampusContext';
import { SchoolLogo } from './SchoolLogo';

export function CampusSettingsView() {
  const {
    activeSchool,
    role,
    schoolUsers,
    settings,
    updateSettings,
    darkMode,
    toggleDarkMode,
    setView,
  } = useCampus();

  const buildDraft = (s, school) => ({
    ...s,
    schoolName: school?.name || '',
    district: school?.district || '',
    board: school?.board || 'CBSE',
    grades: school?.grades || 'Nursery–Class XII',
    modules: {
      paymentsEnabled: school?.modules?.paymentsEnabled !== false,
      accountingEnabled: school?.modules?.accountingEnabled !== false,
      aiChatEnabled: school?.modules?.aiChatEnabled !== false,
      transportEnabled: Boolean(school?.modules?.transportEnabled),
    },
    gstProfile: {
      gstin: school?.gstProfile?.gstin || '',
      stateCode: school?.gstProfile?.stateCode || '01',
      registrationType: school?.gstProfile?.registrationType || 'exempt_plus_taxable',
      defaultEduSac: school?.gstProfile?.defaultEduSac || '9992',
      tuitionExempt: school?.gstProfile?.tuitionExempt !== false,
    },
  });

  const [draft, setDraft] = useState(() => buildDraft(settings, activeSchool));
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setDraft(buildDraft(settings, activeSchool));
  }, [settings, activeSchool]);

  const handleSave = () => {
    updateSettings(draft);
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 3000);
  };

  const togglePolicy = (key) => {
    setDraft((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const branding = activeSchool?.branding || {};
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
  const isSchoolAdmin = role === 'school_admin';
  const configuredUsers = schoolUsers.filter((u) => u.hasPassword).length;

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-md md:gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="hidden md:block font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            ISOLATED SCHOOL CONFIGURATION · {activeSchool?.code} · {activeSchool?.board}
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            School &amp; term setup
          </h1>
        </div>
        <div className="flex items-center gap-gutter-sm">
          {savedBanner && (
            <span className="px-gutter-md py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md">
              Changes saved
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors duration-state-change cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              check
            </span>
            <span className="font-body text-label-lg">
              {savedBanner ? 'Saved' : 'Save settings'}
            </span>
          </button>
        </div>
      </div>

      {/* 12-Col Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
        <div className="md:col-span-7 flex flex-col gap-gutter-lg">
          <section
            aria-label="School profile and academic term configuration"
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                School profile &amp; academic term
              </h2>
              <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-body text-label-md">
                {activeSchool?.board} · {billing.status}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  School name
                </span>
                <input
                  type="text"
                  value={draft.schoolName}
                  onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  City / District
                </span>
                <input
                  type="text"
                  value={draft.district}
                  onChange={(e) => setDraft({ ...draft, district: e.target.value })}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Term name
                </span>
                <input
                  type="text"
                  value={draft.termName}
                  onChange={(e) => setDraft({ ...draft, termName: e.target.value })}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Morning roll cutoff
                </span>
                <select
                  value={draft.rollCutoff}
                  onChange={(e) => setDraft({ ...draft, rollCutoff: e.target.value })}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
                >
                  <option value="830">8:30 AM (Default)</option>
                  <option value="845">8:45 AM</option>
                  <option value="900">9:00 AM</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Term dates
                </span>
                <input
                  type="text"
                  value={draft.termDates}
                  onChange={(e) => setDraft({ ...draft, termDates: e.target.value })}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Grading scale
                </span>
                <select
                  value={draft.gradingScale}
                  onChange={(e) => setDraft({ ...draft, gradingScale: e.target.value })}
                  className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
                >
                  <option value="cbse10">CBSE 10-Point CGPA</option>
                  <option value="jkbose100">JKBOSE 100-Point Percentage</option>
                </select>
              </label>
            </div>
          </section>

          <section
            aria-label="Care and notification rules"
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
          >
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Care &amp; attendance policies
            </h2>

            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Auto-nudge open homerooms
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Send WhatsApp &amp; app reminder 15 min past cutoff
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.autoNudgeRolls}
                  onClick={() => togglePolicy('autoNudgeRolls')}
                  className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors duration-state-change cursor-pointer ${
                    draft.autoNudgeRolls
                      ? 'bg-light-primary dark:bg-dark-primary justify-end'
                      : 'bg-light-outline-variant dark:bg-dark-outline-variant justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest" />
                </button>
              </div>

              <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Winter fog &amp; bus delay alerts
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Notify guardians via SMS when route is &gt; 10 min behind
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.busDelayAlerts}
                  onClick={() => togglePolicy('busDelayAlerts')}
                  className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors duration-state-change cursor-pointer ${
                    draft.busDelayAlerts
                      ? 'bg-light-primary dark:bg-dark-primary justify-end'
                      : 'bg-light-outline-variant dark:bg-dark-outline-variant justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest" />
                </button>
              </div>

              <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Digital gate release pass
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Require QR or 6-digit code for early winter dismissal
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.digitalGatePass}
                  onClick={() => togglePolicy('digitalGatePass')}
                  className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors duration-state-change cursor-pointer ${
                    draft.digitalGatePass
                      ? 'bg-light-primary dark:bg-dark-primary justify-end'
                      : 'bg-light-outline-variant dark:bg-dark-outline-variant justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest" />
                </button>
              </div>

              <div className="pt-gutter-sm flex items-center justify-between gap-gutter-md">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Dark appearance
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Switch workspace surface between light and dark theme
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={darkMode}
                  onClick={toggleDarkMode}
                  className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors duration-state-change cursor-pointer ${
                    darkMode
                      ? 'bg-light-primary dark:bg-dark-primary justify-end'
                      : 'bg-light-outline-variant dark:bg-dark-outline-variant justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest" />
                </button>
              </div>
            </div>
          </section>

          {/* [PAYMENTS_MODULE] [ACCOUNTING_MODULE] Plug-and-Play Modules & GST Profile */}
          <section
            aria-label="Modules and GST configuration"
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Modules &amp; GST profile
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Enable or unplug Online Payments and Enterprise Accounting per school
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                SAC {draft.gstProfile?.defaultEduSac || '9992'}
              </span>
            </div>

            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {MODULE_CATALOG.map((meta, idx) => {
                const toggleKey = `${meta.id}Enabled`;
                const licensed = isSchoolModuleLicensed(activeSchool, meta.id);
                const comingSoon = meta.status === 'coming_soon';
                const ent = activeSchool?.moduleEntitlements?.[meta.id];
                const priceINR = Math.max(0, Math.round(Number(ent?.priceINR ?? meta.defaultPriceINR) || 0));
                const cycleSuffix = formatAddonCycleSuffix(ent?.billingCycle || meta.defaultCycle);
                const checked = licensed && draft.modules?.[toggleKey] !== false;
                return (
                  <div
                    key={meta.id}
                    className={`${idx === 0 ? 'pb-gutter-sm' : 'py-gutter-sm'} flex items-center justify-between gap-gutter-md`}
                  >
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface flex flex-wrap items-center gap-gutter-xs">
                        <span>{meta.name}</span>
                        <span
                          className={`px-gutter-xs py-0.5 rounded-full font-mono text-[10px] ${
                            comingSoon
                              ? 'bg-light-surface-container text-light-on-surface-variant'
                              : licensed
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {comingSoon
                            ? 'Coming Soon'
                            : licensed
                              ? priceINR > 0
                                ? `Licensed · ${formatINR(priceINR)}${cycleSuffix}`
                                : 'Licensed · Included'
                              : `Add-On · ${formatINR(priceINR)}${cycleSuffix}`}
                        </span>
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {comingSoon || !licensed
                          ? `${meta.description} Contact CampusCare SaaS Admin to activate.`
                          : meta.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      disabled={!licensed || comingSoon}
                      aria-checked={checked}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          modules: {
                            ...prev.modules,
                            [toggleKey]: prev.modules?.[toggleKey] === false,
                          },
                        }))
                      }
                      className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                        !licensed || comingSoon ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                      } ${
                        checked
                          ? 'bg-light-primary dark:bg-dark-primary justify-end'
                          : 'bg-light-outline-variant dark:bg-dark-outline-variant justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest" />
                    </button>
                  </div>
                );
              })}

              <div className="pt-gutter-sm grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    School GSTIN (optional)
                  </span>
                  <input
                    type="text"
                    maxLength={15}
                    value={draft.gstProfile?.gstin || ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        gstProfile: { ...prev.gstProfile, gstin: e.target.value.toUpperCase() },
                      }))
                    }
                    placeholder="01AABCS1234D1Z5"
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-sm uppercase"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    Home State Code
                  </span>
                  <select
                    value={draft.gstProfile?.stateCode || '01'}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        gstProfile: { ...prev.gstProfile, stateCode: e.target.value },
                      }))
                    }
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
                  >
                    <option value="01">01 · Jammu &amp; Kashmir</option>
                    <option value="02">02 · Himachal Pradesh</option>
                    <option value="03">03 · Punjab</option>
                    <option value="04">04 · Chandigarh</option>
                    <option value="06">06 · Haryana</option>
                    <option value="07">07 · Delhi</option>
                    <option value="09">09 · Uttar Pradesh</option>
                    <option value="27">27 · Maharashtra</option>
                    <option value="29">29 · Karnataka</option>
                    <option value="38">38 · Ladakh</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    GST Registration Type
                  </span>
                  <select
                    value={draft.gstProfile?.registrationType || 'exempt_plus_taxable'}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        gstProfile: { ...prev.gstProfile, registrationType: e.target.value },
                      }))
                    }
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-body text-body-md"
                  >
                    <option value="exempt_only">Exempt Education Only (Notif 12/2017)</option>
                    <option value="exempt_plus_taxable">Exempt Tuition + Taxable Ancillary</option>
                    <option value="regular">Regular GST Taxpayer</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface-variant">
                    Default Education SAC
                  </span>
                  <input
                    type="text"
                    maxLength={10}
                    value={draft.gstProfile?.defaultEduSac || '9992'}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        gstProfile: { ...prev.gstProfile, defaultEduSac: e.target.value },
                      }))
                    }
                    className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-sm"
                  />
                </label>
              </div>

              <div className="pt-gutter-sm flex items-center justify-between gap-gutter-md">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Exempt tuition fees by default (0% GST)
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Applies SAC 9992 exemption; override per challan for uniforms or rentals
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.gstProfile?.tuitionExempt !== false}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      gstProfile: {
                        ...prev.gstProfile,
                        tuitionExempt: prev.gstProfile?.tuitionExempt === false,
                      },
                    }))
                  }
                  className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 cursor-pointer ${
                    draft.gstProfile?.tuitionExempt !== false
                      ? 'bg-light-primary dark:bg-dark-primary justify-end'
                      : 'bg-light-outline-variant dark:bg-dark-outline-variant justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest" />
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Isolated Customer School Plan, Branding & Role Security Aside */}
        <aside aria-label="School branding and SaaS license" className="md:col-span-5 flex flex-col gap-gutter-lg">
          <section className="bg-light-primary text-light-on-primary rounded-xl p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <SchoolLogo
                logoUrl={branding.logoUrl}
                primaryColor={branding.primaryColor}
                logoShape={branding.logoShape}
                logoFit={branding.logoFit}
                schoolName={activeSchool?.name}
                size="md"
              />
              <div>
                <span className="font-mono text-mono-sm text-light-on-primary-container">
                  WHITE-LABEL BRAND &amp; PLAN
                </span>
                <p className="font-headline text-headline-md text-light-on-primary">
                  {activeSchool?.name}
                </p>
              </div>
            </div>
            <p className="font-body text-body-sm text-light-on-primary-container">
              {branding.tagline}
            </p>
            <div className="pt-gutter-xs border-t border-white/15 flex flex-col gap-gutter-xs font-mono text-mono-sm">
              <span>
                Plan: {planTitle} ({cycleLabel}) · {billing.status || 'Active'}
              </span>
              <span className="font-semibold">
                Total:{' '}
                {billingBreakdown.planType === 'one_time'
                  ? `${formatINR(billingBreakdown.oneTimeIncGstINR)} upfront${
                      billingBreakdown.recurringMonthlyExGstINR > 0
                        ? ` + ${formatINR(billingBreakdown.recurringMonthlyIncGstINR)}/mo`
                        : ''
                    }`
                  : `${formatINR(billingBreakdown.recurringMonthlyIncGstINR)}/mo${
                      billingBreakdown.cycleMonths === 12
                        ? ` (${formatINR(billingBreakdown.recurringAnnualIncGstINR)}/yr)`
                        : billingBreakdown.cycleMonths > 1
                          ? ` (${formatINR(
                              billingBreakdown.recurringMonthlyIncGstINR *
                                billingBreakdown.cycleMonths
                            )}/${billingBreakdown.cycleMonths === 3 ? 'qtr' : '6mo'})`
                          : ''
                    }${
                      billingBreakdown.oneTimeExGstINR > 0
                        ? ` + ${formatINR(billingBreakdown.oneTimeIncGstINR)} upfront`
                        : ''
                    }`}
                {billingBreakdown.gstRate > 0 ? ` (incl. ${billingBreakdown.gstRate}% GST)` : ''}
              </span>
              <span>
                Base: {formatINR(billingBreakdown.baseNetINR)}
                {billingBreakdown.licensedAddonCount > 0
                  ? ` + ${billingBreakdown.licensedAddonCount} add-on${
                      billingBreakdown.licensedAddonCount > 1 ? 's' : ''
                    } (${
                      billingBreakdown.addonMonthlyINR > 0
                        ? `${formatINR(billingBreakdown.addonMonthlyINR)}/mo`
                        : ''
                    }${
                      billingBreakdown.addonMonthlyINR > 0 && billingBreakdown.addonOneTimeINR > 0
                        ? ' + '
                        : ''
                    }${
                      billingBreakdown.addonOneTimeINR > 0
                        ? `${formatINR(billingBreakdown.addonOneTimeINR)} one-time`
                        : ''
                    }${
                      billingBreakdown.addonMonthlyINR === 0 &&
                      billingBreakdown.addonOneTimeINR === 0
                        ? 'Included'
                        : ''
                    })`
                  : ''}{' '}
                · Seats: {Number(billing.seatLimit || 1500).toLocaleString('en-IN')}
                {billing.staffSeatLimit > 0 ? ` (${billing.staffSeatLimit} staff)` : ''}
              </span>
              {licensedAddons.length > 0 && (
                <span className="font-body text-[12px] text-light-on-primary-container">
                  Add-ons:{' '}
                  {licensedAddons
                    .map((item) =>
                      item.priceINR > 0
                        ? `${item.shortLabel} ${formatINR(item.priceINR)}${item.cycleSuffix}`
                        : `${item.shortLabel} (Included)`
                    )
                    .join(' · ')}
                </span>
              )}
              <span>
                {billing.status === 'Trial' && billing.trialEndsAt
                  ? `Trial ends: ${billing.trialEndsAt}`
                  : `Term: ${billing.renewalIsoDate || billing.renewalDate}`}{' '}
                · Support: {billing.supportTier || 'Standard'}
              </span>
              {billing.includedFeatures && (
                <span className="font-body text-[12px] text-light-on-primary-container">
                  Includes: {billing.includedFeatures}
                </span>
              )}
              <div className="flex items-center gap-gutter-xs pt-1">
                <span>Theme swatches:</span>
                <span
                  className="w-4 h-4 rounded-full border border-white/40"
                  style={{ backgroundColor: branding.primaryColor || '#143C33' }}
                />
                <span
                  className="w-4 h-4 rounded-full border border-white/40"
                  style={{ backgroundColor: branding.accentColor || '#B44318' }}
                />
                <span>{branding.primaryColor}</span>
              </div>
            </div>
          </section>

          {isSchoolAdmin && (
            <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  User accounts status
                </h2>
                <button
                  type="button"
                  onClick={() => setView('overview')}
                  className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  Manage accounts
                </button>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {configuredUsers} of {schoolUsers.length} school accounts have passwords set.
              </p>

              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {schoolUsers.slice(0, 6).map((u, idx, arr) => (
                  <div
                    key={u.id}
                    className={`${idx === arr.length - 1 ? 'pt-gutter-sm' : 'py-gutter-sm'} flex items-center justify-between gap-gutter-sm`}
                  >
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                        {u.name} · {ROLE_META[u.role]?.label || u.role}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                        {u.email}
                      </p>
                    </div>
                    <span
                      className={`px-gutter-sm py-0.5 rounded-full font-body text-label-md shrink-0 ${
                        u.hasPassword
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      {u.hasPassword ? 'Password Set' : 'Pending Setup'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
