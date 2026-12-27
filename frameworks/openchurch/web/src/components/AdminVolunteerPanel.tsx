import React, { useEffect, useState } from "react";
import {
  fetchAdminVolunteerApplications,
  updateAdminVolunteerApplication,
  type AdminVolunteerListResponse,
  type VolunteerApplicationDetail,
  type VolunteerApplicationStatus,
} from "../api";
import { ROLES } from "../data/roles";

interface AdminVolunteerPanelProps {
  onUnauthorized: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_LABELS: Record<VolunteerApplicationStatus, string> = {
  PENDING: "접수 대기",
  REVIEWING: "검토 중",
  APPROVED: "승인 완료",
  REJECTED: "반려",
  CANCELLED: "취소",
};

const ROLE_NAME_MAP: Record<string, string> = Object.fromEntries(
  ROLES.map((r) => [r.code, r.name])
);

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

export function AdminVolunteerPanel({ onUnauthorized, onNotify }: AdminVolunteerPanelProps) {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<AdminVolunteerListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [draftStatus, setDraftStatus] = useState<Record<number, VolunteerApplicationStatus>>({});
  const [draftMemo, setDraftMemo] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  const loadList = async (status = statusFilter, role = roleFilter, q = query) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminVolunteerApplications(status, role, q);
      setData(res);
      const stMap: Record<number, VolunteerApplicationStatus> = {};
      const memoMap: Record<number, string> = {};
      res.applications.forEach((app) => {
        stMap[app.id] = app.applicationStatus;
        memoMap[app.id] = app.adminMemo ?? "";
      });
      setDraftStatus(stMap);
      setDraftMemo(memoMap);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "동역자 지원 목록을 불러오지 못했습니다.";
      setError(msg);
      if (msg.includes("로그인")) {
        onUnauthorized();
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadList(statusFilter, roleFilter, query);
  }, [statusFilter, roleFilter]);

  const handleSave = async (
    id: number,
    overrideStatus?: VolunteerApplicationStatus
  ) => {
    const st = overrideStatus ?? draftStatus[id] ?? "PENDING";
    const memo = draftMemo[id] ?? "";
    setSavingId(id);
    setError(null);
    try {
      await updateAdminVolunteerApplication(id, st, memo);
      onNotify(
        st === "APPROVED"
          ? "동역자 지원이 승인 완료 처리되었습니다."
          : "동역자 지원 상태와 메모가 저장되었습니다."
      );
      await loadList(statusFilter, roleFilter, query);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "저장에 실패했습니다.";
      setError(msg);
      if (msg.includes("로그인")) {
        onUnauthorized();
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleExportCsv = () => {
    if (!data || data.applications.length === 0) return;
    const headers = [
      "지원번호",
      "지원일시",
      "상태",
      "이름/닉네임",
      "이메일",
      "소속",
      "희망역할",
      "가능시간",
      "경력/동기",
      "포트폴리오",
      "승인일시",
      "승인자",
      "관리자메모",
    ];
    const rows = data.applications.map((app: VolunteerApplicationDetail) => [
      app.applicationCode,
      formatDateTimeKst(app.createdAt),
      STATUS_LABELS[app.applicationStatus],
      app.applicantName,
      app.applicantContact,
      app.affiliation ?? "",
      app.roleCodes.join(", "),
      app.availability ?? "",
      app.experienceMemo ?? "",
      app.portfolioUrl ?? "",
      app.approvedAt ? formatDateTimeKst(app.approvedAt) : "",
      app.approvedByName ?? "",
      app.adminMemo ?? "",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `openchurch-volunteers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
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
            동역자 지원 내역 · 승인 관리
          </h1>
          <p style={{ margin: 0, fontSize: "14px", color: "var(--ink-muted)" }}>
            포털에서 접수된 14개 분야 동역자 지원서를 확인하고 승인·배정 상태를 관리합니다. (모집
            ~2027.02.20(토) · 임기 2027.03.01~2027.12.31)
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void loadList(statusFilter, roleFilter, query)}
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
            <span>전체 지원 건수</span>
            <strong>{data.summary.totalCount}건</strong>
          </div>
          <div className="admin-kpi">
            <span>접수 대기</span>
            <strong>{data.summary.pendingCount}건</strong>
          </div>
          <div className="admin-kpi">
            <span>검토 중</span>
            <strong>{data.summary.reviewingCount}건</strong>
          </div>
          <div className="admin-kpi">
            <span>승인 완료</span>
            <strong>{data.summary.approvedCount}건</strong>
          </div>
        </div>
      )}

      <div className="admin-table-card">
        <div className="admin-toolbar">
          <div className="filter-pills">
            {[
              { key: "ALL", label: "전체" },
              { key: "PENDING", label: "접수 대기" },
              { key: "REVIEWING", label: "검토 중" },
              { key: "APPROVED", label: "승인 완료" },
              { key: "REJECTED", label: "반려" },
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
            style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}
            onSubmit={(e) => {
              e.preventDefault();
              void loadList(statusFilter, roleFilter, query);
            }}
          >
            <select
              className="board-select"
              style={{ padding: "8px 10px", fontSize: "13px" }}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="희망 역할 필터"
            >
              <option value="ALL">전체 역할 (14)</option>
              {ROLES.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code} · {r.name}
                </option>
              ))}
            </select>
            <input
              type="search"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="지원번호·이름·이메일·역할 검색"
            />
            <button type="submit" className="btn btn-outline btn-sm">
              검색
            </button>
          </form>
        </div>

        {error && (
          <div className="ai-submit-error" role="alert" style={{ marginBottom: "14px" }}>
            {error}
          </div>
        )}

        <div className="ai-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>지원번호 · 일시</th>
                <th>지원자 · 이메일 · 소속</th>
                <th>희망 역할</th>
                <th>가능 시간 · 소개/경력</th>
                <th>승인 · 상태 · 관리자 메모</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="ai-empty-row">
                    동역자 지원 내역을 불러오는 중입니다...
                  </td>
                </tr>
              ) : !data || data.applications.length === 0 ? (
                <tr>
                  <td colSpan={5} className="ai-empty-row">
                    등록된 동역자 지원 내역이 없습니다.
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
                      {app.approvedAt && (
                        <div style={{ fontSize: "11px", color: "#194d8c", marginTop: "4px" }}>
                          승인: {formatDateTimeKst(app.approvedAt)}
                          {app.approvedByName ? ` (${app.approvedByName})` : ""}
                        </div>
                      )}
                    </td>
                    <td>
                      <strong style={{ display: "block" }}>{app.applicantName}</strong>
                      <span style={{ fontSize: "12.5px", color: "var(--ink-body)" }}>
                        {app.applicantContact}
                      </span>
                      {app.affiliation && (
                        <div style={{ fontSize: "11.8px", color: "var(--ink-muted)", marginTop: "3px" }}>
                          소속: {app.affiliation}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="vol-role-badge-list">
                        {app.roleCodes.map((rc) => (
                          <span key={rc} className="vol-role-badge" title={ROLE_NAME_MAP[rc] ?? rc}>
                            {rc}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td style={{ maxWidth: "280px" }}>
                      {app.availability && (
                        <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--brand-deep)", marginBottom: "4px" }}>
                          가능 시간: {app.availability}
                        </div>
                      )}
                      {app.experienceMemo ? (
                        <div style={{ fontSize: "12.4px", color: "var(--ink-body)", whiteSpace: "pre-wrap" }}>
                          {app.experienceMemo}
                        </div>
                      ) : (
                        <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>—</span>
                      )}
                      {app.portfolioUrl && (
                        <div style={{ marginTop: "4px", fontSize: "11.8px" }}>
                          <a href={app.portfolioUrl} target="_blank" rel="noopener noreferrer">
                            포트폴리오/GitHub ↗
                          </a>
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="admin-ctrl-box">
                        {app.applicationStatus !== "APPROVED" && (
                          <button
                            type="button"
                            className="btn btn-primary btn-xs"
                            disabled={savingId === app.id}
                            onClick={() => void handleSave(app.id, "APPROVED")}
                          >
                            {savingId === app.id ? "처리 중..." : "✓ 즉시 승인"}
                          </button>
                        )}
                        <select
                          value={draftStatus[app.id] ?? app.applicationStatus}
                          onChange={(e) =>
                            setDraftStatus((prev) => ({
                              ...prev,
                              [app.id]: e.target.value as VolunteerApplicationStatus,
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
                          placeholder="관리자 메모 (배정 역할·면담 기록 등)"
                        />
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          disabled={savingId === app.id}
                          onClick={() => void handleSave(app.id)}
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
    </div>
  );
}
