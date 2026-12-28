import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MaterialModule } from '../../../../shared/modules/material/material.module';

export interface AdmissionStatusDialogData {
  currentStatus: string;
}

export interface AdmissionStatusDialogResult {
  status: string;
  remarks: string;
}

@Component({
  selector: 'app-admission-status-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule],
  template: `
    <h2 mat-dialog-title>Update Application Status</h2>
    <mat-dialog-content>
      <p>Current status: {{ data.currentStatus }}</p>
      <mat-form-field appearance="outline" class="full-width">
        <mat-label>New status</mat-label>
        <mat-select [(ngModel)]="status">
          <mat-option *ngFor="let option of statusOptions" [value]="option">{{ option }}</mat-option>
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline" class="full-width">
        <mat-label>Remarks</mat-label>
        <textarea matInput rows="3" [(ngModel)]="remarks"></textarea>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="dialogRef.close()">Cancel</button>
      <button mat-raised-button color="primary" [disabled]="!status || status === data.currentStatus" (click)="save()">
        Update Status
      </button>
    </mat-dialog-actions>
  `,
  styles: [`
    .full-width { width: 100%; display: block; margin-top: 8px; }
    mat-dialog-content { min-width: 320px; }
  `]
})
export class AdmissionStatusDialogComponent {
  status = '';
  remarks = '';
  statusOptions = ['Applied', 'Shortlisted', 'Rejected', 'Admitted', 'Waitlisted'];

  constructor(
    public dialogRef: MatDialogRef<AdmissionStatusDialogComponent, AdmissionStatusDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: AdmissionStatusDialogData
  ) {
    this.status = data.currentStatus;
  }

  save(): void {
    this.dialogRef.close({ status: this.status, remarks: this.remarks });
  }
}
