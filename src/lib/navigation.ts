import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bookmark,
  FolderKanban,
  Home,
  Settings,
  Sparkles,
} from "lucide-react";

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
    label: "Home",
    mobileLabel: "Home",
    href: "/",
    icon: Home,
    showInMobileBottomBar: true,
    description: "Daily briefing, attention items, and priorities",
  },
  {
    id: "activity",
    label: "Activity",
    mobileLabel: "Activity",
    href: "/activity",
    icon: Activity,
    showInMobileBottomBar: true,
    description: "Event history, automations, and system logs",
  },
  {
    id: "assistant",
    label: "Assistant",
    mobileLabel: "Jarvis",
    href: "/assistant",
    icon: Sparkles,
    showInMobileBottomBar: true,
    description: "Contextual commands, suggestions, and confirmations",
  },
  {
    id: "memory",
    label: "Memory",
    mobileLabel: "Memory",
    href: "/memory",
    icon: Bookmark,
    showInMobileBottomBar: true,
    description: "Captured notes, ideas, and personal context",
  },
  {
    id: "projects",
    label: "Projects",
    mobileLabel: "Projects",
    href: "/projects",
    icon: FolderKanban,
    showInMobileBottomBar: false,
    description: "Active projects, tasks, and deadline thresholds",
  },
  {
    id: "settings",
    label: "Settings",
    mobileLabel: "Settings",
    href: "/settings",
    icon: Settings,
    showInMobileBottomBar: true,
    description: "Appearance, quota limits, integrations, and privacy",
  },
] as const;

export const MOBILE_NAV_ITEMS = NAV_ITEMS.filter(
  (item) => item.showInMobileBottomBar
);
