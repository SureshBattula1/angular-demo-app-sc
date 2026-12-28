import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Subject as RxSubject, combineLatest } from 'rxjs';
import { skip, takeUntil } from 'rxjs/operators';

import {
  ClassTimetableResponse,
  TIMETABLE_WEEKDAYS,
  Timetable,
  TimetableService
} from '../../services/timetable.service';
import { BranchService } from '../../../branches/services/branch.service';
import { GradeService } from '../../../grades/services/grade.service';
import { SectionService } from '../../../sections/services/section.service';
import { AcademicYearContextService } from '../../../../core/services/academic-year-context.service';
import { AuthService } from '../../../../core/services/auth.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';

export type CalendarViewMode = 'day' | 'week' | 'month';
export type ScheduleTabFilter = 'all' | 'weekly' | 'daily';

interface SelectOption {
  value: string | number;
  label: string;
}

export interface CalendarDayColumn {
  date: Date;
  isoDate: string;
  weekdayName: string; // 'Monday' .. 'Sunday'
  shortDay: string; // 'MON' .. 'SUN'
  dayNum: number;
  isToday: boolean;
  isSelected: boolean;
  isCurrentMonth: boolean;
  isActiveWeekday: boolean;
  hasDailyOverride: boolean;
  events: PositionedCalendarEvent[];
}

export interface PositionedCalendarEvent {
  slot: Timetable;
  topPx: number;
  heightPx: number;
  timeRangeLabel: string;
  subjectLabel: string;
  teacherLabel: string;
  roomLabel: string;
  paletteClass: string;
  isDailyOverride: boolean;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
];

const PASTEL_PALETTES = [
  'pastel-lavender',
  'pastel-sky',
  'pastel-mint',
  'pastel-amber',
  'pastel-rose'
];

@Component({
  selector: 'app-timetable-view',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './timetable-view.component.html',
  styleUrls: ['./timetable-view.component.scss']
})
export class TimetableViewComponent implements OnInit, OnDestroy {
  readonly hourHeightPx = 86;

  loading = false;
  showFilterPanel = false;

  // Class scope
  branchId: string | number | '' = '';
  branchName = '';
  academicYearLabel = '';
  grade = '';
  section = '';

  branches: SelectOption[] = [];
  grades: SelectOption[] = [];
  sections: SelectOption[] = [];

  // Calendar view state
  viewMode: CalendarViewMode = 'week';
  scheduleTab: ScheduleTabFilter = 'all';
  selectedDate: Date = this.stripTime(new Date());
  customDateIso = this.toIsoDate(new Date());
  selectedMonth = new Date().getMonth();
  selectedYear = new Date().getFullYear();

  months = MONTH_NAMES.map((label, idx) => ({ value: idx, label }));
  years: number[] = [];

  // Search & inline filters
  searchQuery = '';
  selectedSubjectFilter = '';
  selectedTeacherFilter = '';
  subjectFilterOptions: SelectOption[] = [];
  teacherFilterOptions: SelectOption[] = [];

  // Loaded schedule payload
  activeDays: string[] = [...TIMETABLE_WEEKDAYS];
  weeklyScheduleByDay: Record<string, Timetable[]> = {};
  dailyOverridesByDate: Record<string, Timetable[]> = {};

  // Computed calendar structures
  startHour = 8;
  endHour = 16;
  hourTicks: { hour: number; label: string }[] = [];
  weekColumns: CalendarDayColumn[] = [];
  dayColumn: CalendarDayColumn | null = null;
  monthWeeks: CalendarDayColumn[][] = [];

  nowTopPx: number | null = null;
  nowTimeLabel = '';

  private readonly paletteCache = new Map<string, string>();
  private readonly destroy$ = new RxSubject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private timetableService: TimetableService,
    private branchService: BranchService,
    private gradeService: GradeService,
    private sectionService: SectionService,
    private academicYearContext: AcademicYearContextService,
    private authService: AuthService,
    private permissionService: PermissionService,
    private errorHandler: ErrorHandlerService
  ) {
    const baseYear = new Date().getFullYear();
    for (let y = baseYear - 4; y <= baseYear + 5; y++) {
      this.years.push(y);
    }
  }

  ngOnInit(): void {
    this.loadBranches();

    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([params, query]) => {
        this.grade = params.get('grade') || '';
        this.section = params.get('section') || '';

        const qBranch = query.get('branch_id');
        if (qBranch) {
          this.branchId = qBranch;
        } else if (!this.branchId && this.authService.currentUser()?.branch_id) {
          this.branchId = this.authService.currentUser()?.branch_id ?? '';
        }

        const qDate = query.get('date');
        if (qDate) {
          const parsed = this.parseIsoDate(qDate);
          if (parsed) {
            this.setFocusedDate(parsed, false);
          }
        }

        this.loadGradesAndSections();
        if (this.grade && this.section) {
          this.loadSchedule();
        }
      });

    this.academicYearContext.selectedYearId$
      .pipe(skip(1), takeUntil(this.destroy$))
      .subscribe(() => {
        if (this.grade && this.section) {
          this.loadSchedule();
        }
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  canEditSchedule(): boolean {
    const role = this.authService.currentUser()?.role;
    if (role === 'SuperAdmin') {
      return true;
    }
    return this.permissionService.hasAnyPermission([
      'timetable.create',
      'timetable.edit',
      'timetable.manage'
    ]);
  }

  formatClassTitle(): string {
    const g = /^\d+$/.test(this.grade) ? `Grade ${this.grade}` : this.grade;
    return `${g} - Section ${this.section}`;
  }

  get totalGridHeightPx(): number {
    return Math.max(1, this.endHour - this.startHour) * this.hourHeightPx;
  }

  get rangeBadgeLabel(): string {
    if (this.viewMode === 'day') {
      return `${this.selectedDate.getDate()} ${SHORT_MONTHS[this.selectedDate.getMonth()]} ${this.selectedDate.getFullYear()}`;
    }
    if (this.viewMode === 'month') {
      return `1 ${SHORT_MONTHS[this.selectedMonth]} - ${this.daysInMonth(this.selectedYear, this.selectedMonth)} ${SHORT_MONTHS[this.selectedMonth]} ${this.selectedYear}`;
    }
    if (this.weekColumns.length > 0) {
      const first = this.weekColumns[0].date;
      const last = this.weekColumns[this.weekColumns.length - 1].date;
      if (first.getMonth() === last.getMonth()) {
        return `${first.getDate()} ${SHORT_MONTHS[first.getMonth()]} - ${last.getDate()} ${SHORT_MONTHS[last.getMonth()]} ${last.getFullYear()}`;
      }
      return `${first.getDate()} ${SHORT_MONTHS[first.getMonth()]} - ${last.getDate()} ${SHORT_MONTHS[last.getMonth()]} ${last.getFullYear()}`;
    }
    return '';
  }

  get activeFilterCount(): number {
    let count = 0;
    if (this.selectedSubjectFilter) count += 1;
    if (this.selectedTeacherFilter) count += 1;
    if (this.scheduleTab !== 'all') count += 1;
    return count;
  }

  private loadBranches(): void {
    this.branchService.getBranches().subscribe({
      next: res => {
        const list = res.data || [];
        this.branches = list.map(b => ({
          value: b.id,
          label: b.code ? `${b.name} (${b.code})` : b.name
        }));
        if (!this.branchId && list.length === 1) {
          this.branchId = list[0].id;
        }
      }
    });
  }

  private loadGradesAndSections(): void {
    const gradeParams: Record<string, unknown> = {};
    if (this.branchId) {
      gradeParams['branch_id'] = this.branchId;
    }
    this.gradeService.getGrades(gradeParams).subscribe({
      next: res => {
        this.grades = (res.data || [])
          .filter(g => g.is_active !== false)
          .map(g => ({ value: g.value, label: g.label }));
      }
    });

    if (this.grade) {
      const secParams: Record<string, unknown> = {
        grade_level: this.grade,
        per_page: 100
      };
      if (this.branchId) {
        secParams['branch_id'] = this.branchId;
      }
      this.sectionService.getSections(secParams).subscribe({
        next: res => {
          const list = Array.isArray(res.data) ? res.data : [];
          const unique = Array.from(new Set(list.map(s => String(s.name || '').trim()).filter(Boolean)));
          this.sections = unique.map(name => ({ value: name, label: `Section ${name}` }));
        }
      });
    }
  }

  onClassScopeChange(): void {
    if (!this.grade || !this.section) {
      return;
    }
    const queryParams: Record<string, unknown> = {};
    if (this.branchId) {
      queryParams['branch_id'] = this.branchId;
    }
    this.router.navigate(['/timetable/class', this.grade, this.section], { queryParams });
  }

  onGradeScopeChange(): void {
    this.section = '';
    this.sections = [];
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
    this.sectionService.getSections(secParams).subscribe({
      next: res => {
        const list = Array.isArray(res.data) ? res.data : [];
        const unique = Array.from(new Set(list.map(s => String(s.name || '').trim()).filter(Boolean)));
        this.sections = unique.map(name => ({ value: name, label: `Section ${name}` }));
        if (this.sections.length > 0) {
          this.section = String(this.sections[0].value);
          this.onClassScopeChange();
        }
      }
    });
  }

  loadSchedule(): void {
    this.loading = true;
    const params: Record<string, unknown> = {};
    if (this.branchId) {
      params['branch_id'] = this.branchId;
    }
    const yearId = this.academicYearContext.effectiveYearId();
    if (yearId != null) {
      params['academic_year_id'] = yearId;
    }

    this.timetableService.getTimetableByClass(this.grade, this.section, params).subscribe({
      next: (res: ClassTimetableResponse) => {
        const payload = res.data;
        this.weeklyScheduleByDay = payload?.schedule || {};
        this.dailyOverridesByDate = payload?.daily_overrides_by_date || {};
        this.activeDays =
          Array.isArray(payload?.active_days) && payload.active_days.length > 0
            ? payload.active_days
            : [...TIMETABLE_WEEKDAYS];
        this.branchName = payload?.branch?.name || '';
        this.academicYearLabel = payload?.academic_year || '';
        this.extractDynamicFilterCatalog();
        this.rebuildCalendar();
        this.loading = false;
      },
      error: err => {
        this.errorHandler.showError(err);
        this.loading = false;
      }
    });
  }

  private extractDynamicFilterCatalog(): void {
    const subjMap = new Map<string, string>();
    const teacherMap = new Map<string, string>();

    const collectFromList = (slots: Timetable[]) => {
      for (const s of slots) {
        if (s.subject_id != null && s.subject?.name) {
          subjMap.set(String(s.subject_id), s.subject.name);
        }
        if (s.teacher_id != null) {
          teacherMap.set(String(s.teacher_id), this.formatTeacherName(s));
        }
      }
    };

    Object.values(this.weeklyScheduleByDay).forEach(collectFromList);
    Object.values(this.dailyOverridesByDate).forEach(collectFromList);

    this.subjectFilterOptions = Array.from(subjMap.entries()).map(([value, label]) => ({
      value,
      label
    }));
    this.teacherFilterOptions = Array.from(teacherMap.entries()).map(([value, label]) => ({
      value,
      label
    }));
  }

  // ---- Navigation: Today / Prev / Next / Month / Year / Custom Date ----

  setViewMode(mode: CalendarViewMode): void {
    this.viewMode = mode;
    this.rebuildCalendar();
  }

  setScheduleTab(tab: ScheduleTabFilter): void {
    this.scheduleTab = tab;
    this.rebuildCalendar();
  }

  goToToday(): void {
    this.setFocusedDate(new Date(), true);
  }

  navigatePeriod(delta: -1 | 1): void {
    const next = new Date(this.selectedDate);
    if (this.viewMode === 'day') {
      next.setDate(next.getDate() + delta);
    } else if (this.viewMode === 'week') {
      next.setDate(next.getDate() + delta * 7);
    } else {
      next.setMonth(next.getMonth() + delta, 1);
    }
    this.setFocusedDate(next, true);
  }

  onMonthOrYearSelect(): void {
    const maxDay = this.daysInMonth(
      Number(this.selectedYear),
      Number(this.selectedMonth)
    );
    const safeDay = Math.min(this.selectedDate.getDate(), maxDay);
    const updated = new Date(
      Number(this.selectedYear),
      Number(this.selectedMonth),
      safeDay
    );
    this.setFocusedDate(updated, true);
  }

  onCustomDatePicked(): void {
    const parsed = this.parseIsoDate(this.customDateIso);
    if (parsed) {
      this.setFocusedDate(parsed, true);
    }
  }

  selectCalendarDay(col: CalendarDayColumn, openDayView = false): void {
    if (openDayView) {
      this.viewMode = 'day';
    }
    this.setFocusedDate(col.date, true);
  }

  private setFocusedDate(date: Date, rebuild: boolean): void {
    const clean = this.stripTime(date);
    this.selectedDate = clean;
    this.selectedMonth = clean.getMonth();
    this.selectedYear = clean.getFullYear();
    this.customDateIso = this.toIsoDate(clean);

    if (!this.years.includes(this.selectedYear)) {
      this.years = [...this.years, this.selectedYear].sort((a, b) => a - b);
    }

    if (rebuild) {
      this.rebuildCalendar();
    }
  }

  onFilterChanged(): void {
    this.rebuildCalendar();
  }

  resetInlineFilters(): void {
    this.searchQuery = '';
    this.selectedSubjectFilter = '';
    this.selectedTeacherFilter = '';
    this.scheduleTab = 'all';
    this.rebuildCalendar();
  }

  // ---- Calendar Grid Construction ----

  rebuildCalendar(): void {
    this.computeHourBounds();
    this.updateCurrentTimeIndicator();

    const monday = this.getMondayOfWeek(this.selectedDate);
    const cols: CalendarDayColumn[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      cols.push(this.buildDayColumn(d, d.getMonth() === this.selectedMonth));
    }
    this.weekColumns = cols;
    this.dayColumn = this.buildDayColumn(this.selectedDate, true);
    this.monthWeeks = this.buildMonthMatrix(this.selectedYear, this.selectedMonth);
  }

  private computeHourBounds(): void {
    let minMinutes = 8 * 60; // Default 8 AM
    let maxMinutes = 15 * 60; // Default 3 PM

    const inspectSlots = (slots: Timetable[]) => {
      for (const s of slots) {
        const st = this.parseMinutes(s.start_time);
        const et = this.parseMinutes(s.end_time);
        if (st != null && st < minMinutes) {
          minMinutes = st;
        }
        if (et != null && et > maxMinutes) {
          maxMinutes = et;
        }
      }
    };

    Object.values(this.weeklyScheduleByDay).forEach(inspectSlots);
    Object.values(this.dailyOverridesByDate).forEach(inspectSlots);

    this.startHour = Math.max(6, Math.floor(minMinutes / 60));
    this.endHour = Math.min(21, Math.ceil(maxMinutes / 60) + 1);
    if (this.endHour <= this.startHour + 4) {
      this.endHour = Math.min(21, this.startHour + 6);
    }

    this.hourTicks = [];
    for (let h = this.startHour; h <= this.endHour; h++) {
      this.hourTicks.push({ hour: h, label: this.formatHourLabel(h) });
    }
  }

  private updateCurrentTimeIndicator(): void {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const minBound = this.startHour * 60;
    const maxBound = this.endHour * 60;
    if (mins >= minBound && mins <= maxBound) {
      this.nowTopPx = ((mins - minBound) / 60) * this.hourHeightPx;
      this.nowTimeLabel = this.formatAmPmFromMinutes(mins);
    } else {
      this.nowTopPx = null;
      this.nowTimeLabel = '';
    }
  }

  private buildDayColumn(date: Date, isCurrentMonth: boolean): CalendarDayColumn {
    const iso = this.toIsoDate(date);
    const todayIso = this.toIsoDate(new Date());
    const selectedIso = this.toIsoDate(this.selectedDate);
    const weekdayName = this.getWeekdayName(date);
    const shortDay = weekdayName.slice(0, 3).toUpperCase();
    const isActiveWeekday = this.activeDays.includes(weekdayName);

    const dailyRows = this.dailyOverridesByDate[iso] || [];
    const hasDailyOverride = dailyRows.length > 0;

    let rawSlots: Timetable[] = [];
    if (this.scheduleTab === 'daily') {
      rawSlots = dailyRows;
    } else if (this.scheduleTab === 'weekly') {
      rawSlots = isActiveWeekday ? this.weeklyScheduleByDay[weekdayName] || [] : [];
    } else {
      rawSlots = hasDailyOverride
        ? dailyRows
        : isActiveWeekday
          ? this.weeklyScheduleByDay[weekdayName] || []
          : [];
    }

    const filtered = rawSlots.filter(slot => this.matchesSlotFilter(slot));
    const events = filtered.map(slot =>
      this.toPositionedEvent(slot, hasDailyOverride && slot.schedule_mode === 'daily')
    );

    return {
      date,
      isoDate: iso,
      weekdayName,
      shortDay,
      dayNum: date.getDate(),
      isToday: iso === todayIso,
      isSelected: iso === selectedIso,
      isCurrentMonth,
      isActiveWeekday,
      hasDailyOverride,
      events
    };
  }

  private buildMonthMatrix(year: number, month: number): CalendarDayColumn[][] {
    const firstOfMonth = new Date(year, month, 1);
    const gridStart = this.getMondayOfWeek(firstOfMonth);
    const weeks: CalendarDayColumn[][] = [];

    const cursor = new Date(gridStart);
    for (let w = 0; w < 6; w++) {
      const weekRow: CalendarDayColumn[] = [];
      for (let d = 0; d < 7; d++) {
        weekRow.push(this.buildDayColumn(new Date(cursor), cursor.getMonth() === month));
        cursor.setDate(cursor.getDate() + 1);
      }
      weeks.push(weekRow);
      if (cursor.getMonth() !== month && cursor.getDay() === 1 && w >= 4) {
        break;
      }
    }
    return weeks;
  }

  private matchesSlotFilter(slot: Timetable): boolean {
    if (
      this.selectedSubjectFilter &&
      String(slot.subject_id) !== String(this.selectedSubjectFilter)
    ) {
      return false;
    }
    if (
      this.selectedTeacherFilter &&
      String(slot.teacher_id || '') !== String(this.selectedTeacherFilter)
    ) {
      return false;
    }
    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      const subj = (slot.subject?.name || '').toLowerCase();
      const code = (slot.subject?.code || '').toLowerCase();
      const teacher = this.formatTeacherName(slot).toLowerCase();
      const room = (slot.room_number || '').toLowerCase();
      if (!subj.includes(q) && !code.includes(q) && !teacher.includes(q) && !room.includes(q)) {
        return false;
      }
    }
    return true;
  }

  private toPositionedEvent(
    slot: Timetable,
    isDailyOverride: boolean
  ): PositionedCalendarEvent {
    const startMins = this.parseMinutes(slot.start_time) ?? this.startHour * 60;
    const endMins =
      this.parseMinutes(slot.end_time) ??
      startMins + (slot.duration_minutes && slot.duration_minutes > 0 ? slot.duration_minutes : 45);
    const duration = Math.max(20, endMins - startMins);

    const topPx = Math.max(
      0,
      ((startMins - this.startHour * 60) / 60) * this.hourHeightPx + 2
    );
    const heightPx = Math.max(46, (duration / 60) * this.hourHeightPx - 5);

    const subjectLabel = slot.subject?.name || `Period #${slot.period_number}`;
    const paletteKey = String(slot.subject_id || subjectLabel);
    let paletteClass = this.paletteCache.get(paletteKey);
    if (!paletteClass) {
      paletteClass = PASTEL_PALETTES[this.paletteCache.size % PASTEL_PALETTES.length];
      this.paletteCache.set(paletteKey, paletteClass);
    }

    return {
      slot,
      topPx,
      heightPx,
      timeRangeLabel: `${this.formatAmPmFromMinutes(startMins)} - ${this.formatAmPmFromMinutes(endMins)}`,
      subjectLabel,
      teacherLabel: this.formatTeacherName(slot),
      roomLabel: slot.room_number || '',
      paletteClass,
      isDailyOverride
    };
  }

  // ---- Navigation Actions to Schedule Builder ----

  openWeeklyBuilder(): void {
    const queryParams: Record<string, unknown> = {
      grade: this.grade,
      section: this.section,
      mode: 'weekly'
    };
    if (this.branchId) {
      queryParams['branch_id'] = this.branchId;
    }
    this.router.navigate(['/timetable/create'], { queryParams });
  }

  openDailyOverrideForDate(isoDate?: string): void {
    const targetIso = isoDate || this.toIsoDate(this.selectedDate);
    const queryParams: Record<string, unknown> = {
      grade: this.grade,
      section: this.section,
      mode: 'daily',
      date: targetIso
    };
    if (this.branchId) {
      queryParams['branch_id'] = this.branchId;
    }
    this.router.navigate(['/timetable/create'], { queryParams });
  }

  onEventCardClick(ev: PositionedCalendarEvent, domEvent: Event): void {
    domEvent.stopPropagation();
    if (this.canEditSchedule() && ev.slot.id != null) {
      this.router.navigate(['/timetable/edit', ev.slot.id]);
    }
  }

  // ---- Date & Time Helpers ----

  private formatTeacherName(slot: Timetable): string {
    if (!slot.teacher) {
      return '';
    }
    return (
      slot.teacher.full_name ||
      `${slot.teacher.first_name || ''} ${slot.teacher.last_name || ''}`.trim()
    );
  }

  private stripTime(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  private getMondayOfWeek(d: Date): Date {
    const clean = this.stripTime(d);
    const day = clean.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
    const diff = day === 0 ? -6 : 1 - day;
    clean.setDate(clean.getDate() + diff);
    return clean;
  }

  private daysInMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
  }

  private getWeekdayName(d: Date): string {
    const names = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday'
    ];
    return names[d.getDay()];
  }

  private toIsoDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private parseIsoDate(iso: string): Date | null {
    const parts = (iso || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) {
      return null;
    }
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  private parseMinutes(hhmm?: string | null): number | null {
    if (!hhmm || !hhmm.includes(':')) {
      return null;
    }
    const [h, m] = hhmm.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) {
      return null;
    }
    return h * 60 + m;
  }

  private formatHourLabel(hour24: number): string {
    if (hour24 === 0) return '12 AM';
    if (hour24 < 12) return `${hour24} AM`;
    if (hour24 === 12) return '12 PM';
    return `${hour24 - 12} PM`;
  }

  private formatAmPmFromMinutes(totalMins: number): string {
    const h24 = Math.floor(totalMins / 60) % 24;
    const m = totalMins % 60;
    const suffix = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    if (m === 0) {
      return `${h12} ${suffix}`;
    }
    return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
  }
}
