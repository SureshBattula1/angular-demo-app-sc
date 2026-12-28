import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MaterialModule } from '../../../../shared/modules/material/material.module';

export interface RevertRemarksDialogData {
  title: string;
  message: string;
  label: string;
  required: boolean;
  confirmLabel: string;
}

@Component({
  selector: 'app-revert-remarks-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, MaterialModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <p>{{ data.message }}</p>
      <mat-form-field appearance="outline" class="full-width">
        <mat-label>{{ data.label }}</mat-label>
        <textarea matInput rows="3" [(ngModel)]="value"></textarea>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="dialogRef.close()">Cancel</button>
      <button mat-raised-button color="primary" type="button" [disabled]="data.required && !value.trim()" (click)="submit()">
        {{ data.confirmLabel }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [`
    .full-width { width: 100%; min-width: 320px; }
  `]
})
export class RevertRemarksDialogComponent {
  value = '';

  constructor(
    public dialogRef: MatDialogRef<RevertRemarksDialogComponent, string>,
    @Inject(MAT_DIALOG_DATA) public data: RevertRemarksDialogData
  ) {}

  submit(): void {
    const trimmed = this.value.trim();
    if (this.data.required && !trimmed) {
      return;
    }
    this.dialogRef.close(trimmed);
  }
}
