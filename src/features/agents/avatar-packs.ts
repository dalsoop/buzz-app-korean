// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { bundleOutsideFiles } from "../../shared/outside-media";
import catalog from "./avatar-packs/catalog.json";

const posters = import.meta.glob<string>("./avatar-packs/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});

export const avatarPacks = catalog.collections;
export const agentAvatars = catalog.assets.map((asset) => ({
  ...asset,
  preview: posters[`./avatar-packs/${asset.id}.png`],
}));

bundleOutsideFiles(
  agentAvatars.flatMap(({ url, preview }) =>
    preview ? [[url, preview] as const] : [],
  ),
);

/** The bundled copy of pack art, which can be read back from a canvas: the
 * CDN sends no CORS header. */
export const bundledPoster = (src: string) =>
  agentAvatars.find((avatar) => avatar.url === src.split("#", 1)[0])?.preview;

/** Animations stream from the catalog's CDN; the bundled poster covers offline use. */
export function avatarAnimation(id: string) {
  const animations = catalog.assets.find(
    (asset) => asset.id === id,
  )?.animations;
  return { webm: animations?.webm.url, hevc: animations?.hevc.url };
}

// Keep Buzzies available for saved pictures and explicit picker choices.
export const defaultAgentAvatars = agentAvatars.filter(
  (avatar) => avatar.collectionId !== "buzzies",
);

export function randomAgentAvatar() {
  const avatar =
    defaultAgentAvatars[Math.floor(Math.random() * defaultAgentAvatars.length)];
  if (!avatar) throw new Error("No default agent avatars available");
  return avatar;
}
