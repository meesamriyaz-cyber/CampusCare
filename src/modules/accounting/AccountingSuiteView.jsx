import React, { useCallback, useEffect, useState } from 'react';
import { useCampus } from '../../context/CampusContext';
import { isSchoolModuleActive, isSchoolModuleLicensed } from '../../data/moduleCatalog';
import {
  getOfflineCacheEntry,
  isNetworkOfflineError,
  setOfflineCache,
} from '../../utils/offlineStore';
import { currentPeriodKey, formatINR2 } from './accountingHelpers';
import { AssetsTab } from './AssetsTab';
import { BillsVendorsTab } from './BillsVendorsTab';
import { GstCenterTab } from './GstCenterTab';
import { PayrollTab } from './PayrollTab';
import { ReconcileTab } from './ReconcileTab';
import { ReportsTab } from './ReportsTab';
import { VouchersTab } from './VouchersTab';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'vouchers', label: 'Vouchers' },
  { id: 'bills', label: 'Bills & AP' },
  { id: 'payroll', label: 'Payroll' },
  { id: 'assets', label: 'Assets' },
  { id: 'reconcile', label: 'Reconcile' },
  { id: 'reports', label: 'Reports' },
  { id: 'gst', label: 'GST Center' },
];

export function AccountingSuiteView() {
  const {
    activeSchool,
    activeScopeKey,
    isOnline,
    syncVersion,
    queueOfflineMutation,
    role,
    apiRequest,
    showToast,
  } = useCampus();
  const [tab, setTab] = useState('overview');
  const [period, setPeriod] = useState(currentPeriodKey());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [usingCacheAt, setUsingCacheAt] = useState('');

  const [overview, setOverview] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [billsData, setBillsData] = useState({ vendors: [], bills: [] });
  const [payroll, setPayroll] = useState({ structures: [], runs: [] });
  const [assetsData, setAssetsData] = useState({ assets: [], runs: [] });
  const [reconcileData, setReconcileData] = useState(null);
  const [trialBalance, setTrialBalance] = useState(null);
  const [pnl, setPnl] = useState(null);
  const [balanceSheet, setBalanceSheet] = useState(null);
  const [gstr1, setGstr1] = useState(null);
  const [gstr3b, setGstr3b] = useState(null);

  const authorized = ['school_admin', 'admin', 'finance'].includes(role);
  const moduleLicensed = isSchoolModuleLicensed(activeSchool, 'accounting');
  const moduleEnabled = isSchoolModuleActive(activeSchool, 'accounting');
  const cacheKey = activeScopeKey ? `accounting:${activeScopeKey}:${period}` : '';

  const applyBundle = useCallback((bundle) => {
    if (!bundle) return;
    setOverview(bundle.overview || null);
    setAccounts(bundle.accounts || []);
    setVouchers(bundle.vouchers || []);
    setBillsData(bundle.billsData || { vendors: [], bills: [] });
    setPayroll(bundle.payroll || { structures: [], runs: [] });
    setAssetsData(bundle.assetsData || { assets: [], runs: [] });
    setReconcileData(bundle.reconcileData || null);
    setTrialBalance(bundle.trialBalance || null);
    setPnl(bundle.pnl || null);
    setBalanceSheet(bundle.balanceSheet || null);
    setGstr1(bundle.gstr1 || null);
    setGstr3b(bundle.gstr3b || null);
  }, []);

  const persistCurrentBundle = useCallback(
    async (patch = {}) => {
      if (!cacheKey) return;
      const next = {
        overview: patch.overview !== undefined ? patch.overview : overview,
        accounts: patch.accounts !== undefined ? patch.accounts : accounts,
        vouchers: patch.vouchers !== undefined ? patch.vouchers : vouchers,
        billsData: patch.billsData !== undefined ? patch.billsData : billsData,
        payroll: patch.payroll !== undefined ? patch.payroll : payroll,
        assetsData: patch.assetsData !== undefined ? patch.assetsData : assetsData,
        reconcileData: patch.reconcileData !== undefined ? patch.reconcileData : reconcileData,
        trialBalance: patch.trialBalance !== undefined ? patch.trialBalance : trialBalance,
        pnl: patch.pnl !== undefined ? patch.pnl : pnl,
        balanceSheet: patch.balanceSheet !== undefined ? patch.balanceSheet : balanceSheet,
        gstr1: patch.gstr1 !== undefined ? patch.gstr1 : gstr1,
        gstr3b: patch.gstr3b !== undefined ? patch.gstr3b : gstr3b,
      };
      await setOfflineCache(cacheKey, next);
    },
    [
      accounts,
      assetsData,
      balanceSheet,
      billsData,
      cacheKey,
      gstr1,
      gstr3b,
      overview,
      payroll,
      pnl,
      reconcileData,
      trialBalance,
      vouchers,
    ]
  );

  const loadAll = useCallback(async () => {
    if (!authorized || !moduleEnabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [ov, ac, vc, bl, pr, as, rc, tb, pl, bs, g1, g3] = await Promise.all([
        apiRequest(`/api/accounting/overview?period=${encodeURIComponent(period)}`),
        apiRequest('/api/accounting/accounts'),
        apiRequest('/api/accounting/vouchers'),
        apiRequest('/api/accounting/bills'),
        apiRequest('/api/accounting/payroll'),
        apiRequest('/api/accounting/assets'),
        apiRequest('/api/accounting/reconcile'),
        apiRequest('/api/accounting/reports/trial-balance'),
        apiRequest('/api/accounting/reports/pnl'),
        apiRequest('/api/accounting/reports/balance-sheet'),
        apiRequest(`/api/accounting/gst/gstr1?period=${encodeURIComponent(period)}`),
        apiRequest(`/api/accounting/gst/gstr3b?period=${encodeURIComponent(period)}`),
      ]);
      const bundle = {
        overview: ov,
        accounts: ac.accounts || [],
        vouchers: vc.vouchers || [],
        billsData: { vendors: bl.vendors || [], bills: bl.bills || [] },
        payroll: pr,
        assetsData: as,
        reconcileData: rc,
        trialBalance: tb,
        pnl: pl,
        balanceSheet: bs,
        gstr1: g1,
        gstr3b: g3,
      };
      applyBundle(bundle);
      setUsingCacheAt('');
      if (cacheKey) await setOfflineCache(cacheKey, bundle);
    } catch (err) {
      if (isNetworkOfflineError(err) && cacheKey) {
        const cached = await getOfflineCacheEntry(cacheKey);
        if (cached?.value) {
          applyBundle(cached.value);
          setUsingCacheAt(cached.savedAt || new Date().toISOString());
          setLoading(false);
          return;
        }
      }
      setError(err?.message || 'Unable to load Accounting & GST suite.');
    } finally {
      setLoading(false);
    }
  }, [apiRequest, applyBundle, authorized, cacheKey, moduleEnabled, period]);

  useEffect(() => {
    loadAll();
  }, [loadAll, syncVersion]);

  const queueOrRunAccountingWrite = useCallback(
    async (path, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      if (method === 'GET') {
        return apiRequest(path, options);
      }

      let parsedBody;
      try {
        parsedBody = options.body ? JSON.parse(options.body) : undefined;
      } catch {
        parsedBody = undefined;
      }

      const isDryRun = Boolean(parsedBody?.dryRun);
      const isOnlineOnly =
        isDryRun || path.includes('/gst/gstr2b/reconcile');

      const queueMeta = (() => {
        if (isOnlineOnly) return null;
        if (path === '/api/accounting/vouchers') {
          return {
            label: `Post ${parsedBody?.type || 'Journal'} voucher (${parsedBody?.reference || parsedBody?.date || period})`,
            category: 'Accounting',
          };
        }
        if (path === '/api/accounting/vendors') {
          return {
            label: `Add vendor (${parsedBody?.name || 'vendor'})`,
            category: 'Accounting',
          };
        }
        if (path === '/api/accounting/bills') {
          return {
            label: `Post purchase bill (${parsedBody?.invoiceNo || 'bill'})`,
            category: 'Accounting',
          };
        }
        const billPayMatch = path.match(/^\/api\/accounting\/bills\/([^/]+)\/pay$/i);
        if (billPayMatch) {
          return {
            label: `Pay vendor bill (${decodeURIComponent(billPayMatch[1])})`,
            category: 'Accounting',
            dedupeKey: `accounting:bill:pay:${decodeURIComponent(billPayMatch[1])}`,
          };
        }
        if (path === '/api/accounting/reconcile/match') {
          return {
            label: `Match bank statement (${parsedBody?.statementId || 'item'})`,
            category: 'Accounting',
            dedupeKey: `accounting:reconcile:${parsedBody?.statementId || 'item'}`,
          };
        }
        if (path === '/api/accounting/periods/lock') {
          return {
            label: `Lock fiscal period (${parsedBody?.period || period})`,
            category: 'Accounting',
            dedupeKey: `accounting:lock:${parsedBody?.period || period}`,
          };
        }
        if (path === '/api/accounting/payroll/run') {
          return {
            label: `Post payroll (${parsedBody?.month || period})`,
            category: 'Accounting',
            dedupeKey: `accounting:payroll:${parsedBody?.month || period}`,
          };
        }
        if (path === '/api/accounting/assets/depreciate') {
          return {
            label: `Post depreciation (${parsedBody?.period || period})`,
            category: 'Accounting',
            dedupeKey: `accounting:depreciation:${parsedBody?.period || period}`,
          };
        }
        return null;
      })();

      const applyOptimisticAccountingUpdate = async () => {
        if (path === '/api/accounting/vouchers' && parsedBody) {
          const totalDebit = (parsedBody.lines || []).reduce((s, l) => s + (Number(l.debit) || 0), 0);
          const nextVoucher = {
            id: `offline-vch-${Date.now()}`,
            voucherNo: 'OFFLINE-QUEUED',
            ...parsedBody,
            totalDebit,
            totalCredit: totalDebit,
            offlinePending: true,
          };
          const nextVouchers = [nextVoucher, ...vouchers];
          setVouchers(nextVouchers);
          await persistCurrentBundle({ vouchers: nextVouchers });
        } else if (path === '/api/accounting/vendors' && parsedBody) {
          const nextVendor = { id: `offline-vnd-${Date.now()}`, ...parsedBody, offlinePending: true };
          const nextBillsData = {
            ...billsData,
            vendors: [nextVendor, ...(billsData.vendors || [])],
          };
          setBillsData(nextBillsData);
          await persistCurrentBundle({ billsData: nextBillsData });
        } else if (path === '/api/accounting/bills' && parsedBody) {
          const nextBill = {
            id: `offline-bill-${Date.now()}`,
            ...parsedBody,
            status: 'Unpaid',
            totalAmount:
              Number(parsedBody.taxableAmount || 0) * (1 + Number(parsedBody.gstRate || 0) / 100),
            offlinePending: true,
          };
          const nextBillsData = {
            ...billsData,
            bills: [nextBill, ...(billsData.bills || [])],
          };
          setBillsData(nextBillsData);
          await persistCurrentBundle({ billsData: nextBillsData });
        } else if (/^\/api\/accounting\/bills\/[^/]+\/pay$/i.test(path)) {
          const billId = decodeURIComponent(path.split('/')[4]);
          const nextBillsData = {
            ...billsData,
            bills: (billsData.bills || []).map((b) =>
              b.id === billId ? { ...b, status: 'Paid', offlinePending: true } : b
            ),
          };
          setBillsData(nextBillsData);
          await persistCurrentBundle({ billsData: nextBillsData });
        } else if (path === '/api/accounting/reconcile/match' && parsedBody && reconcileData) {
          const nextRec = {
            ...reconcileData,
            bankStatements: (reconcileData.bankStatements || []).map((s) =>
              s.id === parsedBody.statementId
                ? { ...s, matchedVoucherId: parsedBody.voucherId || '', offlinePending: true }
                : s
            ),
          };
          setReconcileData(nextRec);
          await persistCurrentBundle({ reconcileData: nextRec });
        } else if (path === '/api/accounting/periods/lock' && parsedBody) {
          const nextOverview = {
            ...(overview || {}),
            lockedPeriods: [
              ...((overview?.lockedPeriods) || []),
              { period: parsedBody.period || period, offlinePending: true },
            ],
          };
          setOverview(nextOverview);
          await persistCurrentBundle({ overview: nextOverview });
        }
      };

      const enqueueNow = async () => {
        await queueOfflineMutation({
          method,
          path,
          body: parsedBody,
          label: queueMeta.label,
          category: queueMeta.category,
          dedupeKey: queueMeta.dedupeKey || '',
        });
        await applyOptimisticAccountingUpdate();
        showToast(`${queueMeta.label} saved offline — will sync when connected.`);
        return { __queuedOffline: true };
      };

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!queueMeta) {
          throw new Error('This accounting action requires an internet connection.');
        }
        return enqueueNow();
      }

      try {
        return await apiRequest(path, options);
      } catch (err) {
        if (queueMeta && isNetworkOfflineError(err)) {
          return enqueueNow();
        }
        throw err;
      }
    },
    [
      apiRequest,
      billsData,
      overview,
      period,
      persistCurrentBundle,
      queueOfflineMutation,
      reconcileData,
      showToast,
      vouchers,
    ]
  );

  const handleLockPeriod = async () => {
    try {
      const res = await queueOrRunAccountingWrite('/api/accounting/periods/lock', {
        method: 'POST',
        body: JSON.stringify({ period }),
      });
      if (!res?.__queuedOffline) {
        showToast(`Fiscal period ${period} locked against further edits.`);
        await loadAll();
      }
    } catch (err) {
      showToast(err?.message || 'Unable to lock period.');
    }
  };

  if (!authorized) {
    return (
      <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl text-center">
          <h1 className="font-headline text-headline-md">Access restricted</h1>
          <p className="font-body text-body-md text-light-on-surface-variant mt-2">
            Only Principal, Accountant, and School Admin roles can access the Accounting &amp; GST suite.
          </p>
        </div>
      </main>
    );
  }

  if (!moduleLicensed) {
    return (
      <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl text-center">
          <h1 className="font-headline text-headline-md">Accounting &amp; GST add-on not licensed</h1>
          <p className="font-body text-body-md text-light-on-surface-variant mt-2">
            Contact your CampusCare SaaS provider to activate the Enterprise Accounting &amp; GST add-on for your school.
          </p>
        </div>
      </main>
    );
  }

  if (!moduleEnabled) {
    return (
      <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl text-center">
          <h1 className="font-headline text-headline-md">Accounting module is turned off</h1>
          <p className="font-body text-body-md text-light-on-surface-variant mt-2">
            Enable &ldquo;Enterprise Accounting &amp; GST Suite&rdquo; in School Setup to resume ledger operations.
          </p>
        </div>
      </main>
    );
  }

  const isLocked = (overview?.lockedPeriods || []).some((p) => p.period === period);

  return (
    <main className="flex-1 max-w-[1240px] w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-md md:py-gutter-xl flex flex-col gap-gutter-md md:gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            {activeSchool?.shortName} · DOUBLE-ENTRY LEDGER &amp; GST COMPLIANCE
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface">
            Accounts &amp; GST Suite
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <input
            type="month"
            aria-label="Fiscal period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-full border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-md py-gutter-xs font-mono text-mono-sm"
          />
          <button
            type="button"
            disabled={isLocked}
            onClick={handleLockPeriod}
            className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-body text-label-md cursor-pointer disabled:opacity-60"
          >
            {isLocked ? `${period} Locked` : 'Lock period'}
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <nav
        aria-label="Accounting modules"
        className="flex items-center gap-gutter-xs overflow-x-auto pb-1 border-b border-light-outline-variant"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-gutter-md py-gutter-xs rounded-full whitespace-nowrap shrink-0 font-body text-label-md cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:bg-light-surface-container'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {usingCacheAt && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800/70 dark:bg-amber-950/40 px-gutter-md py-gutter-xs font-body text-body-sm text-amber-950 dark:text-amber-100 flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
            cloud_off
          </span>
          <span>
            Showing cached ledger snapshot ({!isOnline ? 'offline' : 'server unreachable'}). New
            vouchers, vendors, bills, bill payments, matches, and period locks queue automatically
            and sync when internet returns.
          </span>
        </div>
      )}

      {error && (
        <div className="bg-light-error-container text-light-on-error-container rounded-lg p-gutter-md font-body text-body-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
          Loading ledger &amp; GST registers…
        </div>
      ) : tab === 'overview' ? (
        <section className="flex flex-col gap-gutter-lg">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="bg-light-primary text-light-on-primary rounded-lg p-gutter-lg flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-primary-container">Cash &amp; Bank Balance</span>
              <p className="font-display text-headline-lg tabular-nums">{formatINR2(overview?.cashBankBalance)}</p>
              <span className="font-mono text-mono-sm text-light-on-primary-container">Includes Razorpay Clearing 1030</span>
            </article>
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Net Operating Surplus</span>
              <p className="font-display text-headline-lg tabular-nums">{formatINR2(overview?.netSurplus)}</p>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                Income {formatINR2(overview?.totalIncome)}
              </span>
            </article>
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Vendor Payables</span>
              <p className="font-display text-headline-lg text-light-secondary tabular-nums">{formatINR2(overview?.payablesTotal)}</p>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {overview?.unpaidBillsCount || 0} unpaid bill(s)
              </span>
            </article>
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant">Net GST Payable ({period})</span>
              <p className="font-display text-headline-lg tabular-nums">{formatINR2(overview?.netGstPayable)}</p>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                Rule 42 reversal: {overview?.rule42ReversalPct || 0}%
              </span>
            </article>
          </div>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant rounded-lg p-gutter-lg grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            <div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">TRIAL BALANCE</span>
              <p className={`font-headline text-title-md mt-1 ${overview?.trialBalanceOk ? 'text-success' : 'text-light-error'}`}>
                {overview?.trialBalanceOk ? 'Balanced' : 'Variance Detected'}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                {overview?.voucherCount || 0} vouchers posted · {accounts.length} ledger accounts
              </p>
            </div>
            <div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">GST EXEMPTION DEFAULT</span>
              <p className="font-headline text-title-md mt-1">
                SAC {overview?.gstProfile?.defaultEduSac || '9992'}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                {overview?.gstProfile?.tuitionExempt !== false ? 'Tuition exempt (0% Notif 12/2017)' : 'Custom tax profile'}
              </p>
            </div>
            <div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">FIXED ASSETS &amp; PAYROLL</span>
              <p className="font-headline text-title-md mt-1">
                {overview?.assetCount || 0} assets · {payroll.structures?.length || 0} staff
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                State code {overview?.gstProfile?.stateCode || '01'} · {overview?.gstProfile?.gstin || 'Unregistered / Optional GSTIN'}
              </p>
            </div>
          </div>
        </section>
      ) : tab === 'vouchers' ? (
        <VouchersTab
          accounts={accounts}
          vouchers={vouchers}
          period={period}
          onRefresh={loadAll}
          apiRequest={queueOrRunAccountingWrite}
          showToast={showToast}
        />
      ) : tab === 'bills' ? (
        <BillsVendorsTab
          vendors={billsData.vendors}
          bills={billsData.bills}
          period={period}
          onRefresh={loadAll}
          apiRequest={queueOrRunAccountingWrite}
          showToast={showToast}
        />
      ) : tab === 'payroll' ? (
        <PayrollTab
          payroll={payroll}
          period={period}
          onRefresh={loadAll}
          apiRequest={queueOrRunAccountingWrite}
          showToast={showToast}
        />
      ) : tab === 'assets' ? (
        <AssetsTab
          assetsData={assetsData}
          period={period}
          onRefresh={loadAll}
          apiRequest={queueOrRunAccountingWrite}
          showToast={showToast}
        />
      ) : tab === 'reconcile' ? (
        <ReconcileTab
          data={reconcileData}
          onRefresh={loadAll}
          apiRequest={queueOrRunAccountingWrite}
          showToast={showToast}
        />
      ) : tab === 'reports' ? (
        <ReportsTab
          trialBalance={trialBalance}
          pnl={pnl}
          balanceSheet={balanceSheet}
          showToast={showToast}
        />
      ) : (
        <GstCenterTab
          gstr1={gstr1}
          gstr3b={gstr3b}
          period={period}
          apiRequest={queueOrRunAccountingWrite}
          showToast={showToast}
        />
      )}
    </main>
  );
}
