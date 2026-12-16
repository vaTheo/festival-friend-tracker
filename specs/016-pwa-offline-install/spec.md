# Feature Specification: Installable app that opens offline

**Feature Branch**: `016-pwa-offline-install`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Faire une progressive web app pour que ça soit téléchargeable en tant qu'application sur laptop et mobile" (backlog item 7), and "for the logo I would like something more like the new UI look".

## Clarifications

### Session 2026-12-14 (owner decisions)

- The app is installed through the browser's own offer ("Installer l'application" on a laptop, "Ajouter à l'écran d'accueil" on a phone); the app shows no install button of its own. On an iPhone, installing stays manual through Safari's share menu.
- Once a device has opened the app once, the app opens and works with no network at all, scenes included.
- A new version arrives quietly: no "nouvelle version" notice; the person gets it the next time they launch the app.
- The installed app is named "Festivals entre copaines" and uses the Golden Hour colours for its window and launch screen.
- The icon is replaced (today it is still the default purple lightning bolt of the build tool). The owner chose concept C, "Copaines at sunset", from four mockups: three friends with dark heads and coloured shirts (lagoon, magenta, sand) standing in front of a big yellow sun, the middle one taller with both arms up, under a sky going from dusk to berry to coral, on a dusk-purple ground (owner choice 2026-12-15: lighter than ink so the icon edge shows on dark wallpapers).

- Q: The 2026-12-07 rule "nothing load before code is written" keeps the calendar and scene files from downloading at the code screen; keeping every file for offline use on the first visit would download them there. Keep the rule (only the code screen kept until the code is accepted) or keep everything on the first visit? → A: Keep everything on the first visit (option B). The owner clarified that the rule is about the sync with the database: no group data may load before the right code; the app's own files may.

### Session 2026-12-15 (owner, after trying the installed app on Android)

- Revises "a new version arrives quietly": reopening the app once only downloaded the new version, which then waited for every window to close. The owner wants the new version applied as soon as it is downloaded: the page reloads once by itself, with no notice, but never while a dialog, a picker or a text field is in use; until that is closed the old version keeps running. FR-009, FR-010 and User Story 3 are rewritten accordingly.

### Session 2026-12-14 (session calls, the owner may revisit)

- At browser-tab size (16 to 32 px) the icon uses a simplified drawing of the same scene (heads in front of the sun, no raised arms), because the full drawing turns to mush that small. The owner approves both drawings on captures before merge.
- Nothing about the stored data changes: same calendar, same identity, same sync state.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Open the calendar with no network (Priority: P1)

Léa opened the app at home last week. Now she is in a field at the festival, her phone has no signal, and she opens the app: the calendar appears with all the festivals and friends she had, the scenes play, and she can mark "Je viens" or add a festival. When sync is set up, her changes wait ("Hors ligne · N modifications en attente") and leave by themselves when the signal returns, as today.

**Why this priority**: festivals are where the network is worst; an app that shows the browser's "no connection" page there fails its main use. The project's rules already require the app to stay fully usable offline.

**Independent Test**: open the app once online, cut the network, reload: the calendar with its saved festivals appears, a scene plays, and a new festival can be added and survives another offline reload. Run on a laptop-sized and a phone-sized page.

**Acceptance Scenarios**:

1. **Given** the app was opened once on this device and the network is now cut, **When** the person reloads or relaunches the app, **Then** the calendar appears with the data saved on the device, and no browser error page is shown.
2. **Given** the same offline device, **When** a festival with friends is on screen, **Then** its scene loads and plays as it does online.
3. **Given** the same offline device, **When** the person adds or edits a festival, **Then** the change shows at once and is still there after another offline reload.
4. **Given** a device in a sync group goes offline, **When** it makes changes and the network returns, **Then** the changes are sent as they are today; nothing about sync behaves differently.
5. **Given** a device that never opened the app, **When** it tries to open it with no network, **Then** the browser shows its usual "no connection" page (nothing can be kept before a first visit).

---

### User Story 2 - Install it like an app (Priority: P1)

On her phone, Léa taps "Ajouter à l'écran d'accueil" in her browser. An icon with the three friends at sunset appears on her home screen, named "Festivals entre copaines". Tapping it opens the calendar full screen, with no address bar, in the app's warm colours. On his laptop, Sam clicks the browser's install button and gets a window of its own with the same icon in his dock or start menu.

**Why this priority**: it is the request itself.

**Independent Test**: check that the app describes itself to browsers with its name, its icons at the sizes phones and laptops ask for, a full-screen display and its colours, so a supporting browser offers to install it; install it on an Android phone and a laptop browser and open it.

**Acceptance Scenarios**:

1. **Given** a browser that supports installing web apps (Chrome or Edge on a laptop, Chrome on Android), **When** the person opens the app, **Then** the browser offers to install it, with the name "Festivals entre copaines" and the new icon.
2. **Given** the app is installed, **When** the person opens it from the home screen, dock or start menu, **Then** it opens on the calendar in a window of its own, with no address bar.
3. **Given** an iPhone, **When** the person uses Safari's "Sur l'écran d'accueil", **Then** the home-screen icon is the new icon (not a screenshot of the page) and the app opens full screen.
4. **Given** the app is installed, **When** it opens, **Then** it is the same app as in the browser: same screens, same texts, same data on the same device (see the iPhone note in Assumptions).

---

### User Story 3 - A new version arrives without bothering anyone (Priority: P2)

The owner publishes a new version. Léa opens the app on her phone: a few seconds later the page reloads once and she is on the new version, with all her data, and no banner. Had she been editing a festival, nothing would reload under her fingers: the reload waits until the form is closed (revised 2026-12-15).

**Why this priority**: updates must reach people, but never at the cost of a lost edit or a broken screen.

**Independent Test**: serve version 1, open the app, publish version 2 while the page stays open and idle: the page reloads once onto version 2 with the data intact. Again with the festival form open: nothing reloads until the form is closed, then the page reloads onto version 2.

**Acceptance Scenarios**:

1. **Given** the app is open with nothing in use and a new version is fetched, **When** it has finished downloading, **Then** the page reloads once by itself onto the new version, with no update notice.
2. **Given** a dialog, a picker or a text field is in use when a new version is fetched, **When** the person keeps using it, **Then** nothing reloads; once it is closed, the page reloads onto the new version.
3. **Given** any update, **When** the new version opens, **Then** every festival, person, identity and sync setting saved on the device is still there.

---

### User Story 4 - The new icon everywhere (Priority: P2)

The purple lightning bolt is gone. The browser tab, the install dialog, the home screen and the app switcher all show the friends at sunset, in the Golden Hour colours of the app.

**Why this priority**: the icon is what people see before they open the app; the owner wants it to match the new look.

**Independent Test**: open the app in a browser tab and check the tab icon; check every icon the app declares exists at its declared size and shows the chosen drawing; the owner approves captures at home-screen size and tab size.

**Acceptance Scenarios**:

1. **Given** the app in a browser tab, **When** the person looks at the tab, **Then** it shows the simplified friends-at-sunset icon, not the lightning bolt.
2. **Given** a phone whose launcher crops icons into circles or rounded squares, **When** the app is installed, **Then** the three friends and the sun stay whole inside the crop.

### Edge Cases

- **First visit with no network**: nothing can be kept yet; the browser's own error page shows (US1 scenario 5).
- **The first visit is cut short**: if the network drops before every part of the app was kept on the device, the next offline launch may miss the scenes; the calendar itself must still open and the scenes simply stay empty, as they do today when they fail to load.
- **Several windows or tabs open during an update**: none reloads; the new version waits until all are closed.
- **Browser clears the site's storage** (person clears site data, or the system reclaims space): the app behaves like a first visit; the data rules of 001 (backup of unreadable data) are unchanged.
- **Build without sync configured**: the app still makes no network request to anything but its own files on the site that serves it, online or offline.
- **The sync server is down but the network works**: unchanged from today (offline indicator, changes kept).
- **A deep or old address** (a bookmark or the installed app's start address after a site move): opens the calendar, never a blank page.
- **Laptop browser without install support** (Firefox desktop, for instance): the app works as a normal site, offline included; there is simply no install offer.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: After one complete online visit, the app MUST open and show the calendar with the device's saved data when launched or reloaded with no network, on laptop and phone.
- **FR-002**: Offline, every screen and feature that works without the sync server today MUST work, including the scenes, the festival card, the people screen, the outfit picker and adding, editing and deleting festivals.
- **FR-003**: The app MUST keep on the device every file it needs to run, including the parts it loads only on demand (the calendar screen after the code gate, the scenes), during the first online visit, without the person doing anything.
- **FR-003a**: Keeping the app's files MUST NOT start any exchange with the sync server: before the right group code, no group data is fetched, exactly as today (the 2026-12-07 rule as clarified on 2026-12-14). The calendar and scene files MAY be downloaded at the code screen.
- **FR-004**: What the app keeps for offline use MUST only ever be its own files from the site that serves it. Requests to the sync server MUST go straight to the network, never be answered from a kept copy, never be kept, and never be delayed or replayed by the offline layer; sync keeps its own offline handling unchanged.
- **FR-005**: The app MUST NOT add any network request beyond what exists today: no request to any other site, no font or script from a third party, no analytics. In a build without sync configured, the app MUST make no request to anything but its own site.
- **FR-006**: The app MUST describe itself to browsers so that a supporting browser offers to install it, with: the name "Festivals entre copaines", a short name that fits under a home-screen icon, the calendar as its start page, a full-screen window without address bar, Golden Hour colours for the window bar and the launch screen, and its icons at the sizes laptops and phones ask for (including a version safe for launchers that crop icons, and a dedicated iPhone home-screen icon).
- **FR-007**: The start page and the scope of the installed app MUST follow the address the site is published under (today a sub-folder of the hosting site), so the same build works under that sub-folder and at a site root.
- **FR-008**: The app MUST NOT show any install button, banner or prompt of its own.
- **FR-009** (revised 2026-12-15): When a new version has been fetched, the open app MUST switch to it by reloading once, with no notice, but MUST NOT reload while a dialog, a picker or a text field is in use; until then it MUST keep every screen and scene of the version it started with working.
- **FR-010** (revised 2026-12-15): A new version MUST be looked for on every launch and every time the app comes back on screen, fetched in the background, and applied as FR-009 says; a version fetched but not yet applied MUST be applied on the next launch, before anything is open.
- **FR-011**: No update or installation MAY change, move or delete the data saved on the device; the stored data format and its version stay as they are.
- **FR-012**: The default icon of the build tool MUST be removed and replaced everywhere (browser tab, install offer, home screen, app switcher) by the chosen "Copaines at sunset" icon in the Golden Hour colours, with a simplified drawing for sizes of 32 px and below.
- **FR-013**: The icon's colours MUST come from the Golden Hour palette of the app (constitution V); no colour outside it.
- **FR-014**: The project's rules and documentation MUST say that the app keeps its own files on the device for offline use and that this adds no network endpoint (constitution I wording, an architecture page and a decision record in the book).

### Key Entities

- **App description**: what the app tells browsers about itself to be installable (name, short name, start page, scope, display mode, colours, icons).
- **Kept app files**: the set of the app's own built files stored on the device for offline launch, replaced as a whole when a new version is adopted. Holds no user data.
- **App icon set**: one drawing in two levels of detail (full, simplified for small sizes), exported to every size the app description and the iPhone ask for.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On a laptop-sized and a phone-sized page, after one online visit, 100% of offline reloads show the calendar with the saved festivals, and a scene plays, with no browser error page.
- **SC-002**: With the network cut, the calendar appears on reload within 2 seconds on the test machine.
- **SC-003**: Across a full session online and offline, 0 requests go anywhere but the app's own site and, when configured, its sync server; in a build without sync, 0 requests leave the app's own site.
- **SC-004**: A browser that supports installing web apps reports the app as installable with no warning about its description or icons.
- **SC-005**: In an update test, an open page reloads 0 times and never fails to open a screen or scene; after closing and relaunching, the new version runs; 0 saved items are lost.
- **SC-006**: The owner approves the icon on captures at home-screen size and browser-tab size, on light and dark backgrounds, and in a round launcher crop.

## Assumptions

- **iPhone storage is separate**: on an iPhone, an app added to the home screen keeps its own storage, separate from Safari. A friend who used the calendar in Safari and then installs it starts with an empty calendar in the installed app; with sync set up, typing the group code brings everything back. Without sync, the Safari data stays in Safari. This is a platform rule, not something the app can change; it is stated here so nobody reads it as a bug.
- The first online visit downloads the whole app once in the background, scenes included, even if no scene is on screen yet. This costs one extra download of a few hundred kilobytes, once per version; accepted for festival-day reliability.
- Browsers that do not support installing (Firefox desktop, for instance) still get the offline launch where they support it; nothing extra is done for them.
- The app has a single page; any address under its scope opens the calendar.
- The owner tests the real install on their own phone and laptop after deploy; automated tests check the app description, the icons and the offline launch, not the browsers' install dialogs.
- No data migration: `fft:data`, `fft:me` and `fft:sync` are untouched.
