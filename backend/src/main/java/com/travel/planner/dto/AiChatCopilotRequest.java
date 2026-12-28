package com.travel.planner.dto;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AiChatCopilotRequest {

    @Size(max = 1000, message = "Yêu cầu cho AI không được vượt quá 1000 ký tự.")
    private String instruction;

    private Integer messageLimit;
}
