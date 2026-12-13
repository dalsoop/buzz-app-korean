// GUJO Chat: the first-run landing's organisation address.
import { expect, it } from "vitest";
import { defaultServerAddress } from "./ServerChoice";

it("fills the landing with the policy's pinned relay before the packaged community, and nothing without either", () => {
  const policy = {
    pinned: "https://relay.example",
    allowlist: [],
    wildcards: [],
  };
  expect(defaultServerAddress(policy, "https://packaged.example")).toBe(
    "https://relay.example",
  );
  expect(defaultServerAddress(undefined, "https://packaged.example")).toBe(
    "https://packaged.example",
  );
  expect(defaultServerAddress(undefined, "")).toBe("");
});
