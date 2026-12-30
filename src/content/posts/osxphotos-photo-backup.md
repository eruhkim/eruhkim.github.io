---
title: macOS 사진 보관함 백업 – osxphotos로 외장 HDD와 S3 Glacier Deep Archive에
description: iCloud 사진에만 20년 치 사진을 맡겨 두기가 불안해서, osxphotos로 사진 보관함을 외장 HDD에 연/월 폴더로 내보내고 S3 Glacier Deep Archive에 한 번 더 올리게 했다. 바뀐 것만 내보내는 --update, iCloud에만 있는 원본을 받아 오는 --download-missing, launchd에서 전체 디스크 접근 권한 문제를 푼 방법, Deep Archive에 올릴 때 피해야 할 파일까지 정리했다.
pubDate: 2027-01-01
tags: [macos, photos, osxphotos, aws, s3, backup]
draft: true
---

사진은 전부 Mac의 사진 앱과 iCloud 사진에 있다. 2003년부터 쌓인 사진과 동영상이 13만 장이 넘는다. iCloud가 동기화는 해 주지만, 동기화는 백업이 아니다. 실수로 지우면 지운 것도 그대로 동기화되고, 계정에 문제가 생기면 한꺼번에 못 쓰게 된다.

그래서 사진 보관함을 두 군데에 더 두기로 했다.

```text
사진 앱(iCloud 사진)
   │  osxphotos export --update      ← 매일 새벽, 바뀐 것만
   ▼
외장 HDD  /Volumes/…/PhotosLibraryExport/2024/07/IMG_1234.HEIC
   │  aws s3 sync --storage-class DEEP_ARCHIVE
   ▼
S3 Glacier Deep Archive (서울 리전)
```

외장 HDD는 금방 꺼내 볼 수 있는 사본이고, S3 Deep Archive는 집에 무슨 일이 생겼을 때를 위한 사본이다.

## osxphotos가 필요한 이유

사진 보관함(`Photos Library.photoslibrary`)은 그 자체가 하나의 패키지라서, 통째로 복사해 두면 사진 앱으로 열어야만 볼 수 있다. 사진 앱의 "내보내기"는 폴더 구조나 메타데이터를 원하는 대로 다루기 어렵고, 매번 손으로 해야 한다.

[osxphotos](https://github.com/RhetTbull/osxphotos)는 사진 보관함의 데이터베이스를 직접 읽어서 사진을 내보내는 오픈 소스 명령줄 도구다. 날짜, 앨범, 인물, 키워드 같은 정보로 폴더 구조와 파일 이름을 정할 수 있고, 한 번 내보낸 뒤에는 **바뀐 것만** 다시 내보낼 수 있다. 명령줄 도구라 스크립트로 묶어서 자동으로 돌리기도 좋다.

설치는 `uv`로 했다.

```bash
uv tool install osxphotos
```

## 내보내기 명령

백업 스크립트에서 쓰는 `osxphotos export` 명령이다.

```bash
osxphotos export "$EXPORT_DIR" \
  --update \
  --directory "{created.year}/{created.mm}" \
  --sidecar XMP \
  --download-missing \
  --use-photokit \
  --retry 3 \
  --touch-file \
  --report "$LOG_DIR/export-$(date +%Y%m%d-%H%M%S).csv" \
  --no-progress
```

옵션마다 이유가 있다.

- **`--update`**: 내보낸 기록을 대상 폴더의 `.osxphotos_export.db`에 남겨 두고, 다음부터는 새로 생기거나 바뀐 사진만 내보낸다. 매일 돌릴 수 있는 이유다.
- **`--directory "{created.year}/{created.mm}"`**: 찍은 날짜로 `2024/07/` 같은 연/월 폴더를 만든다. 사진 앱 없이도 날짜로 찾아갈 수 있다.
- **`--sidecar XMP`**: 사진마다 `.xmp` 파일을 하나씩 만들어서 키워드, 인물, 위치, 설명 같은 사진 앱의 정보를 남긴다. 원본 파일은 건드리지 않고, 나중에 다른 사진 프로그램으로 옮겨도 이 정보를 읽을 수 있다.
- **`--download-missing`**, **`--use-photokit`**: "Mac 저장 공간 최적화"를 켜 두면 원본이 iCloud에만 있고 Mac에는 작은 미리보기만 있는 사진이 많다. 이런 사진은 iCloud에서 원본을 받아 와서 내보낸다. `--use-photokit`은 사진 앱을 AppleScript로 조작하는 대신 PhotoKit으로 받아 오게 한다.
- **`--retry 3`**: iCloud에서 받다가 실패하면 세 번까지 다시 시도한다.
- **`--touch-file`**: 내보낸 파일의 수정 시각을 사진을 찍은 시각으로 맞춘다. Finder에서 날짜순으로 정렬해도 찍은 순서대로 보인다.
- **`--report`**: 사진마다 무엇을 했는지(새로 내보냄, 갱신, 건너뜀, 오류)를 CSV로 남긴다. 오류가 난 사진을 나중에 찾기 좋다.

기본값으로 편집한 사진은 원본과 편집본을 둘 다 내보내고, 라이브 포토는 사진과 짧은 동영상을 함께 내보낸다.

일부러 **쓰지 않은 옵션**도 있다. `--cleanup`은 사진 앱에 없는 파일을 내보낸 폴더에서 지운다. 하지만 백업에서 가장 막고 싶은 게 "사진 앱에서 실수로 지운 사진이 백업에서도 사라지는 것"이라, 외장 HDD에서는 아무것도 지우지 않게 했다.

## S3 Glacier Deep Archive에 한 번 더

외장 HDD도 집에 있으니, 집 밖에 사본을 하나 더 둔다. 자주 꺼내 볼 일이 없는 데이터라 S3에서 가장 싼 스토리지 클래스인 **Glacier Deep Archive**를 골랐다. 대신 꺼낼 때 복원 요청을 하고 최대 12시간(대량 복원은 48시간)을 기다려야 하고, 한 번 올린 객체는 **최소 180일 치 요금**이 붙는다.

```bash
aws s3 sync "$EXPORT_DIR" "s3://$S3_BUCKET/$S3_PREFIX" \
  --profile photo-backup \
  --storage-class DEEP_ARCHIVE \
  --exclude ".osxphotos_export.db*" \
  --exclude "*.DS_Store" \
  --exclude "._*" \
  --no-progress \
  --only-show-errors
```

`--delete`는 쓰지 않는다. 외장 HDD와 마찬가지로 S3에서도 지우지 않는다.

여기서 주의할 파일이 `.osxphotos_export.db`다. osxphotos가 `--update`를 위해 매번 고치는 데이터베이스라서, 그대로 두면 `aws s3 sync`가 매일 새 버전을 올린다. Deep Archive에서는 덮어쓸 때마다 이전 객체에도 180일 치 요금이 붙으니, 매일 바뀌는 파일은 올리지 않는 게 맞다. 이 DB는 외장 HDD에만 있으면 된다. `.DS_Store`와 `._*`처럼 macOS가 만드는 파일도 같은 이유로 뺐다.

AWS 자격 증명은 장기 액세스 키 대신 `aws login`으로 받은 세션을 쓴다([액세스 키가 하나도 없는 AWS 계정](/posts/aws-no-access-keys/)). `photo-backup` 프로필은 이 버킷에 올리는 권한만 가진다. 세션이 끝나 있으면 업로드를 건너뛰고 macOS 알림을 띄운다.

```bash
if ! aws sts get-caller-identity --profile photo-backup >/dev/null 2>&1; then
  osascript -e 'display notification "aws login --profile photo-backup 을 다시 해주세요" with title "사진 백업: S3 업로드 건너뜀"'
  exit 0
fi
```

외장 HDD 쪽 백업은 이미 끝난 뒤라, S3 업로드가 하루 이틀 밀려도 크게 문제 되지 않는다.

## launchd로 매일 새벽에

스크립트는 launchd가 매일 새벽 4시에 실행한다. Mac이 그 시각에 잠자기 상태였다면 깨어날 때 실행된다.

```xml
<key>StartCalendarInterval</key>
<dict>
  <key>Hour</key>
  <integer>4</integer>
  <key>Minute</key>
  <integer>0</integer>
</dict>
<key>ProcessType</key>
<string>Background</string>
<key>LowPriorityIO</key>
<true/>
```

`LowPriorityIO`를 켜서, 백업이 도는 동안에도 Mac을 쓰는 데 방해가 덜 되게 했다.

스크립트에는 몇 가지 안전장치를 넣었다.

- **외장 HDD가 없으면 조용히 끝낸다.** 외장 HDD가 늘 연결돼 있지는 않다.
- **잠금 디렉터리로 겹쳐 돌지 않게 한다.** 첫 백업은 며칠이 걸리기 때문에, 다음 날 새벽 4시에 두 번째 백업이 같이 돌면 안 된다. `mkdir`는 이미 있으면 실패하니 잠금으로 쓰기 좋다.
- **내보내기가 실패하면 S3 업로드를 하지 않는다.** 반쯤 내보낸 상태를 올릴 이유가 없다.
- **날짜별 로그**를 `~/Library/Logs/photo-backup/`에 남긴다.

### 함정: launchd에서 돌리면 사진 보관함을 못 읽는다

터미널에서는 잘 되는 스크립트도 launchd로 돌리면 사진 보관함과 외장 HDD에 접근하지 못한다. macOS의 개인정보 보호(TCC) 때문이다. 터미널에서 돌릴 때는 터미널 앱이 받은 권한을 쓰지만, launchd가 직접 실행한 `bash`에는 그런 권한이 없다.

`/bin/bash`에 전체 디스크 접근 권한을 주면 해결은 되지만, 그러면 bash로 실행하는 모든 스크립트가 그 권한을 갖게 된다. 그래서 스크립트를 실행하기만 하는 작은 AppleScript 앱을 만들고, **그 앱에만** 전체 디스크 접근 권한을 줬다.

```applescript
do shell script "/bin/bash /Users/me/photo-backup/backup.sh"
```

스크립트 편집기에서 이 한 줄을 "응용 프로그램"으로 저장하면 `PhotoBackup.app`이 생긴다. 시스템 설정 > 개인정보 보호 및 보안 > 전체 디스크 접근 권한에 이 앱을 추가하고, launchd plist의 `ProgramArguments`에서는 앱 안의 실행 파일(`PhotoBackup.app/Contents/MacOS/applet`)을 부른다.

## 첫 백업: 6일 반 걸렸다

12월 11일 밤에 시작한 첫 백업은 12월 18일 낮에 끝났다. 한 번도 끊기지 않고 6일 16시간을 돌았다.

| 단계 | 끝난 시각 | 걸린 시간 |
| --- | --- | --- |
| 외장 HDD로 내보내기 | 12월 17일 02:37 | 5일 5시간 32분 |
| S3 Deep Archive 업로드 | 12월 18일 13:17 | 약 34시간 40분 |

`--report`로 남긴 CSV를 세어 보니 결과는 이렇다.

| | 개수 |
| --- | --- |
| 대상 사진 | 134,933장 |
| 내보낸 사진·동영상 파일 | 157,636개 |
| 내보낸 `.xmp` 파일 | 152,946개 |
| 누락 | 181개 |
| 오류 | 0개 |

사진 수보다 파일이 많은 건 편집본과 라이브 포토의 동영상이 따로 나오기 때문이다. 그사이 매일 새벽 4시에 시작된 백업 일곱 번은 잠금 덕분에 바로 끝났다.

### 누락은 다음 백업에서 대부분 채워졌다

오류는 없었지만 원본을 받지 못한 파일이 181개 있었다. 첫 백업이 끝난 날 오후에 한 번 더 돌리니 28개로 줄었고, 12월 30일에는 14개가 남았다. 이 14개는 첫 백업부터 계속 누락된 파일이다. 로그와 CSV에는 이유가 나오지 않아서 아직 원인을 모른다.

첫 백업은 `--use-photokit` 없이 돌렸고, 지금 스크립트에는 이 옵션이 들어 있다. 누락이 줄어든 게 옵션 덕분인지, 다시 시도해서인지는 구분하지 못했다. 어느 쪽이든 **"오류 0개"만 보고 끝내지 말고 CSV의 누락(missing)도 세어 봐야 한다.**

### 두 사본이 같은지 확인

12월 30일에 외장 HDD와 S3를 비교했다. `.osxphotos_export.db`처럼 일부러 올리지 않는 파일은 뺐다.

| | 외장 HDD | S3 |
| --- | --- | --- |
| 사진·동영상 | 158,869개 | 158,869개 |
| `.xmp` | 154,145개 | 154,145개 |
| 용량 | 1.566TB | 1.566TB |

개수와 바이트 합계가 정확히 같았다. 파일 내용을 하나씩 대조한 것은 아니다.

### 요금은 한 달에 3달러쯤

서울 리전 가격으로 계산하면 이렇다. 청구서가 아니라 계산한 값이고, 세금은 뺐다.

- **보관:** 1.566TB는 약 1,458GiB다. GB당 월 0.002달러라 약 2.9달러이고, 객체마다 붙는 메타데이터 40KB까지 더하면 **한 달에 약 3달러**다.
- **처음 올릴 때 한 번:** 업로드 요청은 1,000건에 0.06달러다. 31만 개를 올렸으니 **약 19달러**다. 큰 파일은 나눠 올라가서 조금 더 붙는다.

용량이 398MB뿐인 `.xmp`가 업로드 요청의 절반을 차지한다. Deep Archive는 용량보다 **파일 개수**가 처음 비용을 정한다.

## 매일 백업은 생각보다 오래 걸린다

첫 백업만 넘기면 금방 끝날 줄 알았는데, 바뀐 것만 내보내는 날에도 대개 2시간에서 5시간이 걸린다. 하루를 넘긴 날도 두 번 있었다. 12월 24일과 26일에 시작한 백업은 25시간 안팎으로 돌았고, 그래서 25일과 27일에는 새 백업이 없었다. 왜 오래 걸렸는지는 아직 찾지 못했다.

그래도 실패하거나 S3 업로드를 건너뛴 날은 없었다. 하루 밀려도 다음 백업이 그동안 바뀐 것을 한꺼번에 처리하니 빠지는 사진은 없다.

## 정리

- iCloud 사진은 동기화일 뿐 백업이 아니다. 지운 것도 동기화된다.
- `osxphotos export --update`로 사진 보관함을 연/월 폴더에 내보내면, 사진 앱 없이도 볼 수 있는 사본이 생기고 매일 바뀐 것만 내보낼 수 있다.
- `--sidecar XMP`로 키워드·인물·위치를 남기고, `--download-missing`으로 iCloud에만 있는 원본까지 받는다.
- 13만 5천 장, 1.57TB의 첫 백업에 6일 반이 걸렸다. S3 보관 요금은 한 달에 3달러쯤이다.
- 끝난 뒤에는 오류뿐 아니라 누락도 세어 보고, 두 사본의 개수와 용량을 비교한다.
- 백업 쪽에서는 지우지 않는다. `--cleanup`과 `aws s3 sync --delete`는 쓰지 않는다.
- S3 Deep Archive에는 매일 바뀌는 `.osxphotos_export.db`를 올리지 않는다. 덮어쓸 때마다 180일 최소 보관 요금이 붙는다.
- launchd에서 사진 보관함을 읽으려면 전체 디스크 접근 권한이 필요하다. bash 대신 스크립트를 실행하는 작은 앱에만 권한을 준다.

## 참고

- [osxphotos](https://github.com/RhetTbull/osxphotos)
- [Amazon S3 요금](https://aws.amazon.com/s3/pricing/)
