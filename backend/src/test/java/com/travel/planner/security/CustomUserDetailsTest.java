package com.travel.planner.security;

import com.travel.planner.model.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.GrantedAuthority;

import static org.assertj.core.api.Assertions.assertThat;

class CustomUserDetailsTest {

    @Test
    @DisplayName("1. getAuthorities() chuẩn hóa ROLE_ADMIN, ADMIN, role_user, null và rỗng")
    void getAuthorities_normalizesRoles() {
        CustomUserDetails adminRole = new CustomUserDetails(User.builder().role("ROLE_ADMIN").build());
        assertThat(adminRole.getAuthorities())
                .extracting(GrantedAuthority::getAuthority)
                .containsExactly("ROLE_ADMIN");

        CustomUserDetails bareAdmin = new CustomUserDetails(User.builder().role("ADMIN").build());
        assertThat(bareAdmin.getAuthorities())
                .extracting(GrantedAuthority::getAuthority)
                .containsExactly("ROLE_ADMIN");

        CustomUserDetails lowerUser = new CustomUserDetails(User.builder().role(" role_user ").build());
        assertThat(lowerUser.getAuthorities())
                .extracting(GrantedAuthority::getAuthority)
                .containsExactly("ROLE_USER");

        CustomUserDetails nullRole = new CustomUserDetails(User.builder().role(null).build());
        assertThat(nullRole.getAuthorities())
                .extracting(GrantedAuthority::getAuthority)
                .containsExactly("ROLE_USER");

        CustomUserDetails blankRole = new CustomUserDetails(User.builder().role("   ").build());
        assertThat(blankRole.getAuthorities())
                .extracting(GrantedAuthority::getAuthority)
                .containsExactly("ROLE_USER");
    }

    @Test
    @DisplayName("2. isAccountNonLocked() phản ánh đúng trạng thái isLocked (false, true, null)")
    void isAccountNonLocked_reflectsIsLockedFlag() {
        CustomUserDetails active = new CustomUserDetails(User.builder().isLocked(false).build());
        assertThat(active.isAccountNonLocked()).isTrue();

        CustomUserDetails locked = new CustomUserDetails(User.builder().isLocked(true).build());
        assertThat(locked.isAccountNonLocked()).isFalse();

        CustomUserDetails nullFlag = new CustomUserDetails(User.builder().isLocked(null).build());
        assertThat(nullFlag.isAccountNonLocked()).isTrue();
    }
}
