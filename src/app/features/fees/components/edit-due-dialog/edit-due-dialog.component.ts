import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MaterialModule } from '../../../../shared/modules/material/material.module';

export interface EditDueDialogData {
  feeType: string;
  amount: number;
  dueDate: string;
}

export interface EditDueDialogResult {
  amount: number;
  due_date: string | null;
}

@Component({
  selector: 'app-edit-due-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule, MaterialModule],
  template: `
    <h2 mat-dialog-title>Edit {{ data.feeType }}</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="due-form">
        <mat-form-field appearance="outline">
          <mat-label>Amount</mat-label>
          <input matInput type="number" formControlName="amount" min="0">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Due date</mat-label>
          <input matInput [matDatepicker]="picker" formControlName="due_date">
          <mat-datepicker-toggle matSuffix [for]="picker"></mat-datepicker-toggle>
          <mat-datepicker #picker></mat-datepicker>
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="dialogRef.close()">Cancel</button>
      <button mat-raised-button color="primary" type="button" [disabled]="form.invalid" (click)="submit()">Save</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .due-form { display: grid; gap: 4px; min-width: 300px; padding-top: 8px; }
  `]
})
export class EditDueDialogComponent {
  form: FormGroup;

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<EditDueDialogComponent, EditDueDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: EditDueDialogData
  ) {
    this.form = this.fb.group({
      amount: [data.amount, [Validators.required, Validators.min(0)]],
      due_date: [data.dueDate ? new Date(data.dueDate) : null]
    });
  }

  submit(): void {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const amount = Number(value.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      return;
    }
    let dueDate: string | null = null;
    if (value.due_date) {
      const date = value.due_date instanceof Date ? value.due_date : new Date(value.due_date);
      dueDate = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')
      ].join('-');
    }
    this.dialogRef.close({ amount, due_date: dueDate });
  }
}
