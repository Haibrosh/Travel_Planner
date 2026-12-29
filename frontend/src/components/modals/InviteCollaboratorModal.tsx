'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Crown,
  Loader2,
  LogOut,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  MOCK_COLLABORATORS,
  MOCK_INVITE_LINK,
  type CollaboratorMember,
  type CollaboratorRole,
} from '@/mocks/collabData';
import type { FriendUserDto } from '@/services/friend.service';
import UserAvatar from '@/components/ui/UserAvatar';

export interface InviteCollaboratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  members?: CollaboratorMember[];
  inviteLink?: string;
  realMode?: boolean;
  canManageInvite?: boolean;
  currentUserId?: string | number | null;
  isGeneratingLink?: boolean;
  errorMessage?: string | null;
  friends?: FriendUserDto[];
  isLoadingFriends?: boolean;
  addingFriendId?: number | null;
  onAddFriend?: (friendUserId: number) => void | Promise<void>;
  onOpenFriendsPage?: () => void;
  onRegenerateLink?: () => string | void | Promise<string | void>;
  onInviteByEmail?: (
    email: string,
    role: CollaboratorRole
  ) => void | Promise<void>;
  onChangeRole?: (
    memberId: string | number,
    nextRole: CollaboratorRole
  ) => void | Promise<void>;
  onRemoveMember?: (memberId: string | number) => void | Promise<void>;
}

const ROLE_DESCRIPTIONS: Record<CollaboratorRole, string> = {
  OWNER: 'Chủ chuyến đi (OWNER)',
  COLLABORATOR: 'Quyền cộng tác & chỉnh sửa (COLLABORATOR)',
  EDITOR: 'Quyền chỉnh sửa (EDITOR)',
  VIEWER: 'Quyền chỉ xem (VIEWER)',
};

export const InviteCollaboratorModal: React.FC<
  InviteCollaboratorModalProps
> = ({
  isOpen,
  onClose,
  members,
  inviteLink,
  realMode = false,
  canManageInvite = true,
  currentUserId = null,
  isGeneratingLink = false,
  errorMessage = null,
  friends = [],
  isLoadingFriends = false,
  addingFriendId = null,
  onAddFriend,
  onOpenFriendsPage,
  onRegenerateLink,
  onInviteByEmail,
  onChangeRole,
  onRemoveMember,
}) => {
  const [localMembers, setLocalMembers] =
    useState<CollaboratorMember[]>(MOCK_COLLABORATORS);
  const [overrideLink, setOverrideLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [inviteEmail, setInviteEmail] = useState<string>('');
  const [emailInviteHint, setEmailInviteHint] = useState<string | null>(null);
  const [friendFilter, setFriendFilter] = useState<string>('');
  const [inviteRole, setInviteRole] = useState<CollaboratorRole>('COLLABORATOR');
  const [memberToRemove, setMemberToRemove] =
    useState<CollaboratorMember | null>(null);

  if (!isOpen) return null;

  const displayMembers = members ?? localMembers;
  const activeLink =
    overrideLink ?? inviteLink ?? (realMode ? '' : MOCK_INVITE_LINK);

  const handleClose = () => {
    setMemberToRemove(null);
    setEmailInviteHint(null);
    onClose();
  };

  const handleCreateNewLink = async (): Promise<string> => {
    if (!canManageInvite) return activeLink;
    const nextUrl = await onRegenerateLink?.();
    if (typeof nextUrl === 'string' && nextUrl.trim()) {
      const cleaned = nextUrl.trim();
      setOverrideLink(cleaned);
      return cleaned;
    }
    if (!realMode) {
      const token = Math.random().toString(36).slice(2, 8);
      const mockNext = `${MOCK_INVITE_LINK}-${token}`;
      setOverrideLink(mockNext);
      return mockNext;
    }
    return activeLink;
  };

  const handleCopyLink = async () => {
    let urlToCopy = activeLink;
    if (!urlToCopy && canManageInvite && onRegenerateLink) {
      urlToCopy = await handleCreateNewLink();
    }
    if (!urlToCopy) return;

    try {
      await navigator.clipboard.writeText(urlToCopy);
    } catch {
      // Fallback khi trình duyệt chặn clipboard
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inviteEmail.trim();
    if (!trimmed) return;

    if (onInviteByEmail) {
      await onInviteByEmail(trimmed, inviteRole);
      setInviteEmail('');
      return;
    }

    if (realMode) {
      await handleCopyLink();
      setEmailInviteHint(
        `Đã sao chép đường dẫn mời bảo mật! Hãy gửi đường dẫn này tới ${trimmed}.`
      );
      setInviteEmail('');
      return;
    }

    const displayName = trimmed.split('@')[0] || 'Thành viên mới';
    setLocalMembers((prev) => [
      ...prev,
      {
        id: Date.now(),
        name: displayName,
        email: trimmed,
        role: inviteRole,
        avatarBgColor: 'bg-[#C84662]',
        isOnline: false,
      },
    ]);
    setInviteEmail('');
  };

  const handleRoleChange = async (
    memberId: string | number,
    nextRole: CollaboratorRole
  ) => {
    if (onChangeRole) {
      await onChangeRole(memberId, nextRole);
    } else if (!realMode) {
      setLocalMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role: nextRole } : m))
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!memberToRemove) return;
    const targetId = memberToRemove.id;
    setMemberToRemove(null);

    if (onRemoveMember) {
      await onRemoveMember(targetId);
    } else {
      setLocalMembers((prev) => prev.filter((m) => m.id !== targetId));
    }
  };

  const isRemovingSelf =
    memberToRemove !== null &&
    currentUserId !== null &&
    String(memberToRemove.id) === String(currentUserId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px] animate-in fade-in duration-150">
      <div
        style={{ fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#EFE7E9] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between gap-2.5 border-b border-[#EFE7E9]/70 px-4 sm:px-6 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C84662]">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#1F1A24]">
                Chia sẻ chuyến đi
              </h2>
              <p className="text-xs text-[#5A5263]">
                Mời bạn bè cùng lên lịch trình, quản lý chi phí và hành lý
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng modal chia sẻ"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-[#5A5263]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="custom-scrollbar flex-1 space-y-4 sm:space-y-5 overflow-y-auto p-4 sm:p-6">
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* 1. Tạo & copy link mời */}
          <div className="space-y-2.5 rounded-xl border border-[#EFE7E9] bg-slate-50/70 p-3.5 sm:p-4 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-[11px] sm:text-xs font-extrabold text-[#5A5263] leading-snug min-w-0">
                Link mời (hiệu lực 7 ngày)
              </span>
              {canManageInvite && (
                <button
                  type="button"
                  disabled={isGeneratingLink}
                  onClick={() => {
                    void handleCreateNewLink();
                  }}
                  className="inline-flex shrink-0 whitespace-nowrap cursor-pointer items-center gap-1 text-[11px] font-bold text-[#C84662] hover:underline disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 shrink-0 ${isGeneratingLink ? 'animate-spin' : ''}`}
                  />
                  <span>{activeLink ? 'Tạo mới link' : 'Tạo link mời'}</span>
                </button>
              )}
            </div>

            {canManageInvite ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={
                    activeLink ||
                    (isGeneratingLink
                      ? 'Đang khởi tạo mã mời JWT...'
                      : 'Nhấn "Copy link" hoặc "Tạo link mời" để lấy đường dẫn')
                  }
                  className="min-w-0 flex-1 rounded-xl border border-[#EFE7E9] bg-white px-3 py-2 text-xs font-medium text-[#5A5263] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isGeneratingLink}
                  onClick={() => {
                    void handleCopyLink();
                  }}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#C84662] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#AD354F] disabled:opacity-60"
                >
                  {isGeneratingLink ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Đang tạo...</span>
                    </>
                  ) : copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Đã copy</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy link</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <p className="rounded-xl border border-[#EFE7E9] bg-white px-3.5 py-2.5 text-xs font-medium text-[#5A5263]">
                Chỉ chủ chuyến đi (OWNER) mới có quyền tạo đường dẫn mời thành viên mới.
              </p>
            )}
          </div>

          {/* 1b. Thêm nhanh từ danh sách bạn bè (1 chạm, không cần gửi link) */}
          {canManageInvite && realMode && onAddFriend && (
            <div className="space-y-2.5 rounded-xl border border-[#EFE7E9] bg-[#FCFBF9] p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#1F1A24]">
                  Thêm nhanh từ bạn bè ({friends.length})
                </span>
                {onOpenFriendsPage && (
                  <button
                    type="button"
                    onClick={onOpenFriendsPage}
                    className="text-[11px] font-bold text-[#C84662] hover:underline cursor-pointer"
                  >
                    Quản lý bạn bè →
                  </button>
                )}
              </div>

              {isLoadingFriends ? (
                <div className="flex items-center gap-2 py-2 text-xs text-[#5A5263]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C84662]" />
                  <span>Đang tải danh sách bạn bè...</span>
                </div>
              ) : friends.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#EFE7E9] bg-white px-3.5 py-3 text-xs text-[#5A5263]">
                  Chưa có bạn bè đã kết nối. Kết bạn trước ở mục{' '}
                  {onOpenFriendsPage ? (
                    <button
                      type="button"
                      onClick={onOpenFriendsPage}
                      className="font-bold text-[#C84662] hover:underline cursor-pointer"
                    >
                      Bạn bè đồng hành
                    </button>
                  ) : (
                    <span className="font-bold text-[#1F1A24]">Bạn bè</span>
                  )}{' '}
                  để lần sau thêm vào nhóm chỉ bằng 1 chạm.
                </div>
              ) : (
                <>
                  {friends.length > 4 && (
                    <input
                      type="text"
                      value={friendFilter}
                      onChange={(e) => setFriendFilter(e.target.value)}
                      placeholder="Lọc nhanh tên bạn bè..."
                      className="w-full rounded-xl border border-[#EFE7E9] bg-white px-3 py-1.5 text-xs text-[#1F1A24] placeholder:text-slate-400 focus:border-[#C84662] focus:outline-none"
                    />
                  )}
                  <div className="max-h-44 overflow-y-auto divide-y divide-[#EFE7E9]/70 rounded-xl border border-[#EFE7E9] bg-white">
                    {friends
                      .filter((f) => {
                        const kw = friendFilter.trim().toLowerCase();
                        if (!kw) return true;
                        return (
                          (f.displayName || '').toLowerCase().includes(kw) ||
                          f.username.toLowerCase().includes(kw) ||
                          f.email.toLowerCase().includes(kw)
                        );
                      })
                      .map((friend) => {
                        const alreadyInTrip = displayMembers.some(
                          (m) =>
                            String(m.id) === String(friend.userId) ||
                            (m.email &&
                              friend.email &&
                              m.email.toLowerCase() ===
                                friend.email.toLowerCase())
                        );
                        const isAddingThis = addingFriendId === friend.userId;
                        const label =
                          friend.displayName || friend.username || 'U';

                        return (
                          <div
                            key={friend.userId}
                            className="flex items-center justify-between gap-2.5 px-3 py-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <UserAvatar
                                name={label}
                                avatarUrl={friend.avatarUrl}
                                sizeClassName="h-8 w-8 text-[11px]"
                                fallbackClassName="bg-[#C84662] text-white font-extrabold"
                                className="border border-[#EFE7E9]"
                                singleCharInitial
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-extrabold text-[#1F1A24]">
                                  {label}
                                </p>
                                <p className="truncate text-[11px] text-[#5A5263]">
                                  @{friend.username}
                                </p>
                              </div>
                            </div>

                            {alreadyInTrip ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#BBDDCE] bg-[#BBDDCE]/30 px-2.5 py-1 text-[11px] font-bold text-[#1F7A63]">
                                <Check className="h-3 w-3" />
                                <span>Đã trong nhóm</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={addingFriendId !== null}
                                onClick={() => {
                                  void onAddFriend(friend.userId);
                                }}
                                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#C84662] hover:bg-[#AD354F] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors disabled:opacity-60"
                              >
                                {isAddingThis ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    <span>Đang thêm...</span>
                                  </>
                                ) : (
                                  <>
                                    <UserPlus className="h-3 w-3" />
                                    <span>Thêm vào nhóm</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 2. Gửi nhanh cho email bạn bè */}
          {canManageInvite && (
            <form onSubmit={handleInviteSubmit} className="space-y-2">
              <label className="block text-xs font-extrabold text-[#5A5263]">
                {realMode
                  ? 'Chuẩn bị link mời cho email bạn bè'
                  : 'Mời thành viên qua email'}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => {
                    setInviteEmail(e.target.value);
                    setEmailInviteHint(null);
                  }}
                  placeholder="banbe@example.com"
                  className="min-w-0 flex-1 rounded-xl border border-[#EFE7E9] bg-white px-3.5 py-2 text-xs text-[#1F1A24] placeholder:text-slate-400 focus:border-[#C84662] focus:outline-none"
                />
                {!realMode && (
                  <select
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as CollaboratorRole)
                    }
                    className="cursor-pointer rounded-xl border border-[#EFE7E9] bg-white px-3 py-2 text-xs font-bold text-[#5A5263] focus:border-[#C84662] focus:outline-none"
                  >
                    <option value="COLLABORATOR">COLLABORATOR</option>
                    <option value="EDITOR">EDITOR</option>
                    <option value="VIEWER">VIEWER</option>
                  </select>
                )}
                <button
                  type="submit"
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{realMode ? 'Lấy link mời' : 'Mời'}</span>
                </button>
              </div>
              {emailInviteHint && (
                <p className="text-[11px] font-semibold text-[#C84662]">
                  {emailInviteHint}
                </p>
              )}
            </form>
          )}

          {/* 3. Danh sách thành viên */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Thành viên tham gia ({displayMembers.length})
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5A5263]">
                <Shield className="h-3 w-3 text-[#C84662]" />
                Quyền truy cập
              </span>
            </div>

            <div className="divide-y divide-[#EFE7E9]/70 rounded-xl border border-[#EFE7E9] bg-white">
              {displayMembers.map((member) => {
                const isOwnerRole = member.role === 'OWNER';
                const isSelf =
                  currentUserId !== null &&
                  String(member.id) === String(currentUserId);
                const canRemoveThisMember =
                  !isOwnerRole && (canManageInvite || isSelf);

                return (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3 min-w-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar
                        name={member.name}
                        avatarUrl={member.avatarUrl}
                        sizeClassName="h-9 w-9 text-xs"
                        fallbackClassName={`${member.avatarBgColor} text-white font-extrabold`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#1F1A24]">
                          {member.name}
                          {isSelf && (
                            <span className="ml-1.5 text-[10px] font-bold text-[#C84662]">
                              (Bạn)
                            </span>
                          )}
                        </p>
                        <p className="truncate text-[11px] text-[#5A5263]">
                          {member.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isOwnerRole ? (
                        <span
                          title={ROLE_DESCRIPTIONS.OWNER}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#F5D0D6] bg-[#FDF2F4] px-2.5 py-1 text-[11px] font-extrabold text-[#C84662]"
                        >
                          <Crown className="h-3 w-3" />
                          <span>OWNER</span>
                        </span>
                      ) : realMode ? (
                        <span
                          title={ROLE_DESCRIPTIONS[member.role]}
                          className="rounded-lg border border-[#EFE7E9] bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-[#5A5263]"
                        >
                          {member.role}
                        </span>
                      ) : (
                        <select
                          aria-label={`Quyền của ${member.name}`}
                          value={member.role}
                          onChange={(e) =>
                            void handleRoleChange(
                              member.id,
                              e.target.value as CollaboratorRole
                            )
                          }
                          title={ROLE_DESCRIPTIONS[member.role]}
                          className="cursor-pointer rounded-lg border border-[#EFE7E9] bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-[#5A5263] focus:border-[#C84662] focus:outline-none"
                        >
                          <option value="COLLABORATOR">COLLABORATOR</option>
                          <option value="EDITOR">EDITOR</option>
                          <option value="VIEWER">VIEWER</option>
                        </select>
                      )}

                      {canRemoveThisMember && (
                        <button
                          type="button"
                          onClick={() => setMemberToRemove(member)}
                          title={
                            isSelf
                              ? 'Rời khỏi chuyến đi'
                              : `Xóa ${member.name} khỏi chuyến đi`
                          }
                          aria-label={
                            isSelf ? 'Rời khỏi chuyến đi' : `Xóa ${member.name}`
                          }
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          {isSelf && !canManageInvite ? (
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
          </div>
        </div>
      </div>

      {/* Modal xác nhận xóa / rời thành viên */}
      {memberToRemove && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px] animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl border border-[#EFE7E9] bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#1F1A24]">
                  {isRemovingSelf
                    ? 'Rời khỏi chuyến đi chung?'
                    : 'Xóa thành viên khỏi chuyến đi?'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5A5263]">
                  {isRemovingSelf ? (
                    'Bạn sẽ không còn quyền truy cập hoặc chỉnh sửa chuyến đi này trừ khi được mời lại.'
                  ) : (
                    <>
                      Bạn có chắc muốn xóa{' '}
                      <span className="font-bold text-[#1F1A24]">
                        {memberToRemove.name}
                      </span>{' '}
                      ({memberToRemove.email})? Người này sẽ không còn quyền xem
                      hoặc chỉnh sửa chuyến đi.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMemberToRemove(null)}
                className="cursor-pointer rounded-xl border border-[#EFE7E9] bg-white px-4 py-2 text-xs font-bold text-[#5A5263] transition-colors hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleConfirmDelete();
                }}
                className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-rose-700"
              >
                {isRemovingSelf ? 'Rời chuyến đi' : 'Xóa thành viên'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InviteCollaboratorModal;
