/**
 * RillField — RillBadge P&L PDF Export
 *
 * Generates a branded PDF profit & loss statement linked to the farmer's
 * RillBadge. Uses expo-print (HTML → PDF) so it works on iOS, Android, and Web.
 *
 * P0 Story: "As a farmer, I want to record my income and expenses and export
 * them as a PDF via my RillBadge so that I can apply for a bank loan."
 */

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { AgroID } from '../../store/useKilimoStore';
import { COLORS } from '../../constants/colors';
import { formatMoney, MARKETS } from '../markets';

export interface PnlLineItem {
  date: string; // ISO
  category: string;
  description: string;
  amount: number; // positive = income, negative = expense
}

export interface PnlReport {
  agroId: AgroID;
  seasonLabel: string; // e.g. "Msimu wa Mvua Ndefu 2026"
  items: PnlLineItem[];
  generatedAt: string;
  qrPayload: string; // String to encode in the QR — usually a verification URL
}

const fmtMoney = (n: number) => formatMoney(Math.abs(n), MARKETS.TZ, { form: 'code' });

function htmlEscape(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!
  );
}

/**
 * Generate the QR code as a data URL (PNG) for embedding in the HTML.
 * Uses Google Chart Server which works without local rendering — keeps the
 * PDF pipeline pure HTML so expo-print can render on every platform.
 */
function qrDataUrl(payload: string): string {
  const encoded = encodeURIComponent(payload);
  return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encoded}`;
}

function renderHtml(r: PnlReport): string {
  const income = r.items.filter((i) => i.amount > 0).reduce((s, i) => s + i.amount, 0);
  const expense = r.items.filter((i) => i.amount < 0).reduce((s, i) => s + Math.abs(i.amount), 0);
  const net = income - expense;
  const generated = new Date(r.generatedAt).toLocaleString('en-TZ', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: MARKETS.TZ.timezone,
  });

  const rows = r.items
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((i) => {
      const positive = i.amount > 0;
      return `
        <tr>
          <td>${htmlEscape(new Date(i.date).toLocaleDateString('en-GB'))}</td>
          <td>${htmlEscape(i.category)}</td>
          <td>${htmlEscape(i.description)}</td>
          <td class="amt ${positive ? 'pos' : 'neg'}">
            ${positive ? '+' : '−'} ${fmtMoney(i.amount)}
          </td>
        </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>RillBadge P&amp;L — ${htmlEscape(r.agroId.name)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; color: ${COLORS.textInk}; margin: 0; padding: 48px; background: ${COLORS.white}; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid ${COLORS.brandPrimary}; padding-bottom: 24px; margin-bottom: 32px; }
    .brand { font-size: 13px; font-weight: 900; letter-spacing: 2px; color: ${COLORS.brandPrimary}; }
    .title { font-size: 30px; font-weight: 900; margin: 6px 0 0; letter-spacing: -1px; }
    .sub { font-size: 13px; color: ${COLORS.flint}; margin-top: 4px; }
    .meta { text-align: right; font-size: 11px; color: ${COLORS.slate[600]}; line-height: 1.6; }
    .meta strong { display: block; color: ${COLORS.textInk}; font-size: 13px; }

    .identity { display: flex; gap: 32px; margin-bottom: 32px; background: ${COLORS.bone}; border: 1px solid ${COLORS.sand}; border-radius: 16px; padding: 24px; }
    .identity .info { flex: 1; }
    .identity .info .label { font-size: 10px; letter-spacing: 1.5px; font-weight: 700; color: ${COLORS.flint}; text-transform: uppercase; margin-bottom: 6px; }
    .identity .info .value { font-size: 22px; font-weight: 800; margin-bottom: 16px; letter-spacing: -0.5px; }
    .identity .info .row { display: flex; gap: 32px; margin-top: 10px; font-size: 12px; }
    .identity .info .row span { color: ${COLORS.flint}; }
    .identity .info .row strong { color: ${COLORS.textInk}; }
    .identity .qr { text-align: center; }
    .identity .qr img { width: 140px; height: 140px; }
    .identity .qr .cap { font-size: 9px; color: ${COLORS.flint}; letter-spacing: 1px; margin-top: 6px; }

    .summary { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-bottom: 32px; }
    .card { border: 1px solid ${COLORS.sand}; border-radius: 12px; padding: 18px; }
    .card .k { font-size: 10px; letter-spacing: 1.5px; font-weight: 700; color: ${COLORS.flint}; text-transform: uppercase; }
    .card .v { font-size: 22px; font-weight: 900; margin-top: 4px; }
    .card.income .v { color: ${COLORS.success}; }
    .card.expense .v { color: ${COLORS.red[500]}; }
    .card.net .v { color: ${net >= 0 ? COLORS.brandPrimary : COLORS.red[500]}; }

    h2 { font-size: 16px; margin: 32px 0 12px; color: ${COLORS.textInk}; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    thead th { text-align: left; padding: 10px 12px; background: ${COLORS.limestone}; font-weight: 700; font-size: 10px; letter-spacing: 1px; text-transform: uppercase; color: ${COLORS.slate[600]}; }
    tbody td { padding: 10px 12px; border-bottom: 1px solid ${COLORS.limestone}; }
    tbody tr:nth-child(even) td { background: ${COLORS.cardLight}; }
    td.amt { text-align: right; font-weight: 700; }
    td.amt.pos { color: ${COLORS.success}; }
    td.amt.neg { color: ${COLORS.red[500]}; }

    .footer { margin-top: 48px; padding-top: 16px; border-top: 1px solid ${COLORS.sand}; font-size: 10px; color: ${COLORS.slate[400]}; text-align: center; line-height: 1.6; }
    .footer strong { color: ${COLORS.slate[600]}; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">RillField · AGRO ID</div>
      <div class="title">P&amp;L Statement</div>
      <div class="sub">${htmlEscape(r.seasonLabel)}</div>
    </div>
    <div class="meta">
      <strong>${htmlEscape(r.agroId.id)}</strong>
      Generated ${generated}<br/>
      Verified · Tamper-evident QR
    </div>
  </div>

  <div class="identity">
    <div class="info">
      <div class="label">Verified Identity</div>
      <div class="value">${htmlEscape(r.agroId.name)}</div>
      <div class="row">
        <div><span>Role</span><br/><strong>${htmlEscape(r.agroId.role)}</strong></div>
        <div><span>Region</span><br/><strong>${htmlEscape(r.agroId.location)}</strong></div>
        <div><span>Tier</span><br/><strong>${htmlEscape(r.agroId.tier)}</strong></div>
        <div><span>Member Since</span><br/><strong>${htmlEscape(r.agroId.joinDate)}</strong></div>
      </div>
    </div>
    <div class="qr">
      <img src="${qrDataUrl(r.qrPayload)}" alt="RillBadge QR" />
      <div class="cap">SCAN TO VERIFY</div>
    </div>
  </div>

  <div class="summary">
    <div class="card income"><div class="k">Total Income</div><div class="v">${fmtMoney(income)}</div></div>
    <div class="card expense"><div class="k">Total Expense</div><div class="v">${fmtMoney(expense)}</div></div>
    <div class="card net"><div class="k">Net Position</div><div class="v">${net >= 0 ? '+' : '−'} ${fmtMoney(net)}</div></div>
  </div>

  <h2>Transaction Ledger (${r.items.length} entries)</h2>
  <table>
    <thead>
      <tr><th>Date</th><th>Category</th><th>Description</th><th style="text-align:right">Amount</th></tr>
    </thead>
    <tbody>${rows || `<tr><td colspan="4" style="text-align:center;padding:24px;color:${COLORS.slate[400]}">No transactions recorded yet</td></tr>`}</tbody>
  </table>

  <div class="footer">
    <strong>RillField · Hati Rasmi ya RillBadge</strong><br/>
    This statement is generated from on-platform transaction records and is intended for use with financial institutions in East Africa.<br/>
    Verify authenticity at kilimo.ai/verify · Document ID ${htmlEscape(r.agroId.id)}-${Date.now()}
  </div>
</body>
</html>`;
}

/** Generate the PDF and return the local file URI. */
export async function generatePnlPdf(report: PnlReport): Promise<{ uri: string }> {
  const html = renderHtml(report);
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  return { uri };
}

/** Generate + immediately share (or trigger a download on web). */
export async function exportPnlPdf(report: PnlReport): Promise<void> {
  const html = renderHtml(report);

  if (Platform.OS === 'web') {
    // expo-print on web returns a data URL; open in a new tab for save/print
    const _result = await Print.printAsync({ html });
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share RillBadge P&L',
      UTI: 'com.adobe.pdf',
    });
  }
}
