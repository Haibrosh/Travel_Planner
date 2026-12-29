package com.travel.planner.dto;

import com.travel.planner.model.Destination;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TripDestinationDto {
    private String provinceCode;
    private String name;
    private String slug;

    public static TripDestinationDto fromDestination(Destination dest) {
        if (dest == null) {
            return null;
        }
        return TripDestinationDto.builder()
                .provinceCode(dest.getProvinceCode())
                .name(dest.getName())
                .slug(dest.getSlug())
                .build();
    }
}
