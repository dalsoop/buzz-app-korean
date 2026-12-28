// @vitest-environment jsdom
// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { channelDurationLabel } from "../../bundled/channels/ChannelDurationField";
import { starLabel } from "../../bundled/community-marketplace/view";
import { ReplySummary } from "../../features/messages/ReplySummary";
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

it("counts in English with one and with several", () => {
  expect(replies(1)).toBe("1 reply");
  expect(replies(2)).toBe("2 replies");
  expect(channelDurationLabel(1209600)).toBe("2 weeks");
  expect(channelDurationLabel(3600)).toBe("1 hour");
  expect(starLabel(1200)).toBe("1,200 stars on GitHub");
});

it("counts in Korean", async () => {
  await speakKorean();
  expect(replies(1)).toBe("답글 1개");
  expect(replies(2)).toBe("답글 2개");
  expect(channelDurationLabel(1209600)).toBe("2주");
  expect(channelDurationLabel(3600)).toBe("1시간");
  expect(starLabel(1200)).toBe("GitHub 별 1,200개");
});
