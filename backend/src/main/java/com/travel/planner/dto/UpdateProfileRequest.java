package com.travel.planner.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateProfileRequest {

    @Size(max = 120, message = "Họ và tên hiển thị tối đa 120 ký tự.")
    private String displayName;

    @NotBlank(message = "Tên đăng nhập không được để trống.")
    @Size(max = 100, message = "Tên đăng nhập tối đa 100 ký tự.")
    private String username;

    @NotBlank(message = "Email không được để trống.")
    @Email(message = "Định dạng email không hợp lệ.")
    @Size(max = 255, message = "Email tối đa 255 ký tự.")
    private String email;

    /** Truyền chuỗi rỗng hoặc null kèm clearAvatar=true khi người dùng bấm gỡ ảnh đại diện. */
    private String avatarUrl;

    private Boolean clearAvatar;
}
