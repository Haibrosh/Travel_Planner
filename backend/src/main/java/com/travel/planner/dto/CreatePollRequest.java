package com.travel.planner.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreatePollRequest {

    @NotBlank(message = "Câu hỏi bình chọn không được để trống.")
    @Size(max = 500, message = "Câu hỏi bình chọn không được vượt quá 500 ký tự.")
    private String question;

    @NotEmpty(message = "Danh sách lựa chọn không được để trống.")
    @Size(min = 2, max = 20, message = "Cuộc bình chọn phải có từ 2 đến 20 lựa chọn.")
    private List<@NotBlank(message = "Nội dung lựa chọn không được để trống.") @Size(max = 255, message = "Nội dung lựa chọn không được vượt quá 255 ký tự.") String> options;

    // Thời hạn tự động đóng poll
    private LocalDateTime closesAt;
}
