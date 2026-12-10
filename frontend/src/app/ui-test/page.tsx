'use client';

import React from 'react';
import { Ticket } from 'lucide-react';
import {
  Navbar,
  type NavbarNotificationItem,
} from '@/components/layout/Navbar';
import TripCard from '@/components/trips/TripCard';
import { CreateTripDashedCard } from '@/components/cards/TripCard';
import type { TripResponse } from '@/types/trip';

const PREVIEW_NOTIFICATIONS: NavbarNotificationItem[] = [
  {
    id: 'n-1',
    title: 'Tin nhắn mới trong nhóm Đà Lạt 3N2Đ',
    description: '@minhanh vừa gửi ảnh homestay & lịch trình ngày 2.',
    timeLabel: '3 phút trước',
    unread: true,
    type: 'chat',
  },
  {
    id: 'n-2',
    title: 'Cập nhật chia tiền chuyến đi',
    description: '@quocdat vừa thêm khoản chi "Ăn tối hải sản" 900.000đ.',
    timeLabel: '25 phút trước',
    unread: true,
    type: 'budget',
  },
  {
    id: 'n-3',
    title: 'Bình chọn mới đã được mở',
    description: 'Chốt giờ xuất phát sáng mai lúc 06:30 hay 07:00?',
    timeLabel: '2 giờ trước',
    unread: false,
    type: 'trip',
  },
];

const PREVIEW_TRIPS: (TripResponse & {
  unreadMessagesCount: number;
  unreadUpdatesCount: number;
})[] = [
  {
    tripId: 101,
    ownerId: 1,
    ownerUsername: 'trivien',
    provinceCode: '68',
    destinationName: 'Đà Lạt, Lâm Đồng',
    name: 'Đà Lạt Săn Mây 3N2Đ',
    description: 'Lịch trình săn mây Cầu Đất, ăn lẩu gà lá é và cà phê view đồi thông.',
    startDate: '2026-12-18',
    endDate: '2026-12-20',
    status: 'PLANNING',
    budget: 6000000,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-10T14:00:00Z',
    unreadMessagesCount: 4,
    unreadUpdatesCount: 2,
  },
  {
    tripId: 102,
    ownerId: 1,
    ownerUsername: 'trivien',
    provinceCode: '48',
    destinationName: 'Đà Nẵng – Hội An',
    name: 'Vi Vu Biển Đà Nẵng 4N3Đ',
    description: 'Bà Nà Hills, dạo phố cổ Hội An buổi tối và hải sản Mỹ Khê.',
    startDate: '2027-01-10',
    endDate: '2027-01-13',
    status: 'PLANNING',
    budget: 8500000,
    createdAt: '2026-12-02T08:00:00Z',
    updatedAt: '2026-12-09T10:00:00Z',
    unreadMessagesCount: 1,
    unreadUpdatesCount: 0,
  },
  {
    tripId: 103,
    ownerId: 2,
    ownerUsername: 'minhanh',
    provinceCode: '79',
    destinationName: 'TP. Hồ Chí Minh',
    name: 'Food Tour Sài Gòn Cuối Tuần',
    description: 'Khám phá ẩm thực Quận 1, Quận 4 và bảo tàng Mỹ Thuật.',
    startDate: '2026-11-14',
    endDate: '2026-11-15',
    status: 'COMPLETED',
    budget: 2000000,
    createdAt: '2026-11-01T08:00:00Z',
    updatedAt: '2026-11-16T10:00:00Z',
    unreadMessagesCount: 0,
    unreadUpdatesCount: 0,
  },
];

export default function UiTestPage() {
  return (
    <div
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
      className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col"
    >
      <Navbar
        activeTab="trips"
        forceAuthenticated
        notifications={PREVIEW_NOTIFICATIONS}
        onOpenCreateTrip={() => alert('Mở modal Tạo chuyến đi')}
      />

      <main className="flex-1 mx-auto w-full max-w-[1280px] px-6 sm:px-10 py-10 space-y-6">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#0F172A]">
            Test Mục 3: Thông báo Navbar & Badge thẻ chuyến đi
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Bấm vào icon chuông có số <strong>2</strong> ở góc trên bên phải Navbar để mở dropdown thông báo, hoặc xem badge tin nhắn & cập nhật trên các thẻ bên dưới.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-extrabold text-[#64748B] uppercase tracking-wider px-1">
          <Ticket className="w-4 h-4 text-[#14B8A6]" />
          <span>Chuyến đi của tôi ({PREVIEW_TRIPS.length})</span>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {PREVIEW_TRIPS.map((trip) => (
            <TripCard
              key={trip.tripId}
              trip={trip}
              unreadMessagesCount={trip.unreadMessagesCount}
              unreadUpdatesCount={trip.unreadUpdatesCount}
              onEdit={(t) => alert(`Sửa chuyến đi: ${t.name}`)}
              onDelete={(t) => alert(`Xóa chuyến đi: ${t.name}`)}
            />
          ))}
          <CreateTripDashedCard
            onClick={() => alert('Mở modal tạo chuyến đi mới')}
          />
        </div>
      </main>
    </div>
  );
}
