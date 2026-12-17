# Design System — RVCE College Attendance System

## 1. Visual Direction

- **Character**: Restrained, high-clarity academic operations interface (`academic`, `quiet`, `legible`).
- **Context**: Faculty classroom scheduling & roster portal on desktop/tablet; fast thumb-reach camera/USN scanner on mobile; zero-login student timetable & ID check.
- **Anti-Slop Policy**: No decorative gradients, no fake glass panels, no placeholder dashboard metrics, no emoji navigation markers, no marketing hero cards inside workspaces.

## 2. Typography

- **Display / Headings**: `Clash Display` (`--display`, variable `.ttf`) with restrained uppercase labels on scanner toolbars.
- **UI & Subheadings**: `Unbounded` / `Clash Grotesk` (`--wide`, `--sans`).
- **Identifiers & Tabular Data**: `Geist Mono` (`--mono`) with `font-variant-numeric: tabular-nums` (`num` class) for USNs, Student IDs, class times, and attendance counts.

## 3. Color & Surface Tokens

Maintained in [`src/app/website.css`](../src/app/website.css) and [`src/features/student-id-ocr/scan.css`](../src/features/student-id-ocr/scan.css):

- **Light / Dark Theme Switch**: Explicit user toggle (`data-theme` on `.website` and `.sx`) honoring system `prefers-color-scheme`.
- **Neutral Surfaces**: `--bg`, `--surface`, `--raised`, `--sunken` with hairline `--line` and `--line-strong` borders separating calendar cells, drawers, and tables without heavy drop shadows.
- **Semantic Statuses**:
  - Open attendance / active enrollment: `--accent` (`event-badge-open`, `.is-active`)
  - Scheduled / warning / previously voided: `--warn` (`event-badge-scheduled`, `.is-alumni`)
  - Error / destructive actions / closed state: `--danger` (`event-badge-closed`, `btn-danger`)
  - Always paired with text labels (`Open`, `Scheduled`, `Closed`, `Recorded`, `Voided`) — never color-only.

## 4. Layout & Responsive Behavior

- **Desktop (>= 62rem)**: 7-column Week/Month academic calendar grid in `src/features/courses/calendar.css`, horizontal filter drawers, wide tabular reports with keyboard-focusable horizontal scroll containers (`.website-table-scroll`).
- **Mobile (~390px)**: Left navigation drawer (`Menu`), collapsible 7-day strip switching to vertical day class cards, 44px+ touch targets on scanner controls (`Barcode` / `Card OCR` / `Enter USN`), camera viewfinder capped at `40dvh` so verification & confirmation cards stay visible without scrolling.
- **Motion**: `motion/react` spring micro-interactions on tabs/buttons and `Lenis` smooth scrolling respecting `prefers-reduced-motion: reduce`.
