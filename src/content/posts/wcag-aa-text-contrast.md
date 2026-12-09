---
title: 흐린 글자색 두 개를 바꿔 사이트 세 곳의 대비를 WCAG AA에 맞췄다
description: 날짜, 부제, 요약, 푸터에 쓰던 --muted와 --faint가 배경 대비 4.5:1에 못 미쳤다. 색 두 개를 조금 진하게 바꾸고, 같은 김에 확대 금지와 중복 링크도 고쳤다.
pubDate: 2026-12-23
tags: [css, accessibility, wcag]
draft: true
---

<!-- 초안 메모
- 발견 경위: eruhkim.github.io 커밋에는 "Lighthouse flagged nav, byline, post summaries, footer"라고 적혀 있다. eruhkim.net, blog.eruhkim.net 대비 커밋에는 경위가 없다. 본문에는 "이 블로그에서 Lighthouse가 잡았다"까지만 썼다. 나머지 사이트도 Lighthouse로 봤는지 확인 필요.
- 다크 모드: 세 사이트 모두 prefers-color-scheme 규칙이 없어 라이트 모드 값만 표에 넣었다.
- 대비 값은 WCAG 상대 휘도 공식으로 직접 계산했다. 커밋 메시지의 값(4.35, ~5.8)과 소수 둘째 자리에서 조금 다르다(4.36, 5.77). 본문은 계산값을 썼다.
- 바뀐 색이 디자인상 괜찮은지(특히 --faint가 --muted와 거의 같아진 점, 4.56 vs 5.77)는 작성자 판단. "흐린 글자의 위계가 줄었다" 같은 소감을 넣을지?
- 같은 날 커밋에 함께 들어간 성능 쪽 변경(gmail.png width/height)은 주제에서 벗어나 본문에서 뺐다.
-->

내 사이트 세 곳(이력서 사이트 eruhkim.net, 이 블로그, Tistory 일상 블로그)은 모두 회색 계열 글자색 두 개를 쓴다. 본문보다 덜 중요한 글자, 즉 날짜, 부제(byline), 글 요약, 메뉴, 푸터에 쓰는 색이다.

```css
:root {
  --bg: #fbfbfa;
  --text: #36363a;
  --muted: #76767c;  /* 날짜, 부제, 요약 */
  --faint: #a1a1a6;  /* 더 흐린 보조 글자 */
}
```

이 블로그에서 Lighthouse가 메뉴, 부제, 글 요약, 푸터의 대비가 부족하다고 잡았다. 재 보니 `--muted`는 기준에 살짝 모자랐고, `--faint`는 한참 모자랐다.

## 기준: 4.5:1

WCAG 2의 성공 기준 1.4.3 Contrast (Minimum), 흔히 말하는 AA 기준은 이렇다.

- 일반 글자: 글자색과 배경색의 대비가 **4.5:1 이상**
- 큰 글자(18pt, 또는 굵게 14pt 이상, 대략 24px / 굵게 18.7px): **3:1 이상**
- 장식용 글자, 로고 등은 예외

대비는 두 색의 상대 휘도(relative luminance) L로 계산한다.

```text
채널값 c = 0~255 값 / 255
선형화  c ≤ 0.04045 이면 c / 12.92, 아니면 ((c + 0.055) / 1.055) ^ 2.4
L = 0.2126 R + 0.7152 G + 0.0722 B
대비 = (밝은 쪽 L + 0.05) / (어두운 쪽 L + 0.05)
```

흰색과 검은색이 21:1, 같은 색끼리가 1:1이다.

## 바꾼 값

eruhkim.net, 이 블로그, Tistory는 같은 팔레트를 쓰고 있어서 값도 똑같이 바꿨다.

```css
:root {
  --muted: #636368;  /* was #76767c */
  --faint: #737378;  /* was #a1a1a6 */
}
```

배경별로 계산한 대비는 이렇다. 페이지 배경과 카드(흰색) 배경 둘 다 넣었다.

| 사이트 | 변수 | 배경 | 이전 | 대비 | 이후 | 대비 |
|---|---|---|---|---|---|---|
| 세 곳 공통 | `--muted` | `#fbfbfa` | `#76767c` | 4.36 ✗ | `#636368` | 5.77 |
| | `--muted` | `#ffffff` | `#76767c` | 4.51 | `#636368` | 5.97 |
| | `--faint` | `#fbfbfa` | `#a1a1a6` | 2.48 ✗ | `#737378` | 4.56 |
| | `--faint` | `#ffffff` | `#a1a1a6` | 2.57 ✗ | `#737378` | 4.72 |

`--muted`는 흰 카드 위에서는 4.51로 간신히 넘었지만, 페이지 배경 `#fbfbfa`가 아주 약간 어두워서 4.36으로 떨어졌다. 배경이 흰색이 아니면 같은 글자색이라도 대비가 줄어든다. `--faint`는 2.5 안팎으로 기준의 절반을 조금 넘는 수준이었다.

`--faint`의 새 값은 4.56으로 여유가 거의 없다. 배경을 조금이라도 어둡게 바꾸면 다시 계산해야 한다.

## 같이 고친 것

대비를 고치면서 같은 날 접근성 항목 몇 개를 더 고쳤다.

**확대 허용 (Tistory).** 스킨의 viewport가 핀치 줌을 막고 있었다.

```html
<!-- 이전 -->
<meta name="viewport" content="width=device-width, height=device-height, initial-scale=1, minimum-scale=1.0, maximum-scale=1.0" />
<!-- 이후 -->
<meta name="viewport" content="width=device-width, initial-scale=1" />
```

`maximum-scale=1.0`이 있으면 모바일에서 확대가 안 된다. 글자가 작아 확대해서 읽어야 하는 사람에게는 대비보다 더 큰 문제다.

**중복 링크 숨기기 (Tistory).** 글 목록의 썸네일과 제목이 같은 글로 가는 링크 두 개였다. 스크린 리더와 키보드 사용자는 글마다 같은 링크를 두 번 지나가게 된다. 썸네일 쪽을 보조 기술과 탭 순서에서 뺐다.

```html
<a href="[##_article_rep_link_##]" class="thumbnail_post" aria-hidden="true" tabindex="-1" ...></a>
```

`aria-hidden="true"`만 주면 보이지 않는 요소에 탭 포커스가 가는 이상한 상태가 되므로 `tabindex="-1"`을 함께 줬다. 마우스로 썸네일을 누르는 것은 그대로 된다.

## 마치며

- 흐린 글자색은 "덜 중요해 보이게" 하려고 고르다 보니 기준 아래로 내려가기 쉽다. 날짜, 요약, 푸터처럼 작게 쓰는 곳이라 더 그렇다.
- 대비는 배경에 따라 달라진다. 흰색에서 통과해도 살짝 어두운 페이지 배경에서는 떨어질 수 있으니, 실제로 깔리는 배경마다 계산해야 한다.

## 참고

- [Understanding Success Criterion 1.4.3: Contrast (Minimum) – W3C](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- [Relative luminance – WCAG 2.2 용어 정의](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance)
