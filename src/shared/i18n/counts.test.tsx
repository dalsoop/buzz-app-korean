// @vitest-environment jsdom
// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { channelDurationLabel } from "../../bundled/channels/ChannelDurationField";
import { day, starLabel } from "../../bundled/community-marketplace/view";
import { costText, sessionCount } from "../../bundled/usage/format";
import { ReplySummary } from "../../features/messages/ReplySummary";
import { localTimeLabel } from "../../features/profiles/local-time";
import { speakKorean } from "./korean-testing";

const replies = (count: number) =>
  render(
    <ReplySummary
      count={count}
      media={(url) => url}
      participants={[]}
      profiles={new Map()}
      resolveName={(_, name) => name}
    />,
  ).container.textContent;

const labels = () => [
  replies(2),
  channelDurationLabel(1209600),
  starLabel(1200),
  day("2026-12-25T00:00:00Z"),
  sessionCount(12_400),
  costText({ value: 3, partial: true }),
  ...["Asia/Seoul", "Pacific/Kiritimati", "Pacific/Pago_Pago"].map((zone) =>
    localTimeLabel(zone, new Date("2026-12-25T10:30:00Z"), "Pacific/Niue"),
  ),
];

it("has a word of its own for one in English", () => {
  expect(replies(1)).not.toBe(replies(2)?.replace("2", "1"));
  expect(channelDurationLabel(3600)).not.toBe(
    channelDurationLabel(7200).replace("2", "1"),
  );
});

it("counts and dates in the language of the app, whatever the Mac speaks", async () => {
  for (const label of labels()) expect(label).not.toMatch(/[가-힣]/);
  await speakKorean();
  for (const label of labels()) {
    expect(label).toMatch(/\d/);
    expect(label).toMatch(/[가-힣]/);
    expect(label?.replace("GitHub", "")).not.toMatch(/[A-Za-z]/);
  }
});
