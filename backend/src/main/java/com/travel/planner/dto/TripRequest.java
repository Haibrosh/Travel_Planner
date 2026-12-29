package com.travel.planner.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Chức năng: DTO nhận dữ liệu đầu vào khi tạo mới (POST) hoặc cập nhật (PUT) chuyến đi.
 * Hỗ trợ cả đơn tỉnh (provinceCode) và liên tỉnh theo thứ tự chặng (provinceCodes).
 */
@Data
public class TripRequest {

    @Size(max = 2, message = "Mã tỉnh gồm tối đa 2 ký tự (chuẩn destinations_v2)")
    private String provinceCode;

    /** Danh sách mã tỉnh theo thứ tự hành trình liên tỉnh (tối thiểu 1 tỉnh khi không truyền provinceCode). */
    private List<String> provinceCodes;

    @JsonIgnore
    @AssertTrue(message = "Mã tỉnh/điểm đến (provinceCode) không được để trống")
    public boolean isDestinationProvided() {
        if (provinceCode != null && !provinceCode.isBlank()) {
            return true;
        }
        return provinceCodes != null
                && provinceCodes.stream().anyMatch(code -> code != null && !code.isBlank());
    }

    @NotBlank(message = "Tên chuyến đi không được để trống")
    @Size(max = 255, message = "Tên chuyến đi không được vượt quá 255 ký tự")
    private String name;

    private String description;

    @NotNull(message = "Ngày bắt đầu (startDate) không được để trống")
    private LocalDate startDate;

    @NotNull(message = "Ngày kết thúc (endDate) không được để trống")
    private LocalDate endDate;

    @DecimalMin(value = "0", message = "Ngân sách dự kiến không được âm")
    private BigDecimal budget;

    // Trạng thái chuyến đi (tùy chọn): 'PLANNING' hoặc 'COMPLETED'
    private String status;
}
