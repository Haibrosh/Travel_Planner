package com.travel.planner.dto;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AiGenerateItineraryRequest {

    /** RELAXED (3 điểm/ngày) | BALANCED (4 điểm/ngày) | INTENSIVE (5 điểm/ngày) */
    private String pace;

    /** Danh sách gu ưu tiên: ATTRACTION_CULTURE, FOOD_CAFE, NATURE_RELAX, PHOTO_CHECKIN */
    private List<String> styles;

    /** Giờ bắt đầu tham quan mỗi ngày, mặc định "08:00" */
    private String startHour;

    /** EMPTY_DAYS_ONLY (chỉ điền ngày còn trống) | ALL_DAYS (thiết kế toàn bộ các ngày) */
    private String scope;

    @Size(max = 240, message = "Ghi chú thêm tối đa 240 ký tự.")
    private String extraNote;
}
