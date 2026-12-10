import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bookmark,
  FolderKanban,
  Home,
  Settings,
  Sparkles,
} from "lucide-react";

import { ID_TERMS } from "@/lib/i18n/id";

export interface NavItem {
  id: "home" | "activity" | "assistant" | "memory" | "projects" | "settings";
  label: string;
  mobileLabel: string;
  href: string;
  icon: LucideIcon;
  showInMobileBottomBar: boolean;
  description: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: "home",
    label: ID_TERMS.nav.home,
    mobileLabel: ID_TERMS.nav.home,
    href: "/",
    icon: Home,
    showInMobileBottomBar: true,
    description: ID_TERMS.navDescriptions.home,
  },
  {
    id: "activity",
    label: ID_TERMS.nav.activity,
    mobileLabel: ID_TERMS.nav.activity,
    href: "/activity",
    icon: Activity,
    showInMobileBottomBar: true,
    description: ID_TERMS.navDescriptions.activity,
  },
  {
    id: "assistant",
    label: ID_TERMS.nav.assistant,
    mobileLabel: ID_TERMS.nav.assistant,
    href: "/assistant",
    icon: Sparkles,
    showInMobileBottomBar: true,
    description: ID_TERMS.navDescriptions.assistant,
  },
  {
    id: "memory",
    label: ID_TERMS.nav.memory,
    mobileLabel: ID_TERMS.nav.memory,
    href: "/memory",
    icon: Bookmark,
    showInMobileBottomBar: true,
    description: ID_TERMS.navDescriptions.memory,
  },
  {
    id: "projects",
    label: ID_TERMS.nav.projects,
    mobileLabel: ID_TERMS.nav.projects,
    href: "/projects",
    icon: FolderKanban,
    showInMobileBottomBar: false,
    description: ID_TERMS.navDescriptions.projects,
  },
  {
    id: "settings",
    label: ID_TERMS.nav.settings,
    mobileLabel: ID_TERMS.nav.settings,
    href: "/settings",
    icon: Settings,
    showInMobileBottomBar: true,
    description: ID_TERMS.navDescriptions.settings,
  },
] as const;

export const MOBILE_NAV_ITEMS = NAV_ITEMS.filter(
  (item) => item.showInMobileBottomBar
);
