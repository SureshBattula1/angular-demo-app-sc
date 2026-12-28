import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject as RxSubject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import {
  TIMETABLE_WEEKDAYS,
  Timetable,
  TimetableBulkPeriodItem,
  TimetableBulkUpsertPayload,
  TimetableScheduleMode,
  TimetableService,
  TimetableWeekday,
  TimetableWritePayload
} from '../../services/timetable.service';
import {
  AcademicYear,
  AcademicYearService
} from '../../../settings/services/academic-year.service';
import { AcademicYearContextService } from '../../../../core/services/academic-year-context.service';
import { BranchService } from '../../../branches/services/branch.service';
import { GradeService } from '../../../grades/services/grade.service';
import { SectionService } from '../../../sections/services/section.service';
import { SubjectService } from '../../../subjects/services/subject.service';
import { SectionSubjectService } from '../../../subjects/services/section-subject.service';
import { TeacherService } from '../../../teachers/services/teacher.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { Section } from '../../../../core/models/section.model';

export interface EditablePeriodRow {
  uid: string;
  id?: string | number | null;
  period_number: number;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  subject_id: string | number | '';
  teacher_id: string | number | '';
  teacherAutoHinted?: boolean;
  room_number: string;
  is_active: boolean;
}

interface OptionItem {
  id: string | number;
  label: string;
}

interface TeacherOptionItem extends OptionItem {
  teacherRecordId?: string | number | null;
}

@Component({
  selector: 'app-timetable-form',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule
  ],
  templateUrl: './timetable-form.component.html',
  styleUrls: ['./timetable-form.component.scss']
})
export class TimetableFormComponent implements OnInit, OnDestroy {
  isEditSingleMode = false;
  editSlotId: string | number | null = null;

  loading = false;
  saving = false;
  loadingExisting = false;

  // Auto-selected Context
  academicYearId: string | number | '' = '';
  academicYears: AcademicYear[] = [];

  branchId: string | number | '' = '';
  branches: OptionItem[] = [];
  isBranchLocked = false;

  grade = '';
  grades: OptionItem[] = [];

  section = '';
  sections: Section[] = [];
  defaultSectionRoom = '';

  // Dropdown catalogs for Period Rows
  subjects: OptionItem[] = [];
  teachers: TeacherOptionItem[] = [];
  private fetchedTeachers: TeacherOptionItem[] = [];
  private extraSlotTeachers = new Map<string, TeacherOptionItem>();
  private subjectTeacherHint = new Map<string, string>();
  private subjectDefaultTeacherHint = new Map<string, string>();

  // Operation Mode: Weekly Default vs Day-to-Day
  scheduleMode: TimetableScheduleMode = 'weekly';
  isDefaultWeekly = true;

  weekdays: TimetableWeekday[] = [...TIMETABLE_WEEKDAYS];
  activeDayFlags: Record<TimetableWeekday, boolean> = {
    Monday: true,
    Tuesday: true,
    Wednesday: true,
    Thursday: true,
    Friday: true,
    Saturday: true
  };
  selectedWeekdayTab: TimetableWeekday = 'Monday';

  // Weekly periods stored per weekday (Monday - Saturday)
  weeklyPeriodsByDay: Record<TimetableWeekday, EditablePeriodRow[]> = {
    Monday: [],
    Tuesday: [],
    Wednesday: [],
    Thursday: [],
    Friday: [],
    Saturday: []
  };

  // Day-to-Day controls & periods
  effectiveDate = '';
  derivedDailyWeekday: TimetableWeekday | '' = '';
  dailySundayError = false;
  dailyPeriods: EditablePeriodRow[] = [];

  // Single-slot edit day (when editing /timetable/edit/:id directly)
  singleSlotDay: TimetableWeekday = 'Monday';
  singleSlotRow: EditablePeriodRow | null = null;

  defaultDurationMinutes = 45;
  private uidCounter = 0;
  private readonly destroy$ = new RxSubject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private timetableService: TimetableService,
    private academicYearService: AcademicYearService,
    private academicYearContext: AcademicYearContextService,
    private branchService: BranchService,
    private gradeService: GradeService,
    private sectionService: SectionService,
    private subjectService: SubjectService,
    private sectionSubjectService: SectionSubjectService,
    private teacherService: TeacherService,
    private authService: AuthService,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    this.initAcademicYears();

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.isEditSingleMode = true;
      this.editSlotId = idParam;
      this.initBranches(() => this.loadSingleSlotForEdit(idParam));
    } else {
      const q = this.route.snapshot.queryParamMap;
      const qMode = q.get('mode');
      if (qMode === 'daily') {
        this.scheduleMode = 'daily';
        this.isDefaultWeekly = false;
      } else {
        this.scheduleMode = 'weekly';
        this.isDefaultWeekly = true;
      }
      const qDate = q.get('date');
      this.effectiveDate = qDate || this.getNextWorkingDateIso();
      this.updateDerivedWeekdayFromDate();

      const presetBranch = q.get('branch_id') || '';
      const presetGrade = q.get('grade') || '';
      const presetSection = q.get('section') || '';

      this.initBranches(() => {
        if (presetBranch) {
          this.branchId = presetBranch;
        }
        this.loadBranchScopedResources(presetGrade, presetSection);
      });

      // Seed Period #1 on Monday & Daily so a fresh builder starts ready
      this.weeklyPeriodsByDay.Monday = [this.createNewPeriodRow(1, '08:30', this.defaultDurationMinutes)];
      this.dailyPeriods = [this.createNewPeriodRow(1, '08:30', this.defaultDurationMinutes)];
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private nextUid(): string {
    this.uidCounter += 1;
    return `period_${Date.now()}_${this.uidCounter}`;
  }

  readonly compareOptionIds = (a: unknown, b: unknown): boolean =>
    String(a ?? '') === String(b ?? '');

  trackByRowUid(_index: number, row: EditablePeriodRow): string {
    return row.uid;
  }

  private extractSlotTeacherUserId(slot: Timetable): string {
    const rawId = slot.teacher?.id ?? slot.teacher_id;
    return rawId != null && String(rawId).trim() !== '' ? String(rawId) : '';
  }

  private registerSlotTeachers(slots: Timetable[]): void {
    for (const slot of slots) {
      const uid = this.extractSlotTeacherUserId(slot);
      if (!uid || !slot.teacher) {
        continue;
      }
      const name = (
        slot.teacher.full_name ||
        `${slot.teacher.first_name || ''} ${slot.teacher.last_name || ''}`.trim()
      ).trim();
      if (!name) {
        continue;
      }
      const emp = slot.teacher.employee_id ? ` (${slot.teacher.employee_id})` : '';
      this.extraSlotTeachers.set(uid, {
        id: uid,
        teacherRecordId: null,
        label: `${name}${emp}`
      });
    }
    this.syncTeachersCatalog();
  }

  private syncTeachersCatalog(): void {
    const merged: TeacherOptionItem[] = [...this.fetchedTeachers];
    const seen = new Set(merged.map(t => String(t.id)));
    for (const [uid, item] of this.extraSlotTeachers.entries()) {
      if (!seen.has(uid)) {
        merged.push(item);
        seen.add(uid);
      }
    }
    this.teachers = merged;
  }

  private resolveTeacherWriteFields(teacherId: string | number | ''): {
    teacher_id: string | number | null;
    teacher_record_id: string | number | null;
  } {
    const normalized = teacherId != null ? String(teacherId).trim() : '';
    if (!normalized) {
      return { teacher_id: null, teacher_record_id: null };
    }
    const matched = this.teachers.find(t => String(t.id) === normalized);
    return {
      teacher_id: matched ? matched.id : normalized,
      teacher_record_id: matched?.teacherRecordId ?? null
    };
  }

  private getNextWorkingDateIso(): string {
    const d = new Date();
    if (d.getDay() === 0) {
      d.setDate(d.getDate() + 1);
    }
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  /** Auto-select Academic Year from active context, falling back to current year API. */
  private initAcademicYears(): void {
    const cached = this.academicYearContext.hydrateYearsFromCache();
    if (cached.length > 0) {
      this.academicYears = cached;
    }

    const effectiveId = this.academicYearContext.effectiveYearId();
    if (effectiveId != null) {
      this.academicYearId = effectiveId;
    }

    this.academicYearService
      .getList({ per_page: 100 })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const list = Array.isArray(res.data) ? res.data : [];
          if (list.length > 0) {
            this.academicYears = list;
          }
          if (!this.academicYearId) {
            const current = this.academicYears.find(y => y.is_current) || this.academicYears[0];
            if (current) {
              this.academicYearId = current.id;
            }
          }
        }
      });
  }

  /** Auto-select Branch from logged-in user or single accessible branch. */
  private initBranches(afterLoaded?: () => void): void {
    const user = this.authService.currentUser();
    const userBranchId = user?.branch_id ?? null;
    const isSuperAdmin = user?.role === 'SuperAdmin';

    this.branchService
      .getBranches()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const list = res.data || [];
          this.branches = list.map(b => ({
            id: b.id,
            label: b.code ? `${b.name} (${b.code})` : b.name
          }));

          if (userBranchId != null && String(userBranchId) !== '') {
            this.branchId = userBranchId;
            this.isBranchLocked = !isSuperAdmin && list.length <= 1;
          } else if (list.length === 1) {
            this.branchId = list[0].id;
            this.isBranchLocked = !isSuperAdmin;
          } else if (list.length > 0 && !this.branchId) {
            this.branchId = list[0].id;
          }

          if (afterLoaded) {
            afterLoaded();
          }
        },
        error: () => {
          if (afterLoaded) {
            afterLoaded();
          }
        }
      });
  }

  private loadSingleSlotForEdit(id: string | number): void {
    this.loading = true;
    this.timetableService
      .getTimetable(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const slot = res.data;
          if (!slot) {
            this.errorHandler.showError('Timetable slot not found.');
            this.router.navigate(['/timetable']);
            return;
          }

          if (slot.academic_year_id != null) {
            this.academicYearId = slot.academic_year_id;
          }
          this.branchId = slot.branch_id;
          this.grade = slot.grade;
          this.section = slot.section;
          this.scheduleMode = slot.schedule_mode === 'daily' ? 'daily' : 'weekly';
          this.isDefaultWeekly =
            this.scheduleMode === 'weekly' ? slot.is_default_weekly !== false : false;

          if (Array.isArray(slot.active_days) && slot.active_days.length > 0) {
            for (const d of this.weekdays) {
              this.activeDayFlags[d] = slot.active_days.includes(d);
            }
          }

          if (this.scheduleMode === 'daily' && slot.effective_date) {
            this.effectiveDate = slot.effective_date;
            this.updateDerivedWeekdayFromDate();
          }

          const validDay = this.weekdays.includes(slot.day as TimetableWeekday)
            ? (slot.day as TimetableWeekday)
            : 'Monday';
          this.singleSlotDay = validDay;
          this.selectedWeekdayTab = validDay;

          const start = (slot.start_time || '08:30').slice(0, 5);
          const end = (slot.end_time || '09:15').slice(0, 5);
          const dur = slot.duration_minutes || this.computeMinutesDiff(start, end) || 45;

          this.singleSlotRow = {
            uid: this.nextUid(),
            id: slot.id,
            period_number: Number(slot.period_number) || 1,
            start_time: start,
            end_time: end,
            duration_minutes: dur,
            subject_id: slot.subject_id != null ? String(slot.subject_id) : '',
            teacher_id: this.extractSlotTeacherUserId(slot),
            teacherAutoHinted: false,
            room_number: slot.room_number || '',
            is_active: slot.is_active !== false
          };

          this.registerSlotTeachers([slot]);
          this.loadBranchScopedResources(slot.grade, slot.section, false);
          this.loading = false;
        },
        error: err => {
          this.errorHandler.showError(err);
          this.loading = false;
          this.router.navigate(['/timetable']);
        }
      });
  }

  switchSingleToFullScheduleBuilder(): void {
    this.isEditSingleMode = false;
    this.singleSlotRow = null;
    if (this.grade && this.section) {
      this.loadExistingClassSchedule();
    }
  }

  onBranchChange(): void {
    this.grade = '';
    this.section = '';
    this.sections = [];
    this.subjects = [];
    this.loadBranchScopedResources();
  }

  private loadBranchScopedResources(
    presetGrade = '',
    presetSection = '',
    autoLoadSchedule = true
  ): void {
    const gradeParams: Record<string, unknown> = {};
    if (this.branchId) {
      gradeParams['branch_id'] = this.branchId;
    }

    this.gradeService
      .getGrades(gradeParams)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.grades = (res.data || [])
            .filter(g => g.is_active !== false)
            .map(g => ({ id: g.value, label: g.label }));

          if (presetGrade) {
            this.grade = presetGrade;
            this.onGradeChange(presetSection, autoLoadSchedule);
          }
        }
      });

    this.loadTeachers();
    this.loadFallbackSubjects();
  }

  private loadTeachers(): void {
    const params: Record<string, unknown> = {};
    if (this.branchId) {
      params['branch_id'] = this.branchId;
    }

    this.timetableService
      .getTeacherOptions(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const list = Array.isArray(res.data) ? res.data : [];
          this.fetchedTeachers = list
            .filter(t => (t.user_id ?? t.id) != null && String(t.user_id ?? t.id).trim() !== '')
            .map(t => ({
              id: String(t.user_id ?? t.id),
              teacherRecordId: t.teacher_record_id ?? null,
              label:
                t.label ||
                `${t.full_name || `${t.first_name || ''} ${t.last_name || ''}`.trim() || 'Teacher'}${
                  t.employee_id ? ` (${t.employee_id})` : ''
                }`
            }));
          this.syncTeachersCatalog();
        },
        error: () => {
          const fallbackParams: Record<string, unknown> = { per_page: 250, is_active: true };
          if (this.branchId) {
            fallbackParams['branch_id'] = this.branchId;
          }
          this.teacherService
            .getTeachers(fallbackParams)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: res => {
                const raw = res.data;
                const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
                const mapped: TeacherOptionItem[] = [];
                for (const t of list as Record<string, unknown>[]) {
                  if (t['deleted_at']) {
                    continue;
                  }
                  const userObj = (t['user'] as Record<string, unknown> | undefined) || undefined;
                  const resolvedUserId = t['user_id'] ?? userObj?.['id'];
                  if (resolvedUserId == null || String(resolvedUserId).trim() === '') {
                    continue;
                  }
                  const userName = userObj
                    ? `${userObj['first_name'] || ''} ${userObj['last_name'] || ''}`.trim()
                    : '';
                  const name =
                    userName ||
                    String(t['full_name'] || `${t['first_name'] || ''} ${t['last_name'] || ''}`).trim();
                  const emp = t['employee_id'] ? ` (${t['employee_id']})` : '';
                  mapped.push({
                    id: String(resolvedUserId),
                    teacherRecordId: (t['id'] as string | number | undefined) ?? null,
                    label: `${name || 'Teacher'}${emp}`
                  });
                }
                this.fetchedTeachers = mapped;
                this.syncTeachersCatalog();
              }
            });
        }
      });
  }

  private loadFallbackSubjects(): void {
    const params: Record<string, unknown> = { per_page: 250 };
    if (this.branchId) {
      params['branch_id'] = this.branchId;
    }
    if (this.grade) {
      params['grade_level'] = this.grade;
    }
    this.subjectService
      .getSubjects(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const list = Array.isArray(res.data) ? res.data : [];
          this.subjectDefaultTeacherHint.clear();
          const activeList = list.filter(s => s.is_active !== false);
          for (const s of activeList) {
            const defaultTeacherId = s.teacher?.id ?? s.teacher_id;
            if (s.id != null && defaultTeacherId != null && String(defaultTeacherId).trim() !== '') {
              this.subjectDefaultTeacherHint.set(String(s.id), String(defaultTeacherId));
            }
          }
          this.subjects = activeList.map(s => ({
            id: String(s.id),
            label: s.code ? `${s.name} (${s.code})` : s.name
          }));
        }
      });
  }

  onGradeChange(presetSection = '', autoLoadSchedule = true): void {
    this.section = presetSection || '';
    this.sections = [];
    this.subjectTeacherHint.clear();
    this.loadFallbackSubjects();

    if (!this.grade) {
      return;
    }

    const secParams: Record<string, unknown> = {
      grade_level: this.grade,
      per_page: 100
    };
    if (this.branchId) {
      secParams['branch_id'] = this.branchId;
    }

    this.sectionService
      .getSections(secParams)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const list = Array.isArray(res.data) ? res.data : [];
          this.sections = list.filter(s => s.is_active !== false);

          if (!this.section && this.sections.length === 1) {
            this.section = this.sections[0].name;
          }
          if (this.section) {
            this.onSectionChange(autoLoadSchedule);
          }
        }
      });
  }

  onSectionChange(autoLoadSchedule = true): void {
    const matchedSection = this.sections.find(
      s => String(s.name).trim() === String(this.section).trim()
    );
    this.defaultSectionRoom = matchedSection?.room_number || '';

    if (matchedSection?.id != null) {
      this.sectionSubjectService
        .getSectionSubjects(matchedSection.id)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: res => {
            const nestedSubjects = (res.data as Record<string, unknown> | undefined)?.['subjects'];
            const assigned = Array.isArray(res.subjects)
              ? res.subjects
              : Array.isArray(nestedSubjects)
                ? nestedSubjects
                : Array.isArray(res.data)
                  ? res.data
                  : [];
            this.subjectTeacherHint.clear();
            const mappedSubjects: OptionItem[] = [];

            for (const item of assigned) {
              const subj = item.subject || item;
              const subjId = item.subject_id ?? subj?.id;
              if (subjId != null) {
                const assignedTeacherId = item.teacher?.id ?? item.teacher_id;
                if (assignedTeacherId != null && String(assignedTeacherId).trim() !== '') {
                  this.subjectTeacherHint.set(String(subjId), String(assignedTeacherId));
                }
                const subjName = subj?.name || `Subject #${subjId}`;
                const subjCode = subj?.code ? ` (${subj.code})` : '';
                mappedSubjects.push({ id: String(subjId), label: `${subjName}${subjCode}` });
              }
            }

            if (mappedSubjects.length > 0) {
              // Merge section-assigned subjects first + any additional grade subjects
              const seen = new Set(mappedSubjects.map(s => String(s.id)));
              const merged = [...mappedSubjects];
              for (const extra of this.subjects) {
                if (!seen.has(String(extra.id))) {
                  merged.push(extra);
                }
              }
              this.subjects = merged;
            }
          }
        });
    }

    if (autoLoadSchedule && !this.isEditSingleMode && this.grade && this.section) {
      this.loadExistingClassSchedule();
    }
  }

  onScheduleModeChange(mode: TimetableScheduleMode): void {
    this.scheduleMode = mode;
    if (mode === 'weekly') {
      this.isDefaultWeekly = true;
    } else {
      this.isDefaultWeekly = false;
      if (!this.effectiveDate) {
        this.effectiveDate = this.getNextWorkingDateIso();
      }
      this.updateDerivedWeekdayFromDate();
    }

    if (!this.isEditSingleMode && this.grade && this.section) {
      this.loadExistingClassSchedule();
    }
  }

  onActiveDayToggle(day: TimetableWeekday): void {
    const activeList = this.getActiveDaysList();
    if (activeList.length === 0) {
      // Keep at least one active day checked in weekly mode
      this.activeDayFlags[day] = true;
      this.errorHandler.showWarning('At least one weekday (Monday – Saturday) must remain active.');
      return;
    }

    if (!this.activeDayFlags[this.selectedWeekdayTab]) {
      this.selectedWeekdayTab = activeList[0];
    }

    if (
      this.activeDayFlags[day] &&
      this.weeklyPeriodsByDay[day].length === 0 &&
      !this.isEditSingleMode
    ) {
      this.weeklyPeriodsByDay[day] = [
        this.createNewPeriodRow(1, '08:30', this.defaultDurationMinutes)
      ];
    }
  }

  selectWeekdayTab(day: TimetableWeekday): void {
    if (!this.activeDayFlags[day]) {
      this.activeDayFlags[day] = true;
    }
    this.selectedWeekdayTab = day;
    if (this.weeklyPeriodsByDay[day].length === 0) {
      this.weeklyPeriodsByDay[day] = [
        this.createNewPeriodRow(1, '08:30', this.defaultDurationMinutes)
      ];
    }
  }

  getActiveDaysList(): TimetableWeekday[] {
    return this.weekdays.filter(d => this.activeDayFlags[d]);
  }

  onEffectiveDateChange(): void {
    this.updateDerivedWeekdayFromDate();
    if (!this.isEditSingleMode && this.scheduleMode === 'daily' && this.grade && this.section) {
      this.loadExistingClassSchedule();
    }
  }

  private updateDerivedWeekdayFromDate(): void {
    this.dailySundayError = false;
    if (!this.effectiveDate) {
      this.derivedDailyWeekday = '';
      return;
    }
    const parts = this.effectiveDate.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) {
      this.derivedDailyWeekday = '';
      return;
    }
    const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
    const dayIndex = dateObj.getDay(); // 0 = Sunday, 1 = Monday ... 6 = Saturday
    if (dayIndex === 0) {
      this.dailySundayError = true;
      this.derivedDailyWeekday = '';
      return;
    }
    const names: Record<number, TimetableWeekday> = {
      1: 'Monday',
      2: 'Tuesday',
      3: 'Wednesday',
      4: 'Thursday',
      5: 'Friday',
      6: 'Saturday'
    };
    this.derivedDailyWeekday = names[dayIndex] || '';
  }

  /** Load existing Weekly or Daily rows for the selected Class + Section into the editor. */
  loadExistingClassSchedule(): void {
    if (!this.branchId || !this.grade || !this.section) {
      return;
    }
    if (this.scheduleMode === 'daily' && (!this.effectiveDate || this.dailySundayError)) {
      return;
    }

    this.loadingExisting = true;
    const params: Record<string, unknown> = {
      branch_id: this.branchId,
      grade: this.grade,
      section: this.section,
      schedule_mode: this.scheduleMode
    };
    if (this.academicYearId) {
      params['academic_year_id'] = this.academicYearId;
    }
    if (this.scheduleMode === 'daily') {
      params['effective_date'] = this.effectiveDate;
    }

    this.timetableService
      .getTimetables(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const rows = Array.isArray(res.data) ? res.data : [];
          if (this.scheduleMode === 'weekly') {
            this.populateWeeklyFromApi(rows);
          } else {
            this.populateDailyFromApi(rows);
          }
          this.loadingExisting = false;
        },
        error: () => {
          this.loadingExisting = false;
        }
      });
  }

  private populateWeeklyFromApi(rows: Timetable[]): void {
    const freshMap: Record<TimetableWeekday, EditablePeriodRow[]> = {
      Monday: [],
      Tuesday: [],
      Wednesday: [],
      Thursday: [],
      Friday: [],
      Saturday: []
    };

    if (rows.length > 0) {
      this.registerSlotTeachers(rows);

      const sampleActive = rows.find(r => Array.isArray(r.active_days) && r.active_days.length > 0);
      if (sampleActive?.active_days) {
        for (const d of this.weekdays) {
          this.activeDayFlags[d] = sampleActive.active_days.includes(d);
        }
      } else {
        const presentDays = new Set(rows.map(r => r.day));
        for (const d of this.weekdays) {
          this.activeDayFlags[d] = presentDays.has(d);
        }
      }

      for (const r of rows) {
        if (this.weekdays.includes(r.day as TimetableWeekday)) {
          const dayKey = r.day as TimetableWeekday;
          const start = (r.start_time || '08:30').slice(0, 5);
          const end = (r.end_time || '09:15').slice(0, 5);
          freshMap[dayKey].push({
            uid: this.nextUid(),
            id: r.id,
            period_number: Number(r.period_number),
            start_time: start,
            end_time: end,
            duration_minutes: r.duration_minutes || this.computeMinutesDiff(start, end) || 45,
            subject_id: r.subject_id != null ? String(r.subject_id) : '',
            teacher_id: this.extractSlotTeacherUserId(r),
            teacherAutoHinted: false,
            room_number: r.room_number || '',
            is_active: r.is_active !== false
          });
        }
      }

      for (const d of this.weekdays) {
        freshMap[d].sort((a, b) => a.period_number - b.period_number);
        this.reindexRows(freshMap[d]);
      }
      this.weeklyPeriodsByDay = freshMap;
      const firstActive = this.getActiveDaysList()[0] || 'Monday';
      this.selectedWeekdayTab = firstActive;
      if (this.weeklyPeriodsByDay[firstActive].length === 0) {
        this.weeklyPeriodsByDay[firstActive] = [
          this.createNewPeriodRow(1, '08:30', this.defaultDurationMinutes)
        ];
      }
    } else {
      // Fresh class with no saved schedule yet
      for (const d of this.weekdays) {
        this.activeDayFlags[d] = true;
        freshMap[d] = [];
      }
      freshMap.Monday = [this.createNewPeriodRow(1, '08:30', this.defaultDurationMinutes)];
      this.weeklyPeriodsByDay = freshMap;
      this.selectedWeekdayTab = 'Monday';
    }
  }

  private populateDailyFromApi(rows: Timetable[]): void {
    if (rows.length > 0) {
      this.registerSlotTeachers(rows);
      const mapped = rows
        .map(r => {
          const start = (r.start_time || '08:30').slice(0, 5);
          const end = (r.end_time || '09:15').slice(0, 5);
          return {
            uid: this.nextUid(),
            id: r.id,
            period_number: Number(r.period_number),
            start_time: start,
            end_time: end,
            duration_minutes: r.duration_minutes || this.computeMinutesDiff(start, end) || 45,
            subject_id: r.subject_id != null ? String(r.subject_id) : '',
            teacher_id: this.extractSlotTeacherUserId(r),
            teacherAutoHinted: false,
            room_number: r.room_number || '',
            is_active: r.is_active !== false
          };
        })
        .sort((a, b) => a.period_number - b.period_number);
      this.reindexRows(mapped);
      this.dailyPeriods = mapped;
    } else {
      this.dailyPeriods = [this.createNewPeriodRow(1, '08:30', this.defaultDurationMinutes)];
    }
  }

  /** Prefill Day-to-Day editor from the class's Default Weekly schedule for that weekday. */
  loadDefaultWeeklyIntoDaily(): void {
    if (!this.branchId || !this.grade || !this.section || !this.derivedDailyWeekday) {
      this.errorHandler.showWarning('Select Class, Section, and a valid Monday–Saturday Effective Date first.');
      return;
    }
    const params: Record<string, unknown> = {
      branch_id: this.branchId,
      grade: this.grade,
      section: this.section,
      schedule_mode: 'weekly',
      day: this.derivedDailyWeekday
    };
    if (this.academicYearId) {
      params['academic_year_id'] = this.academicYearId;
    }

    this.loadingExisting = true;
    this.timetableService
      .getTimetables(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const rows = Array.isArray(res.data) ? res.data : [];
          if (rows.length === 0) {
            this.errorHandler.showInfo(
              `No Default Weekly periods found for ${this.derivedDailyWeekday}. Add periods manually below.`
            );
          } else {
            this.registerSlotTeachers(rows);
            this.dailyPeriods = rows
              .sort((a, b) => Number(a.period_number) - Number(b.period_number))
              .map((r, idx) => {
                const start = (r.start_time || '08:30').slice(0, 5);
                const end = (r.end_time || '09:15').slice(0, 5);
                return {
                  uid: this.nextUid(),
                  id: null, // New daily override rows
                  period_number: idx + 1,
                  start_time: start,
                  end_time: end,
                  duration_minutes: r.duration_minutes || this.computeMinutesDiff(start, end) || 45,
                  subject_id: r.subject_id != null ? String(r.subject_id) : '',
                  teacher_id: this.extractSlotTeacherUserId(r),
                  teacherAutoHinted: false,
                  room_number: r.room_number || '',
                  is_active: true
                };
              });
            this.errorHandler.showSuccess(
              `Loaded ${rows.length} period(s) from ${this.derivedDailyWeekday}'s Default Weekly schedule.`
            );
          }
          this.loadingExisting = false;
        },
        error: err => {
          this.errorHandler.showError(err);
          this.loadingExisting = false;
        }
      });
  }

  /** Copy current tab's sequential periods across all checked active weekdays (Mon–Sat). */
  copyCurrentDayToAllActiveDays(): void {
    const sourceRows = this.weeklyPeriodsByDay[this.selectedWeekdayTab] || [];
    if (sourceRows.length === 0) {
      this.errorHandler.showWarning(`Add at least one period on ${this.selectedWeekdayTab} before copying.`);
      return;
    }
    const targets = this.getActiveDaysList().filter(d => d !== this.selectedWeekdayTab);
    if (targets.length === 0) {
      this.errorHandler.showInfo('No other active weekdays are checked.');
      return;
    }

    for (const day of targets) {
      const existingByPeriod = new Map<number, string | number | null | undefined>();
      for (const old of this.weeklyPeriodsByDay[day] || []) {
        existingByPeriod.set(old.period_number, old.id);
      }
      this.weeklyPeriodsByDay[day] = sourceRows.map((row, index) => ({
        uid: this.nextUid(),
        id: existingByPeriod.get(index + 1) ?? null,
        period_number: index + 1,
        start_time: row.start_time,
        end_time: row.end_time,
        duration_minutes: row.duration_minutes,
        subject_id: row.subject_id,
        teacher_id: row.teacher_id,
        teacherAutoHinted: row.teacherAutoHinted,
        room_number: row.room_number,
        is_active: row.is_active
      }));
    }

    this.errorHandler.showSuccess(
      `Copied ${sourceRows.length} period(s) from ${this.selectedWeekdayTab} to ${targets.join(', ')}.`
    );
  }

  get activeEditorRows(): EditablePeriodRow[] {
    if (this.isEditSingleMode) {
      return this.singleSlotRow ? [this.singleSlotRow] : [];
    }
    if (this.scheduleMode === 'daily') {
      return this.dailyPeriods;
    }
    return this.weeklyPeriodsByDay[this.selectedWeekdayTab];
  }

  getDayPeriodCount(day: TimetableWeekday): number {
    return (this.weeklyPeriodsByDay[day] || []).filter(r => !!r.subject_id).length;
  }

  private createNewPeriodRow(
    periodNumber: number,
    startTime: string,
    durationMinutes: number
  ): EditablePeriodRow {
    const safeDuration = durationMinutes > 0 ? durationMinutes : 45;
    return {
      uid: this.nextUid(),
      id: null,
      period_number: periodNumber,
      start_time: startTime,
      end_time: this.addMinutesToTime(startTime, safeDuration),
      duration_minutes: safeDuration,
      subject_id: '',
      teacher_id: '',
      teacherAutoHinted: false,
      room_number: this.defaultSectionRoom || '',
      is_active: true
    };
  }

  addPeriodRow(): void {
    const list = this.activeEditorRows;
    if (list.length >= 20) {
      this.errorHandler.showWarning('Maximum 20 periods per day supported.');
      return;
    }
    const prev = list[list.length - 1];
    const nextStart = prev ? prev.end_time : '08:30';
    const nextDur = prev?.duration_minutes || this.defaultDurationMinutes || 45;
    list.push(this.createNewPeriodRow(list.length + 1, nextStart, nextDur));
    this.reindexRows(list);
  }

  removePeriodRow(index: number): void {
    const list = this.activeEditorRows;
    list.splice(index, 1);
    this.reindexRows(list);
  }

  movePeriodRow(index: number, direction: -1 | 1): void {
    const list = this.activeEditorRows;
    const target = index + direction;
    if (target < 0 || target >= list.length) {
      return;
    }
    const temp = list[index];
    list[index] = list[target];
    list[target] = temp;
    this.reindexRows(list);
  }

  private reindexRows(rows: EditablePeriodRow[]): void {
    rows.forEach((r, idx) => {
      r.period_number = idx + 1;
    });
  }

  /** Bidirectional Time & Duration calculation */
  onStartOrEndTimeChange(row: EditablePeriodRow): void {
    const diff = this.computeMinutesDiff(row.start_time, row.end_time);
    if (diff > 0) {
      row.duration_minutes = diff;
    }
  }

  onDurationMinutesChange(row: EditablePeriodRow): void {
    const mins = Number(row.duration_minutes);
    if (mins > 0 && row.start_time) {
      row.end_time = this.addMinutesToTime(row.start_time, mins);
    }
  }

  onSubjectSelect(row: EditablePeriodRow): void {
    if (!row.subject_id) {
      if (row.teacherAutoHinted) {
        row.teacher_id = '';
        row.teacherAutoHinted = false;
      }
      return;
    }

    if (!row.teacher_id || row.teacherAutoHinted) {
      const subjKey = String(row.subject_id);
      const hintedTeacher =
        this.subjectTeacherHint.get(subjKey) ?? this.subjectDefaultTeacherHint.get(subjKey);
      if (hintedTeacher != null && hintedTeacher !== '') {
        row.teacher_id = String(hintedTeacher);
        row.teacherAutoHinted = true;
      } else if (row.teacherAutoHinted) {
        row.teacher_id = '';
        row.teacherAutoHinted = false;
      }
    }
  }

  onTeacherSelect(row: EditablePeriodRow): void {
    row.teacherAutoHinted = false;
    row.teacher_id = row.teacher_id != null && String(row.teacher_id).trim() !== ''
      ? String(row.teacher_id)
      : '';
  }

  private computeMinutesDiff(start: string, end: string): number {
    const s = this.parseMinutes(start);
    const e = this.parseMinutes(end);
    if (s == null || e == null) {
      return 0;
    }
    return e - s;
  }

  private parseMinutes(hhmm: string): number | null {
    if (!hhmm || !hhmm.includes(':')) {
      return null;
    }
    const [h, m] = hhmm.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) {
      return null;
    }
    return h * 60 + m;
  }

  private addMinutesToTime(hhmm: string, addMins: number): string {
    const base = this.parseMinutes(hhmm) ?? 8 * 60 + 30;
    const total = Math.min(23 * 60 + 59, Math.max(0, base + addMins));
    const h = String(Math.floor(total / 60)).padStart(2, '0');
    const m = String(total % 60).padStart(2, '0');
    return `${h}:${m}`;
  }

  save(): void {
    if (!this.branchId || !this.grade || !this.section) {
      this.errorHandler.showWarning('Please select Branch, Class (Grade), and Section.');
      return;
    }

    if (this.scheduleMode === 'daily') {
      if (!this.effectiveDate || this.dailySundayError || !this.derivedDailyWeekday) {
        this.errorHandler.showWarning('Please pick a valid Monday – Saturday Effective Date for Day-to-Day operations.');
        return;
      }
    }

    if (this.isEditSingleMode && this.editSlotId != null && this.singleSlotRow) {
      this.saveSingleSlotUpdate();
      return;
    }

    this.saveBulkSchedule();
  }

  private saveSingleSlotUpdate(): void {
    const row = this.singleSlotRow!;
    if (!row.subject_id) {
      this.errorHandler.showWarning('Please select a Subject for this period.');
      return;
    }
    if (this.computeMinutesDiff(row.start_time, row.end_time) <= 0) {
      this.errorHandler.showWarning('End Time must be after Start Time.');
      return;
    }

    const selectedYear = this.academicYears.find(
      y => String(y.id) === String(this.academicYearId)
    );
    const teacherFields = this.resolveTeacherWriteFields(row.teacher_id);
    const payload: TimetableWritePayload = {
      branch_id: this.branchId,
      grade: this.grade,
      section: this.section,
      academic_year_id: this.academicYearId || null,
      academic_year: selectedYear?.name,
      schedule_mode: this.scheduleMode,
      is_default_weekly: this.scheduleMode === 'weekly' ? this.isDefaultWeekly : false,
      effective_date: this.scheduleMode === 'daily' ? this.effectiveDate : null,
      active_days: this.scheduleMode === 'weekly' ? this.getActiveDaysList() : null,
      day: this.scheduleMode === 'daily' ? this.derivedDailyWeekday : this.singleSlotDay,
      period_number: Number(row.period_number) || 1,
      start_time: row.start_time,
      end_time: row.end_time,
      duration_minutes: Number(row.duration_minutes) || null,
      subject_id: row.subject_id,
      teacher_id: teacherFields.teacher_id,
      teacher_record_id: teacherFields.teacher_record_id,
      room_number: row.room_number.trim() || null,
      is_active: row.is_active
    };

    this.saving = true;
    this.timetableService
      .updateTimetable(this.editSlotId!, payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.saving = false;
          if (res.success) {
            this.errorHandler.showSuccess('Timetable period updated successfully.');
            this.navigateToClassView();
          }
        },
        error: err => {
          this.saving = false;
          this.errorHandler.showError(err);
        }
      });
  }

  private saveBulkSchedule(): void {
    const periods: TimetableBulkPeriodItem[] = [];

    if (this.scheduleMode === 'weekly') {
      const activeDays = this.getActiveDaysList();
      if (activeDays.length === 0) {
        this.errorHandler.showWarning('Check at least one Active Weekday (Monday – Saturday).');
        return;
      }

      for (const day of activeDays) {
        const dayRows = (this.weeklyPeriodsByDay[day] || []).filter(
          r => r.subject_id !== '' && r.subject_id != null
        );
        for (let idx = 0; idx < dayRows.length; idx++) {
          const r = dayRows[idx];
          if (this.computeMinutesDiff(r.start_time, r.end_time) <= 0) {
            this.errorHandler.showWarning(
              `${day} Period #${idx + 1}: End Time (${r.end_time}) must be after Start Time (${r.start_time}).`
            );
            return;
          }
          const teacherFields = this.resolveTeacherWriteFields(r.teacher_id);
          periods.push({
            id: r.id ?? null,
            day,
            period_number: idx + 1,
            start_time: r.start_time,
            end_time: r.end_time,
            duration_minutes: Number(r.duration_minutes) || null,
            subject_id: r.subject_id,
            teacher_id: teacherFields.teacher_id,
            teacher_record_id: teacherFields.teacher_record_id,
            room_number: r.room_number.trim() || null,
            is_active: r.is_active
          });
        }
      }

      if (periods.length === 0) {
        this.errorHandler.showWarning(
          'Add at least one period with a Subject selected (use "Copy to All Active Days" to populate Monday – Saturday quickly).'
        );
        return;
      }
    } else {
      const filled = this.dailyPeriods.filter(r => r.subject_id !== '' && r.subject_id != null);
      if (filled.length === 0) {
        this.errorHandler.showWarning('Add at least one period with a Subject for this Day-to-Day schedule.');
        return;
      }
      for (let idx = 0; idx < filled.length; idx++) {
        const r = filled[idx];
        if (this.computeMinutesDiff(r.start_time, r.end_time) <= 0) {
          this.errorHandler.showWarning(
            `Period #${idx + 1}: End Time (${r.end_time}) must be after Start Time (${r.start_time}).`
          );
          return;
        }
        const teacherFields = this.resolveTeacherWriteFields(r.teacher_id);
        periods.push({
          id: r.id ?? null,
          day: this.derivedDailyWeekday,
          period_number: idx + 1,
          start_time: r.start_time,
          end_time: r.end_time,
          duration_minutes: Number(r.duration_minutes) || null,
          subject_id: r.subject_id,
          teacher_id: teacherFields.teacher_id,
          teacher_record_id: teacherFields.teacher_record_id,
          room_number: r.room_number.trim() || null,
          is_active: r.is_active
        });
      }
    }

    const selectedYear = this.academicYears.find(
      y => String(y.id) === String(this.academicYearId)
    );
    const payload: TimetableBulkUpsertPayload = {
      branch_id: this.branchId,
      grade: this.grade,
      section: this.section,
      academic_year_id: this.academicYearId || null,
      academic_year: selectedYear?.name,
      schedule_mode: this.scheduleMode,
      is_default_weekly: this.scheduleMode === 'weekly' ? this.isDefaultWeekly : false,
      effective_date: this.scheduleMode === 'daily' ? this.effectiveDate : null,
      active_days: this.scheduleMode === 'weekly' ? this.getActiveDaysList() : null,
      replace_scope: true,
      periods
    };

    this.saving = true;
    this.timetableService
      .bulkUpsertTimetable(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.saving = false;
          if (res.success) {
            this.errorHandler.showSuccess(res.message || 'Timetable saved successfully.');
            this.navigateToClassView();
          }
        },
        error: err => {
          this.saving = false;
          this.errorHandler.showError(err);
        }
      });
  }

  private navigateToClassView(): void {
    const queryParams: Record<string, unknown> = {};
    if (this.branchId) {
      queryParams['branch_id'] = this.branchId;
    }
    if (this.scheduleMode === 'daily' && this.effectiveDate) {
      queryParams['date'] = this.effectiveDate;
    }
    this.router.navigate(['/timetable/class', this.grade, this.section], { queryParams });
  }
}
