import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AI_VENDORS,
  AVATARS,
  ROLES,
  type BillingCycle,
  type VendorCode,
} from "../data/roles";
import {
  fetchExchangeRate,
  fetchVolunteerRoleCounts,
  submitAiApplication,
  submitVolunteerApplication,
  type AiApplicationDetail,
  type ExchangeRateSnapshot,
  type VolunteerApplicationDetail,
} from "../api";

interface PortalPageProps {
  onNavigate: (path: string) => void;
}

// 비영리단체 인증 완료 전까지 정식 접수 대신 안내 + 신청 결과 예시를 표시합니다.
const AI_NONPROFIT_PENDING = true;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getBrowserTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function getBrowserYearMonth(offsetMonths = 0): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  return `${target.getFullYear()}-${pad2(target.getMonth() + 1)}`;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function ceilTo100Krw(rawKrw: number): number {
  if (!Number.isFinite(rawKrw) || rawKrw <= 0) return 100;
  const normalized = Math.round(rawKrw * 1e6) / 1e6;
  return Math.ceil(normalized / 100) * 100;
}

interface BillingCalculation {
  periodText: string;
  billableDays: number;
  totalDays: number;
  isProrated: boolean;
  amountKrw: number;
  ruleLabel: string;
}

function computeBilling(
  monthStr: string,
  cycle: BillingCycle,
  unitUsd: number,
  fxRate: number,
  todayIso: string,
  currentMonth: string
): BillingCalculation {
  const [yStr, mStr] = (monthStr || currentMonth).split("-");
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = parseInt(mStr, 10) || new Date().getMonth() + 1;

  const [tyStr, tmStr, tdStr] = todayIso.split("-");
  const ty = parseInt(tyStr, 10) || y;
  const tm = parseInt(tmStr, 10) || m;
  const td = parseInt(tdStr, 10) || 1;

  const isCurrentMonthMidJoin = monthStr === currentMonth;
  const startDate = isCurrentMonthMidJoin ? new Date(ty, tm - 1, td + 1) : new Date(y, m - 1, 1);
  const endDate = cycle === "MONTHLY" ? new Date(y, m, 0) : new Date(y, 11, 31);

  const startUtc = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const endUtc = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  const billableDays = Math.max(1, Math.round((endUtc - startUtc) / 86400000) + 1);
  const totalDays = cycle === "MONTHLY" ? new Date(y, m, 0).getDate() : isLeapYear(y) ? 366 : 365;
  const isProrated = billableDays < totalDays;

  const rawKrw = isProrated
    ? (unitUsd * fxRate * billableDays) / totalDays
    : unitUsd * fxRate;
  const amountKrw = ceilTo100Krw(rawKrw);

  const startFormatted = `${startDate.getFullYear()}.${pad2(startDate.getMonth() + 1)}.${pad2(startDate.getDate())}`;
  const endFormatted = `${endDate.getFullYear()}.${pad2(endDate.getMonth() + 1)}.${pad2(endDate.getDate())}`;

  let ruleLabel: string;
  if (isProrated) {
    ruleLabel =
      cycle === "MONTHLY"
        ? `중도 신청 · 일할 ${billableDays}/${totalDays}일 (신청일+1 ~ 말일)`
        : isCurrentMonthMidJoin
        ? `중도 신청 · 일할 ${billableDays}/${totalDays}일 (신청일+1 ~ 12.31)`
        : `연도 중도 · 일할 ${billableDays}/${totalDays}일 (12.31까지)`;
  } else {
    ruleLabel = cycle === "MONTHLY" ? "월간 정액 (1일 ~ 말일)" : "연간 정액 (1월 1일 ~ 12월 31일)";
  }

  return {
    periodText: `${startFormatted} ~ ${endFormatted}`,
    billableDays,
    totalDays,
    isProrated,
    amountKrw,
    ruleLabel,
  };
}

function formatKrw(amount: number): string {
  return `${Math.round(amount).toLocaleString("ko-KR")}원`;
}

function formatDateTimeKst(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function PortalPage({ onNavigate }: PortalPageProps) {
  // OpenTest interactive demo state
  const [demoMode, setDemoMode] = useState<"before" | "after">("before");
  const [demoRegistered, setDemoRegistered] = useState(false);

  // 14 roles filter/search state
  const [activeCat, setActiveCat] = useState<string>("all");
  const [roleQuery, setRoleQuery] = useState("");

  // Toast notification
  const [toastMsg, setToastMsg] = useState<string>("");
  const toastTimer = useRef<number | null>(null);

  const showToast = (text: string) => {
    setToastMsg(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(""), 3600);
  };

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  // Volunteer role applicant counts & application modal state
  const [roleCounts, setRoleCounts] = useState<Record<string, number>>({});
  const [totalVolunteerApps, setTotalVolunteerApps] = useState(0);
  const [volModalOpen, setVolModalOpen] = useState(false);
  const [volRoles, setVolRoles] = useState<string[]>([]);
  const [volName, setVolName] = useState("");
  const [volContact, setVolContact] = useState("");
  const [volAffiliation, setVolAffiliation] = useState("");
  const [volAvailability, setVolAvailability] = useState("");
  const [volExperience, setVolExperience] = useState("");
  const [volPortfolio, setVolPortfolio] = useState("");
  const [volSubmitting, setVolSubmitting] = useState(false);
  const [volError, setVolError] = useState<string | null>(null);
  const [volResult, setVolResult] = useState<VolunteerApplicationDetail | null>(null);

  const loadRoleCounts = async () => {
    try {
      const res = await fetchVolunteerRoleCounts();
      setRoleCounts(res.roleCounts || {});
      setTotalVolunteerApps(res.totalApplications || 0);
    } catch {
      // Keep default zeros if initial load fails
    }
  };

  useEffect(() => {
    void loadRoleCounts();
  }, []);

  useEffect(() => {
    if (!volModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setVolModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [volModalOpen]);

  const openVolunteerModal = (preselectRole?: string) => {
    setVolError(null);
    setVolResult(null);
    if (preselectRole) {
      setVolRoles([preselectRole]);
    } else if (volRoles.length === 0) {
      setVolRoles([]);
    }
    setVolModalOpen(true);
  };

  const toggleVolRole = (code: string) => {
    setVolRoles((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
    setVolError(null);
  };

  const handleVolunteerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVolError(null);
    setVolResult(null);

    if (volRoles.length === 0) {
      setVolError("희망 역할을 1개 이상 선택해 주세요.");
      return;
    }
    if (!volName.trim()) {
      setVolError("이름 또는 닉네임을 입력해 주세요.");
      return;
    }
    if (!volContact.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(volContact.trim())) {
      setVolError("이메일 주소를 올바르게 입력해 주세요.");
      return;
    }

    setVolSubmitting(true);
    try {
      const saved = await submitVolunteerApplication({
        applicantName: volName.trim(),
        applicantContact: volContact.trim(),
        affiliation: volAffiliation.trim() || undefined,
        availability: volAvailability.trim() || undefined,
        experienceMemo: volExperience.trim() || undefined,
        portfolioUrl: volPortfolio.trim() || undefined,
        roleCodes: volRoles,
      });
      setVolResult(saved.application);
      setRoleCounts(saved.roleCounts.roleCounts || {});
      setTotalVolunteerApps(saved.roleCounts.totalApplications || 0);
      setVolName("");
      setVolContact("");
      setVolAffiliation("");
      setVolAvailability("");
      setVolExperience("");
      setVolPortfolio("");
      setVolRoles([]);
      showToast(`동역자 지원서(${saved.application.applicationCode})가 정상 접수되었습니다.`);
    } catch (err) {
      setVolError(err instanceof Error ? err.message : "지원서 등록 중 오류가 발생했습니다.");
    } finally {
      setVolSubmitting(false);
    }
  };

  // Live exchange rate & AI account application state
  const browserToday = useMemo(() => getBrowserTodayIso(), []);
  const browserCurrentMonth = useMemo(() => getBrowserYearMonth(0), []);
  const browserNextMonth = useMemo(() => getBrowserYearMonth(1), []);
  const [fx, setFx] = useState<ExchangeRateSnapshot | null>(null);
  const [fxLoading, setFxLoading] = useState(true);
  const [startMonth, setStartMonth] = useState<string>(browserNextMonth);
  const [vendorSelection, setVendorSelection] = useState<
    Record<VendorCode, { selected: boolean; cycle: BillingCycle }>
  >({
    ANTHROPIC: { selected: true, cycle: "MONTHLY" },
    OPENAI: { selected: false, cycle: "YEARLY" },
  });
  const [applicantName, setApplicantName] = useState("");
  const [applicantPhone, setApplicantPhone] = useState("");
  const [aiAccountEmail, setAiAccountEmail] = useState("");
  const [applicantNote, setApplicantNote] = useState("");
  const [aiSubmitting, setAiSubmitting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiApplicationDetail | null>(null);

  const loadExchangeRate = async (refresh = false) => {
    setFxLoading(true);
    try {
      const snapshot = await fetchExchangeRate(refresh);
      setFx(snapshot);
      const effectiveMin = snapshot.minStartMonth || browserCurrentMonth;
      setStartMonth((prev) => (prev < effectiveMin ? snapshot.nextYearMonth || effectiveMin : prev));
    } catch {
      setFx({
        usdToKrw: 1400,
        source: "참고 환율 (실시간 조회 지연 시 기본값)",
        live: false,
        fetchedAt: new Date().toISOString(),
        today: browserToday,
        currentYearMonth: browserCurrentMonth,
        nextYearMonth: browserNextMonth,
        minStartMonth: browserCurrentMonth,
        midMonthAllowed: true,
      });
    } finally {
      setFxLoading(false);
    }
  };

  useEffect(() => {
    void loadExchangeRate(false);
  }, []);

  const todayIso = fx?.today || browserToday;
  const currentMonth = fx?.currentYearMonth || browserCurrentMonth;
  const nextMonth = fx?.nextYearMonth || browserNextMonth;
  const midMonthAllowed = fx?.midMonthAllowed ?? true;
  const minMonth = fx?.minStartMonth || (midMonthAllowed ? currentMonth : nextMonth);
  const activeRate = fx?.usdToKrw ?? 1400;
  const isInvalidStartMonth = Boolean(startMonth && startMonth < minMonth);
  const isCurrentMonthMidJoin = startMonth === currentMonth && midMonthAllowed;

  const selectedVendorEntries = useMemo(() => {
    return AI_VENDORS.filter((v) => vendorSelection[v.code].selected).map((v) => {
      const cycle = vendorSelection[v.code].cycle;
      const plan = v.plans[cycle];
      const calc = computeBilling(startMonth, cycle, plan.usd, activeRate, todayIso, currentMonth);
      return {
        vendor: v,
        cycle,
        plan,
        krw: calc.amountKrw,
        period: calc.periodText,
        calc,
      };
    });
  }, [vendorSelection, activeRate, startMonth, todayIso, currentMonth]);

  const totalKrw = useMemo(
    () => selectedVendorEntries.reduce((sum, item) => sum + item.krw, 0),
    [selectedVendorEntries]
  );

  // Roster summary
  const rosterStats = useMemo(() => {
    const unique = new Set<string>();
    let covered = 0;
    ROLES.forEach((r) => {
      if (r.members.length > 0) covered += 1;
      r.members.forEach((m) => unique.add(m));
    });
    return {
      uniqueCount: unique.size,
      coveredCount: covered,
      openCount: ROLES.length - covered,
    };
  }, []);

  const filteredRoles = useMemo(() => {
    const kw = roleQuery.trim().toLowerCase();
    return ROLES.filter((r) => {
      const matchCat = activeCat === "all" || r.cat === activeCat;
      const searchStr = `${r.code} ${r.name} ${r.catLabel} ${r.desc} ${r.meta}`.toLowerCase();
      return matchCat && (!kw || searchStr.includes(kw));
    });
  }, [activeCat, roleQuery]);

  const handleToggleVendor = (code: VendorCode, checked: boolean) => {
    setVendorSelection((prev) => ({
      ...prev,
      [code]: { ...prev[code], selected: checked },
    }));
    setAiResult(null);
    setAiError(null);
  };

  const handleChangeCycle = (code: VendorCode, cycle: BillingCycle) => {
    setVendorSelection((prev) => ({
      ...prev,
      [code]: { selected: true, cycle },
    }));
    setAiResult(null);
    setAiError(null);
  };

  const handleAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiError(null);
    setAiResult(null);

    if (isInvalidStartMonth) {
      setAiError(`신청 가능한 최소 시작월(${minMonth}) 이전 달은 신청할 수 없습니다.`);
      return;
    }
    if (selectedVendorEntries.length === 0) {
      setAiError("신청할 벤더사(Anthropic 또는 OpenAI) 계정을 1개 이상 선택해 주세요.");
      return;
    }

    if (AI_NONPROFIT_PENDING) {
      const ymCode = (startMonth || nextMonth).replace("-", "");
      const nowIso = new Date().toISOString();
      const previewItems = selectedVendorEntries.map((entry, idx) => {
        const [sPart, ePart] = entry.period.split("~").map((p) => p.trim().replace(/\./g, "-"));
        return {
          id: idx + 1,
          vendorCode: entry.vendor.code,
          vendorName: entry.vendor.vendor,
          productName: entry.vendor.product,
          planName: entry.calc.isProrated
            ? `${entry.plan.label} · 일할 ${entry.calc.billableDays}/${entry.calc.totalDays}일`
            : entry.plan.label,
          billingCycle: entry.cycle,
          unitUsd: entry.plan.usd,
          amountKrw: entry.krw,
          usageStartDate: sPart || todayIso,
          usageEndDate: ePart || todayIso,
        };
      });
      setAiResult({
        id: 0,
        applicationCode: `AI-${ymCode}-0001 (예시)`,
        applicantName: applicantName.trim() || "홍길동 (예시)",
        applicantPhone: applicantPhone.trim() || "010-1234-5678",
        aiAccountEmail: aiAccountEmail.trim() || "gildong@sansomang.com",
        applicantNote: applicantNote.trim() || null,
        startMonth: startMonth || nextMonth,
        fxRateKrw: activeRate,
        fxSource: fx?.source || "실시간 환율",
        fxIsLive: fx?.live ?? true,
        fxFetchedAt: fx?.fetchedAt || nowIso,
        totalUsd: selectedVendorEntries.reduce((sum, item) => sum + item.plan.usd, 0),
        totalKrw,
        applicationStatus: "PENDING",
        adminMemo: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        items: previewItems,
      });
      showToast("현재 비영리단체 인증을 신청 중이며, 인증 완료 후 정식 이용이 가능합니다. 아래 신청 결과 예시를 확인해 주세요.");
      return;
    }

    setAiSubmitting(true);
    try {
      const saved = await submitAiApplication({
        applicantName: applicantName.trim(),
        applicantPhone: applicantPhone.trim(),
        aiAccountEmail: aiAccountEmail.trim(),
        applicantNote: applicantNote.trim() || undefined,
        startMonth,
        items: selectedVendorEntries.map((entry) => ({
          vendorCode: entry.vendor.code,
          billingCycle: entry.cycle,
        })),
      });
      setAiResult(saved);
      setApplicantName("");
      setApplicantPhone("");
      setAiAccountEmail("");
      setApplicantNote("");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "신청 저장 중 오류가 발생했습니다.");
    } finally {
      setAiSubmitting(false);
    }
  };

  return (
    <>
      {/* Navigation */}
      <header className="navbar">
        <div className="container nav-inner">
          <a className="brand" href="#top">
            <div className="brand-mark">OC</div>
            <div className="brand-text">
              <strong>OpenChurch</strong>
              <span>openchurch.sansomang.com</span>
            </div>
          </a>
          <nav className="nav-links" aria-label="주요 메뉴">
            <a href="#vision">무엇을 만드나요</a>
            <a href="#opentest">참여 절차</a>
            <a href="#recruit">모집 분야 (14)</a>
            <a href="#ai-account">AI 계정 신청</a>
            <a href="#tech">기술·원칙</a>
            <a href="#faq">자주 묻는 질문</a>
          </nav>
          <div className="nav-actions">
            <a
              className="btn btn-outline btn-sm"
              href="https://github.com/sansomang/openchurch"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openVolunteerModal()}
            >
              참여 지원하기
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="hero">
          <div className="container hero-grid">
            <div>
              <div className="hero-badge">
                <span className="dot" /> 14개 전 분야 상시 모집 · 오픈소스 프로젝트
              </div>
              <h1>
                예배를 더 깊게,
                <br />
                교회 홈페이지를 <em>함께 만드는</em>
                <br />
                디지털플랫폼
              </h1>
              <p className="hero-lead">
                OpenChurch는 여러 교회가 함께 개발하고 각 교회에 적용하는 오픈소스 플랫폼입니다.
                안정적인 예배·말씀 홈페이지, 성도가 직접 화면 개선안을 제안·투표하는{" "}
                <strong>OpenTest</strong>, 그리고 본당과 온라인 예배의 몰입을 높이는{" "}
                <strong>방송실 올인원 통합 제어</strong>를 함께 만들어 갑니다.
              </p>
              <div className="hero-cta">
                <button
                  type="button"
                  className="btn btn-warm btn-lg"
                  onClick={() => openVolunteerModal()}
                >
                  지금 동역자로 지원하기 →
                </button>
                <a className="btn btn-ghost-light btn-lg" href="#ai-account">
                  교회 AI 계정 신청하기
                </a>
              </div>
              <div className="hero-stats">
                <div className="stat-item">
                  <strong>14개 분야</strong>
                  <span>기획·개발·인프라·방송 상시 모집</span>
                </div>
                <div className="stat-item">
                  <strong>오픈소스</strong>
                  <span>교회가 함께 만들고 함께 나누는 제품</span>
                </div>
                <div className="stat-item">
                  <strong>전문가 참여</strong>
                  <span>운영·기술 자문 및 커뮤니티 활동 참여</span>
                </div>
              </div>
            </div>

            <aside className="flow-panel" aria-label="OpenChurch 동작 흐름">
              <div className="flow-panel-head">
                <strong>OpenChurch 생태계 순환 구조</strong>
                <span>v0.02</span>
              </div>
              <div className="flow-list">
                <div className="flow-node">
                  <div className="flow-num">01</div>
                  <div>
                    <strong>OpenChurch 공통 제품</strong>
                    <p>공개 저장소에서 웹·API·DB·방송 제어의 승인된 릴리스를 함께 개발합니다.</p>
                  </div>
                </div>
                <div className="flow-node">
                  <div className="flow-num">02</div>
                  <div>
                    <strong>산소망교회 홈페이지 적용</strong>
                    <p>승인된 버전에 교회 테마·예배 안내·말씀·사진 보호 기능을 적용해 안정적으로 운영합니다.</p>
                  </div>
                </div>
                <div className="flow-node highlight">
                  <div className="flow-num">03</div>
                  <div>
                    <strong>OpenTest 참여 · 비교 · 투표</strong>
                    <p>성도가 개인 AI로 개선안을 만들고 합성 데이터로 전후 화면을 비교해 즉시 투표합니다.</p>
                  </div>
                </div>
                <div className="flow-node">
                  <div className="flow-num">04</div>
                  <div>
                    <strong>검증 · 독립 승인 · 정기 배포</strong>
                    <p>채택된 안건은 QA·보안 검사와 사람 승인을 거쳐 주간·월간 정기 배치로 안전하게 반영됩니다.</p>
                  </div>
                </div>
              </div>
              <div className="flow-foot">
                <span>
                  OpenTest는 운영 DB에 직접 쓰지 않으며, 모든 운영 반영은 담당자가 최종 승인합니다.
                </span>
              </div>
            </aside>
          </div>
        </section>

        {/* Section 1: What We Build */}
        <section id="vision" className="block">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">What We Build</span>
              <h2>OpenChurch가 해결하고자 하는 4가지 과제</h2>
              <p>
                예배의 본질에 집중할 수 있도록 안정성·참여성·개인정보 보호·예배 품질을 하나의
                아키텍처로 설계했습니다.
              </p>
            </div>
            <div className="pillars">
              <article className="pillar-card">
                <div className="pillar-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <path d="M3 10h18" />
                    <path d="M9 20v-10" />
                  </svg>
                </div>
                <h3>1. 여러 교회가 함께 쓰는 오픈소스 홈페이지</h3>
                <p>
                  공통 제품(<code>openchurch</code>)을 버전 단위로 배포하고, 각 교회는 독립된 DB와
                  테마 설정으로 안전하게 도입합니다. 주일 <strong>최소 동시접속 100명</strong> 안정
                  운영(자체 시스템의 서버 사양 증설 시 동접수 확대 가능), 장애 시 5분 이내 정적
                  예배 안내 및 리전 간 재해 복구(DR)까지 설계합니다.
                </p>
                <div className="tag-row">
                  <span className="tag">MSA 독립 서비스</span>
                  <span className="tag">최소 동접 100명</span>
                  <span className="tag">정적 예배 안내 5분</span>
                </div>
              </article>

              <article className="pillar-card">
                <div className="pillar-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                </div>
                <h3>2. 성도가 직접 참여하는 OpenTest 개선 문화</h3>
                <p>
                  지정 참가자가 평소 쓰는 개인 AI로 만든 화면 변경안(JSON)을 가져와 격리된 환경에서
                  전후 화면을 비교하고 즉시 투표를 엽니다. 영향도에 따라 주간·월간 정기 배포로
                  투명하게 반영합니다.
                </p>
                <div className="tag-row">
                  <span className="tag">전후 화면 비교 캡처</span>
                  <span className="tag">등록 즉시 투표 개설</span>
                  <span className="tag">주간·월간 정기 배포</span>
                </div>
              </article>

              <article className="pillar-card">
                <div className="pillar-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polygon points="23 7 16 12 23 17 23 7" />
                    <rect x="1" y="5" width="15" height="14" rx="2" />
                  </svg>
                </div>
                <h3>3. 예배 방송실 올인원(All-in-One) 통합 제어</h3>
                <p>
                  음향(X32), 영상 스위처(ATEM), 자막(FreeShow), 송출(OBS), PTZ 카메라(대표기도·설교
                  Cam 1 / 경배와 찬양 Cam 2), 조명을 예배 순서 프리셋으로 통합 제어합니다.
                </p>
                <div className="tag-row">
                  <span className="tag">본당·송출 믹스 분리</span>
                  <span className="tag">예배 순서 원터치</span>
                  <span className="tag">수동 안전 복귀 보장</span>
                </div>
              </article>

              <article className="pillar-card">
                <div className="pillar-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <circle cx="12" cy="11" r="3" />
                  </svg>
                </div>
                <h3>4. 성도 초상권과 개인정보를 지키는 사진 보호</h3>
                <p>
                  사진 등록 시 얼굴 위치를 감지해 비회원에게는 검수된 모자이크본만 공개합니다.
                  정회원은 매 요청마다 회원 자격과 사진별 공개 범위를 확인한 뒤 EXIF가 제거된 열람
                  최적화본을 안전하게 조회합니다.
                </p>
                <div className="tag-row">
                  <span className="tag">인물 식별 없음</span>
                  <span className="tag">EXIF·GPS 자동 제거</span>
                  <span className="tag">철회 시 즉시 차단</span>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Section 2: OpenTest Walkthrough */}
        <section id="opentest" className="block alt">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">Participatory Development</span>
              <h2>성도의 작은 제안이 홈페이지에 반영되기까지</h2>
              <p>
                개발자가 아니어도 괜찮습니다. 평소 사용하는 AI로 개선 아이디어를 시험하고, 공동체의
                투표와 검증을 거쳐 반영합니다.
              </p>
            </div>

            <div className="opentest-wrap">
              <div className="steps-list">
                <div className="step-item">
                  <div className="step-num">01</div>
                  <div>
                    <strong>기준 화면 선택 &amp; 개인 AI로 변경안 작성</strong>
                    <p>
                      대상 화면의 기준 프롬프트를 복사해 개인 AI에 입력하고, 생성된 선언형 JSON
                      변경안을 가져옵니다(선택적으로 개인 API 연결 지원).
                    </p>
                  </div>
                </div>
                <div className="step-item">
                  <div className="step-num">02</div>
                  <div>
                    <strong>격리 미리보기 &amp; 전후 화면 캡처</strong>
                    <p>
                      합성 데이터로 변경 전후 화면을 즉시 비교합니다. 비교 캡처와 복잡한 작업은 운영과
                      분리된 전용 격리 환경에서 안전하게 처리합니다.
                    </p>
                  </div>
                </div>
                <div className="step-item">
                  <div className="step-num">03</div>
                  <div>
                    <strong>등록 즉시 투표 개설</strong>
                    <p>
                      전후 캡처와 설명을 첨부해 발의하면 즉시 투표가 열립니다. 단일 화면 변경은 주간
                      회차, 권한·DB·여러 화면 변경은 월간 회차로 집계합니다.
                    </p>
                  </div>
                </div>
                <div className="step-item">
                  <div className="step-num">04</div>
                  <div>
                    <strong>개발 · QA · 보안 검사 · 독립 승인 배포</strong>
                    <p>
                      채택된 안건은 PR과 자동 테스트, 독립 승인자의 검토를 통과한 고정 버전만 예배
                      시간을 피해 정기 배포합니다.
                    </p>
                  </div>
                </div>
              </div>

              <div className="demo-box" aria-label="OpenTest 전후 비교 체험">
                <div className="demo-topbar">
                  <strong>OpenTest 미리보기 체험 · 설교 목록 편집</strong>
                  <span>합성 데이터 · 격리 환경</span>
                </div>
                <div className="demo-body">
                  <div className="demo-prompt">
                    <strong>참가자 요청 예시:</strong> “설교 목록의 검색창을 목록 아래에서 위로 옮겨
                    주세요.”
                  </div>
                  <div className="demo-tabs" role="tablist" aria-label="변경 전후 전환">
                    <button
                      type="button"
                      className={`demo-tab ${demoMode === "before" ? "active" : ""}`}
                      onClick={() => setDemoMode("before")}
                    >
                      변경 전 화면
                    </button>
                    <button
                      type="button"
                      className={`demo-tab ${demoMode === "after" ? "active" : ""}`}
                      onClick={() => setDemoMode("after")}
                    >
                      변경 후 화면
                    </button>
                  </div>

                  <div className="mock-screen">
                    <div className="mock-title">설교 말씀</div>
                    {demoMode === "after" && (
                      <div className="mock-search moved">
                        🔍 설교 제목 검색 — 목록 상단으로 이동됨 ✓
                      </div>
                    )}
                    <div className="mock-row">
                      <strong>기다림의 소망</strong>
                      <span>12.13 · 주일예배</span>
                    </div>
                    <div className="mock-row">
                      <strong>이웃에게 전하는 사랑</strong>
                      <span>12.06 · 주일예배</span>
                    </div>
                    {demoMode === "before" && (
                      <div className="mock-search">🔍 설교 제목 검색 (목록 하단 위치)</div>
                    )}
                  </div>

                  <div className="demo-footer">
                    <span>단일 화면 변경 · 주간 집계 대상</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setDemoMode("after");
                        setDemoRegistered(true);
                      }}
                    >
                      지금 투표 등록 (체험)
                    </button>
                  </div>
                  {demoRegistered && (
                    <div className="demo-status" role="status">
                      예시 등록 완료 · OT-024 · 투표 진행 중 · 주간 회차 집계 예정 (실제 저장되지
                      않는 체험입니다.)
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: 14 Roles Recruitment */}
        <section id="recruit" className="block">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">Open Recruitment · 14 Roles</span>
              <h2>함께 플랫폼을 세워갈 동역자를 상시 모집합니다</h2>
              <p>
                기획·디자인·아키텍처·개발·운영부터 음향·영상·카메라·조명·방송 시스템 통합까지,
                각자의 은사와 전문성으로 참여할 수 있습니다.
              </p>
            </div>

            <div className="reassure-banner">
              <div className="reassure-card">
                <strong>전 분야 상시 모집 · 복수 참여 가능</strong>
                <span>한 분이 여러 역할로 함께하시거나, 한 역할에 여러 분이 팀으로 참여하실 수 있습니다.</span>
              </div>
              <div className="reassure-card">
                <strong>전문가 기술지원</strong>
                <span>
                  음향·영상·카메라·조명·방송 시스템 통합 전문 엔지니어는 통합 제어 프로그램 개발 시
                  기술 자문 역할을 담당합니다.
                </span>
              </div>
              <div className="reassure-card">
                <strong>체계적인 합류와 인계 절차</strong>
                <span>역량과 참여 범위를 확인한 뒤 기존 담당자와 공동 작업·문서 인계를 거쳐 정식 배정됩니다.</span>
              </div>
            </div>

            {/* 14-Role Current Operators & Applicants Roster (2 items per row) */}
            <div className="roster-panel" aria-label="역할별 현재 운영자 및 지원자 현황">
              <div className="roster-head">
                <h3>역할별 현재 운영자 현황</h3>
                <div className="roster-summary">
                  <span className="roster-pill neutral">
                    현재 운영자 {rosterStats.uniqueCount}명 (복수 역할)
                  </span>
                  <span className="roster-pill">
                    운영 중 {rosterStats.coveredCount} / {ROLES.length} 분야
                  </span>
                  <span className="roster-pill warm">우선 모집 {rosterStats.openCount}개 분야</span>
                  <span className="roster-pill" style={{ background: "#e2efff", color: "#194d8c" }}>
                    지원자 {totalVolunteerApps}명
                  </span>
                </div>
              </div>

              <div className="roster-cols-head" aria-hidden="true">
                <div className="roster-col-labels">
                  <span>코드</span>
                  <span>역할</span>
                  <span>현재 운영자 (수)</span>
                  <span>지원자수</span>
                </div>
                <div className="roster-col-labels">
                  <span>코드</span>
                  <span>역할</span>
                  <span>현재 운영자 (수)</span>
                  <span>지원자수</span>
                </div>
              </div>

              <div className="roster-grid">
                {ROLES.map((r) => {
                  const count = r.members.length;
                  const applicantCount = roleCounts[r.code] ?? 0;
                  return (
                    <div
                      key={r.code}
                      className={`roster-row ${count === 0 ? "empty" : ""}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => openVolunteerModal(r.code)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openVolunteerModal(r.code);
                        }
                      }}
                    >
                      <span className="roster-code">{r.code}</span>
                      <span className="roster-role">{r.name}</span>
                      <div className="roster-members">
                        {count > 0 ? (
                          <>
                            {r.members.map((name) => (
                              <span key={name} className="member-chip">
                                {AVATARS[name] && (
                                  <img className="member-avatar" src={AVATARS[name]} alt={name} />
                                )}
                                <span>{name}</span>
                              </span>
                            ))}
                            <span className="member-count">{count}명</span>
                          </>
                        ) : (
                          <>
                            <span className="roster-empty-label">우선 모집</span>
                            <span className="member-count zero">0명</span>
                          </>
                        )}
                      </div>
                      <div className="roster-applicants" title="해당 역할 지원자수">
                        <span className={`applicant-count ${applicantCount > 0 ? "active" : ""}`}>
                          지원 {applicantCount}명
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="roster-foot">
                <span>
                  비식별 닉네임 기준 표시 · 역할을 클릭하면 해당 역할이 선택된 동역자 지원서가
                  열리며, 지원 완료 시 지원자수가 자동 반영됩니다.
                </span>
                <span>전 분야 상시 모집 (복수 역할 참여 가능)</span>
              </div>
            </div>

            <div className="filter-bar">
              <div className="filter-pills" role="tablist" aria-label="모집 분야 필터">
                {[
                  { key: "all", label: "전체 (14)" },
                  { key: "plan", label: "기획·디자인 (3)" },
                  { key: "arch", label: "아키텍처·데이터 (3)" },
                  { key: "eng", label: "개발·품질·운영 (3)" },
                  { key: "broadcast", label: "예배 방송 엔지니어 (5)" },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={`pill ${activeCat === f.key ? "active" : ""}`}
                    onClick={() => setActiveCat(f.key)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                className="search-input"
                value={roleQuery}
                onChange={(e) => setRoleQuery(e.target.value)}
                placeholder="역할 또는 키워드 검색 (예: React, X32)"
                aria-label="모집 역할 검색"
              />
            </div>

            <div className="roles-grid">
              {filteredRoles.map((r) => (
                <article key={r.code} className="role-card">
                  <div>
                    <div className="role-top">
                      <span className="role-code">{r.code}</span>
                      <span className={`role-cat ${r.cat === "broadcast" ? "broadcast" : ""}`}>
                        {r.catLabel}
                      </span>
                    </div>
                    <h3>{r.name}</h3>
                    <p>{r.desc}</p>
                    <div className="role-meta">{r.meta}</div>
                  </div>
                  <div className="role-actions">
                    <span className="role-open">● 상시 모집</span>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openVolunteerModal(r.code)}
                    >
                      이 역할로 지원
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Section 4: Church AI Account Application */}
        <section id="ai-account" className="block alt">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">Church AI Account · 비영리 단체 지원</span>
              <h2>산소망교회 AI 계정 신청</h2>
              <p>
                산소망교회 비영리 단체 지원 프로그램을 통해{" "}
                <strong>Anthropic(Claude Team)</strong>과{" "}
                <strong>OpenAI(ChatGPT Business)</strong> 계정을 할인 요금으로 신청할 수 있습니다.
                익월 월간은 <strong>1일 ~ 말일</strong>, 연간은 <strong>1월 1일 ~ 12월 31일</strong>
                기준이며, 중도 신청 시 <strong>신청일 + 1일부터 일할계산</strong>(100원 단위 절상)이
                적용됩니다.
              </p>
            </div>

            <div className="ai-process-bar" aria-label="교회 AI 계정 신청 및 연장 절차">
              <div className="ai-process-step">
                <div className="ai-step-num">01</div>
                <div>
                  <strong>벤더 · 요금제 신청</strong>
                  <span>Anthropic·OpenAI 중 월간/연간 선택 (복수 벤더 신청 가능)</span>
                </div>
              </div>
              <div className="ai-process-step">
                <div className="ai-step-num">02</div>
                <div>
                  <strong>승인 · 알림톡 계좌 안내</strong>
                  <span>담당자 확인·승인 후 입금 계좌를 알림톡으로 개별 발송</span>
                </div>
              </div>
              <div className="ai-process-step">
                <div className="ai-step-num">03</div>
                <div>
                  <strong>입금 확인 · 계정 발급</strong>
                  <span>입금 완료 후 사용 시작일에 맞춰 단체 좌석 초대·발급</span>
                </div>
              </div>
              <div className="ai-process-step">
                <div className="ai-step-num">04</div>
                <div>
                  <strong>매월 25일 연장 마감</strong>
                  <span>매달 25일까지 연장 신청 및 입금 완료 시 연장 처리</span>
                </div>
              </div>
            </div>

            <div className="ai-apply-shell">
              {/* Left: Vendor & Cycle Selection */}
              <div className="ai-box">
                <div className="ai-box-head">
                  <h3>1. 벤더사 · 요금제 선택 (Anthropic · OpenAI)</h3>
                  <span style={{ fontSize: "12px", color: "var(--ink-muted)", fontWeight: 700 }}>
                    다수 벤더사 동시 신청 가능
                  </span>
                </div>

                <div className="ai-month-bar">
                  <div className="ai-month-left">
                    <label className="ai-month-control" htmlFor="aiStartMonth">
                      신청 시작월
                      <input
                        id="aiStartMonth"
                        type="month"
                        min={minMonth}
                        value={startMonth}
                        onChange={(e) => {
                          setStartMonth(e.target.value);
                          setAiError(null);
                          setAiResult(null);
                        }}
                      />
                    </label>
                    <div className="ai-quick-months">
                      {midMonthAllowed && (
                        <button
                          type="button"
                          className={`btn btn-xs ${startMonth === currentMonth ? "btn-primary" : "btn-outline"}`}
                          onClick={() => {
                            setStartMonth(currentMonth);
                            setAiError(null);
                            setAiResult(null);
                          }}
                        >
                          당월 중도 ({currentMonth})
                        </button>
                      )}
                      <button
                        type="button"
                        className={`btn btn-xs ${startMonth === nextMonth ? "btn-primary" : "btn-outline"}`}
                        onClick={() => {
                          setStartMonth(nextMonth);
                          setAiError(null);
                          setAiResult(null);
                        }}
                      >
                        익월 신청 ({nextMonth})
                      </button>
                    </div>
                  </div>
                  <div className="ai-fx-wrap">
                    <span className={`ai-fx-note ${fx && !fx.live ? "fallback" : ""}`}>
                      {fxLoading
                        ? "실시간 환율 조회 중..."
                        : `${fx?.live ? "실시간 환율" : "참고 환율"} $1 = ${activeRate.toLocaleString("ko-KR", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}원`}
                    </span>
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      disabled={fxLoading}
                      onClick={() => void loadExchangeRate(true)}
                    >
                      환율 새로고침
                    </button>
                  </div>
                </div>

                {fx && (
                  <div
                    style={{
                      fontSize: "11.8px",
                      color: "var(--ink-muted)",
                      margin: "-10px 0 14px",
                      display: "flex",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "6px",
                    }}
                  >
                    <span>
                      출처: {fx.source} · 원화 <strong>100원 단위 절상</strong>
                    </span>
                    <span>
                      오늘: {todayIso} ·{" "}
                      {isCurrentMonthMidJoin
                        ? "중도 신청(신청일+1 일할계산)"
                        : `익월 1일~말일 / 연간 1.1~12.31`}
                    </span>
                  </div>
                )}

                {isInvalidStartMonth && (
                  <div className="ai-month-error" role="alert">
                    신청 가능한 최소 시작월({minMonth}) 이전 달은 신청할 수 없습니다.
                  </div>
                )}

                <div className="vendor-list">
                  {AI_VENDORS.map((v) => {
                    const sel = vendorSelection[v.code];
                    const mCalc = computeBilling(
                      startMonth,
                      "MONTHLY",
                      v.plans.MONTHLY.usd,
                      activeRate,
                      todayIso,
                      currentMonth
                    );
                    const yCalc = computeBilling(
                      startMonth,
                      "YEARLY",
                      v.plans.YEARLY.usd,
                      activeRate,
                      todayIso,
                      currentMonth
                    );
                    const activeCalc = sel.cycle === "MONTHLY" ? mCalc : yCalc;
                    return (
                      <div key={v.code} className={`vendor-card ${sel.selected ? "selected" : ""}`}>
                        <div className="vendor-top">
                          <label className="vendor-check-label">
                            <input
                              type="checkbox"
                              checked={sel.selected}
                              onChange={(e) => handleToggleVendor(v.code, e.target.checked)}
                            />
                            <span>
                              <span className="vendor-corp">
                                {v.vendor} ({v.vendorKo})
                              </span>
                              <span className="vendor-title">{v.product}</span>
                              <span className="vendor-sub">{v.planBase}</span>
                            </span>
                          </label>
                          <span className="vendor-discount">{v.discount}</span>
                        </div>

                        <div className="cycle-options">
                          <label className={`cycle-opt ${sel.cycle === "MONTHLY" ? "active" : ""}`}>
                            <input
                              type="radio"
                              name={`cycle_${v.code}`}
                              value="MONTHLY"
                              checked={sel.cycle === "MONTHLY"}
                              onChange={() => handleChangeCycle(v.code, "MONTHLY")}
                            />
                            <span>
                              <strong>월간 계정 {mCalc.isProrated ? "(일할)" : ""}</strong>
                              <span className="price-krw">
                                {formatKrw(mCalc.amountKrw)}
                                {mCalc.isProrated ? ` (${mCalc.billableDays}/${mCalc.totalDays}일)` : " / 월"}
                              </span>
                              <span className="price-usd">{v.plans.MONTHLY.sub}</span>
                            </span>
                          </label>
                          <label className={`cycle-opt ${sel.cycle === "YEARLY" ? "active" : ""}`}>
                            <input
                              type="radio"
                              name={`cycle_${v.code}`}
                              value="YEARLY"
                              checked={sel.cycle === "YEARLY"}
                              onChange={() => handleChangeCycle(v.code, "YEARLY")}
                            />
                            <span>
                              <strong>연간 계정 {yCalc.isProrated ? "(일할)" : ""}</strong>
                              <span className="price-krw">
                                {formatKrw(yCalc.amountKrw)}
                                {yCalc.isProrated ? ` (${yCalc.billableDays}/${yCalc.totalDays}일)` : " / 년"}
                              </span>
                              <span className="price-usd">{v.plans.YEARLY.sub}</span>
                            </span>
                          </label>
                        </div>

                        <div className="vendor-period">
                          선택 사용 기간: <strong>{activeCalc.periodText}</strong> ({activeCalc.ruleLabel})
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Application List & Submit */}
              <div className="ai-box">
                <div className="ai-box-head">
                  <h3>2. 신청 목록</h3>
                  <span style={{ fontSize: "12px", color: "var(--brand)", fontWeight: 700 }}>
                    {selectedVendorEntries.length}건 선택됨
                  </span>
                </div>

                <div className="ai-table-wrap ai-table-desktop">
                  <table className="ai-table" aria-label="AI 계정 신청 목록">
                    <thead>
                      <tr>
                        <th>벤더사</th>
                        <th>요금제</th>
                        <th style={{ textAlign: "right" }}>원화 요금</th>
                        <th>사용 기간</th>
                        <th aria-label="삭제" />
                      </tr>
                    </thead>
                    <tbody>
                      {selectedVendorEntries.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="ai-empty-row">
                            좌측에서 신청할 벤더사(Anthropic · OpenAI)를 선택해 주세요.
                          </td>
                        </tr>
                      ) : (
                        selectedVendorEntries.map((entry) => (
                          <tr key={entry.vendor.code}>
                            <td className="vendor-col">
                              <strong>{entry.vendor.vendor}</strong>
                            </td>
                            <td className="plan-col">
                              {entry.plan.label}
                              {entry.calc.isProrated && (
                                <span
                                  style={{
                                    display: "block",
                                    fontSize: "11.2px",
                                    color: "#8c5a0d",
                                    fontWeight: 700,
                                  }}
                                >
                                  일할 {entry.calc.billableDays}/{entry.calc.totalDays}일 · 100원 절상
                                </span>
                              )}
                            </td>
                            <td className="num">{formatKrw(entry.krw)}</td>
                            <td className="period-cell">{entry.period}</td>
                            <td style={{ textAlign: "right" }}>
                              <button
                                type="button"
                                className="ai-remove-btn"
                                title="신청 목록에서 제거"
                                onClick={() => handleToggleVendor(entry.vendor.code, false)}
                              >
                                ×
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card view for selected AI accounts */}
                <div className="ai-mobile-list" aria-label="AI 계정 신청 목록 (모바일)">
                  {selectedVendorEntries.length === 0 ? (
                    <div className="ai-mobile-item" style={{ textAlign: "center", color: "var(--ink-muted)", fontSize: "13px" }}>
                      위에서 신청할 벤더사(Anthropic · OpenAI)를 선택해 주세요.
                    </div>
                  ) : (
                    selectedVendorEntries.map((entry) => (
                      <div key={entry.vendor.code} className="ai-mobile-item">
                        <div className="ai-mobile-item-top">
                          <div>
                            <strong style={{ display: "block", fontSize: "14px", color: "var(--ink)" }}>
                              {entry.vendor.vendor}
                            </strong>
                            <span style={{ fontSize: "12.8px", color: "var(--ink-body)" }}>
                              {entry.plan.label}
                            </span>
                            {entry.calc.isProrated && (
                              <span
                                style={{
                                  display: "block",
                                  fontSize: "11.2px",
                                  color: "#8c5a0d",
                                  fontWeight: 700,
                                  marginTop: "2px",
                                }}
                              >
                                일할 {entry.calc.billableDays}/{entry.calc.totalDays}일 · 100원 절상
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            className="ai-remove-btn"
                            title="신청 목록에서 제거"
                            onClick={() => handleToggleVendor(entry.vendor.code, false)}
                          >
                            ×
                          </button>
                        </div>
                        <div className="ai-mobile-item-bottom">
                          <span className="period-cell">{entry.period}</span>
                          <span className="ai-mobile-item-price">{formatKrw(entry.krw)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="ai-total-bar">
                  <span>총 예상 원화 요금 (실시간 환율 · 100원 단위 절상 · 세금 별도)</span>
                  <strong>{formatKrw(totalKrw)}</strong>
                </div>

                <form onSubmit={handleAiSubmit} noValidate={AI_NONPROFIT_PENDING}>
                  <div className="ai-inline-form">
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder="신청자 이름 또는 닉네임 *"
                    />
                    <input
                      type="tel"
                      required
                      maxLength={40}
                      value={applicantPhone}
                      onChange={(e) => setApplicantPhone(e.target.value)}
                      placeholder="알림톡 수신 연락처 (010-0000-0000) *"
                    />
                    <input
                      type="email"
                      required
                      maxLength={255}
                      className="ai-full-field"
                      value={aiAccountEmail}
                      onChange={(e) => setAiAccountEmail(e.target.value)}
                      placeholder="AI 사용 계정 (xxx@sansomang.com, 포탈메일 가능) *"
                      aria-label="AI 사용 계정 이메일"
                    />
                    <textarea
                      maxLength={1000}
                      className="ai-full-field"
                      value={applicantNote}
                      onChange={(e) => setApplicantNote(e.target.value)}
                      placeholder="남기는 말 (선택 · 보호자 성함/관계 등 전달 사항)"
                      aria-label="남기는 말"
                    />
                  </div>
                  <div className="ai-submit-notice">
                    ※ <strong>입금 계좌는 신청 승인 후 알림톡으로 안내</strong>됩니다. 연장 이용 시{" "}
                    <strong>매달 25일까지 연장 신청 및 입금이 완료</strong>되어야 연장 처리됩니다.
                  </div>
                  <div className="ai-caution-box" role="note" aria-label="교회 AI 계정 신청 주의사항">
                    <strong>신청 전 주의사항</strong>
                    <ul>
                      <li>팀/단체 계정으로 타 교회 성도님은 소속된 교회에 신청하셔야 합니다.</li>
                      <li>신청은 만 18세 이상 산소망교회 소속 성도 및 교직원만 가능합니다.</li>
                      <li>
                        교회 소속 확인을 위해 알림톡 수신 연락처와 교회 제적부를 비교합니다
                      </li>
                      <li>
                        자녀 또는 미등록 성도는 제적부에 등록된 보호자 연락처를 등록해 주세요
                      </li>
                    </ul>
                  </div>
                  {AI_NONPROFIT_PENDING && (
                    <div className="ai-pending-banner" role="note">
                      <strong>현재 산소망교회 비영리단체 인증을 신청 중입니다.</strong>
                      <span>
                        인증이 완료되는 대로 정식 신청 및 이용이 가능하며, 아래 버튼을 누르시면
                        실제 신청 완료 시 표시되는 <strong>결과 화면(예시)</strong>을 미리 확인하실
                        수 있습니다.
                      </span>
                    </div>
                  )}
                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ width: "100%" }}
                    disabled={aiSubmitting || isInvalidStartMonth || selectedVendorEntries.length === 0}
                  >
                    {aiSubmitting
                      ? "신청 내역 등록 중..."
                      : AI_NONPROFIT_PENDING
                      ? "교회 AI 계정 신청하기 (비영리단체 인증 진행 중 · 결과 예시 보기)"
                      : "교회 AI 계정 신청하기"}
                  </button>
                </form>

                {aiError && (
                  <div className="ai-submit-error" role="alert">
                    {aiError}
                  </div>
                )}

                {aiResult && (
                  <div className="ai-submit-result" role="status">
                    {AI_NONPROFIT_PENDING ? (
                      <>
                        <div className="ai-preview-badge">
                          비영리단체 인증 진행 중 · 신청 결과 화면 예시
                        </div>
                        <div className="ai-preview-note">
                          현재 비영리단체 인증을 신청 중으로, 인증 완료 후 정식 신청 및 이용이
                          가능합니다. 아래 화면은 실제 신청 완료 시 표시되는 안내 예시이며 실제
                          접수는 진행되지 않습니다.
                        </div>
                        <strong>✓ [예시] 교회 AI 계정 신청이 정상 등록되었습니다.</strong>
                      </>
                    ) : (
                      <strong>✓ 교회 AI 계정 신청이 정상 등록되었습니다.</strong>
                    )}
                    <div>
                      신청번호: <code>{aiResult.applicationCode}</code> · 신청자:{" "}
                      {aiResult.applicantName} ({aiResult.applicantPhone})
                    </div>
                    <div>
                      AI 사용 계정: <strong>{aiResult.aiAccountEmail}</strong>
                    </div>
                    {aiResult.applicantNote && (
                      <div>남기는 말: {aiResult.applicantNote}</div>
                    )}
                    <div style={{ margin: "6px 0" }}>
                      {aiResult.items.map((it) => (
                        <div key={it.id}>
                          · <strong>{it.vendorName}</strong> — {it.planName} /{" "}
                          {formatKrw(it.amountKrw)} / {it.usageStartDate} ~ {it.usageEndDate}
                        </div>
                      ))}
                    </div>
                    <div>
                      <strong>
                        총 원화 요금: {formatKrw(aiResult.totalKrw)} (적용 환율 $1 ={" "}
                        {Number(aiResult.fxRateKrw).toLocaleString("ko-KR")}원)
                      </strong>
                    </div>
                    <div style={{ marginTop: "4px" }}>
                      신청 승인 후 <strong>입금 계좌를 알림톡</strong>으로 안내해 드리며,{" "}
                      <strong>매달 25일까지 연장 신청 및 입금 완료</strong> 시 연장 처리됩니다.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Tech Stack & Governance */}
        <section id="tech" className="block">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">Tech Stack &amp; Principles</span>
              <h2>현대적인 오픈소스 기술과 투명한 운영 원칙</h2>
              <p>
                검증된 LTS 기술 스택과 명확한 권한 분리로 누구나 안심하고 기여할 수 있는 개발 환경을
                지향합니다.
              </p>
            </div>
            <div className="split-grid">
              <div className="panel">
                <h3>주요 기술 스택</h3>
                <div className="stack-group">
                  <span className="stack-label">프론트엔드 · 테스트</span>
                  <div className="tag-row">
                    <span className="tag">React</span>
                    <span className="tag">TypeScript</span>
                    <span className="tag">Vite</span>
                    <span className="tag">Node.js 26 LTS</span>
                    <span className="tag">Playwright</span>
                  </div>
                </div>
                <div className="stack-group">
                  <span className="stack-label">백엔드 · 데이터</span>
                  <div className="tag-row">
                    <span className="tag">Java 25 LTS</span>
                    <span className="tag">Spring Boot 4.2</span>
                    <span className="tag">PostgreSQL 18</span>
                    <span className="tag">Flyway</span>
                    <span className="tag">OpenAPI</span>
                  </div>
                </div>
                <div className="stack-group">
                  <span className="stack-label">인프라 · 보안 · 배포</span>
                  <div className="tag-row">
                    <span className="tag">Ubuntu 26.04 LTS</span>
                    <span className="tag">Docker Compose</span>
                    <span className="tag">Traefik</span>
                    <span className="tag">Terraform</span>
                    <span className="tag">Azure</span>
                    <span className="tag">Cloudflare</span>
                    <span className="tag">GitHub Actions</span>
                  </div>
                </div>
                <div className="stack-group">
                  <span className="stack-label">예배 방송 통합 제어</span>
                  <div className="tag-row">
                    <span className="tag">Bitfocus Companion</span>
                    <span className="tag">OBS Studio</span>
                    <span className="tag">FreeShow</span>
                    <span className="tag">Blackmagic ATEM</span>
                    <span className="tag">Behringer X32</span>
                    <span className="tag">PTZ</span>
                  </div>
                </div>
              </div>

              <div className="panel">
                <h3>기여자와 성도를 지키는 4가지 원칙</h3>
                <ul className="principle-list">
                  <li>
                    <strong>예배 서비스 최우선</strong>
                    정적 예배 안내와 홈페이지가 최우선이며, 주일 예배 시간에는 부하 시험과 비긴급
                    배포를 금지합니다.
                  </li>
                  <li>
                    <strong>AI는 제안과 검증, 최종 통제는 사람</strong>
                    AI가 운영 DB나 배포·방송 장비를 직접 제어하지 않습니다. 작성과 최종 승인은 반드시
                    분리합니다.
                  </li>
                  <li>
                    <strong>개발·참여 환경과 개인정보의 완전 분리</strong>
                    OpenTest와 개발 환경에는 합성 데이터만 사용하며, 성도 사진·개인정보와 운영 비밀을
                    절대 노출하지 않습니다.
                  </li>
                  <li>
                    <strong>공개 공통 제품 + 교회별 독립 운영</strong>
                    공통 플랫폼은 공개 저장소(<code>sansomang/openchurch</code>)에서 함께 키우고,
                    교회 전용 설정과 데이터는 안전하게 분리합니다.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Section 6: FAQ */}
        <section id="faq" className="block alt">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">FAQ</span>
              <h2>지원 전 자주 묻는 질문</h2>
            </div>
            <div className="faq-list">
              <details className="faq" open>
                <summary>
                  방송 분야(음향·영상·카메라·조명)에 지원하면 매주 주일 방송실 사역을 맡아야 하나요?
                </summary>
                <p>
                  아니요. 교회 방송실 사역 인원은 교회 자체 운영이며 정기 방송실 사역은 모집
                  범위에서 제외됩니다. 음향·영상·카메라·조명·방송 시스템 통합 전문 엔지니어는
                  통합 제어 프로그램과 시스템을 만들 때 예배 순서별 프리셋 설계, 음향·영상·조명
                  튜닝 기준, 장비 연동 규격 및 현장 리허설 검증에 대한 기술 자문 역할로 참여합니다.
                </p>
              </details>
              <details className="faq">
                <summary>개발자가 아니거나 코딩 경험이 없어도 참여할 수 있나요?</summary>
                <p>
                  물론입니다. 업무 분석(BA), 프로젝트 관리(PM), 화면·경험 설계(UI/UX), 품질
                  검증(QA), 서비스 운영(OPS) 등 비개발 역할과, 지정 참가자로 OpenTest에서 화면
                  개선안을 제안·투표하는 참여 경로가 모두 열려 있습니다.
                </p>
              </details>
              <details className="faq">
                <summary>직장·학업과 병행할 수 있나요? 지원 후 어떤 절차로 합류하나요?</summary>
                <p>
                  가능한 요일과 주당 참여 시간을 먼저 조율합니다. 지원서를 접수하면 담당자가 역량과
                  참여 범위를 확인하고, 기존 담당자와 공동 작업 및 문서 인계를 거친 뒤 정식 배정과
                  역할별 권한을 발급합니다.
                </p>
              </details>
              <details className="faq">
                <summary>산소망교회 성도가 아닌 외부 오픈소스 기여자도 참여할 수 있나요?</summary>
                <p>
                  네. OpenChurch 공통 제품(<code>sansomang/openchurch</code>)은 여러 교회가 함께
                  만들고 나누는 오픈소스 프로젝트입니다. GitHub 이슈와 PR을 통해 코드·문서·디자인
                  기여를 환영합니다.
                </p>
              </details>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="block" style={{ paddingTop: "24px" }}>
          <div className="container">
            <div className="cta-banner">
              <div>
                <h2>작은 은사가 모여 예배와 공동체를 세웁니다</h2>
                <p>
                  기획, 디자인, 개발, 인프라, 방송 엔지니어링 중 관심 있는 분야를 살펴보시고, 교회
                  AI 계정 신청도 함께 이용해 보세요.
                </p>
              </div>
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-warm btn-lg"
                  onClick={() => openVolunteerModal()}
                >
                  동역자 지원서 작성하기
                </button>
                <a
                  className="btn btn-ghost-light btn-lg"
                  href="https://github.com/sansomang/openchurch"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub 둘러보기
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="container footer-grid">
          <div>
            <strong style={{ color: "#fff", fontSize: "16px" }}>
              OpenChurch · 산소망교회 디지털플랫폼
            </strong>
            <p style={{ margin: "6px 0 0" }}>
              열린 예배, 참여하는 성도, 함께 자라는 교회 오픈소스 플랫폼
            </p>
          </div>
          <div className="footer-links">
            <a href="#top">openchurch.sansomang.com</a>
            <a href="#ai-account">교회 AI 계정 신청</a>
            <a
              href="https://github.com/sansomang/openchurch"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/admin");
              }}
            >
              관리자 (/admin)
            </a>
          </div>
        </div>
      </footer>

      {volModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="volModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVolModalOpen(false);
          }}
        >
          <div className="modal-dialog">
            <div className="modal-head">
              <div>
                <h2 id="volModalTitle">OpenChurch 동역자로 지원하기</h2>
                <p>
                  희망하는 역할을 복수 선택하실 수 있습니다. (예배 방송 전문 엔지니어는 프로그램 개발
                  기술 자문으로 참여합니다.)
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="닫기"
                onClick={() => setVolModalOpen(false)}
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              <form onSubmit={handleVolunteerSubmit}>
                <div className="vol-role-header">
                  <label className="vol-section-label">
                    희망 역할 선택 * ({volRoles.length}개 선택됨 · 복수 선택 가능)
                  </label>
                  <label className="vol-clear-check">
                    <input
                      type="checkbox"
                      checked={volRoles.length === 0}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setVolRoles([]);
                        }
                      }}
                    />
                    <span>전체 해제</span>
                  </label>
                </div>

                <div className="vol-role-grid" role="group" aria-label="희망 역할 목록">
                  {ROLES.map((r) => {
                    const checked = volRoles.includes(r.code);
                    return (
                      <label key={r.code} className={`vol-role-opt ${checked ? "checked" : ""}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleVolRole(r.code)}
                        />
                        <span className="vol-role-code">{r.code}</span>
                        <span className="vol-role-name">{r.name}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="vol-form-grid">
                  <div className="vol-field">
                    <label htmlFor="volName">이름 또는 닉네임 *</label>
                    <input
                      id="volName"
                      type="text"
                      required
                      maxLength={80}
                      value={volName}
                      onChange={(e) => setVolName(e.target.value)}
                      placeholder="예: 홍길동 (또는 닉네임)"
                    />
                  </div>
                  <div className="vol-field">
                    <label htmlFor="volContact">이메일 *</label>
                    <input
                      id="volContact"
                      type="email"
                      required
                      maxLength={120}
                      value={volContact}
                      onChange={(e) => setVolContact(e.target.value)}
                      placeholder="예: gildong@sansomang.com (포탈메일 가능)"
                    />
                  </div>
                </div>

                <div className="vol-form-grid">
                  <div className="vol-field">
                    <label htmlFor="volAffiliation">소속</label>
                    <select
                      id="volAffiliation"
                      value={volAffiliation}
                      onChange={(e) => setVolAffiliation(e.target.value)}
                    >
                      <option value="">소속을 선택해 주세요</option>
                      <option value="산소망교회">산소망교회</option>
                      <option value="타 교회 성도">타 교회 성도</option>
                      <option value="외부 오픈소스 기여자">외부 오픈소스 기여자</option>
                      <option value="기타">기타</option>
                    </select>
                  </div>
                  <div className="vol-field">
                    <label htmlFor="volAvailability">참여 가능 시간</label>
                    <select
                      id="volAvailability"
                      value={volAvailability}
                      onChange={(e) => setVolAvailability(e.target.value)}
                    >
                      <option value="">참여 가능 시간을 선택해 주세요</option>
                      <option value="주 1~2시간 (주말·비정기)">주 1~2시간 (주말·비정기)</option>
                      <option value="주 2~4시간 (평일 저녁·주말)">주 2~4시간 (평일 저녁·주말)</option>
                      <option value="주 4~6시간">주 4~6시간</option>
                      <option value="주 6시간 이상">주 6시간 이상</option>
                      <option value="기술 자문 (필요 시 수시 협의)">기술 자문 (필요 시 수시 협의)</option>
                    </select>
                  </div>
                </div>

                <div className="vol-field">
                  <label htmlFor="volPortfolio">GitHub 또는 포트폴리오 링크 (선택)</label>
                  <input
                    id="volPortfolio"
                    type="text"
                    maxLength={300}
                    value={volPortfolio}
                    onChange={(e) => setVolPortfolio(e.target.value)}
                    placeholder="https://github.com/username"
                  />
                </div>

                <div className="vol-field">
                  <label htmlFor="volExperience">경력 · 기술 스택 · 참여 동기</label>
                  <textarea
                    id="volExperience"
                    maxLength={4000}
                    value={volExperience}
                    onChange={(e) => setVolExperience(e.target.value)}
                    placeholder="담당해 보신 분야, 보유 기술이나 자문 가능한 영역, 참여 동기를 자유롭게 적어 주세요."
                  />
                </div>

                <div className="vol-caution-box" role="note" aria-label="동역자 지원 주의사항">
                  <strong>신청 전 주의사항 및 일정 안내</strong>
                  <div className="vol-caution-item">
                    <div>
                      <strong>모집기간</strong> : ~ 2027.02.20(토)
                    </div>
                  </div>
                  <div className="vol-caution-item">
                    <div>
                      <strong>신청결과 안내</strong> : (1차) 2027.02.25(목), (2차) 2027.02.27(토)
                    </div>
                    <div className="vol-caution-sub">
                      * 이메일 연락드리며, 미응답자에 한해 2차 발송합니다.
                    </div>
                  </div>
                  <div className="vol-caution-item">
                    <div>
                      <strong>임기기간</strong> : 2027.03.01 ~ 2027.12.31
                    </div>
                    <div className="vol-caution-sub">
                      * 각 파트별 승인 권한 있는 운영진은 임기기간이 존재하며, 팀원 참여자는
                      임기기간이 없습니다.
                    </div>
                  </div>
                </div>

                {volError && (
                  <div className="ai-submit-error" role="alert" style={{ marginBottom: "14px" }}>
                    {volError}
                  </div>
                )}

                {volResult && (
                  <div className="ai-submit-result" role="status" style={{ marginBottom: "14px" }}>
                    <strong>✓ 동역자 지원서가 정상 등록되었습니다.</strong>
                    <div>
                      지원번호: <code>{volResult.applicationCode}</code> · 지원자:{" "}
                      {volResult.applicantName} ({volResult.applicantContact})
                    </div>
                    <div>희망 역할: {volResult.roleCodes.join(", ")}</div>
                    <div>관리자 확인 및 승인 후 신청결과 안내 일정에 맞춰 이메일로 개별 안내해 드립니다.</div>
                  </div>
                )}

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setVolModalOpen(false)}
                  >
                    닫기
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={volSubmitting}>
                    {volSubmitting ? "지원서 등록 중..." : "신청하기"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <div className={`site-toast ${toastMsg ? "show" : ""}`} role="status" aria-live="polite">
        ✓ {toastMsg}
      </div>
    </>
  );
}
