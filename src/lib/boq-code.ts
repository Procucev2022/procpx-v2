// lib/boq-code.ts - builds the <COMPANY>-BOQ-<YYMMDD>- prefix of new BOQ codes.
// The D1 insert appends the next 3-digit running number for that prefix within the tenant.
import {
  BOQ_CODE_ACCENT_PATTERN,
  BOQ_CODE_COMPANY_LETTERS,
  BOQ_CODE_COMPANY_PAD_CHARACTER,
  BOQ_CODE_DOCUMENT_TYPE,
  BOQ_CODE_TIMEZONE_OFFSET_MINUTES,
  BOQ_CODE_WORD_PATTERN,
} from '@/lib/boq-code.constants';

/**
 * Three-letter company code: initials of the first three words; with two words the first two letters of
 * the first word plus the second word's initial; with one word its first three letters. Short names are
 * padded with X. Examples: "Procucev Retail Demo" -> PRD, "HDFC" -> HDF, "Thirdwave Coffee" -> THC.
 */
export function boqCompanyCode(companyName: string): string {
  const words = String(companyName || '')
    .normalize('NFD')
    .replace(BOQ_CODE_ACCENT_PATTERN, '')
    .toUpperCase()
    .match(BOQ_CODE_WORD_PATTERN) || [];
  let letters: string;
  if (words.length >= BOQ_CODE_COMPANY_LETTERS) {
    letters = words.slice(0, BOQ_CODE_COMPANY_LETTERS).map((word) => word[0]).join('');
  } else if (words.length === 2) {
    letters = `${words[0].slice(0, 2)}${words[1][0]}`;
  } else {
    letters = words.join('');
  }
  return letters.slice(0, BOQ_CODE_COMPANY_LETTERS).padEnd(BOQ_CODE_COMPANY_LETTERS, BOQ_CODE_COMPANY_PAD_CHARACTER);
}

/** YYMMDD of the given instant in Indian Standard Time. */
export function boqCodeDate(at: Date | string): string {
  const ist = new Date(new Date(at).getTime() + BOQ_CODE_TIMEZONE_OFFSET_MINUTES * 60_000);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(ist.getUTCFullYear() % 100)}${pad(ist.getUTCMonth() + 1)}${pad(ist.getUTCDate())}`;
}

/** Prefix passed to the BOQ insert SQL, e.g. "PRD-BOQ-261209-"; the SQL adds the running number. */
export function boqCodePrefix(companyName: string, at: Date | string): string {
  return `${boqCompanyCode(companyName)}-${BOQ_CODE_DOCUMENT_TYPE}-${boqCodeDate(at)}-`;
}
