import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-library-entry',
  standalone: true,
  template: ''
})
export class LibraryEntryComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);

  ngOnInit(): void {
    const target = this.auth.currentUser()?.role === 'Student' ? '/library/my' : '/library/dashboard';
    this.router.navigateByUrl(target);
  }
}
