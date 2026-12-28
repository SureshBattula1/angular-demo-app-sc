import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { PaymentData } from '../../../../core/models/invoice.model';

export interface RecordPaymentDialogData {
  invoiceNumber: string;
  balanceAmount: number;
}

@Component({
  selector: 'app-record-payment-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule, MaterialModule],
  template: `
    <h2 mat-dialog-title>Record payment</h2>
    <mat-dialog-content>
      <p class="hint">Invoice {{ data.invoiceNumber }} · Balance ₹{{ data.balanceAmount | number:'1.2-2' }}</p>
      <form [formGroup]="form" class="payment-form">
        <mat-form-field appearance="outline">
          <mat-label>Amount</mat-label>
          <input matInput type="number" formControlName="amount" min="0.01" [max]="data.balanceAmount">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Payment method</mat-label>
          <mat-select formControlName="payment_method">
            <mat-option value="Cash">Cash</mat-option>
            <mat-option value="Card">Card</mat-option>
            <mat-option value="UPI">UPI</mat-option>
            <mat-option value="Bank Transfer">Bank Transfer</mat-option>
            <mat-option value="Cheque">Cheque</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Payment date</mat-label>
          <input matInput [matDatepicker]="picker" formControlName="payment_date">
          <mat-datepicker-toggle matSuffix [for]="picker"></mat-datepicker-toggle>
          <mat-datepicker #picker></mat-datepicker>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Reference</mat-label>
          <input matInput formControlName="payment_reference">
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="dialogRef.close()">Cancel</button>
      <button mat-raised-button color="primary" type="button" [disabled]="form.invalid" (click)="submit()">
        Record payment
      </button>
    </mat-dialog-actions>
  `,
  styles: [`
    .hint { margin: 0 0 12px; color: #64748b; }
    .payment-form { display: grid; gap: 4px; min-width: 320px; }
  `]
})
export class RecordPaymentDialogComponent {
  form: FormGroup;

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<RecordPaymentDialogComponent, PaymentData>,
    @Inject(MAT_DIALOG_DATA) public data: RecordPaymentDialogData
  ) {
    this.form = this.fb.group({
      amount: [data.balanceAmount, [Validators.required, Validators.min(0.01)]],
      payment_method: ['Cash', Validators.required],
      payment_date: [new Date(), Validators.required],
      payment_reference: ['']
    });
  }

  submit(): void {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const amount = Number(value.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return;
    }
    if (amount > Number(this.data.balanceAmount)) {
      this.form.get('amount')?.setErrors({ overpay: true });
      return;
    }
    const date = value.payment_date instanceof Date ? value.payment_date : new Date(value.payment_date);
    const paymentDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
    this.dialogRef.close({
      amount,
      payment_method: value.payment_method,
      payment_date: paymentDate,
      payment_reference: value.payment_reference || undefined
    });
  }
}
