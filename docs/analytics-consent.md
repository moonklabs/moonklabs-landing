# 측정 도구와 동의

## 동작

| 방문 지역 | 첫 방문 | 끄는 방법 |
| --- | --- | --- |
| EU 27개국, IS, LI, NO, GB, CH, RE, GP, MQ, GF, YT, MF, AX, GI, JE, GG, IM, 나라를 알 수 없음 | 배너로 묻고, 동의하기 전에는 `gtm.js`를 포함해 아무것도 불러오지 않음 | 푸터 «측정 설정» |
| 그 밖 (한국 포함) | 배너 없이 «분석»·«광고»를 모두 켬 | 푸터 «측정 설정» |

| 설정값 | 동의 항목 | 비어 있으면 |
| --- | --- | --- |
| `NEXT_PUBLIC_GTM_ID` | 분석 | GTM을 불러오지 않고, GA4 ID가 있으면 `gtag.js`를 직접 불러옴 |
| `NEXT_PUBLIC_GA4_ID` | 분석 | `gtag.js`를 직접 불러오지 않음 |
| `NEXT_PUBLIC_META_PIXEL_ID` | 광고 | Meta Pixel을 불러오지 않음 |

- GA4는 한 경로로만 보냅니다. GTM ID가 있으면 GTM, 없으면 `gtag.js` 직접이며 둘을 함께 불러오지 않습니다.
- 저장하는 것은 방문자가 직접 고른 답(`localStorage`의 `mk_consent`)뿐입니다. 지역 기본값은 저장하지 않습니다.
- **하나라도 거부한 답이 저장돼 있으면, 그때 묻지 않았던 항목도 거부로 봅니다.** «분석»만 있던 배너에서 거부한 방문자에게 Pixel이 켜지지 않게 합니다.
- 끄면 전송을 멈추고, 측정 쿠키(`_ga*`, `_gid`, `_fbp`, `_fbc`, `_gcl_*`)를 상위 도메인까지 지우고, 화면을 새로 불러옵니다.
- «추적 안 함» 또는 Global Privacy Control 신호가 켜진 브라우저에는 지역과 관계없이 묻지 않고 불러오지 않습니다.
- Pixel 이벤트는 `PageView`와 `Lead` 둘뿐이고, `Lead`에는 값을 붙이지 않습니다. 자동 이벤트(`autoConfig`)는 껐습니다.

## 방문자 나라를 아는 방법

- moonklabs.com은 Amplify가 같은 정적 파일을 모두에게 보냅니다(`server: AmazonS3`, `x-cache: Hit from cloudfront`). 요청마다 실행되는 코드가 없어 페이지에서 `CloudFront-Viewer-Country`를 읽을 수 없습니다.
- 그래서 브라우저가 `GET https://contact.moonklabs.com/geo`(기존 문의 Worker, Cloudflare)에 물어봅니다. Worker는 `request.cf.country`만 읽고, 주소·헤더로 준 값은 무시합니다.
- 조회가 실패하거나 3초 안에 답이 없거나 코드가 `XX`·`T1`이면 배너 대상으로 봅니다.

**다른 나라용 화면이 캐시에서 나가지 않는 근거**

- HTML은 나라별 변형이 없습니다. 모두에게 같은 파일이고 측정 스크립트 태그가 들어 있지 않으며, 지역 판정과 배너는 브라우저에서 합니다. 그래서 CDN이 HTML을 오래 캐시해도 섞일 것이 없습니다.
- 나라별로 달라지는 것은 `/geo` 응답 하나이며, `Cache-Control: no-store`로 답하고 브라우저도 `cache: "no-store"`로 요청합니다. Worker 응답은 코드가 Cache API를 쓰지 않으면 Cloudflare에 저장되지 않습니다.

**고르지 않은 방법**

- Amplify «Rewrites and redirects»의 국가 코드 조건(CloudFormation `CustomRule`의 `condition`)으로 `/geo.json`을 나라별로 바꾸기: 운영 앱 설정을 바꿔야 해 PR·로컬에서 시험할 수 없고, 43개 코드를 적는 문법이 공식 문서에서 확인되지 않았습니다. 시험해 보지 않았습니다.
- moonklabs.com을 Cloudflare 프록시 뒤에 두기: 운영 DNS 변경이 필요합니다.

## 배포 순서

0. GTM 컨테이너를 가져와 게시합니다(아래).
1. 문의 Worker를 먼저 배포합니다: `cd contact-worker && pnpm run deploy` (문의 접수와 같은 Worker입니다).
2. 확인: `curl -i -H 'Origin: https://moonklabs.com' https://contact.moonklabs.com/geo` — `Access-Control-Allow-Origin: https://moonklabs.com` 헤더와 `{"country":"KR"}` 같은 본문이 있어야 합니다. **헤더가 없으면 브라우저가 답을 읽지 못해 한국을 포함한 모두가 배너 대상이 됩니다.** `www`도 같은 방법으로 확인합니다.
3. 그다음 main에 병합합니다. 순서가 바뀌면 `/geo`가 404라 **모든 방문자가 배너 대상**이 됩니다(측정이 더 나가지는 않습니다).

## 로컬에서 나라 바꿔 시험하기

배포된 사이트에는 나라를 바꾸는 스위치가 없습니다. 주소는 빌드할 때만 정해지고 배포 워크플로는 이 값을 넘기지 않습니다.

```sh
NEXT_PUBLIC_GEO_ENDPOINT=/geo.json NEXT_PUBLIC_GA4_ID=G-LOCALTEST npm run build
echo '{"country":"DE"}' > out/geo.json    # KR로 바꾸면 한국, 지우면 조회 실패
python3 -m http.server -d out 8801
```

가짜 ID를 써서 운영 속성에 기록이 남지 않게 합니다.

## GTM 컨테이너 (`GTM-KBCQR6LX`)

> **컨테이너를 게시하기 전에는 병합하지 않습니다.** 병합하면 직접 `gtag.js`가 꺼지고 GA4는 컨테이너로만 나갑니다.

- 운영 배포의 GTM ID는 `.github/workflows/deploy-amplify.yml`의 기본값입니다. 저장소 변수 `NEXT_PUBLIC_GTM_ID`를 넣으면 그 값이 우선합니다. **변수를 비워 두는 것으로는 GTM을 끌 수 없고, 끄려면 워크플로의 기본값을 지워야 합니다.**
- 배포는 게시된 컨테이너에 GA4 ID가 없으면 빌드 전에 멈춥니다. 사이트는 직전 버전 그대로 남습니다. **게시 전에 병합하면 게시할 때까지 다른 변경의 배포도 모두 멈춥니다.** 태그의 동작이나 동의 조건까지 검사하지는 않습니다.
- 가져오기: GTM 관리 > 컨테이너 가져오기 > `gtm/moonklabs-web-container.json` > 기존 작업공간, «병합». **콘솔에서 가져오기를 시험하지 않았습니다.** 실패하면 아래 목록대로 직접 만듭니다.
- 가져온 뒤 미리보기에서 화면 이동당 `page_view` 1회를 확인하고 게시합니다.
- `gtag.js`는 적중을 `google-analytics.com`과 `google.com` 두 곳에 보냅니다. 네트워크 탭에서 `page_view`가 2건으로 보여도 중복 집계가 아닙니다(직접 설치에서 확인, 컨테이너 경로는 게시 전이라 확인 못 함).
- 모든 GA4 태그에는 «추가 동의: `analytics_storage`»를 걸었습니다.
- **Meta Pixel 태그는 컨테이너에 없습니다.** 픽셀은 사이트 코드가 설정값(`NEXT_PUBLIC_META_PIXEL_ID`)으로 직접 불러오고 «광고» 동의를 따릅니다. 컨테이너에도 넣으면 `PageView`·`Lead`가 두 번 잡히고, «광고»만 동의한 방문자는 GTM이 없어 컨테이너 태그가 나가지 않습니다.

**변수** (데이터 영역 변수): `page_path`, `form`, `reason`, `interest`, `link_domain`, `link_url`, `product`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `referrer`, `landing_path`

| 태그 | 유형·설정 | 트리거 |
| --- | --- | --- |
| Google 태그 | 태그 ID `G-3NNJJR8PK0`. `send_page_view`는 건드리지 않음 | All Pages |
| GA4 page_view (화면 이동) | 이벤트 `page_view`, 매개변수 `page_path` | 맞춤 이벤트 `route_change` |
| GA4 generate_lead | 매개변수 `form`, `interest`, `utm_*`, `referrer`, `landing_path` | 맞춤 이벤트 `generate_lead` |
| GA4 문의 양식 | 이벤트 `{{Event}}`, 매개변수 `form`, `reason` | 맞춤 이벤트 정규식 `^(contact_form_start\|form_error)$` |
| GA4 outbound_click | 매개변수 `link_domain`, `link_url`, `product` | 맞춤 이벤트 `outbound_click` |

- **화면 이동은 `route_change` 하나로만 셉니다.** History Change 트리거를 쓰지 않고, GA4 속성의 향상 측정 «브라우저 방문 기록 이벤트 기반 페이지 변경»은 꺼 둡니다. 둘 다 켜지면 `page_view`가 2회 나갑니다.
- **Meta Pixel 태그는 넣지 않습니다.** 코드가 직접 불러오므로 `PageView`·`Lead`가 두 번 잡힙니다.
- Google 태그가 아닌 태그(맞춤 HTML 등)는 «추가 동의 필요»를 설정합니다. 광고용이면 `ad_storage`를 요구하게 합니다.
- 코드는 `gtm.js`보다 먼저 Consent Mode 기본값을 넣습니다. 컨테이너에 동의 초기화 태그를 따로 만들지 않습니다.
- GTM은 «분석»이 켜졌을 때만 불러옵니다. «광고»만 켜면 Meta Pixel만 나갑니다.

## Meta Pixel

- 픽셀 ID `2276311219901252`(«뭉클랩» 비즈니스). 저장소 변수 `NEXT_PUBLIC_META_PIXEL_ID`에는 **배포 승인 때** 넣습니다.
- 자동 고급 매칭은 콘솔 설정이라 코드로 막을 수 없습니다. 2026-12-14 공개 설정(`signals/config/2276311219901252`)에 `AutomaticMatching`은 없었습니다.
- 같은 공개 설정에 `InferredEvents`(자동 이벤트)는 켜져 있습니다. 사이트 코드는 `autoConfig=false`를 걸며, 로컬 시험(문의 접수·버튼 몇 개)에서 `PageView`·`Lead` 외 이벤트는 보이지 않았습니다. 이 값이 이벤트 관리자의 자동 이벤트 설정과 같은 것인지는 확인하지 못했습니다.
- 실제 ID로 로컬 시험할 때는 `facebook.com` 요청을 모두 차단합니다. 안 막으면 시험 기록이 운영 픽셀에 남습니다.

## /privacy

- 7항: 도구별 이름·목적·수집 항목·처리 국가·동의 항목, 지역에 따른 차이, 나라 확인 방법, 거부·철회. ID가 있는 도구만 나옵니다.
- Meta의 받는 자·연락처·국가(2026-12-14 확인, 바뀌면 `src/app/privacy/page.tsx`의 `META_RECIPIENT`를 고칩니다): [비즈니스 도구 약관](https://www.facebook.com/legal/terms/businesstools), [문의 방법(개인정보 문의 주소)·국내 대리인](https://www.facebook.com/privacy/policy/?section_id=16-HowToContactUs), [이전 위치](https://www.facebook.com/privacy/policy/?subpage=9.subpage.2-WhereIsInformationTransferred)
- Google 항목에는 받는 자 연락처가 아직 없습니다.
- 맨 아래: «EU·EEA·영국·스위스 거주자를 위한 안내» 절.
- 시행일은 `src/app/site-config.ts`의 `privacyEffectiveDate` 한 곳에서 정합니다. **배포하는 날로 바꿉니다.**

### 법률 판단이 필요해 페이지에 단정하지 않은 것

1. GDPR·UK GDPR·스위스 데이터보호법이 뭉클랩에 적용되는지.
2. EU 대리인·영국 대리인 지정이 필요한지.
3. 문의 정보의 처리 근거.
4. 국외 이전 근거.
5. 영어판이 필요한지.
6. Meta와의 공동 처리 고지가 필요한지.
7. 그 밖의 지역에서 동의 없이 기본으로 측정하는 방식이 해당 국가의 고지·거부 요건(한국의 행태정보 안내, 미국 주법 등)에 맞는지.

법률 검토를 거친 문장이 아닙니다.

## 알려진 한계

- 나라 조회 요청 자체는 동의 전에 `contact.moonklabs.com`으로 나갑니다(측정 요청은 아닙니다). Worker 기록(`observability`)이 켜져 있습니다.

## 테스트

- `npm test`: 지역 판정, 기본값, 저장된 거부, 쿠키 만료, GA4 경로 하나, 화면당 `page_view` 1회.
- `cd contact-worker && npm test`: `/geo` 응답.
- 지역별 네트워크 요청은 위 방법으로 빌드해 브라우저에서 확인합니다(저장소에 자동화되어 있지 않음).
