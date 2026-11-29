---
title: AWS에 가입했는데 내가 알던 AWS가 아니다 – Sign up for AWS (new)와 (advanced)의 차이
description: AWS 가입 방식이 new와 advanced 두 가지로 나뉘었다. 별생각 없이 기본값(new)으로 가입했더니 리전 메뉴도, 루트 사용자도 없는 전혀 다른 AWS가 나왔다. 두 방식이 무엇이 다른지, 이미 new로 가입했다면 어떻게 되는지 정리했다.
pubDate: 2026-11-30
tags: [aws, account, iam, builder-id]
---

## 들어가며

AWS에 새 계정을 하나 만들 일이 생겼다.
늘 하던 대로 가입 페이지에 들어갔는데, 가입 방식이 두 가지로 나뉘어 있었다.

- **AWS에 가입 – Sign up for AWS (new)**
- **AWS에 가입(고급) – Sign up for AWS (advanced)**

별 생각 없이 기본으로 선택되어 있는 쪽으로 가입을 진행했다.
가입은 금방 끝났다. 신용카드도 묻지 않았다. 문제는 그 다음이었다.

## 당황스러웠던 순간

콘솔에 들어가자마자 "어?" 소리가 나왔다.

- 오른쪽 위에 늘 있던 **리전 선택 메뉴가 없다.**
- 계정 ID, 루트 사용자 같은 익숙한 개념 대신 **"프로젝트(Project)"** 라는 게 보인다.
- IAM 사용자를 만들어 콘솔 로그인을 시키려 했는데 **콘솔 접근용 IAM 사용자는 만들 수 없다.**
- 계정 관리는 **AWS Settings(settings.aws.com)** 라는 처음 보는 곳에서 한다.

몇 년 동안 써온 AWS인데, 마치 다른 서비스에 가입한 것 같았다. 전혀 적응이 되지 않았다.

찾아보니 이유는 간단했다.
**기존처럼 쓰려면 "AWS에 가입(고급) – Sign up for AWS (advanced)"로 가입했어야 했다.**

## 두 가입 방식은 무엇이 다른가

### 한 줄 요약

| | Sign up for AWS (new) | Sign up for AWS (advanced) |
|---|---|---|
| 대상 | AWS를 처음 쓰는 사람, 빠르게 시작하고 싶은 사람 | 우리가 알던 그 AWS. 계정 구성을 완전히 제어하고 싶은 사람 |
| 로그인 | 이미 가진 계정(Google, GitHub, Apple, Amazon 등) + **AWS Builder ID** | **루트 사용자 이메일/비밀번호**, IAM 사용자 |
| 계정 구조 | **프로젝트** 단위 (프로젝트 = AWS 계정 + 협업 설정) | 일반 AWS 계정 |
| 리전 | **선택 불가** (연락처 정보 기준으로 자동 지정) | 자유롭게 선택, opt-in 리전도 사용 가능 |
| 서비스 | **일부 서비스만** 지원 | 전체 서비스 |

### 1. 루트 사용자가 없다

new 방식으로 가입하면 **루트 사용자가 만들어지지 않는다.**
루트 이메일 주소 대신 **AWS Builder ID**가 프로젝트 계정을 소유한다.

IAM 역할이나 IAM 사용자를 만들 수는 있지만, **프로그래밍 방식 접근용으로만** 쓸 수 있고 콘솔 로그인에는 쓸 수 없다.
"루트로 들어가서 IAM 관리자 계정 만들고, 그걸로 로그인" 하던 익숙한 흐름이 통째로 사라진 셈이다.

### 2. 계정 대신 '프로젝트'

new 방식에서는 리소스가 **프로젝트** 단위로 묶인다.
프로젝트 하나에 AWS 계정(프로젝트 계정) 하나와 팀원 공유 설정이 들어 있다.
내가 소유한 프로젝트들이 모여 하나의 조직이 되는데, 이게 사실은 **AWS Organizations**이고 그 일부를 AWS가 대신 관리한다.

- **AWS Organizations, IAM Identity Center, IAM role manager가 자동으로 켜진다.**
- SCP/RCP(조직 정책)도 AWS가 관리한다. 직접 만들고 싶으면 advanced를 써야 한다.
- 팀원은 이메일로 초대하고, 초대된 팀원은 기본적으로 프로젝트의 **관리자 권한**을 받는다.
- 같은 프로젝트 안의 애플리케이션이나 코드는 기본적으로 그 프로젝트의 모든 리소스에 접근할 수 있다. 권한 설정을 따로 할 필요가 없다.

### 3. 리전을 고를 수 없다

new 방식에서는 **리전을 직접 고를 수 없다.**
가입할 때 입력한 연락처 정보를 기준으로 리전이 정해지고, 나중에 바꿀 수도 없다.
콘솔에 리전 선택 메뉴가 없었던 이유가 이거였다.

### 4. 못 쓰는 기능이 꽤 많다

AWS 공식 문서의 비교표 기준으로, new 방식에서는 다음 기능을 쓸 수 없다.

- AWS Marketplace
- Savings Plans
- IAM Access Analyzer, 로그인 접근 정책(Sign-in access policies)
- opt-in 리전 사용, 특정 리전 지정
- HIPAA / SEC 규정 준수 계정 지정
- 콘솔 계정 색상 설정
- **AWS Console 모바일 앱**
- 멀티 세션 콘솔 비활성화
- AWS Partner Network, Enterprise Agreement, AWS Activate 추가 크레딧 등

그리고 지원 서비스 자체도 **전체 서비스가 아니라 일부**다.

### 5. 대신 new 방식에만 있는 것

- **지출 한도(Spend limit)**: 유료 플랜에서 프로젝트별 월 지출 한도를 걸 수 있다. 한도에 도달하면 요금이 더 나가는 대신 **프로젝트가 일시 중지**된다.
- **AWS CLI로 가입**할 수 있다.
- **AI 코딩 도구 연결** 흐름이 들어 있다. 콘솔에서 받은 프롬프트를 코딩 에이전트에 넘기면 AWS CLI와 Agent Toolkit 설정까지 해준다.
- 대부분의 신규 고객은 **신용카드 없이** 무료 플랜(크레딧 제공)으로 시작할 수 있다.

정리하면 new는 "처음 쓰는 사람이 IAM 걱정 없이 바로 만들어 볼 수 있게" 만든 방식이고,
advanced는 **우리가 알던 그 AWS**다.

## 이미 new로 가입했다면? — '고급 기능 활성화'

다행히 new로 가입한 계정도 **고급 기능 활성화(Activate advanced features)** 로 기존 AWS에 가깝게 바꿀 수 있다.
다만 알아둘 점이 있다.

- 먼저 **유료 플랜으로 업그레이드**해야 활성화할 수 있다. 업그레이드만 한다고 고급 기능이 켜지는 건 아니다.
- **되돌릴 수 없다.** 문서에도 "Activation cannot be reversed"라고 명시되어 있다.
- 활성화하면 관리 계정에 **루트 이메일과 비밀번호를 설정**하게 되고, 조직(Organizations)의 관리 권한이 나에게 넘어온다.
- 리전 선택 메뉴와 전체 서비스가 열리고, SCP/RCP도 직접 수정할 수 있다.
- **지출 한도는 사라진다.** 대신 Budgets, Cost Explorer, Cost Anomaly Detection 같은 일반적인 비용 관리 도구를 쓴다.
- 기존 프로젝트 계정은 조직의 멤버 계정이 되지만, 여전히 **Builder ID가 소유**한다. 그래서
  - 프로젝트 계정에는 루트 사용자로 로그인할 수 없고,
  - 조직에서 제거하거나 다른 조직으로 옮길 수도 없다.

그래서 처음부터 기존 방식으로 쓸 생각이었다면 **고급 기능 활성화보다는 처음부터 advanced로 가입하는 편이 깔끔하다.**

## 마치며

"늘 하던 거니까" 하고 기본값을 눌렀다가 한참 헤맸다.
AWS를 처음 쓰는 사람에게는 new 방식이 분명 편하겠지만, 기존 AWS에 익숙한 사람이라면 가입 화면에서 꼭 **"AWS에 가입(고급) – Sign up for AWS (advanced)"** 를 선택하자.

특히 이런 경우라면 advanced가 맞다.

- 루트 사용자 / IAM 사용자로 콘솔을 쓰는 기존 방식이 익숙하다
- 리전을 직접 골라야 한다
- 세밀한 IAM 권한 관리가 필요하다
- Marketplace, Savings Plans, 규정 준수(HIPAA, FedRAMP 등)가 필요하다
- 모바일 앱으로 콘솔을 확인한다

## 참고

- [Compare sign-up options - AWS Account Management](https://docs.aws.amazon.com/accounts/latest/reference/sign-up-for-aws.html)
- [Activate advanced AWS features - AWS Account Management](https://docs.aws.amazon.com/accounts/latest/reference/activate-advanced-features.html)
- [AWS without IAM hassle: start developing right away - heise online](https://www.heise.de/en/news/AWS-without-IAM-hassle-start-developing-right-away-11458306.html)
