---
title: 사내용 페이지를 밖에서 보여 줘야 할 때 – IP 제한과 기본 인증 대신 회사 구글 계정 로그인
description: 사무실 IP에서만 열리는 데모 페이지를 고객사에서 보여 줘야 하는데, 핫스팟이나 고객사 와이파이는 IP가 계속 바뀐다. 프로젝트마다 기본 인증 아이디와 비밀번호를 만들어 관리하는 대신, nginx와 oauth2-proxy로 회사 도메인 구글 계정 로그인을 앞에 세웠다. 앱은 고치지 않았다.
pubDate: 2026-12-28
tags: [nginx, oauth2-proxy, google-cloud, oauth, security]
---

회사에서 만든 데모 페이지나 내부용 페이지는 보통 사무실에서만 열리게 해 둔다. 허용한 IP 주소가 아니면 막는 방식이다. 사무실 안에서는 로그인도 필요 없고 편하다.

문제는 이 페이지를 밖에서 보여 줘야 할 때다. 고객사 회의실에서는 휴대폰 핫스팟이나 고객사 와이파이를 쓴다. 어떤 IP로 나갈지 미리 알 수 없고, 같은 핫스팟도 다시 연결하면 주소가 바뀌곤 한다. 미팅 직전에 "지금 제 IP가 이건데 열어 주세요"라는 연락을 받고 허용 목록에 한 줄을 더하는 일이 생긴다. 그렇게 더한 주소는 나중에 누구 것인지 알기 어렵다.

그래서 **회사 구글 계정으로 로그인하면 어디서든 열리는** 방식으로 바꿨다. 앱 코드는 고치지 않았다.

## 전에는 기본 인증을 썼다

IP로 막기 어려운 페이지에는 웹 서버의 기본 인증(Basic authentication)을 걸곤 했다. 브라우저가 아이디와 비밀번호를 묻는 작은 창을 띄우는 그 방식이다. 설정은 몇 줄이면 끝난다.

번거로운 건 그 뒤다. 프로젝트마다 다른 아이디와 비밀번호를 만들다 보니 관리할 것이 계속 늘었다.

| | IP 제한 | 기본 인증 | 회사 구글 로그인 |
|---|---|---|---|
| 밖에서 접속 | IP가 바뀔 때마다 추가 | 됨 | 됨 |
| 따로 관리할 계정 | 없음 | 프로젝트마다 | 없음 |
| 누가 들어왔는지 | IP만 보임 | 공용 계정이면 모름 | 이메일로 구분됨 |
| 퇴사자 | 해당 없음 | 비밀번호를 바꿔야 함 | 회사 계정을 막으면 새로 로그인 못 함 |
| 2단계 인증 | 없음 | 없음 | 회사 구글 계정 설정을 따름 |

회사 사람은 이미 모두 회사 구글 계정을 갖고 있다. 새 계정을 만들 게 아니라 그걸 쓰면 된다.

## 구조: 앱 앞에 oauth2-proxy를 세운다

[oauth2-proxy](https://github.com/oauth2-proxy/oauth2-proxy)는 로그인만 맡아 주는 오픈 소스 프록시다. 로그인하지 않은 요청은 구글 로그인 화면으로 보내고, 로그인한 요청만 뒤에 있는 앱으로 넘긴다.

```text
브라우저 ──▶ nginx ──▶ oauth2-proxy (127.0.0.1:4180) ──▶ 앱 (127.0.0.1:8080)
                          │
                          └─ 로그인 안 했으면 구글 로그인으로
```

앱은 로그인이 있는지도 모른다. 남이 만든 앱이나 배포 파일을 고칠 수 없는 데모에도 그대로 쓸 수 있다는 점이 가장 좋았다.

## 1. Google Cloud에서 OAuth 클라이언트 만들기

Google Cloud 콘솔에서 할 일은 세 가지다.

1. 프로젝트를 만들고 OAuth 동의 화면에서 사용자 유형을 **내부(Internal)** 로 고른다.
2. 사용자 인증 정보에서 **OAuth 클라이언트 ID**를 만든다. 유형은 "웹 애플리케이션"이다.
3. **승인된 리디렉션 URI**에 `https://demo.example.com/oauth2/callback`을 넣는다.

내부로 두면 같은 Google Cloud 조직에 속한 계정만 로그인할 수 있다. 외부 계정은 구글 쪽에서 먼저 막힌다. 내부를 고르려면 프로젝트가 회사 조직 아래에 있어야 하니, 개인 계정이 아니라 회사 계정으로 만들어야 한다.

리디렉션 URI는 글자 하나까지 같아야 한다. `http`와 `https`가 다르거나 끝에 `/`가 더 붙으면 `redirect_uri_mismatch` 오류가 난다.

## 2. oauth2-proxy 설정

```ini
# /etc/oauth2-proxy/oauth2-proxy.cfg
provider = "google"
http_address = "127.0.0.1:4180"
upstreams = ["http://127.0.0.1:8080/"]
redirect_url = "https://demo.example.com/oauth2/callback"

email_domains = ["example.com"]
scope = "openid email"

reverse_proxy = true
trusted_proxy_ips = ["127.0.0.1/32"]
skip_provider_button = true
pass_basic_auth = false
pass_user_headers = false

cookie_name = "__Host-demo"
cookie_secure = true
cookie_httponly = true
cookie_samesite = "lax"
cookie_expire = "12h"
```

몇 가지만 짚어 둔다.

- **`email_domains`**: 회사 도메인만 적는다. 예제에서 흔히 보이는 `"*"`는 모든 이메일을 허용한다는 뜻이다. 동의 화면이 "내부"여도 여기서 한 번 더 막는다. 둘 중 하나를 잘못 바꿔도 다른 하나가 남는다.
- **`scope`**: 이메일만 확인하면 되니 `openid email`만 요청한다.
- **`http_address`**: `127.0.0.1`에만 연다. 뒤에 있는 앱도 마찬가지다. 앱 포트가 밖에 열려 있으면 로그인을 건너뛰고 바로 들어갈 수 있다.
- **`trusted_proxy_ips`**: `reverse_proxy`를 켜면 `X-Forwarded-*` 헤더를 믿는데, 이 값을 비워 두면 누가 보낸 헤더든 믿는다. 앞에 있는 nginx만 적는다.
- **`skip_provider_button`**: "Google로 로그인" 버튼만 있는 중간 화면을 건너뛴다.
- **`cookie_expire`**: 기본값은 7일(168시간)이다. 데모용이라 하루 일과 정도인 12시간으로 줄였다.

클라이언트 ID, 보안 비밀번호, 쿠키 서명 키는 설정 파일에 쓰지 않고 환경 변수로 넘긴다.

```bash
OAUTH2_PROXY_CLIENT_ID=...
OAUTH2_PROXY_CLIENT_SECRET=...
OAUTH2_PROXY_COOKIE_SECRET=...   # openssl rand -hex 16
```

이 값들은 채팅이나 저장소를 거치지 않게 했다. 비밀 값 저장소에 넣고 시작할 때 읽거나, 서버에서 직접 입력받아 oauth2-proxy만 쓰는 파일에 저장한다.

## 3. nginx 연결하기

### 방법 A: 요청을 통째로 넘긴다

앱이 단순하면 nginx가 oauth2-proxy로 넘기기만 하면 된다. 원래 앱을 가리키던 `proxy_pass`의 포트만 바꾼 셈이다.

```nginx
location / {
    proxy_pass http://127.0.0.1:4180;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto https;
    # 웹소켓을 쓰는 앱이면
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";

    # 로그인 쿠키가 커서 기본 버퍼로는 모자랄 수 있다
    proxy_buffer_size 16k;
    proxy_buffers 8 16k;
}
```

### 방법 B: nginx가 물어보기만 한다 (auth_request)

다른 데모는 화면과 API가 섞여 있고 큰 파일도 주고받았다. 여기서는 nginx의 `auth_request`를 썼다. nginx가 요청마다 oauth2-proxy에 "이 사람 로그인했나?"만 묻고, 앱에는 nginx가 직접 연결한다. 이때 oauth2-proxy는 앱으로 넘길 일이 없으니 `upstreams = ["static://202"]`로 둔다.

```nginx
location /oauth2/ {
    auth_request off;
    proxy_pass http://127.0.0.1:4180;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Auth-Request-Redirect $request_uri;
}
location = /oauth2/auth {
    internal;
    auth_request off;
    proxy_pass http://127.0.0.1:4180;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header Content-Length "";
    proxy_pass_request_body off;
}

# 나머지는 모두 로그인이 필요하다
auth_request /oauth2/auth;

location /api/ {
    proxy_pass http://127.0.0.1:8080;      # 로그인 안 했으면 그냥 401
}
location / {
    error_page 401 = /oauth2/sign_in;      # 로그인 안 했으면 구글로
    proxy_pass http://127.0.0.1:8080;
}
```

화면과 API를 나눈 이유가 있다. 로그인이 풀린 상태에서 API 호출까지 구글 로그인 화면으로 보내면, 자바스크립트는 JSON을 기다리다가 엉뚱한 응답을 받는다. API에는 401을 그대로 돌려주는 편이 낫다.

`auth_request`는 `location`마다 거는 대신 `server` 전체에 걸고 `/oauth2/`만 뺐다. 나중에 경로를 추가하면서 깜빡해도 잠긴 채로 남는다.

## 열기 전에 확인한 것

IP 제한은 로그인이 제대로 막는지 본 **다음에** 풀었다. 순서가 바뀌면 그 사이에 누구나 들어올 수 있다.

```bash
# 화면: 302, accounts.google.com 으로
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://demo.example.com/

# API (방법 B): 401
curl -s -o /dev/null -w '%{http_code}\n' https://demo.example.com/api/health
```

- 로그인하지 않으면 어떤 경로로 들어가도 앱 화면이 나오지 않는지
- `/oauth2/../admin/`처럼 경로를 꼬아도 막히는지
- 웹소켓을 쓰는 앱이면, 로그인 없이 웹소켓만 바로 연결되지 않는지 (`101`이 나오면 안 된다)
- 서버의 앱 포트로 밖에서 바로 접속되지 않는지
- 허용 목록에 없던 네트워크(핫스팟)에서 회사 계정으로 로그인되는지

컨테이너로 도는 앱은 마지막에서 두 번째를 특히 조심해야 한다. Docker는 포트를 공개하면 방화벽 규칙을 스스로 추가해서, 호스트에서 막았다고 생각한 포트가 열려 있을 수 있다. 앱을 `127.0.0.1`에만 공개하고, `DOCKER-USER` 체인에서 바깥에서 오는 접속을 한 번 더 막았다.

## 서버가 없는 페이지는 다르게 해야 한다

CDN으로만 내보내는 정적 페이지에는 nginx도 oauth2-proxy도 둘 곳이 없다. 내부 현황판이 그런 경우라, 같은 흐름을 CDN에서 처리하는 방식으로 준비하고 있다. CDN에서 실행되는 함수가 로그인 쿠키를 확인하고, 구글 로그인과 쿠키 발급은 작은 서버리스 함수가 맡는다. 여기는 사무실에서 늘 켜 두는 화면이라 사무실 IP는 로그인 없이 통과시키고, 밖에서 올 때만 로그인을 묻게 할 생각이다.

## 한계

- **고객이 직접 로그인할 수는 없다.** 우리 직원이 자기 노트북으로 보여 주는 용도다. 고객에게 주소를 넘겨 직접 써 보게 하려면 다른 방법이 필요하다.
- **회사 계정이면 누구나 들어온다.** 특정 팀만 봐야 한다면 구글 그룹으로 제한하는 설정을 더해야 한다.
- **퇴사 처리가 바로 반영되지는 않는다.** 이미 로그인한 쿠키는 만료될 때까지 살아 있다. 12시간으로 줄인 이유 중 하나다.
- **잠금이 로그인 하나뿐이다.** IP 제한까지 풀었으니 oauth2-proxy를 최신으로 유지해야 하고, 되돌릴 때는 IP 제한을 먼저 걸고 나서 로그인을 꺼야 한다.

## 정리

- 밖에서 보여 줄 일이 있는 사내 페이지에는 IP 제한보다 로그인이 맞다. 핫스팟과 고객사 와이파이의 IP는 미리 알 수 없다.
- 프로젝트마다 아이디와 비밀번호를 만드는 대신, 이미 있는 회사 구글 계정을 쓰면 관리할 것이 없어진다.
- oauth2-proxy를 앞에 두면 앱을 고치지 않아도 된다.
- OAuth 동의 화면은 "내부"로, `email_domains`는 회사 도메인으로. 두 군데서 막는다.
- 새 페이지를 추가할 때 할 일은 리디렉션 URI 한 줄과 프록시 설정뿐이다. 지금은 사이트마다 OAuth 클라이언트를 따로 만들었는데, 사내용은 하나로 합치고 URI만 추가할 계획이다.

## 참고

- [oauth2-proxy – Google provider](https://oauth2-proxy.github.io/oauth2-proxy/configuration/providers/google)
- [oauth2-proxy – nginx 연동](https://oauth2-proxy.github.io/oauth2-proxy/configuration/integrations/nginx)
- [oauth2-proxy – 설정 항목](https://oauth2-proxy.github.io/oauth2-proxy/configuration/overview)
- [Google Cloud – 앱 사용자 유형(내부/외부)](https://support.google.com/cloud/answer/15549945)
- [nginx – ngx_http_auth_request_module](https://nginx.org/en/docs/http/ngx_http_auth_request_module.html)
