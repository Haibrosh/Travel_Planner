"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  BarChart3,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChevronDown,
  Crown,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  Users,
  Vote,
  X,
  ZoomIn,
} from "lucide-react";
import type { TripResponse } from "@/types/trip";
import type {
  ChatMessageItem,
  CollaboratorMember,
  CollaboratorRole,
  PollItem,
  PollOptionItem,
} from "@/mocks/collabData";
import { useCollabUiStore } from "@/store/useCollabUiStore";
import { InviteCollaboratorModal } from "@/components/modals/InviteCollaboratorModal";
import {
  useCollaboratorsQuery,
  useCreateInviteLinkMutation,
  useRemoveCollaboratorMutation,
} from "@/hooks/useCollaborators";
import {
  useAddFriendToTripMutation,
  useFriendsListQuery,
} from "@/hooks/useFriends";
import {
  useChatMessagesQuery,
  useClosePollMutation,
  useCreatePollMutation,
  useDeletePollMutation,
  useSendChatImageMutation,
  useSendChatMessageMutation,
  useTripPollsQuery,
  useUnvotePollMutation,
  useVotePollMutation,
} from "@/hooks/useCollab";
import { validateChatImageFile } from "@/services/collab.service";
import { useAuthStore } from "@/store/useAuthStore";
import DeleteConfirmModal from "@/components/modals/DeleteConfirmModal";
import AiChatCopilotModal from "@/components/trip-workspace/AiChatCopilotModal";
import UserAvatar from "@/components/ui/UserAvatar";
import { parseServerTimestamp } from "@/utils/dateTime";

export interface MemberItem {
  id: string | number;
  name: string;
  email: string;
  avatarBgColor: string;
  avatarUrl?: string | null;
  isLeader: boolean;
  role?: CollaboratorRole;
}

export interface ChatMessageWithImage extends ChatMessageItem {
  imageUrl?: string | null;
  attachmentUrl?: string | null;
  createdAtMs?: number;
}

export interface EnrichedPollOption extends PollOptionItem {
  voterIds?: number[];
}

export interface EnrichedPollItem extends Omit<PollItem, "options"> {
  createdById?: number;
  options: EnrichedPollOption[];
}

export interface LightboxImageState {
  url: string;
  senderName: string;
  timestamp: string;
  caption?: string;
}

export interface CollabTabProps {
  trip?: TripResponse;
  members?: CollaboratorMember[] | MemberItem[];
  inviteUrl?: string;
  messages?: ChatMessageWithImage[];
  unreadCount?: number;
  isChatMuted?: boolean;
  polls?: PollItem[];
  onSendMessage?: (
    text: string,
    imageFile?: File | null,
  ) => void | Promise<void>;
  onMarkMessagesRead?: () => void | Promise<void>;
  onToggleMuteChat?: (nextMuted: boolean) => void | Promise<void>;
  onVoteOption?: (
    pollId: string | number,
    optionId: string,
  ) => void | Promise<void>;
  onCreatePoll?: (question: string, options: string[]) => void | Promise<void>;
  onUpdateMember?: (
    id: string | number,
    newName: string,
    newEmail: string,
  ) => void | Promise<void>;
  onDeleteMember?: (id: string | number) => void | Promise<void>;
}

const AVATAR_PALETTE = [
  'bg-[#C84662] text-white',
  'bg-[#1F7A63] text-white',
  'bg-[#F2C0BD] text-[#7A2334] ring-1 ring-[#E3919F]/60',
  'bg-[#E9F6CE] text-[#3F6212] ring-1 ring-[#C6DD94]',
];

const AI_PREFIX_REGEX = /^(?:@ai|\/ai)(?:\s+|$)/i;

function getAvatarTone(index: number): string {
  return AVATAR_PALETTE[Math.abs(index) % AVATAR_PALETTE.length];
}

function normalizeCollaborators(
  rawMembers?: ReadonlyArray<CollaboratorMember | MemberItem>,
): CollaboratorMember[] {
  if (!rawMembers || rawMembers.length === 0) {
    return [];
  }

  return rawMembers.map((m, idx): CollaboratorMember => {
    const resolvedRole: CollaboratorRole =
      "role" in m && m.role
        ? m.role
        : "isLeader" in m && m.isLeader
          ? "OWNER"
          : "COLLABORATOR";

    return {
      id: m.id,
      name: m.name,
      email: m.email,
      role: resolvedRole,
      avatarBgColor: m.avatarBgColor || getAvatarTone(idx),
      avatarUrl: m.avatarUrl ?? null,
      isOnline: 'isOnline' in m ? m.isOnline : undefined,
    };
  });
}

function formatChatTimestamp(isoStr?: string | null): string {
  if (!isoStr) return "Vừa xong";
  const parsed = parseServerTimestamp(isoStr);
  if (!parsed) return isoStr;

  const now = new Date();
  const isSameDay =
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate();

  const timePart = parsed.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (isSameDay) return timePart;

  const datePart = parsed.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  });
  return `${timePart} ${datePart}`;
}

function resolveOptionVoters(
  option: EnrichedPollOption,
  members: CollaboratorMember[],
  currentUserId?: number | string | null,
): string[] {
  if (Array.isArray(option.voterIds)) {
    if (option.voterIds.length === 0) return [];
    return option.voterIds.map((vid) => {
      if (
        currentUserId !== undefined &&
        currentUserId !== null &&
        Number(vid) === Number(currentUserId)
      ) {
        return "Bạn";
      }
      const found = members.find((m) => Number(m.id) === Number(vid));
      return found ? found.name : `Thành viên #${vid}`;
    });
  }

  const rawRecord = option as unknown as {
    voters?: Array<string | { name?: string }>;
  };

  if (Array.isArray(rawRecord.voters) && rawRecord.voters.length > 0) {
    return rawRecord.voters
      .map((v) => (typeof v === "string" ? v : v?.name || ""))
      .filter(Boolean);
  }

  const names: string[] = [];
  if (option.votedByMe) {
    names.push("Bạn");
  }

  const othersNeeded = Math.max(0, option.votes - (option.votedByMe ? 1 : 0));
  const otherMembers = members
    .map((m) => m.name)
    .filter((name) => name !== "Bạn");

  for (let i = 0; i < othersNeeded; i += 1) {
    names.push(otherMembers[i] ?? `Thành viên ${i + 1}`);
  }

  return names;
}

function extractCollabError(err: unknown, fallback: string): string {
  const apiErr = err as {
    response?: { data?: { message?: string } };
    message?: string;
  };
  return apiErr?.response?.data?.message || apiErr?.message || fallback;
}

export const CollabTab: React.FC<CollabTabProps> = ({
  trip,
  members,
  inviteUrl,
  messages,
  unreadCount,
  isChatMuted,
  polls,
  onSendMessage,
  onMarkMessagesRead,
  onToggleMuteChat,
  onVoteOption,
  onCreatePoll,
  onUpdateMember,
  onDeleteMember,
}) => {
  const router = useRouter();
  const currentUser = useAuthStore((s) => s.user);
  const {
    isInviteModalOpen,
    isCreatingPoll,
    openInviteModal,
    closeInviteModal,
    setIsCreatingPoll,
  } = useCollabUiStore();

  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedInline, setCopiedInline] = useState<boolean>(false);
  const [showManageMembers, setShowManageMembers] = useState<boolean>(false);
  const [pendingDeleteMember, setPendingDeleteMember] =
    useState<CollaboratorMember | null>(null);
  const [isAiCopilotOpen, setIsAiCopilotOpen] = useState<boolean>(false);
  const [aiCopilotInitialInstruction, setAiCopilotInitialInstruction] =
    useState<string>("");

  const realTripId = trip?.tripId;
  const collaboratorsQuery = useCollaboratorsQuery(realTripId);
  const createInviteLinkMutation = useCreateInviteLinkMutation(realTripId ?? 0);
  const removeCollaboratorMutation = useRemoveCollaboratorMutation(
    realTripId ?? 0,
  );
  const addFriendToTripMutation = useAddFriendToTripMutation(realTripId ?? 0);
  const [addingFriendId, setAddingFriendId] = useState<number | null>(null);

  const currentMember = useMemo(() => {
    if (!trip || !currentUser) return null;
    const collabs = collaboratorsQuery.data ?? [];
    return (
      collabs.find(
        (c) =>
          c.email === currentUser.email || c.username === currentUser.username,
      ) ?? null
    );
  }, [trip, currentUser, collaboratorsQuery.data]);

  const resolvedCurrentUserId =
    currentMember?.userId ?? currentUser?.id ?? null;
  const numericCurrentUserId =
    resolvedCurrentUserId !== null ? Number(resolvedCurrentUserId) : null;

  const chatMessagesQuery = useChatMessagesQuery(realTripId);
  const sendChatMessageMutation = useSendChatMessageMutation(realTripId ?? 0);
  const sendChatImageMutation = useSendChatImageMutation(realTripId ?? 0);

  const pollsQuery = useTripPollsQuery(realTripId, numericCurrentUserId);
  const createPollMutation = useCreatePollMutation(
    realTripId ?? 0,
    numericCurrentUserId,
  );
  const votePollMutation = useVotePollMutation(
    realTripId ?? 0,
    numericCurrentUserId,
  );
  const unvotePollMutation = useUnvotePollMutation(
    realTripId ?? 0,
    numericCurrentUserId,
  );
  const closePollMutation = useClosePollMutation(
    realTripId ?? 0,
    numericCurrentUserId,
  );
  const deletePollMutation = useDeletePollMutation(realTripId ?? 0);

  const isTripOwner = Boolean(
    trip &&
    (currentMember?.isOwner ||
      (currentUser &&
        ((currentUser.id !== undefined &&
          Number(currentUser.id) === Number(trip.ownerId)) ||
          currentUser.username === trip.ownerUsername))),
  );

  const friendsListQuery = useFriendsListQuery(
    Boolean(trip) && isTripOwner && isInviteModalOpen,
  );

  const handleQuickAddFriend = async (friendUserId: number) => {
    if (!trip || !isTripOwner) return;
    setActionError(null);
    setAddingFriendId(friendUserId);
    try {
      await addFriendToTripMutation.mutateAsync(friendUserId);
    } catch (err) {
      setActionError(
        extractCollabError(
          err,
          "Không thể thêm bạn bè vào chuyến đi lúc này.",
        ),
      );
    } finally {
      setAddingFriendId(null);
    }
  };

  const autoGeneratedInviteRef = useRef<string | number | null>(null);

  useEffect(() => {
    if (trip && isTripOwner && autoGeneratedInviteRef.current !== trip.tripId) {
      autoGeneratedInviteRef.current = trip.tripId;
      createInviteLinkMutation.mutate("COLLABORATOR");
    }
  }, [trip, isTripOwner, createInviteLinkMutation]);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const chatImageInputRef = useRef<HTMLInputElement | null>(null);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);

  const [localMembers, setLocalMembers] = useState<CollaboratorMember[]>(() =>
    normalizeCollaborators(members),
  );

  const [localMessages, setLocalMessages] = useState<ChatMessageWithImage[]>(
    () => messages ?? [],
  );
  const [chatInput, setChatInput] = useState<string>("");
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [pendingImagePreview, setPendingImagePreview] = useState<string | null>(
    null,
  );
  const [lightboxImage, setLightboxImage] = useState<LightboxImageState | null>(
    null,
  );
  const [localMuted, setLocalMuted] = useState<boolean>(Boolean(isChatMuted));

  const [localPolls, setLocalPolls] = useState<EnrichedPollItem[]>(
    () => (polls as EnrichedPollItem[]) ?? [],
  );
  const [expandedPollIds, setExpandedPollIds] = useState<
    Record<string, boolean>
  >({});
  const [pollQuestion, setPollQuestion] = useState<string>("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);

  const displayMembers: CollaboratorMember[] = useMemo(() => {
    if (trip) {
      const apiMembers = collaboratorsQuery.data ?? [];
      if (apiMembers.length > 0) {
        return apiMembers.map((c, idx) => {
          const isSelfMember = Boolean(
            currentUser &&
              ((currentUser.id !== undefined &&
                Number(currentUser.id) === Number(c.userId)) ||
                (currentUser.email && c.email === currentUser.email) ||
                c.username === currentUser.username),
          );
          return {
            id: c.userId,
            name: c.username,
            email: c.email,
            role: c.isOwner || c.role === "OWNER" ? "OWNER" : "COLLABORATOR",
            avatarBgColor: c.isOwner
              ? 'bg-[#C84662] text-white'
              : getAvatarTone(idx),
            avatarUrl: isSelfMember
              ? (currentUser?.avatarUrl ?? c.avatarUrl ?? null)
              : (c.avatarUrl ?? null),
            isOnline: true,
            joinedAt: c.joinedAt,
          };
        });
      }
      return [
        {
          id: trip.ownerId,
          name: trip.ownerUsername,
          email: 'Chủ chuyến đi',
          role: 'OWNER',
          avatarBgColor: 'bg-[#C84662] text-white',
          avatarUrl: isTripOwner ? (currentUser?.avatarUrl ?? null) : null,
          isOnline: true,
        },
      ];
    }
    return members ? normalizeCollaborators(members) : localMembers;
  }, [trip, collaboratorsQuery.data, members, localMembers, currentUser, isTripOwner]);

  const resolvedInviteLink = trip
    ? (createInviteLinkMutation.data?.inviteLink ?? "")
    : inviteUrl;

  const mutedState = isChatMuted ?? localMuted;

  const apiMappedMessages: ChatMessageWithImage[] = useMemo(() => {
    if (!trip) return [];
    const rawList = chatMessagesQuery.data ?? [];
    return rawList.map((dto) => {
      const isMe = Boolean(
        (numericCurrentUserId !== null &&
          Number(dto.senderId) === numericCurrentUserId) ||
        (currentUser?.username && dto.senderName === currentUser.username),
      );
      const matchedMember = displayMembers.find(
        (m) =>
          Number(m.id) === Number(dto.senderId) || m.name === dto.senderName,
      );
      const avatarBgColor = isMe
        ? 'bg-[#C84662] text-white'
        : matchedMember?.avatarBgColor || getAvatarTone(Number(dto.senderId));
      const isImageMsg = dto.messageType === 'IMAGE';
      const parsedDate = parseServerTimestamp(dto.createdAt);
      const parsedMs = parsedDate ? parsedDate.getTime() : Number.NaN;

      const senderAvatarUrl = isMe
        ? (currentUser?.avatarUrl ??
            dto.senderAvatarUrl ??
            matchedMember?.avatarUrl ??
            null)
        : (matchedMember?.avatarUrl ?? dto.senderAvatarUrl ?? null);

      return {
        id: dto.messageId,
        senderName: isMe ? "Bạn" : dto.senderName,
        senderRole: matchedMember?.role ?? "COLLABORATOR",
        avatarBgColor,
        senderAvatarUrl,
        content: isImageMsg ? "" : dto.content,
        imageUrl: isImageMsg ? dto.content : null,
        timestamp: formatChatTimestamp(dto.createdAt),
        isMe,
        createdAtMs: Number.isNaN(parsedMs) ? undefined : parsedMs,
      };
    });
  }, [
    trip,
    chatMessagesQuery.data,
    numericCurrentUserId,
    currentUser,
    displayMembers,
  ]);

  const apiMappedPolls: EnrichedPollItem[] = useMemo(() => {
    if (!trip) return [];
    const rawPolls = pollsQuery.data ?? [];
    return rawPolls.map((dto) => ({
      id: dto.pollId,
      question: dto.question,
      createdBy: dto.createdByName,
      createdById: dto.createdById,
      createdAt: formatChatTimestamp(dto.createdAt),
      isClosed: dto.status === "CLOSED",
      options: dto.options.map((opt) => ({
        id: String(opt.optionId),
        label: opt.optionText,
        votes: opt.voteCount,
        votedByMe: opt.votedByMe,
        voterIds: opt.voterIds,
      })),
    }));
  }, [trip, pollsQuery.data]);

  const displayMessages: ChatMessageWithImage[] = trip
    ? apiMappedMessages
    : (messages ?? localMessages);
  const displayPolls: EnrichedPollItem[] = trip
    ? apiMappedPolls
    : ((polls as EnrichedPollItem[]) ?? localPolls);
  const isSendingChat =
    sendChatMessageMutation.isPending || sendChatImageMutation.isPending;
  const isAiCommandInput = Boolean(
    trip && !pendingImageFile && AI_PREFIX_REGEX.test(chatInput.trim())
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayMessages.length]);

  useEffect(() => {
    if (!lightboxImage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxImage(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxImage]);

  const handleGenerateInviteLink = async (): Promise<string> => {
    if (!trip || !isTripOwner) return resolvedInviteLink ?? "";
    setActionError(null);
    try {
      const res = await createInviteLinkMutation.mutateAsync("COLLABORATOR");
      return res.inviteLink;
    } catch (err) {
      setActionError(
        extractCollabError(
          err,
          "Không thể tạo đường dẫn mời tham gia chuyến đi.",
        ),
      );
      return "";
    }
  };

  const handleCopyInlineLink = async () => {
    let link = resolvedInviteLink;
    if (!link && trip && isTripOwner) {
      link = await handleGenerateInviteLink();
    }
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Ignore clipboard permission errors
    }
    setCopiedInline(true);
    setTimeout(() => setCopiedInline(false), 2000);
  };

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottomBtn(distanceFromBottom > 100);
  };

  const scrollToLatestMessage = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    setShowScrollBottomBtn(false);
    void onMarkMessagesRead?.();
  };

  const handleToggleMute = async () => {
    const nextMuted = !mutedState;
    setLocalMuted(nextMuted);
    await onToggleMuteChat?.(nextMuted);
  };

  const handleSelectChatImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const imgErr = validateChatImageFile(file);
    if (imgErr) {
      setActionError(imgErr);
      e.target.value = "";
      return;
    }
    setActionError(null);

    if (pendingImagePreview) {
      URL.revokeObjectURL(pendingImagePreview);
    }

    setPendingImageFile(file);
    setPendingImagePreview(URL.createObjectURL(file));
    e.target.value = "";
  };

  const clearPendingImage = () => {
    if (pendingImagePreview) {
      URL.revokeObjectURL(pendingImagePreview);
    }
    setPendingImageFile(null);
    setPendingImagePreview(null);
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if ((!trimmed && !pendingImageFile) || isSendingChat) return;

    setActionError(null);

    if (trip && !pendingImageFile && AI_PREFIX_REGEX.test(trimmed)) {
      const extractedInstruction = trimmed.replace(AI_PREFIX_REGEX, "").trim();
      setChatInput("");
      setAiCopilotInitialInstruction(extractedInstruction);
      setIsAiCopilotOpen(true);
      return;
    }

    if (trip) {
      try {
        if (pendingImageFile) {
          await sendChatImageMutation.mutateAsync(pendingImageFile);
        }
        if (trimmed) {
          await sendChatMessageMutation.mutateAsync(trimmed);
        }
        setChatInput("");
        clearPendingImage();
        void onMarkMessagesRead?.();
      } catch (err) {
        setActionError(
          extractCollabError(
            err,
            "Không thể gửi tin nhắn hoặc tải ảnh lên lúc này. Vui lòng thử lại.",
          ),
        );
      }
      return;
    }

    if (onSendMessage) {
      await onSendMessage(trimmed, pendingImageFile);
    } else {
      const localImgUrl = pendingImageFile
        ? URL.createObjectURL(pendingImageFile)
        : undefined;

      setLocalMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          senderName: currentUser?.username || 'Bạn',
          senderRole: isTripOwner ? 'OWNER' : 'COLLABORATOR',
          avatarBgColor: 'bg-[#C84662] text-white',
          senderAvatarUrl: currentUser?.avatarUrl ?? null,
          content: trimmed,
          imageUrl: localImgUrl,
          timestamp: "Vừa xong",
          isMe: true,
        },
      ]);
    }

    setChatInput("");
    clearPendingImage();
  };

  const togglePollExpand = (
    pollId: string | number,
    currentlyExpanded: boolean,
  ) => {
    const key = String(pollId);
    setExpandedPollIds((prev) => ({
      ...prev,
      [key]: !currentlyExpanded,
    }));
  };

  const handleToggleVote = async (
    pollId: string | number,
    optionId: string,
  ) => {
    setActionError(null);

    if (trip) {
      const targetPoll = displayPolls.find(
        (p) => String(p.id) === String(pollId),
      );
      if (!targetPoll || targetPoll.isClosed) return;

      const targetOpt = targetPoll.options.find(
        (o) => String(o.id) === String(optionId),
      );
      try {
        if (targetOpt?.votedByMe) {
          await unvotePollMutation.mutateAsync({ pollId });
        } else {
          await votePollMutation.mutateAsync({ pollId, optionId });
        }
      } catch (err) {
        setActionError(
          extractCollabError(err, "Không thể cập nhật phiếu bình chọn."),
        );
      }
      return;
    }

    if (onVoteOption) {
      await onVoteOption(pollId, optionId);
      return;
    }

    setLocalPolls((prev) =>
      prev.map((poll) => {
        if (poll.id !== pollId) return poll;
        return {
          ...poll,
          options: poll.options.map((opt) => {
            if (opt.id !== optionId) return opt;
            const nextVoted = !opt.votedByMe;
            return {
              ...opt,
              votedByMe: nextVoted,
              votes: Math.max(0, opt.votes + (nextVoted ? 1 : -1)),
            };
          }),
        };
      }),
    );
  };

  const handleClosePoll = async (pollId: string | number) => {
    if (!trip) return;
    setActionError(null);
    try {
      await closePollMutation.mutateAsync(pollId);
    } catch (err) {
      setActionError(
        extractCollabError(err, "Không thể đóng cuộc bình chọn này."),
      );
    }
  };

  const handleDeletePoll = async (pollId: string | number) => {
    if (!trip) return;
    setActionError(null);
    try {
      await deletePollMutation.mutateAsync(pollId);
    } catch (err) {
      setActionError(
        extractCollabError(err, "Không thể xóa cuộc bình chọn này."),
      );
    }
  };

  const handleOptionChange = (index: number, value: string) => {
    setPollOptions((prev) =>
      prev.map((opt, idx) => (idx === index ? value : opt)),
    );
  };

  const handleAddOptionField = () => {
    setPollOptions((prev) => [...prev, ""]);
  };

  const handleRemoveOptionField = (index: number) => {
    if (pollOptions.length <= 2) return;
    setPollOptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreatePollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = pollQuestion.trim();
    const optList = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!q || optList.length < 2 || createPollMutation.isPending) return;

    setActionError(null);

    if (trip) {
      try {
        const created = await createPollMutation.mutateAsync({
          question: q,
          options: optList,
        });
        setExpandedPollIds((prev) => ({
          ...prev,
          [String(created.pollId)]: true,
        }));
        setPollQuestion("");
        setPollOptions(["", ""]);
        setIsCreatingPoll(false);
      } catch (err) {
        setActionError(
          extractCollabError(err, "Không thể tạo cuộc bình chọn mới."),
        );
      }
      return;
    }

    if (onCreatePoll) {
      await onCreatePoll(q, optList);
    } else {
      const newId = Date.now();
      const created: EnrichedPollItem = {
        id: newId,
        question: q,
        createdBy: currentUser?.username || "Bạn",
        createdAt: "Vừa tạo",
        options: optList.map((label, idx) => ({
          id: `opt-${newId}-${idx}`,
          label,
          votes: 0,
          votedByMe: false,
        })),
      };
      setLocalPolls((prev) => [created, ...prev]);
      setExpandedPollIds((prev) => ({ ...prev, [String(newId)]: true }));
    }

    setPollQuestion("");
    setPollOptions(["", ""]);
    setIsCreatingPoll(false);
  };

  const handleChangeMemberRole = async (
    memberId: string | number,
    nextRole: CollaboratorRole,
  ) => {
    if (!trip) {
      setLocalMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role: nextRole } : m)),
      );
    }
    const target = displayMembers.find((m) => m.id === memberId);
    if (target && onUpdateMember) {
      await onUpdateMember(memberId, target.name, target.email);
    }
  };

  const handleRemoveMember = async (memberId: string | number) => {
    setActionError(null);
    if (trip) {
      try {
        await removeCollaboratorMutation.mutateAsync(memberId);
        if (
          resolvedCurrentUserId !== null &&
          String(memberId) === String(resolvedCurrentUserId) &&
          !isTripOwner
        ) {
          closeInviteModal();
          router.push("/my-trips");
        }
      } catch (err) {
        setActionError(
          extractCollabError(err, "Không thể xóa thành viên khỏi chuyến đi."),
        );
      }
      return;
    }

    setLocalMembers((prev) => prev.filter((m) => m.id !== memberId));
    await onDeleteMember?.(memberId);
  };

  const collabQueryError = collaboratorsQuery.error
    ? extractCollabError(
        collaboratorsQuery.error,
        "Không thể tải danh sách thành viên chuyến đi.",
      )
    : chatMessagesQuery.error
      ? extractCollabError(
          chatMessagesQuery.error,
          "Không thể tải lịch sử trò chuyện.",
        )
      : pollsQuery.error
        ? extractCollabError(
            pollsQuery.error,
            "Không thể tải danh sách bình chọn.",
          )
        : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-6 space-y-5 animate-in fade-in duration-200 min-w-0">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-[#1F1A24]">
            Không gian cộng tác nhóm
          </h2>
          <p className="text-sm text-[#5A5263]">
            Trao đổi lịch trình, quản lý thành viên và bình chọn cùng cả đội.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBDDCE] bg-[#BBDDCE]/35 px-3 py-1 text-xs font-semibold text-[#1F7A63]">
          <span className="h-2 w-2 rounded-full bg-[#1F7A63]" />
          {displayMembers.length} thành viên đang tham gia
          {typeof unreadCount === 'number' && unreadCount > 0 ? ` • ${unreadCount} mới` : ''}
        </span>
      </div>

      {(actionError || collabQueryError) && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E3919F]/60 bg-[#F2C0BD]/30 px-4 py-3 text-sm font-medium text-[#9F1239]">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError ?? collabQueryError}</span>
          </div>
          {actionError && (
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="rounded-lg p-1 text-[#BE123C] hover:bg-white/60 cursor-pointer shrink-0"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Bố cục 2 cột Split View (65% Chat / 35% Members + Polls) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Cột trái (65%): Chat nhóm luôn mở sẵn */}
        <div className="pastel-shadow flex h-[620px] flex-col overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white lg:col-span-8 min-w-0">
          {/* Chat Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#EFE7E9] px-4 sm:px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C84662]">
                <MessageCircle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] font-bold text-[#1F1A24] truncate">
                  Chat nhóm{trip?.name ? ` • ${trip.name}` : ''}
                </h3>
                <p className="text-xs text-[#5A5263] tabular-nums">
                  {displayMessages.length} tin nhắn • Đồng bộ tức thì
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:flex -space-x-2">
                {displayMembers.slice(0, 4).map((m, idx) => (
                  <UserAvatar
                    key={m.id}
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    title={`@${m.name}`}
                    sizeClassName="h-7 w-7 text-[10px]"
                    fallbackClassName={m.avatarBgColor || getAvatarTone(idx)}
                    className="ring-2 ring-white"
                  />
                ))}
              </div>

              {trip && (
                <button
                  type="button"
                  onClick={() => {
                    setAiCopilotInitialInstruction("");
                    setIsAiCopilotOpen(true);
                  }}
                  title="Mở AI Thư ký nhóm để tóm tắt chat và tạo việc nhanh"
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#F5D0D6] bg-[#FDF2F4] px-2.5 py-1 text-xs font-semibold text-[#C84662] transition-colors hover:bg-[#C84662] hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI Thư ký</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  void handleToggleMute();
                }}
                title={
                  mutedState
                    ? 'Đang tắt thông báo chat (bấm để bật)'
                    : 'Tắt thông báo chat'
                }
                aria-label={
                  mutedState ? 'Bật thông báo chat' : 'Tắt thông báo chat'
                }
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  mutedState
                    ? 'border-[#D5E8A8] bg-[#E9F6CE]/65 text-[#3F6212]'
                    : 'border-[#EFE7E9] bg-[#FCF8F9] text-[#5A5263] hover:bg-[#FDF2F4] hover:text-[#C84662]'
                }`}
              >
                {mutedState ? (
                  <>
                    <BellOff className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Đã tắt</span>
                  </>
                ) : (
                  <Bell className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="relative min-h-0 flex-1">
            <div
              ref={chatScrollRef}
              onScroll={handleChatScroll}
              className="custom-scrollbar h-full space-y-4 overflow-y-auto bg-[#FCF9FA] p-4 sm:p-5"
            >
              {trip && chatMessagesQuery.isLoading ? (
                <div className="flex h-full flex-col items-center justify-center py-10 text-sm font-medium text-[#5A5263]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#C84662]" />
                  <span className="mt-2">Đang tải lịch sử trò chuyện...</span>
                </div>
              ) : displayMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center py-10">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F4] text-[#C84662]">
                    <MessageSquare className="h-6 w-6" />
                  </div>
                  <p className="mt-3 text-[15px] font-bold text-[#1F1A24]">
                    Chưa có tin nhắn nào trong nhóm
                  </p>
                  <p className="mt-1 max-w-xs text-sm text-[#5A5263]">
                    Gửi tin nhắn hoặc chia sẻ hình ảnh để mọi người cùng thống nhất lịch trình nhé!
                  </p>
                </div>
              ) : (
                displayMessages.map((msg) => {
                  const resolvedImg = msg.imageUrl ?? msg.attachmentUrl ?? null;
                  const hasText = Boolean(msg.content?.trim());

                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2.5 ${
                        msg.isMe ? 'justify-end' : ''
                      }`}
                    >
                      {!msg.isMe && (
                        <UserAvatar
                          name={msg.senderName}
                          avatarUrl={msg.senderAvatarUrl}
                          sizeClassName="h-8 w-8 text-xs"
                          fallbackClassName={msg.avatarBgColor}
                          className="shadow-sm"
                        />
                      )}

                      <div className="max-w-[80%] sm:max-w-[74%]">
                        <div
                          className={`mb-1 text-xs font-medium text-[#5A5263] ${
                            msg.isMe ? 'text-right' : ''
                          }`}
                        >
                          {msg.isMe ? 'Bạn' : `@${msg.senderName}`} •{' '}
                          {msg.timestamp}
                        </div>

                        <div
                          className={`rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed shadow-sm ${
                            msg.isMe
                              ? 'rounded-br-sm bg-[#C84662] text-white'
                              : 'rounded-bl-sm border border-[#EFE7E9] bg-white text-[#1F1A24]'
                          }`}
                        >
                          {resolvedImg && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImage({
                                  url: resolvedImg,
                                  senderName: msg.senderName,
                                  timestamp: msg.timestamp,
                                  caption: hasText ? msg.content : undefined,
                                })
                              }
                              title="Bấm để phóng to ảnh"
                              className={`group relative block overflow-hidden rounded-xl border ${
                                msg.isMe
                                  ? 'border-white/25 bg-[#AD354F]/30'
                                  : 'border-[#EFE7E9] bg-[#FCF8F9]'
                              } ${hasText ? 'mb-2' : ''} cursor-zoom-in`}
                            >
                              <img
                                src={resolvedImg}
                                alt={`Ảnh từ ${msg.senderName}`}
                                className="max-h-56 w-auto max-w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                              />
                              <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-[#1F1A24]/70 px-2 py-1 text-[10px] font-bold text-white opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100">
                                <ZoomIn className="h-3 w-3" />
                                <span>Phóng to</span>
                              </span>
                            </button>
                          )}

                          {hasText && (
                            <p className="whitespace-pre-wrap break-words">
                              {msg.content}
                            </p>
                          )}
                        </div>
                      </div>

                      {msg.isMe && (
                        <UserAvatar
                          name={
                            currentUser?.displayName ||
                            currentUser?.username ||
                            msg.senderName
                          }
                          avatarUrl={
                            currentUser?.avatarUrl ?? msg.senderAvatarUrl
                          }
                          sizeClassName="h-8 w-8 text-xs"
                          fallbackClassName={msg.avatarBgColor}
                          className="shadow-sm"
                        />
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {showScrollBottomBtn && (
              <button
                type="button"
                onClick={scrollToLatestMessage}
                title="Cuộn xuống tin nhắn mới nhất"
                aria-label="Cuộn xuống tin nhắn mới nhất"
                className="absolute bottom-3 right-3.5 z-10 inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EFE7E9] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#C84662] shadow-md transition-all hover:bg-[#FDF2F4]"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                <span>Mới nhất</span>
              </button>
            )}
          </div>

          {/* Pending Image Preview */}
          {pendingImagePreview && pendingImageFile && (
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#EFE7E9] bg-[#FDF2F4]/60 px-4 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={pendingImagePreview}
                  alt={pendingImageFile.name}
                  className="h-11 w-11 shrink-0 rounded-xl border border-[#F5D0D6] object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#1F1A24]">
                    {pendingImageFile.name}
                  </p>
                  <p className="text-[11px] font-medium text-[#C84662]">
                    {(pendingImageFile.size / 1024).toFixed(0)} KB • Sẵn sàng gửi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearPendingImage}
                aria-label="Hủy ảnh đính kèm"
                className="cursor-pointer rounded-lg p-1.5 text-[#5A5263] transition-colors hover:bg-white hover:text-[#BE123C]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Chat Input */}
          <form
            onSubmit={handleChatSubmit}
            className="flex shrink-0 items-center gap-2.5 border-t border-[#EFE7E9] bg-white p-3.5"
          >
            <input
              ref={chatImageInputRef}
              type="file"
              accept="image/*"
              onChange={handleSelectChatImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => chatImageInputRef.current?.click()}
              title="Đính kèm hình ảnh"
              aria-label="Đính kèm hình ảnh"
              className={`inline-flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                pendingImageFile
                  ? 'border-[#C84662] bg-[#FDF2F4] text-[#C84662]'
                  : 'border-[#EFE7E9] bg-[#FCF9FA] text-[#5A5263] hover:border-[#E3919F] hover:bg-[#FDF2F4] hover:text-[#C84662]'
              }`}
            >
              <ImagePlus className="h-4 w-4" />
            </button>

            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                pendingImageFile
                  ? 'Thêm chú thích cho ảnh...'
                  : 'Nhắn tin cho cả nhóm... (gõ @ai để nhờ AI tạo việc)'
              }
              className="min-w-0 flex-1 rounded-xl border border-[#EFE7E9] bg-[#FCF9FA] px-4 py-2.5 text-[15px] text-[#1F1A24] placeholder:text-[#5A5263] outline-none transition focus:border-[#C84662] focus:bg-white focus:ring-2 focus:ring-[#C84662]/15"
            />
            <button
              type="submit"
              disabled={(!chatInput.trim() && !pendingImageFile) || isSendingChat}
              className="inline-flex h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#C84662] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#AD354F] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSendingChat ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="hidden sm:inline">Đang gửi...</span>
                </>
              ) : isAiCommandInput ? (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Hỏi AI</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Gửi</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Cột phải (35%): Xếp dọc 2 khối Thành viên + Bình chọn */}
        <aside className="space-y-5 lg:col-span-4 min-w-0">
          {/* Khối trên: Thành viên & Mời nhanh */}
          <div className="pastel-shadow rounded-2xl border border-[#EFE7E9] bg-white p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="h-4 w-4 text-[#C84662] shrink-0" />
                <h3 className="text-[15px] font-bold text-[#1F1A24] truncate">
                  Thành viên ({displayMembers.length})
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setShowManageMembers((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#5A5263] transition hover:bg-[#FDF2F4] hover:text-[#C84662] cursor-pointer shrink-0"
                title="Quản lý thành viên"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>Quản lý</span>
              </button>
            </div>

            {/* Dãy avatar thành viên */}
            {collaboratorsQuery.isLoading ? (
              <div className="py-3 text-center text-xs text-[#5A5263] animate-pulse">
                Đang tải thành viên...
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {displayMembers.map((m, idx) => (
                  <div
                    key={m.id}
                    className="inline-flex items-center gap-2 rounded-full border border-[#EFE7E9] bg-[#FCF8F9] py-1 pl-1 pr-3"
                  >
                    <UserAvatar
                      name={m.name}
                      avatarUrl={m.avatarUrl}
                      sizeClassName="h-7 w-7 text-[11px]"
                      fallbackClassName={m.avatarBgColor || getAvatarTone(idx)}
                    />
                    <span className="text-sm font-medium text-[#1F1A24]">
                      @{m.name}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Danh sách quản lý quyền thành viên (thu gọn mặc định) */}
            {showManageMembers && (
              <div className="divide-y divide-[#EFE7E9]/80 rounded-xl bg-[#FCF8F9] px-3 py-1">
                {displayMembers.map((member, idx) => {
                  const isOwner = member.role === 'OWNER';
                  const isSelf = Boolean(
                    (resolvedCurrentUserId !== null &&
                      String(member.id) === String(resolvedCurrentUserId)) ||
                      (currentUser &&
                        (member.email === currentUser.email ||
                          member.name === currentUser.username))
                  );
                  const canRemove =
                    !isOwner && (isTripOwner || isSelf || !trip);

                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          name={member.name}
                          avatarUrl={member.avatarUrl}
                          sizeClassName="h-7 w-7 text-[11px]"
                          fallbackClassName={
                            member.avatarBgColor || getAvatarTone(idx)
                          }
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-tight text-[#1F1A24] truncate">
                            {member.name}
                            {isSelf && (
                              <span className="ml-1 text-[11px] font-semibold text-[#C84662]">
                                (Bạn)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[#5A5263] truncate">
                            {member.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isOwner ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#C84662] px-2 py-0.5 text-[10px] font-semibold text-white">
                            <Crown className="h-3 w-3" />
                            <span>Chủ</span>
                          </span>
                        ) : (
                          <span className="rounded-full border border-[#EFE7E9] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#5A5263]">
                            Thành viên
                          </span>
                        )}
                        {canRemove && (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteMember(member)}
                            title={
                              isSelf && !isTripOwner
                                ? 'Rời khỏi chuyến đi'
                                : `Xóa ${member.name}`
                            }
                            className="rounded-lg p-1 text-[#5A5263] hover:bg-rose-50 hover:text-[#BE123C] cursor-pointer"
                          >
                            {isSelf && !isTripOwner ? (
                              <LogOut className="h-3.5 w-3.5" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div className="py-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={openInviteModal}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C84662] hover:underline cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Mở hộp thoại chia sẻ & quyền</span>
                  </button>
                  {(!trip || isTripOwner) && (
                    <button
                      type="button"
                      disabled={createInviteLinkMutation.isPending}
                      onClick={() => {
                        void handleGenerateInviteLink();
                      }}
                      title="Làm mới link mời"
                      className="rounded-lg p-1 text-[#5A5263] hover:bg-white hover:text-[#C84662] cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          createInviteLinkMutation.isPending ? 'animate-spin' : ''
                        }`}
                      />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Nút Sao chép link mời 1-click */}
            {(!trip || isTripOwner) ? (
              <button
                type="button"
                disabled={createInviteLinkMutation.isPending}
                onClick={() => {
                  void handleCopyInlineLink();
                }}
                className={`flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition cursor-pointer disabled:opacity-60 ${
                  copiedInline
                    ? 'border-[#1F7A63] bg-[#1F7A63] text-white'
                    : 'border-[#BBDDCE] bg-[#BBDDCE]/35 text-[#1F7A63] hover:bg-[#1F7A63] hover:text-white'
                }`}
              >
                {createInviteLinkMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang tạo link mời...</span>
                  </>
                ) : copiedInline ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Đã sao chép!</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-4 w-4" />
                    <span>Sao chép link mời</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={openInviteModal}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#EFE7E9] bg-[#FCF8F9] py-2.5 text-sm font-semibold text-[#5A5263] transition hover:bg-[#FDF2F4] hover:text-[#C84662] cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
                <span>Xem thông tin thành viên</span>
              </button>
            )}
          </div>

          {/* Khối dưới: Bình chọn (Polls) — ẩn form tạo mặc định */}
          <div className="pastel-shadow rounded-2xl border border-[#EFE7E9] bg-white p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BarChart3 className="h-4 w-4 text-[#C84662] shrink-0" />
                <h3 className="text-[15px] font-bold text-[#1F1A24] truncate">
                  Bình chọn ({displayPolls.length})
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setIsCreatingPoll(!isCreatingPoll)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#E3919F]/60 bg-[#FDF2F4] px-2.5 py-1.5 text-xs font-semibold text-[#C84662] transition hover:bg-[#C84662] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isCreatingPoll ? 'Ẩn form' : 'Tạo bình chọn'}</span>
              </button>
            </div>

            {isCreatingPoll && (
              <form
                onSubmit={handleCreatePollSubmit}
                className="space-y-2.5 rounded-xl border border-[#EFE7E9] bg-[#FCF8F9] p-3.5"
              >
                <input
                  type="text"
                  required
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Câu hỏi bình chọn..."
                  className="w-full rounded-lg border border-[#EFE7E9] bg-white px-3 py-2 text-sm text-[#1F1A24] placeholder:text-[#5A5263] focus:border-[#C84662] focus:outline-none"
                />

                <div className="space-y-2">
                  {pollOptions.map((optValue, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        required={idx < 2}
                        value={optValue}
                        onChange={(e) =>
                          handleOptionChange(idx, e.target.value)
                        }
                        placeholder={`Lựa chọn ${idx + 1}`}
                        className="min-w-0 flex-1 rounded-lg border border-[#EFE7E9] bg-white px-3 py-2 text-sm text-[#1F1A24] placeholder:text-[#5A5263] focus:border-[#C84662] focus:outline-none"
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveOptionField(idx)}
                          aria-label={`Xóa lựa chọn ${idx + 1}`}
                          className="cursor-pointer rounded-lg p-1.5 text-[#5A5263] hover:bg-rose-50 hover:text-[#BE123C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAddOptionField}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#F5D0D6] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#C84662] hover:bg-[#FDF2F4]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Thêm lựa chọn</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsCreatingPoll(false)}
                      className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#5A5263] hover:bg-[#F2C0BD]/30"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={createPollMutation.isPending}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#C84662] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AD354F] disabled:opacity-60"
                    >
                      {createPollMutation.isPending && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      <span>Đăng</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {trip && pollsQuery.isLoading ? (
              <div className="rounded-xl border border-[#EFE7E9] bg-[#FCF8F9] p-6 text-center text-xs font-medium text-[#5A5263]">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#C84662]" />
                <p className="mt-2">Đang tải danh sách bình chọn...</p>
              </div>
            ) : displayPolls.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#EFE7E9] bg-[#FCF8F9] p-6 text-center">
                <Vote className="mx-auto h-6 w-6 text-[#E3919F]" />
                <p className="mt-2 text-sm font-bold text-[#1F1A24]">
                  Chưa có bình chọn nào
                </p>
                <p className="mt-1 text-xs text-[#5A5263]">
                  Tạo bình chọn để cả nhóm chốt quán ăn, khách sạn hoặc giờ xuất phát.
                </p>
              </div>
            ) : (
              <div className="space-y-3 custom-scrollbar max-h-[400px] overflow-y-auto pr-0.5">
                {displayPolls.map((poll, pollIdx) => {
                  const totalVotes = poll.options.reduce(
                    (sum, o) => sum + o.votes,
                    0
                  );
                  const storedExpanded = expandedPollIds[String(poll.id)];
                  const isExpanded =
                    storedExpanded !== undefined ? storedExpanded : pollIdx === 0;
                  const canManagePoll = Boolean(
                    trip &&
                      (isTripOwner ||
                        (numericCurrentUserId !== null &&
                          poll.createdById !== undefined &&
                          Number(poll.createdById) === numericCurrentUserId))
                  );

                  return (
                    <div
                      key={poll.id}
                      className="rounded-xl border border-[#EFE7E9]/80 bg-[#FCF8F9] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => togglePollExpand(poll.id, isExpanded)}
                          aria-expanded={isExpanded}
                          className="flex min-w-0 flex-1 cursor-pointer items-start justify-between gap-2 text-left"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-bold text-[#1F1A24]">
                                {poll.question}
                              </p>
                              {poll.isClosed && (
                                <span className="inline-flex items-center gap-0.5 rounded-md border border-[#EFE7E9] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#5A5263]">
                                  <Lock className="h-2.5 w-2.5" />
                                  Đã đóng
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[#5A5263] tabular-nums">
                              {totalVotes} phiếu • {poll.createdBy}
                            </p>
                          </div>
                          <ChevronDown
                            className={`mt-0.5 h-4 w-4 shrink-0 text-[#5A5263] transition-transform ${
                              isExpanded ? 'rotate-180 text-[#C84662]' : ''
                            }`}
                          />
                        </button>

                        {canManagePoll && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            {!poll.isClosed && (
                              <button
                                type="button"
                                disabled={closePollMutation.isPending}
                                onClick={() => {
                                  void handleClosePoll(poll.id);
                                }}
                                title="Đóng bình chọn"
                                aria-label="Đóng bình chọn"
                                className="cursor-pointer rounded-lg p-1 text-[#5A5263] hover:bg-[#E9F6CE]/60 hover:text-[#3F6212] disabled:opacity-50"
                              >
                                <Lock className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={deletePollMutation.isPending}
                              onClick={() => {
                                void handleDeletePoll(poll.id);
                              }}
                              title="Xóa bình chọn"
                              aria-label="Xóa bình chọn"
                              className="cursor-pointer rounded-lg p-1 text-[#5A5263] hover:bg-rose-50 hover:text-[#BE123C] disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {isExpanded && (
                        <div className="space-y-2">
                          {poll.options.map((opt) => {
                            const pct =
                              totalVotes > 0
                                ? Math.round((opt.votes / totalVotes) * 100)
                                : 0;
                            const voters = resolveOptionVoters(
                              opt,
                              displayMembers,
                              numericCurrentUserId
                            );

                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={Boolean(poll.isClosed)}
                                onClick={() => {
                                  void handleToggleVote(poll.id, opt.id);
                                }}
                                className={`relative w-full overflow-hidden rounded-lg border text-left transition ${
                                  poll.isClosed
                                    ? 'cursor-not-allowed opacity-80'
                                    : 'cursor-pointer'
                                } ${
                                  opt.votedByMe
                                    ? 'border-[#C84662] bg-[#F2C0BD]/40'
                                    : 'border-[#EFE7E9] bg-[#F2C0BD]/25 hover:border-[#E3919F]'
                                } px-3 py-2`}
                              >
                                <div
                                  style={{ width: `${pct}%` }}
                                  className={`absolute inset-y-0 left-0 bg-[#E3919F] transition-all duration-300 ${
                                    opt.votedByMe ? 'opacity-65' : 'opacity-40'
                                  }`}
                                />
                                <div className="relative space-y-1">
                                  <div className="flex items-center justify-between gap-2 text-sm">
                                    <span
                                      className={`flex items-center gap-1.5 font-semibold ${
                                        opt.votedByMe
                                          ? 'text-[#7A1B31]'
                                          : 'text-[#1F1A24]'
                                      }`}
                                    >
                                      {opt.votedByMe && (
                                        <CheckCircle2 className="h-4 w-4 text-[#C84662] shrink-0" />
                                      )}
                                      <span>{opt.label}</span>
                                    </span>
                                    <span
                                      className={`text-xs font-extrabold tabular-nums shrink-0 ${
                                        opt.votedByMe
                                          ? 'text-[#7A1B31]'
                                          : 'text-[#1F1A24]'
                                      }`}
                                    >
                                      {pct}%
                                    </span>
                                  </div>
                                  {voters.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      {voters.map((voterName, idx) => (
                                        <span
                                          key={`${opt.id}-voter-${idx}`}
                                          className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                            voterName === 'Bạn'
                                              ? 'bg-[#C84662] text-white'
                                              : 'bg-white/80 text-[#5A5263]'
                                          }`}
                                        >
                                          {voterName}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Lightbox phóng to hình ảnh trong Chat */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1A24]/85 p-4 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#1F1A24] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 text-white">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">
                  Ảnh gửi bởi {lightboxImage.senderName}
                </p>
                <p className="text-xs text-white/70">
                  {lightboxImage.timestamp}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Đóng xem ảnh phóng to"
                className="cursor-pointer rounded-xl bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex min-h-0 flex-1 items-center justify-center bg-black/60 p-3">
              <img
                src={lightboxImage.url}
                alt={`Ảnh phóng to từ ${lightboxImage.senderName}`}
                className="max-h-[72vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>

            {lightboxImage.caption && (
              <div className="border-t border-white/10 bg-[#1F1A24] px-4 py-2.5 text-sm text-white/90">
                {lightboxImage.caption}
              </div>
            )}
          </div>
        </div>
      )}

      <DeleteConfirmModal
        isOpen={Boolean(pendingDeleteMember)}
        onClose={() => setPendingDeleteMember(null)}
        onConfirm={async () => {
          if (!pendingDeleteMember) return;
          const targetId = pendingDeleteMember.id;
          setPendingDeleteMember(null);
          await handleRemoveMember(targetId);
        }}
        title={
          pendingDeleteMember &&
          resolvedCurrentUserId !== null &&
          String(pendingDeleteMember.id) === String(resolvedCurrentUserId) &&
          !isTripOwner
            ? 'RỜI KHỎI CHUYẾN ĐI'
            : 'XÁC NHẬN XÓA THÀNH VIÊN'
        }
        description={
          pendingDeleteMember
            ? `Bạn có chắc muốn xóa @${pendingDeleteMember.name} (${pendingDeleteMember.email}) khỏi chuyến đi?`
            : ''
        }
        warningText="Người này sẽ không còn quyền xem hoặc chỉnh sửa chuyến đi."
        confirmLabel={
          pendingDeleteMember &&
          resolvedCurrentUserId !== null &&
          String(pendingDeleteMember.id) === String(resolvedCurrentUserId) &&
          !isTripOwner
            ? 'Rời chuyến đi'
            : 'Xóa thành viên'
        }
        isLoading={removeCollaboratorMutation.isPending}
      />

      {/* Modal Chia sẻ chuyến đi */}
      <InviteCollaboratorModal
        isOpen={isInviteModalOpen}
        onClose={closeInviteModal}
        members={displayMembers}
        inviteLink={resolvedInviteLink}
        realMode={Boolean(trip)}
        canManageInvite={trip ? isTripOwner : true}
        currentUserId={resolvedCurrentUserId}
        isGeneratingLink={createInviteLinkMutation.isPending}
        errorMessage={actionError}
        friends={friendsListQuery.data ?? []}
        isLoadingFriends={friendsListQuery.isLoading}
        addingFriendId={addingFriendId}
        onAddFriend={handleQuickAddFriend}
        onOpenFriendsPage={() => {
          closeInviteModal();
          router.push("/friends");
        }}
        onRegenerateLink={handleGenerateInviteLink}
        onChangeRole={handleChangeMemberRole}
        onRemoveMember={handleRemoveMember}
      />

      {trip && (
        <AiChatCopilotModal
          isOpen={isAiCopilotOpen}
          onClose={() => setIsAiCopilotOpen(false)}
          trip={trip}
          currentUserId={numericCurrentUserId}
          initialInstruction={aiCopilotInitialInstruction}
          onPostSummaryToChat={async (summaryText) => {
            await sendChatMessageMutation.mutateAsync(summaryText);
          }}
        />
      )}
    </div>
  );
};

export default CollabTab;
