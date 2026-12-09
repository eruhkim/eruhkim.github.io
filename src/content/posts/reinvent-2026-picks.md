---
title: re:Invent 2026에서 내가 챙겨 본 발표들 – 에이전트 얘기 말고, 지금 운영 중인 것에 닿는 것만
description: re:Invent 2026은 온통 AI 에이전트 이야기였다. 그 사이에서 지금 직접 운영하는 Kinesis 컨슈머, CloudFront Function, Route 53 private zone, 액세스 키 없는 IAM, CloudWatch에 바로 닿는 발표만 골라 봤다. 대부분은 키노트가 아니라 그 직전 몇 주 사이에 조용히 나왔다.
pubDate: 2026-12-09
tags: [aws, reinvent, kinesis, cloudfront, route53, iam, cloudwatch]
---

re:Invent 2026(11월 30일~12월 4일)이 끝났다. 키노트는 거의 처음부터 끝까지 AI 에이전트 이야기였다. 에이전트가 쓸 데이터, 에이전트의 권한, 에이전트의 예산, 에이전트의 가드레일.

솔직히 그쪽은 아직 내 일과 거리가 있다. 그래서 이번에는 반대로 골라 봤다. **지금 직접 운영하고 있는 것**에 바로 닿는 발표만. 그렇게 추리고 보니, 대부분은 키노트 무대가 아니라 그 직전 몇 주 사이에 What's New에 조용히 올라온 것들이었다.

## Kinesis Data Streams 큐 – KCL 없이 스트림을 소비한다

가장 눈에 띈 건 이거다. 11월 17일, Kinesis Data Streams에 **큐(queues)** 가 생겼다.

- 스트림 앞에 SQS 기반의 큐를 하나 붙인다. 컨슈머는 큐에서 레코드를 받아 처리하고, 하나씩 확인(ack)한다.
- 컨슈머는 **샤드 lease를 잡지 않는다.** 그래서 샤드 수보다 많이 늘려도 된다.
- KCL이 쓰던 DynamoDB lease 테이블도, 직접 만들던 지표도 필요 없다. 큐가 대기 중인 레코드 수, 반복 실패 같은 지표를 CloudWatch에 알아서 낸다.
- 전달은 at-least-once이고, 처리 못 한 레코드는 다시 오며, 데드레터 처리도 들어 있다.
- 프로듀서도, 기존 스트림 컨슈머도 바꿀 필요가 없다. 같은 스트림을 큐로도, 기존 방식으로도 동시에 읽을 수 있다.
- **On-demand 모드 스트림에서만** 쓸 수 있다.

얼마 전에 [Kinesis 컨슈머를 Immutable로 배포하면 1분 넘게 멈춘다](/posts/eb-kinesis-consumer-deploy-policy/)를 썼다. 그 글의 문제는 결국 **lease** 였다. 새 워커가 떠도 옛 워커가 lease를 놓지 않으면, lease가 만료될 때까지 아무도 샤드를 읽지 않는다. 큐 방식이라면 이 문제 자체가 없다. 옛 인스턴스가 사라지면 그 인스턴스가 ack하지 못한 레코드가 다시 큐에 나타나고, 새 인스턴스가 받아 가면 끝이다.

다만 공짜 점심은 아니다.

- **순서가 필요하면 쓰면 안 된다.** AWS도 레코드를 독립적으로 처리하는 경우에 쓰고, 순서가 중요하면 기존 스트림 컨슈머를 쓰라고 한다.
- at-least-once라서 같은 레코드를 두 번 처리할 수 있다. 사실 KCL도 checkpoint 사이에서는 그랬으니, 멱등하게 처리하고 있었다면 크게 달라질 건 없다.
- Provisioned 모드 스트림은 대상이 아니다.

다만 우리 쪽은 바로 옮길 수 없다. 스트림이 샤드를 직접 정한 Provisioned 모드라 먼저 On-demand로 바꿔야 하고, 컨슈머 하나는 도착 순서에 기대고 있다. 나머지도 같은 레코드를 두 번 받으면 두 번 쓰는 구조라, 큐로 옮기기 전에 멱등부터 챙겨야 한다. AWS는 KCL 대비 처리 비용이 최대 43% 줄어든다고 하는데, 이건 이미 On-demand 스트림을 KCL로 읽고 있을 때와 견준 숫자다. Provisioned는 샤드 시간으로 값을 치르고 읽기 요금이 따로 없지만, On-demand는 읽는 양만큼 GB당 요금을 낸다. 큐로 받는 것도 같은 단가이고, 1KB보다 작은 레코드는 1KB로 친다. 처리량은 작은데 같은 스트림을 여러 컨슈머가 읽는 구조라면, 모드를 바꾸는 순간 비용이 오히려 는다. 직접 계산해 보니 우리 쪽이 그랬다.

## CloudFront Functions에서 네트워크 호출 – `cf.fetch()`

11월 18일, CloudFront Functions가 **네트워크 호출**을 할 수 있게 됐다.

- `cf.fetch()`로 요청 처리 중에 API를 부르고, 그 응답을 보고 요청을 어떻게 할지 정할 수 있다.
- `cf.beacon()`은 분석용 이벤트를 백그라운드로 보낸다. 캐시에서 나간 응답에도 쓸 수 있다.
- 호출은 배포(distribution)에 설정된 오리진 설정을 그대로 쓴다. OAC, VPC 오리진, 연결 재사용까지.
- 요금은 호출 100만 건당 $0.10이 Functions 호출 요금에 더해진다. 정액제(flat-rate) Pro 플랜 이상이면 추가 요금이 없다.

지금까지 CloudFront Functions는 "요청을 보고 고치기만 하는" 아주 가벼운 함수였다. 바깥을 부르려면 Lambda@Edge로 가야 했다. [www 리다이렉트용 S3 버킷 없애기](/posts/cloudfront-function-www-redirect/)에서 CloudFront Function을 고른 이유도 그 가벼움이었다.

이제 그 가벼운 함수에서 인증 확인이나 기능 플래그 조회 정도는 할 수 있게 된다. 반대로 말하면, 엣지 함수가 오리진 쪽 API의 응답 시간에 묶이기 시작한다는 뜻이기도 하다. 타임아웃과 한 번에 부를 수 있는 횟수 같은 제한은 개발자 안내서에서 따로 확인해야 한다.

당장은 리다이렉트와 URL 정리만 하는 지금 함수에 넣을 일은 없다. `cf.beacon()`은 조금 끌린다. 정적 사이트에서 GTM 스크립트 없이 페이지뷰 정도는 엣지에서 셀 수 있지 않을까.

같은 달 2일에는 CloudFront 할당량 28개를 Service Quotas에서 직접 올려 달라고 요청할 수 있게 됐다. Business Support 이상이면 공개된 범위 안의 요청은 자동 승인된다. 작은 거지만 지원 케이스를 열지 않아도 된다는 건 반갑다.

## Route 53 private endpoint 헬스 체크

11월 19일, Route 53 헬스 체크가 **프라이빗 엔드포인트**도 볼 수 있게 됐다.

- VPC 안이나 Direct Connect, Site-to-Site VPN 건너편의 IP, 도메인, 포트를 HTTP, HTTPS, TCP로 확인한다.
- 이 헬스 체크를 private hosted zone의 레코드(장애 조치 같은 라우팅 정책)에 붙일 수 있다.
- 쓰려면 먼저 VPC 안에 헬스 체크 소스를 만든다. 세 개 가용 영역에 ENI가 생기고, 보안 그룹과 NACL이 그 소스에서 오는 트래픽을 허용해야 한다.
- 모든 상용 리전에서 쓸 수 있다.

지금까지 Route 53 헬스 체커는 인터넷에서 들어왔다. 그래서 private zone 안에서 장애 조치를 하려면 CloudWatch 경보와 Lambda로 레코드를 직접 바꾸는 장치를 만들어야 했다.

[Route 53 private zone을 붙였더니 호출이 실패했다](/posts/route53-private-zone-negative-cache/)를 쓰면서 private zone의 동작을 꽤 들여다봤는데, 그때 "헬스 체크가 안 되니 장애 조치는 결국 직접 만들어야겠다"고 생각했던 기억이 있다. 그 부분이 이제 Route 53 안으로 들어왔다.

## IAM이 에이전트와 워크로드에 각자의 아이덴티티를 준다 (preview)

re:Invent 기간인 12월 1일에 나온 발표다.

- IAM 역할 위에, 에이전트나 워크로드마다 **SPIFFE 형식의 아이덴티티**를 하나씩 붙인다. 역할은 여전히 권한을 정하고, 아이덴티티는 "그 역할로 지금 누가 움직이는지"를 나타낸다.
- 정책에서 이 아이덴티티를 조건으로 쓸 수 있고, CloudTrail에도 어떤 워크로드가 호출했는지 남는다.
- AWS 밖의 서비스도 AWS 자격 증명 없이 이 아이덴티티(JWT-SVID, X.509-SVID)를 검증할 수 있다.
- preview 단계에서는 EKS와 Bedrock AgentCore에서 쓸 수 있고, preview 기간에는 추가 요금이 없다. 다만 X.509 인증서를 쓰려고 Private CA를 붙이면 그 요금은 따로 나온다.

[액세스 키가 하나도 없는 AWS 계정](/posts/aws-no-access-keys/)에서 "서비스는 IAM 역할"이라고 정리했다. 그런데 역할 하나를 여러 워크로드가 같이 쓰면, CloudTrail에는 역할과 세션 이름(EC2라면 인스턴스 ID, Lambda라면 함수 이름)까지만 남고, 그 세션 안에서 어떤 워크로드가 불렀는지는 알 수 없다. 이번 발표는 바로 그 빈칸을 메운다.

[CloudWatch 알림을 Claude가 1차 분석하게 만들기](/posts/claude-routine-alert-analysis/)에서 에이전트에게 읽기 전용 조사 API를 열어 줬다. 에이전트가 늘어나면 "어느 에이전트가 무엇을 읽었는지"를 구분하고 싶어질 텐데, 그때 다시 볼 기능이다. 지금은 EKS와 AgentCore에서만 되니 당장 쓸 수는 없다.

## CloudWatch – OpenTelemetry 쪽으로 계속 간다

CloudWatch는 이번에도 OpenTelemetry 이야기가 많았다.

- **CloudWatch 프로파일(preview, 11월 29일)**: OpenTelemetry 기반의 상시 프로파일러다. 어느 함수가 CPU와 메모리를 가장 많이 쓰는지 플레임 그래프로 보고, 배포 전후 두 구간을 비교할 수 있다. preview 기간에는 추가 요금이 없다.
- **기본 OpenTelemetry enrichment 무료(11월 27일)**: AWS 서비스 지표에 붙이는 기본 OpenTelemetry 정보가 추가 요금 없이 제공된다. 리소스 태그를 붙이는 건 별도 요금이다.

[CloudWatch 에이전트를 붙였더니 Elastic Beanstalk 로그 스트리밍이 멈췄다](/posts/eb-cloudwatch-agent-log-streaming/)를 겪고 나서, 에이전트 설정 파일을 손으로 합치는 방식에 조금 지쳐 있었다. 수집 쪽이 OpenTelemetry로 모이면 그 설정도 한 가지 방식으로 정리될 수 있을 것 같다. 프로파일은 Java로 된 Kinesis 컨슈머에 붙여 보기 좋은 대상이다.

## 아직 소식이 없는 것

[돌아온 CodeCommit](/posts/aws-codecommit-back-to-ga/) 글에서 기다린다고 했던 **Git LFS**는 이번 re:Invent에서도 소식이 없었다. 1분기 예정이었으니 꽤 늦어지고 있다. Elastic Beanstalk도 눈에 띄는 발표가 없었다.

## 마치며

키노트만 보면 "올해도 AI"로 끝나는 re:Invent였다. 그런데 What's New를 한 달 치 거슬러 올라가 보니, 내가 지난 몇 달 동안 블로그에 적었던 문제들 중 몇 개가 조용히 풀려 있었다. lease 때문에 멈추던 컨슈머, 바깥을 못 부르던 엣지 함수, 인터넷에서만 오던 헬스 체커, 세션 안의 워크로드까지는 보이지 않던 CloudTrail.

가장 반가웠던 건 Kinesis 큐지만, 우리 스트림에는 아직 이르다. 다른 이유로 스트림을 On-demand로 옮길 일이 생기면, 순서에 기대지 않는 단순한 컨슈머부터 멱등 처리를 먼저 넣고 시험해 보겠다. 그때 따로 글로 정리하겠다.

## 참고

- [Amazon Kinesis Data Streams announces queues to simplify and reduce costs of real-time processing](https://aws.amazon.com/about-aws/whats-new/2026/11/kinesis-data-streams-queues/)
- [Amazon CloudFront Functions now supports network calls](https://aws.amazon.com/about-aws/whats-new/2026/11/cloudfront-functions-network-calls/)
- [Amazon CloudFront now supports self-service increases in AWS Service Quotas](https://aws.amazon.com/about-aws/whats-new/2026/11/cloudfront-self-service-quotas/)
- [Amazon Route 53 now supports health checks for private endpoints](https://aws.amazon.com/about-aws/whats-new/2026/11/route-53-private-endpoint-health-checks/)
- [Fast failover with Amazon Route 53 Private Endpoint Health Checks](https://aws.amazon.com/blogs/networking-and-content-delivery/fast-failover-with-amazon-route-53-private-endpoint-health-checks/)
- [AWS IAM announces support for agent and workload identity (preview)](https://aws.amazon.com/about-aws/whats-new/2026/12/aws-iam-agent-workload-identity/)
- [Agent and workload identity (Preview) - IAM 사용 설명서](https://docs.aws.amazon.com/IAM/latest/UserGuide/agent-workload-identity.html)
- [Amazon CloudWatch now supports profiles (preview)](https://aws.amazon.com/about-aws/whats-new/2026/11/amazon-cloudwatch-profiles-preview/)
- [Amazon CloudWatch announces basic OpenTelemetry enrichment at no additional cost](https://aws.amazon.com/about-aws/whats-new/2026/11/amazon-cloudwatch-opentelemetry-enrichment/)
