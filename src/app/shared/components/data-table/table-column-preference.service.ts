import { Injectable } from '@angular/core';
import { TableColumnPreference } from './data-table.interface';

@Injectable({
  providedIn: 'root'
})
export class TableColumnPreferenceService {
  private readonly prefix = 'table-columns';

  load(userId: string | number, tableId: string): TableColumnPreference | null {
    if (!tableId) {
      return null;
    }

    try {
      const raw = localStorage.getItem(this.storageKey(userId, tableId));
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as TableColumnPreference;
      if (!parsed || !Array.isArray(parsed.order) || !Array.isArray(parsed.hidden)) {
        return null;
      }
      return {
        order: parsed.order.filter((key) => typeof key === 'string'),
        hidden: parsed.hidden.filter((key) => typeof key === 'string')
      };
    } catch {
      return null;
    }
  }

  save(userId: string | number, tableId: string, preference: TableColumnPreference): void {
    if (!tableId) {
      return;
    }
    localStorage.setItem(this.storageKey(userId, tableId), JSON.stringify({
      order: preference.order,
      hidden: preference.hidden
    }));
  }

  clear(userId: string | number, tableId: string): void {
    if (!tableId) {
      return;
    }
    localStorage.removeItem(this.storageKey(userId, tableId));
  }

  private storageKey(userId: string | number, tableId: string): string {
    return `${this.prefix}:${userId || 'anon'}:${tableId}`;
  }
}
