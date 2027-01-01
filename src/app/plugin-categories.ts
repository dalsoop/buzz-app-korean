// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiT } from "../shared/i18n/uiTranslation";
import {
  ChartBarIcon,
  ChatsCircleIcon,
  CodeIcon,
  FileTextIcon,
  ListChecksIcon,
  MagnifyingGlassIcon,
  PaletteIcon,
  PuzzleIcon,
  RobotIcon,
  SmileyIcon,
  UsersIcon,
} from "../shared/design-system/icons";

const otherPluginCategory = {
  id: "other",
  get label() {
    return uiT("Other");
  },
  get description() {
    return uiT("Explore the plugins that come with GUJO Chat.");
  },
  icon: PuzzleIcon,
} as const;

// Keep the catch-all after named categories regardless of catalog size.
export function categoryRank(id: string, count: number) {
  return id === otherPluginCategory.id ? -1 : count;
}

export const pluginCategoryDefinitions = [
  {
    id: "catch-up",
    get label() {
      return uiT("Search & catch up");
    },
    get description() {
      return uiT(
        "Find conversations, follow threads, and see what you missed.",
      );
    },
    icon: MagnifyingGlassIcon,
  },
  {
    id: "messaging",
    get label() {
      return uiT("Communication");
    },
    get description() {
      return uiT(
        "Write or translate messages, share reactions, or talk with someone.",
      );
    },
    icon: ChatsCircleIcon,
  },
  {
    id: "docs-files",
    get label() {
      return uiT("Documents");
    },
    get description() {
      return uiT("Create or open docs, wikis, and files.");
    },
    icon: FileTextIcon,
  },
  {
    id: "tasks-projects",
    get label() {
      return uiT("Work management");
    },
    get description() {
      return uiT("Plan projects, track issues, and follow up on tasks.");
    },
    icon: ListChecksIcon,
  },
  {
    id: "agents",
    get label() {
      return uiT("Agents");
    },
    get description() {
      return uiT("Set up agents and manage their work.");
    },
    icon: RobotIcon,
  },
  {
    id: "engineering",
    get label() {
      return uiT("Engineering");
    },
    get description() {
      return uiT("Build, review, deploy, or operate software.");
    },
    icon: CodeIcon,
  },
  {
    id: "data-insights",
    get label() {
      return uiT("Analytics");
    },
    get description() {
      return uiT(
        "Find datasets, run queries, chart results, and monitor metrics.",
      );
    },
    icon: ChartBarIcon,
  },
  {
    id: "people-communities",
    get label() {
      return uiT("Community");
    },
    get description() {
      return uiT("Find people, join channels, and manage membership.");
    },
    icon: UsersIcon,
  },
  {
    id: "customize",
    get label() {
      return uiT("Customization");
    },
    get description() {
      return uiT(
        "Change how GUJO Chat looks, organize your sidebar, and choose how messages appear.",
      );
    },
    icon: PaletteIcon,
  },
  {
    id: "just-for-fun",
    get label() {
      return uiT("Just for fun");
    },
    get description() {
      return uiT("Add playful touches to your chats and the rest of GUJO Chat.");
    },
    icon: SmileyIcon,
  },
  otherPluginCategory,
] as const;

// Installed plugins may still publish the original discovery categories.
const legacyCategories = new Map<
  string,
  (typeof pluginCategoryDefinitions)[number]["id"]
>([
  ["communication", "messaging"],
  ["agent-tools", "agents"],
  ["developer-tools-and-integrations", "engineering"],
  ["people-and-communities", "people-communities"],
]);

export function pluginCategory(category: string | undefined) {
  const key = legacyCategories.get(category ?? "") ?? category;
  return (
    pluginCategoryDefinitions.find(({ id }) => id === key) ??
    otherPluginCategory
  );
}
export const pluginCategoryIcon = (id: string | undefined) =>
  pluginCategory(id).icon;
export const pluginCategoryLabel = (id: string) => pluginCategory(id).label;
