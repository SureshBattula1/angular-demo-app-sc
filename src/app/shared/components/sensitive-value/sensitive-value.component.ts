import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MaterialModule } from '../../modules/material/material.module';

@Component({
  selector: 'app-sensitive-value',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  template: `
    <span class="sensitive-value">
      <span>{{ revealed ? displayValue : '••••' }}</span>
      <button
        mat-icon-button
        type="button"
        class="sensitive-toggle"
        (click)="revealed = !revealed"
        [attr.aria-label]="revealed ? 'Hide value' : 'Show value'">
        <mat-icon>{{ revealed ? 'visibility_off' : 'visibility' }}</mat-icon>
      </button>
    </span>
  `,
  styles: [`
    .sensitive-value {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .sensitive-toggle {
      width: 32px;
      height: 32px;
      line-height: 32px;
    }
    .sensitive-toggle mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
    }
  `]
})
export class SensitiveValueComponent {
  @Input() value: string | number | null | undefined;
  @Input() emptyText = 'N/A';
  revealed = false;

  get displayValue(): string {
    if (this.value === null || this.value === undefined || this.value === '') {
      return this.emptyText;
    }
    return String(this.value);
  }
}
