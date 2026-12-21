package com.travel.planner.service;

import com.travel.planner.dto.SendMessageRequest;
import com.travel.planner.dto.TripEvent;
import com.travel.planner.dto.TripMessageResponse;
import com.travel.planner.model.Trip;
import com.travel.planner.model.TripMessage;
import com.travel.planner.model.User;
import com.travel.planner.repository.TripMessageRepository;
import com.travel.planner.security.TripSecurityService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TripChatServiceTest {

        @Mock
        private TripMessageRepository tripMessageRepository;

        @Mock
        private TripSecurityService tripSecurityService;

        @Mock
        private TripEventPublisher tripEventPublisher;

        @Mock
        private ImageStorageService imageStorageService;

        @Mock
        private NotificationService notificationService;

        @Mock
        private EntityManager entityManager;

        @InjectMocks
        private TripChatService tripChatService;

        private User currentUser;
        private Trip trip;

        @BeforeEach
        void setUp() {
                currentUser = User.builder()
                                .userId(1L)
                                .email("member@travel.com")
                                .username("Minh")
                                .avatarUrl("https://example.com/avatar.png")
                                .build();

                trip = Trip.builder()
                                .tripId(10L)
                                .owner(currentUser)
                                .name("Chuyến đi Đà Lạt")
                                .build();
        }

        @Test
        @DisplayName("1. Lấy lịch sử tin nhắn phân trang thành công")
        void getMessages_success() {
                Pageable pageable = PageRequest.of(0, 20);
                when(tripSecurityService.getTripIfMember(10L, currentUser)).thenReturn(trip);

                TripMessage msg = TripMessage.builder()
                                .messageId(100L)
                                .trip(trip)
                                .sender(currentUser)
                                .content("Mấy giờ xuất phát vậy mọi người?")
                                .messageType("TEXT")
                                .createdAt(LocalDateTime.now())
                                .build();

                when(tripMessageRepository.findByTripIdWithSender(10L, pageable))
                                .thenReturn(new PageImpl<>(List.of(msg), pageable, 1));

                Page<TripMessageResponse> result = tripChatService.getMessages(10L, pageable, currentUser);

                assertThat(result.getTotalElements()).isEqualTo(1);
                assertThat(result.getContent().get(0).getMessageId()).isEqualTo(100L);
                assertThat(result.getContent().get(0).getSenderName()).isEqualTo("Minh");
                assertThat(result.getContent().get(0).getMessageType()).isEqualTo("TEXT");
                verifyNoInteractions(tripEventPublisher);
        }

        @Test
        @DisplayName("2. Gửi tin nhắn mặc định type TEXT và broadcast sự kiện CHAT_MESSAGE_SENT")
        void sendMessage_defaultText_success() {
                when(tripSecurityService.getTripIfMember(10L, currentUser)).thenReturn(trip);
                when(tripMessageRepository.saveAndFlush(any(TripMessage.class))).thenAnswer(invocation -> {
                        TripMessage saved = invocation.getArgument(0);
                        saved.setMessageId(55L);
                        return saved;
                });

                SendMessageRequest request = SendMessageRequest.builder()
                                .content("  6h sáng tập trung nhé!  ")
                                .build();

                TripMessageResponse response = tripChatService.sendMessage(10L, request, currentUser);

                assertThat(response.getMessageId()).isEqualTo(55L);
                assertThat(response.getContent()).isEqualTo("6h sáng tập trung nhé!");
                assertThat(response.getMessageType()).isEqualTo("TEXT");
                assertThat(response.getSenderId()).isEqualTo(1L);

                verify(entityManager).refresh(any(TripMessage.class));
                verify(tripEventPublisher).publish(
                                eq(10L),
                                eq(TripEvent.CHAT_MESSAGE_SENT),
                                eq(response),
                                eq("member@travel.com"));
        }

        @Test
        @DisplayName("3. Gửi tin nhắn với messageType IMAGE (không phân biệt hoa thường)")
        void sendMessage_imageType_success() {
                when(tripSecurityService.getTripIfMember(10L, currentUser)).thenReturn(trip);
                when(tripMessageRepository.saveAndFlush(any(TripMessage.class))).thenAnswer(invocation -> {
                        TripMessage saved = invocation.getArgument(0);
                        saved.setMessageId(56L);
                        return saved;
                });

                SendMessageRequest request = SendMessageRequest.builder()
                                .content("https://res.cloudinary.com/demo/image/upload/sample.jpg")
                                .messageType("image")
                                .build();

                TripMessageResponse response = tripChatService.sendMessage(10L, request, currentUser);

                assertThat(response.getMessageType()).isEqualTo("IMAGE");
                verify(notificationService).notifyTripMembers(
                                eq(trip), eq(currentUser), eq(NotificationService.TYPE_CHAT_MESSAGE), anyString());
        }

        @Test
        @DisplayName("4. Từ chối messageType không hợp lệ (ví dụ SYSTEM)")
        void sendMessage_invalidType_throws() {
                when(tripSecurityService.getTripIfMember(10L, currentUser)).thenReturn(trip);

                SendMessageRequest request = SendMessageRequest.builder()
                                .content("hello")
                                .messageType("SYSTEM")
                                .build();

                assertThatThrownBy(() -> tripChatService.sendMessage(10L, request, currentUser))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("Loại tin nhắn không hợp lệ");

                verifyNoInteractions(tripMessageRepository, tripEventPublisher);
        }

        @Test
        @DisplayName("5. Từ chối khi nội dung tin nhắn rỗng hoặc chỉ có khoảng trắng")
        void sendMessage_blankContent_throws() {
                when(tripSecurityService.getTripIfMember(10L, currentUser)).thenReturn(trip);

                SendMessageRequest request = SendMessageRequest.builder()
                                .content("   ")
                                .build();

                assertThatThrownBy(() -> tripChatService.sendMessage(10L, request, currentUser))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("không được để trống");

                verifyNoInteractions(tripMessageRepository, tripEventPublisher);
        }

        @Test
        @DisplayName("6. Từ chối khi user không phải thành viên chuyến đi")
        void sendMessage_nonMember_throwsAccessDenied() {
                when(tripSecurityService.getTripIfMember(10L, currentUser))
                                .thenThrow(new AccessDeniedException("Không có quyền"));

                SendMessageRequest request = SendMessageRequest.builder().content("hi").build();

                assertThatThrownBy(() -> tripChatService.sendMessage(10L, request, currentUser))
                                .isInstanceOf(AccessDeniedException.class);
        }

        @Test
        @DisplayName("7. Gửi tin nhắn ảnh: upload Cloudinary, lưu IMAGE và broadcast CHAT_MESSAGE_SENT")
        void sendImageMessage_success() {
                when(tripSecurityService.getTripIfMember(10L, currentUser)).thenReturn(trip);
                MockMultipartFile file = new MockMultipartFile(
                                "file", "beach.jpg", "image/jpeg", new byte[] { 1, 2, 3 });
                String uploadedUrl = "https://res.cloudinary.com/kppsmr1h/image/upload/v1/beach.jpg";
                when(imageStorageService.uploadChatImage(10L, file)).thenReturn(uploadedUrl);
                when(tripMessageRepository.saveAndFlush(any(TripMessage.class))).thenAnswer(invocation -> {
                        TripMessage saved = invocation.getArgument(0);
                        saved.setMessageId(77L);
                        return saved;
                });

                TripMessageResponse response = tripChatService.sendImageMessage(10L, file, currentUser);

                assertThat(response.getMessageId()).isEqualTo(77L);
                assertThat(response.getMessageType()).isEqualTo("IMAGE");
                assertThat(response.getContent()).isEqualTo(uploadedUrl);

                verify(imageStorageService).uploadChatImage(10L, file);
                verify(entityManager).refresh(any(TripMessage.class));
                verify(tripEventPublisher).publish(
                                eq(10L),
                                eq(TripEvent.CHAT_MESSAGE_SENT),
                                eq(response),
                                eq("member@travel.com"));
        }

        @Test
        @DisplayName("8. Không cho upload ảnh lên Cloudinary nếu user không phải thành viên chuyến đi")
        void sendImageMessage_nonMember_doesNotUpload() {
                when(tripSecurityService.getTripIfMember(10L, currentUser))
                                .thenThrow(new AccessDeniedException("Không có quyền"));
                MockMultipartFile file = new MockMultipartFile(
                                "file", "beach.jpg", "image/jpeg", new byte[] { 1, 2, 3 });

                assertThatThrownBy(() -> tripChatService.sendImageMessage(10L, file, currentUser))
                                .isInstanceOf(AccessDeniedException.class);

                verifyNoInteractions(imageStorageService, tripMessageRepository, tripEventPublisher);
        }

        @Test
        @DisplayName("9. Từ chối khi nội dung tin nhắn vượt quá 5000 ký tự")
        void sendMessage_exceedsMaxLength_throws() {
                when(tripSecurityService.getTripIfMember(10L, currentUser)).thenReturn(trip);

                SendMessageRequest request = SendMessageRequest.builder()
                                .content("a".repeat(5001))
                                .build();

                assertThatThrownBy(() -> tripChatService.sendMessage(10L, request, currentUser))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("5000");

                verifyNoInteractions(tripMessageRepository, tripEventPublisher);
        }
}
