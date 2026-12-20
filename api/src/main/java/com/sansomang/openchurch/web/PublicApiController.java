package com.sansomang.openchurch.web;

import com.sansomang.openchurch.service.AiApplicationService;
import com.sansomang.openchurch.service.ExchangeRateService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class PublicApiController {
    private final ExchangeRateService exchangeRateService;
    private final AiApplicationService aiApplicationService;

    public PublicApiController(ExchangeRateService exchangeRateService, AiApplicationService aiApplicationService) {
        this.exchangeRateService = exchangeRateService;
        this.aiApplicationService = aiApplicationService;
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
    public ResponseEntity<AiApplicationService.ApplicationDetail> createAiApplication(
            @RequestBody AiApplicationService.CreateApplicationCommand request) {
        AiApplicationService.ApplicationDetail saved = aiApplicationService.createApplication(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }
}
