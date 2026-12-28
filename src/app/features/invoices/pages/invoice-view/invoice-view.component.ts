import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { HttpClient } from '@angular/common/http';
import { InvoiceService } from '../../services/invoice.service';
import { Invoice } from '../../../../core/models/invoice.model';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { environment } from '../../../../../environments/environment';
import { RecordPaymentDialogComponent } from '../../components/record-payment-dialog/record-payment-dialog.component';

@Component({
  selector: 'app-invoice-view',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatDividerModule,
    MatProgressSpinnerModule,
    MatTableModule,
    MatDialogModule
  ],
  templateUrl: './invoice-view.component.html',
  styleUrls: ['./invoice-view.component.scss']
})
export class InvoiceViewComponent implements OnInit {
  invoice: Invoice | null = null;
  loading = false;
  displayedColumns = ['description', 'quantity', 'unit_price', 'amount'];

  constructor(
    private invoiceService: InvoiceService,
    private router: Router,
    private route: ActivatedRoute,
    private errorHandler: ErrorHandlerService,
    private http: HttpClient,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      if (params['id']) {
        this.loadInvoice(params['id']);
      }
    });
  }

  loadInvoice(id: string | number): void {
    this.loading = true;
    this.invoiceService.getInvoice(id).subscribe({
      next: (response) => {
        if (response.success) this.invoice = response.data || null;
        this.loading = false;
      },
      error: () => {
        this.errorHandler.showError('Failed to load invoice');
        this.loading = false;
      }
    });
  }

  onPrint(): void {
    window.print();
  }

  onDownload(): void {
    if (!this.invoice) return;
    this.http.get(`${environment.apiUrl}/invoices/${this.invoice.id}/print.pdf`, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `invoice-${this.invoice?.invoice_number || 'download'}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.errorHandler.showError('Could not download the invoice')
    });
  }

  onBack(): void {
    this.router.navigate(['/invoices']);
  }

  onEdit(): void {
    if (!this.invoice) return;
    this.router.navigate(['/invoices/edit', this.invoice.id]);
  }

  onSend(): void {
    if (!this.invoice) return;

    this.invoiceService.sendInvoice(this.invoice.id).subscribe({
      next: (response) => {
        if (response.success) {
          this.errorHandler.showSuccess('Invoice marked as sent');
          this.loadInvoice(this.invoice!.id);
        }
      },
      error: (error) => this.errorHandler.showError(error)
    });
  }

  canRecordPayment(): boolean {
    if (!this.invoice) return false;
    return this.invoice.payment_status !== 'Paid' && Number(this.invoice.balance_amount) > 0;
  }

  canDeleteUnpaid(): boolean {
    if (!this.invoice) return false;
    return this.invoice.payment_status === 'Unpaid' && this.invoice.status !== 'Paid';
  }

  onRecordPayment(): void {
    if (!this.invoice || !this.canRecordPayment()) return;
    const dialogRef = this.dialog.open(RecordPaymentDialogComponent, {
      width: '420px',
      data: {
        invoiceNumber: this.invoice.invoice_number,
        balanceAmount: this.invoice.balance_amount
      }
    });
    dialogRef.afterClosed().subscribe(result => {
      if (!result || !this.invoice) return;
      this.invoiceService.recordPayment(this.invoice.id, result).subscribe({
        next: (response) => {
          if (response.success) {
            this.errorHandler.showSuccess(response.message || 'Payment recorded successfully');
            this.loadInvoice(this.invoice!.id);
          } else {
            this.errorHandler.showError(response.message || 'Failed to record payment');
          }
        },
        error: (error) => this.errorHandler.showError(error)
      });
    });
  }

  onDelete(): void {
    if (!this.invoice || !this.canDeleteUnpaid()) return;
    if (!confirm(`Delete unpaid invoice ${this.invoice.invoice_number}?`)) {
      return;
    }
    this.invoiceService.deleteInvoice(this.invoice.id).subscribe({
      next: (response) => {
        if (response.success) {
          this.errorHandler.showSuccess(response.message || 'Invoice deleted successfully');
          this.router.navigate(['/invoices']);
        } else {
          this.errorHandler.showError(response.message || 'Failed to delete invoice');
        }
      },
      error: (error) => this.errorHandler.showError(error)
    });
  }
}
