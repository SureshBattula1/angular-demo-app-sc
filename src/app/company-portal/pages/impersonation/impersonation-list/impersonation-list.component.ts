import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { ImpersonationService, ImpersonationSession } from '../../../services/impersonation.service';

@Component({
  selector: 'app-impersonation-list',
  standalone: true,
  imports: [CommonModule, RouterModule, MatCardModule, MatButtonModule, MatTableModule],
  template: `
    <div class="impersonation-list-container">
      <div class="header-row">
        <h1>Virtual Onboarding</h1>
        <div class="header-actions">
          <button mat-stroked-button type="button" routerLink="/company-portal/impersonation/history">History</button>
          <button mat-stroked-button type="button" routerLink="/company-portal/schools">Start from a campus</button>
        </div>
      </div>
      <mat-card>
        <p *ngIf="loading">Loading active sessions…</p>
        <p *ngIf="!loading && !sessions.length">No active impersonation sessions.</p>
        <table mat-table [dataSource]="sessions" *ngIf="sessions.length" class="session-table">
          <ng-container matColumnDef="user">
            <th mat-header-cell *matHeaderCellDef>User</th>
            <td mat-cell *matCellDef="let row">{{ displayName(row) }}</td>
          </ng-container>
          <ng-container matColumnDef="started">
            <th mat-header-cell *matHeaderCellDef>Started</th>
            <td mat-cell *matCellDef="let row">{{ row.started_at | date: 'medium' }}</td>
          </ng-container>
          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>Status</th>
            <td mat-cell *matCellDef="let row">{{ row.status }}</td>
          </ng-container>
          <ng-container matColumnDef="actions">
            <th mat-header-cell *matHeaderCellDef></th>
            <td mat-cell *matCellDef="let row">
              <button mat-button color="warn" type="button" (click)="stopSession()" [disabled]="stopping">
                Stop session
              </button>
            </td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let row; columns: columns"></tr>
        </table>
      </mat-card>
    </div>
  `,
  styles: [`
    .impersonation-list-container { padding: 24px; }
    .header-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; }
    .header-actions { display: flex; gap: 8px; }
    .session-table { width: 100%; }
  `]
})
export class ImpersonationListComponent implements OnInit {
  loading = false;
  stopping = false;
  sessions: ImpersonationSession[] = [];
  columns = ['user', 'started', 'status', 'actions'];

  constructor(
    private impersonationService: ImpersonationService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.impersonationService.getActiveSessions().subscribe({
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

  stopSession(): void {
    this.stopping = true;
    this.impersonationService.stopImpersonation().subscribe({
      next: () => {
        this.stopping = false;
        this.load();
      },
      error: () => {
        this.stopping = false;
      }
    });
  }
}
