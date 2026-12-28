import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PromotionService, PromotionDashboardStats } from '../../services/promotion.service';
import { AcademicYearContextService } from '../../../../core/services/academic-year-context.service';
import { moduleBasePath } from '../../../../core/utils/settings-module-path.util';

@Component({
  selector: 'app-promotion-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatTooltipModule
  ],
  templateUrl: './promotion-dashboard.component.html',
  styleUrls: ['./promotion-dashboard.component.scss']
})
export class PromotionDashboardComponent implements OnInit {
  loading = true;
  error: string | null = null;
  stats: PromotionDashboardStats | null = null;

  constructor(
    private promotionService: PromotionService,
    public academicYearContext: AcademicYearContextService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadDashboardData();
  }

  loadDashboardData(): void {
    this.loading = true;
    this.error = null;

    const rawYearId = this.academicYearContext.selectedYearId;
    const academicYearId = rawYearId || undefined;

    this.promotionService.getDashboardStats({ academic_year_id: academicYearId }).subscribe({
      next: (res: any) => {
        this.stats = res.data || res;
        this.loading = false;
      },
      error: () => {
        this.error = 'Failed to load promotion dashboard statistics.';
        this.loading = false;
      }
    });
  }

  startPromotion(): void {
    this.router.navigate([`${moduleBasePath(this.router, 'promotions')}/promote`]);
  }

  viewHistory(): void {
    this.router.navigate([`${moduleBasePath(this.router, 'promotions')}/history`]);
  }

  viewBatch(batchId: string): void {
    this.router.navigate([`${moduleBasePath(this.router, 'promotions')}/view`, batchId]);
  }

  formatDate(date: string | null | undefined): string {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }
}
