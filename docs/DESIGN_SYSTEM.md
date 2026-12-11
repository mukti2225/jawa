# JAWIR — Design System

> Derived from `docs/PRODUCT_BLUEPRINT.md` (Section 02 — Experience).  
> Built on **Tailwind CSS v4**, **shadcn/ui (`base-nova` preset)**, **Base UI (`@base-ui/react`)**, **Geist typography**, and **Lucide icons**.

## 1. Design Principles

- **Mobile-first, desktop-enhanced:** Feels like a calm personal companion on mobile and a focused command center on desktop. Every core action and piece of data must be comfortable on a phone first.
- **Signal over decoration:** Prioritize briefings, items needing attention, and clear actions over excessive cards, gradients, shadows, decorative charts, or holographic UI gimmicks.
- **Calm, high-contrast monochrome + lavender:** Dark mode is the initial default; light mode preserves the same neutral monochrome discipline and restrained lavender accent.
- **Transparent state communication:** Always show provenance (source and last sync time) and distinguish facts, inferences, and suggestions.

## 2. Color System (Dark Default + Light Mode)

Centralized in `src/app/globals.css`:

| Role | Dark Mode (Default) | Light Mode | CSS Variable | Usage |
| --- | --- | --- | --- | --- |
| Base Background | `#101010` | `#FAF9F6` | `--background` | App canvas and page background |
| Elevated Surface | `#202020` | `#FFFFFF` | `--surface`, `--card`, `--popover` | Primary briefing panels, sheets, dialogs |
| Subtle Surface | `#181818` | `#F4F1EB` | `--surface-subtle`, `--secondary` (`#EEE9E1`) | Quiet containers, badges, filter tabs |
| Sidebar Surface | `#161616` | `#F4F1EB` | `--sidebar` | Desktop persistent command sidebar |
| Border / Divider | `#333333` | `#E2DBD0` | `--border`, `--input` (`#D8D0C4`) | Hairline structural separation |
| Primary Text | `#F5F5F5` | `#24211E` | `--foreground`, `--card-foreground` | Headings, body copy, high-contrast icons |
| Muted Text | `#A0A0A0` | `#5C554E` | `--muted-foreground` | Timestamps, provenance labels, helper copy |
| Accent (Primary) | `#B5B8EF` | `#594236` | `--primary`, `--lavender`, `--ring` | Active navigation indicators, primary CTAs, focus rings |
| Accent Tint | `rgba(181,184,239,0.12)` | `rgba(89,66,54,0.10)` | `--lavender-soft` | Subtle active pills and confirmation highlights |

### Contrast & Semantic Guidance
- Prefer hairline dividers (`border-y` / `divide-y`) and generous whitespace over wrapping every row in a separate card.
- Use `--destructive` strictly for urgent thresholds (`H-1`), destructive confirmations, and error states.
- Reserve `--lavender` for high-signal focus, active states, and primary actions—avoid saturating surfaces with accent fills.

## 3. Typography

- **Primary Sans:** `Plus Jakarta Sans` (`--font-plus-jakarta-sans` mapped to `--font-sans` and `--font-heading`)
- **Monospace:** `Geist_Mono` (`--font-geist-mono` mapped to `--font-mono`) for timestamps, provenance tags, quota counters, and technical metadata.
- **Hierarchy:** Keep page headers concise (`text-2xl sm:text-[1.75rem] font-semibold tracking-tight`) and section labels quiet (`text-xs font-medium uppercase tracking-wider text-muted-foreground`).

## 4. Layout, Spacing & Responsiveness

- **Spacing Grid:** `8 px` base rhythm (`gap-2`, `p-4`, `space-y-8`, `space-y-10`) with generous breathing room.
- **Touch Targets:** Minimum `44 × 44 px` (`min-h-11 min-w-11`, bottom nav `min-h-14`) for all mobile interactive controls.
- **Safe Areas:** Bottom navigation uses `.pb-safe` (`padding-bottom: env(safe-area-inset-bottom, 0px)`) paired with `viewportFit: "cover"`.
- **Verified Viewport Test Matrix:** `360 px`, `390 px`, `768 px`, `1024 px`, and `1440 px` with **zero horizontal overflow**.

## 5. Navigation Architecture

### Mobile (`< 768 px`)
- **Bottom Navigation (5 primary destinations):** `Beranda` (`/`), `JAWIR` (`/assistant`), `Proyek` (`/projects`), `Ingatan` (`/memory`), `Pengaturan` (`/settings`). Automatically hides while the virtual keyboard is open (`visualViewport`) to avoid overlapping the composer.
- **Compact Mobile Top Bar:** Brand mark (`JAWIR`), global Catat Cepat trigger, Notifikasi bell, and Theme Toggle.

### Desktop (`>= 768 px`)
- **Persistent Left Sidebar (`DesktopSidebar`):** Aligned 5-destination structure (`Beranda`, `JAWIR`, `Proyek`, `Ingatan`, `Pengaturan`), global Catat Cepat button, Theme Toggle, and single-user status footer. Secondary archives (`/activity`, `/briefings`, `/recommendations`, `/notifications`) remain accessible from Beranda and Pengaturan.
- **Wider Workspace (`PageContainer`):** Centered max-width containers (`narrow`, `default`, `wide`) with responsive two-column layout on Home at `lg:`+.

## 6. Reusable Component Architecture

- **Primitives (`src/components/ui/`):** `avatar`, `button`, `card`, `dialog`, `input`, `sheet`, `skeleton`, `tabs` (shadcn/ui `base-nova` + `@base-ui/react`).
- **Theme (`src/components/theme/`):** `ThemeProvider` (`useSyncExternalStore` + `localStorage`, dark default, zero-flash init script) and `ThemeToggle`.
- **Layout (`src/components/layout/`):** `AppShell`, `DesktopSidebar`, `MobileBottomNav`, `PageContainer`.
- **Shared Patterns (`src/components/shared/`):** `PageHeader`, `SectionHeader`, `ActivityItem`, `EmptyState`, `LoadingState`, `StatusBanner`, `QuickCaptureDialog`.
- **Icons:** `lucide-react` exclusively (`size-4` inline/sidebar, `size-5` mobile bottom nav).

## 7. Mandatory UI States

Every data-driven screen supports and can preview all five Blueprint states (interactive QA preview available in `/settings`):

1. **Loading (`LoadingState`):** Structural skeletons (`briefing`, `list`, `panel`) matching final geometry.
2. **Empty (`EmptyState`):** Calm explanation with a single relevant next action.
3. **Error (`StatusBanner kind="error"`):** Plain-language failure summary, last known sync timestamp, and safe retry action.
4. **Offline (`StatusBanner kind="offline"`):** Clear offline notice while keeping the cached app shell predictable.
5. **Quota-Exhausted (`StatusBanner kind="quota-exhausted"`):** Transparent quota notice confirming template fallback and uninterrupted CRUD.
