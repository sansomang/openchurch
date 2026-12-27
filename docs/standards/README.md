# 공통 SPEC Registry

OpenChurch/OpenTest 설계 기준 **v0.03**. 두 프레임워크에 적용하며 교회별 확장은 각 비공개 저장소에 둔다. 이 Registry는 최초 표준 구조와 필수 계약을 정의한 것으로, 각 기능 구현·검증 완료를 뜻하지 않는다.

| 경로 | 필수 산출물 | 주관 |
|---|---|---|
| [manifest.yaml](manifest.yaml) | 기준·문서 경로·검증 게이트 | PM/AA |
| [naming/rules.yaml](naming/rules.yaml) | Git/Docker/DB/API 식별 규칙 | TA/AA |
| [data/README.md](data/README.md) | 용어·도메인·코드·공공 표준 매핑 | DA/DBA |
| [apps/catalog.yaml](apps/catalog.yaml) | 기능 및 서비스 표준·상태 | BA/AA |
| [apps/spec-template.md](apps/spec-template.md) | App SPEC 및 수용시험 | BA/AA |
| [apis/README.md](apis/README.md) | OpenAPI 계약 | AA/DEV |
| [db/README.md](db/README.md) | DB/ERD/Flyway | DA/DBA |
| [schemas/README.md](schemas/README.md) | JSON Schema, 선언형 데이터 | AA |
| [policies/README.md](policies/README.md) | 보안·개인정보·승인·방송 | TA/QA |
| [fixtures/README.md](fixtures/README.md) | 합성 테스트 데이터 | QA |
| [monitoring/README.md](monitoring/README.md) | 지표·SLO·로그·추적 | TA |
| [analytics/README.md](analytics/README.md) | 집계 이벤트·개인정보 금지 | BA/DA |

신규 Jira 일감에는 App ID, SPEC 링크/커밋 SHA, 적용 설계 버전, 권한·데이터·API·UI·수용시험, 운영 영향, 담당 역할을 기록한다. 표준 누락 시 관련 역할 검토와 PM 승인 후 먼저 SPEC을 갱신한다. PR은 동일 manifest commit과 검증 결과를 참조한다. 고정 태그·이미지 digest·DB 마이그레이션 및 승인 기록으로 배포 후보를 구성한다.
