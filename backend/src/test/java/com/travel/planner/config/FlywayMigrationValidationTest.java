package com.travel.planner.config;

import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Kiểm tra toàn bộ file Flyway migration trong classpath:db/migration không bị trùng version
 * và đảm bảo migration tạo bảng app.trip_notifications hợp lệ.
 */
class FlywayMigrationValidationTest {

    private static final Pattern VERSIONED_FILE_PATTERN = Pattern.compile("^V(\\d+)__(.+)\\.sql$");

    @Test
    @DisplayName("Flyway migrations không trùng lặp version và có V15 + V16 hợp lệ")
    void flywayMigrations_haveUniqueVersionsAndNotificationTable() throws Exception {
        PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
        Resource[] resources = resolver.getResources("classpath*:db/migration/V*.sql");

        assertThat(resources).isNotEmpty();

        Map<MigrationVersion, String> seenVersions = new HashMap<>();
        String v16Sql = null;

        for (Resource resource : resources) {
            String filename = resource.getFilename();
            assertThat(filename).isNotNull();

            Matcher matcher = VERSIONED_FILE_PATTERN.matcher(filename);
            assertThat(matcher.matches())
                    .as("Tên file migration '%s' phải đúng chuẩn V<version>__<description>.sql", filename)
                    .isTrue();

            MigrationVersion version = MigrationVersion.fromVersion(matcher.group(1));
            String previousFile = seenVersions.putIfAbsent(version, filename);
            assertThat(previousFile)
                    .as("Trùng Flyway version %s giữa '%s' và '%s'", version, previousFile, filename)
                    .isNull();

            if ("16".equals(matcher.group(1))) {
                v16Sql = new String(resource.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            }
        }

        assertThat(seenVersions).containsKey(MigrationVersion.fromVersion("15"));
        assertThat(seenVersions).containsKey(MigrationVersion.fromVersion("16"));
        assertThat(v16Sql).isNotNull();
        assertThat(v16Sql)
                .contains("app.trip_notifications")
                .contains("id")
                .contains("trip_id")
                .contains("recipient_id")
                .contains("actor_id")
                .contains("type")
                .contains("message")
                .contains("is_read")
                .contains("created_at")
                .contains("REFERENCES app.trips(trip_id)")
                .contains("REFERENCES app.users(user_id)");
    }
}
