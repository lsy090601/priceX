import { getProduceImage } from "@/features/produce/produce-images";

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

// Only fixed Commons thumbnails are fetched. Search terms never leave PriceX for image lookup.
const examples = {
  milk: {
    file: "Glass_of_Milk_%2833657535532%29.jpg", folder: "a/a5", width: 500,
    contributor: "NIAID", license: "CC BY 2.0", path: "by/2.0",
  },
  tofu: {
    file: "Japanese_SilkyTofu_%28Kinugoshi_Tofu%29.JPG", folder: "0/03", width: 330,
    contributor: "DryPot", license: "CC BY-SA 3.0", path: "by-sa/3.0",
  },
} as const;

function representative(name: string) {
  if (/^(?:연두부|순두부|(?:국산콩|행복한콩)?(?:부침|찌개)?두부(?:부침용|찌개용)?)$/.test(name)) return examples.tofu;
  if (/^(?:우유|흰우유|저지방우유|서울(?:저지방|우유흰)우유|매일우유오리지널|매일소화가잘되는우유|덴마크대니쉬우유오리지널|남양아인슈타인무항생제우유|남양유업맛있는우유GT)$/.test(name)) return examples.milk;
}

export function getProductPhoto(name: string, kind: ProductKind) {
  const label = name.normalize("NFKC").trim();
  if (kind === "packaged") {
    const packaged = packagedPhotos.get(label.replace(/\s*\(([^()]*)\)$/, (_, size: string) =>
      "(" + size.replace(/\s/g, "") + ")"));
    if (packaged) return { source: packaged.source, attribution: packaged };
  }

  const base = label.replace(/(?:\s*\([^()]*\))+$/, "").replace(/\s/g, "");
  // Branded packs require an exact match. Plain ingredients with survey units can reuse a photo.
  const bulkGrain = /^(?:쌀|찹쌀|보리쌀|현미|혼식곡|녹두|팥|콩)$/.test(base);
  const source = kind === "packaged" && bulkGrain ? undefined : getProduceImage(label);
  if (source !== undefined) return { source, attribution: undefined };

  const example = representative(base);
  if (!example) return undefined;
  const { folder, file, width } = example;
  const uri = `https://thumb.wikimedia.org/wikipedia/commons/thumb/${folder}/${file}/${width}px-${file}`;
  return { source: { uri }, attribution: example };
}
