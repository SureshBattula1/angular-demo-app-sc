import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FeeService } from '../../services/fee.service';
import { AuthService } from '../../../../core/services/auth.service';
import { currentUserId } from '../../../../core/utils/student-self.util';
import { StudentFees } from '../../../../core/models/fee.model';

@Component({
  selector: 'app-student-own-fees',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="own-page">
      <h1>My Fees</h1>
      <p class="lead">Your fee dues and payment history.</p>
      <p class="own-error" *ngIf="error">{{ error }}</p>
      <div class="own-grid" *ngIf="fees">
        <div class="own-stat"><div class="label">Paid</div><div class="value">{{ fees.total_paid | number:'1.0-2' }}</div></div>
        <div class="own-stat"><div class="label">Pending items</div><div class="value">{{ fees.pending_count }}</div></div>
      </div>
      <div class="own-actions">
        <button type="button" (click)="downloadStatement()" [disabled]="downloading">Download fee statement</button>
      </div>
      <div class="own-card">
        <h2>Pending fees</h2>
        <table class="own-table" *ngIf="fees?.pending_fees?.length; else noPending">
          <thead><tr><th>Fee</th><th>Amount</th><th>Due</th></tr></thead>
          <tbody>
            <tr *ngFor="let fee of fees?.pending_fees">
              <td>{{ fee.fee_type }}</td>
              <td>{{ fee.amount | number:'1.0-2' }}</td>
              <td>{{ fee.due_date || '—' }}</td>
            </tr>
          </tbody>
        </table>
        <ng-template #noPending><p class="own-empty">No pending fees.</p></ng-template>
      </div>
      <div class="own-card">
        <h2>Payments</h2>
        <table class="own-table" *ngIf="fees?.payments?.length; else noPay">
          <thead><tr><th>Receipt</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
          <tbody>
            <tr *ngFor="let payment of fees?.payments">
              <td>{{ payment.receipt_number || '—' }}</td>
              <td>{{ payment.payment_date }}</td>
              <td>{{ payment.amount_paid | number:'1.0-2' }}</td>
              <td>{{ payment.payment_status }}</td>
            </tr>
          </tbody>
        </table>
        <ng-template #noPay><p class="own-empty">No payments recorded.</p></ng-template>
      </div>
    </section>
  `,
  styleUrls: ['../../../student-self/student-self.scss']
})
export class StudentOwnFeesComponent implements OnInit {
  private feeService = inject(FeeService);
  private auth = inject(AuthService);
  fees: StudentFees | null = null;
  error = '';
  downloading = false;

  ngOnInit(): void {
    const userId = currentUserId(this.auth);
    if (!userId) {
      this.error = 'Could not resolve your student account.';
      return;
    }
    this.feeService.getStudentFees(userId).subscribe({
      next: response => {
        this.fees = response.data ?? null;
      },
      error: () => {
        this.error = 'Could not load your fees.';
      }
    });
  }

  downloadStatement(): void {
    const userId = currentUserId(this.auth);
    if (!userId || this.downloading) {
      return;
    }
    this.downloading = true;
    this.feeService.downloadStudentFeeStatement(userId, { scopeAll: true }).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        this.downloading = false;
      },
      error: () => {
        this.error = 'Could not download your fee statement.';
        this.downloading = false;
      }
    });
  }
}
