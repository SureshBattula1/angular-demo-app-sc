import { Injectable, inject, signal } from '@angular/core';
import { BehaviorSubject, Observable, defer, finalize } from 'rxjs';
import { GLOBAL_LOADER_CONFIG } from '../loader/loader.config';

/**
 * Full-screen loader state shared by the HTTP interceptor and manual callers.
 * Reference-counted so overlapping calls keep it up until the last one settles;
 * a show delay hides fast calls and a minimum visible time prevents flicker.
 */
@Injectable({ providedIn: 'root' })
export class GlobalLoadingService {
  private readonly config = inject(GLOBAL_LOADER_CONFIG);

  private readonly active = new Map<number, string>();
  private readonly legacyTokens: number[] = [];
  private nextToken = 0;
  private silentDepth = 0;
  private visibleSince = 0;
  private showTimer: ReturnType<typeof setTimeout> | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  readonly visible = signal(false);
  readonly message = signal(this.config.defaultMessage);
  readonly activeCount = signal(0);

  private readonly loading = new BehaviorSubject<boolean>(false);
  readonly loading$ = this.loading.asObservable();

  /** True while a silent() scope is subscribing; the interceptor skips those requests. */
  get isSilentScope(): boolean {
    return this.silentDepth > 0;
  }

  /** Start tracking one unit of work; returns a token for end(). */
  begin(message?: string): number {
    const token = ++this.nextToken;
    this.active.set(token, message || this.config.defaultMessage);
    this.activeCount.set(this.active.size);
    this.syncMessage();
    if (this.active.size === 1) {
      this.scheduleShow();
    }
    return token;
  }

  end(token: number): void {
    if (!this.active.delete(token)) { return; }
    this.activeCount.set(this.active.size);
    this.syncMessage();
    if (this.active.size === 0) {
      this.scheduleHide();
    }
  }

  /** Manual show for non-HTTP work; pair every call with hide(). */
  show(message?: string): void {
    this.legacyTokens.push(this.begin(message));
  }

  hide(): void {
    const token = this.legacyTokens.pop();
    if (token !== undefined) { this.end(token); }
  }

  /** Keep the loader up for the lifetime of any observable (e.g. a chain of calls). */
  track<T>(source$: Observable<T>, message?: string): Observable<T> {
    return defer(() => {
      const token = this.begin(message);
      return source$.pipe(finalize(() => this.end(token)));
    });
  }

  /** Run HTTP calls made while subscribing to source$ without the global loader. */
  silent<T>(source$: Observable<T>): Observable<T> {
    return new Observable<T>(subscriber => {
      this.silentDepth++;
      try {
        return source$.subscribe(subscriber);
      } finally {
        this.silentDepth--;
      }
    });
  }

  private syncMessage(): void {
    const messages = Array.from(this.active.values());
    this.message.set(messages[messages.length - 1] ?? this.config.defaultMessage);
  }

  private scheduleShow(): void {
    this.clearHideTimer();
    if (this.visible() || this.showTimer) { return; }
    this.showTimer = setTimeout(() => {
      this.showTimer = null;
      if (this.active.size > 0) { this.setVisible(true); }
    }, this.config.showDelayMs);
  }

  private scheduleHide(): void {
    if (this.showTimer) {
      clearTimeout(this.showTimer);
      this.showTimer = null;
    }
    if (!this.visible()) { return; }
    const remaining = Math.max(0, this.config.minVisibleMs - (Date.now() - this.visibleSince));
    this.clearHideTimer();
    this.hideTimer = setTimeout(() => {
      this.hideTimer = null;
      if (this.active.size === 0) { this.setVisible(false); }
    }, remaining);
  }

  private clearHideTimer(): void {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  private setVisible(value: boolean): void {
    if (value) { this.visibleSince = Date.now(); }
    this.visible.set(value);
    this.loading.next(value);
    if (typeof document !== 'undefined' && document?.body) {
      document.body.classList.toggle('global-loader-active', value);
    }
  }
}
