import React, { useEffect, useState } from 'react';
import { useCampus } from '../context/CampusContext';
import { getContrastTextColor } from '../data/campusData';
import { SchoolLogo } from './SchoolLogo';
import {
  PROVIDER_EMAIL,
  PROVIDER_FRONTEND_HOST,
  PROVIDER_LOGO_URL,
  PROVIDER_NAME,
  PROVIDER_PLATFORM_NAME,
} from '../data/providerConfig';

const SAMPLE_EMAILS_BY_SCHOOL = {
  'chinar-valley-rajbagh': [
    { role: 'School Admin', email: 'admin@chinarvalley.edu.in' },
    { role: 'Principal', email: 'principal@chinarvalley.edu.in' },
    { role: 'Teacher (X-B)', email: 'm.jan@chinarvalley.edu.in' },
    { role: 'Teacher (XI-A)', email: 's.wani@chinarvalley.edu.in' },
    { role: 'Accountant', email: 'accounts@chinarvalley.edu.in' },
    { role: 'Student (Ayaan Mir)', email: 'ayaan.mir@chinarvalley.edu.in' },
    { role: 'Student (Zoya Dar)', email: 'zoya.dar@chinarvalley.edu.in' },
    { role: 'Student (Rehan Rather)', email: 'rehan.rather@chinarvalley.edu.in' },
    { role: 'Parent (Mrs. Nusrat Mir)', email: 'nusrat.mir@kashmirmail.in' },
    { role: 'Parent (Dr. Altaf Dar)', email: 'altaf.dar@kashmirmail.in' },
  ],
  'dal-view-nishat': [
    { role: 'School Admin', email: 'admin@dalviewpublic.edu.in' },
    { role: 'Principal', email: 'principal@dalviewpublic.edu.in' },
    { role: 'Teacher', email: 'r.akhter@dalviewpublic.edu.in' },
    { role: 'Accountant', email: 'accounts@dalviewpublic.edu.in' },
    { role: 'Student (Hadiya Lone)', email: 'hadiya.lone@dalviewpublic.edu.in' },
    { role: 'Student (Insha Peerzada)', email: 'insha.peerzada@dalviewpublic.edu.in' },
    { role: 'Parent (Mr. Irshad Lone)', email: 'irshad.lone@kashmirmail.in' },
  ],
  'jhelum-prep-baramulla': [
    { role: 'School Admin', email: 'admin@jhelumprep.edu.in' },
    { role: 'Principal', email: 'principal@jhelumprep.edu.in' },
    { role: 'Teacher', email: 's.pandita@jhelumprep.edu.in' },
    { role: 'Accountant', email: 'accounts@jhelumprep.edu.in' },
    { role: 'Student (Kabir Raina)', email: 'kabir.raina@jhelumprep.edu.in' },
    { role: 'Student (Aariz Zargar)', email: 'aariz.zargar@jhelumprep.edu.in' },
    { role: 'Parent (Mrs. Meenakshi Raina)', email: 'meenakshi.raina@kashmirmail.in' },
  ],
};

export function SignInView() {
  const {
    schoolId,
    storedSchoolSlug,
    activeSchool,
    schools,
    realm,
    showToast,
    authStatus,
    enterProviderConsole,
    lookupAccountEmail,
    loginWithCredentials,
    activateAccount,
    exitToPlatformRoot,
    isOnline,
    devicePendingCount,
  } = useCampus();

  const lockedSchoolSlug =
    storedSchoolSlug || (schoolId && schoolId !== 'platform' ? schoolId : '');
  const isSchoolMode = realm === 'school' && Boolean(lockedSchoolSlug);

  const selectedSchoolSummary =
    schools.find((s) => s.id === lockedSchoolSlug) || activeSchool;
  const schoolBrand = selectedSchoolSummary?.branding || {};
  const platformProtected = Boolean(authStatus?.platformProtected);

  const [step, setStep] = useState('email'); // 'email' | 'password' | 'activate'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [providerPasscode, setProviderPasscode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showEmailGuide, setShowEmailGuide] = useState(false);

  useEffect(() => {
    setStep('email');
    setPassword('');
    setConfirmPassword('');
    setErrorMsg('');
  }, [lockedSchoolSlug, realm]);

  const handleProviderSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      await enterProviderConsole(providerPasscode);
      showToast(`Signed in to ${PROVIDER_NAME}.`);
    } catch (err) {
      setErrorMsg(err.message || 'Invalid passcode.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailContinue = async (e) => {
    e.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setErrorMsg('Enter your registered school email address.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);
    try {
      const result = await lookupAccountEmail(lockedSchoolSlug, cleanedEmail);
      if (result?.needsActivation) {
        setStep('activate');
      } else {
        setStep('password');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Unable to verify email. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSchoolSignIn = async (e) => {
    e.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (step === 'activate') {
        if (password.trim().length < 6) {
          setErrorMsg('Create a password of at least 6 characters.');
          setSubmitting(false);
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('Passwords do not match.');
          setSubmitting(false);
          return;
        }
        const res = await activateAccount({
          schoolId: lockedSchoolSlug,
          email: cleanedEmail,
          password: password.trim(),
        });
        showToast(`Welcome, ${res.user?.name}. Account activated.`);
        return;
      }

      const res = await loginWithCredentials({
        schoolId: lockedSchoolSlug,
        email: cleanedEmail,
        password,
      });
      showToast(`Signed in as ${res.user?.name}.`);
    } catch (err) {
      if (err.status === 409 && err.data?.needsActivation) {
        setStep('activate');
        setErrorMsg('First-time login detected. Create a password to activate your account.');
      } else {
        setErrorMsg(err.message || 'Invalid email or password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const sampleEmails = SAMPLE_EMAILS_BY_SCHOOL[lockedSchoolSlug] || [
    { role: 'School Admin', email: `admin@${lockedSchoolSlug.replace(/[^a-z0-9]/g, '').slice(0, 18)}.edu.in` },
    { role: 'Principal', email: `principal@${lockedSchoolSlug.replace(/[^a-z0-9]/g, '').slice(0, 18)}.edu.in` },
  ];

  return (
    <div className="min-h-screen flex items-center justify-center bg-light-surface dark:bg-dark-surface px-gutter-md py-gutter-xl md:p-gutter-xl">
      <main className="w-full max-w-[960px] flex flex-col md:grid md:grid-cols-12 md:bg-light-surface-container-lowest md:dark:bg-dark-surface-container md:border md:border-light-outline-variant md:dark:border-dark-outline-variant md:rounded-xl md:overflow-hidden gap-gutter-lg md:gap-0">
        {/* Left Branded Editorial Panel */}
        <section
          aria-label="CampusCare portal context"
          style={
            isSchoolMode && schoolBrand.primaryColor
              ? {
                  backgroundColor: schoolBrand.primaryColor,
                  color: getContrastTextColor(schoolBrand.primaryColor),
                }
              : undefined
          }
          className="hidden md:flex md:col-span-5 bg-light-primary text-light-on-primary p-gutter-xl flex-col justify-between gap-gutter-xl transition-colors"
        >
          <div className="flex items-center gap-gutter-sm">
            {!isSchoolMode ? (
              <>
                <img
                  src={PROVIDER_LOGO_URL}
                  alt={`${PROVIDER_NAME} logo`}
                  className="w-11 h-11 rounded-full object-cover bg-white border border-white/30 shrink-0"
                />
                <div className="min-w-0">
                  <span className="block font-headline text-headline-md text-white leading-tight">
                    {PROVIDER_NAME}
                  </span>
                  <span className="block font-body text-body-sm text-white/80 truncate">
                    {PROVIDER_PLATFORM_NAME}
                  </span>
                </div>
              </>
            ) : (
              <>
                <SchoolLogo
                  logoUrl={schoolBrand.logoUrl}
                  primaryColor={schoolBrand.accentColor || '#B44318'}
                  logoShape={schoolBrand.logoShape}
                  logoFit={schoolBrand.logoFit}
                  schoolName={selectedSchoolSummary?.name}
                  size="lg"
                />
                <span className="font-headline text-headline-md text-current truncate">
                  {selectedSchoolSummary?.shortName || 'School Portal'}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-col gap-gutter-md">
            <span className="font-mono text-mono-sm text-white/80">
              {!isSchoolMode
                ? PROVIDER_FRONTEND_HOST
                : `${selectedSchoolSummary?.board || 'CBSE'} · ${selectedSchoolSummary?.district || 'Kashmir Valley'}`}
            </span>
            <h1 className="font-display text-display-lg text-white text-balance">
              {!isSchoolMode
                ? 'School portals managed in one place.'
                : selectedSchoolSummary?.name || 'Welcome to your school portal.'}
            </h1>
            {isSchoolMode && (
              <p className="font-body text-body-md text-white/85 text-pretty">
                {schoolBrand.tagline || 'Portal for students, parents, teachers, and staff.'}
              </p>
            )}
          </div>

          <div className="bg-black/20 rounded-lg p-gutter-md flex items-center justify-between gap-gutter-sm">
            <div>
              <p className="font-body text-label-md text-white">
                {!isSchoolMode ? 'Active schools' : `/${selectedSchoolSummary?.id || ''}`}
              </p>
              <p className="font-mono text-mono-sm text-white/80 tabular-nums">
                {!isSchoolMode
                  ? `${schools.length} ${schools.length === 1 ? 'school' : 'schools'}`
                  : `${selectedSchoolSummary?.grades || 'Classes'} · School portal`}
              </p>
            </div>
            <span className="material-symbols-outlined text-[22px] text-white/85" aria-hidden="true">
              {!isSchoolMode ? 'domain_verification' : 'verified_user'}
            </span>
          </div>
        </section>

        {/* Right Sign-In Form */}
        <section
          aria-label="Sign in form"
          className="md:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant md:border-0 rounded-xl md:rounded-none p-gutter-lg md:p-gutter-xl flex flex-col justify-center gap-gutter-lg"
        >
          {!isOnline && (
            <div
              role="status"
              className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800/70 dark:bg-amber-950/40 px-gutter-md py-gutter-sm text-amber-950 dark:text-amber-100 flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
                cloud_off
              </span>
              <p className="font-body text-body-sm leading-snug">
                You are currently offline. Cached school branding is loaded, and signing in requires
                an internet connection.
                {devicePendingCount > 0
                  ? ` ${devicePendingCount} offline change${devicePendingCount === 1 ? ' is' : 's are'} safely saved on this device for when you reconnect.`
                  : ''}
              </p>
            </div>
          )}
          {!isSchoolMode ? (
            <form onSubmit={handleProviderSubmit} className="flex flex-col gap-gutter-md">
              {/* Mobile SaaS Provider Identity */}
              <div className="flex items-center gap-gutter-sm md:hidden">
                <img
                  src={PROVIDER_LOGO_URL}
                  alt={`${PROVIDER_NAME} logo`}
                  className="w-10 h-10 rounded-full object-cover bg-white border border-light-outline-variant shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                    {PROVIDER_NAME}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                    {PROVIDER_PLATFORM_NAME}
                  </p>
                </div>
              </div>

              <div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  {PROVIDER_FRONTEND_HOST}
                </span>
                <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface mt-1">
                  Administrator Sign-In
                </h2>
              </div>

              <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {PROVIDER_NAME}
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant">
                    {PROVIDER_EMAIL}
                  </p>
                </div>
                <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-md">
                  {platformProtected ? 'Passcode Required' : 'Authorized'}
                </span>
              </div>

              {platformProtected && (
                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="provider-passcode"
                    className="font-body text-label-md text-light-on-surface-variant"
                  >
                    Admin passcode
                  </label>
                  <div className="relative">
                    <input
                      id="provider-passcode"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={providerPasscode}
                      onChange={(e) => setProviderPasscode(e.target.value)}
                      placeholder="Enter passcode"
                      className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant pl-gutter-md pr-10 py-gutter-sm font-body text-body-md"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label="Toggle passcode visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <p role="alert" className="text-body-sm text-light-error dark:text-dark-error">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-gutter-sm rounded-full bg-[#143C33] text-white font-body text-label-lg cursor-pointer hover:opacity-95"
              >
                {submitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              {/* Mobile Brand Identity */}
              <div className="flex items-center gap-gutter-sm md:hidden">
                <SchoolLogo
                  logoUrl={schoolBrand.logoUrl}
                  primaryColor={schoolBrand.primaryColor}
                  logoShape={schoolBrand.logoShape}
                  logoFit={schoolBrand.logoFit}
                  schoolName={selectedSchoolSummary?.name}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                    {selectedSchoolSummary?.name}
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                    {selectedSchoolSummary?.district} · {selectedSchoolSummary?.board}
                  </p>
                </div>
              </div>

              <div>
                <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                  Sign in to {selectedSchoolSummary?.shortName}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {step === 'email'
                    ? 'Enter your school email to open your private account.'
                    : step === 'activate'
                      ? 'First-time sign-in: create your personal password to activate this account.'
                      : 'Enter your password to continue.'}
                </p>
              </div>

              <form
                onSubmit={step === 'email' ? handleEmailContinue : handleSchoolSignIn}
                className="flex flex-col gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="sd-email"
                      className="font-body text-label-md text-light-on-surface-variant"
                    >
                      School email
                    </label>
                    {step !== 'email' && (
                      <button
                        type="button"
                        onClick={() => {
                          setStep('email');
                          setPassword('');
                          setConfirmPassword('');
                          setErrorMsg('');
                        }}
                        className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                      >
                        Change email
                      </button>
                    )}
                  </div>
                  <input
                    id="sd-email"
                    type="email"
                    required
                    autoComplete="email"
                    readOnly={step !== 'email'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={`name@${lockedSchoolSlug.replace(/[^a-z0-9]/g, '').slice(0, 14)}.edu.in`}
                    className={`rounded-md border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md ${
                      step !== 'email'
                        ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low'
                    }`}
                  />
                </div>

                {step !== 'email' && (
                  <div className="flex flex-col gap-gutter-xs">
                    <label
                      htmlFor="sd-password"
                      className="font-body text-label-md text-light-on-surface-variant"
                    >
                      {step === 'activate' ? 'Create password (min 6 characters)' : 'Password'}
                    </label>
                    <div className="relative">
                      <input
                        id="sd-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoFocus
                        autoComplete={step === 'activate' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          step === 'activate'
                            ? 'Choose your private password'
                            : 'Enter your account password'
                        }
                        className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant pl-gutter-md pr-10 py-gutter-sm font-body text-body-md"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label="Toggle password visibility"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {showPassword ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {step === 'activate' && (
                  <div className="flex flex-col gap-gutter-xs">
                    <label
                      htmlFor="sd-password-confirm"
                      className="font-body text-label-md text-light-on-surface-variant"
                    >
                      Confirm password
                    </label>
                    <input
                      id="sd-password-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                    />
                  </div>
                )}

                {errorMsg && (
                  <p role="alert" className="font-body text-body-sm text-light-error dark:text-dark-error">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  style={
                    schoolBrand.primaryColor
                      ? {
                          backgroundColor: schoolBrand.primaryColor,
                          color: getContrastTextColor(schoolBrand.primaryColor),
                        }
                      : undefined
                  }
                  className="w-full py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-body text-label-lg cursor-pointer hover:opacity-95 disabled:opacity-70"
                >
                  {submitting
                    ? 'Verifying...'
                    : step === 'email'
                      ? 'Continue'
                      : step === 'activate'
                        ? 'Activate account & enter portal'
                        : 'Sign in'}
                </button>
              </form>

              {/* Subtle unauthenticated account-format reference (emails only, zero passwords) */}
              <div className="pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setShowEmailGuide((g) => !g)}
                  className="flex items-center justify-between text-left font-body text-label-md text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                >
                  <span>Sample account email directory ({selectedSchoolSummary?.shortName})</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {showEmailGuide ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                {showEmailGuide && (
                  <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant p-gutter-sm flex flex-col gap-1 max-h-48 overflow-y-auto">
                    <p className="font-body text-body-sm text-light-on-surface-variant mb-1">
                      Select an email below to sign in (first-time logins set a personal password).
                    </p>
                    {sampleEmails.map((entry) => (
                      <button
                        key={entry.email}
                        type="button"
                        onClick={() => {
                          setEmail(entry.email);
                          setStep('email');
                          setPassword('');
                          setConfirmPassword('');
                          setErrorMsg('');
                        }}
                        className="flex items-center justify-between gap-gutter-sm px-gutter-sm py-1 rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-left cursor-pointer"
                      >
                        <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface shrink-0">
                          {entry.role}
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                          {entry.email}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="pt-gutter-xs flex items-center justify-between gap-gutter-sm text-body-sm">
                  <span className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                    School route: /{selectedSchoolSummary?.id}
                  </span>
                  <button
                    type="button"
                    onClick={exitToPlatformRoot}
                    className="font-body text-label-md text-light-on-surface-variant hover:text-light-on-surface underline cursor-pointer shrink-0"
                  >
                    Back to {PROVIDER_NAME}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
