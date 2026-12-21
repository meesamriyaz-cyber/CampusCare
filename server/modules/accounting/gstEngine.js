export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function splitGstTax({ amount, gstRate, schoolStateCode = '01', placeOfSupply = '01', inclusive = false }) {
  const rate = Math.max(0, Number(gstRate) || 0);
  const raw = Math.max(0, Number(amount) || 0);
  if (rate === 0) {
    return { taxable: round2(raw), totalTax: 0, cgst: 0, sgst: 0, igst: 0, total: round2(raw), interState: false };
  }
  const taxable = inclusive ? round2(raw / (1 + rate / 100)) : round2(raw);
  const totalTax = round2(inclusive ? raw - taxable : (taxable * rate) / 100);
  const interState = String(placeOfSupply || schoolStateCode) !== String(schoolStateCode || '01');
  if (interState) {
    return { taxable, totalTax, cgst: 0, sgst: 0, igst: totalTax, total: round2(taxable + totalTax), interState: true };
  }
  const cgst = round2(totalTax / 2);
  const sgst = round2(totalTax - cgst);
  return { taxable, totalTax, cgst, sgst, igst: 0, total: round2(taxable + totalTax), interState: false };
}

function getLedgerTotals(accounts, vouchers, periodFilter = '') {
  const filtered = periodFilter
    ? vouchers.filter((v) => String(v.period || String(v.date || '').slice(0, 7)) <= periodFilter)
    : vouchers;

  const map = new Map();
  for (const acc of accounts) {
    const opening = Number(acc.openingBalance || 0);
    // Natural debit balance: Asset/Expense; Natural credit balance: Liability/Equity/Income
    const isDebitNatural = acc.type === 'Asset' || acc.type === 'Expense';
    map.set(acc.code, {
      ...acc,
      debitSum: isDebitNatural ? (opening > 0 ? opening : 0) : (opening < 0 ? Math.abs(opening) : 0),
      creditSum: isDebitNatural ? (opening < 0 ? Math.abs(opening) : 0) : (opening > 0 ? opening : 0),
    });
  }

  for (const v of filtered) {
    for (const line of v.lines || []) {
      const code = String(line.accountCode || '');
      if (!map.has(code)) {
        map.set(code, {
          code,
          name: line.accountName || `Account ${code}`,
          type: 'Expense',
          group: 'Other',
          debitSum: 0,
          creditSum: 0,
        });
      }
      const entry = map.get(code);
      entry.debitSum = round2(entry.debitSum + Number(line.debit || 0));
      entry.creditSum = round2(entry.creditSum + Number(line.credit || 0));
    }
  }

  return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
}

export function computeTrialBalance(accounts, vouchers, asOfPeriod = '') {
  const totals = getLedgerTotals(accounts, vouchers, asOfPeriod);
  let totalDebit = 0;
  let totalCredit = 0;

  const rows = totals.map((row) => {
    const net = round2(row.debitSum - row.creditSum);
    const debit = net > 0 ? net : 0;
    const credit = net < 0 ? Math.abs(net) : 0;
    totalDebit = round2(totalDebit + debit);
    totalCredit = round2(totalCredit + credit);
    return {
      code: row.code,
      name: row.name,
      type: row.type,
      group: row.group,
      debit,
      credit,
    };
  });

  return {
    rows: rows.filter((r) => r.debit !== 0 || r.credit !== 0),
    totalDebit,
    totalCredit,
    balanced: Math.abs(totalDebit - totalCredit) < 0.05,
  };
}

export function computeProfitAndLoss(accounts, vouchers, period = '') {
  const scoped = period
    ? vouchers.filter((v) => String(v.period || String(v.date || '').slice(0, 7)) === period)
    : vouchers;

  const incomeMap = new Map();
  const expenseMap = new Map();
  const accByCode = new Map(accounts.map((a) => [a.code, a]));

  for (const v of scoped) {
    for (const line of v.lines || []) {
      const acc = accByCode.get(line.accountCode);
      if (!acc) continue;
      if (acc.type === 'Income') {
        const cur = incomeMap.get(acc.code) || { code: acc.code, name: acc.name, taxExempt: Boolean(acc.taxExempt), amount: 0 };
        cur.amount = round2(cur.amount + Number(line.credit || 0) - Number(line.debit || 0));
        incomeMap.set(acc.code, cur);
      } else if (acc.type === 'Expense') {
        const cur = expenseMap.get(acc.code) || { code: acc.code, name: acc.name, amount: 0 };
        cur.amount = round2(cur.amount + Number(line.debit || 0) - Number(line.credit || 0));
        expenseMap.set(acc.code, cur);
      }
    }
  }

  const income = Array.from(incomeMap.values()).filter((r) => r.amount !== 0).sort((a, b) => a.code.localeCompare(b.code));
  const expenses = Array.from(expenseMap.values()).filter((r) => r.amount !== 0).sort((a, b) => a.code.localeCompare(b.code));
  const totalIncome = round2(income.reduce((s, r) => s + r.amount, 0));
  const totalExpenses = round2(expenses.reduce((s, r) => s + r.amount, 0));
  const netSurplus = round2(totalIncome - totalExpenses);

  return { period: period || 'All Periods', income, expenses, totalIncome, totalExpenses, netSurplus };
}

export function computeBalanceSheet(accounts, vouchers, asOfPeriod = '') {
  const tb = computeTrialBalance(accounts, vouchers, asOfPeriod);
  const pnl = computeProfitAndLoss(accounts, vouchers, '');

  const assets = [];
  const liabilities = [];
  const equity = [];

  for (const row of tb.rows) {
    if (row.type === 'Asset') {
      const balance = round2(row.debit - row.credit);
      assets.push({ code: row.code, name: row.name, group: row.group, balance });
    } else if (row.type === 'Liability') {
      const balance = round2(row.credit - row.debit);
      liabilities.push({ code: row.code, name: row.name, group: row.group, balance });
    } else if (row.type === 'Equity') {
      const balance = round2(row.credit - row.debit);
      equity.push({ code: row.code, name: row.name, group: row.group, balance });
    }
  }

  if (pnl.netSurplus !== 0) {
    equity.push({ code: '3999', name: 'Current Period Surplus / (Deficit)', group: 'Surplus', balance: pnl.netSurplus });
  }

  const totalAssets = round2(assets.reduce((s, r) => s + r.balance, 0));
  const totalLiabilities = round2(liabilities.reduce((s, r) => s + r.balance, 0));
  const totalEquity = round2(equity.reduce((s, r) => s + r.balance, 0));

  return {
    assets,
    liabilities,
    equity,
    totalAssets,
    totalLiabilities,
    totalEquity,
    totalLiabilitiesAndEquity: round2(totalLiabilities + totalEquity),
    balanced: Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.05,
  };
}

function getPeriodVouchers(vouchers, period) {
  if (!period) return vouchers;
  return vouchers.filter((v) => String(v.period || String(v.date || '').slice(0, 7)) === period);
}

export function computeGstr1(school, vouchers, period) {
  const gstProfile = school?.gstProfile || {};
  const stateCode = String(gstProfile.stateCode || '01');
  const scoped = getPeriodVouchers(vouchers, period).filter(
    (v) => v.type === 'Receipt' || v.source === 'razorpay' || v.taxExempt === true || Number(v.taxableValue || 0) > 0
  );

  // Exclude vendor purchase bills from outward supplies
  const outward = scoped.filter((v) => v.source !== 'bill' && v.source !== 'bill_payment' && v.source !== 'payroll' && v.source !== 'depreciation');

  const b2b = [];
  const b2c = [];
  let exemptIntra = 0;
  let exemptInter = 0;
  const hsnMap = new Map();

  for (const v of outward) {
    const taxable = round2(v.taxableValue || 0);
    if (taxable <= 0) continue;
    const cgst = round2(v.cgst || 0);
    const sgst = round2(v.sgst || 0);
    const igst = round2(v.igst || 0);
    const rate = Number(v.gstRate || 0);
    const hsnSac = String(v.hsnSac || (v.taxExempt ? '9992' : '999293'));
    const pos = String(v.placeOfSupply || stateCode);
    const isExempt = Boolean(v.taxExempt) || rate === 0;
    const isInter = pos !== stateCode;

    if (isExempt) {
      if (isInter) exemptInter = round2(exemptInter + taxable);
      else exemptIntra = round2(exemptIntra + taxable);
    } else if (v.partyGstin) {
      b2b.push({
        invoiceNo: v.voucherNo,
        date: v.date,
        ctin: v.partyGstin,
        partyName: v.partyName || 'B2B Recipient',
        pos,
        taxableValue: taxable,
        gstRate: rate,
        cgst,
        sgst,
        igst,
        invoiceValue: round2(taxable + cgst + sgst + igst),
      });
    } else {
      b2c.push({
        invoiceNo: v.voucherNo,
        date: v.date,
        partyName: v.partyName || 'Walk-in / B2C',
        pos,
        taxableValue: taxable,
        gstRate: rate,
        cgst,
        sgst,
        igst,
        invoiceValue: round2(taxable + cgst + sgst + igst),
      });
    }

    const key = `${hsnSac}-${rate}`;
    const hRow = hsnMap.get(key) || {
      hsnSac,
      rate,
      exempt: isExempt,
      uqc: 'OTH',
      taxableValue: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      totalValue: 0,
    };
    hRow.taxableValue = round2(hRow.taxableValue + taxable);
    hRow.cgst = round2(hRow.cgst + cgst);
    hRow.sgst = round2(hRow.sgst + sgst);
    hRow.igst = round2(hRow.igst + igst);
    hRow.totalValue = round2(hRow.totalValue + taxable + cgst + sgst + igst);
    hsnMap.set(key, hRow);
  }

  return {
    gstin: gstProfile.gstin || '',
    fp: period ? `${period.slice(5, 7)}${period.slice(0, 4)}` : '',
    period: period || 'All Periods',
    b2b,
    b2c,
    table8Exempt: {
      intraStateExempt: exemptIntra,
      interStateExempt: exemptInter,
      totalExempt: round2(exemptIntra + exemptInter),
    },
    table12HsnSummary: Array.from(hsnMap.values()).sort((a, b) => a.hsnSac.localeCompare(b.hsnSac)),
    totals: {
      taxableSupplies: round2(
        b2b.reduce((s, r) => s + r.taxableValue, 0) + b2c.reduce((s, r) => s + r.taxableValue, 0)
      ),
      exemptSupplies: round2(exemptIntra + exemptInter),
      outputCgst: round2(b2b.reduce((s, r) => s + r.cgst, 0) + b2c.reduce((s, r) => s + r.cgst, 0)),
      outputSgst: round2(b2b.reduce((s, r) => s + r.sgst, 0) + b2c.reduce((s, r) => s + r.sgst, 0)),
      outputIgst: round2(b2b.reduce((s, r) => s + r.igst, 0) + b2c.reduce((s, r) => s + r.igst, 0)),
    },
  };
}

export function computeGstr3b(school, vouchers, bills, period) {
  const gstr1 = computeGstr1(school, vouchers, period);
  const scopedBills = period
    ? bills.filter((b) => String(b.invoiceDate || '').slice(0, 7) === period)
    : bills;

  const eligibleBills = scopedBills.filter((b) => b.itcEligible !== false);
  const eligibleCgst = round2(eligibleBills.reduce((s, b) => s + Number(b.cgst || 0), 0));
  const eligibleSgst = round2(eligibleBills.reduce((s, b) => s + Number(b.sgst || 0), 0));
  const eligibleIgst = round2(eligibleBills.reduce((s, b) => s + Number(b.igst || 0), 0));

  const commonBills = eligibleBills.filter((b) => b.isCommonInput);
  const commonCgst = round2(commonBills.reduce((s, b) => s + Number(b.cgst || 0), 0));
  const commonSgst = round2(commonBills.reduce((s, b) => s + Number(b.sgst || 0), 0));
  const commonIgst = round2(commonBills.reduce((s, b) => s + Number(b.igst || 0), 0));

  const taxableTurnover = gstr1.totals.taxableSupplies;
  const exemptTurnover = gstr1.totals.exemptSupplies;
  const totalTurnover = round2(taxableTurnover + exemptTurnover);

  // Rule 42/43: D1 reversal on common inputs = C2 * (Exempt Turnover / Total Turnover)
  const exemptRatio = totalTurnover > 0 ? exemptTurnover / totalTurnover : 0;
  const revCgst = round2(commonCgst * exemptRatio);
  const revSgst = round2(commonSgst * exemptRatio);
  const revIgst = round2(commonIgst * exemptRatio);

  const netItcCgst = round2(Math.max(0, eligibleCgst - revCgst));
  const netItcSgst = round2(Math.max(0, eligibleSgst - revSgst));
  const netItcIgst = round2(Math.max(0, eligibleIgst - revIgst));

  const netPayableCgst = round2(Math.max(0, gstr1.totals.outputCgst - netItcCgst));
  const netPayableSgst = round2(Math.max(0, gstr1.totals.outputSgst - netItcSgst));
  const netPayableIgst = round2(Math.max(0, gstr1.totals.outputIgst - netItcIgst));

  return {
    gstin: school?.gstProfile?.gstin || '',
    period: period || 'All Periods',
    table3_1: {
      a_taxable: {
        taxableValue: taxableTurnover,
        cgst: gstr1.totals.outputCgst,
        sgst: gstr1.totals.outputSgst,
        igst: gstr1.totals.outputIgst,
      },
      c_exempt: {
        taxableValue: exemptTurnover,
        cgst: 0,
        sgst: 0,
        igst: 0,
      },
    },
    table4: {
      a_itcAvailable: { cgst: eligibleCgst, sgst: eligibleSgst, igst: eligibleIgst },
      b_rule42Reversal: {
        exemptRatioPct: round2(exemptRatio * 100),
        commonInputs: { cgst: commonCgst, sgst: commonSgst, igst: commonIgst },
        cgst: revCgst,
        sgst: revSgst,
        igst: revIgst,
      },
      c_netItc: { cgst: netItcCgst, sgst: netItcSgst, igst: netItcIgst },
    },
    table6_netCashPayable: {
      cgst: netPayableCgst,
      sgst: netPayableSgst,
      igst: netPayableIgst,
      total: round2(netPayableCgst + netPayableSgst + netPayableIgst),
    },
    disclaimer:
      'Prepared from school books for offline GST portal review. Verify with your Chartered Accountant before filing GSTR-1 / GSTR-3B.',
  };
}

function normalizeInvoiceNo(val) {
  return String(val || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function reconcileGstr2b(gstr2bPayload, bills = []) {
  const rows2b = [];
  const b2bList = gstr2bPayload?.data?.b2b || gstr2bPayload?.b2b || [];
  if (Array.isArray(b2bList) && b2bList.length > 0) {
    for (const supplier of b2bList) {
      const ctin = String(supplier?.ctin || '').toUpperCase().trim();
      for (const inv of supplier?.inv || []) {
        let taxable = 0;
        let cgst = 0;
        let sgst = 0;
        let igst = 0;
        for (const it of inv?.items || []) {
          taxable += Number(it?.txval || 0);
          cgst += Number(it?.camt || 0);
          sgst += Number(it?.samt || 0);
          igst += Number(it?.iamt || 0);
        }
        rows2b.push({
          ctin,
          invoiceNo: String(inv?.inum || '').trim(),
          normNo: normalizeInvoiceNo(inv?.inum),
          date: String(inv?.idt || '').trim(),
          itcAvailable: String(inv?.itc_avl || 'Y').toUpperCase() !== 'N',
          taxable: round2(taxable),
          tax: round2(cgst + sgst + igst),
          cgst: round2(cgst),
          sgst: round2(sgst),
          igst: round2(igst),
          total: round2(inv?.val || taxable + cgst + sgst + igst),
        });
      }
    }
  } else if (Array.isArray(gstr2bPayload)) {
    for (const inv of gstr2bPayload) {
      const cgst = Number(inv?.cgst || 0);
      const sgst = Number(inv?.sgst || 0);
      const igst = Number(inv?.igst || 0);
      rows2b.push({
        ctin: String(inv?.ctin || inv?.gstin || '').toUpperCase().trim(),
        invoiceNo: String(inv?.inum || inv?.invoiceNo || '').trim(),
        normNo: normalizeInvoiceNo(inv?.inum || inv?.invoiceNo),
        date: String(inv?.idt || inv?.date || '').trim(),
        itcAvailable: inv?.itc_avl !== 'N' && inv?.itcAvailable !== false,
        taxable: round2(inv?.txval || inv?.taxable || 0),
        tax: round2(cgst + sgst + igst),
        cgst: round2(cgst),
        sgst: round2(sgst),
        igst: round2(igst),
        total: round2(inv?.val || inv?.total || Number(inv?.txval || inv?.taxable || 0) + cgst + sgst + igst),
      });
    }
  }

  const results = [];
  const matchedBillIds = new Set();

  for (const r2b of rows2b) {
    const match = bills.find((b) => {
      const bGstin = String(b.vendorGstin || '').toUpperCase().trim();
      const bNorm = normalizeInvoiceNo(b.invoiceNo);
      const sameNo = b.invoiceNo === r2b.invoiceNo || (bNorm && bNorm === r2b.normNo);
      return sameNo && (!r2b.ctin || !bGstin || bGstin === r2b.ctin);
    });

    if (!match) {
      results.push({
        status: 'Missing in Books',
        invoiceNo: r2b.invoiceNo,
        gstin: r2b.ctin,
        bookTotal: 0,
        portalTotal: r2b.total,
        bookTax: 0,
        portalTax: r2b.tax,
        diff: round2(-r2b.total),
      });
      continue;
    }

    matchedBillIds.add(match.id);
    const bookTax = round2(Number(match.cgst || 0) + Number(match.sgst || 0) + Number(match.igst || 0));
    const taxDiff = Math.abs(bookTax - r2b.tax);
    const totalDiff = Math.abs(Number(match.totalAmount || 0) - r2b.total);

    if (!r2b.itcAvailable) {
      results.push({
        status: 'Ineligible ITC',
        invoiceNo: match.invoiceNo,
        gstin: match.vendorGstin || r2b.ctin,
        vendorName: match.vendorName,
        bookTotal: round2(match.totalAmount),
        portalTotal: r2b.total,
        bookTax,
        portalTax: r2b.tax,
        diff: round2(Number(match.totalAmount) - r2b.total),
      });
    } else if (taxDiff <= 1 && totalDiff <= 2) {
      results.push({
        status: 'Matched',
        invoiceNo: match.invoiceNo,
        gstin: match.vendorGstin || r2b.ctin,
        vendorName: match.vendorName,
        bookTotal: round2(match.totalAmount),
        portalTotal: r2b.total,
        bookTax,
        portalTax: r2b.tax,
        diff: 0,
      });
    } else {
      results.push({
        status: 'Mismatch',
        invoiceNo: match.invoiceNo,
        gstin: match.vendorGstin || r2b.ctin,
        vendorName: match.vendorName,
        bookTotal: round2(match.totalAmount),
        portalTotal: r2b.total,
        bookTax,
        portalTax: r2b.tax,
        diff: round2(Number(match.totalAmount) - r2b.total),
      });
    }
  }

  for (const b of bills) {
    if (!matchedBillIds.has(b.id)) {
      const bookTax = round2(Number(b.cgst || 0) + Number(b.sgst || 0) + Number(b.igst || 0));
      results.push({
        status: 'Missing in 2B',
        invoiceNo: b.invoiceNo,
        gstin: b.vendorGstin || '',
        vendorName: b.vendorName,
        bookTotal: round2(b.totalAmount),
        portalTotal: 0,
        bookTax,
        portalTax: 0,
        diff: round2(b.totalAmount),
      });
    }
  }

  const summary = {
    matched: results.filter((r) => r.status === 'Matched').length,
    mismatch: results.filter((r) => r.status === 'Mismatch').length,
    missingIn2B: results.filter((r) => r.status === 'Missing in 2B').length,
    missingInBooks: results.filter((r) => r.status === 'Missing in Books').length,
    ineligible: results.filter((r) => r.status === 'Ineligible ITC').length,
    totalPortalEntries: rows2b.length,
    totalBookBills: bills.length,
  };

  return { summary, results };
}

export function computeAssetDepreciation(asset, months = 1) {
  const cost = Math.max(0, Number(asset.cost || 0));
  const salvage = Math.max(0, Number(asset.salvageValue || 0));
  const accum = Math.max(0, Number(asset.accumulatedDepreciation || 0));
  const nbv = Math.max(0, cost - accum);
  const maxDep = Math.max(0, nbv - salvage);
  if (maxDep <= 0) return 0;

  let raw = 0;
  if (asset.method === 'WDV') {
    const rate = Math.max(1, Math.min(80, Number(asset.wdvRatePct || 20))) / 100;
    raw = (nbv * rate * months) / 12;
  } else {
    const years = Math.max(1, Number(asset.usefulLifeYears || 5));
    raw = (((cost - salvage) / years) * months) / 12;
  }

  return round2(Math.min(raw, maxDep));
}
