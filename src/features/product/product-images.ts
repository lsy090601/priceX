import { getProduceImage } from "@/features/produce/produce-images";

import catalogPhotos from "./catalog-photos.json";
import { ingredientPhotos } from "./ingredient-photos";
import type { ProductKind } from "./product-service";

type PackagedPhoto = {
  source: number;
  barcode: string;
  contributor: string;
};

// Use the full name from the price catalog to keep pack sizes separate.
const packagedPhotos: ReadonlyMap<string, PackagedPhoto> = new Map([
  ["신라면(5개입)", {
    source: require("../../../assets/images/packaged/shin-ramyun-120g-5.jpg"),
    barcode: "8801043014830",
    contributor: "date-limite-app",
  }],
  ["햇반(210g)", {
    source: require("../../../assets/images/packaged/hetbahn-210g.jpg"),
    barcode: "8801007310572",
    contributor: "kiliweb",
  }],
  ["햇반(3개입)", {
    source: require("../../../assets/images/packaged/hetbahn-210g-3.jpg"),
    barcode: "8801007009858",
    contributor: "kiliweb",
  }],
  ["햇반 컵반 미역국밥(167g)", {
    source: require("../../../assets/images/packaged/hetbahn-cupbahn-seaweed-soup-rice.jpg"),
    barcode: "8801007403267",
    contributor: "macrofactor",
  }],
  ["삼다수(500ml)", {
    source: require("../../../assets/images/packaged/samdasoo-500ml.jpg"),
    barcode: "8808244201014",
    contributor: "openfoodfacts-contributors",
  }],
  ["삼다수(2L)", {
    source: require("../../../assets/images/packaged/samdasoo-2l.jpg"),
    barcode: "8808244201045",
    contributor: "kiliweb",
  }],
]);

// 한국소비자원 참가격 상품정보. Preserve brand, flavor, weight and pack count.
const normalize = (name: string) => name.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
const localPacks = new Map(Array.from(packagedPhotos, ([name, pack]) => [normalize(name), pack]));
const catalog = new Map(Object.entries(catalogPhotos).map(([name, file]) => [normalize(name), file]));
const aliases = new Map([
  ["새우깡", "농심새우깡(90g)"],
  ["농심새우깡", "농심새우깡(90g)"],
  ["새우깡(90g)", "농심새우깡(90g)"],
  ["오뚜기옛날국수소면(900g)", "옛날국수소면(900g)"],
]);

// Only survey descriptions of loose foods may use a representative image.
const looseFoods = new Set([
  "소고기", "쇠고기등심", "쇠고기불고기", "돼지고기", "돼지고기삼겹살",
  "닭고기", "계란", "조기", "바지락", "흰다리새우", "양송이버섯",
]);
const surveyDescriptions = new Set([
  "송이", "단", "국산", "중량", "한우등심", "수입등심", "삼겹살", "육계", "특란",
  "참조기", "수입냉동", "국산냉동", "국물용", "홍로", "홍옥", "캠벨", "월동",
  "청상추", "호박고구마", "껍질있는감자", "껍질있는밤고구마", "껍질있는호박고구마",
  "껍질있는망포장", "줄기없는무", "생물", "냉동", "흙당근", "흙대파", "깐마늘", "1+등급", "1등급",
]);

export function getProductPhoto(name: string, kind: ProductKind) {
  const label = normalize(name);
  if (kind === "packaged") {
    const pack = localPacks.get(label);
    if (pack) return { source: pack.source, attribution: pack };
    const file = catalog.get(aliases.get(label) ?? label);
    if (file) {
      const uri = "https://www.price.go.kr/tprice/common/file/file_down.do?fileDirectory=/goodImgs/"
        + "&addFileName=" + file + "&orgnFileName=image." + file.split(".").pop();
      return { source: { uri }, attribution: { catalog: true } };
    }
  }

  const base = label.replace(/\([^()]*\)$/, "");
  if (base !== label) {
    const description = label.slice(base.length + 1, -1).replace(/,?\d+(?:\.\d+)?(?:~\d+(?:\.\d+)?)?k?g$/, "");
    if (description && !surveyDescriptions.has(description) && !/^(생물|냉동|냉장|염장)[대중소]$/.test(description)) {
      return undefined;
    }
  }
  const source = getProduceImage(base === "오징어" ? "물오징어" : base);
  if (source !== undefined) return { source, attribution: undefined };
  if (!looseFoods.has(base)) return undefined;
  const example = ingredientPhotos.find(photo => photo.match.test(base));
  if (example) return { source: example.source, attribution: example.attribution };
  return undefined;
}
