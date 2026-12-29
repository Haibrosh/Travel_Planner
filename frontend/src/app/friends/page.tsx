'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import Navbar from '@/components/layout/Navbar';
import SharedUserAvatar from '@/components/ui/UserAvatar';
import { useAuthStore } from '@/store/useAuthStore';
import { authService } from '@/services/auth.service';
import type { FriendUserDto } from '@/services/friend.service';
import {
  useAcceptFriendRequestMutation,
  useCancelFriendRequestMutation,
  useFriendRequestsQuery,
  useFriendsListQuery,
  useRemoveFriendMutation,
  useSearchUsersQuery,
  useSendFriendRequestMutation,
} from '@/hooks/useFriends';

type FriendsTabKey = 'friends' | 'requests' | 'search';

function extractFriendError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const maybeErr = err as {
      userMessage?: string;
      response?: { data?: { message?: string } };
      message?: string;
    };
    if (maybeErr.userMessage) return maybeErr.userMessage;
    if (maybeErr.response?.data?.message) return maybeErr.response.data.message;
  }
  return fallback;
}

function UserAvatar({
  user,
  size = 'md',
}: {
  user: Pick<FriendUserDto, 'avatarUrl' | 'displayName' | 'username'>;
  size?: 'sm' | 'md';
}) {
  const label = (user.displayName || user.username || 'U').trim();
  const dimClass = size === 'sm' ? 'h-9 w-9 text-xs' : 'h-11 w-11 text-sm';

  return (
    <SharedUserAvatar
      name={label}
      avatarUrl={user.avatarUrl}
      sizeClassName={dimClass}
      fallbackClassName="bg-[#C84662] text-white font-extrabold"
      className="border border-[#EFE7E9]"
      singleCharInitial
    />
  );
}

export default function FriendsPage() {
  const router = useRouter();
  const { hydrateAuth } = useAuthStore();

  const [activeTab, setActiveTab] = useState<FriendsTabKey>('friends');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [confirmUnfriendId, setConfirmUnfriendId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    hydrateAuth();
    if (!authService.getToken()) {
      router.replace('/login?redirect=/friends');
    }
  }, [hydrateAuth, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const friendsQuery = useFriendsListQuery();
  const requestsQuery = useFriendRequestsQuery();
  const searchQuery = useSearchUsersQuery(
    debouncedQuery,
    activeTab === 'search' && debouncedQuery.length >= 1
  );

  const sendRequestMutation = useSendFriendRequestMutation();
  const acceptRequestMutation = useAcceptFriendRequestMutation();
  const cancelRequestMutation = useCancelFriendRequestMutation();
  const removeFriendMutation = useRemoveFriendMutation();

  const friends = friendsQuery.data ?? [];
  const incomingRequests = requestsQuery.data?.incoming ?? [];
  const outgoingRequests = requestsQuery.data?.outgoing ?? [];
  const searchResults = searchQuery.data ?? [];

  const handleSendRequest = async (targetUser: FriendUserDto) => {
    setFeedback(null);
    try {
      const updated = await sendRequestMutation.mutateAsync(targetUser.userId);
      setFeedback({
        type: 'success',
        text:
          updated.relationStatus === 'FRIENDS'
            ? `Bạn và ${targetUser.displayName || targetUser.username} đã trở thành bạn bè.`
            : `Đã gửi lời mời kết bạn tới @${targetUser.username}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractFriendError(err, 'Không thể gửi lời mời kết bạn.'),
      });
    }
  };

  const handleAcceptRequest = async (req: FriendUserDto) => {
    if (!req.friendshipId) return;
    setFeedback(null);
    try {
      await acceptRequestMutation.mutateAsync(req.friendshipId);
      setFeedback({
        type: 'success',
        text: `Đã kết bạn với ${req.displayName || req.username}. Giờ bạn có thể thêm nhanh bạn ấy vào mọi chuyến đi!`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractFriendError(err, 'Không thể chấp nhận lời mời kết bạn.'),
      });
    }
  };

  const handleCancelOrDecline = async (
    friendshipId: number | null,
    isIncoming: boolean
  ) => {
    if (!friendshipId) return;
    setFeedback(null);
    try {
      await cancelRequestMutation.mutateAsync(friendshipId);
      setFeedback({
        type: 'success',
        text: isIncoming
          ? 'Đã từ chối lời mời kết bạn.'
          : 'Đã thu hồi lời mời kết bạn.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractFriendError(err, 'Không thể cập nhật lời mời kết bạn.'),
      });
    }
  };

  const handleRemoveFriend = async (friend: FriendUserDto) => {
    setFeedback(null);
    try {
      await removeFriendMutation.mutateAsync(friend.userId);
      setConfirmUnfriendId(null);
      setFeedback({
        type: 'success',
        text: `Đã hủy kết bạn với ${friend.displayName || friend.username}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractFriendError(err, 'Không thể hủy kết bạn lúc này.'),
      });
    }
  };

  return (
    <div
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
      className="min-h-screen flex flex-col bg-bloom-page text-[#1F1A24]"
    >
      <Navbar onLogoClick={() => router.push('/')} />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 sm:px-8 py-8 sm:py-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1F1A24]">
              Bạn bè đồng hành
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#5A5263]">
              Kết bạn một lần để thêm nhanh vào nhóm chuyến đi mà không cần gửi link mời mỗi lần.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab('search');
              setFeedback(null);
            }}
            className="inline-flex self-start sm:self-auto items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tìm bạn mới</span>
          </button>
        </div>

        {/* Thanh chuyển Tab */}
        <div className="flex items-center gap-1.5 rounded-2xl border border-[#EFE7E9] bg-white p-1.5 mb-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setActiveTab('friends');
              setFeedback(null);
            }}
            className={`flex-1 min-w-[120px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              activeTab === 'friends'
                ? 'bg-[#FDF2F4] text-[#C84662]'
                : 'text-[#5A5263] hover:text-[#1F1A24] hover:bg-slate-50'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Bạn bè</span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#1F1A24] border border-[#EFE7E9] tabular-nums">
              {friends.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('requests');
              setFeedback(null);
            }}
            className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-[#FDF2F4] text-[#C84662]'
                : 'text-[#5A5263] hover:text-[#1F1A24] hover:bg-slate-50'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Lời mời</span>
            {incomingRequests.length > 0 && (
              <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-extrabold text-white tabular-nums">
                {incomingRequests.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('search');
              setFeedback(null);
            }}
            className={`flex-1 min-w-[130px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              activeTab === 'search'
                ? 'bg-[#FDF2F4] text-[#C84662]'
                : 'text-[#5A5263] hover:text-[#1F1A24] hover:bg-slate-50'
            }`}
          >
            <Search className="w-4 h-4" />
            <span>Tìm kiếm</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`mb-5 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Đóng thông báo"
              className="rounded-lg p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* TAB 1: DANH SÁCH BẠN BÈ */}
        {activeTab === 'friends' && (
          <section className="rounded-3xl border border-[#EFE7E9] bg-white p-5 sm:p-7 pastel-shadow">
            {friendsQuery.isLoading ? (
              <div className="flex items-center justify-center py-12 text-xs font-semibold text-[#5A5263] gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#C84662]" />
                <span>Đang tải danh sách bạn bè...</span>
              </div>
            ) : friends.length === 0 ? (
              <div className="py-10 text-center max-w-md mx-auto">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F4] text-[#C84662]">
                  <Users className="w-5 h-5" />
                </div>
                <h2 className="text-base font-extrabold text-[#1F1A24]">
                  Chưa có bạn bè nào trong danh sách
                </h2>
                <p className="mt-1 text-xs text-[#5A5263] leading-relaxed">
                  Hãy tìm bạn bè qua email hoặc tên đăng nhập. Sau khi kết bạn, bạn có thể thêm họ vào bất kỳ chuyến đi nào chỉ với 1 cú nhấp.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('search')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Tìm bạn ngay</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#EFE7E9]/80">
                {friends.map((friend) => {
                  const isConfirming = confirmUnfriendId === friend.userId;
                  return (
                    <div
                      key={friend.userId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar user={friend} />
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#1F1A24] truncate">
                            {friend.displayName || friend.username}
                          </p>
                          <p className="text-xs text-[#5A5263] truncate">
                            @{friend.username} · {friend.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={removeFriendMutation.isPending}
                              onClick={() => void handleRemoveFriend(friend)}
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
                            >
                              <span>Xác nhận hủy</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUnfriendId(null)}
                              className="inline-flex items-center rounded-xl border border-[#EFE7E9] bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#5A5263] transition-colors cursor-pointer"
                            >
                              <span>Giữ lại</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUnfriendId(friend.userId)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFE7E9] bg-white hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 px-3 py-1.5 text-xs font-semibold text-[#5A5263] transition-colors cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>Hủy kết bạn</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: LỜI MỜI KẾT BẠN */}
        {activeTab === 'requests' && (
          <div className="space-y-5">
            <section className="rounded-3xl border border-[#EFE7E9] bg-white p-5 sm:p-7 pastel-shadow">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm sm:text-base font-extrabold text-[#1F1A24]">
                  Lời mời nhận được ({incomingRequests.length})
                </h2>
              </div>

              {incomingRequests.length === 0 ? (
                <p className="text-xs text-[#5A5263] py-4">
                  Hiện chưa có lời mời kết bạn mới nào gửi đến bạn.
                </p>
              ) : (
                <div className="divide-y divide-[#EFE7E9]/80">
                  {incomingRequests.map((req) => (
                    <div
                      key={req.friendshipId ?? req.userId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar user={req} />
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#1F1A24] truncate">
                            {req.displayName || req.username}
                          </p>
                          <p className="text-xs text-[#5A5263] truncate">
                            @{req.username} · {req.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        <button
                          type="button"
                          disabled={acceptRequestMutation.isPending}
                          onClick={() => void handleAcceptRequest(req)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Đồng ý</span>
                        </button>
                        <button
                          type="button"
                          disabled={cancelRequestMutation.isPending}
                          onClick={() =>
                            void handleCancelOrDecline(req.friendshipId, true)
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-[#EFE7E9] bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-[#5A5263] transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <span>Từ chối</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-[#EFE7E9] bg-white p-5 sm:p-7 pastel-shadow">
              <h2 className="text-sm sm:text-base font-extrabold text-[#1F1A24] mb-4">
                Lời mời đã gửi ({outgoingRequests.length})
              </h2>

              {outgoingRequests.length === 0 ? (
                <p className="text-xs text-[#5A5263] py-3">
                  Bạn chưa có lời mời kết bạn nào đang chờ phản hồi.
                </p>
              ) : (
                <div className="divide-y divide-[#EFE7E9]/80">
                  {outgoingRequests.map((req) => (
                    <div
                      key={req.friendshipId ?? req.userId}
                      className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar user={req} />
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#1F1A24] truncate">
                            {req.displayName || req.username}
                          </p>
                          <p className="text-xs text-[#5A5263] truncate">
                            @{req.username} · {req.email}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={cancelRequestMutation.isPending}
                        onClick={() =>
                          void handleCancelOrDecline(req.friendshipId, false)
                        }
                        className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#EFE7E9] bg-slate-50 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 px-3 py-1.5 text-xs font-bold text-[#5A5263] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Thu hồi</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: TÌM KIẾM NGƯỜI DÙNG */}
        {activeTab === 'search' && (
          <section className="rounded-3xl border border-[#EFE7E9] bg-white p-5 sm:p-7 space-y-5 pastel-shadow">
            <div className="relative">
              <Search className="w-4 h-4 text-[#5A5263] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Nhập email, tên đăng nhập hoặc họ tên bạn bè..."
                autoFocus
                className="w-full rounded-2xl border border-[#EFE7E9] bg-[#FCFBF9] pl-11 pr-10 py-3 text-sm font-semibold text-[#1F1A24] placeholder:text-slate-400 focus:border-[#C84662] focus:bg-white focus:outline-none transition-colors"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Xóa từ khóa"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-[#1F1A24] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {!debouncedQuery ? (
              <p className="text-xs text-[#5A5263] py-6 text-center">
                Gõ tên hoặc địa chỉ email của bạn đồng hành để gửi lời mời kết bạn.
              </p>
            ) : searchQuery.isLoading ? (
              <div className="flex items-center justify-center py-8 gap-2 text-xs font-semibold text-[#5A5263]">
                <Loader2 className="w-4 h-4 animate-spin text-[#C84662]" />
                <span>Đang tìm người dùng...</span>
              </div>
            ) : searchResults.length === 0 ? (
              <p className="text-xs text-[#5A5263] py-8 text-center">
                Không tìm thấy tài khoản nào khớp với &ldquo;{debouncedQuery}&rdquo;.
              </p>
            ) : (
              <div className="divide-y divide-[#EFE7E9]/80">
                {searchResults.map((candidate) => (
                  <div
                    key={candidate.userId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar user={candidate} />
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-[#1F1A24] truncate">
                          {candidate.displayName || candidate.username}
                        </p>
                        <p className="text-xs text-[#5A5263] truncate">
                          @{candidate.username} · {candidate.email}
                        </p>
                      </div>
                    </div>

                    <div className="self-end sm:self-auto shrink-0">
                      {candidate.relationStatus === 'FRIENDS' && (
                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBDDCE] bg-[#BBDDCE]/30 px-3 py-1.5 text-xs font-bold text-[#1F7A63]">
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Bạn bè</span>
                        </span>
                      )}

                      {candidate.relationStatus === 'PENDING_SENT' && (
                        <button
                          type="button"
                          disabled={cancelRequestMutation.isPending}
                          onClick={() =>
                            void handleCancelOrDecline(
                              candidate.friendshipId,
                              false
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFE7E9] bg-slate-50 hover:bg-rose-50 hover:text-rose-600 px-3 py-1.5 text-xs font-bold text-[#5A5263] transition-colors cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Đã gửi · Thu hồi</span>
                        </button>
                      )}

                      {candidate.relationStatus === 'PENDING_RECEIVED' && (
                        <button
                          type="button"
                          disabled={acceptRequestMutation.isPending}
                          onClick={() => void handleAcceptRequest(candidate)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84662] hover:bg-[#AD354F] px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Đồng ý kết bạn</span>
                        </button>
                      )}

                      {candidate.relationStatus === 'NONE' && (
                        <button
                          type="button"
                          disabled={sendRequestMutation.isPending}
                          onClick={() => void handleSendRequest(candidate)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F1A24] hover:bg-[#C84662] px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Kết bạn</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
