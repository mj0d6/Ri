import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUSINESS_FIELDS_DATA,
  getAllSubServices,
  getSubServiceById,
  resolveBusinessFieldById,
} from '../data/businessFieldsData';
import {
  getFieldGroups,
  isGeneralServiceRequestType,
  normalizeArabicSearchText,
  normalizeSubmitRequestPayload,
  resolveRequestDisplayInfo,
  searchAndFilterServices,
} from './servicesTaxonomy';

describe('Rifans 5-Field 18-Group 31-Service Taxonomy', () => {
  it('contains exact 5 main fields in exact canonical order', () => {
    assert.equal(BUSINESS_FIELDS_DATA.length, 5);
    assert.deepEqual(
      BUSINESS_FIELDS_DATA.map((f) => f.id),
      [
        'banking-financial',
        'real-estate',
        'legal',
        'gov-electronic',
        'career-professional',
      ]
    );
    assert.deepEqual(
      BUSINESS_FIELDS_DATA.map((f) => f.title),
      [
        'الخدمات المصرفية والمالية',
        'الخدمات العقارية',
        'الخدمات القانونية والعدلية',
        'الخدمات الحكومية والإلكترونية',
        'الخدمات المهنية والوظيفية',
      ]
    );
  });

  it('contains exact 18 service groups distributed as [4, 3, 4, 5, 2]', () => {
    const groupCounts = BUSINESS_FIELDS_DATA.map((f) => getFieldGroups(f).length);
    assert.deepEqual(groupCounts, [4, 3, 4, 5, 2]);
    const totalGroups = groupCounts.reduce((acc, n) => acc + n, 0);
    assert.equal(totalGroups, 18);

    assert.deepEqual(
      getFieldGroups(BUSINESS_FIELDS_DATA[0]).map((g) => g.title),
      [
        'الاستشارات المالية والائتمانية',
        'المديونيات والتسويات',
        'المعالجات المصرفية',
        'الطلبات المصرفية الخاصة',
      ]
    );

    assert.deepEqual(
      getFieldGroups(BUSINESS_FIELDS_DATA[4]).map((g) => g.title),
      [
        'إعداد وتطوير السيرة الذاتية',
        'الترجمة والمستندات المهنية',
      ]
    );
  });

  it('contains exact 31 unique services matching every required ID and grouping rule', () => {
    const allServices = getAllSubServices();
    assert.equal(allServices.length, 31);

    const uniqueIds = new Set(allServices.map((s) => s.id));
    assert.equal(uniqueIds.size, 31);

    const expectedCountsByField = [7, 7, 4, 9, 4];
    assert.deepEqual(
      BUSINESS_FIELDS_DATA.map((f) => f.subServices.length),
      expectedCountsByField
    );

    // Special rules: waiver-request preserved in special-banking-requests
    const waiver = getSubServiceById('waiver-request');
    assert.ok(waiver);
    assert.equal(waiver.field.id, 'banking-financial');
    assert.equal(waiver.subService.groupId, 'special-banking-requests');

    // All 3 CV services grouped under cv-development while remaining distinct services
    const cvGroup = getFieldGroups(BUSINESS_FIELDS_DATA[4]).find(
      (g) => g.id === 'cv-development'
    );
    assert.ok(cvGroup);
    assert.deepEqual(
      cvGroup.services.map((s) => s.id),
      ['cv-design', 'cv-optimization', 'cv-ats']
    );

    // certified-translation remains strictly unavailable
    const translation = getSubServiceById('certified-translation');
    assert.ok(translation);
    assert.equal(translation.field.id, 'career-professional');
    assert.equal(translation.subService.status, 'unavailable');
  });

  it('resolves legacy field aliases seamlessly without breaking links', () => {
    const fin = resolveBusinessFieldById('financial');
    assert.ok(fin);
    assert.equal(fin.field.id, 'banking-financial');
    assert.equal(fin.isLegacyAlias, true);

    const bnk = resolveBusinessFieldById('banking');
    assert.ok(bnk);
    assert.equal(bnk.field.id, 'banking-financial');
    assert.equal(bnk.isLegacyAlias, true);

    const elec = resolveBusinessFieldById('electronic');
    assert.ok(elec);
    assert.equal(elec.field.id, 'gov-electronic');
    assert.equal(elec.isLegacyAlias, true);

    const canonical = resolveBusinessFieldById('legal');
    assert.ok(canonical);
    assert.equal(canonical.field.id, 'legal');
    assert.equal(canonical.isLegacyAlias, false);
  });

  it('normalizes Arabic text and filters services accurately by query, field, and group', () => {
    assert.equal(normalizeArabicSearchText('إِعَادَةُ جَدْوَلَةٍ'), 'اعاده جدوله');

    const cvMatches = searchAndFilterServices(BUSINESS_FIELDS_DATA, {
      query: 'سيرة',
    });
    assert.ok(cvMatches.length >= 3);
    assert.ok(cvMatches.some((s) => s.id === 'cv-design'));
    assert.ok(cvMatches.some((s) => s.id === 'cv-optimization'));
    assert.ok(cvMatches.some((s) => s.id === 'cv-ats'));

    // Field filter with legacy alias works
    const legacyFiltered = searchAndFilterServices(BUSINESS_FIELDS_DATA, {
      fieldId: 'electronic',
      query: 'حساب المواطن',
    });
    assert.equal(legacyFiltered.length, 1);
    assert.equal(legacyFiltered[0].id, 'citizen-account');

    // Group filter works
    const groupFiltered = searchAndFilterServices(BUSINESS_FIELDS_DATA, {
      fieldId: 'real-estate',
      groupId: 'valuation-auctions',
    });
    assert.deepEqual(
      groupFiltered.map((s) => s.id),
      ['real-estate-auctions', 'certified-valuation', 'certified-valuation-reports']
    );
  });

  it('normalizes DynamicServiceForm flat payloads cleanly into data and files', () => {
    const normalized = normalizeSubmitRequestPayload(
      {
        type: 'financial_consulting',
        service_id: 'financial-consulting',
        fullName: 'أحمد العتيبي',
        bankName: 'مصرف الراجحي',
        uploadedDocuments: ['كشف حساب بنكي.pdf'],
      },
      BUSINESS_FIELDS_DATA
    );

    assert.equal(normalized.type, 'financial_consulting');
    assert.equal(normalized.data.service_id, 'financial-consulting');
    assert.equal(normalized.data.service_name, 'الاستشارات المالية');
    assert.equal(normalized.data.service_category, 'banking-financial');
    assert.equal(normalized.data.service_group_id, 'financial-credit-consulting');
    assert.equal(normalized.data.bank, 'مصرف الراجحي');
    assert.equal(normalized.files.length, 1);
    assert.equal(normalized.files[0].fileName, 'كشف حساب بنكي.pdf');
    assert.ok(normalized.details.includes('الاستشارات المالية'));
  });

  it('resolves all 31 service requestTypes and separates general services from dedicated flows', () => {
    const allServices = getAllSubServices();
    const dedicatedTabTypes = new Set(['waive_request', 'rescheduling_request']);

    for (const entry of allServices) {
      const expectedGeneral = !dedicatedTabTypes.has(entry.requestType);
      assert.equal(
        isGeneralServiceRequestType(entry.requestType),
        expectedGeneral,
        `Unexpected general classification for ${entry.requestType} (${entry.id})`
      );
      const display = resolveRequestDisplayInfo(
        { type: entry.requestType, data: { service_id: entry.id } },
        BUSINESS_FIELDS_DATA
      );
      assert.equal(display.serviceName, entry.name);
      assert.equal(display.fieldTitle, entry.fieldTitle);
      assert.equal(display.groupTitle, entry.groupTitle);
    }

    assert.equal(isGeneralServiceRequestType('service_request'), true);
    assert.equal(isGeneralServiceRequestType('waive_request'), false);
    assert.equal(isGeneralServiceRequestType('rescheduling_request'), false);
    assert.equal(isGeneralServiceRequestType('scheduling_request'), false);
    assert.equal(isGeneralServiceRequestType('seized_amounts_request'), false);
    assert.equal(isGeneralServiceRequestType('contact'), false);
  });
});
