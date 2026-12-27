# OpenChurch 개발 및 기여 가이드

설계 기준 v0.03. 이 가이드는 설계 승인 이후 신규 업무를 공통 표준과 연결합니다. 실제 기능 구현·검수·운영 배포·유료 지출의 승인은 별도입니다.

## 1. 공통 기준 확인

- [아키텍처](docs/architecture/README.md)와 [공통 SPEC Registry](docs/standards/README.md)를 먼저 확인합니다.
- [manifest](docs/standards/manifest.yaml)의 기준 버전·commit SHA와 [App Catalog](docs/standards/apps/catalog.yaml)의 App ID를 업무에 연결합니다.
- [네이밍](docs/standards/naming/rules.yaml), [App SPEC](docs/standards/apps/spec-template.md), [보안·승인 정책](docs/standards/policies/README.md)을 참고합니다. 새로운 기준이 필요하면 구현 전에 관련 담당자의 검토 및 승인으로 SPEC에 반영합니다.

## 2. 업무·구현·검수

1. 이슈에 목적, App ID, 적용 설계 버전, 승인된 SPEC 및 commit SHA, 화면/권한/DB/API·데이터·테스트 기준, 담당 역할을 기록합니다.
2. [OPCH](frameworks/openchurch/)와 [OPTT](frameworks/opentest/)의 독립 경계를 준수합니다. 교회별 정책·운영 구성은 해당 교회의 비공개 영역에서 관리합니다.
3. 작업 브랜치의 PR에서는 같은 SPEC 기준, 변경 영향·테스트·복구 방법을 확인합니다. 개인정보·운영 자격·실제 인프라 정보는 공개 저장소와 로그에서 제외합니다.
4. 기존 CI와 해당되는 검수 게이트의 결과를 기록합니다. 아직 구현되지 않은 게이트는 미검증으로 표기하며 검사를 통과한 것으로 간주하지 않습니다.
5. 지정 승인자가 독립 검토하며 보호 규칙을 충족한 뒤 코드 병합을 진행합니다. 운영 서버 배포는 별도 독립 승인·고정 digest·복구 검증을 선행합니다.

[기여 규칙](CONTRIBUTING.md)과 [보안 문제 제보](SECURITY.md)를 따릅니다.
