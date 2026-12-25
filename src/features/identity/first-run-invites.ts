// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.

// An invite link opened from another app before this device has a key belongs to
// the first run, not to the join dialog behind it, which nobody sees until setup
// is over. The link stays with `bindDeepLinks` until the first run takes it; one
// that can't use it yet leaves it there, where the open app finds it as before.

type Take = () => string | undefined;

let held: Take = () => undefined;
const listeners = new Set<() => void>();

/** Names where a waiting invite link is taken from; returns how to stop. */
export function holdInvites(take: Take): () => void {
  held = take;
  return () => {
    if (held === take) held = () => undefined;
  };
}

/** An invite link was opened just now. */
export function inviteOpened(): void {
  for (const listener of [...listeners]) listener();
}

/** The invite link that waits; whoever takes it owns it. */
export const takeInvite = () => held();

export function onInviteOpened(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
