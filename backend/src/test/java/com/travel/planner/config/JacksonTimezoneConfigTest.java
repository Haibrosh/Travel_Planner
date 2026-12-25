package com.travel.planner.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.converter.json.Jackson2ObjectMapperBuilder;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;

class JacksonTimezoneConfigTest {

    private ObjectMapper createConfiguredMapper() {
        JacksonTimezoneConfig config = new JacksonTimezoneConfig();
        Jackson2ObjectMapperBuilder builder = new Jackson2ObjectMapperBuilder();
        config.utcLocalDateTimeJacksonCustomizer().customize(builder);
        return builder.build();
    }

    @Test
    @DisplayName("Serialize LocalDateTime ra ISO-8601 UTC có hậu tố 'Z'")
    void serializeLocalDateTime_appendsUtcZ() throws Exception {
        ObjectMapper mapper = createConfiguredMapper();
        LocalDateTime sample = LocalDateTime.of(2026, 12, 25, 12, 54, 0);

        String json = mapper.writeValueAsString(sample);
        assertThat(json).isEqualTo("\"2026-12-25T12:54:00Z\"");
    }

    @Test
    @DisplayName("Deserialize được cả chuỗi có +07:00, có Z và không có offset về UTC")
    void deserializeLocalDateTime_handlesOffsetAndNaiveStrings() throws Exception {
        ObjectMapper mapper = createConfiguredMapper();

        LocalDateTime fromVnOffset = mapper.readValue("\"2026-12-25T19:54:00+07:00\"", LocalDateTime.class);
        LocalDateTime fromUtcZ = mapper.readValue("\"2026-12-25T12:54:00Z\"", LocalDateTime.class);
        LocalDateTime fromNaive = mapper.readValue("\"2026-12-25T12:54:00\"", LocalDateTime.class);

        LocalDateTime expected = LocalDateTime.of(2026, 12, 25, 12, 54, 0);
        assertThat(fromVnOffset).isEqualTo(expected);
        assertThat(fromUtcZ).isEqualTo(expected);
        assertThat(fromNaive).isEqualTo(expected);
    }
}
