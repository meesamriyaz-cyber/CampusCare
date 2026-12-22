import React, { useCallback, useEffect, useState } from 'react';
import { useCampus } from '../../context/CampusContext';
import { isSchoolModuleActive, isSchoolModuleLicensed } from '../../data/moduleCatalog';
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
  const { activeSchool, role, apiRequest, showToast } = useCampus();
  const [tab, setTab] = useState('overview');
  const [period, setPeriod] = useState(currentPeriodKey());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
      setOverview(ov);
      setAccounts(ac.accounts || []);
      setVouchers(vc.vouchers || []);
      setBillsData({ vendors: bl.vendors || [], bills: bl.bills || [] });
      setPayroll(pr);
      setAssetsData(as);
      setReconcileData(rc);
      setTrialBalance(tb);
      setPnl(pl);
      setBalanceSheet(bs);
      setGstr1(g1);
      setGstr3b(g3);
    } catch (err) {
      setError(err?.message || 'Unable to load Accounting & GST suite.');
    } finally {
      setLoading(false);
    }
  }, [apiRequest, authorized, moduleEnabled, period]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleLockPeriod = async () => {
    try {
      await apiRequest('/api/accounting/periods/lock', {
        method: 'POST',
        body: JSON.stringify({ period }),
      });
      showToast(`Fiscal period ${period} locked against further edits.`);
      await loadAll();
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
          apiRequest={apiRequest}
          showToast={showToast}
        />
      ) : tab === 'bills' ? (
        <BillsVendorsTab
          vendors={billsData.vendors}
          bills={billsData.bills}
          period={period}
          onRefresh={loadAll}
          apiRequest={apiRequest}
          showToast={showToast}
        />
      ) : tab === 'payroll' ? (
        <PayrollTab
          payroll={payroll}
          period={period}
          onRefresh={loadAll}
          apiRequest={apiRequest}
          showToast={showToast}
        />
      ) : tab === 'assets' ? (
        <AssetsTab
          assetsData={assetsData}
          period={period}
          onRefresh={loadAll}
          apiRequest={apiRequest}
          showToast={showToast}
        />
      ) : tab === 'reconcile' ? (
        <ReconcileTab
          data={reconcileData}
          onRefresh={loadAll}
          apiRequest={apiRequest}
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
          apiRequest={apiRequest}
          showToast={showToast}
        />
      )}
    </main>
  );
}
