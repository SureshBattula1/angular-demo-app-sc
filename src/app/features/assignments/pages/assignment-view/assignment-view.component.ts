import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { AssignmentService, AssignmentSubmissionReview } from '../../services/assignment.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { MediaUrlService } from '../../../../core/services/media-url.service';
import { ImagePreviewService } from '../../../../shared/services/image-preview.service';
import { AuthService } from '../../../../core/services/auth.service';
import {
  Assignment,
  AssignmentAttachment,
  isStudentAssignmentComplete,
  studentMyStatusLabel
} from '../../../../core/models/assignment.model';

@Component({
  selector: 'app-assignment-view',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule, HasPermissionDirective],
  templateUrl: './assignment-view.component.html',
  styleUrls: ['./assignment-view.component.scss']
})
export class AssignmentViewComponent implements OnInit {
  loading = false;
  assignment: Assignment | null = null;
  assignmentId?: string;
  submissionNote = '';
  submitting = false;
  submissions: AssignmentSubmissionReview[] = [];
  gradingId: string | null = null;

  constructor(
    private assignmentService: AssignmentService,
    private errorHandler: ErrorHandlerService,
    private mediaUrl: MediaUrlService,
    private imagePreview: ImagePreviewService,
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService
  ) {}

  isStudentView(): boolean {
    return this.authService.hasRole('Student');
  }

  isAssignmentComplete(): boolean {
    return isStudentAssignmentComplete(this.assignment);
  }

  studentStatusLabel(): string {
    return studentMyStatusLabel(this.assignment);
  }

  onMarkComplete(): void {
    if (!this.assignmentId || !this.isStudentView() || this.isAssignmentComplete() || this.submitting) {
      return;
    }
    this.submitting = true;
    this.assignmentService.submitMyAssignment(this.assignmentId, this.submissionNote).subscribe({
      next: response => {
        this.submitting = false;
        if (response.success) {
          this.errorHandler.showSuccess(response.message || 'Assignment marked complete');
          this.loadAssignment(this.assignmentId!);
        } else {
          this.errorHandler.showError(response.message || 'Could not submit');
        }
      },
      error: error => {
        this.submitting = false;
        this.errorHandler.showError(error);
      }
    });
  }

  ngOnInit(): void {
    this.assignmentId = this.route.snapshot.paramMap.get('id') || undefined;
    if (!this.assignmentId) {
      this.router.navigate(['/assignments']);
      return;
    }
    this.loadAssignment(this.assignmentId);
  }

  classLabel(): string {
    if (!this.assignment) {
      return '-';
    }
    const section = this.assignment.section?.trim();
    const parts = [this.assignment.grade, section || (this.assignment.grade ? 'All sections' : '')].filter(Boolean);
    return parts.join(' · ') || this.assignment.class_name || '-';
  }

  audienceLabel(): string {
    if (this.assignment?.audience_mode === 'custom') {
      return 'Selected students';
    }
    return 'All students in class';
  }

  statusClass(): string {
    const status = this.assignment?.status;
    if (status === 'Draft') {
      return 'status-draft';
    }
    if (status === 'Due') {
      return 'status-due';
    }
    return 'status-published';
  }

  attachmentName(file: AssignmentAttachment): string {
    return file.original_name || file.file_name || 'Attachment';
  }

  attachmentUrl(file: AssignmentAttachment): string {
    return this.mediaUrl.resolve(file.file_url || file.file_path);
  }

  isImageAttachment(file: AssignmentAttachment): boolean {
    const type = (file.file_type || '').toLowerCase();
    const name = this.attachmentName(file).toLowerCase();
    return type.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/.test(name);
  }

  previewAttachment(file: AssignmentAttachment): void {
    const url = this.attachmentUrl(file);
    if (!url) {
      return;
    }
    if (this.isImageAttachment(file)) {
      this.imagePreview.openImage(this.attachmentName(file), url);
      return;
    }
    window.open(url, '_blank', 'noopener');
  }

  onBack(): void {
    this.router.navigate(['/assignments']);
  }

  onEdit(): void {
    if (!this.assignment?.can_edit || !this.assignmentId) {
      return;
    }
    this.router.navigate(['/assignments/edit', this.assignmentId]);
  }

  onDelete(): void {
    if (!this.assignment?.can_edit || !this.assignmentId) {
      this.errorHandler.showError('Only the teacher who created this assignment can delete it.');
      return;
    }
    if (!confirm(`Delete assignment "${this.assignment.title}"? This cannot be undone.`)) {
      return;
    }
    this.assignmentService.deleteAssignment(this.assignmentId).subscribe({
      next: response => {
        if (response.success) {
          this.errorHandler.showSuccess(response.message || 'Assignment deleted');
          this.router.navigate(['/assignments']);
        } else {
          this.errorHandler.showError(response.message || 'Failed to delete assignment');
        }
      },
      error: error => this.errorHandler.showError(error)
    });
  }

  loadSubmissions(id: string): void {
    this.assignmentService.listSubmissions(id).subscribe({
      next: response => {
        this.submissions = response.data || [];
      },
      error: () => {
        this.submissions = [];
      }
    });
  }

  gradeSubmission(row: AssignmentSubmissionReview): void {
    if (!this.assignmentId || this.gradingId) {
      return;
    }
    this.gradingId = row.id;
    this.assignmentService.gradeSubmission(this.assignmentId, row.id, {
      marks_obtained: row.marks_obtained ?? null,
      feedback: row.feedback ?? null,
      status: 'Graded'
    }).subscribe({
      next: response => {
        this.gradingId = null;
        if (response.success) {
          this.errorHandler.showSuccess('Submission graded');
          this.loadSubmissions(this.assignmentId!);
        } else {
          this.errorHandler.showError(response.message || 'Could not grade submission');
        }
      },
      error: error => {
        this.gradingId = null;
        this.errorHandler.showError(error);
      }
    });
  }

  private loadAssignment(id: string): void {
    this.loading = true;
    this.assignmentService.getAssignment(id).subscribe({
      next: response => {
        this.assignment = response.data || null;
        if (this.assignment && this.isStudentView()) {
          this.submissionNote = this.assignment.my_submission?.submission_text || '';
        }
        if (this.assignment && !this.isStudentView()) {
          this.loadSubmissions(id);
        }
        if (!this.assignment) {
          this.errorHandler.showError('Assignment not found');
          this.router.navigate(['/assignments']);
        }
        this.loading = false;
      },
      error: error => {
        this.errorHandler.showError(error);
        this.loading = false;
        this.router.navigate(['/assignments']);
      }
    });
  }
}
