package com.sansomang.openchurch.service;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class AiApplicationService {
    private static final Set<String> VALID_STATUSES = Set.of("PENDING", "APPROVED", "PAID", "ISSUED", "CANCELLED");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$");

    private final JdbcClient jdbc;
    private final ExchangeRateService exchangeRateService;

    public AiApplicationService(JdbcClient jdbc, ExchangeRateService exchangeRateService) {
        this.jdbc = jdbc;
        this.exchangeRateService = exchangeRateService;
    }

    @Transactional
    public ApplicationDetail createApplication(CreateApplicationCommand cmd) {
        if (cmd == null) {
            throw new IllegalArgumentException("신청 정보가 비어 있습니다.");
        }
        String name = trimToEmpty(cmd.applicantName());
        String phone = trimToEmpty(cmd.applicantPhone());
        String aiAccountEmail = trimToEmpty(cmd.aiAccountEmail()).toLowerCase(Locale.ROOT);
        String applicantNote = trimToNull(cmd.applicantNote(), 1000);
        String startMonthRaw = trimToEmpty(cmd.startMonth());

        if (name.isEmpty() || name.length() > 80) {
            throw new IllegalArgumentException("신청자 이름 또는 닉네임을 1~80자 이내로 입력해 주세요.");
        }
        if (phone.isEmpty() || phone.length() > 40) {
            throw new IllegalArgumentException("알림톡 수신 연락처를 정확히 입력해 주세요.");
        }
        if (aiAccountEmail.isEmpty() || aiAccountEmail.length() > 255 || !EMAIL_PATTERN.matcher(aiAccountEmail).matches()) {
            throw new IllegalArgumentException("AI 사용 계정(예: xxx@sansomang.com 또는 포탈메일)을 올바른 이메일 형식으로 입력해 주세요.");
        }
        YearMonth requestedMonth;
        try {
            requestedMonth = YearMonth.parse(startMonthRaw);
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("신청 시작월 형식(YYYY-MM)이 올바르지 않습니다.");
        }
        LocalDate today = LocalDate.now(ExchangeRateService.KST);
        YearMonth currentMonth = YearMonth.from(today);
        boolean midMonthAllowed = !today.equals(currentMonth.atEndOfMonth());
        YearMonth minStartMonth = midMonthAllowed ? currentMonth : currentMonth.plusMonths(1);
        if (requestedMonth.isBefore(minStartMonth)) {
            throw new IllegalArgumentException(
                    "신청 가능한 최소 시작월(" + minStartMonth + ") 이전 달은 신청할 수 없습니다."
            );
        }
        if (cmd.items() == null || cmd.items().isEmpty()) {
            throw new IllegalArgumentException("신청할 벤더사(Anthropic 또는 OpenAI) 계정을 1개 이상 선택해 주세요.");
        }

        ExchangeRateService.ExchangeRateSnapshot fx = exchangeRateService.getUsdToKrw(false);

        Set<String> seenVendors = new HashSet<>();
        List<ComputedItem> computedItems = new ArrayList<>();
        BigDecimal totalUsd = BigDecimal.ZERO;
        int totalKrw = 0;

        boolean isCurrentMonthMidJoin = requestedMonth.equals(currentMonth);

        for (ItemCommand item : cmd.items()) {
            String vendorCode = trimToEmpty(item.vendorCode()).toUpperCase(Locale.ROOT);
            String cycle = trimToEmpty(item.billingCycle()).toUpperCase(Locale.ROOT);

            if (!seenVendors.add(vendorCode)) {
                throw new IllegalArgumentException("동일 벤더사(" + vendorCode + ")는 연간 또는 월간 중 1개만 신청할 수 있습니다.");
            }
            VendorPlan plan = resolveVendorPlan(vendorCode, cycle);

            LocalDate startDate = isCurrentMonthMidJoin
                    ? today.plusDays(1)
                    : requestedMonth.atDay(1);
            LocalDate endDate = "MONTHLY".equals(cycle)
                    ? requestedMonth.atEndOfMonth()
                    : LocalDate.of(requestedMonth.getYear(), 12, 31);

            int billableDays = (int) (ChronoUnit.DAYS.between(startDate, endDate) + 1);
            int totalPeriodDays = "MONTHLY".equals(cycle)
                    ? requestedMonth.lengthOfMonth()
                    : Year.of(requestedMonth.getYear()).length();
            boolean isProrated = billableDays < totalPeriodDays;

            BigDecimal rawKrw = isProrated
                    ? plan.unitUsd()
                            .multiply(fx.usdToKrw())
                            .multiply(BigDecimal.valueOf(billableDays))
                            .divide(BigDecimal.valueOf(totalPeriodDays), 10, RoundingMode.HALF_UP)
                    : plan.unitUsd().multiply(fx.usdToKrw());

            int amountKrw = ceilTo100Krw(rawKrw);
            BigDecimal effectiveUsd = isProrated
                    ? plan.unitUsd()
                            .multiply(BigDecimal.valueOf(billableDays))
                            .divide(BigDecimal.valueOf(totalPeriodDays), 2, RoundingMode.HALF_UP)
                    : plan.unitUsd();

            String displayPlanName = isProrated
                    ? plan.planName() + " · 일할 " + billableDays + "/" + totalPeriodDays + "일"
                    : plan.planName();

            computedItems.add(new ComputedItem(
                    vendorCode, plan.vendorName(), plan.productName(), displayPlanName,
                    cycle, effectiveUsd, amountKrw, startDate, endDate
            ));
            totalUsd = totalUsd.add(effectiveUsd);
            totalKrw += amountKrw;
        }

        String appCode = generateApplicationCode(requestedMonth);
        Instant now = Instant.now();

        Long appId = jdbc.sql("""
                INSERT INTO ai_account_application (
                    application_code, applicant_name, applicant_phone, ai_account_email, applicant_note, start_month,
                    fx_rate_krw, fx_source, fx_is_live, fx_fetched_at,
                    total_usd, total_krw, application_status, created_at, updated_at
                ) VALUES (
                    :code, :name, :phone, :aiAccountEmail, :applicantNote, :startMonth,
                    :fxRate, :fxSource, :fxLive, :fxFetchedAt,
                    :totalUsd, :totalKrw, 'PENDING', :now, :now
                )
                RETURNING ai_account_application_id
                """)
                .param("code", appCode)
                .param("name", name)
                .param("phone", phone)
                .param("aiAccountEmail", aiAccountEmail)
                .param("applicantNote", applicantNote)
                .param("startMonth", requestedMonth.toString())
                .param("fxRate", fx.usdToKrw())
                .param("fxSource", fx.source())
                .param("fxLive", fx.live())
                .param("fxFetchedAt", Timestamp.from(fx.fetchedAt()))
                .param("totalUsd", totalUsd)
                .param("totalKrw", totalKrw)
                .param("now", Timestamp.from(now))
                .query(Long.class)
                .single();

        List<ApplicationItemDto> savedItems = new ArrayList<>();
        for (ComputedItem ci : computedItems) {
            Long itemId = jdbc.sql("""
                    INSERT INTO ai_account_application_item (
                        ai_account_application_id, vendor_code, vendor_name, product_name,
                        plan_name, billing_cycle, unit_usd, amount_krw,
                        usage_start_date, usage_end_date, created_at
                    ) VALUES (
                        :appId, :vendorCode, :vendorName, :productName,
                        :planName, :cycle, :unitUsd, :amountKrw,
                        :startDate, :endDate, :now
                    )
                    RETURNING ai_account_application_item_id
                    """)
                    .param("appId", appId)
                    .param("vendorCode", ci.vendorCode())
                    .param("vendorName", ci.vendorName())
                    .param("productName", ci.productName())
                    .param("planName", ci.planName())
                    .param("cycle", ci.billingCycle())
                    .param("unitUsd", ci.unitUsd())
                    .param("amountKrw", ci.amountKrw())
                    .param("startDate", Date.valueOf(ci.usageStartDate()))
                    .param("endDate", Date.valueOf(ci.usageEndDate()))
                    .param("now", Timestamp.from(now))
                    .query(Long.class)
                    .single();

            savedItems.add(new ApplicationItemDto(
                    itemId, ci.vendorCode(), ci.vendorName(), ci.productName(),
                    ci.planName(), ci.billingCycle(), ci.unitUsd(), ci.amountKrw(),
                    ci.usageStartDate().toString(), ci.usageEndDate().toString()
            ));
        }

        return new ApplicationDetail(
                appId, appCode, name, phone, aiAccountEmail, applicantNote, requestedMonth.toString(),
                fx.usdToKrw(), fx.source(), fx.live(), fx.fetchedAt(),
                totalUsd, totalKrw, "PENDING", null, now, now, savedItems
        );
    }

    public AdminApplicationListResponse listForAdmin(String statusFilter, String query) {
        String normalizedStatus = trimToEmpty(statusFilter).toUpperCase(Locale.ROOT);
        if (!normalizedStatus.isEmpty() && !VALID_STATUSES.contains(normalizedStatus) && !"ALL".equals(normalizedStatus)) {
            throw new IllegalArgumentException("올바르지 않은 상태 필터입니다.");
        }
        String q = trimToEmpty(query).toLowerCase(Locale.ROOT);

        List<ApplicationHeaderRow> headers = jdbc.sql("""
                SELECT ai_account_application_id, application_code, applicant_name, applicant_phone,
                       ai_account_email, applicant_note, start_month, fx_rate_krw, fx_source, fx_is_live, fx_fetched_at,
                       total_usd, total_krw, application_status, admin_memo, created_at, updated_at
                FROM ai_account_application
                ORDER BY created_at DESC, ai_account_application_id DESC
                """)
                .query((rs, rowNum) -> new ApplicationHeaderRow(
                        rs.getLong("ai_account_application_id"),
                        rs.getString("application_code"),
                        rs.getString("applicant_name"),
                        rs.getString("applicant_phone"),
                        rs.getString("ai_account_email"),
                        rs.getString("applicant_note"),
                        rs.getString("start_month"),
                        rs.getBigDecimal("fx_rate_krw"),
                        rs.getString("fx_source"),
                        rs.getBoolean("fx_is_live"),
                        rs.getTimestamp("fx_fetched_at").toInstant(),
                        rs.getBigDecimal("total_usd"),
                        rs.getInt("total_krw"),
                        rs.getString("application_status"),
                        rs.getString("admin_memo"),
                        rs.getTimestamp("created_at").toInstant(),
                        rs.getTimestamp("updated_at").toInstant()
                ))
                .list();

        Map<Long, List<ApplicationItemDto>> itemsByApp = new HashMap<>();
        jdbc.sql("""
                SELECT ai_account_application_item_id, ai_account_application_id,
                       vendor_code, vendor_name, product_name, plan_name,
                       billing_cycle, unit_usd, amount_krw, usage_start_date, usage_end_date
                FROM ai_account_application_item
                ORDER BY ai_account_application_item_id ASC
                """)
                .query((rs, rowNum) -> {
                    long appId = rs.getLong("ai_account_application_id");
                    ApplicationItemDto dto = new ApplicationItemDto(
                            rs.getLong("ai_account_application_item_id"),
                            rs.getString("vendor_code"),
                            rs.getString("vendor_name"),
                            rs.getString("product_name"),
                            rs.getString("plan_name"),
                            rs.getString("billing_cycle"),
                            rs.getBigDecimal("unit_usd"),
                            rs.getInt("amount_krw"),
                            rs.getDate("usage_start_date").toLocalDate().toString(),
                            rs.getDate("usage_end_date").toLocalDate().toString()
                    );
                    itemsByApp.computeIfAbsent(appId, k -> new ArrayList<>()).add(dto);
                    return dto;
                })
                .list();

        long totalAll = headers.size();
        long pendingCount = headers.stream().filter(h -> "PENDING".equals(h.applicationStatus())).count();
        long activeOrDoneCount = headers.stream().filter(h -> Set.of("APPROVED", "PAID", "ISSUED").contains(h.applicationStatus())).count();
        long totalKrwAll = headers.stream()
                .filter(h -> !"CANCELLED".equals(h.applicationStatus()))
                .mapToLong(ApplicationHeaderRow::totalKrw)
                .sum();

        List<ApplicationDetail> filtered = new ArrayList<>();
        for (ApplicationHeaderRow h : headers) {
            List<ApplicationItemDto> items = itemsByApp.getOrDefault(h.id(), List.of());
            if (!normalizedStatus.isEmpty() && !"ALL".equals(normalizedStatus) && !normalizedStatus.equals(h.applicationStatus())) {
                continue;
            }
            if (!q.isEmpty()) {
                StringBuilder hay = new StringBuilder();
                hay.append(h.applicationCode()).append(' ')
                        .append(h.applicantName()).append(' ')
                        .append(h.applicantPhone()).append(' ')
                        .append(h.aiAccountEmail()).append(' ')
                        .append(h.applicantNote() == null ? "" : h.applicantNote()).append(' ')
                        .append(h.startMonth()).append(' ');
                for (ApplicationItemDto it : items) {
                    hay.append(it.vendorName()).append(' ').append(it.planName()).append(' ');
                }
                if (!hay.toString().toLowerCase(Locale.ROOT).contains(q)) {
                    continue;
                }
            }
            filtered.add(new ApplicationDetail(
                    h.id(), h.applicationCode(), h.applicantName(), h.applicantPhone(), h.aiAccountEmail(), h.applicantNote(), h.startMonth(),
                    h.fxRateKrw(), h.fxSource(), h.fxIsLive(), h.fxFetchedAt(),
                    h.totalUsd(), h.totalKrw(), h.applicationStatus(), h.adminMemo(),
                    h.createdAt(), h.updatedAt(), items
            ));
        }

        return new AdminApplicationListResponse(
                new AdminSummary(totalAll, pendingCount, activeOrDoneCount, totalKrwAll),
                filtered
        );
    }

    @Transactional
    public ApplicationDetail updateForAdmin(long id, String newStatus, String adminMemo) {
        String status = trimToEmpty(newStatus).toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(status)) {
            throw new IllegalArgumentException("허용되지 않은 상태 값입니다: " + status);
        }
        String memo = adminMemo == null ? null : adminMemo.trim();
        int updated = jdbc.sql("""
                UPDATE ai_account_application
                SET application_status = :status,
                    admin_memo = :memo,
                    updated_at = NOW()
                WHERE ai_account_application_id = :id
                """)
                .param("status", status)
                .param("memo", memo)
                .param("id", id)
                .update();

        if (updated == 0) {
            throw new NoSuchElementException("신청 내역을 찾을 수 없습니다.");
        }
        return listForAdmin("ALL", "").applications().stream()
                .filter(a -> a.id() == id)
                .findFirst()
                .orElseThrow(() -> new NoSuchElementException("신청 내역을 찾을 수 없습니다."));
    }

    private VendorPlan resolveVendorPlan(String vendorCode, String cycle) {
        if (!"MONTHLY".equals(cycle) && !"YEARLY".equals(cycle)) {
            throw new IllegalArgumentException("요금 주기는 MONTHLY 또는 YEARLY만 허용됩니다.");
        }
        return switch (vendorCode) {
            case "ANTHROPIC" -> "MONTHLY".equals(cycle)
                    ? new VendorPlan("Anthropic", "Claude Team", "Claude Team · Standard (월간)", new BigDecimal("8.00"))
                    : new VendorPlan("Anthropic", "Claude Team", "Claude Team · Standard (연간)", new BigDecimal("96.00"));
            case "OPENAI" -> "MONTHLY".equals(cycle)
                    ? new VendorPlan("OpenAI", "ChatGPT Business", "ChatGPT Business · Standard (월간)", new BigDecimal("10.00"))
                    : new VendorPlan("OpenAI", "ChatGPT Business", "ChatGPT Business · Standard (연간)", new BigDecimal("96.00"));
            default -> throw new IllegalArgumentException("지원하지 않는 벤더사입니다: " + vendorCode);
        };
    }

    private String generateApplicationCode(YearMonth month) {
        String ym = String.format("%04d%02d", month.getYear(), month.getMonthValue());
        String suffix = String.format("%04d", new Random().nextInt(10000));
        Long seq = jdbc.sql("SELECT COUNT(*) + 1 FROM ai_account_application WHERE start_month = :m")
                .param("m", month.toString())
                .query(Long.class)
                .single();
        String candidate = String.format("AI-%s-%04d", ym, seq);
        Integer exists = jdbc.sql("SELECT COUNT(*) FROM ai_account_application WHERE application_code = :c")
                .param("c", candidate)
                .query(Integer.class)
                .single();
        return (exists != null && exists > 0) ? ("AI-" + ym + "-" + suffix) : candidate;
    }

    private static int ceilTo100Krw(BigDecimal rawKrw) {
        if (rawKrw == null || rawKrw.compareTo(BigDecimal.ZERO) <= 0) {
            return 100;
        }
        return rawKrw.divide(BigDecimal.valueOf(100), 0, RoundingMode.CEILING)
                .multiply(BigDecimal.valueOf(100))
                .intValueExact();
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

    private record VendorPlan(String vendorName, String productName, String planName, BigDecimal unitUsd) {}

    private record ComputedItem(
            String vendorCode, String vendorName, String productName, String planName,
            String billingCycle, BigDecimal unitUsd, int amountKrw,
            LocalDate usageStartDate, LocalDate usageEndDate
    ) {}

    private record ApplicationHeaderRow(
            long id, String applicationCode, String applicantName, String applicantPhone,
            String aiAccountEmail, String applicantNote, String startMonth, BigDecimal fxRateKrw, String fxSource, boolean fxIsLive,
            Instant fxFetchedAt, BigDecimal totalUsd, int totalKrw, String applicationStatus,
            String adminMemo, Instant createdAt, Instant updatedAt
    ) {}

    public record CreateApplicationCommand(
            String applicantName,
            String applicantPhone,
            String aiAccountEmail,
            String applicantNote,
            String startMonth,
            List<ItemCommand> items
    ) {}

    public record ItemCommand(String vendorCode, String billingCycle) {}

    public record ApplicationItemDto(
            long id, String vendorCode, String vendorName, String productName,
            String planName, String billingCycle, BigDecimal unitUsd, int amountKrw,
            String usageStartDate, String usageEndDate
    ) {}

    public record ApplicationDetail(
            long id, String applicationCode, String applicantName, String applicantPhone,
            String aiAccountEmail, String applicantNote, String startMonth, BigDecimal fxRateKrw, String fxSource, boolean fxIsLive,
            Instant fxFetchedAt, BigDecimal totalUsd, int totalKrw, String applicationStatus,
            String adminMemo, Instant createdAt, Instant updatedAt,
            List<ApplicationItemDto> items
    ) {}

    public record AdminSummary(long totalCount, long pendingCount, long activeOrDoneCount, long totalKrw) {}

    public record AdminApplicationListResponse(AdminSummary summary, List<ApplicationDetail> applications) {}
}
