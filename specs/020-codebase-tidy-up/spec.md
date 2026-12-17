# Feature Specification: Whole-codebase tidy-up

**Feature Branch**: `020-codebase-tidy-up`

**Created**: 2026-12-17

**Status**: Draft

**Input**: Owner wish (backlog item 11, 2026-12-14): "comme il y a eu beaucoup de features développées en parallèle, il faut faire un tour dans le code pour vérifier que tout est bien rangé et documenté partout afin que l'architecture du code soit vraiment bien faite et qu'il n'y ait pas de code mort ou dupliqué". Owner decisions 2026-12-17: full restructure (option C); "make sure you have full project documentation for AI harness"; "multiple steps for searching each change and modifying and verifying the output result is nearly the same as it was".

## Context

Ten features (009 to 019) landed in a few days, several in parallel. Five read-only audits of `main` (6bba543) on 2026-12-17 found the project healthy on its hard rules (no layer violation, no hard-coded colour, no `any`, no unused file, no commented-out code) but with accumulated disorder: one storage module doing several jobs, features importing each other's internals in loops, 13 source files over 400 lines, helpers and constants copied between scenes and between test files, comments full of task numbers, stale documentation pages, and agent documentation with gaps. The audit reports are the inventory this feature works from; they are recorded in `research.md` at planning time.

This feature changes how the project is arranged and documented. It changes nothing a person using the app can see, and nothing that is stored.

## User Scenarios & Testing *(mandatory)*

The "users" of this feature are the people and AI agents who work on the project, and the friends who use the app and must notice nothing.

### User Story 1 - The app is the same before and after (Priority: P1)

A friend opens the calendar after the tidy-up. Every screen, every scene, every stored festival, person and outfit looks and behaves as it did before. The app is as fast and as small to download as before.

**Why this priority**: this is the condition for everything else. A tidy-up that changes behaviour is a failure even if the code is cleaner.

**Independent Test**: record a baseline on `main` before any change (screen captures, scene captures, performance numbers, download size, test counts); after each step, record the same and compare.

**Acceptance Scenarios**:

1. **Given** the baseline recorded on `main` before any change, **When** any step of the tidy-up is finished, **Then** every screen capture and scene capture matches the baseline with no visible difference, at desktop (1280×800) and phone (375×812) sizes.
2. **Given** data stored by the app before the tidy-up (including old stored versions), **When** the app opens after the tidy-up, **Then** the data is read the same way, the stored version number is unchanged, and nothing is rewritten that was not rewritten before.
3. **Given** the baseline performance numbers and download size, **When** the tidy-up is finished, **Then** load time, scene smoothness and download size are not worse than the baseline beyond the stated margin (SC-003).
4. **Given** two devices syncing through the group code, **When** the tidy-up is finished, **Then** sync, offline use and installation behave as before.

---

### User Story 2 - Each change is searched, made, then verified (Priority: P1)

The person or agent doing the tidy-up works in small steps. For each step they first find every place the change touches, then make the change, then prove the result is the same as before. A step that cannot be proven the same is not merged.

**Why this priority**: it is the owner's stated way of working for this feature, and it is what makes story 1 achievable on a change this wide.

**Independent Test**: pick any merged step and read its record: it shows what was searched, what was changed and the verification evidence.

**Acceptance Scenarios**:

1. **Given** a planned step, **When** work on it starts, **Then** a search lists every file, test and document the step touches before any edit is made.
2. **Given** a finished step, **When** it is proposed for merge, **Then** it carries its evidence: the checks that ran, and for anything touching a screen or a scene, the before/after comparison.
3. **Given** a step whose comparison shows a difference, **When** the difference is not explained and accepted as invisible, **Then** the step is corrected or dropped, and the rest of the tidy-up goes on without it.
4. **Given** a merged step later found to cause a problem, **When** it is reverted, **Then** the other steps still stand on their own.

---

### User Story 3 - A newcomer finds each thing in one obvious place (Priority: P2)

A developer or agent opens the source tree. Each module does one job, features do not reach into each other's internals, no file is too long to read in one sitting, and shared helpers exist once.

**Why this priority**: this is the owner's original wish (well arranged, no duplicated code). It comes after the safety stories because it is the part that carries risk.

**Independent Test**: run the structure checks (file sizes, import directions, duplicate and dead-code audits) on the finished tree.

**Acceptance Scenarios**:

1. **Given** the storage module, **When** the tidy-up is finished, **Then** its jobs (data transforms, reading and backing up stored data, the live store, the screen-side hook) live in separate modules, the storage side no longer depends on the UI library, and one module remains the only place that reads and writes stored data.
2. **Given** the feature folders, **When** their imports are mapped, **Then** there is no loop between features, and a feature uses another only through what that feature declares as shared.
3. **Given** the scene code, **When** the tidy-up is finished, **Then** the drawing engine and the scenes are separate from the screen-side overlay that places them on the calendar.
4. **Given** any source file, **When** its length is measured, **Then** it is 400 lines or fewer, or it is listed with a written reason for the exception.
5. **Given** a helper or formula that existed in several copies with the same result, **When** the tidy-up is finished, **Then** it exists once and the copies use it.
6. **Given** values that differ between scenes on purpose (how long a wave lasts, which acts use two hands), **When** the tidy-up is finished, **Then** they still differ: no scene moves differently.

---

### User Story 4 - No dead weight (Priority: P2)

Code that nothing uses is gone. Things marked as shared that are used in one place only are no longer marked as shared.

**Why this priority**: the owner asked for no dead code; the audit found little, so it is quick and low risk.

**Independent Test**: rerun the dead-code audit on the finished tree.

**Acceptance Scenarios**:

1. **Given** the dead-code audit, **When** it is rerun at the end, **Then** it reports no unused shared symbol, no unused file, no unused test helper and no unused dependency.
2. **Given** production code that only its own tests use, **When** the tidy-up is finished, **Then** each such piece has been either removed together with its tests or kept with a stated reason.

---

### User Story 5 - Comments say why, briefly (Priority: P3)

A reader of any source file sees a one or two line purpose at the top when the purpose is not obvious, and short comments that explain a decision or an invariant. Comments no longer cite task or requirement numbers that mean nothing without the spec open.

**Why this priority**: improves reading everywhere but changes no code path.

**Independent Test**: search the source for task and requirement number patterns and for long header comments.

**Acceptance Scenarios**:

1. **Given** the source tree, **When** it is searched for task, requirement and research numbers in comments, **Then** none remain, and the reason each comment gave is still there in plain words.
2. **Given** a module whose purpose is not obvious from its name, **When** it is opened, **Then** it starts with a purpose comment of one or two lines.

---

### User Story 6 - The documentation tells the truth (Priority: P2)

A reader of the book, the contracts, the README or a scene description finds statements that match the code as it is after the restructure.

**Why this priority**: the restructure moves files; documentation that still shows the old layout would be worse than today.

**Independent Test**: rerun the documentation audit; check every path, name, count and command in the documentation against the tree.

**Acceptance Scenarios**:

1. **Given** every documentation page, **When** its paths, names, counts and commands are checked against the code, **Then** each one matches (the 15 mismatches of the 2026-12-17 audit are fixed, and none was added by the restructure).
2. **Given** the list of implemented features in the book, **When** it is read, **Then** it lists every feature from 001 to 020 with its true status.
3. **Given** the storage contract and data model named as sources of truth, **When** they are read, **Then** they describe the stored version the code uses today.
4. **Given** a merged feature, **When** its plan or task list is read, **Then** no step is left unticked without a reason.

---

### User Story 7 - An AI agent arriving cold can work anywhere (Priority: P2)

An agent with no memory of the project is asked to work in any area: add a scene, add an outfit item, change the stored format, add a database migration, fix a calendar bug. From the agent documentation alone it finds what the area is for, its rules, how to run and test it, which files to start from, and the steps of the recurring procedures.

**Why this priority**: the owner asked for full project documentation for the AI harness; most of the project is built by agents.

**Independent Test**: give a fresh agent, with no other context, one task per area and ask it to state where it would start, the rules that apply and the checks to run, citing the documentation; compare with the truth.

**Acceptance Scenarios**:

1. **Given** each area of the repository, **When** an agent looks for its entry point, **Then** the agent documentation gives the purpose, the rules, the commands and the start files of that area, either directly or by one link.
2. **Given** the recurring procedures (add a scene; add an outfit item or a picker row; change the stored format; add a database migration; run the spec cycle in this project), **When** an agent looks for each, **Then** it finds a written step list.
3. **Given** a rule stated in several agent documents, **When** the copies are compared, **Then** they agree, or one document holds the rule and the others point to it.
4. **Given** the test rules document, **When** it is opened, **Then** it holds rules only; inventories and per-feature lists live in the book.
5. **Given** every path, command and skill named in the agent documentation, **When** checked, **Then** each exists and works as described.

---

### Edge Cases

- A step's captures differ from the baseline by a few pixels because scene drawing is not perfectly repeatable: the baseline must first measure this natural variation, and the comparison must tell it apart from a real change.
- A copy that looks identical but is not (a slightly different curve, an extra compared field): it is not merged unless the results are proven equal for every case that is used.
- A file over 400 lines that has one job and would be harder to read once split: it is kept and listed as an exception with its reason.
- Production code used only by tests that guards a rule (a test seam): it is kept, with its reason.
- A moved module that tests, the quick-run file links, the bundle check or the documentation refer to by path: the search step must find all of them.
- The lazy-loading boundary between the code screen and the calendar screen: the restructure must not pull calendar or scene code into the first download.
- Work in flight on another branch while files move: the tidy-up runs when no other feature is open, and each step is short-lived.
- A test that is a proven duplicate of another: it may be removed; any other test stays.
- Generated UI components: not touched.

## Requirements *(mandatory)*

### Functional Requirements

**Safety and method**

- **FR-001**: The tidy-up MUST NOT change anything a person using the app can see or do, in any screen, scene, size or state.
- **FR-002**: The tidy-up MUST NOT change the stored data format, its version number, how old stored data is read, or what is sent to and received from the sync backend.
- **FR-003**: Before any change, a baseline MUST be recorded on `main`: captures of every screen and state covered by the project's capture run, captures of every scene, performance numbers, download size, and the count of tests per suite. The baseline MUST also record how much scene captures vary between two runs with no change.
- **FR-004**: The work MUST be cut into steps that can each be verified, merged and reverted alone.
- **FR-005**: Each step MUST follow three phases in order: search (list every code, test and documentation place the step touches), modify, verify.
- **FR-006**: Verification of each step MUST include the project's commit gate, and, for any step touching screens or scenes, a before/after comparison of captures at desktop and phone sizes; for steps touching scene drawing or the download, a before/after measure of performance and size.
- **FR-007**: A step whose verification shows an unexplained difference MUST NOT be merged.
- **FR-008**: Scene picture quality MUST NOT be lowered at any point (project rule).
- **FR-009**: No test may be removed unless it is proven to duplicate another, or it tests code removed as dead; the number of behaviours covered MUST NOT go down.
- **FR-010**: The full gate (all test suites, build, performance check, offline-install check, CI) MUST pass before the feature is declared done.

**Structure**

- **FR-011**: The storage module MUST be split by job; reading and writing stored data MUST remain in exactly one module; the storage side MUST NOT depend on the UI library.
- **FR-012**: There MUST be no import loop between feature folders; pieces shared by several features MUST live in a neutral place or be declared as a feature's shared surface.
- **FR-013**: The scene drawing engine and the scenes MUST be separated from the screen-side overlay and hooks.
- **FR-014**: Every source file MUST be 400 lines or fewer after the tidy-up, each split following responsibilities; exceptions MUST be listed with a reason. Generated UI components are out of scope.
- **FR-015**: Named functions nested inside other functions MUST become module-level functions where that does not change behaviour.
- **FR-016**: File names of the same kind (hooks, utilities, components) MUST follow one convention each.
- **FR-017**: The layer rules that hold today (domain and sync layers free of UI and storage access, one storage reader/writer, no hard-coded colour in features) MUST still hold, and SHOULD be checked automatically so that later features cannot break them unnoticed.

**Dead code and duplicates**

- **FR-018**: Shared symbols that nothing uses MUST be removed; symbols used only inside their own file MUST no longer be marked as shared.
- **FR-019**: Production code used only by tests MUST be decided case by case: removed with its tests, or kept with a stated reason.
- **FR-020**: Unused test helpers and unused dependencies MUST be removed.
- **FR-021**: Helpers and formulas that exist in several copies with the same result (motion maths, the goodbye timing formula, camera-side, colour parsing, cast comparison) MUST exist once.
- **FR-022**: Values that differ between scenes MUST be kept as they are unless proven identical; no scene's motion or timing may change.
- **FR-023**: Test helpers repeated across test files (opening a card, the picker, the people screen, the group server, builders, colour distance) MUST exist once in the shared test support.
- **FR-024**: Waits for the first calendar bar after a page load MUST use the shared readiness helper wherever it is the same wait (backlog item 17).
- **FR-025**: Type-escape casts in tests MUST be replaced by proper types or carry a reason.

**Comments**

- **FR-026**: Comments MUST NOT cite task, requirement or research numbers; the reason each comment gives MUST be kept in plain words.
- **FR-027**: Every module whose purpose is not obvious MUST start with a purpose comment of one or two lines; header comments MUST follow the project's one-to-two line rule.

**Documentation**

- **FR-028**: Every path, name, count and command in the book, the contracts, the README and the scene descriptions MUST match the code after the restructure.
- **FR-029**: The book's list of implemented features MUST cover 001 to 020; the storage contract and data model MUST describe the current stored version.
- **FR-030**: The architecture pages MUST describe the new layout in the same change that creates it.
- **FR-031**: Unticked steps in the plans of merged features MUST be ticked or explained.

**AI harness documentation**

- **FR-032**: Every area of the repository MUST have an agent-facing entry point: purpose, rules, how to run and test, start files.
- **FR-033**: Areas whose rules are scattered over several documents (at least the scenes and the database folder) MUST get a scoped agent guide that gathers or links them.
- **FR-034**: Step lists MUST exist for: adding a scene; adding an outfit item or a picker row; changing the stored format; adding a database migration; running the spec cycle in this project (numbering, expected artefacts).
- **FR-035**: The root agent guide MUST list every source area and every command, state the language policy, and state the same gates as the constitution and the pull-request template.
- **FR-036**: A rule MUST have one home; other documents point to it. Contradictory copies (capture sizes, gates, the busy dev-server port) MUST be reconciled.
- **FR-037**: The test rules document MUST keep rules only; its inventories and per-feature lists MUST move to the book.
- **FR-038**: The links that keep Claude and Codex on the same documents (`CLAUDE.md`, `.claude/skills`) MUST be kept; stale agent leftovers (old spec pointer, abandoned working copy) MUST be removed.

### Key Entities

- **Baseline**: the record of the app before the tidy-up (captures, scene captures and their natural variation, performance numbers, download size, test counts), against which every step is compared.
- **Step**: one unit of tidy-up work with its search list, its change and its verification evidence; mergeable and revertible alone.
- **Exception list**: files kept over 400 lines and test-only code kept, each with its reason.
- **Audit**: the five read-only checks (dead code, duplicates, layout, docs versus code, agent documentation) run at the start and rerun at the end.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100 % of the baseline screen captures and scene captures match after the tidy-up, with differences no larger than the natural variation measured in the baseline, at 1280×800 and 375×812.
- **SC-002**: Data stored before the tidy-up, in every stored version the app supports, opens with identical content after it; the stored version number is unchanged.
- **SC-003**: Load time, scene smoothness and download size are within 5 % of the baseline, or better; the project's existing performance budget still passes.
- **SC-004**: Every test suite, the build, the performance check, the offline-install check and CI pass; the number of behaviours covered by tests is not lower than the baseline.
- **SC-005**: No source file is over 400 lines outside the exception list, and the exception list has 5 entries or fewer.
- **SC-006**: The feature import map shows zero loops.
- **SC-007**: The rerun dead-code and duplicate audits report zero items outside the exception list.
- **SC-008**: Zero task, requirement or research numbers remain in source comments.
- **SC-009**: The rerun documentation audit finds zero mismatches between documentation and code.
- **SC-010**: A fresh agent, given one task in each of the areas and each of the five procedures of FR-034, names the right start files, rules and checks from the agent documentation alone in every case.
- **SC-011**: Every merged step carries its search list and verification evidence, and each can be reverted without breaking the others.

## Assumptions

- "Nearly the same" (owner's words) means: no difference a person can see, and pixel differences no larger than what two unchanged runs already produce. Behaviour and stored data are exactly the same.
- The 5 % margin of SC-003 covers measurement noise on the same machine; a real regression inside the margin is still investigated.
- Dead production code is removed together with the tests that only exercised it; this is not counted as losing coverage (FR-009).
- The 400-line limit is a guide to find files doing several jobs; a long file with one job may be an exception (SC-005 caps the list).
- No other feature is open while files move; the tidy-up is delivered as a series of short-lived steps, each merged before the next conflicts.
- The audits of 2026-12-17 are the starting inventory; the search phase of each step may find more, which is in scope if it is the same kind of problem.
- No dependency is upgraded, no feature is added, no label or test id changes.
- The constitution's principles are unchanged; if a gate wording is reconciled, the constitution stays the reference.
- Documentation stays in the mdBook; scoped agent guides and scene descriptions are the only documents living beside the code.
