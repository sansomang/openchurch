package com.sansomang.openchurch.web;

import com.sansomang.openchurch.service.AdminAuthService;
import com.sansomang.openchurch.service.AdminBoardService;
import com.sansomang.openchurch.service.AiApplicationService;
import com.sansomang.openchurch.service.VolunteerApplicationService;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/admin")
public class AdminApiController {
    private final AdminAuthService authService;
    private final AiApplicationService aiApplicationService;
    private final AdminBoardService adminBoardService;
    private final VolunteerApplicationService volunteerApplicationService;

    public AdminApiController(
            AdminAuthService authService,
            AiApplicationService aiApplicationService,
            AdminBoardService adminBoardService,
            VolunteerApplicationService volunteerApplicationService) {
        this.authService = authService;
        this.aiApplicationService = aiApplicationService;
        this.adminBoardService = adminBoardService;
        this.volunteerApplicationService = volunteerApplicationService;
    }

    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest body) {
        if (body == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "아이디와 비밀번호를 입력해 주세요."));
        }
        return authService.login(body.username(), body.password())
                .<ResponseEntity<?>>map(result -> {
                    ResponseCookie cookie = ResponseCookie.from(AdminAuthService.SESSION_COOKIE_NAME, result.rawToken())
                            .httpOnly(true)
                            .secure(authService.isCookieSecure())
                            .sameSite("Lax")
                            .path("/")
                            .maxAge(authService.getSessionMaxAgeSeconds())
                            .build();
                    return ResponseEntity.ok()
                            .header(HttpHeaders.SET_COOKIE, cookie.toString())
                            .body(Map.of("admin", result.principal()));
                })
                .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("message", "아이디 또는 비밀번호가 올바르지 않습니다.")));
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<?> logout(HttpServletRequest request) {
        authService.logout(extractSessionCookie(request));
        ResponseCookie expired = ResponseCookie.from(AdminAuthService.SESSION_COOKIE_NAME, "")
                .httpOnly(true)
                .secure(authService.isCookieSecure())
                .sameSite("Lax")
                .path("/")
                .maxAge(0)
                .build();
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, expired.toString())
                .body(Map.of("ok", true));
    }

    @GetMapping("/auth/me")
    public ResponseEntity<?> me(HttpServletRequest request) {
        return authService.authenticate(extractSessionCookie(request))
                .<ResponseEntity<?>>map(principal -> ResponseEntity.ok(Map.of("admin", principal)))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("message", "관리자 로그인이 필요합니다.")));
    }

    @GetMapping("/ai-applications")
    public ResponseEntity<?> listApplications(
            HttpServletRequest request,
            @RequestParam(name = "status", required = false, defaultValue = "ALL") String status,
            @RequestParam(name = "q", required = false, defaultValue = "") String query) {
        if (authService.authenticate(extractSessionCookie(request)).isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "관리자 로그인이 필요합니다."));
        }
        return ResponseEntity.ok(aiApplicationService.listForAdmin(status, query));
    }

    @PatchMapping("/ai-applications/{id}")
    public ResponseEntity<?> updateApplication(
            HttpServletRequest request,
            @PathVariable("id") long id,
            @RequestBody UpdateApplicationRequest body) {
        if (authService.authenticate(extractSessionCookie(request)).isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "관리자 로그인이 필요합니다."));
        }
        if (body == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "변경할 정보를 입력해 주세요."));
        }
        return ResponseEntity.ok(aiApplicationService.updateForAdmin(id, body.status(), body.adminMemo()));
    }

    @GetMapping("/volunteer-applications")
    public ResponseEntity<?> listVolunteerApplications(
            HttpServletRequest request,
            @RequestParam(name = "status", required = false, defaultValue = "ALL") String status,
            @RequestParam(name = "role", required = false, defaultValue = "ALL") String role,
            @RequestParam(name = "q", required = false, defaultValue = "") String query) {
        if (authService.authenticate(extractSessionCookie(request)).isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "관리자 로그인이 필요합니다."));
        }
        return ResponseEntity.ok(volunteerApplicationService.listForAdmin(status, role, query));
    }

    @PatchMapping("/volunteer-applications/{id}")
    public ResponseEntity<?> updateVolunteerApplication(
            HttpServletRequest request,
            @PathVariable("id") long id,
            @RequestBody UpdateApplicationRequest body) {
        var principalOpt = authService.authenticate(extractSessionCookie(request));
        if (principalOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "관리자 로그인이 필요합니다."));
        }
        if (body == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "변경할 정보를 입력해 주세요."));
        }
        return ResponseEntity.ok(
                volunteerApplicationService.updateForAdmin(id, principalOpt.get(), body.status(), body.adminMemo())
        );
    }

    @GetMapping("/board/posts")
    public ResponseEntity<?> listBoardPosts(
            HttpServletRequest request,
            @RequestParam(name = "category", required = false, defaultValue = "ALL") String category,
            @RequestParam(name = "q", required = false, defaultValue = "") String query) {
        if (authService.authenticate(extractSessionCookie(request)).isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "관리자 로그인이 필요합니다."));
        }
        return ResponseEntity.ok(Map.of("posts", adminBoardService.listPosts(category, query)));
    }

    @GetMapping("/board/posts/{id}")
    public ResponseEntity<?> getBoardPost(HttpServletRequest request, @PathVariable("id") long id) {
        if (authService.authenticate(extractSessionCookie(request)).isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "관리자 로그인이 필요합니다."));
        }
        return ResponseEntity.ok(adminBoardService.getPost(id));
    }

    @PostMapping("/board/posts")
    public ResponseEntity<?> createBoardPost(
            HttpServletRequest request,
            @RequestBody AdminBoardService.SavePostCommand body) {
        var principalOpt = authService.authenticate(extractSessionCookie(request));
        if (principalOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "관리자 로그인이 필요합니다."));
        }
        var created = adminBoardService.createPost(principalOpt.get(), body);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/board/posts/{id}")
    public ResponseEntity<?> updateBoardPost(
            HttpServletRequest request,
            @PathVariable("id") long id,
            @RequestBody AdminBoardService.SavePostCommand body) {
        if (authService.authenticate(extractSessionCookie(request)).isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "관리자 로그인이 필요합니다."));
        }
        return ResponseEntity.ok(adminBoardService.updatePost(id, body));
    }

    @DeleteMapping("/board/posts/{id}")
    public ResponseEntity<?> deleteBoardPost(HttpServletRequest request, @PathVariable("id") long id) {
        if (authService.authenticate(extractSessionCookie(request)).isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "관리자 로그인이 필요합니다."));
        }
        adminBoardService.deletePost(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    private String extractSessionCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie c : cookies) {
            if (AdminAuthService.SESSION_COOKIE_NAME.equals(c.getName())) {
                return c.getValue();
            }
        }
        return null;
    }

    public record LoginRequest(String username, String password) {}

    public record UpdateApplicationRequest(String status, String adminMemo) {}
}
