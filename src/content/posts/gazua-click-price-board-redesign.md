---
title: 카드 네 장을 괘선 시세판 하나로 – gazua.click 홈 화면 개편
description: 그림자 카드, 코인 색 배지, 등락률 알약, 깜빡이는 LIVE 점을 걷어내고 얇은 선으로 칸을 나눈 시세판 하나로 바꿨다. 디자인 가이드의 규칙을 기준으로 글자 크기는 3단계, 최소 13px, 폰트는 하나로 정리했다.
pubDate: 2026-12-26
tags: [css, design, typescript, gazua-click]
draft: true
---

<!-- 초안 메모
- 동기: 원래 세션에서 요청은 "gazua.click 을 gemini-frontend-design 에 맞게 고쳐줘" 한 줄이었고, 이전 디자인의 어디가 마음에 안 들었는지는 기록에 없다. 본문은 "가이드 규칙을 기준으로 고쳤다"로만 썼다. 개인적인 동기(예: 모바일 글씨가 작아 불편했다 등)가 있으면 서론에 한두 문장 보태 주세요.
- gemini-frontend-design 출처: skills-lock.json 기준 GitHub google-gemini/demolab 의 skills/gemini-frontend-design/SKILL.md (메타데이터상 author Google Gemini, Apache-2.0). 공개 저장소 URL이 맞는지 확인하고 참고에 링크를 넣을지 정해 주세요.
- 스크린샷: 세션에서 작업 전후 4장(데스크톱 전/후, 모바일 전/후)을 찍었다. 가격은 테스트용 목 데이터다. 넣으려면 글 폴더 구조(index.md + 이미지)로 바꿔야 한다.
- Lighthouse 글(/posts/lighthouse-a11y-performance/)로 링크를 걸었다. 32px을 고른 이유(16px 표시의 2배, 레티나 대응)는 커밋 메시지 "shown at 16px"에서 추정한 것이다.
- 대비: 새 --muted 색의 대비 수치는 이번 세션에서 재지 않았다. WCAG AA 글(wcag-aa-text-contrast)과 연결할지 판단해 주세요.
- 배포 확인: 사이트가 app.css?v=3 을 내려주는 것은 확인했지만 CodePipeline 실행 기록 자체는 보지 못했다(도구에 연결된 프로필이 다른 계정). 본문엔 "사이트가 새 HTML을 내려준다"까지만 썼다.
- 배포 직후 실제 화면에서 헤더 바로 아래 AdSense 자동 광고가 크게 들어가 있었다. 디자인 변경과는 무관해 본문에서 뺐다. 다룰지 판단해 주세요.
- 타입체크는 로컬에 node_modules가 없어 못 돌렸고 CodeBuild의 npm run typecheck에 맡겼다.
-->

[gazua.click](https://gazua.click)은 내가 운영하는 암호화폐 시세 사이트다. 홈 화면 하나에 비트코인, 이더리움, 리플, 도지코인 네 개의 원화 시세와 거래소별 가격(코인원, 업비트, 바이낸스), 김프(김치 프리미엄), 차트가 있다. 2026년 12월 2일에 이 홈 화면의 겉모습을 다시 만들었다. 화면 구성(시세 → 차트 → 후원)과 기능은 그대로 두고 **장식을 빼고 숫자가 먼저 보이게** 하는 것이 목표였다.

기준으로 삼은 것은 `gemini-frontend-design`이라는 디자인 가이드다. Google Gemini 쪽에서 공개한 에이전트 스킬(SKILL.md 한 파일)로, 웹 화면을 만들거나 고칠 때 지킬 규칙이 적혀 있다. 이걸 작업 폴더에 받아 두고 Claude Code에 "gazua.click을 이 가이드에 맞게 고쳐 줘"라고 맡겼다. 그래서 이 글의 "왜"는 대부분 가이드의 규칙에서 나온다.

## 이전 화면

작업 전 화면은 이랬다.

- 코인마다 둥근 모서리에 그림자가 있는 **카드 4장**이 떨어져 있었다.
- 카드 머리에 코인 색(주황, 보라, 검정, 노랑) **배지**로 `BTC`, `ETH`를 찍고 그 옆에 이름을 썼다.
- 24시간 등락률은 연한 빨강·파랑 **알약** 모양 안에 `+1.83%`로 들어갔다.
- 헤더 오른쪽에는 테두리 상자 안에 **깜빡이는 초록 점**과 갱신 시각이 있었다.
- 색은 남색 글씨에 파랑 포인트였다.
- 글자 크기가 11~26px 사이에 여러 단계였고, 휴대폰에서는 공간이 좁아 배지, 등락률, 거래소 가격이 **10~11px**까지 줄었다.
- 후원 주소는 고정폭(monospace) 폰트로 따로 찍었다.

## 가이드에서 걸린 규칙

가이드를 읽고 지금 화면과 부딪히는 규칙만 추리면 다섯 가지였다.

| 가이드 규칙 | 걸린 부분 |
|---|---|
| 장식용 칩·배지·태그는 모양에 상관없이 쓰지 말고, 메타데이터는 글자 위계로 전달한다 | 코인 색 배지, 등락률 알약 |
| 가짜 `"LIVE"` 점 같은 신호를 넣지 않는다 | 깜빡이는 초록 점 |
| 폰트는 최대 2종. 가격이나 숫자용으로 세 번째 monospace를 넣지 말고 `tabular-nums`를 쓴다 | 후원 주소의 고정폭 폰트 |
| 본문 글자 크기는 최대 3단계, 첫 화면에 13px 미만 글자를 두지 않는다 (워드마크와 h1은 예외) | 11~26px 여러 단계, 모바일 10~11px |
| 대시보드·도구는 히어로 없이 바로 데이터로 연다. 색은 흔한 조합 대신 주제에서 끌어온다 (예: 잉크, 차가운 석재) | 구조는 이미 맞음. 색만 손봄 |

마지막 항목의 구조(첫 화면에 바로 시세)는 원래부터 맞았다. 결국 바꿀 것은 카드 모양, 장식, 글자 크기, 폰트, 색이었다.

## 바뀐 점

| 부분 | 이전 | 이후 |
|---|---|---|
| 코인 시세 | 그림자 있는 카드 4장 | 큰 판 하나를 1px 선으로 4칸 나눔 |
| 코인 이름 | 색 배지 + 이름 | **비트코인** BTC (이름 굵게, 티커 회색) |
| 24시간 등락 | 알약 안에 `+1.83%` | 색 글자 `▲ 1.83%` / `▼ 2.06%` |
| 갱신 시각 | 초록 점 + 상자 | `2026-12-02 12:30 KST 기준` 평범한 글자 |
| 사이트 이름 | 남색, 아래에 작은 소개 문구 | 더 크고 진한 먹색, 소개 문구 없음 |
| 색 | 남색 + 파랑 | 쿨그레이 바탕에 먹색 글씨, 다크 모드는 거의 검정 |
| 차트 탭 | 선택된 탭이 흰 버튼 | 선택된 탭을 글자색으로 채움 |
| 글자 크기 | 여러 단계, 모바일 최소 10px | 3단계, 최소 13px |
| 폰트 | Pretendard + monospace | Pretendard 하나 |

시세 칸의 그림자와 배지가 빠지니 증권사 시세판처럼 괘선으로 칸만 나뉜 모양이 됐다. 커밋 제목도 그래서 "ruled price board"다.

## 서버에서 그리는 TypeScript 템플릿

gazua.click은 Fastify로 띄운 Node.js 앱이고, 홈 화면 HTML을 서버에서 만든다. React 같은 프레임워크는 없고, 값을 자동으로 이스케이프하는 작은 태그드 템플릿 하나를 쓴다.

```ts
// app/src/web/html.ts
export function html(strings: TemplateStringsArray, ...values: unknown[]): Raw {
  let out = strings[0] ?? '';
  values.forEach((v, i) => {
    const part = Array.isArray(v)
      ? v.map((x) => (x instanceof Raw ? x.value : esc(x))).join('')
      : v instanceof Raw ? v.value : esc(v);
    out += part + (strings[i + 1] ?? '');
  });
  return new Raw(out);
}
```

그래서 디자인을 바꾸는 일은 `views.ts`의 템플릿 몇 줄과 `app.css`를 고치는 일이었다. 코인 칸의 머리 부분은 이렇게 바뀌었다.

```ts
// 이전
<article class="card coin">
  <header class="coin-head">
    <span class="coin-badge coin-${m.coin}">${m.coin.toUpperCase()}</span>
    <span class="coin-name">${coinNames[m.coin]}</span>
    <span class="pill ${trend(m.change24h)}">${pct(m.change24h)}</span>
  </header>

// 이후
<article class="coin coin-${m.coin}">
  <header class="coin-head">
    <h2 class="coin-name">${coinNames[m.coin]} <span class="ticker">${m.coin.toUpperCase()}</span></h2>
    <p class="change ${trend(m.change24h)}">${arrowPct(m.change24h)}</p>
  </header>
```

배지 `<span>` 대신 코인 이름이 `<h2>`가 됐고, 등락률은 화살표를 붙여 주는 작은 함수로 만든다. 국내 거래소 표기처럼 부호 대신 ▲▼를 쓰고 숫자는 절댓값으로 쓴다.

```ts
/** Korean market style: ▲ 1.83% / ▼ 2.06% */
const arrowPct = (v: number) =>
  `${v > 0 ? '▲' : v < 0 ? '▼' : ''} ${Math.abs(v).toFixed(2)}%`.trim();
```

헤더의 갱신 시각은 깜빡이는 점을 빼고 `<time>` 요소로 바꿨다. 화면에는 `KST 기준`이 붙은 글자만 남는다.

```ts
<p class="updated"><time datetime="${updated.replace(' ', 'T')}+09:00">${updated}</time> KST 기준</p>
```

화면에 보이는 `h1`이 없어서 스크린 리더용 `h1`(`실시간 암호화폐 시세`)도 하나 넣었다.

## 괘선은 gap 1px로 그린다

카드 4장을 판 하나로 합치면서 칸 사이 선을 따로 그리지 않았다. 그리드 컨테이너의 배경을 선 색으로 칠하고, `gap`을 1px만 둔 뒤 각 칸에 표면 색을 깔면 칸 사이로 배경이 1px 비쳐 선이 된다.

```css
/* price board: one surface, cells split by 1px rules */
.coins {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--border); /* gap 사이로 비치는 이 색이 괘선 */
}

.coin {
  padding: 20px;
  background: var(--surface);
}

@media (max-width: 900px) {
  .coins { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
```

이렇게 하면 4열이든 2열이든 칸마다 `border`를 어디에 줄지(마지막 칸은 빼고, 2열이면 홀수 칸만…) 따질 필요가 없다. 바깥 모서리는 컨테이너의 `border-radius`와 `overflow: hidden`이 잘라 준다.

## 글자 크기 3단계, 최소 13px

크기는 토큰 세 개로 묶었다. 가격과 섹션 제목이 `--text-heading`, 본문이 `--text-body`, 거래소 가격·등락률·시각이 `--text-sm`이다. 가장 작은 단계가 `0.8125rem`(13px)이라 이보다 작은 글자는 생기지 않는다.

```css
:root {
  --text-heading: clamp(1.25rem, 1rem + 1vw, 1.625rem);
  --text-body: 0.9375rem;  /* 15px */
  --text-sm: 0.8125rem;    /* 13px */
}
```

예전 모바일 CSS는 칸이 좁으니 글자를 줄이는 쪽이었다(`font-size: 10px`, `11px`, `12px`). 이번에는 글자를 줄이지 않고 배치를 바꿨다. 휴대폰에서도 차트가 위에 보이도록 2열은 유지하고, 코인 이름과 등락률을 한 줄에 우겨넣는 대신 두 줄로 쌓았다.

```css
@media (max-width: 480px) {
  .coin { padding: 14px; }
  .coin-head { flex-direction: column; gap: 0; }
  .coin-row dt .label { display: none; } /* 거래소 이름은 로고만 */
}
```

처음에는 `flex-wrap: wrap`으로 뒀는데, 도지코인처럼 이름이 긴 칸만 줄이 넘어가 칸마다 높이가 달랐다. `flex-direction: column`으로 모든 칸을 같은 방식으로 쌓아서 맞췄다.

위계는 크기 대신 굵기와 색으로 나눴다. 코인 이름은 본문 크기에 `font-weight: 700`, 티커는 같은 크기에 `--muted` 색이다. 사이트 이름(워드마크)만 이 3단계 밖에서 더 크게(`clamp(1.375rem, …, 1.75rem)`, 굵기 850) 둔다. 가이드도 워드마크와 `h1`은 예외로 둔다.

작업 뒤 브라우저 콘솔에서 3단계 밖 크기를 쓰는 요소를 찾아봤더니 워드마크와 숨긴 `h1` 두 개만 나왔다.

## 숫자는 tabular-nums, 폰트는 하나

가격판은 숫자 폭이 일정해야 자릿수가 세로로 맞는다. 이전에도 `font-feature-settings: "tnum"`을 쓰고 있었는데, 같은 뜻의 고수준 속성으로 바꿨다.

```css
body {
  font-family: "Pretendard Variable", Pretendard, -apple-system, /* … */ sans-serif;
  font-size: var(--text-body);
  font-variant-numeric: tabular-nums;
}
```

후원 주소에 따로 쓰던 monospace 폰트(`ui-monospace, SFMono-Regular, Menlo`)는 뺐다. 주소는 본문 폰트로 쓰고 `word-break: break-all`만 남겼다. 차트(Chart.js) 축 숫자도 기본 폰트 대신 페이지와 같은 폰트 13px로 맞췄다.

```js
Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
Chart.defaults.font.size = 13;
```

## 색: 빨강은 상승에만

한국 거래소 관례대로 상승은 빨강, 하락은 파랑이다. 이 두 색 말고는 색을 거의 쓰지 않는다. 바탕은 쿨그레이, 글자는 먹색이다.

```css
:root {
  --bg: #eef0f3;
  --surface: #ffffff;
  --text: #0b0d12;
  --muted: #545d6b;
  --border: #d9dde4;
  /* Brand red from the logo, used for focus only so it never reads as "up". */
  --accent: #d50012;
  /* Korean market convention: up = red, down = blue */
  --up: #d6202f;
  --down: #1565d8;
}

.change.up, .coin-row dd.up { color: var(--up); }
.change.down, .coin-row dd.down { color: var(--down); }
.change.flat { color: var(--muted); }
```

신경 쓴 곳은 강조색이다. 로고가 빨강이라 그 색을 포인트로 쓰기 쉽지만, 시세 화면에서 빨강은 "올랐다"는 뜻이다. 버튼이나 링크에 빨강을 쓰면 가격이 오른 것처럼 읽힌다. 그래서 로고 빨강은 키보드 포커스 테두리(`:focus-visible`)에만 쓰고, 선택된 차트 탭은 글자색(`--text`)으로 채워 무채색으로 강조했다.

```css
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.tabs button[aria-selected="true"] {
  background: var(--text);
  color: var(--surface);
}
```

다크 모드도 같은 구조로 값만 바꿨다(바탕 `#0a0c10`, 상승 `#ff6470`, 하락 `#5aa2ff`). 탭 전환에는 160ms짜리 짧은 색 전환을 넣고, `prefers-reduced-motion: reduce`이면 끈다.

## 캐시 버전 올리기

CSS와 JS는 `?v=` 쿼리로 캐시를 깨는 방식이다. 이번처럼 HTML 구조와 CSS가 함께 바뀌면 새 HTML에 옛 CSS가 붙는 일이 없도록 버전을 올려야 한다.

```ts
const ASSET_VERSION = '3'; // 2 → 3
```

```html
<link rel="stylesheet" href="/app.css?v=${ASSET_VERSION}">
```

## 확인

작업은 실제 DB 없이 목 데이터로 로컬 미리보기를 띄워 확인했다. 데스크톱(1280px)과 휴대폰(390px), 라이트와 다크 모드에서 화면을 보고, 차트 탭이 여전히 전환되는지 눌러 봤다. 바뀐 파일은 `views.ts`, `app.css`, `app.js` 세 개다(+159, −165줄).

`main`에 푸시하면 CodePipeline이 CodeBuild에서 `npm run typecheck`를 돌리고 서버에 배포한다. 배포 뒤 `https://gazua.click/`이 `app.css?v=3`과 새 마크업(티커, `KST 기준`)을 내려주고 LIVE 점이 사라진 것을 확인했다. 실제 시세로 열어 본 화면에서도 시세판, 등락 ▲▼, 김프, 차트 탭이 정상이었고 콘솔 오류는 없었다.

## 덤: 16px로 보이는 192px 로고

같은 날 개편 직전에 작은 수정이 하나 더 있었다. 거래소 가격 줄 앞에 붙는 업비트 로고는 화면에 16×16으로 보이는데, 파일은 192×192 PNG(19,407바이트)였다.

```html
<img src="/img/upbit.png" width="16" height="16" alt="업비트">
```

이것을 32×32(2,326바이트)로 줄였다. 고해상도 화면에서도 16px 자리를 선명하게 채우려면 2배인 32px이면 충분하다. 이 부분은 [내 사이트들을 Lighthouse로 검사하고 고쳤다](/posts/lighthouse-a11y-performance/)에서 따로 다뤘다.

## 마치며

- 바꾼 것은 겉모습뿐이다. 구조와 기능은 그대로 두고 장식(그림자, 배지, 알약, LIVE 점)을 빼니 숫자가 먼저 보인다.
- 카드 여러 장을 판 하나로 합칠 때는 컨테이너 배경을 선 색으로 칠하고 `gap: 1px`을 주면 칸마다 테두리를 계산하지 않아도 괘선이 생긴다.
- 좁은 화면에서 글자를 줄이는 대신 배치를 바꾸면 최소 글자 크기(여기서는 13px)를 지킬 수 있다.
- 시세 화면에서 빨강과 파랑은 이미 뜻이 있는 색이다. 브랜드 색이 빨강이라도 상승으로 읽힐 수 있는 곳에는 쓰지 않는 편이 낫다.
- 정해진 가이드가 있으면 "어디가 마음에 안 드는지"를 말로 다 설명하지 않아도 규칙 단위로 고칠 곳을 찾을 수 있었다.

이 글은 화면 디자인 이야기이며, 사이트의 시세 정보는 참고용일 뿐 투자 권유가 아니다.

## 참고

- [MDN – font-variant-numeric](https://developer.mozilla.org/docs/Web/CSS/font-variant-numeric)
- [MDN – gap (grid)](https://developer.mozilla.org/docs/Web/CSS/gap)
- [MDN – :focus-visible](https://developer.mozilla.org/docs/Web/CSS/:focus-visible)
- [MDN – prefers-reduced-motion](https://developer.mozilla.org/docs/Web/CSS/@media/prefers-reduced-motion)
- [Pretendard](https://github.com/orioncactus/pretendard)
