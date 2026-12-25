// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { knowServers } from "../src/shared/outside-media";

// Component fixtures hand pictures straight to the controls that draw them.
// Their hosts are servers the fixture's person joined; a test of what waits
// for a click names another host, such as pictures.example.net.
knowServers(
  [
    "art.test",
    "cdn.example",
    "cdn.example.com",
    "emoji.example",
    "emoji.test",
    "example.com",
    "example.org",
    "example.test",
    "files.test",
    "fixture.test",
    "image.test",
    "images.example",
    "images.test",
    "media.test",
    "media.example",
    "old.example",
    "proxy",
    "relay.example",
    "relay.example.test",
    "relay.test",
    "safe.test",
    "static.example",
  ].map((host) => `https://${host}`),
);
