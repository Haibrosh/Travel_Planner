package com.travel.planner.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * DTO tạo mới hoặc cập nhật thủ công địa điểm (analytics.places_v2) từ Admin API.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Thông tin thêm mới hoặc cập nhật thủ công địa điểm du lịch")
public class AdminPlaceRequest {

    @NotBlank(message = "Tên địa điểm không được để trống.")
    @Size(max = 500, message = "Tên địa điểm tối đa 500 ký tự.")
    @Schema(description = "Tên địa điểm", example = "Bảo tàng Chứng tích Chiến tranh", requiredMode = Schema.RequiredMode.REQUIRED)
    private String name;

    @NotBlank(message = "Danh mục (category) không được để trống.")
    @Pattern(
            regexp = "^(?i)(restaurant|hotel|cafe|attraction)$",
            message = "Danh mục (category) phải thuộc một trong các giá trị: restaurant, hotel, cafe, attraction."
    )
    @Schema(description = "Danh mục địa điểm", example = "attraction", allowableValues = {"restaurant", "hotel", "cafe", "attraction"}, requiredMode = Schema.RequiredMode.REQUIRED)
    private String category;

    @Size(max = 100, message = "Subcategory tối đa 100 ký tự.")
    @Schema(description = "Danh mục con", example = "museum")
    private String subcategory;

    @Schema(description = "Địa chỉ chi tiết", example = "28 Võ Văn Tần, Quận 3, TP.HCM")
    private String address;

    @Schema(description = "Số điện thoại liên hệ", example = "02839305587")
    private String phone;

    @Schema(description = "Website chính thức", example = "https://baotangchungtichchientranh.vn")
    private String website;

    @Schema(description = "Giờ mở cửa", example = "07:30 - 17:30")
    private String openingHours;

    @NotNull(message = "Vĩ độ (latitude) không được để trống.")
    @DecimalMin(value = "-90.0", message = "Vĩ độ (latitude) phải nằm trong khoảng [-90, 90].")
    @DecimalMax(value = "90.0", message = "Vĩ độ (latitude) phải nằm trong khoảng [-90, 90].")
    @Schema(description = "Vĩ độ WGS84", example = "10.779512", requiredMode = Schema.RequiredMode.REQUIRED)
    private Double latitude;

    @NotNull(message = "Kinh độ (longitude) không được để trống.")
    @DecimalMin(value = "-180.0", message = "Kinh độ (longitude) phải nằm trong khoảng [-180, 180].")
    @DecimalMax(value = "180.0", message = "Kinh độ (longitude) phải nằm trong khoảng [-180, 180].")
    @Schema(description = "Kinh độ WGS84", example = "106.692094", requiredMode = Schema.RequiredMode.REQUIRED)
    private Double longitude;

    @NotBlank(message = "Mã tỉnh/thành phố (provinceCode) không được để trống.")
    @Size(max = 100, message = "Mã tỉnh/thành phố hoặc slug tối đa 100 ký tự.")
    @JsonAlias({"destinationId", "province_code", "destination_id"})
    @Schema(description = "Mã tỉnh/thành phố (VD: '79') hoặc slug (VD: 'ho_chi_minh')", example = "79", requiredMode = Schema.RequiredMode.REQUIRED)
    private String provinceCode;

    @DecimalMin(value = "0.0", message = "Đánh giá (rating) phải nằm trong khoảng [0, 5].")
    @DecimalMax(value = "5.0", message = "Đánh giá (rating) phải nằm trong khoảng [0, 5].")
    @Schema(description = "Điểm đánh giá trung bình (0.00 - 5.00)", example = "4.7")
    private BigDecimal rating;

    @Min(value = 0, message = "Số lượng đánh giá (reviewCount) phải >= 0.")
    @Schema(description = "Số lượt đánh giá", example = "1250")
    private Integer reviewCount;

    @Schema(description = "URL hình ảnh minh họa", example = "https://example.com/photo.jpg")
    private String photoUrl;
}
