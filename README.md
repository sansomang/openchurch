# OpenChurch

산소망교회가 여러 교회와 함께 만드는 오픈소스 디지털 사역 플랫폼입니다. 각 교회가 공통 제품을 설치하고 예배 안내, 설교, 주보, 새가족 안내를 교회 상황에 맞게 구성할 수 있도록 설계합니다.

OpenChurch is an open-source digital ministry platform developed by Sansomang Church. Our mission is to help churches worldwide use technology for worship, discipleship, fellowship, and community outreach.

**개발 상태 (`v0.02`)** OpenChurch 포털(`web/`, `api/`, `db/`, `deploy/`, `compose.yaml`)의 로컬 Docker Compose 실행 버전 `v0.02`를 운영·개발 중입니다.

## 저장소 둘러보기

| 경로 | 담당 범위 |
|---|---|
| [web](web/) | OpenChurch 포털 공개 화면(`/`) 및 관리자 SPA(`/admin`) — React 19 · TypeScript · Vite · Nginx |
| [api](api/) | 실시간 환율 조회, 교회 AI 계정 신청, 관리자 인증·게시판 API — Java 25 LTS · Spring Boot 4.2 · Flyway |
| [db](db/) | 데이터 표준, 역할 분리 초기화 스크립트(`openchurch_app`/`openchurch_migrate`) |
| [portal](portal/) | 프로젝트 소개와 릴리스 안내 |
| [ai](ai/) | 공통 AI 제공자 연동 |
| [broadcast](broadcast/) | 예배 방송 장비 통합 제어 |
| [infra](infra/) | 인프라 구성 예제 |
| [deploy](deploy/) | 로컬 Traefik v3.3 라우팅 및 설치·복구 예제 |
| [examples](examples/) | 가상 교회 설정 예제 |
| [docs](docs/) | 설치·개발·운영 문서 |
| [.github](.github/) | 기여와 변경 검토 양식, CI 워크플로 |

## v0.02 로컬 스택 구성

| 서비스 | 기술 스택 | 연결 Docker 망 | 역할 |
|---|---|---|---|
| `openchurch-traefik` | Traefik v3.3 (파일 프로바이더) | `openchurch-web`, `openchurch-api` | 로컬 엣지 라우팅 (`/`·`/admin` → web, `/api` → api) |
| `openchurch-web` | React 19 · TypeScript · Vite 7 · Node 26 LTS · Nginx | `openchurch-web` | 공개 포털(`/`) 및 관리자 콘솔(`/admin`) |
| `openchurch-api` | Java 25 LTS · Spring Boot 4.2 · Flyway | `openchurch-api`, `openchurch-db` | 실시간 환율, AI 계정 신청, 동역자 지원·승인, 관리자 인증·게시판 API |
| `openchurch-db` | PostgreSQL 18 (`--data-checksums`, `wal_log_hints=on`) | `openchurch-db` (`internal: true`) | `openchurch_db` 전용 인스턴스 (DDL/DML 계정 분리) |

### 주요 기능 (`v0.02`)
- **동역자 모집 및 지원**: 14개 역할별 현재 운영자·실시간 지원자수 현황, 동역자 지원서 접수(복수 역할 선택, DB 저장, 지원자수 자동 반영), 방송실 사역 자체 운영·전문 엔지니어 기술 자문 안내, OpenTest 전후 비교 체험
- **교회 AI 계정 신청 (`Anthropic` · `OpenAI`)**:
  - `GET /api/exchange-rate` 실시간 USD/KRW 환율 조회 및 원화 산정(100원 단위 절상)
  - 익월 월간(1일~말일)·연간(1월 1일~12월 31일) 및 중도 신청(신청일+1 일할계산) 지원, 과거월 신청 차단
  - 신청자 이름·연락처·AI 사용 계정(`xxx@sansomang.com`, 포탈메일 가능) DB 저장 (`POST /api/ai-applications`) 및 소속/연령/휴대폰 주의사항 안내
- **관리자 콘솔 (`/admin`)**:
  - BCrypt 인증 + HttpOnly 세션 쿠키 기반 로그인
  - AI 계정 신청 내역 관리, 동역자 지원 내역 확인 및 승인 조치, 관리자 게시판(리치 텍스트 에디터) CRUD

## 로컬 실행 방법

```bash
cp .env.example .env
# .env 파일에서 DB 및 관리자 비밀번호를 변경하세요.
docker compose up -d --build
```

- 포털 메인: `http://localhost:8220`
- 관리자 페이지: `http://localhost:8220/admin` (로컬 예시 기본값은 [.env.example](.env.example) 참고)

## 시작하기

1. [공개 아키텍처](docs/architecture/README.md)에서 제품과 교회별 설정의 경계를 확인합니다.
2. [기여 방법](CONTRIBUTING.md)을 읽고 변경할 모듈을 선택합니다.
3. 보안 문제는 [보안 안내](SECURITY.md)에 따라 비공개로 제보합니다.

[MIT License](LICENSE) · [저장소 통합 기록](docs/migration.md)
