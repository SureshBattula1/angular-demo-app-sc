import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-transport-entry',
  standalone: true,
  template: ''
})
export class TransportEntryComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);

  ngOnInit(): void {
    const role = this.auth.currentUser()?.role;
    if (role === 'Student') {
      this.router.navigateByUrl('/transport/my');
      return;
    }
    if (role === 'Driver') {
      this.router.navigateByUrl('/transport/boarding');
      return;
    }
    this.router.navigateByUrl('/transport/dashboard');
  }
}
