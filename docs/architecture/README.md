# OpenChurch 공통 설계

교회 홈페이지는 승인된 제품 버전과 자체 데이터베이스로 동작합니다. 프로젝트 포털이 중단돼도 홈페이지에서 예배 안내를 조회할 수 있어야 합니다.

| 구성 요소 | 역할 | 데이터 경계 |
|---|---|---|
| web | React와 TypeScript로 공개 화면과 관리 화면 제공 | API를 통해서만 데이터 조회 |
| api | Spring Boot에서 인증, 권한, 업무 규칙 처리 | 교회별 PostgreSQL에만 접근 |
| db | PostgreSQL 18과 Flyway로 버전 관리 | 인스턴스·계정·볼륨·복구 경로 분리 |
| portal | 공통 제품 소개와 배포 안내 | 회원 데이터 접근 금지 |

## 교회별 적용

교회 코드가 example이면 웹 서비스는 example-home-web, API는 example-home-api, DB 서비스는 example-home-db, 논리 DB는 example_home_db로 구분합니다. 실제 환경 설정과 운영 데이터는 교회별 비공개 영역에 둡니다.

제안 검증에는 합성 데이터만 사용합니다. 투표 결과는 사람이 검토하고, 운영 배포와 복구는 권한을 가진 담당자가 승인합니다.
