# OpenChurch

산소망교회가 여러 교회와 함께 만드는 오픈소스 디지털 사역 플랫폼입니다. 각 교회가 공통 제품을 설치하고 예배 안내, 설교, 주보, 새가족 안내를 교회 상황에 맞게 구성할 수 있도록 설계합니다.

OpenChurch is an open-source digital ministry platform developed by Sansomang Church.

**설계 기준 v0.03 · 구조 전환 개발 기반** — 아래 디렉터리는 이전 제품 코드를 보존하면서 공식 설계에 맞춰 분리한 것입니다. 새 프레임워크 기능의 구현 완료, 운영 배포 및 기존 운영 데이터 이전을 의미하지 않습니다.

## 저장소 둘러보기

| 경로 | 담당 범위 |
|---|---|
| [frameworks/openchurch](frameworks/openchurch/) | OPCH 공통 웹·API·DB |
| [frameworks/opentest](frameworks/opentest/) | OPTT 공통 웹·API·DB·AI·격리 preview(개발 예정) |
| [docs](docs/) | 설계·표준·개발·운영 가이드 |
| [monitoring](monitoring/) | 공통 관측·분석 예시 |
| [tools](tools/) | 공통 검증·개발·마이그레이션 도구 |
| [broadcast](broadcast/) | 예배 방송 장비 통합 제어 |
| [examples](examples/) | 가상 교회 설정 예제 |
| [.github](.github/) | 기여와 변경 검토 양식, CI 워크플로 |

## 로컬 개발: 이전 제품의 OPCH 호환 스택

기존 웹/API/DB 동작을 보존한 개발 환경입니다. 관리 기능은 관리자 인가를 요구합니다. AI 계정 신청 접수는 차단 상태를 유지합니다. 기존 DB 스키마/계정·볼륨 변경, OpenTest 기능 구현, 의존성 업그레이드 및 운영 배포는 별도 작업입니다.

이 예시는 **개발 전용이며 생산 환경에 연결하지 마세요**. 격리된 로컬 Docker 환경에서 빈 테스트 DB 또는 합성 자료를 사용합니다. 기존 실행 스택 또는 운영 복구 볼륨과 같은 Docker 호스트를 공유하지 마세요. 기본 네트워크 대역은 호스트와 충돌 여부를 먼저 확인합니다.

```bash
cp .env.example .env
# .env에서 네 가지 비밀번호를 강력한 서로 다른 값으로 입력하세요.
# OPENCHURCH_DB_SUPERUSER_PASSWORD, OPENCHURCH_DB_MIGRATE_PASSWORD,
# OPENCHURCH_DB_APP_PASSWORD, OPENCHURCH_ADMIN_PASSWORD
docker compose config --quiet
docker compose up -d --build
```

- 웹: `http://localhost:8220/`
- 관리자 페이지: `http://localhost:8220/admin` (명시적으로 설정한 사용자·비밀번호)
- DB는 내부 Docker 네트워크에서만 접근할 수 있습니다. 빈 비밀번호나 설정 누락 시 실행을 중단합니다.
- 루트 `compose.yaml`은 이전 제품 동작을 확인하기 위한 로컬 실행 진입점입니다. 새 운영 배포 Compose는 별도 승인된 구성과 고정 digest를 사용합니다.
- 동작 검증 및 변경 과정에서 비밀값이나 실제 교회 자료는 출력·기록·커밋하지 않습니다.

## 시작하기

1. [공개 아키텍처](docs/architecture/README.md)에서 공통 제품과 교회별 설정의 경계를 확인합니다.
2. [표준 Registry](docs/standards/README.md)와 [manifest](docs/standards/manifest.yaml), [개발 가이드](GUIDELINE.md)를 확인합니다.
3. [기여 방법](CONTRIBUTING.md)을 읽고 변경할 모듈을 선택합니다.
4. 보안 문제는 [보안 안내](SECURITY.md)에 따라 비공개로 제보합니다.

[MIT License](LICENSE) · [저장소 통합 기록](docs/migration.md)
