import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-student-own-id-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="own-page">
      <h1>My ID Card</h1>
      <p class="lead">Your school identity card.</p>
      <p class="own-error" *ngIf="error">{{ error }}</p>
      <div class="own-card" *ngIf="card">
        <div class="own-grid">
          <div class="own-stat"><div class="label">Name</div><div class="value">{{ card.full_name || card.student_name || '—' }}</div></div>
          <div class="own-stat"><div class="label">Card number</div><div class="value">{{ card.card_number || card.admission_number || '—' }}</div></div>
          <div class="own-stat"><div class="label">Class</div><div class="value">{{ card.grade || card.detail_value || '—' }} {{ card.section || '' }}</div></div>
          <div class="own-stat"><div class="label">Status</div><div class="value">{{ card.status || '—' }}</div></div>
        </div>
        <p *ngIf="card.blocked_reason">{{ card.blocked_reason }}</p>
      </div>
    </section>
  `,
  styleUrls: ['../student-self/student-self.scss']
})
export class StudentOwnIdCardComponent implements OnInit {
  private api = inject(ApiService);
  card: any = null;
  error = '';

  ngOnInit(): void {
    this.api.get<any>('/id-cards/me').subscribe({
      next: response => {
        this.card = response.data ?? null;
      },
      error: () => {
        this.error = 'Could not load your ID card.';
      }
    });
  }
}
