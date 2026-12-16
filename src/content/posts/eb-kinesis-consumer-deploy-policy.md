---
title: Kinesis 컨슈머를 Immutable로 배포하면 1분 넘게 멈춘다 – Elastic Beanstalk 배포 정책과 KCL 정상 종료
description: 인스턴스 하나짜리 Elastic Beanstalk 환경에서 KCL 컨슈머를 Immutable로 배포하면, 새 워커가 샤드를 이어받기까지 70~80초 동안 처리가 멈췄다. AllAtOnce로 바꾸고 KCL 정상 종료를 제대로 붙이자, 새 버전이 lease 만료를 기다리지 않고 바로 이어받게 됐다. 관리형 플랫폼 업데이트는 여전히 Immutable로 돈다는 점도 정리했다.
pubDate: 2026-12-04
tags: [aws, elastic-beanstalk, kinesis, kcl, systemd]
---

Kinesis 스트림을 읽는 컨슈머 앱(Java, KCL 3)을 Elastic Beanstalk(EB)에 올려 두었다. 처리량이 많지 않아 환경마다 인스턴스는 하나다. 배포 정책은 "안전해 보여서" Immutable로 골랐다. 새 인스턴스를 따로 띄워 검사가 통과한 뒤에야 옛 인스턴스를 내리니까, 배포가 잘못돼도 서비스는 그대로일 거라고 생각했다.

웹 서버라면 맞는 생각이다. 그런데 KCL 컨슈머에서는 오히려 처리가 더 오래 멈췄다.

## 증상: 배포할 때마다 1분 넘게 처리가 비었다

Immutable 배포를 하면 처리 로그에 매번 빈 구간이 생겼다.

- 옛 인스턴스의 로그가 어느 순간 뚝 끊긴다. 종료 로그(정상 종료를 시작했다, checkpoint 했다 같은 것)도 없다.
- 새 인스턴스는 그보다 먼저 떠 있었는데, 샤드를 이어받아 레코드를 처리하기 시작하는 건 **72~86초 뒤**였다.
- 새 워커는 마지막 checkpoint부터 다시 읽으므로, 그 사이 옛 워커가 처리하고 checkpoint 못 한 레코드는 한 번 더 처리된다.

레코드가 사라지지는 않는다. 하지만 1분 넘게 처리가 밀리고, 중복 처리도 생긴다.

## 원인: 워커가 두 개 뜨고, 옛 워커는 정상 종료 없이 사라진다

Immutable 배포의 순서를 KCL 입장에서 보면 이렇다.

```text
1. 새 인스턴스가 임시 오토스케일링 그룹에 뜬다     → 워커 B 시작. 하지만 lease는 아직 워커 A 것
2. 헬스 체크 통과를 기다린다                        → A가 계속 처리, B는 놀고 있음
3. 새 인스턴스를 원래 그룹으로 옮기고 옛 인스턴스 종료 → A가 사라짐 (정상 종료 로그 없음)
4. A의 lease가 만료되고, B에 다시 배정될 때까지      → 아무도 처리하지 않음
```

KCL은 워커가 lease를 직접 놓지 않으면, 다른 워커가 그 lease를 가져가기 전에 만료를 기다린다. 옛 워커가 정상 종료로 lease를 놓고 나갔다면 4번이 짧았겠지만, 옛 인스턴스는 종료 로그 하나 없이 끊겼다. EB가 만드는 `web.service`에는 네트워크와의 순서(`After=network.target` 같은 것)가 없다. 그래서 인스턴스가 꺼질 때 앱과 네트워크, 로그 에이전트가 함께 내려가고, 앱이 종료 처리를 하더라도 checkpoint 요청도 종료 로그도 밖으로 나가지 못한다. (아래에서 이 순서를 걸어 두었는데도 인스턴스 교체 때는 여전히 종료 로그가 없었다. 그 이유까지는 확인하지 못했다.)

결국 Immutable은 컨슈머에게 "새 워커가 미리 떠 있지만 아무것도 못 하는 시간" + "옛 워커가 lease를 쥔 채 사라지는 시간"을 만든다. 인스턴스가 하나뿐이라 이 공백을 메워 줄 다른 워커도 없다.

## AllAtOnce로 바꾸고 정상 종료를 붙였다

AllAtOnce는 같은 인스턴스에서 앱만 멈췄다가 새 버전으로 다시 띄운다. 새 워커가 미리 떠서 기다리는 일도 없고, 앱이 멈출 때 정상 종료를 할 기회가 있다. 대신 이 정상 종료가 제대로 동작해야 의미가 있다. 여기서 세 군데를 손봤다.

### 1. 앱이 멈출 때 KCL에 정상 종료를 요청한다

Spring Boot 앱이라 `SmartLifecycle`의 `stop()`에서 KCL `Scheduler`에 정상 종료를 요청하게 했다.

```java
@Override public void stop() {
    running = false;
    Scheduler current = scheduler;
    if (current == null) return;

    Future<Boolean> shutdown = current.startGracefulShutdown();
    try {
        shutdown.get(20, TimeUnit.SECONDS);
    } catch (TimeoutException | ExecutionException e) {
        logger.warn("Kinesis consumer did not stop gracefully, stopping without it.");
    } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
    }
}

@Override public int getPhase() {
    return Integer.MAX_VALUE;   // 가장 먼저 멈춘다
}
```

신경 쓴 점이 몇 가지 있다.

- **`DisposableBean.destroy()`가 아니라 `SmartLifecycle.stop()`을 쓴다.** Spring은 빈을 destroy하기 전에 Lifecycle 빈부터 멈춘다. 레코드를 처리할 때 쓰는 외부 연결 중에도 Lifecycle 빈인 것이 있어서, 그게 먼저 멈춰 버리면 정상 종료하는 동안 처리하는 레코드가 전부 실패한다. phase를 가장 높게 둬서 이 빈이 가장 먼저 멈추게 했다.
- **`Scheduler.shutdown()`은 부르지 않는다.** KCL이 아직 초기화 중이면 초기화가 끝날 때까지 몇 분씩 막힌다. 20초 안에 정상 종료가 안 끝나면 그냥 둔다. Scheduler 스레드는 daemon이라 프로세스와 함께 멈추고, lease는 만료된 뒤 다음 워커가 가져간다.

### 2. checkpoint 전에 KPL 버퍼부터 비운다

이 컨슈머는 처리 결과를 KPL로 내보낸다. KPL은 레코드를 버퍼에 넣기만 하고 나중에 묶어서 보낸다. 그래서 정상 종료 때 바로 checkpoint하면, **버퍼에 남은 레코드는 처리 완료로 표시된 채 프로세스와 함께 사라진다.**

```java
@Override
public void shutdownRequested(ShutdownRequestedInput input) {
    try {
        recordSender.flush();                // KPL 버퍼를 먼저 내보내고
        input.checkpointer().checkpoint();   // 그다음에 checkpoint
    } catch (ShutdownException | InvalidStateException e) {
        logger.error("Exception while checkpointing at requested shutdown. Giving up.", e);
    }
}
```

### 3. systemd가 KPL 자식 프로세스를 먼저 죽이지 않게 한다

EB(Amazon Linux 2023)는 앱을 `web.service`라는 systemd 서비스로 띄운다. systemd는 서비스를 멈출 때 기본값(`KillMode=control-group`)으로 **서비스에 속한 모든 프로세스에** SIGTERM을 보낸다.

KPL은 JVM 안이 아니라 네이티브 자식 프로세스(`kinesis_producer`)로 레코드를 보낸다. 이 자식이 JVM과 같이 SIGTERM을 받고 먼저 죽으면, 앱이 정상 종료하면서 KPL 버퍼를 비우려 해도 보낼 곳이 없다. 그래서 `KillMode=mixed`로 바꿨다. SIGTERM은 JVM에만 가고, 자식 프로세스는 JVM이 KPL을 닫으면서 정리한다.

```bash
# .platform/hooks/postdeploy/01_web_kill_mode.sh
sudo mkdir -p /etc/systemd/system/web.service.d
sudo tee /etc/systemd/system/web.service.d/kill-mode.conf > /dev/null <<'EOF'
[Service]
KillMode=mixed
EOF
sudo systemctl daemon-reload
```

같은 방식으로, 인스턴스가 꺼질 때 앱이 네트워크·DNS·CloudWatch 에이전트보다 **먼저** 멈추게 순서도 걸어 두었다. systemd는 종료할 때 `After=`의 반대 순서로 멈춘다. 이 순서가 없으면 앱이 KPL을 비우고 checkpoint하는 동안 네트워크가 끊기고, 종료 로그도 CloudWatch로 가지 않는다.

```bash
# .platform/hooks/postdeploy/02_stop_before_network.sh
sudo tee /etc/systemd/system/web.service.d/stop-before-network.conf > /dev/null <<'EOF'
[Unit]
Wants=network-online.target
After=network-online.target systemd-resolved.service amazon-cloudwatch-agent.service
EOF
sudo systemctl daemon-reload
```

### 훅은 postdeploy에 둔다

이 drop-in을 어느 단계에서 넣느냐도 중요하다. EB는 제자리 배포(AllAtOnce 등) 때 web 프로세스를 다시 등록하면서 `/etc/systemd/system/web.service.d`를 지운다. 처음에 `.ebextensions`의 `files`로 넣었을 때 이렇게 배포 한 번에 사라졌다. `prebuild`나 `predeploy` 훅도 등록보다 먼저 돌기 때문에 마찬가지로 지워진다. 새 인스턴스를 띄우는 Immutable 배포에서는 prebuild로 넣어도 남아 있어서, 배포 정책을 바꾸기 전에는 알아채기 어렵다.

그래서 등록이 끝난 뒤에 도는 `.platform/hooks/postdeploy/`에서 매번 넣고, 설정만 바꾸는 배포 때를 위해 `.platform/confighooks/postdeploy/`에도 같은 스크립트를 둔다. 실제로 걸렸는지는 인스턴스에서 확인할 수 있다.

```bash
systemctl show web.service -p KillMode -p After
```

## 결과

AllAtOnce로 배포하면 앱이 멈추면서 정상 종료 로그가 남는다(KPL flush → checkpoint → lease 반환). 정상 종료 자체는 5초 안팎에 끝난다. lease를 놓고 나가니 새 버전은 만료를 기다리지 않고 바로 샤드를 이어받고, 마지막 레코드까지 checkpoint했으니 다시 읽는 레코드도 거의 없다.

## 덤: checkpoint를 드물게 하면 공백이 아니라 "재처리"가 커진다

같은 문제를 다른 컨슈머에서 더 크게 겪었다. 그 앱은 checkpoint를 **180분에 한 번**만 하고, 종료할 때는 checkpoint를 하지 않았다. 그래서 배포할 때마다 새 워커가 몇 시간 전 위치부터 다시 읽었다.

- 처리 지연(iterator age)이 배포 직후 크게 튀었다.
- 밀린 레코드를 한꺼번에 다시 읽느라, 같은 스트림을 읽는 **다른 컨슈머**까지 읽기 한도(ProvisionedThroughputExceeded)에 걸렸다.

정상 종료 때 checkpoint하도록 고치면 평소 배포는 해결된다. 하지만 아래의 관리형 업데이트처럼 정상 종료를 못 하는 경로에서는 마지막 주기 checkpoint부터 다시 읽게 되므로, checkpoint 주기도 짧게 잡아 두는 게 좋다.

## 함정: 관리형 플랫폼 업데이트는 항상 Immutable이다

배포 정책을 AllAtOnce로 바꿔도 피할 수 없는 경우가 하나 있다. EB의 **관리형 플랫폼 업데이트**(유지 관리 시간에 플랫폼 버전을 자동으로 올리는 기능)는 환경의 배포 정책과 상관없이 **항상 Immutable 방식으로** 인스턴스를 교체한다.

실제로 관리형 업데이트가 돌았을 때도 Immutable 배포 때와 똑같았다. 옛 인스턴스 로그는 종료 로그 없이 끊겼고, 새 워커가 이어받기까지 1분 남짓 비었다. 위의 systemd 순서를 걸어 둔 뒤에도 마찬가지였다. 인스턴스를 통째로 내리는 경로에서는 앱의 정상 종료가 여전히 제대로 되지 않는다는 뜻이다.

그래서 지금은 이렇게 받아들이고 있다.

- 코드 배포는 AllAtOnce로 한다. 정상 종료가 확실히 되는 경로다.
- 관리형 플랫폼 업데이트는 1분 남짓의 공백과 일부 중복 처리를 감수한다. 레코드 유실은 없고(마지막 checkpoint부터 다시 읽는다), 유지 관리 시간을 트래픽이 적은 때로 잡아 둔다.
- 중복 처리에 민감하다면 처리 쪽을 멱등하게 만들어 두는 게 근본적인 대책이다. 특히 중복을 거르는 상태를 인스턴스 안에 두고 있다면, 인스턴스가 통째로 바뀔 때 그 상태도 같이 사라진다는 점을 기억해 두자.

## 정리

- Immutable 배포는 웹 서버에는 안전하지만, **KCL 컨슈머에는 워커 두 개 + lease 만료 대기**를 만든다. 인스턴스가 하나뿐인 컨슈머에서는 1분 넘게 처리가 멈췄다.
- 컨슈머는 AllAtOnce로 배포하고, 앱이 멈출 때 KCL 정상 종료가 **실제로** 되게 만들자. `startGracefulShutdown()`, checkpoint 전에 KPL flush, systemd `KillMode=mixed`와 종료 순서까지 챙겨야 한다.
- EB 관리형 플랫폼 업데이트는 배포 정책과 상관없이 Immutable이다. 이 경로의 공백은 피하기 어려우니, 유지 관리 시간과 멱등 처리로 대비한다.

## 참고

- [Deployment policies and settings - AWS Elastic Beanstalk](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.rolling-version-deploy.html)
- [Managed platform updates - AWS Elastic Beanstalk](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environment-platform-update-managed.html)
- [Platform hooks - AWS Elastic Beanstalk](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/platforms-linux-extend.hooks.html)
- [KCL concepts - Amazon Kinesis Data Streams](https://docs.aws.amazon.com/streams/latest/dev/kcl-concepts.html)
- [Migrate from KCL 2.x to KCL 3.x (shutdownRequested 구현) - Amazon Kinesis Data Streams](https://docs.aws.amazon.com/streams/latest/dev/kcl-migration-from-2-3.html)
- [Customizing the Nature of a Bean (SmartLifecycle) - Spring Framework](https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html)
- [systemd.kill (KillMode) - systemd](https://www.freedesktop.org/software/systemd/man/latest/systemd.kill.html)
- [systemd.unit (Before, After) - systemd](https://www.freedesktop.org/software/systemd/man/latest/systemd.unit.html)
