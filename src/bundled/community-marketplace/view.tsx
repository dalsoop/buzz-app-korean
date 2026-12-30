// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiLocale } from "../../shared/i18n/uiLocale";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { isTauri } from "@tauri-apps/api/core";
import type { Context } from "@deepseek-ai/cordis";
import { Dialog as SharedDialog } from "../../shared/design-system/ui/Dialog";
import {
  accessSummary,
  authorKey,
  authorName,
  categories,
  type Index,
  type Listing,
  loadIndex,
  search,
  shared,
  type Sort,
  sorted,
  sorts,
  tierLabels,
} from "./catalog";
import {
  activePluginIds,
  type InstallationStatus,
  type InstallResult,
  type PluginsCapability,
  sourceOf,
} from "./install";
import {
  accessKey,
  loadCommunity,
  relayOf,
  repositoryHeads,
  repositoryOf,
  SHARE_PROMPT,
  shortKey,
  subscribeAccess,
} from "./community";
import pluginManifest from "./manifest.json";
import { createMarkdown } from "./markdown";
import {
  type CheckedSource,
  checkSource,
  describeSource,
  listingLinks,
  parseSourceInput,
  sourceKey,
  sourceLine,
} from "./submit";

type ReactLike = Context["react"];
type Phase = "review" | InstallResult | "failed";
type Node = ReturnType<ReactLike["createElement"]> | string | null;
export const PLUGIN_ID = "buzz.community-marketplace";
export const PAGE_ID = "marketplace";

const REVALIDATE_MS = 30_000;

export const VERIFIED_LABEL = "Verified plugin: upstream maintainers reviewed this version";

// Sits on the plugin's name, so the mark reads as the plugin's and not its author's.
const Verified = () => (
  <svg
    className="bm-verified"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    role="img"
    aria-label={VERIFIED_LABEL}
  >
    <title>{VERIFIED_LABEL}</title>
    <path
      fill="currentColor"
      d="M12 1.5 14.6 4l3.5-.5.9 3.4 3.2 1.6-1.3 3.3 1.3 3.3-3.2 1.6-.9 3.4-3.5-.5L12 22.1 9.4 19.6l-3.5.5-.9-3.4-3.2-1.6 1.3-3.3-1.3-3.3L5 6.9l.9-3.4 3.5.5z"
    />
    <path
      fill="none"
      stroke="var(--bg-app, #fff)"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="m8 12.2 2.7 2.7L16 9.4"
    />
  </svg>
);

const Search = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const https = (url: string | undefined) =>
  url?.startsWith("https://") ? url : undefined;

const IMAGE_ORIGINS: readonly string[] = pluginManifest.host.networkOrigins;
const originOf = (url: string | undefined) => {
  try {
    return url ? new URL(url).origin : undefined;
  } catch {
    return undefined;
  }
};
// Only the origins this plugin states it contacts load on their own; any other
// address would tell its author who is browsing before anyone clicked through.
const stated = (url: string | undefined) => {
  const origin = originOf(https(url));
  return origin !== undefined && IMAGE_ORIGINS.includes(origin)
    ? url
    : undefined;
};

export const listingLink = (slug: string) =>
  `buzz://plugin?id=${PLUGIN_ID}&page=${PAGE_ID}&route.slug=${encodeURIComponent(slug)}`;
const pageLink = `buzz://plugin?id=${PLUGIN_ID}&page=${PAGE_ID}`;
export const DESKTOP_LABEL = "Open in the GUJO Chat desktop app";

export const day = (iso: string) =>
  new Date(iso).toLocaleDateString(uiLocale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
export const starLabel = (count: number) =>
  uiT(count === 1 ? "{0} star on GitHub" : "{0} stars on GitHub", {
    p0: count.toLocaleString(uiLocale()),
  });

export const trustLabel = (listing: Listing) =>
  shared(listing)
    ? "Shared here · not reviewed"
    : listing.official
      ? "Official"
      : listing.verified
        ? "Verified by upstream"
        : "Community · not reviewed";
// A verified card carries the mark on its name instead of a label beside its author.
export const cardTrustLabel = (listing: Listing) =>
  shared(listing)
    ? "Shared here"
    : listing.official
      ? "Official"
      : listing.verified
        ? null
        : "Unreviewed";
const trustTone = (listing: Listing) =>
  listing.official ? "default" : listing.verified ? "active" : undefined;
const tierTone = { low: "active", medium: undefined, high: "warn" } as const;

export function slugFromTarget(target: unknown): string | null {
  const params = (
    target as { route?: { params?: { slug?: unknown } } } | undefined
  )?.route?.params;
  return typeof params?.slug === "string" ? params.slug : null;
}

export function createViews(
  ctx: Context,
  capability: PluginsCapability | undefined,
) {
  const React = ctx.react;
  const { useEffect, useMemo, useState, useSyncExternalStore } = React;
  const Markdown = createMarkdown();

  const listeners = new Set<() => void>();
  let active = activePluginIds(ctx);
  const refreshActive = () => {
    active = activePluginIds(ctx);
    for (const listener of listeners) listener();
  };
  ctx.effect(() => ctx.pages.subscribe(refreshActive));
  const panels = (
    ctx as unknown as {
      panels?: { subscribe?(listener: () => void): () => void };
    }
  ).panels;
  const subscribePanels = panels?.subscribe;
  if (subscribePanels) ctx.effect(() => subscribePanels(refreshActive));
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const installedState = () => active;

  // Kept outside the page so a card's Add to Buzz can hand off to the listing's page.
  const phases = new Map<string, Phase>();
  const phaseListeners = new Set<() => void>();
  const setPhase = (slug: string, phase: Phase) => {
    phases.set(slug, phase);
    for (const listener of phaseListeners) listener();
  };
  const subscribePhase = (listener: () => void) => {
    phaseListeners.add(listener);
    return () => phaseListeners.delete(listener);
  };
  const usePhase = (slug: string) =>
    useSyncExternalStore(subscribePhase, () => phases.get(slug));
  const desktop = () => isTauri();
  const startInstall = async (listing: Listing) => {
    if (!capability || !desktop() || phases.get(listing.slug) === "review")
      return;
    setPhase(listing.slug, "review");
    try {
      const result = await capability.requestInstall(sourceOf(listing));
      setPhase(listing.slug, result);
    } catch {
      setPhase(listing.slug, "failed");
    }
  };
  const useInstalled = (listing: Listing) => {
    const ids = useSyncExternalStore(subscribe, installedState);
    return ids.has(listing.id);
  };

  const readStatus = (id: string): InstallationStatus => {
    try {
      return capability?.getInstallationStatus?.(id) ?? "unavailable";
    } catch {
      return "unavailable";
    }
  };
  const noSubscription = () => () => {};
  const relay = relayOf(ctx);
  const useInstallationStatus = (listing: Listing): InstallationStatus => {
    const subscribeStatus = React.useCallback(
      (listener: () => void) => {
        try {
          return (
            capability?.subscribeInstallationStatus?.(listing.id, () =>
              listener(),
            ) ?? noSubscription()
          );
        } catch {
          return noSubscription();
        }
      },
      [listing.id],
    );
    const status = useSyncExternalStore(
      capability?.getInstallationStatus ? subscribeStatus : noSubscription,
      () => readStatus(listing.id),
    );
    const active = useInstalled(listing);
    if (capability?.getInstallationStatus) return status;
    return active ? "installed" : "absent";
  };

  const open = (slug: string | null) =>
    ctx.navigation.open({
      version: 1,
      kind: "page",
      pluginId: PLUGIN_ID,
      pageId: PAGE_ID,
      ...(slug ? { route: { version: 1, params: { slug } } } : {}),
    });

  function Art({ listing }: { listing: Listing }) {
  useUiLanguage();

    const image = listing.demo?.poster ?? listing.demo?.screenshots?.[0];
    const src = stated(image?.url);
    const [failed, setFailed] = useState(false);
    if (src && !failed)
      return (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      );
    const initials = listing.name
      .split(/\s+/)
      .map((word) => word[0])
      .join("")
      .slice(0, 2);
    return (
      <div
        className="bm-art"
        style={{
          background: `var(--art-plugin-${listing.category}-gradient, var(--surface-inverse))`,
        }}
      >
        <span>{initials}</span>
      </div>
    );
  }

  function AddedBadge({ listing }: { listing: Listing }) {
  useUiLanguage();

    return useInstallationStatus(listing) === "installed" ? (
      <span className="bm-badge" data-tone="active">{uiT("Added")}</span>
    ) : null;
  }

  function DesktopHandoff({
    href,
    variant,
  }: {
    href: string;
    variant?: "quiet";
  }) {
    return (
      <a className="bm-button" data-variant={variant} href={href}>
        {DESKTOP_LABEL}
      </a>
    );
  }

  function TrustBadge({
    listing,
    compact,
  }: {
    listing: Listing;
    compact?: boolean;
  }) {
    if (compact && cardTrustLabel(listing) === null) return null;
    return (
      <span
        className="bm-badge"
        data-tone={trustTone(listing)}
        title={compact ? trustLabel(listing) : undefined}
      >
        {compact ? cardTrustLabel(listing) : trustLabel(listing)}
      </span>
    );
  }

  function AddButton({
    listing,
    onManual,
    size,
    here,
  }: {
    listing: Listing;
    onManual(): void;
    size?: "sm";
    here?: boolean;
  }) {
  useUiLanguage();

    const installed = useInstallationStatus(listing) === "installed";
    const reviewing = usePhase(listing.slug) === "review";
    const add = () => {
      if (!capability) return onManual();
      if (!here) open(listing.slug);
      void startInstall(listing);
    };
    if (capability && !desktop())
      return size ? null : <DesktopHandoff href={listingLink(listing.slug)} />;
    if (installed && !capability)
      return size ? null : (
        <button
          type="button"
          className="bm-button"
          data-variant="quiet"
          onClick={add}
        >{uiT("How to update")}</button>
      );
    return (
      <button
        type="button"
        className="bm-button"
        data-size={size}
        disabled={reviewing}
        onClick={add}
      >
        {reviewing
          ? uiT("Reviewing in GUJO Chat…")
          : installed
            ? uiT("Reinstall")
            : uiT("Add to GUJO Chat")}
      </button>
    );
  }

  function Step({
    state,
    title,
    children,
  }: {
    state: "todo" | "next" | "active" | "done" | "failed";
    title: string;
    children?: Node | Node[] | undefined;
  }) {
    return (
      <li className="bm-step" data-state={state}>
        <span className="bm-step-mark" aria-hidden="true">
          {state === "done" ? "✓" : state === "failed" ? "!" : null}
        </span>
        <div>
          <span className="bm-step-title">{title}</span>
          {children ? <div className="bm-step-detail">{children}</div> : null}
        </div>
      </li>
    );
  }

  function SetupSteps({
    listing,
    state,
  }: {
    listing: Listing;
    state: "todo" | "next";
  }) {
    return (
      <>
        {(listing.setup ?? []).map((step) => (
          <Step key={step.title} state={state} title={step.title}>
            {step.detail ? <Markdown text={step.detail} inline /> : null}
            {step.command ? <Copy value={step.command} /> : null}
          </Step>
        ))}
      </>
    );
  }

  const failures: Partial<Record<Phase, string>> = {
    cancelled:
      "The review closed before anything was installed. Nothing changed.",
    unavailable:
      "GUJO Chat couldn't open its install review. Close any other plugin review in Settings, wait a moment, then try again.",
    failed:
      "GUJO Chat couldn't use this listing's source. Check its repository, or add it from Settings.",
  };

  function Progress({ listing }: { listing: Listing }) {
  useUiLanguage();

    const phase = usePhase(listing.slug);
    const on = useInstalled(listing);
    if (!phase) return null;
    const done = phase === "installed" || phase === "updated";
    const failure = failures[phase];
    const title = done
      ? phase === "updated"
        ? uiT("Updated")
        : uiT("Added to GUJO Chat")
      : failure
        ? uiT("Not added")
        : uiT("Adding {0}", { p0: listing.name });
    return (
      <div
        className="bm-aside-card"
        role="status"
        aria-live="polite"
        aria-label={title}
      >
        <h3>{title}</h3>
        <ol className="bm-steps">
          <Step
            state={phase === "review" ? "active" : failure ? "failed" : "done"}
            title={uiT("Review in GUJO Chat")}
          >
            {phase === "review"
              ? uiT("GUJO Chat opened its install review. Check the source, the commit and what it can access, then choose Install plugin.")
              : failure}
          </Step>
          <Step
            state={done ? "done" : "todo"}
            title={phase === "updated" ? uiT("Update") : uiT("Install")}
          >
            {done
              ? `${listing.name} was ${phase === "updated" ? "updated" : "added"}. ${
                  on
                    ? "It is turned on."
                    : "Check Settings → Plugins to see whether it is turned on."
                }`
              : null}
          </Step>
          <SetupSteps listing={listing} state={done ? "next" : "todo"} />
          <Step
            state={done && on && !listing.setup?.length ? "done" : "todo"}
            title={uiT("Ready to use")}
          >
            {done
              ? !on
                ? uiT("Once it is turned on in Settings → Plugins.")
                : listing.setup?.length
                  ? uiT("Once the steps above are done.")
                  : uiT("Nothing else to set up.")
              : null}
          </Step>
        </ol>
        {failure ? (
          <div className="bm-actions">
            <button
              type="button"
              className="bm-button"
              data-size="sm"
              onClick={() => void startInstall(listing)}
            >{uiT("Try again")}</button>
          </div>
        ) : done ? (
          <div className="bm-actions">
            <button
              type="button"
              className="bm-button"
              data-variant="quiet"
              data-size="sm"
              onClick={() =>
                void ctx.navigation.open({
                  version: 1,
                  kind: "settings",
                  section: "plugins",
                })
              }
            >{uiT("Manage in Settings")}</button>
          </div>
        ) : null}
      </div>
    );
  }

  function Copy({ value }: { value: string }) {
  useUiLanguage();

    const [copied, setCopied] = useState(false);
    return (
      <div className="bm-copy">
        <code title={value}>{value}</code>
        <button
          type="button"
          className="bm-button"
          data-variant="quiet"
          data-size="sm"
          onClick={() => {
            void navigator.clipboard?.writeText(value).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? uiT("Copied") : uiT("Copy")}
        </button>
      </div>
    );
  }

  function CopyLink({ slug }: { slug: string }) {
  useUiLanguage();

    const [copied, setCopied] = useState(false);
    return (
      <button
        type="button"
        className="bm-link-button"
        onClick={() => {
          void navigator.clipboard?.writeText(listingLink(slug)).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? uiT("Link copied") : uiT("Copy link to this plugin")}
      </button>
    );
  }

  function Dialog({
    label,
    onClose,
    actions,
    children,
  }: {
    label: string;
    onClose(): void;
    actions: Node | Node[];
    children: Node | Node[];
  }) {
    return (
      <SharedDialog
        open
        onOpenChange={(next) => !next && onClose()}
        title={label}
        actions={actions}
      >
        <div className="bm-dialog-body">{children}</div>
      </SharedDialog>
    );
  }

  function ManualInstall({
    listing,
    onClose,
  }: {
    listing: Listing;
    onClose(): void;
  }) {
    return (
      <Dialog
        label={uiT("Add {0}", { p0: listing.name })}
        onClose={onClose}
        actions={
          <div className="bm-actions">
            <button
              type="button"
              className="bm-button"
              data-variant="quiet"
              onClick={onClose}
            >{uiT("Close")}</button>
            <button
              type="button"
              className="bm-button"
              onClick={() => {
                void ctx.navigation.open({
                  version: 1,
                  kind: "settings",
                  section: "plugins",
                });
                onClose();
              }}
            >{uiT("Open plugin settings")}</button>
          </div>
        }
      >
        <ol>
          <li>{uiT("Open ")}<strong>{uiT("Settings → Plugins → Manage plugins")}</strong>{uiT(" and choose")}{" "}
            <strong>{uiT("Git repository")}</strong>.
          </li>
          <li>{uiT("Paste the repository and branch:")}<Copy value={listing.source.repository} />
            <Copy value={listing.source.ref} />
          </li>
          <li>{uiT("Before installing, check that GUJO Chat shows the indexed commit:")}<Copy value={listing.source.commit} />
          </li>
          <li>
            {listing.source.path ? (
              <>{uiT("Pick the ")}<code>{listing.source.path}</code>{uiT(" folder, review")}</>
            ) : (
              uiT("Review")
            )}{" "}{uiT("what it can access, then install.")}</li>
        </ol>
        <p className="bm-note">{uiT("This GUJO Chat can't install plugins for you yet, so these are the manual steps.")}</p>
      </Dialog>
    );
  }

  type AddState =
    | { step: "idle" }
    | { step: "invalid" }
    | { step: "checking" }
    | { step: "rejected"; message: string }
    | { step: "ready"; source: CheckedSource; listed?: Listing };

  function AddPlugin({
    index,
    canShare,
    onClose,
  }: {
    index: Index;
    canShare: boolean;
    onClose(): void;
  }) {
  useUiLanguage();

    const [everyone, setEveryone] = useState(!canShare);
    const [repository, setRepository] = useState("");
    const [ref, setRef] = useState("");
    const [state, setState] = useState<AddState>({ step: "idle" });
    const latest = React.useRef(0);
    const formId = React.useId();
    const busy = state.step === "checking";
    const edit = (set: (value: string) => void) => (value: string) => {
      latest.current++;
      set(value);
      setState({ step: "idle" });
    };
    const run = async () => {
      const request = ++latest.current;
      const input = parseSourceInput(repository, ref);
      if (!input) return setState({ step: "invalid" });
      setState({ step: "checking" });
      const checked = await checkSource(ctx.host, input);
      if (request !== latest.current) return;
      if (!checked.ok)
        return setState({ step: "rejected", message: checked.message });
      const key = sourceKey(checked.source).toLowerCase();
      const listed = index.plugins.find(
        (plugin) => plugin.key.toLowerCase() === key,
      );
      setState({
        step: "ready",
        source: checked.source,
        ...(listed ? { listed } : {}),
      });
    };
    const found = state.step === "ready" ? state.source : null;
    const links = found ? listingLinks(found) : null;
    const { body, actions } = everyone ? publicListing() : communityShare();
    return (
      <Dialog label={uiT("Add your plugin")} onClose={onClose} actions={actions}>
        {canShare ? (
          <fieldset className="bm-chips" aria-label={uiT("Who gets it")}>
            <button
              type="button"
              className="bm-chip"
              aria-pressed={!everyone}
              onClick={() => setEveryone(false)}
            >{uiT("This community")}</button>
            <button
              type="button"
              className="bm-chip"
              aria-pressed={everyone}
              onClick={() => setEveryone(true)}
            >{uiT("Everyone")}</button>
          </fieldset>
        ) : null}
        {body}
      </Dialog>
    );

    // Called, not rendered: as components they would remount, and lose the form, on every keystroke.
    function communityShare() {
      return {
        body: (
          <>
            <p className="bm-dialog-lede">{uiT("Push a plugin you run in GUJO Chat to a git repository in one of this community's channels. It then shows under From this community, to the people in that channel.")}</p>
            <p className="bm-dialog-lede">{uiT("The repository needs the built ")}<code>manifest.json</code>{uiT(" and")}{" "}
              <code>plugin.js</code>{uiT(", at its root or in a folder. Your agent can do it for you. Ask it in the channel:")}</p>
            <Copy value={SHARE_PROMPT} />
          </>
        ),
        actions: (
          <div className="bm-actions">
            <button type="button" className="bm-button" onClick={onClose}>{uiT("Done")}</button>
          </div>
        ),
      };
    }

    function publicListing() {
      if (!desktop())
        return {
          body: (
            <p className="bm-dialog-lede">{uiT("Checking a repository before it is listed needs the GUJO Chat desktop app, because this browser can't make the requests it takes.")}</p>
          ),
          actions: (
            <div className="bm-actions">
              <button
                type="button"
                className="bm-button"
                data-variant="quiet"
                onClick={onClose}
              >{uiT("Close")}</button>
              <DesktopHandoff href={pageLink} />
            </div>
          ),
        };
      return {
        body: (
          <>
            <p className="bm-dialog-lede">{uiT("List a GUJO Chat plugin whose source is in a public GitHub repository. It needs:")}</p>
            <ul className="bm-requirements">
              <li>{uiT("A built ")}<code>manifest.json</code>{uiT(" and ")}<code>plugin.js</code>{" "}{uiT("committed on a branch or tag, at the repository root or in a folder.")}</li>
              <li>{uiT("Optionally, a ")}<code>buzz-listing.yaml</code>{uiT(" next to them with a tagline, description, category, tags and screenshots.")}</li>
            </ul>
            <form
              id={formId}
              className="bm-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!busy) void run();
              }}
            >
              <label className="bm-field">
                <span>{uiT("Repository")}</span>
                <input
                  value={repository}
                  placeholder="owner/repo or owner/repo/path/to/plugin"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  onChange={(event) => edit(setRepository)(event.target.value)}
                />
              </label>
              <label className="bm-field">
                <span>{uiT("Branch or tag (optional)")}</span>
                <input
                  value={ref}
                  placeholder={uiT("Default branch")}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  onChange={(event) => edit(setRef)(event.target.value)}
                />
              </label>
              <div className="bm-check" role="status" aria-live="polite">
                {state.step === "invalid" ? (
                  <p className="bm-check-error">{uiT("Enter a GitHub repository as owner/repo, owner/repo/folder or a github.com link.")}</p>
                ) : state.step === "checking" ? (
                  <p>{uiT("Checking that the repository is public and has a built plugin…")}</p>
                ) : state.step === "rejected" ? (
                  <p className="bm-check-error">{state.message}</p>
                ) : null}
                {found ? (
                  <div className="bm-check-found">
                    <strong>{found.name}</strong>
                    <span className="bm-note">
                      {found.id} · {describeSource(found)} @ {found.ref}
                    </span>
                    {found.description ? (
                      <span className="bm-check-description">
                        {found.description}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {state.step === "ready" && state.listed ? (
                  <p className="bm-check-success">
                    {state.listed.name}{uiT(" is already listed.")}</p>
                ) : found ? (
                  <>
                    <p className="bm-check-success">{uiT("It can be listed. Add this line to")}{" "}
                      <code>sources.txt</code>{uiT(" in a pull request, or ask for it in an issue:")}</p>
                    <Copy value={sourceLine(found)} />
                  </>
                ) : null}
              </div>
              <p className="bm-note">{uiT("Listings are unreviewed community content. GUJO Chat still shows what a plugin can access, and the exact commit, before anyone installs it.")}</p>
            </form>
          </>
        ),
        actions: (
          <div className="bm-actions">
            <button
              type="button"
              className="bm-button"
              data-variant="quiet"
              onClick={onClose}
            >
              {found ? uiT("Done") : uiT("Cancel")}
            </button>
            {state.step === "ready" && state.listed ? (
              <button
                type="button"
                className="bm-button"
                onClick={() => {
                  const slug = state.listed?.slug;
                  if (slug) void open(slug);
                  onClose();
                }}
              >{uiT("View listing")}</button>
            ) : links ? (
              <>
                <a
                  className="bm-button"
                  data-variant="quiet"
                  href={links.issue}
                  target="_blank"
                  rel="noreferrer"
                >{uiT("Request in an issue")}</a>
                <a
                  className="bm-button"
                  href={links.pullRequest}
                  target="_blank"
                  rel="noreferrer"
                >{uiT("Open a pull request")}</a>
              </>
            ) : (
              <button
                type="submit"
                form={formId}
                className="bm-button"
                disabled={busy || !repository.trim()}
              >
                {busy ? uiT("Checking…") : uiT("Check")}
              </button>
            )}
          </div>
        ),
      };
    }
  }

  function Card({
    listing,
    onManual,
  }: {
    listing: Listing;
    onManual(listing: Listing): void;
  }) {
    const key = authorKey(listing);
    return (
      <div className="bm-card">
        <div className="bm-media">
          <Art listing={listing} />
        </div>
        <div className="bm-card-body">
          <div className="bm-card-row">
            <span className="bm-card-title">
              <button
                type="button"
                className="bm-card-open"
                aria-label={uiT("Details for {0}", { p0: listing.name })}
                onClick={() => open(listing.slug)}
              >
                <span className="bm-card-name">{listing.name}</span>
              </button>
              {listing.verified ? <Verified /> : null}
            </span>
            <AddedBadge listing={listing} />
          </div>
          <span className="bm-card-tagline">{listing.tagline}</span>
          <div className="bm-card-row">
            <span className="bm-card-installs">
              {listing.updatedAt
                ? uiT("Updated {0}", { p0: day(listing.updatedAt) })
                : "\u00a0"}
            </span>
            {listing.stars ? (
              <span
                className="bm-card-stars"
                role="img"
                title={starLabel(listing.stars)}
                aria-label={starLabel(listing.stars)}
              >
                ★ {listing.stars.toLocaleString(uiLocale())}
              </span>
            ) : null}
          </div>
          <div className="bm-card-row bm-card-meta">
            <span className="bm-card-author">
              {uiT("by {0}", { p0: authorName(listing) })}
              {key ? (
                <>
                  {" "}
                  <code className="bm-key" title={key}>
                    {shortKey(key)}
                  </code>
                </>
              ) : null}
            </span>
            <TrustBadge listing={listing} compact />
          </div>
          <div className="bm-card-row bm-card-meta bm-card-footer">
            <span className="bm-card-author">
              {categories[listing.category]}
            </span>
            <AddButton
              listing={listing}
              size="sm"
              onManual={() => onManual(listing)}
            />
          </div>
        </div>
      </div>
    );
  }

  function Browse({
    index,
    community,
    onManual,
    onAdd,
  }: {
    index: Index;
    community: readonly Listing[];
    onManual(listing: Listing): void;
    onAdd(): void;
  }) {
  useUiLanguage();

    const [query, setQuery] = useState("");
    const [category, setCategory] = useState<string | null>(null);
    const [sort, setSort] = useState<Sort>("updated");
    const visible = useMemo(
      () => search(sorted(index, sort), query, category),
      [index, sort, query, category],
    );
    const here = useMemo(
      () => search(sorted({ plugins: community }, sort), query, category),
      [community, sort, query, category],
    );
    const present = Object.keys(categories).filter((slug) =>
      [...index.plugins, ...community].some(
        (plugin) => plugin.category === slug,
      ),
    );
    const heading =
      query || category
        ? uiT(visible.length === 1 ? "{0} plugin" : "{0} plugins", { p0: visible.length })
        : sorts.find((entry) => entry.id === sort)?.label;
    return (
      <>
        <header className="bm-header">
          <div>
            <h1 className="bm-title">{uiT("Community Marketplace")}</h1>
            <p className="bm-subtitle">{uiT("Open plugins from public Git repositories.")}</p>
          </div>
          <button
            type="button"
            className="bm-button"
            data-size="sm"
            aria-label={uiT("Add your plugin")}
            onClick={onAdd}
          >{uiT("Add")}</button>
        </header>
        <div className="bm-toolbar">
          <fieldset className="bm-chips" aria-label={uiT("Categories")}>
            <button
              type="button"
              className="bm-chip"
              aria-pressed={category === null}
              onClick={() => setCategory(null)}
            >{uiT("All")}</button>
            {present.map((slug) => (
              <button
                type="button"
                key={slug}
                className="bm-chip"
                aria-pressed={category === slug}
                onClick={() => setCategory(slug)}
              >
                {categories[slug]}
              </button>
            ))}
          </fieldset>
          <fieldset className="bm-chips bm-sort" aria-label={uiT("Sort")}>
            {sorts.map((entry) => (
              <button
                type="button"
                key={entry.id}
                className="bm-chip"
                aria-pressed={sort === entry.id}
                onClick={() => setSort(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </fieldset>
        </div>
        <label className="bm-search">
          <Search />
          <input
            type="search"
            placeholder={uiT("Search plugins")}
            aria-label={uiT("Search plugins")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {here.length ? (
          <>
            <h2 className="bm-section-title">{uiT("From this community")}</h2>
            <div className="bm-grid">
              {here.map((listing) => (
                <Card
                  key={listing.slug}
                  listing={listing}
                  onManual={onManual}
                />
              ))}
            </div>
          </>
        ) : null}
        <h2 className="bm-section-title">{heading}</h2>
        {visible.length ? (
          <div className="bm-grid">
            {visible.map((listing) => (
              <Card key={listing.slug} listing={listing} onManual={onManual} />
            ))}
          </div>
        ) : (
          <p className="bm-empty">
            {query || category ? uiT("No plugins match.") : uiT("Nothing is listed yet.")}
          </p>
        )}
      </>
    );
  }

  function AuditCard({ listing }: { listing: Listing }) {
    const { audit } = listing;
    return (
      <section className="bm-aside-card" aria-label={uiT("Audit")}>
        <h3>{uiT("Audit")}</h3>
        <div className="bm-card-row">
          <span className="bm-badge" data-tone={tierTone[audit.tier]}>
            {tierLabels[audit.tier]}
          </span>
          <TrustBadge listing={listing} />
        </div>
        {shared(listing) ? (
          <span className="bm-note">{uiT("Not scanned. Only public listings get the automated scan.")}</span>
        ) : audit.flags.length ? (
          <ul className="bm-flags">
            {audit.flags.map((flag) => (
              <li key={flag.code} className="bm-flag">
                <code>{flag.code}</code>
                <span>{flag.detail}</span>
              </li>
            ))}
          </ul>
        ) : (
          <span className="bm-note">{uiT("No flags from the automated scan.")}</span>
        )}
        {audit.accessChanged ? (
          <span className="bm-note bm-warning">{uiT("What it can access changed since the last index.")}</span>
        ) : null}
        {!audit.cleared && !shared(listing) ? (
          <span className="bm-note bm-warning">{uiT("A maintainer hasn't cleared this version yet.")}</span>
        ) : null}
        <span className="bm-note">
          {shared(listing)
            ? uiT("A member keeps this plugin in a git repository on this community. Only people who can read that repository see it, and nobody has reviewed it.")
            : listing.official
              ? uiT("Published by Block.")
              : listing.verified
                ? uiT("An upstream maintainer reviewed this exact version. A newer version is unreviewed until it is checked again.")
                : uiT("Community plugins are indexed automatically from public repositories. Nobody has reviewed this one.")}
        </span>
      </section>
    );
  }

  function Detail({
    listing,
    onManual,
  }: {
    listing: Listing;
    onManual(listing: Listing): void;
  }) {
  useUiLanguage();

    const access = accessSummary(listing.host);
    const demo = listing.demo;
    const video = https(demo?.video?.url);
    const phase = usePhase(listing.slug);
    const screenshots = (demo?.screenshots ?? []).filter((shot) =>
      https(shot.url),
    );
    const shots = screenshots.filter((shot) => stated(shot.url));
    const elsewhere = screenshots.filter((shot) => !stated(shot.url));
    const links = Object.entries(listing.links ?? {}).filter(([, url]) =>
      https(url),
    );
    return (
      <>
        <button type="button" className="bm-back" onClick={() => open(null)}>{uiT("← All plugins")}</button>
        <div className="bm-detail">
          <div>
            <h1 className="bm-detail-name">
              {listing.name}
              {listing.verified ? <Verified /> : null}
            </h1>
            {listing.tagline ? (
              <p className="bm-detail-tagline">{listing.tagline}</p>
            ) : null}
            <div className="bm-media">
              <Art listing={listing} />
            </div>
            {listing.description ? (
              <div className="bm-prose">
                <Markdown text={listing.description} />
              </div>
            ) : null}
            {shots.length ? (
              <div className="bm-shots">
                {shots.map((shot) => (
                  <figure key={shot.url}>
                    <img
                      src={shot.url}
                      alt={shot.caption ?? ""}
                      loading="lazy"
                    />
                    {shot.caption ? (
                      <figcaption>{shot.caption}</figcaption>
                    ) : null}
                  </figure>
                ))}
              </div>
            ) : null}
            {elsewhere.length ? (
              <ul className="bm-elsewhere">
                {elsewhere.map((shot) => (
                  <li key={shot.url}>
                    <a href={shot.url} target="_blank" rel="noreferrer">
                      {shot.caption || uiT("Screenshot")}
                    </a>{" "}
                    <span className="bm-note">{uiT("hosted on ")}{originOf(shot.url)?.replace(/^https:\/\//, "")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <aside className="bm-aside">
            <AuditCard listing={listing} />
            <div className="bm-aside-card">
              <div className="bm-card-row">
                <AddButton
                  listing={listing}
                  here
                  onManual={() => onManual(listing)}
                />
                <AddedBadge listing={listing} />
              </div>
              {capability && !desktop() ? (
                <span className="bm-note">{uiT("Adding a plugin needs the GUJO Chat desktop app. You can keep browsing here.")}</span>
              ) : null}
              {video ? (
                <a href={video} target="_blank" rel="noreferrer">{uiT("Watch the demo video")}</a>
              ) : null}
              {capability ? <CopyLink slug={listing.slug} /> : null}
            </div>
            <Progress listing={listing} />
            {listing.setup?.length && !phase ? (
              <div className="bm-aside-card">
                <h3>{uiT("After you add it")}</h3>
                <ol className="bm-steps">
                  <SetupSteps listing={listing} state="todo" />
                </ol>
              </div>
            ) : null}
            <div className="bm-aside-card">
              <h3>{uiT("Can access")}</h3>
              {access.length ? (
                <ul>
                  {access.map((line) => (
                    <li key={line}>
                      <Markdown text={line} inline />
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="bm-note">{uiT("Nothing beyond GUJO Chat itself.")}</span>
              )}
              <span className="bm-note">{uiT("GUJO Chat shows the exact access for you to approve before it installs anything.")}</span>
            </div>
            <div className="bm-aside-card">
              <h3>{uiT("About")}</h3>
              <dl className="bm-kv">
                <dt>{uiT("Author")}</dt>
                <dd>{authorName(listing)}</dd>
                {authorKey(listing) ? (
                  <>
                    <dt>{uiT("Key")}</dt>
                    <dd>
                      <code className="bm-key">{authorKey(listing)}</code>
                    </dd>
                  </>
                ) : null}
                <dt>{uiT("Category")}</dt>
                <dd>{categories[listing.category] ?? listing.category}</dd>
                {listing.stars ? (
                  <>
                    <dt>{uiT("Stars")}</dt>
                    <dd>{listing.stars.toLocaleString(uiLocale())}</dd>
                  </>
                ) : null}
                <dt>{uiT("Version")}</dt>
                <dd>
                  <code>{listing.source.commit.slice(0, 7)}</code>{uiT("on {0}", { p0: listing.source.ref })}</dd>
                <dt>{uiT("Source")}</dt>
                <dd>
                  {shared(listing) ? (
                    listing.key.split("/").slice(3).join("/")
                  ) : (
                    <a
                      href={listing.source.repository}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {listing.key.replace(/^github\.com\//, "")}
                    </a>
                  )}
                </dd>
              </dl>
              {links.map(([label, url]) => (
                <a key={label} href={url} target="_blank" rel="noreferrer">
                  {label.charAt(0).toUpperCase() + label.slice(1)}
                </a>
              ))}
            </div>
          </aside>
        </div>
      </>
    );
  }

  return function MarketplacePage({
    navigation,
  }: {
    navigation?: { target: unknown } | undefined;
  }) {
    const [state, setState] = useState<{ index: Index; live: boolean } | null>(
      null,
    );
    const [manual, setManual] = useState<Listing | null>(null);
    const [adding, setAdding] = useState(false);
    const [community, setCommunity] = useState<readonly Listing[]>([]);
    useEffect(() => {
      let current = true;
      void loadIndex(ctx.host).then((result) => {
        if (current) setState(result);
      });
      return () => {
        current = false;
      };
    }, []);
    // Apart from the public index, which never waits on the community's repositories.
    // Read access to a repository follows channel membership, so the shelf is
    // keyed to the channels this person can read now, not just the connection.
    const access = useSyncExternalStore(
      (listener) => subscribeAccess(relay, listener),
      () => accessKey(relay),
    );
    useEffect(() => {
      setCommunity([]);
      if (!access) return;
      let controller = new AbortController();
      let heard: ReadonlyMap<string, string> | null = null;
      const refresh = () => {
        controller.abort();
        const mine = new AbortController();
        controller = mine;
        heard = null;
        loadCommunity(ctx, mine.signal, (heads) => {
          if (!mine.signal.aborted) heard = heads;
        }).then(
          (listings) => {
            if (!mine.signal.aborted) setCommunity(listings);
          },
          () => {},
        );
      };
      // Announcements aren't pushed to this page, so it asks again: a repository that
      // changed, moved to another channel or was deleted must not keep its listing.
      const check = async () => {
        const mine = controller;
        const next = await repositoryHeads(ctx);
        const before = heard;
        if (!next || !before || mine.signal.aborted || mine !== controller)
          return;
        const changed = new Set<string>();
        for (const id of new Set([...before.keys(), ...next.keys()]))
          if (before.get(id) !== next.get(id)) changed.add(id);
        if (!changed.size) return;
        setCommunity((listings) =>
          listings.filter((item) => !changed.has(repositoryOf(item) ?? "")),
        );
        refresh();
      };
      const poll = () => {
        if (!document.hidden) void check();
      };
      refresh();
      const timer = setInterval(poll, REVALIDATE_MS);
      document.addEventListener("visibilitychange", poll);
      return () => {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", poll);
        controller.abort();
      };
    }, [access]);
    const slug = slugFromTarget(navigation?.target);
    const listings = [...(state?.index.plugins ?? []), ...community];
    const listing = slug
      ? listings.find((plugin) => plugin.slug === slug)
      : undefined;
    const outdated =
      !!slug &&
      !listing &&
      slug.startsWith("shared-") &&
      !/^shared-[0-9a-f]{64}$/.test(slug);
    return (
      <div className="bm-page">
        <div className="bm-inner">
          {!state ? (
            <p className="bm-empty">{uiT("Loading the marketplace…")}</p>
          ) : listing ? (
            <Detail key={listing.slug} listing={listing} onManual={setManual} />
          ) : (
            <>
              {outdated ? (
                <p className="bm-note" role="status">{uiT("That link is out of date, or the plugin has moved. Here is everything on the shelf.")}</p>
              ) : null}
              <Browse
                index={state.index}
                community={community}
                onManual={setManual}
                onAdd={() => setAdding(true)}
              />
            </>
          )}
          {state ? (
            <footer className="bm-footer">
              <p className="bm-note">{uiT("Index updated ")}{day(state.index.generatedAt)}{uiT(". Nothing about what you install is sent anywhere.")}</p>
              {!state.live ? (
                <p className="bm-note">{uiT("Showing the index built into this version. The live one couldn't be reached.")}</p>
              ) : null}
            </footer>
          ) : null}
        </div>
        {manual ? (
          <ManualInstall listing={manual} onClose={() => setManual(null)} />
        ) : null}
        {adding && state ? (
          <AddPlugin
            index={state.index}
            canShare={!!access}
            onClose={() => setAdding(false)}
          />
        ) : null}
      </div>
    );
  };
}
