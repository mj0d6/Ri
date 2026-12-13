import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ChevronLeft, ChevronRight, ArrowLeft, Layers } from 'lucide-react';
import { navigateTo } from '../../utils/scrollManager';
import { BUSINESS_FIELDS_DATA } from '../../data/businessFieldsData';
import cvDesignImg from '../../assets/services/cv-design.jpg';

const CARD_VISUAL_MAP: Record<string, string> = {
  'banking-financial': '/business-fields/banking.jpeg?v=2',
  'real-estate': '/business-fields/real-estate.jpeg?v=2',
  'legal': '/business-fields/legal.jpeg?v=2',
  'gov-electronic': '/business-fields/electronic.jpeg?v=4',
  'career-professional': cvDesignImg,
};

export const BusinessFields: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Drag and interaction states (purely horizontal, zero impact on window.scrollY)
  const isMouseDownRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const hasDraggedRef = useRef(false);
  const isInteractingRef = useRef(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const slides = useMemo(
    () =>
      BUSINESS_FIELDS_DATA.map((field) => ({
        id: field.id,
        number: field.number,
        title: field.title,
        badge: field.badge,
        intro: field.intro,
        route: `#/business-field/${field.id}`,
        image: CARD_VISUAL_MAP[field.id] || field.image,
        groupCount: field.groups?.length || 0,
        serviceCount: field.subServices?.length || 0,
        hasFullArtworkBlend: field.id === 'career-professional',
      })),
    []
  );

  // Preload all 5 visuals for flicker-free rendering
  useEffect(() => {
    slides.forEach((slide) => {
      const img = new window.Image();
      img.src = slide.image;
    });
  }, [slides]);

  // Smooth snap to specific card index purely horizontally
  const scrollToCard = useCallback((index: number, smooth: boolean = true) => {
    const cardEl = cardRefs.current[index];
    const container = containerRef.current;
    if (!cardEl || !container) return;

    const containerWidth = container.clientWidth;
    const cardLeft = cardEl.offsetLeft;
    const cardWidth = cardEl.offsetWidth;
    const targetScroll = cardLeft - (containerWidth - cardWidth) / 2;

    container.scrollTo({
      left: targetScroll,
      behavior: smooth ? 'smooth' : 'auto',
    });
    setActiveIndex(index);
  }, []);

  const markInteraction = useCallback(() => {
    isInteractingRef.current = true;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      isInteractingRef.current = false;
    }, 4500);
  }, []);

  const handleScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const containerCenter = container.scrollLeft + container.clientWidth / 2;
    let closestIndex = 0;
    let minDistance = Infinity;

    cardRefs.current.forEach((el, idx) => {
      if (!el) return;
      const cardCenter = el.offsetLeft + el.offsetWidth / 2;
      const distance = Math.abs(containerCenter - cardCenter);
      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = idx;
      }
    });

    setActiveIndex(closestIndex);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      if (isInteractingRef.current || isMouseDownRef.current) return;
      setActiveIndex((prev) => {
        const next = (prev + 1) % slides.length;
        scrollToCard(next, true);
        return next;
      });
    }, 5200);

    return () => {
      clearInterval(interval);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, [scrollToCard, slides.length]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    isMouseDownRef.current = true;
    hasDraggedRef.current = false;
    markInteraction();
    const container = containerRef.current;
    if (!container) return;
    startXRef.current = e.pageX - container.offsetLeft;
    scrollLeftRef.current = container.scrollLeft;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDownRef.current) return;
    const container = containerRef.current;
    if (!container) return;
    e.preventDefault();
    const x = e.pageX - container.offsetLeft;
    const walk = (x - startXRef.current) * 1.4;
    if (Math.abs(walk) > 5) {
      hasDraggedRef.current = true;
    }
    container.scrollLeft = scrollLeftRef.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    if (isMouseDownRef.current) {
      isMouseDownRef.current = false;
      if (hasDraggedRef.current) {
        const container = containerRef.current;
        if (container) {
          const containerCenter = container.scrollLeft + container.clientWidth / 2;
          let closestIndex = 0;
          let minDistance = Infinity;
          cardRefs.current.forEach((el, idx) => {
            if (!el) return;
            const cardCenter = el.offsetLeft + el.offsetWidth / 2;
            const distance = Math.abs(containerCenter - cardCenter);
            if (distance < minDistance) {
              minDistance = distance;
              closestIndex = idx;
            }
          });
          scrollToCard(closestIndex, true);
        }
      }
    }
  };

  const handleCardClick = (route: string) => {
    if (hasDraggedRef.current) {
      hasDraggedRef.current = false;
      return;
    }
    navigateTo(route);
  };

  const handlePrev = () => {
    markInteraction();
    const prevIdx = (activeIndex - 1 + slides.length) % slides.length;
    scrollToCard(prevIdx, true);
  };

  const handleNext = () => {
    markInteraction();
    const nextIdx = (activeIndex + 1) % slides.length;
    scrollToCard(nextIdx, true);
  };

  return (
    <section
      id="business-fields"
      dir="rtl"
      className="relative pt-4 sm:pt-6 pb-6 sm:pb-8 h-auto text-gray-900 dark:text-white scroll-mt-[80px] overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8 relative z-10">
        {/* Section Header */}
        <div className="max-w-4xl mx-auto text-right mb-3 sm:mb-4">
          <div className="flex items-center justify-between gap-3 mb-1.5 sm:mb-2 flex-wrap">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <span
                className="w-[2.5px] sm:w-[3px] h-6 sm:h-7 bg-gradient-to-b from-[#e0c282] via-[#c5a059] to-[#9c7832] rounded-full shrink-0"
                aria-hidden="true"
              />
              <h2 className="text-[17px] sm:text-2xl md:text-3xl font-black text-[#240738] dark:text-[#c084fc] leading-snug tracking-tight">
                مجالات أعمالنا
              </h2>
            </div>

            <a
              href="#/services"
              onClick={(e) => navigateTo('#/services', e)}
              className="inline-flex items-center gap-1.5 text-[12px] sm:text-[13px] font-bold text-[#240738] dark:text-[#DEBF83] hover:text-[#B99A55] transition-colors"
            >
              <Layers size={14} className="text-[#B99A55]" />
              <span>الدليل الشامل للخدمات (31 خدمة)</span>
              <ArrowLeft size={13} className="text-[#B99A55]" />
            </a>
          </div>

          <p className="text-[12.5px] sm:text-sm md:text-[15px] text-gray-700 dark:text-gray-300 leading-[1.75] sm:leading-[1.8] font-medium text-right pr-3.5 sm:pr-4 max-w-3xl">
            تقدم ريفانس المالية منظومة متكاملة من الخدمات الموجهة للأفراد ضمن خمسة مجالات رئيسية مترابطة، تشمل الخدمات المصرفية والمالية، والعقارية، والقانونية والعدلية، والحكومية والإلكترونية، والمهنية والوظيفية وفق طبيعة كل حالة ومتطلباتها.
          </p>
        </div>

        {/* Horizontal 5-Field Slider */}
        <div
          className="relative w-full"
          onMouseEnter={() => {
            isInteractingRef.current = true;
          }}
          onMouseLeave={() => {
            if (!isMouseDownRef.current) markInteraction();
          }}
        >
          <div
            ref={containerRef}
            onScroll={handleScroll}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onTouchStart={() => markInteraction()}
            onTouchEnd={() => markInteraction()}
            className="flex items-center gap-2.5 sm:gap-4 md:gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar select-none cursor-grab active:cursor-grabbing px-[3vw] sm:px-[8vw] md:px-[12vw] lg:px-[14vw] py-0"
            style={{
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
              WebkitOverflowScrolling: 'touch',
              overflowAnchor: 'none',
            }}
          >
            {slides.map((slide, idx) => {
              const isActive = idx === activeIndex;

              return (
                <div
                  key={slide.id}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  onClick={() => handleCardClick(slide.route)}
                  role="button"
                  tabIndex={0}
                  aria-label={`انتقال إلى ${slide.title}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCardClick(slide.route);
                    }
                  }}
                  className={`slide snap-center shrink-0 w-[93vw] sm:w-[640px] md:w-[800px] lg:w-[940px] max-w-[1080px] aspect-[1280/720] relative select-none cursor-pointer transition-all duration-300 ease-out focus:outline-none active:scale-[0.995] rounded-2xl overflow-hidden border border-[#B99A55]/35 bg-[#1B0526] shadow-lg ${
                    isActive
                      ? 'scale-100 opacity-100 z-10'
                      : 'scale-[0.98] opacity-85 hover:opacity-100 z-0'
                  }`}
                >
                  {/* Left-side visual artwork; right ~58% covered cleanly with brand gradient so zero legacy baked-in Arabic text ever shows */}
                  <div className="absolute inset-0 overflow-hidden pointer-events-none">
                    <img
                      src={slide.image}
                      alt={slide.title}
                      width={1280}
                      height={720}
                      className={`absolute inset-y-0 left-0 h-full object-cover select-none pointer-events-none ${
                        slide.hasFullArtworkBlend
                          ? 'w-[58%] sm:w-[54%] object-center'
                          : 'w-[48%] sm:w-[46%] object-left'
                      }`}
                      loading={idx < 2 ? 'eager' : 'lazy'}
                      draggable={false}
                    />
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(270deg, #1E052A 0%, #240734 52%, rgba(36, 7, 52, 0.94) 60%, rgba(30, 5, 42, 0.42) 76%, rgba(24, 2, 36, 0.14) 100%)',
                      }}
                    />
                    <div
                      className="absolute inset-0 opacity-35"
                      style={{
                        background:
                          'radial-gradient(circle at 84% 20%, rgba(214, 181, 106, 0.22) 0%, transparent 55%)',
                      }}
                    />
                  </div>

                  {/* Subtle architectural corner accent line */}
                  <div className="absolute top-3 right-3 bottom-3 left-3 rounded-xl border border-[#B99A55]/20 pointer-events-none" />

                  {/* Crisp Arabic Typography Area (Right Side RTL) */}
                  <div className="relative z-10 h-full w-[75%] sm:w-[62%] pr-4 sm:pr-9 md:pr-12 pl-2.5 sm:pl-4 py-3.5 sm:py-8 md:py-10 flex flex-col justify-between text-right">
                    <div className="flex items-center gap-2 sm:gap-3">
                      <span className="font-mono text-[11px] sm:text-sm font-black text-[#E5C67E] tracking-widest shrink-0">
                        {slide.number}
                      </span>
                      <span className="w-5 sm:w-10 h-[1.5px] bg-[#B99A55]/70 shrink-0" />
                      <span className="text-[10px] sm:text-xs font-bold text-[#DEBF83]/95 leading-snug">
                        {slide.badge}
                      </span>
                    </div>

                    <div className="space-y-1 sm:space-y-3 my-auto">
                      <h3 className="text-[17px] sm:text-2xl md:text-[32px] font-black leading-[1.28] bg-gradient-to-l from-[#F7E5B4] via-[#DEBF83] to-[#B99A55] bg-clip-text text-transparent">
                        {slide.title}
                      </h3>
                      <p className="text-[11px] sm:text-[13.5px] md:text-[15px] text-white/85 leading-[1.55] sm:leading-[1.7] line-clamp-2 sm:line-clamp-3 max-w-xl font-medium m-0">
                        {slide.intro}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 sm:gap-2.5 text-[10px] sm:text-[12.5px] font-bold text-[#DEBF83]">
                        <span>{slide.groupCount} مجموعات</span>
                        <span className="text-[#B99A55]/50">•</span>
                        <span>{slide.serviceCount} خدمات</span>
                      </div>

                      <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[13px] font-black text-white group-hover:text-[#DEBF83]">
                        <span>استعراض الخدمات</span>
                        <ArrowLeft size={13} className="text-[#DEBF83]" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Unified Navigation Bar */}
        <div className="flex items-center justify-center gap-3 sm:gap-4 mt-[14px] sm:mt-[16px] select-none">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="المجال السابق"
            title="المجال السابق"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-[#c5a059]/40 hover:border-[#c5a059] bg-[#FBFAF8] dark:bg-[#1a0024] text-[#240738] dark:text-[#DEBF83] flex items-center justify-center transition-all duration-200 active:scale-95 shadow-xs cursor-pointer focus:outline-none"
          >
            <ChevronRight size={15} strokeWidth={2.2} />
          </button>

          <div className="flex items-center gap-1.5" dir="rtl">
            {slides.map((slide, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => {
                    markInteraction();
                    scrollToCard(idx, true);
                  }}
                  aria-label={`انتقال إلى ${slide.title}`}
                  className={`transition-all duration-300 rounded-full focus:outline-none cursor-pointer ${
                    isCurrent
                      ? 'w-6 sm:w-7 h-1.5 sm:h-2 bg-gradient-to-r from-[#e0c282] via-[#c5a059] to-[#9c7832] shadow-xs'
                      : 'w-1.5 sm:w-2 h-1.5 sm:h-2 bg-gray-300 dark:bg-white/20 hover:bg-[#c5a059]/40'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleNext}
            aria-label="المجال التالي"
            title="المجال التالي"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-[#c5a059]/40 hover:border-[#c5a059] bg-[#FBFAF8] dark:bg-[#1a0024] text-[#240738] dark:text-[#DEBF83] flex items-center justify-center transition-all duration-200 active:scale-95 shadow-xs cursor-pointer focus:outline-none"
          >
            <ChevronLeft size={15} strokeWidth={2.2} />
          </button>
        </div>

        {/* Clean compact field quick-index strip under slider for direct 1-click access */}
        <div className="mt-4 flex items-center justify-center flex-wrap gap-x-4 gap-y-2 text-[11.5px] sm:text-[12.5px]">
          {slides.map((slide, idx) => (
            <button
              key={`jump-${slide.id}`}
              type="button"
              onClick={() => handleCardClick(slide.route)}
              className={`font-bold transition-colors cursor-pointer py-1 border-b-2 ${
                idx === activeIndex
                  ? 'text-[#240738] dark:text-[#DEBF83] border-[#B99A55]'
                  : 'text-gray-600 dark:text-gray-400 border-transparent hover:text-[#B99A55]'
              }`}
            >
              <span className="text-[#B99A55] font-mono ml-1">{slide.number}</span>
              {slide.title}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

export default BusinessFields;
