import React, { useEffect, useState } from "react";
import {
  fetchAdminApplications,
  fetchAdminMe,
  loginAdmin,
  logoutAdmin,
  updateAdminApplication,
  type AdminApplicationListResponse,
  type AdminPrincipal,
  type AiApplicationDetail,
} from "../api";
import { AdminBoardPanel } from "../components/AdminBoardPanel";
import { AdminVolunteerPanel } from "../components/AdminVolunteerPanel";

interface AdminPageProps {
  onNavigate: (path: string) => void;
}

const STATUS_LABELS: Record<AiApplicationDetail["applicationStatus"], string> = {
  PENDING: "접수 대기",
  APPROVED: "승인 완료",
  PAID: "입금 완료",
  ISSUED: "발급 완료",
  CANCELLED: "취소",
};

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

export function AdminPage({ onNavigate }: AdminPageProps) {
  const [authChecked, setAuthChecked] = useState(false);
  const [admin, setAdmin] = useState<AdminPrincipal | null>(null);
  const [activeTab, setActiveTab] = useState<"ai" | "volunteer" | "board">("ai");

  // Login form
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Applications dashboard
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<AdminApplicationListResponse | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // Row edit state
  const [draftStatus, setDraftStatus] = useState<
    Record<number, AiApplicationDetail["applicationStatus"]>
  >({});
  const [draftMemo, setDraftMemo] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const me = await fetchAdminMe();
        setAdmin(me);
      } finally {
        setAuthChecked(true);
      }
    })();
  }, []);

  const loadApplications = async (status = statusFilter, q = query) => {
    setLoadingList(true);
    setListError(null);
    try {
      const res = await fetchAdminApplications(status, q);
      setData(res);
      const stMap: Record<number, AiApplicationDetail["applicationStatus"]> = {};
      const memoMap: Record<number, string> = {};
      res.applications.forEach((app) => {
        stMap[app.id] = app.applicationStatus;
        memoMap[app.id] = app.adminMemo ?? "";
      });
      setDraftStatus(stMap);
      setDraftMemo(memoMap);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "목록을 불러오지 못했습니다.";
      setListError(msg);
      if (msg.includes("로그인")) {
        setAdmin(null);
      }
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (admin) {
      void loadApplications(statusFilter, query);
    }
  }, [admin, statusFilter]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const loggedIn = await loginAdmin(username, password);
      setAdmin(loggedIn);
      setPassword("");
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "로그인에 실패했습니다.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    setAdmin(null);
    setData(null);
  };

  const handleSaveRow = async (id: number) => {
    const st = draftStatus[id];
    const memo = draftMemo[id] ?? "";
    setSavingId(id);
    try {
      await updateAdminApplication(id, st, memo);
      setToast("신청 상태와 메모가 저장되었습니다.");
      window.setTimeout(() => setToast(""), 2800);
      await loadApplications(statusFilter, query);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "저장에 실패했습니다.");
    } finally {
      setSavingId(null);
    }
  };

  const handleExportCsv = () => {
    if (!data || data.applications.length === 0) return;
    const headers = [
      "신청번호",
      "신청일시",
      "상태",
      "신청자",
      "연락처",
      "AI사용계정",
      "남기는말",
      "시작월",
      "벤더사",
      "요금제",
      "사용기간",
      "적용환율(KRW)",
      "항목원화(KRW)",
      "총원화(KRW)",
      "관리자메모",
    ];
    const rows: string[][] = [];
    data.applications.forEach((app) => {
      app.items.forEach((it) => {
        rows.push([
          app.applicationCode,
          formatDateTimeKst(app.createdAt),
          STATUS_LABELS[app.applicationStatus],
          app.applicantName,
          app.applicantPhone,
          app.aiAccountEmail,
          app.applicantNote ?? "",
          app.startMonth,
          it.vendorName,
          it.planName,
          `${it.usageStartDate} ~ ${it.usageEndDate}`,
          String(app.fxRateKrw),
          String(it.amountKrw),
          String(app.totalKrw),
          app.adminMemo ?? "",
        ]);
      });
    });
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `openchurch-ai-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authChecked) {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <div style={{ fontWeight: 700, color: "var(--ink-muted)" }}>관리자 인증 확인 중...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <header className="navbar">
        <div className="container nav-inner">
          <a
            className="brand"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/");
            }}
          >
            <div className="brand-mark">OC</div>
            <div className="brand-text">
              <strong>OpenChurch Admin</strong>
              <span>교회 AI 계정 신청 관리 · /admin</span>
            </div>
          </a>
          <div className="nav-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate("/")}>
              ← 포털 메인으로
            </button>
            {admin && (
              <button type="button" className="btn btn-primary btn-sm" onClick={handleLogout}>
                로그아웃 ({admin.displayName})
              </button>
            )}
          </div>
        </div>
      </header>

      {!admin ? (
        <main className="admin-login-wrap">
          <div className="admin-login-card">
            <div className="admin-login-head">
              <h1>관리자 로그인</h1>
              <p>교회 AI 계정 신청 내역 확인 및 승인 관리를 위해 로그인해 주세요.</p>
            </div>
            <div className="admin-login-body">
              <form onSubmit={handleLogin}>
                <div className="admin-field">
                  <label htmlFor="adminUsername">관리자 아이디</label>
                  <input
                    id="adminUsername"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label htmlFor="adminPassword">비밀번호</label>
                  <input
                    id="adminPassword"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="비밀번호 입력"
                  />
                </div>
                {loginError && (
                  <div className="ai-submit-error" role="alert" style={{ marginBottom: "14px" }}>
                    {loginError}
                  </div>
                )}
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: "100%" }}
                  disabled={loggingIn}
                >
                  {loggingIn ? "로그인 중..." : "관리자 로그인"}
                </button>
              </form>
            </div>
          </div>
        </main>
      ) : (
        <main className="admin-main">
          <div className="container">
            <div className="admin-tabs" role="tablist" aria-label="관리자 메뉴">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "ai"}
                className={`admin-tab-btn ${activeTab === "ai" ? "active" : ""}`}
                onClick={() => setActiveTab("ai")}
              >
                교회 AI 계정 신청 내역
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "volunteer"}
                className={`admin-tab-btn ${activeTab === "volunteer" ? "active" : ""}`}
                onClick={() => setActiveTab("volunteer")}
              >
                동역자 지원 · 승인 관리
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "board"}
                className={`admin-tab-btn ${activeTab === "board" ? "active" : ""}`}
                onClick={() => setActiveTab("board")}
              >
                관리자 게시판
              </button>
            </div>

            {activeTab === "board" ? (
              <AdminBoardPanel
                onUnauthorized={() => setAdmin(null)}
                onNotify={(msg) => {
                  setToast(msg);
                  window.setTimeout(() => setToast(""), 2800);
                }}
              />
            ) : activeTab === "volunteer" ? (
              <AdminVolunteerPanel
                onUnauthorized={() => setAdmin(null)}
                onNotify={(msg) => {
                  setToast(msg);
                  window.setTimeout(() => setToast(""), 2800);
                }}
              />
            ) : (
              <>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                marginBottom: "20px",
              }}
            >
              <div>
                <h1 style={{ margin: "0 0 4px", fontSize: "24px", color: "var(--ink)" }}>
                  교회 AI 계정 신청 내역
                </h1>
                <p style={{ margin: 0, fontSize: "14px", color: "var(--ink-muted)" }}>
                  실시간 환율 기준으로 DB에 등록된 Anthropic · OpenAI 신청 내역을 조회하고 승인
                  상태를 관리합니다.
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => void loadApplications(statusFilter, query)}
                >
                  새로고침
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!data || data.applications.length === 0}
                  onClick={handleExportCsv}
                >
                  CSV 내보내기
                </button>
              </div>
            </div>

            {data && (
              <div className="admin-kpi-grid">
                <div className="admin-kpi accent">
                  <span>전체 신청 건수</span>
                  <strong>{data.summary.totalCount}건</strong>
                </div>
                <div className="admin-kpi">
                  <span>접수 대기 (PENDING)</span>
                  <strong>{data.summary.pendingCount}건</strong>
                </div>
                <div className="admin-kpi">
                  <span>승인 · 입금 · 발급 완료</span>
                  <strong>{data.summary.activeOrDoneCount}건</strong>
                </div>
                <div className="admin-kpi">
                  <span>총 신청 금액 (취소 제외)</span>
                  <strong>{formatKrw(data.summary.totalKrw)}</strong>
                </div>
              </div>
            )}

            <div className="admin-table-card">
              <div className="admin-toolbar">
                <div className="filter-pills">
                  {[
                    { key: "ALL", label: "전체" },
                    { key: "PENDING", label: "접수 대기" },
                    { key: "APPROVED", label: "승인 완료" },
                    { key: "PAID", label: "입금 완료" },
                    { key: "ISSUED", label: "발급 완료" },
                    { key: "CANCELLED", label: "취소" },
                  ].map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      className={`pill ${statusFilter === s.key ? "active" : ""}`}
                      onClick={() => setStatusFilter(s.key)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <form
                  style={{ display: "flex", gap: "8px" }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadApplications(statusFilter, query);
                  }}
                >
                  <input
                    type="search"
                    className="search-input"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="신청번호·신청자·AI계정·연락처·벤더 검색"
                  />
                  <button type="submit" className="btn btn-outline btn-sm">
                    검색
                  </button>
                </form>
              </div>

              {listError && (
                <div className="ai-submit-error" role="alert" style={{ marginBottom: "14px" }}>
                  {listError}
                </div>
              )}

              <div className="ai-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>신청번호 · 일시</th>
                      <th>신청자 · 연락처 · AI 계정</th>
                      <th>신청 벤더 · 요금제 · 사용기간</th>
                      <th>적용 환율</th>
                      <th style={{ textAlign: "right" }}>총 원화 요금</th>
                      <th>상태 · 관리자 메모</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingList ? (
                      <tr>
                        <td colSpan={6} className="ai-empty-row">
                          신청 내역을 불러오는 중입니다...
                        </td>
                      </tr>
                    ) : !data || data.applications.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="ai-empty-row">
                          등록된 교회 AI 계정 신청 내역이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      data.applications.map((app) => (
                        <tr key={app.id}>
                          <td>
                            <strong style={{ display: "block", fontFamily: "monospace" }}>
                              {app.applicationCode}
                            </strong>
                            <span style={{ fontSize: "11.8px", color: "var(--ink-muted)" }}>
                              {formatDateTimeKst(app.createdAt)}
                            </span>
                            <div style={{ marginTop: "6px" }}>
                              <span className={`status-badge st-${app.applicationStatus}`}>
                                {STATUS_LABELS[app.applicationStatus]}
                              </span>
                            </div>
                          </td>
                          <td>
                            <strong style={{ display: "block" }}>{app.applicantName}</strong>
                            <span style={{ fontSize: "12.5px", color: "var(--ink-body)" }}>
                              {app.applicantPhone}
                            </span>
                            {app.aiAccountEmail && (
                              <div
                                style={{
                                  fontSize: "12px",
                                  color: "var(--brand-deep)",
                                  fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
                                  marginTop: "3px",
                                  wordBreak: "break-all",
                                }}
                              >
                                {app.aiAccountEmail}
                              </div>
                            )}
                            {app.applicantNote && (
                              <div
                                style={{
                                  fontSize: "11.8px",
                                  color: "var(--ink-body)",
                                  background: "var(--bg)",
                                  border: "1px solid var(--border)",
                                  borderRadius: "6px",
                                  padding: "4px 7px",
                                  marginTop: "5px",
                                  whiteSpace: "pre-wrap",
                                  maxWidth: "240px",
                                }}
                              >
                                💬 {app.applicantNote}
                              </div>
                            )}
                            <div style={{ fontSize: "11.5px", color: "var(--ink-muted)", marginTop: "3px" }}>
                              시작월: {app.startMonth}
                            </div>
                          </td>
                          <td>
                            {app.items.map((it) => (
                              <div key={it.id} className="admin-item-pill">
                                <strong>{it.vendorName}</strong> · {it.planName}
                                <div style={{ color: "var(--ink-muted)", fontFamily: "monospace" }}>
                                  {it.usageStartDate} ~ {it.usageEndDate} ({formatKrw(it.amountKrw)})
                                </div>
                              </div>
                            ))}
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <strong>
                              $1 = {Number(app.fxRateKrw).toLocaleString("ko-KR")}원
                            </strong>
                            <div style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                              {app.fxIsLive ? "실시간" : "참고값"} · ${app.totalUsd}
                            </div>
                          </td>
                          <td
                            style={{
                              textAlign: "right",
                              fontWeight: 800,
                              color: "var(--brand-deep)",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {formatKrw(app.totalKrw)}
                          </td>
                          <td>
                            <div className="admin-ctrl-box">
                              <select
                                value={draftStatus[app.id] ?? app.applicationStatus}
                                onChange={(e) =>
                                  setDraftStatus((prev) => ({
                                    ...prev,
                                    [app.id]: e.target.value as AiApplicationDetail["applicationStatus"],
                                  }))
                                }
                              >
                                {Object.entries(STATUS_LABELS).map(([k, label]) => (
                                  <option key={k} value={k}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={draftMemo[app.id] ?? ""}
                                onChange={(e) =>
                                  setDraftMemo((prev) => ({ ...prev, [app.id]: e.target.value }))
                                }
                                placeholder="관리자 메모 (알림톡 발송/입금 확인 등)"
                              />
                              <button
                                type="button"
                                className="btn btn-outline btn-xs"
                                disabled={savingId === app.id}
                                onClick={() => void handleSaveRow(app.id)}
                              >
                                {savingId === app.id ? "저장 중..." : "상태·메모 저장"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
              </>
            )}
          </div>
        </main>
      )}

      <div className={`site-toast ${toast ? "show" : ""}`} role="status" aria-live="polite">
        ✓ {toast}
      </div>
    </div>
  );
}
