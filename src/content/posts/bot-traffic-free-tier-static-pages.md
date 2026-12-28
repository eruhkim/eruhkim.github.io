---
title: 봇 때문에 무료 한도를 넘지 않으려면 – Cloudflare Workers·Supabase와 정적 페이지
description: 바이브 코딩으로 만든 서비스를 검색 엔진에 등록하면 사람보다 봇이 먼저, 더 많이 온다. 요청마다 Worker와 DB를 부르는 구조라면 그 방문이 그대로 무료 한도를 쓴다. 공개 페이지를 정적으로 만들고, 없는 주소로 온 봇이 Worker를 깨우지 않게 하고, robots.txt와 WAF로 봇을 나눠 다루는 방법을 정리했다.
pubDate: 2026-12-30
tags: [cloudflare, workers, supabase, bot, robots-txt, seo]
draft: true
---

요새는 바이브 코딩으로 서비스를 만들어 바로 배포하는 일이 많다. 서버는 Cloudflare Workers, DB는 Supabase를 쓰면 둘 다 무료로 시작할 수 있다.

그런데 서비스를 검색 엔진에 등록하고 나면 실제 사용자보다 봇이 더 많이 온다. 사람이 거의 없는 서비스라도 마찬가지다. 페이지를 열 때마다 서버 코드가 돌고 DB를 읽는 구조라면, 봇의 방문만으로 무료 한도를 넘길 수 있다.

봇을 전부 막으면 검색에도 나오지 않는다. 그래서 할 일은 두 가지다. **봇이 와도 비용이 들지 않게 만들고, 올 필요가 없는 봇만 막는다.** 순서도 이대로가 좋다.

## 봇은 얼마나 오나

[지난 글](/posts/eruhkim-net-seo-aeo-geo/)에서 eruhkim.net의 접근 로그 36일치를 봤다. 페이지가 세 개뿐인 개인 사이트인데도 이 정도였다.

| 요청 | 36일 동안 |
| --- | --- |
| `robots.txt` | 3,585회 |
| Bytespider (ByteDance) | 약 2,500회 |
| ClaudeBot | 약 1,000회 |
| `sitemap.xml` | 529회 |
| OAI-SearchBot | 약 250회 |

이 사이트는 정적 HTML이라 문제가 없었다. 하지만 페이지가 세 개가 아니라 상품이나 게시물마다 하나씩 수천 개이고, 하나하나가 DB를 읽는다면 이야기가 달라진다. sitemap을 제출한다는 건 그 수천 개를 모두 가져가라고 알려 주는 일이기도 하다.

## 무료 한도는 어디서 줄어드나

2026년 12월 기준 공식 문서의 숫자다.

| | 무료 한도 | 넘으면 |
| --- | --- | --- |
| Workers 요청 | 하루 100,000회 | 오류 1027. 매일 00:00 UTC(한국 시간 오전 9시)에 초기화 |
| Workers CPU 시간 | 요청당 10ms | 오류 1102 |
| Workers 정적 파일 요청 | **무료, 무제한** | – |
| Supabase egress | 월 5GB (캐시된 egress는 별도 5GB) | 유예 기간 뒤 제한. API가 402를 돌려줄 수 있음 |

먼저 걸리기 쉬운 쪽은 Supabase egress다. egress는 DB, Auth, Storage 등에서 밖으로 나간 데이터의 양이다. 목록 API 하나가 200KB를 돌려준다면 한 달에 25,000번, **하루 830번쯤이면 5GB를 다 쓴다.** 하루 830번은 봇 몇 종류면 채울 수 있는 숫자다.

제한이 걸리면 그 조직의 프로젝트 전체에 적용되는 것이 보통이고, 다음 결제 주기가 시작되거나 요금제를 올려야 풀린다. 봇 때문에 실제 사용자가 서비스를 못 쓰게 되는 셈이다.

## 1. 공개 페이지는 정적으로 만든다

가장 효과가 큰 방법이다. 검색에 나와야 하는 페이지는 대부분 누가 열어도 내용이 같다. 요청이 올 때마다 만들 이유가 없다.

```text
전: 봇 ──▶ Worker(SSR) ──▶ Supabase      방문할 때마다
후: 봇 ──▶ 정적 HTML                     DB는 빌드할 때 한 번
```

빌드할 때 DB를 한 번 읽어 HTML로 만들어 두면, 봇이 천 번을 와도 Worker 요청과 Supabase egress는 늘지 않는다. Astro라면 이런 모양이다.

```astro
---
// src/pages/items/[id].astro
import { createClient } from '@supabase/supabase-js';

export async function getStaticPaths() {
	const supabase = createClient(
		import.meta.env.SUPABASE_URL,
		import.meta.env.SUPABASE_KEY,
	);
	const { data, error } = await supabase
		.from('items')
		.select('id, title, summary')
		.range(0, 999); // 한 번에 받는 행 수에 제한이 있으니, 더 많으면 나눠 읽는다
	if (error) throw error;
	return data.map((item) => ({ params: { id: String(item.id) }, props: { item } }));
}

const { item } = Astro.props;
---
<h1>{item.title}</h1>
<p>{item.summary}</p>
```

데이터가 바뀌면 다시 빌드한다. 하루에 한 번이면 충분한 내용은 예약 빌드로 해결된다. 이 블로그도 GitHub Actions가 매일 아침 다시 빌드한다.

로그인한 사용자의 화면, 검색, 글쓰기처럼 정말 동적인 부분만 API로 남긴다. 바이브 코딩으로 만들 때는 처음부터 이렇게 말해 두는 게 좋다.

> 로그인 없이 보는 페이지는 전부 빌드할 때 정적 HTML로 만들어 줘. 방문할 때 DB를 읽지 말고, 동적인 기능만 `/api/` 아래에 둬.

이런 조건이 없으면 모든 페이지가 SSR이거나, 빈 HTML을 받은 브라우저가 Supabase를 직접 부르는 SPA가 되기 쉽다. SPA라고 안전한 것도 아니다. Googlebot처럼 자바스크립트를 실행하는 봇은 화면을 그리면서 Supabase도 같이 부른다.

## 2. 없는 주소로 온 봇이 Worker를 깨우지 않게 한다

정적으로 바꿨어도 구멍이 하나 남는다. Workers는 요청한 주소에 맞는 정적 파일이 있으면 그걸 주고, **없으면 Worker를 실행한다.** 봇은 없는 주소를 자주 부른다. 지워진 페이지를 다시 찾기도 하고, `/wp-login.php`나 `/.env`처럼 취약점을 찾는 주소를 무작정 두드리기도 한다.

Cloudflare도 이걸 줄이는 장치를 두었다. `not_found_handling`을 설정하면, 없는 주소라도 페이지 이동 요청에는 Worker 대신 정적 404를 준다. 그런데 페이지 이동인지는 브라우저가 붙이는 `Sec-Fetch-Mode: navigate` 헤더로 판단한다. 단순한 봇은 이 헤더를 보내지 않는다.

정말 그런지 `wrangler dev`(4.177.0)로 로컬에서 확인했다. `404-page`를 켜고 `run_worker_first`만 바꿔 가며, 헤더가 없는 요청과 있는 요청을 보냈다.

| `run_worker_first` | `/` | `/wp-login.php` 헤더 없음(봇) | `/wp-login.php` 헤더 있음(브라우저) | `/api/x` |
| --- | --- | --- | --- | --- |
| 설정 안 함 | 정적 | **Worker 실행** | 정적 404 | 헤더 없으면 Worker |
| `["/api/*"]` | 정적 | 정적 404 | 정적 404 | Worker |
| `true` | **Worker 실행** | **Worker 실행** | **Worker 실행** | Worker |

기본 설정에서는 브라우저로 열어 보면 멀쩡한 정적 404인데, 같은 주소를 봇이 부르면 Worker가 돈다. 직접 눌러 봐서는 알기 어렵다. **Worker가 맡을 경로를 배열로 적어 주면** 나머지는 전부 정적으로 끝난다.

```jsonc
// wrangler.jsonc
{
	"name": "my-service",
	"main": "./src/index.ts",
	"compatibility_date": "2026-12-01",
	"workers_dev": false,
	"assets": {
		"directory": "./dist/",
		"not_found_handling": "404-page",
		"run_worker_first": ["/api/*"]
	}
}
```

- `run_worker_first: true`는 피한다. 무료였던 정적 파일 요청까지 모두 Worker를 거쳐 한도를 쓴다. 게다가 한도를 넘으면 정적 파일로 넘어가지 않고 429가 나간다.
- 배열로 쓰려면 Wrangler 4.20.0 이상이어야 한다.
- `workers_dev: false`는 `*.workers.dev` 주소를 끈다. 내 도메인에 건 WAF 규칙은 그 주소에 적용되지 않으니, 열어 두면 우회로가 된다. 커스텀 도메인을 연결한 뒤에 끈다.

## 3. 남은 API는 작게 돌려주고 캐시한다

`/api/`로 남긴 것도 같은 응답을 여러 명이 받는다면 캐시할 수 있다. Workers Cache를 켜고(`"cache": { "enabled": true }`) 응답에 `Cache-Control`을 붙이면, 캐시에 있는 동안은 Worker 코드가 돌지 않고 Supabase도 부르지 않는다.

```ts
return Response.json(items, {
	headers: { 'Cache-Control': 'public, max-age=300' },
});
```

다만 두 가지를 알고 써야 한다.

- **요청 수는 줄지 않는다.** 캐시에서 나간 응답도 Worker 요청 한 번으로 센다. 줄어드는 건 CPU 시간과 Supabase egress다.
- **정적 파일 요청도 세기 시작한다.** 문서에 따르면 Workers Cache를 켠 Worker에서는 캐시에서 나간 정적 파일도 요청으로 센다. 페이지는 정적 파일로, API는 캐시를 켠 별도 Worker로 나누는 편이 안전하다.

로그인한 사용자마다 다른 응답에는 `public`을 붙이면 안 된다. 다른 사람의 데이터가 나갈 수 있다.

Supabase 쪽에서는 `select('*')` 대신 필요한 컬럼만 고르고, 목록에는 꼭 `.range()`나 `.limit()`을 붙인다. 200KB 응답을 20KB로 줄이면 같은 5GB로 열 배를 버틴다.

그리고 **앞에 Cloudflare를 둬도 Supabase가 보호되는 건 아니다.** 브라우저에서 `supabase-js`로 직접 부르면 요청은 Cloudflare를 거치지 않고 `*.supabase.co`로 바로 간다. 프로젝트 주소와 공개 키는 자바스크립트 안에 들어 있어서 누구나 볼 수 있다. 공개 데이터는 정적 페이지나 Worker를 거쳐 내보내고, 테이블은 RLS와 권한(grant)으로 닫아 둔다.

## 4. robots.txt로 크롤링할 곳을 줄인다

여기부터가 봇을 막는 이야기다. robots.txt는 예의 바른 봇에게 하는 부탁이다.

```text
User-agent: *
Disallow: /api/
Disallow: /search
Disallow: /*?sort=
Disallow: /*?filter=

User-agent: Bytespider
Disallow: /

Sitemap: https://example.com/sitemap.xml
```

- **조합으로 늘어나는 주소를 막는다.** 정렬, 필터, 검색 결과는 내용은 비슷한데 주소만 끝없이 늘어난다. 봇은 그 링크를 하나하나 따라간다.
- **본문을 그리는 데 필요한 API는 막지 않는다.** `/api/`를 막으면 Googlebot도 그 데이터를 못 읽는다. 본문이 이미 정적 HTML에 들어 있을 때만 막아도 된다.
- **`Crawl-delay`는 Google에 통하지 않는다.** Google이 읽는 필드는 `user-agent`, `allow`, `disallow`, `sitemap` 네 개다.
- **AI 봇은 용도가 나뉜다.** OpenAI를 예로 들면 `GPTBot`은 학습, `OAI-SearchBot`은 ChatGPT 검색용이고 서로 따로 설정할 수 있다. 학습만 막고 검색에는 남을 수 있다. `ChatGPT-User`는 사용자가 시켜서 오는 요청이라 robots.txt가 적용되지 않을 수 있다.

급하게 Googlebot을 늦춰야 하면 `429`나 `503`을 잠깐 돌려주면 된다. Google은 길어야 하루 이틀만 쓰라고 한다. 며칠씩 계속되면 색인에서 빠질 수 있다.

## 5. 말을 안 듣는 봇은 WAF에서 막는다

robots.txt를 지키지 않는 봇은 Worker에 닿기 전에 막아야 한다. **WAF에서 막힌 요청은 Worker 호출 수에 들어가지 않는다.** Worker 코드 안에서 User-Agent를 보고 403을 돌려주는 방식은 이미 요청 한 번을 쓴 뒤라 한도에는 도움이 안 된다.

무료 요금제에서 쓸 수 있는 것은 이렇다.

| 기능 | 무료 요금제 |
| --- | --- |
| 커스텀 규칙 | 5개, 정규식은 안 됨 |
| 속도 제한 규칙 | 1개. IP 기준, 10초 단위로 세고 10초 동안 막음 |
| AI 크롤러 정책 | 검색(Search), 에이전트(Agent), 학습(Training)을 따로 허용·차단 |
| Bot Fight Mode | 켜고 끄기만 됨 |

커스텀 규칙 하나에는 취약점 스캔을 모아서 막는다. 내 서비스가 PHP를 쓰지 않으면 `.php` 요청은 전부 봇이다.

```text
(http.request.uri.path contains ".php")
or (http.request.uri.path contains "/.env")
or (http.request.uri.path contains "/.git")
or (http.user_agent contains "Bytespider")
```

하나뿐인 속도 제한 규칙은 API에 쓴다. `cf.client.bot`은 Cloudflare가 확인한 정상 봇(Googlebot, Bingbot 등)이면 참이다.

```text
starts_with(http.request.uri.path, "/api/") and not cf.client.bot
```

User-Agent는 누구나 꾸며 쓸 수 있다. 그래서 "Googlebot이면 통과" 같은 규칙은 User-Agent 문자열이 아니라 `cf.client.bot`으로 만든다.

켜기 전에 확인할 것도 있다.

- **AI 크롤러 정책에서 학습을 차단하면, 검색과 학습을 겸하는 크롤러도 같이 막힌다.** 검색에 영향이 없는지 보고 켠다. 기본값은 올해 바뀐 적이 있으니 대시보드(Security → Settings)에서 지금 값을 직접 확인하는 게 확실하다.
- **Bot Fight Mode는 예외를 둘 수 없다.** 도메인 전체에 걸리고, 커스텀 규칙으로 건너뛸 수도 없다. 모바일 앱이나 외부 서비스의 웹훅이 내 API를 부른다면 그쪽이 막힐 수 있다.

## 배포 전에 확인할 것

- [ ] 로그인 없이 보는 페이지를 열 때 Supabase 요청이 나가지 않는다 (개발자 도구의 네트워크 탭)
- [ ] `run_worker_first`가 `true`가 아니라 필요한 경로만 적은 배열이다
- [ ] `curl`로 없는 주소를 불렀을 때 Worker 로그가 남지 않는다
- [ ] API 응답에 필요한 컬럼만 있고, 행 수 제한이 있다
- [ ] robots.txt에 정렬·필터·검색 주소가 막혀 있다
- [ ] `workers.dev` 주소가 꺼져 있다

세 번째는 `npx wrangler tail`을 켜 두고 다른 터미널에서 부르면 된다. `curl`은 `Sec-Fetch-Mode`를 보내지 않으니 봇과 같은 조건이다.

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://example.com/no-such-page
```

검색 엔진에 등록한 뒤 며칠은 Cloudflare의 Workers 요청 수와 Supabase의 Usage 화면을 보는 게 좋다. 사용자가 그대로인데 숫자만 오르면 봇이다.

## 정리

- 검색에 등록하면 봇이 온다. 막을 일이라기보다 처음부터 계산에 넣을 일이다.
- 공개 페이지를 정적으로 만들면 봇이 얼마나 오든 한도와 상관이 없어진다. 나머지는 이걸 보완하는 방법이다.
- Workers는 정적 파일이 없는 주소에서 Worker를 실행한다. 브라우저로는 안 보이고 봇에게만 일어나니, `run_worker_first`에 경로를 적어 막는다.
- robots.txt는 부탁이고 WAF는 차단이다. Worker 안에서 막으면 이미 한도를 쓴 뒤다.

## 참고

- [Cloudflare Workers – 요금](https://developers.cloudflare.com/workers/platform/pricing/)
- [Cloudflare Workers – 한도](https://developers.cloudflare.com/workers/platform/limits/)
- [Cloudflare Workers – 정적 파일의 요금과 제한](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Cloudflare Workers – SPA 라우팅과 run_worker_first](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)
- [Cloudflare Workers – Workers Cache](https://developers.cloudflare.com/workers/cache/)
- [Cloudflare Workers – 지표(WAF로 막힌 요청 제외)](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/)
- [Cloudflare WAF – 커스텀 규칙](https://developers.cloudflare.com/waf/custom-rules/)
- [Cloudflare WAF – 속도 제한 규칙](https://developers.cloudflare.com/waf/rate-limiting-rules/)
- [Cloudflare – AI 크롤러와 에이전트 접근 정책](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/)
- [Cloudflare – Bot Fight Mode](https://developers.cloudflare.com/bots/get-started/bot-fight-mode/)
- [Supabase – Egress 사용량 관리](https://supabase.com/docs/guides/platform/manage-your-usage/egress)
- [Supabase – 결제 FAQ(Fair Use Policy)](https://supabase.com/docs/guides/platform/billing-faq)
- [Google – robots.txt 사양](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec)
- [Google – 크롤링 속도 줄이기](https://developers.google.com/crawling/docs/crawlers-fetchers/reduce-crawl-rate)
- [OpenAI – 크롤러 개요](https://developers.openai.com/docs/gptbot)
