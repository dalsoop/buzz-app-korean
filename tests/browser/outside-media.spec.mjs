// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { fileURLToPath } from "node:url";
import { test, expect } from "./fixture.mjs";
import { settle } from "./timeline.mjs";

// Browser-only: whether a picture is fetched is the web view's own decision,
// so only a real page beside a recording server proves that none is.
const picture = fileURLToPath(
  new URL("../fixtures/attachment-media/portrait.png", import.meta.url),
);

// Tall enough that the list draws every row of the conversation at once.
test.use({ viewport: { width: 1280, height: 1700 } });

/** An outside server that keeps every address the page asks it for. */
async function outsideServer(context, host) {
  const asked = [];
  await context.route(`https://${host}/**`, (route) => {
    asked.push(route.request().url());
    return route.fulfill({ path: picture, contentType: "image/png" });
  });
  return asked;
}

test("a message's outside pictures wait for a click, and the community's own load by themselves", async ({
  page,
  app,
  context,
}) => {
  const asked = await outsideServer(context, "pictures.example.org");
  // Its name only begins like the community's own server.
  const lookalike = await outsideServer(context, "primary.example.evil.test");
  const own = [];
  await context.route("**/api/relay/primary/media?**", (route) => {
    own.push(new URL(route.request().url()).searchParams.get("url"));
    return route.fulfill({ path: picture, contentType: "image/png" });
  });
  await page.goto(app.origin);
  await expect(
    page.getByRole("textbox", { name: "Message #Alpha", exact: true }),
  ).toBeVisible();
  const post = (content, tags) =>
    app.append("primary", "alpha", content, true, false, undefined, undefined, [
      ...(tags ?? []),
    ]);
  const outside = post(
    "Outside picture\n\n![chart](https://pictures.example.org/chart.png)",
  );
  const film = post("Outside film", [
    ["imeta", "url https://pictures.example.org/film.mp4", "m video/mp4"],
  ]);
  const disguised = post("Disguised picture", [
    [
      "imeta",
      "url https://primary.example.evil.test/media/photo.png",
      "m image/png",
    ],
  ]);
  const ours = post("Own picture", [
    ["imeta", "url https://primary.example/media/photo.png", "m image/png"],
  ]);
  const row = (event) =>
    page
      .getByRole("region", { name: "Channel message history" })
      .locator(`[data-message-id="${event.id}"]`);
  const opened = (event) =>
    row(event).getByRole("link", { name: "Open image attachment" });

  await expect(opened(ours).locator("img")).toBeVisible();
  expect(own).toContain("https://primary.example/media/photo.png");
  await settle(page);
  expect(asked).toEqual([]);
  expect(lookalike).toEqual([]);
  const show = row(outside).getByRole("button", {
    name: "Show picture from pictures.example.org",
  });
  await expect(show).toBeVisible();
  await expect(
    row(film).getByRole("button", {
      name: "Show video from pictures.example.org",
    }),
  ).toBeVisible();
  await expect(
    row(disguised).getByRole("button", {
      name: "Show picture from primary.example.evil.test",
    }),
  ).toBeVisible();

  // One click fetches that picture and nothing else, and the keyboard stays
  // where it was.
  await show.press("Enter");
  await expect(opened(outside).locator("img")).toBeVisible();
  await expect(opened(outside)).toBeFocused();
  expect([...new Set(asked)]).toEqual([
    "https://pictures.example.org/chart.png",
  ]);

  // The reader asked once; coming back to the channel doesn't ask again.
  await page.getByRole("button", { name: "Beta", exact: true }).click();
  await expect(row(outside)).toHaveCount(0);
  await page.getByRole("button", { name: "Alpha", exact: true }).click();
  await expect(opened(outside).locator("img")).toBeVisible();
  await expect(
    row(film).getByRole("button", {
      name: "Show video from pictures.example.org",
    }),
  ).toBeVisible();
  expect(lookalike).toEqual([]);
});
