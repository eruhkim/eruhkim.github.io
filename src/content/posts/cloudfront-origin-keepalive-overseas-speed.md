---
title: CloudFront 원본 연결 유지를 5초에서 60초로 늘렸더니 미국에서 클릭이 3배 빨라졌다
description: 서울 원본 앞에 CloudFront를 두었는데, 미국에서 10초 간격으로 클릭하면 기존 서버와 거의 같은 속도였다. 엣지와 서울 사이의 연결이 5초만 유지되어 클릭마다 태평양을 건너 TLS를 새로 맺고 있었다. keepalive timeout을 60초로 늘리고 다시 잰 기록.
pubDate: 2026-12-14
tags: [aws, cloudfront, cdk, network]
draft: true
---

<!-- 초안 메모
- 측정 스크립트 원본은 저장소에 없다. 본문의 curl 명령은 "이런 식으로 쟀다"는 예시로 썼다. 실제로 쓴 명령(반복 횟수, 10초 간격 클릭을 어떻게 흉내 냈는지: curl 한 번에 URL 여러 개 + 사이에 sleep인지, 파이썬 스크립트인지)으로 바꿀 것.
- 표의 "베타 첫 응답 (60초 뒤 다시 잼)" 줄은 런북 원문이 짧아서, "60초로 바꾼 뒤 빈 연결 첫 응답을 다시 잰 값"으로 해석했다. 맞는지 확인.
- 런북에는 "60초 넘게 쉬었다 누르면 다시 5초 때와 같음"이라고만 있고 그 경우의 숫자 줄은 없다. 본문에서도 숫자 없이 썼다. 따로 잰 값이 있으면 넣기.
- 한국 칸은 60초로 바꾼 뒤 다시 재지 않았다(런북 표에서 빈칸). 그대로 "재지 않음"으로 둠.
- 기존 서버 이름, 베타 주소, 계정·배포 ID·원본 호스트 이름은 뺐다. 사이트 이름과 도메인도 뺐다. 본문에서는 "내가 관리하고 있는 사이트"라고만 부른다.
- "쿼터 증가 없이 60초가 최대", "AL2023 nginx.conf의 keepalive_timeout 65"는 커밋 주석에 적힌 내용을 옮겼다. 발행 전에 문서·서버 설정으로 한 번 더 확인.
- 측정은 CloudShell(us-west-2, us-east-1)에서 한 것이라 실제 미국 가정 회선과는 다를 수 있다. 본문에 한 줄로 적어 둠.
- 저장소에서 직접 확인하지 못하고 추론으로 쓴 문장 세 개: (1) "페이지 HTML은 캐시하지 않는다"(app_stack.py 주석에는 스킨 파일만 캐시한다고 되어 있음), (2) "캐시하지 않는 HTML은 CloudFront 자동 압축 대상이 아니다", (3) "같은 엣지 로케이션을 쓰는 다른 사용자 요청도 이 연결을 다시 쓸 수 있다". 맞는지 확인하거나 빼기.
- 덤(gzip, PR #141)은 keepalive와 별개 변경이다. 글이 길면 빼도 됨.
-->

내가 관리하고 있는 사이트를 오래된 서버에서 AWS 서울 리전으로 옮기고 있다. 사용자 중에는 미국에 사는 사람이 적지 않아서, 새 구성에서는 서버 앞에 CloudFront를 두었다. 정식 전환 전에 베타 주소를 열어 두고, 해외에서 얼마나 빨라졌는지 기존 서버와 비교해 기록하기로 했다.

처음 잰 숫자는 기대한 대로였다. 그런데 "실제로 사람이 클릭하는 것처럼" 10초 간격으로 다시 재 보니, 미국 동부에서 CloudFront를 거친 베타가 기존 서버와 거의 같은 속도였다. 원인은 CloudFront 엣지와 서울 원본 사이의 연결이 기본 5초만 유지된다는 것이었다.

## 구성

```text
미국 사용자 ──(TLS)──> CloudFront 엣지(미국) ──(TLS, 태평양 건너)──> 서울 EC2 (nginx → Django)
```

- 원본은 서울의 EC2 한 대다. 호스트의 nginx가 CloudFront 요청을 받아 애플리케이션으로 넘긴다.
- CloudFront에서 원본까지도 HTTPS다. 그래서 엣지가 원본과 연결을 새로 맺을 때마다 TCP 핸드셰이크와 TLS 핸드셰이크를 태평양 너머로 주고받아야 한다.
- 페이지 HTML은 로그인한 사용자마다 다르기 때문에 캐시하지 않는다. 페이지를 누를 때마다 요청이 서울까지 간다. 캐시하는 건 스킨의 css/js/이미지 정도다.

마지막 항목이 중요하다. 캐시가 안 되는 요청에서 CloudFront가 해 주는 일은, 사용자 가까운 엣지에서 TLS를 끝내고 엣지와 원본 사이의 **이미 열려 있는 연결**로 요청을 흘려 보내는 것이다. 그 연결이 열려 있지 않으면 이득이 크게 줄어든다.

## 원본 keepalive timeout이란

CloudFront는 원본과 맺은 연결을 요청 하나로 끝내지 않고 열어 둔 채 다음 요청에 다시 쓴다(persistent connection). **origin keep-alive timeout**은 이 연결이 아무 요청 없이 놀고 있을 때 얼마 동안 열어 둘지를 정하는 값이다.

- 기본값은 **5초**다.
- 사용자 지정 원본(custom origin)에서만 설정할 수 있고, 별도 쿼터 증가 없이 최대 **60초**까지 늘릴 수 있다.
- 원본 서버 쪽의 유휴 연결 유지 시간이 이 값보다 짧으면 원본이 먼저 연결을 끊으므로, 원본 쪽 설정이 더 길어야 의미가 있다.

5초면 페이지를 연달아 빠르게 누를 때는 연결이 살아 있다. 하지만 사람은 글을 읽고 나서 다음 글을 누른다. 10초만 지나도 엣지와 서울 사이 연결은 이미 닫혀 있고, 다음 클릭에서 엣지는 서울과 TCP·TLS를 처음부터 다시 맺는다. 서울에서 가까운 사용자에게는 몇 ms 차이지만, 미국 동부에서는 왕복 한 번이 백몇십 ms라 핸드셰이크 몇 번이면 그대로 수백 ms가 된다.

## 어떻게 쟀나

`curl`의 `time_starttransfer`(요청을 시작해서 응답 첫 바이트를 받을 때까지 걸린 시간)를 여러 번 재서 중앙값을 봤다.

- 한국: 개발 PC
- 미국 서부·동부: AWS CloudShell을 `us-west-2`, `us-east-1`에서 열어서 실행

두 가지 상황을 쟀다.

1. **빈 연결에서 첫 응답**: 매번 새 연결로 한 번 요청. 사용자-엣지 사이 TLS까지 포함된다.
2. **10초 간격 클릭**: 사용자 쪽 연결은 유지한 채 10초마다 요청. 브라우저에서 글을 읽고 다음 글을 누르는 상황을 흉내 낸 것이다.

빈 연결 첫 응답은 이런 식으로 잰다.

```bash
# 예시: 같은 주소를 여러 번 재서 time_starttransfer 중앙값을 본다
for i in $(seq 1 10); do
  curl -s -o /dev/null -w '%{time_starttransfer}\n' https://beta.example.org/
done | sort -n
```

CloudShell은 AWS 리전 안에서 돌기 때문에 실제 미국 가정 회선과는 사용자-엣지 구간이 다르다. 다만 이번에 보려는 건 엣지-서울 구간의 차이라서, 같은 조건에서 앞뒤를 비교하는 데는 충분하다고 봤다.

## 처음 잰 값: 10초 간격이면 기존 서버와 비슷했다

2026-11-30에 잰 값이다. 단위는 ms, 중앙값이다.

| | 한국 | 미국 서부 | 미국 동부 |
|---|---|---|---|
| 기존 서버, 빈 연결 첫 응답 | 24~26 | 429~436 | 576~579 |
| 베타(CloudFront), 빈 연결 첫 응답 | 28~36 | 151~153 | 205~206 |
| 기존 서버, 10초 간격 클릭 | 25~36 | 373~437 | 565~573 |
| 베타, 10초 간격 클릭 (원본 연결 유지 5초) | 14~18 | 340~359 | 529~540 |

첫 두 줄만 보면 CloudFront가 미국에서 확실히 빠르다. 동부 기준 576ms가 205ms가 됐다.

그런데 10초 간격 클릭에서는 베타가 동부 529~540ms로, 기존 서버(565~573ms)와 별 차이가 없었다. 브라우저와 엣지 사이 연결은 계속 살아 있는데도 그렇다. 엣지와 서울 사이 연결이 5초 뒤에 닫혀서, 10초 뒤 클릭마다 엣지가 서울과 TLS를 새로 맺고 있었기 때문이다. 기존 서버도 Apache `KeepAliveTimeout`이 5초라 10초 간격이면 클릭마다 새 연결이었다. 결국 둘 다 "클릭마다 태평양을 건너 핸드셰이크"를 하고 있었던 셈이다.

반대로 한국에서는 10초 간격 쪽이 오히려 빨랐다(14~18ms). 브라우저-엣지 연결을 다시 쓰고, 엣지와 서울 원본 사이는 거리가 짧아 새로 연결해도 비용이 작기 때문이다.

## 바꾼 것: keepalive_timeout 60초

인프라는 CDK(Python)로 관리한다. 원본 정의에 한 줄을 더했다.

```python
origin = origins.HttpOrigin(
    "origin.example.org",              # 실제 원본 호스트 이름 대신 자리표시
    protocol_policy=cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
    https_port=443,
    custom_headers={"X-Origin-Verify": origin_secret},
    read_timeout=Duration.seconds(60),
    # 엣지-서울 연결을 클릭 사이에도 유지한다. 기본 5초면 거의 클릭마다
    # 태평양을 건너 TLS를 새로 맺는다. 60초는 쿼터 증가 없이 쓸 수 있는 최대값.
    keepalive_timeout=Duration.seconds(60),
)
```

원본 쪽 nginx는 Amazon Linux 2023 기본 `nginx.conf`에 `keepalive_timeout 65`가 들어 있어서 따로 손대지 않았다. CloudFront가 60초 동안 열어 두려는 연결을 nginx가 먼저 끊지 않는다.

```nginx
# AL2023 기본 nginx.conf (http 블록)
keepalive_timeout   65;
```

이 값이 CloudFront 쪽보다 짧았다면 nginx 쪽도 같이 늘려야 했을 것이다.

## 바꾼 뒤 다시 잰 값

같은 날 배포한 뒤 같은 방법으로 다시 쟀다.

| | 미국 서부 | 미국 동부 |
|---|---|---|
| 기존 서버, 10초 간격 클릭 | 373~437 | 565~573 |
| 베타, 10초 간격 클릭 (원본 연결 유지 5초) | 340~359 | 529~540 |
| 베타, 10초 간격 클릭 (원본 연결 유지 **60초**) | **126~129** | **181~183** |
| 베타, 빈 연결 첫 응답 (60초로 바꾼 뒤) | 148 | 192~195 |

10초 간격 클릭이 동부에서 530ms 안팎에서 182ms 안팎으로, 서부에서 350ms 안팎에서 128ms 안팎으로 줄었다. 기존 서버와 비교하면 미국에서 클릭 한 번이 약 1/3이 됐다(동부 565 → 182ms, 서부 약 400 → 128ms).

10초 간격 클릭이 빈 연결 첫 응답보다도 빠르다. 이제는 브라우저-엣지 연결과 엣지-서울 연결이 모두 살아 있어서, 요청이 핸드셰이크 없이 바로 서울까지 가기 때문이다. 빈 연결 첫 응답은 사용자-엣지 TLS를 새로 맺는 몫이 더해진다.

60초를 넘게 쉬었다가 누르면 엣지-서울 연결이 다시 닫혀 있으므로 5초일 때와 같은 속도로 돌아간다. 글 하나를 1분 넘게 읽는 경우가 이에 해당한다. 그래도 목록을 훑으며 몇 개씩 이어서 누르는 대부분의 클릭은 이 안에 들어온다.

엣지의 연결은 엣지 서버 단위로 유지되기 때문에, 같은 엣지 로케이션을 쓰는 다른 사용자의 요청도 이 연결을 다시 쓸 수 있다. 미국 사용자가 늘수록 연결이 식어 있을 확률은 더 줄어들 것이다.

## 덤: gzip은 원본 nginx에서

CloudFront 앞단으로 옮기면서 같이 챙긴 것이 하나 있다. 기존 서버는 Apache `mod_deflate`로 HTML을 압축해 보냈는데, AL2023 기본 nginx 설정에는 gzip이 꺼져 있다. 캐시하지 않는 HTML은 CloudFront의 자동 압축 대상이 아니므로 원본 nginx에서 켰다.

```nginx
gzip              on;
gzip_proxied      any;
gzip_vary         on;
gzip_comp_level   5;
gzip_min_length   512;
gzip_types        text/css text/plain text/xml text/javascript application/javascript
                  application/json application/xml application/rss+xml application/atom+xml
                  image/svg+xml;
```

`gzip_proxied any`가 필요하다. CloudFront를 거친 요청에는 `Via` 헤더가 붙는데, nginx는 기본(`gzip_proxied off`)으로 프록시를 거친 요청에는 압축하지 않는다. 이걸 빼면 설정을 켜 두고도 실제로는 압축이 안 된다.

## 마치며

- CloudFront를 앞에 두었다고 해서 캐시하지 않는 요청이 저절로 빨라지는 건 아니다. 빨라지는 이유의 큰 부분은 엣지와 원본 사이에 **미리 열려 있는 연결**이고, 그 연결은 기본 5초만 유지된다.
- 원본이 멀리 있고 사용자가 띄엄띄엄 클릭하는 사이트라면 origin keep-alive timeout을 늘려 볼 만하다. 바꾸는 건 설정 한 줄이고, 원본 서버의 유휴 연결 유지 시간이 그보다 길기만 하면 된다.
- 측정은 "빈 연결 첫 응답"만 보면 놓친다. 이번에도 첫 응답만 쟀다면 CloudFront가 충분히 빠르다고 보고 넘어갔을 것이다. 실제 사용 간격(이번에는 10초)을 흉내 낸 측정을 같이 해야 연결 유지 문제가 보인다.

## 참고

- [Values that you specify when you create or update a distribution – Origin keep-alive timeout - Amazon CloudFront 개발자 안내서](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DownloadDistValuesOrigin.html)
- [Request and response behavior for custom origins - Amazon CloudFront 개발자 안내서](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html)
- [Quotas - Amazon CloudFront 개발자 안내서](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html)
- [HttpOrigin - AWS CDK API Reference](https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_cloudfront_origins.HttpOrigin.html)
- [ngx_http_gzip_module - nginx 문서](https://nginx.org/en/docs/http/ngx_http_gzip_module.html)
