import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { GlobalLoaderOverlayComponent } from './shared/components/app-loader/global-loader-overlay.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, GlobalLoaderOverlayComponent],
  template: `
    <router-outlet></router-outlet>
    <app-global-loader-overlay></app-global-loader-overlay>
  `,
  styles: [
    `
      :host {
        display: block;
        height: 100vh;
      }
    `
  ]
})
export class AppComponent {
  title = 'School Management System';
}
