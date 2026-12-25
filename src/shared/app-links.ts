// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.

// Messages and the app itself keep Buzz's `buzz:` links, which every client of
// a community reads. The system opens this app by `gujo-chat:` instead, so a
// link carries that name while it is outside: on the clipboard and in other apps.

/** A copied app link as the system opens it with this app; other text stays. */
export const outsideLink = (text: string) =>
  /^buzz:\/\/\S+$/i.test(text) ? `gujo-chat${text.slice(4)}` : text;

/** One link as the app and its messages write it. */
export const insideLink = (href: string) =>
  href.replace(/^gujo-chat:(?=\/\/)/i, "buzz:");

/** Every link in pasted text as messages write it. */
export const insideLinks = (text: string) =>
  text.replace(/(?<![\w+.-])gujo-chat:(?=\/\/)/gi, "buzz:");
