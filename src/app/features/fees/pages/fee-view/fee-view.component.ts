import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { FeeService } from '../../services/fee.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { StudentFees } from '../../../../core/models/fee.model';

@Component({
  selector: 'app-fee-view',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  templateUrl: './fee-view.component.html',
  styleUrls: ['./fee-view.component.scss']
})
export class FeeViewComponent implements OnInit {
  loading = false;
  studentId?: string | number;
  studentFees?: StudentFees;
  returnTab = 'payments';
  
  displayedPaymentColumns: string[] = ['receipt_number', 'payment_date', 'fee_type', 'amount', 'method', 'status'];
  displayedPendingColumns: string[] = ['fee_type', 'grade', 'amount', 'due_date', 'academic_year', 'actions'];
  
  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private feeService: FeeService,
    private errorHandler: ErrorHandlerService
  ) {}
  
  ngOnInit(): void {
    this.route.params.subscribe(params => {
      if (params['id']) {
        this.studentId = params['id'];
      }
    });
    
    this.route.queryParams.subscribe(params => {
      this.returnTab = params['tab'] || 'payments';
    });
    
    if (this.studentId) {
      this.loadStudentFees();
    }
  }
  
  loadStudentFees(): void {
    if (!this.studentId) return;
    
    this.loading = true;
    
    this.feeService.getStudentFees(this.studentId).subscribe({
      next: (response: any) => {
        
        if (response.success && response.data) {
          this.studentFees = response.data;
        }
        this.loading = false;
      },
      error: (error) => {
        this.errorHandler.showError(error);
        this.loading = false;
        this.router.navigate(['/fees'], {
          queryParams: { tab: this.returnTab }
        });
      }
    });
  }
  
  getPaymentStatusClass(status: string): string {
    const statusMap: Record<string, string> = {
      'Completed': 'stat-success',
      'Pending': 'stat-warning',
      'Failed': 'stat-danger',
      'Refunded': 'stat-info'
    };
    return statusMap[status] || '';
  }
  
  getTotalPaid(): number {
    return this.studentFees?.total_paid || 0;
  }
  
  getTotalPending(): number {
    return this.studentFees?.pending_fees?.reduce((sum, fee) => sum + fee.amount, 0) || 0;
  }
  
  getTotalDue(): number {
    return this.getTotalPaid() + this.getTotalPending();
  }
  
  getPaymentPercentage(): number {
    const total = this.getTotalDue();
    if (total === 0) return 0;
    return (this.getTotalPaid() / total) * 100;
  }
  
  onBack(): void {
    this.router.navigate(['/fees'], {
      queryParams: { tab: this.returnTab }
    });
  }
  
  onRecordPayment(): void {
    this.router.navigate(['/fees/payment/create'], {
      queryParams: { 
        tab: 'payments',
        student_id: this.studentId
      }
    });
  }
  
  printReport(): void {
    window.print();
  }
  
  exportReport(format: string): void {
    this.errorHandler.showInfo(`Exporting fees report as ${format.toUpperCase()}...`);
  }

  onEditStudentProfile(): void {
    if (this.studentId) {
      this.router.navigate(['/students/edit', this.studentId]);
    }
  }

  onEditDue(fee: any): void {
    const targetDueId = fee.fee_due_id || fee.id;
    const currentAmount = fee.remaining_amount ?? fee.amount ?? 0;
    const newAmountStr = prompt(`Edit amount for ${fee.fee_type}:`, String(currentAmount));
    if (newAmountStr === null) return; // Cancelled

    const newAmount = parseFloat(newAmountStr);
    if (isNaN(newAmount) || newAmount < 0) {
      this.errorHandler.showError('Please enter a valid amount.');
      return;
    }

    const currentDueDate = fee.due_date ? fee.due_date.substring(0, 10) : '';
    const newDueDate = prompt(`Edit due date for ${fee.fee_type} (YYYY-MM-DD):`, currentDueDate);
    if (newDueDate === null) return; // Cancelled

    this.loading = true;
    this.feeService.updateDue(targetDueId, {
      amount: newAmount,
      due_date: newDueDate ? newDueDate.trim() : null
    }).subscribe({
      next: (res) => {
        this.loading = false;
        if (res.success) {
          this.errorHandler.showSuccess(`${fee.fee_type} updated successfully`);
          this.loadStudentFees();
        } else {
          this.errorHandler.showError(res.message || 'Failed to update fee due');
        }
      },
      error: (err) => {
        this.loading = false;
        this.errorHandler.showError(err);
      }
    });
  }

  onRevertDue(fee: any): void {
    const targetDueId = fee.fee_due_id || fee.id;
    const feeTypeName = fee.fee_type || 'Fee';

    if (!confirm(`Are you sure you want to revert this ${feeTypeName}? This will remove the due from the ledger and update the student's profile.`)) {
      return;
    }

    this.loading = true;
    this.feeService.revertDue(targetDueId, `Reverted from student fee view: ${feeTypeName}`).subscribe({
      next: (res) => {
        this.loading = false;
        if (res.success) {
          this.errorHandler.showSuccess(`${feeTypeName} reverted successfully`);
          this.loadStudentFees();
        } else {
          this.errorHandler.showError(res.message || 'Failed to revert fee due');
        }
      },
      error: (err) => {
        this.loading = false;
        this.errorHandler.showError(err);
      }
    });
  }
}
