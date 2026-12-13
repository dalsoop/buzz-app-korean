// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { expect, it } from "vitest";
import { nativeHookOutput, piHookOutput } from "./hook-output";

it("attributes native hook explanations without rewriting decisions or tool payloads", () => {
  const output = {
    decision: "block",
    reason: "Reply first",
    continue: false,
    stopReason: "Stop here",
    systemMessage: "Policy notice",
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: "Reply first",
      additionalContext: "Policy context",
      updatedInput: { reason: "literal argument", command: "echo hello" },
      decision: { behavior: "deny", message: "Permission denied" },
    },
  };
  const original = structuredClone(output);
  expect(nativeHookOutput(output, "berd-call")).toEqual({
    ...output,
    reason: "[GUJO Chat plugin: berd-call] Reply first",
    stopReason: "[GUJO Chat plugin: berd-call] Stop here",
    systemMessage: "[GUJO Chat plugin: berd-call] Policy notice",
    hookSpecificOutput: {
      ...output.hookSpecificOutput,
      permissionDecisionReason: "[GUJO Chat plugin: berd-call] Reply first",
      additionalContext: "[GUJO Chat plugin: berd-call] Policy context",
      decision: {
        behavior: "deny",
        message: "[GUJO Chat plugin: berd-call] Permission denied",
      },
    },
  });
  expect(output).toEqual(original);
  expect(nativeHookOutput({ decision: "block" }, "policy")).toEqual({
    decision: "block",
    reason: "[GUJO Chat plugin: policy]",
  });
  expect(
    nativeHookOutput(
      { hookSpecificOutput: { permissionDecision: "deny" } },
      "policy",
    ),
  ).toEqual({
    hookSpecificOutput: {
      permissionDecision: "deny",
      permissionDecisionReason: "[GUJO Chat plugin: policy]",
    },
  });
  expect(nativeHookOutput({ continue: false }, "policy")).toEqual({
    continue: false,
    stopReason: "[GUJO Chat plugin: policy]",
  });
  expect(nativeHookOutput({}, "policy")).toEqual({});
});

it("attributes Pi blocks and replacement output without changing arguments or image data", () => {
  expect(piHookOutput({ block: "Reply first" }, "berd-call")).toEqual({
    block: "[GUJO Chat plugin: berd-call] Reply first",
  });
  expect(piHookOutput({ block: "" }, "policy")).toEqual({
    block: "[GUJO Chat plugin: policy]",
  });
  const args = { arguments: { text: "literal text", block: "literal block" } };
  expect(piHookOutput(args, "policy")).toEqual(args);
  const output = {
    output: [
      { type: "text", text: "Replacement" },
      { type: "image", data: "bytes", mimeType: "image/png" },
    ],
    details: { text: "metadata" },
  };
  expect(piHookOutput(output, "policy")).toEqual({
    ...output,
    output: [
      { type: "text", text: "[GUJO Chat plugin: policy]" },
      ...output.output,
    ],
  });
  expect(piHookOutput(null, "policy")).toBeNull();
});
