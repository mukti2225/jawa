# JARVIS — Design System

> Derived from `docs/PRODUCT_BLUEPRINT.md` (Section 02 — Experience).  
> Built on **Tailwind CSS v4**, **shadcn/ui (`base-nova` preset)**, **Base UI (`@base-ui/react`)**, **Geist typography**, and **Lucide icons**.

## 1. Design Principles

- **Mobile-first, desktop-enhanced:** Every core action and piece of data must be comfortable on a phone first; desktop adds breathing room, sidebar navigation, and multi-column management views.
- **Signal over decoration:** Prioritize briefings, items needing attention, and clear actions over decorative charts, vanity metrics, or sci-fi/hologram UI clutter.
- **Calm, high-contrast dark UI:** Dark mode is the initial default, using disciplined neutral surfaces and a single restrained accent.
- **Transparent state communication:** Always show provenance (source and last sync time) and distinguish facts, inferences, and suggestions.

## 2. Color System (Initial Dark Mode)

Defined in `src/app/globals.css` and aligned with `docs/PRODUCT_BLUEPRINT.md`:

| Role | Blueprint Hex | CSS Variable | Usage |
| --- | --- | --- | --- |
| Base Background | `#101010` | `--background` | App canvas and page background |
| Elevated Surface | `#202020` | `--card`, `--popover`, `--sidebar` | Cards, sheets, dialogs, navigation bars |
| Border / Divider | `#333333` | `--border`, `--input`, `--sidebar-border` | Subtle structural separation |
| Primary Text | `#F5F5F5` | `--foreground`, `--card-foreground` | Headings, body copy, high-contrast icons |
| Accent | `#B5B8EF` | `--primary`, `--ring`, `--sidebar-primary` | Primary CTAs, active navigation indicators, focus rings |

### Contrast & Semantic Guidance
- Maintain accessible contrast for all body text, metadata, and interactive controls against `#101010` and `#202020`.
- Use `--muted-foreground` for secondary timestamps, sync labels, and helper copy.
- Use `--destructive` strictly for destructive confirmations and error states.
- Reserve `#B5B8EF` for high-signal focus, active states, and primary actions—avoid saturating the screen with accent fills.

## 3. Typography

- **Primary Sans:** `Geist` (`--font-geist-sans` mapped to `--font-sans` and `--font-heading`)
- **Monospace:** `Geist_Mono` (`--font-geist-mono` mapped to `--font-mono`) for timestamps, IDs, logs, quota counters, and technical details.
- **Hierarchy:** Keep headings concise and scannable on narrow mobile viewports (`360px`–`390px`); avoid oversized display headers that push actionable content below the fold.

## 4. Layout, Spacing & Responsiveness

- **Spacing Grid:** `8 px` base rhythm (`gap-2`, `p-4`, `space-y-6`, etc.) with generous breathing room.
- **Touch Targets:** Minimum `44 × 44 px` (`min-h-11 min-w-11`) for all mobile interactive elements (buttons, nav items, list actions, icon triggers).
- **Safe Areas:** Bottom navigation and sticky bars must account for mobile safe-area insets (`env(safe-area-inset-bottom)`).
- **Required Viewport Test Matrix:** Verify every screen at `360 px`, `390 px`, `768 px`, and `1440 px` with **zero unintended horizontal scroll**.

## 5. Navigation Architecture

### Mobile (Primary — Bottom Navigation)

| Tab | Primary Function |
| --- | --- |
| **Home** | Daily briefing, items needing attention, quick actions |
| **Activity** | Event timeline, automation runs, and error history |
| **Jarvis** | Contextual chat/command input, action suggestions, confirmations |
| **Memory** | Notes, ideas, projects, tasks, and search |
| **Settings** | Integrations, schedules, AI quota, permissions, and privacy |

### Desktop Enhancement
- Persistent left sidebar exposing the same 5 core destinations.
- Wider workspace layout for project/task management, automation configuration, audit logs, and memory organization.
- Feature parity: no core action may be desktop-only.

## 6. Component & Icon Conventions

- **Primitives:** Use `shadcn/ui` components configured with `style: "base-nova"` (`components.json`) and `@base-ui/react`. Do not mix incompatible primitive libraries.
- **Installed Primitives (`src/components/ui/`):** `avatar`, `button`, `card`, `dialog`, `input`, `sheet`, `skeleton`, `tabs`. Add new shadcn/ui components only as needed by the active phase.
- **Icons:** Use `lucide-react` exclusively for UI iconography. Keep stroke weight and sizing consistent (`16px` inline, `20px` navigation/actions).

## 7. Mandatory UI States

Every data-driven screen or panel must explicitly design and handle five states:

1. **Loading:** Structural skeletons (`Skeleton`) matching final layout to prevent layout shift.
2. **Empty:** Clear explanation and a single relevant next action (e.g., capture a note or add a task).
3. **Error:** Plain-language failure summary, last known data/sync timestamp when available, and a safe retry action.
4. **Offline:** Clear offline indicator while keeping cached app shell and available read/local states predictable.
5. **Quota-Exhausted:** Transparent AI quota status, disabled new AI calls, automatic fallback to deterministic templates, and uninterrupted CRUD functionality.
