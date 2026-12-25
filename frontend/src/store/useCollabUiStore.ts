'use client';

import { create } from 'zustand';

export type CollabSectionTab = 'members' | 'chat' | 'polls';

interface CollabUiState {
  activeSection: CollabSectionTab;
  isInviteModalOpen: boolean;
  isCreatingPoll: boolean;
  copiedInviteLink: boolean;
  setActiveSection: (section: CollabSectionTab) => void;
  openInviteModal: () => void;
  closeInviteModal: () => void;
  setIsCreatingPoll: (open: boolean) => void;
  setCopiedInviteLink: (copied: boolean) => void;
  resetCollabUi: () => void;
}

export const useCollabUiStore = create<CollabUiState>((set) => ({
  activeSection: 'members',
  isInviteModalOpen: false,
  isCreatingPoll: false,
  copiedInviteLink: false,
  setActiveSection: (activeSection) => set({ activeSection }),
  openInviteModal: () => set({ isInviteModalOpen: true }),
  closeInviteModal: () => set({ isInviteModalOpen: false }),
  setIsCreatingPoll: (isCreatingPoll) => set({ isCreatingPoll }),
  setCopiedInviteLink: (copiedInviteLink) => set({ copiedInviteLink }),
  resetCollabUi: () =>
    set({
      activeSection: 'members',
      isInviteModalOpen: false,
      isCreatingPoll: false,
      copiedInviteLink: false,
    }),
}));
