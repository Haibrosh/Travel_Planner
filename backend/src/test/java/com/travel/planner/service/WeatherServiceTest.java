package com.travel.planner.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.travel.planner.dto.WeatherForecastResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class WeatherServiceTest {

    private HttpServer mockServer;
    private AtomicInteger upstreamHits;
    private AtomicReference<String> lastRawQuery;
    private String mockBaseUrl;

    private static final String SAMPLE_OPEN_METEO_JSON = """
            {
              "daily": {
                "time": ["2026-12-26", "2026-12-27"],
                "weather_code": [1, 63],
                "temperature_2m_max": [28.4, 24.1],
                "temperature_2m_min": [21.2, 19.8],
                "precipitation_probability_max": [15, 78]
              },
              "hourly": {
                "time": [
                  "2026-12-26T08:00",
                  "2026-12-26T14:00",
                  "2026-12-27T09:00"
                ],
                "temperature_2m": [24.5, 28.2, 21.6],
                "precipitation_probability": [10, 15, 75],
                "weather_code": [1, 2, 63],
                "wind_speed_10m": [11.2, 14.0, 18.5]
              }
            }
            """;

    @BeforeEach
    void setUp() throws Exception {
        upstreamHits = new AtomicInteger(0);
        lastRawQuery = new AtomicReference<>("");
        mockServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockServer.createContext("/v1/forecast", exchange -> {
            upstreamHits.incrementAndGet();
            lastRawQuery.set(exchange.getRequestURI().getRawQuery());
            byte[] bytes = SAMPLE_OPEN_METEO_JSON.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        mockServer.start();
        mockBaseUrl = "http://127.0.0.1:" + mockServer.getAddress().getPort();
    }

    @AfterEach
    void tearDown() {
        if (mockServer != null) {
            mockServer.stop(0);
        }
    }

    @Test
    void getForecastParsesDailyAndHourlyAndCachesAcrossDatesInSameGridCell() {
        Clock fixedClock = Clock.fixed(
                Instant.parse("2026-12-26T03:00:00Z"),
                ZoneId.of("Asia/Ho_Chi_Minh")
        );
        WeatherService service = new WeatherService(
                RestClient.create(),
                new ObjectMapper(),
                mockBaseUrl,
                180 * 60_000L,
                100,
                fixedClock
        );

        WeatherForecastResponse day1 = service.getForecast(16.0544, 108.2022, "2026-12-26");
        assertTrue(day1.isAvailable());
        assertEquals(WeatherService.REASON_OK, day1.getReason());
        assertEquals("PARTLY_CLOUDY", day1.getDaily().getConditionType());
        assertEquals(28.4, day1.getDaily().getTempMaxC());
        assertEquals(2, day1.getHourly().size());
        assertEquals(8, day1.getHourly().get(0).getHour());
        assertEquals(24.5, day1.getHourly().get(0).getTempC());
        assertTrue(lastRawQuery.get().contains("timezone=Asia%2FHo_Chi_Minh"),
                "URI must preserve single-encoded timezone=Asia%2FHo_Chi_Minh without double-encoding %252F");

        // Nearby place within ~300m rounds to same (16.05, 108.20) cell and next day reuses cached 16-day payload!
        WeatherForecastResponse day2 = service.getForecast(16.0512, 108.2041, "2026-12-27");
        assertTrue(day2.isAvailable());
        assertEquals("RAIN", day2.getDaily().getConditionType());
        assertEquals(78, day2.getDaily().getMaxPrecipitationProbability());
        assertEquals(1, day2.getHourly().size());
        assertEquals(1, upstreamHits.get(), "Second day in same 0.01-deg cell must hit memory cache without calling Open-Meteo again");
    }

    @Test
    void getForecastHandlesOutOfRangeFutureAndPastDatesWithoutCallingUpstream() {
        Clock fixedClock = Clock.fixed(
                Instant.parse("2026-12-26T03:00:00Z"),
                ZoneId.of("Asia/Ho_Chi_Minh")
        );
        WeatherService service = new WeatherService(
                RestClient.create(),
                new ObjectMapper(),
                mockBaseUrl,
                60_000L,
                50,
                fixedClock
        );

        WeatherForecastResponse tooFar = service.getForecast(11.9404, 108.4583, "2027-02-15");
        assertFalse(tooFar.isAvailable());
        assertEquals(WeatherService.REASON_OUT_OF_RANGE_FUTURE, tooFar.getReason());

        WeatherForecastResponse past = service.getForecast(11.9404, 108.4583, "2026-12-10");
        assertFalse(past.isAvailable());
        assertEquals(WeatherService.REASON_PAST_DATE, past.getReason());

        assertEquals(0, upstreamHits.get());
    }
}
