import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogModule, MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

export interface RevertConfirmDialogData {
  batchId: string;
  entityType: string;
  totalRows: number;
  importedRows: number;
  completedAt?: string | null;
  daysSinceCompleted: number;
  isOver30Days: boolean;
  isSuperAdmin: boolean;
}

export interface RevertConfirmDialogResult {
  action: 'revert' | 'request_approval' | 'cancel';
  reason?: string;
  understoodWarning: boolean;
}

@Component({
  selector: 'app-revert-confirm-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule
  ],
  template: `
    <div class="revert-dialog-container">
      <div class="dialog-header" [class.warn-header]="data.isOver30Days">
        <mat-icon class="header-icon">{{ data.isOver30Days ? 'warning' : 'replay' }}</mat-icon>
        <h2 mat-dialog-title class="dialog-title">
          {{ data.isOver30Days && !data.isSuperAdmin ? 'Request Revert Approval' : 'Confirm Import Revert' }}
        </h2>
      </div>

      <mat-dialog-content class="dialog-content">
        <!-- Summary Box -->
        <div class="batch-summary-box">
          <div class="summary-item">
            <span class="label">Batch ID:</span>
            <span class="value font-mono">{{ data.batchId }}</span>
          </div>
          <div class="summary-item">
            <span class="label">Entity Type:</span>
            <span class="value capitalize">{{ data.entityType }}</span>
          </div>
          <div class="summary-item">
            <span class="label">Imported Records:</span>
            <span class="value">{{ data.importedRows }} of {{ data.totalRows }} records</span>
          </div>
          <div class="summary-item">
            <span class="label">Age:</span>
            <span class="value" [class.text-amber]="data.isOver30Days">
              {{ data.daysSinceCompleted }} day(s) ago
              <span *ngIf="data.isOver30Days" class="badge-tag">Over 30-Day Limit</span>
            </span>
          </div>
        </div>

        <!-- Warning / Recheck Info -->
        <div class="warning-callout" [class.danger]="data.isOver30Days">
          <mat-icon>info</mat-icon>
          <div class="callout-text">
            <strong>What will happen on revert:</strong>
            <ul>
              <li>All production {{ data.entityType === 'teacher' ? 'teacher' : 'student' }} records in this batch will be safely removed from production.</li>
              <li>Associated user login accounts, admissions, and enrollments will be deleted.</li>
              <li>Staging records will be preserved so you can edit, correct, and re-commit anytime.</li>
            </ul>
          </div>
        </div>

        <!-- Over 30 Days Prompt for Non-SuperAdmin -->
        <div *ngIf="data.isOver30Days && !data.isSuperAdmin" class="reason-section">
          <p class="instruction-text">
            Because this import is older than 30 days, direct revert is restricted. Please provide a justification for Super Admin review:
          </p>
          <mat-form-field appearance="outline" class="w-100">
            <mat-label>Reason for Revert Request *</mat-label>
            <textarea
              matInput
              rows="3"
              [(ngModel)]="reason"
              placeholder="e.g. Duplicate records uploaded by mistake in previous semester"
              required>
            </textarea>
            <mat-hint>Minimum 5 characters required</mat-hint>
          </mat-form-field>
        </div>

        <!-- Super Admin Over-30 Warning -->
        <div *ngIf="data.isOver30Days && data.isSuperAdmin" class="superadmin-notice">
          <mat-icon>verified_user</mat-icon>
          <span>As <strong>Super Admin</strong>, you are overriding the 30-day time restriction.</span>
        </div>

        <!-- Recheck Checkbox -->
        <div class="recheck-container">
          <label class="recheck-label">
            <input type="checkbox" [(ngModel)]="understood" class="checkbox-input" />
            <span>I have reviewed the batch details and confirm I want to proceed with this rollback.</span>
          </label>
        </div>
      </mat-dialog-content>

      <mat-dialog-actions align="end" class="dialog-actions">
        <button mat-button (click)="onCancel()">Cancel</button>

        <button
          *ngIf="data.isOver30Days && !data.isSuperAdmin"
          mat-raised-button
          color="primary"
          [disabled]="!understood || !reason || reason.trim().length < 5"
          (click)="onSubmitApproval()">
          <mat-icon>send</mat-icon>
          Submit Revert Request
        </button>

        <button
          *ngIf="!data.isOver30Days || data.isSuperAdmin"
          mat-raised-button
          color="warn"
          [disabled]="!understood"
          (click)="onConfirmRevert()">
          <mat-icon>replay</mat-icon>
          Proceed & Revert Batch
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [`
    .revert-dialog-container {
      padding: 4px;
      min-width: 440px;
      max-width: 580px;
    }
    .dialog-header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 16px 20px 8px;
    }
    .header-icon {
      font-size: 28px;
      width: 28px;
      height: 28px;
      color: #dc2626;
    }
    .dialog-title {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 600;
    }
    .batch-summary-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 14px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .summary-item {
      display: flex;
      justify-content: space-between;
      font-size: 0.9rem;
    }
    .summary-item .label {
      color: #64748b;
    }
    .summary-item .value {
      font-weight: 500;
      color: #1e293b;
    }
    .font-mono { font-family: monospace; }
    .capitalize { text-transform: capitalize; }
    .text-amber { color: #d97706 !important; font-weight: 600; }
    .badge-tag {
      background: #fef3c7;
      color: #b45309;
      font-size: 0.72rem;
      padding: 2px 6px;
      border-radius: 4px;
      margin-left: 6px;
    }
    .warning-callout {
      background: #fff7ed;
      border: 1px solid #fed7aa;
      border-left: 4px solid #f97316;
      border-radius: 6px;
      padding: 12px 14px;
      display: flex;
      gap: 10px;
      margin-bottom: 14px;
    }
    .warning-callout mat-icon {
      color: #ea580c;
    }
    .callout-text {
      font-size: 0.85rem;
      color: #7c2d12;
    }
    .callout-text ul {
      margin: 6px 0 0 0;
      padding-left: 18px;
    }
    .callout-text li {
      margin-bottom: 4px;
    }
    .superadmin-notice {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      padding: 10px 14px;
      border-radius: 6px;
      font-size: 0.86rem;
      color: #166534;
      margin-bottom: 14px;
    }
    .superadmin-notice mat-icon {
      color: #16a34a;
    }
    .recheck-container {
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
      margin-top: 10px;
    }
    .recheck-label {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      cursor: pointer;
      font-size: 0.875rem;
      font-weight: 500;
      color: #334155;
    }
    .checkbox-input {
      margin-top: 3px;
      cursor: pointer;
    }
    .instruction-text {
      font-size: 0.88rem;
      color: #475569;
      margin-bottom: 8px;
    }
    .w-100 { width: 100%; }
    .dialog-actions {
      padding: 12px 20px 16px;
      gap: 10px;
    }
  `]
})
export class RevertConfirmDialogComponent {
  reason = '';
  understood = false;

  constructor(
    public dialogRef: MatDialogRef<RevertConfirmDialogComponent, RevertConfirmDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: RevertConfirmDialogData
  ) {}

  onCancel(): void {
    this.dialogRef.close({ action: 'cancel', understoodWarning: false });
  }

  onSubmitApproval(): void {
    this.dialogRef.close({
      action: 'request_approval',
      reason: this.reason.trim(),
      understoodWarning: this.understood
    });
  }

  onConfirmRevert(): void {
    this.dialogRef.close({
      action: 'revert',
      reason: this.reason.trim(),
      understoodWarning: this.understood
    });
  }
}
