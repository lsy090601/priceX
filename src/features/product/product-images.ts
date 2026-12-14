import { getProduceImage } from "@/features/produce/produce-images";

import { householdPhotos } from "./household-photos";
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

// Keep short Korean names anchored so e.g. 무 does not match 무염버터.
const groceryAliases: [RegExp, string][] = [
  [/(?:이천쌀|오대쌀|해나루쌀|의성진쌀|쌀특등급|여주진상미|당찬진미특등급|금물쌀)$/, "쌀"],
  [/숙성팥$/, "팥"],
  [/현미$/, "현미"],
  [/서리태$/, "콩"],
  [/고춧가루(?:매운맛|순한맛)?$/, "고춧가루"],
  [/볶음참깨$/, "참깨"],
  [/(?:볶음|알)땅콩$/, "땅콩"],
  [/파인애플(?:슬라이스)?$/, "파인애플"],
  [/황도(?:슬라이스)?$/, "복숭아"],
  [/단호박퓨레$/, "호박"],
  [/^오징어$/, "물오징어"],
  [/^(백색|자색|햇)양파$/, "양파"],
  [/^(대봉감|홍시)$/, "감"],
  [/^(흰쌀|백미쌀|햅쌀)$/, "쌀"],
  [/^단호박$/, "호박"],
  [/^(콩|대두)$/, "콩"],
];

export function getProductPhoto(name: string, kind: ProductKind) {
  const label = name.normalize("NFKC").trim();
  if (kind === "packaged") {
    const packaged = packagedPhotos.get(label.replace(/\s*\(([^()]*)\)$/, (_, size: string) =>
      "(" + size.replace(/\s/g, "") + ")"));
    if (packaged) return { source: packaged.source, attribution: packaged };
  }

  const base = label.replace(/(?:\s*\([^()]*\))+$/, "").replace(/\s/g, "");
  const source = getProduceImage(label);
  if (source !== undefined) return { source, attribution: undefined };

  const alias = groceryAliases.find(([pattern]) => pattern.test(base))?.[1];
  const related = alias && getProduceImage(alias);
  if (related !== undefined) return { source: related, attribution: undefined };

  const example = ingredientPhotos.find(photo => photo.match.test(base))
    ?? (kind === "packaged" ? householdPhotos.find(photo => photo.match.test(base)) : undefined);
  if (example) return { source: example.source, attribution: example.attribution };
  return undefined;
}
