import React from 'react';

export interface TabItem<T = string> {
  key: T;
  label: string;
}

interface ServiceCategoryTabsProps<T = string> {
  tabs: TabItem<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  className?: string;
  wrap?: boolean;
}

export function ServiceCategoryTabs<T = string>({
  tabs,
  activeKey,
  onChange,
  className = '',
  wrap = tabs.length >= 4,
}: ServiceCategoryTabsProps<T>) {
  return (
    <div className={`font-cairo ${className}`} dir="rtl">
      <nav
        aria-label="تبويبات الخدمات"
        className={`flex items-center border-b border-gray-200/80 dark:border-white/10 ${
          wrap
            ? 'flex-wrap gap-x-5 sm:gap-x-7 gap-y-1'
            : 'gap-6 sm:gap-8 overflow-x-auto whitespace-nowrap scrollbar-none'
        }`}
      >
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          return (
            <button
              key={String(tab.key)}
              type="button"
              onClick={() => onChange(tab.key)}
              className={`h-[42px] sm:h-[46px] px-1 inline-flex items-center relative text-[14px] sm:text-[15.5px] font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                isActive
                  ? 'text-[#180020] dark:text-gold'
                  : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              <span>{tab.label}</span>
              {isActive && (
                <span className="absolute bottom-0 right-0 left-0 h-[2.5px] bg-[#B99A55] rounded-t-full" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default ServiceCategoryTabs;
