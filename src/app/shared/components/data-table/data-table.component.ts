import { Component, Input, Output, EventEmitter, OnInit, ViewChild, AfterViewInit, OnChanges, SimpleChanges, OnDestroy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { SharedModule } from '../../shared.module';
import { TableColumn, TableAction, TableConfig, SearchCriteria, PaginationEvent, SortEvent, SearchEvent } from './data-table.interface';
import { TableColumnPreferenceService } from './table-column-preference.service';
import { AdvancedSearchConfig } from '../advanced-search-sidebar/search-field.interface';
import { formatApiDateTimeLocal } from '../../utils/api-datetime.util';
import { AdvancedSearchSidebarComponent } from '../advanced-search-sidebar/advanced-search-sidebar.component';
import { ExportButtonComponent, ExportEvent } from '../export-button/export-button.component';
import { MatTableDataSource } from '@angular/material/table';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatSort, Sort } from '@angular/material/sort';
import { SelectionModel } from '@angular/cdk/collections';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { Subscription, Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { PermissionService } from '../../../core/services/permission.service';
import { GlobalLoadingService } from '../../../core/services/global-loading.service';
import { AuthService } from '../../../core/services/auth.service';
import { CompanyAuthService } from '../../../company-portal/services/company-auth.service';
import { ExportSelectionService } from '../../services/export-selection.service';
import { TableDownloadService } from '../../services/table-download.service';

@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [CommonModule, SharedModule, DragDropModule, AdvancedSearchSidebarComponent, ExportButtonComponent],
  templateUrl: './data-table.component.html',
  styleUrls: ['./data-table.component.css']
})
export class DataTableComponent implements OnInit, AfterViewInit, OnChanges, OnDestroy {
  @Input() data: any[] = [];
  @Input() config!: TableConfig;
  @Input() advancedSearchConfig?: AdvancedSearchConfig;
  @Input() loading = false;
  @Input() title = '';
  
  @Output() actionClicked = new EventEmitter<{ action: string, row: any }>();
  @Output() rowClicked = new EventEmitter<any>();
  @Output() selectionChanged = new EventEmitter<any[]>();
  @Output() searchChanged = new EventEmitter<string>();
  @Output() exportClicked = new EventEmitter<'excel' | 'pdf' | 'csv'>();
  
  // Server-side events
  @Output() paginationChanged = new EventEmitter<PaginationEvent>();
  @Output() sortChanged = new EventEmitter<SortEvent>();
  @Output() advancedSearchChanged = new EventEmitter<SearchEvent>();
  @Output() searchFieldChanged = new EventEmitter<{ field: string, value: any }>();
  @Output() searchResetEvent = new EventEmitter<void>();
  
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;
  @ViewChild('searchInput') searchInput?: any;
  @ViewChild(AdvancedSearchSidebarComponent) advancedSearchSidebar?: AdvancedSearchSidebarComponent;
  
  dataSource: MatTableDataSource<any>;
  selection = new SelectionModel<any>(true, []);
  displayedColumns: string[] = [];
  visibleColumns: TableColumn[] = [];
  orderedColumns: TableColumn[] = [];
  
  // Subscriptions for cleanup
  private subscriptions = new Subscription();
  private resizeListener: (() => void) | null = null;
  private sortSubscribed = false;
  private paginatorSubscribed = false;
  private hiddenColumnKeys = new Set<string>();
  private permissionService = inject(PermissionService);
  private columnPreferenceService = inject(TableColumnPreferenceService);
  private authService = inject(AuthService);
  private companyAuthService = inject(CompanyAuthService);
  private router = inject(Router);
  private exportSelection = inject(ExportSelectionService);
  private tableDownload = inject(TableDownloadService);
  protected readonly globalLoading = inject(GlobalLoadingService);
  allMatchingSelected = false;
  private selectedIds = new Set<string>();
  private selectedRows = new Map<string, any>();

  get shouldShowLocalLoader(): boolean {
    return this.loading && !this.globalLoading.visible();
  }
  
  constructor(private cdr: ChangeDetectorRef) {
    // Initialize dataSource to prevent undefined errors
    this.dataSource = new MatTableDataSource<any>([]);
  }
  
  // Search & Filter
  searchQuery = '';
  private searchSubject = new Subject<string>();
  showAdvancedSearch = false;
  savedSearches: any[] = [];
  currentSearchCriteria: SearchCriteria = {};
  
  // Pagination
  pageSize = 5;
  pageSizeOptions = [5, 10, 25, 50, 100];
  totalCount = 0;
  currentPage = 0;
  previousPageSize = 5; // Track previous page size to detect changes
  
  // Server-side state
  currentSort: { field: string; direction: 'asc' | 'desc' } | null = null;
  currentFilters: Record<string, any> = {};
  
  // View modes
  isMobile = false;
  viewMode: 'list' | 'card' = 'list';
  
  // Math object for templates
  Math = Math;
  
  ngOnInit(): void {
    this.initializeTable();
    this.checkScreenSize();
    
    // Add resize listener with proper cleanup
    this.resizeListener = () => this.checkScreenSize();
    window.addEventListener('resize', this.resizeListener);
    
    // Load saved searches from localStorage
    const saved = localStorage.getItem('savedSearches');
    if (saved) {
      this.savedSearches = JSON.parse(saved);
    }

    // Debounce server-side search to reduce API calls (400ms after last keystroke)
    this.subscriptions.add(
      this.searchSubject.pipe(
        debounceTime(400),
        distinctUntilChanged()
      ).subscribe(query => {
        if (this.config.serverSide) {
          this.searchChanged.emit(query);
          this.advancedSearchChanged.emit({
            query,
            filters: this.currentFilters
          });
        }
      })
    );
  }
  
  ngOnDestroy(): void {
    // Clean up subscriptions
    this.subscriptions.unsubscribe();
    
    // Reset subscription flags
    this.sortSubscribed = false;
    this.paginatorSubscribed = false;
    
    // Remove resize event listener
    if (this.resizeListener) {
      window.removeEventListener('resize', this.resizeListener);
    }
  }
  
  ngOnChanges(changes: SimpleChanges): void {
    const titleChanged = !!changes['title'] && !changes['title'].firstChange;
    if ((changes['config'] && this.config) || titleChanged) {
      const prevKeys = this.columnKeys(changes['config']?.previousValue?.columns);
      const nextKeys = this.columnKeys(this.config?.columns);
      const columnsChanged = prevKeys !== nextKeys;
      const tableIdChanged = changes['config']?.previousValue?.tableId !== this.config?.tableId;

      if (changes['config']?.firstChange || columnsChanged || tableIdChanged || titleChanged) {
        this.setupDisplayedColumns();
      }

      if (this.config?.serverSide && this.config.totalCount !== undefined) {
        this.totalCount = this.config.totalCount;
        if (this.paginator) {
          const currentPageSize = this.paginator.pageSize;
          const currentPageIndex = this.paginator.pageIndex;
          this.paginator.length = this.config.totalCount;
          this.paginator.pageSize = currentPageSize;
          this.paginator.pageIndex = currentPageIndex;
          this.pageSize = currentPageSize;
          this.currentPage = currentPageIndex;
        }
      }
    }

    if (changes['data'] && this.dataSource) {
      this.dataSource.data = this.data || [];
      this.restoreVisibleSelection();

      if (!this.config?.serverSide) {
        this.totalCount = this.data?.length || 0;
        if (this.paginator) {
          this.paginator.length = this.totalCount;
        }
      }

      if (this.paginator && this.config?.pagination !== false && !this.config?.serverSide) {
        if (this.paginator.pageIndex > 0 && this.data.length <= this.paginator.pageIndex * this.paginator.pageSize) {
          this.paginator.firstPage();
        }
      }
    }
  }

  private columnKeys(columns: TableColumn[] | undefined): string {
    return (columns || []).map(col => col.key).join('|');
  }

  private setupDisplayedColumns(): void {
    if (!this.config) {
      return;
    }

    this.applyColumnPreferences();
    this.rebuildDisplayedColumns();
  }

  private rebuildDisplayedColumns(): void {
    this.displayedColumns = [];
    if (this.isSelectable()) {
      this.displayedColumns.push('select');
    }
    this.displayedColumns.push(...this.visibleColumns.map(col => col.key));
    if (this.config.actions && this.config.actions.length > 0) {
      this.displayedColumns.push('actions');
    }
  }

  showColumnPicker(): boolean {
    return this.config?.columnPicker !== false && (this.config?.columns?.length || 0) > 0;
  }

  isColumnLocked(column: TableColumn): boolean {
    return column.locked === true || column.hideable === false;
  }

  isColumnVisible(key: string): boolean {
    return !this.hiddenColumnKeys.has(key);
  }

  canToggleColumn(column: TableColumn): boolean {
    if (this.isColumnLocked(column)) {
      return false;
    }
    if (!this.isColumnVisible(column.key)) {
      return true;
    }
    return this.visibleColumns.length > 1;
  }

  toggleColumnVisibility(column: TableColumn, visible: boolean): void {
    if (!this.canToggleColumn(column) && visible === false) {
      return;
    }
    if (this.isColumnLocked(column)) {
      return;
    }

    if (visible) {
      this.hiddenColumnKeys.delete(column.key);
    } else {
      this.hiddenColumnKeys.add(column.key);
      this.clearSortIfColumnHidden(column.key);
    }

    this.syncVisibleColumns();
    this.rebuildDisplayedColumns();
    this.persistColumnPreferences();
    this.cdr.markForCheck();
  }

  onColumnDrop(event: CdkDragDrop<TableColumn[]>): void {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    moveItemInArray(this.orderedColumns, event.previousIndex, event.currentIndex);
    this.syncVisibleColumns();
    this.rebuildDisplayedColumns();
    this.persistColumnPreferences();
  }

  resetColumns(): void {
    this.columnPreferenceService.clear(this.getPreferenceUserId(), this.getTableId());
    this.hiddenColumnKeys.clear();
    this.applyColumnPreferences();
    this.rebuildDisplayedColumns();
    this.cdr.markForCheck();
  }

  private applyColumnPreferences(): void {
    const columns = this.config?.columns || [];
    const keys = columns.map(col => col.key);
    const saved = this.columnPreferenceService.load(this.getPreferenceUserId(), this.getTableId());

    const order: string[] = [];
    for (const key of saved?.order || []) {
      if (keys.includes(key) && !order.includes(key)) {
        order.push(key);
      }
    }
    for (const key of keys) {
      if (!order.includes(key)) {
        order.push(key);
      }
    }

    this.hiddenColumnKeys = new Set(
      (saved?.hidden || []).filter(key => keys.includes(key))
    );

    for (const column of columns) {
      if (this.isColumnLocked(column)) {
        this.hiddenColumnKeys.delete(column.key);
      }
    }

    const visibleCount = order.filter(key => !this.hiddenColumnKeys.has(key)).length;
    if (visibleCount === 0 && order.length > 0) {
      this.hiddenColumnKeys.delete(order[0]);
    }

    this.orderedColumns = order
      .map(key => columns.find(col => col.key === key))
      .filter((col): col is TableColumn => !!col);
    this.syncVisibleColumns();
  }

  private syncVisibleColumns(): void {
    this.visibleColumns = this.orderedColumns.filter(col => !this.hiddenColumnKeys.has(col.key));
  }

  private persistColumnPreferences(): void {
    this.columnPreferenceService.save(this.getPreferenceUserId(), this.getTableId(), {
      order: this.orderedColumns.map(col => col.key),
      hidden: Array.from(this.hiddenColumnKeys)
    });
  }

  private getTableId(): string {
    if (this.config?.tableId) {
      return this.config.tableId;
    }
    const route = (this.router.url || '').split('?')[0] || 'route';
    const title = (this.title || 'table').trim().toLowerCase().replace(/\s+/g, '-');
    return `${route}:${title}`;
  }

  private getPreferenceUserId(): string {
    const schoolUserId = this.authService.currentUser()?.id;
    if (schoolUserId != null) {
      return `school-${schoolUserId}`;
    }

    const companyUserId = this.companyAuthService.currentUser()?.id;
    if (companyUserId != null) {
      return `company-${companyUserId}`;
    }

    try {
      const schoolUser = JSON.parse(localStorage.getItem('current_user') || 'null');
      if (schoolUser?.id != null) {
        return `school-${schoolUser.id}`;
      }
      const companyUser = JSON.parse(localStorage.getItem('company_admin_user') || 'null');
      if (companyUser?.id != null) {
        return `company-${companyUser.id}`;
      }
    } catch {
      // Ignore malformed stored user records and fall back to anonymous.
    }

    return 'anon';
  }

  private clearSortIfColumnHidden(columnKey: string): void {
    const activeField = this.currentSort?.field || this.sort?.active;
    if (activeField !== columnKey) {
      return;
    }

    this.currentSort = null;
    if (this.sort) {
      this.sort.active = '';
      this.sort.direction = '';
    }

    if (this.config.serverSide) {
      this.sortChanged.emit({
        field: columnKey,
        direction: 'asc'
      });
    }
  }
  
  initializeTable(): void {
    // Set page size - preserve user's selection if paginator exists
    if (this.config.serverSide && this.paginator && this.paginator.pageSize) {
      // Preserve the user's selected page size
      this.pageSize = this.paginator.pageSize;
      this.previousPageSize = this.paginator.pageSize;
    } else {
      // Use default page size for initial load
      this.pageSize = this.config.defaultPageSize || 10;
      this.previousPageSize = this.pageSize;
    }
    this.pageSizeOptions = this.config.pageSizeOptions || [5, 10, 25, 50, 100];
    
    // Set total count for server-side pagination
    if (this.config.serverSide) {
      this.totalCount = this.config.totalCount || 0;
    } else {
      this.totalCount = this.data.length;
    }
    
    this.setupDisplayedColumns();

    // Initialize data source
    this.dataSource = new MatTableDataSource(this.data);
    
    // Setup custom filter only for client-side
    if (!this.config.serverSide) {
      this.dataSource.filterPredicate = this.createFilter();
    }
    
    // Reconnect paginator and sort if they exist (after view init)
    this.connectPaginatorAndSort();
  }
  
  ngAfterViewInit(): void {
    // Connect paginator and sort after view initialization
    setTimeout(() => {
      this.connectPaginatorAndSort();
    }, 0);
  }
  
  /**
   * Connect paginator and sort to the data source
   * This should be called after view init and whenever dataSource is recreated
   */
  private connectPaginatorAndSort(): void {
    if (!this.dataSource) {
      return;
    }
    
    // Wait for next tick to ensure view is fully rendered
    Promise.resolve().then(() => {
      // Client-side pagination - let MatTableDataSource handle everything
      if (this.config.pagination !== false && !this.config.serverSide) {
        if (this.paginator) {
          // Disconnect first to clear any existing connection
          this.dataSource.paginator = null;
          
          // Reconnect - MatTableDataSource will automatically handle everything
          this.dataSource.paginator = this.paginator;
        }
      }
      
      // Client-side sorting
      if (!this.config.serverSide) {
        if (this.sort) {
          // Disconnect first to clear any existing connection
          this.dataSource.sort = null;
          // Reconnect
          this.dataSource.sort = this.sort;
        }
      } else {
        // For server-side, handle sort events manually
        if (this.sort && !this.sortSubscribed) {
          // CRITICAL: Connect sort to dataSource even for server-side
          // This is needed for mat-sort-header directives to trigger sortChange events
          this.dataSource.sort = this.sort;
          
          // Subscribe to sort changes for server-side tables
          // The subscription will be cleaned up in ngOnDestroy
          const sortSub = this.sort.sortChange.subscribe((sort: Sort) => {
            this.onServerSort(sort);
          });
          this.subscriptions.add(sortSub);
          this.sortSubscribed = true;
        }
        
        // For server-side, handle pagination events manually  
        if (this.paginator) {
          // Only set initial configuration if paginator hasn't been configured yet
          // This preserves user's page size selection across data reloads
          if (!this.paginator.length) {
            this.paginator.length = this.totalCount;
            this.paginator.pageSize = this.pageSize;
            this.paginator.pageIndex = this.currentPage;
          } else {
            // Update only the length, preserve user's pageSize and pageIndex
            this.paginator.length = this.totalCount;
            // Keep the user's selected pageSize
            this.pageSize = this.paginator.pageSize;
            this.currentPage = this.paginator.pageIndex;
          }
          
          if (!this.paginatorSubscribed) {
            const pageSub = this.paginator.page.subscribe((pageEvent: PageEvent) => {
              this.onServerPageChange(pageEvent);
            });
            this.subscriptions.add(pageSub);
            this.paginatorSubscribed = true;
          }
        }
      }
    });
  }
  
  checkScreenSize(): void {
    this.isMobile = window.innerWidth <= 768;
    if (this.isMobile && this.config.responsive) {
      this.viewMode = 'card';
    } else {
      this.viewMode = 'list';
    }
  }
  
  // Search Functions
  applySearch(event: Event): void {
    const filterValue = (event.target as HTMLInputElement).value;
    // Keep spaces in the middle and on the right side, only trim leading spaces
    // Also normalize multiple consecutive spaces to single space for better matching
    this.searchQuery = filterValue.replace(/^\s+/, '').replace(/\s+/g, ' ');
    
    if (this.config.serverSide) {
      // Debounced emit (handled by searchSubject subscription)
      this.searchSubject.next(this.searchQuery);
    } else {
      // For client-side, apply filter directly
      this.dataSource.filter = this.searchQuery.toLowerCase();
      this.searchChanged.emit(this.searchQuery);
    }
    this.clearSelection();
  }
  
  openAdvancedSearch(): void {
    this.showAdvancedSearch = true;
  }
  
  closeAdvancedSearch(): void {
    this.showAdvancedSearch = false;
  }
  
  onAdvancedSearchApplied(criteria: SearchCriteria): void {
    this.currentSearchCriteria = criteria;
    this.currentFilters = criteria;
    
    if (this.config.serverSide) {
      // For server-side, emit advanced search event
      this.advancedSearchChanged.emit({
        query: this.searchQuery,
        filters: criteria
      });
    } else {
      // For client-side, apply filters directly
      this.applyAdvancedFilters(criteria);
    }
    this.clearSelection();
  }
  
  applyAdvancedFilters(criteria: SearchCriteria): void {
    this.dataSource.filterPredicate = (data: any) => {
      return Object.keys(criteria).every(key => {
        const criteriaValue = criteria[key];
        const dataValue = data[key];
        
        // Handle different comparison types
        if (Array.isArray(criteriaValue)) {
          return criteriaValue.includes(dataValue);
        }
        if (typeof criteriaValue === 'string') {
          // Normalize spaces for better matching with search text containing spaces
          // Only trim leading spaces, keep trailing spaces
          const normalizedData = dataValue?.toString().toLowerCase().replace(/\s+/g, ' ') || '';
          const normalizedCriteria = criteriaValue.toLowerCase().replace(/^\s+/, '').replace(/\s+/g, ' ');
          return normalizedData.includes(normalizedCriteria);
        }
        return dataValue === criteriaValue;
      });
    };
    this.dataSource.filter = JSON.stringify(criteria);
  }
  
  onSearchReset(): void {
    // Clear search query
    this.searchQuery = '';
    
    // Clear current search criteria and filters
    this.currentSearchCriteria = {};
    this.currentFilters = {};
    
    // Clear data source filter
    this.dataSource.filter = '';
    this.dataSource.filterPredicate = this.createFilter();
    
    // Reset paginator to first page (server-side)
    if (this.paginator && this.config.serverSide) {
      this.paginator.firstPage();
    }
    
    // Emit reset event to parent component to reload data
    this.searchResetEvent.emit();
    this.clearSelection();
  }
  
  /**
   * Reset all filters and search in real-time
   */
  resetAllFilters(): void {
    // Clear search query
    this.searchQuery = '';
    
    // Clear data source filter
    this.dataSource.filter = '';
    
    // Clear current search criteria
    this.currentSearchCriteria = {};
    
    // Clear current filters
    this.currentFilters = {};
    
    // Reset filter predicate
    this.dataSource.filterPredicate = this.createFilter();
    
    // Reset advanced search sidebar form if it exists
    if (this.advancedSearchSidebar) {
      this.advancedSearchSidebar.resetForm();
    }
    
    // Reset paginator to first page (server-side)
    if (this.paginator && this.config.serverSide) {
      this.paginator.firstPage();
    }
    
    // Emit reset event so parent clears its filters and reloads data (both server-side and API-backed client tables)
    this.searchResetEvent.emit();
    this.clearSelection();
  }
  
  /**
   * Check if there are any active filters
   */
  hasActiveFilters(): boolean {
    return this.searchQuery.length > 0 || 
           Object.keys(this.currentSearchCriteria).length > 0 ||
           Object.keys(this.currentFilters).length > 0;
  }
  
  /**
   * Get the count of active advanced search filters
   * Excludes empty values and pagination/sorting parameters
   */
  getActiveFilterCount(): number {
    if (!this.currentFilters) {
      return 0;
    }
    
    // List of keys to exclude from filter count (pagination, sorting, etc.)
    const excludeKeys = ['page', 'per_page', 'sort_by', 'sort_direction', 'search'];
    
    // Count non-empty filter values
    let count = 0;
    for (const key in this.currentFilters) {
      if (Object.prototype.hasOwnProperty.call(this.currentFilters, key) && !excludeKeys.includes(key)) {
        const value = this.currentFilters[key];
        
        // Only count non-empty, non-null values
        if (value !== null && value !== undefined && value !== '') {
          // For arrays, only count if not empty
          if (Array.isArray(value)) {
            if (value.length > 0) {
              count++;
            }
          } else {
            count++;
          }
        }
      }
    }
    
    return count;
  }
  
  onSearchSaved(event: { name: string, criteria: SearchCriteria }): void {
    this.savedSearches.push(event);
    localStorage.setItem('savedSearches', JSON.stringify(this.savedSearches));
  }
  
  onFieldValueChanged(event: { field: string, value: any }): void {
    this.searchFieldChanged.emit(event);
  }
  
  createFilter(): (data: any, filter: string) => boolean {
    return (data: any, filter: string): boolean => {
      // Try advanced search first
      try {
        const filters = JSON.parse(filter) as SearchCriteria;
        return Object.keys(filters).every(key => {
          const value = data[key];
          const filterValue = filters[key];
          if (Array.isArray(filterValue)) {
            return filterValue.includes(value);
          }
          return value?.toString().toLowerCase().includes(filterValue.toString().toLowerCase());
        });
      } catch {
        // Basic search fallback - supports spaces in search (including trailing spaces)
        const searchStr = filter.toLowerCase().replace(/^\s+/, '');
        
        // If search is empty, show all
        if (!searchStr) {
          return true;
        }
        
        return this.config.columns
          .filter(col => col.searchable !== false)
          .some(col => {
            const value = data[col.key];
            if (value === null || value === undefined) {
              return false;
            }
            // Normalize spaces in the value for better matching
            const normalizedValue = value.toString().toLowerCase().replace(/\s+/g, ' ');
            return normalizedValue.includes(searchStr);
          });
      }
    };
  }
  
  // Selection Functions
  isAllSelected(): boolean {
    const pageRows = this.getCurrentPageRows();
    return pageRows.length > 0 && pageRows.every(row => this.isSelected(row));
  }
  
  isIndeterminate(): boolean {
    const pageRows = this.getCurrentPageRows();
    const selectedOnPage = pageRows.filter(row => this.isSelected(row)).length;
    return selectedOnPage > 0 && selectedOnPage < pageRows.length;
  }
  
  toggleAllRows(): void {
    const pageRows = this.getCurrentPageRows();
    if (this.isAllSelected()) {
      this.allMatchingSelected = false;
      pageRows.forEach(row => this.forgetRow(row));
    } else {
      pageRows.forEach(row => this.rememberRow(row));
    }
    this.restoreVisibleSelection();
    this.emitSelection();
  }
  
  toggleRow(row: any): void {
    if (this.allMatchingSelected) {
      this.allMatchingSelected = false;
      this.selectedIds.clear();
      this.selectedRows.clear();
      this.getCurrentPageRows().forEach(pageRow => {
        if (pageRow !== row) {
          this.rememberRow(pageRow);
        }
      });
    } else if (this.isSelected(row)) {
      this.forgetRow(row);
    } else {
      this.rememberRow(row);
    }
    this.restoreVisibleSelection();
    this.emitSelection();
  }
  
  isSelected(row: any): boolean {
    if (this.allMatchingSelected) {
      return true;
    }
    const id = this.getRowId(row);
    return id ? this.selectedIds.has(id) : this.selection.isSelected(row);
  }

  showPageSelectBanner(): boolean {
    return this.isSelectable()
      && this.isAllSelected()
      && !this.allMatchingSelected
      && this.totalCount > this.getCurrentPageRows().length;
  }

  showAllMatchingBanner(): boolean {
    return this.isSelectable() && this.allMatchingSelected;
  }

  isSelectable(): boolean {
    return this.config?.selectable !== false;
  }

  getPageSelectionCount(): number {
    return this.getCurrentPageRows().length;
  }

  selectAllMatchingRecords(): void {
    this.allMatchingSelected = true;
    this.selectedIds.clear();
    this.selectedRows.clear();
    if (!this.config?.serverSide) {
      (this.dataSource.data || []).forEach(row => this.rememberRow(row));
    }
    this.restoreVisibleSelection();
    this.emitSelection();
  }

  clearSelection(): void {
    this.allMatchingSelected = false;
    this.selectedIds.clear();
    this.selectedRows.clear();
    this.selection.clear();
    this.selectionChanged.emit([]);
  }

  prepareExportSelection(): void {
    if (!this.isSelectable()) {
      this.exportSelection.clearPending();
      return;
    }

    this.exportSelection.setPending({
      ids: this.getSelectedExportIds(),
      allMatchingSelected: this.allMatchingSelected
    });
  }

  private getCurrentPageRows(): any[] {
    const rows = this.dataSource?.data || [];
    if (this.config?.serverSide || this.config?.pagination === false || !this.paginator) {
      return rows;
    }

    let pageRows = [...(this.dataSource.filteredData || rows)];
    if (this.dataSource.sort) {
      pageRows = this.dataSource.sortData(pageRows, this.dataSource.sort);
    }
    const start = this.paginator.pageIndex * this.paginator.pageSize;
    return pageRows.slice(start, start + this.paginator.pageSize);
  }

  private getRowId(row: any): string | null {
    if (row?.id === null || row?.id === undefined || row?.id === '') {
      return null;
    }
    return String(row.id);
  }

  private rememberRow(row: any): void {
    const id = this.getRowId(row);
    if (id) {
      this.selectedIds.add(id);
      this.selectedRows.set(id, row);
    } else {
      this.selection.select(row);
    }
  }

  private forgetRow(row: any): void {
    const id = this.getRowId(row);
    if (id) {
      this.selectedIds.delete(id);
      this.selectedRows.delete(id);
    }
    this.selection.deselect(row);
  }

  private restoreVisibleSelection(): void {
    this.selection.clear();
    (this.dataSource?.data || []).forEach(row => {
      if (this.isSelected(row)) {
        this.selection.select(row);
        const id = this.getRowId(row);
        if (id) {
          this.selectedRows.set(id, row);
        }
      }
    });
  }

  private emitSelection(): void {
    const selectedRows = (this.dataSource?.data || []).filter(row => this.isSelected(row));
    this.selectionChanged.emit(selectedRows);
  }

  private getSelectedExportIds(): (string | number)[] {
    if (this.allMatchingSelected) {
      return [];
    }
    return Array.from(this.selectedIds);
  }
  
  // Action Functions
  onActionClick(action: TableAction, row: any): void {
    action.action(row);
    this.actionClicked.emit({ action: action.label, row });
  }
  
  onRowClick(row: any): void {
    this.rowClicked.emit(row);
  }
  
  // Export Functions
  onExport(event: ExportEvent): void {
    this.exportSelection.resetConsumed();
    this.prepareExportSelection();
    this.exportClicked.emit(event.format);

    if (!this.exportSelection.wasConsumed()) {
      this.downloadClientExport(event.format);
    }

    this.exportSelection.clearPending();
  }

  private downloadClientExport(format: 'excel' | 'pdf' | 'csv'): void {
    const rows = this.getClientExportRows();
    if (rows.length === 0) {
      return;
    }

    const filename = (this.title || this.config?.tableId || 'export')
      .toString()
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'export';

    this.tableDownload.download(rows, this.visibleColumns, format, filename);
  }

  private getClientExportRows(): any[] {
    if (this.isSelectable() && !this.allMatchingSelected && (this.selectedIds.size > 0 || this.selection.hasValue())) {
      if (this.selectedRows.size > 0) {
        return Array.from(this.selectedRows.values());
      }
      return this.selection.selected || [];
    }

    if (this.config?.serverSide) {
      return this.dataSource?.data || [];
    }

    return this.dataSource?.filteredData || this.dataSource?.data || [];
  }
  
  // Add Functions
  onAdd(): void {
    this.actionClicked.emit({ action: 'add', row: null });
  }

  /** Header primary button label (templates-style ADD TITLE vs custom). */
  getPrimaryButtonLabel(): string {
    if (this.config.primaryButtonLabel) {
      return this.config.primaryButtonLabel;
    }
    return `ADD ${(this.title || 'ITEM').toUpperCase()}`;
  }

  /** Empty-state primary button (sentence case). */
  getPrimaryButtonEmptyStateLabel(): string {
    if (this.config.primaryButtonLabel) {
      return this.config.primaryButtonLabel;
    }
    return `Add ${this.title || 'Item'}`;
  }
  
  // Utility Functions
  getCellValue(row: any, column: TableColumn): any {
    // Handle nested properties (e.g., 'branch.name')
    let value: any;
    if (column.key.includes('.')) {
      const keys = column.key.split('.');
      value = row;
      for (const key of keys) {
        value = value?.[key];
        if (value === null || value === undefined) break;
      }
    } else {
      value = row[column.key];
    }
    
    // Check if value is null, undefined, or empty string
    // Note: 0 and false are valid values and should not be replaced with "-"
    if (value === null || value === undefined || value === '') {
      // For branch column, null means "All Branches"
      if (column.key === 'branch') return 'All Branches';
      return '-';
    }
    
    // Handle arrays - show "-" if empty, otherwise show joined values or count
    if (Array.isArray(value)) {
      if (value.length === 0) {
        return '-';
      }
      // If array contains simple values (strings/numbers), join them
      // Otherwise show count
      if (value.every(item => typeof item === 'string' || typeof item === 'number')) {
        return value.join(', ');
      }
      return `${value.length} items`;
    }
    
    // Handle objects (but not dates)
    if (typeof value === 'object' && !(value instanceof Date)) {
      if (Object.keys(value).length === 0) {
        return '-';
      }
      // Branch/relation objects with name: return name for display (avoids [object Object])
      if (typeof (value as any).name === 'string') {
        return (value as any).name;
      }
      // For other non-empty objects, return as-is (might have custom template)
      return value;
    }
    
    if (column.pipe) {
      return this.applyPipe(value, column.pipe);
    }
    
    // Auto-apply date formatting for date type columns
    if (column.type === 'date') {
      return this.applyPipe(value, 'date');
    }
    
    return value;
  }
  
  applyPipe(value: any, pipeName: string): any {
    switch (pipeName) {
      case 'date':
        return value ? new Date(value).toLocaleDateString() : '-';
      case 'datetime':
        return value ? formatApiDateTimeLocal(String(value)) : '-';
      case 'currency':
        return (value !== null && value !== undefined) ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value) : '-';
      case 'yesNo':
        return value === true ? 'Yes' : (value === false ? 'No' : '-');
      case 'activeInactive':
        return value === true ? 'Active' : (value === false ? 'Inactive' : '-');
      default:
        return value;
    }
  }
  
  getCellClass(row: any, column: TableColumn): string {
    if (typeof column.cellClass === 'function') {
      return column.cellClass(row);
    }
    return column.cellClass || '';
  }
  
  onPageSizeChange(): void {
    if (this.paginator) {
      this.paginator.pageSize = this.pageSize;
      this.paginator.firstPage();
    }
  }

  // Manual sort trigger for testing
  onHeaderClick(column: TableColumn): void {
    // Only trigger manual sort for server-side and sortable columns
    if (this.config.serverSide && column.sortable !== false) {
      // Determine next sort direction
      let nextDirection: 'asc' | 'desc' | '' = 'asc';
      
      if (this.currentSort?.field === column.key) {
        // Toggle direction: asc -> desc -> no sort
        if (this.currentSort.direction === 'asc') {
          nextDirection = 'desc';
        } else if (this.currentSort.direction === 'desc') {
          nextDirection = ''; // Clear sort
        }
      }
      
      // Manually call onServerSort to test the full chain
      this.onServerSort({
        active: column.key,
        direction: nextDirection
      });
    }
  }

  // Server-side event handlers
  onServerSort(sort: Sort): void {
    if (sort.direction) {
      this.currentSort = {
        field: sort.active,
        direction: sort.direction as 'asc' | 'desc'
      };
      
      // Emit sort event to parent component
      this.sortChanged.emit({
        field: sort.active,
        direction: sort.direction as 'asc' | 'desc'
      });
    } else {
      // Clear sort
      this.currentSort = null;
      
      // Emit sort event with empty direction to indicate sort clear
      // Parent component should handle this by loading data without sorting
      this.sortChanged.emit({
        field: sort.active,
        direction: 'asc' // Default direction when clearing
      });
    }
  }

  onServerPageChange(pageEvent: PageEvent): void {
    // Detect if this is a page size change (not a page navigation)
    const isPageSizeChange = pageEvent.pageSize !== this.previousPageSize;
    
    if (isPageSizeChange) {
      // When page size changes, reset to first page
      this.currentPage = 0;
      this.pageSize = pageEvent.pageSize;
      this.previousPageSize = pageEvent.pageSize;
    } else {
      // Normal page navigation
      this.currentPage = pageEvent.pageIndex;
      this.pageSize = pageEvent.pageSize;
    }
    
    this.paginationChanged.emit({
      page: this.currentPage,
      pageSize: this.pageSize
    });
  }

  // Method to update server-side data
  updateServerData(data: any[], totalCount: number): void {
    if (this.config.serverSide) {
      this.dataSource.data = data;
      this.totalCount = totalCount;
      
      if (this.paginator) {
        this.paginator.length = totalCount;
        this.paginator.pageIndex = this.currentPage;
        this.paginator.pageSize = this.pageSize;
      }
    }
  }

  // Method to reset server-side state
  resetServerState(): void {
    this.currentPage = 0;
    this.currentSort = null;
    this.currentFilters = {};
    this.searchQuery = '';
    this.currentSearchCriteria = {};
    
    if (this.paginator) {
      this.paginator.pageIndex = 0;
    }
    
    if (this.sort) {
      this.sort.sort({ id: '', start: 'asc', disableClear: false });
    }
  }

  /**
   * Get actions that should be visible for a specific row
   * Filters based on the show property of each action
   */
  getVisibleActions(row: any): TableAction[] {
    if (!this.config.actions) {
      return [];
    }
    
    return this.config.actions.filter(action => {
      // First check permission requirement
      if (action.permission) {
        const permissions = Array.isArray(action.permission) ? action.permission : [action.permission];
        const mode = action.permissionMode || 'any';
        
        const hasPermission = mode === 'all'
          ? this.permissionService.hasAllPermissions(permissions)
          : this.permissionService.hasAnyPermission(permissions);
        
        if (!hasPermission) {
          return false;
        }
      }
      
      // Then check show function if defined
      if (action.show) {
        return action.show(row);
      }
      
      return true;
    });
  }

  /**
   * Check if add button should be visible based on permissions
   */
  shouldShowAddButton(): boolean {
    if (this.config.showAddButton === false) {
      return false;
    }
    
    // Check if there's a permission requirement for add button
    if (this.config.addButtonPermission) {
      const permissions = Array.isArray(this.config.addButtonPermission) 
        ? this.config.addButtonPermission 
        : [this.config.addButtonPermission];
      const mode = this.config.addButtonPermissionMode || 'any';
      
      const hasPermission = mode === 'all'
        ? this.permissionService.hasAllPermissions(permissions)
        : this.permissionService.hasAnyPermission(permissions);
      
      return hasPermission;
    }
    
    // Default: show if no permission requirement
    return true;
  }

  /**
   * Check if export button should be visible based on permissions
   */
  shouldShowExportButton(): boolean {
    if (this.config.exportable === false) {
      return false;
    }
    
    // Check if there's a permission requirement for export button
    if (this.config.exportButtonPermission) {
      const permissions = Array.isArray(this.config.exportButtonPermission) 
        ? this.config.exportButtonPermission 
        : [this.config.exportButtonPermission];
      
      const hasPermission = this.permissionService.hasAnyPermission(permissions);
      
      return hasPermission;
    }
    
    // Default: show if no permission requirement
    return true;
  }
}

