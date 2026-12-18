---
version: alpha
name: Lakbay travel journal
description: A Philippine travel notebook with a practical, sourced directory and traveler-controlled itinerary.
colors:
  primary: "#167d8d"
  marine: "#164b65"
  paper: "#fffbf3"
  sand: "#f6ecd8"
  accent: "#f48b52"
  ink: "#263238"
  muted: "#657068"
  line: "#dcd7c8"
typography:
  display:
    fontFamily: "Fraunces, Georgia, serif"
  body:
    fontFamily: "DM Sans, sans-serif"
  handwriting:
    fontFamily: "Caveat, cursive"
spacing:
  page-max: "1200px"
  section: "70px"
omitted:
  - section: rounded
    reason: Existing component-specific shapes remain in the canonical stylesheet; this feature does not replace them.
  - section: components
    reason: Runtime component classes remain canonical; ownership is documented below and in UX-CONTRACT.md.
---

# Lakbay design context

Use a narrow Instagram strip aligned under the place cover and its credit. It shares a desktop row with the overview, and precedes it on mobile. Keep the strip horizontally scrollable without moving the page. Use labeled link cards before opt-in and preserve the full official widget, including its natural height, attribution and controls. Slots below the 326 px minimum retain their original links. Approved photographs and labeled category illustrations share a reserved cover frame. Avoid a duplicate Instagram section farther down the page.

## Overview

Preserve the established illustrated travel-journal identity: paper notes, local photographs, serif destination names, restrained handwritten accents. The product serves English-speaking travelers planning Philippine visits, often on a phone. Discover is a product directory; the homepage retains its editorial travel-journal register. This update adds geographic clarity, not a redesign.

The visual signature is a collection of destination photo tabs leading into sourced place cards. Counts, addresses, and source status must remain legible and factual. Avoid travel-booking claims, generic dashboard metrics, and images representing one attraction as another.

## Colors

Runtime tokens in `app/globals.css` are canonical (Model B). Frontmatter mirrors `--teal`, `--marine`, `--paper`, `--sand`, `--orange`, `--ink`, `--muted`, and `--line` respectively. Teal marks active filters and primary actions; orange provides the existing visible focus outline. Status is always text, never color alone. No new theme is introduced.

## Typography

`--serif`, `--sans`, and `--hand` map to display, body, and handwriting above. Directory facts and source labels use the body face; page and place headings use the serif. Long administrative names and source links wrap. Preserve original Philippine spelling and diacritics; search normalizes diacritics without rewriting stored names.

## Layout

The existing `.page`, `.section`, `.discovery-grid`, `.paper-note`, and `.discovery-detail-grid` own width and spacing. Destination tabs use a responsive grid; the complete directory paginates at 12 records. Filters remain visible native controls with labels. The document owns scrolling; dialogs have bounded inner scrolling.

Explore Destinations buttons scroll the updated Spots to discover section into view with a small top inset. Keep the existing toggle and combined filters, retain button focus, and use an immediate scroll when reduced motion is requested. Restoring a URL does not initiate this scroll.

Discover puts filtered, paginated Spots to discover before the unchanged readership section in DOM order. Place details lead with the actual municipality and a documentary photograph, followed by overview/highlights, place-specific videos, practical notes, and expandable sources/credits. The existing cream/teal notebook remains canonical. Video players use YouTube's own privacy-enhanced iframe surface in a two-column desktop, one-column mobile grid; controls are never recreated. Every player reserves 16:9 space and has an external fallback link. Covers reserve space. Reuse-approved promotional graphics and logos use neutral, uncropped frames. Original category illustrations use distinct colors and icons for cafés, dining, coast, parks, markets, heritage and nature. A visible Illustration label marks the art.

## Elevation & Depth

Keep existing paper borders and photographic framing. New filter controls do not add a competing shadow or overlay system.

## Shapes

Reuse `.button`, `.button.secondary`, and `.text-link`. Destination selectors are real buttons with selected, hover, disabled, and focus states.

## Components

Explore owns destination understanding and practical advice. Its two URL-linked views use ordinary navigation links with a current-page indicator, not an authored tab widget. Reuse the established postcards with the destination-guide summary variant; keep Palawan's three base guides grouped. Advice uses short ruled link rows and compact existing trip starters. Destination pages show three shared Discover cards and up to two food links, then link to the full filtered directory. Full place media stays on Discover details. The shared HTML confirmation dialog adds an explicit Keep my draft variant for incoming planner choices; it retains the existing palette, focus handling and keyboard behavior.

| Surface | Canonical implementation |
| --- | --- |
| Directory cards, filters, details | `components/discover.tsx` and existing discovery CSS |
| Destination/advice hub and guides | `components/explore.tsx`, `components/destination-card.tsx`, `lib/explore.ts` and `lib/travel-advice.ts` |
| Incoming planner choices | Existing `components/planner.tsx`, shared `components/confirm-dialog.tsx`, `lib/planner-entry.ts` |
| Instagram photo strip | `components/place-instagram.tsx`, shared opt-in loader; photographs remain preferred |
| Food role filters and venue evidence | Same native selects and source indicators; preserve cream/teal notebook styling and card dimensions |
| Source status and review explanation | `components/source-indicator.tsx` |
| Add preview and explicit acceptance | `components/discovery-add-dialog.tsx`, `lib/discovery-planning.ts` |
| Map | Lazy `components/trip-map.tsx`; no fabricated pins or routes |
| Place maps and directions | `components/place-location-map.tsx`, `lib/google-maps.ts`; ordinary links, opt-in full Google Embed, separate reviewed-ID overlay; search results are labeled |
| Global scrollbar | `app/globals.css`, using existing muted/paper/teal/marine tokens |

## Do's and Don'ts

Keep browsing groups distinct from municipalities and overnight bases. Reuse licensed local assets with their existing credits; use the approved cover order and keep reviewed Instagram posts in the gallery. Do not let an accepted identity imply verified prices, hours, accessibility, or travel safety. Preserve source metadata in snapshots and require explicit acceptance for itinerary additions.

The planner uses three plainly labeled steps. The active destinations, trip length, and pace stay visible from day planning through review. Basics offers a live route preview and lets travelers either build manually or draft a full editable plan with AI. Day planning uses visual day tabs in a two-column workspace: the selected day's timeline with quick-add controls and Day AI Assist beside a switchable Browse places (one-click add) and live Day map panel. Review highlights the editable trip name and budget summary up front while keeping optional style, pace, and trip details in disclosures. Reuse labeled checkboxes for precise place types.

Account surfaces preserve the travel-journal palette, photography, typography and paper-note controls. My Trips distinguishes private account trips from browser drafts; Saved Places is an ordinary responsive list of private bookmarks. Google is the sole account provider. No password form or hosted ChatGPT sign-in is shown. Explicit Save Trip/Save Changes, revision conflict recovery, session-expiry recovery, and app-owned delete/navigation dialogs follow `docs/accounts.md` and `UX-CONTRACT.md`. Public snapshot sharing is disabled. Native date/time and select popups retain platform-owned geometry; new modal names and cancellation behavior reuse the existing HTML dialog pattern. Account navigation truncates long display names without hiding their accessible text.
