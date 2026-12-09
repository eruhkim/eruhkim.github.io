---
title: 내 사이트들을 Lighthouse로 검사하고 고쳤다 – 대비, 확대, 이미지, 그리고 광고가 만든 CLS
description: 이력서 사이트, 이 블로그, Tistory 블로그, 암호화폐 시세 사이트를 Lighthouse CLI로 모바일과 데스크톱에서 검사했다. 접근성은 흐린 글자색 두 개, 확대 금지 viewport, 중복 링크를 고쳐 100점을 만들었다. 성능은 이미지 크기를 손봤지만, 시세 사이트 모바일 점수를 깎던 CLS는 코드가 아니라 AdSense 자동 광고 때문이었다.
pubDate: 2026-12-11
tags: [lighthouse, accessibility, performance, wcag, css]
draft: true
---

<!-- 초안 메모 (공개 전에 지울 것)
- gazua.click 광고 제외 영역을 설정한 뒤 모바일 3회 중 한 번만 99점(CLS 0)이 나왔다. 제외 영역 효과인지 우연인지 결론이 안 났고, 1시간 뒤 다시 잰 기록도 없다. 지금 다시 재서 결론을 넣을지 판단.
- 개편 전 gazua.click의 2차 측정값(모바일 82/97/73/100, 데스크톱 100/97/77/100)은 개편 후 값과 섞이지 않게 표에서 뺐다.
- gazua.click 접근성 100점은 색 수정이 아니라 같은 날 들어간 홈 개편 덕분이라고 썼다. 맞는지 확인.
- 업비트 로고를 32px로 고른 이유(16px 표시의 2배, 고해상도 대응)는 커밋에 없고 추정이다.
- 대비 4.35(Lighthouse)와 4.36(직접 계산)의 차이는 반올림 차이라고 썼다.
- 다크 모드 대비는 Lighthouse가 아니라 페이지 안에서 JS로 직접 계산한 값이다(글자 19종 중 최소 6.36, 배경 이미지 위 글자와 광고 안 글자는 제외).
- Tistory에서 모바일에도 스킨을 쓰게 하는 설정이 지금 켜져 있는지는 확인하지 못해 언급하지 않았다.
- 참고 링크(Lighthouse 문서, web.dev CLS)는 열어서 확인하지 않았다.
-->

내 사이트들을 한 번에 Lighthouse로 검사해 봤다. 대상은 네 곳이다.

- **eruhkim.net**: 정적 HTML로 만든 이력서 사이트
- **eruhkim.github.io**: Astro로 만든 이 블로그
- **blog.eruhkim.net**: Tistory의 일상 블로그
- **gazua.click**: 암호화폐 시세 사이트 (AdSense 광고가 붙어 있다)

검사하고, 고치고, 배포하고, 다시 검사하는 데까지 하루가 걸렸다.

## 검사 방법

브라우저 개발자 도구나 PageSpeed Insights 대신 Lighthouse CLI를 썼다. 사이트 네 곳 × 모바일·데스크톱을 반복문 하나로 돌리고, 결과를 JSON으로 받아 점수와 실패 항목을 뽑기 위해서다.

```bash
for s in eruhkim.net eruhkim.github.io blog.eruhkim.net gazua.click; do
  for f in mobile desktop; do
    extra=""; [ $f = desktop ] && extra="--preset=desktop"
    npx -y lighthouse@13.6.0 https://$s --quiet \
      --chrome-flags="--headless=new" $extra \
      --output=json --output=html --output-path=./$s-$f
  done
done
```

- Lighthouse 버전은 13.6.0이다.
- 옵션을 주지 않으면 모바일로 검사한다. 느린 4G 네트워크와 CPU 4배 감속을 흉내 낸 값이라 데스크톱보다 점수가 낮게 나온다.
- `--preset=desktop`을 주면 데스크톱 기준으로 검사한다.
- JSON의 `categories`에 네 분야 점수가, `audits`에 항목별 결과가 들어 있다. 실패한 요소의 선택자와 대비 값도 여기서 뽑을 수 있다.

성능 점수는 실행할 때마다 몇 점씩 달라진다. 아래 숫자는 대부분 한 번 돌린 값이고, 여러 번 돌린 경우에는 따로 적었다.

## 처음 결과

P는 성능(Performance), A는 접근성(Accessibility), BP는 권장사항(Best Practices)이다.

| 사이트 | 모바일 P / A / BP / SEO | 데스크톱 P / A / BP / SEO | 모바일 LCP · CLS |
|---|---|---|---|
| eruhkim.net | 100 / 95 / 100 / 100 | 100 / 95 / 100 / 100 | 1.5s · 0 |
| 이 블로그 | 99 / 95 / 100 / 100 | 100 / 95 / 100 / 100 | 1.7s · 0 |
| gazua.click | **76** / 97 / 73 / 100 | 89 / 97 / 77 / 100 | 1.5s · **0.489** |
| blog.eruhkim.net | **67** / 89 / 77 / 92 | 99 / 85 / 73 / 100 | **15.7s** · 0.138 |

직접 만든 두 곳은 성능은 거의 만점인데 접근성이 둘 다 95에서 멈췄다. 원인은 같았다. 글자 대비다.

사이트별로 잡힌 주요 항목은 이랬다.

| 사이트 | 분야 | 항목 | 내용 |
|---|---|---|---|
| eruhkim.net | 접근성 | `color-contrast` | 메뉴, 날짜 칸, 푸터 글자 대비 부족 |
| | 성능 | `unsized-images` | `gmail.png`에 width/height 없음 |
| 이 블로그 | 접근성 | `color-contrast` | 메뉴, 부제, 글 요약, 푸터 글자 대비 부족 |
| gazua.click | 성능 | `layout-shifts` | 시세 카드(`section.coins`)가 늦게 밀려 내려감, CLS 0.489 |
| | 성능 | `image-delivery-insight` | 이미지 약 1MB 절약 가능 (대부분 광고 배너, 일부 거래소 로고) |
| | 접근성 | `color-contrast` | 코인 배지, 등락률 표시, 탭 버튼, 푸터 |
| | 권장사항 | `third-party-cookies` | 광고가 남기는 서드파티 쿠키 |
| blog.eruhkim.net | 접근성 | `meta-viewport` | 확대 금지 |
| | 접근성 | `link-name` | 이름 없는 링크(썸네일) |
| | 접근성 | `color-contrast` | 메뉴 등 글자 대비 부족 |
| | 성능 | `redirects`, 렌더 차단 | 모바일에서 `/m/`으로 리다이렉트(770ms), 렌더 차단 리소스 약 1.4초 |

## 흐린 글자색 두 개 – 세 곳 공통

eruhkim.net, 이 블로그, Tistory 스킨은 같은 팔레트를 쓴다. 본문보다 덜 중요한 글자(날짜, 부제, 글 요약, 메뉴, 푸터)에는 회색 두 개를 쓴다.

```css
:root {
  --bg: #fbfbfa;
  --text: #36363a;
  --muted: #76767c;  /* 메뉴, 날짜, 부제, 요약 */
  --faint: #a1a1a6;  /* 더 흐린 보조 글자 */
}
```

Lighthouse는 `--muted` 글자를 대비 4.35, `--faint` 글자를 2.48로 보고했다.

### 기준: 4.5:1

WCAG 2의 성공 기준 1.4.3 Contrast (Minimum), 흔히 AA라고 부르는 기준은 이렇다.

- 일반 글자: 글자색과 배경색의 대비가 **4.5:1 이상**
- 큰 글자(18pt, 또는 굵게 14pt 이상): **3:1 이상**

대비는 두 색의 상대 휘도 L로 계산한다. `(밝은 쪽 L + 0.05) / (어두운 쪽 L + 0.05)`이고, 흰색과 검은색이 21:1, 같은 색끼리가 1:1이다. Lighthouse의 `color-contrast` 항목도 이 공식으로 계산한다.

### 바꾼 값

색 두 개만 조금 진하게 바꿨다. 세 곳 모두 같은 값이다.

```css
:root {
  --muted: #636368;  /* was #76767c */
  --faint: #737378;  /* was #a1a1a6 */
}
```

페이지 배경과 흰 카드 배경 각각에 대해 직접 계산한 대비는 이렇다.

| 변수 | 배경 | 이전 | 대비 | 이후 | 대비 |
|---|---|---|---|---|---|
| `--muted` | `#fbfbfa` | `#76767c` | 4.36 ✗ | `#636368` | 5.77 |
| `--muted` | `#ffffff` | `#76767c` | 4.51 | `#636368` | 5.97 |
| `--faint` | `#fbfbfa` | `#a1a1a6` | 2.48 ✗ | `#737378` | 4.56 |
| `--faint` | `#ffffff` | `#a1a1a6` | 2.57 ✗ | `#737378` | 4.72 |

(Lighthouse가 보고한 4.35와 직접 계산한 4.36은 반올림 차이다.)

`--muted`는 흰 카드 위에서는 4.51로 간신히 통과했지만, 페이지 배경 `#fbfbfa`가 아주 조금 어두워서 4.36으로 떨어졌다. 같은 글자색이라도 배경에 따라 결과가 달라진다. `--faint`의 새 값은 4.56으로 여유가 거의 없어서, 배경을 바꾸면 다시 계산해야 한다.

## Tistory 스킨: 확대 금지와 중복 링크

Tistory 블로그는 대비 말고도 접근성 항목이 두 개 더 걸렸다. 둘 다 스킨 HTML에서 고칠 수 있었다.

**확대 허용.** viewport가 핀치 줌을 막고 있었다.

```html
<!-- 이전 -->
<meta name="viewport" content="width=device-width, height=device-height, initial-scale=1, minimum-scale=1.0, maximum-scale=1.0" />
<!-- 이후 -->
<meta name="viewport" content="width=device-width, initial-scale=1" />
```

`maximum-scale=1.0`이 있으면 휴대폰에서 확대가 안 된다. 작은 글자를 확대해서 읽어야 하는 사람에게는 대비보다 더 큰 문제다.

**중복 링크 숨기기.** 글 목록에서 썸네일과 제목이 같은 글로 가는 링크 두 개였고, 썸네일 링크에는 글자가 없어서 `link-name`(이름 없는 링크)으로 잡혔다. 이름을 붙이는 대신 썸네일 쪽을 보조 기술과 탭 순서에서 뺐다. 스크린 리더와 키보드 사용자가 글마다 같은 링크를 두 번 지나가지 않게 하기 위해서다.

```html
<a href="[##_article_rep_link_##]" class="thumbnail_post" aria-hidden="true" tabindex="-1" ...></a>
```

`aria-hidden="true"`만 주면 보조 기술에는 안 보이는데 탭 포커스는 가는 이상한 상태가 되므로 `tabindex="-1"`을 함께 줬다. 마우스로 썸네일을 누르는 것은 그대로 된다.

Tistory는 배포 파이프라인이 없어서, 수정한 `skin.html`과 `style.css`를 스킨 편집 화면에 직접 붙여 넣어 반영했다.

## 이미지 크기

성능 쪽은 이미지 두 개를 손봤다.

**eruhkim.net의 `gmail.png`.** 이메일 주소를 이미지로 넣어 둔 곳인데 크기 지정이 없었다. 이미지가 늦게 오면 그만큼 아래 내용이 밀린다. 실제 크기를 적었다.

```html
<img src="/images/gmail.png" width="149" height="21" alt="gmail.com">
```

**gazua.click의 업비트 로고.** 화면에는 16px로 나오는데 원본이 192px이었다. 2배 해상도를 감안해 32px로 줄였더니 19,407바이트가 2,326바이트가 됐다. Lighthouse가 말한 "약 1MB 절약"의 대부분은 광고 배너라서 내 쪽에서 줄일 수 있는 건 이 정도였다.

## gazua.click의 CLS는 광고 때문이었다

gazua.click 모바일 성능을 깎는 가장 큰 원인은 CLS 0.489였다. 성능 점수에서 CLS 비중은 25%라서 여기서 크게 잃는다. Lighthouse는 시세 카드 영역(`section.coins`)이 밀렸다고 했다.

처음에는 시세 데이터가 늦게 들어오면서 자리가 바뀌는 줄 알고, 카드 자리를 미리 잡아 두면 되겠다고 생각했다. 그런데 브라우저에서 모바일 폭으로 열어 요소 위치를 찍어 보니, AdSense **자동 광고**가 헤더와 시세 카드 사이에 약 400px짜리 광고를 끼워 넣고 있었다. 광고가 늦게 들어오면서 카드 전체가 아래로 밀린 것이다. 사이트 코드로는 막을 수 없다.

그사이 같은 날 gazua.click 홈 화면 개편이 배포됐다(그림자 카드 대신 줄로 나눈 시세판). 개편 후 다시 재 봤다. 이번에는 점수가 흔들리는지 보려고 여러 번 돌렸다.

| | 1회 | 2회 | 3회 |
|---|---|---|---|
| 모바일 성능 | 78 | 78 | 79 |
| 모바일 CLS | 0.442 | 0.442 | 0.442 |
| 데스크톱 성능 | 100 | 100 | – |

FCP와 LCP는 1.5초로 좋았다. 점수를 깎는 건 여전히 CLS 하나였고, 원인도 같았다. 디자인을 바꿔도 광고가 같은 자리에 끼어들었다.

자동 광고를 끄면 CLS는 없어지지만 광고 수익이 줄 수 있다. 그래서 자동 광고는 켜 둔 채 AdSense 설정에서 **헤더부터 시세 카드까지를 제외 영역**으로 지정했다. 이 영역에만 자동 광고가 들어가지 않게 하는 설정이다.

설정 직후 모바일을 세 번 다시 쟀다.

| 회차 | 성능 | CLS | 시세 카드 |
|---|---|---|---|
| 1 | 77 | 0.442 | 광고 때문에 밀림 |
| 2 | 78 | 0.442 | 광고 때문에 밀림 |
| 3 | **99** | **0** | 밀리지 않음 |

광고가 첫 화면에 끼지 않으면 모바일 성능이 99점까지 오른다는 건 확인했다. 다만 AdSense 설정은 반영까지 시간이 걸려서, 3회차가 제외 영역 덕분인지 마침 광고가 안 붙은 것인지는 이 결과만으로는 알 수 없었다.

## 고치지 못한 것

- **권장사항 점수**: gazua.click(73~77)과 Tistory(73~77)는 광고와 플랫폼 스크립트가 남기는 서드파티 쿠키 때문에 깎인다. 광고나 Tistory를 쓰는 한 그대로다.
- **Tistory 모바일**: 휴대폰으로 접속하면 Tistory가 자체 모바일 화면(`/m/`)으로 보내서 내 스킨이 쓰이지 않는다. 날짜 글자 `#888888`(대비 3.54), 요약 `#808080`(3.94), 확대 금지 viewport, LCP 15초대, `/m/` 리다이렉트 모두 Tistory 쪽 코드라 손댈 수 없었다.

## 결과

배포 후 다시 검사한 값이다. gazua.click은 홈 개편 후에 잰 값이다.

| 사이트 | 모바일 P / A / BP / SEO | 데스크톱 P / A / BP / SEO |
|---|---|---|
| eruhkim.net | 99 / **100** / 100 / 100 | 100 / **100** / 100 / 100 |
| 이 블로그 | 97 / **100** / 100 / 100 | 100 / **100** / 100 / 100 |
| gazua.click | 78~79 / **100** / 73 / 100 | 100 / **100** / 77 / 100 |
| blog.eruhkim.net | 73 / 89 / 77 / 92 | 99 / **100** / 73 / 100 |

- eruhkim.net과 이 블로그는 접근성이 95에서 100이 됐다. 데스크톱은 네 분야 모두 100이다. 모바일 성능이 1~2점 내려간 건 색과 이미지 속성만 바꿨으니 실행마다 생기는 편차로 본다.
- gazua.click은 접근성이 97에서 100이 됐는데, 이건 내가 색을 고친 덕이 아니다. 고치려던 사이 홈 화면 개편으로 코인 배지와 등락률 표시가 빠지면서 대비 문제가 함께 사라졌다.
- blog.eruhkim.net은 스킨이 쓰이는 데스크톱만 접근성 85에서 100이 됐다. 모바일은 위에 적은 이유로 89 그대로다.

Lighthouse는 라이트 모드로만 검사한다. 네 곳 중 다크 모드가 있는 곳은 gazua.click뿐이라, 브라우저를 다크 모드로 두고 화면 글자의 대비를 같은 공식으로 따로 계산해 봤다. 검사한 글자 19종 중 가장 낮은 값이 6.36으로 모두 기준을 넘었다.

## 마치며

- 직접 만든 사이트는 성능 점수가 만점이어도 접근성에서 막힐 수 있다. 이번에 걸린 건 모두 "덜 중요해 보이게" 고른 흐린 회색이었다. 날짜나 푸터처럼 작게 쓰는 글자라 기준 아래로 내려가기 쉽다.
- 대비는 글자색만으로 정해지지 않는다. 흰색에서 통과한 색도 살짝 어두운 페이지 배경에서는 떨어진다. 실제로 깔리는 배경마다 계산해야 한다.
- Lighthouse는 무엇이 밀렸는지는 알려 주지만, 왜 밀렸는지는 알려 주지 않는다. CLS 원인이 광고라는 건 실제 페이지를 열어 보고서야 알았다. 광고가 붙은 사이트라면 코드보다 광고 설정을 먼저 의심하는 게 빠르다.
- 성능 점수는 실행마다 흔들리고, 광고처럼 매번 다르게 들어오는 요소가 있으면 더 흔들린다. 한 번 재고 판단하지 말고 몇 번 돌려 보는 게 좋다.
- 접근성 100점이 곧 접근 가능하다는 뜻은 아니다. Lighthouse는 자동으로 잡을 수 있는 항목만 본다. 키보드 탐색 순서나 대체 텍스트가 적절한지는 직접 써 봐야 안다.

## 참고

- [Lighthouse overview – Chrome for Developers](https://developer.chrome.com/docs/lighthouse/overview)
- [Lighthouse performance scoring – Chrome for Developers](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring)
- [Cumulative Layout Shift (CLS) – web.dev](https://web.dev/articles/cls)
- [Understanding Success Criterion 1.4.3: Contrast (Minimum) – W3C](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- [Relative luminance – WCAG 2.2 용어 정의](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance)
