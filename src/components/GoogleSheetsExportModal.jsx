import React, { useEffect, useState } from 'react';
import {
  clearGoogleSheetsToken,
  getGoogleSheetsAccessToken,
  getGoogleSheetsUser,
  initGoogleSheetsAuth,
  signInForGoogleSheets,
  signOutGoogleSheets,
} from '../utils/googleSheetsAuth';
import { createAttendanceGoogleSheet } from '../utils/attendanceExport';

export function GoogleSheetsExportModal({ open, onClose, payload, onExported }) {
  const [token, setToken] = useState(() => getGoogleSheetsAccessToken());
  const [googleUser, setGoogleUser] = useState(() => getGoogleSheetsUser());
  const [isConnecting, setIsConnecting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdSheet, setCreatedSheet] = useState(null);

  useEffect(() => {
    const unsubscribe = initGoogleSheetsAuth(
      (user, accessToken) => {
        setGoogleUser(user);
        setToken(accessToken);
      },
      () => {
        setGoogleUser(null);
        setToken(null);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (open) {
      setErrorMsg('');
      setCreatedSheet(null);
      setToken(getGoogleSheetsAccessToken());
      setGoogleUser(getGoogleSheetsUser());
    }
  }, [open]);

  if (!open || !payload) return null;

  const handleGoogleSignIn = async () => {
    setIsConnecting(true);
    setErrorMsg('');
    try {
      const result = await signInForGoogleSheets();
      setGoogleUser(result.user);
      setToken(result.accessToken);
    } catch (err) {
      setErrorMsg(
        err?.message ||
          'Sign-in was cancelled or blocked. Please allow pop-ups and try again.'
      );
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await signOutGoogleSheets();
    setGoogleUser(null);
    setToken(null);
    setCreatedSheet(null);
    setErrorMsg('');
  };

  const handleExport = async () => {
    if (!token) return;
    setIsExporting(true);
    setErrorMsg('');
    try {
      const result = await createAttendanceGoogleSheet({
        accessToken: token,
        payload,
      });
      setCreatedSheet(result);
      if (onExported) onExported(result);
    } catch (err) {
      if (err?.status === 401 || err?.needsReauth) {
        clearGoogleSheetsToken();
        setToken(null);
      }
      setErrorMsg(err?.message || 'Failed to export attendance to Google Sheets.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gsheets-export-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-elevation-3 p-gutter-lg flex flex-col gap-gutter-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-gutter-sm">
          <div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              GOOGLE SHEETS EXPORT
            </span>
            <h2
              id="gsheets-export-title"
              className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface mt-0.5"
            >
              Export {payload.sectionLabel} roll
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Export Preview Summary */}
        <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
          <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface break-words">
            {payload.sheetTitle}
          </p>
          <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {payload.summary.total} students · {payload.summary.present} present ·{' '}
            {payload.summary.late} late · {payload.summary.absent} absent
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-md bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm">
            {errorMsg}
          </div>
        )}

        {createdSheet ? (
          <div className="flex flex-col gap-gutter-md">
            <div className="rounded-lg bg-success-container text-on-success-container p-gutter-md flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                check_circle
              </span>
              <div className="min-w-0">
                <p className="font-body text-label-lg">Google Sheet created</p>
                <p className="font-body text-body-sm break-words mt-0.5">
                  Saved {createdSheet.rowCount} attendance row{createdSheet.rowCount === 1 ? '' : 's'} to{' '}
                  &ldquo;{createdSheet.title}&rdquo;.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm flex-wrap">
              <button
                type="button"
                onClick={onClose}
                className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-pointer"
              >
                Done
              </button>
              <a
                href={createdSheet.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  open_in_new
                </span>
                <span>Open in Google Sheets</span>
              </a>
            </div>
          </div>
        ) : !token ? (
          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Connect your Google account to create a new formatted attendance spreadsheet directly in Google Sheets with your permission.
            </p>
            <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isConnecting}
                className="inline-flex items-center gap-3 px-4 py-2.5 rounded-md bg-white text-[#1f1f1f] border border-[#747775] hover:bg-[#f8f9fa] disabled:opacity-60 shadow-xs font-body text-sm font-medium cursor-pointer"
              >
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  className="w-5 h-5 shrink-0"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
                <span>{isConnecting ? 'Connecting...' : 'Sign in with Google'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-gutter-md py-gutter-xs rounded-full font-body text-label-md text-light-on-surface-variant cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="min-w-0">
                <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                  Connected as {googleUser?.email || googleUser?.displayName || 'Google account'}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  A new spreadsheet will be created in your Google Sheets account.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDisconnect}
                className="font-body text-label-md text-light-on-surface-variant hover:text-light-error cursor-pointer shrink-0"
              >
                Disconnect
              </button>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={onClose}
                className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={handleExport}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-md cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  table_view
                </span>
                <span>{isExporting ? 'Creating sheet...' : 'Create Google Sheet'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
