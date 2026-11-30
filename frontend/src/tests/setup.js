import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Stub native dialog methods missing in jsdom
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal =
    HTMLDialogElement.prototype.showModal ||
    function showModal() {
      this.setAttribute('open', '');
    };
  HTMLDialogElement.prototype.close =
    HTMLDialogElement.prototype.close ||
    function close() {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
}

// Stub ResizeObserver for Recharts in jsdom
globalThis.ResizeObserver =
  globalThis.ResizeObserver ||
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

vi.mock('leaflet', () => {
  const noopChain = {
    addTo: () => noopChain,
    on: () => noopChain,
    off: () => noopChain,
    setLatLng: () => noopChain,
    setView: () => noopChain,
    removeLayer: () => noopChain,
    addLayer: () => noopChain,
    fitBounds: () => noopChain,
    remove: () => {},
    getZoom: () => 13,
    bindPopup: () => noopChain,
  };
  return {
    default: {
      map: () => noopChain,
      tileLayer: () => noopChain,
      marker: () => noopChain,
      divIcon: () => ({}),
      markerClusterGroup: () => noopChain,
    },
  };
});
