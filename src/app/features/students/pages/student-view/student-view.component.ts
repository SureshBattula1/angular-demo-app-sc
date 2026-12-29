import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { StudentCrudService } from '../../services/student-crud.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ProfileVisibilityService } from '../../../../core/services/profile-visibility.service';
import { Student } from '../../../../core/models/student.model';
import { AttendanceService } from '../../../attendance/services/attendance.service';
import { LeaveService } from '../../../leaves/services/leave.service';
import { Leave, LeaveSummary } from '../../../../core/models/leave.model';
import { ExamScheduleService } from '../../../exams/services/exam-schedule.service';
import { ApiService } from '../../../../core/services/api.service';
import { FeeService } from '../../../fees/services/fee.service';
import { LibraryService } from '../../../library/services/library.service';
import { MediaUrlService } from '../../../../core/services/media-url.service';
// Import child components
import { StudentHeaderComponent } from './components/student-header/student-header.component';
import { StudentInfoComponent } from './components/student-info/student-info.component';
import { StudentAttendanceComponent } from './components/student-attendance/student-attendance.component';
import { StudentLeavesComponent } from './components/student-leaves/student-leaves.component';
import { StudentExamsComponent } from './components/student-exams/student-exams.component';
import { StudentFeesComponent } from './components/student-fees/student-fees.component';
import { StudentTransportComponent } from './components/student-transport/student-transport.component';
import { hasCompleteDateRange, isDateInInclusiveRange, toLocalDateParam } from '../../../../core/utils/local-date.util';

@Component({
  selector: 'app-student-view',
  standalone: true,
  imports: [
    CommonModule, 
    FormsModule, 
    MaterialModule, 
    StudentHeaderComponent,
    StudentInfoComponent,
    StudentAttendanceComponent,
    StudentLeavesComponent,
    StudentExamsComponent,
    StudentFeesComponent,
    StudentTransportComponent
  ],
  templateUrl: './student-view.component.html',
  styleUrls: ['./student-view.component.scss']
})
export class StudentViewComponent implements OnInit {
  student?: Student;
  isLoading = true;
  studentId!: string;
  showProfilePicture = false;
  profilePictureUrl = '';
  
  // Menu management with lazy loading
  activeMenu: 'info' | 'attendance' | 'leaves' | 'exams' | 'fees' | 'transport' | 'library' = 'info';
  loadedMenus = new Set<string>(['info']);
  
  // Flag to check if this is a student viewing their own profile
  isStudentView = false;

  // True when the logged-in user has the Student role (restricts view to Info only,
  // no delete, and only their own record — enforced on the backend too)
  isStudent = false;
  
  // Attendance data
  attendanceStats = {
    totalDays: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    percentage: 0
  };
  attendanceLoading = false;
  recentAttendance: any[] = [];
  filteredAttendance: any[] = [];
  
  // Date filters
  filterStartDate: Date;
  filterEndDate: Date;
  filterPreset = 'this_month';
  
  // Status filter
  statusFilter = 'all'; // Default to show all statuses
  
  // View mode for attendance records
  viewMode: 'list' | 'grid' = 'list';
  
  // Chart data
  chartData: any[] = [];
  chartLabels: string[] = [];

  // Leaves data
  studentLeaves: Leave[] = [];
  leavesSummary?: LeaveSummary;
  leavesLoading = false;

  // Exams data
  upcomingExams: any[] = [];
  examResults: any[] = [];
  examsLoading = false;

  // Fees data
  feePayments: any[] = [];
  pendingFees: any[] = [];
  totalPaid = 0;
  pendingCount = 0;
  feesLoading = false;

  // Library data
  bookIssues: any[] = [];
  libraryLoading = false;

  constructor(
    private studentCrudService: StudentCrudService,
    private attendanceService: AttendanceService,
    private leaveService: LeaveService,
    private examScheduleService: ExamScheduleService,
    private apiService: ApiService,
    private feeService: FeeService,
    private libraryService: LibraryService,
    private route: ActivatedRoute,
    private router: Router,
    private errorHandler: ErrorHandlerService,
    private authService: AuthService,
    private mediaUrl: MediaUrlService,
    private visibility: ProfileVisibilityService
  ) {
    // Initialize date filters to current month
    const now = new Date();
    this.filterStartDate = new Date(now.getFullYear(), now.getMonth(), 1);
    this.filterEndDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  }

  ngOnInit(): void {
    this.isStudent = this.authService.currentUser()?.role === 'Student';
    this.route.params.subscribe(params => {
      if (params['id']) {
        this.studentId = params['id'];
        this.loadStudent();
      }
    });
    
    // Check if this is a student viewing their own profile
    this.route.queryParams.subscribe(params => {
      this.isStudentView = params['studentView'] === 'true';
    });

    // Track student role (used to hide the Delete action on their own record)
    this.isStudent = this.authService.currentUser()?.role === 'Student';
  }
  
  /**
   * Handle menu click - implement lazy loading
   * Only load data when user clicks on a menu item for the first time
   */  
  get visibleMenus(): ('info' | 'attendance' | 'leaves' | 'exams' | 'fees' | 'transport' | 'library')[] {
    return this.visibility.studentTabs(this.isStudent || this.visibility.isOwnStudent(this.student?.user_id));
  }

  onMenuClick(menu: 'info' | 'attendance' | 'leaves' | 'exams' | 'fees' | 'transport' | 'library'): void {
    if (!this.visibleMenus.includes(menu)) {
      return;
    }
    this.activeMenu = menu;
    
    // Lazy load data only if not already loaded
    if (!this.loadedMenus.has(menu)) {
      this.loadedMenus.add(menu);
      
      switch(menu) {
        case 'attendance':
          this.loadAttendanceData();
          break;
        case 'leaves':
          this.loadLeavesData();
          break;
        case 'exams':
          this.loadExamsData();
          break;
        case 'fees':
          this.loadFeesData();
          break;
        case 'transport':
          break;
        case 'library':
          this.loadLibraryData();
          break;
        case 'info':
          // Info is always loaded with student data
          break;
      }
    }
  }

  loadStudent(): void {
    this.isLoading = true;
    
    this.studentCrudService.getStudent(this.studentId).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.student = response.data;
          if (this.isStudent) {
            const ownUserId = String(this.authService.currentUser()?.id ?? '');
            const recordUserId = String(this.student.user_id ?? this.student.user?.id ?? '');
            if (ownUserId && recordUserId && ownUserId !== recordUserId) {
              this.errorHandler.showError('You can only open your own profile.');
              this.router.navigate(['/dashboard']);
              return;
            }
          }
          
          // Initialize profile picture
          const imageCandidate =
            response.data.profile_picture_url ||
            response.data.profile_picture ||
            response.data.user?.avatar_url ||
            response.data.user?.avatar ||
            '';
          this.profilePictureUrl = this.mediaUrl.resolve(imageCandidate);
          this.showProfilePicture = !!this.profilePictureUrl;
          
          this.isLoading = false;
          
          // Don't auto-load data - it will be loaded when user clicks on menus
          // This implements true lazy loading
        }
      },
      error: (error) => {
        this.errorHandler.showError(error);
        this.isLoading = false;
        this.router.navigate(['/students']);
      }
    });
  }

  getGradeLabel(): string {
    return this.student?.grade_label || `Grade ${this.student?.grade}` || 'N/A';
  }

  onEdit(): void {
    this.router.navigate(['/students/edit', this.studentId]);
  }

  onDelete(): void {
    if (confirm(`Are you sure you want to delete student "${this.student?.first_name} ${this.student?.last_name}"?`)) {
      this.studentCrudService.deleteStudent(this.studentId).subscribe({
        next: (response) => {
          if (response.success) {
            this.errorHandler.showSuccess('Student deleted successfully');
            this.router.navigate(['/students']);
          }
        },
        error: (error) => {
          this.errorHandler.showError(error);
        }
      });
    }
  }

  onBack(): void {
    this.router.navigate(['/students']);
  }

  getFullName(): string {
    return `${this.student?.first_name || ''} ${this.student?.last_name || ''}`.trim();
  }

  getAge(): number {
    if (!this.student?.date_of_birth) return 0;
    const dob = new Date(this.student.date_of_birth);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  }

  getStatusColor(status: string): string {
    const colors: Record<string, string> = {
      'Active': 'primary',
      'Graduated': 'accent',
      'Left': 'warn',
      'Suspended': 'warn',
      'Expelled': 'warn'
    };
    return colors[status] || 'primary';
  }
  
  loadAttendanceData(): void {
    // Need to wait until student data is loaded to get user_id
    if (!this.student || !this.student.user_id) {

      return;
    }
    
    this.attendanceLoading = true;
    
    const userId = this.student.user_id || this.student.id;
    
    this.attendanceService.getStudentAttendance(userId, {
      from_date: toLocalDateParam(this.filterStartDate),
      to_date: toLocalDateParam(this.filterEndDate)
    }).subscribe({
      next: (response) => {
        // Backend returns: { success: true, data: [...], summary: {...} }
        // So response.data is the attendance array directly
        if (response.success && response.data && Array.isArray(response.data)) {
          // Map API response to component format
          this.recentAttendance = response.data.map((record: any) => ({
            date: record.date,
            dateObj: new Date(record.date),
            status: this.capitalizeStatus(record.status),
            markedBy: record.marked_by || 'System',
            remarks: record.remarks || ''
          }));
          

          
          // Apply initial filter
          this.applyDateFilter();
        } else {
          // If no data, set empty array

          this.recentAttendance = [];
          this.applyDateFilter();
        }
        this.attendanceLoading = false;
      },
      error: (error) => {
        console.error('Error loading attendance data:', error);
        // Don't show error toast if it's just missing data
        if (error.status !== 404) {
          this.errorHandler.showError('Failed to load attendance data');
        }
        this.recentAttendance = [];
        this.applyDateFilter();
        this.attendanceLoading = false;
      }
    });
  }
  
  /**
   * Capitalize status for consistency with UI
   */
  private capitalizeStatus(status: string): string {
    if (!status) return 'Present';
    
    // Map backend status to frontend display format
    const statusMap: Record<string, string> = {
      'present': 'Present',
      'absent': 'Absent',
      'late': 'Late',
      'excused': 'Excused',
      'Present': 'Present',
      'Absent': 'Absent',
      'Late': 'Late',
      'Excused': 'Excused'
    };
    
    return statusMap[status] || 'Present';
  }
  
  applyDateFilter(): void {
    if (!this.recentAttendance.length) return;
    
    // First filter by date range
    let filtered = this.recentAttendance.filter(record =>
      isDateInInclusiveRange(record.date, this.filterStartDate, this.filterEndDate)
    );
    
    // Then filter by status if not 'all'
    if (this.statusFilter !== 'all') {
      filtered = filtered.filter(record => record.status === this.statusFilter);
    }
    
    this.filteredAttendance = filtered;
    
    // Calculate stats for filtered data
    this.calculateStats();
    
    // Prepare chart data
    this.prepareChartData();
  }
  
  calculateStats(): void {
    const stats = {
      totalDays: this.filteredAttendance.length,
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
      percentage: 0
    };
    
    this.filteredAttendance.forEach(record => {
      switch(record.status) {
        case 'Present': stats.present++; break;
        case 'Absent': stats.absent++; break;
        case 'Late': stats.late++; break;
        case 'Excused': stats.excused++; break;
      }
    });
    
    stats.percentage = stats.totalDays > 0 
      ? parseFloat(((stats.present / stats.totalDays) * 100).toFixed(2))
      : 0;
    
    this.attendanceStats = stats;
  }
  
  prepareChartData(): void {
    // Count by status
    const statusCount: any = {
      'Present': 0,
      'Absent': 0,
      'Late': 0,
      'Excused': 0
    };
    
    this.filteredAttendance.forEach(record => {
      statusCount[record.status]++;
    });
    
    this.chartData = [
      { name: 'Present', value: statusCount['Present'], color: '#4caf50' },
      { name: 'Absent', value: statusCount['Absent'], color: '#f44336' },
      { name: 'Late', value: statusCount['Late'], color: '#ff9800' },
      { name: 'Excused', value: statusCount['Excused'], color: '#2196f3' }
    ];
  }
  
  onFilterPresetChange(preset: string): void {
    this.filterPreset = preset;
    const now = new Date();
    
    switch(preset) {
      case 'this_week': {
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay());
        this.filterStartDate = startOfWeek;
        this.filterEndDate = new Date();
        break;
      }
        
      case 'this_month':
        this.filterStartDate = new Date(now.getFullYear(), now.getMonth(), 1);
        this.filterEndDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        break;
        
      case 'last_month':
        this.filterStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        this.filterEndDate = new Date(now.getFullYear(), now.getMonth(), 0);
        break;
        
      case 'last_3_months':
        this.filterStartDate = new Date(now.getFullYear(), now.getMonth() - 3, 1);
        this.filterEndDate = new Date();
        break;
        
      case 'custom':
        // Keep current dates
        break;
    }
    
    if (preset !== 'custom') {
      this.loadAttendanceData();
    }
  }
  
  onDateRangeChange(): void {
    this.filterPreset = 'custom';
    if (hasCompleteDateRange(this.filterStartDate, this.filterEndDate)) {
      this.loadAttendanceData();
    }
  }
  
  onStatusFilterChange(status: string): void {
    this.statusFilter = status;
    this.applyDateFilter(); // Reapply filters with status
  }
  
  getAttendanceStatusColor(status: string): string {
    const colors: Record<string, string> = {
      'Present': 'success',
      'Absent': 'warn',
      'Late': 'accent',
      'Excused': 'primary'
    };
    return colors[status] || 'primary';
  }
  
  getAttendanceStatusIcon(status: string): string {
    const icons: Record<string, string> = {
      'Present': 'check_circle',
      'Absent': 'cancel',
      'Late': 'schedule',
      'Excused': 'event_available'
    };
    return icons[status] || 'help';
  }
  
  canEdit(): boolean {
    // Add your permission logic here
    // For now, return true for demonstration
    return !this.isStudent;
  }
  
  // Generate monthly calendars from attendance data
  getMonthsFromAttendance(): any[] {
    if (!this.filteredAttendance || this.filteredAttendance.length === 0) {
      return [];
    }
    
    // Group attendance by month
    const monthsMap = new Map<string, any>();
    const today = new Date();
    
    this.filteredAttendance.forEach(record => {
      const date = new Date(record.date);
      const monthKey = `${date.getFullYear()}-${date.getMonth()}`;
      
      if (!monthsMap.has(monthKey)) {
        monthsMap.set(monthKey, {
          year: date.getFullYear(),
          month: date.getMonth(),
          monthName: date.toLocaleDateString('en-US', { month: 'long' }),
          attendanceMap: new Map(),
          stats: { present: 0, absent: 0, late: 0, excused: 0 }
        });
      }
      
      const monthData = monthsMap.get(monthKey);
      monthData.attendanceMap.set(date.getDate(), record);
      
      // Update stats
      switch(record.status) {
        case 'Present': monthData.stats.present++; break;
        case 'Absent': monthData.stats.absent++; break;
        case 'Late': monthData.stats.late++; break;
        case 'Excused': monthData.stats.excused++; break;
      }
    });
    
    // Convert to array and generate calendar data
    return Array.from(monthsMap.values()).map(monthData => {
      const firstDay = new Date(monthData.year, monthData.month, 1);
      const lastDay = new Date(monthData.year, monthData.month + 1, 0);
      const emptyStart = Array(firstDay.getDay()).fill(null);
      
      const days = [];
      for (let d = 1; d <= lastDay.getDate(); d++) {
        const currentDate = new Date(monthData.year, monthData.month, d);
        days.push({
          date: d,
          attendance: monthData.attendanceMap.get(d),
          isToday: currentDate.toDateString() === today.toDateString()
        });
      }
      
      return {
        ...monthData,
        emptyStart,
        days
      };
    }).sort((a, b) => {
      // Sort by year and month (newest first)
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    });
  }
  
  // Get tooltip text for a day
  getAttendanceTooltip(day: any): string {
    if (!day.attendance) {
      return day.isToday ? 'Today - No attendance record' : 'No attendance record';
    }
    
    const date = new Date(day.attendance.date);
    const dateStr = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    let tooltip = `${dateStr}\nStatus: ${day.attendance.status}`;
    
    if (day.attendance.remarks) {
      tooltip += `\nRemarks: ${day.attendance.remarks}`;
    }
    
    if (day.attendance.markedBy) {
      tooltip += `\nMarked by: ${day.attendance.markedBy}`;
    }
    
    return tooltip;
  }

  /**
   * Load leaves data for the student
   */
  loadLeavesData(): void {
    if (!this.student || !this.student.user_id) {

      return;
    }
    
    this.leavesLoading = true;
    const userId = this.student.user_id || this.student.id;
    

    
    this.leaveService.getStudentLeaves(userId).subscribe({
      next: (response) => {
        if (response.success) {
          this.studentLeaves = response.data as Leave[] || [];
          this.leavesSummary = response.summary;

        } else {
          this.studentLeaves = [];
          this.leavesSummary = undefined;
        }
        this.leavesLoading = false;
      },
      error: (error) => {
        console.error('Error loading leaves data:', error);
        if (error.status !== 404) {
          this.errorHandler.showError('Failed to load leave data');
        }
        this.studentLeaves = [];
        this.leavesSummary = undefined;
        this.leavesLoading = false;
      }
    });
  }

  /**
   * Get leave status color
   */
  getLeaveStatusColor(status: string): string {
    const colors: Record<string, string> = {
      'Pending': '#ff9800',
      'Approved': '#4caf50',
      'Rejected': '#f44336',
      'Cancelled': '#9e9e9e'
    };
    return colors[status] || '#9e9e9e';
  }

  /**
   * Load exams data
   */
  loadExamsData(): void {
    // Wait until student data is loaded to get user_id
    if (!this.student || !this.student.user_id) {

      return;
    }
    
    this.examsLoading = true;
    
    // Use user_id (from users table) for API calls, not student table id
    const userId = this.student.user_id || this.student.id;
    
    // Load upcoming exam schedules
    this.examScheduleService.getSchedules({
      student_id: this.studentId,
      upcoming: true
    }).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.upcomingExams = response.data.map((schedule: any) => ({
            exam_name: schedule.exam?.name || 'Exam',
            subject_name: schedule.subject?.name || 'Subject',
            exam_date: schedule.exam_date,
            start_time: schedule.start_time,
            end_time: schedule.end_time,
            duration: schedule.duration,
            room_number: schedule.room_number,
            total_marks: schedule.total_marks,
            passing_marks: schedule.passing_marks
          }));
        } else {
          this.upcomingExams = [];
        }
      },
      error: (error) => {
        console.error('Error loading upcoming exams:', error);
        this.upcomingExams = [];
      }
    });

    // Load exam results - use user_id for the API call

    this.apiService.get(`/exam-marks/student/${userId}`).subscribe({
      next: (response: any) => {

        if (response.success && response.data) {

          this.examResults = response.data.map((result: any) => ({
            exam_name: result.exam_name || 'Exam',
            subject_name: result.subject_name || 'Subject',
            exam_date: result.exam_date,
            marks_obtained: result.marks_obtained,
            total_marks: result.total_marks,
            passing_marks: result.passing_marks,
            percentage: result.percentage,
            grade: result.grade,
            is_pass: result.is_pass
          }));

        } else {
          this.examResults = [];

        }
        this.examsLoading = false;
      },
      error: (error) => {
        console.error('Error loading exam results:', error);
        this.errorHandler.showError('Failed to load exam results');
        this.examResults = [];
        this.examsLoading = false;
      }
    });
  }

  /**
   * Get exam status class
   */
  getExamStatusClass(examDate: string): string {
    const examDateTime = new Date(examDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    examDateTime.setHours(0, 0, 0, 0);
    
    if (examDateTime < today) return 'status-past';
    if (examDateTime.getTime() === today.getTime()) return 'status-today';
    return 'status-upcoming';
  }

  /**
   * Get exam status text
   */
  getExamStatusText(examDate: string): string {
    const examDateTime = new Date(examDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    examDateTime.setHours(0, 0, 0, 0);
    
    const diffTime = examDateTime.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) return 'Past';
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    if (diffDays <= 7) return `In ${diffDays} days`;
    return 'Upcoming';
  }

  /**
   * Load fees data for the student
   */
  loadFeesData(): void {
    if (!this.student?.user_id) {
      return;
    }
    
    this.feesLoading = true;
    
    this.feeService.getStudentFees(this.student.user_id).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.feePayments = response.data.payments || [];
          this.pendingFees = response.data.pending_fees || [];
          this.totalPaid = response.data.total_paid || 0;
          this.pendingCount = response.data.pending_count || 0;
        } else {
          this.feePayments = [];
          this.pendingFees = [];
          this.totalPaid = 0;
          this.pendingCount = 0;
        }
        this.feesLoading = false;
      },
      error: (error) => {
        console.error('Error loading fees data:', error);
        this.errorHandler.showError('Failed to load fee information');
        this.feePayments = [];
        this.pendingFees = [];
        this.feesLoading = false;
      }
    });
  }

  /**
   * Load library data (book issues) for student
   */
  loadLibraryData(): void {
    if (!this.student || !this.student.id) {
      return;
    }
    
    this.libraryLoading = true;
    
    this.libraryService.getStudentIssues(this.student.user_id || this.student.id).subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.bookIssues = response.data || [];
        } else {
          this.bookIssues = [];
        }
        this.libraryLoading = false;
      },
      error: (error) => {
        console.error('Error loading library data:', error);
        this.errorHandler.showError('Failed to load library information');
        this.bookIssues = [];
        this.libraryLoading = false;
      }
    });
  }

  /**
   * Get fee status color
   */
  getFeeStatusColor(status: string): string {
    const colors: Record<string, string> = {
      'Pending': '#ff9800',
      'Completed': '#4caf50',
      'Failed': '#f44336',
      'Refunded': '#9e9e9e'
    };
    return colors[status] || '#9e9e9e';
  }

  /**
   * Get payment method icon
   */
  getPaymentMethodIcon(method: string): string {
    const icons: Record<string, string> = {
      'Cash': 'money',
      'Card': 'credit_card',
      'Online': 'payment',
      'Cheque': 'receipt',
      'Other': 'more_horiz'
    };
    return icons[method] || 'payment';
  }

  /**
   * Check if fee is overdue
   */
  isOverdue(fee: any): boolean {
    if (!fee.due_date) return false;
    const dueDate = new Date(fee.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return dueDate < today;
  }

  /**
   * Get count of overdue fees
   */
  getOverdueCount(): number {
    return this.pendingFees.filter(f => this.isOverdue(f)).length;
  }

  /**
   * Get result class based on performance
   */
  getResultClass(obtained: number, total: number, passing: number): string {
    const percentage = (obtained / total) * 100;
    if (percentage >= 90) return 'score-excellent';
    if (percentage >= 75) return 'score-good';
    if (percentage >= 60) return 'score-average';
    if (obtained >= passing) return 'score-pass';
    return 'score-fail';
  }

  /** Header handles avatar fallback; keep URL for retry after save. */
  onImageLoad(): void {}

  onImageError(): void {}

  /**
   * Get percentage
   */
  getPercentage(obtained: number, total: number): number {
    return Math.round((obtained / total) * 100);
  }

  /**
   * Get status class
   */
  getStatusClass(isPass: boolean): string {
    return isPass ? 'status-pass' : 'status-fail';
  }
}

