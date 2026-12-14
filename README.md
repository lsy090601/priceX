# PriceX

공공 물가 데이터와 AI로 "지금 이 가격, 사도 될까?"에 답해주는 스마트 장보기 앱입니다.

- 앱: Expo(React Native) · TypeScript · Expo Router
- 백엔드: Supabase(Auth, 가격 DB)
- 가격 데이터: 한국소비자원 참가격 월간 자료와 aT 과일·채소·식량작물·특용작물·수산물 소매 조사 자료

## 운영 웹과 배포

[PriceX 앱 열기](https://pricex-two.vercel.app/) · [소개와 약관](https://lsy090601.github.io/priceX/) · [테스트 및 배포 이력](https://github.com/lsy090601/priceX/actions/workflows/ci.yml)

- `main` 푸시마다 GitHub Actions가 앱과 DB를 검사합니다. 검사에 통과한 최신 커밋만 Vercel의 `pricex` 프로젝트에 배포하고 로그인과 이메일 인증 경로를 확인합니다. PR은 검사만 합니다.
- 배포 작업은 `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` 저장소 변수와 GitHub OIDC를 사용합니다. Vercel의 `pricex-main-deployment` 정책은 이 저장소의 `main`에서 실행하는 `.github/workflows/ci.yml` 푸시 작업에만 적용됩니다. 파일 이름이나 브랜치가 바뀌면 정책도 갱신하세요.
- `npm run build:web`은 린트, 타입 검사와 앱·함수 테스트를 거쳐 `dist/`를 생성합니다. 웹 빌드는 기본적으로 `eas.json`의 운영 공개 설정을 사용하며 서버 전용 `.env`는 번들에 넣지 않습니다. 설치형 앱은 별도로 빌드합니다.
- Supabase의 GitHub 연동은 `main`에 푸시한 새 마이그레이션과 Edge 함수 변경을 운영 백엔드에 반영합니다. 결과는 [Supabase Branches](https://supabase.com/dashboard/project/gvtfwdnveoljzhxppqxt/branches)의 운영 브랜치에서 **View Logs**를 열어 확인합니다.
- DB 변경은 새 파일로 `supabase/migrations/`에 추가합니다. 적용된 파일을 수정하거나 `supabase/drafts/`의 파일을 일괄 실행하지 마세요. 배포 대상 함수와 JWT 검증 설정은 `supabase/config.toml`에 선언합니다.

## 앱 시작하기

```bash
npm install
cp .env.example .env.local   # Windows: copy .env.example .env.local
# .env.local에 Supabase URL과 publishable 키 입력
npx expo start -c
```

환경 변수가 비어 있으면 앱에 "Supabase 설정이 필요해요" 화면이 표시됩니다. 환경 변수를 바꾼 뒤에는 `-c` 옵션으로 캐시를 지우고 다시 실행하세요.

| 명령 | 설명 |
| --- | --- |
| `npx expo start` | 개발 서버 실행 |
| `npx tsc --noEmit` | 타입 검사 |
| `npm run lint` | 린트 |

## 참가격 API와 데이터 수집

1. [공공데이터포털의 한국소비자원 생필품 가격 정보](https://www.data.go.kr/data/15083256/fileData.do)에서 활용신청 후 일반 인증키를 발급받습니다.
2. `.env.example`을 `.env`로 복사하고 서버 전용 값을 입력합니다.
3. Python 3.10 이상에서 연결과 수집을 실행합니다.

```powershell
python scripts/chamgage.py search 배추
python scripts/chamgage.py prices --product 배추 --date 2026-09-11
python scripts/sync_prices.py
python scripts/query_prices.py 배추
```

참가격은 실시간 매장 가격이 아니라 월간 공개 자료의 조사 시점 가격입니다. 화면에는 반드시 조사일을 함께 표시합니다. 서버 키는 React Native 앱에 포함하지 않습니다.

Supabase 테이블과 읽기 전용 검색 함수는 `supabase/migrations/`에 있습니다. 앱에서는 다음 RPC를 사용합니다.

- `search_price_products`: 상품 검색과 최신 조사일·최저가·최고가·평균가 조회
- `compare_product_prices`: 선택 상품의 최신 마트별 가격을 최저가순으로 조회

## 테스트

[시연 대본과 실기기 점검표](docs/DEMO.md)

PR과 `main`의 코드는 GitHub Actions에서 린트, 타입 검사, Python·앱·Edge 함수 테스트와 임시 PostgreSQL 테스트를 실행합니다. 로컬에서는 Python 3.12와 Node.js 24를 사용합니다.

```powershell
python -m unittest discover -s tests -v
node --test scripts/test_app_logic.mjs scripts/test_edge.mjs
node scripts/test_purchase_advice.mjs
python scripts/evaluate_packaged.py
# 가격 적재 후 서버 설정이 있는 환경에서만 실행
python scripts/test_price_rpc.py
npx tsc --noEmit
npm run lint
```

## 폴더 구조

```text
src/app/                    # Expo Router 화면
src/features/auth/          # 인증 로직
src/lib/supabase/           # Supabase 앱 클라이언트
src/components/ui/          # 공통 UI
pricex/                     # 참가격 Python 클라이언트
scripts/                    # 수집·조회·검증 스크립트
supabase/migrations/        # 적용된 가격 DB 마이그레이션
supabase/drafts/            # 실행 전 검토할 SQL 초안
```

## Supabase 인증 설정

1. Project Settings → API Keys에서 Project URL과 Publishable key를 `.env.local`에 입력합니다.
2. Authentication → Sign In / Providers → Email에서 이메일 확인을 켜고 최소 비밀번호 길이를 8자로 설정합니다.
3. Authentication → URL Configuration의 Site URL은 `https://pricex-two.vercel.app`입니다. Redirect URLs에는 모바일 `pricex://auth/callback`, `pricex://auth/reset`과 웹 주소 `https://pricex-two.vercel.app`, `http://localhost:8081` 각각의 `/auth/callback`, `/auth/reset`을 등록합니다. Expo Go에서 테스트할 때는 개발 기기의 실제 콜백·재설정 주소도 추가합니다.
4. 실제 서비스 전에는 Authentication → Emails → SMTP Settings에서 자체 SMTP를 연결합니다.

`supabase/drafts/001_profiles.sql`은 검토 후 적용해야 하며 아직 실행되지 않은 초안입니다.

## 자동 수집

기존 DB에서는 `202612130002_expand_produce_prices.sql`을 적용한 후 신선식품을 다시 수집하면 쌀·잡곡, 버섯, 수산물 가격이 검색에 추가됩니다. aT 소매 조사에는 매장별 실시간 가격 대신 품목과 규격별 조사 가격이 들어 있습니다.

신선식품 수집 작업은 저장을 마친 뒤 최신 aT 조사일을 요약에 기록합니다. 조사일이 7일 이상 지났으면 예상가에 필요한 자료가 부족한 상태로 보고하고 조사일 검사 단계가 실패합니다.

`.github/workflows/sync-prices.yml`은 한국 시간으로 매일 19시 17분에 신선식품을, 매월 15일 7시 17분에 참가격을 수집합니다. GitHub Actions에서 `produce`, `packaged`, `both`를 선택해 수동 실행할 수도 있습니다. `check`는 가격을 저장하지 않고 앱과 서버의 DB 접근 및 참가격 명세를 확인합니다. 자료가 있으면 앱 공개 키로 신선식품 검색, 생필품 최저가와 매장 비교, 수량 2개의 장바구니 합계, 이력과 예측 조회까지 확인합니다. 저장소 Actions Secrets에 다음 세 값을 등록합니다.

- `DATA_GO_KR_SERVICE_KEY`
- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`

참가격은 ODCloud 명세에서 날짜가 가장 최근인 경로를 선택합니다. 명세 형식이 바뀌면 저장소 Actions Variables의 `CHAMGAGE_API_URL`에 공공데이터포털의 최신 참가격 API 주소를 지정합니다. 고정 주소를 해제하려면 해당 변수를 비웁니다.

## 새 프로젝트 초기화

1. 빈 Supabase 프로젝트에 `supabase/migrations/`의 SQL을 파일명 순서대로 한 번만 적용합니다. `drafts`는 제외합니다. 기존 회원과 장바구니는 별도 백업이 있어야 이전할 수 있습니다.
2. 앱의 `.env.local`과 `eas.json`의 preview, production 설정을 동일한 프로젝트의 URL과 publishable 키로 맞춥니다. 기존 앱은 재빌드가 필요합니다.
3. 인증 리디렉션 주소와 서버 전용 환경 변수를 설정합니다. 서버 키는 앱에 넣지 않습니다.
4. `python scripts/refresh_prices.py produce`로 신선식품을 수집합니다. Actions에서 `history`를 한 번 실행해 과거 통계를 복원한 뒤 `python scripts/refresh_prices.py packaged`를 실행하면 참가격 수집 후 예측을 갱신합니다. 과거 자료가 부족하면 수집이 성공해도 예측 단계에서 오류가 표시됩니다.
5. `python scripts/test_price_rpc.py`로 실제 조사 자료의 검색과 구매 추천을 확인합니다.

기존 프로젝트를 업데이트할 때는 새 앱을 배포하기 전에 `202612130001_replace_shopping_list.sql`을 적용합니다. 새 장보기 리스트는 기존 목록 삭제와 새 목록 저장을 한 트랜잭션으로 처리합니다.

## AI 구매 조언

### 실서버 점검

GitHub Actions의 `Sync public prices`에서 이 테스트가 포함된 브랜치와 `ai-test`를 선택합니다. 이 옵션은 수동 실행 전용입니다. 예약 수집이나 읽기 전용 `check`는 AI를 호출하지 않습니다.

임시 회원 한 명을 생성해 로그인하고, 메일 발송 없이 복구 토큰을 확인한 뒤 비밀번호 변경과 재로그인을 검사합니다. 같은 계정으로 구매 조언과 양파 가격표 샘플을 전송하고 테스트 계정을 정리합니다. OpenAI에 요청 2건을 보내며 API 사용료가 발생할 수 있습니다. 로그에서 `cleanup-fixture HTTP 200`을 확인하세요. 기기에서 이메일 링크를 여는 동작과 실제 촬영은 별도로 확인합니다.

### 호출 경로와 설정

AI 조언은 `Expo 앱 → Supabase Edge Function → OpenAI Responses API` 순서로 호출합니다.
Supabase 대시보드의 Edge Functions → Secrets에 `OPENAI_API_KEY`를 설정합니다. 모델은 기본 `gpt-5.4-mini`이며 선택 사항인 `OPENAI_MODEL`로 바꿀 수 있습니다. 키는 앱과 GitHub에 넣지 않습니다. 두 함수는 `_shared/openai.ts`를 공유하므로 CLI로 배포할 때는 아래 두 명령을 모두 실행합니다.

```bash
npx supabase functions deploy purchase-advice
npx supabase functions deploy read-price-tag
```

두 함수는 로그인과 본문의 `provider: "openai"`를 확인합니다. 가격, 조합 순위, 예산 차이와 목표 단가는 앱에서 계산합니다. AI는 계산한 행동 후보 중 한 가지를 고르고 이유를 한국어로 작성합니다. 서버는 합계 일치 여부와 입력 범위를 검사하고, 가격을 새로 쓰거나 후보 범위를 벗어난 답은 화면에 사용하지 않습니다. 기존 버전의 요약 요청도 처리합니다.

- 장바구니에서 체크한 품목을 분석합니다. 선택이 없으면 전체를 사용합니다. **가격만 비교**는 OpenAI를 호출하지 않습니다. AI 분석은 가격이 모두 확인된 1~25개 품목에서 요청할 수 있습니다. 연결 실패나 가격 누락 시 계산 결과와 이유를 계속 보여줍니다.
- 전송 범위는 [개인정보처리방침](docs/privacy.html)을 참고하세요. 매장명과 검색 위치는 앱 안에서만 조건으로 사용합니다. 가격표 사진은 인식 요청 때만 전송합니다. API는 `store: false`로 호출하며 함수 로그에는 입력이나 응답 본문을 기록하지 않습니다.
- 예산 안의 조합이 있으면 우선 비교합니다. 모두 초과하면 가장 저렴한 조합을 고릅니다. 기본 균형 추천은 방문 한 곳이 늘 때마다 2,000원을 가중해 순위를 정합니다. 기준은 바꿀 수 있으며 표시되는 합계에는 상품 가격만 들어갑니다. 한 곳·두 곳의 최저 합계는 전체 조합으로, 제한 없는 최저 합계는 각 상품 최저가로 계산합니다. 세 곳 이상에서는 동가 매장을 묶어 방문 수를 줄이므로 최소 방문 수를 보장하지 않습니다.
- [서울시 조사 자료와 갱신 절차](data/SEOUL.md)에서 지역별 시세, 지난 조사와의 비교, 매장 위치 매칭 방식을 확인할 수 있습니다. 전국 조사의 신선식품 평균가와 직접 입력한 현장가는 구매처 미지정으로 합산합니다. 가격이 빠지면 소계로 표시합니다. 리스트 저장 시 기존 목록 교체를 확인합니다.
- `node --env-file=.env scripts/verify_live_ai.mjs --basket`은 임시 테스트 회원으로 목록 저장과 AI 장바구니 분석을 점검한 뒤 회원을 삭제합니다. OpenAI 요청 한 건이 발생합니다. 이 검사는 자동 실행하지 않습니다.

## 가격 이력과 예측

상품별 평균가격 이력은 매장별 최신 가격과 분리해 `product_price_history`에 저장합니다.
[한국소비자원 생필품 가격 정보 상품별 통계](https://www.data.go.kr/data/15143890/fileData.do)의 2020~2024년 공개 자료를 `data/chamgage_2020_2024.csv`에 상품별로 정리했습니다. 첫 열은 상품명, 나머지는 조사 날짜별 평균 판매가격(원)입니다. 빈칸은 조사가 없는 경우입니다. 원본 42,066건의 상품명, 조사일, 평균가격을 보존합니다.

Actions에서 `history`를 선택하거나 `python scripts/import_price_history.py --snapshot`을 실행하면 과거 자료만 복원합니다. 완료 후 `packaged`를 실행하면 최신 자료와 함께 다음 달 가격을 계산합니다. 이력은 상품명, 조사일, 출처가 같은 행을 갱신합니다.

공공데이터포털에서 받은 CP949 CSV는 다음 명령으로 검증한 뒤 중복 없이 업로드합니다.

```bash
python scripts/import_price_history.py "path/to/한국소비자원_생필품 가격 정보 상품별 통계_20241220.csv"
```

### 가공식품 예측

과거 같은 달에서 다음 달로 이어지는 전환이 3회 이상일 때만 예측합니다. 예를 들어 11월 평균가로 12월을 예측할 때는 과거 11월과 그 다음 12월이 모두 있는 해만 셉니다. 현재와 미래의 이력은 비교에서 제외합니다.

- 과거에 매번 오르거나 매번 내렸을 때만 변동률 중앙값을 ±20%로 제한한 뒤 절반을 반영합니다. 보합이 섞이거나 방향이 달랐으면 계절 조정은 0입니다.
- 이번 달을 포함해 6개월치가 모두 있으면 6개월 평균과 이번 달 평균의 차이를 25% 반영합니다. 같은 달에 두 자료가 있으면 할인과 1+1을 제외한 매장별 조사 평균을 우선합니다. 한 달이라도 비면 이 조정은 생략합니다.
- 두 조정을 더한 뒤 총 변동 폭을 ±20%로 제한합니다. 원 단위로 반올림한 예상가와 이번 달 평균가의 차이가 ±2% 이내이면 보합으로 표시합니다.

기존 DB에는 `202612120001_adjusted_seasonal_forecast.sql`을 한 번 적용하고 `generate_seasonal_price_forecasts()`를 서버에서 실행하면 다음 예측부터 반영됩니다. 이전 예측은 유지하고 검색과 상세에서는 상품당 최신 결과 한 건만 보여 줍니다. SQL 파일만 저장해도 운영 DB가 바뀌지는 않습니다.

`python scripts/evaluate_packaged.py`는 2023년 후보 비교와 2024년 평가를 분리합니다. 동일한 상품·예측 월에 대해 기존 방식, 직전 가격 유지, 새 방식, 최근 자료가 빠진 경우를 비교합니다. `scripts/test_forecast_sql.mjs`는 임시 PostgreSQL에 과거 자료를 넣고 Python과 SQL의 가격과 방향이 일치하는지 확인합니다. 이 테스트에는 Python과 Node.js, 별도 개발 도구 `@electric-sql/pglite@0.4.1`이 필요합니다.

```powershell
npm install --prefix .expo/qa-tools --no-save --ignore-scripts @electric-sql/pglite@0.4.1
$env:NODE_PATH = (Resolve-Path .expo/qa-tools/node_modules).Path
node scripts/test_forecast_sql.mjs
```

### 신선식품 예측

신선식품은 조사일 기준 7일 뒤 가격을 추정합니다. 1주 전 대비 변동률의 10%와 1개월 전 대비 변동률의 5%를 더해 ±5%로 제한하고 조사 가격에 적용합니다. 조사일이 7일 이상 지났거나 비교값이 없으면 표시하지 않습니다.

#### 과거 자료로 검증하기

Python 3.12와 Node.js 24에서 `python scripts/produce_history.py`를 실행하거나 Actions에서 `produce-history`를 선택합니다. 저장소에 포함된 `data/produce_retail_2024_2025.csv`로 앱의 실제 계산식, 이전 계산식, 가격 유지를 비교합니다. API 키와 DB 연결은 필요 없습니다.

- 출처는 한국농수산식품유통공사(aT)의 [일별 농축수산물 도소매가격](https://data.mafra.go.kr/opendata/data/indexOpenDataDetail.do?data_id=20251017000000002761)입니다. 원본 ZIP을 내려받고 `python scripts/produce_history.py --archive "원본.zip"`을 실행하면 CSV를 다시 만듭니다.
- 2024년 1월~2025년 8월 소매 조사 중 채소류·과일류와 감자·고구마를 추렸습니다. 48개 품목, 136개 규격 조합의 관측값 32,274건입니다. 할인 표시와 관계없이 조사된 양수 가격을 시장별로 한 번씩 반영해 산술평균을 원 단위로 반올림했습니다. 조사 시장의 구성은 날짜별로 달라질 수 있어 최신 API의 집계값과 차이가 있을 수 있습니다.
- 품목·품종·등급·단위·수량이 모두 같은 행에서 정확히 7일 전, 전월 같은 날(없으면 전월 말일), 7일 뒤 값이 있는 경우만 평가합니다. 휴일 등 조사 공백은 채우지 않습니다. 예측 시점의 입력에는 당일과 과거 가격만 씁니다.
- 목표일 기준 2024년 7,458건에서 주간·월간 변동률의 반영 비중을 비교하고, 상승·하락 표시 기준인 ±2%를 넘을 수 있도록 변동 한도를 ±5%로 정했습니다. 2025년 1~8월 6,126건에서 기존 방식의 평균 절대 백분율 오차(MAPE)는 5.53%, 새 방식은 5.37%, 가격 유지는 5.39%였습니다. [시연 자료](docs/DEMO.md)에 원 단위 오차도 정리했습니다.

#### 운영 자료로 검증하기

Node.js 24에서 `produce_prices`의 JSON 배열을 `data/produce.json`에 저장하고 `node scripts/evaluate_produce.mjs data/produce.json`을 실행하면 같은 품목·품종·등급·단위의 7일 후 실측값과 비교합니다. 출력은 예측 오차율과 가격이 그대로 유지된다고 가정한 경우의 오차율(MAPE)입니다. 일치하는 실측값이 없을 때 오차는 null입니다. Actions의 `check`는 최근 최대 10,000건으로 이 검사를 실행하며, 로그인 설정과 AI 함수의 OPTIONS 응답도 확인합니다. 실제 이메일 발송과 OpenAI 호출은 하지 않습니다.
