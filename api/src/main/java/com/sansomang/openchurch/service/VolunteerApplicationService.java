package com.sansomang.openchurch.service;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class VolunteerApplicationService {
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");
    private static final List<String> ROLE_ORDER = List.of(
            "PM", "BA", "UI/UX", "AA", "TA", "DA/DBA",
            "DEV", "QA", "OPS",
            "AUDIO", "VIDEO", "CAMERA", "LIGHT", "AVSYS"
    );
    private static final Set<String> VALID_ROLES = Set.copyOf(ROLE_ORDER);
    private static final Set<String> VALID_STATUSES = Set.of(
            "PENDING", "REVIEWING", "APPROVED", "REJECTED", "CANCELLED"
    );

    private final JdbcClient jdbc;

    public VolunteerApplicationService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public RoleCountsResponse getRoleCounts() {
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (String code : ROLE_ORDER) {
            counts.put(code, 0);
        }

        jdbc.sql("""
                SELECT r.role_code, COUNT(DISTINCT r.volunteer_application_id) AS cnt
                FROM volunteer_application_role r
                JOIN volunteer_application a ON a.volunteer_application_id = r.volunteer_application_id
                WHERE a.application_status NOT IN ('REJECTED', 'CANCELLED')
                GROUP BY r.role_code
                """)
                .query((rs, rowNum) -> {
                    String code = rs.getString("role_code");
                    int cnt = rs.getInt("cnt");
                    if (counts.containsKey(code)) {
                        counts.put(code, cnt);
                    }
                    return null;
                })
                .list();

        Long totalActive = jdbc.sql("""
                SELECT COUNT(*)
                FROM volunteer_application
                WHERE application_status NOT IN ('REJECTED', 'CANCELLED')
                """)
                .query(Long.class)
                .single();

        return new RoleCountsResponse(counts, totalActive == null ? 0L : totalActive);
    }

    @Transactional
    public CreateVolunteerResponse createApplication(CreateVolunteerCommand cmd) {
        if (cmd == null) {
            throw new IllegalArgumentException("지원 정보가 비어 있습니다.");
        }
        String name = trimToEmpty(cmd.applicantName());
        String contact = trimToEmpty(cmd.applicantContact()).toLowerCase(Locale.ROOT);
        String affiliation = trimToNull(cmd.affiliation(), 120);
        String availability = trimToNull(cmd.availability(), 120);
        String experienceMemo = trimToNull(cmd.experienceMemo(), 4000);
        String portfolioUrl = trimToNull(cmd.portfolioUrl(), 300);

        if (name.isEmpty() || name.length() > 80) {
            throw new IllegalArgumentException("이름 또는 닉네임을 1~80자 이내로 입력해 주세요.");
        }
        if (contact.isEmpty() || contact.length() > 120 || !EMAIL_PATTERN.matcher(contact).matches()) {
            throw new IllegalArgumentException("이메일 주소를 올바르게 입력해 주세요.");
        }
        if (cmd.roleCodes() == null || cmd.roleCodes().isEmpty()) {
            throw new IllegalArgumentException("희망 역할을 1개 이상 선택해 주세요.");
        }

        List<String> normalizedRoles = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String raw : cmd.roleCodes()) {
            String code = trimToEmpty(raw).toUpperCase(Locale.ROOT);
            if (!VALID_ROLES.contains(code)) {
                throw new IllegalArgumentException("지원할 수 없는 역할 코드입니다: " + code);
            }
            if (seen.add(code)) {
                normalizedRoles.add(code);
            }
        }
        if (normalizedRoles.isEmpty()) {
            throw new IllegalArgumentException("희망 역할을 1개 이상 선택해 주세요.");
        }

        YearMonth ym = YearMonth.from(LocalDate.now(ExchangeRateService.KST));
        String code = generateApplicationCode(ym);
        Instant now = Instant.now();

        Long appId = jdbc.sql("""
                INSERT INTO volunteer_application (
                    application_code, applicant_name, applicant_contact,
                    affiliation, availability, experience_memo, portfolio_url,
                    application_status, created_at, updated_at
                ) VALUES (
                    :code, :name, :contact,
                    :affiliation, :availability, :experienceMemo, :portfolioUrl,
                    'PENDING', :now, :now
                )
                RETURNING volunteer_application_id
                """)
                .param("code", code)
                .param("name", name)
                .param("contact", contact)
                .param("affiliation", affiliation)
                .param("availability", availability)
                .param("experienceMemo", experienceMemo)
                .param("portfolioUrl", portfolioUrl)
                .param("now", Timestamp.from(now))
                .query(Long.class)
                .single();

        for (String roleCode : normalizedRoles) {
            jdbc.sql("""
                    INSERT INTO volunteer_application_role (
                        volunteer_application_id, role_code, created_at
                    ) VALUES (:appId, :roleCode, :now)
                    """)
                    .param("appId", appId)
                    .param("roleCode", roleCode)
                    .param("now", Timestamp.from(now))
                    .update();
        }

        VolunteerDetail detail = new VolunteerDetail(
                appId, code, name, contact, affiliation, availability,
                experienceMemo, portfolioUrl, normalizedRoles,
                "PENDING", null, null, null, now, now
        );
        return new CreateVolunteerResponse(detail, getRoleCounts());
    }

    public AdminVolunteerListResponse listForAdmin(String statusFilter, String roleFilter, String query) {
        String normalizedStatus = trimToEmpty(statusFilter).toUpperCase(Locale.ROOT);
        if (!normalizedStatus.isEmpty() && !"ALL".equals(normalizedStatus) && !VALID_STATUSES.contains(normalizedStatus)) {
            throw new IllegalArgumentException("올바르지 않은 상태 필터입니다.");
        }
        String normalizedRole = trimToEmpty(roleFilter).toUpperCase(Locale.ROOT);
        if (!normalizedRole.isEmpty() && !"ALL".equals(normalizedRole) && !VALID_ROLES.contains(normalizedRole)) {
            throw new IllegalArgumentException("올바르지 않은 역할 필터입니다.");
        }
        String q = trimToEmpty(query).toLowerCase(Locale.ROOT);

        List<VolunteerHeaderRow> headers = jdbc.sql("""
                SELECT a.volunteer_application_id, a.application_code, a.applicant_name,
                       a.applicant_contact, a.affiliation, a.availability,
                       a.experience_memo, a.portfolio_url, a.application_status,
                       a.admin_memo, a.approved_at, u.display_name AS approved_by_name,
                       a.created_at, a.updated_at
                FROM volunteer_application a
                LEFT JOIN admin_user u ON u.admin_user_id = a.approved_by_admin_id
                ORDER BY a.created_at DESC, a.volunteer_application_id DESC
                """)
                .query((rs, rowNum) -> {
                    Timestamp approvedTs = rs.getTimestamp("approved_at");
                    return new VolunteerHeaderRow(
                            rs.getLong("volunteer_application_id"),
                            rs.getString("application_code"),
                            rs.getString("applicant_name"),
                            rs.getString("applicant_contact"),
                            rs.getString("affiliation"),
                            rs.getString("availability"),
                            rs.getString("experience_memo"),
                            rs.getString("portfolio_url"),
                            rs.getString("application_status"),
                            rs.getString("admin_memo"),
                            approvedTs == null ? null : approvedTs.toInstant(),
                            rs.getString("approved_by_name"),
                            rs.getTimestamp("created_at").toInstant(),
                            rs.getTimestamp("updated_at").toInstant()
                    );
                })
                .list();

        Map<Long, List<String>> rolesByApp = new HashMap<>();
        jdbc.sql("""
                SELECT volunteer_application_id, role_code
                FROM volunteer_application_role
                ORDER BY volunteer_application_role_id ASC
                """)
                .query((rs, rowNum) -> {
                    long appId = rs.getLong("volunteer_application_id");
                    String roleCode = rs.getString("role_code");
                    rolesByApp.computeIfAbsent(appId, k -> new ArrayList<>()).add(roleCode);
                    return null;
                })
                .list();

        long totalAll = headers.size();
        long pendingCount = headers.stream().filter(h -> "PENDING".equals(h.applicationStatus())).count();
        long reviewingCount = headers.stream().filter(h -> "REVIEWING".equals(h.applicationStatus())).count();
        long approvedCount = headers.stream().filter(h -> "APPROVED".equals(h.applicationStatus())).count();

        List<VolunteerDetail> filtered = new ArrayList<>();
        for (VolunteerHeaderRow h : headers) {
            List<String> roles = rolesByApp.getOrDefault(h.id(), List.of());
            if (!normalizedStatus.isEmpty() && !"ALL".equals(normalizedStatus) && !normalizedStatus.equals(h.applicationStatus())) {
                continue;
            }
            if (!normalizedRole.isEmpty() && !"ALL".equals(normalizedRole) && !roles.contains(normalizedRole)) {
                continue;
            }
            if (!q.isEmpty()) {
                StringBuilder hay = new StringBuilder();
                hay.append(h.applicationCode()).append(' ')
                        .append(h.applicantName()).append(' ')
                        .append(h.applicantContact()).append(' ')
                        .append(h.affiliation() == null ? "" : h.affiliation()).append(' ')
                        .append(h.experienceMemo() == null ? "" : h.experienceMemo()).append(' ');
                for (String rc : roles) {
                    hay.append(rc).append(' ');
                }
                if (!hay.toString().toLowerCase(Locale.ROOT).contains(q)) {
                    continue;
                }
            }
            filtered.add(new VolunteerDetail(
                    h.id(), h.applicationCode(), h.applicantName(), h.applicantContact(),
                    h.affiliation(), h.availability(), h.experienceMemo(), h.portfolioUrl(),
                    roles, h.applicationStatus(), h.adminMemo(), h.approvedAt(),
                    h.approvedByName(), h.createdAt(), h.updatedAt()
            ));
        }

        return new AdminVolunteerListResponse(
                new AdminVolunteerSummary(totalAll, pendingCount, reviewingCount, approvedCount),
                filtered
        );
    }

    @Transactional
    public VolunteerDetail updateForAdmin(
            long id,
            AdminAuthService.AdminPrincipal actor,
            String newStatus,
            String adminMemo) {
        String status = trimToEmpty(newStatus).toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(status)) {
            throw new IllegalArgumentException("허용되지 않은 상태 값입니다: " + status);
        }
        String memo = adminMemo == null ? null : adminMemo.trim();
        Long adminId = actor == null ? null : actor.id();

        int updated = jdbc.sql("""
                UPDATE volunteer_application
                SET application_status = :status,
                    admin_memo = :memo,
                    approved_at = CASE WHEN :status = 'APPROVED' THEN COALESCE(approved_at, NOW()) ELSE NULL END,
                    approved_by_admin_id = CASE WHEN :status = 'APPROVED' THEN :adminId ELSE NULL END,
                    updated_at = NOW()
                WHERE volunteer_application_id = :id
                """)
                .param("status", status)
                .param("memo", memo)
                .param("adminId", adminId)
                .param("id", id)
                .update();

        if (updated == 0) {
            throw new NoSuchElementException("동역자 지원 내역을 찾을 수 없습니다.");
        }
        return listForAdmin("ALL", "ALL", "").applications().stream()
                .filter(a -> a.id() == id)
                .findFirst()
                .orElseThrow(() -> new NoSuchElementException("동역자 지원 내역을 찾을 수 없습니다."));
    }

    private String generateApplicationCode(YearMonth month) {
        String ym = String.format("%04d%02d", month.getYear(), month.getMonthValue());
        String prefix = "VOL-" + ym + "-";
        Long seq = jdbc.sql("SELECT COUNT(*) + 1 FROM volunteer_application WHERE application_code LIKE :p")
                .param("p", prefix + "%")
                .query(Long.class)
                .single();
        String candidate = String.format("%s%04d", prefix, seq == null ? 1L : seq);
        Integer exists = jdbc.sql("SELECT COUNT(*) FROM volunteer_application WHERE application_code = :c")
                .param("c", candidate)
                .query(Integer.class)
                .single();
        if (exists != null && exists > 0) {
            String suffix = String.format("%04d", new Random().nextInt(10000));
            return prefix + suffix;
        }
        return candidate;
    }

    private static String trimToEmpty(String s) {
        return s == null ? "" : s.trim();
    }

    private static String trimToNull(String s, int maxLen) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() > maxLen ? t.substring(0, maxLen) : t;
    }

    private record VolunteerHeaderRow(
            long id, String applicationCode, String applicantName, String applicantContact,
            String affiliation, String availability, String experienceMemo, String portfolioUrl,
            String applicationStatus, String adminMemo, Instant approvedAt, String approvedByName,
            Instant createdAt, Instant updatedAt
    ) {}

    public record CreateVolunteerCommand(
            String applicantName,
            String applicantContact,
            String affiliation,
            String availability,
            String experienceMemo,
            String portfolioUrl,
            List<String> roleCodes
    ) {}

    public record VolunteerDetail(
            long id, String applicationCode, String applicantName, String applicantContact,
            String affiliation, String availability, String experienceMemo, String portfolioUrl,
            List<String> roleCodes, String applicationStatus, String adminMemo,
            Instant approvedAt, String approvedByName, Instant createdAt, Instant updatedAt
    ) {}

    public record RoleCountsResponse(Map<String, Integer> roleCounts, long totalApplications) {}

    public record CreateVolunteerResponse(VolunteerDetail application, RoleCountsResponse roleCounts) {}

    public record AdminVolunteerSummary(long totalCount, long pendingCount, long reviewingCount, long approvedCount) {}

    public record AdminVolunteerListResponse(AdminVolunteerSummary summary, List<VolunteerDetail> applications) {}
}
