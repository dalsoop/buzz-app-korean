// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Avatar } from "./design-system/ui/Avatar";
import { askForOutside, knowServers } from "./outside-media";

afterEach(cleanup);

const picture = (src: string) => {
  cleanup();
  render(<Avatar src={src} alt="Ada" fallback="Ada" />);
  return screen
    .getByRole("img", { name: "Ada" })
    .querySelector("img")
    ?.getAttribute("src");
};

it("draws pictures of the app and of joined servers, and initials for any other server's until asked", async () => {
  knowServers(["https://chat.example.net", "http://plain.example.net"]);
  for (const own of [
    "/app-icon.png",
    "data:image/png;base64,AA==",
    "blob:https://chat.example.net/1",
    "buzz-media://localhost/https%3A%2F%2Fchat.example.net%2Fmedia%2F1",
    "http://buzz-media.localhost/https%3A%2F%2Fchat.example.net%2Fmedia%2F1",
    "https://chat.example.net/icon.png",
  ])
    expect(picture(own), own).toBe(own);
  for (const outside of [
    "https://pictures.example.net/ada.png",
    "//pictures.example.net/ada.png",
    "https://chat.example.net.evil.test/icon.png",
    "https://chat.example.net:8443/icon.png",
    "http://chat.example.net/icon.png",
    "http://plain.example.net/icon.png",
    "buzz-media://evil.test/icon.png",
  ])
    expect(picture(outside), outside).toBeUndefined();

  const outside = "https://pictures.example.net/asked.png";
  expect(picture(outside)).toBeUndefined();
  await act(async () => askForOutside(outside));
  expect(
    screen.getByRole("img", { name: "Ada" }).querySelector("img"),
  ).not.toBeNull();
});
