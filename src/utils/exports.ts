import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BusinessProfile } from '../types/domain';
import { formatDateTime } from './format';

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number)[][]
) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const colWidths = headers.map((h, i) => {
    const maxLen = Math.max(
      h.length,
      ...rows.slice(0, 100).map((r) => String(r[i] ?? '').length)
    );
    return { wch: Math.min(Math.max(maxLen + 3, 12), 40) };
  });
  ws['!cols'] = colWidths;
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToPdf(opts: {
  filename: string;
  title: string;
  subtitle?: string;
  businessProfile: BusinessProfile;
  headers: string[];
  rows: (string | number)[][];
  summaryLines?: { label: string; value: string }[];
  landscape?: boolean;
}) {
  const doc = new jsPDF({
    orientation: opts.landscape ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band (Navy)
  doc.setFillColor(17, 28, 50);
  doc.rect(0, 0, pageWidth, 64, 'F');
  // Terracotta accent bar
  doc.setFillColor(194, 89, 63);
  doc.rect(0, 64, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('LEO CeramicFlow', 36, 30);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${opts.businessProfile.companyName} • ${opts.businessProfile.city}, ${opts.businessProfile.state}`,
    36,
    47
  );

  doc.setFontSize(9);
  doc.text(`Generated: ${formatDateTime(new Date().toISOString())}`, pageWidth - 36, 30, {
    align: 'right',
  });
  doc.text('Demo Record Export • Powered by Legendary One', pageWidth - 36, 47, {
    align: 'right',
  });

  // Title section
  doc.setTextColor(20, 33, 61);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(opts.title, 36, 94);

  let yPos = 110;
  if (opts.subtitle) {
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(78, 93, 115);
    doc.text(opts.subtitle, 36, yPos);
    yPos += 14;
  }

  if (opts.summaryLines && opts.summaryLines.length > 0) {
    doc.setFillColor(248, 246, 242);
    doc.setDrawColor(229, 223, 213);
    const boxH = 18 * Math.ceil(opts.summaryLines.length / 2) + 12;
    doc.roundedRect(36, yPos, pageWidth - 72, boxH, 4, 4, 'FD');
    doc.setFontSize(8.5);
    opts.summaryLines.forEach((line, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = col === 0 ? 48 : pageWidth / 2 + 12;
      const y = yPos + 16 + row * 17;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(20, 33, 61);
      doc.text(`${line.label}:`, x, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(78, 93, 115);
      doc.text(line.value, x + 115, y);
    });
    yPos += boxH + 14;
  }

  autoTable(doc, {
    startY: yPos,
    head: [opts.headers],
    body: opts.rows.map((r) => r.map((c) => String(c ?? ''))),
    margin: { left: 36, right: 36 },
    styles: {
      fontSize: 8,
      cellPadding: 4.5,
      textColor: [20, 33, 61],
      lineColor: [229, 223, 213],
      lineWidth: 0.4,
    },
    headStyles: {
      fillColor: [24, 39, 69],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [250, 248, 245],
    },
    didDrawPage: (data) => {
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(120, 131, 150);
      doc.text(
        'Demonstration data only — Powered by Legendary One (legendaryone.in) | Not a safety/compliance certificate',
        36,
        pageHeight - 20
      );
      doc.text(`Page ${data.pageNumber}`, pageWidth - 36, pageHeight - 20, { align: 'right' });
    },
  });

  doc.save(opts.filename.endsWith('.pdf') ? opts.filename : `${opts.filename}.pdf`);
}

export function downloadJsonFile(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, filename.endsWith('.json') ? filename : `${filename}.json`);
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
