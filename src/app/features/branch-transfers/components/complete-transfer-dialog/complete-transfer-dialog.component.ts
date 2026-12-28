import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { GradeService } from '../../../grades/services/grade.service';
import { SectionService } from '../../../sections/services/section.service';
import { Grade } from '../../../../core/models/grade.model';
import { Section } from '../../../../core/models/section.model';

export interface CompleteTransferDialogData {
  toBranchId: string | number;
  currentGrade?: string | null;
  currentSection?: string | null;
  requiresDestinationClass: boolean;
}

export interface CompleteTransferDialogResult {
  destination_grade?: string;
  destination_section?: string;
}

@Component({
  selector: 'app-complete-transfer-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, MaterialModule],
  template: `
    <h2 mat-dialog-title>Complete transfer</h2>
    <mat-dialog-content>
      <p *ngIf="data.requiresDestinationClass">
        The destination campus does not have Grade {{ data.currentGrade || '—' }}
        <span *ngIf="data.currentSection"> · {{ data.currentSection }}</span>.
        Choose the destination class.
      </p>
      <p *ngIf="!data.requiresDestinationClass">Complete this transfer to the destination campus.</p>
      <div class="fields" *ngIf="data.requiresDestinationClass">
        <mat-form-field appearance="outline">
          <mat-label>Destination grade</mat-label>
          <mat-select [(ngModel)]="grade" (ngModelChange)="onGradeChange()">
            <mat-option *ngFor="let item of grades" [value]="item.value">{{ item.label }}</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Destination section</mat-label>
          <mat-select [(ngModel)]="section" [disabled]="!grade">
            <mat-option *ngFor="let item of sections" [value]="item.name">{{ item.name }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="dialogRef.close()">Cancel</button>
      <button mat-raised-button color="primary" type="button" [disabled]="!canSubmit()" (click)="submit()">Complete</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .fields { display: grid; gap: 8px; min-width: 320px; }
  `]
})
export class CompleteTransferDialogComponent implements OnInit {
  grades: Grade[] = [];
  sections: Section[] = [];
  grade = '';
  section = '';

  constructor(
    public dialogRef: MatDialogRef<CompleteTransferDialogComponent, CompleteTransferDialogResult>,
    @Inject(MAT_DIALOG_DATA) public data: CompleteTransferDialogData,
    private gradeService: GradeService,
    private sectionService: SectionService
  ) {}

  ngOnInit(): void {
    if (!this.data.requiresDestinationClass) {
      return;
    }
    this.gradeService.getGrades({ branch_id: this.data.toBranchId }).subscribe({
      next: (response) => {
        this.grades = response.data || [];
      }
    });
  }

  onGradeChange(): void {
    this.section = '';
    this.sections = [];
    if (!this.grade) {
      return;
    }
    this.sectionService.getSections({
      branch_id: this.data.toBranchId,
      grade_level: this.grade,
      is_active: true,
      per_page: 500
    }).subscribe({
      next: (response) => {
        this.sections = response.data || [];
      }
    });
  }

  canSubmit(): boolean {
    if (!this.data.requiresDestinationClass) {
      return true;
    }
    return !!this.grade && !!this.section;
  }

  submit(): void {
    if (!this.canSubmit()) {
      return;
    }
    if (!this.data.requiresDestinationClass) {
      this.dialogRef.close({});
      return;
    }
    this.dialogRef.close({
      destination_grade: this.grade,
      destination_section: this.section
    });
  }
}
