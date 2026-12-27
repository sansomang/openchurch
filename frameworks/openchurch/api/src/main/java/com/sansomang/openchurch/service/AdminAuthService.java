package com.sansomang.openchurch.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

@Service
public class AdminAuthService implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(AdminAuthService.class);
    public static final String SESSION_COOKIE_NAME = "OPENCHURCH_ADMIN_SESSION";

    private final JdbcClient jdbc;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final SecureRandom secureRandom = new SecureRandom();

    private final String bootstrapUsername;
    private final String bootstrapPassword;
    private final String bootstrapDisplayName;
    private final long sessionHours;
    private final boolean cookieSecure;

    public AdminAuthService(
            JdbcClient jdbc,
            @Value("${openchurch.admin.username:admin}") String bootstrapUsername,
            @Value("${openchurch.admin.password}") String bootstrapPassword,
            @Value("${openchurch.admin.display-name:예시교회 관리자}") String bootstrapDisplayName,
            @Value("${openchurch.admin.session-hours:12}") long sessionHours,
            @Value("${openchurch.admin.cookie-secure:false}") boolean cookieSecure) {
        this.jdbc = jdbc;
        this.bootstrapUsername = bootstrapUsername.trim();
        if (bootstrapPassword == null || bootstrapPassword.isBlank()) {
            throw new IllegalArgumentException("An explicit administrator bootstrap password is required");
        }
        this.bootstrapPassword = bootstrapPassword;
        this.bootstrapDisplayName = bootstrapDisplayName.trim();
        this.sessionHours = sessionHours;
        this.cookieSecure = cookieSecure;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Optional<String> existingHash = jdbc.sql("SELECT password_hash FROM admin_user WHERE username = :u")
                .param("u", bootstrapUsername)
                .query(String.class)
                .optional();
        if (existingHash.isEmpty()) {
            String hash = passwordEncoder.encode(bootstrapPassword);
            jdbc.sql("""
                    INSERT INTO admin_user (username, password_hash, display_name, role_code, is_active)
                    VALUES (:u, :h, :d, 'ADMIN', TRUE)
                    """)
                    .param("u", bootstrapUsername)
                    .param("h", hash)
                    .param("d", bootstrapDisplayName)
                    .update();
            log.info("Bootstrapped initial OpenChurch admin user '{}'", bootstrapUsername);
        } else if (!passwordEncoder.matches(bootstrapPassword, existingHash.get())) {
            String hash = passwordEncoder.encode(bootstrapPassword);
            jdbc.sql("""
                    UPDATE admin_user
                    SET password_hash = :h,
                        display_name = :d,
                        is_active = TRUE,
                        updated_at = NOW()
                    WHERE username = :u
                    """)
                    .param("h", hash)
                    .param("d", bootstrapDisplayName)
                    .param("u", bootstrapUsername)
                    .update();
            jdbc.sql("""
                    DELETE FROM admin_session
                    WHERE admin_user_id = (SELECT admin_user_id FROM admin_user WHERE username = :u)
                    """)
                    .param("u", bootstrapUsername)
                    .update();
            log.info("Synchronized OpenChurch admin password for user '{}'", bootstrapUsername);
        }
    }

    @Transactional
    public Optional<LoginResult> login(String username, String password) {
        if (username == null || password == null || username.isBlank() || password.isBlank()) {
            return Optional.empty();
        }
        Optional<AdminRow> userOpt = jdbc.sql("""
                SELECT admin_user_id, username, password_hash, display_name, role_code
                FROM admin_user
                WHERE username = :u AND is_active = TRUE AND role_code = 'ADMIN'
                """)
                .param("u", username.trim())
                .query((rs, rowNum) -> new AdminRow(
                        rs.getLong("admin_user_id"),
                        rs.getString("username"),
                        rs.getString("password_hash"),
                        rs.getString("display_name"),
                        rs.getString("role_code")
                ))
                .optional();

        if (userOpt.isEmpty()) {
            return Optional.empty();
        }
        AdminRow user = userOpt.get();
        if (!passwordEncoder.matches(password, user.passwordHash())) {
            return Optional.empty();
        }

        // Purge expired sessions
        jdbc.sql("DELETE FROM admin_session WHERE expires_at < NOW()").update();

        byte[] rawBytes = new byte[32];
        secureRandom.nextBytes(rawBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(rawBytes);
        String tokenHash = sha256Hex(rawToken);
        Instant expiresAt = Instant.now().plus(Duration.ofHours(sessionHours));

        jdbc.sql("""
                INSERT INTO admin_session (session_token_hash, admin_user_id, expires_at)
                VALUES (:hash, :uid, :exp)
                """)
                .param("hash", tokenHash)
                .param("uid", user.id())
                .param("exp", Timestamp.from(expiresAt))
                .update();

        return Optional.of(new LoginResult(
                rawToken,
                expiresAt,
                new AdminPrincipal(user.id(), user.username(), user.displayName(), user.roleCode())
        ));
    }

    public Optional<AdminPrincipal> authenticate(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return Optional.empty();
        }
        String hash = sha256Hex(rawToken);
        return jdbc.sql("""
                SELECT u.admin_user_id, u.username, u.display_name, u.role_code
                FROM admin_session s
                JOIN admin_user u ON u.admin_user_id = s.admin_user_id
                WHERE s.session_token_hash = :hash
                  AND s.expires_at > NOW()
                  AND u.is_active = TRUE
                  AND u.role_code = 'ADMIN'
                """)
                .param("hash", hash)
                .query((rs, rowNum) -> new AdminPrincipal(
                        rs.getLong("admin_user_id"),
                        rs.getString("username"),
                        rs.getString("display_name"),
                        rs.getString("role_code")
                ))
                .optional();
    }

    @Transactional
    public void logout(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return;
        }
        jdbc.sql("DELETE FROM admin_session WHERE session_token_hash = :hash")
                .param("hash", sha256Hex(rawToken))
                .update();
    }

    public boolean isCookieSecure() {
        return cookieSecure;
    }

    public long getSessionMaxAgeSeconds() {
        return sessionHours * 3600L;
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private record AdminRow(long id, String username, String passwordHash, String displayName, String roleCode) {}

    public record AdminPrincipal(long id, String username, String displayName, String roleCode) {}

    public record LoginResult(String rawToken, Instant expiresAt, AdminPrincipal principal) {}
}
