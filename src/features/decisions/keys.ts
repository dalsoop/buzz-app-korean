// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
const cleared = new Set<(community: string) => void>();

/** Calls `listener` with each community whose TypeSafe key was removed by
 * {@link clearCommunityTypeSafeKey}. Returns the function that stops it. */
export function onCommunityTypeSafeKeyCleared(
  listener: (community: string) => void,
) {
  cleared.add(listener);
  return () => void cleared.delete(listener);
}

/** TypeSafe was removed in GUJO Chat; clearing is a no-op. */
export async function clearCommunityTypeSafeKey(_community: string) {}
