package com.travel.planner.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AiApplyItineraryRequest {

    /**
     * Nếu true, xóa các địa điểm cũ trong các ngày mục tiêu (hoặc toàn bộ chuyến đi khi scope = ALL_DAYS)
     * trước khi ghi danh sách mới. Nếu false, chèn nối tiếp vào cuối ngày tương ứng.
     */
    private boolean replaceTargetDays;

    /** Nếu true kết hợp replaceTargetDays, xóa toàn bộ điểm đã xếp ngày của chuyến đi trước khi áp dụng. */
    private boolean clearAllScheduledDays;

    @NotEmpty(message = "Danh sách địa điểm áp dụng không được để trống.")
    @Valid
    private List<ApplyStopItem> items;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ApplyStopItem {
        @NotNull(message = "Thiếu placeId.")
        private Long placeId;

        @NotNull(message = "Thiếu dayNumber.")
        @Min(value = 1, message = "dayNumber phải >= 1.")
        private Integer dayNumber;

        private LocalTime startTime;

        private LocalTime endTime;

        @Size(max = 500, message = "Ghi chú tối đa 500 ký tự.")
        private String note;
    }
}
