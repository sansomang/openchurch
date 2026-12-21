package com.sansomang.openchurch.web;

import com.sansomang.openchurch.service.ExchangeRateService;
import com.sansomang.openchurch.service.VolunteerApplicationService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class PublicApiController {
    private final ExchangeRateService exchangeRateService;
    private final VolunteerApplicationService volunteerApplicationService;

    public PublicApiController(
            ExchangeRateService exchangeRateService,
            VolunteerApplicationService volunteerApplicationService) {
        this.exchangeRateService = exchangeRateService;
        this.volunteerApplicationService = volunteerApplicationService;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("status", "ok", "service", "openchurch-api", "timestamp", Instant.now().toString());
    }

    @GetMapping("/exchange-rate")
    public ExchangeRateService.ExchangeRateSnapshot exchangeRate(
            @RequestParam(name = "refresh", defaultValue = "false") boolean refresh) {
        return exchangeRateService.getUsdToKrw(refresh);
    }

    @PostMapping("/ai-applications")
    public ResponseEntity<Map<String, String>> rejectAiApplication() {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("code", "AI_APPLICATIONS_CLOSED", "message", "현재 AI 계정 신청을 받지 않습니다."));
    }

    @GetMapping("/volunteer-applications/role-counts")
    public VolunteerApplicationService.RoleCountsResponse volunteerRoleCounts() {
        return volunteerApplicationService.getRoleCounts();
    }

    @PostMapping("/volunteer-applications")
    public ResponseEntity<VolunteerApplicationService.CreateVolunteerResponse> createVolunteerApplication(
            @RequestBody VolunteerApplicationService.CreateVolunteerCommand request) {
        VolunteerApplicationService.CreateVolunteerResponse saved = volunteerApplicationService.createApplication(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }
}
