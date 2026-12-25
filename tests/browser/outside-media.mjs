// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { expect } from "./playwright-test.mjs";

/** Clicks every link preview in `within` that waits for its reader. */
export async function showPreviews(within) {
  const waiting = within.getByRole("button", { name: /^Show preview from / });
  await expect(waiting.first()).toBeVisible();
  for (let left = await waiting.count(); left > 0; left--) {
    await waiting.first().click();
    await expect(waiting).toHaveCount(left - 1);
  }
}
