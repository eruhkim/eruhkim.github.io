---
title: 개인 사이트 SEO·AEO·GEO 점검하기 – JSON-LD, OG 카드, 404 응답, 그리고 llms.txt
description: 정적 개인 사이트(eruhkim.net)를 검색 엔진(SEO), 답변 엔진(AEO), 생성형 AI 검색(GEO) 관점에서 점검했다. JSON-LD와 sameAs로 "누구인지"를 분명히 하고, OG 카드와 제목 길이를 손보고, 중복 URL을 CloudFront Function에서 301로 정리했다. 없는 경로가 403 대신 404를 돌려주게 하고, Googlebot에 논문 PDF를 열고, llms.txt도 넣었다. 같은 기준으로 이 블로그(Tech Notes)에도 JSON-LD, OG 카드, 짧은 제목, sitemap 날짜를 적용했다.
pubDate: 2026-12-14
tags: [seo, aeo, geo, aws, cloudfront, astro]
---

[지난번](/posts/cloudfront-function-www-redirect/)에 eruhkim.net의 www 리다이렉트를 CloudFront Function으로 옮겼다. 이번에는 이 사이트가 검색 엔진과 AI에게 어떻게 보이는지를 점검했다. 요즘은 검색 결과 목록보다 ChatGPT나 Perplexity, Google AI Overview가 내놓는 답변에서 사이트를 만나는 일이 많아졌다. 그래서 SEO만이 아니라 AEO, GEO까지 같이 보기로 했다.

사이트는 S3와 CloudFront로 서빙하는 정적 HTML이고, 페이지는 영어 홈(`/`), 한국어 홈(`/ko/`), 예전 논문 페이지(`/koreanedgewrite/`) 세 개뿐이다. 그래도 하나씩 보니 고칠 게 꽤 있었다.

## SEO, AEO, GEO는 뭐가 다른가

세 용어는 겹치는 부분이 많다. 이 글에서는 이렇게 나눠서 쓴다.

| | 목표 | 상대 | 주로 보는 것 |
| --- | --- | --- | --- |
| **SEO** (Search Engine Optimization) | 검색 결과 목록에 잘 나오기 | Google, Bing, 네이버 | 크롤링, 색인, 제목·설명, URL 정리, 속도 |
| **AEO** (Answer Engine Optimization) | 질문에 대한 "답"으로 뽑히기 | 추천 스니펫, 음성 비서, AI 답변 | 구조화 데이터, 명확한 사실(누가, 무엇을, 언제) |
| **GEO** (Generative Engine Optimization) | 생성형 AI 답변에 인용·출처로 쓰이기 | ChatGPT 검색, Perplexity, Claude, AI Overview | AI 크롤러 접근, 엔티티(사람·조직) 식별, 인용하기 좋은 본문 |

SEO는 "링크를 클릭하게 만드는 것", AEO와 GEO는 "클릭 없이 나오는 답에 내 사이트 내용이 들어가게 하는 것"에 가깝다. AEO는 짧고 정확한 답, GEO는 AI가 여러 출처를 읽고 글을 만들 때 그 재료로 쓰이는 것에 더 무게가 있다.

다만 실제로 할 일은 대부분 겹친다. AI 검색도 결국 검색 색인(ChatGPT 검색과 Copilot은 Bing)과 크롤링한 HTML을 쓰기 때문이다. 기본 SEO가 안 되어 있으면 AEO, GEO도 안 된다.

## 점검: 이미 되어 있던 것

먼저 라이브 사이트 응답, 소스, CloudFront 접근 로그(10/30~12/04, 36일치)를 봤다. 기본기는 생각보다 괜찮았다.

- **AI 크롤러 접근**: `robots.txt`는 `User-agent: *`에 전부 허용이다. GPTBot, OAI-SearchBot, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended, Bingbot, Yeti(네이버) 등 11가지 User-Agent로 요청해 봐도 모두 200이 나왔다.
- **정적 HTML**: JS 없이도 본문이 전부 보인다. 크롤러가 렌더링할 필요 없이 그대로 읽을 수 있다.
- **기본 SEO**: canonical, hreflang(en/ko/x-default), sitemap, `lang` 속성이 있다. http→https, www→apex 301도 정상이고, Google Search Console과 네이버 사이트 확인도 되어 있었다.
- **문서 구조**: 페이지마다 h1이 하나씩 있고, h2(Experience, Education, Publications…) → h3 계층이 깔끔하다. 이미지 alt도 모두 있다.

로그를 보니 AI 크롤러는 이미 HTML을 꾸준히 가져가고 있었다. 36일 동안 대략 이 정도다.

```text
ClaudeBot          ~1,000
OAI-SearchBot        ~250
Applebot             ~220
GPTBot               ~125
Yeti (네이버)         ~120
ChatGPT-User          ~85
PerplexityBot         ~55
Claude-SearchBot      ~40
```

(일부 봇은 User-Agent에 이름이 두 번 들어 있어서 두 배로 잡힌다. 그래서 대략적인 숫자다.)

눈에 띈 건 `ChatGPT-User`다. 이건 크롤러가 아니라 사용자가 ChatGPT에 질문했을 때 답을 만들려고 페이지를 가져가는 요청이다. 석사 논문 PDF 16회, Korean EdgeWrite 페이지 8회, 다른 논문 PDF 3회, 홈 3회였다. 적어도 EdgeWrite 관련 질문에서는 이 사이트가 이미 출처로 쓰이고 있다는 뜻이다.

## 점검: 부족했던 것

- **구조화 데이터(JSON-LD)가 하나도 없었다.** "이 페이지가 누구에 대한 것인지"를 기계가 읽을 수 있는 형태로 알려 주지 않고 있었다.
- **외부 프로필과의 연결이 약했다.** 외부 링크는 이 블로그 하나뿐이었다. "김호진"은 흔한 이름이라 동명이인과 구분할 단서가 필요하다.
- **설명 메타가 영어 홈에만 있었다.** `/ko/`와 `/koreanedgewrite/`에는 `meta description`과 `og:description`이 없었다.
- **OG가 어설펐다.** `og:image`가 없었고, `og:type`은 `article`, `og:site_name`은 긴 페이지 제목 전체였다.
- **sitemap의 `lastmod`가 실제 수정일과 달랐다.**
- **같은 페이지가 여러 주소로 열렸다.** `/ko`, `/koreanedgewrite`(끝 슬래시 없음), `/index.html`, `/ko/index.html`이 리다이렉트 없이 200을 돌려줬다.
- **`Cache-Control`이 없었다.**
- **제목이 길었다.** 영어 홈 72자, 논문 페이지 71자였다.
- **Bing Webmaster Tools에 등록되어 있지 않았다.** ChatGPT 검색과 Copilot이 Bing 색인을 쓰니 GEO 관점에서도 빠뜨리면 안 된다.

아래부터는 이걸 어떻게 고쳤는지다.

## AEO: JSON-LD로 "누구인지" 알려 주기

홈 두 개는 한 사람을 소개하는 페이지라서 `ProfilePage`로 두고, `mainEntity`에 `Person`을 넣었다.

```json
{
 "@context": "https://schema.org",
 "@type": "ProfilePage",
 "@id": "https://eruhkim.net/",
 "url": "https://eruhkim.net/",
 "inLanguage": "en",
 "dateModified": "2026-12-04",
 "mainEntity": {
  "@type": "Person",
  "@id": "https://eruhkim.net/#person",
  "name": "Hojin Kim",
  "alternateName": ["김호진", "eruhkim"],
  "jobTitle": "Head of Development",
  "description": "Head of Development at Eigene Korea. Works on ...",
  "worksFor": { "@type": "Organization", "name": "Eigene Korea", "alternateName": "아이겐코리아" },
  "identifier": { "@type": "PropertyValue", "propertyID": "ORCID", "value": "..." },
  "sameAs": [
   "https://www.linkedin.com/in/eruhkim/",
   "https://scholar.google.com/citations?user=...",
   "https://orcid.org/...",
   "https://github.com/eruhkim",
   "https://eruhkim.github.io/",
   "https://blog.eruhkim.net/"
  ]
 }
}
```

(`alumniOf`, `knowsAbout`, `knowsLanguage`는 줄였다.)

신경 쓴 부분은 `@id`다.

- 한국어 홈의 `Person`도 `@id`를 똑같이 `https://eruhkim.net/#person`으로 둔다. `name`은 "김호진", `alternateName`은 "Hojin Kim"으로 언어만 바꿨다. 두 페이지가 같은 사람을 가리킨다는 게 분명해진다.
- 회사 이름도 같은 방식이다. 영어 홈의 `worksFor`는 `name`이 "Eigene Korea", `alternateName`이 "아이겐코리아"이고, 한국어 홈은 그 반대다. "아이겐코리아 김호진"으로 묻든 "Eigene Korea Hojin Kim"으로 묻든 같은 회사로 묶인다.
- `Person`에는 `description`도 한 줄 넣었다. 페이지 `description`은 페이지를 설명하고, 이건 사람을 설명한다. AI가 "누구냐"에 짧게 답할 때 그대로 가져다 쓰기 좋은 문장이다.
- 영어 홈에는 `WebSite`도 하나 더 넣었다. `name`은 "Hojin Kim", `alternateName`은 "김호진"과 "eruhkim.net"이고, `publisher`는 `{"@id": "https://eruhkim.net/#person"}`으로 위의 `Person`을 가리킨다. Google 검색 결과의 사이트 이름은 이 `WebSite` 데이터를 본다.

논문 페이지는 `ScholarlyArticle`로 넣었다. 저자 중 한 명은 같은 `@id`로 `Person`을 가리키고, PDF는 `encoding`의 `MediaObject`로 연결했다.

처음에는 `isPartOf`를 `PublicationEvent`(학회 이름과 장소)로 썼다가 다시 검토하면서 고쳤다. `isPartOf`는 "이 글이 어느 저작물에 실렸나"이니, 행사보다는 논문집이 맞다.

```diff
  "isPartOf": {
-  "@type": "PublicationEvent",
-  "name": "Triangle Symposium on Advanced ICT 2008 (TriSAI 2008)",
-  "location": "Daejeon, Korea"
+  "@type": "CreativeWork",
+  "name": "Proceedings of Triangle Symposium on Advanced ICT 2008 (TriSAI 2008)"
  },
```

장소는 `locationCreated`로 옮겼다. 글의 `@id`도 페이지 URL과 겹치지 않게 `#article`을 붙이고, `mainEntityOfPage`로 페이지를 가리키게 했다.

같은 김에 빠져 있던 것도 채웠다.

- 한국어 홈과 논문 페이지에 `meta description`, `og:description`, `twitter:description`을 넣었다. 한국어 홈에는 한국어 설명을 따로 썼다. 네이버나 국내 AI 요약에서는 한국어 설명이 따로 있는 게 낫다.
- `sitemap.xml`의 `lastmod`를 세 페이지 모두 실제 수정일로 맞췄다. JSON-LD의 `dateModified`와 같은 날짜다.

## GEO: sameAs는 양쪽에서 가리켜야 한다

`sameAs`는 "이 사람은 저 프로필의 그 사람과 같다"는 선언이다. AI가 "김호진이 누구냐"에 답할 때, 동명이인 사이에서 이 사이트를 LinkedIn이나 Google Scholar의 그 사람과 묶어 주는 단서가 된다.

넣을 프로필은 이렇게 정했다.

| 프로필 | 결정 | 이유 |
| --- | --- | --- |
| LinkedIn | 넣음 | 경력이 홈페이지 CV와 겹쳐서 같은 사람이라는 근거가 된다 |
| Google Scholar | 넣음 | 논문이 있으니 동명이인 구분에 효과가 크다 |
| ORCID | 넣음 | 연구자 고유 ID. JSON-LD에는 `identifier`로도 넣었다 |
| GitHub | 넣음 | 이미 공개된 계정이고 이 블로그 저장소도 여기 있다 |
| Tech Notes(이 블로그) | 넣음 | 상단 메뉴에 이미 링크가 있다 |
| Daily Notes(일상 블로그) | 넣음 | 처음에는 직업 프로필과 묶을 이유가 없다고 뺐다. 그런데 상단 메뉴에 이미 링크가 있고 같은 사람이 쓰는 블로그라, 다시 넣었다 |

`sameAs`는 한쪽만 가리키면 효과가 약하다. 상대 프로필에서도 eruhkim.net을 가리켜야 "같은 사람"이라는 게 확실해진다. 그래서 ORCID의 Websites & social links와 Scholar의 Homepage에 `https://eruhkim.net/`을 넣었다. LinkedIn의 Contact info에는 원래 들어가 있었다. 이 부분은 사이트가 아니라 각 서비스에서 직접 해야 하는 일이다.

## GEO: llms.txt는 넣어 두고 로그로 본다

AI용으로 사이트 요약을 마크다운으로 적어 두는 [`/llms.txt`](https://llmstxt.org/) 제안이 있다. 넣기 전에 효과가 있는지부터 로그로 확인했다.

- 36일 동안 `/llms.txt` 요청은 10건이었다. 모두 SEO 도구 봇과 일반 브라우저였다.
- GPTBot, ClaudeBot, PerplexityBot 같은 주요 AI 크롤러의 요청은 **0건**이었다.
- 같은 기간 `robots.txt`는 3,585회, `sitemap.xml`은 529회 읽혔고, AI 크롤러는 위에서 본 것처럼 HTML 본문을 직접 가져가고 있었다.

외부 자료도 비슷했다. Google은 AI 기능에 나오려고 AI용 파일을 따로 만들 필요는 없다고 안내하고, OpenAI의 크롤러 문서도 `robots.txt`만 이야기한다.

그래서 처음에는 넣지 않으려 했다. 그런데 다시 생각해 보니 넣지 않을 이유도 딱히 없었다.

- **드는 품이 거의 없다.** 정적 파일 하나라 배포 스크립트도, CloudFront도 건드릴 게 없다. 페이지가 세 개뿐이라 자주 고칠 일도 없다.
- **본문만으로는 안 보이는 정보가 있다.** 위에서 본 것처럼 `ChatGPT-User`가 가장 많이 가져간 건 홈이 아니라 석사 논문 PDF였다. llms.txt에는 페이지 세 개와 함께 학위 논문 PDF, 외부 프로필을 한곳에 적어 두었다.
- **요청이 생기는지는 로그로 볼 수 있다.** 지금은 0건이니, 넣은 뒤 주요 AI 크롤러가 이 파일을 읽기 시작하는지가 그대로 드러난다.

내용은 짧다. 맨 위에 한 줄 요약을 두고, 아래에 링크 목록만 둔다.

```markdown
# Hojin Kim (김호진)

> Hojin Kim is Head of Development at Eigene Korea (아이겐코리아), working on ...

## Pages

- [CV (English)](https://eruhkim.net/): experience, education, publications, ...
- [소개 (Korean)](https://eruhkim.net/ko/): the same profile in Korean
- [Korean EdgeWrite](https://eruhkim.net/koreanedgewrite/): unistroke Hangeul text entry ...

## Theses

- [Master's thesis (PDF)](https://eruhkim.net/pdf/master-kim.pdf)
...
```

로그에서 가장 많이 긁어 간 봇은 Bytespider(ByteDance, ~2,500회)였다. AI 답변 노출과는 거의 상관이 없어서 막을 수도 있지만, 이번에는 그대로 두었다.

## OG 카드: 공유될 때 보이는 모습

링크를 공유하거나 AI 답변에 카드로 뜰 때 이미지가 비어 있었다. `twitter:card`도 작은 `summary`였다. 쓸 만한 사진이 없어서, 이름, 직함, 분야, 도메인만 넣은 1200×630 텍스트 카드를 영어와 한국어로 하나씩 만들었다. Pretendard로 HTML을 짜고 헤드리스 Chrome으로 캡처했다.

```html
<meta property="og:image" content="https://eruhkim.net/og-ko.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="김호진, 아이겐코리아 개발실 리더">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://eruhkim.net/og-ko.png">
```

논문 페이지는 영어 페이지라 영어 카드를 같이 쓴다. 두 가지를 신경 썼다.

- **이미지를 사이트 루트에 두었다.** `robots.txt`가 Googlebot의 `/images/`를 막고 있어서, 그 아래에 두면 카드 이미지도 막힌다.
- **JSON-LD의 `Person.image`에는 넣지 않았다.** 그 자리는 본인 사진이 들어갈 자리라서, 텍스트 카드는 맞지 않는다.

OG 태그도 정리했다.

- `og:type`을 `article`에서 `profile`로 바꾸고, 짝이 되는 `profile:first_name`, `profile:last_name`, `profile:username`을 넣었다.
- `og:site_name`은 원래 `og:title`과 같은 긴 문장("Hojin Kim, Head of Development at Eigene Korea, AI and Big Data Engineer")이었다. 사이트 이름 자리이니 "Hojin Kim", "김호진"으로 줄였다.

## SEO: 제목 줄이기

Google은 검색 결과에서 대략 60자 언저리에서 제목을 자른다. 영어 홈 제목이 72자라 끝의 "AI and Big Data Engineer"가 잘려 보일 수 있어서 먼저 줄였다.

그 뒤 Bing Webmaster Tools에 사이트를 등록하고 URL Inspection으로 논문 페이지를 Live 검사했더니 "Title too long" 오류가 나왔다. 그래서 논문 페이지 제목도 줄였다.

| 페이지 | 전 | 후 |
| --- | --- | --- |
| 영어 홈 | Hojin Kim, Head of Development at Eigene Korea, AI and Big Data Engineer (72자) | Hojin Kim, Head of Development, Eigene Korea \| AI & Big Data (60자) |
| 논문 | Korean EdgeWrite: A Korean Text Entry Method for a Joystick – Hojin Kim (71자) | Korean EdgeWrite: Joystick Hangeul Text Entry – Hojin Kim (57자) |

`<title>`만 바꾸면 SNS 카드 제목은 그대로 남으니, `og:title`과 `twitter:title`도 같이 바꿨다. 논문의 원래 제목은 본문과 JSON-LD의 `headline`에 그대로 남겨 두었다.

참고로 홈도 처음에는 "Title too long"이 떴는데, 그건 제목을 바꾸기 전에 색인된 버전이었다. 그 결과에는 Markup이 OpenGraph 하나만 잡혀 있었다. 최신 페이지라면 JSON-LD도 같이 잡혀야 한다. CloudFront 로그에서 Bingbot이 홈을 가져간 시각도 제목을 바꾼 push보다 앞이었다. Bing 결과를 볼 때는 색인된 버전인지 Live 검사인지부터 확인해야 한다.

## SEO: 중복 URL을 301로

지난 글의 Function은 디렉터리 요청에 `index.html`을 붙여 주기만 했다. 그래서 같은 페이지가 여러 URL로 열렸다.

- `/`, `/index.html`
- `/ko/`, `/ko`, `/ko/index.html`

`canonical`이 있으니 큰 문제는 아니지만, 한 페이지는 한 URL로만 열리는 게 깔끔하다. 디렉터리 URL(슬래시로 끝나는 쪽)만 남기고 나머지는 301로 보내도록 바꿨다. 아래는 이번 글과 관련된 부분만 남긴 코드다.

```js
function handler(event) {
    var request = event.request;
    var uri = request.uri;

    // Redirect www to the apex domain.
    var host = request.headers.host && request.headers.host.value;
    if (host === 'www.eruhkim.net') {
        return redirect('https://eruhkim.net' + uri + queryString(request.querystring));
    }

    // One URL per page: /index.html and /dir/index.html go to the directory URL.
    if (uri.endsWith('/index.html')) {
        return redirect(uri.slice(0, -'index.html'.length) + queryString(request.querystring));
    }
    // Directory URLs without the trailing slash (e.g. /ko) go to /ko/.
    if (!uri.endsWith('/') && uri.split('/').pop().indexOf('.') === -1) {
        return redirect(uri + '/' + queryString(request.querystring));
    }
    if (uri.endsWith('/')) {
        request.uri += 'index.html';
    }

    return request;
}
```

지난 글의 쿼리스트링 조립 코드는 `queryString()`으로, 301 응답은 `redirect()`로 뺐다. www 리다이렉트와 새 리다이렉트가 같이 쓴다. 그래서 리다이렉트할 때 쿼리스트링도 그대로 남는다.

바뀐 점은 두 가지다.

- `/ko`처럼 슬래시가 없는 경로는 예전에는 안에서 `/ko/index.html`로 바꿔 보여 줬다. 이제는 `/ko/`로 301을 보낸다.
- 파일인지 디렉터리인지는 마지막 경로 조각에 `.`이 있는지로만 본다. 지난 글에서 "`/v1.2/docs`처럼 디렉터리 이름에 점이 있으면 index.html이 안 붙는다"고 남겨 둔 문제가 이걸로 같이 풀렸다.

`/ko/`를 `/ko/index.html`로 바꾸는 건 요청 URI를 안에서 고치는 것이라, 이 함수가 다시 실행되지 않는다. 그래서 첫 번째 규칙에 걸려 리다이렉트가 반복될 일은 없다.

## Function을 저장소로 옮기고, 테스트한 뒤에 게시

지금까지 Function 코드는 콘솔에만 있었다. 이번에 `infra/cloudfront-function.js`로 저장소에 넣고, `scripts/publish-function.sh`로 올리게 했다. 스크립트가 하는 일은 이렇다.

1. `update-function`으로 DEVELOPMENT 단계에 새 코드를 올린다.
2. 미리 적어 둔 요청마다 `test-function`을 돌려서 상태 코드와 `location`을 확인한다.
3. 하나라도 틀리면 멈추고, 모두 맞으면 `publish-function`으로 LIVE에 게시한다. `--dry-run`이면 2번까지만 한다.

테스트 케이스는 "URI, Host, 기대 결과, 기대 location" 한 줄씩이다. 이번 글과 관련된 것만 추렸다.

```text
/ eruhkim.net req:/index.html
/ko/ eruhkim.net req:/ko/index.html
/ko eruhkim.net 301 /ko/
/koreanedgewrite eruhkim.net 301 /koreanedgewrite/
/index.html eruhkim.net 301 /
/ko/index.html eruhkim.net 301 /ko/
/style.css eruhkim.net req:/style.css
/pdf/master-kim.pdf eruhkim.net req:/pdf/master-kim.pdf
/ko/ www.eruhkim.net 301 https://eruhkim.net/ko/
```

`req:`는 리다이렉트 없이 요청이 그 URI로 오리진에 간다는 뜻이다. 각 줄을 viewer-request 이벤트 JSON으로 만들어 이렇게 넘긴다.

```bash
aws cloudfront test-function --name "$NAME" --if-match "$ETAG" --stage DEVELOPMENT \
  --event-object "fileb://$TMP/ev.json" \
  --query 'TestResult.[FunctionErrorMessage,FunctionOutput]' --output json
```

`test-function`은 실제 트래픽에 영향을 주지 않고 DEVELOPMENT 단계의 코드를 실행해 본다. 리다이렉트 규칙은 잘못 건드리면 사이트 전체가 루프에 빠질 수 있으니, 게시 전에 꼭 거치게 해 두는 게 마음이 편하다.

함수에는 저장소에 올리면 안 되는 값이 하나 있어서, 코드에는 자리 표시자만 두고 게시할 때 지금 LIVE 함수에서 값을 읽어 채운다. 값을 따로 보관하지 않아도 된다.

## SEO: Cache-Control은 HTML 5분, 나머지 1일

처음 점검에서는 CloudFront 압축도 꺼져 있다고 봤다. 그런데 이건 잘못 본 것이었다. `curl -I`(HEAD)로만 확인했는데, HEAD 응답에는 `content-encoding`이 안 보였다. `Accept-Encoding: br, gzip`을 붙여 GET으로 받아 보니 이미 br/gzip으로 압축되고 있었다. 압축 여부는 GET으로 확인해야 한다.

```bash
curl -s -D - -o /dev/null -H 'Accept-Encoding: br, gzip' https://eruhkim.net/ | grep -i content-encoding
```

그래서 `Cache-Control`만 붙였다. S3 객체에 이 헤더가 없어서 브라우저 캐시를 브라우저 마음대로 정하고 있었다. 배포 스크립트의 `aws s3 sync`를 두 번으로 나눠서 HTML과 나머지에 다른 값을 붙였다.

```bash
# HTML 말고 전부: 1일
aws s3 sync site "s3://${S3_BUCKET}" --delete --exclude '*/' --exclude '*.html' \
  --cache-control 'public, max-age=86400' --no-progress
# HTML만: 5분
aws s3 sync site "s3://${S3_BUCKET}" --delete --exclude '*' --include '*.html' \
  --cache-control 'public, max-age=300' --no-progress
```

HTML은 배포하면 곧 보여야 하니 5분으로 짧게, CSS·이미지·PDF는 자주 안 바뀌니 1일로 두었다. CloudFront 엣지 캐시는 원래대로 배포할 때마다 `/*`를 무효화한다. 그래서 이 값은 사실상 브라우저 캐시에만 영향을 준다.

한 가지 함정이 있다. `aws s3 sync`는 바뀐 파일만 올리기 때문에, 이미 올라가 있던 파일에는 새 헤더가 붙지 않는다. 처음 한 번은 같은 조건으로 `aws s3 cp --recursive`를 돌려 전체를 다시 올렸다.

## SEO: 없는 경로는 403이 아니라 404로

없는 주소로 들어가면 404가 아니라 403이 나오고, 화면에는 S3의 `AccessDenied` XML이 그대로 보였다.

```text
$ curl -sIL https://eruhkim.net/no-such-page | grep -iE '^(HTTP|location)'
HTTP/2 301
location: /no-such-page/
HTTP/2 403
```

S3 OAC로 버킷을 비공개로 두면 생기는 기본 동작이다. 버킷 정책이 CloudFront에 `s3:GetObject`만 주고 있으면, S3는 없는 객체에 대해 "없다"(404) 대신 "권한 없음"(403)을 돌려준다. 객체가 있는지 없는지조차 알려 주지 않는 것이다. 검색 엔진은 403을 "있지만 막힌 페이지"로 볼 수 있어서, 없는 페이지는 404로 답하는 게 맞다.

흔히 쓰는 방법은 CloudFront 오류 응답에서 403을 받으면 `/404.html`을 보여 주고 상태를 404로 바꾸는 것이다. 그런데 이 사이트에서는 그렇게 할 수 없었다. 오류 응답 설정은 배포 전체에 걸리는데, 같은 배포 안에 비공개 페이지 로그인을 처리하는 Lambda가 있고, 이 Lambda는 "이 계정으로는 볼 수 없어요" 같은 안내를 403으로 돌려준다. 403을 통째로 바꾸면 이 안내까지 404 페이지로 덮인다.

그래서 S3가 처음부터 404를 돌려주게 했다. 버킷 정책에 CloudFront용 `s3:ListBucket`을 하나 더 넣으면, S3는 없는 객체에 404를 돌려준다.

```json
{
  "Sid": "AllowCloudFrontListForNotFound",
  "Effect": "Allow",
  "Principal": { "Service": "cloudfront.amazonaws.com" },
  "Action": "s3:ListBucket",
  "Resource": "arn:aws:s3:::eruhkim.net",
  "Condition": { "StringEquals": { "AWS:SourceArn": "arn:aws:cloudfront::<계정 ID>:distribution/<배포 ID>" } }
}
```

`Resource`가 `eruhkim.net/*`가 아니라 버킷 자체(`eruhkim.net`)라는 점에 주의해야 한다. `ListBucket`은 객체가 아니라 버킷에 거는 권한이다.

목록 권한을 주면 버킷 파일 목록이 밖으로 보이지 않을까 걱정할 수 있다. 목록은 버킷 루트(`/`)를 요청해야 나오는데, 이 사이트의 CloudFront Function은 `/`로 끝나는 요청에 항상 `index.html`을 붙인다. 그래서 루트 요청이 S3에 그대로 가는 일이 없다.

그다음 CloudFront 오류 응답은 **404만** `/404.html`로 바꾸게 했다. 403은 그대로 두니 로그인 안내는 영향을 받지 않는다.

```text
ErrorCode 404 → ResponsePagePath /404.html, ResponseCode 404, ErrorCachingMinTTL 300
```

`404.html`에는 `<meta name="robots" content="noindex">`를 넣고, 상단 메뉴와 영어·한국어 안내 한 줄씩만 두었다. 이제는 이렇게 나온다.

```text
$ curl -sIL https://eruhkim.net/no-such-page | grep -iE '^(HTTP|location)'
HTTP/2 301
location: /no-such-page/
HTTP/2 404
```

301이 한 번 끼는 건 확장자 없는 경로에 끝 슬래시를 붙이는 규칙 때문이다. 최종 응답이 404이니 검색 엔진에는 문제가 없다.

## SEO: Googlebot에 논문 PDF 열기

`robots.txt`는 Googlebot에게만 `/images/`와 `/pdf/`를 막고 있었다.

```diff
 User-agent: Googlebot
 Disallow: /images/
-Disallow: /pdf/
```

`/pdf/`에는 학위 논문과 학회 논문 PDF가 있다. 막혀 있으니 Google 검색에도, Google Scholar에도 원문이 색인되지 않았다. 처음에는 일부러 막아 둔 것이라 그대로 두려 했지만, 로그를 다시 보니 `ChatGPT-User`가 가장 많이 가져간 게 바로 이 PDF였다. AI 답변의 출처로 쓰이는 문서를 Google에만 숨길 이유가 없어서 열었다.

`/images/`는 그대로 막았다. 이메일 주소 이미지가 들어 있는 곳이라, 이미지 검색에 나올 필요가 없다.

하나 알아 둘 점이 있다. Googlebot 전용 그룹(`User-agent: Googlebot`)이 있으면 Googlebot은 `User-agent: *` 그룹을 아예 보지 않는다. `*`에 `Allow: /`가 있어도 Googlebot에는 적용되지 않는다. 그래서 Googlebot 그룹에서 줄을 지워야 열린다.

## 이 블로그(Tech Notes)에도 적용했다

eruhkim.net을 마치고 나서, 이 블로그도 같은 기준으로 점검했다. Astro로 만든 정적 블로그이고 GitHub Pages에서 돈다. 처음 만들 때 넣어 둔 기본은 되어 있었다.

- `<html lang="ko">`, 페이지마다 다른 title과 description, canonical
- Open Graph 기본 태그(`og:type`, `og:url`, `og:title`, `og:description`)
- `@astrojs/sitemap`으로 만든 sitemap(초안 제외), sitemap을 가리키는 robots.txt, RSS

빠진 것은 eruhkim.net에서 고친 것과 거의 같았다. JSON-LD가 하나도 없었고, OG 이미지가 없어 공유하면 작은 카드로만 나왔고, 제목이 길었고, sitemap에는 날짜가 없는 대신 태그 페이지가 잔뜩 들어 있었다.

**JSON-LD.** 글마다 `BlogPosting`, 홈에는 `Blog`와 `WebSite`를 넣었다. 핵심은 저자다. 저자를 새로 정의하지 않고 eruhkim.net의 `Person`과 **같은 `@id`** 를 쓴다.

```json
{
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  "headline": "...",
  "datePublished": "2026-11-13T00:00:00.000Z",
  "author": {
    "@type": "Person",
    "@id": "https://eruhkim.net/#person",
    "name": "Hojin Kim",
    "url": "https://eruhkim.net/"
  },
  "isPartOf": { "@type": "Blog", "@id": "https://eruhkim.github.io/#blog" }
}
```

eruhkim.net의 `sameAs`에는 이미 이 블로그 주소가 들어 있다. 이제 블로그 글도 그 `@id`를 저자로 가리키니, 앞에서 말한 "양쪽에서 가리키기"가 블로그까지 이어진다.

**제목.** 글 제목이 "본제목 – 부제" 꼴이라 원래도 긴데, 뒤에 ` | Tech Notes by Hojin Kim`(26자)까지 붙어 있었다. 공개 글 17편 모두 `<title>`이 60자를 넘었고 평균 87자였다. `<title>`에는 " – " 앞의 본제목만 쓰고 뒤에는 ` | Tech Notes`만 붙이도록 바꿨다. 화면의 `h1`과 `og:title`에는 부제까지 그대로 나온다. 평균은 46자가 됐고, 60자를 넘는 글은 한 편만 남았다.

```js
const mainTitle = title.split(' – ')[0];
const fullTitle = `${mainTitle} | Tech Notes`;
```

**OG 카드.** eruhkim.net 카드와 같은 모양으로 1200×630 이미지를 하나 만들어 모든 페이지에 걸고, Twitter 카드를 `summary_large_image`로 바꿨다. 글마다 다른 카드는 아직 만들지 않았다. 글에는 `article:published_time`, `article:tag`도 넣었다.

**sitemap.** `@astrojs/sitemap`의 `filter`로 태그 페이지를 빼고, `serialize`로 글마다 `lastmod`를 넣었다. 날짜는 글 frontmatter의 `updatedDate`(없으면 `pubDate`)다. URL은 64개에서 19개(홈, 소개, 글 17편)가 됐다.

```js
sitemap({
  filter: (page) => !page.startsWith(`${SITE}/tags/`),
  serialize(item) {
    const lastmod = dates.get(item.url) ?? newest;
    return lastmod ? { ...item, lastmod } : item;
  },
}),
```

llms.txt는 여기에도 넣지 않았다. GitHub Pages는 접속 로그를 볼 수 없어서, eruhkim.net처럼 로그를 보고 판단할 근거가 없다는 점도 있다.

## 손대지 않은 것

점검에서 나왔지만 일부러 그대로 둔 것도 있다.

- **이메일 주소를 이미지로 둔 것**: AI가 연락처를 답하지 못하지만, 스팸을 생각하면 지금이 맞다.
- **Bytespider 차단**: 위에서 쓴 대로 하지 않았다.

## 마치며

결과적으로 한 일을 SEO, AEO, GEO로 나눠 보면 이렇다.

- **SEO**: 제목 길이, 한국어 설명 메타, sitemap `lastmod`, 중복 URL 301, `Cache-Control`, 없는 경로 404, Googlebot에 `/pdf/` 열기, Bing Webmaster Tools 등록
- **AEO**: JSON-LD `ProfilePage`/`Person`/`WebSite`/`ScholarlyArticle`, 언어가 달라도 같은 `@id`, 회사 이름의 영어·한국어 `alternateName`
- **GEO**: `sameAs`와 상대 프로필의 역링크, OG 카드, llms.txt를 넣고 로그로 지켜보기
- **이 블로그**: 같은 `Person` `@id`를 저자로 쓰는 `BlogPosting`, 짧은 `<title>`, OG 카드, sitemap `lastmod`와 태그 페이지 제외

해 보니 AEO, GEO라고 해서 특별한 비법이 있는 건 아니었다. AI 크롤러가 HTML을 잘 읽을 수 있게 두고, "누구에 대한 페이지인지"를 구조화 데이터와 상호 링크로 분명히 하고, 나머지는 원래 SEO에서 하던 일이다. 가장 도움이 된 건 CloudFront 로그였다. 어떤 봇이 무엇을 가져가는지, ChatGPT가 실제로 어떤 페이지를 출처로 쓰는지가 그대로 보인다. 논문 PDF를 Google에 열기로 한 것도 로그에서 `ChatGPT-User`가 가장 많이 가져간 게 PDF라는 걸 보고서였다. llms.txt처럼 효과가 불확실한 것도, 일단 넣어 두면 로그가 답을 알려 준다.

구조화 데이터는 배포한 뒤 Google 리치 검색결과 테스트로 확인했다. `Person`에 `description`과 회사 이름 `alternateName`을 더하고 404 설정까지 마친 뒤에 한 번 더 돌렸다.

| 페이지 | 인식된 유형 | 결과 |
| --- | --- | --- |
| eruhkim.net 영어 홈 (`/`) | 프로필 페이지 | 유효한 항목 1개 |
| eruhkim.net 한국어 홈 (`/ko/`) | 프로필 페이지 | 유효한 항목 1개 |
| Korean EdgeWrite (`/koreanedgewrite/`) | 글(Article) | 유효한 항목 1개 |
| 이 블로그의 글 | 글(Article) | 유효한 항목 1개 |

모두 오류나 경고 없이 통과했다. 영어 홈은 상세 결과에서 새로 넣은 `Person`의 `description`, `worksFor`의 `alternateName`("아이겐코리아"), `sameAs`의 Daily Notes 주소, 12월 13일로 바꾼 `dateModified`까지 그대로 읽힌 것을 확인했다. `ScholarlyArticle`로 넣은 논문 페이지는 Google 리치 결과 분류에서 "글"로 잡힌다.

다만 테스트를 통과했다고 바로 검색 결과에 나오는 건 아니다. 색인과 구조화 데이터가 반영되기까지는 며칠에서 몇 주가 걸린다. 그 뒤 Search Console과 Bing 리포트, 로그의 `ChatGPT-User` 같은 요청, 그리고 `/llms.txt`를 읽어 가는 봇이 생기는지 볼 생각이다.

## 참고

- [www 리다이렉트용 S3 버킷 없애기 – CloudFront Function 하나로 정리](/posts/cloudfront-function-www-redirect/)
- [Profile page (ProfilePage) structured data - Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/profile-page)
- [AI features and your website - Google Search Central](https://developers.google.com/search/docs/appearance/ai-features)
- [schema.org Person](https://schema.org/Person)
- [schema.org BlogPosting](https://schema.org/BlogPosting)
- [@astrojs/sitemap - Astro Docs](https://docs.astro.build/en/guides/integrations-guide/sitemap/)
- [The Open Graph protocol](https://ogp.me/)
- [Overview of OpenAI Crawlers](https://platform.openai.com/docs/bots)
- [The /llms.txt file](https://llmstxt.org/)
- [Restricting access to an Amazon S3 origin - Amazon CloudFront 개발자 안내서](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html)
- [How Google interprets the robots.txt specification - Google Search Central](https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt)
- [Testing functions - Amazon CloudFront 개발자 안내서](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/test-function.html)
- [리치 검색결과 테스트 - Google](https://search.google.com/test/rich-results)
- [Bing Webmaster Tools](https://www.bing.com/webmasters)
