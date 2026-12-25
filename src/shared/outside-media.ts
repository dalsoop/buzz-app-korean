// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { useSyncExternalStore } from "react";

/** The one rule for what may load by itself. A picture, sound, film or page
 * preview on a server that is not the reader's own tells that server who reads
 * and when, so it waits for a click on a placeholder that names the host. A
 * click asks for one item, and the item stays asked for while the app runs.
 *
 * Whatever the app draws gets its source through here: `mediaUrl` for all that
 * a session resolves, `Avatar` for pictures that skip the session, and the
 * hosts of link previews and link labels before they mount a renderer. */

/** Origins of the servers this person joined or looked up by address. */
const servers = new Set<string>();
const asked = new Set<string>();
/** Outside addresses whose file ships with the app. */
const bundled = new Map<string, string>();
const listeners = new Set<() => void>();
let version = 0;

/** Relative addresses, and those that begin with `//`, resolve as the web view
 * would resolve them, so none passes for a file of the app. */
function parse(address: string): URL | undefined {
  try {
    return new URL(
      address,
      typeof location === "undefined" ? undefined : location.href,
    );
  } catch {
    return undefined;
  }
}

export function knowServers(origins: Iterable<string>) {
  for (const origin of origins) {
    const url = parse(origin);
    if (url?.protocol === "https:") servers.add(url.origin);
  }
}

export function bundleOutsideFiles(files: Iterable<readonly [string, string]>) {
  for (const [address, file] of files) bundled.set(address, file);
}

/** The reader's click. `address` is what the item loads, or another key that
 * is the item's own. */
export function askForOutside(address: string) {
  if (asked.has(address)) return;
  asked.add(address);
  version++;
  // Never inside the render or effect that asked.
  queueMicrotask(() => {
    for (const listener of [...listeners]) listener();
  });
}

export const askedForOutside = (address: string) => asked.has(address);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const snapshot = () => version;

/** Draws the caller again after a click, wherever the item was asked for. */
export function useOutsideAsks() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** What an outside address may load now: itself once asked for, or the copy
 * that ships with the app. */
export function outsideSource(address: string): string | undefined {
  // An avatar's `#buzz-anim=` fragment is no part of its file.
  const copy = bundled.get(address.split("#", 1)[0] ?? address);
  return copy ?? (asked.has(address) ? address : undefined);
}

/** `source` if it may load by itself: a file of the app, bytes the app holds,
 * the native media scheme, a joined server, or an item that was asked for. */
export function loadableSource(source: string): string | undefined {
  const url = parse(source);
  if (!url) return undefined;
  const own =
    url.protocol === "data:" ||
    url.protocol === "blob:" ||
    (url.protocol === "buzz-media:" && url.hostname === "localhost") ||
    url.origin === "http://buzz-media.localhost" ||
    (typeof location !== "undefined" &&
      url.protocol === location.protocol &&
      url.host === location.host) ||
    servers.has(url.origin);
  return own ? source : outsideSource(source);
}

/** The host to name while `address` waits for a click: `source`, what the
 * session resolved it to, is missing, though not because it failed after a
 * click, and the address is not in the media store of a joined server, whose
 * files are merely unavailable then. Any other path there waits too, because
 * the web view would follow a redirect from it. */
export function waitingHost(
  address: string,
  source: string | undefined,
): string | undefined {
  if (source !== undefined || asked.has(address)) return undefined;
  const url = parse(address);
  if (
    url?.protocol !== "https:" ||
    (servers.has(url.origin) && url.pathname.startsWith("/media/"))
  )
    return undefined;
  return url.host;
}
