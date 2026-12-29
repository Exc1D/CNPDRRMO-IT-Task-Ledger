import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  formatDisplayDate,
  formatMonthLabel,
  type MonthSummary,
  type TaskLog,
} from '../types/task';

export interface ExportMeta {
  scopeTitle: string; // e.g., "December 2026" or "All Months"
  filenameBase: string; // e.g., "taskledger-2026-12"
  filterSummary: string; // e.g., "Status: All · Search: none"
}

function escapeCSVField(value: string): string {
  const normalized = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

export function exportTasksToCSV(tasks: TaskLog[], meta: ExportMeta): void {
  const headers = ['Date', 'Month', 'Name', 'Task', 'Status', 'Notes'];
  const rows = tasks.map((item) => [
    escapeCSVField(item.date),
    escapeCSVField(formatMonthLabel(item.monthKey)),
    escapeCSVField(item.name),
    escapeCSVField(item.task),
    escapeCSVField(item.status),
    escapeCSVField(item.notes),
  ]);

  // UTF-8 BOM guarantees Excel opens accented characters properly
  const csvContent =
    '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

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

export function exportTasksToPDF(
  tasks: TaskLog[],
  summary: MonthSummary,
  meta: ExportMeta,
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;

  // Branded crisp slate header bar
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 88, 'F');

  // Subtle blue accent rule at bottom of header bar
  doc.setFillColor(29, 78, 216); // blue-700
  doc.rect(0, 88, pageWidth, 3, 'F');

  // Brand mark
  doc.setTextColor(148, 163, 184); // slate-400
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('TASKLEDGER', marginX, 31);

  // Report title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(`${meta.scopeTitle} Task Report`, marginX, 57);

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
  doc.text(`Generated ${generatedAt}`, pageWidth - marginX, 31, { align: 'right' });
  doc.text(`${summary.total} ${summary.total === 1 ? 'entry' : 'entries'}`, pageWidth - marginX, 46, {
    align: 'right',
  });

  // Applied filter scope line
  doc.setTextColor(71, 85, 105); // slate-600
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(meta.filterSummary, marginX, 114);

  // 4-column Summary KPI strip
  const kpiTop = 128;
  const kpiHeight = 56;
  const gap = 10;
  const cardWidth = (contentWidth - gap * 3) / 4;

  const kpis = [
    { label: 'TOTAL TASKS', value: String(summary.total), color: [15, 23, 42] as [number, number, number] },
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
    doc.setFillColor(summary.completionRate === 100 ? 21 : 29, summary.completionRate === 100 ? 128 : 78, summary.completionRate === 100 ? 61 : 216);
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

  // Task entries table
  const tableBody = tasks.map((item) => [
    formatDisplayDate(item.date),
    item.name,
    item.task,
    item.status,
    item.notes || '—',
  ]);

  autoTable(doc, {
    startY: barTop + 26,
    margin: { left: marginX, right: marginX, bottom: 48 },
    head: [['Date', 'Name', 'Task', 'Status', 'Notes']],
    body: tableBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      cellPadding: { top: 7, right: 8, bottom: 7, left: 8 },
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249], // slate-100
      textColor: [51, 65, 85], // slate-700
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'left',
      lineColor: [203, 213, 225],
      lineWidth: 0.75,
    },
    alternateRowStyles: {
      fillColor: [252, 253, 254],
    },
    columnStyles: {
      0: { cellWidth: 68 },
      1: { cellWidth: 88, fontStyle: 'bold' },
      2: { cellWidth: 162 },
      3: { cellWidth: 66, fontStyle: 'bold' },
      4: { cellWidth: contentWidth - (68 + 88 + 162 + 66), textColor: [71, 85, 105] },
    },
    didParseCell(hookData) {
      if (hookData.section === 'body' && hookData.column.index === 3) {
        const val = String(hookData.cell.raw ?? '');
        if (val === 'Done') {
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
      doc.text(`TaskLedger · ${meta.scopeTitle}`, marginX, pageHeight - 20);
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
