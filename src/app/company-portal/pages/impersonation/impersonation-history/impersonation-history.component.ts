import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { ImpersonationService, ImpersonationSession } from '../../../services/impersonation.service';

@Component({
  selector: 'app-impersonation-history',
  standalone: true,
  imports: [CommonModule, RouterModule, MatCardModule, MatButtonModule, MatTableModule],
  template: `
    <div class="impersonation-history-container">
      <div class="header-row">
        <h1>Impersonation History</h1>
        <button mat-stroked-button type="button" routerLink="/company-portal/impersonation">Active sessions</button>
      </div>
      <mat-card>
        <p *ngIf="loading">Loading history…</p>
        <p *ngIf="!loading && !sessions.length">No impersonation sessions yet.</p>
        <table mat-table [dataSource]="sessions" *ngIf="sessions.length" class="session-table">
          <ng-container matColumnDef="user">
            <th mat-header-cell *matHeaderCellDef>User</th>
            <td mat-cell *matCellDef="let row">{{ displayName(row) }}</td>
          </ng-container>
          <ng-container matColumnDef="started">
            <th mat-header-cell *matHeaderCellDef>Started</th>
            <td mat-cell *matCellDef="let row">{{ row.started_at | date: 'medium' }}</td>
          </ng-container>
          <ng-container matColumnDef="ended">
            <th mat-header-cell *matHeaderCellDef>Ended</th>
            <td mat-cell *matCellDef="let row">{{ row.ended_at ? (row.ended_at | date: 'medium') : '—' }}</td>
          </ng-container>
          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>Status</th>
            <td mat-cell *matCellDef="let row">{{ row.status }}</td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let row; columns: columns"></tr>
        </table>
      </mat-card>
    </div>
  `,
  styles: [`
    .impersonation-history-container { padding: 24px; }
    .header-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .session-table { width: 100%; }
  `]
})
export class ImpersonationHistoryComponent implements OnInit {
  loading = false;
  sessions: ImpersonationSession[] = [];
  columns = ['user', 'started', 'ended', 'status'];

  constructor(private impersonationService: ImpersonationService) {}

  ngOnInit(): void {
    this.loading = true;
    this.impersonationService.getSessionHistory().subscribe({
      next: response => {
        this.sessions = response.data || [];
        this.loading = false;
      },
      error: () => {
        this.sessions = [];
        this.loading = false;
      }
    });
  }

  displayName(row: ImpersonationSession): string {
    const user = row.impersonated_user;
    if (!user) {
      return 'User #' + row.impersonated_user_id;
    }
    return `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email;
  }
}
