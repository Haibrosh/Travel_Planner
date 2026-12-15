'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowDown,
  BarChart3,
  Bell,
  BellOff,
  Check,
  ChevronDown,
  Copy,
  Crown,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Users,
  Vote,
  X,
  ZoomIn,
} from 'lucide-react';
import type { TripResponse } from '@/types/trip';
import type {
  ChatMessageItem,
  CollaboratorMember,
  CollaboratorRole,
  PollItem,
  PollOptionItem,
} from '@/mocks/collabData';
import { useCollabUiStore } from '@/store/useCollabUiStore';
import { InviteCollaboratorModal } from '@/components/modals/InviteCollaboratorModal';
import {
  useCollaboratorsQuery,
  useCreateInviteLinkMutation,
  useRemoveCollaboratorMutation,
} from '@/hooks/useCollaborators';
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
} from '@/hooks/useCollab';
import { validateChatImageFile } from '@/services/collab.service';
import { useAuthStore } from '@/store/useAuthStore';
import DeleteConfirmModal from '@/components/modals/DeleteConfirmModal';

export interface MemberItem {
  id: string | number;
  name: string;
  email: string;
  avatarBgColor: string;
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

export interface EnrichedPollItem extends Omit<PollItem, 'options'> {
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
  onSendMessage?: (text: string, imageFile?: File | null) => void | Promise<void>;
  onMarkMessagesRead?: () => void | Promise<void>;
  onToggleMuteChat?: (nextMuted: boolean) => void | Promise<void>;
  onVoteOption?: (
    pollId: string | number,
    optionId: string
  ) => void | Promise<void>;
  onCreatePoll?: (question: string, options: string[]) => void | Promise<void>;
  onUpdateMember?: (
    id: string | number,
    newName: string,
    newEmail: string
  ) => void | Promise<void>;
  onDeleteMember?: (id: string | number) => void | Promise<void>;
}

type CollabSectionKey = 'members' | 'chat' | 'polls';

const AVATAR_PALETTE = [
  'bg-teal-600',
  'bg-emerald-700',
  'bg-sky-700',
  'bg-indigo-600',
  'bg-slate-800',
];

function normalizeCollaborators(
  rawMembers?: ReadonlyArray<CollaboratorMember | MemberItem>
): CollaboratorMember[] {
  if (!rawMembers || rawMembers.length === 0) {
    return [];
  }

  return rawMembers.map((m): CollaboratorMember => {
    const resolvedRole: CollaboratorRole =
      'role' in m && m.role
        ? m.role
        : 'isLeader' in m && m.isLeader
          ? 'OWNER'
          : 'COLLABORATOR';

    return {
      id: m.id,
      name: m.name,
      email: m.email,
      role: resolvedRole,
      avatarBgColor: m.avatarBgColor || 'bg-teal-600',
      isOnline: 'isOnline' in m ? m.isOnline : undefined,
    };
  });
}

function formatChatTimestamp(isoStr?: string | null): string {
  if (!isoStr) return 'Vừa xong';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;

  const now = new Date();
  const isSameDay =
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate();

  const timePart = parsed.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isSameDay) return timePart;

  const datePart = parsed.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  });
  return `${timePart} ${datePart}`;
}

function resolveOptionVoters(
  option: EnrichedPollOption,
  members: CollaboratorMember[],
  currentUserId?: number | string | null
): string[] {
  if (Array.isArray(option.voterIds)) {
    if (option.voterIds.length === 0) return [];
    return option.voterIds.map((vid) => {
      if (
        currentUserId !== undefined &&
        currentUserId !== null &&
        Number(vid) === Number(currentUserId)
      ) {
        return 'Bạn';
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
      .map((v) => (typeof v === 'string' ? v : v?.name || ''))
      .filter(Boolean);
  }

  const names: string[] = [];
  if (option.votedByMe) {
    names.push('Bạn');
  }

  const othersNeeded = Math.max(0, option.votes - (option.votedByMe ? 1 : 0));
  const otherMembers = members
    .map((m) => m.name)
    .filter((name) => name !== 'Bạn');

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

  const [activeSection, setActiveSection] = useState<CollabSectionKey>('members');
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedInline, setCopiedInline] = useState<boolean>(false);
  const [pendingDeleteMember, setPendingDeleteMember] =
    useState<CollaboratorMember | null>(null);
  const realTripId = trip?.tripId;
  const collaboratorsQuery = useCollaboratorsQuery(realTripId);
  const createInviteLinkMutation = useCreateInviteLinkMutation(realTripId ?? 0);
  const removeCollaboratorMutation = useRemoveCollaboratorMutation(realTripId ?? 0);

  const currentMember = useMemo(() => {
    if (!trip || !currentUser) return null;
    const collabs = collaboratorsQuery.data ?? [];
    return (
      collabs.find(
        (c) =>
          c.email === currentUser.email || c.username === currentUser.username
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
    numericCurrentUserId
  );
  const votePollMutation = useVotePollMutation(
    realTripId ?? 0,
    numericCurrentUserId
  );
  const unvotePollMutation = useUnvotePollMutation(
    realTripId ?? 0,
    numericCurrentUserId
  );
  const closePollMutation = useClosePollMutation(
    realTripId ?? 0,
    numericCurrentUserId
  );
  const deletePollMutation = useDeletePollMutation(realTripId ?? 0);

  const isTripOwner = Boolean(
    trip &&
      (currentMember?.isOwner ||
        (currentUser &&
          ((currentUser.id !== undefined &&
            Number(currentUser.id) === Number(trip.ownerId)) ||
            currentUser.username === trip.ownerUsername)))
  );

  const autoGeneratedInviteRef = useRef<string | number | null>(null);

  useEffect(() => {
    if (
      trip &&
      isTripOwner &&
      autoGeneratedInviteRef.current !== trip.tripId
    ) {
      autoGeneratedInviteRef.current = trip.tripId;
      createInviteLinkMutation.mutate('COLLABORATOR');
    }
  }, [trip, isTripOwner, createInviteLinkMutation]);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const chatImageInputRef = useRef<HTMLInputElement | null>(null);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);

  const [localMembers, setLocalMembers] = useState<CollaboratorMember[]>(() =>
    normalizeCollaborators(members)
  );

  const [localMessages, setLocalMessages] =
    useState<ChatMessageWithImage[]>(() => messages ?? []);
  const [chatInput, setChatInput] = useState<string>('');
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [pendingImagePreview, setPendingImagePreview] = useState<string | null>(
    null
  );
  const [lightboxImage, setLightboxImage] =
    useState<LightboxImageState | null>(null);
  const [localUnreadCount, setLocalUnreadCount] = useState<number>(0);
  const [lastReadChatMs, setLastReadChatMs] = useState<number>(() => Date.now());
  const [localMuted, setLocalMuted] = useState<boolean>(Boolean(isChatMuted));

  const [localPolls, setLocalPolls] = useState<EnrichedPollItem[]>(
    () => (polls as EnrichedPollItem[]) ?? []
  );
  const [expandedPollIds, setExpandedPollIds] = useState<
    Record<string, boolean>
  >({});
  const [pollQuestion, setPollQuestion] = useState<string>('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  const displayMembers: CollaboratorMember[] = useMemo(() => {
    if (trip) {
      const apiMembers = collaboratorsQuery.data ?? [];
      if (apiMembers.length > 0) {
        return apiMembers.map((c, idx) => ({
          id: c.userId,
          name: c.username,
          email: c.email,
          role: c.isOwner || c.role === 'OWNER' ? 'OWNER' : 'COLLABORATOR',
          avatarBgColor: c.isOwner
            ? 'bg-[#0D9488]'
            : AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
          isOnline: true,
          joinedAt: c.joinedAt,
        }));
      }
      return [
        {
          id: trip.ownerId,
          name: trip.ownerUsername,
          email: 'Chủ chuyến đi',
          role: 'OWNER',
          avatarBgColor: 'bg-[#0D9488]',
          isOnline: true,
        },
      ];
    }
    return members ? normalizeCollaborators(members) : localMembers;
  }, [trip, collaboratorsQuery.data, members, localMembers]);

  const resolvedInviteLink = trip
    ? createInviteLinkMutation.data?.inviteLink ?? ''
    : inviteUrl;

  const mutedState = isChatMuted ?? localMuted;

  const apiMappedMessages: ChatMessageWithImage[] = useMemo(() => {
    if (!trip) return [];
    const rawList = chatMessagesQuery.data ?? [];
    return rawList.map((dto) => {
      const isMe = Boolean(
        (numericCurrentUserId !== null &&
          Number(dto.senderId) === numericCurrentUserId) ||
          (currentUser?.username && dto.senderName === currentUser.username)
      );
      const matchedMember = displayMembers.find(
        (m) =>
          Number(m.id) === Number(dto.senderId) || m.name === dto.senderName
      );
      const avatarBgColor = isMe
        ? 'bg-slate-800'
        : matchedMember?.avatarBgColor ||
          AVATAR_PALETTE[Math.abs(Number(dto.senderId)) % AVATAR_PALETTE.length];
      const isImageMsg = dto.messageType === 'IMAGE';
      const parsedMs = Date.parse(dto.createdAt);

      return {
        id: dto.messageId,
        senderName: isMe ? 'Bạn' : dto.senderName,
        senderRole: matchedMember?.role ?? 'COLLABORATOR',
        avatarBgColor,
        content: isImageMsg ? '' : dto.content,
        imageUrl: isImageMsg ? dto.content : null,
        timestamp: formatChatTimestamp(dto.createdAt),
        isMe,
        createdAtMs: Number.isNaN(parsedMs) ? undefined : parsedMs,
      };
    });
  }, [trip, chatMessagesQuery.data, numericCurrentUserId, currentUser, displayMembers]);

  const apiMappedPolls: EnrichedPollItem[] = useMemo(() => {
    if (!trip) return [];
    const rawPolls = pollsQuery.data ?? [];
    return rawPolls.map((dto) => ({
      id: dto.pollId,
      question: dto.question,
      createdBy: dto.createdByName,
      createdById: dto.createdById,
      createdAt: formatChatTimestamp(dto.createdAt),
      isClosed: dto.status === 'CLOSED',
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

  const latestMessageTimestampMs = useMemo(
    () =>
      apiMappedMessages.reduce(
        (max, m) => (m.createdAtMs && m.createdAtMs > max ? m.createdAtMs : max),
        0
      ),
    [apiMappedMessages]
  );

  const computedRealtimeUnread = useMemo(() => {
    if (!trip || activeSection === 'chat' || mutedState) return 0;
    return apiMappedMessages.filter(
      (m) =>
        !m.isMe &&
        m.createdAtMs !== undefined &&
        m.createdAtMs > lastReadChatMs
    ).length;
  }, [trip, activeSection, mutedState, apiMappedMessages, lastReadChatMs]);

  const displayUnreadCount =
    unreadCount ?? (trip ? computedRealtimeUnread : localUnreadCount);
  const displayPolls: EnrichedPollItem[] = trip
    ? apiMappedPolls
    : ((polls as EnrichedPollItem[]) ?? localPolls);
  const isSendingChat =
    sendChatMessageMutation.isPending || sendChatImageMutation.isPending;

  useEffect(() => {
    if (activeSection === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeSection, displayMessages.length]);

  useEffect(() => {
    if (!lightboxImage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxImage(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxImage]);

  const handleSelectSection = (key: CollabSectionKey) => {
    setActiveSection(key);
    if (key === 'chat') {
      setLocalUnreadCount(0);
      setLastReadChatMs((prev) => Math.max(prev, latestMessageTimestampMs));
      setShowScrollBottomBtn(false);
      void onMarkMessagesRead?.();
    }
  };

  const handleGenerateInviteLink = async (): Promise<string> => {
    if (!trip || !isTripOwner) return resolvedInviteLink ?? '';
    setActionError(null);
    try {
      const res = await createInviteLinkMutation.mutateAsync('COLLABORATOR');
      return res.inviteLink;
    } catch (err) {
      setActionError(
        extractCollabError(err, 'Không thể tạo đường dẫn mời tham gia chuyến đi.')
      );
      return '';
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
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowScrollBottomBtn(false);
    setLocalUnreadCount(0);
    setLastReadChatMs((prev) => Math.max(prev, latestMessageTimestampMs));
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
      e.target.value = '';
      return;
    }
    setActionError(null);

    if (pendingImagePreview) {
      URL.revokeObjectURL(pendingImagePreview);
    }

    setPendingImageFile(file);
    setPendingImagePreview(URL.createObjectURL(file));
    e.target.value = '';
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

    if (trip) {
      try {
        if (pendingImageFile) {
          await sendChatImageMutation.mutateAsync(pendingImageFile);
        }
        if (trimmed) {
          await sendChatMessageMutation.mutateAsync(trimmed);
        }
        setChatInput('');
        clearPendingImage();
        setLastReadChatMs((prev) => Math.max(prev, latestMessageTimestampMs));
      } catch (err) {
        setActionError(
          extractCollabError(
            err,
            'Không thể gửi tin nhắn hoặc tải ảnh lên lúc này. Vui lòng thử lại.'
          )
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
          avatarBgColor: 'bg-slate-800',
          content: trimmed,
          imageUrl: localImgUrl,
          timestamp: 'Vừa xong',
          isMe: true,
        },
      ]);
    }

    setChatInput('');
    clearPendingImage();
  };

  const togglePollExpand = (
    pollId: string | number,
    currentlyExpanded: boolean
  ) => {
    const key = String(pollId);
    setExpandedPollIds((prev) => ({
      ...prev,
      [key]: !currentlyExpanded,
    }));
  };

  const handleToggleVote = async (
    pollId: string | number,
    optionId: string
  ) => {
    setActionError(null);

    if (trip) {
      const targetPoll = displayPolls.find((p) => String(p.id) === String(pollId));
      if (!targetPoll || targetPoll.isClosed) return;

      const targetOpt = targetPoll.options.find(
        (o) => String(o.id) === String(optionId)
      );
      try {
        if (targetOpt?.votedByMe) {
          await unvotePollMutation.mutateAsync({ pollId });
        } else {
          await votePollMutation.mutateAsync({ pollId, optionId });
        }
      } catch (err) {
        setActionError(
          extractCollabError(err, 'Không thể cập nhật phiếu bình chọn.')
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
      })
    );
  };

  const handleClosePoll = async (pollId: string | number) => {
    if (!trip) return;
    setActionError(null);
    try {
      await closePollMutation.mutateAsync(pollId);
    } catch (err) {
      setActionError(
        extractCollabError(err, 'Không thể đóng cuộc bình chọn này.')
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
        extractCollabError(err, 'Không thể xóa cuộc bình chọn này.')
      );
    }
  };

  const handleOptionChange = (index: number, value: string) => {
    setPollOptions((prev) =>
      prev.map((opt, idx) => (idx === index ? value : opt))
    );
  };

  const handleAddOptionField = () => {
    setPollOptions((prev) => [...prev, '']);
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
        setPollQuestion('');
        setPollOptions(['', '']);
        setIsCreatingPoll(false);
      } catch (err) {
        setActionError(
          extractCollabError(err, 'Không thể tạo cuộc bình chọn mới.')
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
        createdBy: currentUser?.username || 'Bạn',
        createdAt: 'Vừa tạo',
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

    setPollQuestion('');
    setPollOptions(['', '']);
    setIsCreatingPoll(false);
  };

  const handleChangeMemberRole = async (
    memberId: string | number,
    nextRole: CollaboratorRole
  ) => {
    if (!trip) {
      setLocalMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role: nextRole } : m))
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
          (resolvedCurrentUserId !== null &&
            String(memberId) === String(resolvedCurrentUserId)) &&
          !isTripOwner
        ) {
          closeInviteModal();
          router.push('/my-trips');
        }
      } catch (err) {
        setActionError(
          extractCollabError(err, 'Không thể xóa thành viên khỏi chuyến đi.')
        );
      }
      return;
    }

    setLocalMembers((prev) => prev.filter((m) => m.id !== memberId));
    await onDeleteMember?.(memberId);
  };

  const navItems: {
    key: CollabSectionKey;
    label: string;
    badge?: number;
    icon: React.ReactNode;
  }[] = [
    {
      key: 'members',
      label: 'Thành viên',
      badge: displayMembers.length,
      icon: <Users className="h-3.5 w-3.5 md:h-4 md:w-4 shrink-0" />,
    },
    {
      key: 'chat',
      label: 'Chat nhóm',
      badge: displayUnreadCount > 0 ? displayUnreadCount : undefined,
      icon: <MessageSquare className="h-3.5 w-3.5 md:h-4 md:w-4 shrink-0" />,
    },
    {
      key: 'polls',
      label: 'Bình chọn',
      badge: displayPolls.length,
      icon: <Vote className="h-3.5 w-3.5 md:h-4 md:w-4 shrink-0" />,
    },
  ];

  const collabQueryError = collaboratorsQuery.error
    ? extractCollabError(
        collaboratorsQuery.error,
        'Không thể tải danh sách thành viên chuyến đi.'
      )
    : chatMessagesQuery.error
      ? extractCollabError(
          chatMessagesQuery.error,
          'Không thể tải lịch sử trò chuyện.'
        )
      : pollsQuery.error
        ? extractCollabError(
            pollsQuery.error,
            'Không thể tải danh sách bình chọn.'
          )
        : null;

  return (
    <div
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      className="mx-auto flex flex-1 min-h-0 w-full max-w-6xl flex-col p-2.5 sm:p-6 min-w-0"
    >
      {(actionError || collabQueryError) && (
        <div className="mb-3 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError ?? collabQueryError}</span>
          </div>
          {actionError && (
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="rounded-lg p-1 text-rose-500 hover:bg-rose-100 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="flex min-h-0 flex-1 w-full flex-col md:flex-row overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs animate-in fade-in duration-200 min-w-0">
        {/* THANH ĐIỀU HƯỚNG: 3 tab chính trên Mobile, Sidebar dọc bên trái trên Desktop */}
        <aside className="flex w-full md:w-44 lg:w-52 shrink-0 flex-col justify-between border-b md:border-b-0 md:border-r border-slate-100 bg-slate-50/70 p-2 sm:p-2.5 gap-1.5 md:gap-1">
          <div className="grid grid-cols-3 md:flex md:flex-col gap-1 md:space-y-1">
            {navItems.map((item) => {
              const isActive = activeSection === item.key;
              const isUnreadChatBadge =
                item.key === 'chat' && typeof item.badge === 'number';
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectSection(item.key)}
                  className={`flex w-full cursor-pointer items-center justify-center md:justify-between gap-1 md:gap-2 rounded-xl px-2 md:px-3 py-2 md:py-2.5 text-left text-[11px] md:text-xs font-bold transition-all min-w-0 ${
                    isActive
                      ? 'bg-[#14B8A6] text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1 md:gap-2">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && (
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        isUnreadChatBadge
                          ? 'bg-rose-500 text-white'
                          : isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200/70 text-slate-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={openInviteModal}
              className="hidden md:flex md:mt-2 w-full cursor-pointer items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/80 px-3 py-2.5 text-left text-xs font-bold text-[#0F766E] transition-colors hover:bg-teal-100/80"
            >
              <Share2 className="h-4 w-4 shrink-0" />
              <span className="truncate">Chia sẻ & Mời</span>
            </button>
          </div>

          <div className="hidden md:flex items-center gap-1.5 rounded-xl border border-slate-200/70 bg-white/80 px-2.5 py-2 text-[11px] font-semibold text-slate-500">
            <Users className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
            <span className="truncate tabular-nums">
              {displayMembers.length} thành viên
            </span>
          </div>
        </aside>

        {/* NỘI DUNG CHÍNH */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
          {activeSection === 'members' && (
            <div className="custom-scrollbar min-h-0 flex-1 space-y-4 sm:space-y-5 overflow-y-auto bg-slate-50/40 p-3.5 sm:p-6 min-w-0">
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-2xs space-y-3.5 sm:space-y-4 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                      <Link2 className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-base font-extrabold text-[#0F172A]">
                        Mời bạn bè tham gia chuyến đi chung
                      </h3>
                      <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 leading-relaxed">
                        {trip && !isTripOwner
                          ? 'Bạn đang tham gia với quyền Cộng tác viên (COLLABORATOR). Chủ chuyến đi có thể tạo link mời mới.'
                          : 'Gửi đường dẫn mời bảo mật (JWT hiệu lực 7 ngày) để bạn bè cùng chỉnh sửa lịch trình, chi phí và hành lý.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={openInviteModal}
                      className="md:hidden inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-[11px] font-bold text-[#0F766E] hover:bg-teal-100/80 transition-colors cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Chia sẻ & Mời</span>
                    </button>

                    {(!trip || isTripOwner) && (
                      <button
                        type="button"
                        disabled={createInviteLinkMutation.isPending}
                        onClick={() => {
                          void handleGenerateInviteLink();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] sm:text-xs font-bold text-[#0F766E] hover:bg-teal-50 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            createInviteLinkMutation.isPending ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Làm mới link</span>
                      </button>
                    )}
                  </div>
                </div>

                {(!trip || isTripOwner) && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5">
                    <input
                      type="text"
                      readOnly
                      value={
                        resolvedInviteLink ||
                        (createInviteLinkMutation.isPending
                          ? 'Đang tạo đường dẫn mời bảo mật...'
                          : 'Nhấn "Sao chép link mời" để nhận đường dẫn tham gia')
                      }
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-semibold text-slate-700 focus:outline-none truncate"
                    />
                    <button
                      type="button"
                      disabled={createInviteLinkMutation.isPending}
                      onClick={() => {
                        void handleCopyInlineLink();
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition-colors shrink-0 cursor-pointer disabled:opacity-60 ${
                        copiedInline
                          ? 'bg-emerald-600'
                          : 'bg-[#14B8A6] hover:bg-[#0D9488]'
                      }`}
                    >
                      {createInviteLinkMutation.isPending ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Đang tạo...</span>
                        </>
                      ) : copiedInline ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Đã sao chép!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Sao chép link mời</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs min-w-0">
                <div className="border-b border-slate-100 px-3.5 sm:px-5 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A]">
                      Danh sách thành viên ({displayMembers.length})
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-500">
                      Các tài khoản đang có quyền truy cập và cộng tác trên chuyến đi
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={openInviteModal}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-50 hover:bg-teal-100/80 border border-teal-200 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-[#0F766E] transition-colors cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Quản lý quyền</span>
                  </button>
                </div>

                {collaboratorsQuery.isLoading ? (
                  <div className="p-8 text-center text-xs font-semibold text-slate-400 animate-pulse">
                    Đang tải danh sách thành viên...
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {displayMembers.map((member) => {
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
                          className="flex items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-5 py-3 sm:py-3.5 hover:bg-slate-50/70 min-w-0"
                        >
                          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                            <div
                              className={`flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white ${member.avatarBgColor}`}
                            >
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs sm:text-sm font-bold text-[#0F172A]">
                                @{member.name}
                                {isSelf && (
                                  <span className="ml-1.5 text-[10px] sm:text-[11px] font-bold text-teal-700">
                                    (Bạn)
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-[10px] sm:text-[11px] text-slate-500">
                                {member.email}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                            {isOwner ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-[#0F766E] whitespace-nowrap">
                                <Crown className="h-3 w-3 shrink-0" />
                                <span>Chủ chuyến đi</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-slate-700 whitespace-nowrap">
                                Cộng tác viên
                              </span>
                            )}

                            {canRemove && (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteMember(member)}
                                title={
                                  isSelf && !isTripOwner
                                    ? 'Rời khỏi chuyến đi'
                                    : `Xóa ${member.name} khỏi chuyến đi`
                                }
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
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
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSection === 'chat' && (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white px-3.5 sm:px-4 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-xs font-extrabold text-slate-900 truncate">
                    Thảo luận nhóm
                  </span>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 shrink-0">
                    {displayMessages.length} tin nhắn
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={openInviteModal}
                    className="md:hidden inline-flex cursor-pointer items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-[#0F766E]"
                  >
                    <Share2 className="h-3 w-3" />
                    <span>Mời</span>
                  </button>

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
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      mutedState
                        ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                        : 'border-slate-200 bg-slate-50/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {mutedState ? (
                      <>
                        <BellOff className="h-3.5 w-3.5" />
                        <span>Đã tắt thông báo</span>
                      </>
                    ) : (
                      <>
                        <Bell className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Thông báo</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="relative min-h-0 flex-1">
                <div
                  ref={chatScrollRef}
                  onScroll={handleChatScroll}
                  className="custom-scrollbar h-full space-y-3.5 overflow-y-auto bg-slate-50/40 p-3.5 sm:p-4"
                >
                  {trip && chatMessagesQuery.isLoading ? (
                    <div className="flex h-full flex-col items-center justify-center py-10 text-xs font-semibold text-slate-400">
                      <Loader2 className="h-5 w-5 animate-spin text-[#14B8A6]" />
                      <span className="mt-2">Đang tải lịch sử trò chuyện...</span>
                    </div>
                  ) : displayMessages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center text-center py-10">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-[#0F766E]">
                        <MessageSquare className="h-5 w-5" />
                      </div>
                      <p className="mt-3 text-xs font-extrabold text-slate-800">
                        Chưa có tin nhắn nào trong nhóm
                      </p>
                      <p className="mt-1 max-w-xs text-[11px] text-slate-500">
                        Gửi tin nhắn hoặc chia sẻ hình ảnh để mọi người cùng thống nhất lịch trình nhé!
                      </p>
                    </div>
                  ) : (
                    displayMessages.map((msg) => {
                      const resolvedImg =
                        msg.imageUrl ?? msg.attachmentUrl ?? null;
                      const hasText = Boolean(msg.content?.trim());

                      return (
                        <div
                          key={msg.id}
                          className={`flex items-start gap-2 sm:gap-2.5 ${
                            msg.isMe ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <div
                            className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white ${msg.avatarBgColor}`}
                          >
                            {msg.senderName.charAt(0).toUpperCase()}
                          </div>

                          <div
                            className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs ${
                              msg.isMe
                                ? 'rounded-tr-sm bg-[#14B8A6] text-white shadow-2xs'
                                : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800 shadow-2xs'
                            }`}
                          >
                            <div
                              className={`mb-1 flex items-center gap-1.5 text-[10px] font-bold ${
                                msg.isMe
                                  ? 'justify-end text-teal-50'
                                  : 'text-slate-400'
                              }`}
                            >
                              <span>{msg.senderName}</span>
                              <span>•</span>
                              <span>{msg.timestamp}</span>
                            </div>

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
                                    ? 'border-white/25 bg-teal-700/30'
                                    : 'border-slate-200 bg-slate-100'
                                } ${hasText ? 'mb-2' : ''} cursor-zoom-in`}
                              >
                                <img
                                  src={resolvedImg}
                                  alt={`Ảnh từ ${msg.senderName}`}
                                  className="max-h-56 w-auto max-w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                                />
                                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-slate-900/70 px-2 py-1 text-[10px] font-bold text-white opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100">
                                  <ZoomIn className="h-3 w-3" />
                                  <span>Phóng to</span>
                                </span>
                              </button>
                            )}

                            {hasText && (
                              <p className="leading-relaxed whitespace-pre-wrap break-words">
                                {msg.content}
                              </p>
                            )}
                          </div>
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
                    className="absolute bottom-3 right-3.5 z-10 inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-[#0F766E] shadow-md transition-all hover:bg-teal-50"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                    <span>Mới nhất</span>
                  </button>
                )}
              </div>

              {pendingImagePreview && pendingImageFile && (
                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-teal-50/50 px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={pendingImagePreview}
                      alt={pendingImageFile.name}
                      className="h-11 w-11 shrink-0 rounded-xl border border-teal-200 object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-800">
                        {pendingImageFile.name}
                      </p>
                      <p className="text-[10px] font-semibold text-[#0F766E]">
                        {(pendingImageFile.size / 1024).toFixed(0)} KB • Sẵn sàng gửi
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearPendingImage}
                    aria-label="Hủy ảnh đính kèm"
                    className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <form
                onSubmit={handleChatSubmit}
                className="flex shrink-0 items-center gap-2 border-t border-slate-100 bg-white p-2.5 sm:p-3"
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
                  className={`inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                    pendingImageFile
                      ? 'border-[#14B8A6] bg-teal-50 text-[#0F766E]'
                      : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-teal-200 hover:bg-teal-50/60 hover:text-[#0F766E]'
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
                      : 'Nhắn tin trao đổi cùng nhóm...'
                  }
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#14B8A6] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={(!chatInput.trim() && !pendingImageFile) || isSendingChat}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#14B8A6] px-3 sm:px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSendingChat ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span className="hidden sm:inline">
                        {sendChatImageMutation.isPending ? 'Đang tải ảnh...' : 'Đang gửi...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Gửi</span>
                    </>
                  )}
                </button>
              </form>
            </>
          )}

          {activeSection === 'polls' && (
            <div className="custom-scrollbar min-h-0 flex-1 space-y-3.5 overflow-y-auto bg-slate-50/40 p-3.5 sm:p-5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 min-w-0">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#0F766E]">
                    <BarChart3 className="h-4 w-4" />
                  </div>
                  <span className="truncate">Bình chọn nhóm ({displayPolls.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreatingPoll(!isCreatingPoll)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#14B8A6] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#0D9488]"
                >
                  <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>{isCreatingPoll ? 'Ẩn form' : 'Tạo poll'}</span>
                </button>
              </div>

              {isCreatingPoll && (
                <form
                  onSubmit={handleCreatePollSubmit}
                  className="space-y-2.5 rounded-2xl border border-teal-200 bg-white p-3.5 text-xs shadow-2xs"
                >
                  <input
                    type="text"
                    required
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Câu hỏi bình chọn..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 focus:border-[#14B8A6] focus:outline-none"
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
                          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-slate-900 focus:border-[#14B8A6] focus:outline-none"
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveOptionField(idx)}
                            aria-label={`Xóa lựa chọn ${idx + 1}`}
                            className="cursor-pointer rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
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
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-[11px] font-bold text-[#0F766E] transition-colors hover:bg-teal-100/80"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Thêm lựa chọn</span>
                    </button>

                    <button
                      type="submit"
                      disabled={createPollMutation.isPending}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#14B8A6] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0D9488] disabled:opacity-60"
                    >
                      {createPollMutation.isPending && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Đăng bình chọn</span>
                    </button>
                  </div>
                </form>
              )}

              {trip && pollsQuery.isLoading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-semibold text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#14B8A6]" />
                  <p className="mt-2">Đang tải danh sách bình chọn...</p>
                </div>
              ) : displayPolls.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
                  <Vote className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-xs font-extrabold text-slate-800">
                    Chưa có cuộc bình chọn nào
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Tạo bình chọn để cả nhóm chốt địa điểm ăn uống, khách sạn hoặc giờ xuất phát.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {displayPolls.map((poll, pollIdx) => {
                    const totalVotes = poll.options.reduce(
                      (sum, o) => sum + o.votes,
                      0
                    );
                    const storedExpanded = expandedPollIds[String(poll.id)];
                    const isExpanded =
                      storedExpanded !== undefined ? storedExpanded : pollIdx === 0;
                    const myChoice = poll.options.find((o) => o.votedByMe);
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
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                      >
                        <div className="flex items-center justify-between gap-2 p-3.5 transition-colors hover:bg-slate-50/70">
                          <button
                            type="button"
                            onClick={() => togglePollExpand(poll.id, isExpanded)}
                            aria-expanded={isExpanded}
                            className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 text-left"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-xs font-extrabold text-slate-900">
                                  {poll.question}
                                </p>
                                {poll.isClosed && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                    <Lock className="h-2.5 w-2.5" />
                                    <span>Đã đóng</span>
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                <span>
                                  {poll.createdBy} • {totalVotes} lượt bình chọn
                                </span>
                                {myChoice && (
                                  <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E]">
                                    Đã chọn: {myChoice.label}
                                  </span>
                                )}
                              </div>
                            </div>

                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180 text-[#0F766E]' : ''
                              }`}
                            />
                          </button>

                          {canManagePoll && (
                            <div className="flex shrink-0 items-center gap-1 border-l border-slate-100 pl-2">
                              {!poll.isClosed && (
                                <button
                                  type="button"
                                  disabled={closePollMutation.isPending}
                                  onClick={() => {
                                    void handleClosePoll(poll.id);
                                  }}
                                  title="Đóng bình chọn"
                                  aria-label="Đóng bình chọn"
                                  className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-600 disabled:opacity-50"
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
                                className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {isExpanded && (
                          <div className="space-y-2 border-t border-slate-100 bg-slate-50/40 p-3.5">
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
                                  className={`w-full rounded-xl border bg-white px-3 py-2.5 text-left transition-all ${
                                    poll.isClosed
                                      ? 'cursor-not-allowed opacity-80'
                                      : 'cursor-pointer'
                                  } ${
                                    opt.votedByMe
                                      ? 'border-[#14B8A6] bg-teal-50/70'
                                      : 'border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-800">
                                    <span>{opt.label}</span>
                                    <span className="tabular-nums text-[#0F766E]">
                                      {opt.votes} ({pct}%)
                                    </span>
                                  </div>

                                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      style={{ width: `${pct}%` }}
                                      className="h-full rounded-full bg-[#14B8A6] transition-all duration-300"
                                    />
                                  </div>

                                  <div className="mt-2 flex flex-wrap items-center gap-1">
                                    {voters.length === 0 ? (
                                      <span className="text-[10px] text-slate-400">
                                        Chưa có ai bình chọn
                                      </span>
                                    ) : (
                                      voters.map((voterName, idx) => (
                                        <span
                                          key={`${opt.id}-voter-${idx}`}
                                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                            voterName === 'Bạn'
                                              ? 'bg-[#14B8A6] text-white'
                                              : 'bg-slate-100 text-slate-600'
                                          }`}
                                        >
                                          <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-black/10 text-[9px] font-extrabold">
                                            {voterName.charAt(0).toUpperCase()}
                                          </span>
                                          <span>{voterName}</span>
                                        </span>
                                      ))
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
          )}
        </div>

        {/* Lightbox phóng to hình ảnh trong Chat */}
        {lightboxImage && (
          <div
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 text-white">
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold">
                    Ảnh gửi bởi {lightboxImage.senderName}
                  </p>
                  <p className="text-[11px] text-slate-400">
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
                <div className="border-t border-white/10 bg-slate-900 px-4 py-2.5 text-xs text-slate-200">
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
          onRegenerateLink={handleGenerateInviteLink}
          onChangeRole={handleChangeMemberRole}
          onRemoveMember={handleRemoveMember}
        />
      </div>
    </div>
  );
};

export default CollabTab;
