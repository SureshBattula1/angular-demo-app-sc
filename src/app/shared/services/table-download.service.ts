import { Injectable } from '@angular/core';
import { jsPDF } from 'jspdf';
import { TableColumn } from '../components/data-table/data-table.interface';

export type TableDownloadFormat = 'excel' | 'pdf' | 'csv';

@Injectable({
  providedIn: 'root'
})
export class TableDownloadService {
  download(
    rows: any[],
    columns: TableColumn[],
    format: TableDownloadFormat,
    filename: string
  ): void {
    const exportColumns = (columns || []).filter(column => column.key && column.type !== 'actions');
    const headers = exportColumns.map(column => column.header || column.key);
    const values = (rows || []).map(row => exportColumns.map(column => this.cellValue(row, column)));
    const stamp = new Date().toISOString().slice(0, 10);
    const baseName = `${filename || 'export'}_${stamp}`;

    if (format === 'pdf') {
      this.downloadPdf(headers, values, `${baseName}.pdf`);
      return;
    }

    if (format === 'excel') {
      this.downloadExcel(headers, values, `${baseName}.xls`);
      return;
    }

    this.downloadCsv(headers, values, `${baseName}.csv`);
  }

  private cellValue(row: any, column: TableColumn): string {
    const raw = this.readValue(row, column.key);
    if (raw === null || raw === undefined) {
      return '';
    }
    if (typeof raw === 'boolean') {
      return raw ? 'Yes' : 'No';
    }
    if (typeof raw === 'object') {
      const record = raw as { name?: unknown; label?: unknown };
      if (record.name) {
        return String(record.name);
      }
      if (record.label) {
        return String(record.label);
      }
      return '';
    }
    return String(raw);
  }

  private readValue(row: any, key: string): unknown {
    if (!row || !key) {
      return '';
    }
    if (!key.includes('.')) {
      return row[key];
    }
    return key.split('.').reduce((value: any, part: string) => value?.[part], row);
  }

  private downloadCsv(headers: string[], rows: string[][], filename: string): void {
    const lines = [
      headers.map(value => this.csvEscape(value)).join(','),
      ...rows.map(row => row.map(value => this.csvEscape(value)).join(','))
    ];
    this.triggerDownload(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }), filename);
  }

  private downloadExcel(headers: string[], rows: string[][], filename: string): void {
    const tableRows = [
      `<tr>${headers.map(value => `<th>${this.htmlEscape(value)}</th>`).join('')}</tr>`,
      ...rows.map(row => `<tr>${row.map(value => `<td>${this.htmlEscape(value)}</td>`).join('')}</tr>`)
    ];
    const html = `<html><head><meta charset="UTF-8"></head><body><table>${tableRows.join('')}</table></body></html>`;
    this.triggerDownload(new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' }), filename);
  }

  private downloadPdf(headers: string[], rows: string[][], filename: string): void {
    const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 10;
    const usableWidth = pageWidth - margin * 2;
    const colWidth = usableWidth / Math.max(headers.length, 1);
    let y = margin;

    const writeRow = (cells: string[], bold: boolean) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(8);
      const wrapped = cells.map(cell => doc.splitTextToSize(cell || '', colWidth - 2));
      const rowHeight = Math.max(...wrapped.map(lines => lines.length), 1) * 4 + 2;
      if (y + rowHeight > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
      wrapped.forEach((lines, index) => {
        doc.text(lines, margin + index * colWidth, y + 3);
      });
      y += rowHeight;
    };

    writeRow(headers, true);
    rows.forEach(row => writeRow(row, false));
    doc.save(filename);
  }

  private csvEscape(value: string): string {
    return `"${String(value ?? '').replace(/"/g, '""')}"`;
  }

  private htmlEscape(value: string): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  private triggerDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }
}
