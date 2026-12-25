// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { test, expect } from "./fixture.mjs";

// The fixture fails any relay read it doesn't expect, so this also proves the
// device index reads nothing of its own, not even on connect.
test.use({ productionBroker: true, dmLabels: true });
test("searching this device shows its rows on the key and the relay's below them", async ({
  page,
  app,
}) => {
  await page.goto(app.origin);
  await expect(page.locator("[data-message-id]").first()).toBeVisible();
  app.append("primary", "alpha", "deploy rollback quartz");
  // Only the relay holds this one. Older than the channel's newest, so a
  // refresh of the open channel doesn't bring it to the device either.
  app.append(
    "primary",
    "alpha",
    "relay only quartz",
    false,
    false,
    undefined,
    undefined,
    [],
    1600000000,
  );
  await expect(page.getByText("deploy rollback quartz")).toBeVisible();
  await page
    .getByRole("button", { name: "Search GUJO Chat", exact: true })
    .click();
  const input = page.getByRole("combobox", { name: "Search GUJO Chat" });
  const rows = page.locator("[data-search-result]");
  // The relay matches substrings, so only the device finds these letters.
  await input.fill("dplyrlbk");
  await expect(
    rows.filter({ hasText: "deploy rollback quartz" }),
  ).toBeVisible();
  await input.fill("quartz");
  await expect(rows.filter({ hasText: "relay only quartz" })).toBeVisible();
  const texts = await rows.allInnerTexts();
  const at = (text) => texts.findIndex((shown) => shown.includes(text));
  expect(at("relay only quartz")).toBeGreaterThan(at("deploy rollback quartz"));
  expect(
    texts.filter((shown) => shown.includes("deploy rollback")),
  ).toHaveLength(1);
});

test("a Korean word of two syllables finds messages as they read now", async ({
  page,
  app,
}) => {
  const say = (text, at) =>
    app.append(
      "primary",
      "alpha",
      text,
      at === undefined,
      false,
      undefined,
      undefined,
      [],
      at,
    );
  await page.goto(app.origin);
  await expect(page.locator("[data-message-id]").first()).toBeVisible();
  // Only the relay holds these, and what became of them since.
  say("지난달 회의를 화요일로 옮겼습니다", 1600000000);
  const moved = say("회의 장소는 2층입니다", 1600000100);
  app.edit("primary", "alpha", moved, "회의 장소는 5층입니다", false);
  const renamed = say("회의 자료는 창고에 있습니다", 1600000200);
  app.edit("primary", "alpha", renamed, "행사 자료는 창고에 있습니다", false);
  // The open channel receives these.
  say("주간회의는 세 시에 시작해요");
  const plan = say("납품 일정은 금요일입니다");
  await expect(page.getByText("납품 일정은 금요일입니다")).toBeVisible();
  app.edit("primary", "alpha", plan, "출시 일정은 월요일입니다");
  await expect(page.getByText("출시 일정은 월요일입니다")).toBeVisible();

  await page
    .getByRole("button", { name: "Search GUJO Chat", exact: true })
    .click();
  const input = page.getByRole("combobox", { name: "Search GUJO Chat" });
  const rows = page.locator("[data-search-result]");
  await input.fill("회의");
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: "주간회의는 세 시에" })).toBeVisible();
  await expect(rows.filter({ hasText: "지난달 회의를" })).toBeVisible();
  await expect(rows.filter({ hasText: "회의 장소는 5층" })).toBeVisible();
  // One syllable, also while the next is being composed, searches this device.
  await input.fill("출");
  await expect(rows).toHaveText([/출시 일정은 월요일입니다/]);
  await input.fill("출ㅅ");
  await expect(rows).toHaveText([/출시 일정은 월요일입니다/]);
  await input.fill("납품 일정은");
  await expect(
    page.getByText("No matching messages in accessible conversations."),
  ).toBeVisible();
  await expect(rows).toHaveCount(0);
});
