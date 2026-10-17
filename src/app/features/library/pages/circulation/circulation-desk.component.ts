import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, debounceTime, map, of, switchMap, tap } from 'rxjs';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { DataTableComponent } from '../../../../shared/components/data-table/data-table.component';
import { TableConfig } from '../../../../shared/components/data-table/data-table.interface';
import { LibraryService } from '../../services/library.service';
import { LibraryMemberPickerComponent } from '../../components/member-picker/library-member-picker.component';
import {
  BookIssue,
  BorrowerType,
  CopyCondition,
  CopyStatus,
  DeskCopySuggestion,
  LibraryMember,
  ReturnFineAction
} from '../../../../core/models/library.model';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { AuthService } from '../../../../core/services/auth.service';

type DeskMode = 'issue' | 'return';

interface CopySuggestState {
  results: DeskCopySuggestion[];
  loading: boolean;
  open: boolean;
  activeIndex: number;
  selected: DeskCopySuggestion | null;
}

interface ReturnFormState {
  barcode: string;
  copy_condition: CopyCondition;
  apply_fine: boolean;
  fine_action: Exclude<ReturnFineAction, 'waive'>;
  payment_method: string;
  waive_reason: string;
}

const COPY_SUGGEST_LIMIT = 5;
const SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-circulation-desk',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule, DataTableComponent, LibraryMemberPickerComponent],
  templateUrl: './circulation-desk.component.html',
  styleUrls: ['./circulation-desk.component.scss']
})
export class CirculationDeskComponent implements OnInit {
  activeTab: 'issue' | 'return' | 'renew' | 'overdue' = 'issue';
  submitting = false;

  // Issue Form
  issueForm: { borrower_type: BorrowerType; member_id: any; barcode: string; due_date: string; remarks: string } = {
    borrower_type: 'Student', member_id: null, barcode: '', due_date: '', remarks: ''
  };
  selectedMember: LibraryMember | null = null;

  // Copy autosuggest per station
  copySuggest: Record<DeskMode, CopySuggestState> = {
    issue: { results: [], loading: false, open: false, activeIndex: -1, selected: null },
    return: { results: [], loading: false, open: false, activeIndex: -1, selected: null }
  };

  private readonly destroyRef = inject(DestroyRef);
  private readonly copySearch$: Record<DeskMode, Subject<string>> = {
    issue: new Subject<string>(),
    return: new Subject<string>()
  };

  // Return Form
  returnForm: ReturnFormState = this.emptyReturnForm();

  // Renew Loans
  activeLoans: BookIssue[] = [];
  renewLoading = false;
  renewConfig: TableConfig = {
    columns: [
      { key: 'book.title', header: 'Book Title', sortable: true },
      { key: 'borrower_name', header: 'Borrower', width: '160px' },
      { key: 'issue_date', header: 'Issue Date', width: '120px' },
      { key: 'due_date', header: 'Due Date', width: '120px' },
      { key: 'renewed_count', header: 'Renewals', width: '90px', align: 'center' }
    ],
    actions: [
      { icon: 'autorenew', label: 'Renew (Extend)', color: 'primary', action: (row) => this.renewLoan(row) }
    ],
    pagination: true,
    showAddButton: false
  };

  // Overdue Loans
  overdueLoans: any[] = [];
  overdueLoading = false;
  overdueConfig: TableConfig = {
    columns: [
      { key: 'book.title', header: 'Book Title', sortable: true },
      { key: 'borrower_name', header: 'Borrower', width: '150px' },
      { key: 'borrower_type', header: 'Role', width: '90px', align: 'center' },
      { key: 'due_date', header: 'Due Date', width: '110px' },
      { key: 'days_overdue', header: 'Days Overdue', width: '110px', align: 'center' },
      { key: 'estimated_fine', header: 'Fine Accrued (₹)', width: '130px', align: 'right' }
    ],
    actions: [
      { icon: 'notifications_active', label: 'Send Notice', color: 'warn', action: (row) => this.sendReminder(row) }
    ],
    pagination: true,
    showAddButton: false
  };

  constructor(
    private libraryService: LibraryService,
    private auth: AuthService,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    (['issue', 'return'] as DeskMode[]).forEach(mode => {
      this.copySearch$[mode].pipe(
        debounceTime(SEARCH_DEBOUNCE_MS),
        switchMap(term => this.fetchCopies(mode, term)),
        takeUntilDestroyed(this.destroyRef)
      ).subscribe();
    });
  }

  /** Branch the desk issues from; copy lookups for checkout are scoped to it. */
  private get deskBranchId(): string | number {
    return this.auth.currentUser()?.branch_id || 1;
  }

  // ---------------------------------------------------------------------------
  // Borrower
  // ---------------------------------------------------------------------------

  onBorrowerTypeChange(): void {
    this.onMemberChange(null);
  }

  onMemberChange(member: LibraryMember | null): void {
    this.selectedMember = member;
    this.issueForm.member_id = member?.id ?? null;
  }

  // ---------------------------------------------------------------------------
  // Copy autosuggest (Issue + Return stations)
  // ---------------------------------------------------------------------------

  onCopyInput(mode: DeskMode): void {
    const state = this.copySuggest[mode];
    state.selected = null;
    this.copySearch$[mode].next(this.barcodeFor(mode));
  }

  onCopyFocus(mode: DeskMode): void {
    if (this.copySuggest[mode].results.length && !this.copySuggest[mode].selected) {
      this.copySuggest[mode].open = true;
    }
  }

  closeCopyDropdown(mode: DeskMode): void {
    this.copySuggest[mode].open = false;
    this.copySuggest[mode].activeIndex = -1;
  }

  onCopyKeydown(mode: DeskMode, event: KeyboardEvent): void {
    const state = this.copySuggest[mode];
    const count = state.results.length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      state.open = true;
      state.activeIndex = (state.activeIndex + 1) % count;
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      state.activeIndex = (state.activeIndex - 1 + count) % count;
    } else if (event.key === 'Escape') {
      this.closeCopyDropdown(mode);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const highlighted = state.open ? state.results[state.activeIndex] : null;
      if (highlighted && !state.selected) {
        this.selectCopy(mode, highlighted);
        return;
      }
      // Scanner flow: the barcode arrives followed by Enter, act on it immediately.
      if (mode === 'issue') {
        if (this.canIssue) { this.issueBook(); }
      } else {
        this.returnBook();
      }
    }
  }

  selectCopy(mode: DeskMode, copy: DeskCopySuggestion): void {
    const state = this.copySuggest[mode];
    state.selected = copy;
    this.setBarcode(mode, copy.barcode || copy.accession_number);
    this.closeCopyDropdown(mode);
  }

  clearSelectedCopy(mode: DeskMode): void {
    this.copySuggest[mode].selected = null;
    this.copySuggest[mode].results = [];
    this.setBarcode(mode, '');
    this.closeCopyDropdown(mode);
  }

  /** A suggestion is actionable at checkout only if available; at checkin only if issued. */
  isCopyActionable(mode: DeskMode, copy: DeskCopySuggestion): boolean {
    return mode === 'issue' ? copy.status === 'Available' : copy.status === 'Issued';
  }

  statusLabel(status: CopyStatus): string {
    return status === 'Issued' ? 'Issued / Taken' : status;
  }

  statusClass(status: CopyStatus): string {
    return `status-${status.toLowerCase()}`;
  }

  get issueCopyBlockedReason(): string | null {
    const copy = this.copySuggest.issue.selected;
    if (!copy || copy.status === 'Available') { return null; }
    if (copy.status === 'Issued' && copy.active_issue) {
      return `Already taken by ${copy.active_issue.borrower_name}${copy.active_issue.due_date ? ' (due ' + copy.active_issue.due_date + ')' : ''}. Return it first.`;
    }
    return `This copy is ${copy.status} and cannot be issued.`;
  }

  get canIssue(): boolean {
    return !!this.issueForm.member_id && !!this.issueForm.barcode.trim() && !this.submitting && !this.issueCopyBlockedReason;
  }

  private barcodeFor(mode: DeskMode): string {
    return (mode === 'issue' ? this.issueForm.barcode : this.returnForm.barcode).trim();
  }

  private setBarcode(mode: DeskMode, value: string): void {
    if (mode === 'issue') {
      this.issueForm.barcode = value;
    } else {
      this.returnForm.barcode = value;
    }
  }

  private fetchCopies(mode: DeskMode, term: string): Observable<unknown> {
    const state = this.copySuggest[mode];
    if (term.length < 2) {
      state.results = [];
      state.loading = false;
      this.closeCopyDropdown(mode);
      return of(null);
    }

    state.loading = true;
    return this.libraryService.lookupDeskCopies({
      q: term,
      mode,
      limit: COPY_SUGGEST_LIMIT,
      ...(mode === 'issue' ? { branch_id: this.deskBranchId } : {})
    }).pipe(
      map(res => res.data || []),
      tap(results => {
        state.loading = false;
        if (state.selected) { return; }
        state.results = results;
        state.activeIndex = results.length ? 0 : -1;
        state.open = true;
      }),
      catchError(() => {
        state.loading = false;
        state.results = [];
        return of(null);
      })
    );
  }

  private resetCopyState(mode: DeskMode): void {
    this.copySuggest[mode] = { results: [], loading: false, open: false, activeIndex: -1, selected: null };
  }

  // ---------------------------------------------------------------------------
  // Return fine handling
  // ---------------------------------------------------------------------------

  /** Loan of the copy picked at the return station, when known. */
  get returnLoan(): DeskCopySuggestion['active_issue'] {
    return this.copySuggest.return.selected?.active_issue ?? null;
  }

  /** True when the picked copy is known to be back on time (no fine possible). */
  get returnOnTime(): boolean {
    return !!this.returnLoan && this.returnLoan.days_overdue <= 0;
  }

  get returnFineAction(): ReturnFineAction {
    return this.returnForm.apply_fine ? this.returnForm.fine_action : 'waive';
  }

  private emptyReturnForm(): ReturnFormState {
    return {
      barcode: '',
      copy_condition: 'Good',
      apply_fine: true,
      fine_action: 'collect',
      payment_method: 'Cash',
      waive_reason: ''
    };
  }

  private returnSuccessMessage(res: any): string {
    let msg = 'Book returned successfully!';
    const amount = Number(res?.fine_amount || 0);
    if (amount > 0) {
      if (res.fine_action === 'collect') {
        msg += ` Overdue fine of ₹${amount} collected (${this.returnForm.payment_method}).`;
      } else if (res.fine_action === 'waive') {
        msg += ` Overdue fine of ₹${amount} waived.`;
      } else {
        msg += ` Overdue fine of ₹${amount} added to the borrower's pending dues.`;
      }
    }
    if (res?.reservation_held) {
      msg += ' (Note: Copy is now held for an active reservation!)';
    }
    return msg;
  }

  // ---------------------------------------------------------------------------
  // Desk actions
  // ---------------------------------------------------------------------------

  issueBook(): void {
    if (!this.canIssue) { return; }
    const branchId = this.deskBranchId;
    this.submitting = true;
    this.libraryService.issueViaDesk({
      branch_id: branchId,
      member_id: this.issueForm.member_id,
      borrower_type: this.issueForm.borrower_type,
      barcode: this.issueForm.barcode.trim(),
      due_date: this.issueForm.due_date || undefined,
      remarks: this.issueForm.remarks || undefined
    }).subscribe({
      next: () => {
        const name = this.selectedMember ? `${this.selectedMember.first_name} ${this.selectedMember.last_name}` : 'member';
        alert(`Success! Book issued to ${name}.`);
        this.issueForm.barcode = '';
        this.resetCopyState('issue');
        if (this.selectedMember) {
          this.selectedMember = { ...this.selectedMember, active_loans_count: (this.selectedMember.active_loans_count || 0) + 1 };
        }
        this.submitting = false;
      },
      error: (e) => {
        this.errorHandler.showError(e);
        this.submitting = false;
      }
    });
  }

  returnBook(): void {
    if (!this.returnForm.barcode.trim() || this.submitting) { return; }
    const fineAction = this.returnFineAction;
    this.submitting = true;
    this.libraryService.returnViaDesk({
      barcode: this.returnForm.barcode.trim(),
      copy_condition: this.returnForm.copy_condition,
      fine_action: fineAction,
      collect_fine: fineAction === 'collect',
      ...(fineAction === 'collect' ? { payment_method: this.returnForm.payment_method } : {}),
      ...(fineAction === 'waive' && this.returnForm.waive_reason.trim() ? { waive_reason: this.returnForm.waive_reason.trim() } : {})
    }).subscribe({
      next: (res: any) => {
        alert(this.returnSuccessMessage(res));
        this.returnForm = this.emptyReturnForm();
        this.resetCopyState('return');
        this.submitting = false;
      },
      error: (e) => {
        this.errorHandler.showError(e);
        this.submitting = false;
      }
    });
  }

  loadActiveForRenew(): void {
    this.renewLoading = true;
    this.libraryService.getActiveIssues().subscribe({
      next: (res) => {
        this.activeLoans = res.data || [];
        this.renewLoading = false;
      },
      error: (e) => { this.errorHandler.showError(e); this.renewLoading = false; }
    });
  }

  renewLoan(row: BookIssue): void {
    if (!confirm(`Renew loan for "${row.book?.title || 'Book'}"?`)) { return; }
    this.libraryService.renewBook(row.id).subscribe({
      next: () => {
        alert('Loan extended successfully!');
        this.loadActiveForRenew();
      },
      error: (e) => this.errorHandler.showError(e)
    });
  }

  loadOverdue(): void {
    this.overdueLoading = true;
    this.libraryService.getOverdueDesk().subscribe({
      next: (res) => {
        this.overdueLoans = res.data || [];
        this.overdueLoading = false;
      },
      error: (e) => { this.errorHandler.showError(e); this.overdueLoading = false; }
    });
  }

  sendReminder(row: any): void {
    this.libraryService.sendOverdueReminder(row.id).subscribe({
      next: () => alert(`Overdue notice reminder sent to ${row.borrower_name}!`),
      error: (e) => this.errorHandler.showError(e)
    });
  }

  onRenewAction(_event: any): void {}
  onOverdueAction(_event: any): void {}
}
