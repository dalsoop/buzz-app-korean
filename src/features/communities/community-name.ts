// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// NIP-11 can carry the upstream relay's default name even in a branded client.
export function isDefaultRelayName(name: unknown): boolean {
  return name === "Buzz Relay" || name === "GUJO Chat Relay";
}

/**
 * Match the web invite: preserve custom names, and show an unnamed
 * `<name>.communities.<domain>` host as `<name>`. Any other host shows in full.
 */
export function communityName(name: unknown, host: string): string {
  if (
    typeof name === "string" &&
    name.trim() &&
    !isDefaultRelayName(name) &&
    name !== host
  )
    return name;
  const [label, second, ...domain] = host.split(".");
  return label && second === "communities" && domain.length ? label : host;
}
