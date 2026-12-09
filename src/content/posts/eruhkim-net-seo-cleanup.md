---
title: 개인 사이트 SEO 손보기 – JSON-LD, OG 카드, 중복 URL 301까지
description: 정적 개인 사이트(eruhkim.net)에 JSON-LD 구조화 데이터와 Open Graph 카드 이미지를 넣고, /index.html과 슬래시 없는 경로 같은 중복 URL을 CloudFront Function에서 301로 정리하고, 파일 종류별 Cache-Control을 붙인 기록.
pubDate: 2026-12-11
tags: [seo, aws, cloudfront, s3]
draft: true
---

<!-- 초안 메모
- Bing 경고: 커밋 메시지에는 "Bing flags titles over its limit"라고만 남아 있다. Bing Webmaster Tools의 어느 화면(SEO 보고서 등)에서 어떤 문구로 떴는지, 기준 글자 수가 몇인지는 확인하지 못해서 본문에 숫자를 쓰지 않았다. 직접 본 내용으로 채우면 좋겠다.
- 영어 홈 제목을 줄인 이유: 커밋에는 "shorten English title"만 있다. Bing 경고 때문이었는지, 미리 맞춘 것인지 확인 필요.
- OG 카드 이미지(og-en.png, og-ko.png)를 무엇으로 만들었는지(디자인 툴, 스크립트 등)는 저장소에 남아 있지 않다. 필요하면 한 줄 추가.
- Cache-Control: `aws s3 sync`는 바뀐 파일만 올리기 때문에, 이미 올라가 있던 변경 없는 객체의 메타데이터는 그대로일 수 있다. 처음 적용할 때 전체를 다시 올렸는지(또는 cp로 메타데이터를 바꿨는지) 확인해서 한 줄 넣을지 판단 필요.
- 효과(검색 결과, 리치 결과 테스트, SNS 카드 미리보기 등)를 실제로 확인했는지는 모른다. 확인한 게 있으면 "마치며"에 추가.
- 참고 링크 URL은 열어서 살아 있는지 한 번 확인할 것.
-->

[지난번](/posts/cloudfront-function-www-redirect/)에 eruhkim.net의 www 리다이렉트를 CloudFront Function으로 옮겼다. 이번에는 검색 엔진과 SNS에 사이트가 어떻게 보이는지를 손봤다. 페이지는 영어 홈(`/`), 한국어 홈(`/ko/`), 예전 논문 페이지(`/koreanedgewrite/`) 세 개뿐이지만, 하나씩 보니 고칠 게 꽤 있었다.

한 일은 크게 다섯 가지다.

1. JSON-LD 구조화 데이터 추가
2. Open Graph·Twitter 카드 정리와 카드 이미지 추가
3. 너무 긴 제목 줄이기
4. 중복 URL을 301로 정리
5. HTML과 나머지 파일에 다른 Cache-Control 붙이기

## JSON-LD: 이 페이지가 누구에 대한 것인지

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
  "worksFor": { "@type": "Organization", "name": "Eigene Korea", "url": "https://eigene.ai/" },
  "sameAs": [
   "https://www.linkedin.com/in/eruhkim/",
   "https://scholar.google.com/citations?user=...",
   "https://orcid.org/...",
   "https://github.com/eruhkim",
   "https://eruhkim.github.io/"
  ]
 }
}
```

(`alumniOf`, `knowsAbout`, `knowsLanguage`, ORCID `identifier`는 줄였다.)

신경 쓴 부분은 `@id`다.

- 한국어 홈도 `Person`의 `@id`는 똑같이 `https://eruhkim.net/#person`으로 둔다. `name`은 "김호진", `alternateName`은 "Hojin Kim"으로 언어만 바꿨다. 이렇게 하면 두 페이지가 같은 사람을 가리킨다는 게 분명해진다.
- `sameAs`에 LinkedIn, Google Scholar, ORCID, GitHub, 이 블로그(Tech Notes)를 넣어서 다른 곳의 프로필과 이어 준다.
- 영어 홈에는 `WebSite`도 하나 더 넣고, `publisher`는 `{"@id": "https://eruhkim.net/#person"}`으로 위의 `Person`을 가리키게 했다.

논문 페이지는 `ScholarlyArticle`로 넣었다. 저자 중 한 명은 같은 `@id`로 `Person`을 가리키고, PDF는 `encoding`의 `MediaObject`로 연결했다.

처음에는 `isPartOf`를 `PublicationEvent`(학회 이름과 장소)로 썼다가 바로 고쳤다. `isPartOf`는 "이 글이 어느 저작물에 실렸나"이니, 행사보다는 논문집이 맞다.

```diff
  "isPartOf": {
-  "@type": "PublicationEvent",
-  "name": "Triangle Symposium on Advanced ICT 2008 (TriSAI 2008)",
-  "location": "Daejeon, Korea"
+  "@type": "CreativeWork",
+  "name": "Proceedings of Triangle Symposium on Advanced ICT 2008 (TriSAI 2008)"
  },
```

장소는 `locationCreated`로 옮겼고, 글의 `@id`는 페이지 URL과 겹치지 않게 `#article`을 붙인 뒤 `mainEntityOfPage`로 페이지를 가리키게 했다.

같은 김에 빠져 있던 것도 채웠다.

- 한국어 홈과 논문 페이지에 `meta name="description"`과 `og:description`이 없었다. 한국어 홈에는 한국어 설명을 따로 썼다.
- 홈의 `og:type`이 `article`로 되어 있었다. `profile`로 바꾸고 `profile:first_name`, `profile:last_name`, `profile:username`을 넣었다.
- `sitemap.xml`의 `lastmod`를 세 페이지 모두 수정한 날짜로 맞췄다. JSON-LD의 `dateModified`와 같은 날짜다.

## OG 카드: 이미지가 없었다

링크를 공유하면 나오는 카드에 이미지가 없었다. `twitter:card`도 작은 `summary`였다. 1200×630 크기로 이름, 직함, 분야, 도메인만 넣은 텍스트 카드를 영어와 한국어로 하나씩 만들고, 큰 카드(`summary_large_image`)로 바꿨다.

```html
<meta property="og:image" content="https://eruhkim.net/og-ko.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="김호진, 아이겐코리아 개발실 리더">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://eruhkim.net/og-ko.png">
```

논문 페이지는 영어 페이지라 영어 카드를 같이 쓴다.

`og:site_name`도 고쳤다. 원래는 `og:title`과 같은 긴 문장("Hojin Kim, Head of Development at Eigene Korea, AI and Big Data Engineer")이 들어가 있었는데, 사이트 이름이니 "Hojin Kim", "김호진"으로 짧게 줄였다.

## 제목 줄이기

Bing이 논문 페이지 제목이 길다고 표시했다. 영어 홈 제목도 같이 줄였다.

| 페이지 | 전 | 후 |
| --- | --- | --- |
| 영어 홈 | Hojin Kim, Head of Development at Eigene Korea, AI and Big Data Engineer (72자) | Hojin Kim, Head of Development, Eigene Korea \| AI & Big Data (60자) |
| 논문 | Korean EdgeWrite: A Korean Text Entry Method for a Joystick – Hojin Kim (71자) | Korean EdgeWrite: Joystick Hangeul Text Entry – Hojin Kim (57자) |

`<title>`만 바꾸면 SNS 카드 제목은 그대로 남으니, `og:title`과 `twitter:title`도 같이 바꿨다. 논문 제목 자체는 JSON-LD의 `headline`에 원래대로 남겨 두었다.

## 중복 URL을 301로

지난 글의 Function은 디렉터리 요청에 `index.html`을 붙여 주기만 했다. 그래서 같은 페이지가 여러 URL로 열렸다.

- `/`, `/index.html`
- `/ko/`, `/ko`, `/ko/index.html`

`canonical`이 있으니 큰 문제는 아니지만, 한 페이지는 한 URL로만 열리는 게 깔끔하다. 그래서 디렉터리 URL(슬래시로 끝나는 쪽)만 남기고 나머지는 301로 보내도록 바꿨다. 아래는 이번 글과 관련된 부분만 남긴 코드다.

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

지난 글의 쿼리스트링 조립 코드는 `queryString()`으로, 301 응답은 `redirect()`로 뺐다. www 리다이렉트와 새 리다이렉트가 같이 쓴다.

바뀐 점은 두 가지다.

- `/ko`처럼 슬래시가 없는 경로는 예전에는 안에서 `/ko/index.html`로 바꿔 보여 줬다. 이제는 `/ko/`로 301을 보낸다.
- 파일인지 디렉터리인지는 마지막 경로 조각에 `.`이 있는지로만 본다. 지난 글에서 "`/v1.2/docs`처럼 디렉터리 이름에 점이 있으면 index.html이 안 붙는다"고 남겨 둔 문제가 이걸로 같이 풀렸다.

`/ko/`를 `/ko/index.html`로 바꾸는 건 요청 URI를 안에서 고치는 것이라, 이 함수가 다시 실행되지 않는다. 그래서 첫 번째 규칙에 걸려 리다이렉트가 반복될 일은 없다.

## Function을 저장소로 옮기고, 테스트한 뒤에 게시

지금까지 Function 코드는 콘솔에만 있었다. 이번에 `infra/cloudfront-function.js`로 저장소에 넣고, `scripts/publish-function.sh`로 올리게 했다. 스크립트가 하는 일은 이렇다.

1. `update-function`으로 DEVELOPMENT 단계에 새 코드를 올린다.
2. 미리 적어 둔 요청마다 `test-function`을 돌려서 상태 코드와 `location`을 확인한다.
3. 하나라도 틀리면 멈추고, 모두 맞으면 `publish-function`으로 LIVE에 게시한다. `--dry-run`이면 2번까지만 한다.

테스트 케이스는 "URI, Host, 기대 결과, 기대 location" 한 줄씩이다.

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

`test-function`은 실제 트래픽에 영향을 주지 않고 DEVELOPMENT 단계의 코드를 실행해 볼 수 있다. 리다이렉트 규칙은 잘못 건드리면 사이트 전체가 루프에 빠질 수 있으니, 게시 전에 꼭 거치게 해 두는 게 마음이 편하다.

함수에는 저장소에 올리면 안 되는 값이 하나 있어서, 코드에는 자리 표시자만 두고 게시할 때 지금 LIVE 함수에서 값을 읽어 채운다. 덕분에 값을 따로 보관하지 않아도 된다.

## Cache-Control: HTML은 5분, 나머지는 1일

S3 객체에 `Cache-Control`이 없어서 브라우저 캐시를 브라우저 마음대로 정하고 있었다. 배포 스크립트의 `aws s3 sync`를 두 번으로 나눠서 HTML과 나머지에 다른 값을 붙였다.

```bash
# HTML 말고 전부: 1일
aws s3 sync site "s3://${S3_BUCKET}" --delete --exclude '*/' --exclude '*.html' \
  --cache-control 'public, max-age=86400' --no-progress
# HTML만: 5분
aws s3 sync site "s3://${S3_BUCKET}" --delete --exclude '*' --include '*.html' \
  --cache-control 'public, max-age=300' --no-progress
```

HTML은 배포하면 곧 보여야 하니 5분으로 짧게, CSS·이미지·PDF는 자주 안 바뀌니 1일로 두었다. CloudFront 엣지 캐시는 원래대로 배포할 때마다 `/*`를 무효화한다. 그래서 이 값은 사실상 브라우저 캐시에만 영향을 준다.

## 마치며

페이지 세 개짜리 사이트라도 검색 엔진이 보는 정보는 생각보다 많았다. 정리해 보면 이렇다.

- **누구인지**: JSON-LD `ProfilePage`/`Person`, 언어가 달라도 같은 `@id`, `sameAs`로 다른 프로필과 연결
- **어떻게 보이는지**: 카드 이미지, 큰 카드, 짧은 `og:site_name`, 적당한 길이의 제목
- **어느 URL인지**: 한 페이지 한 URL, 나머지는 301

특히 중복 URL 정리는 지난번에 만든 CloudFront Function에 몇 줄만 더하면 됐다. 함수를 저장소로 옮기고 테스트를 붙인 것도 이번 작업에서 얻은 것이다. 콘솔에서 직접 고칠 때보다 바꾸기가 훨씬 덜 무섭다.

## 참고

- [www 리다이렉트용 S3 버킷 없애기 – CloudFront Function 하나로 정리](/posts/cloudfront-function-www-redirect/)
- [Profile page (ProfilePage) structured data - Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/profile-page)
- [schema.org ProfilePage](https://schema.org/ProfilePage)
- [The Open Graph protocol](https://ogp.me/)
- [Testing functions - Amazon CloudFront 개발자 안내서](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/test-function.html)
- [Bing Webmaster Tools](https://www.bing.com/webmasters)
