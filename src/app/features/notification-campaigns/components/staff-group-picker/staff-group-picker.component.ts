import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MaterialModule } from '../../../../shared/modules/material/material.module';

export type StaffUserId = string | number;

export interface StaffPersonOption {
  user_id: StaffUserId;
  name: string;
  subtitle: string;
}

@Component({
  selector: 'app-staff-group-picker',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './staff-group-picker.component.html',
  styleUrls: ['./staff-group-picker.component.scss']
})
export class StaffGroupPickerComponent {
  @Input() label = '';
  @Input() people: StaffPersonOption[] = [];
  @Input() selectedIds: StaffUserId[] = [];
  @Output() selectedIdsChange = new EventEmitter<StaffUserId[]>();

  search = '';

  get filteredPeople(): StaffPersonOption[] {
    const q = this.search.trim().toLowerCase();
    if (!q) {
      return this.people;
    }
    return this.people.filter(
      p =>
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        String(p.user_id).includes(q)
    );
  }

  get allFilteredSelected(): boolean {
    const list = this.filteredPeople;
    return list.length > 0 && list.every(p => this.isSelected(p.user_id));
  }

  get someFilteredSelected(): boolean {
    const list = this.filteredPeople;
    const count = list.filter(p => this.isSelected(p.user_id)).length;
    return count > 0 && count < list.length;
  }

  isSelected(userId: StaffUserId): boolean {
    const key = String(userId);
    return this.selectedIds.some(id => String(id) === key);
  }

  togglePerson(userId: StaffUserId, checked: boolean): void {
    const key = String(userId);
    const next = this.selectedIds.filter(id => String(id) !== key);
    if (checked) {
      next.push(userId);
    }
    this.selectedIdsChange.emit(next);
  }

  toggleSelectAllFiltered(checked: boolean): void {
    const visible = new Set(this.filteredPeople.map(p => String(p.user_id)));
    const next = this.selectedIds.filter(id => !visible.has(String(id)));
    if (checked) {
      for (const p of this.filteredPeople) {
        next.push(p.user_id);
      }
    }
    this.selectedIdsChange.emit(next);
  }
}
