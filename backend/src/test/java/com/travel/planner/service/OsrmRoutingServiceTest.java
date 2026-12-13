package com.travel.planner.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.planner.dto.RouteCoordinateDto;
import com.travel.planner.util.RouteOptimizer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.net.SocketTimeoutException;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class OsrmRoutingServiceTest {

    private MockRestServiceServer server;
    private OsrmRoutingService osrmRoutingService;

    private static final String OSRM_OK_BODY = """
            {
              "code": "Ok",
              "routes": [
                {
                  "distance": 4520.0,
                  "duration": 630.0,
                  "geometry": {
                    "type": "LineString",
                    "coordinates": [
                      [108.2022, 16.0544],
                      [108.2150, 16.0580],
                      [108.2270, 16.0611]
                    ]
                  },
                  "legs": [
                    {
                      "distance": 2100.0,
                      "duration": 300.0,
                      "summary": "Đường Nguyễn Văn Linh",
                      "steps": [
                        {
                          "geometry": {
                            "coordinates": [
                              [108.2022, 16.0544],
                              [108.2150, 16.0580]
                            ]
                          }
                        }
                      ]
                    },
                    {
                      "distance": 2420.0,
                      "duration": 330.0,
                      "summary": "Cầu Rồng",
                      "steps": [
                        {
                          "geometry": {
                            "coordinates": [
                              [108.2150, 16.0580],
                              [108.2270, 16.0611]
                            ]
                          }
                        }
                      ]
                    }
                  ]
                }
              ]
            }
            """;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        osrmRoutingService = new OsrmRoutingService(
                builder.build(),
                new ObjectMapper(),
                "https://router.project-osrm.org",
                "driving",
                30 * 60_000L,
                500
        );
    }

    @Test
    @DisplayName("1. Gọi OSRM thành công -> parse roadGeometry, realDistanceKm, durationMinutes và summary từng chặng")
    void getRoute_osrmSuccess_parsesGeometryAndLegs() {
        List<RouteOptimizer.Coordinate> coords = List.of(
                new RouteOptimizer.Coordinate(16.0544, 108.2022),
                new RouteOptimizer.Coordinate(16.0580, 108.2150),
                new RouteOptimizer.Coordinate(16.0611, 108.2270)
        );

        server.expect(once(), requestTo(allOf(
                        containsString("https://router.project-osrm.org/route/v1/driving/"),
                        containsString("108.202200,16.054400;108.215000,16.058000;108.227000,16.061100"),
                        containsString("overview=full"),
                        containsString("geometries=geojson"),
                        containsString("steps=true"))))
                .andRespond(withSuccess(OSRM_OK_BODY, MediaType.APPLICATION_JSON));

        OsrmRoutingService.RouteResult result = osrmRoutingService.getRoute(coords);

        server.verify();
        assertThat(result.fallbackUsed()).isFalse();
        assertThat(result.routingSource()).isEqualTo(OsrmRoutingService.SOURCE_OSRM);
        assertThat(result.realDistanceKm()).isEqualTo(4.52);
        assertThat(result.durationMinutes()).isEqualTo(10.5);
        assertThat(result.roadGeometry())
                .extracting(RouteCoordinateDto::getLatitude, RouteCoordinateDto::getLongitude)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple(16.0544, 108.2022),
                        org.assertj.core.groups.Tuple.tuple(16.0580, 108.2150),
                        org.assertj.core.groups.Tuple.tuple(16.0611, 108.2270)
                );

        assertThat(result.legs()).hasSize(2);
        assertThat(result.legs().get(0).realDistanceKm()).isEqualTo(2.1);
        assertThat(result.legs().get(0).durationMinutes()).isEqualTo(5.0);
        assertThat(result.legs().get(0).summary()).isEqualTo("Đường Nguyễn Văn Linh");
        assertThat(result.legs().get(0).roadGeometry()).hasSize(2);

        assertThat(result.legs().get(1).realDistanceKm()).isEqualTo(2.42);
        assertThat(result.legs().get(1).durationMinutes()).isEqualTo(5.5);
        assertThat(result.legs().get(1).summary()).isEqualTo("Cầu Rồng");
    }

    @Test
    @DisplayName("2. Cache hit theo tọa độ -> gọi lần 2 không phát thêm HTTP request tới OSRM")
    void getRoute_cacheHit_skipsSecondHttpCall() {
        List<RouteOptimizer.Coordinate> first = List.of(
                new RouteOptimizer.Coordinate(16.054401, 108.202201),
                new RouteOptimizer.Coordinate(16.058001, 108.215001),
                new RouteOptimizer.Coordinate(16.061101, 108.227001)
        );
        // Lệch dưới 1m (làm tròn 5 chữ số thập phân vẫn trùng key)
        List<RouteOptimizer.Coordinate> second = List.of(
                new RouteOptimizer.Coordinate(16.054404, 108.202204),
                new RouteOptimizer.Coordinate(16.058004, 108.215004),
                new RouteOptimizer.Coordinate(16.061104, 108.227004)
        );

        server.expect(once(), requestTo(containsString("/route/v1/driving/")))
                .andRespond(withSuccess(OSRM_OK_BODY, MediaType.APPLICATION_JSON));

        OsrmRoutingService.RouteResult res1 = osrmRoutingService.getRoute(first);
        OsrmRoutingService.RouteResult res2 = osrmRoutingService.getRoute(second);

        server.verify();
        assertThat(res2).isEqualTo(res1);
        assertThat(res2.fallbackUsed()).isFalse();
    }

    @Test
    @DisplayName("3. OSRM lỗi HTTP 500 hoặc timeout -> fallback đường thẳng và KHÔNG lưu fallback vào cache")
    void getRoute_osrmFailureAndTimeout_fallsBackWithoutCaching() {
        List<RouteOptimizer.Coordinate> coords = List.of(
                new RouteOptimizer.Coordinate(16.0544, 108.2022),
                new RouteOptimizer.Coordinate(16.0580, 108.2150),
                new RouteOptimizer.Coordinate(16.0611, 108.2270)
        );

        // Lần 1: HTTP 500
        server.expect(once(), requestTo(containsString("/route/v1/driving/")))
                .andRespond(withServerError());

        OsrmRoutingService.RouteResult fallback1 = osrmRoutingService.getRoute(coords);
        assertThat(fallback1.fallbackUsed()).isTrue();
        assertThat(fallback1.routingSource()).isEqualTo(OsrmRoutingService.SOURCE_FALLBACK);
        assertThat(fallback1.realDistanceKm()).isGreaterThan(0.0);
        assertThat(fallback1.durationMinutes()).isGreaterThan(0.0);
        assertThat(fallback1.roadGeometry()).hasSize(3);
        assertThat(fallback1.legs()).hasSize(2);
        assertThat(fallback1.legs().get(0).summary()).isNull();

        // Lần 2: Timeout
        server.reset();
        server.expect(once(), requestTo(containsString("/route/v1/driving/")))
                .andRespond(request -> {
                    throw new ResourceAccessException("Read timed out", new SocketTimeoutException("Read timed out"));
                });

        OsrmRoutingService.RouteResult fallback2 = osrmRoutingService.getRoute(coords);
        assertThat(fallback2.fallbackUsed()).isTrue();
        assertThat(fallback2.routingSource()).isEqualTo(OsrmRoutingService.SOURCE_FALLBACK);

        // Lần 3: OSRM phục hồi -> không bị kẹt cache fallback, trả về OSRM thật
        server.reset();
        server.expect(once(), requestTo(containsString("/route/v1/driving/")))
                .andRespond(withSuccess(OSRM_OK_BODY, MediaType.APPLICATION_JSON));

        OsrmRoutingService.RouteResult recovered = osrmRoutingService.getRoute(coords);
        server.verify();
        assertThat(recovered.fallbackUsed()).isFalse();
        assertThat(recovered.routingSource()).isEqualTo(OsrmRoutingService.SOURCE_OSRM);
    }

    @Test
    @DisplayName("4. 0 hoặc 1 điểm dừng / tọa độ không hợp lệ -> xử lý an toàn không ném exception")
    void getRoute_emptySingleAndInvalidCoordinates_handlesSafely() {
        OsrmRoutingService.RouteResult empty = osrmRoutingService.getRoute(List.of());
        assertThat(empty.routingSource()).isEqualTo(OsrmRoutingService.SOURCE_NONE);
        assertThat(empty.roadGeometry()).isEmpty();
        assertThat(empty.legs()).isEmpty();

        OsrmRoutingService.RouteResult single = osrmRoutingService.getRoute(
                List.of(new RouteOptimizer.Coordinate(16.0544, 108.2022)));
        assertThat(single.routingSource()).isEqualTo(OsrmRoutingService.SOURCE_NONE);
        assertThat(single.roadGeometry()).hasSize(1);
        assertThat(single.legs()).isEmpty();

        OsrmRoutingService.RouteResult invalid = osrmRoutingService.getRoute(List.of(
                new RouteOptimizer.Coordinate(120.0, 108.2022),
                new RouteOptimizer.Coordinate(16.0611, 108.2270)
        ));
        assertThat(invalid.fallbackUsed()).isTrue();
        assertThat(invalid.routingSource()).isEqualTo(OsrmRoutingService.SOURCE_FALLBACK);
        assertThat(invalid.legs()).hasSize(1);
    }
}

