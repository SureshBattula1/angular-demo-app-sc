import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MaterialModule } from '../../shared/modules/material/material.module';
import { ApiService } from '../../core/services/api.service';
import { GradeService } from '../grades/services/grade.service';
import { SectionService } from '../sections/services/section.service';
import { Grade } from '../../core/models/grade.model';
import { Section } from '../../core/models/section.model';
import { environment } from '../../../environments/environment';
import { BranchService } from '../branches/services/branch.service';
import { BranchService as BranchAccessService } from '../../core/services/branch.service';
import { matchBranchOptionValue } from '../../core/utils/branch-selection.util';

interface IdCardRow {
  id: string | number;
  student_name: string;
  admission_number: string;
  grade: string;
  section: string;
  status: string;
  blocked_reason?: string | null;
}

@Component({
  selector: 'app-id-card-desk',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule],
  template: `
    <section class="desk">
      <mat-card>
        <mat-card-header>
          <mat-card-title>ID Cards</mat-card-title>
          <mat-card-subtitle>Issue cards for a class, then check a scanned code.</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <form class="filters" (ngSubmit)="load()">
            <mat-form-field appearance="outline" *ngIf="showBranchSelector">
              <mat-label>Campus</mat-label>
              <mat-select name="branch" [(ngModel)]="branchId" (ngModelChange)="onBranchChange()">
                <mat-option *ngFor="let branch of branches" [value]="branch.id">{{ branch.name }}</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Grade</mat-label>
              <mat-select name="grade" [(ngModel)]="grade" (ngModelChange)="onGradeChange()">
                <mat-option value="">Select grade</mat-option>
                <mat-option *ngFor="let item of grades" [value]="item.value">{{ item.label }}</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Section</mat-label>
              <mat-select name="section" [(ngModel)]="section">
                <mat-option value="">All sections</mat-option>
                <mat-option *ngFor="let item of sections" [value]="item.name">{{ item.name }}</mat-option>
              </mat-select>
            </mat-form-field>
            <button mat-raised-button color="primary" type="submit" [disabled]="!grade">Show class</button>
            <button mat-stroked-button color="primary" type="button" (click)="issue()" [disabled]="!grade">Update cards</button>
          </form>
          <p *ngIf="message" class="message">{{ message }}</p>
          <table mat-table [dataSource]="rows" *ngIf="rows.length" class="cards-table">
            <ng-container matColumnDef="student_name">
              <th mat-header-cell *matHeaderCellDef>Student</th>
              <td mat-cell *matCellDef="let row">{{ row.student_name }}</td>
            </ng-container>
            <ng-container matColumnDef="admission_number">
              <th mat-header-cell *matHeaderCellDef>Admission</th>
              <td mat-cell *matCellDef="let row">{{ row.admission_number }}</td>
            </ng-container>
            <ng-container matColumnDef="class">
              <th mat-header-cell *matHeaderCellDef>Class</th>
              <td mat-cell *matCellDef="let row">Grade {{ row.grade }} · {{ row.section }}</td>
            </ng-container>
            <ng-container matColumnDef="status">
              <th mat-header-cell *matHeaderCellDef>Status</th>
              <td mat-cell *matCellDef="let row">
                {{ row.status }}
                <div *ngIf="row.blocked_reason">{{ row.blocked_reason }}</div>
              </td>
            </ng-container>
            <ng-container matColumnDef="actions">
              <th mat-header-cell *matHeaderCellDef></th>
              <td mat-cell *matCellDef="let row">
                <button mat-button type="button" (click)="setStatus(row, 'lost')" [disabled]="row.status !== 'active'">Mark lost</button>
                <button mat-button type="button" (click)="setStatus(row, 'active')" [disabled]="row.status === 'active'">Activate</button>
                <button mat-button color="primary" type="button" (click)="print(row)">Print</button>
              </td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
            <tr mat-row *matRowDef="let row; columns: displayedColumns;"></tr>
          </table>
        </mat-card-content>
      </mat-card>

      <mat-card>
        <mat-card-header>
          <mat-card-title>Verification desk</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <form class="verify" (ngSubmit)="verify()">
            <mat-form-field appearance="outline">
              <mat-label>Gate</mat-label>
              <input matInput name="gate" [(ngModel)]="gate">
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Code</mat-label>
              <textarea matInput name="token" [(ngModel)]="token" rows="3"></textarea>
            </mat-form-field>
            <button mat-raised-button color="primary" type="submit">Verify</button>
            <p *ngIf="verdict">{{ verdict }}</p>
          </form>
        </mat-card-content>
      </mat-card>
    </section>
  `,
  styles: [`
    .desk { padding: 24px; display: grid; gap: 16px; }
    .filters { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
    .message { margin-top: 12px; }
    .cards-table { width: 100%; margin-top: 16px; }
    .verify { display: grid; max-width: 520px; gap: 8px; }
  `]
})
export class IdCardDeskComponent implements OnInit {
  private api = inject(ApiService);
  private http = inject(HttpClient);
  private gradeService = inject(GradeService);
  private sectionService = inject(SectionService);
  private branchService = inject(BranchService);
  private branchAccess = inject(BranchAccessService);

  grade = '';
  section = '';
  branchId: string | number | '' = '';
  branches: any[] = [];
  showBranchSelector = false;
  grades: Grade[] = [];
  sections: Section[] = [];
  rows: IdCardRow[] = [];
  message = '';
  token = '';
  gate = 'Main gate';
  verdict = '';
  displayedColumns = ['student_name', 'admission_number', 'class', 'status', 'actions'];

  ngOnInit(): void {
    this.branchService.getBranches({ is_active: true }).subscribe({
      next: (response: any) => {
        this.branches = Array.isArray(response.data) ? response.data : (response.data?.data || []);
        this.applyCampusLock();
      },
      error: () => this.applyCampusLock()
    });
  }

  private applyCampusLock(): void {
    this.branchAccess.getAccessibleBranches().subscribe(response => {
      this.showBranchSelector = response?.can_select_branch === true;
      if (!this.showBranchSelector) {
        const locked = matchBranchOptionValue(
          (response?.user_branch_id as string | number | null | undefined) ?? this.branchAccess.getUserBranchId(),
          this.branches.map((branch: { id: string | number }) => ({ value: branch.id }))
        );
        if (locked !== null && locked !== undefined && locked !== '') {
          this.branchId = locked as string | number;
        }
      } else if (!this.branchId && this.branches.length) {
        this.branchId = this.branches[0].id;
      }
      this.loadGrades();
    });
  }

  onBranchChange(): void {
    this.grade = '';
    this.section = '';
    this.grades = [];
    this.sections = [];
    this.rows = [];
    this.loadGrades();
  }

  loadGrades(): void {
    const params: Record<string, unknown> = {};
    if (this.branchId !== null && this.branchId !== undefined && this.branchId !== '') {
      params['branch_id'] = this.branchId;
    }
    this.gradeService.getGrades(params).subscribe({
      next: response => {
        this.grades = response.data || [];
      }
    });
  }

  onGradeChange(): void {
    this.section = '';
    this.sections = [];
    this.rows = [];
    if (!this.grade) {
      return;
    }
    const params: Record<string, unknown> = { grade_level: this.grade };
    if (this.branchId !== null && this.branchId !== undefined && this.branchId !== '') {
      params['branch_id'] = this.branchId;
    }
    this.sectionService.getSections(params).subscribe({
      next: response => {
        this.sections = response.data || [];
      }
    });
  }

  load(): void {
    if (!this.grade) {
      this.message = 'Select a grade first.';
      return;
    }
    const params: Record<string, string> = { grade: this.grade };
    if (this.section) {
      params['section'] = this.section;
    }
    if (this.branchId !== null && this.branchId !== undefined && this.branchId !== '') {
      params['branch_id'] = String(this.branchId);
    }
    this.api.get<IdCardRow[]>('/id-cards', params).subscribe({
      next: (response) => {
        this.rows = response.data ?? [];
        this.message = '';
      },
      error: () => this.message = 'Could not load ID cards.'
    });
  }

  issue(): void {
    if (!this.grade) {
      this.message = 'Select a grade first.';
      return;
    }
    const payload: Record<string, unknown> = {
      grade: this.grade,
      section: this.section || null
    };
    if (this.branchId !== null && this.branchId !== undefined && this.branchId !== '') {
      payload['branch_id'] = this.branchId;
    }
    this.api.post('/id-cards/issue', payload).subscribe({
      next: (response) => {
        this.message = response.message || 'Cards updated.';
        this.load();
      },
      error: () => this.message = 'Could not update cards.'
    });
  }

  setStatus(row: IdCardRow, status: string): void {
    this.api.post(`/id-cards/${row.id}/status`, { status }).subscribe({
      next: (response) => {
        this.message = response.message || 'Card updated.';
        this.load();
      },
      error: (error) => this.message = error?.error?.message || 'Could not update that card.'
    });
  }

  verify(): void {
    this.api.post<any>('/id-cards/verify', { token: this.token.trim(), gate_name: this.gate }).subscribe({
      next: (response) => {
        const data = response.data || {};
        const who = data.card ? `${data.card.full_name} · ${data.card.detail_value}` : '';
        this.verdict = `${data.allowed ? 'Allowed' : 'Denied'}. ${data.reason || ''} ${who}`.trim();
      },
      error: () => this.verdict = 'Could not verify that code.'
    });
  }

  print(row: IdCardRow): void {
    this.http.get(`${environment.apiUrl}/id-cards/${row.id}/print.pdf`, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: () => this.message = 'Could not print that card.'
    });
  }
}
