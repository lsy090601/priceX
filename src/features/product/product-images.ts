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

export function getProductPhoto(name: string, kind: ProductKind) {
  if (kind === "packaged") {
    const packaged = packagedPhotos.get(name.trim());
    return packaged && { source: packaged.source, attribution: packaged };
  }
  const source = getProduceImage(name);
  return source === undefined ? undefined : { source, attribution: undefined };
}
