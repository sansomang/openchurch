export interface RoleItem {
  code: string;
  name: string;
  cat: "plan" | "arch" | "eng" | "broadcast";
  catLabel: string;
  members: string[];
  desc: string;
  meta: string;
}

export const AVATARS: Record<string, string> = {
  마중이: "/avatars/majungi.png",
  크리스: "/avatars/chris.png",
  투용스: "/avatars/twoyongs.png",
};

export const ROLES: RoleItem[] = [
  { code: "PM", name: "프로젝트 관리", cat: "plan", catLabel: "기획·디자인", members: ["마중이"], desc: "전체 로드맵과 Jira 일정, 예산, 주간·월간 배포 회차와 승인 이력을 관리합니다.", meta: "주요 산출물: 로드맵 · 회차 공지 · 승인 이력" },
  { code: "BA", name: "업무 분석", cat: "plan", catLabel: "기획·디자인", members: ["크리스"], desc: "교회 업무 요구사항을 정리하고 OpenTest 제안의 영향도 분류와 투표·채택 기준을 운영합니다.", meta: "주요 산출물: 요구사항 · 영향도 분류 · 집계 설명" },
  { code: "UI/UX", name: "화면·경험 설계", cat: "plan", catLabel: "기획·디자인", members: ["크리스"], desc: "모바일 친화적 예배 안내 동선과 접근성, 디자인 규칙 및 전후 비교 화면 기준을 설계합니다.", meta: "주요 산출물: 와이어프레임 · 디자인 시스템 · 접근성" },
  { code: "AA", name: "애플리케이션 아키텍트", cat: "arch", catLabel: "아키텍처·데이터", members: ["투용스"], desc: "MSA 서비스 모듈과 OpenAPI 계약, 권한 구조, 참가자 AI 연동 및 격리 설계를 맡습니다.", meta: "주요 기술: Spring Boot 4.2 · OpenAPI · AI 격리" },
  { code: "TA", name: "인프라 아키텍트", cat: "arch", catLabel: "아키텍처·데이터", members: ["마중이"], desc: "Azure 자원, 네트워크·보안·내부 CA, 비용 계측, 백업과 재해 복구(DR) 절차를 설계합니다.", meta: "주요 기술: Azure · Terraform · Docker · Traefik" },
  { code: "DA/DBA", name: "데이터 설계·관리", cat: "arch", catLabel: "아키텍처·데이터", members: ["마중이"], desc: "snake_case 표준 사전과 ERD, Flyway DDL 변경, 자동 명세화 CI 및 DB 시점 복원을 관리합니다.", meta: "주요 기술: PostgreSQL 18 · Flyway · PITR" },
  { code: "DEV", name: "소프트웨어 개발자", cat: "eng", catLabel: "개발·품질·운영", members: ["투용스"], desc: "웹·API·AI 어댑터와 예배 방송 통합 제어 프로그램 및 장비 어댑터를 설계·구현합니다.", meta: "주요 기술: React · TS · Java 25 · Spring · Companion" },
  { code: "QA", name: "품질 검증", cat: "eng", catLabel: "개발·품질·운영", members: ["크리스"], desc: "전후 비교 캡처, 투표·정기 배치, 보안·접근성, 최소 동접 100명 성능(서버 사양 증설 시 확대 가능)·DR 복구·현장 인수를 검증합니다.", meta: "주요 도구: Playwright · k6 · 보안/복구 시나리오" },
  { code: "OPS", name: "서비스 운영", cat: "eng", catLabel: "개발·품질·운영", members: ["크리스"], desc: "정기 배포와 사진 공개·철회 권한, 장애 시 정적 예배 안내 및 공지 절차를 운영합니다.", meta: "주요 업무: 주간/월간 배포 · 사진 검수 · 장애 대응" },
  { code: "AUDIO", name: "음향 엔지니어", cat: "broadcast", catLabel: "예배 방송 · 기술 자문", members: [], desc: "통합 제어 프로그램 개발 시 X32 기반 본당·온라인 송출 믹스 분리, 음색 튜닝과 청력 안전 기준에 대한 기술 자문을 담당합니다.", meta: "프로그램 개발 기술 자문 · 장비: Behringer X32 (48kHz USB)" },
  { code: "VIDEO", name: "영상 엔지니어", cat: "broadcast", catLabel: "예배 방송 · 기술 자문", members: [], desc: "통합 제어 프로그램 개발 시 ATEM 전환, OBS 화면 합성, FreeShow 가사·성경 자막 배치와 A/V 싱크 기준에 대한 기술 자문을 담당합니다.", meta: "프로그램 개발 기술 자문 · 장비: ATEM · OBS · FreeShow" },
  { code: "CAMERA", name: "카메라 엔지니어", cat: "broadcast", catLabel: "예배 방송 · 기술 자문", members: [], desc: "통합 제어 프로그램 개발 시 대표기도·설교 말씀 Cam 1, 경배와 찬양 Cam 2 구도와 PTZ 위치·포커스 프리셋 기준에 대한 기술 자문을 담당합니다.", meta: "프로그램 개발 기술 자문 · 영역: Cam 1/2 PTZ 구도 · 포커스 프리셋" },
  { code: "LIGHT", name: "조명 엔지니어", cat: "broadcast", catLabel: "예배 방송 · 기술 자문", members: [], desc: "통합 제어 프로그램 개발 시 예배 순서별 밝기·색온도·전환 속도와 카메라 노출 균형·수동 복귀 기준에 대한 기술 자문을 담당합니다.", meta: "프로그램 개발 기술 자문 · 비상/피난 조명 자동화 제외" },
  { code: "AVSYS", name: "방송 시스템 통합 엔지니어", cat: "broadcast", catLabel: "예배 방송 · 기술 자문", members: [], desc: "통합 제어 프로그램 개발 시 방송실 전용망·신호 경로·장비 단절 시 수동 전환과 통합 리허설 기준에 대한 기술 자문을 담당합니다.", meta: "프로그램 개발 기술 자문 · 영역: NDI · 유선 IP · 장애 복구" },
];

export type VendorCode = "ANTHROPIC" | "OPENAI";
export type BillingCycle = "MONTHLY" | "YEARLY";

export interface AiVendorCatalog {
  code: VendorCode;
  vendor: string;
  vendorKo: string;
  product: string;
  planBase: string;
  discount: string;
  plans: Record<BillingCycle, { label: string; usd: number; sub: string }>;
}

export const AI_VENDORS: AiVendorCatalog[] = [
  {
    code: "ANTHROPIC",
    vendor: "Anthropic",
    vendorKo: "앤트로픽",
    product: "Claude Team",
    planBase: "Standard 좌석 · AI 어시스턴트",
    discount: "약 68% 비영리 할인",
    plans: {
      MONTHLY: { label: "Claude Team · Standard (월간)", usd: 8, sub: "$8/월 (정가 $25 대비)" },
      YEARLY: { label: "Claude Team · Standard (연간)", usd: 96, sub: "$8/월 × 12개월 ($96/년)" },
    },
  },
  {
    code: "OPENAI",
    vendor: "OpenAI",
    vendorKo: "오픈AI",
    product: "ChatGPT Business",
    planBase: "Standard 좌석 · AI 어시스턴트",
    discount: "60% 비영리 할인",
    plans: {
      MONTHLY: { label: "ChatGPT Business · Standard (월간)", usd: 10, sub: "$10/월 (정가 $25 대비)" },
      YEARLY: { label: "ChatGPT Business · Standard (연간)", usd: 96, sub: "$8/월 연 결제 × 12개월 ($96/년)" },
    },
  },
];
