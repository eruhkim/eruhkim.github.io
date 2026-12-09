---
title: 내 사이트들의 분석 코드를 gtag.js에서 GTM으로 옮겼다
description: 정적 HTML 사이트와 서버에서 HTML을 만드는 사이트의 gtag.js 스니펫을 Google Tag Manager 컨테이너로 바꿨다. 여러 사이트의 태그를 한 곳에서 관리하려는 것이다. 무엇을 지우고 무엇을 넣었는지, 그리고 GA4 태그를 컨테이너 안에 옮겨 두지 않으면 측정이 끊기고 둘 다 남기면 두 번 세는 문제를 정리했다.
pubDate: 2026-12-21
tags: [google-tag-manager, google-analytics, gtag]
draft: true
---

<!-- 초안 메모
- 옮긴 이유는 "여러 사이트의 태그를 한 곳에서 관리하려고"(작성자 확인)로 반영했다.
- 사이트마다 컨테이너를 따로 만들었고(사이트마다 ID가 다름) 한 GTM 계정 아래 모아 둔 것으로 썼다. 실제로 한 계정에 있는지, 하나로 합치지 않은 이유가 따로 있는지 확인할 것.
- 각 컨테이너 안에 GA4 태그를 실제로 어떻게 설정했는지(Google 태그 + 모든 페이지 트리거 등)는 커밋에 없다. gazua-click 코드 주석에만 "GA4는 컨테이너 안에 설정"이라고 적혀 있다. 설정 화면 기준으로 확인 후 보강할 것.
- 이 블로그(Astro)는 2026-11-15 첫 커밋부터 GTM으로 시작해서 옮긴 게 아니다. 본문에도 그렇게 썼는데 맞는지 확인.
- 일상 블로그(Tistory) 스킨에는 분석 코드가 없다. 언급할지 판단.
- 옮긴 뒤 GA4 실시간 보고서/Tag Assistant로 확인했는지, 수치에 변화가 있었는지 있으면 추가.
- CSP, referrer, 동의(consent mode) 관련 변경은 diff에 없다.
-->

2026년 11월 13일 아침, 내 사이트들의 분석 코드를 한 번에 바꿨다. 여기서는 이력서 사이트와 암호화폐 시세 사이트를 예로 든다. 둘 다 `gtag.js`로 Google Analytics 4(GA4)에 바로 보내고 있었는데, 이걸 Google Tag Manager(GTM) 컨테이너를 불러오는 코드로 바꿨다.

이유는 하나다. 사이트가 늘어나니 태그가 사이트마다 코드 안에 흩어져 있었다. 어느 사이트에 무엇이 붙어 있는지 보려면 저장소를 하나씩 열어 봐야 했다. 여러 사이트의 태그를 **한 곳에서 관리**하고 싶었다.

| 사이트 | 형태 | 바꾼 파일 |
|---|---|---|
| 이력서 | 정적 HTML | 페이지 3개 (`index.html`, `ko/index.html` 등) |
| 시세 사이트 | 서버에서 HTML 생성 (TypeScript) | `views.ts` 하나 |

이 블로그는 처음 만들 때부터 GTM을 넣었기 때문에 옮길 게 없었다.

## 지운 것: gtag.js 스니펫

GA4 설정 화면에서 복사해 오는 그 코드다. 페이지마다 `<head>`에 이게 있었다.

```html
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());

  gtag('config', 'G-XXXXXXXXXX');
</script>
```

측정 ID(`G-...`)가 페이지에 직접 박혀 있고, 무엇을 보낼지도 이 코드가 정한다.

## 넣은 것: 스니펫 두 조각

GTM은 코드가 두 조각이다. 하나는 `<head>`, 하나는 `<body>` 바로 뒤에 넣는다.

```html
<head>
<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-XXXXXXX');</script>
<!-- End Google Tag Manager -->
  ...
</head>
<body>
<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-XXXXXXX"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->
```

- `<head>` 쪽은 `dataLayer`에 `gtm.js` 이벤트를 하나 넣고 `gtm.js`를 비동기로 불러온다. 이력서 사이트에서는 이걸 `<head>` 맨 위, `<title>`보다 앞에 넣었다. GTM 안내도 `<head>`에서 가능한 한 위에 두라고 한다.
- `<noscript>` 쪽은 JavaScript가 꺼진 브라우저용이다. 숨긴 iframe으로 `ns.html`을 불러온다. 다만 이 경로로는 일반적인 GA4 태그가 돌지 않는다. GA4 태그 자체가 JavaScript라서다. 안내대로 넣어 두긴 했지만 기대할 건 많지 않다.

페이지에 남는 건 컨테이너 ID(`GTM-...`)뿐이다. GA4 측정 ID는 페이지에서 사라진다.

## 서버에서 HTML을 만드는 경우

시세 사이트는 TypeScript 템플릿 함수로 HTML을 만든다. 상수 하나와 템플릿 두 군데를 고쳤다.

```ts
// Google Tag Manager container; GA4 (G-XXXXXXXXXX) is configured inside it.
const GTM_ID = 'GTM-XXXXXXX';

const head = (title: string) => html`
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>(function(w,d,s,l,i){ ... })(window,document,'script','dataLayer','${raw(GTM_ID)}');</script>
<title>${title}</title>
...`;

const gtmNoscript =
  `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${GTM_ID}" ` +
  `height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`;

const page = (title: string, body: Raw, bodyClass = '') =>
  `<!doctype html><html lang="ko"><head>${head(title).value}</head>` +
  `<body class="${bodyClass}">${gtmNoscript}${body.value}...`;
```

`GA_ID` 상수를 지우면서 주석에 "GA4는 컨테이너 안에 설정했다"고 남겨 뒀다. 나중에 코드만 보고 "GA는 어디 갔지?" 하고 찾지 않게 하려는 것이다. 이 사이트는 AdSense 스크립트도 `<head>`에 있는데, 그건 그대로 뒀다.

## 왜 GTM인가

- **여러 사이트의 태그를 한 곳에서 관리한다.** 이번에 옮긴 가장 큰 이유다. 사이트마다 컨테이너를 하나씩 만들었지만, 컨테이너는 모두 한 GTM 계정 아래에 있다. 어느 사이트에 어떤 태그가 붙어 있고, 어느 페이지에서 언제 실행되는지를 GTM 화면 하나에서 본다. 각 사이트의 코드에는 컨테이너 스니펫만 남는다.
- **바꿀 때 재배포가 필요 없다.** GA4 설정을 바꾸거나 태그를 하나 더 붙일 때, GTM에서 수정하고 게시(Publish)하면 끝이다. 정적 HTML 페이지를 여러 개 고치고 다시 올리는 일이 없어진다.
- **버전이 남는다.** GTM은 게시할 때마다 버전을 남겨서, 잘못 게시하면 이전 버전으로 되돌릴 수 있다.

## 주의할 점

- **GA4 태그는 컨테이너 안에 다시 만들어야 한다.** GTM 스니펫은 컨테이너를 불러올 뿐, 그 자체로는 아무것도 측정하지 않는다. 페이지에서 gtag.js를 지웠으니, 컨테이너에 GA4용 Google 태그(측정 ID `G-...`)를 만들고 모든 페이지에서 실행되게 한 다음 **게시까지** 해야 한다. 게시하지 않으면 그사이 데이터가 비게 된다.
- **둘 다 남기면 두 번 센다.** 페이지에 gtag.js를 그대로 두고 GTM 안에도 같은 측정 ID의 GA4 태그를 넣으면, 페이지뷰가 두 번 잡힌다. 그래서 이번에는 스니펫을 넣는 커밋에서 gtag.js를 같이 지웠다. 반대로 지우는 쪽만 먼저 배포하면 측정이 빈다. 컨테이너를 먼저 게시하고, 코드 교체를 한 번에 배포하는 순서가 안전하다.
- **페이지가 여러 개면 빠짐없이.** 이력서 사이트는 페이지 3개에 같은 코드가 복사돼 있었다. 한 페이지라도 빠지면 그 페이지는 측정이 안 되거나, gtag.js가 남아 있으면 GTM 쪽과 섞인다. 바꾼 뒤 `gtag/js`로 한 번 검색해 보면 남은 곳을 찾을 수 있다.

```bash
grep -rn "googletagmanager.com/gtag/js" site/
```

## 마치며

바꾼 코드는 사이트마다 열 줄 남짓이다. 그 대가로 여러 사이트의 태그를 GTM 화면 하나에서 보게 됐다. 실제 일은 GTM 화면에서 GA4 태그를 만들고 게시하는 쪽에 있다. 코드에서 측정 ID가 사라지는 대신 "측정은 컨테이너에서 한다"는 사실이 코드 밖으로 나가니, 주석 한 줄 정도는 남겨 두는 게 좋다.

## 참고

- [Google Tag Manager 설치 안내 (Tag Manager 고객센터)](https://support.google.com/tagmanager/answer/6103696)
- [Google 태그를 Tag Manager로 설정하기 (Analytics 고객센터)](https://support.google.com/analytics/answer/9744165)
