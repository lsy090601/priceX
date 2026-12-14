import data from "../../../data/seoul_locations.json";

// OA-23058 and OA-16096, matched by district and store, normalized to EPSG:5179 metres.
const places = new Map(Object.entries(data));
export const anchors = [...places.keys()];
export const address = (store: string) => places.get(store)?.[2];
export function distance(from: string, to: string) {
  const a = places.get(from), b = places.get(to);
  if (!a || !b) return null;
  return Math.hypot(Number(a[0]) - Number(b[0]), Number(a[1]) - Number(b[1]));
}

export function distanceLabel(from: string, to: string) {
  const m = distance(from, to);
  if (m === null) return "";
  if (m === 0) return "기준 매장";
  return "직선 " + (m < 1000 ? Math.round(m) + "m" : (m / 1000).toFixed(1) + "km");
}
