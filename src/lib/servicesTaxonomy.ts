export type BusinessFieldId =
  | 'banking-financial'
  | 'real-estate'
  | 'legal'
  | 'gov-electronic'
  | 'career-professional';

export type LegacyBusinessFieldId = 'financial' | 'banking' | 'electronic';

export interface SubServiceCustomField {
  label: string;
  name: string;
  type: 'text' | 'number' | 'select' | 'textarea';
  placeholder?: string;
  options?: string[];
  required?: boolean;
}

export interface SubServiceItem {
  id: string;
  name: string;
  iconName: string;
  description: string;
  highlights: string[];
  requirements: string[];
  steps: string[];
  requestType: string;
  customFields: SubServiceCustomField[];
  subtitle?: string;
  category?: 'cv-employment' | 'government' | 'financing-support' | 'documents-submission';
  groupId?: string;
  groupTitle?: string;
  isMostRequested?: boolean;
  status?: 'available' | 'unavailable';
  options?: string[];
  legalDisclaimer?: string;
  whatWeOffer?: string[];
}

export interface ServiceGroupItem {
  id: string;
  number: string;
  title: string;
  description?: string;
  services: SubServiceItem[];
}

export interface BusinessFieldItem {
  id: BusinessFieldId;
  number: string;
  title: string;
  badge: string;
  intro: string;
  image: string;
  groups: ServiceGroupItem[];
  subServices: SubServiceItem[];
}

export const LEGACY_FIELD_ALIASES: Record<LegacyBusinessFieldId, BusinessFieldId> = {
  financial: 'banking-financial',
  banking: 'banking-financial',
  electronic: 'gov-electronic',
};

export function normalizeArabicSearchText(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

export function resolveFieldId(idOrAlias?: string): BusinessFieldId | undefined {
  if (!idOrAlias) return undefined;
  const clean = idOrAlias.trim();
  if ((clean as LegacyBusinessFieldId) in LEGACY_FIELD_ALIASES) {
    return LEGACY_FIELD_ALIASES[clean as LegacyBusinessFieldId];
  }
  const canonical: BusinessFieldId[] = [
    'banking-financial',
    'real-estate',
    'legal',
    'gov-electronic',
    'career-professional',
  ];
  return canonical.includes(clean as BusinessFieldId) ? (clean as BusinessFieldId) : undefined;
}

export function resolveBusinessField(
  fields: BusinessFieldItem[],
  idOrAlias?: string
): { field: BusinessFieldItem; isLegacyAlias: boolean; legacyId?: string } | undefined {
  if (!idOrAlias) return undefined;
  const trimmed = idOrAlias.trim();
  const isLegacy = trimmed in LEGACY_FIELD_ALIASES;
  const targetId = resolveFieldId(trimmed);
  if (!targetId) return undefined;
  const field = fields.find((f) => f.id === targetId);
  if (!field) return undefined;
  return {
    field,
    isLegacyAlias: isLegacy,
    legacyId: isLegacy ? trimmed : undefined,
  };
}

export function getFieldGroups(field: BusinessFieldItem): ServiceGroupItem[] {
  if (field.groups && field.groups.length > 0) {
    return field.groups;
  }
  return [
    {
      id: `${field.id}-default`,
      number: '01',
      title: field.title,
      services: field.subServices || [],
    },
  ];
}

export function findSubService(
  fields: BusinessFieldItem[],
  serviceId: string
): { subService: SubServiceItem; field: BusinessFieldItem; group: ServiceGroupItem } | null {
  for (const field of fields) {
    for (const group of getFieldGroups(field)) {
      const sub = group.services.find((s) => s.id === serviceId);
      if (sub) {
        return { subService: sub, field, group };
      }
    }
  }
  return null;
}

export interface FlattenedServiceEntry extends SubServiceItem {
  fieldId: BusinessFieldId;
  fieldTitle: string;
  fieldNumber: string;
  groupId: string;
  groupTitle: string;
  groupNumber: string;
}

export function flattenAllServices(fields: BusinessFieldItem[]): FlattenedServiceEntry[] {
  const result: FlattenedServiceEntry[] = [];
  for (const field of fields) {
    for (const group of getFieldGroups(field)) {
      for (const sub of group.services) {
        result.push({
          ...sub,
          fieldId: field.id,
          fieldTitle: field.title,
          fieldNumber: field.number,
          groupId: group.id,
          groupTitle: group.title,
          groupNumber: group.number,
        });
      }
    }
  }
  return result;
}

export interface ServiceSearchFilterOptions {
  query?: string;
  fieldId?: string;
  groupId?: string;
}

export function searchAndFilterServices(
  fields: BusinessFieldItem[],
  options: ServiceSearchFilterOptions = {}
): FlattenedServiceEntry[] {
  const { query = '', fieldId = 'all', groupId = 'all' } = options;
  const resolvedFieldId = fieldId && fieldId !== 'all' ? resolveFieldId(fieldId) || fieldId : 'all';
  const normQuery = normalizeArabicSearchText(query);

  return flattenAllServices(fields).filter((entry) => {
    if (resolvedFieldId !== 'all' && entry.fieldId !== resolvedFieldId) {
      return false;
    }
    if (groupId && groupId !== 'all' && entry.groupId !== groupId) {
      return false;
    }
    if (!normQuery) return true;

    const searchableParts = [
      entry.name,
      entry.subtitle || '',
      entry.description,
      entry.fieldTitle,
      entry.groupTitle,
      ...(entry.highlights || []),
      ...(entry.whatWeOffer || []),
      ...(entry.options || []),
    ];

    return searchableParts.some((part) => normalizeArabicSearchText(part).includes(normQuery));
  });
}

const SPECIAL_NON_SERVICE_TYPES = new Set([
  'waive_request',
  'rescheduling_request',
  'scheduling_request',
  'seized_amounts_request',
  'contact',
]);

export function isGeneralServiceRequestType(type?: string | null): boolean {
  if (!type) return false;
  if (type === 'service_request') return true;
  return !SPECIAL_NON_SERVICE_TYPES.has(type);
}

export interface NormalizedSubmitRequest {
  type: string;
  details: string;
  data: Record<string, any>;
  files: any[];
}

export function normalizeSubmitRequestPayload(
  requestData: Record<string, any>,
  fields: BusinessFieldItem[]
): NormalizedSubmitRequest {
  const existingData =
    requestData?.data && typeof requestData.data === 'object' && !Array.isArray(requestData.data)
      ? { ...requestData.data }
      : {};

  // Preserve flat keys submitted by forms like DynamicServiceForm
  const reservedTopKeys = new Set(['type', 'details', 'data', 'files', 'status', 'user_id', 'id', 'created_at']);
  for (const [k, v] of Object.entries(requestData || {})) {
    if (!reservedTopKeys.has(k) && existingData[k] === undefined && v !== undefined) {
      existingData[k] = v;
    }
  }

  // Enrich taxonomy metadata if service_id is present
  const candidateServiceId = existingData.service_id || existingData.serviceId;
  if (candidateServiceId) {
    const found = findSubService(fields, String(candidateServiceId));
    if (found) {
      existingData.service_id = existingData.service_id || found.subService.id;
      existingData.service_name = existingData.service_name || found.subService.name;
      existingData.service_category = existingData.service_category || found.field.id;
      existingData.service_category_title = existingData.service_category_title || found.field.title;
      existingData.service_group_id = existingData.service_group_id || found.group.id;
      existingData.service_group_title = existingData.service_group_title || found.group.title;
    }
  }

  // Normalize bank key compatibility across dashboards
  if (!existingData.bank && existingData.bankName) {
    existingData.bank = existingData.bankName;
  }

  const resolvedDetails =
    requestData?.details ||
    (existingData.service_name
      ? `${existingData.service_name}${existingData.fullName ? ` - ${existingData.fullName}` : ''}`
      : '') ||
    existingData.additionalNotes ||
    '';

  const normalizedFiles = Array.isArray(requestData?.files)
    ? requestData.files
    : Array.isArray(existingData.uploadedDocuments)
      ? existingData.uploadedDocuments.map((doc: any) =>
          typeof doc === 'string' ? { fileName: doc, type: 'مستند مرفق' } : doc
        )
      : [];

  return {
    type: requestData?.type || 'general',
    details: resolvedDetails,
    data: existingData,
    files: normalizedFiles,
  };
}

export interface RequestDisplayInfo {
  title: string;
  serviceName: string;
  fieldTitle?: string;
  groupTitle?: string;
  summaryLine: string;
}

const LEGACY_TYPE_LABELS: Record<string, string> = {
  waive_request: 'طلب إعفاء من المنتجات التمويلية',
  rescheduling_request: 'إعادة جدولة المنتجات التمويلية',
  scheduling_request: 'إعادة جدولة المنتجات التمويلية',
  seized_amounts_request: 'إتاحة النسبة النظامية والمبالغ المستثناة',
  statutory_ratio_request: 'تقديم طلب إتاحة النسبة النظامية من المبالغ المستثناة من الحجز',
  statutory_ratio: 'إتاحة النسبة النظامية',
  ratio_request: 'إتاحة النسبة النظامية',
  financial_consultation: 'الاستشارات المالية',
  consultation_request: 'طلب استشارة مالية',
  service_request: 'طلب خدمة',
  contact: 'تواصل واستفسار',
  contract_signed: 'توقيع عقد',
  new_client: 'عميل جديد',
  general: 'طلب عام',
};

export function resolveRequestDisplayInfo(
  req: { type?: string | null; details?: string | null; data?: Record<string, any> | null },
  fields: BusinessFieldItem[]
): RequestDisplayInfo {
  const data = req?.data && typeof req.data === 'object' ? req.data : {};
  const type = req?.type || 'general';

  // 1. Direct lookup by service_id
  const serviceId = data.service_id || data.serviceId;
  let found = serviceId ? findSubService(fields, String(serviceId)) : null;

  // 2. Fallback lookup by requestType across all 31 services
  if (!found && type && type !== 'service_request' && type !== 'general') {
    for (const field of fields) {
      for (const group of getFieldGroups(field)) {
        const sub = group.services.find((s) => s.requestType === type);
        if (sub) {
          found = { subService: sub, field, group };
          break;
        }
      }
      if (found) break;
    }
  }

  const serviceName =
    data.service_name ||
    data.subService ||
    found?.subService.name ||
    LEGACY_TYPE_LABELS[type] ||
    'طلب خدمة';

  const fieldTitle =
    data.service_category_title ||
    found?.field.title ||
    (data.service_category ? resolveBusinessField(fields, String(data.service_category))?.field.title : undefined);

  const groupTitle = data.service_group_title || found?.group.title;

  const bankOrEntity = data.bank || data.bankName || '';
  const summaryParts: string[] = [];
  if (fieldTitle && groupTitle) {
    summaryParts.push(`${fieldTitle} • ${groupTitle}`);
  } else if (fieldTitle) {
    summaryParts.push(fieldTitle);
  }
  if (bankOrEntity) {
    summaryParts.push(bankOrEntity);
  } else if (data.salary) {
    summaryParts.push(`الراتب: ${data.salary}`);
  } else if (req?.details && req.details !== serviceName) {
    summaryParts.push(req.details);
  }

  return {
    title: serviceName,
    serviceName,
    fieldTitle,
    groupTitle,
    summaryLine: summaryParts.join(' — ') || req?.details || serviceName,
  };
}
