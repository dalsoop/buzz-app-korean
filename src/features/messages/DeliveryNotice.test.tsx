// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DeliveryNotice } from "./DeliveryNotice";
import type { ChannelMessage } from "../relay/contracts";
import { OLD_EVENT_NOT_FOUND } from "../relay/outbox";
import { READ_STATE_TIMESTAMP_REFUSAL } from "../relay/read-state-host";
import { SENDS_ITSELF, TOO_OLD_TO_RETRY } from "./delivery";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const row: ChannelMessage = {
  id: "message",
  channelId: "channel",
  authorId: "author",
  content: "Message",
  createdAt: 1,
  mentions: [],
  attachments: [],
  reactions: [],
  participants: [],
  replyCount: 0,
};

it.each(["sending", "accepted", "unknown", "failed"] as const)(
  "keeps %s feedback visible without a retry handler",
  (delivery) => {
    render(<DeliveryNotice row={{ ...row, delivery }} />);
    expect(screen.getByRole("status")).not.toHaveClass("sr-only");
    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeInTheDocument();
  },
);

it.each(["sending", "accepted", "unknown", "failed"] as const)(
  "hides %s feedback only when its retry action is available",
  (delivery) => {
    render(<DeliveryNotice row={{ ...row, delivery }} retry={vi.fn()} />);
    const canRetry = delivery === "unknown" || delivery === "failed";
    expect(screen.getByRole("status").classList.contains("sr-only")).toBe(
      canRetry,
    );
    expect(!!screen.queryByRole("button", { name: "Retry" })).toBe(canRetry);
  },
);

it("offers Retry as soon as a pending send fails, and stays quiet while unconfirmed", () => {
  vi.useFakeTimers({ now: 100_050 });
  const pending = { ...row, createdAt: 100 };
  const retry = vi.fn();
  const view = render(
    <DeliveryNotice row={{ ...pending, delivery: "sending" }} retry={retry} />,
  );
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  view.rerender(
    <DeliveryNotice row={{ ...pending, delivery: "failed" }} retry={retry} />,
  );
  expect(screen.getByRole("status")).toHaveTextContent(
    "Couldn’t send this message.",
  );
  expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  view.rerender(
    <DeliveryNotice row={{ ...pending, delivery: "unknown" }} retry={retry} />,
  );
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("explains a refused retry and stops offering it until the delivery changes", () => {
  const retry = vi.fn(() => {
    throw new Error("Retry this from the plugin that sent it.");
  });
  const view = render(
    <DeliveryNotice row={{ ...row, delivery: "failed" }} retry={retry} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Couldn’t send this message. Retry this from the plugin that sent it.",
  );
  expect(screen.getByRole("status")).not.toHaveClass("sr-only");
  expect(
    screen.queryByRole("button", { name: "Retry" }),
  ).not.toBeInTheDocument();
  view.rerender(
    <DeliveryNotice row={{ ...row, delivery: "unknown" }} retry={retry} />,
  );
  expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
});

it("offers a message this device refused as too old as a new one instead of Retry", () => {
  vi.useFakeTimers({ now: (1_000 + 16 * 60) * 1000 });
  const retry = vi.fn();
  render(
    <DeliveryNotice
      row={{
        ...row,
        createdAt: 1_000,
        delivery: "unknown",
        deliveryError: `Retry blocked: ${OLD_EVENT_NOT_FOUND}`,
      }}
      retry={retry}
    />,
  );
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent(TOO_OLD_TO_RETRY);
  expect(status).not.toHaveClass("sr-only");
  expect(
    screen.queryByRole("button", { name: "Retry" }),
  ).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Send again as a new message" }),
  );
  expect(retry).toHaveBeenCalledWith(row.id);
});

it("says while offline that a recent message goes out by itself", () => {
  vi.useFakeTimers({ now: 1_060_000 });
  const waiting = { ...row, createdAt: 1_000, delivery: "failed" } as const;
  const view = render(<DeliveryNotice row={waiting} offline />);
  expect(screen.getByRole("status")).toHaveTextContent(SENDS_ITSELF);
  view.rerender(
    <DeliveryNotice row={{ ...waiting, createdAt: 100 }} offline />,
  );
  expect(screen.getByRole("status")).not.toHaveTextContent(SENDS_ITSELF);
  // The relay said no, so it does not go out again.
  view.rerender(
    <DeliveryNotice row={{ ...waiting, deliveryRefused: true }} offline />,
  );
  expect(screen.getByRole("status")).toHaveTextContent(
    "Couldn’t send this message.",
  );
  // Where nobody can send it again, the notice still says what happened.
  view.rerender(<DeliveryNotice row={waiting} />);
  expect(screen.getByRole("status")).not.toHaveTextContent(SENDS_ITSELF);
  // The relay takes a message for 15 minutes.
  view.rerender(<DeliveryNotice row={waiting} offline />);
  expect(screen.getByRole("status")).toHaveTextContent(SENDS_ITSELF);
  act(() => vi.advanceTimersByTime(14 * 60_000));
  expect(screen.getByRole("status")).not.toHaveTextContent(SENDS_ITSELF);
});

it("keeps Retry for the relay's timestamp refusal, even past its window here", () => {
  // Signed by a clock 20 minutes ahead: 16 minutes later this device counts
  // the message as old, but the relay sees it 4 minutes ahead and accepts it.
  vi.useFakeTimers({ now: (1_000 + 16 * 60) * 1000 });
  render(
    <DeliveryNotice
      row={{
        ...row,
        createdAt: 1_000,
        delivery: "unknown",
        deliveryError: `Retry blocked: ${READ_STATE_TIMESTAMP_REFUSAL}`,
      }}
      retry={vi.fn()}
    />,
  );
  expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  expect(screen.getByRole("status")).not.toHaveTextContent(TOO_OLD_TO_RETRY);
});
