import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MaterialModule } from '../../../../../shared/modules/material/material.module';
import { Permission } from '../../../../../core/models/role.model';

@Component({
  selector: 'app-permission-view-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MaterialModule],
  template: `
    <h2 mat-dialog-title>Permission</h2>
    <mat-dialog-content>
      <dl class="details">
        <div><dt>Name</dt><dd>{{ data.name }}</dd></div>
        <div><dt>Slug</dt><dd>{{ data.slug || '—' }}</dd></div>
        <div><dt>Module</dt><dd>{{ data.module || '—' }}</dd></div>
        <div><dt>Action</dt><dd>{{ data.action || '—' }}</dd></div>
        <div><dt>System</dt><dd>{{ data.is_system_permission ? 'Yes' : 'No' }}</dd></div>
        <div *ngIf="data.description"><dt>Description</dt><dd>{{ data.description }}</dd></div>
      </dl>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="dialogRef.close()">Close</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .details { display: grid; gap: 10px; min-width: 320px; margin: 0; }
    .details div { display: grid; grid-template-columns: 110px 1fr; gap: 8px; }
    dt { color: #64748b; }
    dd { margin: 0; }
  `]
})
export class PermissionViewDialogComponent {
  constructor(
    public dialogRef: MatDialogRef<PermissionViewDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: Permission
  ) {}
}
