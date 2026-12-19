# OpenChurch

산소망교회가 여러 교회와 함께 만드는 오픈소스 디지털 사역 플랫폼입니다. 각 교회가 공통 제품을 설치하고 예배 안내, 설교, 주보, 새가족 안내를 교회 상황에 맞게 구성할 수 있도록 설계합니다.

OpenChurch is an open-source digital ministry platform developed by Sansomang Church. Our mission is to help churches worldwide use technology for worship, discipleship, fellowship, and community outreach.

**개발 상태** 현재는 저장소 구조와 설계 문서를 준비하는 단계입니다. 실행 가능한 제품과 설치 이미지는 아직 제공하지 않습니다.

## 저장소 둘러보기

| 경로 | 담당 범위 |
|---|---|
| [web](web/) | 교회 홈페이지와 관리 화면 |
| [api](api/) | 홈페이지 업무 API와 권한 검사 |
| [db](db/) | 데이터 표준, Flyway 변경과 명세 |
| [portal](portal/) | 프로젝트 소개와 릴리스 안내 |
| [ai](ai/) | 공통 AI 제공자 연동 |
| [broadcast](broadcast/) | 예배 방송 장비 통합 제어 |
| [infra](infra/) | 인프라 구성 예제 |
| [deploy](deploy/) | 설치와 복구 예제 |
| [examples](examples/) | 가상 교회 설정 예제 |
| [docs](docs/) | 설치·개발·운영 문서 |
| [.github](.github/) | 기여와 변경 검토 양식 |

## 시작하기

1. [공개 아키텍처](docs/architecture/README.md)에서 제품과 교회별 설정의 경계를 확인합니다.
2. [기여 방법](CONTRIBUTING.md)을 읽고 변경할 모듈을 선택합니다.
3. 보안 문제는 [보안 안내](SECURITY.md)에 따라 비공개로 제보합니다.

[MIT License](LICENSE) · [저장소 통합 기록](docs/migration.md)
