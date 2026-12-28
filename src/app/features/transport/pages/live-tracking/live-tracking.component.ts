import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MaterialModule } from '../../../../shared/modules/material/material.module';
import { TransportService } from '../../services/transport.service';
import { TransportTrip } from '../../../../core/models/transport.model';
import { ErrorHandlerService } from '../../../../core/services/error-handler.service';

@Component({
  selector: 'app-live-tracking',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MaterialModule],
  templateUrl: './live-tracking.component.html',
  styleUrls: ['./live-tracking.component.scss']
})
export class LiveTrackingComponent implements OnInit, OnDestroy {
  loading = false;
  availableTrips: TransportTrip[] = [];
  selectedTripId: string | number | null = null;
  trackingData: any = null;
  private pollInterval: any = null;
  private leafletMap: any = null;
  private busMarker: any = null;
  private stopMarkers: any[] = [];
  private mapInitialized = false;

  constructor(
    private transport: TransportService,
    private route: ActivatedRoute,
    private errorHandler: ErrorHandlerService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadAvailableTrips();
    this.pollInterval = setInterval(() => {
      if (this.selectedTripId && !this.loading) {
        this.pollLiveTracking();
      }
    }, 10000);
  }

  ngOnDestroy(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
    this.destroyMap();
  }

  get vehicleNumber(): string {
    return this.trackingData?.vehicle_number || this.trackingData?.trip?.vehicle_number || (this.selectedTripId ? 'Assigned' : '—');
  }

  get tripStatus(): string {
    return this.trackingData?.status || this.trackingData?.trip?.status || (this.selectedTripId ? 'Tracking' : '—');
  }

  get driverName(): string {
    return this.trackingData?.driver_name || this.trackingData?.trip?.driver_name || 'Assigned Driver';
  }

  get currentSpeed(): number {
    const speed = this.trackingData?.current_speed ?? this.trackingData?.telemetry?.speed;
    if (speed == null || speed === '') {
      return 0;
    }
    const parsed = parseFloat(String(speed));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  get currentLatitude(): number | null {
    return this.readCoordinate(this.trackingData?.current_latitude ?? this.trackingData?.telemetry?.latitude);
  }

  get currentLongitude(): number | null {
    return this.readCoordinate(this.trackingData?.current_longitude ?? this.trackingData?.telemetry?.longitude);
  }

  get lastUpdated(): string {
    return this.trackingData?.telemetry?.last_updated || this.trackingData?.expected_time || '';
  }

  get stops(): any[] {
    return Array.isArray(this.trackingData?.stops) ? this.trackingData.stops : [];
  }

  loadAvailableTrips(): void {
    this.transport.getTrips({ per_page: 50, active_only: true }).subscribe({
      next: (res) => {
        const todayStr = new Date().toISOString().substring(0, 10);
        this.availableTrips = (res.data || []).filter((t) => {
          const isActive = t.status !== 'Completed' && t.status !== 'Cancelled';
          const isTodayOrFuture = !t.trip_date || t.trip_date >= todayStr;
          return isActive && isTodayOrFuture;
        });

        this.route.queryParams.subscribe((params) => {
          if (params['trip_id'] && this.availableTrips.some(t => String(t.id) === String(params['trip_id']))) {
            this.selectedTripId = params['trip_id'];
          } else if (this.availableTrips.length > 0) {
            this.selectedTripId = this.availableTrips[0].id;
          } else {
            this.selectedTripId = null;
          }
          if (this.selectedTripId) {
            this.pollLiveTracking();
          }
        });
      },
      error: () => {}
    });
  }

  onTripSelected(tripId: string | number): void {
    this.selectedTripId = tripId;
    this.destroyMap();
    this.pollLiveTracking();
  }

  pollLiveTracking(): void {
    if (!this.selectedTripId) return;
    this.loading = true;
    this.transport.getLiveTracking(this.selectedTripId).subscribe({
      next: (res) => {
        this.trackingData = res.data || null;
        this.loading = false;
        this.cdr.detectChanges();
        this.renderMap();
      },
      error: (e) => {
        this.errorHandler.showError(e);
        this.loading = false;
      }
    });
  }

  private readCoordinate(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const parsed = parseFloat(String(value));
    return Number.isFinite(parsed) ? parsed : null;
  }

  private async renderMap(): Promise<void> {
    if (!this.selectedTripId || !this.trackingData) {
      return;
    }
    await this.initLeafletMap();
    this.refreshMapMarkers();
  }

  private async initLeafletMap(): Promise<void> {
    if (this.mapInitialized) {
      return;
    }
    const container = document.getElementById('live-tracking-map');
    if (!container) {
      return;
    }

    const L = (window as any)['L'];
    if (!L) {
      await this.injectLeaflet();
      setTimeout(() => this.initLeafletMap().then(() => this.refreshMapMarkers()), 300);
      return;
    }

    const stopCenter = this.stops.find(stop => this.readCoordinate(stop.latitude) != null && this.readCoordinate(stop.longitude) != null);
    const lat = this.currentLatitude ?? this.readCoordinate(stopCenter?.latitude);
    const lng = this.currentLongitude ?? this.readCoordinate(stopCenter?.longitude);
    if (lat == null || lng == null) {
      return;
    }

    this.leafletMap = L.map('live-tracking-map', { zoomControl: true, scrollWheelZoom: true });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(this.leafletMap);
    this.leafletMap.setView([lat, lng], 13);
    this.mapInitialized = true;
  }

  private async injectLeaflet(): Promise<void> {
    if ((window as any)['L']) {
      return;
    }
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
    await new Promise<void>((resolve) => {
      if ((window as any)['L']) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = () => resolve();
      document.body.appendChild(script);
    });
  }

  private refreshMapMarkers(): void {
    const L = (window as any)['L'];
    if (!L || !this.leafletMap) {
      return;
    }

    this.stopMarkers.forEach(marker => this.leafletMap.removeLayer(marker));
    this.stopMarkers = [];

    const validStops = this.stops.filter(stop =>
      this.readCoordinate(stop.latitude) != null && this.readCoordinate(stop.longitude) != null
    );

    validStops.forEach((stop) => {
      const lat = this.readCoordinate(stop.latitude)!;
      const lng = this.readCoordinate(stop.longitude)!;
      const marker = L.marker([lat, lng])
        .bindPopup(`<strong>${stop.stop_name || 'Stop'}</strong>`)
        .addTo(this.leafletMap);
      this.stopMarkers.push(marker);
    });

    if (validStops.length >= 2) {
      const latlngs = validStops.map(stop => [this.readCoordinate(stop.latitude)!, this.readCoordinate(stop.longitude)!]);
      (this.leafletMap as any)._routeLine?.remove();
      (this.leafletMap as any)._routeLine = L.polyline(latlngs, {
        color: '#00897b',
        weight: 4,
        opacity: 0.75
      }).addTo(this.leafletMap);
      this.leafletMap.fitBounds(L.latLngBounds(latlngs), { padding: [30, 30] });
    }

    if (this.currentLatitude != null && this.currentLongitude != null) {
      if (this.busMarker) {
        this.leafletMap.removeLayer(this.busMarker);
      }
      this.busMarker = L.marker([this.currentLatitude, this.currentLongitude])
        .bindPopup(`<strong>Bus live location</strong><br>Speed: ${this.currentSpeed} km/h`)
        .addTo(this.leafletMap);
      this.leafletMap.panTo([this.currentLatitude, this.currentLongitude]);
    }
  }

  private destroyMap(): void {
    if (this.leafletMap) {
      this.leafletMap.remove();
      this.leafletMap = null;
    }
    this.busMarker = null;
    this.stopMarkers = [];
    this.mapInitialized = false;
  }
}
