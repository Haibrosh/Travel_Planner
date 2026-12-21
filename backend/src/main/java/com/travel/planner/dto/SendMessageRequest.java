package com.travel.planner.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SendMessageRequest {

    @NotBlank(message = "Nội dung tin nhắn không được để trống.")
    @Size(max = 5000, message = "Tin nhắn không được vượt quá 5000 ký tự.")
    private String content;

    @Size(max = 20, message = "Loại tin nhắn (messageType) không được vượt quá 20 ký tự")
    private String messageType;
}
