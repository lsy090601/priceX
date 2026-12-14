import { getProduceImage } from "@/features/produce/produce-images";

import catalogPhotos from "./catalog-photos.json";
import { ingredientPhotos } from "./ingredient-photos";
import type { ProductKind } from "./product-service";

type PackagedPhoto = {
  source: number | { uri: string };
  barcode: string;
  contributor: string;
};

const normalize = (name: string) => name.normalize("NFKC").replace(/\s+/g, "").toLowerCase();

// Only use reviewed full product names. A brand match alone is insufficient.
type ManufacturerPhoto = { manufacturer: string; page: `https://${string}`; uri: string };

// Public product photos linked from the manufacturer's own product pages.
const officialPhotos: [string, ManufacturerPhoto][] = [
  ["서울우유 체다슬라이스치즈(180g)", {
    manufacturer: "서울우유", page: "https://www.seoulmilk.co.kr/enterprise/product/product_view.sm?nmNo=10000000000552",
    uri: "https://www.seoulmilk.co.kr/Product_Data/pimages/v_101_2.jpg?01",
  }],
  ["서울우유 체다슬라이스치즈(270g)", {
    manufacturer: "서울우유", page: "https://www.seoulmilk.co.kr/enterprise/product/product_view.sm?nmNo=10000000000552",
    uri: "https://www.seoulmilk.co.kr/Product_Data/pimages/v_102_3.jpg?01",
  }],
  ["서울우유 체다슬라이스치즈(360g)", {
    manufacturer: "서울우유", page: "https://www.seoulmilk.co.kr/enterprise/product/product_view.sm?nmNo=10000000000552",
    uri: "https://www.seoulmilk.co.kr/Product_Data/pimages/v_103_3.jpg?01",
  }],
  ["해태 오예스(12개입)", {
    manufacturer: "해태제과", page: "https://ht.co.kr/product/list/detail?product=ohyes",
    uri: "https://ht.co.kr/api/external/product/list/imageFileId?imageFileId=207158",
  }],
  ["동원 퀴진 크리스피 돈까스 통등심(480g)", {
    manufacturer: "동원몰", page: "https://www.dongwonmall.com/search/search.do?searchTermTop=%ED%86%B5%EB%93%B1%EC%8B%AC",
    uri: "https://img.dongwonmall.com/dwmall/static_root/model_img/main/352/35220_1_a.jpg",
  }],
  ["밥이보약 CAT 걱정없는 헤어볼(2kg)", {
    manufacturer: "하림펫푸드", page: "https://harimpetfood.com/product/빠른배송-밥이보약-cat-걱정없는-헤어볼-2kg-단독-구매-전용/1975/",
    uri: "https://harimpetfood.com/web/product/big/202610/428fd0154a748346ac80fd13cfb65203.jpg",
  }],
  ["밥이보약 DOG 튼튼한관절(2kg)", {
    manufacturer: "하림펫푸드", page: "https://harimpetfood.com/product/빠른배송-밥이보약-dog-튼튼한-관절-2kg-단독-구매-전용/1983/",
    uri: "https://harimpetfood.com/web/product/big/202610/77d8920e437ba1f5f214e0b63caacf5a.jpg",
  }],
  ["씨그램 탄산수 플레인(350ml)", {
    manufacturer: "코카콜라", page: "https://www.coca-cola.com/kr/ko/brands/seagram",
    uri: "https://www.coca-cola.com/content/dam/onexp/kr/ko/brands/seagram/seagram-products/seagram-plain-350ml-pet.png",
  }],
  ["달콤한 베지밀 비(16팩)", {
    manufacturer: "정식품", page: "https://www.vegemil.co.kr/product/detail/7",
    uri: "https://image.edaymall.com/images/dcf/vegemil/img/product/thumb/VPL02_600_16.png",
  }],
  ["바리스타룰스 콜드브루 블랙(325ml)", {
    manufacturer: "매일유업", page: "https://www.maeil.com/brand/view_brand1.jsp?dpid=A0000273",
    uri: "https://absolute.maeil.com/upload/product/display/A0000273__202510010101126710.jpg",
  }],
  ["스타벅스 네스프레소 디카프 에스프레소 로스트(57g)", {
    manufacturer: "스타벅스 앳홈", page: "https://www.starbucksathome.com/kr/our-coffees/sbux-decaf-esp-roast-nespresso",
    uri: "https://www.starbucksathome.com/kr/sites/default/files/2024-07/KR_kr_SBX_ECON_REF_Website-Images_NESP_Decaf_Espresso_240725_1.png",
  }],
];
const manufacturers = new Map(officialPhotos.map(([name, photo]) => [normalize(name), photo]));

const packagedPhotos: ReadonlyMap<string, PackagedPhoto> = new Map<string, PackagedPhoto>([
  ["양조간장 501(500ml)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/100/515/2235/front_fr.11.400.jpg" },
    barcode: "8801005152235", contributor: "openfoodfacts-contributors",
  }],
  ["백설 쇠고기 다시다(300g)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/100/724/0688/front_en.3.400.jpg" },
    barcode: "8801007240688", contributor: "openfoodfacts-contributors",
  }],
  ["오뚜기 옛날 볶음참깨(200g)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/104/568/0422/front_en.26.400.jpg" },
    barcode: "8801045680422", contributor: "macrofactor",
  }],
  ["오뚜기 골드 마요네즈(500g)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/104/514/1213/front_en.3.400.jpg" },
    barcode: "8801045141213", contributor: "prepperapp",
  }],
  ["오뚜기 고소한 참기름(320ml)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/104/544/0408/front_fr.11.400.jpg" },
    barcode: "8801045440408", contributor: "kiliweb",
  }],
  ["칸타타 프리미엄 라떼(275ml)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/105/601/8948/front_en.4.400.jpg" },
    barcode: "8801056018948", contributor: "foodless",
  }],
  ["델몬트 오렌지(1.5L)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/105/600/5481/front_en.3.400.jpg" },
    barcode: "8801056005481", contributor: "municorn-calorie-counter-app",
  }],
  ["매일우유 오리지널(900ml)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/112/177/2874/front_en.3.400.jpg" },
    barcode: "8801121772874", contributor: "macrofactor",
  }],
  ["동원 양반 쇠고기죽(287.5g)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/104/716/1608/front_fr.3.400.jpg" },
    barcode: "8801047161608", contributor: "kiliweb",
  }],
  ["동원 살코기참치(150g)", {
    source: { uri: "https://images.openfoodfacts.org/images/products/880/104/711/1849/front_en.12.400.jpg" },
    barcode: "8801047111849", contributor: "symtux",
  }],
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
    const official = manufacturers.get(label);
    if (official) return { source: { uri: official.uri }, attribution: official };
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
