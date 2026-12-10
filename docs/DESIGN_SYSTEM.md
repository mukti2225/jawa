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
| Base Background | `#101010` | `#FAFAFA` | `--background` | App canvas and page background |
| Elevated Surface | `#202020` | `#FFFFFF` | `--surface`, `--card`, `--popover` | Primary briefing panels, sheets, dialogs |
| Subtle Surface | `#181818` | `#F3F3F4` | `--surface-subtle`, `--muted` | Quiet containers, badges, filter tabs |
| Sidebar Surface | `#161616` | `#F5F5F6` | `--sidebar` | Desktop persistent command sidebar |
| Border / Divider | `#333333` | `#E5E5E5` | `--border`, `--input` | Hairline structural separation |
| Primary Text | `#F5F5F5` | `#141414` | `--foreground`, `--card-foreground` | Headings, body copy, high-contrast icons |
| Muted Text | `#A0A0A0` | `#666666` | `--muted-foreground` | Timestamps, provenance labels, helper copy |
| Accent (Lavender) | `#B5B8EF` | `#5B5EA6` | `--primary`, `--lavender`, `--ring` | Active navigation indicators, primary CTAs, focus rings |
| Accent Tint | `rgba(181,184,239,0.12)` | `rgba(91,94,166,0.10)` | `--lavender-soft` | Subtle active pills and confirmation highlights |

### Contrast & Semantic Guidance
- Prefer hairline dividers (`border-y` / `divide-y`) and generous whitespace over wrapping every row in a separate card.
- Use `--destructive` strictly for urgent thresholds (`H-1`), destructive confirmations, and error states.
- Reserve `--lavender` for high-signal focus, active states, and primary actions—avoid saturating surfaces with accent fills.

## 3. Typography

- **Primary Sans:** `Geist` (`--font-geist-sans` mapped to `--font-sans` and `--font-heading`)
- **Monospace:** `Geist_Mono` (`--font-geist-mono` mapped to `--font-mono`) for timestamps, provenance tags, quota counters, and technical metadata.
- **Hierarchy:** Keep page headers concise (`text-2xl sm:text-[1.75rem] font-semibold tracking-tight`) and section labels quiet (`text-xs font-medium uppercase tracking-wider text-muted-foreground`).

## 4. Layout, Spacing & Responsiveness

- **Spacing Grid:** `8 px` base rhythm (`gap-2`, `p-4`, `space-y-8`, `space-y-10`) with generous breathing room.
- **Touch Targets:** Minimum `44 × 44 px` (`min-h-11 min-w-11`, bottom nav `min-h-14`) for all mobile interactive controls.
- **Safe Areas:** Bottom navigation uses `.pb-safe` (`padding-bottom: env(safe-area-inset-bottom, 0px)`) paired with `viewportFit: "cover"`.
- **Verified Viewport Test Matrix:** `360 px`, `390 px`, `768 px`, `1024 px`, and `1440 px` with **zero horizontal overflow**.

## 5. Navigation Architecture

### Mobile (`< 768 px`)
- **Bottom Navigation (5 primary Blueprint destinations):** `Beranda` (`/`), `Aktivitas` (`/activity`), `JAWIR` (`/assistant`), `Ingatan` (`/memory`), `Pengaturan` (`/settings`).
- **Compact Mobile Top Bar:** Brand mark (`JAWIR`), direct 1-tap `Proyek` (`/projects`) link, global Catat Cepat trigger, Notifikasi bell, and Theme Toggle.

### Desktop (`>= 768 px`)
- **Persistent Left Sidebar (`DesktopSidebar`):** All 6 destinations (`Beranda`, `Aktivitas`, `JAWIR`, `Ingatan`, `Proyek`, `Pengaturan`), global Catat Cepat button, Theme Toggle, and single-user status footer.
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
