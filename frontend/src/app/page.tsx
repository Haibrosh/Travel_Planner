"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { Check, MapPin, RotateCcw, Sparkles } from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import BrandLogo from "@/components/layout/BrandLogo";
import { useAuthStore } from "@/store/useAuthStore";

const emptySubscribe = () => () => {};

interface HeroSlide {
  id: string;
  provinceCode: string;
  placeTitle: string;
  provinceName: string;
  poiStat: string;
  imageUrl: string;
  exploreHref: string;
  glowA: string;
  glowB: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: "ninh-binh",
    provinceCode: "37",
    placeTitle: "Quần thể danh thắng Tràng An",
    provinceName: "Ninh Bình",
    poiStat: "Di sản kép UNESCO · Bến thuyền & hang động",
    imageUrl:
      "/images/landing/trang-an-landscape-complex-ninh-binh-province.jpg",
    exploreHref: "/explore?destinationId=37&province=Ninh%20B%C3%ACnh",
    glowA: "#6FC2A0",
    glowB: "#CBE88A",
  },
  {
    id: "da-nang",
    provinceCode: "48",
    placeTitle: "Cầu Vàng & Đỉnh Bà Nà",
    provinceName: "Đà Nẵng",
    poiStat: "4.258 địa điểm · Biển Mỹ Khê & Bán đảo Sơn Trà",
    imageUrl: "/images/landing/golden-bridge-da-nang-i.jpg",
    exploreHref: "/explore?destinationId=48&province=%C4%90%C3%A0%20N%E1%BA%B5ng",
    glowA: "#E0607C",
    glowB: "#F5A39A",
  },
  {
    id: "phu-quoc",
    provinceCode: "91",
    placeTitle: "Bờ biển Bãi Kem nhìn từ trên cao",
    provinceName: "Phú Quốc · Tây Nam Bộ",
    poiStat: "1.468 địa điểm · Đảo ngọc, rừng tràm & làng chài",
    imageUrl: "/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg",
    exploreHref: "/explore?destinationId=91&province=An%20Giang",
    glowA: "#4FC3BD",
    glowB: "#9ADBB8",
  },
  {
    id: "hoi-an",
    provinceCode: "48",
    placeTitle: "Phố đèn lồng thủ công bên sông Hoài",
    provinceName: "Hội An · Miền Trung",
    poiStat: "Phố cổ di sản · Làng nghề & ẩm thực đêm",
    imageUrl: "/images/landing/lanterns-in-hoi-an-vietnam-25708206924.jpg",
    exploreHref: "/explore?destinationId=48&q=H%E1%BB%99i%20An",
    glowA: "#F2B544",
    glowB: "#EF8E86",
  },
];

interface GalleryTile {
  id: string;
  name: string;
  region: string;
  highlights: string;
  metaRight: string;
  imageUrl: string;
  href: string;
  stripTone: "ivory" | "blush" | "ink" | "sage";
}

const GALLERY_TILES: GalleryTile[] = [
  {
    id: "tile-trang-an",
    name: "Ninh Bình",
    region: "Đồng bằng sông Hồng",
    highlights: "Tràng An · Tam Cốc · Hang Múa",
    metaRight: "Non nước đá vôi",
    imageUrl:
      "/images/landing/trang-an-landscape-complex-ninh-binh-province.jpg",
    href: "/explore?destinationId=37&province=Ninh%20B%C3%ACnh",
    stripTone: "ivory",
  },
  {
    id: "tile-da-nang",
    name: "Đà Nẵng",
    region: "Duyên hải miền Trung",
    highlights: "Sơn Trà · Bà Nà · Biển Mỹ Khê",
    metaRight: "4.258 địa điểm",
    imageUrl: "/images/landing/golden-bridge-da-nang-i.jpg",
    href: "/explore?destinationId=48&province=%C4%90%C3%A0%20N%E1%BA%B5ng",
    stripTone: "ink",
  },
  {
    id: "tile-saigon",
    name: "TP. Hồ Chí Minh",
    region: "Đông Nam Bộ",
    highlights: "Bến Bạch Đằng · Quận 1 · Ẩm thực đêm",
    metaRight: "6.877 địa điểm",
    imageUrl: "/images/landing/saigon-skyline-night-view.jpg",
    href: "/explore?destinationId=79&province=TP.%20H%E1%BB%93%20Ch%C3%AD%20Minh",
    stripTone: "blush",
  },
  {
    id: "tile-phu-quoc",
    name: "Phú Quốc & An Giang",
    region: "Tây Nam Bộ",
    highlights: "Bãi Kem · Châu Đốc · Rừng Tràm",
    metaRight: "1.468 địa điểm",
    imageUrl: "/images/landing/kem-beach-aerial-view-phu-quoc-island.jpg",
    href: "/explore?destinationId=91&province=An%20Giang",
    stripTone: "sage",
  },
  {
    id: "tile-ha-long",
    name: "Vịnh Hạ Long",
    region: "Đông Bắc Bộ",
    highlights: "Đảo đá vôi · Làng chài · Du thuyền",
    metaRight: "Kỳ quan vịnh biển",
    imageUrl: "/images/landing/ha-long-bay-vietnam-view-from-above.jpg",
    href: "/explore?q=H%E1%BA%A1%20Long",
    stripTone: "ink",
  },
  {
    id: "tile-hoi-an",
    name: "Phố cổ Hội An",
    region: "Di sản miền Trung",
    highlights: "Chùa Cầu · Đèn lồng · Cao lầu",
    metaRight: "Thương cảng cổ",
    imageUrl: "/images/landing/lanterns-in-hoi-an-vietnam-25708206924.jpg",
    href: "/explore?destinationId=48&q=H%E1%BB%99i%20An",
    stripTone: "ivory",
  },
];

const STAIRCASE_STEPS = [
  {
    headline: "Chọn miền đất muốn ghé.",
    detail:
      "Duyệt 35.516 điểm tham quan, quán ăn, cà phê và lưu trú khắp 34 tỉnh thành đã có sẵn tọa độ và bài giới thiệu.",
    colClass: "lg:col-start-1 lg:col-span-7",
    isAccent: false,
  },
  {
    headline: "Xếp lịch từng ngày trên bản đồ.",
    detail:
      "Kéo thả thứ tự điểm dừng, xem tuyến đường bộ thực tế và rút ngắn các chặng vòng chỉ với một lần bấm.",
    colClass: "lg:col-start-3 lg:col-span-7",
    isAccent: false,
  },
  {
    headline: "Rủ cả nhóm vào cùng một liên kết.",
    detail:
      "Mọi thay đổi lịch trình, bình chọn điểm ăn tối và danh sách hành lý chung đều cập nhật tức thì cho từng thành viên.",
    colClass: "lg:col-start-5 lg:col-span-7",
    isAccent: false,
  },
  {
    headline: "Ghi khoản chi, tự chốt ai chuyển ai.",
    detail:
      "Thuật toán tối giản công nợ tự động cấn trừ các khoản ứng trước để cuối chuyến không ai phải ngồi cộng sổ.",
    colClass: "lg:col-start-6 lg:col-span-7",
    isAccent: true,
  },
];

const UNOPTIMIZED_STOPS = [
  {
    time: "08:00",
    name: "Bãi biển Mỹ Khê",
    area: "Phước Mỹ, Sơn Trà",
    leg: "Điểm xuất phát",
  },
  {
    time: "10:30",
    name: "Đỉnh Bà Nà & Cầu Vàng",
    area: "Hòa Ninh, Hòa Vang",
    leg: "+ 31,6 km hướng Tây",
  },
  {
    time: "15:30",
    name: "Chùa Linh Ứng Sơn Trà",
    area: "Bán đảo Sơn Trà",
    leg: "+ 33,2 km vòng ra biển",
  },
];

const OPTIMIZED_STOPS = [
  {
    time: "08:00",
    name: "Chùa Linh Ứng Sơn Trà",
    area: "Bán đảo Sơn Trà",
    leg: "Xuất phát thuận chiều",
  },
  {
    time: "10:15",
    name: "Bãi biển Mỹ Khê",
    area: "Phước Mỹ, Sơn Trà",
    leg: "+ 9,6 km dọc bờ biển",
  },
  {
    time: "13:30",
    name: "Đỉnh Bà Nà & Cầu Vàng",
    area: "Hòa Ninh, Hòa Vang",
    leg: "+ 31,6 km thẳng Bà Nà",
  },
];

const INITIAL_PACKING = [
  { id: "p1", label: "Căn cước công dân & mã đặt phòng nhóm", done: true },
  { id: "p2", label: "Áo khoác gió chống sương đèo Hải Vân", done: true },
  { id: "p3", label: "Pin dự phòng 20.000mAh & túi chống nước", done: true },
  { id: "p4", label: "Thuốc say xe & băng cá nhân cho cả nhóm", done: false },
];

export default function Home() {
  const { user, isAuthenticated, hydrateAuth } = useAuthStore();
  const pageRef = useRef<HTMLDivElement | null>(null);

  const [activeSlide, setActiveSlide] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [activeChapter, setActiveChapter] = useState<0 | 1 | 2>(0);

  // Live interactive states inside the sticky showcase ("One live thing")
  const [isRouteOptimized, setIsRouteOptimized] = useState(false);
  const [settledTransferIds, setSettledTransferIds] = useState<
    Record<string, boolean>
  >({});
  const [packingItems, setPackingItems] = useState(INITIAL_PACKING);

  const chapterRefs = useRef<Array<HTMLElement | null>>([null, null, null]);

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);

  // 1. Signature slow crossfade on Hero photography
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (isHeroPaused) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5400);

    return () => window.clearInterval(timer);
  }, [isHeroPaused]);

  // 2. Choreographed load & scroll-triggered reveals (gentle halved travel when OS reports reduced-motion so scroll cues stay perceptible without vestibular strain)
  useEffect(() => {
    const root = pageRef.current;
    if (!root || typeof window === "undefined") return;
    const isReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const heroTravel = isReduced ? "35%" : "108%";
    const enterPx = isReduced ? 8 : 18;
    const revealPx = isReduced ? 14 : 26;
    const durScale = isReduced ? 0.72 : 1;

    const runningAnimations: Animation[] = [];

    // Hero masked line-rise entrance (settled < 900ms)
    const heroLines = Array.from(
      root.querySelectorAll<HTMLElement>("[data-hero-line]"),
    );
    heroLines.forEach((lineEl, idx) => {
      if (typeof lineEl.animate === "function") {
        runningAnimations.push(
          lineEl.animate(
            [
              { transform: `translateY(${heroTravel})`, opacity: isReduced ? 0.25 : 1 },
              { transform: "translateY(0%)", opacity: 1 },
            ],
            {
              duration: Math.round(820 * durScale),
              delay: Math.round((70 + idx * 95) * durScale),
              easing: "cubic-bezier(0.16, 1, 0.3, 1)",
              fill: "backwards",
            },
          ),
        );
      }
    });

    // Hero supporting elements entrance (settled < 950ms)
    const heroEnters = Array.from(
      root.querySelectorAll<HTMLElement>("[data-hero-enter]"),
    );
    heroEnters.forEach((el) => {
      const delay = Math.round(Number(el.dataset.heroDelay ?? 220) * durScale);
      if (typeof el.animate === "function") {
        runningAnimations.push(
          el.animate(
            [
              { opacity: 0, transform: `translateY(${enterPx}px)` },
              { opacity: 1, transform: "translateY(0px)" },
            ],
            {
              duration: Math.round(640 * durScale),
              delay,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              fill: "backwards",
            },
          ),
        );
      }
    });

    if (!("IntersectionObserver" in window)) {
      return () => runningAnimations.forEach((a) => a.cancel());
    }

    // Opening window shutter panorama
    const shutters = Array.from(
      root.querySelectorAll<HTMLElement>("[data-scroll-shutter]"),
    );
    shutters.forEach((shutter) => {
      const rect = shutter.getBoundingClientRect();
      if (rect.top >= window.innerHeight * 0.85) {
        shutter.style.clipPath = isReduced
          ? "inset(3% 2% 3% 2% round 22px)"
          : "inset(7% 4% 7% 4% round 22px)";
        shutter.style.opacity = "0.72";
        const img = shutter.querySelector<HTMLElement>("[data-shutter-img]");
        if (img) img.style.transform = isReduced ? "scale(1.04)" : "scale(1.09)";
      }
    });

    // Section parts staggered scroll reveal
    const targets = Array.from(
      root.querySelectorAll<HTMLElement>("[data-scroll-reveal]"),
    );
    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top >= window.innerHeight * 0.85) {
        el.style.opacity = "0";
        el.style.transform = `translateY(${revealPx}px)`;
      }
    });

    const raf = window.requestAnimationFrame(() => {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const el = entry.target as HTMLElement;
            observer.unobserve(el);

            if (el.hasAttribute("data-scroll-shutter")) {
              el.style.transition = `clip-path ${Math.round(1050 * durScale)}ms cubic-bezier(0.76, 0, 0.24, 1), opacity ${Math.round(650 * durScale)}ms cubic-bezier(0.22, 1, 0.36, 1)`;
              el.style.clipPath = "inset(0% 0% 0% 0% round 22px)";
              el.style.opacity = "1";
              const img = el.querySelector<HTMLElement>("[data-shutter-img]");
              if (img) {
                img.style.transition = `transform ${Math.round(1350 * durScale)}ms cubic-bezier(0.33, 1, 0.68, 1)`;
                img.style.transform = "scale(1)";
              }
              return;
            }

            const delay = Math.round(
              Number(el.dataset.revealDelay ?? 0) * durScale,
            );
            el.style.transition = `opacity ${Math.round(700 * durScale)}ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms, transform ${Math.round(860 * durScale)}ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms`;
            el.style.opacity = "1";
            el.style.transform = "translateY(0px)";
          });
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
      );

      shutters.forEach((s) => {
        if (s.style.opacity === "0.72") observer.observe(s);
      });
      targets.forEach((t) => {
        if (t.style.opacity === "0") observer.observe(t);
      });

      cleanupObserver = () => observer.disconnect();
    });

    let cleanupObserver = () => {};
    return () => {
      window.cancelAnimationFrame(raf);
      cleanupObserver();
      runningAnimations.forEach((a) => a.cancel());
    };
  }, []);

  // 3. Scroll-linked sticky chapter observer
  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
      return;
    }
    const nodes = chapterRefs.current.filter(Boolean) as HTMLElement[];
    if (nodes.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const idx = Number(
            (entry.target as HTMLElement).dataset.chapterIndex ?? 0,
          );
          if (idx === 0 || idx === 1 || idx === 2) {
            setActiveChapter(idx);
          }
        });
      },
      { rootMargin: "-38% 0px -42% 0px", threshold: 0.05 },
    );

    nodes.forEach((node) => io.observe(node));
    return () => io.disconnect();
  }, []);

  const loggedIn = isHydrated && isAuthenticated;
  const currentHero = HERO_SLIDES[activeSlide] ?? HERO_SLIDES[0];
  const currentStops = isRouteOptimized ? OPTIMIZED_STOPS : UNOPTIMIZED_STOPS;
  const completedPackingCount = packingItems.filter((item) => item.done).length;

  const getStripClasses = (tone: GalleryTile["stripTone"]) => {
    switch (tone) {
      case "ink":
        return {
          wrap: "bg-[#1F1A24] text-[#F4F2F0]",
          muted: "text-[#CFC8D8]",
          accent: "text-[#FAD2DA]",
        };
      case "blush":
        return {
          wrap: "bg-[#FDF2F4] text-[#1F1A24]",
          muted: "text-[#463F4E]",
          accent: "text-[#9F2E47]",
        };
      case "sage":
        return {
          wrap: "bg-[#EAF4EF] text-[#143D31]",
          muted: "text-[#244D41]",
          accent: "text-[#17614E]",
        };
      default:
        return {
          wrap: "bg-white text-[#1F1A24]",
          muted: "text-[#463F4E]",
          accent: "text-[#AD354F]",
        };
    }
  };

  return (
    <div
      ref={pageRef}
      style={{ backgroundImage: "none" }}
      className="min-h-svh flex flex-col bg-[#FCFBF9] text-[#1F1A24] font-sans overflow-x-clip"
    >
      <Navbar />

      <main className="flex-1 w-full isolate">
        {/* 1. HERO: Editorial Split + Masked Line Entrance + Slow Crossfading Vietnam Photography */}
        <section className="w-full max-w-[1280px] mx-auto px-4 sm:px-10 pt-8 sm:pt-14 pb-14 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 min-w-0 space-y-6">
              <h1 className="text-[36px] sm:text-[56px] font-extrabold tracking-[-0.03em] text-[#1F1A24] leading-[1.06]">
                <span className="block overflow-hidden pb-[0.1em] -mb-[0.1em]">
                  <span data-hero-line className="block">
                    Đi cùng nhau,
                  </span>
                </span>
                <span className="block overflow-hidden pb-[0.1em] -mb-[0.1em]">
                  <span data-hero-line className="block">
                    rõ từng chặng.
                  </span>
                </span>
              </h1>

              <p
                data-hero-enter
                data-hero-delay="230"
                className="text-base sm:text-lg leading-[1.6] text-[#2B2432] max-w-[50ch]"
              >
                {loggedIn && user?.username
                  ? `Chào ${user.username}, tiếp tục hoàn thiện cung đường sắp tới của bạn hoặc khám phá thêm 35.516 điểm dừng chân thực tế khắp 34 tỉnh thành Việt Nam.`
                  : "Tra cứu 35.516 địa điểm thực tế khắp 34 tỉnh thành, kéo thả lộ trình trực tiếp trên bản đồ đường bộ và tự động chốt chi phí nhóm trong một không gian duy nhất."}
              </p>

              <div
                data-hero-enter
                data-hero-delay="320"
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1"
              >
                <Link
                  href="/explore"
                  className="inline-flex h-12 items-center justify-center rounded-xl bg-[#C84662] hover:bg-[#AD354F] active:scale-[0.98] px-7 text-base font-bold text-white transition-[transform,background-color] duration-150"
                >
                  Khám phá địa điểm
                </Link>

                {loggedIn ? (
                  <Link
                    href="/my-trips"
                    className="inline-flex h-12 items-center justify-center rounded-xl bg-white hover:bg-[#FDF2F4] active:scale-[0.98] px-7 text-base font-bold text-[#1F1A24] transition-[transform,background-color] duration-150"
                  >
                    Mở chuyến đi của tôi
                  </Link>
                ) : (
                  <Link
                    href="/register"
                    className="inline-flex h-12 items-center justify-center rounded-xl bg-white hover:bg-[#FDF2F4] active:scale-[0.98] px-7 text-base font-bold text-[#1F1A24] transition-[transform,background-color] duration-150"
                  >
                    Bắt đầu lập lịch trình
                  </Link>
                )}
              </div>

              {/* Bộ chọn nhanh bức ảnh điểm đến ngay trên Hero */}
              <div
                data-hero-enter
                data-hero-delay="410"
                className="pt-2 space-y-2.5"
              >
                <p className="text-sm font-semibold text-[#5A5263]">
                  Điểm đến tiêu biểu trên bản đồ Việt Nam:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {HERO_SLIDES.map((slide, idx) => {
                    const isCurrent = idx === activeSlide;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => {
                          setActiveSlide(idx);
                          setIsHeroPaused(true);
                        }}
                        className={`h-8 px-3.5 rounded-full text-[13px] font-bold transition-colors duration-200 cursor-pointer ${
                          isCurrent
                            ? "bg-[#1F1A24] text-white"
                            : "bg-white text-[#5A5263] hover:text-[#1F1A24] hover:bg-[#EAE5E7]"
                        }`}
                      >
                        {slide.provinceName}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Khung ảnh biên tập bên phải với hiệu ứng Slow Crossfade + Label Strip gắn liền */}
            <div
              data-hero-enter
              data-hero-delay="180"
              className="lg:col-span-6 min-w-0"
              onMouseEnter={() => setIsHeroPaused(true)}
              onMouseLeave={() => setIsHeroPaused(false)}
            >
              <div
                className="photo-glow photo-glow-hero"
                style={
                  {
                    "--glow-a": currentHero.glowA,
                    "--glow-b": currentHero.glowB,
                  } as React.CSSProperties
                }
              >
                <div className="overflow-hidden rounded-[22px] bg-[#1F1A24]">
                <Link
                  href={currentHero.exploreHref}
                  className="relative block aspect-[16/11] w-full overflow-hidden bg-[#1F1A24] group"
                >
                  {HERO_SLIDES.map((slide, idx) => {
                    const isVisible = idx === activeSlide;
                    return (
                      <img
                        key={slide.id}
                        src={slide.imageUrl}
                        alt={`${slide.placeTitle} — ${slide.provinceName}`}
                        width={1280}
                        height={880}
                        fetchPriority={idx === 0 ? "high" : "auto"}
                        className={`absolute inset-0 h-full w-full object-cover transition-[transform,opacity] duration-[1400ms] ease-[cubic-bezier(0.33,1,0.68,1)] ${
                          isVisible
                            ? "opacity-100 scale-100 group-hover:scale-[1.03]"
                            : "opacity-0 scale-[1.04] pointer-events-none"
                        }`}
                      />
                    );
                  })}
                </Link>

                {/* Label strip phẳng dưới chân bức ảnh */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#1F1A24] px-5 py-4 text-white">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#FAD2DA]">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{currentHero.provinceName}</span>
                    </div>
                    <p className="text-base font-extrabold tracking-tight truncate mt-0.5">
                      {currentHero.placeTitle}
                    </p>
                    <p className="text-[13px] text-[#CFC8D8] mt-0.5">
                      {currentHero.poiStat}
                    </p>
                  </div>

                  <Link
                    href={currentHero.exploreHref}
                    className="shrink-0 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-[#1F1A24] hover:bg-[#FAD2DA] transition-colors"
                  >
                    Xem địa điểm
                  </Link>
                </div>
              </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. OPENING WINDOW PANORAMA: Khung cảnh mở rộng theo nhịp cuộn chuột */}
        <section className="w-full max-w-[1280px] mx-auto px-4 sm:px-10 pb-16 sm:pb-24">
          <div
            className="photo-glow photo-glow-left"
            style={
              {
                "--glow-a": "#6FC2A0",
                "--glow-b": "#CBE88A",
              } as React.CSSProperties
            }
          >
            <div
              data-scroll-shutter
              className="overflow-clip rounded-[22px] bg-[#1F1A24]"
            >
            <div className="relative aspect-[16/9] sm:aspect-[21/9] w-full overflow-clip">
              <img
                data-shutter-img
                src="/images/landing/ha-long-bay-vietnam-view-from-above.jpg"
                alt="Toàn cảnh tàu gỗ và núi đá vôi trên Vịnh Hạ Long"
                width={1280}
                height={853}
                loading="lazy"
                className="tp-scroll-drift h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 bg-[#1F1A24] px-6 py-6 sm:px-10 sm:py-8 text-white">
              <div className="max-w-[56ch] space-y-2">
                <h2
                  data-scroll-reveal
                  data-reveal-delay="70"
                  className="text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-[-0.025em] leading-[1.12]"
                >
                  Từ vịnh Bắc đến đảo phương Nam
                </h2>
                <p
                  data-scroll-reveal
                  data-reveal-delay="140"
                  className="text-base text-[#E2DCE8] leading-[1.6]"
                >
                  Dữ liệu địa điểm thực tế giúp cả nhóm nhìn rõ khoảng cách giữa
                  từng chặng thay vì ghi chú rời rạc trên nhiều ứng dụng khác
                  nhau.
                </p>
              </div>
              <Link
                href="/explore"
                data-scroll-reveal
                data-reveal-delay="200"
                className="self-start lg:self-auto shrink-0 rounded-xl bg-white hover:bg-[#FAD2DA] px-5 py-3 text-sm font-bold text-[#1F1A24] transition-colors"
              >
                Mở bản đồ 34 tỉnh thành
              </Link>
            </div>
          </div>
          </div>
        </section>

        {/* 3. PINNED INTERACTIVE STORY (Thay thế hoàn toàn 4 ô vuông cũ) */}
        <section className="w-full bg-transparent py-16 sm:py-24">
          <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-10 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
              <div className="lg:col-span-7">
                <h2
                  data-scroll-reveal
                  className="text-2xl sm:text-4xl font-extrabold tracking-[-0.025em] text-[#1F1A24] leading-[1.12]"
                >
                  Một bản đồ chung cho cả chuyến đi
                </h2>
              </div>
              <p
                data-scroll-reveal
                data-reveal-delay="80"
                className="lg:col-span-5 text-base text-[#2B2432] leading-[1.6] max-w-[54ch]"
              >
                Cuộn qua từng giai đoạn hoặc tương tác trực tiếp trên bảng mô
                phỏng bên trái để xem cách lịch trình, công nợ và hành lý vận
                hành thực tế.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              {/* Cột trái: Khung sản phẩm sống (Sticky Stage + Live Interactive UI Fragment) */}
              <div
                data-scroll-reveal
                data-reveal-delay="120"
                className="lg:col-span-7 lg:sticky lg:top-24"
              >
                <div className="relative overflow-hidden rounded-[22px] bg-[#1F1A24]">
                  <div className="relative min-h-[460px] w-full overflow-hidden">
                    <img
                      src="/images/landing/golden-bridge-da-nang-i.jpg"
                      alt="Cung đường Đà Nẵng"
                      loading="lazy"
                      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                        activeChapter === 0 ? "opacity-35" : "opacity-0"
                      }`}
                    />
                    <img
                      src="/images/landing/saigon-skyline-night-view.jpg"
                      alt="Đêm Sài Gòn cùng nhóm bạn"
                      loading="lazy"
                      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                        activeChapter === 1 ? "opacity-35" : "opacity-0"
                      }`}
                    />
                    <img
                      src="/images/landing/trang-an-landscape-complex-ninh-binh-province.jpg"
                      alt="Chuẩn bị hành trình khám phá Tràng An"
                      loading="lazy"
                      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                        activeChapter === 2 ? "opacity-35" : "opacity-0"
                      }`}
                    />

                    {/* Giao diện sản phẩm thật data-ui đặt nổi trên nền ảnh */}
                    <div
                      data-ui="true"
                      className="relative z-10 min-h-[460px] flex flex-col justify-between gap-6 p-4 sm:p-7"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {[
                          { idx: 0 as const, label: "Lộ trình đường bộ" },
                          { idx: 1 as const, label: "Cấn trừ chi phí" },
                          { idx: 2 as const, label: "Hành lý nhóm" },
                        ].map((tab) => (
                          <button
                            key={tab.idx}
                            type="button"
                            onClick={() => setActiveChapter(tab.idx)}
                            className={`h-8 px-3.5 rounded-full text-[13px] font-bold transition-colors cursor-pointer ${
                              activeChapter === tab.idx
                                ? "bg-white text-[#1F1A24]"
                                : "bg-white/18 text-white hover:bg-white/28"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {/* Fragment 0: Tối ưu lộ trình tương tác trực tiếp */}
                      {activeChapter === 0 && (
                        <div className="rounded-2xl bg-white p-4 sm:p-5 text-[#1F1A24] space-y-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <div>
                              <p className="text-base font-extrabold text-[#1F1A24]">
                                Đà Nẵng · Ngày 2
                              </p>
                              <p className="text-[13px] font-semibold text-[#5A5263] tabular-nums mt-0.5">
                                {isRouteOptimized
                                  ? "Tổng quãng đường: 41,2 km · Tiết kiệm 23,6 km đường vòng"
                                  : "Tổng quãng đường: 64,8 km · Đang đi ngược chiều biển — núi"}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setIsRouteOptimized((prev) => !prev)
                              }
                              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-[13px] font-bold transition-colors active:scale-95 cursor-pointer ${
                                isRouteOptimized
                                  ? "bg-[#EAF4EF] text-[#1F7A63] hover:bg-[#D7ECE2]"
                                  : "bg-[#C84662] text-white hover:bg-[#AD354F]"
                              }`}
                            >
                              {isRouteOptimized ? (
                                <>
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Xem thứ tự ban đầu</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Thử tối ưu chặng đi</span>
                                </>
                              )}
                            </button>
                          </div>

                          <ol className="space-y-2">
                            {currentStops.map((stop) => (
                              <li
                                key={stop.name}
                                className="flex items-center justify-between gap-3 rounded-xl bg-[#F5F3F2] px-3.5 py-2.5 text-[13px]"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="font-extrabold text-[#C84662] tabular-nums shrink-0">
                                    {stop.time}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-bold text-[#1F1A24] truncate">
                                      {stop.name}
                                    </p>
                                    <p className="text-[13px] text-[#5A5263] truncate">
                                      {stop.area}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 text-[13px] font-bold tabular-nums ${
                                    isRouteOptimized
                                      ? "text-[#1F7A63]"
                                      : "text-[#5A5263]"
                                  }`}
                                >
                                  {stop.leg}
                                </span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {/* Fragment 1: Chia tiền nhóm & tối giản công nợ tương tác */}
                      {activeChapter === 1 && (
                        <div className="rounded-2xl bg-white p-4 sm:p-5 text-[#1F1A24] space-y-3.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div>
                              <p className="text-base font-extrabold text-[#1F1A24]">
                                Bảng quyết toán 4 thành viên
                              </p>
                              <p className="text-[13px] text-[#5A5263] mt-0.5">
                                Rút gọn từ 6 khoản chi chéo xuống còn 2 lượt
                                chuyển khoản
                              </p>
                            </div>
                            <p className="text-base font-extrabold text-[#C84662] tabular-nums">
                              3.020.000 đ
                            </p>
                          </div>

                          <div className="space-y-2">
                            {[
                              {
                                id: "t1",
                                from: "Quốc Đạt",
                                to: "Hoàn Hải",
                                amount: "435.000 đ",
                                note: "Hải sản Bé Mặn & vé cáp treo",
                              },
                              {
                                id: "t2",
                                from: "Minh Thảo",
                                to: "Chấn Hồng",
                                amount: "320.000 đ",
                                note: "Xe thuê tự lái 2 ngày",
                              },
                            ].map((tr) => {
                              const settled = Boolean(
                                settledTransferIds[tr.id],
                              );
                              return (
                                <div
                                  key={tr.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F3F2] px-3.5 py-2.5 text-[13px]"
                                >
                                  <div className="min-w-0">
                                    <p className="font-bold text-[#1F1A24]">
                                      {tr.from} chuyển cho {tr.to}
                                    </p>
                                    <p className="text-[13px] text-[#5A5263]">
                                      {tr.note}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2.5">
                                    <span
                                      className={`font-extrabold tabular-nums ${
                                        settled
                                          ? "line-through text-[#8D8598]"
                                          : "text-[#1F1A24]"
                                      }`}
                                    >
                                      {tr.amount}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSettledTransferIds((prev) => ({
                                          ...prev,
                                          [tr.id]: !prev[tr.id],
                                        }))
                                      }
                                      className={`h-8 px-3 rounded-lg text-[13px] font-bold transition-colors cursor-pointer ${
                                        settled
                                          ? "bg-[#EAF4EF] text-[#1F7A63]"
                                          : "bg-[#FDF2F4] text-[#C84662] hover:bg-[#C84662] hover:text-white"
                                      }`}
                                    >
                                      {settled ? "Đã tất toán" : "Xác nhận trả"}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Fragment 2: Hành lý chung đồng bộ tức thì */}
                      {activeChapter === 2 && (
                        <div className="rounded-2xl bg-white p-4 sm:p-5 text-[#1F1A24] space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-base font-extrabold text-[#1F1A24]">
                                Hành lý chuẩn bị trước giờ khởi hành
                              </p>
                              <p className="text-[13px] text-[#5A5263] mt-0.5">
                                Nhấn vào từng mục để đánh dấu hoàn tất cho cả
                                nhóm
                              </p>
                            </div>
                            <span className="rounded-full bg-[#EAF4EF] px-3 py-1 text-[13px] font-extrabold text-[#1F7A63] tabular-nums">
                              {completedPackingCount}/{packingItems.length} sẵn
                              sàng
                            </span>
                          </div>

                          <div className="space-y-2">
                            {packingItems.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() =>
                                  setPackingItems((prev) =>
                                    prev.map((p) =>
                                      p.id === item.id
                                        ? { ...p, done: !p.done }
                                        : p,
                                    ),
                                  )
                                }
                                className="w-full flex items-center gap-3 rounded-xl bg-[#F5F3F2] px-3.5 py-2.5 text-left text-[13px] hover:bg-[#EAE5E7] transition-colors cursor-pointer"
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors ${
                                    item.done
                                      ? "bg-[#1F7A63] text-white"
                                      : "bg-white"
                                  }`}
                                >
                                  {item.done && (
                                    <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                                  )}
                                </span>
                                <span
                                  className={`font-semibold ${
                                    item.done
                                      ? "line-through text-[#8D8598]"
                                      : "text-[#1F1A24]"
                                  }`}
                                >
                                  {item.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Cột phải: 3 chương biên tập không đóng hộp viền, phân tách bằng nhịp nền & khoảng thở */}
              <div className="lg:col-span-5 space-y-8 lg:space-y-16 lg:py-6">
                {[
                  {
                    idx: 0 as const,
                    title: "Nhìn trực quan cung đường từng ngày",
                    body: "Không còn cảnh xếp hai địa điểm cách nhau hàng chục cây số vào cùng một buổi sáng. Lộ trình vẽ trực tiếp trên bản đồ đường bộ giúp bạn phát hiện ngay những đoạn vòng vèo và sắp xếp lại thuận đường nhất.",
                  },
                  {
                    idx: 1 as const,
                    title: "Minh bạch từng khoản tạm ứng nhóm",
                    body: "Ai trả tiền vé tham quan, ai đặt cọc khách sạn hay thanh toán bữa tối đều được ghi nhận rõ ràng theo danh mục. Hệ thống tự bù trừ chéo để rút gọn số lần chuyển khoản xuống mức tối thiểu.",
                  },
                  {
                    idx: 2 as const,
                    title: "Đồng bộ thành viên theo thời gian thực",
                    body: "Chia sẻ một đường dẫn mời duy nhất để bạn đồng hành cùng thêm quán ăn yêu thích, mở cuộc bình chọn giờ xuất phát, trò chuyện nhóm và kiểm tra danh sách đồ dùng cần mang theo.",
                  },
                ].map((chapter, cIdx) => {
                  const isCurrent = activeChapter === chapter.idx;
                  return (
                    <article
                      key={chapter.idx}
                      ref={(el) => {
                        chapterRefs.current[chapter.idx] = el;
                      }}
                      data-chapter-index={chapter.idx}
                      data-scroll-reveal
                      data-reveal-delay={String(cIdx * 80)}
                      onClick={() => setActiveChapter(chapter.idx)}
                      className={`rounded-2xl p-6 transition-colors duration-300 cursor-pointer ${
                        isCurrent
                          ? "bg-[#FDF2F4]"
                          : "bg-[#F5F3F2] hover:bg-[#EDE9E8]"
                      }`}
                    >
                      <h3
                        className={`text-xl font-extrabold tracking-tight leading-snug ${
                          isCurrent ? "text-[#C84662]" : "text-[#1F1A24]"
                        }`}
                      >
                        {chapter.title}
                      </h3>
                      <p className="mt-2.5 text-base leading-[1.6] text-[#2B2432]">
                        {chapter.body}
                      </p>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 4. STAIRCASE WORKFLOW: Bố cục bậc thang bất đối xứng có kiểm soát */}
        <section className="relative w-full max-w-[1280px] mx-auto px-4 sm:px-10 py-16 sm:py-24 space-y-12 sm:space-y-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-[6%] top-[34%] -z-10 h-[280px] w-[92%] rotate-[22deg] rounded-full opacity-[0.28] blur-[80px]"
            style={{
              background:
                "linear-gradient(90deg, rgba(242, 192, 189, 0.55) 0%, #F2C0BD 45%, #E3919F 100%)",
            }}
          />
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <h2
              data-scroll-reveal
              className="text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-[-0.025em] text-[#1F1A24] leading-[1.12]"
            >
              Từ ý tưởng đến ngày khởi hành
            </h2>
            <p
              data-scroll-reveal
              data-reveal-delay="70"
              className="text-base text-[#2B2432] max-w-[46ch] leading-[1.6]"
            >
              Bốn bước liền mạch giúp cả nhóm chốt xong kế hoạch chuyến đi trong
              vài phút thay vì hàng giờ nhắn tin rời rạc.
            </p>
          </div>

          <ol className="grid grid-cols-1 lg:grid-cols-12 gap-y-10 sm:gap-y-12">
            {STAIRCASE_STEPS.map((step, index) => (
              <li
                key={step.headline}
                className={`${step.colClass} space-y-2`}
              >
                <h3
                  data-scroll-reveal
                  data-reveal-delay={String(index * 70)}
                  className={`text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-[-0.025em] leading-[1.12] ${
                    step.isAccent ? "text-[#AD354F]" : "text-[#1F1A24]"
                  }`}
                >
                  {step.headline}
                </h3>
                <p
                  data-scroll-reveal
                  data-reveal-delay={String(index * 70 + 60)}
                  className="text-base text-[#2B2432] leading-[1.6] max-w-[48ch]"
                >
                  {step.detail}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* 5. EDITORIAL PHOTO GALLERY: Photo Tiles with Label Strips */}
        <section className="w-full max-w-[1280px] mx-auto px-4 sm:px-10 pb-16 sm:pb-24 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                data-scroll-reveal
                className="text-2xl sm:text-4xl font-extrabold tracking-[-0.025em] text-[#1F1A24] leading-[1.12]"
              >
                Sáu miền cảm hứng Việt Nam
              </h2>
              <p
                data-scroll-reveal
                data-reveal-delay="70"
                className="text-base text-[#2B2432] mt-2 max-w-[54ch]"
              >
                Chọn một điểm đến để mở ngay danh sách địa danh, ẩm thực và nơi
                lưu trú nổi bật.
              </p>
            </div>

            <Link
              href="/explore"
              data-scroll-reveal
              data-reveal-delay="120"
              className="text-sm font-bold text-[#AD354F] hover:text-[#8E2840] underline decoration-transparent hover:decoration-current underline-offset-4 transition-colors"
            >
              Xem toàn bộ 34 tỉnh thành
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {GALLERY_TILES.map((tile, idx) => {
              const tone = getStripClasses(tile.stripTone);
              return (
                <Link
                  key={tile.id}
                  href={tile.href}
                  data-scroll-reveal
                  data-reveal-delay={String((idx % 3) * 75)}
                  className="group flex flex-col overflow-hidden rounded-2xl transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1F1A24]">
                    <img
                      src={tile.imageUrl}
                      alt={`${tile.name} — ${tile.highlights}`}
                      width={1280}
                      height={960}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.33,1,0.68,1)] group-hover:scale-[1.04]"
                    />
                  </div>

                  {/* Dải nhãn phẳng gắn liền dưới bức ảnh */}
                  <div
                    className={`flex flex-1 flex-col justify-between gap-2 px-4 py-4 ${tone.wrap}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-xl font-extrabold tracking-tight">
                        {tile.name}
                      </h3>
                      <span
                        className={`text-[13px] font-bold tabular-nums shrink-0 ${tone.accent}`}
                      >
                        {tile.metaRight}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className={`truncate ${tone.muted}`}>
                        {tile.highlights}
                      </span>
                      <span className={`shrink-0 font-semibold ${tone.muted}`}>
                        {tile.region}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 6. CLOSING ACTION BAND */}
        <section className="w-full max-w-[1280px] mx-auto px-4 sm:px-10 pb-16 sm:pb-24">
          <div
            data-scroll-reveal
            className="relative overflow-hidden rounded-[24px] bg-[#1F1A24] px-6 py-12 sm:px-12 sm:py-16 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-8"
          >
            <div className="relative z-10 space-y-3 max-w-[56ch]">
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.025em] leading-[1.12] text-balance">
                Sẵn sàng cho chuyến đi tiếp theo?
              </h2>
              <p className="text-base text-[#CFC8D8] leading-[1.6]">
                Tạo chuyến đi đầu tiên, thêm vài điểm dừng chân yêu thích và gửi
                liên kết cho bạn đồng hành chỉ trong chưa đầy một phút.
              </p>
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Link
                href={loggedIn ? "/my-trips" : "/register"}
                className="inline-flex h-12 items-center justify-center rounded-xl bg-[#C84662] hover:bg-[#AD354F] active:scale-[0.98] px-7 text-base font-bold text-white transition-[transform,background-color]"
              >
                {loggedIn ? "Tạo chuyến đi mới" : "Tạo tài khoản miễn phí"}
              </Link>
              <Link
                href="/explore"
                className="inline-flex h-12 items-center justify-center rounded-xl bg-white/12 hover:bg-white/20 active:scale-[0.98] px-6 text-base font-bold text-white transition-[transform,background-color]"
              >
                Duyệt điểm đến trước
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* 7. FOOTER ĐỒNG BỘ THƯƠNG HIỆU TRAVEL PLANNER & GHI NGUỒN ẢNH */}
      <footer className="w-full bg-white">
        <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-10 py-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <Link href="/" className="inline-flex items-center group">
                <BrandLogo size="sm" />
              </Link>
              <p className="text-sm text-[#5A5263] max-w-[60ch]">
                Nền tảng lập kế hoạch du lịch cộng tác, bản đồ lộ trình và chia
                chi phí nhóm tại Việt Nam.
              </p>
            </div>

            <nav
              aria-label="Liên kết chân trang"
              className="flex flex-wrap items-center gap-5 text-sm font-bold text-[#1F1A24]"
            >
              <Link
                href="/explore"
                className="hover:text-[#C84662] transition-colors"
              >
                Khám phá 34 tỉnh thành
              </Link>
              <Link
                href="/my-trips"
                className="hover:text-[#C84662] transition-colors"
              >
                Chuyến đi của tôi
              </Link>
              {!loggedIn && (
                <>
                  <Link
                    href="/login"
                    className="hover:text-[#C84662] transition-colors"
                  >
                    Đăng nhập
                  </Link>
                  <Link
                    href="/register"
                    className="hover:text-[#C84662] transition-colors"
                  >
                    Đăng ký
                  </Link>
                </>
              )}
            </nav>
          </div>

          <p className="text-[13px] leading-[1.6] text-[#463F4E] max-w-[58ch]">
            Nguồn ảnh địa danh Việt Nam (Wikimedia Commons):{" "}
            <a
              href="https://commons.wikimedia.org/wiki/File:Trang_An_Landscape_Complex,_Ninh_Binh_Province,_Vietnam,_20240202_1447_5310.jpg"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-[#1F1A24]"
            >
              Tràng An
            </a>{" "}
            (Jakub Hałun, CC BY 4.0) ·{" "}
            <a
              href="https://commons.wikimedia.org/w/index.php?curid=90127410"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-[#1F1A24]"
            >
              Cầu Vàng Đà Nẵng
            </a>{" "}
            (Supanut Arunoprayote, CC BY 4.0) ·{" "}
            <a
              href="https://commons.wikimedia.org/wiki/File:Kem_Beach_aerial_view_Phu_Quoc_Island_Vietnam.jpg"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-[#1F1A24]"
            >
              Bãi Kem Phú Quốc
            </a>{" "}
            (Vivu Vietnam, CC BY-SA 4.0) ·{" "}
            <a
              href="https://commons.wikimedia.org/w/index.php?curid=108169760"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-[#1F1A24]"
            >
              Đèn lồng Hội An
            </a>{" "}
            (katiebordner, CC BY 2.0) ·{" "}
            <a
              href="https://commons.wikimedia.org/w/index.php?curid=86446589"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-[#1F1A24]"
            >
              Vịnh Hạ Long
            </a>{" "}
            (Vyacheslav Argenberg, CC BY 4.0) ·{" "}
            <a
              href="https://commons.wikimedia.org/wiki/File:Saigon_skyline_night_view.jpg"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-[#1F1A24]"
            >
              TP. Hồ Chí Minh
            </a>{" "}
            (Gurval Le Bouter, CC BY 2.0).
          </p>
        </div>
      </footer>
    </div>
  );
}
