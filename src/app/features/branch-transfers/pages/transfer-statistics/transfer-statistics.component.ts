import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { BranchTransferService } from '../../services/branch-transfer.service';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';

@Component({
  selector: 'app-transfer-statistics',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  template: `
    <div class="page-container">
      <button mat-button (click)="router.navigate(['/branch-transfers'])">Back</button>
      <h1>Transfer Statistics</h1>
      <div class="stats-grid" *ngIf="stats">
        <mat-card><mat-card-content><h3>Total</h3><p>{{ stats.total_transfers }}</p></mat-card-content></mat-card>
        <mat-card><mat-card-content><h3>Pending</h3><p>{{ stats.by_status?.pending || 0 }}</p></mat-card-content></mat-card>
        <mat-card><mat-card-content><h3>Approved</h3><p>{{ stats.by_status?.approved || 0 }}</p></mat-card-content></mat-card>
        <mat-card><mat-card-content><h3>Completed</h3><p>{{ stats.by_status?.completed || 0 }}</p></mat-card-content></mat-card>
        <mat-card><mat-card-content><h3>Rejected</h3><p>{{ stats.by_status?.rejected || 0 }}</p></mat-card-content></mat-card>
      </div>
    </div>
  `,
  styles: [`
    .page-container { padding: 24px; }
    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
  `]
})
export class TransferStatisticsComponent implements OnInit {
  stats: any = null;

  constructor(
    public router: Router,
    private transferService: BranchTransferService,
    private errorHandler: ErrorHandlerService
  ) {}

  ngOnInit(): void {
    this.transferService.getStatistics().subscribe({
      next: (response) => this.stats = response.data,
      error: () => this.errorHandler.showError('Failed to load transfer statistics')
    });
  }
}
