import express from 'express';
import {
  requireAuth,
  requireRoles,
  requireSchoolTenant,
} from '../../auth.js';
import { findSchoolUserById, getSchoolRecord } from '../../db.js';
import {
  isSchoolModuleActive,
  isSchoolModuleLicensed,
} from '../moduleRegistry.js';
import { listTransactionsBySchool } from '../payments/paymentStore.js';
import {
  getSchoolLedger,
  isPeriodLocked,
  nextVoucherNo,
  saveSchoolLedger,
} from './accountingStore.js';
import { EDU_SAC_CODES, GST_SLABS, INDIAN_STATES } from './defaults.js';
import {
  computeAssetDepreciation,
  computeBalanceSheet,
  computeGstr1,
  computeGstr3b,
  computeProfitAndLoss,
  computeTrialBalance,
  reconcileGstr2b,
  round2,
  splitGstTax,
} from './gstEngine.js';

function cleanStr(val, max = 120) {
  return String(val ?? '').trim().slice(0, max);
}

function isSchoolAccountingEnabled(school) {
  return isSchoolModuleActive(school, 'accounting');
}

async function ensureAccountingAccess(req, res, next) {
  try {
    const school = await getSchoolRecord(req.auth.schoolId);
    if (!school) return res.status(404).json({ error: 'School not found.' });
    if ((school.billing?.status || school.status) === 'Suspended') {
      return res.status(403).json({
        error: 'School workspace is suspended. Contact CampusCare SaaS support.',
      });
    }
    const user = await findSchoolUserById(req.auth.schoolId, req.auth.userId);
    if (!user || user.status === 'Disabled') {
      return res.status(401).json({ error: 'User account is disabled or removed.' });
    }
    if (!isSchoolModuleLicensed(school, 'accounting')) {
      return res.status(403).json({
        error: 'Accounting & GST add-on is not licensed for this school. Contact CampusCare SaaS.',
      });
    }
    if (!isSchoolAccountingEnabled(school)) {
      return res.status(403).json({ error: 'Accounting & GST module is disabled for this school.' });
    }
    req.schoolRecord = school;
    next();
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Unable to verify school access.' });
  }
}

export function createAccountingRouter() {
  const router = express.Router();

  // Status check accessible to any authenticated school user so UI knows if module is enabled
  router.get('/status', requireAuth, requireSchoolTenant, async (req, res) => {
    try {
      const school = await getSchoolRecord(req.auth.schoolId);
      res.json({
        enabled: true,
        licensed: isSchoolModuleLicensed(school, 'accounting'),
        schoolEnabled: isSchoolAccountingEnabled(school),
        gstProfile: school?.gstProfile || {},
        states: INDIAN_STATES,
        gstSlabs: GST_SLABS,
        eduSacCodes: EDU_SAC_CODES,
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || 'Unable to load accounting status.' });
    }
  });

  // Strict RBAC guard for all accounting operations below
  router.use(
    requireAuth,
    requireSchoolTenant,
    ensureAccountingAccess,
    requireRoles('school_admin', 'admin', 'finance')
  );

  router.get('/overview', async (req, res) => {
    try {
      const period = cleanStr(req.query?.period, 7) || new Date().toISOString().slice(0, 7);
      const ledger = await getSchoolLedger(req.auth.schoolId);
      const pnl = computeProfitAndLoss(ledger.accounts, ledger.vouchers, '');
      const tb = computeTrialBalance(ledger.accounts, ledger.vouchers, '');
      const gstr3b = computeGstr3b(req.schoolRecord, ledger.vouchers, ledger.bills, period);

      const cashBankBalance = round2(
        tb.rows
          .filter((r) => ['1010', '1020', '1030'].includes(r.code))
          .reduce((s, r) => s + r.debit - r.credit, 0)
      );
      const unpaidBills = ledger.bills.filter((b) => b.status !== 'Paid');
      const payablesTotal = round2(unpaidBills.reduce((s, b) => s + Number(b.totalAmount || 0), 0));

      res.json({
        period,
        cashBankBalance,
        totalIncome: pnl.totalIncome,
        totalExpenses: pnl.totalExpenses,
        netSurplus: pnl.netSurplus,
        payablesTotal,
        unpaidBillsCount: unpaidBills.length,
        voucherCount: ledger.vouchers.length,
        assetCount: ledger.assets.length,
        trialBalanceOk: tb.balanced,
        netGstPayable: gstr3b.table6_netCashPayable.total,
        rule42ReversalPct: gstr3b.table4.b_rule42Reversal.exemptRatioPct,
        lockedPeriods: ledger.lockedPeriods || [],
        gstProfile: req.schoolRecord?.gstProfile || {},
        catalog: { states: INDIAN_STATES, gstSlabs: GST_SLABS, eduSacCodes: EDU_SAC_CODES },
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || 'Unable to compute accounting overview.' });
    }
  });

  // Chart of Accounts
  router.get('/accounts', async (req, res) => {
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json({ accounts: ledger.accounts });
  });

  router.post('/accounts', async (req, res) => {
    const code = cleanStr(req.body?.code, 12);
    const name = cleanStr(req.body?.name, 80);
    const type = ['Asset', 'Liability', 'Equity', 'Income', 'Expense'].includes(req.body?.type)
      ? req.body.type
      : '';
    if (!code || !name || !type) {
      return res.status(400).json({ error: 'Account code, name, and valid type are required.' });
    }
    const ledger = await getSchoolLedger(req.auth.schoolId);
    if (ledger.accounts.some((a) => a.code === code)) {
      return res.status(409).json({ error: `Account code ${code} already exists.` });
    }
    const acc = {
      code,
      name,
      type,
      group: cleanStr(req.body?.group, 40) || type,
      system: false,
      openingBalance: round2(req.body?.openingBalance || 0),
      defaultSac: cleanStr(req.body?.defaultSac, 10),
      defaultGstRate: Number(req.body?.defaultGstRate || 0),
      taxExempt: req.body?.taxExempt !== false,
    };
    ledger.accounts.push(acc);
    ledger.accounts.sort((a, b) => a.code.localeCompare(b.code));
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.status(201).json({ account: acc, accounts: ledger.accounts });
  });

  // Vouchers (Strict Double-Entry Enforcement)
  router.get('/vouchers', async (req, res) => {
    const period = cleanStr(req.query?.period, 7);
    const ledger = await getSchoolLedger(req.auth.schoolId);
    const vouchers = period
      ? ledger.vouchers.filter((v) => String(v.period || String(v.date || '').slice(0, 7)) === period)
      : ledger.vouchers;
    res.json({ vouchers: [...vouchers].sort((a, b) => String(b.date).localeCompare(String(a.date))) });
  });

  router.post('/vouchers', async (req, res) => {
    const type = ['Journal', 'Receipt', 'Payment', 'Contra'].includes(req.body?.type)
      ? req.body.type
      : 'Journal';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.body?.date || '')
      ? req.body.date
      : new Date().toISOString().slice(0, 10);
    const period = date.slice(0, 7);
    const narration = cleanStr(req.body?.narration, 220);
    const rawLines = Array.isArray(req.body?.lines) ? req.body.lines : [];

    if (!narration || rawLines.length < 2) {
      return res.status(400).json({ error: 'Narration and at least 2 ledger lines are required.' });
    }

    const ledger = await getSchoolLedger(req.auth.schoolId);
    if (isPeriodLocked(ledger, period)) {
      return res.status(400).json({ error: `Fiscal period ${period} is locked and cannot accept new vouchers.` });
    }

    const accMap = new Map(ledger.accounts.map((a) => [a.code, a]));
    const lines = [];
    let totalDebit = 0;
    let totalCredit = 0;

    for (const l of rawLines) {
      const code = cleanStr(l?.accountCode, 12);
      const debit = round2(Math.max(0, Number(l?.debit || 0)));
      const credit = round2(Math.max(0, Number(l?.credit || 0)));
      if (!code || !accMap.has(code)) {
        return res.status(400).json({ error: `Invalid ledger account code: ${code || '(blank)'}` });
      }
      if (debit === 0 && credit === 0) continue;
      if (debit > 0 && credit > 0) {
        return res.status(400).json({ error: 'Each line must have either a debit or a credit, not both.' });
      }
      totalDebit = round2(totalDebit + debit);
      totalCredit = round2(totalCredit + credit);
      lines.push({ accountCode: code, accountName: accMap.get(code).name, debit, credit });
    }

    if (lines.length < 2 || totalDebit <= 0) {
      return res.status(400).json({ error: 'Voucher must contain positive debit and credit amounts.' });
    }
    if (Math.abs(totalDebit - totalCredit) >= 0.01) {
      return res.status(400).json({
        error: `Double-entry imbalance: Debits (₹${totalDebit}) must equal Credits (₹${totalCredit}).`,
      });
    }

    const prefix = type === 'Receipt' ? 'RCPT' : type === 'Payment' ? 'PAY' : type === 'Contra' ? 'CNT' : 'JRN';
    const voucher = {
      id: `vch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      voucherNo: nextVoucherNo(ledger, prefix),
      type,
      date,
      period,
      narration,
      reference: cleanStr(req.body?.reference, 60),
      partyName: cleanStr(req.body?.partyName, 80),
      partyGstin: cleanStr(req.body?.partyGstin, 15).toUpperCase(),
      placeOfSupply: cleanStr(req.body?.placeOfSupply, 2) || req.schoolRecord?.gstProfile?.stateCode || '01',
      hsnSac: cleanStr(req.body?.hsnSac, 10),
      taxableValue: round2(req.body?.taxableValue || 0),
      gstRate: Number(req.body?.gstRate || 0),
      taxExempt: Boolean(req.body?.taxExempt),
      cgst: round2(req.body?.cgst || 0),
      sgst: round2(req.body?.sgst || 0),
      igst: round2(req.body?.igst || 0),
      source: 'manual',
      lines,
      createdAtIso: new Date().toISOString(),
    };

    ledger.vouchers.unshift(voucher);
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.status(201).json({ voucher });
  });

  // Vendors & Purchase Bills
  router.get('/vendors', async (req, res) => {
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json({ vendors: ledger.vendors });
  });

  router.post('/vendors', async (req, res) => {
    const name = cleanStr(req.body?.name, 90);
    if (!name) return res.status(400).json({ error: 'Vendor name is required.' });
    const ledger = await getSchoolLedger(req.auth.schoolId);
    const vendor = {
      id: `vnd-${Date.now()}`,
      name,
      gstin: cleanStr(req.body?.gstin, 15).toUpperCase(),
      stateCode: cleanStr(req.body?.stateCode, 2) || req.schoolRecord?.gstProfile?.stateCode || '01',
      category: cleanStr(req.body?.category, 60) || 'General Supplier',
      phone: cleanStr(req.body?.phone, 24),
      email: cleanStr(req.body?.email, 100),
    };
    ledger.vendors.unshift(vendor);
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.status(201).json({ vendor, vendors: ledger.vendors });
  });

  router.get('/bills', async (req, res) => {
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json({ bills: ledger.bills, vendors: ledger.vendors });
  });

  router.post('/bills', async (req, res) => {
    const vendorId = cleanStr(req.body?.vendorId, 60);
    const invoiceNo = cleanStr(req.body?.invoiceNo, 40);
    const taxableAmount = round2(Number(req.body?.taxableAmount || 0));
    const gstRate = GST_SLABS.includes(Number(req.body?.gstRate)) ? Number(req.body.gstRate) : 0;
    const invoiceDate = /^\d{4}-\d{2}-\d{2}$/.test(req.body?.invoiceDate || '')
      ? req.body.invoiceDate
      : new Date().toISOString().slice(0, 10);
    const expenseCode = cleanStr(req.body?.expenseAccountCode, 12) || '5120';

    if (!invoiceNo || taxableAmount <= 0) {
      return res.status(400).json({ error: 'Invoice number and positive taxable amount are required.' });
    }

    const ledger = await getSchoolLedger(req.auth.schoolId);
    const period = invoiceDate.slice(0, 7);
    if (isPeriodLocked(ledger, period)) {
      return res.status(400).json({ error: `Period ${period} is locked.` });
    }

    const vendor = ledger.vendors.find((v) => v.id === vendorId);
    const schoolState = req.schoolRecord?.gstProfile?.stateCode || '01';
    const placeOfSupply = vendor?.stateCode || cleanStr(req.body?.stateCode, 2) || schoolState;
    const split = splitGstTax({
      amount: taxableAmount,
      gstRate,
      schoolStateCode: schoolState,
      placeOfSupply,
    });

    const expAcc = ledger.accounts.find((a) => a.code === expenseCode) || {
      code: '5120',
      name: 'IT, Software & Lab Maintenance',
    };
    const itcEligible = req.body?.itcEligible !== false;

    const voucherId = `vch-bill-${Date.now()}`;
    const lines = [{ accountCode: expAcc.code, accountName: expAcc.name, debit: itcEligible ? split.taxable : split.total, credit: 0 }];
    if (itcEligible && split.cgst > 0) {
      lines.push({ accountCode: '1210', accountName: 'Input CGST Credit', debit: split.cgst, credit: 0 });
    }
    if (itcEligible && split.sgst > 0) {
      lines.push({ accountCode: '1220', accountName: 'Input SGST Credit', debit: split.sgst, credit: 0 });
    }
    if (itcEligible && split.igst > 0) {
      lines.push({ accountCode: '1230', accountName: 'Input IGST Credit', debit: split.igst, credit: 0 });
    }
    lines.push({ accountCode: '2010', accountName: 'Accounts Payable (Vendors)', debit: 0, credit: split.total });

    const bill = {
      id: `bill-${Date.now()}`,
      vendorId: vendor?.id || '',
      vendorName: vendor?.name || cleanStr(req.body?.vendorName, 90) || 'Vendor',
      vendorGstin: vendor?.gstin || cleanStr(req.body?.vendorGstin, 15).toUpperCase(),
      vendorStateCode: placeOfSupply,
      invoiceNo,
      invoiceDate,
      description: cleanStr(req.body?.description, 160) || 'Purchase bill',
      hsnSac: cleanStr(req.body?.hsnSac, 10) || '9987',
      taxableAmount: split.taxable,
      gstRate,
      cgst: split.cgst,
      sgst: split.sgst,
      igst: split.igst,
      totalAmount: split.total,
      itcEligible,
      isCommonInput: req.body?.isCommonInput !== false,
      status: 'Unpaid',
      voucherId,
    };

    const voucher = {
      id: voucherId,
      voucherNo: nextVoucherNo(ledger, 'PUR'),
      type: 'Journal',
      date: invoiceDate,
      period,
      narration: `Purchase bill ${bill.invoiceNo} — ${bill.vendorName}`,
      reference: bill.invoiceNo,
      partyName: bill.vendorName,
      partyGstin: bill.vendorGstin,
      placeOfSupply,
      hsnSac: bill.hsnSac,
      taxableValue: split.taxable,
      gstRate,
      taxExempt: gstRate === 0,
      cgst: split.cgst,
      sgst: split.sgst,
      igst: split.igst,
      source: 'bill',
      lines,
      createdAtIso: new Date().toISOString(),
    };

    ledger.bills.unshift(bill);
    ledger.vouchers.unshift(voucher);
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.status(201).json({ bill, voucher });
  });

  router.post('/bills/:id/pay', async (req, res) => {
    const ledger = await getSchoolLedger(req.auth.schoolId);
    const bill = ledger.bills.find((b) => b.id === req.params.id);
    if (!bill) return res.status(404).json({ error: 'Purchase bill not found.' });
    if (bill.status === 'Paid') return res.status(400).json({ error: 'Purchase bill is already Paid.' });

    const paidDate = new Date().toISOString().slice(0, 10);
    const bankCode = cleanStr(req.body?.bankAccountCode, 12) === '1010' ? '1010' : '1020';
    const bankName = bankCode === '1010' ? 'Cash in Hand' : 'J&K Bank Current A/c';

    const voucher = {
      id: `vch-pay-${Date.now()}`,
      voucherNo: nextVoucherNo(ledger, 'PAY'),
      type: 'Payment',
      date: paidDate,
      period: paidDate.slice(0, 7),
      narration: `Vendor payout ${bill.invoiceNo} — ${bill.vendorName}`,
      reference: cleanStr(req.body?.reference, 60) || bill.invoiceNo,
      partyName: bill.vendorName,
      partyGstin: bill.vendorGstin,
      source: 'bill_payment',
      lines: [
        { accountCode: '2010', accountName: 'Accounts Payable (Vendors)', debit: bill.totalAmount, credit: 0 },
        { accountCode: bankCode, accountName: bankName, debit: 0, credit: bill.totalAmount },
      ],
      createdAtIso: new Date().toISOString(),
    };

    bill.status = 'Paid';
    bill.paidDate = paidDate;
    ledger.vouchers.unshift(voucher);
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.json({ bill, voucher });
  });

  // Payroll
  router.get('/payroll', async (req, res) => {
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json({
      structures: ledger.payrollStructures || [],
      runs: ledger.payrollRuns || [],
    });
  });

  router.post('/payroll/structures', async (req, res) => {
    const employeeName = cleanStr(req.body?.employeeName, 80);
    const basic = round2(Math.max(0, Number(req.body?.basic || 0)));
    if (!employeeName || basic <= 0) {
      return res.status(400).json({ error: 'Employee name and positive basic pay are required.' });
    }
    const ledger = await getSchoolLedger(req.auth.schoolId);
    const emp = {
      id: `emp-${Date.now()}`,
      employeeName,
      designation: cleanStr(req.body?.designation, 60) || 'Staff',
      basic,
      hra: round2(Math.max(0, Number(req.body?.hra || 0))),
      allowances: round2(Math.max(0, Number(req.body?.allowances || 0))),
      pfApplicable: req.body?.pfApplicable !== false,
      esiApplicable: Boolean(req.body?.esiApplicable),
      ptMonthly: round2(Math.max(0, Number(req.body?.ptMonthly || 0))),
      tdsMonthly: round2(Math.max(0, Number(req.body?.tdsMonthly || 0))),
    };
    ledger.payrollStructures.push(emp);
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.status(201).json({ employee: emp, structures: ledger.payrollStructures });
  });

  router.post('/payroll/run', async (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(req.body?.month || '')
      ? req.body.month
      : new Date().toISOString().slice(0, 7);
    const dryRun = Boolean(req.body?.dryRun);
    const ledger = await getSchoolLedger(req.auth.schoolId);

    if (!dryRun && (ledger.payrollRuns || []).some((r) => r.month === month)) {
      return res.status(409).json({ error: `Payroll for ${month} has already been posted.` });
    }
    if (!dryRun && isPeriodLocked(ledger, month)) {
      return res.status(400).json({ error: `Fiscal period ${month} is locked.` });
    }

    let totalGross = 0;
    let totalEmpPf = 0;
    let totalEmployerPf = 0;
    let totalEmpEsi = 0;
    let totalEmployerEsi = 0;
    let totalPt = 0;
    let totalTds = 0;
    let totalNet = 0;

    const slips = (ledger.payrollStructures || []).map((emp) => {
      const gross = round2(emp.basic + emp.hra + emp.allowances);
      const pfBase = Math.min(emp.basic, 15000);
      const empPf = emp.pfApplicable ? round2(pfBase * 0.12) : 0;
      const erPf = emp.pfApplicable ? round2(pfBase * 0.12) : 0;
      const empEsi = emp.esiApplicable && gross <= 21000 ? round2(gross * 0.0075) : 0;
      const erEsi = emp.esiApplicable && gross <= 21000 ? round2(gross * 0.0325) : 0;
      const pt = round2(emp.ptMonthly || 0);
      const tds = round2(emp.tdsMonthly || 0);
      const net = round2(gross - empPf - empEsi - pt - tds);

      totalGross = round2(totalGross + gross);
      totalEmpPf = round2(totalEmpPf + empPf);
      totalEmployerPf = round2(totalEmployerPf + erPf);
      totalEmpEsi = round2(totalEmpEsi + empEsi);
      totalEmployerEsi = round2(totalEmployerEsi + erEsi);
      totalPt = round2(totalPt + pt);
      totalTds = round2(totalTds + tds);
      totalNet = round2(totalNet + net);

      return {
        employeeId: emp.id,
        employeeName: emp.employeeName,
        designation: emp.designation,
        gross,
        empPf,
        empEsi,
        pt,
        tds,
        net,
      };
    });

    const runSummary = {
      month,
      dryRun,
      employeeCount: slips.length,
      totalGross,
      totalEmployerContrib: round2(totalEmployerPf + totalEmployerEsi),
      totalStatutory: round2(totalEmpPf + totalEmployerPf + totalEmpEsi + totalEmployerEsi + totalPt + totalTds),
      totalNet,
      slips,
    };

    if (dryRun) {
      return res.json(runSummary);
    }

    const voucherId = `vch-payroll-${month}-${Date.now()}`;
    const totalPfEsiPayable = round2(totalEmpPf + totalEmployerPf + totalEmpEsi + totalEmployerEsi);
    const totalTdsPtPayable = round2(totalTds + totalPt);
    const voucher = {
      id: voucherId,
      voucherNo: nextVoucherNo(ledger, 'PRL'),
      type: 'Journal',
      date: `${month}-28`,
      period: month,
      narration: `Staff payroll run for ${month} (${slips.length} employees)`,
      reference: `PAYROLL-${month}`,
      source: 'payroll',
      lines: [
        { accountCode: '5010', accountName: 'Faculty & Staff Salaries', debit: totalGross, credit: 0 },
        ...(totalEmployerPf + totalEmployerEsi > 0
          ? [{ accountCode: '5020', accountName: 'Employer PF & ESI Contribution', debit: round2(totalEmployerPf + totalEmployerEsi), credit: 0 }]
          : []),
        ...(totalPfEsiPayable > 0
          ? [{ accountCode: '2210', accountName: 'PF & ESI Payable', debit: 0, credit: totalPfEsiPayable }]
          : []),
        ...(totalTdsPtPayable > 0
          ? [{ accountCode: '2220', accountName: 'TDS & PT Payable', debit: 0, credit: totalTdsPtPayable }]
          : []),
        { accountCode: '2230', accountName: 'Salaries Payable', debit: 0, credit: totalNet },
      ],
      createdAtIso: new Date().toISOString(),
    };

    const runRecord = {
      id: `prun-${month}`,
      ...runSummary,
      dryRun: false,
      voucherId,
      postedAtIso: new Date().toISOString(),
    };
    ledger.payrollRuns.unshift(runRecord);
    ledger.vouchers.unshift(voucher);
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.status(201).json({ run: runRecord, voucher });
  });

  // Fixed Assets & Depreciation
  router.get('/assets', async (req, res) => {
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json({ assets: ledger.assets || [], runs: ledger.depreciationRuns || [] });
  });

  router.post('/assets', async (req, res) => {
    const name = cleanStr(req.body?.name, 100);
    const cost = round2(Number(req.body?.cost || 0));
    if (!name || cost <= 0) {
      return res.status(400).json({ error: 'Asset name and positive cost are required.' });
    }
    const ledger = await getSchoolLedger(req.auth.schoolId);
    const asset = {
      id: `ast-${Date.now()}`,
      name,
      category: cleanStr(req.body?.category, 50) || 'Equipment',
      accountCode: cleanStr(req.body?.accountCode, 12) || '1510',
      purchaseDate: /^\d{4}-\d{2}-\d{2}$/.test(req.body?.purchaseDate || '')
        ? req.body.purchaseDate
        : new Date().toISOString().slice(0, 10),
      cost,
      salvageValue: round2(Math.max(0, Number(req.body?.salvageValue || 0))),
      usefulLifeYears: Math.max(1, Number(req.body?.usefulLifeYears || 5)),
      method: req.body?.method === 'WDV' ? 'WDV' : 'SLM',
      wdvRatePct: Math.max(1, Math.min(80, Number(req.body?.wdvRatePct || 20))),
      accumulatedDepreciation: round2(Math.max(0, Number(req.body?.accumulatedDepreciation || 0))),
    };
    ledger.assets.push(asset);
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.status(201).json({ asset, assets: ledger.assets });
  });

  router.post('/assets/depreciate', async (req, res) => {
    const period = /^\d{4}-\d{2}$/.test(req.body?.period || '')
      ? req.body.period
      : new Date().toISOString().slice(0, 7);
    const months = Math.max(1, Math.min(12, Number(req.body?.months || 1)));
    const dryRun = Boolean(req.body?.dryRun);
    const ledger = await getSchoolLedger(req.auth.schoolId);

    if (!dryRun && (ledger.depreciationRuns || []).some((r) => r.period === period)) {
      return res.status(409).json({ error: `Depreciation for ${period} has already been posted.` });
    }
    if (!dryRun && isPeriodLocked(ledger, period)) {
      return res.status(400).json({ error: `Fiscal period ${period} is locked.` });
    }

    const schedule = (ledger.assets || []).map((a) => {
      const amount = computeAssetDepreciation(a, months);
      return {
        assetId: a.id,
        name: a.name,
        method: a.method,
        cost: a.cost,
        beforeNbv: round2(a.cost - a.accumulatedDepreciation),
        depreciation: amount,
        afterNbv: round2(a.cost - a.accumulatedDepreciation - amount),
      };
    });
    const totalDepreciation = round2(schedule.reduce((s, r) => s + r.depreciation, 0));

    if (dryRun) {
      return res.json({ period, months, dryRun: true, totalDepreciation, schedule });
    }

    if (totalDepreciation <= 0) {
      return res.status(400).json({ error: 'All assets are fully depreciated to salvage value.' });
    }

    for (const row of schedule) {
      const asset = ledger.assets.find((a) => a.id === row.assetId);
      if (asset) {
        asset.accumulatedDepreciation = round2(asset.accumulatedDepreciation + row.depreciation);
      }
    }

    const voucher = {
      id: `vch-dep-${period}-${Date.now()}`,
      voucherNo: nextVoucherNo(ledger, 'DEP'),
      type: 'Journal',
      date: `${period}-28`,
      period,
      narration: `Depreciation schedule for ${period} (${months} mo)`,
      reference: `DEP-${period}`,
      source: 'depreciation',
      lines: [
        { accountCode: '5210', accountName: 'Depreciation Expense', debit: totalDepreciation, credit: 0 },
        { accountCode: '1590', accountName: 'Accumulated Depreciation', debit: 0, credit: totalDepreciation },
      ],
      createdAtIso: new Date().toISOString(),
    };

    const runRec = {
      id: `drun-${period}`,
      period,
      months,
      totalDepreciation,
      schedule,
      voucherId: voucher.id,
      postedAtIso: new Date().toISOString(),
    };
    ledger.depreciationRuns.unshift(runRec);
    ledger.vouchers.unshift(voucher);
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.status(201).json({ run: runRec, voucher, assets: ledger.assets });
  });

  // Reconciliation (Bank & Razorpay)
  router.get('/reconcile', async (req, res) => {
    const ledger = await getSchoolLedger(req.auth.schoolId);
    let razorpayTxs = [];
    try {
      razorpayTxs = await listTransactionsBySchool(req.auth.schoolId, 50);
    } catch {
      razorpayTxs = [];
    }
    res.json({
      bankStatements: ledger.bankStatements || [],
      vouchers: ledger.vouchers.slice(0, 60),
      razorpayTransactions: razorpayTxs,
    });
  });

  router.post('/reconcile/match', async (req, res) => {
    const statementId = cleanStr(req.body?.statementId, 60);
    const voucherId = cleanStr(req.body?.voucherId, 80);
    const ledger = await getSchoolLedger(req.auth.schoolId);
    const stmt = (ledger.bankStatements || []).find((s) => s.id === statementId);
    if (!stmt) return res.status(404).json({ error: 'Bank statement row not found.' });
    stmt.matchedVoucherId = voucherId;
    await saveSchoolLedger(req.auth.schoolId, ledger);
    res.json({ statement: stmt });
  });

  // Financial Reports
  router.get('/reports/trial-balance', async (req, res) => {
    const asOf = cleanStr(req.query?.asOf, 7);
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json(computeTrialBalance(ledger.accounts, ledger.vouchers, asOf));
  });

  router.get('/reports/pnl', async (req, res) => {
    const period = cleanStr(req.query?.period, 7);
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json(computeProfitAndLoss(ledger.accounts, ledger.vouchers, period));
  });

  router.get('/reports/balance-sheet', async (req, res) => {
    const asOf = cleanStr(req.query?.asOf, 7);
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json(computeBalanceSheet(ledger.accounts, ledger.vouchers, asOf));
  });

  // GST Compliance Center
  router.get('/gst/gstr1', async (req, res) => {
    const period = cleanStr(req.query?.period, 7) || new Date().toISOString().slice(0, 7);
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json(computeGstr1(req.schoolRecord, ledger.vouchers, period));
  });

  router.get('/gst/gstr3b', async (req, res) => {
    const period = cleanStr(req.query?.period, 7) || new Date().toISOString().slice(0, 7);
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json(computeGstr3b(req.schoolRecord, ledger.vouchers, ledger.bills, period));
  });

  router.post('/gst/gstr2b/reconcile', async (req, res) => {
    const payload = req.body?.gstr2bJson;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'Valid GSTR-2B JSON object is required.' });
    }
    const ledger = await getSchoolLedger(req.auth.schoolId);
    res.json(reconcileGstr2b(payload, ledger.bills));
  });

  // Fiscal Period Locking
  router.post('/periods/lock', async (req, res) => {
    const period = cleanStr(req.body?.period, 7);
    if (!/^\d{4}-\d{2}$/.test(period)) {
      return res.status(400).json({ error: 'Period must be in YYYY-MM format.' });
    }
    const ledger = await getSchoolLedger(req.auth.schoolId);
    if (!isPeriodLocked(ledger, period)) {
      ledger.lockedPeriods.push({
        period,
        lockedBy: req.auth.name || req.auth.email || req.auth.role,
        lockedAtIso: new Date().toISOString(),
      });
      await saveSchoolLedger(req.auth.schoolId, ledger);
    }
    res.json({ lockedPeriods: ledger.lockedPeriods });
  });

  return router;
}
