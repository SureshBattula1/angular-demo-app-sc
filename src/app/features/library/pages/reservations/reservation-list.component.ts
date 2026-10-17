import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { DataTableComponent } from '../../../../shared/components/data-table/data-table.component';
import { TableConfig, PaginationEvent } from '../../../../shared/components/data-table/data-table.interface';
import { LibraryService } from '../../services/library.service';
import { LibraryMemberPickerComponent } from '../../components/member-picker/library-member-picker.component';
import { Book, LibraryMember, LibraryReservation, BorrowerType } from '../../../../core/models/library.model';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { AuthService } from '../../../../core/services/auth.service';
import { GlobalLoadingService } from '../../../../core/services/global-loading.service';

const BOOK_SUGGEST_LIMIT = 5;
const SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-reservation-list',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule, DataTableComponent, LibraryMemberPickerComponent],
  templateUrl: './reservation-list.component.html',
  styleUrls: ['./reservation-list.component.scss']
})
export class ReservationListComponent implements OnInit {
  loading = false;
  reservations: LibraryReservation[] = [];
  showModal = false;
  saving = false;

  selectedMember: LibraryMember | null = null;

  bookSearch = '';
  bookResults: Book[] = [];
  bookLoading = false;
  bookDropdownOpen = false;
  bookActiveIndex = -1;
  selectedBook: Book | null = null;

  private readonly destroyRef = inject(DestroyRef);
  private readonly globalLoader = inject(GlobalLoadingService);
  private readonly bookSearch$ = new Subject<string>();

  formData: { borrower_type: BorrowerType; member_id: any; book_id: any; notes: string } = {
    borrower_type: 'Student',
    member_id: null,
    book_id: null,
    notes: ''
  };

  private filters: Record<string, unknown> = {};

  tableConfig: TableConfig = {
    columns: [
      { key: 'book.title', header: 'Book Title', sortable: true },
      { key: 'member.first_name', header: 'Member', sortable: true },
      { key: 'borrower_type', header: 'Type', width: '90px', align: 'center' },
      { key: 'reservation_date', header: 'Hold Date', width: '110px' },
      { key: 'queue_position', header: 'Queue #', width: '90px', align: 'center' },
      { key: 'status', header: 'Status', type: 'badge', width: '120px', align: 'center' },
      { key: 'expiry_date', header: 'Expires', width: '110px' }
    ],
    actions: [
      {
        icon: 'cancel',
        label: 'Cancel Hold',
        color: 'warn',
        action: (row) => this.cancelReservation(row),
        show: (row) => row.status === 'Pending' || row.status === 'Available'
      },
      {
        icon: 'check_circle',
        label: 'Fulfill (Issue)',
        color: 'primary',
        action: (row) => this.fulfillReservation(row),
        show: (row) => row.status === 'Available'
      }
    ],
    pagination: true,
    serverSide: true,
    totalCount: 0,
    addButtonPermission: 'library.create',
    primaryButtonLabel: 'PLACE HOLD'
  };

  constructor(
    private libraryService: LibraryService,
    private auth: AuthService,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    this.bookSearch$.pipe(
      debounceTime(SEARCH_DEBOUNCE_MS),
      switchMap(term => this.fetchBooks(term)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe();
    this.loadReservations();
  }

  loadReservations(): void {
    this.loading = true;
    this.libraryService.getReservations(this.filters).subscribe({
      next: (res) => {
        this.reservations = res.data || [];
        if (res.meta) { this.tableConfig = { ...this.tableConfig, totalCount: res.meta.total }; }
        this.loading = false;
      },
      error: (e) => { this.errorHandler.showError(e); this.loading = false; }
    });
  }

  onAction(event: any): void {
    if (event.action === 'add') {
      this.openAddModal();
    }
  }

  onPaginationChange(e: PaginationEvent): void {
    this.filters = { ...this.filters, page: e.page + 1, per_page: e.pageSize };
    this.loadReservations();
  }

  openAddModal(): void {
    this.formData = { borrower_type: 'Student', member_id: null, book_id: null, notes: '' };
    this.selectedMember = null;
    this.clearBook();
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
  }

  onTypeChange(): void {
    this.onMemberChange(null);
  }

  onMemberChange(member: LibraryMember | null): void {
    this.selectedMember = member;
    this.formData.member_id = member?.id ?? null;
  }

  // ---------------------------------------------------------------------------
  // Book autosuggest
  // ---------------------------------------------------------------------------

  onBookInput(): void {
    this.selectedBook = null;
    this.formData.book_id = null;
    this.bookSearch$.next(this.bookSearch.trim());
  }

  onBookFocus(): void {
    if (this.bookResults.length && !this.selectedBook) {
      this.bookDropdownOpen = true;
    }
  }

  closeBookDropdown(): void {
    this.bookDropdownOpen = false;
    this.bookActiveIndex = -1;
  }

  onBookKeydown(event: KeyboardEvent): void {
    const count = this.bookResults.length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      this.bookDropdownOpen = true;
      this.bookActiveIndex = (this.bookActiveIndex + 1) % count;
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      this.bookActiveIndex = (this.bookActiveIndex - 1 + count) % count;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const pick = this.bookResults[this.bookActiveIndex];
      if (pick) { this.selectBook(pick); }
    } else if (event.key === 'Escape') {
      this.closeBookDropdown();
    }
  }

  selectBook(book: Book): void {
    this.selectedBook = book;
    this.formData.book_id = book.id;
    this.closeBookDropdown();
  }

  clearBook(): void {
    this.selectedBook = null;
    this.formData.book_id = null;
    this.bookSearch = '';
    this.bookResults = [];
    this.closeBookDropdown();
  }

  availabilityLabel(book: Book): string {
    const available = Number(book.available_copies || 0);
    const total = Number(book.total_copies || 0);
    return available > 0 ? `${available} of ${total} available` : `All ${total} taken — joins queue`;
  }

  private fetchBooks(term: string): Observable<unknown> {
    if (term.length < 2) {
      this.bookLoading = false;
      this.bookResults = [];
      this.closeBookDropdown();
      return of(null);
    }
    this.bookLoading = true;
    return this.globalLoader.silent(this.libraryService.getBooks({ search: term, per_page: BOOK_SUGGEST_LIMIT })).pipe(
      tap(res => {
        this.bookLoading = false;
        if (this.selectedBook) { return; }
        this.bookResults = res.data || [];
        this.bookActiveIndex = this.bookResults.length ? 0 : -1;
        this.bookDropdownOpen = true;
      }),
      catchError(() => {
        this.bookLoading = false;
        this.bookResults = [];
        return of(null);
      })
    );
  }

  saveReservation(): void {
    if (!this.formData.book_id || !this.formData.member_id || this.saving) { return; }
    const branchId = this.auth.currentUser()?.branch_id || 1;
    this.saving = true;
    this.libraryService.createReservation({ ...this.formData, branch_id: branchId }).subscribe({
      next: () => { this.saving = false; this.closeModal(); this.loadReservations(); },
      error: (e) => { this.saving = false; this.errorHandler.showError(e); }
    });
  }

  cancelReservation(row: LibraryReservation): void {
    if (!confirm('Cancel this book hold?')) { return; }
    this.libraryService.cancelReservation(row.id).subscribe({
      next: () => this.loadReservations(),
      error: (e) => this.errorHandler.showError(e)
    });
  }

  fulfillReservation(row: LibraryReservation): void {
    this.libraryService.fulfillReservation(row.id).subscribe({
      next: () => { alert('Reservation fulfilled into active loan!'); this.loadReservations(); },
      error: (e) => this.errorHandler.showError(e)
    });
  }
}
