import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { csvCell, escapeHtml, formatINR } from './format';

export async function shareCsvFile(filename, headers, rows) {
  const safeName = String(filename || 'campuscare-export.csv').replace(/[^a-zA-Z0-9._-]/g, '_');
  const headerLine = headers.map(csvCell).join(',');
  const bodyLines = rows.map((row) => row.map(csvCell).join(','));
  const csvContent = `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
  const file = new File(Paths.cache, safeName);

  if (file.exists) {
    file.delete();
  }
  file.create();
  await file.write(csvContent);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('File sharing is not available on this device.');
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    dialogTitle: `Share ${safeName}`,
    UTI: 'public.comma-separated-values-text',
  });
}

export async function shareFeeReceiptPdf(invoice, school) {
  const schoolName = escapeHtml(school?.name || 'CampusCare School');
  const schoolSub = escapeHtml(`${school?.board || 'CBSE'} · ${school?.district || ''}`);
  const isPending = String(invoice?.status || '') === 'Pending Verification';
  const suffix = String(invoice?.invoiceCode || invoice?.id || '')
    .replace(/[^0-9]/g, '')
    .slice(-4) || '0000';
  const ackNo = `ACK-${(school?.code || 'SC').toUpperCase()}-${suffix}`;
  const submittedLabel = invoice?.submittedAt
    ? new Date(invoice.submittedAt).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '—';
  const brandColor = /^#[0-9A-Fa-f]{6}$/.test(school?.branding?.primaryColor || '')
    ? school.branding.primaryColor
    : '#143C33';
  const rawLogo = school?.branding?.logoUrl || '';
  const hasRasterLogo = /^(https:\/\/|data:image\/(png|jpeg|jpg|webp);base64,)/i.test(rawLogo);
  const logoShapeRadius = school?.branding?.logoShape === 'circle' ? '999px' : '10px';
  const logoFit = school?.branding?.logoFit === 'cover' ? 'cover' : 'contain';
  const logoHtml = hasRasterLogo
    ? `<img src="${escapeHtml(rawLogo)}" alt="" style="width:44px;height:44px;border-radius:${logoShapeRadius};object-fit:${logoFit};border:1px solid #D5D1C7;background:#fff;padding:2px;margin-right:12px;" />`
    : '';
  const docTitle = isPending ? 'Provisional Payment Acknowledgment' : 'Official Fee Receipt';
  const badgeBg = isPending ? '#FEF3C7' : '#CCFBF1';
  const badgeColor = isPending ? '#92400E' : '#134E4A';
  const html = `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: -apple-system, Roboto, sans-serif; color: #1A1C1A; padding: 28px; }
          .box { border: 1px solid #D5D1C7; border-radius: 14px; padding: 24px; }
          .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${brandColor}; padding-bottom: 14px; margin-bottom: 18px; }
          .head-left { display: flex; align-items: center; }
          .brand { font-size: 20px; font-weight: 700; color: ${brandColor}; }
          .muted { font-size: 12px; color: #4B4E4A; }
          .notice { background: #FEF3C7; color: #92400E; border-radius: 8px; padding: 10px 12px; font-size: 12px; margin-bottom: 14px; }
          .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #EDE9E0; font-size: 14px; }
          .total { font-size: 18px; font-weight: 700; color: ${brandColor}; padding-top: 14px; display: flex; justify-content: space-between; }
          .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: ${badgeBg}; color: ${badgeColor}; font-size: 12px; font-weight: 600; }
        </style>
      </head>
      <body>
        <div class="box">
          <div class="head">
            <div class="head-left">
              ${logoHtml}
              <div>
                <div class="brand">${schoolName}</div>
                <div class="muted">${schoolSub} · ${escapeHtml(docTitle)}</div>
              </div>
            </div>
            <div style="text-align:right">
              <div class="badge">${escapeHtml(invoice?.status || 'Due')}</div>
              <div class="muted" style="margin-top:6px">${escapeHtml(invoice?.invoiceCode || '')}</div>
            </div>
          </div>
          ${
            isPending
              ? '<div class="notice"><strong>NOT A FINAL RECEIPT:</strong> Your payment reference has been received and is awaiting Accounts Desk bank verification. Your official RCP receipt will be issued once approved.</div>'
              : ''
          }
          <div class="row"><span>Student</span><strong>${escapeHtml(invoice?.studentName || '')}</strong></div>
          <div class="row"><span>Student ID</span><span>${escapeHtml(invoice?.studentId || '—')}</span></div>
          <div class="row"><span>Fee Head</span><span>${escapeHtml(invoice?.feeHead || 'Tuition Fee')}</span></div>
          <div class="row"><span>${isPending ? 'Submitted At' : 'Due Date'}</span><span>${escapeHtml(isPending ? submittedLabel : invoice?.dueDate || '—')}</span></div>
          <div class="row"><span>Payment Mode</span><span>${escapeHtml(invoice?.paymentMode || (isPending ? 'UPI / Bank' : '—'))}</span></div>
          <div class="row"><span>UTR / Ref</span><span>${escapeHtml(invoice?.paymentRef || '—')}</span></div>
          <div class="row"><span>${isPending ? 'Acknowledgment No' : 'Receipt No'}</span><span>${escapeHtml(isPending ? ackNo : invoice?.receiptNo || '—')}</span></div>
          <div class="total"><span>${isPending ? 'Amount Submitted' : 'Total Amount'}</span><span>${escapeHtml(formatINR(invoice?.amount))}</span></div>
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
    dialogTitle: isPending ? 'Share Provisional Acknowledgment PDF' : 'Share Fee Receipt PDF',
    UTI: 'com.adobe.pdf',
  });
  return uri;
}
