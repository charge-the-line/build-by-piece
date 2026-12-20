# Build by Piece

A web app that turns three measurements into a complete, validated woodworking plan: shopping list, cut list, per-sheet cutting diagrams, and illustrated assembly steps. The first user is a visual beginner who wants professional results without jargon or maths. The first project is a bathroom vanity; the same engine must later handle other cabinets and a full kitchen.

Full background: `PHASE-0-BRIEF.md`.

## Core rules

### 1. Every dimension comes from code, never from AI-generated text or images.

This outranks everything else.

- No dimension is hand-typed into a drawing, a step, a template or a component. Drawings are SVG generated from the part list.
- The only hand-written numbers are the user's inputs (in a design), material and hardware data (`src/engine/defaults/catalog.ts`), and defaults (`src/engine/defaults/vanity.ts`). Worked examples in `docs/` are for human review and are never read by the app.
- If a number is needed and no rule produces it, add a rule to `docs/RULES.md` first, then code it.

### 2. Never ask for a measurement the app can decide itself.

From Ashley, the first user.

- The user enters **overall width, depth and height**. The app builds the whole plan from those three.
- Every other value is a **visible default she can change**: shown with its value and a one-line reason, never required. A design file stores only the three numbers and whatever she changed (`VanityDesign.overrides`).
- Before adding any new input, ask whether a rule or a default could decide it. If so, it is a default.
- The app shows a picture of exactly what each of the three numbers includes (rule G2): width is the full cabinet end to end; depth is wall to the front of the face frame; height is the box without the platform or top.
- A default that stands in for something real (plywood thickness) is flagged `checkAt: 'cutting'`, and the app prompts her to check it at that step, not up front.
- Choices such as "which ends touch a wall" are choices with defaults, not required questions.

## Current status

**Phase 11 is built and waiting for Max's review. Ashley's kitchen (from a photo) is an L with a window over the sink, a range with a microwave over it, and an island. Still missing for it: an island, a cabinet over the range, and her real sizes. Each new piece needs a rules proposal that Max approves before any code.**

A project is now either one cabinet or a run: several base cabinets and appliance spaces along one wall, sized by the app from the run's length, with one platform per stretch, shared cutting diagrams and one shopping list (section R of the rules). The app adds a row of upper cabinets above it (section W): the same widths as what is underneath, nothing over a sink, range or fridge unless she changes it, hung 18" above the countertop from one ledge after the base cabinets are in. The run is tested against a made-up 120" wall.

A run can have a second wall meeting it at a corner (section N). The app adds a corner base cabinet to the first wall, with part of its box hidden behind a blind panel; the second wall starts in front of it after a 3 1/2" oak gap strip; uppers turn the corner the same way. Both walls are placed in one room and share the cutting diagrams, lists and build. Tested against a made-up kitchen shaped like Ashley's (150" and 126" walls).

A new "Kitchen with a corner" starts as `photoKitchen`: the layout seen in Max's photo of Ashley's kitchen, with both wall lengths guessed from that photo at Max's request. Those two lengths are the only numbers ever taken from an image; they are inputs, not part sizes, they are marked "check before you cut" with a note saying so, and they stay marked until she types the measured length. Do not take any other number from a photo.

**Hall tree (20 Dec, section E):** a bench with boot cubbies, a hook rail and a cubby shelf with a painted grooved back, from Ashley's photo and written plan for the garage. Max asked for it directly, to build the next day, so its rules went into `RULES.md` with the code rather than through a proposal first; review them like a phase. It is its own project type (`HallTreeDesign`, `src/engine/hallTree.ts`) and reuses the Parts, Cutting, Shop, Build and Choices screens. It is the first project that rips boards (rule C8) and the first to pick board lengths for the least wood (C9); both are off for cabinets. What the engine found wrong in the starting plan is in `docs/HALL-TREE.md`, kept as tests.

As single cabinets the app plans five: the bathroom vanity, and a kitchen base cabinet, drawer base, sink base and upper cabinet (section K of the rules). All are tested against made-up standard sizes; there are no real kitchen measurements yet.

Ashley asked for a much larger, picture-first product; her feedback and Max's decisions are recorded in `docs/OPEN-QUESTIONS.md`, with what is still to do. Her rule for every screen: **more pictures, fewer words.** On construction screens aim for one or two short sentences per step, with anything longer behind "More detail".

She ticks her tools on the Choices screen (defaults are her own list). The plan picks the method for each job from those ticks, lists "Tools for this plan" with the exact bits and safety gear, and never blocks on a missing tool: it says what to buy or borrow.

The engine builds a full plan from three numbers: openings, cut list, cutting diagrams, shopping list, hardware, validation, a 3D position for every piece, and assembly steps. The app has six screens: Size, Choices, Parts, Cutting, Shop, Build, plus a projects panel opened from the header. She can change the door and drawer layout on the Size screen, tap a part to see its trade term, and print the whole plan.

Test cases: vanity 01, 60" wide × 21" deep × 30" high, left end on a wall, right end exposed; and the five kitchen fixtures in `fixtures/kitchen.ts`. The earlier AI mock-up survives only as a fixture of known errors.

Known limits: front styles (flat or framed) cannot be changed in the app; screws are counted but glue, nails and finish are not; the door and drawer layout can only be changed for the vanity; a kitchen is one wall or two meeting at one corner (no third wall, no island; nothing over a fridge or range but an empty space or a full upper); the first upper on the second wall of a corner is 12" wider than the cabinet under it and is refused over 48"; the ledge step pictures the mounting strips, not the ledge; a whole room and other project types show as "Not yet". Everything under "Later" needs its rules agreed with Max first, as in Phase 0.

| Phase | What | Status |
|---|---|---|
| 0 | Scaffold, rules, data model, fixture, test list | Done |
| 1 | Engine and vanity: questionnaire, validation, cut list, shopping list | Done |
| 2 | Cutting diagrams: kerf, grain, cut order, offcuts | Done |
| 3 | Assembly steps, checklists, print to PDF | Done |
| 4 | Finish v1: layout editor, glossary, supplies list | Done |
| 5 | Tool inventory driving the method | Done |
| 6 | Picture-first Build screen: small steps, arrows, glue, screws, tool pictures | Done |
| 7 | Cutting tick-off and sizes; picture shopping lists; three approaches; multiple projects | Done |
| 8 | Kitchen cabinets: base, drawer base, sink base, upper (one at a time) | Done |
| 9 | A run of cabinets along one wall: shared widths, platform, shopping and cutting | Done |
| 10 | Upper cabinets over a run | Done |
| 11 | A corner: two walls meeting | Done, in review |
| E | Hall tree (Max's direct request, rules and code together) | Done, in review |
| Later | An island, a cabinet over the range, a room (rules first); prices, 3D and AI undecided | Not started |

Update this section at the end of every phase.

## Architecture

```
src/engine/      Pure TypeScript. Design + defaults + catalog in; parts, diagrams, materials, hardware, positions, issues, steps out.
  types.ts         The data model.
  units.ts         Parsing typed lengths to ticks and printing tape-measure text. The only unit conversion.
  derive.ts        Values that remember their source; builds each part's "how this was worked out".
  resolve.ts       Lays the user's changes over the defaults and reads every value, with its label and status.
  layout.ts        Sizes and places every opening; the "does not add up" checks (rules L1-L5).
  vanity.ts        The construction rules for every cabinet kind: one block per rule in docs/RULES.md. Also places every piece in 3D (rule A0).
  methods.ts       Chooses a method for each job from the tools ticked, and lists the tools a plan needs (rules T1-T8).
  geometry.ts      Where pieces meet (glue faces) and where screws go along a joint (rule J4).
  assembly.ts      The small assembly steps: pieces and the way each arrives, glue, screws, tools, hardware (section A).
  cutting.ts       Cutting diagrams (rules C1-C6); the shopping list is the diagrams, counted.
  generatePlan.ts  The engine's entry point for one cabinet.
  hallTree.ts      The entry point for a hall tree: its own rules (section E), positions, steps, tools; uses cutting.ts with ripping and least-wood lengths.
  run.ts           The entry point for a run: shares the length out, plans each cabinet, adds the run's platform, cutting and steps (section R), and the row of uppers above it (section W). With a corner it plans each wall, then puts both in one room (section N).
  colorRoles.ts    The fixed instructional colours (data).
  defaults/        Every value the app decides: vanity.ts (options, layouts), cabinets.ts (cabinet kinds, starting sizes, proposed layouts), run.ts (appliance spaces, width limits, the upper row, the corner, the test wall and test kitchen), catalog.ts (materials, hardware, supplies), tools.ts (tool list, default ticks, safety gear).
  fixtures/        vanity-01.ts and kitchen.ts are the test cases (a kind and three numbers each). mockup-errors.ts holds the old mock-up's mistakes.
  __tests__/       Vitest tests. The expected sizes are the worked example in docs/RULES.md.
src/app/         React UI: Size (or Run, for a run), Choices, Parts, Cutting, Shop and Build screens. Imports from the engine; never the reverse.
  steps/           Step pictures (drawn from the engine's positions), tool icons, and the written step templates.
  PrintPlan.tsx    The whole plan on paper; built only when Print is pressed.
  LayoutEditor.tsx Doors and drawers by space; sizes stay with the rules (rule L0a).
  project.ts       Every project on this device and which is open; ticks for bought, cut and built are saved with each.
  progress.ts      The keys for those ticks, and the counts.
  glossary.ts      Plain words and their trade terms.
                 The UI does no arithmetic on dimensions and prints lengths only through `fmt` (src/app/format.ts).
docs/RULES.md    Construction rules with formulas. The engine implements exactly these.
docs/OPEN-QUESTIONS.md   Decisions waiting on Max, and the record of what he decided.
docs/TOOLS-PROPOSAL.md   The approved tool-inventory proposal: what changed on approval, and Max's answers.
docs/CABINETS-PROPOSAL.md   The approved kitchen cabinets proposal (stage 1 built).
docs/RUN-PROPOSAL.md   The approved proposal for a run of cabinets along a wall (built).
docs/UPPERS-PROPOSAL.md   The approved proposal for upper cabinets over a run (built).
docs/CORNERS-PROPOSAL.md   The approved proposal for a corner (built).
docs/HALL-TREE.md   What the engine found wrong in the hall tree plan Ashley started from.
public/          Web app manifest and icons.
```

Engine rules:

- `src/engine/` has no UI, DOM or network imports. `architecture.test.ts` enforces this.
- **No floating-point lengths.** Lengths are whole `Ticks`: 4,064 per inch, 127 per 1/32", 160 per mm (rule U1). Rounding happens once, when printing, to a tape mark (1/16", optionally 1/32", or 1 mm).
- Inputs are kept as typed (`Measurement.entered`) and parsed by the engine. Fractional inches, decimal inches and millimetres are accepted.
- Every value has a status (`confirmed` or `assumed`) and an origin (`user` or `appDefault`). Plans show three labels: You entered, App's choice, Check before you cut (rule G3).
- Every part has a stable ID (P01, P02, ... for one cabinet; C01-01 for a base cabinet in a run, U01-01 for an upper; R-01 for a run's platform and toe kick), plain-English name, colour role, material, thickness, length, width, grain, quantity, and a derivation (rule number, formula, inputs).
- Material and hardware sizes are data: nominal versus actual lumber, sheet sizes, slide clearances and lengths. Plywood thickness defaults to the standard sheet and is checked at the cutting step.
- Tools are data (`src/engine/defaults/tools.ts`) and ticks are choices with defaults. A method that changes a size is a rule with its own formulas (D5, D9, D10). Solid-wood parts default to boards as sold whatever the tools (rules M5, T3).
- A missing tool never blocks a plan; it becomes a "buy or borrow" line (rule T2).
- Validation returns structured issues: severity, parts, explanation, suggested fix. Any error blocks plan generation.
- With a corner, `plan.placements` is the whole room as seen facing the first wall, and `plan.run.second.placements` is the same room facing the second wall. Steps and openings of the second wall carry `wall: 2`.
- Every rule in the engine cites its number in `docs/RULES.md`. Change the document and the code together.
- No AI calls, no accounts, no backend (reconfirmed 27 Nov; revisit with the room planner). Explanations are written templates filled with the user's numbers. Projects save on the device, with export and import of a project file.
- Colour roles are fixed everywhere: blue left side, green right side, yellow bottom, purple back, orange platform and toe kick, red dividers, teal face frame, pink doors, light blue drawer fronts (and fixed sink panels), grey support pieces, white (dark outline) drawer boxes, brown top panel on wall cabinets; shelves are red like dividers. In step pictures, lime marks glue and black dots mark screws; no part uses those. Never rely on colour alone; always show the part ID.

## Working rules

- Max is new to the command line and git and often works from his phone. Anything he must do himself gets numbered, copy-and-paste steps.
- The app is used in a garage on a phone or tablet: large tap targets, large type, high contrast, one-handed.
- More pictures, fewer words. A picture, part numbers and sizes first; one or two short sentences; detail on request.
- Beginner mode is the default. Plain words first ("vertical frame piece"), trade term in a tap-to-explain glossary ("stile").
- Consistent formatting: proper fractions for inches, commas in numbers of 1,000 or more, dollars as $1,234.56.
- Synthetic or placeholder data only. Never connect to an outside account or service.
- Small commits with clear messages. Run the tests before every commit.
- Each phase ends with a stop for Max's review.

## Commands

```bash
npm install        # once
npm run dev        # local preview
npm test           # run the tests
npm run build      # type-check and build into dist/
```

Pushing to `main` runs the tests, builds, and deploys to GitHub Pages (`.github/workflows/deploy.yml`). Other branches run tests and build only.
