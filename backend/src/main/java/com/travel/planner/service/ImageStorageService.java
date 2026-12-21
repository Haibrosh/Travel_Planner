package com.travel.planner.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Service tải ảnh lên Cloudinary và trả về đường dẫn HTTPS
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ImageStorageService {

    private static final long MAX_FILE_SIZE_BYTES = 10L * 1024 * 1024;
    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif");

    private final Cloudinary cloudinary;

    /**
     * Kiểm tra tệp ảnh hợp lệ và upload lên cloud
     */
    @SuppressWarnings("unchecked")
    public String uploadChatImage(Long tripId, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn tệp ảnh để gửi.");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("Kích thước ảnh không được vượt quá 10MB.");
        }
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_CONTENT_TYPES.contains(contentType.toLowerCase())) {
            throw new IllegalArgumentException("Định dạng ảnh không hợp lệ. Chỉ chấp nhận: JPEG, PNG, WEBP, GIF.");
        }

        ensureCloudinaryConfigured();

        Map<?, ?> uploadResult;
        try {
            uploadResult = cloudinary.uploader().upload(
                    file.getBytes(),
                    ObjectUtils.asMap(
                            "folder", "travel-planner/trips/" + tripId + "/chat",
                            "resource_type", "image"));
        } catch (IOException | RuntimeException e) {
            log.error("Lỗi upload ảnh chat lên Cloudinary cho tripId={}", tripId, e);
            throw new IllegalStateException("Không thể tải ảnh lên hệ thống lưu trữ. Vui lòng thử lại.", e);
        }

        Object secureUrl = uploadResult != null ? uploadResult.get("secure_url") : null;
        if (secureUrl != null && !secureUrl.toString().isBlank()) {
            return secureUrl.toString();
        }
        Object url = uploadResult != null ? uploadResult.get("url") : null;
        if (url != null && !url.toString().isBlank()) {
            return url.toString();
        }
        throw new IllegalStateException("Không nhận được URL ảnh từ Cloudinary.");
    }

    private void ensureCloudinaryConfigured() {
        List<String> missingKeys = new ArrayList<>();
        if (cloudinary.config == null || isBlank(cloudinary.config.cloudName)) {
            missingKeys.add("CLOUDINARY_CLOUD_NAME");
        }
        if (cloudinary.config == null || isBlank(cloudinary.config.apiKey)) {
            missingKeys.add("CLOUDINARY_API_KEY");
        }
        if (cloudinary.config == null || isBlank(cloudinary.config.apiSecret)) {
            missingKeys.add("CLOUDINARY_API_SECRET");
        }
        if (!missingKeys.isEmpty()) {
            log.error("Cloudinary chưa được cấu hình đầy đủ, thiếu biến môi trường: {}", String.join(", ", missingKeys));
            throw new IllegalStateException("Dịch vụ lưu trữ ảnh (Cloudinary) chưa được cấu hình đầy đủ trên máy chủ.");
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
