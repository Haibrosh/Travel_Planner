'use client';

import React, { useState } from 'react';

export interface UserAvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  /** Tailwind size classes, e.g. "h-8 w-8 text-xs" */
  sizeClassName?: string;
  /** Fallback background/text classes when no image is available */
  fallbackClassName?: string;
  /** Extra classes (ring, border, shadow, etc.) */
  className?: string;
  title?: string;
  singleCharInitial?: boolean;
}

export function getAvatarInitials(
  rawName?: string | null,
  singleChar = false
): string {
  const cleaned = (rawName ?? '').trim().replace(/^@/, '');
  if (!cleaned) return 'U';
  if (singleChar) return cleaned.charAt(0).toUpperCase();
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (
    parts[parts.length - 2][0] + parts[parts.length - 1][0]
  ).toUpperCase();
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatarUrl,
  sizeClassName = 'h-8 w-8 text-xs',
  fallbackClassName = 'bg-[#C84662] text-white',
  className = '',
  title,
  singleCharInitial = false,
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const trimmedUrl = avatarUrl?.trim() || null;
  const showImage = Boolean(trimmedUrl && failedUrl !== trimmedUrl);
  const initials = getAvatarInitials(name, singleCharInitial);

  if (showImage && trimmedUrl) {
    return (
      <img
        src={trimmedUrl}
        alt={name ? `Ảnh đại diện ${name}` : 'Ảnh đại diện'}
        title={title}
        onError={() => setFailedUrl(trimmedUrl)}
        className={`${sizeClassName} shrink-0 rounded-full object-cover ${className}`.trim()}
      />
    );
  }

  return (
    <span
      title={title}
      className={`inline-flex ${sizeClassName} shrink-0 items-center justify-center rounded-full font-bold select-none ${fallbackClassName} ${className}`.trim()}
    >
      {initials}
    </span>
  );
};

export default UserAvatar;
