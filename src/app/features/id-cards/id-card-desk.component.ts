import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ApiService } from '../../core/services/api.service';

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
  imports: [CommonModule, FormsModule],
  template: `
    <section class="desk">
      <header>
        <h1>ID Cards</h1>
        <p>Issue cards for a class, then check a scanned code.</p>
      </header>
      <form (ngSubmit)="load()">
        <label>Grade <input name="grade" [(ngModel)]="grade" /></label>
        <label>Section <input name="section" [(ngModel)]="section" /></label>
        <button type="submit">Show class</button>
        <button type="button" (click)="issue()">Update cards</button>
      </form>
      <p *ngIf="message">{{ message }}</p>
      <table *ngIf="rows.length">
        <thead>
          <tr><th>Student</th><th>Admission</th><th>Class</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          <tr *ngFor="let row of rows">
            <td>{{ row.student_name }}</td>
            <td>{{ row.admission_number }}</td>
            <td>Grade {{ row.grade }} · {{ row.section }}</td>
            <td>{{ row.status }}<div *ngIf="row.blocked_reason">{{ row.blocked_reason }}</div></td>
            <td>
              <button type="button" (click)="setStatus(row, 'lost')" [disabled]="row.status !== 'active'">Mark lost</button>
              <button type="button" (click)="setStatus(row, 'active')" [disabled]="row.status === 'active'">Activate</button>
              <button type="button" (click)="print(row)">Print</button>
            </td>
          </tr>
        </tbody>
      </table>
      <form class="verify" (ngSubmit)="verify()">
        <h2>Verification desk</h2>
        <label>Gate <input name="gate" [(ngModel)]="gate" /></label>
        <label>Code <textarea name="token" [(ngModel)]="token" rows="3"></textarea></label>
        <button type="submit">Verify</button>
        <p *ngIf="verdict">{{ verdict }}</p>
      </form>
    </section>
  `,
  styles: [`
    .desk { padding: 24px; display: grid; gap: 16px; }
    form { display: flex; gap: 12px; align-items: end; flex-wrap: wrap; }
    label { display: grid; gap: 4px; font-size: 13px; }
    input, textarea { padding: 8px; min-width: 120px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
    .verify { display: grid; max-width: 520px; }
  `]
})
export class IdCardDeskComponent implements OnInit {
  private api = inject(ApiService);
  private http = inject(HttpClient);
  grade = '2';
  section = 'C';
  rows: IdCardRow[] = [];
  message = '';
  token = '';
  gate = 'Main gate';
  verdict = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.get<IdCardRow[]>('/id-cards', { grade: this.grade, section: this.section }).subscribe({
      next: (response) => {
        this.rows = response.data ?? [];
        this.message = '';
      },
      error: () => this.message = 'Could not load ID cards.'
    });
  }

  issue(): void {
    this.api.post('/id-cards/issue', { grade: this.grade, section: this.section }).subscribe({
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
    this.http.get(`/api/id-cards/${row.id}/print.pdf`, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: () => this.message = 'Could not print that card.'
    });
  }
}
