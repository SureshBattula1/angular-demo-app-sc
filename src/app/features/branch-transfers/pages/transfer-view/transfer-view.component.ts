import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { BranchTransfer, BranchTransferService } from '../../services/branch-transfer.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';
import { CompleteTransferDialogComponent } from '../../components/complete-transfer-dialog/complete-transfer-dialog.component';

@Component({
  selector: 'app-transfer-view',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  template: `
    <div class="page-container" *ngIf="transfer">
      <button mat-button (click)="router.navigate(['/branch-transfers'])">Back</button>
      <h1>Transfer Request</h1>
      <mat-card>
        <mat-card-content>
          <p><strong>Person:</strong> {{ transfer.user?.first_name }} {{ transfer.user?.last_name }}</p>
          <p><strong>Type:</strong> {{ transfer.transfer_type }}</p>
          <p><strong>From:</strong> {{ transfer.from_branch?.name || transfer.fromBranch?.name }}</p>
          <p><strong>To:</strong> {{ transfer.to_branch?.name || transfer.toBranch?.name }}</p>
          <p *ngIf="transfer.transfer_type === 'Student'">
            <strong>Current class:</strong>
            Grade {{ transfer.student_grade || '—' }}
            <span *ngIf="transfer.student_section"> · {{ transfer.student_section }}</span>
          </p>
          <p><strong>Date:</strong> {{ transfer.transfer_date | date }}</p>
          <p><strong>Status:</strong> {{ transfer.status }}</p>
          <p><strong>Reason:</strong> {{ transfer.reason }}</p>
        </mat-card-content>
        <mat-card-actions>
          <button mat-raised-button color="primary" *ngIf="transfer.status === 'Pending'" (click)="approve()">Approve</button>
          <button mat-stroked-button color="warn" *ngIf="transfer.status === 'Pending'" (click)="reject()">Reject</button>
          <button mat-raised-button color="accent" *ngIf="transfer.status === 'Approved'" (click)="complete()">Complete</button>
          <button mat-button *ngIf="transfer.status === 'Pending' || transfer.status === 'Approved'" (click)="cancel()">Cancel</button>
        </mat-card-actions>
      </mat-card>
    </div>
  `,
  styles: [`.page-container { padding: 24px; }`]
})
export class TransferViewComponent implements OnInit {
  transfer: BranchTransfer | null = null;

  constructor(
    public router: Router,
    private route: ActivatedRoute,
    private transferService: BranchTransferService,
    private errorHandler: ErrorHandlerService,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {
    this.route.params.subscribe(params => this.load(params['id']));
  }

  load(id: string): void {
    this.transferService.getTransfer(id).subscribe({
      next: (response) => this.transfer = response.data || null,
      error: () => this.errorHandler.showError('Failed to load transfer')
    });
  }

  approve(): void {
    if (!this.transfer) return;
    this.transferService.approveTransfer(this.transfer.id).subscribe({
      next: () => { this.errorHandler.showSuccess('Transfer approved'); this.load(String(this.transfer!.id)); },
      error: (error) => this.errorHandler.handleError(error)
    });
  }

  reject(): void {
    if (!this.transfer) return;
    this.transferService.rejectTransfer(this.transfer.id).subscribe({
      next: () => { this.errorHandler.showSuccess('Transfer rejected'); this.load(String(this.transfer!.id)); },
      error: (error) => this.errorHandler.handleError(error)
    });
  }

  complete(): void {
    if (!this.transfer) return;
    const needsClass = this.transfer.transfer_type === 'Student' && !!this.transfer.requires_destination_class;
    const dialogRef = this.dialog.open(CompleteTransferDialogComponent, {
      width: '440px',
      data: {
        toBranchId: this.transfer.to_branch_id,
        currentGrade: this.transfer.student_grade,
        currentSection: this.transfer.student_section,
        requiresDestinationClass: needsClass
      }
    });
    dialogRef.afterClosed().subscribe(result => {
      if (!result || !this.transfer) {
        return;
      }
      this.transferService.completeTransfer(this.transfer.id, result).subscribe({
        next: () => { this.errorHandler.showSuccess('Transfer completed'); this.load(String(this.transfer!.id)); },
        error: (error) => this.errorHandler.handleError(error)
      });
    });
  }

  cancel(): void {
    if (!this.transfer) return;
    this.transferService.cancelTransfer(this.transfer.id).subscribe({
      next: () => { this.errorHandler.showSuccess('Transfer cancelled'); this.load(String(this.transfer!.id)); },
      error: (error) => this.errorHandler.handleError(error)
    });
  }
}
