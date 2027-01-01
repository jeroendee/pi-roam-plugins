import { defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension, section } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, shownText } from "@earendil-works/pi-roam/v1/worker/harness";
import { memoryPlugin } from "./plugin.ts";
import { loadMemory, prefix } from "./memory.ts";

const key = "global-memory";
const memory = defineExtension({
  name: memoryPlugin.id("memory"),
  sections: [section(key, ({ shown }) => {
    const previous = shownText(shown, key);
    return previous?.startsWith(prefix) ? previous : loadMemory();
  })],
});

export default defineFacet((_host, self) => {
  self.contribute(HarnessPlugins, [memory]);
});
