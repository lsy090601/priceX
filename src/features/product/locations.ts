import data from "../../../data/seoul_locations.json";

// OA-23058 and OA-16096, matched by district and store, normalized to EPSG:5179 metres.
const places = new Map(Object.entries(data));
export const anchors = [...places.keys()];
// "이마트 창동점"과 조사 자료의 "이마트(창동점)"을 같은 지점으로 검색한다.
export const storeSearchKey = (name: string) => name.toLowerCase().replace(/[\s()（）]/g, "");
export function searchAnchors(district: string, query: string) {
  const key = storeSearchKey(query);
  return anchors.filter(name => (district === "서울" || name.startsWith(district + " ")) &&
    storeSearchKey(name).includes(key));
}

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
