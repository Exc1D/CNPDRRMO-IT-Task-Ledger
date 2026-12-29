import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  formatDisplayDate,
  formatMonthLabel,
  type ExportTaskRow,
  type MonthSummary,
} from '../types/task';

const LOGO_URL = '/assets/aistudio/CNPDRRMO_Logo_4fb8479c.png';
const LOGO_ASPECT_RATIO = 1394 / 1145; // Natural dimensions of attached CNPDRRMO logo

export interface ExportMeta {
  scopeTitle: string; // e.g., "December 2026" or "All Months"
  filenameBase: string; // e.g., "it-log-book-2026-12"
  filterSummary: string; // e.g., "Status: All · Search: none"
  historyRowsCount: number;
}

function escapeCSVField(value: string): string {
  const normalized = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const response = await fetch(LOGO_URL);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function exportTasksToCSV(rows: ExportTaskRow[], meta: ExportMeta): void {
  const headers = ['Date', 'Month', 'Record', 'Name', 'Task', 'Status', 'Remarks / Notes'];
  const csvRows = rows.map((item) => [
    escapeCSVField(item.date),
    escapeCSVField(formatMonthLabel(item.monthKey)),
    escapeCSVField(item.recordLabel),
    escapeCSVField(item.name),
    escapeCSVField(item.task),
    escapeCSVField(item.status),
    escapeCSVField(item.notes),
  ]);

  // UTF-8 BOM guarantees Excel opens accented characters properly
  const titleLine = escapeCSVField(`IT Log Book — ${meta.scopeTitle} Report`);
  const csvContent =
    '\uFEFF' +
    [
      titleLine,
      escapeCSVField(meta.filterSummary),
      '',
      headers.join(','),
      ...csvRows.map((r) => r.join(',')),
    ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${meta.filenameBase}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportTasksToPDF(
  rows: ExportTaskRow[],
  summary: MonthSummary,
  meta: ExportMeta,
): Promise<void> {
  const logoDataUrl = await loadLogoDataUrl();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 36;
  const contentWidth = pageWidth - marginX * 2;

  // Branded crisp slate header bar
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 92, 'F');

  // Subtle blue accent rule at bottom of header bar
  doc.setFillColor(29, 78, 216); // blue-700
  doc.rect(0, 92, pageWidth, 3, 'F');

  // Optional embedded CNPDRRMO logo on crisp white rounded plate
  let titleOffsetX = marginX;
  if (logoDataUrl) {
    const plateH = 60;
    const plateW = Math.round(plateH * LOGO_ASPECT_RATIO) + 10;
    const plateX = marginX;
    const plateY = 16;

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(plateX, plateY, plateW, plateH, 6, 6, 'F');

    const imgH = 52;
    const imgW = imgH * LOGO_ASPECT_RATIO;
    const imgX = plateX + (plateW - imgW) / 2;
    const imgY = plateY + (plateH - imgH) / 2;
    doc.addImage(logoDataUrl, 'PNG', imgX, imgY, imgW, imgH);

    titleOffsetX = plateX + plateW + 14;
  }

  // Brand mark
  doc.setTextColor(148, 163, 184); // slate-400
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('IT LOG BOOK', titleOffsetX, 35);

  // Report title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18.5);
  doc.text(`${meta.scopeTitle} Report`, titleOffsetX, 58);

  // Subtle subtitle under title
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Camarines Norte PDRRMO', titleOffsetX, 72);

  // Subtitle metadata on header right
  const generatedAt = new Date().toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  doc.setTextColor(203, 213, 225); // slate-300
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Generated ${generatedAt}`, pageWidth - marginX, 35, { align: 'right' });
  const rowCountLabel =
    meta.historyRowsCount > 0
      ? `${summary.total} ${summary.total === 1 ? 'task' : 'tasks'} (${rows.length} rows incl. history)`
      : `${summary.total} ${summary.total === 1 ? 'entry' : 'entries'}`;
  doc.text(rowCountLabel, pageWidth - marginX, 50, { align: 'right' });

  // Applied filter scope line
  doc.setTextColor(71, 85, 105); // slate-600
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(meta.filterSummary, marginX, 117);

  // 4-column Summary KPI strip (reflects current task statuses)
  const kpiTop = 130;
  const kpiHeight = 56;
  const gap = 10;
  const cardWidth = (contentWidth - gap * 3) / 4;

  const kpis = [
    { label: 'ACTIVE TASKS', value: String(summary.total), color: [15, 23, 42] as [number, number, number] },
    { label: 'DONE', value: String(summary.done), color: [21, 128, 61] as [number, number, number] },
    { label: 'IN PROGRESS', value: String(summary.inProgress), color: [180, 83, 9] as [number, number, number] },
    { label: 'PENDING', value: String(summary.pending), color: [71, 85, 105] as [number, number, number] },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (cardWidth + gap);
    doc.setFillColor(248, 250, 252); // slate-50
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.setLineWidth(0.75);
    doc.roundedRect(x, kpiTop, cardWidth, kpiHeight, 5, 5, 'FD');

    doc.setTextColor(100, 116, 139); // slate-500
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(kpi.label, x + 12, kpiTop + 18);

    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(kpi.value, x + 12, kpiTop + 42);
  });

  // Slim completion bar below KPIs
  const barTop = kpiTop + kpiHeight + 16;
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Completion Rate', marginX, barTop);
  doc.setTextColor(15, 23, 42);
  doc.text(`${summary.completionRate}%`, pageWidth - marginX, barTop, { align: 'right' });

  doc.setFillColor(226, 232, 240);
  doc.roundedRect(marginX, barTop + 6, contentWidth, 5, 2.5, 2.5, 'F');
  if (summary.completionRate > 0) {
    doc.setFillColor(
      summary.completionRate === 100 ? 21 : 29,
      summary.completionRate === 100 ? 128 : 78,
      summary.completionRate === 100 ? 61 : 216,
    );
    doc.roundedRect(
      marginX,
      barTop + 6,
      Math.max(5, (contentWidth * summary.completionRate) / 100),
      5,
      2.5,
      2.5,
      'F',
    );
  }

  // Chronological entries + history table
  const tableBody = rows.map((item) => [
    formatDisplayDate(item.date),
    item.recordLabel,
    item.name,
    item.task,
    item.status,
    item.notes || '—',
  ]);

  autoTable(doc, {
    startY: barTop + 26,
    margin: { left: marginX, right: marginX, bottom: 48 },
    head: [['Date', 'Record', 'Name', 'Task', 'Status', 'Remarks / Notes']],
    body: tableBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      cellPadding: { top: 6.5, right: 6.5, bottom: 6.5, left: 6.5 },
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249], // slate-100
      textColor: [51, 65, 85], // slate-700
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'left',
      lineColor: [203, 213, 225],
      lineWidth: 0.75,
    },
    alternateRowStyles: {
      fillColor: [252, 253, 254],
    },
    columnStyles: {
      0: { cellWidth: 62 },
      1: { cellWidth: 58, fontStyle: 'bold' },
      2: { cellWidth: 74, fontStyle: 'bold' },
      3: { cellWidth: 148 },
      4: { cellWidth: 56, fontStyle: 'bold' },
      5: { cellWidth: contentWidth - (62 + 58 + 74 + 148 + 56), textColor: [71, 85, 105] },
    },
    didParseCell(hookData) {
      if (hookData.section !== 'body') return;
      const rowData = rows[hookData.row.index];
      const isHistorical = rowData && !rowData.isCurrent;

      // Subdued tint for archived previous snapshot rows
      if (isHistorical) {
        hookData.cell.styles.fillColor = [248, 250, 252];
        hookData.cell.styles.textColor = [100, 116, 139];
      }

      if (hookData.column.index === 1) {
        if (rowData?.recordLabel === 'Current') {
          hookData.cell.styles.textColor = [29, 78, 216];
        } else if (isHistorical) {
          hookData.cell.styles.textColor = [100, 116, 139];
        } else {
          hookData.cell.styles.textColor = [51, 65, 85];
        }
      }

      if (hookData.column.index === 4) {
        const val = String(hookData.cell.raw ?? '');
        if (isHistorical) {
          hookData.cell.styles.textColor = [100, 116, 139];
        } else if (val === 'Done') {
          hookData.cell.styles.textColor = [21, 128, 61];
        } else if (val === 'In Progress') {
          hookData.cell.styles.textColor = [180, 83, 9];
        } else {
          hookData.cell.styles.textColor = [71, 85, 105];
        }
      }
    },
    didDrawPage() {
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(marginX, pageHeight - 34, pageWidth - marginX, pageHeight - 34);

      doc.setTextColor(148, 163, 184);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`IT Log Book · ${meta.scopeTitle}`, marginX, pageHeight - 20);
    },
  });

  // Second pass to write accurate "Page X of Y" footers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 20, {
      align: 'right',
    });
  }

  doc.save(`${meta.filenameBase}.pdf`);
}
