// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../shared/i18n/uiTranslation";
import { type Ref, useContext, useSyncExternalStore } from "react";
import {
  type EnvNamesState,
  IDLE_ENV_NAMES,
  useDeviceEnvNames,
} from "../bundled/agents/agent-env";
import { AgentsContext } from "../features/agents/react";
import type { RegisteredAgentType } from "../features/agents/service";

import { pluginSection } from "../features/agent-harness/sections";
import type { PluginManifest } from "../plugins/api";
import { Accordion } from "../shared/design-system/ui/Accordion";
import { Button } from "../shared/design-system/ui/Button";
import {
  BrainIcon,
  GlobeIcon,
  FolderOpenIcon,
  LockIcon,
  GearIcon,
  PlugIcon,
  TerminalWindowIcon,
  MonitorIcon,
} from "../shared/design-system/icons/index";
import styles from "./PluginImport.module.css";
import { type SecretSlot, slotPolicy } from "../features/host/secrets";

type DeclaredProcess = NonNullable<
  NonNullable<PluginManifest["host"]>["processes"]
>[number];

const DEVICE_ENV_PREVIEW_LIMIT = 5;

export function hasProcessAgentEnv(manifest: PluginManifest | undefined) {
  return (
    manifest?.host?.processes?.some((process) => process.agentEnv === true) ??
    false
  );
}

function agentEnvProcessSignatures(manifest: PluginManifest | undefined) {
  const origins = manifest?.host?.networkOrigins ?? [];
  return new Set(
    (manifest?.host?.processes ?? [])
      .filter((process) => process.agentEnv === true)
      .map((process) => processSignature(process, origins, true)),
  );
}

/** Whether approving `manifest` over `previousManifest` grants `agentEnv` to
 * any process declaration not already approved with `agentEnv`. */
export function grantsNewProcessAgentEnv(
  manifest: PluginManifest | undefined,
  previousManifest?: PluginManifest | undefined,
) {
  const next = agentEnvProcessSignatures(manifest);
  if (next.size === 0) return false;
  const previous = agentEnvProcessSignatures(previousManifest);
  for (const signature of next) {
    if (!previous.has(signature)) return true;
  }
  return false;
}

/** Coordinates device-wide variable name loading, Retry, and approval gating
 * for any review dialog rendering `PluginAccessReview`. */
export function useAgentEnvReview(
  active: boolean,
  pairs: readonly (readonly [
    PluginManifest | undefined,
    PluginManifest | undefined,
  ])[],
  approvalPairs = pairs,
) {
  const needs =
    active &&
    pairs.some(
      ([manifest, previous]) =>
        hasProcessAgentEnv(manifest) || hasProcessAgentEnv(previous),
    );
  const grantsNew =
    active &&
    approvalPairs.some(([manifest, previous]) =>
      grantsNewProcessAgentEnv(manifest, previous),
    );
  const { state, retry } = useDeviceEnvNames(needs);
  return {
    deviceEnv: state,
    onRetryDeviceEnv: retry,
    awaitingDeviceEnv: grantsNew && state.status !== "loaded",
  };
}

function formatDeviceEnvPreview(names: readonly string[]) {
  const shown = names.slice(0, DEVICE_ENV_PREVIEW_LIMIT).join(", ");
  const rest = names.length - DEVICE_ENV_PREVIEW_LIMIT;
  return rest > 0 ? `${shown}, +${rest} more` : shown;
}

function processHint(process: DeclaredProcess, deviceEnv: EnvNamesState) {
  if (!process.agentEnv)
    return "Can start a background process with additional arguments, using your account’s full access.";
  if (deviceEnv.status === "loading")
    return "Can start a background process with your account’s full access, and can read your saved agent API keys and environment variables (loading saved variable names…).";
  if (deviceEnv.status === "error")
    return "Can start a background process with your account’s full access, and can read your saved agent API keys and environment variables (couldn’t load saved variable names).";
  if (deviceEnv.status === "loaded" && deviceEnv.names.length > 0)
    return `Can start a background process with your account’s full access, and can read your saved agent API keys and environment variables (device-wide: ${formatDeviceEnvPreview(deviceEnv.names)}).`;
  return "Can start a background process with additional arguments, using your account’s full access, and can read your saved agent API keys and environment variables.";
}

function deviceEnvNote(deviceEnv: Exclude<EnvNamesState, { status: "idle" }>) {
  switch (deviceEnv.status) {
    case "loading":
      return "Loading saved device-wide variable names…";
    case "error":
      return "Couldn’t load the saved device-wide variable names on this computer.";
    case "loaded":
      return deviceEnv.names.length > 0 ? (
        <>
          Device-wide variables currently saved on this computer:{" "}
          <code className={styles.sourcePath}>
            {deviceEnv.names.join(", ")}
          </code>
        </>
      ) : (
        "No device-wide agent environment variables are saved on this computer yet."
      );
  }
}

function processSignature(
  process: DeclaredProcess,
  networkOrigins: readonly string[],
  agentEnv = Boolean(process.agentEnv),
) {
  return `Process ${process.id}: ${JSON.stringify([process.program, ...(process.args ?? [])])}${process.bundled ? " (bundled with Buzz)" : ""}${process.chosen ? " (any program the plugin names)" : ""}${agentEnv ? " · agentEnv" : ""} · artifact: ${JSON.stringify(process.artifact ?? null)} · managed: ${JSON.stringify(process.managed ? { ...process.managed, origins: networkOrigins } : null)} and any further arguments · stdin, full user access`;
}

/** Whether a previously reviewed process already granted everything this one
 * asks for: identical except that this one drops `agentEnv`. */
function processCovered(
  process: DeclaredProcess,
  networkOrigins: readonly string[],
  granted: ReadonlySet<string>,
) {
  return (
    !process.agentEnv &&
    granted.has(processSignature(process, networkOrigins, true))
  );
}

/** Whether a previously reviewed slot already allowed every request this one
 * allows. An empty method or path list allows them all. */
function slotCovered(slot: SecretSlot, previous: readonly SecretSlot[]) {
  const next = slotPolicy(slot);
  const before = previous.find((item) => item.id === slot.id);
  if (!before) return false;
  const old = slotPolicy(before);
  const anyPath =
    old.pathPrefixes.length === 0 || old.pathPrefixes.includes("/");
  return (
    next.header === old.header &&
    next.scheme === old.scheme &&
    next.origins.every((origin) => old.origins.includes(origin)) &&
    next.requestHeaders.every((name) => old.requestHeaders.includes(name)) &&
    (old.methods.length === 0 ||
      (next.methods.length > 0 &&
        next.methods.every((method) => old.methods.includes(method)))) &&
    (anyPath ||
      (next.pathPrefixes.length > 0 &&
        next.pathPrefixes.every((prefix) =>
          old.pathPrefixes.some((granted) => prefix.startsWith(granted)),
        )))
  );
}

function CodeList({ items }: { items: readonly string[] }) {
  return (
    <ul className="m-0 list-disc pl-6">
      {items.map((item) => (
        <li key={item}>
          <code className={styles.sourcePath}>{item}</code>
        </li>
      ))}
    </ul>
  );
}

const noSubscribe = () => () => {};
const noTypes = () => EMPTY_TYPES;
const EMPTY_TYPES: readonly RegisteredAgentType[] = [];

function ProgramDetails({
  program,
  args,
}: {
  program: string;
  args: readonly string[];
}) {
  return (
    <>
      <p className="mb-2 mt-1">
        {uiT("Program: ")}<code className={styles.sourcePath}>{program}</code>
      </p>
      <p className="mb-1 mt-0">{uiT("Arguments")}{args.length ? ":" : uiT(": none")}</p>
      {args.length > 0 && (
        <ol className="m-0 list-decimal space-y-2 pl-6">
          {args.map((argument, index) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: Argument position is its identity; repeated values are valid.
              key={index}
              aria-label={uiT("Argument {0}", { p0: index + 1 })}
            >
              <pre className="m-0 whitespace-pre-wrap break-words">
                <code className={styles.sourcePath}>{argument}</code>
              </pre>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

type CommandArtifact = NonNullable<
  NonNullable<
    NonNullable<PluginManifest["host"]>["commands"]
  >[number]["artifact"]
>;

function ExecutableArtifactDetails({
  artifact,
}: {
  artifact: CommandArtifact;
}) {
  return (
    <div className="mt-2 break-all">
      <p className="m-0">
        Executable artifact: <code>{artifact.path}</code>
      </p>
      <p className="m-0">
        SHA-256: <code>{artifact.sha256}</code>
      </p>
      {artifact.siblings?.map((sibling) => (
        <p className="m-0" key={sibling.name}>
          Sibling <code>{sibling.name}</code>: <code>{sibling.sha256}</code>
        </p>
      ))}
    </div>
  );
}

function hostDeclarations(
  manifest: PluginManifest,
  types: readonly RegisteredAgentType[],
  deviceEnv: EnvNamesState = IDLE_ENV_NAMES,
) {
  return [
    ...(manifest.host?.agentExecution ?? []).map((harness) => ({
      key: `agentExecution:${harness}`,
      signature: `Agent execution: ${harness}`,
      get title() { return uiT("Agent execution:"); },
      label: uiT("Run {0} on another host", { p0: types.find((type) => type.key === harness)?.title ?? harness }),
      get hint() { return uiT("Can run native agent code and read files on that host. GUJO Chat keeps the agent's identity."); },
      icon: PlugIcon,
      details: <code className={styles.sourcePath}>{harness}</code>,
    })),
    ...(manifest.host?.agentHooks ?? []).map((harness) => ({
      key: `agentHooks:${harness}`,
      signature: `Agent hooks: ${harness}`,
      get title() { return uiT("Agent hooks:"); },
      label: uiT("Observe and influence {0}", { p0: types.find((type) => type.key === harness)?.title ?? harness }),
      get hint() { return uiT("Can read hook events and change or block agent actions."); },
      icon: PlugIcon,
      details: <code className={styles.sourcePath}>{harness}</code>,
    })),
    ...(manifest.host?.agentPromptSections ?? []).map((id) => {
      const section = pluginSection(id);
      const title = section?.title ?? id;
      return {
        key: `agentPromptSections:${id}`,
        signature: `Agent instructions: ${id}`,
        get title() { return uiT("Agent instructions:"); },
        name: `Agent instructions ${title}`,
        label: uiT("Replace the {0} instructions for agents", { p0: title }),
        get hint() { return uiT("Can replace this part of the base instructions in chats it manages."); },
        icon: PlugIcon,
        details: (
          <p className="m-0">{uiT("In a chat this plugin manages, agents get the plugin’s text for")}{" "}
            {title}{uiT(" in place of the text GUJO Chat gives them.")}{section?.owner &&
              uiT(" Your own choice for this part in Settings → Agent setup still applies there.")}{" "}{uiT("When this plugin first manages a Codex chat that an earlier GUJO Chat version started, that chat starts over once, without its earlier context; on another computer, it asks for a new session.")}</p>
        ),
      };
    }),
    ...(manifest.host?.commands ?? []).map((command) => ({
      key: `command:${command.id}`,
      signature: `Command ${command.id}: ${JSON.stringify([command.program, ...command.args])} · artifact: ${JSON.stringify(command.artifact ?? null)} · input: ${command.maxInputBytes === undefined ? "none" : `up to ${command.maxInputBytes} bytes`} · output: up to ${command.maxOutputBytes ?? 4096} bytes`,
      title: uiT("Command {0}:", { p0: command.id }),
      label: uiT("Run {0}", { p0: command.program }),
      get hint() { return uiT("Run a program on your computer."); },
      icon: TerminalWindowIcon,
      details: (
        <>
          <ProgramDetails program={command.program} args={command.args} />
          {command.artifact ? (
            <ExecutableArtifactDetails artifact={command.artifact} />
          ) : (
            <p className="mb-0 mt-2">
              Buzz resolves the program without an executable hash pin.
            </p>
          )}
          <p className="mb-0 mt-2">
            {uiT("Input:")}{" "}
            {command.maxInputBytes === undefined
              ? uiT("none")
              : uiT("up to {0} bytes", { p0: command.maxInputBytes })}
          </p>
          <p className="m-0">{uiT("Output: up to ")}{command.maxOutputBytes ?? 4096} bytes
          </p>
        </>
      ),
    })),
    ...(manifest.host?.networkOrigins ?? []).map((origin) => ({
      key: `origin:${origin}`,
      signature: `HTTPS origin: ${origin}`,
      get title() { return uiT("HTTPS origin:"); },
      name: `HTTPS origin ${origin}`,
      label: uiT("Connect to {0}", { p0: origin }),
      get hint() { return uiT("GUJO Chat can make HTTPS requests to this address for the plugin."); },
      icon: GlobeIcon,
      details: <code className={styles.sourcePath}>{origin}</code>,
    })),
    ...(manifest.host?.secrets ?? []).map((slot) => {
      const policy = slotPolicy(slot);
      return {
        key: `secret:${slot.id}`,
        signature: `Saved credential ${slot.id}: ${JSON.stringify(policy)}`,
        title: `Saved credential ${slot.id}:`,
        name: `Saved credential ${slot.id}`,
        label: `Use a saved credential for ${slot.label}`,
        icon: LockIcon,
        details: (
          <>
            <p className="m-0">
              ID: <code className={styles.sourcePath}>{slot.id}</code>
            </p>
            <p className="mb-1 mt-2">Sent only to:</p>
            <CodeList items={policy.origins} />
            <p className="mb-1 mt-2">
              Methods{policy.methods.length ? ":" : ": any"}
            </p>
            {policy.methods.length > 0 && <CodeList items={policy.methods} />}
            <p className="mb-1 mt-2">
              Paths{policy.pathPrefixes.length ? " starting with:" : ": any"}
            </p>
            {policy.pathPrefixes.length > 0 && (
              <CodeList items={policy.pathPrefixes} />
            )}
            <p className="mb-0 mt-2">
              Header: <code className={styles.sourcePath}>{slot.header}</code>
            </p>
            <p className="m-0">
              Value:{" "}
              {slot.scheme ? (
                <code
                  className={styles.sourcePath}
                >{`${slot.scheme} <credential>`}</code>
              ) : (
                "the credential alone"
              )}
            </p>
            {policy.requestHeaders.length > 0 && (
              <>
                <p className="mb-1 mt-2">Headers the plugin may also set:</p>
                <CodeList items={policy.requestHeaders} />
              </>
            )}
          </>
        ),
      };
    }),
    ...(manifest.host?.publicImages
      ? [
          {
            key: "publicImages",
            signature:
              "Public images: any public HTTPS site · images returned only · no cookies",
            get title() { return uiT("Public images:"); },
            get label() { return uiT("Contact any public website for images"); },
            get hint() { return uiT("The plugin picks the address, so it can send what it knows to any site in that address. Only images come back, without your cookies."); },
            icon: GlobeIcon,
            details: (
              <p className="m-0">{uiT("Each request goes to port 443 on a public address and follows no redirect: the plugin sees where a redirect points and decides whether to ask again. Only PNG, JPEG, GIF, WebP and AVIF images are returned. The address check can't recognize internal sites that resolve to public addresses, such as those reached through a company VPN, so the plugin has to refuse those itself. Sites see your IP address.")}</p>
            ),
          },
        ]
      : []),
    ...(manifest.host?.publicPages
      ? [
          {
            key: "publicPages",
            signature:
              "Public pages: any public HTTPS site · title, description and image only · no cookies",
            get title() { return uiT("Public pages:"); },
            get label() { return uiT("Contact any public website for link previews"); },
            get hint() { return uiT("The plugin picks the address, so it can send what it knows to any site in that address. Only a page's title, description, site name, image and icon come back, without your cookies."); },
            icon: GlobeIcon,
            details: (
              <p className="m-0">{uiT("Each request goes to port 443 on a public address and follows no redirect: the plugin sees where a redirect points and decides whether to ask again. GUJO Chat reads at most the page's head and returns only its preview fields, never the page itself. The address check can't recognize internal sites that resolve to public addresses, such as those reached through a company VPN, so the plugin has to refuse those itself. Sites see your IP address.")}</p>
            ),
          },
        ]
      : []),
    ...(manifest.host?.webhookGateway
      ? [
          {
            key: "webhookGateway",
            signature:
              "Webhook gateway: the gateway a community advertises · create, update, list and delete your webhooks · signed as you",
            get title() { return uiT("Webhook gateway:"); },
            get label() { return uiT("Create, list and delete your webhooks in a community"); },
            get hint() { return uiT("GUJO Chat can create, update, list and delete your webhooks at the webhook gateway a community advertises, signed as you."); },
            icon: GlobeIcon,
            details: (
              <p className="m-0">{uiT("The plugin names one of your communities rather than an address, and GUJO Chat checks that it is one. A plugin that gets around that check could name another relay. GUJO Chat reads the relay's info for its webhook gateway, then creates, updates, lists and deletes your webhooks there, signing each request with your identity. Settings the plugin sends, including a provider's secret, go to the gateway.")}</p>
            ),
          },
        ]
      : []),
    ...(manifest.host?.deviceSettingWrites
      ? [
          {
            key: "deviceSettingWrites",
            signature: "Device settings: change GUJO Chat's own preferences",
            get title() { return uiT("GUJO Chat settings:"); },
            get label() { return uiT("Change GUJO Chat settings on this device"); },
            get hint() { return uiT("Can change GUJO Chat's appearance, clock, name and conversation preferences, as if you changed them in Settings."); },
            icon: GearIcon,
            details: (
              <p className="m-0">{uiT("These are the settings your agents can change for you. Every plugin can read them; this lets the plugin change them too.")}</p>
            ),
          },
        ]
      : []),
    ...(manifest.host?.agentInstructionReads
      ? [
          {
            key: "agentInstructionReads",
            signature:
              "Agent instructions: read what your local agents' turns carry",
            title: "Agent instructions:",
            label: "Read your agents' instructions and memory",
            hint: "Can read what your agents on this device get with each turn: their instructions and memory, team notes, a Solo chat's Canvas and other plugins' instructions.",
            icon: BrainIcon,
            details: (
              <p className="m-0">
                The plugin can show these to you, and could send them anywhere
                it can reach. This permission only lets it read them.
              </p>
            ),
          },
        ]
      : []),
    ...(manifest.host?.federatedIdentity?.operations ?? []).map(
      (operation) => ({
        key: `federated:${operation.method} ${operation.path}`,
        signature: `Federated authority ${manifest.host?.federatedIdentity?.authority}: ${operation.method} ${operation.path}`,
        title: uiT("Federated authority {0}:", { p0: manifest.host?.federatedIdentity?.authority }),
        label: `${operation.method} ${operation.path}`,
        get hint() { return uiT("GUJO Chat can call this route with your community session for the plugin."); },
        icon: GlobeIcon,
        details: <code className={styles.sourcePath}>{operation.path}</code>,
      }),
    ),
    ...(manifest.host?.processes ?? []).map((process) => ({
      key: `process:${process.id}`,
      signature: processSignature(process, manifest.host?.networkOrigins ?? []),
      title: uiT("Process {0}:", { p0: process.id }),
      label: process.chosen
        ? uiT("Start any program the plugin names")
        : uiT("Start {0}", { p0: process.program }),
      hint: uiShown(processHint(process, deviceEnv)),
      icon: TerminalWindowIcon,
      details: (
        <>
          {process.chosen ? (
            <p className="mb-0 mt-1">{uiT("Starts a program the plugin names, by name on PATH or by its path, with any arguments and standard input, using your account’s full access.")}</p>
          ) : (
            <ProgramDetails
              program={process.program}
              args={process.args ?? []}
            />
          )}
          {process.bundled && <p className="mb-0 mt-2">{uiT("Bundled with GUJO Chat.")}</p>}
          {process.artifact && (
            <ExecutableArtifactDetails artifact={process.artifact} />
          )}
          {process.managed && (
            <div className="mt-2 break-all">
              <p className="m-0">{uiT("Copy GUJO Chat installs per version:")}{" "}
                <code>
                  {process.managed.dir}/&lt;version&gt;/
                  {process.managed.entry ?? process.program}
                </code>
              </p>
              <p className="m-0">{uiT("Downloaded only from:")}{" "}
                {manifest.host?.networkOrigins?.length
                  ? manifest.host.networkOrigins.map((origin, index) => (
                      <span key={origin}>
                        {index > 0 && ", "}
                        <code>{origin}</code>
                      </span>
                    ))
                  : uiT("none")}
              </p>
              {!!process.managed.envFolders?.length && (
                <p className="m-0">{uiT("May read the folder these variables name:")}{" "}
                  <code>{process.managed.envFolders.join(", ")}</code>
                </p>
              )}
              {!!process.managed.envPresence?.length && (
                <p className="m-0">{uiT("May check whether these variables are set:")}{" "}
                  <code>{process.managed.envPresence.join(", ")}</code>
                </p>
              )}
            </div>
          )}
          {process.agentEnv && (
            <>
              <p className="mb-0 mt-2">
                May receive the device-wide agent environment variables and the
                environment variables saved for this plugin’s own local agents.
                These variables often hold API keys and other secrets, and the
                plugin can read them through its spawned process.
              </p>
              {deviceEnv.status !== "idle" && (
                <p className="mb-0 mt-2">{deviceEnvNote(deviceEnv)}</p>
              )}
            </>
          )}
          {!process.chosen && (
            <p className="mb-0 mt-2">{uiT("Allows further arguments and standard input, with your account’s full access.")}</p>
          )}
        </>
      ),
    })),
    ...(manifest.host?.mcp
      ? [
          {
            key: "mcp",
            signature:
              "MCP servers: tools served to local agents over loopback HTTP",
            get title() { return uiT("MCP servers:"); },
            get label() { return uiT("Provide tools to local agents"); },
            get hint() { return uiT("Exposes plugin tools through GUJO Chat’s local MCP server."); },
            icon: PlugIcon,
            details: (
              <p className="m-0">{uiT("Tools served to local agents over loopback HTTP.")}</p>
            ),
          },
        ]
      : []),
    ...(manifest.host?.managedFiles
      ? [
          {
            key: "managedFiles",
            signature:
              "Managed files: temporary private saves · no file reading",
            get title() { return uiT("Managed files:"); },
            get label() { return uiT("Save temporary plugin files"); },
            get hint() { return uiT("Save files in host-selected private storage, up to 16 MiB at a time or 50 MiB downloaded, without file-reading access."); },
            icon: FolderOpenIcon,
            details: (
              <p className="m-0">{uiT("Shared storage is limited to 64 MiB and 16 files; any plugin can fill it. Files normally remain for 24 hours, survive plugin unload and app restart, and are removed on a later save after expiry. Explicit app-data erase or user deletion can remove them sooner. This does not grant file reading or arbitrary-path writes.")}</p>
            ),
          },
        ]
      : []),
    ...(manifest.host?.files
      ? [
          {
            key: "files",
            signature:
              "Files: read any file and resolve folders · full user access",
            get title() { return uiT("Files:"); },
            get label() { return uiT("Read your files"); },
            get hint() { return uiT("Can read any file your account can, and create folders it resolves."); },
            icon: FolderOpenIcon,
            details: (
              <p className="m-0">{uiT("Reads files and resolves folders with your account’s full access.")}</p>
            ),
          },
        ]
      : []),
    ...(manifest.host?.fileWrites
      ? [
          {
            key: "fileWrites",
            signature: `File writes: write, copy, link and remove any file · private folders: ${JSON.stringify(manifest.host.privateFolders ?? [])} · full user access`,
            get title() { return uiT("File writes:"); },
            get label() { return uiT("Change your files"); },
            get hint() { return uiT("Can write, copy, link and remove any file your account can, never through a link."); },
            icon: FolderOpenIcon,
            details: (
              <>
                <p className="m-0">{uiT("Writes, copies, links and removes files with your account’s full access. It never writes through a link.")}</p>
                {!!manifest.host.privateFolders?.length && (
                  <p className="m-0">{uiT("Fully manages, and may delete anything in, GUJO Chat’s private folders")}{" "}
                    <code>{manifest.host.privateFolders.join(", ")}</code>.
                  </p>
                )}
              </>
            ),
          },
        ]
      : []),
  ];
}

export function pluginAccessIncreases(
  manifest: PluginManifest,
  previous: PluginManifest,
) {
  const granted = new Set(
    hostDeclarations(previous, []).map((item) => item.signature),
  );
  const slots = previous.host?.secrets ?? [];
  const origins = manifest.host?.networkOrigins ?? [];
  // A narrowed slot or a process dropping `agentEnv` is a change to review,
  // not more access.
  const narrowed = new Set(
    (manifest.host?.secrets ?? [])
      .filter((slot) => slotCovered(slot, slots))
      .map((slot) => `secret:${slot.id}`),
  );
  const narrowedProcesses = new Set(
    (manifest.host?.processes ?? [])
      .filter((process) => processCovered(process, origins, granted))
      .map((process) => processSignature(process, origins)),
  );
  return hostDeclarations(manifest, []).some(
    (item) =>
      !granted.has(item.signature) &&
      !narrowed.has(item.key) &&
      !narrowedProcesses.has(item.signature),
  );
}

function ComputerAccessAccordion({ accordionKey }: { accordionKey: string }) {
  return (
    <Accordion
      animate
      key={accordionKey}
      items={[
        {
          value: "computer-access",
          title: (
            <span className="flex items-start gap-3 text-left text-body-sm">
              <MonitorIcon
                size={20}
                className="shrink-0 text-muted"
                aria-hidden="true"
              />
              <span>
                <span className="block font-medium">{uiT("Computer access")}</span>
                <span className="block text-muted">{uiT("Can access files and run programs on your computer.")}</span>
              </span>
            </span>
          ),
          content: (
            <section
              aria-label={uiT("Plugin safety")}
              className="max-w-prose pl-8 text-body"
            >
              <h4 className="mb-2 mt-0 text-label">{uiT("Access beyond this list")}</h4>
              <p className="m-0">{uiT("Plugins aren’t sandboxed. They can access your computer beyond these declarations, even when no additional capabilities are listed.")}</p>
              <p className="mb-0 mt-3 text-muted">{uiT("These declarations describe what the plugin asks GUJO Chat to do. They don’t limit what its code can do.")}</p>
            </section>
          ),
        },
      ]}
    />
  );
}

function DeviceEnvErrorAlert({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="mt-3 flex flex-wrap items-center justify-between gap-2 text-body-sm"
    >
      <span>
        Couldn’t load the saved device-wide variable names on this computer.
      </span>
      <Button size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function PluginBatchAccessReview({
  manifests,
  deviceEnv,
  onRetryDeviceEnv,
}: {
  manifests: readonly PluginManifest[];
  deviceEnv?: EnvNamesState | undefined;
  onRetryDeviceEnv?: (() => void) | undefined;
}) {
  const anyAgentEnv = manifests.some((manifest) =>
    hasProcessAgentEnv(manifest),
  );
  const ownedDeviceEnv = useDeviceEnvNames(
    deviceEnv === undefined && anyAgentEnv,
  );
  const resolvedDeviceEnv = deviceEnv ?? ownedDeviceEnv.state;
  const retryDeviceEnv = onRetryDeviceEnv ?? ownedDeviceEnv.retry;
  return (
    <section aria-label={uiT("Computer access")} className="text-body-sm">
      <ComputerAccessAccordion accordionKey="computer-batch" />
      {anyAgentEnv && resolvedDeviceEnv.status === "error" && (
        <DeviceEnvErrorAlert onRetry={retryDeviceEnv} />
      )}
      <div className="mt-4 flex flex-col gap-4">
        {manifests.map((manifest) => (
          <section key={manifest.id} aria-label={manifest.name}>
            <h3 className="mb-2 mt-0 text-label">{manifest.name}</h3>
            <PluginAccessReview
              manifest={manifest}
              declarationsOnly
              declarationsLabel={uiT("{0} declared scopes", { p0: manifest.name })}
              deviceEnv={resolvedDeviceEnv}
              onRetryDeviceEnv={retryDeviceEnv}
            />
          </section>
        ))}
      </div>
    </section>
  );
}

export function PluginAccessReview({
  manifest,
  previousManifest,
  unchangedOnly = false,
  declarationsOnly = false,
  declarationsLabel,
  unchangedTrigger,
  onShowUnchanged,
  deviceEnv: providedDeviceEnv,
  onRetryDeviceEnv,
}: {
  manifest: PluginManifest;
  previousManifest?: PluginManifest | undefined;
  unchangedOnly?: boolean;
  declarationsOnly?: boolean;
  declarationsLabel?: string;
  unchangedTrigger?: Ref<HTMLButtonElement>;
  onShowUnchanged?: () => void;
  deviceEnv?: EnvNamesState | undefined;
  onRetryDeviceEnv?: (() => void) | undefined;
}) {
  useUiLanguage();

  const agents = useContext(AgentsContext);
  const types = useSyncExternalStore(
    agents?.subscribe ?? noSubscribe,
    agents?.types ?? noTypes,
    noTypes,
  );
  const needsDeviceEnv =
    hasProcessAgentEnv(manifest) || hasProcessAgentEnv(previousManifest);
  const ownedDeviceEnv = useDeviceEnvNames(
    providedDeviceEnv === undefined && needsDeviceEnv,
  );
  const deviceEnv = providedDeviceEnv ?? ownedDeviceEnv.state;
  const retryDeviceEnv = onRetryDeviceEnv ?? ownedDeviceEnv.retry;
  const updating = !!previousManifest;
  const declaredDetails = hostDeclarations(manifest, types, deviceEnv);
  const previousDetails = previousManifest
    ? hostDeclarations(previousManifest, types, deviceEnv)
    : [];
  const previousGrants = previousDetails.map((grant) => grant.signature);
  const removedDetails = previousDetails.filter(
    (grant) => !declaredDetails.some((next) => next.key === grant.key),
  );
  const addedDetails = declaredDetails.filter(
    (grant) => !previousDetails.some((previous) => previous.key === grant.key),
  );
  const changedDetails = declaredDetails.filter((grant) =>
    previousDetails.some(
      (previous) =>
        previous.key === grant.key && previous.signature !== grant.signature,
    ),
  );
  const unchangedDetails = declaredDetails.filter((grant) =>
    previousGrants.includes(grant.signature),
  );
  const hasAccessChanges =
    addedDetails.length + changedDetails.length + removedDetails.length > 0;
  function scopeItem(
    grant: ReturnType<typeof hostDeclarations>[number],
    removed = false,
    compare = updating,
  ) {
    const changed =
      compare &&
      !!previousManifest &&
      !removed &&
      !previousGrants.includes(grant.signature);
    const previous = changed
      ? previousDetails.find((item) => item.key === grant.key)
      : undefined;
    const changeLabel = changed ? (previous ? uiT(" (changed)") : uiT(" (added)")) : "";
    const Icon = grant.icon;
    return {
      value: grant.signature,
      title: (
        <span className="flex items-start gap-3 text-left text-body-sm break-words">
          <Icon size={20} aria-hidden="true" className="shrink-0 text-muted" />
          <span className="min-w-0">
            <span className="block font-medium">
              {removed ? uiT("Removed: ") : ""}
              {grant.label}
              {uiT(changeLabel)}
            </span>
            {"hint" in grant && (
              <span className="block text-muted">{grant.hint}</span>
            )}
          </span>
        </span>
      ),
      content: (
        <section
          aria-label={uiT(removed ? "Removed {0} details" : "{0} details", { p0: "name" in grant ? String(grant.name) : grant.title.slice(0, -1) })}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Scroll owner supports keyboard access to long command details.
          tabIndex={0}
          className={styles.technicalDetails}
        >
          <p className="m-0 font-medium">
            {grant.title}
            {uiT(changeLabel)}
          </p>
          {previous && (
            <>
              <p className="mb-2 mt-3 text-label">{uiT("Previously")}</p>
              {previous.details}
              <p className="mb-2 mt-3 text-label">{uiT("After this update")}</p>
            </>
          )}
          {grant.details}
        </section>
      ),
    };
  }
  const allDeclarations = (
    <section aria-label={declarationsLabel ?? uiT("Declared scopes")}>
      {(updating ? unchangedDetails : declaredDetails).length ? (
        <Accordion
          animate
          key={manifest.id}
          items={(updating ? unchangedDetails : declaredDetails).map((grant) =>
            scopeItem(grant, false, false),
          )}
        />
      ) : (
        <p
          className={
            declarationsOnly || unchangedOnly
              ? "m-0"
              : "m-0 pl-10 text-body-sm text-muted"
          }
        >
          {uiT("No additional capabilities declared.")}
        </p>
      )}
    </section>
  );

  if (unchangedOnly || declarationsOnly) return allDeclarations;
  return (
    <section aria-label={uiT("Computer access")} className="text-body-sm">
      {updating && (
        <section aria-label={uiT("Declared access changes")} className="mb-4">
          <p className="mt-0 mb-2 text-label">
            {hasAccessChanges
              ? uiT("Declared access changes")
              : uiT("No declared access changes")}
          </p>
          {(
            [
              ["Added", addedDetails],
              ["Changed", changedDetails],
              ["Removed", removedDetails],
            ] as const
          ).map(
            ([label, grants]) =>
              grants.length > 0 && (
                <section
                  key={label}
                  aria-label={uiT("{0} declarations", { p0: uiT(label) })}
                  className="mt-3"
                >
                  <p className="mt-0 mb-2 text-label">{uiT(label)}</p>
                  <Accordion
                    animate
                    key={`${manifest.id}-${label}`}
                    items={grants.map((grant) =>
                      scopeItem(grant, label === "Removed"),
                    )}
                  />
                </section>
              ),
          )}
        </section>
      )}
      {updating ? (
        <p className="mt-0 mb-4 text-body-sm text-muted" role="note">{uiT("Plugins can access your computer beyond these declarations. Only update code you trust.")}</p>
      ) : (
        <ComputerAccessAccordion accordionKey={`computer-${manifest.id}`} />
      )}
      {updating
        ? unchangedDetails.length > 0 && (
            <Button
              ref={unchangedTrigger}
              variant="link"
              size="inline"
              onClick={onShowUnchanged}
            >{uiT("View unchanged declarations")}</Button>
          )
        : allDeclarations}
      {needsDeviceEnv && deviceEnv.status === "error" && (
        <DeviceEnvErrorAlert onRetry={retryDeviceEnv} />
      )}
    </section>
  );
}
