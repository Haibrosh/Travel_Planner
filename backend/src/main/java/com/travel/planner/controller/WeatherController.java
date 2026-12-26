package com.travel.planner.controller;

import com.travel.planner.dto.WeatherForecastResponse;
import com.travel.planner.service.WeatherService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping({"/api/v1/weather", "/api/weather"})
@RequiredArgsConstructor
@Tag(name = "Weather", description = "Dự báo thời tiết theo tọa độ địa điểm và ngày/giờ tham quan (Open-Meteo)")
public class WeatherController {

    private final WeatherService weatherService;

    @GetMapping("/forecast")
    @Operation(
            summary = "Lấy dự báo thời tiết theo ngày và 24 khung giờ cho một tọa độ",
            description = "Hỗ trợ dự báo tối đa 16 ngày tới theo múi giờ Việt Nam (Asia/Ho_Chi_Minh), có cache 3 giờ theo lưới tọa độ 0.01 độ."
    )
    public ResponseEntity<WeatherForecastResponse> getForecast(
            @Parameter(description = "Vĩ độ địa điểm (-90 đến 90)", example = "16.0544")
            @RequestParam("lat") double latitude,
            @Parameter(description = "Kinh độ địa điểm (-180 đến 180)", example = "108.2022")
            @RequestParam("lng") double longitude,
            @Parameter(description = "Ngày tham quan (YYYY-MM-DD)", example = "2026-12-27")
            @RequestParam("date") String date
    ) {
        return ResponseEntity.ok(weatherService.getForecast(latitude, longitude, date));
    }
}
