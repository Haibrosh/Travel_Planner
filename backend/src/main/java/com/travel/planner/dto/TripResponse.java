package com.travel.planner.dto;

import com.travel.planner.model.Destination;
import com.travel.planner.model.Trip;
import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Chức năng: DTO trả thông tin chi tiết của chuyến đi về cho Client (hỗ trợ cả đơn tỉnh và liên tỉnh).
 */
@Data
@Builder
public class TripResponse {

    private Long tripId;
    private Long ownerId;
    private String ownerUsername;
    private String provinceCode;
    private List<String> provinceCodes;
    private List<TripDestinationDto> destinations;
    private String destinationName;
    private String destinationSlug;
    private String name;
    private String description;
    private LocalDate startDate;
    private LocalDate endDate;
    private String status;
    private BigDecimal budget;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public static TripResponse fromEntity(Trip trip) {
        List<Destination> single = trip.getDestination() != null
                ? List.of(trip.getDestination())
                : List.of();
        return fromEntityWithDestinations(trip, single);
    }

    public static TripResponse fromEntityWithDestinations(Trip trip, List<Destination> orderedDestinations) {
        List<Destination> effective = new ArrayList<>();
        if (orderedDestinations != null) {
            for (Destination d : orderedDestinations) {
                if (d != null && d.getProvinceCode() != null) {
                    effective.add(d);
                }
            }
        }
        if (effective.isEmpty() && trip.getDestination() != null) {
            effective.add(trip.getDestination());
        }

        Destination primary = effective.isEmpty() ? trip.getDestination() : effective.get(0);
        String primaryCode = primary != null ? primary.getProvinceCode() : null;
        String primarySlug = primary != null ? primary.getSlug() : null;

        List<String> codes = effective.stream()
                .map(Destination::getProvinceCode)
                .toList();
        List<TripDestinationDto> destDtos = effective.stream()
                .map(TripDestinationDto::fromDestination)
                .toList();

        String joinedName = formatMultiDestinationName(effective);

        return TripResponse.builder()
                .tripId(trip.getTripId())
                .ownerId(trip.getOwner().getUserId())
                .ownerUsername(trip.getOwner().getUsername())
                .provinceCode(primaryCode)
                .provinceCodes(codes)
                .destinations(destDtos)
                .destinationName(joinedName)
                .destinationSlug(primarySlug)
                .name(trip.getName())
                .description(trip.getDescription())
                .startDate(trip.getStartDate())
                .endDate(trip.getEndDate())
                .status(trip.getStatus())
                .budget(trip.getBudget())
                .createdAt(trip.getCreatedAt())
                .updatedAt(trip.getUpdatedAt())
                .build();
    }

    public static String formatMultiDestinationName(List<Destination> destinations) {
        if (destinations == null || destinations.isEmpty()) {
            return null;
        }
        if (destinations.size() == 1) {
            return destinations.get(0).getName();
        }
        if (destinations.size() <= 3) {
            return destinations.stream()
                    .map(Destination::getName)
                    .reduce((a, b) -> a + " · " + b)
                    .orElse(destinations.get(0).getName());
        }
        return destinations.get(0).getName()
                + " · "
                + destinations.get(1).getName()
                + " +"
                + (destinations.size() - 2);
    }
}
