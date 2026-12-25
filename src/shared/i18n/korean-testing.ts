// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { onTestFinished } from "vitest";
import { setAppLanguage } from "../../i18n";

/** Show the app in Korean until the current test ends. */
export async function speakKorean() {
  await setAppLanguage("ko");
  onTestFinished(async () => {
    await setAppLanguage("en");
  });
}

/** The English words a Korean reader still meets in this part of the screen, in
 * its text and in the labels a screen reader or a tooltip gives. `names` are
 * the names a person gave, product names and addresses, which stay as written. */
export function englishIn(part: Element, ...names: string[]) {
  const shown = [part.textContent ?? ""];
  for (const element of [part, ...part.querySelectorAll("*")])
    for (const name of ["aria-label", "title", "placeholder", "alt"])
      shown.push(element.getAttribute(name) ?? "");
  return shown.flatMap((text) => {
    for (const name of ["GUJO", "Chat", ...names])
      text = text.replaceAll(name, " ");
    return text.match(/[A-Za-z]{2,}/g) ?? [];
  });
}
