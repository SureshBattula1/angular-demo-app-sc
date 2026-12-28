import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-library-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, MaterialModule],
  templateUrl: './library-shell.component.html',
  styleUrls: ['./library-shell.component.scss']
})
export class LibraryShellComponent {
  private auth = inject(AuthService);
  get isStudent(): boolean {
    return this.auth.currentUser()?.role === 'Student';
  }
}
