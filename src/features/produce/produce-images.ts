/**
 * 식재료 사진 (assets/images/food). 검색 결과의 품목명 또는 품종명으로 찾습니다.
 * Metro가 사진을 앱에 포함하도록 각 파일을 고정 경로로 불러옵니다.
 */
const produceImages: Record<string, number> = {
  // 과일 (가격 데이터의 과일 17종 전부)
  감: require("../../../assets/images/food/감.png"),
  용과: require("../../../assets/images/food/용과.png"),
  감귤: require("../../../assets/images/food/감귤.png"),
  단감: require("../../../assets/images/food/단감.png"),
  레몬: require("../../../assets/images/food/레몬.png"),
  망고: require("../../../assets/images/food/망고.png"),
  바나나: require("../../../assets/images/food/바나나.png"),
  배: require("../../../assets/images/food/배.png"),
  복숭아: require("../../../assets/images/food/복숭아.png"),
  블루베리: require("../../../assets/images/food/블루베리.png"),
  사과: require("../../../assets/images/food/사과.png"),
  아보카도: require("../../../assets/images/food/아보카도.png"),
  오렌지: require("../../../assets/images/food/오렌지.png"),
  자몽: require("../../../assets/images/food/자몽.png"),
  참다래: require("../../../assets/images/food/참다래.png"),
  체리: require("../../../assets/images/food/체리.png"),
  키위: require("../../../assets/images/food/키위.png"),
  파인애플: require("../../../assets/images/food/파인애플.png"),
  포도: require("../../../assets/images/food/포도.png"),

  // 채소 (가격 데이터에서는 딸기도 채소류로 분류됩니다)
  감자: require("../../../assets/images/food/감자.png"),
  당근: require("../../../assets/images/food/당근.png"),
  깻잎: require("../../../assets/images/food/깻잎.png"),
  딸기: require("../../../assets/images/food/딸기.png"),
  브로콜리: require("../../../assets/images/food/브로콜리.png"),
  상추: require("../../../assets/images/food/상추.png"),
  양상추: require("../../../assets/images/food/양상추.png"),
  양파: require("../../../assets/images/food/양파.png"),
  마늘: require("../../../assets/images/food/마늘.png"),
  파: require("../../../assets/images/food/파.png"),
  대파: require("../../../assets/images/food/파.png"),
  쪽파: require("../../../assets/images/food/쪽파.png"),
  배추: require("../../../assets/images/food/배추.png"),
  양배추: require("../../../assets/images/food/양배추.png"),
  절임배추: require("../../../assets/images/food/절임배추.png"),
  열무: require("../../../assets/images/food/열무.png"),
  멜론: require("../../../assets/images/food/멜론.png"),
  파프리카: require("../../../assets/images/food/파프리카.png"),
  피망: require("../../../assets/images/food/피망.png"),
  부추: require("../../../assets/images/food/부추.png"),
  갓: require("../../../assets/images/food/갓.png"),
  오이: require("../../../assets/images/food/오이.png"),
  무: require("../../../assets/images/food/무.png"),
  호박: require("../../../assets/images/food/호박.png"),
  애호박: require("../../../assets/images/food/호박.png"),
  쥬키니: require("../../../assets/images/food/쥬키니.png"),
  생강: require("../../../assets/images/food/생강.png"),
  청양고추: require("../../../assets/images/food/고추.png"),
  꽈리고추: require("../../../assets/images/food/고추.png"),
  고추: require("../../../assets/images/food/고추.png"),
  고춧가루: require("../../../assets/images/food/고춧가루.png"),
  참외: require("../../../assets/images/food/참외.png"),
  미나리: require("../../../assets/images/food/미나리.png"),
  수박: require("../../../assets/images/food/수박.png"),
  고구마: require("../../../assets/images/food/고구마.png"),
  토마토: require("../../../assets/images/food/토마토.png"),
  방울토마토: require("../../../assets/images/food/방울토마토.png"),
  시금치: require("../../../assets/images/food/시금치.png"),
  가지: require("../../../assets/images/food/가지.png"),

  // 곡류와 콩류
  쌀: require("../../../assets/images/food/쌀.png"),
  찹쌀: require("../../../assets/images/food/찹쌀.png"),
  현미: require("../../../assets/images/food/현미.png"),
  보리쌀: require("../../../assets/images/food/보리쌀.png"),
  혼식곡: require("../../../assets/images/food/혼식곡.png"),
  콩: require("../../../assets/images/food/콩.png"),
  녹두: require("../../../assets/images/food/녹두.png"),
  팥: require("../../../assets/images/food/팥.png"),

  // 특용작물
  땅콩: require("../../../assets/images/food/땅콩.png"),
  참깨: require("../../../assets/images/food/참깨.png"),
  느타리버섯: require("../../../assets/images/food/느타리버섯.png"),
  새송이버섯: require("../../../assets/images/food/새송이버섯.png"),
  팽이버섯: require("../../../assets/images/food/팽이버섯.png"),

  // 수산물
  갈치: require("../../../assets/images/food/갈치.png"),
  고등어: require("../../../assets/images/food/고등어.png"),
  마른멸치: require("../../../assets/images/food/마른멸치.png"),
  명태: require("../../../assets/images/food/명태.png"),
  물오징어: require("../../../assets/images/food/물오징어.png"),
  삼치: require("../../../assets/images/food/삼치.png"),

  // 가격 데이터의 품목 이름이 사진 이름과 다른 경우 (같은 사진을 함께 씁니다)
  붉은고추: require("../../../assets/images/food/고추.png"),
  풋고추: require("../../../assets/images/food/고추.png"),
  건고추: require("../../../assets/images/food/고추.png"),
  "깐마늘(국산)": require("../../../assets/images/food/마늘.png"),
  "깐마늘(수입)": require("../../../assets/images/food/마늘.png"),
  피마늘: require("../../../assets/images/food/마늘.png"),
  알배기배추: require("../../../assets/images/food/배추.png"),
  얼갈이배추: require("../../../assets/images/food/배추.png"),
};

// 품목 전체를 비교합니다. "무"가 "무염버터"에 매칭되면 안 됩니다.
const aliases = new Map([
  ["깐마늘", "마늘"], ["통마늘", "마늘"], ["흙당근", "당근"],
  ["세척당근", "당근"], ["흙대파", "대파"], ["깐대파", "대파"],
  ["햇양파", "양파"], ["적양파", "양파"], ["햇감자", "감자"],
  ["밤고구마", "고구마"], ["호박고구마", "고구마"], ["꿀고구마", "고구마"],
  ["브로컬리", "브로콜리"], ["쥬키니호박", "쥬키니"],
  ["주키니호박", "쥬키니"], ["주키니", "쥬키니"], ["청상추", "상추"],
  ["적상추", "상추"], ["청포도", "포도"], ["샤인머스캣", "포도"],
  ["대추방울토마토", "방울토마토"], ["골드키위", "키위"], ["그린키위", "키위"],
  ["귤", "감귤"], ["백미", "쌀"], ["생물오징어", "물오징어"],
]);

export function getProduceImage(itemName: string): number | undefined {
  const key = itemName.normalize("NFKC").replace(/\s+/g, "");
  if (Object.prototype.hasOwnProperty.call(produceImages, key)) return produceImages[key];
  const base = key.replace(/(?:\([^()]*\)|\[[^\]]*\])+$/, "")
    .replace(/\d+(?:\.\d+)?(?:kg|g|개|봉|망|포기|단|마리)$/i, "");
  const name = aliases.get(base) ?? base;
  return Object.prototype.hasOwnProperty.call(produceImages, name) ? produceImages[name] : undefined;
}
