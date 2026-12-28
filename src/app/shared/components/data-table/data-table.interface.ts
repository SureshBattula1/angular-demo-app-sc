import { TemplateRef } from '@angular/core';

export interface TableColumn {
  key: string;                    // Property key from data object
  header: string;                 // Display header text
  sortable?: boolean;             // Enable sorting
  searchable?: boolean;           // Enable search for this column
  type?: 'text' | 'number' | 'date' | 'badge' | 'avatar' | 'image' | 'actions' | 'custom';
  width?: string;                 // Column width (e.g., '150px', '20%')
  align?: 'left' | 'center' | 'right';
  pipe?: string;                  // Pipe to format data (e.g., 'date', 'currency')
  customTemplate?: TemplateRef<any>; // For custom cell rendering
  cellClass?: string | ((row: any) => string); // Dynamic cell classes
  hideable?: boolean;             // Allow hiding from the column picker (default: true)
  locked?: boolean;               // Keep visible and skip picker hide (default: false)
}

export interface TableAction {
  icon: string;                   // Material icon name
  label: string;                  // Tooltip text
  color?: 'primary' | 'accent' | 'warn' | 'info' | 'success' | 'warning';
  action: (row: any) => void;     // Action callback 
  show?: (row: any) => boolean;   // Conditional visibility
  permission?: string | string[];  // Required permission to show this action
  permissionMode?: 'any' | 'all'; // How to check multiple permissions
}

export type ExportFormat = 'excel' | 'pdf' | 'csv';

export interface TableConfig {
  columns: TableColumn[];
  actions?: TableAction[];
  selectable?: boolean;           // Enable row selection (default: true)
  expandable?: boolean;           // Enable row expansion
  pagination?: boolean;           // Enable pagination
  pageSizeOptions?: number[];     // Page size options
  defaultPageSize?: number;
  searchable?: boolean;           // Enable basic search
  advancedSearch?: boolean;       // Enable advanced search
  filterable?: boolean;           // Enable filter functionality
  exportable?: boolean;           // Enable export functionality
  exportButtonPermission?: string | string[]; // Permission required for export button
  responsive?: boolean;           // Mobile/tablet responsive
  serverSide?: boolean;           // Enable server-side operations
  totalCount?: number;            // Total count for server-side pagination
  showAddButton?: boolean;        // Show/hide the add button (default: true)
  addButtonPermission?: string | string[]; // Permission required for add button
  addButtonPermissionMode?: 'any' | 'all'; // How to check multiple permissions for add button
  /** Overrides default label "ADD " + (title||'ITEM').toUpperCase() for the primary header button */
  primaryButtonLabel?: string;
  /** Material icon for the primary button (default: `add`) */
  primaryButtonIcon?: string;
  /** Stable id for saved column prefs. Falls back to route + title. */
  tableId?: string;
  /** Show the column picker icon (default: true) */
  columnPicker?: boolean;
}

export interface TableColumnPreference {
  order: string[];
  hidden: string[];
}

export type SearchCriteria = Record<string, any>;

// Server-side table events
export interface TableEvent {
  type: 'sort' | 'page' | 'search' | 'filter';
  data: any;
}

// Server-side pagination event
export interface PaginationEvent {
  page: number;
  pageSize: number;
}

// Server-side sort event
export interface SortEvent {
  field: string;
  direction: 'asc' | 'desc';
}

// Server-side search event
export interface SearchEvent {
  query: string;
  filters?: Record<string, any>;
}

