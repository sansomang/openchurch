package com.sansomang.openchurch.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Map;

@Service
public class ExchangeRateService {
    private static final Logger log = LoggerFactory.getLogger(ExchangeRateService.class);
    public static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final RestClient restClient;
    private final BigDecimal fallbackRate;
    private final long cacheMinutes;

    private volatile CachedRate cached;

    public ExchangeRateService(
            @Value("${openchurch.fx.fallback-rate:1400.00}") BigDecimal fallbackRate,
            @Value("${openchurch.fx.cache-minutes:10}") long cacheMinutes) {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(4))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(5));
        this.restClient = RestClient.builder().requestFactory(factory).build();
        this.fallbackRate = fallbackRate.setScale(2, RoundingMode.HALF_UP);
        this.cacheMinutes = cacheMinutes;
    }

    public ExchangeRateSnapshot getUsdToKrw(boolean forceRefresh) {
        Instant now = Instant.now();
        CachedRate current = this.cached;
        if (!forceRefresh && current != null && current.expiresAt().isAfter(now)) {
            return withCurrentMonth(current.snapshot());
        }
        synchronized (this) {
            current = this.cached;
            if (!forceRefresh && current != null && current.expiresAt().isAfter(now)) {
                return withCurrentMonth(current.snapshot());
            }
            ExchangeRateSnapshot fetched = fetchLiveOrFallback(now);
            long ttlMinutes = fetched.live() ? cacheMinutes : 2;
            this.cached = new CachedRate(fetched, now.plus(Duration.ofMinutes(ttlMinutes)));
            return withCurrentMonth(fetched);
        }
    }

    private ExchangeRateSnapshot withCurrentMonth(ExchangeRateSnapshot base) {
        LocalDate today = LocalDate.now(KST);
        YearMonth current = YearMonth.from(today);
        YearMonth next = current.plusMonths(1);
        boolean midMonthAllowed = !today.equals(current.atEndOfMonth());
        YearMonth minStart = midMonthAllowed ? current : next;
        return new ExchangeRateSnapshot(
                base.usdToKrw(),
                base.source(),
                base.live(),
                base.fetchedAt(),
                today.toString(),
                current.toString(),
                next.toString(),
                minStart.toString(),
                midMonthAllowed
        );
    }

    @SuppressWarnings("unchecked")
    private ExchangeRateSnapshot fetchLiveOrFallback(Instant now) {
        LocalDate today = LocalDate.now(KST);
        YearMonth current = YearMonth.from(today);
        YearMonth next = current.plusMonths(1);
        boolean midMonthAllowed = !today.equals(current.atEndOfMonth());
        String todayStr = today.toString();
        String currentStr = current.toString();
        String nextStr = next.toString();
        String minStartStr = (midMonthAllowed ? current : next).toString();
        // 1. Primary: ExchangeRate-API Open Access (USD -> KRW)
        try {
            Map<String, Object> body = restClient.get()
                    .uri("https://open.er-api.com/v6/latest/USD")
                    .retrieve()
                    .body(Map.class);
            if (body != null && body.get("rates") instanceof Map<?, ?> rates && rates.get("KRW") != null) {
                BigDecimal rate = toScaledRate(rates.get("KRW"));
                if (rate != null) {
                    return new ExchangeRateSnapshot(rate, "ExchangeRate-API (실시간 USD/KRW)", true, now, todayStr, currentStr, nextStr, minStartStr, midMonthAllowed);
                }
            }
        } catch (Exception ex) {
            log.warn("Primary FX provider (open.er-api.com) failed: {}", ex.getMessage());
        }

        // 2. Secondary: Frankfurter (ECB reference rate USD -> KRW)
        try {
            Map<String, Object> body = restClient.get()
                    .uri("https://api.frankfurter.app/latest?from=USD&to=KRW")
                    .retrieve()
                    .body(Map.class);
            if (body != null && body.get("rates") instanceof Map<?, ?> rates && rates.get("KRW") != null) {
                BigDecimal rate = toScaledRate(rates.get("KRW"));
                if (rate != null) {
                    return new ExchangeRateSnapshot(rate, "Frankfurter ECB (실시간 USD/KRW)", true, now, todayStr, currentStr, nextStr, minStartStr, midMonthAllowed);
                }
            }
        } catch (Exception ex) {
            log.warn("Secondary FX provider (frankfurter.app) failed: {}", ex.getMessage());
        }

        // 3. Fallback when offline
        log.warn("All live FX providers failed; using fallback rate {}", fallbackRate);
        return new ExchangeRateSnapshot(fallbackRate, "참고 환율 (실시간 조회 지연 시 기본값)", false, now, todayStr, currentStr, nextStr, minStartStr, midMonthAllowed);
    }

    private BigDecimal toScaledRate(Object raw) {
        try {
            BigDecimal val = new BigDecimal(String.valueOf(raw)).setScale(2, RoundingMode.HALF_UP);
            if (val.compareTo(BigDecimal.valueOf(500)) > 0 && val.compareTo(BigDecimal.valueOf(5000)) < 0) {
                return val;
            }
        } catch (NumberFormatException ignored) {
        }
        return null;
    }

    private record CachedRate(ExchangeRateSnapshot snapshot, Instant expiresAt) {}

    public record ExchangeRateSnapshot(
            BigDecimal usdToKrw,
            String source,
            boolean live,
            Instant fetchedAt,
            String today,
            String currentYearMonth,
            String nextYearMonth,
            String minStartMonth,
            boolean midMonthAllowed
    ) {}
}
