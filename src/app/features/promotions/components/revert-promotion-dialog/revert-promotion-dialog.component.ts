import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogModule, MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';

export interface RevertPromotionDialogData {
  batchId: string;
  fromGrade: string;
  toGrade: string;
  fromAcademicYear?: string;
  toAcademicYear?: string;
  totalStudents: number;
  totalFeesCarried?: number;
  isSingleStudent?: boolean;
  studentName?: string;
}

export interface RevertPromotionDialogResult {
  confirmed: boolean;
  reason: string;
}

@Component({
  selector: 'app-revert-promotion-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatCheckboxModule
  ],
  template: `
    <div class="revert-dialog-container">
      <div class="dialog-header">
        <div class="icon-circle">
          <mat-icon>replay</mat-icon>
        </div>
        <div class="header-text">
          <h2 mat-dialog-title>
            {{ data.isSingleStudent ? 'Revert Student Promotion' : 'Revert Promotion Batch' }}
          </h2>
          <p class="header-sub">
            {{ data.isSingleStudent 
              ? 'Roll back promotion for ' + data.studentName 
              : 'Roll back promotion for Batch ' + data.batchId }}
          </p>
        </div>
      </div>

      <mat-dialog-content class="dialog-content">
        <!-- Summary Card -->
        <div class="summary-card">
          <div class="summary-row">
            <span class="label">Scope:</span>
            <span class="value font-semibold">
              {{ data.fromGrade }} &rarr; {{ data.toGrade }}
            </span>
          </div>
          <div class="summary-row" *ngIf="data.fromAcademicYear && data.toAcademicYear">
            <span class="label">Years:</span>
            <span class="value">{{ data.fromAcademicYear }} &rarr; {{ data.toAcademicYear }}</span>
          </div>
          <div class="summary-row">
            <span class="label">Affected Students:</span>
            <span class="value font-bold text-accent">{{ data.totalStudents }} Student(s)</span>
          </div>
          <div class="summary-row" *ngIf="(data.totalFeesCarried || 0) > 0">
            <span class="label">Carried-Forward Dues:</span>
            <span class="value text-warn font-semibold">
              ₹{{ data.totalFeesCarried | number:'1.2-2' }}
            </span>
          </div>
        </div>

        <!-- Warning Callout -->
        <div class="warning-callout">
          <mat-icon class="warn-icon">error_outline</mat-icon>
          <div class="callout-content">
            <h4>Important Rollback Notice:</h4>
            <ul>
              <li>Students will be returned to <strong>{{ data.fromGrade }}</strong> in the previous academic year.</li>
              <li>Active enrollment in <strong>{{ data.toGrade }}</strong> will be deactivated.</li>
              <li *ngIf="(data.totalFeesCarried || 0) > 0">
                Any carried-forward dues created in target academic year will be <strong>removed and restored</strong>.
              </li>
              <li>This action is permanently logged in the audit trail.</li>
            </ul>
          </div>
        </div>

        <!-- Audit Reason Input -->
        <mat-form-field appearance="outline" class="full-width reason-field">
          <mat-label>Reason for Reversal *</mat-label>
          <textarea
            matInput
            rows="3"
            [(ngModel)]="reason"
            placeholder="e.g. Incorrect section mapped, student requested repeat, academic review..."
            required>
          </textarea>
          <mat-hint>Provide a clear rationale for the administrative audit log.</mat-hint>
        </mat-form-field>

        <div class="confirm-checkbox">
          <mat-checkbox [(ngModel)]="confirmedUnderstanding" color="warn">
            I understand this will roll back the student grade progression and fee balances.
          </mat-checkbox>
        </div>
      </mat-dialog-content>

      <mat-dialog-actions align="end" class="dialog-actions">
        <button mat-stroked-button (click)="onCancel()">Cancel</button>
        <button
          mat-raised-button
          color="warn"
          [disabled]="!confirmedUnderstanding || !reason.trim()"
          (click)="onConfirm()">
          <mat-icon>replay</mat-icon>
          Execute Rollback
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [`
    .revert-dialog-container {
      padding: 8px 4px;
      min-width: 480px;
      max-width: 580px;
    }
    .dialog-header {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 8px 16px 16px 16px;
      border-bottom: 1px solid rgba(0, 0, 0, 0.08);
    }
    .icon-circle {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: #fee2e2;
      color: #dc2626;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .header-text h2 {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
      color: #1e293b;
    }
    .header-sub {
      margin: 2px 0 0;
      font-size: 0.85rem;
      color: #64748b;
    }
    .dialog-content {
      padding: 20px 16px 8px 16px !important;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .summary-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      font-size: 0.9rem;
    }
    .summary-row .label {
      color: #64748b;
    }
    .summary-row .value {
      color: #0f172a;
    }
    .warning-callout {
      display: flex;
      gap: 12px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 8px;
      padding: 12px 14px;
    }
    .warn-icon {
      color: #d97706;
      font-size: 22px;
      width: 22px;
      height: 22px;
      margin-top: 2px;
    }
    .callout-content h4 {
      margin: 0 0 4px;
      font-size: 0.88rem;
      font-weight: 600;
      color: #92400e;
    }
    .callout-content ul {
      margin: 0;
      padding-left: 18px;
      font-size: 0.82rem;
      color: #78350f;
    }
    .callout-content li {
      margin-bottom: 2px;
    }
    .full-width {
      width: 100%;
    }
    .reason-field {
      margin-top: 4px;
    }
    .confirm-checkbox {
      margin-bottom: 4px;
      font-size: 0.88rem;
    }
    .dialog-actions {
      padding: 16px;
      gap: 12px;
      border-top: 1px solid rgba(0, 0, 0, 0.08);
    }
    .font-semibold { font-weight: 600; }
    .font-bold { font-weight: 700; }
    .text-accent { color: #2563eb; }
    .text-warn { color: #dc2626; }
  `]
})
export class RevertPromotionDialogComponent {
  reason = '';
  confirmedUnderstanding = false;

  constructor(
    public dialogRef: MatDialogRef<RevertPromotionDialogComponent, RevertPromotionDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: RevertPromotionDialogData
  ) {}

  onCancel(): void {
    this.dialogRef.close({ confirmed: false, reason: '' });
  }

  onConfirm(): void {
    if (this.confirmedUnderstanding && this.reason.trim()) {
      this.dialogRef.close({
        confirmed: true,
        reason: this.reason.trim()
      });
    }
  }
}
