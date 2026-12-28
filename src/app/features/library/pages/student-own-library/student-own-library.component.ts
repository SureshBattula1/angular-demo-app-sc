import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LibraryService } from '../../services/library.service';
import { AuthService } from '../../../../core/services/auth.service';
import { currentUserId } from '../../../../core/utils/student-self.util';
import { BookIssue } from '../../../../core/models/book.model';

@Component({
  selector: 'app-student-own-library',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="own-page">
      <h1>My Library</h1>
      <p class="lead">Books issued to you.</p>
      <p class="own-error" *ngIf="error">{{ error }}</p>
      <div class="own-card">
        <table class="own-table" *ngIf="issues.length; else empty">
          <thead><tr><th>Book</th><th>Issued</th><th>Due</th><th>Status</th><th>Fine</th></tr></thead>
          <tbody>
            <tr *ngFor="let issue of issues">
              <td>{{ issue.book?.title || issue.book_title || 'Book' }}</td>
              <td>{{ issue.issue_date }}</td>
              <td>{{ issue.due_date }}</td>
              <td>{{ issue.status }}</td>
              <td>{{ issue.fine_amount || 0 }}</td>
            </tr>
          </tbody>
        </table>
        <ng-template #empty><p class="own-empty">You have no library issues.</p></ng-template>
      </div>
    </section>
  `,
  styleUrls: ['../../../student-self/student-self.scss']
})
export class StudentOwnLibraryComponent implements OnInit {
  private library = inject(LibraryService);
  private auth = inject(AuthService);
  issues: BookIssue[] = [];
  error = '';

  ngOnInit(): void {
    const userId = currentUserId(this.auth);
    if (!userId) {
      this.error = 'Could not resolve your student account.';
      return;
    }
    this.library.getStudentIssues(userId).subscribe({
      next: response => {
        this.issues = response.data || [];
      },
      error: () => {
        this.error = 'Could not load your library issues.';
      }
    });
  }
}
