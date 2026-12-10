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
import {
  MOCK_CHAT_MESSAGES,
  MOCK_COLLABORATORS,
  MOCK_POLLS,
  type ChatMessageItem,
  type CollaboratorMember,
  type CollaboratorRole,
  type PollItem,
} from '@/mocks/collabData';
import { useCollabUiStore } from '@/store/useCollabUiStore';
import { InviteCollaboratorModal } from '@/components/modals/InviteCollaboratorModal';
import {
  useCollaboratorsQuery,
  useCreateInviteLinkMutation,
  useRemoveCollaboratorMutation,
} from '@/hooks/useCollaborators';
import { useAuthStore } from '@/store/useAuthStore';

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
    return MOCK_COLLABORATORS;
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

function resolveOptionVoters(
  option: PollItem['options'][number],
  members: CollaboratorMember[]
): string[] {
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

  const [activeSection, setActiveSection] = useState<CollabSectionKey>(
    trip ? 'members' : 'chat'
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedInline, setCopiedInline] = useState<boolean>(false);

  // Real API hooks when `trip` is provided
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
    useState<ChatMessageWithImage[]>(MOCK_CHAT_MESSAGES);
  const [chatInput, setChatInput] = useState<string>('');
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  const [pendingImagePreview, setPendingImagePreview] = useState<string | null>(
    null
  );
  const [lightboxImage, setLightboxImage] =
    useState<LightboxImageState | null>(null);
  const [localUnreadCount, setLocalUnreadCount] = useState<number>(0);
  const [localMuted, setLocalMuted] = useState<boolean>(Boolean(isChatMuted));

  const [localPolls, setLocalPolls] = useState<PollItem[]>(MOCK_POLLS);
  const [expandedPollIds, setExpandedPollIds] = useState<
    Record<string, boolean>
  >(() => {
    const first = (polls ?? MOCK_POLLS)[0];
    return first ? { [String(first.id)]: true } : {};
  });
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

  const displayMessages = messages ?? localMessages;
  const displayUnreadCount = unreadCount ?? localUnreadCount;
  const mutedState = isChatMuted ?? localMuted;
  const displayPolls = polls ?? localPolls;

  useEffect(() => {
    if (activeSection === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeSection, displayMessages.length]);

  // Đóng Lightbox khi bấm phím Escape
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

    if (!file.type.startsWith('image/')) {
      setActionError('Vui lòng chỉ chọn tệp hình ảnh (JPG, PNG, WEBP, GIF).');
      e.target.value = '';
      return;
    }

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
    if (!trimmed && !pendingImageFile) return;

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

  const togglePollExpand = (pollId: string | number) => {
    const key = String(pollId);
    setExpandedPollIds((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleToggleVote = async (
    pollId: string | number,
    optionId: string
  ) => {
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
    if (!q || optList.length < 2) return;

    if (onCreatePoll) {
      await onCreatePoll(q, optList);
    } else {
      const newId = Date.now();
      const created: PollItem = {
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
      icon: <Users className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'chat',
      label: 'Chat nhóm',
      badge: displayUnreadCount > 0 ? displayUnreadCount : undefined,
      icon: <MessageSquare className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'polls',
      label: 'Bình chọn',
      badge: displayPolls.length,
      icon: <Vote className="h-4 w-4 shrink-0" />,
    },
  ];

  const collabQueryError = collaboratorsQuery.error
    ? extractCollabError(
        collaboratorsQuery.error,
        'Không thể tải danh sách thành viên chuyến đi.'
      )
    : null;

  return (
    <div
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      className="mx-auto flex h-[calc(100vh-4rem)] max-w-6xl flex-col p-4 sm:p-6"
    >
      {(actionError || collabQueryError) && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError ?? collabQueryError}</span>
          </div>
          {actionError && (
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="rounded-lg p-1 text-rose-500 hover:bg-rose-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="flex min-h-0 flex-1 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs animate-in fade-in duration-200">
        {/* SIDEBAR TRÁI (3 MỤC CHÍNH + CHIA SẺ & MỜI) */}
        <aside className="flex w-44 shrink-0 flex-col justify-between border-r border-slate-100 bg-slate-50/70 p-2.5 sm:w-52">
          <div className="space-y-1">
            {navItems.map((item) => {
              const isActive = activeSection === item.key;
              const isUnreadChatBadge =
                item.key === 'chat' && typeof item.badge === 'number';
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectSection(item.key)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-[#14B8A6] text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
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
              className="mt-2 flex w-full cursor-pointer items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/80 px-3 py-2.5 text-left text-xs font-bold text-[#0F766E] transition-colors hover:bg-teal-100/80"
            >
              <Share2 className="h-4 w-4 shrink-0" />
              <span className="truncate">Chia sẻ & Mời</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/70 bg-white/80 px-2.5 py-2 text-[11px] font-semibold text-slate-500">
            <Users className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
            <span className="truncate tabular-nums">
              {displayMembers.length} thành viên
            </span>
          </div>
        </aside>

        {/* NỘI DUNG CHÍNH FULL CHIỀU CAO */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
          {activeSection === 'members' && (
            <div className="custom-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto bg-slate-50/40 p-5 sm:p-6">
              {/* Thẻ tạo và sao chép đường dẫn mời */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                      <Link2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                        Mời bạn bè tham gia chuyến đi chung
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {trip && !isTripOwner
                          ? 'Bạn đang tham gia với quyền Cộng tác viên (COLLABORATOR). Chủ chuyến đi có thể tạo link mời mới.'
                          : 'Gửi đường dẫn mời bảo mật (JWT hiệu lực 7 ngày) để bạn bè cùng chỉnh sửa lịch trình, chi phí và hành lý.'}
                      </p>
                    </div>
                  </div>

                  {(!trip || isTripOwner) && (
                    <button
                      type="button"
                      disabled={createInviteLinkMutation.isPending}
                      onClick={() => {
                        void handleGenerateInviteLink();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0F766E] hover:bg-teal-50 transition-colors cursor-pointer disabled:opacity-50"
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

                {(!trip || isTripOwner) && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <input
                      type="text"
                      readOnly
                      value={
                        resolvedInviteLink ||
                        (createInviteLinkMutation.isPending
                          ? 'Đang tạo đường dẫn mời bảo mật...'
                          : 'Nhấn "Sao chép link mời" để nhận đường dẫn tham gia')
                      }
                      className="flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-semibold text-slate-700 focus:outline-none"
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

              {/* Danh sách thành viên */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
                <div className="border-b border-slate-100 px-5 py-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A]">
                      Danh sách thành viên ({displayMembers.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Các tài khoản đang có quyền truy cập và cộng tác trên chuyến đi
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={openInviteModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 hover:bg-teal-100/80 border border-teal-200 px-3 py-1.5 text-xs font-bold text-[#0F766E] transition-colors cursor-pointer"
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
                          className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white ${member.avatarBgColor}`}
                            >
                              {member.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs sm:text-sm font-bold text-[#0F172A]">
                                @{member.name}
                                {isSelf && (
                                  <span className="ml-1.5 text-[11px] font-bold text-teal-700">
                                    (Bạn)
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {member.email}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {isOwner ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E]">
                                <Crown className="h-3 w-3" />
                                <span>Chủ chuyến đi</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                                Cộng tác viên
                              </span>
                            )}

                            {canRemove && (
                              <button
                                type="button"
                                onClick={() => {
                                  void handleRemoveMember(member.id);
                                }}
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
              {/* Header nhỏ gọn của khung Chat */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-xs font-extrabold text-slate-900">
                    Thảo luận nhóm
                  </span>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                    {displayMessages.length} tin nhắn
                  </span>
                </div>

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
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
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

              {/* Vùng danh sách tin nhắn */}
              <div className="relative min-h-0 flex-1">
                <div
                  ref={chatScrollRef}
                  onScroll={handleChatScroll}
                  className="custom-scrollbar h-full space-y-3.5 overflow-y-auto bg-slate-50/40 p-4"
                >
                  {displayMessages.length === 0 ? (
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
                          className={`flex items-start gap-2.5 ${
                            msg.isMe ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white ${msg.avatarBgColor}`}
                          >
                            {msg.senderName.charAt(0).toUpperCase()}
                          </div>

                          <div
                            className={`max-w-[78%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 text-xs ${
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

              {/* Thanh preview ảnh sắp gửi (nếu có) */}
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

              {/* Thanh nhập tin nhắn + nút đính kèm ảnh */}
              <form
                onSubmit={handleChatSubmit}
                className="flex shrink-0 items-center gap-2 border-t border-slate-100 bg-white p-3"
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
                      ? 'Thêm chú thích cho ảnh (không bắt buộc)...'
                      : 'Nhắn tin trao đổi cùng nhóm...'
                  }
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#14B8A6] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() && !pendingImageFile}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#14B8A6] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Gửi</span>
                </button>
              </form>
            </>
          )}

          {activeSection === 'polls' && (
            <div className="custom-scrollbar min-h-0 flex-1 space-y-3.5 overflow-y-auto bg-slate-50/40 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-[#0F766E]">
                    <BarChart3 className="h-4 w-4" />
                  </div>
                  <span>Bình chọn nhóm ({displayPolls.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreatingPoll(!isCreatingPoll)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#14B8A6] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#0D9488]"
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
                      className="cursor-pointer rounded-xl bg-[#14B8A6] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0D9488]"
                    >
                      Đăng bình chọn
                    </button>
                  </div>
                </form>
              )}

              {displayPolls.length === 0 ? (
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
                  {displayPolls.map((poll) => {
                    const totalVotes = poll.options.reduce(
                      (sum, o) => sum + o.votes,
                      0
                    );
                    const isExpanded = Boolean(
                      expandedPollIds[String(poll.id)]
                    );
                    const myChoice = poll.options.find((o) => o.votedByMe);

                    return (
                      <div
                        key={poll.id}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() => togglePollExpand(poll.id)}
                          aria-expanded={isExpanded}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 p-3.5 text-left transition-colors hover:bg-slate-50/70"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900">
                              {poll.question}
                            </p>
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

                        {isExpanded && (
                          <div className="space-y-2 border-t border-slate-100 bg-slate-50/40 p-3.5">
                            {poll.options.map((opt) => {
                              const pct =
                                totalVotes > 0
                                  ? Math.round((opt.votes / totalVotes) * 100)
                                  : 0;
                              const voters = resolveOptionVoters(
                                opt,
                                displayMembers
                              );

                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    void handleToggleVote(poll.id, opt.id);
                                  }}
                                  className={`w-full cursor-pointer rounded-xl border bg-white px-3 py-2.5 text-left transition-all ${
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
