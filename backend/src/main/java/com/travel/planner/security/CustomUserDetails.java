package com.travel.planner.security;

import com.travel.planner.model.User;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.Collections;
import java.util.Locale;

/**
 * Chức năng: Lớp chuyển đổi (Adapter) đưa User entity của hệ thống về chuẩn UserDetails của Spring Security.
 */
@Getter
@RequiredArgsConstructor
public class CustomUserDetails implements UserDetails {

    private final User user;

    // Hàm tiện ích lấy nhanh ID của user đang đăng nhập
    public Long getUserId() {
        return user.getUserId();
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        String rawRole = user.getRole();
        String normalizedRole = (rawRole == null || rawRole.trim().isEmpty())
                ? "ROLE_USER"
                : rawRole.trim().toUpperCase(Locale.ROOT);
        if (!normalizedRole.startsWith("ROLE_")) {
            normalizedRole = "ROLE_" + normalizedRole;
        }
        return Collections.singletonList(new SimpleGrantedAuthority(normalizedRole));
    }

    @Override
    public String getPassword() {
        return user.getPassword();
    }

    // Dùng email làm định danh đăng nhập chính (Username)
    @Override
    public String getUsername() {
        return user.getEmail();
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return !Boolean.TRUE.equals(user.getIsLocked());
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return true;
    }
}
