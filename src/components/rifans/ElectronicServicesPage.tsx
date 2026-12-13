import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Sparkles,
  FileCheck,
  Building2,
  ShieldCheck,
  Landmark,
  Briefcase,
  Leaf,
  Award,
  FolderArchive,
  Send,
  ClipboardCheck,
} from 'lucide-react';
import Header from './Header';
import Footer from './Footer';
import {
  BUSINESS_FIELDS_DATA,
  SubServiceItem,
  BusinessFieldItem,
  ServiceGroupItem,
  resolveBusinessFieldById,
  getFieldGroups,
  getSubServiceById,
} from '../../data/businessFieldsData';
import { normalizeArabicSearchText } from '../../lib/servicesTaxonomy';
import { currentRouteKey } from '@/lib/routes';
import { useAuth } from '../../contexts/AuthContext';
import {
  ServiceHero,
  ServiceSearch,
  ServicePopularList,
  ServiceCategoryTabs,
  ServiceItemCard,
  ServiceDetailLayout,
  ServiceBreadcrumb,
} from './services';
import { getServiceImage } from '../../data/serviceImages';

// Unified icon resolver for electronic services
export const getElectronicServiceIcon = (iconName: string, className = 'text-gold') => {
  const props = { size: 24, strokeWidth: 2, className };
  switch (iconName) {
    case 'FileText':
      return <FileText {...props} />;
    case 'Sparkles':
      return <Sparkles {...props} />;
    case 'FileCheck':
      return <FileCheck {...props} />;
    case 'Building2':
      return <Building2 {...props} />;
    case 'ShieldCheck':
      return <ShieldCheck {...props} />;
    case 'Landmark':
      return <Landmark {...props} />;
    case 'Briefcase':
      return <Briefcase {...props} />;
    case 'Leaf':
      return <Leaf {...props} />;
    case 'Award':
      return <Award {...props} />;
    case 'FolderArchive':
      return <FolderArchive {...props} />;
    case 'Send':
      return <Send {...props} />;
    case 'ClipboardCheck':
      return <ClipboardCheck {...props} />;
    default:
      return <FileText {...props} />;
  }
};

interface ElectronicServicesPageProps {
  initialServiceId?: string;
  onBack?: () => void;
}

export const ElectronicServicesPage: React.FC<ElectronicServicesPageProps> = ({
  initialServiceId,
  onBack,
}) => {
  const { user } = useAuth();

  // Resolve the canonical field 'gov-electronic' (الخدمات الحكومية والإلكترونية)
  const electronicField = useMemo<BusinessFieldItem>(() => {
    return (
      resolveBusinessFieldById('gov-electronic')?.field || BUSINESS_FIELDS_DATA[0]
    );
  }, []);

  const groups = useMemo<ServiceGroupItem[]>(
    () => getFieldGroups(electronicField),
    [electronicField]
  );

  const allServices = electronicField.subServices;

  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroupId, setActiveGroupId] = useState<string>('all');

  // Support both services within gov-electronic AND legacy /electronic-services/:id deep links across all 31 services
  const [selectedService, setSelectedService] = useState<SubServiceItem | null>(() => {
    if (initialServiceId) {
      return (
        allServices.find((s) => s.id === initialServiceId) ||
        getSubServiceById(initialServiceId)?.subService ||
        null
      );
    }
    return null;
  });

  const [selectedOption, setSelectedOption] = useState<string>('');

  const groupTabs = useMemo(
    () => [
      { key: 'all', label: `الكل (${allServices.length})` },
      ...groups.map((g) => ({
        key: g.id,
        label: `${g.title} (${g.services.length})`,
      })),
    ],
    [groups, allServices.length]
  );

  useEffect(() => {
    const handleHashChange = () => {
      const hash = currentRouteKey();
      if (hash.startsWith('#/electronic-service/')) {
        const id = hash.replace('#/electronic-service/', '');
        const found =
          allServices.find((s) => s.id === id) ||
          getSubServiceById(id)?.subService;
        if (found) {
          setSelectedService(found);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      } else if (hash.includes('service=')) {
        const match = hash.match(/service=([a-zA-Z0-9_-]+)/);
        if (match && match[1]) {
          const found =
            allServices.find((s) => s.id === match[1]) ||
            getSubServiceById(match[1])?.subService;
          if (found) {
            setSelectedService(found);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
        }
      }

      if (
        hash === '#/electronic-services' ||
        hash === '#/business-field/electronic' ||
        hash === '#/business-field/gov-electronic'
      ) {
        if (!initialServiceId) {
          setSelectedService(null);
        }
      }
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('popstate', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('popstate', handleHashChange);
    };
  }, [allServices, initialServiceId]);

  useEffect(() => {
    if (selectedService) {
      if (selectedService.options && selectedService.options.length > 0) {
        setSelectedOption(selectedService.options[0]);
      } else {
        setSelectedOption('');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [selectedService]);

  const mostRequestedList = useMemo(() => {
    const targetOrder = [
      'citizen-account',
      'social-security',
      'reef-support',
      'freelance-financing',
      'gov-services',
    ];
    const ordered: SubServiceItem[] = [];
    targetOrder.forEach((id) => {
      const item = allServices.find((s) => s.id === id);
      if (item) ordered.push(item);
    });
    allServices.forEach((s) => {
      if (s.isMostRequested && !ordered.some((o) => o.id === s.id)) {
        ordered.push(s);
      }
    });
    return ordered;
  }, [allServices]);

  const filteredGroups = useMemo<ServiceGroupItem[]>(() => {
    const normQuery = normalizeArabicSearchText(searchQuery);

    return groups
      .filter((g) => activeGroupId === 'all' || g.id === activeGroupId)
      .map((g) => {
        if (!normQuery) return g;
        const matchingServices = g.services.filter((service) => {
          const parts = [
            service.name,
            service.subtitle || '',
            service.description,
            g.title,
            ...(service.highlights || []),
            ...(service.options || []),
          ];
          return parts.some((part) => normalizeArabicSearchText(part).includes(normQuery));
        });
        return { ...g, services: matchingServices };
      })
      .filter((g) => g.services.length > 0);
  }, [groups, activeGroupId, searchQuery]);

  const selectedContext = useMemo(() => {
    if (!selectedService) return null;
    return getSubServiceById(selectedService.id);
  }, [selectedService]);

  const handleOpenServiceDetails = (service: SubServiceItem) => {
    setSelectedService(service);
    window.location.hash = `#/service-page/${service.id}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToList = () => {
    setSelectedService(null);
    window.location.hash = '#/business-field/gov-electronic';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDirectoryBack = () => {
    if (onBack) {
      onBack();
    } else if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.hash = '#/#business-fields';
    }
  };

  const handleStartServiceRequest = (service: SubServiceItem) => {
    if (service.status === 'unavailable') {
      return;
    }

    const parentField = selectedContext?.field || electronicField;
    const parentGroup = selectedContext?.group;

    const prefillData: any = {
      notes: `طلب خدمة: ${service.name}${selectedOption ? ` - المسار المحدد: ${selectedOption}` : ''}`,
      serviceOption: selectedOption || service.options?.[0] || '',
      groupId: parentGroup?.id,
      groupTitle: parentGroup?.title,
    };

    if (!user) {
      sessionStorage.setItem(
        'pending_service_request',
        JSON.stringify({
          serviceId: service.id,
          fieldId: parentField.id,
          prefill: prefillData,
        })
      );
      window.dispatchEvent(new CustomEvent('open-auth', { detail: { mode: 'login' } }));
      return;
    }

    window.dispatchEvent(
      new CustomEvent('open-service-form', {
        detail: {
          serviceId: service.id,
          fieldId: parentField.id,
          prefill: prefillData,
        },
      })
    );
  };

  return (
    <div className="min-h-screen bg-[#FCFBF8] dark:bg-[#08010C] text-gray-900 dark:text-gray-100 font-cairo flex flex-col" dir="rtl">
      <Header />

      {selectedService ? (
        <>
          <ServiceBreadcrumb
            items={[
              { label: 'الرئيسية', href: '#/' },
              { label: 'مجالات أعمالنا', href: '#/#business-fields' },
              {
                label: selectedContext?.field.title || electronicField.title,
                onClick: () => {
                  const targetFieldId = selectedContext?.field.id || 'gov-electronic';
                  setSelectedService(null);
                  window.location.hash = `#/business-field/${targetFieldId}`;
                },
              },
              ...(selectedContext?.group ? [{ label: selectedContext.group.title }] : []),
              { label: selectedService.name, isCurrent: true },
            ]}
            backLabel="العودة للقائمة"
            onBack={handleBackToList}
          />

          <div className="flex-1 w-full max-w-[1000px] mx-auto px-4 sm:px-5 md:px-6 lg:px-8 py-5 sm:py-7">
            <ServiceDetailLayout
              heroImage={getServiceImage(selectedService.id)}
              title={selectedService.name}
              badge={selectedContext?.group?.title || (selectedService.isMostRequested ? 'الأكثر طلباً' : undefined)}
              shortDescription={selectedService.subtitle}
              notice={selectedService.legalDisclaimer}
              aboutTitle="ماذا نقدم في هذه الخدمة"
              aboutText={selectedService.description}
              optionsSlot={
                selectedService.options && selectedService.options.length > 0 ? (
                  <div className="space-y-3 pt-2">
                    <h2 className="text-[18px] md:text-[20px] font-bold text-[#180020] dark:text-white m-0">
                      خيارات ومسارات الخدمة المتاحة
                    </h2>
                    <p className="text-[14px] text-gray-600 dark:text-gray-400 m-0">
                      يرجى تحديد المسار أو نوع المعاملة المراد إنجازها:
                    </p>
                    <div className="space-y-2 mt-2">
                      {selectedService.options.map((opt, idx) => {
                        const isSelected = selectedOption === opt;
                        const formattedIndex = idx < 9 ? `0${idx + 1}` : `${idx + 1}`;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedOption(opt)}
                            className={`w-full min-h-[54px] px-4 py-2.5 rounded-xl border flex items-center justify-between text-right transition-all cursor-pointer ${
                              isSelected
                                ? 'border-gold bg-[#B99A55]/10 shadow-xs'
                                : 'border-gray-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] hover:border-gold/40'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                  isSelected
                                    ? 'border-gold bg-gold'
                                    : 'border-gray-400 dark:border-gray-600'
                                }`}
                              >
                                {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#180020]" />}
                              </span>
                              <span
                                className={`text-[14.5px] sm:text-[15.5px] font-bold truncate ${
                                  isSelected ? 'text-[#180020] dark:text-gold' : 'text-gray-800 dark:text-gray-200'
                                }`}
                              >
                                {opt}
                              </span>
                            </div>
                            <span className="text-[13px] font-mono font-bold text-gold shrink-0 mr-2">
                              {formattedIndex}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : undefined
              }
              benefitsTitle="أبرز مزايا الخدمة"
              benefits={selectedService.highlights}
              requirementsTitle="المتطلبات"
              requirements={selectedService.requirements}
              timelineTitle="خطوات إنجاز الطلب"
              timelineSteps={
                selectedService.steps && selectedService.steps.length > 0
                  ? selectedService.steps
                  : [
                      'اختيار نوع الخدمة والمسار المناسب.',
                      'إدخال البيانات والمعلومات الأساسية بدقة.',
                      'رفع المستندات والوثائق المطلوبة.',
                      'مراجعة الطلب والتأكد من مطابقة الشروط.',
                      'إرسال الطلب ومتابعة حالته إلكترونياً.',
                    ]
              }
              ctaTitle="تنفيذ الطلب"
              ctaButtonText="ابدأ طلب الخدمة"
              ctaNote={selectedOption ? `المسار المحدد: ${selectedOption}` : undefined}
              isUnavailable={selectedService.status === 'unavailable'}
              onCtaClick={() => handleStartServiceRequest(selectedService)}
            />
          </div>
        </>
      ) : (
        <>
          <ServiceBreadcrumb
            items={[
              { label: 'الرئيسية', href: '#/' },
              { label: 'مجالات أعمالنا', href: '#/#business-fields' },
              { label: electronicField.title, isCurrent: true },
            ]}
            backLabel="رجوع"
            onBack={handleDirectoryBack}
          />

          <div className="flex-1 w-full max-w-[1000px] mx-auto px-4 sm:px-5 md:px-6 lg:px-8 py-6 sm:py-8">
            <div className="space-y-6 sm:space-y-7 text-right">
              <div className="space-y-5">
                <ServiceHero
                  kicker={`مجالات أعمالنا • ${electronicField.number}`}
                  title={electronicField.title}
                  subtitle={`${groups.length} مجموعات خدمات • ${allServices.length} خدمات`}
                  description={electronicField.intro}
                />

                {/* Harmonized Visual Card Banner matching BusinessFields.tsx (masks legacy baked-in Arabic text) */}
                <div className="relative max-w-[820px] aspect-[21/9] sm:aspect-[16/7] rounded-2xl overflow-hidden border border-[#B99A55]/35 bg-[#1B0526] shadow-md">
                  <img
                    src="/business-fields/electronic.jpeg?v=4"
                    alt={`${electronicField.title} - شركة ريفانس المالية`}
                    className="absolute inset-y-0 left-0 w-[48%] h-full object-cover object-left pointer-events-none select-none"
                    loading="eager"
                    referrerPolicy="no-referrer"
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(270deg, #1E052A 0%, #240734 54%, rgba(36, 7, 52, 0.94) 62%, rgba(30, 5, 42, 0.35) 80%, rgba(24, 2, 36, 0.14) 100%)',
                    }}
                  />
                  <div className="relative z-10 h-full w-[66%] sm:w-[60%] pr-5 sm:pr-8 pl-4 py-4 sm:py-6 flex flex-col justify-center gap-2 text-right">
                    <span className="text-[11px] sm:text-xs font-bold text-[#DEBF83]">
                      بوابة الخدمات الحكومية والإلكترونية
                    </span>
                    <h2 className="text-[17px] sm:text-2xl font-black text-white m-0 leading-snug">
                      {electronicField.title}
                    </h2>
                    <p className="text-[11.5px] sm:text-sm text-white/80 line-clamp-2 m-0">
                      {electronicField.badge}
                    </p>
                  </div>
                </div>
              </div>

              <ServiceSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="ابحث بالاسم، مثل: حساب المواطن، الضمان، ريف، العمل الحر، مستندات..."
              />

              {!searchQuery && activeGroupId === 'all' && (
                <ServicePopularList
                  title="الأكثر طلبًا في هذا المجال"
                  items={mostRequestedList}
                  onSelect={(item) => {
                    const service = allServices.find((s) => s.id === item.id);
                    if (service) handleOpenServiceDetails(service);
                  }}
                  className="pb-6 border-b border-gray-200/80 dark:border-white/10"
                />
              )}

              <ServiceCategoryTabs
                tabs={groupTabs}
                activeKey={activeGroupId}
                onChange={(key) => setActiveGroupId(String(key))}
              />

              {filteredGroups.length > 0 ? (
                <div className="space-y-8">
                  {filteredGroups.map((group) => (
                    <section key={group.id} className="space-y-2">
                      <div className="border-b border-[#B99A55]/35 pb-2.5 flex items-baseline justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] font-mono font-black text-[#B99A55]">
                            {group.number}
                          </span>
                          <h2 className="text-[16px] sm:text-xl font-black text-[#2A0E32] dark:text-gold m-0">
                            {group.title}
                          </h2>
                        </div>
                        <span className="text-[12px] font-bold text-gray-500 dark:text-gray-400">
                          {group.services.length} {group.services.length === 1 ? 'خدمة' : 'خدمات'}
                        </span>
                      </div>

                      <div>
                        {group.services.map((service) => (
                          <ServiceItemCard
                            key={service.id}
                            id={service.id}
                            name={service.name}
                            description={service.subtitle || service.description}
                            badge={service.isMostRequested ? 'الأكثر طلباً' : undefined}
                            isUnavailable={service.status === 'unavailable'}
                            ctaText="طلب الخدمة / التفاصيل"
                            onSelect={() => handleOpenServiceDetails(service)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center text-gray-500 dark:text-gray-400 space-y-3">
                  <p className="text-[17px] font-bold text-gray-800 dark:text-gray-200 m-0">
                    لم نجد أي خدمة مطابقة لبحثك
                  </p>
                  <p className="text-[14px] m-0">
                    جرّب البحث بكلمات أخرى أو اختر أحد التصنيفات أعلاه.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveGroupId('all');
                    }}
                    className="inline-block text-[14px] font-bold text-gold hover:underline cursor-pointer pt-2"
                  >
                    إعادة ضبط البحث
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <Footer />
    </div>
  );
};

export default ElectronicServicesPage;
