import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { csvCell, escapeHtml, formatINR } from './format';

export async function shareCsvFile(filename, headers, rows) {
  const safeName = String(filename || 'campuscare-export.csv').replace(/[^a-zA-Z0-9._-]/g, '_');
  const headerLine = headers.map(csvCell).join(',');
  const bodyLines = rows.map((row) => row.map(csvCell).join(','));
  const csvContent = `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
  const fileUri = `${FileSystem.cacheDirectory}${safeName}`;

  await FileSystem.writeAsStringAsync(fileUri, csvContent, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('File sharing is not available on this device.');
  }

  await Sharing.shareAsync(fileUri, {
    mimeType: 'text/csv',
    dialogTitle: `Share ${safeName}`,
    UTI: 'public.comma-separated-values-text',
  });
}

export async function shareFeeReceiptPdf(invoice, school) {
  const schoolName = escapeHtml(school?.name || 'CampusCare School');
  const schoolSub = escapeHtml(`${school?.board || 'CBSE'} · ${school?.district || ''}`);
  const html = `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: -apple-system, Roboto, sans-serif; color: #1A1C1A; padding: 28px; }
          .box { border: 1px solid #D5D1C7; border-radius: 14px; padding: 24px; }
          .head { display: flex; justify-content: space-between; border-bottom: 1px solid #D5D1C7; padding-bottom: 14px; margin-bottom: 18px; }
          .brand { font-size: 20px; font-weight: 700; color: #143C33; }
          .muted { font-size: 12px; color: #4B4E4A; }
          .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #EDE9E0; font-size: 14px; }
          .total { font-size: 18px; font-weight: 700; color: #143C33; padding-top: 14px; display: flex; justify-content: space-between; }
          .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #CCFBF1; color: #134E4A; font-size: 12px; font-weight: 600; }
        </style>
      </head>
      <body>
        <div class="box">
          <div class="head">
            <div>
              <div class="brand">${schoolName}</div>
              <div class="muted">${schoolSub}</div>
            </div>
            <div style="text-align:right">
              <div class="badge">${escapeHtml(invoice?.status || 'Due')}</div>
              <div class="muted" style="margin-top:6px">${escapeHtml(invoice?.invoiceCode || '')}</div>
            </div>
          </div>
          <div class="row"><span>Student</span><strong>${escapeHtml(invoice?.studentName || '')}</strong></div>
          <div class="row"><span>Student ID</span><span>${escapeHtml(invoice?.studentId || '—')}</span></div>
          <div class="row"><span>Fee Head</span><span>${escapeHtml(invoice?.feeHead || 'Tuition Fee')}</span></div>
          <div class="row"><span>Due Date</span><span>${escapeHtml(invoice?.dueDate || '—')}</span></div>
          <div class="row"><span>Payment Mode</span><span>${escapeHtml(invoice?.paymentMode || '—')}</span></div>
          <div class="row"><span>UTR / Ref</span><span>${escapeHtml(invoice?.paymentRef || '—')}</span></div>
          <div class="row"><span>Receipt No</span><span>${escapeHtml(invoice?.receiptNo || '—')}</span></div>
          <div class="total"><span>Total Amount</span><span>${escapeHtml(formatINR(invoice?.amount))}</span></div>
        </div>
      </body>
    </html>
  `;

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    return uri;
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: 'Share Fee Receipt PDF',
    UTI: 'com.adobe.pdf',
  });
  return uri;
}
