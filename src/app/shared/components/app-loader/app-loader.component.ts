import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnDestroy,
  ViewChild,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';

/** Size presets matching the mobile AppLoader / AppLoaderCompact / AppLoaderFullscreen. */
export const APP_LOADER_SIZES = {
  default: 92,
  compact: 32,
  fullscreen: 108
} as const;

export type AppLoaderVariant = keyof typeof APP_LOADER_SIZES;

interface LoaderPalette {
  primary: string;
  accent: string;
  highlight: string;
}

/** Animation timings (ms) shared with the mobile Orbital3DLoader. */
const SPIN_MS = 2400;
const TILT_MS = 4200;
const PULSE_MS = 900;
const PULSE_MIN = 0.88;
const PULSE_MAX = 1.12;

const DEG = Math.PI / 180;

/**
 * Orbital 3D loader: three orbs on a tilted ring with perspective, depth shadows and a pulsing core.
 * Web port of the app's Orbital3DLoader; colours come from the --loader-* CSS variables.
 */
@Component({
  selector: 'app-loader',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="app-loader" role="status" [attr.aria-label]="message || 'Loading'">
      <canvas #canvas [style.width.px]="pixelSize" [style.height.px]="pixelSize"></canvas>
      <span class="app-loader__message" *ngIf="message">{{ message }}</span>
    </div>
  `,
  styles: [`
    :host {
      display: inline-flex;
    }
    .app-loader {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--loader-message-gap, 18px);
    }
    canvas {
      display: block;
    }
    .app-loader__message {
      color: var(--loader-text-color, var(--text-secondary, #64748b));
      font-size: 13px;
      font-weight: 500;
      letter-spacing: 0.01em;
    }
  `]
})
export class AppLoaderComponent implements AfterViewInit, OnDestroy {
  @Input() variant: AppLoaderVariant = 'default';
  /** Explicit size in px; overrides the variant preset. */
  @Input() size?: number;
  @Input() message?: string | null;

  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;

  private readonly zone = inject(NgZone);
  private readonly host = inject(ElementRef<HTMLElement>);
  private frameId: number | null = null;
  private startedAt = 0;
  private palette: LoaderPalette = { primary: '', accent: '', highlight: '' };

  get pixelSize(): number {
    return this.size ?? APP_LOADER_SIZES[this.variant];
  }

  ngAfterViewInit(): void {
    this.palette = this.readPalette();
    this.startedAt = performance.now();
    this.zone.runOutsideAngular(() => this.loop());
  }

  ngOnDestroy(): void {
    if (this.frameId !== null) {
      cancelAnimationFrame(this.frameId);
    }
  }

  private loop = (): void => {
    this.draw(performance.now() - this.startedAt);
    this.frameId = requestAnimationFrame(this.loop);
  };

  private readPalette(): LoaderPalette {
    const styles = getComputedStyle(this.host.nativeElement);
    const brand = styles.getPropertyValue('--primary-color').trim() || 'currentColor';
    const pick = (name: string) => styles.getPropertyValue(name).trim() || brand;
    return {
      primary: pick('--loader-primary'),
      accent: pick('--loader-accent'),
      highlight: pick('--loader-highlight')
    };
  }

  private draw(elapsed: number): void {
    const canvas = this.canvasRef.nativeElement;
    const size = this.pixelSize;
    const dpr = window.devicePixelRatio || 1;
    const backing = Math.round(size * dpr);
    if (canvas.width !== backing || canvas.height !== backing) {
      canvas.width = backing;
      canvas.height = backing;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) { return; }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const rotation = ((elapsed % SPIN_MS) / SPIN_MS) * 360;
    const tilt = ((elapsed % TILT_MS) / TILT_MS) * 360;
    const pulsePhase = (elapsed % (PULSE_MS * 2)) / PULSE_MS;
    const pulse = PULSE_MIN + (PULSE_MAX - PULSE_MIN) * (pulsePhase <= 1 ? pulsePhase : 2 - pulsePhase);

    const cx = size / 2;
    const cy = size / 2;
    const radius = size * 0.32;
    const focal = radius * 2.4;
    const tiltRad = (18 + 8 * Math.sin(tilt * DEG)) * DEG;
    const { primary, accent, highlight } = this.palette;

    const project = (angleDeg: number) => {
      const a = angleDeg * DEG;
      const x = radius * Math.cos(a);
      const y = radius * Math.sin(a) * Math.cos(tiltRad);
      const z = radius * Math.sin(a) * Math.sin(tiltRad);
      const scale = focal / (focal + z);
      const depth = Math.min(1, Math.max(0, (z + radius) / (radius * 2)));
      return { x: cx + x * scale, y: cy + y * scale, scale, depth };
    };

    const ring = (r: number, color: string, alpha: number, width: number) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    };

    const disc = (x: number, y: number, r: number, color: string, alpha = 1) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    ring(radius * 1.05, primary, 0.22, Math.max(1, size * 0.022));
    ring(radius * 0.78, accent, 0.18, Math.max(1, size * 0.017));

    const orbs = [
      { offset: 0, color: primary, ratio: 0.12 },
      { offset: 120, color: accent, ratio: 0.10 },
      { offset: 240, color: highlight, ratio: 0.09 }
    ]
      .map(orb => ({ ...orb, ...project(rotation + orb.offset) }))
      .sort((a, b) => a.depth - b.depth);

    for (const orb of orbs) {
      const r = size * orb.ratio * orb.scale * pulse;
      disc(orb.x, orb.y + r * 0.55, r * 1.15, '#000000', 0.10 + orb.depth * 0.12);
      disc(orb.x, orb.y, r, orb.color);
    }

    disc(cx, cy, radius * 0.22 * pulse, primary);
    ctx.globalAlpha = 1;
  }
}
