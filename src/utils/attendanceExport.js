import { downloadSafeCsv } from './csv.js';

const SECTION_LABELS = {
  '10b': 'Class X-B',
  '11a': 'Class XI-A',
};

function sanitizeTabTitle(value) {
  const cleaned = String(value || 'Attendance')
    .replace(/[:\\/?*[\]]/g, '-')
    .trim();
  return (cleaned || 'Attendance').slice(0, 90);
}

function formatStatusLabel(status) {
  if (status === 'present') return 'Present';
  if (status === 'late') return 'Late';
  if (status === 'absent') return 'Absent';
  return String(status || 'Unmarked');
}

export function buildAttendanceExportData({
  school,
  sectionLabel,
  rollStudents = [],
  rollSubmitted = false,
  rollSubmittedAt = '',
  teacherName = '',
  dateStr: providedDateStr = '',
}) {
  const dateStr =
    providedDateStr && /^\d{4}-\d{2}-\d{2}$/.test(providedDateStr)
      ? providedDateStr
      : new Date().toISOString().slice(0, 10);
  const schoolName = school?.name || 'CampusCare School';
  const schoolSlug = school?.id || 'school';
  const shortSchool = school?.shortName || schoolName;
  const cleanSection = sectionLabel || 'Assigned Classes';
  const sectionSlug = cleanSection.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'roll';
  const rollState = rollSubmitted
    ? rollSubmittedAt
      ? `Submitted (${rollSubmittedAt})`
      : 'Submitted'
    : 'Draft';

  const presentCount = rollStudents.filter((s) => s.status === 'present').length;
  const lateCount = rollStudents.filter((s) => s.status === 'late').length;
  const absentCount = rollStudents.filter((s) => s.status === 'absent').length;

  const headers = [
    'Date',
    'School',
    'Class Section',
    'Student Name',
    'Roll / Gate Detail',
    'Check-In Time',
    'Status',
    'Roll State',
  ];

  const rows = rollStudents.map((student) => [
    dateStr,
    schoolName,
    SECTION_LABELS[student.section] || cleanSection,
    student.name || '',
    student.code || '',
    student.gateDetail || '',
    formatStatusLabel(student.status),
    rollState,
  ]);

  return {
    dateStr,
    schoolName,
    sectionLabel: cleanSection,
    teacherName: teacherName || '',
    rollState,
    filename: `${schoolSlug}-${sectionSlug}-attendance-${dateStr}.csv`,
    sheetTitle: `${shortSchool} - ${cleanSection} Attendance - ${dateStr}`,
    tabTitle: sanitizeTabTitle(`${cleanSection} ${dateStr}`),
    headers,
    rows,
    summary: {
      total: rollStudents.length,
      present: presentCount,
      late: lateCount,
      absent: absentCount,
    },
  };
}

export function exportAttendanceCsv(payload) {
  return downloadSafeCsv(payload.filename, payload.headers, payload.rows);
}

export async function createAttendanceGoogleSheet({ accessToken, payload }) {
  if (!accessToken) {
    const err = new Error('Please sign in with Google first to export to Google Sheets.');
    err.status = 401;
    throw err;
  }

  const authHeaders = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  // 1. Create a brand new spreadsheet scoped to this attendance roll
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      properties: {
        title: payload.sheetTitle,
      },
      sheets: [
        {
          properties: {
            title: payload.tabTitle,
            gridProperties: {
              frozenRowCount: 4,
            },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    const body = await createRes.json().catch(() => ({}));
    const apiErr = body?.error || {};
    const apiMsg = String(apiErr.message || '').trim();
    const reasons = [
      ...(Array.isArray(apiErr.errors) ? apiErr.errors.map((e) => e.reason) : []),
      ...(Array.isArray(apiErr.details) ? apiErr.details.map((d) => d.reason) : []),
    ].filter(Boolean);

    if (createRes.status === 401) {
      const err = new Error('Your Google session expired. Please sign in with Google again.');
      err.status = 401;
      err.needsReauth = true;
      throw err;
    }

    if (
      reasons.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') ||
      reasons.includes('insufficientPermissions') ||
      /insufficient.*scope|insufficient.*permission/i.test(apiMsg)
    ) {
      const err = new Error(
        'Google Sheets permission was not granted for this sign-in. Click "Sign in with Google" below and make sure to check the Google Sheets permission box.'
      );
      err.status = 403;
      err.needsReauth = true;
      err.reason = 'insufficient_scope';
      throw err;
    }

    if (
      reasons.includes('SERVICE_DISABLED') ||
      reasons.includes('accessNotConfigured') ||
      /has not been used in project|is disabled/i.test(apiMsg)
    ) {
      const err = new Error(
        `Google Sheets API is not enabled on the Google Cloud project yet. Enable "Google Sheets API" in Google Cloud Console and retry. (${apiMsg || 'SERVICE_DISABLED'})`
      );
      err.status = 403;
      err.reason = 'service_disabled';
      throw err;
    }

    const err = new Error(
      apiMsg || `Could not create the Google Sheet (HTTP ${createRes.status}).`
    );
    err.status = createRes.status;
    throw err;
  }

  const created = await createRes.json();
  const spreadsheetId = created.spreadsheetId;
  const spreadsheetUrl = created.spreadsheetUrl;
  const actualSheetMeta = created.sheets?.[0]?.properties;
  const actualSheetTitle = actualSheetMeta?.title || payload.tabTitle;
  const actualSheetId = actualSheetMeta?.sheetId ?? 0;

  // 2. Write summary metadata + header row + student rows using RAW to prevent formula injection
  const values = [
    [`${payload.schoolName} — Attendance Roll`, '', '', '', '', '', '', ''],
    [
      `Class: ${payload.sectionLabel}`,
      `Date: ${payload.dateStr}`,
      payload.teacherName ? `Teacher: ${payload.teacherName}` : '',
      `Total: ${payload.summary.total}`,
      `Present: ${payload.summary.present}`,
      `Late: ${payload.summary.late}`,
      `Absent: ${payload.summary.absent}`,
      `Status: ${payload.rollState}`,
    ],
    [],
    payload.headers,
    ...payload.rows,
  ];

  const escapedTab = `'${actualSheetTitle.replace(/'/g, "''")}'`;
  const range = `${escapedTab}!A1:H${values.length}`;

  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        range,
        majorDimension: 'ROWS',
        values,
      }),
    }
  );

  if (!updateRes.ok) {
    const body = await updateRes.json().catch(() => ({}));
    const err = new Error(
      body?.error?.message || 'Spreadsheet was created, but writing attendance rows failed.'
    );
    err.status = updateRes.status;
    throw err;
  }

  // 3. Apply clean presentation formatting (best-effort)
  try {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          requests: [
            {
              repeatCell: {
                range: {
                  sheetId: actualSheetId,
                  startRowIndex: 0,
                  endRowIndex: 1,
                  startColumnIndex: 0,
                  endColumnIndex: 8,
                },
                cell: {
                  userEnteredFormat: {
                    textFormat: { bold: true, fontSize: 12 },
                  },
                },
                fields: 'userEnteredFormat.textFormat',
              },
            },
            {
              repeatCell: {
                range: {
                  sheetId: actualSheetId,
                  startRowIndex: 3,
                  endRowIndex: 4,
                  startColumnIndex: 0,
                  endColumnIndex: 8,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 0.11, green: 0.31, blue: 0.25 },
                    textFormat: {
                      bold: true,
                      foregroundColor: { red: 1, green: 1, blue: 1 },
                    },
                  },
                },
                fields: 'userEnteredFormat(backgroundColor,textFormat)',
              },
            },
            {
              autoResizeDimensions: {
                dimensions: {
                  sheetId: actualSheetId,
                  dimension: 'COLUMNS',
                  startIndex: 0,
                  endIndex: 8,
                },
              },
            },
          ],
        }),
      }
    );
  } catch {
    // non-fatal formatting failure
  }

  return {
    spreadsheetId,
    spreadsheetUrl,
    title: payload.sheetTitle,
    rowCount: payload.rows.length,
  };
}
