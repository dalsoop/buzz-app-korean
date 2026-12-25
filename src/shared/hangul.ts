// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
/** Korean writing, as far as searching typed text needs it. */

/** Whether `text` holds Korean: a whole syllable ("회") or a letter ("ㅎ"). */
export const hasHangul = (text: string) => /[가-힣ㄱ-ㅣ]/.test(text);

/** Whether `text` holds a whole Korean syllable, which says about as much as
 * two or three Latin letters. */
export const hasSyllable = (text: string) => /[가-힣]/.test(text);

/** `text` without the letter still being composed onto its last syllable, so
 * "회ㅇ", on the way to "회의", reads "회". Letters alone ("ㅋㅋ") stay. */
export const composed = (text: string) =>
  text.replace(/([가-힣])[ㄱ-ㅣ]$/, "$1");
