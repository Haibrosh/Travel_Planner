package com.travel.planner.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

@Embeddable
@Data
@NoArgsConstructor
@AllArgsConstructor
public class TripDestinationId implements Serializable {

    @Column(name = "trip_id", nullable = false)
    private Long tripId;

    @Column(name = "province_code", length = 2, nullable = false)
    private String provinceCode;
}
