import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { InvoiceService } from '../../services/invoice.service';
import { BranchService } from '../../../branches/services/branch.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';

@Component({
  selector: 'app-invoice-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MaterialModule],
  template: `
    <div class="page-container">
      <h1>{{ isEdit ? 'Edit Invoice' : 'Create Invoice' }}</h1>
      <form [formGroup]="form" (ngSubmit)="submit()">
        <mat-form-field appearance="outline">
          <mat-label>Campus</mat-label>
          <mat-select formControlName="branch_id">
            <mat-option *ngFor="let branch of branches" [value]="branch.id">{{ branch.name }}</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Customer name</mat-label>
          <input matInput formControlName="customer_name">
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Invoice type</mat-label>
          <mat-select formControlName="invoice_type">
            <mat-option value="Fee Payment">Fee Payment</mat-option>
            <mat-option value="Tuition Fee">Tuition Fee</mat-option>
            <mat-option value="Other">Other</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Invoice date</mat-label>
          <input matInput [matDatepicker]="invoicePicker" formControlName="invoice_date">
          <mat-datepicker-toggle matSuffix [for]="invoicePicker"></mat-datepicker-toggle>
          <mat-datepicker #invoicePicker></mat-datepicker>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Due date</mat-label>
          <input matInput [matDatepicker]="duePicker" formControlName="due_date">
          <mat-datepicker-toggle matSuffix [for]="duePicker"></mat-datepicker-toggle>
          <mat-datepicker #duePicker></mat-datepicker>
        </mat-form-field>
        <div formArrayName="items">
          <div class="item-row" *ngFor="let item of items.controls; let i = index" [formGroupName]="i">
            <mat-form-field appearance="outline"><mat-label>Description</mat-label><input matInput formControlName="description"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Qty</mat-label><input matInput type="number" formControlName="quantity"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Unit price</mat-label><input matInput type="number" formControlName="unit_price"></mat-form-field>
          </div>
        </div>
        <button mat-stroked-button type="button" (click)="addItem()">Add item</button>
        <div class="actions">
          <button mat-button type="button" (click)="router.navigate(['/invoices'])">Cancel</button>
          <button mat-raised-button color="primary" type="submit" [disabled]="form.invalid || saving">Save</button>
        </div>
      </form>
    </div>
  `,
  styles: [`
    .page-container { padding: 24px; max-width: 800px; }
    form, .item-row { display: flex; flex-direction: column; gap: 8px; }
    .item-row { flex-direction: row; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
  `]
})
export class InvoiceFormComponent implements OnInit {
  form!: FormGroup;
  branches: any[] = [];
  saving = false;
  isEdit = false;
  invoiceId: string | null = null;

  constructor(
    private fb: FormBuilder,
    public router: Router,
    private route: ActivatedRoute,
    private invoiceService: InvoiceService,
    private branchService: BranchService,
    private authService: AuthService,
    private errorHandler: ErrorHandlerService
  ) {}

  get items(): FormArray {
    return this.form.get('items') as FormArray;
  }

  ngOnInit(): void {
    const user = this.authService.currentUser();
    this.form = this.fb.group({
      branch_id: [user?.branch_id || '', Validators.required],
      customer_name: ['', Validators.required],
      invoice_type: ['Fee Payment', Validators.required],
      invoice_date: [new Date(), Validators.required],
      due_date: [new Date(), Validators.required],
      items: this.fb.array([this.createItem()])
    });
    this.branchService.getBranches({ per_page: 100 }).subscribe({
      next: (response: any) => {
        this.branches = Array.isArray(response.data) ? response.data : (response.data?.data || []);
      }
    });
    this.route.params.subscribe(params => {
      if (params['id']) {
        this.isEdit = true;
        this.invoiceId = params['id'];
        this.invoiceService.getInvoice(params['id']).subscribe({
          next: (response) => {
            const invoice = response.data;
            if (!invoice) return;
            this.form.patchValue({
              branch_id: invoice.branch_id,
              customer_name: invoice.customer_name,
              invoice_type: invoice.invoice_type,
              invoice_date: invoice.invoice_date,
              due_date: invoice.due_date
            });
            this.items.clear();
            (invoice.items || []).forEach(item => this.items.push(this.createItem(item)));
          }
        });
      }
    });
  }

  createItem(item?: any): FormGroup {
    return this.fb.group({
      description: [item?.description || '', Validators.required],
      quantity: [item?.quantity || 1, [Validators.required, Validators.min(1)]],
      unit_price: [item?.unit_price || 0, [Validators.required, Validators.min(0)]]
    });
  }

  addItem(): void {
    this.items.push(this.createItem());
  }

  submit(): void {
    if (this.form.invalid) return;
    this.saving = true;
    const value = this.form.value;
    const payload = {
      ...value,
      invoice_date: this.toDate(value.invoice_date),
      due_date: this.toDate(value.due_date)
    };
    const request = this.isEdit && this.invoiceId
      ? this.invoiceService.updateInvoice(this.invoiceId, payload)
      : this.invoiceService.createInvoice(payload);
    request.subscribe({
      next: (response) => {
        this.saving = false;
        if (response.success) {
          this.errorHandler.showSuccess(this.isEdit ? 'Invoice updated' : 'Invoice created');
          this.router.navigate(['/invoices/view', response.data?.id || this.invoiceId]);
        }
      },
      error: (error) => {
        this.saving = false;
        this.errorHandler.handleError(error);
      }
    });
  }

  private toDate(value: any): string {
    return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
  }
}
