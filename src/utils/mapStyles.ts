/** Shared Google Maps styles so every map in the console looks the same. */
export const MAP_BASE_STYLES: google.maps.MapTypeStyle[] = [
  { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
];

export const MAP_DARK_STYLES: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#1f2937" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#9ca3af" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#111827" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#374151" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0b1120" }] },
];

export const mapStyles = (dark: boolean) => (dark ? [...MAP_BASE_STYLES, ...MAP_DARK_STYLES] : MAP_BASE_STYLES);
