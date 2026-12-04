---
title: 사라질 줄 알았던 AWS CodeCommit이 다시 정식 서비스가 됐다
description: 2024년 7월 신규 고객을 막으며 사실상 종료 수순에 들어갔던 AWS CodeCommit이 2025년 11월 다시 정식 서비스(GA)가 됐다. 별도 계정 없이 IAM만으로 쓰고, 요금도 AWS 청구서에 합쳐지고, 소스 코드가 AWS 밖으로 나가지 않는다는 장점은 그대로다. 대신 PR과 CI/CD 연동은 GitHub, GitLab에 비하면 아직 약하다. 돌아온 CodeCommit에 기대하는 점을 정리했다.
pubDate: 2026-12-07
tags: [aws, codecommit, git, devops]
draft: true
---

AWS CodeCommit이 서비스를 종료한다는 소식이 있었다. 그런데 다행히 그 방침이 바뀌어서 다시 정식 서비스(GA)가 됐다.

## 종료 수순에서 다시 GA로

흐름을 정리하면 이렇다.

- **2024년 7월**: AWS가 CodeCommit을 "de-emphasize"하겠다고 발표했다. 신규 고객은 더 이상 쓸 수 없게 됐고, 기존 고객에게는 GitHub, GitLab 같은 다른 서비스로 옮기는 방법을 안내했다. 사실상 종료 수순으로 받아들여졌다.
- **2025년 11월 24일**: AWS DevOps 블로그에 [The Future of AWS CodeCommit](https://aws.amazon.com/blogs/devops/aws-codecommit-returns-to-general-availability/)이 올라왔다. CodeCommit을 **즉시 다시 정식 서비스로 되돌리고**, 신규 고객 가입도 다시 연다는 내용이었다.

AWS는 이 글에서 방침을 바꾼 이유로 고객 피드백을 들었다. IAM 통합, VPC 엔드포인트, CloudTrail 로깅, CodePipeline·CodeBuild 연동 때문에, 특히 규제 산업이나 개발 인프라를 모두 AWS 안에 두고 싶은 팀에게는 CodeCommit이 꼭 필요한 서비스였다는 것이다. 다른 곳으로 옮기느라 시간과 비용을 들인 고객에게는 사과도 했다.

요금과 99.9% 가용성 SLA는 그대로이고, 29개 리전에서 쓸 수 있다. 앞으로의 계획으로는 가장 많이 요청받은 **Git LFS 지원(2026년 1분기 예정)** 과 **리전 확장(eu-south-2, ca-west-1, 2026년 3분기부터)** 을 내놓았다.

그런데 2026년이 거의 다 끝나 가는 지금까지, 둘 다 정식으로 릴리스됐다는 소식은 들리지 않는다. 1분기를 약속했던 Git LFS도, 3분기부터라던 리전 확장도 아직이다.

## CodeCommit의 장점

다시 돌아온 게 반가운 이유는 CodeCommit만의 장점이 분명하기 때문이다.

### 별도의 계정이 필요 없다

GitHub이나 GitLab을 쓰려면 팀원마다 그 서비스의 계정을 만들고, 조직에 초대하고, 권한을 따로 관리해야 한다. CodeCommit은 AWS를 쓰면 어차피 만들 수밖에 없는 **IAM 사용자(또는 역할)만으로** 쓸 수 있다. 저장소 접근 권한도 IAM 정책으로 관리하니, AWS 리소스 권한과 소스 코드 권한을 한곳에서 볼 수 있다.

장기 액세스 키를 쓰지 않는 환경이라면 `git-remote-codecommit`을 쓰면 된다. AWS CLI의 자격 증명을 그대로 쓰기 때문에 `aws login`이나 역할로 받은 임시 자격 증명으로도 `git push`를 할 수 있다. ([액세스 키가 하나도 없는 AWS 계정](/posts/aws-no-access-keys/)에서 쓴 방식과 잘 맞는다.)

### 빌링이 AWS와 통합된다

요금이 AWS 청구서에 함께 나온다. 따로 결제 수단을 등록하거나 다른 서비스의 구독을 관리할 필요가 없다. 회사에서 쓸 때 "새 SaaS 하나를 결제 승인받는" 과정이 없다는 것도 은근히 큰 장점이다.

### 소스 코드가 AWS 밖으로 나가지 않는다

저장소가 AWS 안에 있으니 소스 코드가 외부 서비스로 나갈 일이 없다. VPC 엔드포인트를 쓰면 인터넷을 거치지 않고 접근할 수도 있고, 누가 언제 무엇을 했는지는 CloudTrail에 남는다. 보안 심사나 규제 요건 때문에 "코드는 우리 클라우드 안에만 둔다"는 조건이 있는 곳이라면 이게 가장 큰 이유가 된다.

## 하지만 약점도 분명하다

그렇다고 GitHub이나 GitLab을 대신할 수 있느냐고 하면, 아직은 아니다. CodeCommit은 Git 저장소를 안전하게 보관하는 데에는 충분하지만, 코드 협업을 위한 **전문적인 관리 서비스**라고 하기는 어렵다.

### PR 기능이 아쉽다

CodeCommit에도 풀 리퀘스트와 승인 규칙이 있다. 하지만 리뷰 화면, 코멘트, 변경 사항 비교 같은 경험은 GitHub이나 GitLab에 비하면 단순하다. 이슈 트래커나 위키처럼 PR 주변에서 함께 쓰는 기능도 없다. 매일 PR로 리뷰하며 일하는 팀이라면 이 차이가 크게 느껴진다.

### CI/CD 연동이 약하다

GitHub에는 GitHub Actions, GitLab에는 GitLab CI가 저장소와 한 몸처럼 붙어 있다. 저장소에 설정 파일 하나만 넣으면 PR마다 테스트가 돌고, 결과가 PR 화면에 바로 보인다.

CodeCommit은 빌드를 직접 하지 않는다. CodeBuild와 CodePipeline을 따로 만들고 연결해야 하고, 저장소 이벤트도 SNS나 Lambda 트리거, EventBridge를 거쳐야 받을 수 있다. AWS 서비스끼리는 연결되지만, 그 밖의 CI 도구나 서비스와 붙이기는 GitHub, GitLab만큼 간편하지 않다.

## 마치며

CodeCommit이 GitHub이나 GitLab과 같은 서비스가 되기는 어렵고, 그럴 필요도 없을 것 같다. 별도 계정 없이 IAM으로 쓰고, AWS 청구서 하나로 끝나고, 코드가 AWS 밖으로 나가지 않는다는 것만으로도 CodeCommit을 고를 이유는 충분하다.

다만 다시 정식 서비스가 된 만큼, 이번에는 "유지"가 아니라 "투자"를 해 주면 좋겠다. AWS도 그렇게 말했다. 우선 약속했던 Git LFS와 리전 확장부터 지켜지기를 바란다. 거기서 시작해서 PR 경험과 CI/CD 연동이 나아진다면, AWS 안에서 개발하는 팀에게 꽤 괜찮은 선택지가 될 것이다. 다시 정식 서비스가 된 CodeCommit이 어떤 모습을 보여 줄지 기대해 본다.

## 참고

- [The Future of AWS CodeCommit - AWS DevOps & Developer Productivity Blog](https://aws.amazon.com/blogs/devops/aws-codecommit-returns-to-general-availability/)
- [AWS CodeCommit 사용 설명서](https://docs.aws.amazon.com/codecommit/latest/userguide/welcome.html)
