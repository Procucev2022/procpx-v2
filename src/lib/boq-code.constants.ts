// lib/boq-code.constants.ts - fixed parts of the BOQ code format <COMPANY>-BOQ-<YYMMDD>-<NNN>.

/** Number of company-name letters at the start of every BOQ code. */
export const BOQ_CODE_COMPANY_LETTERS = 3;
/** Pads a company code that has fewer usable letters than BOQ_CODE_COMPANY_LETTERS. */
export const BOQ_CODE_COMPANY_PAD_CHARACTER = 'X';
/** Document-type segment between the company letters and the date. */
export const BOQ_CODE_DOCUMENT_TYPE = 'BOQ';
/** BOQ dates use Indian Standard Time (UTC+05:30, no daylight saving). */
export const BOQ_CODE_TIMEZONE_OFFSET_MINUTES = 330;
/** Splits a company name into words of letters and digits. */
export const BOQ_CODE_WORD_PATTERN = /[A-Z0-9]+/g;
/** Combining accent marks removed after Unicode NFD normalisation. */
export const BOQ_CODE_ACCENT_PATTERN = /[̀-ͯ]/g;
