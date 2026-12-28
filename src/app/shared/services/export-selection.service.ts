import { Injectable } from '@angular/core';

export interface PendingExportSelection {
  ids: (string | number)[];
  allMatchingSelected: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class ExportSelectionService {
  private pending: PendingExportSelection | null = null;
  private consumed = false;

  setPending(selection: PendingExportSelection | null): void {
    this.pending = selection;
    this.consumed = false;
  }

  takePending(): PendingExportSelection | null {
    const current = this.pending;
    this.pending = null;
    this.consumed = true;
    return current;
  }

  hasPending(): boolean {
    return this.pending !== null;
  }

  wasConsumed(): boolean {
    return this.consumed;
  }

  resetConsumed(): void {
    this.consumed = false;
  }

  clearPending(): void {
    this.pending = null;
  }
}
