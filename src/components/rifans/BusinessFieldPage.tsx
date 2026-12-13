import React, { useState, useEffect, useMemo } from 'react';
import {
  BUSINESS_FIELDS_DATA,
  SubServiceItem,
  ServiceGroupItem,
  resolveBusinessFieldById,
  getFieldGroups,
} from '../../data/businessFieldsData';
import { normalizeArabicSearchText } from '../../lib/servicesTaxonomy';
import { useAuth } from '../../contexts/AuthContext';
import Header from './Header';
import Footer from './Footer';
import ElectronicServicesPage from './ElectronicServicesPage';
import {
  ServiceHero,
  ServiceItemCard,
  ServiceDetailLayout,
  ServiceBreadcrumb,
  ServiceSearch,
  ServiceCategoryTabs,
} from './services';
import { getServiceImage } from '../../data/serviceImages';

interface BusinessFieldPageProps {
  fieldId?: string;
  serviceId?: string;
  onBack?: () => void;
}

export const BusinessFieldPage: React.FC<BusinessFieldPageProps> = ({ fieldId, serviceId, onBack }) => {
  const { user } = useAuth();

  const resolved = useMemo(() => resolveBusinessFieldById(fieldId), [fieldId]);
  const currentField = resolved?.field || BUSINESS_FIELDS_DATA[0];
  const groups = useMemo(() => getFieldGroups(currentField), [currentField]);

  const [activeGroupId, setActiveGroupId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedOption, setSelectedOption] = useState<string>('');

  const selectedMatch = useMemo(() => {
    if (!serviceId) return null;
    for (const g of groups) {
      const sub = g.services.find((s) => s.id === serviceId);
      if (sub) return { subService: sub, group: g };
    }
    return null;
  }, [groups, serviceId]);

  const selectedSubService = selectedMatch?.subService || null;
  const selectedGroup = selectedMatch?.group || null;

  // Reset filters when switching main field
  useEffect(() => {
    setActiveGroupId('all');
    setSearchQuery('');
    window.scrollTo({ top: 0 });
  }, [currentField.id, serviceId]);

  // Initialize first option when opening a service detail with options
  useEffect(() => {
    if (selectedSubService?.options && selectedSubService.options.length > 0) {
      setSelectedOption(selectedSubService.options[0]);
    } else {
      setSelectedOption('');
    }
  }, [selectedSubService]);

  const groupTabs = useMemo(
    () => [
      { key: 'all', label: `الكل (${currentField.subServices.length})` },
      ...groups.map((g) => ({
        key: g.id,
        label: `${g.title} (${g.services.length})`,
      })),
    ],
    [groups, currentField.subServices.length]
  );

  const filteredGroups = useMemo<ServiceGroupItem[]>(() => {
    const normQuery = normalizeArabicSearchText(searchQuery);

    return groups
      .filter((g) => activeGroupId === 'all' || g.id === activeGroupId)
      .map((g) => {
        if (!normQuery) return g;
        const matchingServices = g.services.filter((s) => {
          const parts = [
            s.name,
            s.subtitle || '',
            s.description,
            g.title,
            ...(s.highlights || []),
            ...(s.whatWeOffer || []),
            ...(s.options || []),
          ];
          return parts.some((p) => normalizeArabicSearchText(p).includes(normQuery));
        });
        return { ...g, services: matchingServices };
      })
      .filter((g) => g.services.length > 0);
  }, [groups, activeGroupId, searchQuery]);

  // Field 4 (الخدمات الحكومية والإلكترونية) delegates to its specialized directory view
  if (currentField.id === 'gov-electronic') {
    return (
      <ElectronicServicesPage
        onBack={onBack}
        initialServiceId={selectedSubService?.id || serviceId}
      />
    );
  }

  const handleSubServiceClick = (sub: SubServiceItem) => {
    if (sub.id === 'waiver-request') {
      window.location.hash = '#/health-waiver';
      return;
    }
    window.location.hash = `#/service-page/${sub.id}`;
  };

  const handleApplyNow = (subService: SubServiceItem, group?: ServiceGroupItem | null) => {
    if (subService.status === 'unavailable') {
      return;
    }
    if (subService.id === 'waiver-request') {
      window.location.hash = '#/health-waiver';
      return;
    }

    const prefillPayload = {
      notes: selectedOption
        ? `طلب خدمة: ${subService.name} — المسار المحدد: ${selectedOption}`
        : `طلب خدمة: ${subService.name} ضمن ${currentField.title}`,
      serviceOption: selectedOption || undefined,
      groupId: group?.id,
      groupTitle: group?.title,
    };

    if (!user) {
      sessionStorage.setItem(
        'pending_service_request',
        JSON.stringify({
          serviceId: subService.id,
          fieldId: currentField.id,
          serviceName: subService.name,
          fieldTitle: currentField.title,
          prefill: prefillPayload,
        })
      );
      window.dispatchEvent(new CustomEvent('open-auth'));
      return;
    }

    window.dispatchEvent(
      new CustomEvent('open-service-form', {
        detail: {
          serviceId: subService.id,
          fieldId: currentField.id,
          prefill: prefillPayload,
        },
      })
    );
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

  return (
    <div className="min-h-screen bg-[#FCFBF8] dark:bg-[#08010C] text-gray-900 dark:text-gray-100 font-cairo flex flex-col" dir="rtl">
      <Header />

      {selectedSubService ? (
        <>
          <ServiceBreadcrumb
            items={[
              { label: 'الرئيسية', href: '#/' },
              { label: 'مجالات أعمالنا', href: '#/#business-fields' },
              {
                label: currentField.title,
                onClick: () => {
                  window.location.hash = `#/business-field/${currentField.id}`;
                },
              },
              ...(selectedGroup ? [{ label: selectedGroup.title }] : []),
              { label: selectedSubService.name, isCurrent: true },
            ]}
            backLabel="العودة للمجال"
            onBack={() => {
              window.location.hash = `#/business-field/${currentField.id}`;
            }}
          />

          <main className="flex-1 w-full max-w-[1000px] mx-auto px-4 sm:px-5 md:px-6 lg:px-8 py-4 sm:py-6">
            <ServiceDetailLayout
              heroImage={getServiceImage(selectedSubService.id)}
              title={selectedSubService.name}
              badge={selectedGroup?.title}
              shortDescription={selectedSubService.subtitle}
              notice={selectedSubService.legalDisclaimer}
              aboutTitle="نبذة عن الخدمة"
              aboutText={selectedSubService.description}
              optionsSlot={
                selectedSubService.options && selectedSubService.options.length > 0 ? (
                  <div className="space-y-3 pt-2">
                    <h2 className="text-[18px] md:text-[20px] font-bold text-[#180020] dark:text-white m-0">
                      خيارات ومسارات الخدمة المتاحة
                    </h2>
                    <p className="text-[14px] text-gray-600 dark:text-gray-400 m-0">
                      يرجى تحديد المسار المطلوب لتجهيز نموذج الطلب:
                    </p>
                    <div className="space-y-2 mt-2">
                      {selectedSubService.options.map((opt, idx) => {
                        const isSelected = selectedOption === opt;
                        const formattedIndex = idx < 9 ? `0${idx + 1}` : `${idx + 1}`;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedOption(opt)}
                            className={`w-full min-h-[52px] px-4 py-2.5 rounded-xl border flex items-center justify-between text-right transition-all cursor-pointer ${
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
                                className={`text-[14px] sm:text-[15px] font-bold truncate ${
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
              benefitsTitle="أبرز مزايا الخدمة للأفراد"
              benefits={selectedSubService.highlights}
              requirementsTitle="المستندات والمتطلبات المقترحة"
              requirements={selectedSubService.requirements}
              timelineTitle="مراحل وإجراءات تنفيذ الطلب"
              timelineSteps={selectedSubService.steps}
              ctaTitle="تنفيذ الطلب"
              ctaButtonText="تقديم طلب إلكتروني للخدمة"
              ctaNote={
                selectedOption
                  ? `المسار المحدد: ${selectedOption}`
                  : selectedGroup
                    ? `${currentField.title} • ${selectedGroup.title}`
                    : undefined
              }
              isUnavailable={selectedSubService.status === 'unavailable'}
              onCtaClick={() => handleApplyNow(selectedSubService, selectedGroup)}
            />
          </main>
        </>
      ) : (
        <>
          <ServiceBreadcrumb
            items={[
              { label: 'الرئيسية', href: '#/' },
              { label: 'مجالات أعمالنا', href: '#/#business-fields' },
              { label: currentField.title, isCurrent: true },
            ]}
            backLabel="رجوع"
            onBack={handleDirectoryBack}
          />

          <main className="flex-1 w-full max-w-[1000px] mx-auto px-4 sm:px-5 md:px-6 lg:px-8 py-5 sm:py-7 text-right space-y-6">
            <ServiceHero
              kicker={`مجالات أعمالنا • ${currentField.number}`}
              title={currentField.title}
              subtitle={`${groups.length} مجموعات خدمات • ${currentField.subServices.length} خدمات`}
              description={currentField.intro}
            />

            {/* Field Internal Search & Group Filter Tabs */}
            <div className="space-y-4">
              <ServiceSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder={`ابحث في خدمات ${currentField.title}...`}
              />

              {groups.length > 1 && (
                <ServiceCategoryTabs
                  tabs={groupTabs}
                  activeKey={activeGroupId}
                  onChange={(key) => setActiveGroupId(String(key))}
                />
              )}
            </div>

            {/* Grouped Services List */}
            {filteredGroups.length > 0 ? (
              <div className="space-y-8 pt-2">
                {filteredGroups.map((group) => (
                  <section key={group.id} aria-labelledby={`group-heading-${group.id}`} className="space-y-2">
                    <div className="border-b border-[#B99A55]/35 pb-3 flex items-baseline justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] font-mono font-black text-[#B99A55]">
                            {group.number}
                          </span>
                          <h2
                            id={`group-heading-${group.id}`}
                            className="text-[16px] sm:text-xl font-black leading-[1.375] text-[#2A0E32] dark:text-gold m-0"
                          >
                            {group.title}
                          </h2>
                        </div>
                        {group.description && (
                          <p className="text-[12.5px] sm:text-[13.5px] text-gray-600 dark:text-gray-400 mt-1 mb-0">
                            {group.description}
                          </p>
                        )}
                      </div>
                      <span className="text-[12px] font-bold text-gray-500 dark:text-gray-400 shrink-0">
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
                          badge={service.id === 'waiver-request' ? 'صفحة مستقلة متخصصة' : undefined}
                          isUnavailable={service.status === 'unavailable'}
                          ctaText={
                            service.id === 'waiver-request'
                              ? 'الانتقال لصفحة طلب الإعفاء'
                              : 'طلب الخدمة / التفاصيل'
                          }
                          onSelect={() => handleSubServiceClick(service)}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-gray-500 dark:text-gray-400 space-y-2">
                <p className="text-[16px] font-bold text-gray-800 dark:text-gray-200 m-0">
                  لم نجد أي خدمة مطابقة لبحثك في هذا المجال
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveGroupId('all');
                  }}
                  className="text-[14px] font-bold text-gold hover:underline cursor-pointer"
                >
                  عرض جميع الخدمات في {currentField.title}
                </button>
              </div>
            )}
          </main>
        </>
      )}

      <Footer />
    </div>
  );
};

export default BusinessFieldPage;
