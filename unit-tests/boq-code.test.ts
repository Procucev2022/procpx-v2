import { boqCodeDate, boqCodePrefix, boqCompanyCode } from '../src/lib/boq-code';
import { BOQ_CODE_COMPANY_LETTERS, BOQ_CODE_DOCUMENT_TYPE } from '../src/lib/boq-code.constants';

describe('BOQ code format <COMPANY>-BOQ-<YYMMDD>-', () => {
  it.each([
    ['Procucev Retail Demo', 'PRD'],
    ['Bangaluru infra projects pvt ltd', 'BIP'],
    ['Thirdwave Coffee shop', 'TCS'],
    ['Thirdwave Coffee', 'THC'],
    ['HDFC', 'HDF'],
    ['  procucev   retail – demo ', 'PRD'],
    ['Café Élan Hotels', 'CEH'],
    ['3M India', '3MI'],
    ['AB', 'ABX'],
    ['A B', 'ABX'],
    ['', 'XXX'],
    ['– – –', 'XXX'],
  ])('derives the company letters of %p as %p', (name, expected) => {
    expect(boqCompanyCode(name)).toBe(expected);
    expect(boqCompanyCode(name)).toHaveLength(BOQ_CODE_COMPANY_LETTERS);
  });

  it('treats a missing company name as blank', () => {
    expect(boqCompanyCode(undefined as unknown as string)).toBe('XXX');
  });

  it('dates the code in Indian Standard Time', () => {
    expect(boqCodeDate(new Date('2026-12-09T10:00:00Z'))).toBe('261209');
    // 23:30 IST on 9 Dec is still 9 Dec, although UTC is 18:00.
    expect(boqCodeDate('2026-12-09T18:00:00Z')).toBe('261209');
    // 00:15 IST on 10 Dec is 18:45 UTC on 9 Dec.
    expect(boqCodeDate('2026-12-09T18:45:00Z')).toBe('261210');
    expect(boqCodeDate('2030-01-31T19:00:00Z')).toBe('300201');
  });

  it('builds the prefix that the D1 insert completes with a running number', () => {
    expect(boqCodePrefix('Procucev Retail Demo', new Date('2026-12-09T10:00:00Z')))
      .toBe(`PRD-${BOQ_CODE_DOCUMENT_TYPE}-261209-`);
  });
});
