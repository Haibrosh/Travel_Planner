package com.travel.planner.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;
import java.util.Set;

/**
 * Service tải ảnh lên Cloudinary và trả về đường dẫn HTTPS
 */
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

        try {
            Map<?, ?> uploadResult = cloudinary.uploader().upload(
                    file.getBytes(),
                    ObjectUtils.asMap(
                            "folder", "travel-planner/trips/" + tripId + "/chat",
                            "resource_type", "image"));
            Object secureUrl = uploadResult.get("secure_url");
            if (secureUrl != null && !secureUrl.toString().isBlank()) {
                return secureUrl.toString();
            }
            Object url = uploadResult.get("url");
            if (url != null && !url.toString().isBlank()) {
                return url.toString();
            }
            throw new IllegalStateException("Không nhận được URL ảnh từ Cloudinary.");
        } catch (IOException e) {
            throw new IllegalStateException("Không thể tải ảnh lên hệ thống lưu trữ. Vui lòng thử lại.", e);
        }
    }
}
