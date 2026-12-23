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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.util.Set;
import java.util.function.Supplier;

@Service
public class TripChatService {

    private static final Set<String> ALLOWED_MESSAGE_TYPES = Set.of("TEXT", "IMAGE");
    private static final String DEFAULT_MESSAGE_TYPE = "TEXT";
    private static final int MAX_CONTENT_LENGTH = 5000;

    private final TripMessageRepository tripMessageRepository;
    private final TripSecurityService tripSecurityService;
    private final TripEventPublisher tripEventPublisher;
    private final ImageStorageService imageStorageService;
    private final NotificationService notificationService;
    private final EntityManager entityManager;
    private final PlatformTransactionManager transactionManager;

    @Autowired
    public TripChatService(
            TripMessageRepository tripMessageRepository,
            TripSecurityService tripSecurityService,
            TripEventPublisher tripEventPublisher,
            ImageStorageService imageStorageService,
            NotificationService notificationService,
            EntityManager entityManager,
            @Autowired(required = false) PlatformTransactionManager transactionManager) {
        this.tripMessageRepository = tripMessageRepository;
        this.tripSecurityService = tripSecurityService;
        this.tripEventPublisher = tripEventPublisher;
        this.imageStorageService = imageStorageService;
        this.notificationService = notificationService;
        this.entityManager = entityManager;
        this.transactionManager = transactionManager;
    }

    TripChatService(
            TripMessageRepository tripMessageRepository,
            TripSecurityService tripSecurityService,
            TripEventPublisher tripEventPublisher,
            ImageStorageService imageStorageService,
            NotificationService notificationService,
            EntityManager entityManager) {
        this(
                tripMessageRepository,
                tripSecurityService,
                tripEventPublisher,
                imageStorageService,
                notificationService,
                entityManager,
                null
        );
    }

    /**
     * Lấy lịch sử tin nhắn của chuyến đi theo phân trang (mới nhất trước).
     */
    @Transactional(readOnly = true)
    public Page<TripMessageResponse> getMessages(Long tripId, Pageable pageable, User currentUser) {
        tripSecurityService.getTripIfMember(tripId, currentUser);
        return tripMessageRepository.findByTripIdWithSender(tripId, pageable)
                .map(TripMessageResponse::fromEntity);
    }

    /**
     * Lưu tin nhắn mới và broadcast real-time tới kênh /topic/trips/{tripId}.
     */
    @Transactional
    public TripMessageResponse sendMessage(Long tripId, SendMessageRequest request, User currentUser) {
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);

        if (request == null || request.getContent() == null || request.getContent().trim().isEmpty()) {
            throw new IllegalArgumentException("Nội dung tin nhắn không được để trống.");
        }

        String normalizedType = resolveMessageType(request.getMessageType());
        String trimmedContent = request.getContent().trim();
        if (trimmedContent.length() > MAX_CONTENT_LENGTH) {
            throw new IllegalArgumentException("Tin nhắn không được vượt quá 5000 ký tự.");
        }

        TripMessage message = TripMessage.builder()
                .trip(trip)
                .sender(currentUser)
                .content(trimmedContent)
                .messageType(normalizedType)
                .build();

        TripMessage saved = tripMessageRepository.saveAndFlush(message);
        entityManager.refresh(saved);
        TripMessageResponse response = TripMessageResponse.fromEntity(saved);

        tripEventPublisher.publish(
                tripId,
                TripEvent.CHAT_MESSAGE_SENT,
                response,
                TripEventPublisher.resolveActor(currentUser));

        String actorName = NotificationService.resolveActorName(currentUser);
        String chatMessageText = "IMAGE".equals(normalizedType)
                ? actorName + " đã gửi một hình ảnh trong chat nhóm."
                : actorName + " đã gửi tin nhắn: \"" + NotificationService.buildChatPreview(trimmedContent) + "\"";
        notificationService.notifyTripMembers(
                trip,
                currentUser,
                NotificationService.TYPE_CHAT_MESSAGE,
                chatMessageText
        );

        return response;
    }

    /**
     * Tải ảnh lên Cloudinary (ngoài DB transaction để không chiếm connection pool),
     * sau đó lưu tin nhắn dạng IMAGE và broadcast real-time tới kênh /topic/trips/{tripId}.
     */
    public TripMessageResponse sendImageMessage(Long tripId, MultipartFile file, User currentUser) {
        Trip trip = tripSecurityService.getTripIfMember(tripId, currentUser);
        String imageUrl = imageStorageService.uploadChatImage(tripId, file);

        return executeInTransaction(() -> {
            TripMessage message = TripMessage.builder()
                    .trip(trip)
                    .sender(currentUser)
                    .content(imageUrl)
                    .messageType("IMAGE")
                    .build();

            TripMessage saved = tripMessageRepository.saveAndFlush(message);
            entityManager.refresh(saved);
            TripMessageResponse response = TripMessageResponse.fromEntity(saved);

            tripEventPublisher.publish(
                    tripId,
                    TripEvent.CHAT_MESSAGE_SENT,
                    response,
                    TripEventPublisher.resolveActor(currentUser));

            notificationService.notifyTripMembers(
                    trip,
                    currentUser,
                    NotificationService.TYPE_CHAT_MESSAGE,
                    NotificationService.resolveActorName(currentUser) + " đã gửi một hình ảnh trong chat nhóm."
            );

            return response;
        });
    }

    private <T> T executeInTransaction(Supplier<T> action) {
        if (transactionManager == null) {
            return action.get();
        }
        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRED);
        return template.execute(status -> action.get());
    }

    private String resolveMessageType(String rawType) {
        if (rawType == null || rawType.trim().isEmpty()) {
            return DEFAULT_MESSAGE_TYPE;
        }
        String upper = rawType.trim().toUpperCase();
        if (!ALLOWED_MESSAGE_TYPES.contains(upper)) {
            throw new IllegalArgumentException(
                    "Loại tin nhắn không hợp lệ. Chỉ chấp nhận: TEXT, IMAGE.");
        }
        return upper;
    }
}
