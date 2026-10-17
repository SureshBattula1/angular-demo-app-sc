import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GlobalLoadingService } from '../../../core/services/global-loading.service';
import { AppLoaderComponent } from './app-loader.component';

/** Full-screen API loader; non-blocking and transparent backdrop */
@Component({
  selector: 'app-global-loader-overlay',
  standalone: true,
  imports: [CommonModule, AppLoaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="global-loader" *ngIf="loader.visible()" aria-live="polite" aria-busy="true">
      <div class="global-loader__panel">
        <app-loader variant="fullscreen" [message]="loader.message()"></app-loader>
      </div>
    </div>
  `,
  styles: [`
    .global-loader {
      position: fixed;
      inset: 0;
      z-index: var(--loader-z-index, 10000);
      display: flex;
      align-items: center;
      justify-content: center;
      background: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      pointer-events: none !important;
      animation: global-loader-in 0.18s ease-out;
    }
    .global-loader__panel {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px 24px;
      border-radius: var(--loader-panel-radius, 20px);
      background: transparent !important;
      box-shadow: none !important;
      pointer-events: none !important;
    }
    @keyframes global-loader-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
  `]
})
export class GlobalLoaderOverlayComponent {
  protected readonly loader = inject(GlobalLoadingService);
}
