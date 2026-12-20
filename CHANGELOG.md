# Changelog

All notable changes to The Tower of Babel are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-20

First release: the tower of subjects and books, reader, search, personal shelf (PDF and EPUB),
Home Base journal and optional online book search, on Android and iOS.

### Added

- A design system in `src/styles/tokens.css`: a seven step type scale, a 4px and 8px spacing
  scale, three radii, one 48px tap size with one smaller 40px step, elevation, glass and
  motion tokens, and a dark value for every colour. A test fails the build when a raw
  colour, an off-scale font size or a raw radius appears outside the tokens, or when text
  and control colours lose their contrast in light or dark (SVTOB-107).
- Every floor card in the Tower shows a state chip: New, Visited, In progress or Complete
  (SVTOB-107).
- Safe-area insets on every edge, tablet and landscape layouts, and visible focus rings
  (SVTOB-107).
- `scripts/android-gradle.mjs`, so `npm run android:debug` also works on Windows (SVTOB-107).

- Instructions for building the iOS app, in the contributing guide (SVTOB-106).
- Seventeen openly licensed illustrations from Wikimedia Commons in the guides, shipped with
  the app and credited (SVTOB-105).
- Zoom buttons and pinch in your books, enlargeable pictures and diagrams, highlights, auto
  scroll, screen shading, margins, justified text and time left in a chapter (SVTOB-104).
- Thirteen open libraries searched from the app, alone or together, for books and research
  papers, and links to twenty-seven more that open in the browser (SVTOB-103).
- A full-screen reader for your books: tap or swipe to turn pages, a slider to jump,
  contents, search, bookmarks, light, sepia and dark colours, lettering, spacing and PDF
  pinch zoom (SVTOB-102).
- The download bar now moves in smaller steps and shows a percentage (SVTOB-102).
- Sort and filter your bookshelf: automatic shelves by file type, progress, author or source,
  several sort orders and filters, undo, and one tap back to your own arrangement, which is
  never changed (SVTOB-101).

### Changed

- A night-sky and gold redesign: a luminous tower with a lit spire, a refined study, frosted
  glass top bar and tab bar, and one tile style shared by books, links, path steps, search
  results and subjects. `base.css` is now split into one file per component under
  `src/styles/components` (SVTOB-107).
- The six slice colours of a floor now pass the colour-blind and contrast checks, and each
  slice also has its own texture. The old set failed all three (SVTOB-107).
- All device access (the Android back button and closing the app) now goes through one
  platform module, so Android, iOS and the web build behave the same and a new platform
  needs changes in one folder only (SVTOB-106).

### Security

- Downloaded books are checked before they are added: secure addresses and redirects, the
  Internet Archive's file fingerprint, real file type, and no scripts or attachments in PDFs.
  Searches leave out the Archive's open upload collections, and every result and downloaded
  book shows its source (SVTOB-100).

### Fixed

- On the Tower, a floor name no longer sits over the door in its picture, and the Visited
  marker no longer appears on only some cards (SVTOB-107).
- Larger books from an online library failed without a message, because the phone ran out of
  memory. They now arrive in pieces, with progress, one tap adds them to the bookshelf, and
  the download goes on if you leave the screen (SVTOB-99).

### Added

- Find books online: search public-domain books on the Internet Archive or browse an OPDS
  catalogue, and download them to your bookshelf. The app now asks for the internet
  permission, used only on that screen (SVTOB-98).
- Labelled diagrams in twelve building guides, including the water filter, latrine, well,
  kilns, shelter, fire and splint (SVTOB-97).
- 25 floors on survival, health, hazardous crafts, energy and thin technical subjects were
  checked by AI, corrected and enlarged, with more hazard warnings, worked examples,
  troubleshooting and self-check questions. Not checked by human experts (SVTOB-95).
- Urgent help on the Home Base, saving guides for later, larger or smaller reading text, and
  jumping to any era of the Tower (SVTOB-94).
- Search and the era jump share one bar at the top instead of floating over the screen
  (SVTOB-96).
- Reading times now match the length of every book (SVTOB-95).
- Links inside guides no longer spread the lines of text apart (SVTOB-94).

### Changed

- The bookshelf has its own screen, opened from the Home Base. You can make your own shelves,
  add many genres to each and move books between them, and every uploaded file stands as a
  book spine (SVTOB-93).

### Added

- Repository set-up: licence, contributing guide, pull request template (SVTOB-9).
- App skeleton: Capacitor 8, React 19 and TypeScript 6 for Android and iOS. Opens in the
  Home Base and switches to the Tower at any time. No network permission (SVTOB-10).
- The Tower's 18 floors, from Primitive Survival to Modern Science and Space Exploration,
  with era, context and architecture for each (SVTOB-14).
- Navigation history: the Tower and the Home Base each remember where you were, back
  restores the exact screen and scroll position, and the Android back button walks the
  history instead of closing the app (SVTOB-17).
- The Tower: an 18-storey illustrated building that opens at the ground floor and tapers as
  you climb, with materials changing from rough stone to glass and research panels. Tap any
  floor to enter it; visited floors are marked and remembered (SVTOB-18).
- Floors as pie charts: entering a floor shows its subjects as slices of a pie. Tap a slice
  (or its list entry) to open that subject. The text description moved under "About this
  floor" (SVTOB-81).
- Shelves and books: each subject has shelves, and each shelf holds several books. Tap a
  book to read it: chapters and pages, with its licence and authorship at the end. The
  first 72 subjects each have two shelves with one book each (SVTOB-82).
- The Tower now has 100 floors, from Primitive Survival to Grand Synthesis. Each floor has
  four subjects, and each subject has two shelves with one book each (SVTOB-83).
- Notes: write, edit and delete your own notes on any floor, subject or book. Notes are
  kept on this device, separate from the library, and never change its content (SVTOB-84).
- Search: find floors, subjects and books by word, including partial words and words with one
  typo. Results are ranked, can be narrowed by kind, and show a snippet. Searches are recorded
  in the adventure log (SVTOB-79).
- A web of knowledge: names of other subjects and floors are links inside books. Each subject
  lists what it mentions, what links to it and related subjects on other floors, and each floor
  lists its connected floors (SVTOB-80).
- A redesigned Home Base: an illustrated study with a view of the Tower, progress totals, and
  an adventure log of your path, searches and latest notes, each one tap from reopening.
  Search keeps its results when you return to it (SVTOB-85).
- Your own bookshelf in the Home Base: add EPUB, PDF, text, Markdown and HTML files. They are
  stored on the device, read in the app with your place remembered, found by search, and can
  carry notes (SVTOB-91).
- A rebuild-from-scratch curriculum: the 100 floors now follow the order a civilization would
  need them, replacing the earlier repeated floors. Floors have four to six sections, a
  guided path with Mark as done, Next and Previous, and a Continue card on the Home Base
  (SVTOB-89).
- Far longer guides: every section has an Understand guide and a step-by-step Build guide,
  with hazards stated (SVTOB-90).

### Fixed

- Subject, reader, search and notes screens have side margins, and titles no longer sit under
  the Search button (SVTOB-86).
- Connected floors, related subjects and links inside books are styled as cards and underlined
  links instead of plain buttons (SVTOB-87).
- PDFs can be added and read on phones with an older Android WebView, and the Previous and
  Next buttons in your own books stay on one row (SVTOB-92).
- One-word subject names no longer turn ordinary words into links, and the content check
  named in the contributing guide now exists and runs in CI (SVTOB-88).
