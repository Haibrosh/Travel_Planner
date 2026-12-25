package com.travel.planner;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cache.annotation.EnableCaching;

import java.util.TimeZone;

@SpringBootApplication
@EnableCaching
public class TravelPlannerApplication {

    static {
        // Cố định múi giờ JVM về UTC để đọc/ghi cột TIMESTAMPTZ đồng nhất giữa Render, Docker và máy local
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    public static void main(String[] args) {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(TravelPlannerApplication.class, args);
    }

}
