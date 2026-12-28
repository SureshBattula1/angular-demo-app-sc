import { Component, DestroyRef, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { LibraryService } from '../../services/library.service';
import { GradeService } from '../../../grades/services/grade.service';
import { SectionService } from '../../../sections/services/section.service';
import { BorrowerType, LibraryMember } from '../../../../core/models/library.model';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { AuthService } from '../../../../core/services/auth.service';
import { GlobalLoadingService } from '../../../../core/services/global-loading.service';

interface FilterOption {
  value: string;
  label: string;
}

const MEMBER_SUGGEST_LIMIT = 8;
const SEARCH_DEBOUNCE_MS = 300;

let nextPickerId = 0;

/**
 * Borrower lookup for library desks.
 * Students: class + section filters with name / admission # / roll # search.
 * Teachers & staff: name / employee ID search.
 */
@Component({
  selector: 'app-library-member-picker',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './library-member-picker.component.html',
  styleUrls: ['./library-member-picker.component.scss']
})
export class LibraryMemberPickerComponent implements OnInit, OnChanges {
  @Input() borrowerType: BorrowerType = 'Student';
  @Input() member: LibraryMember | null = null;
  @Input() compact = false;
  @Output() memberChange = new EventEmitter<LibraryMember | null>();

  readonly pickerId = `member-picker-${nextPickerId++}`;

  gradeOptions: FilterOption[] = [];
  sectionOptions: FilterOption[] = [];
  gradesLoading = false;
  sectionsLoading = false;
  filters = { grade: '', section: '' };
  searchTerm = '';
  results: LibraryMember[] = [];
  total = 0;
  loading = false;
  dropdownOpen = false;
  activeIndex = -1;

  private readonly destroyRef = inject(DestroyRef);
  private readonly globalLoader = inject(GlobalLoadingService);
  private readonly search$ = new Subject<void>();

  constructor(
    private libraryService: LibraryService,
    private gradeService: GradeService,
    private sectionService: SectionService,
    private auth: AuthService,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    this.search$.pipe(
      debounceTime(SEARCH_DEBOUNCE_MS),
      switchMap(() => this.fetchMembers()),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe();
    this.loadGrades();
  }

  ngOnChanges(changes: SimpleChanges): void {
    const typeChange = changes['borrowerType'];
    if (typeChange && !typeChange.firstChange && typeChange.previousValue !== typeChange.currentValue) {
      this.searchTerm = '';
      this.filters = { grade: '', section: '' };
      this.sectionOptions = [];
      this.resetResults();
      if (this.member) {
        this.memberChange.emit(null);
      }
    }
  }

  get isStudent(): boolean {
    return this.borrowerType === 'Student';
  }

  get placeholder(): string {
    return this.isStudent
      ? 'Type student name, admission # or roll #...'
      : 'Type teacher / staff name or employee ID...';
  }

  onGradeChange(): void {
    this.filters.section = '';
    this.sectionOptions = [];
    if (this.filters.grade) {
      this.loadSections(this.filters.grade);
    }
    this.search$.next();
  }

  onSectionChange(): void {
    this.search$.next();
  }

  onSearchInput(): void {
    this.search$.next();
  }

  onFocus(): void {
    if (this.results.length > 0) {
      this.dropdownOpen = true;
    } else {
      this.search$.next();
    }
  }

  closeDropdown(): void {
    this.dropdownOpen = false;
    this.activeIndex = -1;
  }

  onKeydown(event: KeyboardEvent): void {
    const count = this.results.length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      this.dropdownOpen = true;
      this.activeIndex = (this.activeIndex + 1) % count;
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      this.activeIndex = (this.activeIndex - 1 + count) % count;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const pick = this.results[this.activeIndex] ?? (count === 1 ? this.results[0] : null);
      if (pick) {
        this.select(pick);
      } else {
        this.search$.next();
      }
    } else if (event.key === 'Escape') {
      this.closeDropdown();
    }
  }

  select(member: LibraryMember): void {
    this.closeDropdown();
    this.memberChange.emit(member);
  }

  clear(): void {
    this.memberChange.emit(null);
  }

  subtitle(member: LibraryMember): string {
    const parts: string[] = [];
    if (this.isStudent) {
      if (member.admission_number) { parts.push(`Adm# ${member.admission_number}`); }
      if (member.grade) { parts.push(`Class ${member.grade}${member.section ? ' - ' + member.section : ''}`); }
      if (member.roll_number) { parts.push(`Roll ${member.roll_number}`); }
    } else {
      if (member.employee_id) { parts.push(`Emp ID ${member.employee_id}`); }
      if (member.designation) { parts.push(member.designation); }
    }
    if (!parts.length && member.email) { parts.push(member.email); }
    return parts.join(' · ');
  }

  initials(member: LibraryMember): string {
    return `${member.first_name?.[0] ?? ''}${member.last_name?.[0] ?? ''}`.toUpperCase() || '?';
  }

  private resetResults(): void {
    this.results = [];
    this.total = 0;
    this.closeDropdown();
  }

  private fetchMembers(): Observable<unknown> {
    const term = this.searchTerm.trim();
    const hasClassFilter = this.isStudent && !!this.filters.grade;
    if (term.length < 2 && !hasClassFilter) {
      this.loading = false;
      this.resetResults();
      return of(null);
    }

    const params: Record<string, unknown> = {
      role: this.borrowerType,
      per_page: MEMBER_SUGGEST_LIMIT,
      sort_by: 'first_name',
      sort_direction: 'asc'
    };
    if (term) { params['search'] = term; }
    if (this.isStudent) {
      if (this.filters.grade) { params['grade'] = this.filters.grade; }
      if (this.filters.section) { params['section'] = this.filters.section; }
    }

    this.loading = true;
    return this.globalLoader.silent(this.libraryService.getMembers(params)).pipe(
      tap(res => {
        this.results = res.data || [];
        this.total = (res as { meta?: { total?: number } }).meta?.total ?? this.results.length;
        this.activeIndex = this.results.length ? 0 : -1;
        this.dropdownOpen = true;
        this.loading = false;
      }),
      catchError(e => {
        this.loading = false;
        this.errorHandler.showError(e);
        return of(null);
      })
    );
  }

  private loadGrades(): void {
    const branchId = this.auth.currentUser()?.branch_id;
    this.gradesLoading = true;
    this.gradeService.getGrades(branchId ? { branch_id: branchId } : undefined).subscribe({
      next: (res) => {
        this.gradeOptions = (res.success && res.data)
          ? res.data.filter(g => g.is_active).map(g => ({ value: String(g.value), label: g.label }))
          : [];
        this.gradesLoading = false;
      },
      error: () => {
        this.gradeOptions = [];
        this.gradesLoading = false;
      }
    });
  }

  private loadSections(grade: string): void {
    const branchId = this.auth.currentUser()?.branch_id;
    const params: Record<string, unknown> = { grade_level: grade, per_page: 1000, is_active: true };
    if (branchId) { params['branch_id'] = branchId; }
    this.sectionsLoading = true;
    this.sectionService.getSections(params).subscribe({
      next: (res) => {
        if (this.filters.grade !== grade) { return; }
        const names = (res.success && res.data)
          ? res.data.filter((s: any) => s.is_active !== false).map((s: any) => String(s.name))
          : [];
        this.sectionOptions = Array.from(new Set(names)).map(name => ({ value: name, label: name }));
        this.sectionsLoading = false;
      },
      error: () => {
        this.sectionOptions = [];
        this.sectionsLoading = false;
      }
    });
  }
}
