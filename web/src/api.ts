import type { BillingCycle, VendorCode } from "./data/roles";

export interface ExchangeRateSnapshot {
  usdToKrw: number;
  source: string;
  live: boolean;
  fetchedAt: string;
  today: string;
  currentYearMonth: string;
  nextYearMonth: string;
  minStartMonth: string;
  midMonthAllowed: boolean;
}

export interface AiApplicationItemDto {
  id: number;
  vendorCode: VendorCode;
  vendorName: string;
  productName: string;
  planName: string;
  billingCycle: BillingCycle;
  unitUsd: number;
  amountKrw: number;
  usageStartDate: string;
  usageEndDate: string;
}

export interface AiApplicationDetail {
  id: number;
  applicationCode: string;
  applicantName: string;
  applicantPhone: string;
  aiAccountEmail: string;
  applicantNote: string | null;
  startMonth: string;
  fxRateKrw: number;
  fxSource: string;
  fxIsLive: boolean;
  fxFetchedAt: string;
  totalUsd: number;
  totalKrw: number;
  applicationStatus: "PENDING" | "APPROVED" | "PAID" | "ISSUED" | "CANCELLED";
  adminMemo: string | null;
  createdAt: string;
  updatedAt: string;
  items: AiApplicationItemDto[];
}

export interface AdminPrincipal {
  id: number;
  username: string;
  displayName: string;
  roleCode: string;
}

export interface AdminApplicationListResponse {
  summary: {
    totalCount: number;
    pendingCount: number;
    activeOrDoneCount: number;
    totalKrw: number;
  };
  applications: AiApplicationDetail[];
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { message?: string }).message || `요청에 실패했습니다 (${res.status})`);
  }
  return data as T;
}

export async function fetchExchangeRate(refresh = false): Promise<ExchangeRateSnapshot> {
  const res = await fetch(`/api/exchange-rate${refresh ? "?refresh=true" : ""}`, {
    credentials: "same-origin",
  });
  return parseJsonOrThrow<ExchangeRateSnapshot>(res);
}

export async function submitAiApplication(payload: {
  applicantName: string;
  applicantPhone: string;
  aiAccountEmail: string;
  applicantNote?: string;
  startMonth: string;
  items: Array<{ vendorCode: VendorCode; billingCycle: BillingCycle }>;
}): Promise<AiApplicationDetail> {
  const res = await fetch("/api/ai-applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<AiApplicationDetail>(res);
}

export async function fetchAdminMe(): Promise<AdminPrincipal | null> {
  const res = await fetch("/api/admin/auth/me", { credentials: "same-origin" });
  if (res.status === 401) return null;
  const data = await parseJsonOrThrow<{ admin: AdminPrincipal }>(res);
  return data.admin;
}

export async function loginAdmin(username: string, password: string): Promise<AdminPrincipal> {
  const res = await fetch("/api/admin/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ username, password }),
  });
  const data = await parseJsonOrThrow<{ admin: AdminPrincipal }>(res);
  return data.admin;
}

export async function logoutAdmin(): Promise<void> {
  await fetch("/api/admin/auth/logout", { method: "POST", credentials: "same-origin" });
}

export async function fetchAdminApplications(status: string, q: string): Promise<AdminApplicationListResponse> {
  const params = new URLSearchParams();
  if (status && status !== "ALL") params.set("status", status);
  if (q.trim()) params.set("q", q.trim());
  const qs = params.toString();
  const res = await fetch(`/api/admin/ai-applications${qs ? `?${qs}` : ""}`, {
    credentials: "same-origin",
  });
  return parseJsonOrThrow<AdminApplicationListResponse>(res);
}

export async function updateAdminApplication(
  id: number,
  status: AiApplicationDetail["applicationStatus"],
  adminMemo: string
): Promise<AiApplicationDetail> {
  const res = await fetch(`/api/admin/ai-applications/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ status, adminMemo }),
  });
  return parseJsonOrThrow<AiApplicationDetail>(res);
}

export type BoardCategoryCode = "NOTICE" | "GUIDE" | "OPERATIONS" | "RELEASE";

export interface BoardPostSummary {
  id: number;
  categoryCode: BoardCategoryCode;
  title: string;
  isPinned: boolean;
  isPublished: boolean;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface BoardPostDetail extends BoardPostSummary {
  contentMarkdown: string;
  contentHtml: string;
  authorAdminId: number | null;
}

export interface SaveBoardPostPayload {
  categoryCode: BoardCategoryCode;
  title: string;
  contentMarkdown: string;
  contentHtml: string;
  isPinned: boolean;
  isPublished: boolean;
}

export async function fetchAdminBoardPosts(category: string, q: string): Promise<BoardPostSummary[]> {
  const params = new URLSearchParams();
  if (category && category !== "ALL") params.set("category", category);
  if (q.trim()) params.set("q", q.trim());
  const qs = params.toString();
  const res = await fetch(`/api/admin/board/posts${qs ? `?${qs}` : ""}`, {
    credentials: "same-origin",
  });
  const data = await parseJsonOrThrow<{ posts: BoardPostSummary[] }>(res);
  return data.posts;
}

export async function fetchAdminBoardPost(id: number): Promise<BoardPostDetail> {
  const res = await fetch(`/api/admin/board/posts/${id}`, {
    credentials: "same-origin",
  });
  return parseJsonOrThrow<BoardPostDetail>(res);
}

export async function createAdminBoardPost(payload: SaveBoardPostPayload): Promise<BoardPostDetail> {
  const res = await fetch("/api/admin/board/posts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<BoardPostDetail>(res);
}

export async function updateAdminBoardPost(
  id: number,
  payload: SaveBoardPostPayload
): Promise<BoardPostDetail> {
  const res = await fetch(`/api/admin/board/posts/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<BoardPostDetail>(res);
}

export async function deleteAdminBoardPost(id: number): Promise<void> {
  const res = await fetch(`/api/admin/board/posts/${id}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export type VolunteerApplicationStatus =
  | "PENDING"
  | "REVIEWING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export interface VolunteerApplicationDetail {
  id: number;
  applicationCode: string;
  applicantName: string;
  applicantContact: string;
  affiliation: string | null;
  availability: string | null;
  experienceMemo: string | null;
  portfolioUrl: string | null;
  roleCodes: string[];
  applicationStatus: VolunteerApplicationStatus;
  adminMemo: string | null;
  approvedAt: string | null;
  approvedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VolunteerRoleCountsResponse {
  roleCounts: Record<string, number>;
  totalApplications: number;
}

export interface CreateVolunteerResponse {
  application: VolunteerApplicationDetail;
  roleCounts: VolunteerRoleCountsResponse;
}

export interface AdminVolunteerListResponse {
  summary: {
    totalCount: number;
    pendingCount: number;
    reviewingCount: number;
    approvedCount: number;
  };
  applications: VolunteerApplicationDetail[];
}

export async function fetchVolunteerRoleCounts(): Promise<VolunteerRoleCountsResponse> {
  const res = await fetch("/api/volunteer-applications/role-counts", {
    credentials: "same-origin",
  });
  return parseJsonOrThrow<VolunteerRoleCountsResponse>(res);
}

export async function submitVolunteerApplication(payload: {
  applicantName: string;
  applicantContact: string;
  affiliation?: string;
  availability?: string;
  experienceMemo?: string;
  portfolioUrl?: string;
  roleCodes: string[];
}): Promise<CreateVolunteerResponse> {
  const res = await fetch("/api/volunteer-applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<CreateVolunteerResponse>(res);
}

export async function fetchAdminVolunteerApplications(
  status: string,
  role: string,
  q: string
): Promise<AdminVolunteerListResponse> {
  const params = new URLSearchParams();
  if (status && status !== "ALL") params.set("status", status);
  if (role && role !== "ALL") params.set("role", role);
  if (q.trim()) params.set("q", q.trim());
  const qs = params.toString();
  const res = await fetch(`/api/admin/volunteer-applications${qs ? `?${qs}` : ""}`, {
    credentials: "same-origin",
  });
  return parseJsonOrThrow<AdminVolunteerListResponse>(res);
}

export async function updateAdminVolunteerApplication(
  id: number,
  status: VolunteerApplicationStatus,
  adminMemo: string
): Promise<VolunteerApplicationDetail> {
  const res = await fetch(`/api/admin/volunteer-applications/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ status, adminMemo }),
  });
  return parseJsonOrThrow<VolunteerApplicationDetail>(res);
}
