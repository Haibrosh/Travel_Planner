package com.travel.planner.config;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.IOException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/**
 * Chuẩn hóa serialize/deserialize {@link LocalDateTime} theo chuẩn ISO-8601 UTC (có hậu tố 'Z').
 * Vì DB lưu TIMESTAMPTZ và JVM cố định UTC, mọi mốc thời gian trả ra JSON sẽ mang rõ 'Z'
 * để trình duyệt tự quy đổi chính xác sang múi giờ địa phương (VD: Asia/Ho_Chi_Minh UTC+7).
 */
@Configuration
public class JacksonTimezoneConfig {

    @Bean
    public Jackson2ObjectMapperBuilderCustomizer utcLocalDateTimeJacksonCustomizer() {
        return builder -> {
            builder.serializerByType(LocalDateTime.class, new UtcLocalDateTimeSerializer());
            builder.deserializerByType(LocalDateTime.class, new UtcLocalDateTimeDeserializer());
        };
    }

    static class UtcLocalDateTimeSerializer extends JsonSerializer<LocalDateTime> {
        @Override
        public void serialize(LocalDateTime value, JsonGenerator gen, SerializerProvider serializers)
                throws IOException {
            if (value == null) {
                gen.writeNull();
                return;
            }
            String formatted = value.atOffset(ZoneOffset.UTC).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
            gen.writeString(formatted);
        }
    }

    static class UtcLocalDateTimeDeserializer extends JsonDeserializer<LocalDateTime> {
        @Override
        public LocalDateTime deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
            String raw = p.getText();
            if (raw == null || raw.isBlank()) {
                return null;
            }
            String trimmed = raw.trim();
            try {
                return OffsetDateTime.parse(trimmed).withOffsetSameInstant(ZoneOffset.UTC).toLocalDateTime();
            } catch (DateTimeParseException ignored) {
                // Thử parse tiếp dạng Instant hoặc LocalDateTime không có offset
            }
            try {
                return LocalDateTime.ofInstant(Instant.parse(trimmed), ZoneOffset.UTC);
            } catch (DateTimeParseException ignored) {
                return LocalDateTime.parse(trimmed, DateTimeFormatter.ISO_LOCAL_DATE_TIME);
            }
        }
    }
}
