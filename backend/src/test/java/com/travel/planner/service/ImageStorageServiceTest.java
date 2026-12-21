package com.travel.planner.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.cloudinary.utils.ObjectUtils;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.when;

class ImageStorageServiceTest {

    @Test
    @DisplayName("1. Thiếu biến môi trường Cloudinary -> báo lỗi cấu hình rõ ràng trước khi gọi SDK")
    void uploadChatImage_missingCloudinaryConfig_throwsIllegalStateException() {
        Cloudinary unconfigured = new Cloudinary(ObjectUtils.asMap(
                "cloud_name", "",
                "api_key", "",
                "api_secret", "",
                "secure", true));
        ImageStorageService service = new ImageStorageService(unconfigured);
        MockMultipartFile file = new MockMultipartFile(
                "file", "photo.png", "image/png", new byte[]{1, 2, 3});

        assertThatThrownBy(() -> service.uploadChatImage(10L, file))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("chưa được cấu hình đầy đủ");
    }

    @Test
    @DisplayName("2. Cấu hình đầy đủ và upload thành công -> trả về secure_url")
    void uploadChatImage_validConfig_returnsSecureUrl() throws Exception {
        Cloudinary cloudinary = spy(new Cloudinary(ObjectUtils.asMap(
                "cloud_name", "demo",
                "api_key", "key123",
                "api_secret", "secret123",
                "secure", true)));
        Uploader uploader = mock(Uploader.class);
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.upload(any(byte[].class), anyMap()))
                .thenReturn(Map.of("secure_url", "https://res.cloudinary.com/demo/image/upload/v1/chat.png"));

        ImageStorageService service = new ImageStorageService(cloudinary);
        MockMultipartFile file = new MockMultipartFile(
                "file", "photo.png", "image/png", new byte[]{1, 2, 3});

        String result = service.uploadChatImage(10L, file);

        assertThat(result).isEqualTo("https://res.cloudinary.com/demo/image/upload/v1/chat.png");
    }

    @Test
    @DisplayName("3. Cloudinary SDK ném RuntimeException -> bọc thành IllegalStateException thân thiện")
    void uploadChatImage_sdkRuntimeException_wrappedCleanly() throws Exception {
        Cloudinary cloudinary = spy(new Cloudinary(ObjectUtils.asMap(
                "cloud_name", "demo",
                "api_key", "key123",
                "api_secret", "secret123",
                "secure", true)));
        Uploader uploader = mock(Uploader.class);
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.upload(any(byte[].class), anyMap()))
                .thenThrow(new RuntimeException("Invalid Signature"));

        ImageStorageService service = new ImageStorageService(cloudinary);
        MockMultipartFile file = new MockMultipartFile(
                "file", "photo.png", "image/png", new byte[]{1, 2, 3});

        assertThatThrownBy(() -> service.uploadChatImage(10L, file))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Không thể tải ảnh lên hệ thống lưu trữ");
    }
}
