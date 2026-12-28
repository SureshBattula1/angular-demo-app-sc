import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ExportSelectionService } from './export-selection.service';

export interface ExportOptions {
  format: 'excel' | 'pdf' | 'csv';
  columns?: string[];
  filters?: Record<string, any>;
  skipSelection?: boolean;
}

export interface ExportConfig {
  endpoint: string;
  filename?: string;
}

/**
 * Reusable Export Service
 * 
 * Handles downloading data in various formats (Excel, PDF, CSV)
 * Can be used across all modules with consistent interface
 */
@Injectable({
  providedIn: 'root'
})
export class ExportService {
  private readonly API_URL = environment.apiUrl;

  constructor(
    private http: HttpClient,
    private exportSelection: ExportSelectionService
  ) {}

  /**
   * Export data with specified format and filters
   * 
   * @param config - Export configuration (endpoint, filename)
   * @param options - Export options (format, columns, filters)
   */
  /**
   * Strip pagination/sort params so exports match the current list filters only.
   */
  buildExportFilters(filters?: Record<string, unknown>): Record<string, unknown> {
    if (!filters) {
      return {};
    }

    const skip = new Set(['page', 'per_page', 'sort_by', 'sort_direction']);
    const exportFilters: Record<string, unknown> = {};

    Object.keys(filters).forEach((key) => {
      if (skip.has(key)) {
        return;
      }
      const value = filters[key];
      if (value !== null && value !== undefined && value !== '') {
        exportFilters[key] = value;
      }
    });

    return exportFilters;
  }

  export(config: ExportConfig, options: ExportOptions): void {
    const url = `${this.API_URL}${config.endpoint}`;
    
    // Build query parameters
    let params = new HttpParams();
    params = params.set('format', options.format);
    
    // Add filters to params
    const filters = this.buildExportFilters(options.filters);
    Object.keys(filters).forEach(key => {
      params = params.set(key, filters[key]!.toString());
    });
    
    // Add columns if specified
    if (options.columns && options.columns.length > 0) {
      options.columns.forEach((col, index) => {
        params = params.append(`columns[${index}]`, col);
      });
    }

    // When the table has a partial selection, export only those rows.
    // Select-all-matching and empty selection keep the full filtered export.
    const pending = this.exportSelection.takePending();
    if (!options.skipSelection && pending && !pending.allMatchingSelected && pending.ids.length > 0) {
      pending.ids.forEach((id, index) => {
        params = params.append(`ids[${index}]`, String(id));
      });
    }

    // Download file
    this.downloadFile(url, params, config.filename || 'export', options.format);
  }

  /**
   * Download file using blob
   */
  private downloadFile(url: string, params: HttpParams, filename: string, format: string): void {
    this.http.get(url, {
      params,
      responseType: 'blob',
      observe: 'response'
    }).subscribe({
      next: (response) => {
        if (!response.body) {
          return;
        }

        // Extract filename from Content-Disposition header if available
        const contentDisposition = response.headers.get('Content-Disposition');
        let downloadFilename = filename;
        
        if (contentDisposition) {
          const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(contentDisposition);
          if (matches != null && matches[1]) {
            downloadFilename = matches[1].replace(/['"]/g, '');
          }
        } else {
          // Fallback: generate filename with timestamp and extension
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
          const extension = this.getExtension(format);
          downloadFilename = `${filename}_${timestamp}.${extension}`;
        }

        // Create blob and download
        const blob = new Blob([response.body], { type: response.body.type || 'application/octet-stream' });
        const downloadUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = downloadFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(downloadUrl);
      },
      error: (error) => {
        
        // Try to read error message from blob
        if (error.error instanceof Blob) {
          const reader = new FileReader();
          reader.onload = () => {
            try {
              const errorObj = JSON.parse(reader.result as string);
              alert(`Export failed: ${errorObj.message || 'Unknown error'}`);
            } catch {
              alert('Export failed. Please try again.');
            }
          };
          reader.readAsText(error.error);
        } else {
          alert('Export failed. Please try again.');
        }
      }
    });
  }

  /**
   * Get file extension for format
   */
  private getExtension(format: string): string {
    return {
      'excel': 'xlsx',
      'pdf': 'pdf',
      'csv': 'csv'
    }[format] || 'xlsx';
  }
}


