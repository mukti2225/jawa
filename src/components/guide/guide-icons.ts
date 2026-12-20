import {
  Bookmark,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  Folder,
  Home,
  ListChecks,
  Settings,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { GuideIconKey } from "@/lib/i18n/guide";

export const GUIDE_ICONS: Record<GuideIconKey, LucideIcon> = {
  home: Home,
  tasks: ListChecks,
  agenda: CalendarDays,
  planner: CalendarClock,
  productivity: ChartColumn,
  projects: Folder,
  memory: Bookmark,
  assistant: Sparkles,
  settings: Settings,
};
