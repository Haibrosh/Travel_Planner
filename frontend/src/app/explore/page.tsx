"use client";

import React, { Suspense, useState, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, ArrowRight, X } from "lucide-react";
import { Navbar, NavTabType } from "@/components/layout/Navbar";
import {
  ExploreCategoryFilter,
  CategoryType,
} from "@/components/explore/ExploreCategoryFilter";
import { ExploreFilterBar } from "@/components/explore/ExploreFilterBar";
import { ExplorePagination } from "@/components/explore/ExplorePagination";
import { ExploreCard } from "@/components/cards/ExploreCard";
import {
  AddToTripModal,
  type AddToTripSelection,
} from "@/components/modals/AddToTripModal";
import {
  PlaceDetailModal,
  PlaceDetailData,
} from "@/components/modals/PlaceDetailModal";
import { PROVINCES_LIST } from "@/mocks/exploreData";
import { useDestinations, usePlaces } from "@/hooks/usePlaces";
import { useMyTrips } from "@/hooks/useTrips";
import { useAddItineraryItemMutation } from "@/hooks/useItinerary";
import { authService } from "@/services/auth.service";
import { getPlaceFallbackImage } from "@/services/explore.service";
import { useAuthStore } from "@/store/useAuthStore";
import type { Place } from "@/types/explore";

function ExplorePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [currentNavTab, setCurrentNavTab] = useState<NavTabType>("explore");

  const urlProvinceParam = searchParams.get("province") || "";
  const urlDestinationIdParam = searchParams.get("destinationId") || "";

  // State bộ lọc & sắp xếp
  const [selectedProvince, setSelectedProvince] = useState<string>(
    () => urlProvinceParam || urlDestinationIdParam,
  );
  const [rawSearchQuery, setRawSearchQuery] = useState<string>(
    () => searchParams.get("q") || "",
  );
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>(
    () => searchParams.get("q") || "",
  );
  const [activeCategory, setActiveCategory] = useState<CategoryType>("all");
  const [sortBy, setSortBy] = useState<string>("popular");

  // State phân trang
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 12;

  // State quản lý địa điểm đã ghé thăm
  const [visitedIds, setVisitedIds] = useState<Record<string, boolean>>({});

  // State quản lý Modal chi tiết địa điểm
  const [selectedPlaceDetail, setSelectedPlaceDetail] =
    useState<PlaceDetailData | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState<boolean>(false);

  // State quản lý Modal Thêm vào chuyến đi
  const [isAddToTripOpen, setIsAddToTripOpen] = useState<boolean>(false);
  const [activePlace, setActivePlace] = useState<Place | null>(null);

  // Thông báo thêm địa điểm thành công
  const [addedToast, setAddedToast] = useState<{
    placeName: string;
    tripId: number;
    tripName: string;
    dayLabel: string;
  } | null>(null);

  // Debounce 300ms cho ô tìm kiếm
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(rawSearchQuery);
      setCurrentPage(1);
    }, 300);

    return () => clearTimeout(timer);
  }, [rawSearchQuery]);

  // 1. Lấy danh sách tỉnh/thành từ API GET /api/v1/destinations
  const { data: destinations } = useDestinations();

  const provincesList = useMemo(() => {
    if (!destinations || destinations.length === 0) {
      return PROVINCES_LIST;
    }
    return ["Tất cả tỉnh thành", ...destinations.map((d) => d.name)];
  }, [destinations]);

  // Map tên tỉnh được chọn sang destinationId (provinceCode) để gửi lên API
  const selectedDestinationId = useMemo(() => {
    if (!selectedProvince) return undefined;
    const found = destinations?.find(
      (d) =>
        d.name.toLowerCase() === selectedProvince.toLowerCase() ||
        d.fullName?.toLowerCase() === selectedProvince.toLowerCase() ||
        d.provinceCode === selectedProvince ||
        d.slug === selectedProvince,
    );
    if (found) return found.provinceCode;
    if (urlDestinationIdParam && selectedProvince === urlProvinceParam) {
      return urlDestinationIdParam;
    }
    return selectedProvince;
  }, [selectedProvince, destinations, urlDestinationIdParam, urlProvinceParam]);

  // 2. Lấy danh sách địa điểm từ API GET /api/v1/places
  const {
    data: placesPage,
    isLoading: isPlacesLoading,
    isFetching: isPlacesFetching,
  } = usePlaces({
    destinationId: selectedDestinationId,
    q: debouncedSearchQuery,
    category: activeCategory,
    sort: sortBy,
    page: currentPage,
    size: itemsPerPage,
  });

  // 3. Lấy danh sách chuyến đi thật của user (chỉ khi đã đăng nhập) & mutation thêm vào lịch trình
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: myTrips } = useMyTrips({ enabled: isAuthenticated });
  const addItineraryItemMutation = useAddItineraryItemMutation();

  const currentPlaces = placesPage?.content ?? [];
  const totalElements = placesPage?.totalElements ?? 0;
  const totalPages = placesPage?.totalPages ?? 1;

  // Mở modal Thêm vào chuyến đi với đầy đủ thông tin Place từ places_v2
  const handleOpenAddToTrip = (place: Place) => {
    if (!isAuthenticated && !authService.isAuthenticated()) {
      router.push("/login");
      return;
    }
    setActivePlace(place);
    setIsAddToTripOpen(true);
  };

  // Mở modal Chi tiết địa điểm (giữ nguyên rating = null khi chưa có đánh giá)
  const handleCardClick = (place: Place) => {
    const key = String(place.placeId);
    setSelectedPlaceDetail({
      id: place.placeId,
      title: place.name,
      category: place.category,
      subcategory: place.subcategory || place.tags?.[0] || "Khám phá",
      address: place.address,
      rating: place.rating,
      reviewCount: place.reviewCount,
      imageUrl:
        place.photoUrl || getPlaceFallbackImage(place.category, place.placeId),
      photoSource: place.photoSource ?? null,
      photoAttribution: place.photoAttribution ?? null,
      description: place.description,
      openingHours: place.openingHours,
      phone: place.phone,
      website: place.website,
      price: place.price,
      latitude: place.latitude,
      longitude: place.longitude,
      rankingScore: place.rankingScore,
      hasContent: place.hasContent,
      content: place.content,
      isVisited: Boolean(visitedIds[key]),
    });
    setIsDetailOpen(true);
  };

  const handleCloseAllModals = () => {
    setIsDetailOpen(false);
    setSelectedPlaceDetail(null);
    setIsAddToTripOpen(false);
    setActivePlace(null);
  };

  const handleSaveToItinerary = async (selection: AddToTripSelection) => {
    if (!activePlace) return;

    await addItineraryItemMutation.mutateAsync({
      tripId: selection.tripId,
      placeId: activePlace.placeId,
      dayNumber: selection.dayNumber,
      placeSnapshot: activePlace,
    });

    setAddedToast({
      placeName: activePlace.name,
      tripId: selection.tripId,
      tripName: selection.tripName,
      dayLabel: selection.dayLabel,
    });

    handleCloseAllModals();
  };

  return (
    <div className="min-h-screen bg-bloom-page text-[#1F1A24] pb-24 font-sans select-none overflow-x-hidden">
      {/* 1. Navbar */}
      <Navbar
        activeTab={currentNavTab}
        onTabChange={(tab: NavTabType) => {
          setCurrentNavTab(tab);
          if (tab === "trips") {
            router.push("/my-trips");
          }
        }}
        onUserClick={() => router.push("/my-trips")}
        onLogoClick={() => router.push("/")}
      />

      {/* Toast thông báo khi vừa thêm địa điểm vào chuyến đi */}
      {addedToast && (
        <div className="fixed top-20 left-3 right-3 sm:left-auto sm:right-6 z-50 sm:max-w-md rounded-2xl border border-[#BBDDCE] bg-white p-4 shadow-xl flex items-start gap-3 animate-in slide-in-from-top-3 duration-200">
          <CheckCircle2 className="w-5 h-5 text-[#1F7A63] shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0 text-xs">
            <p className="font-extrabold text-[#1F1A24]">
              Đã thêm &ldquo;{addedToast.placeName}&rdquo; vào lịch trình!
            </p>
            <p className="text-[#5A5263] mt-0.5">
              {addedToast.tripName} •{" "}
              <span className="font-semibold text-[#1F7A63]">
                {addedToast.dayLabel}
              </span>
            </p>
            <button
              type="button"
              onClick={() => router.push(`/trips/${addedToast.tripId}`)}
              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#C84662] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#AD354F] transition-colors cursor-pointer"
            >
              <span>Mở lịch trình chuyến đi</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setAddedToast(null)}
            className="text-[#5A5263] hover:text-[#1F1A24] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. Container chính */}
      <main className="w-full max-w-7xl min-w-0 mx-auto px-4 sm:px-6 pt-5 pb-16 space-y-5">
        {/* Cụm Header + Tìm kiếm + Bộ lọc trên nền Mesh Gradient */}
        <section className="bg-bloom-hero pastel-shadow rounded-2xl border border-[#EFE7E9] px-4 py-5 sm:px-6 sm:py-6">
          <div className="flex flex-col items-center gap-4">
            <div className="text-center">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F1A24] tracking-tight">
                Khám phá các địa điểm du lịch
              </h1>
              <p className="mt-1 text-sm text-[#5A5263]">
                Tìm điểm tham quan, quán ăn, cà phê và khách sạn yêu thích cho
                chuyến đi của bạn
              </p>
            </div>

            <div className="w-full min-w-0">
              <ExploreFilterBar
                selectedProvince={selectedProvince}
                onSelectProvince={(prov: string) => {
                  setSelectedProvince(prov);
                  setCurrentPage(1);
                }}
                searchQuery={rawSearchQuery}
                onSearchChange={(query: string) => setRawSearchQuery(query)}
                provincesList={provincesList}
              />
            </div>

            <div className="w-full min-w-0">
              <ExploreCategoryFilter
                activeCategory={activeCategory}
                onSelectCategory={(catId: CategoryType) => {
                  setActiveCategory(catId);
                  setCurrentPage(1);
                }}
              />
            </div>
          </div>
        </section>

        {/* Thống kê kết quả & Bộ chọn Sắp xếp */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <span className="text-xs font-bold text-[#5A5263] uppercase tracking-wider tabular-nums">
            Tìm thấy{" "}
            <span className="text-[#C84662] font-extrabold">
              {totalElements.toLocaleString("vi-VN")}
            </span>{" "}
            địa điểm phù hợp
            {isPlacesFetching && !isPlacesLoading && (
              <span className="ml-2 text-xs font-medium text-[#1F7A63] normal-case">
                (Đang cập nhật...)
              </span>
            )}
          </span>

          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold text-[#5A5263]">Sắp xếp:</span>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-xl border border-[#EFE7E9] bg-white px-3 py-1.5 text-sm font-semibold text-[#1F1A24] shadow-sm focus:border-[#C84662] focus:ring-2 focus:ring-[#C84662]/15 focus:outline-none cursor-pointer"
            >
              <option value="popular">Phổ biến nhất</option>
              <option value="rating_desc">Đánh giá cao nhất</option>
              <option value="name_asc">Tên A → Z</option>
            </select>
          </div>
        </div>

        {/* Lưới thẻ địa điểm (4 cột x 3 hàng = 12 thẻ/trang) */}
        {isPlacesLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((skeleton) => (
              <div
                key={skeleton}
                className="rounded-2xl border border-[#EFE7E9] bg-white overflow-hidden animate-pulse flex flex-col min-w-0 pastel-shadow"
              >
                <div className="aspect-[16/10] w-full bg-[#F2C0BD]/25" />
                <div className="p-4 flex flex-1 flex-col gap-2.5">
                  <div className="h-4 w-3/4 bg-[#EFE7E9] rounded" />
                  <div className="h-3.5 w-full bg-[#F7F1F3] rounded" />
                  <div className="mt-1 h-9 w-full bg-[#FDF2F4] rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {currentPlaces.length > 0 ? (
              currentPlaces.map((place: Place) => (
                <ExploreCard
                  key={place.placeId}
                  id={place.placeId}
                  title={place.name}
                  imageUrl={
                    place.photoUrl ||
                    getPlaceFallbackImage(place.category, place.placeId)
                  }
                  category={place.category}
                  rating={place.rating}
                  reviewCount={place.reviewCount}
                  hasContent={place.hasContent}
                  tags={
                    place.tags && place.tags.length > 0
                      ? place.tags
                      : [place.subcategory || "Khám phá"]
                  }
                  address={place.address}
                  onAddToTrip={() => handleOpenAddToTrip(place)}
                  onClick={() => handleCardClick(place)}
                />
              ))
            ) : (
              <div className="col-span-full text-center py-14 px-6 bg-white/90 rounded-2xl border border-dashed border-[#E3919F]/60 pastel-shadow space-y-2.5">
                <p className="text-base font-bold text-[#1F1A24]">
                  Không tìm thấy địa điểm phù hợp
                </p>
                <p className="text-sm text-[#5A5263]">
                  Thử thay đổi từ khóa, danh mục hoặc đặt lại bộ lọc tỉnh thành.
                </p>
                {(selectedProvince ||
                  rawSearchQuery ||
                  activeCategory !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProvince("");
                      setRawSearchQuery("");
                      setDebouncedSearchQuery("");
                      setActiveCategory("all");
                      setCurrentPage(1);
                    }}
                    className="mt-2 inline-flex items-center rounded-xl bg-[#C84662] px-4 py-2 text-sm font-semibold text-white hover:bg-[#AD354F] transition-colors cursor-pointer"
                  >
                    Đặt lại bộ lọc
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. Thanh phân trang */}
        <div className="pt-4 sm:pt-6">
          <ExplorePagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={(page: number) => setCurrentPage(page)}
          />
        </div>
      </main>

      {/* 4. Modal Chi tiết Địa điểm */}
      <PlaceDetailModal
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        place={selectedPlaceDetail}
        onToggleVisited={(placeId: string | number) => {
          const key = String(placeId);
          const nextVisited = !visitedIds[key];
          setVisitedIds((prev) => ({ ...prev, [key]: nextVisited }));
          if (selectedPlaceDetail) {
            setSelectedPlaceDetail({
              ...selectedPlaceDetail,
              isVisited: nextVisited,
            });
          }
        }}
        onAddToTrip={(detail) => {
          const matched = currentPlaces.find(
            (p) => String(p.placeId) === String(detail.id),
          );
          if (matched) {
            handleOpenAddToTrip(matched);
          } else {
            handleOpenAddToTrip({
              placeId: Number(detail.id),
              name: detail.title,
              category: detail.category || "attraction",
              subcategory: detail.subcategory ?? null,
              address: detail.address || "Việt Nam",
              rating: detail.rating ?? null,
              reviewCount: detail.reviewCount ?? null,
              photoUrl:
                detail.imageUrl ||
                getPlaceFallbackImage(detail.category, detail.id),
              latitude: detail.latitude ?? null,
              longitude: detail.longitude ?? null,
              description: detail.description ?? null,
            });
          }
        }}
      />

      {/* 5. Modal Thêm vào chuyến đi (kết nối API thật) */}
      <AddToTripModal
        isOpen={isAddToTripOpen}
        onClose={() => {
          setIsAddToTripOpen(false);
          setActivePlace(null);
        }}
        locationTitle={activePlace?.name}
        tripObjects={myTrips}
        isSubmitting={addItineraryItemMutation.isPending}
        onSaveTripDay={handleSaveToItinerary}
      />
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-bloom-page flex items-center justify-center text-sm font-semibold text-[#5A5263]">
          Đang tải trang khám phá...
        </div>
      }
    >
      <ExplorePageContent />
    </Suspense>
  );
}
