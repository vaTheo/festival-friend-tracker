# Feature Specification: Multi-device sync with a shared group code

**Feature Branch**: `004-multi-device-sync`

**Created**: 2026-11-29

**Status**: Draft

**Input**: Owner-approved design [design.md](./design.md) (2026-11-29). Friends use the calendar on several phones and laptops; today each browser keeps its own copy, so nobody sees what the others added. The owner wants everyone to see the same festivals, people and "Je viens" marks on every device, with no account, backed by a new, free online database project dedicated to this app. Owner decisions D17 (shared group code typed once per device, masked field with a show button), D18 (local copy plus sync, latest save wins), D19 (the shared calendar starts empty; what a browser already holds is kept only as a local backup), D20 (a new dedicated project, never the owner's other project), D21 (one stored row per festival, person and attendance, so concurrent edits of different items are all kept) and D24 (the owner's own code plus a lockout against guessing). Builds on features 001, 002 and 003, which are delivered. The design is binding: where this spec and the design seem to differ, the design wins and this spec is corrected.

## Clarifications

### Session 2026-11-29

The owner was not available for this session. Every answer below is taken from [design.md](./design.md); where the design is silent, the smallest sensible choice was made and is marked "(Claude ruling)".

- Q: What does a device keep after the right code is entered: the code itself or something else? → A: A random device token returned by the server (design D24 note); the code is used once for the check and then forgotten, so it is never stored on the device (Claude ruling, from the design's token note).
- Q: Does the guessing lockout also stop devices that already joined from syncing? → A: No. The lockout guards code checks only; joined devices sync with their token and keep syncing during a lockout. A device that must type the code during a lockout sees "Trop d'essais, réessaie dans N min"; a device whose sync call fails for any server reason shows offline (Claude ruling: the design moved pull and push to the token "to keep bcrypt off every 30 s poll").
- Q: Which exact lockout numbers apply? → A: Per client: 5 failed checks within 15 minutes lock that client for 15 minutes, then 30, 60 and so on, doubling on each new lock, capped at 24 hours; a successful check or 24 hours without failure resets the client. Global brake: 100 failed checks within one hour lock every code check for 15 minutes. All numbers are constants in the SQL migration (Claude ruling, within the design's "~5 failures, 15 min, doubling, ~100 per hour").
- Q: Can an offline edit bring back an item that another device deleted? → A: No. Once a festival or person is deleted, a later edit of it from any device is refused and the device removes it locally; the deletion always wins, whatever the clocks say (design: tombstone "so an offline device cannot bring a deleted item back").
- Q: How are two saves of the same item with exactly the same time settled? → A: The one already stored stays (a change is applied only when strictly newer, design `fft_push`).
- Q: What does the device do with a change the server refused because a newer one exists? → A: The server answers with its current version of that item and the device shows it at once; nothing else is lost because every other item is settled on its own (Claude ruling).
- Q: A device with a wrong clock far in the future would win every conflict for ever; is that limited? → A: Yes. The server never stores a save time later than its own clock plus 5 minutes (Claude ruling; the design accepts clock skew for a friends' app, this only caps the extreme case).
- Q: Is the backup of the browser's previous data taken when that data is empty? → A: No. The backup `fft:data:backup-<timestamp>` is taken only when the local calendar holds at least one festival or person (Claude ruling).
- Q: Is the friend told that their previous local data was set aside at the first join? → A: No message; the data stays in the backup key (Claude ruling, D19 calls it test data).
- Q: What does "N modifications en attente" count? → A: The number of items (festival, person or one "who is coming" mark) whose latest change is not yet sent; several edits of the same item count once (Claude ruling).
- Q: What wording and placement does the sync indicator use? → A: A small icon in the header next to the existing buttons. In sync: icon only, accessible name "Synchronisé". Changes waiting while online (about to be sent): icon only, accessible name "Synchronisation…"; a background fetch with nothing to send does not change the indicator. Offline: icon plus the visible text "Hors ligne", followed by " · 1 modification en attente" or " · N modifications en attente" when changes wait. Same on desktop and phone (Claude ruling, design leaves wording and placement to the builder).
- Q: How long may a code check or a sync call wait for the server? → A: 10 seconds; past that the device behaves as offline (Claude ruling).
- Q: How soon after a local edit does the device send it? → A: About 2 seconds after the last edit (debounced), and also on app open, tab focus, network return and every 30 seconds while the page is visible (design sync loop; 2 s is a Claude ruling).
- Q: What happens to a device's chosen identity ("Je suis : …") at the first join? → A: It is cleared if the person does not exist in the shared calendar, as the existing rule for a deleted person already does; the friend picks again (Claude ruling, consequence of D19).
- Q: Can a friend leave the group or switch code from the app? → A: No. Out of scope; only a code change by the owner sends devices back to the code screen (design non-goals: several groups, admin screen).
- Q: While the browser cannot save (storage blocked, or data from a newer app version), does the device still sync? → A: No. Sync waits and the indicator shows offline until the browser can save again (Claude ruling).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Join the shared calendar with the group code (Priority: P1)

A friend opens the site on a new phone. Instead of the calendar, a short screen asks for the group code. The field hides what is typed, and an eye button shows it while checking for typos. The friend types the code once and presses "Entrer". If it is right, the shared calendar appears with everything the group has added, and the phone remembers it: next time the calendar opens directly. If the code is wrong, a French message says so and nothing of the group's data is shown. If the phone has no signal, a message says the code cannot be checked now. If someone has been guessing codes, the screen says to try again in a few minutes.

**Why this priority**: Nothing is shared until a device can join. It is also where the owner's privacy promise lives: nobody without the code sees the group's calendar.

**Independent Test**: With a mocked server that knows one code and holds two festivals, open the app: the code screen shows and no festival is visible. Type a wrong code: "Code incorrect" appears. Type the right one: the two festivals appear. Reload: the calendar opens directly. Check the eye button switches the field between hidden and visible, the offline message when the server cannot be reached, and the lockout message when the server says too many tries.

**Acceptance Scenarios**:

1. **Given** the app is built for the shared calendar and this device has never joined, **When** it opens, **Then** it shows the code screen with the title, a hidden "Code du groupe" field, an eye button and "Entrer", and no festival, person or attendance of the group is shown or fetched.
2. **Given** the code screen, **When** the friend presses the eye button, **Then** the typed code becomes readable and the button now offers to hide it; pressing again hides it.
3. **Given** the code screen, **When** the friend enters a wrong code, **Then** the message "Code incorrect" appears, the field keeps its text for correction, and the calendar stays hidden.
4. **Given** the code screen, **When** the server cannot be reached (no signal, server paused or slow), **Then** a French message explains that the code cannot be checked without a connection, and the friend can try again later.
5. **Given** the server is refusing checks after too many failed tries, **When** the friend enters a code, even the right one, **Then** the screen shows "Trop d'essais, réessaie dans N min" with the minutes left.
6. **Given** the right code, **When** the friend presses "Entrer", **Then** the shared calendar appears with the group's festivals, people and attendance, and the device opens the calendar directly on later visits without asking again.
7. **Given** the browser already held festivals or people from before (local-only use), **When** the device joins for the first time, **Then** that data is kept as a local backup in the browser and the calendar shows only the shared data.
8. **Given** the app is built without the shared-calendar settings, **When** it opens, **Then** there is no code screen and no sync indicator, and the app works exactly as before, on this browser only.

---

### User Story 2 - Everyone sees the same calendar (Priority: P1)

Théo adds a festival on his laptop. Léa, with the app open on her phone, sees it appear within about half a minute, without reloading. She marks "Je viens"; Théo sees her dot. Sam renames a person, recolours a dot, edits a festival's dates or deletes a festival: every device follows. When two friends change the same festival at about the same time, the latest save wins for that festival; when they change different festivals, both changes are kept.

**Why this priority**: This is the reason for the feature: one calendar for the whole group.

**Independent Test**: Two browser contexts (two devices) joined to the same mocked server. Add, edit, move and delete a festival, add and recolour a person, mark and unmark "Je viens" on device A; on device B check each change appears after the next sync (tab focus or the 30-second timer under a controlled clock). Then edit two different festivals at once on A and B and check both edits survive on both.

**Acceptance Scenarios**:

1. **Given** two joined devices with the app open and online, **When** one adds, edits, moves or deletes a festival, **Then** the other shows the change within about 30 seconds, without a reload.
2. **Given** two joined devices, **When** one adds, renames, recolours or deletes a person, **Then** the other shows the change, and the dots of that person follow on every festival.
3. **Given** two joined devices, **When** one marks "Je viens" or "Je ne viens plus", or saves "Qui vient" with several people, **Then** the other shows exactly the same dots.
4. **Given** two devices change the same festival, **When** both changes reach the server, **Then** every device ends up with the one saved last, for that festival only.
5. **Given** two devices change two different festivals (or one a festival and the other a person), **When** both changes reach the server, **Then** every device keeps both changes.
6. **Given** a festival is deleted on one device, **When** the other device syncs, **Then** the festival and its dots disappear there too, and an open card of that festival closes or shows that it no longer exists, as with a deletion from another tab today.
7. **Given** a person who is a device's identity ("Je suis : Léa") is deleted on another device, **When** that device syncs, **Then** its identity is cleared and it shows "Qui es-tu ?".
8. **Given** a friend returns to the app (tab focus) or opens it, **When** it appears, **Then** it fetches the latest changes at once rather than waiting for the timer.
9. **Given** several tabs of the app are open on one device, **When** they sync, **Then** only one tab talks to the server at a time and the others show the same data through the existing tab-to-tab update.

---

### User Story 3 - Keep working without signal (Priority: P1)

On the festival site the signal comes and goes. Léa keeps using the app: she adds a festival, marks "Je viens" and edits a person. Each change shows at once on her phone, and a small indicator says "Hors ligne · 3 modifications en attente". When the signal returns, the changes are sent by themselves and the indicator goes back to synced. Meanwhile Sam, also offline, edited another festival; when both phones are back online, both changes are on every device.

**Why this priority**: The app is used where the network is poor, and the owner listed "unusable without network" and "an edit silently lost when two friends changed different items" as failures even if everything else works.

**Independent Test**: Join a device, switch the mocked server to unreachable, make three changes and check they show at once, survive a reload and are counted in "Hors ligne · 3 modifications en attente". Switch the server back and fire the network-return event: the indicator returns to synced and the mocked server holds the three changes. Repeat with two devices editing different festivals offline and check both changes are kept everywhere.

**Acceptance Scenarios**:

1. **Given** a joined device without network, **When** the friend uses any feature of 001, 002 or 003, **Then** it works as before and each change shows at once and survives a reload.
2. **Given** changes made offline, **When** the friend looks at the header, **Then** the indicator shows "Hors ligne · N modifications en attente" (singular "1 modification en attente"), where N counts the changed items.
3. **Given** waiting changes, **When** the network returns or the app is reopened online, **Then** they are sent without any action, the indicator returns to synced, and other devices receive them.
4. **Given** two devices edited different items while offline, **When** both come back online, **Then** both edits are present on both devices.
5. **Given** a device edited a festival offline that another device deleted meanwhile, **When** it comes back online, **Then** the festival stays deleted everywhere and the offline edit is dropped, without any other change being lost.
6. **Given** the shared database is paused (free plan after a quiet week), **When** a joined device opens the app, **Then** it opens on its local copy and behaves as offline until the database is restored.
7. **Given** the app is online and in sync, **When** the friend looks at the header, **Then** the indicator is a small discreet icon only, with the accessible name "Synchronisé".

---

### User Story 4 - The owner changes the code (Priority: P2)

The owner suspects the code leaked and sets a new one. Every device, at its next sync, goes back to the code screen with a message saying the code has changed. Nothing is lost: the device keeps its local copy and the changes it had not sent yet. When the friend types the new code, the waiting changes are sent and the calendar comes back.

**Why this priority**: It is the only access control the group has; it must be safe to use. It comes after Stories 1 to 3 because it needs them, and code changes are rare.

**Independent Test**: Join a device, go offline and make two changes, then make the mocked server refuse the device (code changed) and bring it back online: the code screen shows "Le code du groupe a changé : entre le nouveau code." and no calendar. Check that the local copy and the two waiting changes are still stored, and a backup was taken before the first fetch under the new code. Enter the new code: the calendar returns and the mocked server receives the two changes.

**Acceptance Scenarios**:

1. **Given** a joined device, **When** the server refuses its access because the code changed, **Then** the device shows the code screen with "Le code du groupe a changé : entre le nouveau code." and hides the calendar.
2. **Given** that device, **When** its storage is inspected, **Then** the local copy and every change not yet sent are still there.
3. **Given** the device was refused, **When** the friend enters the new code, **Then** a backup of the local copy is taken before the first fetch, the waiting changes are sent, and the calendar shows the shared data with those changes.
4. **Given** the owner sets a new code, **When** any device tries to sync with its old access, **Then** it is refused; no old access keeps working.

---

### User Story 5 - The owner sets up the shared calendar and guessing is limited (Priority: P2)

The owner creates the free online database project, pastes the provided setup script, chooses the group code with one command, and copies the project address and public key into the repository settings. The next deployment of the site uses the shared calendar. The database refuses any direct read or write: everything goes through the code check. Someone trying many codes is slowed down and then locked out for a while, even if they eventually type the right one.

**Why this priority**: The owner must be able to do this alone, step by step, since the builder has no access to the owner's accounts. It is P2 because Stories 1 to 4 can be built and tested against a local database and mocked server before the real project exists.

**Independent Test**: Run the setup script on an empty local database, set a code, and check through the public role that tables cannot be read or written directly, that a code shorter than 8 characters is refused, that the right code gives an access, that 5 wrong tries from one client lock that client for 15 minutes even with the right code, that 100 wrong tries in an hour lock every check for 15 minutes, and that setting a new code revokes every access. Follow the setup guide page on a fresh project and check each step leads to a working deployed calendar.

**Acceptance Scenarios**:

1. **Given** the setup guide in the documentation, **When** the owner follows it, **Then** they can create the project, run the setup script, set the code, and configure the build without writing any SQL or code themselves.
2. **Given** a code shorter than 8 characters, **When** the owner tries to set it, **Then** it is refused with a clear error.
3. **Given** the public key of the project, **When** anyone calls the database directly to read or change tables, **Then** it is refused; only the code check and the sync calls with a valid access work.
4. **Given** 5 wrong code tries from one client, **When** that client tries again within the lock, **Then** it is refused, even with the right code, and told how long to wait; the lock doubles on each new lock.
5. **Given** more than about 100 wrong tries in an hour from anywhere, **When** anyone checks a code, **Then** every check is refused for 15 minutes, while devices that already joined keep syncing.
6. **Given** the site is built without the project settings, **When** it is deployed, **Then** it runs on each browser only, as today.

---

### Edge Cases

- **Same person name created offline on two devices** (two "Théo"): both are kept; the existing duplicate-name check still applies to new names on each device; the owner deletes or renames one by hand (design).
- **"Je ne viens plus"** is stored as "not coming" for that pair, so a later "Je viens" or "Je ne viens plus" from another device is ordered by save time like any other change; it never deletes the pair (design).
- **Deleting a festival or a person** also removes their attendance on the server in the same step, so no dot points to a missing item on any device (design).
- **A person or festival re-created with the same name** gets a new id and never revives old attendance (design).
- **Clock skew between devices**: the latest save is decided by each device's clock; accepted for a friends' app; a clock more than 5 minutes ahead of the server is capped to the server clock plus 5 minutes.
- **Change refused because a newer one exists**: the device shows the server's version of that item at once.
- **Pulled data the app cannot read** (for example a festival with an end date before its start, written by a broken client): that item is skipped on the device, everything else is applied.
- **Very long offline period** (days, hundreds of edits): all changes are kept and sent in batches when the network returns; the latest change per item is what is sent.
- **Many tabs open**: one tab syncs at a time; if it is closed, another tab takes over at its next sync trigger.
- **Undo after a drag** ("Annuler" in the move toast) when another device changed the same festival in between: refused with "Impossible d'annuler", as today when another tab changed it.
- **An open festival card or form whose festival changes or disappears through sync**: same behaviour as a change from another tab today.
- **First join with existing local data**: backup `fft:data:backup-<timestamp>` then shared data only; with empty local data, no backup.
- **Storage blocked or data from a newer app version** (read-only mode of feature 001): no sync, the indicator shows "Hors ligne", nothing is overwritten.
- **Phone at 375 px**: the code screen and the indicator fit without horizontal scroll; the offline text may wrap but stays readable.
- **Reduced motion**: the "Synchronisation…" icon does not spin.
- **Server paused or unreachable at first visit** (never joined): the code screen shows the offline message; nothing else is reachable.
- **Code typed with spaces around it**: leading and trailing spaces are removed before checking; spaces inside the code count.
- **Old browser documents (version 1)**: still readable; they are converted on load and saved in the new version on the next change.

## Requirements *(mandatory)*

### Functional Requirements

**Access (Story 1, Story 4)**

- **FR-001**: When the app is built with the shared-calendar settings (project address and public key) and the device holds no valid access, the app MUST show the code screen instead of the calendar, and MUST NOT show or fetch any shared festival, person or attendance before a right code is accepted.
- **FR-002**: The code screen MUST have a title, a "Code du groupe" field hidden by default, an eye button that shows and hides the typed code, and an "Entrer" button; all texts in French and listed in the UI contract.
- **FR-003**: A wrong code MUST show "Code incorrect"; an empty field MUST show "Le code est obligatoire"; a check that cannot reach the server within 10 seconds MUST show the offline message; a refused check during a lockout MUST show "Trop d'essais, réessaie dans N min" with the minutes left, rounded up.
- **FR-004**: A right code MUST give the device an access that is remembered, so the calendar opens directly on later visits. The code itself MUST NOT be stored on the device.
- **FR-005**: At the first join of a device, the local calendar MUST be saved under `fft:data:backup-<timestamp>` when it holds at least one festival or person, and then replaced by the shared calendar (D19). Nothing from the local calendar is sent to the server.
- **FR-006**: When the server refuses a device's access (the code changed), the device MUST show the code screen with "Le code du groupe a changé : entre le nouveau code.", MUST keep its local copy and every change not yet sent, and, once the new code is accepted, MUST take a backup of the local copy before the first fetch, then send the waiting changes.
- **FR-007**: When the app is built without the shared-calendar settings, it MUST behave exactly as before this feature: no code screen, no indicator, no network request, data in this browser only.

**Sharing (Story 2)**

- **FR-008**: Festivals, people and attendance MUST be shared among all joined devices; the identity ("Je suis : …") MUST stay per device and is never shared.
- **FR-009**: A joined, online device with the app visible MUST send its changes and fetch the others' changes on app open, on tab focus, on network return, about 2 seconds after the last local edit, and every 30 seconds.
- **FR-010**: Conflicts MUST be settled per item (one festival, one person, or one person's attendance at one festival): the change with the latest save time wins; a change with the same save time as the stored one does not replace it; changes to different items MUST all be kept.
- **FR-011**: A deleted festival or person MUST stay deleted: a later change of it from any device is refused and the item is removed on that device. Deleting a festival or a person MUST also remove its attendance for every device.
- **FR-012**: "Je ne viens plus" MUST be shared as a "not coming" change for that pair, ordered by save time like any change.
- **FR-013**: When a fetched change deletes the person chosen as this device's identity, the identity MUST be cleared.
- **FR-014**: Only one tab of a device MUST talk to the server at a time; the other tabs MUST show the same data through the existing tab-to-tab update.
- **FR-015**: A fetched item that does not pass the app's validation rules MUST be skipped on the device without blocking the others.
- **FR-016**: When the server refuses a change because a newer one exists, it MUST return its current version and the device MUST show it.

**Offline (Story 3)**

- **FR-017**: Every feature of 001, 002 and 003 MUST keep working without network on a joined device; each local change MUST show at once, survive a reload, and wait in a list of changes to send.
- **FR-018**: The waiting list MUST keep only the latest change per item, MUST survive reloads and browser restarts, and MUST be sent in order once the server is reachable; nothing in it is dropped except a change the server refused.
- **FR-019**: A sync indicator MUST show the device's state in the header: in sync (icon only, accessible name "Synchronisé"), changes waiting while online (icon only, "Synchronisation…"; background fetches do not change it), or offline ("Hors ligne", followed by " · 1 modification en attente" or " · N modifications en attente" when changes wait). It MUST NOT exist when the app is built without the shared-calendar settings.
- **FR-020**: A server that is paused, slow beyond 10 seconds or unreachable MUST be treated as offline; the app MUST stay fully usable on its local copy.
- **FR-021**: While the browser cannot save (read-only mode of feature 001), the device MUST NOT sync and the indicator MUST show offline.

**Server and owner (Story 5)**

- **FR-022**: The shared calendar MUST live in a new, separate project dedicated to this app (D20). Its setup MUST be delivered as a script the owner pastes and runs once, versioned in the repository.
- **FR-023**: The public key MUST NOT allow reading or writing the stored tables directly; the only operations open to it MUST be checking the code, fetching changes with a valid access, and sending changes with a valid access.
- **FR-024**: The group code MUST be stored only as a slow one-way hash; the owner MUST set or change it with one command that refuses codes shorter than 8 characters; changing it MUST revoke every device access.
- **FR-025**: The server MUST limit guessing: per client, 5 failed checks within 15 minutes lock that client for 15 minutes, doubling on each new lock up to 24 hours, reset by a successful check or 24 hours without failure; globally, 100 failed checks within one hour lock every code check for 15 minutes. During a lock even the right code is refused. Joined devices keep syncing during a lock.
- **FR-026**: The fetch of changes MUST use a cursor based on server time so that device clocks never decide what is fetched, and MUST never miss a change saved after the previous fetch.
- **FR-027**: The server MUST cap each save time at its own clock plus 5 minutes.
- **FR-028**: The group code MUST NOT appear in the repository or in the published files; only the project address and public key are built in, from the repository settings. The published files MUST NOT contain a secret or service key.
- **FR-029**: The documentation MUST include an owner setup guide: create the project, run the setup script, set the code, set the repository settings and a local untracked settings file, and change the code later.

**Governance and non-regression**

- **FR-030**: The project principles MUST be amended so that this one online database becomes the single allowed network endpoint; no analytics and no other network call (constitution principle I). The decision MUST be recorded as ADR-0008.
- **FR-031**: The stored browser document MUST move to a new version that carries what sync needs, MUST read version 1 documents, and MUST keep backing up unreadable data rather than overwriting it.
- **FR-032**: All behaviour and end-to-end checks of features 001, 002 and 003 MUST keep passing unchanged in a build without the shared-calendar settings; in a build with them, every story of 001 and 002 MUST still be completable on a joined device, online or offline (SC-003).
- **FR-033**: Tests MUST never call the real online database.

### Key Entities

- **Festival**, **Person**: as in feature 001 (`specs/001-festival-calendar-ui/data-model.md`); each now carries the time of its last save, used to settle conflicts. Shared by all joined devices.
- **Attendance**: the pair (festival, person) as in feature 001; locally only "coming" pairs are shown; on the server each pair is "coming" or "not coming" with the time of its last save.
- **Deletion marker** (server only): a festival or person kept as "deleted" so that no device can bring it back.
- **Group**: the single group of friends; holds the hash of the group code.
- **Device access** (device token in the plan): a random secret the server gives a device after a right code; kept on the device, stored only hashed on the server, revoked when the code changes.
- **Waiting change**: a change made on the device and not yet accepted by the server; the latest one per item.
- **Sync state** (per device): the device access, the fetch cursor, the waiting changes, whether the device has joined before, and the last sync outcome.
- **Failed check record** (server only): failed code checks per client and in total, with the lock times; never readable with the public key.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With two devices online and the app open, a change made on one is visible on the other within 35 seconds in 100 % of trials (30-second cycle plus margin).
- **SC-002**: When two devices edit different items while offline and then reconnect, 100 % of both devices' edits are present on both devices.
- **SC-003**: With no network, 100 % of the user stories of features 001 and 002 can be completed on a joined device, and every change is still present after a reload.
- **SC-004**: Before a right code is entered, 0 shared festivals, people or attendance are shown or requested from the server.
- **SC-005**: A friend with the code joins a new device in under 30 seconds, and the calendar with 50 festivals appears within 5 seconds of pressing "Entrer" on a normal connection.
- **SC-006**: After 5 wrong tries from one client, 100 % of further checks from it within 15 minutes are refused, including the right code.
- **SC-007**: After a code change, 0 old device accesses keep working, and 0 waiting changes or local data are lost on the refused devices.
- **SC-008**: Built without the shared-calendar settings, the app makes 0 network requests after the files are served, and 100 % of the end-to-end checks of features 001, 002 and 003 pass unchanged.
- **SC-009**: With sync running every 30 seconds and 50 festivals and 10 people, scrolling and opening a card still respond in under 1 second (feature 001 SC-004 budget).
- **SC-010**: The published files contain 0 occurrences of the group code or of any secret or service key.
- **SC-011**: The owner completes the setup from the guide alone, without asking the builder, and the deployed site shows the code screen.

## Assumptions

- **Design is binding.** [design.md](./design.md) (owner-approved 2026-11-29) decides approach A (one row per item, access only through database functions that check the code, local copy plus waiting changes, latest save wins per item). Where the design says "Claude's call", the plan records the choice.
- **Online database.** A new Supabase project on the free plan (2 active projects per account; paused after a week of low activity, restored from its dashboard). The owner's other Supabase project is never touched.
- **Static site.** The app stays static files on GitHub Pages. The project address and public (publishable) key are public by nature and built in from repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`. The group code is never built in.
- **Owner steps.** The builder has no access to the owner's Supabase or GitHub settings; the owner runs the setup steps from the guide. Any write the builder would make to GitHub or Supabase is shown to the owner first.
- **Starting empty.** The shared calendar starts empty (D19); existing browser data is test data and stays only as a local backup.
- **No live push.** Other devices see changes at their next sync (about 30 seconds while visible), not instantly; a hidden tab syncs again when it becomes visible.
- **One group.** One group code for the whole app; no accounts, no per-person permissions, no group switch in the interface.
- **Duplicates.** Two people with the same name created offline on two devices are both kept; merging is manual.
- **Clock skew** is accepted for a friends' app, within the 5-minute cap.
- **Client address.** The per-client lockout reads the client address the hosting service forwards with each request; this is best effort, and a shared address (same Wi-Fi) shares its lock.
- **Out of scope.** Accounts, live push updates, uploading existing browser data, automatic duplicate merging, an admin screen to change the code (done in the database's SQL editor), leaving or switching group from the app, end-to-end encryption of the calendar on the server.
