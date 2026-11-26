import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subject as RxSubject } from 'rxjs';
import { skip, takeUntil } from 'rxjs/operators';

import { DataTableComponent } from '../../../../shared/components/data-table/data-table.component';
import {
  PaginationEvent,
  SearchEvent,
  SortEvent,
  TableConfig
} from '../../../../shared/components/data-table/data-table.interface';
import {
  AdvancedSearchConfig,
  SearchOption
} from '../../../../shared/components/advanced-search-sidebar/search-field.interface';
import {
  TIMETABLE_WEEKDAYS,
  TimetableClassSummary,
  TimetableService
} from '../../services/timetable.service';
import { BranchService } from '../../../branches/services/branch.service';
import { GradeService } from '../../../grades/services/grade.service';
import { SectionService } from '../../../sections/services/section.service';
import { SubjectService } from '../../../subjects/services/subject.service';
import { TeacherService } from '../../../teachers/services/teacher.service';
import { AcademicYearContextService } from '../../../../core/services/academic-year-context.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { PermissionService } from '../../../../core/services/permission.service';

interface TimetableClassRow extends TimetableClassSummary {
  class_code: string;
  class_label: string;
  branch_label: string;
  active_days_label: string;
  overrides_label: string;
  room_label: string;
  status_label: string;
}

@Component({
  selector: 'app-timetable-list',
  standalone: true,
  imports: [CommonModule, DataTableComponent],
  templateUrl: './timetable-list.component.html',
  styleUrls: ['./timetable-list.component.scss']
})
export class TimetableListComponent implements OnInit, OnDestroy {
  @ViewChild('dataTable') dataTable!: DataTableComponent;

  loading = false;
  rows: TimetableClassRow[] = [];
  currentFilters: Record<string, unknown> = {
    page: 1,
    per_page: 25
  };

  private selectedSearchBranchId: string | number | null = null;
  private selectedSearchGrade: string | null = null;
  private readonly destroy$ = new RxSubject<void>();

  tableConfig: TableConfig = {
    columns: [
      { key: 'class_code', header: 'Code', sortable: true, searchable: true, width: '120px' },
      { key: 'class_label', header: 'Class (Grade & Section)', sortable: true, searchable: true, width: '200px' },
      { key: 'branch_label', header: 'Branch', sortable: true, width: '170px' },
      { key: 'active_days_label', header: 'Active Days', width: '165px' },
      {
        key: 'weekly_periods_count',
        header: 'Weekly Periods',
        type: 'number',
        sortable: true,
        align: 'center',
        width: '130px'
      },
      {
        key: 'subjects_count',
        header: 'Subjects',
        type: 'number',
        sortable: true,
        align: 'center',
        width: '110px'
      },
      { key: 'overrides_label', header: 'Day-to-Day', align: 'center', width: '120px' },
      { key: 'room_label', header: 'Room', sortable: true, width: '110px' },
      {
        key: 'status_label',
        header: 'Status',
        type: 'badge',
        width: '110px',
        align: 'center',
        cellClass: (row: TimetableClassRow) =>
          row?.is_active === false || row?.status_label === 'Deactive'
            ? 'badge-danger'
            : 'badge-success'
      }
    ],
    actions: [
      {
        icon: 'visibility',
        label: 'View Timetable Calendar',
        action: (row: TimetableClassRow) => this.viewClassTimetable(row),
        permission: ['timetable.view', 'timetable.manage'],
        permissionMode: 'any'
      },
      {
        icon: 'edit',
        label: 'Edit Timetable',
        color: 'primary',
        action: (row: TimetableClassRow) => this.editClassTimetable(row),
        permission: ['timetable.edit', 'timetable.manage'],
        permissionMode: 'any'
      },
      {
        icon: 'delete',
        label: 'Delete Timetable',
        color: 'warn',
        action: (row: TimetableClassRow) => this.deleteClassTimetable(row),
        permission: ['timetable.delete', 'timetable.manage'],
        permissionMode: 'any'
      }
    ],
    selectable: true,
    pagination: true,
    searchable: true,
    advancedSearch: true,
    exportable: true,
    responsive: true,
    serverSide: true,
    totalCount: 0,
    pageSizeOptions: [10, 25, 50, 100],
    defaultPageSize: 25,
    addButtonPermission: ['timetable.create', 'timetable.manage'],
    addButtonPermissionMode: 'any'
  };

  advancedSearchConfig: AdvancedSearchConfig = {
    title: 'Advanced Timetable Search',
    width: '450px',
    showReset: true,
    showSaveSearch: false,
    fields: [
      {
        key: 'branch_id',
        label: 'Branch',
        type: 'select',
        placeholder: 'Select branch',
        icon: 'business',
        options: [],
        group: 'Basic Information'
      },
      {
        key: 'grade',
        label: 'Class (Grade)',
        type: 'select',
        placeholder: 'Select grade',
        icon: 'school',
        options: [],
        group: 'Basic Information'
      },
      {
        key: 'section',
        label: 'Section',
        type: 'select',
        placeholder: 'Select section',
        icon: 'view_module',
        options: [],
        group: 'Basic Information'
      },
      {
        key: 'day',
        label: 'Day of Week',
        type: 'select',
        placeholder: 'Monday – Saturday',
        icon: 'today',
        options: TIMETABLE_WEEKDAYS.map(d => ({ value: d, label: d })),
        group: 'Schedule Filters'
      },
      {
        key: 'schedule_mode',
        label: 'Operation Mode',
        type: 'select',
        placeholder: 'Weekly & Day-to-Day',
        icon: 'event_repeat',
        options: [
          { value: 'weekly', label: 'Weekly Default' },
          { value: 'daily', label: 'Day-to-Day Override' }
        ],
        group: 'Schedule Filters'
      },
      {
        key: 'effective_date',
        label: 'Effective Date',
        type: 'date',
        icon: 'event',
        group: 'Schedule Filters'
      },
      {
        key: 'subject_id',
        label: 'Subject',
        type: 'select',
        placeholder: 'All subjects',
        icon: 'subject',
        options: [],
        group: 'Assignment & Status'
      },
      {
        key: 'teacher_id',
        label: 'Teacher',
        type: 'select',
        placeholder: 'All teachers',
        icon: 'person',
        options: [],
        group: 'Assignment & Status'
      },
      {
        key: 'room_number',
        label: 'Room Number',
        type: 'text',
        placeholder: 'e.g., 101',
        icon: 'room',
        group: 'Assignment & Status'
      },
      {
        key: 'is_active',
        label: 'Status',
        type: 'select',
        placeholder: 'All statuses',
        icon: 'toggle_on',
        options: [
          { value: 'true', label: 'Active' },
          { value: 'false', label: 'Deactive' }
        ],
        group: 'Assignment & Status'
      }
    ]
  };

  constructor(
    private timetableService: TimetableService,
    private branchService: BranchService,
    private gradeService: GradeService,
    private sectionService: SectionService,
    private subjectService: SubjectService,
    private teacherService: TeacherService,
    private academicYearContext: AcademicYearContextService,
    private authService: AuthService,
    private permissionService: PermissionService,
    private errorHandler: ErrorHandlerService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.initializeFilterMetadata();
    this.loadClasses();

    this.academicYearContext.selectedYearId$
      .pipe(skip(1), takeUntil(this.destroy$))
      .subscribe(() => {
        this.currentFilters = { ...this.currentFilters, page: 1 };
        this.loadClasses();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private setFieldOptions(key: string, options: SearchOption[]): void {
    const field = this.advancedSearchConfig.fields.find(f => f.key === key);
    if (field) {
      field.options = options;
    }
  }

  private initializeFilterMetadata(): void {
    this.branchService.getBranches().subscribe({
      next: response => {
        const branches = response.data || [];
        const options = branches.map(b => ({
          value: b.id,
          label: `${b.name}${b.code ? ` (${b.code})` : ''}`
        }));
        this.setFieldOptions('branch_id', options);
        const defaultBranch =
          this.authService.currentUser()?.branch_id ??
          (branches.length === 1 ? branches[0].id : undefined);
        this.loadGrades(defaultBranch);
      },
      error: () => this.loadGrades()
    });

    this.subjectService.getSubjects({ per_page: 200 }).subscribe({
      next: response => {
        const list = Array.isArray(response.data) ? response.data : [];
        this.setFieldOptions(
          'subject_id',
          list.map(s => ({
            value: s.id,
            label: s.code ? `${s.name} (${s.code})` : s.name
          }))
        );
      }
    });

    this.loadTeachersForSearch();
  }

  private loadTeachersForSearch(branchId?: string | number | null): void {
    const params: Record<string, unknown> = {};
    if (branchId) {
      params['branch_id'] = branchId;
    }
    this.timetableService.getTeacherOptions(params).subscribe({
      next: response => {
        const list = Array.isArray(response.data) ? response.data : [];
        const teacherOptions: SearchOption[] = [
          { value: 'unassigned', label: 'Unassigned (No Teacher)' },
          ...list
            .filter(t => (t.user_id ?? t.id) != null && String(t.user_id ?? t.id).trim() !== '')
            .map(t => ({
              value: String(t.user_id ?? t.id),
              label:
                t.label ||
                `${t.full_name || `${t.first_name || ''} ${t.last_name || ''}`.trim() || 'Teacher'}${
                  t.employee_id ? ` (${t.employee_id})` : ''
                }`
            }))
        ];
        this.setFieldOptions('teacher_id', teacherOptions);
      },
      error: () => {
        const fallbackParams: Record<string, unknown> = { per_page: 200, is_active: true };
        if (branchId) {
          fallbackParams['branch_id'] = branchId;
        }
        this.teacherService.getTeachers(fallbackParams).subscribe({
          next: response => {
            const raw = response.data;
            const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
            const teacherOptions: SearchOption[] = [
              { value: 'unassigned', label: 'Unassigned (No Teacher)' },
              ...(list as Record<string, unknown>[])
                .filter(t => !t['deleted_at'] && (t['user_id'] ?? (t['user'] as Record<string, unknown> | undefined)?.['id']) != null)
                .map(t => {
                  const userObj = (t['user'] as Record<string, unknown> | undefined) || undefined;
                  const userName = userObj
                    ? `${userObj['first_name'] || ''} ${userObj['last_name'] || ''}`.trim()
                    : '';
                  const name =
                    userName ||
                    String(t['full_name'] || `${t['first_name'] || ''} ${t['last_name'] || ''}`).trim();
                  const emp = t['employee_id'] ? ` (${t['employee_id']})` : '';
                  return {
                    value: String(t['user_id'] ?? userObj?.['id']),
                    label: `${name || 'Teacher'}${emp}`
                  };
                })
            ];
            this.setFieldOptions('teacher_id', teacherOptions);
          }
        });
      }
    });
  }

  private loadGrades(branchId?: string | number): void {
    const params: Record<string, unknown> = {};
    if (branchId) {
      params['branch_id'] = branchId;
    }
    this.gradeService.getGrades(params).subscribe({
      next: response => {
        const options = (response.data || [])
          .filter(g => g.is_active !== false)
          .map(g => ({ value: g.value, label: g.label }));
        this.setFieldOptions('grade', options);
      }
    });
  }

  private loadSectionsForSearch(branchId?: string | number | null, grade?: string | null): void {
    const params: Record<string, unknown> = { per_page: 100 };
    if (branchId) {
      params['branch_id'] = branchId;
    }
    if (grade) {
      params['grade_level'] = grade;
    }
    this.sectionService.getSections(params).subscribe({
      next: response => {
        const sections = Array.isArray(response.data) ? response.data : [];
        const seen = new Set<string>();
        const options: SearchOption[] = [];
        for (const sec of sections) {
          const name = String(sec.name || '').trim();
          if (name && !seen.has(name)) {
            seen.add(name);
            options.push({ value: name, label: `Section ${name}` });
          }
        }
        this.setFieldOptions('section', options);
      }
    });
  }

  onSearchFieldChanged(event: { field: string; value: unknown }): void {
    if (event.field === 'branch_id') {
      this.selectedSearchBranchId = (event.value as string | number) || null;
      this.loadGrades(this.selectedSearchBranchId || undefined);
      this.loadSectionsForSearch(this.selectedSearchBranchId, this.selectedSearchGrade);
      this.loadTeachersForSearch(this.selectedSearchBranchId);
    } else if (event.field === 'grade') {
      this.selectedSearchGrade = (event.value as string) || null;
      this.loadSectionsForSearch(this.selectedSearchBranchId, this.selectedSearchGrade);
    }
  }

  loadClasses(): void {
    this.loading = true;
    const params: Record<string, unknown> = { ...this.currentFilters };
    const yearId = this.academicYearContext.effectiveYearId();
    if (yearId != null && params['academic_year_id'] == null) {
      params['academic_year_id'] = yearId;
    }

    this.timetableService.getTimetableClasses(params).subscribe({
      next: response => {
        const items = Array.isArray(response.data) ? response.data : [];
        this.rows = items.map(item => this.mapClassRow(item));
        const total = response.meta?.total ?? items.length;
        this.tableConfig = { ...this.tableConfig, totalCount: total };
        this.loading = false;
      },
      error: error => {
        this.errorHandler.showError(error);
        this.loading = false;
      }
    });
  }

  private mapClassRow(item: TimetableClassSummary): TimetableClassRow {
    const gradeStr = String(item.grade || '').trim();
    const secStr = String(item.section || '').trim();
    const isNumericGrade = /^\d+$/.test(gradeStr);
    const classCode = isNumericGrade ? `G${gradeStr}-${secStr}` : `${gradeStr}-${secStr}`;
    const classLabel = isNumericGrade
      ? `Grade ${gradeStr}${secStr}`
      : `${gradeStr} - ${secStr}`;

    const days = Array.isArray(item.active_days) ? item.active_days : [];
    const activeDaysLabel =
      days.length === 6
        ? 'Mon – Sat'
        : days.length === 5 && !days.includes('Saturday')
          ? 'Mon – Fri'
          : days.map(d => d.slice(0, 3)).join(', ') || 'Mon – Sat';

    return {
      ...item,
      class_code: classCode,
      class_label: classLabel,
      branch_label: item.branch?.name || '—',
      active_days_label: activeDaysLabel,
      overrides_label:
        item.daily_overrides_count > 0 ? `${item.daily_overrides_count} date(s)` : '—',
      room_label: item.room_number || '—',
      status_label: item.is_active === false ? 'Deactive' : 'Active'
    };
  }

  onPaginationChange(event: PaginationEvent): void {
    this.currentFilters = {
      ...this.currentFilters,
      page: event.page + 1,
      per_page: event.pageSize
    };
    this.loadClasses();
  }

  onSortChange(event: SortEvent): void {
    const columnMap: Record<string, string> = {
      class_code: 'grade',
      class_label: 'grade',
      branch_label: 'branch_id',
      weekly_periods_count: 'weekly_periods_count',
      subjects_count: 'subjects_count',
      room_label: 'room_number',
      status_label: 'is_active'
    };
    this.currentFilters = {
      ...this.currentFilters,
      sort_by: columnMap[event.field] || event.field,
      sort_direction: event.direction
    };
    this.loadClasses();
  }

  onAdvancedSearchChange(event: SearchEvent): void {
    this.currentFilters = {
      per_page: this.currentFilters['per_page'] || 25,
      ...event.filters,
      search: event.query || undefined,
      page: 1
    };
    this.loadClasses();
  }

  onSearchReset(): void {
    this.currentFilters = {
      page: 1,
      per_page: 25
    };
    this.selectedSearchBranchId = null;
    this.selectedSearchGrade = null;
    this.loadClasses();
  }

  onAction(event: { action: string; row: TimetableClassRow | null }): void {
    if (event.action === 'add') {
      const role = this.authService.currentUser()?.role;
      if (
        role === 'SuperAdmin' ||
        this.permissionService.hasAnyPermission(['timetable.create', 'timetable.manage'])
      ) {
        this.router.navigate(['/timetable/create']);
      } else {
        this.errorHandler.showError('You do not have permission to create timetables.');
      }
    }
  }

  onRowClick(row: TimetableClassRow): void {
    this.viewClassTimetable(row);
  }

  viewClassTimetable(row: TimetableClassSummary): void {
    const queryParams: Record<string, unknown> = {};
    if (row.branch_id) {
      queryParams['branch_id'] = row.branch_id;
    }
    this.router.navigate(['/timetable/class', row.grade, row.section], { queryParams });
  }

  editClassTimetable(row: TimetableClassSummary): void {
    const queryParams: Record<string, unknown> = {
      grade: row.grade,
      section: row.section,
      mode: 'weekly'
    };
    if (row.branch_id) {
      queryParams['branch_id'] = row.branch_id;
    }
    this.router.navigate(['/timetable/create'], { queryParams });
  }

  deleteClassTimetable(row: TimetableClassRow): void {
    if (!confirm(`Are you sure you want to delete the timetable for "${row.class_label}"?`)) {
      return;
    }
    const params: Record<string, unknown> = {};
    if (row.branch_id) {
      params['branch_id'] = row.branch_id;
    }
    if (row.academic_year_id) {
      params['academic_year_id'] = row.academic_year_id;
    }
    this.timetableService.deleteClassTimetable(row.grade, row.section, params).subscribe({
      next: response => {
        if (response.success) {
          this.errorHandler.showSuccess(`Timetable for ${row.class_label} deleted successfully.`);
          this.loadClasses();
        }
      },
      error: err => this.errorHandler.showError(err)
    });
  }

  onExport(format: 'excel' | 'pdf' | 'csv'): void {
    if (this.rows.length === 0) {
      this.errorHandler.showWarning('No class timetables to export.');
      return;
    }
    const headers = [
      'Code',
      'Class',
      'Branch',
      'Active Days',
      'Weekly Periods',
      'Subjects',
      'Day-to-Day Overrides',
      'Room',
      'Status'
    ];
    const csvLines = [
      headers.join(','),
      ...this.rows.map(r =>
        [
          r.class_code,
          r.class_label,
          r.branch_label,
          r.active_days_label,
          r.weekly_periods_count,
          r.subjects_count,
          r.daily_overrides_count,
          r.room_number || '',
          r.status_label
        ]
          .map(val => `"${String(val).replace(/"/g, '""')}"`)
          .join(',')
      )
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `timetables_${format}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.errorHandler.showSuccess('Timetables exported.');
  }
}
