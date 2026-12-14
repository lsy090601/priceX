// Bundled Wikimedia Commons thumbnails. See assets/images/ingredients/ATTRIBUTION.md.
export const ingredientPhotos = [
  {
    match: /^(?:한우|쇠고기|소고기|한우등심|수입쇠고기)(?:등심|안심|불고기|국거리|양지|채끝|갈비|다짐육|우둔)?$/i,
    source: require("../../../assets/images/ingredients/beef.jpg"),
    attribution: { label: "소고기", contributor: "Michael C. Berch (MCB)",
      file: "https://commons.wikimedia.org/wiki/File:Standing-rib-roast.jpg",
      license: "CC BY-SA 2.5", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.5/" },
  },
  {
    match: /^(?:돼지고기|한돈|돼지|돈육)?(?:삼겹살|목살|목심|등갈비|앞다리살|뒷다리살|항정살)$|^돼지고기$/i,
    source: require("../../../assets/images/ingredients/pork_belly.jpg"),
    attribution: { label: "돼지고기", contributor: "Rainer Zenz",
      file: "https://commons.wikimedia.org/wiki/File:Schweinebauch-2.jpg",
      license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/" },
  },
  {
    match: /^닭$|닭백숙|생닭|닭고기|육계|토종닭|닭가슴살/i,
    source: require("../../../assets/images/ingredients/whole_raw_chicken.jpg"),
    attribution: { label: "닭고기", contributor: "Nesnad",
      file: "https://commons.wikimedia.org/wiki/File:Whole_raw_chicken_-_Japan_Dec_22_2019.jpeg",
      license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
  },
  {
    match: /(계란|달걀|건강란|영양란|목초란|유정란|특란|대란|왕란|신선란|자연란|동물복지란)$/i,
    source: require("../../../assets/images/ingredients/egg_carton.jpg"),
    attribution: { label: "계란", contributor: "Ischa1",
      file: "https://commons.wikimedia.org/wiki/File:Eierdoosmet10eierengevuld2010.jpg",
      license: "Public domain", licenseUrl: "https://creativecommons.org/publicdomain/mark/1.0/" },
  },
  {
    match: /^(참조기|조기|부세|굴비)$/i,
    source: require("../../../assets/images/ingredients/small_yellow_croaker.jpg"),
    attribution: { label: "조기", contributor: "국립국어원",
      file: "https://commons.wikimedia.org/wiki/File:Larimichthys_polyactis.jpg",
      license: "CC BY-SA 2.0 kr", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/kr/" },
  },
  {
    match: /바지락$/i,
    source: require("../../../assets/images/ingredients/manila_clam.jpg"),
    attribution: { label: "바지락", contributor: "작자 미상",
      file: "https://commons.wikimedia.org/wiki/File:Ruditapes_philippinarum.jpg",
      license: "Public domain", licenseUrl: "https://creativecommons.org/publicdomain/mark/1.0/" },
  },
  {
    match: /^(새우|대하|흰다리새우)$/i,
    source: require("../../../assets/images/ingredients/whiteleg_shrimp.jpg"),
    attribution: { label: "새우", contributor: "Herman Gunawan, Bangka, Indonesia.",
      file: "https://commons.wikimedia.org/wiki/File:Litopenaeus_vannamei_specimen.jpg",
      license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/" },
  },
  {
    match: /양송이(?:버섯)?$/i,
    source: require("../../../assets/images/ingredients/agaricus_bisporus.jpg"),
    attribution: { label: "양송이", contributor: "chris_73",
      file: "https://commons.wikimedia.org/wiki/File:ChampignonMushroom.jpg",
      license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/" },
  },
] as const;
