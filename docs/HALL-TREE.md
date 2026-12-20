# Garage hall tree: what the engine found in the starting plan

20 Dec 2026. Ashley brought a photo of a finished hall tree and a written plan (48" × 16" × 84"; edge-glued pine bench, 1x12 top section, 1x4 hook rail, grooved plywood back). Max asked for it to be added to the app to build the next day, now with a table saw. The rules are section E of `RULES.md`. Run against those rules, the written plan has these problems. Each is kept as a test in `src/engine/__tests__/hallTree.test.ts`.

| # | The written plan | What fits | Why |
|---|---|---|---|
| 1 | Cubby shelf cut at 48" | 46 1/2" | It goes between two 3/4" sides on a 48" unit. |
| 2 | Hook rail cut at 48", "screwed into the side walls" | 46 1/2" | Same: it sits between the sides. |
| 3 | Top sides cut at 66" | 65 3/4" | 17 1/2" bench + 66" + 3/4" top board = 84 1/4", and the 84" back would stop 1/4" short. |
| 4 | Top cubbies "about 11 1/4" wide" | 11 1/16" | Four at 11 1/4" plus three dividers is 47 1/4", more than the 46 1/2" between the sides; and they would not line up with the boot cubbies below, which the plan gets right at 11 1/16". |
| 5 | Two 48" panels give the five 16" bench ends and dividers | Only four fit | Three 16" pieces and two saw cuts need 48 1/4". The app buys one 48" and two 72" panels for the whole bench, the same total length as the plan's four 48" panels, with room for the saw. |
| 6 | Back panel 48" wide | 47 7/8" | The paneling the plan links to is 47 7/8" × 95 7/8", not 48" × 96". The back is set 1/16" in from each end, which also hides its edge. |
| 7 | Seat flush with the back and "a ~3/4" lip at the front" | Rip the bench pieces to 15 1/4" | A 16" seat on 16" ends has no lip. With the table saw, the bottom, ends and dividers are ripped 3/4" narrower. |
| 8 | Top section held to the bench only by the thin back | Pocket screws into the seat | An 84" unit needs its two halves joined; the paneling alone is 5/16" thick. |
| 9 | Seat screwed down through its top | Pocket screws from below | No screw heads where people sit. |
| 10 | Every piece stained and sealed before building | Build with glue, then finish | Glue does not hold on polyurethane. The back is still painted flat, before it goes on. |

Not a mistake, but worth knowing: some 16" edge-glued panels at the store measure 15 1/4" wide and 5/8" thick. The app marks panel width and thickness "Check before you cut", and every size follows whatever she types on the Cutting screen.
