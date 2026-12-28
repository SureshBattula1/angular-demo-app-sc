import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTableModule } from '@angular/material/table';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PromotionService, PromotionBatch, PromotionStudentItem } from '../../services/promotion.service';
import { ExportService } from '../../../../shared/services/export.service';
import { RevertPromotionDialogComponent } from '../../components/revert-promotion-dialog/revert-promotion-dialog.component';
import { moduleBasePath } from '../../../../core/utils/settings-module-path.util';

@Component({
  selector: 'app-promotion-view',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTabsModule,
    MatTableModule,
    MatChipsModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatDialogModule,
    MatTooltipModule
  ],
  templateUrl: './promotion-view.component.html',
  styleUrls: ['./promotion-view.component.scss']
})
export class PromotionViewComponent implements OnInit {
  batchId = '';
  batch?: PromotionBatch;
  students: PromotionStudentItem[] = [];
  filteredStudents: PromotionStudentItem[] = [];
  summary: any = null;

  loading = true;
  isReverting = false;
  selectedTab = 0;
  searchTerm = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private promotionService: PromotionService,
    private exportService: ExportService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      this.batchId = params['batchId'];
      if (this.batchId) {
        this.loadBatchDetails();
      }
    });
  }

  loadBatchDetails(): void {
    this.loading = true;
    this.promotionService.getPromotionBatch(this.batchId).subscribe({
      next: (res: any) => {
        const data = res.data || res;
        this.batch = data.batch;
        this.students = data.students || [];
        this.summary = data.summary;
        this.filterStudents();
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.snackBar.open(err.error?.message || 'Failed to load batch details', 'Close', { duration: 4000 });
      }
    });
  }

  onTabChange(tabIndex: number): void {
    this.selectedTab = tabIndex;
    this.filterStudents();
  }

  filterStudents(): void {
    const search = this.searchTerm.toLowerCase().trim();

    this.filteredStudents = this.students.filter(s => {
      const matchesSearch = !search ||
        s.student_name.toLowerCase().includes(search) ||
        s.admission_number.toLowerCase().includes(search);

      if (!matchesSearch) return false;

      if (this.selectedTab === 1) return s.promotion_status === 'Promoted';
      if (this.selectedTab === 2) return s.promotion_status === 'Detained';
      if (this.selectedTab === 3) return s.promotion_status === 'Reverted';

      return true; // Tab 0: All
    });
  }

  revertBatch(): void {
    if (!this.batch) return;

    const dialogRef = this.dialog.open(RevertPromotionDialogComponent, {
      width: '560px',
      data: {
        batchId: this.batch.batch_id,
        fromGrade: this.batch.from_grade,
        toGrade: this.batch.to_grade,
        fromAcademicYear: this.batch.from_academic_year?.name,
        toAcademicYear: this.batch.to_academic_year?.name,
        totalStudents: this.batch.promoted_count,
        totalFeesCarried: this.batch.total_fees_carried_forward,
        isSingleStudent: false
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result && result.confirmed) {
        this.executeRevert([], result.reason);
      }
    });
  }

  revertSingleStudent(student: PromotionStudentItem): void {
    if (!this.batch || student.promotion_status === 'Reverted') return;

    const dialogRef = this.dialog.open(RevertPromotionDialogComponent, {
      width: '560px',
      data: {
        batchId: this.batch.batch_id,
        fromGrade: student.from_grade,
        toGrade: student.to_grade,
        fromAcademicYear: student.academic_year_from,
        toAcademicYear: student.academic_year_to,
        totalStudents: 1,
        totalFeesCarried: student.fee_carry_forward_amount,
        isSingleStudent: true,
        studentName: student.student_name
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result && result.confirmed) {
        this.executeRevert([student.student_id], result.reason);
      }
    });
  }

  executeRevert(studentIds: number[], reason: string): void {
    this.isReverting = true;
    const payload: any = { reason };
    if (studentIds.length > 0) {
      payload.student_ids = studentIds;
    }

    this.promotionService.revertPromotionBatch(this.batchId, payload).subscribe({
      next: (res: any) => {
        this.isReverting = false;
        this.snackBar.open(res.message || 'Rollback executed successfully', 'Dismiss', { duration: 4000 });
        this.loadBatchDetails();
      },
      error: (err) => {
        this.isReverting = false;
        this.snackBar.open(err.error?.message || 'Failed to execute rollback', 'Close', { duration: 4000 });
      }
    });
  }

  exportBatch(): void {
    if (this.students.length === 0) return;

    const headers = ['Batch ID', 'Admission Number', 'Student Name', 'From Grade', 'Target Grade', 'From Academic Year', 'To Academic Year', 'Promotion Status', 'Carried Forward Dues', 'Date'];
    const rows = this.students.map(s => [
      this.batchId,
      s.admission_number,
      s.student_name,
      s.from_grade,
      s.to_grade,
      s.academic_year_from,
      s.academic_year_to,
      s.promotion_status,
      s.fee_carry_forward_amount,
      s.created_at ? new Date(s.created_at).toLocaleDateString() : 'N/A'
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.map(val => `"${(val || '').toString().replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `promotion_batch_${this.batchId}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  onBack(): void {
    this.router.navigate([`${moduleBasePath(this.router, 'promotions')}/history`]);
  }

  formatDate(dateStr?: string | null): string {
    if (!dateStr) return 'N/A';
    return new Date(dateStr).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getPromotedCount(): number {
    return this.students.filter(s => s.promotion_status === 'Promoted').length;
  }

  getRetainedCount(): number {
    return this.students.filter(s => s.promotion_status === 'Detained').length;
  }

  getRevertedCount(): number {
    return this.students.filter(s => s.promotion_status === 'Reverted').length;
  }
}
