---
title: 내가 운영하는 사이트에 2단계 인증 넣기 – 운영자부터, 플래그 하나로 전체 회원까지
description: 내가 운영하는 오래된 사이트를 Django로 옮기면서 2단계 인증(TOTP, 패스키, 복구 코드)을 운영자에게 먼저 넣고, 설정값 하나로 베타의 전체 회원에게 열었다. 그 과정에서 DB 권한을 엉뚱한 계정에 준 실수와, 틀린 코드를 운영자별로 세도록 바꾼 이유를 정리했다.
pubDate: 2026-12-18
tags: [security, 2fa, totp, passkey, django]
draft: true
---

내가 운영하는 사이트는 오래전부터 Perl CGI로 돌았다. 이것을 Python(Django)으로 옮기고 있는데, 옮기는 김에 원래 없던 기능을 하나 넣었다. **2단계 인증**이다.

순서는 이렇게 잡았다.

1. 운영자(관리 권한이 있는 몇 명)만 등록할 수 있게 먼저 넣는다.
2. 운영하면서 실수와 빈틈을 고친다.
3. 설정값 하나로 전체 회원에게 연다. 우선 베타에서만 켠다.

AWS 계정에서는 [IAM 그룹에 MFA를 강제](/posts/iam-mfa-enforce-bool-vs-boolifexists/)하는 쪽이었다면, 이번에는 반대로 MFA를 **받는 서비스**를 직접 만드는 쪽이다.

## 무엇을 넣었나

등록할 수 있는 방식은 세 가지다.

| 방식 | 내용 |
|---|---|
| 인증 앱(TOTP) | RFC 6238, SHA-1, 6자리, 30초. Google Authenticator, Apple 암호 앱 등 |
| 패스키 | WebAuthn. 사용자 확인(지문·얼굴·PIN) 필수 |
| 복구 코드 | 처음 등록할 때 10개를 한 번만 보여 줌. 하나에 한 번씩 |

로그인 흐름은 비밀번호 다음에 2단계 화면이 하나 더 붙는 흔한 모양이다. 웹은 6자리 코드, 복구 코드, 패스키 중 하나를 받는다. 모바일 앱의 토큰 발급 API는 TOTP가 있으면 401 `otp_required`, 패스키만 있으면 401 `passkey_required`를 돌려주고, 앱이 코드 칸이나 패스키 버튼을 띄운다.

패스키는 아이디·비밀번호 없이 그것만으로도 로그인된다. 기기(가진 것)와 그 기기를 여는 지문·PIN(나 자신·아는 것)이 이미 두 요소라서다. 그래서 사용자 확인을 `required`로 걸었다.

TOTP 코드를 매번 폰에서 옮겨 적는 게 귀찮다면 [Apple 암호 앱의 인증 코드 자동 완성](/posts/authy-to-apple-passwords-otp/)이 그대로 동작한다. 등록 화면의 QR 코드는 표준 `otpauth://` 주소라 어느 인증 앱이든 읽는다.

## 설계하면서 정한 것

### TOTP 비밀 키는 봉인해서 저장한다

TOTP는 서버도 비밀 키를 알아야 코드를 검증할 수 있다. 비밀번호처럼 해시로 저장할 수가 없다. 그대로 두면 DB 덤프 하나로 모든 회원의 코드를 만들 수 있게 된다.

그래서 Fernet(대칭 암호)으로 봉인해서 넣었다. 키는 별도 설정값에서, 없으면 Django `SECRET_KEY`에서 만든다.

```python
def _fernet():
    key = hashlib.sha256(("site-2fa|" + (settings.SITE_2FA_KEY or settings.SECRET_KEY)).encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))
```

키를 바꾸면 봉인을 풀 수 없으니 등록된 TOTP가 전부 무효가 된다. 이건 일부러 받아들인 비용이다. 코드에서는 풀리지 않으면 "등록 안 된 것"으로 취급하고, 회원이 다시 등록하면 된다.

### 같은 코드는 한 번만 받는다

TOTP 코드는 30초 동안 유효하고, 폰 시계가 어긋날 수 있어 앞뒤 한 칸(±30초)까지 받는다. 그러면 같은 코드가 최대 90초 동안 살아 있다. 어깨 너머로 본 코드나 피싱 사이트가 중계한 코드를 그 안에 한 번 더 쓰는 걸 막으려고, 마지막으로 받은 30초 칸 번호(`last_step`)를 저장해 두고 그보다 큰 칸만 받는다.

```python
cur.execute("UPDATE bw_2fa_totp SET last_step = %s WHERE uid = %s AND last_step < %s",
            [step, uid, step])
return cur.rowcount == 1
```

`UPDATE ... WHERE last_step < %s`의 영향받은 행 수로 판정하니, 같은 코드로 동시에 두 요청이 와도 하나만 통과한다.

운영하면서 이 규칙 때문에 생긴 불편이 하나 있었다. 운영자가 웹과 앱에 30초 안에 같은 코드로 로그인하면, 두 번째는 "코드가 맞지 않습니다"가 뜨고 실패 횟수까지 쌓였다. 코드는 **맞는데 이미 쓴** 경우라 따로 구분해서, "방금 쓴 코드입니다. 새 코드가 나오면 넣어 주세요"를 보여 주고 실패로 세지 않게 했다. 이 분기에 닿는 건 맞는 코드를 가진 사람뿐이라 추측 공격에 도움이 되지 않는다.

### 복구 코드는 해시로, 헷갈리는 글자는 빼고

복구 코드는 TOTP와 달리 서버가 원문을 알 필요가 없으니 SHA-256 해시만 저장한다. 10자리를 `xxxxx-xxxxx`로 나눠 보여 주고, `0/o`, `1/l/i`처럼 손으로 옮길 때 헷갈리는 글자는 아예 쓰지 않는다.

### 비밀번호와 2단계 사이는 테이블 없이

비밀번호는 맞았고 2단계는 아직인 "반쯤 로그인한" 상태를 어디에 둘지가 문제였다. 테이블을 하나 더 만드는 대신 Django `signing`으로 서명한 5분짜리 토큰에 담아 2단계 화면의 hidden 필드로 넘겼다. 위조하면 서명 검증에서, 5분이 지나면 `max_age`에서 걸린다.

### 등록·삭제는 비밀번호를 다시 묻는다

세션 쿠키만 훔친 사람이 자기 패스키를 피해자 계정에 붙이면, 그 뒤로는 비밀번호 없이 들어올 수 있다. 그래서 2단계 수단을 추가하거나 지우는 모든 동작은 비밀번호를 다시 확인한다.

### 폰을 잃으면

복구 코드도 없으면 서버에서 관리 명령 한 줄로 그 회원의 2단계 등록을 모두 지운다(`manage.py reset_2fa <아이디>`). 본인 확인은 사람이 한다.

## DB 권한을 엉뚱한 계정에 줬다

운영자용 2단계 인증을 배포한 날 바로 사고가 하나 났다.

새 사이트는 아직 옛 Perl 사이트와 같은 DB를 쓰면서, 단계적으로 쓰기를 열고 있다. 그래서 서비스용 DB 계정은 대부분 테이블에 읽기만 있고, 필요한 테이블에만 쓰기를 하나씩 준다. 2단계 인증의 테이블 세 개(`bw_2fa_totp`, `bw_2fa_passkey`, `bw_2fa_recovery`)도 마찬가지로 `INSERT, UPDATE, DELETE`를 줘야 했다.

런북의 절차는 "서비스 설정 파일에서 `SITE_DB_USER`를 읽어 그 계정에 권한을 준다"였다.

```bash
DBU=$(grep -oP '^SITE_DB_USER=\K.*' <기본 설정 파일>); echo "$DBU"
```

권한을 주고, `SHOW GRANTS`로 세 줄이 나오는 것까지 확인했다. 그런데 운영자가 인증 앱을 등록하자 500이 났다.

```text
1142 ... command denied to user '<쓰기 단계 계정>'@'localhost' for table 'bw_2fa_totp'
```

서비스는 설정 파일을 **두 개** 읽는다. 기본 설정 파일 다음에 DB 설정 파일을 읽고, 쓰기 단계에 들어가면서 DB 설정 파일 쪽에 다른 `SITE_DB_USER`가 들어가 있었다. 뒤에 읽은 값이 이기니, 서비스는 처음 생각한 계정이 아니라 쓰기 단계용 계정으로 DB에 붙고 있었다. 권한은 쓰이지 않는 계정에 정확하게 들어가 있었던 것이다.

고친 건 두 가지다.

**런북**: 두 파일을 서비스와 같은 순서로 읽고 마지막 값을 쓴다.

```bash
DBU=$(grep -h '^SITE_DB_USER=' <기본 설정 파일> <DB 설정 파일> | tail -1 | cut -d= -f2); echo "$DBU"
```

**쓰기 단계 스크립트**: 이틀 뒤 다시 보니, 그날 손으로 준 권한이 쓰기 단계를 열고 닫는 스크립트의 테이블 목록에는 빠져 있었다. 이 스크립트는 쓰기를 닫을 때 목록의 권한을 회수하고, 열 때 다시 준다. 목록에 없으면 한 번 닫았다 여는 순간 2단계 등록이 다시 깨진다. 목록에 세 테이블을 더했다.

교훈은 "권한을 줬다"와 "서비스가 쓰는 계정에 권한이 있다"는 다른 확인이라는 것이다. 설정을 여러 파일로 나눠 덮어쓰는 구조라면, 확인도 서비스가 읽는 방식 그대로 해야 한다. 손으로 한 조치는 자동화된 목록에도 반영해야 다음 사이클에서 되돌아가지 않는다.

## 틀린 코드는 운영자별로 따로 센다

처음에는 틀린 코드를 **틀린 비밀번호와 같은 카운터**에 쌓았다. 이 사이트의 로그인 실패 제한은 이미 세 갈래였다.

- 아이디 + 주소별: 한 곳에서 한 회원의 비밀번호를 추측하는 경우
- 주소별: 한 곳에서 여러 아이디를 시도하는 경우
- 아이디별, 모든 주소 합산(훨씬 느슨함): 여러 주소로 나눠 추측하는 경우

아이디 + 주소 카운터를 엄격하게 둔 건, 아이디 하나만으로 막으면 누구든 일부러 틀려서 다른 회원을 잠글 수 있어서다. 대신 여러 주소에 걸친 시도는 느슨한 합산 카운터가 맡는다.

두 가지 문제가 차례로 나왔다.

**첫째, 비밀번호만 맞아도 카운터가 지워졌다.** 웹 로그인이 2단계를 통과하기 전, 비밀번호가 맞은 시점에 실패 카운터를 비우고 있었다. 비밀번호를 아는 사람은 코드를 몇 번 틀린 뒤 비밀번호로 다시 들어오면 횟수가 초기화됐다. 앱 API는 이미 모든 단계를 통과한 뒤에만 지우고 있어서, 웹도 그렇게 맞췄다.

**둘째, 주소를 많이 가진 사람에게는 합산 카운터도 느슨했다.** 비밀번호를 이미 아는 공격자가 주소를 바꿔 가며 코드를 넣으면, 주소별 카운터는 매번 1에 머물고 남는 건 합산 카운터뿐이다. 이 카운터는 비밀번호 추측을 기준으로 잡은 값이라, 계산해 보니 6자리 코드를 하루 1만 번 가까이 시도할 수 있었다. 6자리는 100만 가지라, 이 속도면 몇 달 안에 맞힐 확률이 무시할 수 없게 된다.

그래서 틀린 코드에 **운영자(uid)별, 모든 주소 합산** 카운터를 따로 붙였다. 기본값은 1시간에 10번이고, 하루로 치면 240번이다. 지우는 건 맞는 코드뿐이다.

```python
def _otp_key(uid):
    return f"otp:{int(uid)}"

def otp_blocked(uid):
    return count(_otp_key(uid)) >= settings.SITE_OTP_MAX_PER_UID

def otp_failed(uid):
    bump(_otp_key(uid), 1, settings.SITE_OTP_WINDOW)

def otp_succeeded(uid):
    _cache().delete(_otp_key(uid))
```

웹의 2단계 화면과 앱의 토큰 API 양쪽에 같은 검사를 넣었다. 기존 비밀번호 카운터도 그대로 같이 센다.

```python
if throttle.otp_blocked(user["uid"]):
    raise ApiError(429, "too_many_attempts", "코드를 여러 번 틀렸습니다. 잠시 뒤에 다시 해 주세요.")
if not twofactor.check_code(user["uid"], otp):
    throttle.failed(login_id, address)  # 비밀번호 실패와 같은 카운터
    throttle.otp_failed(user["uid"])    # 그리고 운영자별 카운터
    raise ApiError(401, "bad_otp", "코드가 맞지 않습니다.", methods=need)
throttle.otp_succeeded(user["uid"])
```

아이디별 카운터를 다시 엄격하게 만든 셈이니, "남을 잠글 수 있다"는 문제가 되살아나지 않느냐고 물을 수 있다. 차이는 **이 카운터에 닿으려면 비밀번호를 이미 알아야 한다**는 점이다. 비밀번호를 모르는 사람은 2단계 화면까지 오지 못한다. 비밀번호를 아는 사람이 이 카운터를 소진해 운영자를 잠글 수는 있는데, 그때는 운영자가 1시간을 기다리거나 패스키로 로그인하면 된다(패스키는 이 카운터를 보지 않는다). 그리고 그 상황이면 잠기는 것보다 비밀번호를 바꾸는 게 먼저다.

테스트는 주소를 매번 바꿔 가며 틀린 코드를 10번 넣은 뒤, 11번째는 **맞는 코드**를 넣어도 웹과 앱 모두 429가 나는지 본다.

```python
for i in range(10):  # 매번 새 주소: 주소별 카운터는 1에 머문다
    c, ip = Client(), {"HTTP_X_FORWARDED_FOR": f"203.0.113.{i + 1}"}
    pending = pending_of(password_step(c, **ip))
    c.post("/main/login.cgi", {"pending": pending, "otp": wrong_code(secret)}, **ip)
...
assert r.status_code == 429 and "site_session" not in r.cookies
```

카운터는 고정 창 방식이고, 모든 gunicorn 워커가 공유하도록 파일 기반 캐시에 둔다. 읽고 쓰는 사이에 동시 요청이 끼면 한 번쯤 덜 셀 수 있지만, 그 경우 제한이 느슨해질 뿐 엄격해지지는 않는다.

## 플래그 하나로 전체 회원에게

처음부터 "누가 등록할 수 있나"를 함수 하나에 모아 두었다. 그래서 전체 회원으로 넓히는 변경은 작았다.

```python
def allowed(login_id):
    """Who may register a second step: operators, or every member with
    SITE_2FA_ALL_MEMBERS."""
    return bool(login_id) and (settings.SITE_2FA_ALL_MEMBERS or sessions.is_admin(login_id))
```

화면 쪽은 프로필과 하단 메뉴의 "2단계 인증" 링크가 `is_admin` 대신 `can_twofactor`를 보게 바꿨다. 기본값은 꺼짐(운영자만)이고, 베타 사이트의 설정 파일에서만 켰다.

여기서 일부러 **나눠 둔 것**이 하나 있다. 등록하지 않은 사람을 로그인 직후 등록 화면으로 보내는 의무화 설정(`SITE_ADMIN_2FA_REQUIRED`)은, 전체 회원 플래그를 켜도 운영자에게만 걸린다.

```python
def must_enrol(user):
    # operators only, also when SITE_2FA_ALL_MEMBERS lets everyone register
    return settings.SITE_ADMIN_2FA_REQUIRED and sessions.is_admin(user["id"]) and not methods(user["uid"])
```

처음 코드는 `allowed()`를 재사용하고 있었다. 그대로 두었다면 플래그를 켜는 순간 의무화가 모든 회원에게 번졌을 것이다. 회원에게는 "할 수 있다"이고 운영자에게는 "해야 한다"라서, 두 조건을 서로 다른 함수로 분리하고 그 조합을 테스트로 고정했다.

- 플래그를 켜면 일반 회원도 등록 화면이 열리고, 등록한 회원은 로그인할 때 코드를 묻는다.
- 플래그와 의무화를 함께 켜도, 일반 회원은 등록 화면으로 끌려가지 않는다.

하나 주의할 것은 패스키다. 패스키는 사이트(도메인)에 묶이므로, 베타와 본 사이트가 다른 주소라면 한쪽에서 만든 패스키는 다른 쪽에서 쓰지 못한다. 인증 앱(TOTP)은 비밀 키를 공유하지 않으니 사이트마다 따로 등록한다. 베타 설정 파일에 이 점을 주석으로 남겼다.

## 마치며

- 2단계 인증은 운영자처럼 **피해가 큰 계정부터**, 등록 범위를 정하는 함수 하나를 두고 시작하면 넓히는 건 설정값 하나로 끝난다.
- "등록할 수 있다"와 "등록해야 한다"는 다른 조건이다. 한 함수를 재사용하면 범위를 넓힐 때 의무화까지 같이 넓어진다.
- TOTP 비밀 키는 해시할 수 없으니 봉인해서 저장하고, 쓴 코드는 다시 받지 않는다.
- 틀린 코드를 비밀번호 실패 카운터에만 맡기면, 비밀번호를 이미 아는 공격자에게는 제한이 느슨하다. 코드에는 계정별, 모든 주소 합산 카운터를 따로 둔다. 남을 잠그는 문제는 비밀번호라는 앞 단계가 걸러 준다.
- DB 권한은 "준 계정"이 아니라 "서비스가 실제로 붙는 계정"을 확인해야 한다. 설정 파일이 여럿이면 서비스가 읽는 순서 그대로 읽는다.

## 참고

- [RFC 6238: TOTP](https://datatracker.ietf.org/doc/html/rfc6238)
- [W3C Web Authentication (WebAuthn)](https://www.w3.org/TR/webauthn-3/)
- [NIST SP 800-63B: Digital Identity Guidelines – Authentication](https://pages.nist.gov/800-63-4/sp800-63b.html)
- [cryptography: Fernet](https://cryptography.io/en/latest/fernet/)
- [Django: Cryptographic signing](https://docs.djangoproject.com/en/stable/topics/signing/)
- [IAM 그룹에 MFA 강제하기 – Bool과 BoolIfExists 사이에서 고른 것](/posts/iam-mfa-enforce-bool-vs-boolifexists/)
- [Authy에서 Apple 암호 앱으로 MFA를 옮겼다](/posts/authy-to-apple-passwords-otp/)
