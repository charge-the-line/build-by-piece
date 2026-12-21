/**
 * The hall tree: a bench with boot cubbies, a hook rail and a row of cubbies
 * on top, with a painted grooved back (docs/RULES.md, section E).
 *
 * Width, depth and height go in; every part, cut, list and step comes out.
 * One block per rule, each citing its number. Pure TypeScript.
 */
import { cutDiagrams, shoppingList } from './cutting';
import { hallTreeDefaults } from './defaults/hallTree';
import { handTools, safetyGear, toolList, toolName } from './defaults/tools';
import { derive, deriveByRule, needsCheck, statusOf, sum, type Val } from './derive';
import { contact, screwsAlong } from './geometry';
import { layOver } from './resolve';
import type {
  Choice,
  ColorRole,
  Derivation,
  GrainDirection,
  HallTreeDesign,
  HallTreeOptions,
  HardwareLine,
  Joint,
  MaterialCatalog,
  Measurement,
  Part,
  PartId,
  Patch,
  PieceRef,
  Placement,
  PlanMethods,
  PlanResult,
  PlanTool,
  Point3,
  ResolvedInput,
  Stock,
  Step,
  StepChapter,
  StepFastener,
  StepHardware,
  StepPiece,
  ToolId,
  ValidationIssue,
} from './types';
import { asTicks, formatLength, parseLength, TICKS_PER_INCH } from './units';
import { lengthOf } from './vanity';

const inch = (n: number) => asTicks(Math.round(n * TICKS_PER_INCH));

const blockedPlan = (inputs: readonly ResolvedInput[], issues: readonly ValidationIssue[]): PlanResult => ({
  inputs,
  issues,
  canGeneratePlan: false,
  openings: [],
  parts: [],
  cutDiagrams: [],
  materials: [],
  hardware: [],
  tools: [],
  supplies: [],
  placements: [],
  steps: [],
});

export function generateHallTree(design: HallTreeDesign, defaults: HallTreeOptions = hallTreeDefaults, catalog: MaterialCatalog): PlanResult {
  const o = layOver(defaults, design.overrides);
  const inputs = new Map<string, ResolvedInput>();
  const issues: ValidationIssue[] = [];

  // --- E1, G1: every value, with its label and where it came from ----------
  const length = (m: Measurement, path: string, label: string): Val => {
    const parsed = parseLength(m.entered, m.unit);
    if (!parsed.ok) {
      issues.push({
        code: 'INPUT_NOT_USABLE',
        ruleId: 'U2',
        severity: 'error',
        partIds: [],
        inputPaths: [path],
        explanation: `${label}: "${m.entered}" cannot be used. ${parsed.reason}`,
        suggestedFix: 'Type a length that is on a tape measure.',
      });
    }
    const value = parsed.ok ? parsed.ticks : asTicks(0);
    inputs.set(path, { path, label, value, status: m.status, origin: m.origin, ...(m.checkAt ? { checkAt: m.checkAt } : {}), ...(m.note ? { note: m.note } : {}) });
    return { label, value, status: m.status, origin: m.origin, source: path, ...(m.checkAt ? { checkAt: m.checkAt } : {}) };
  };
  const choice = <T extends string | number | boolean>(c: Choice<T>, path: string, label: string): T => {
    inputs.set(path, { path, label, value: c.value, status: c.status, origin: c.origin, ...(c.note ? { note: c.note } : {}) });
    return c.value;
  };

  const W = length(design.width, 'width', 'overall width');
  const D = length(design.depth, 'depth', 'bench depth');
  const H = length(design.height, 'height', 'overall height');
  const approach = choice(o.approach, 'approach', 'how the plan chooses its methods');
  const has = Object.fromEntries(toolList.map((t) => [t.id, choice(o.tools[t.id], `tools.${t.id}`, t.name)])) as Record<ToolId, boolean>;
  const S = length(o.seatHeight, 'seatHeight', 'seat height');
  const C = length(o.cubbyHeight, 'cubbyHeight', 'height inside the top cubbies');
  const R = length(o.railAboveSeat, 'railAboveSeat', 'seat to the bottom of the hook rail');
  const setIn = length(o.backSetIn, 'backSetIn', 'back panel set in from each end');
  const kerf = length(o.kerf, 'kerf', 'saw blade width');
  const keepFrom = length(o.keepOffcutsFrom, 'keepOffcutsFrom', 'smallest leftover worth keeping');
  const bays = choice(o.bays, 'bays', 'cubbies across');
  const m = o.materials;
  const tp = length(m.panelThickness, 'materials.panelThickness', 'thickness of the pine panels');
  const pw = length(m.panelWidth, 'materials.panelWidth', 'width of the pine panels');
  const tb = length(m.boardThickness, 'materials.boardThickness', 'thickness of the 1x boards');
  const w12 = length(m.wideBoardWidth, 'materials.wideBoardWidth', 'width of a 1x12');
  const w4 = length(m.railBoardWidth, 'materials.railBoardWidth', 'width of a 1x4');
  const bt = length(m.backThickness, 'materials.backThickness', 'thickness of the back paneling');
  const sheetW = length(m.backSheetWidth, 'materials.backSheetWidth', 'width of a paneling sheet');
  const sheetL = length(m.backSheetLength, 'materials.backSheetLength', 'length of a paneling sheet');

  // E2: the seat lip needs a rip cut. With no table saw ticked, the app's
  // choice is no lip, so nothing has to be ripped.
  const lipChosen = o.seatLip.origin === 'user' || has.tableSaw;
  const lip: Val = lipChosen
    ? length(o.seatLip, 'seatLip', 'seat lip at the front')
    : (() => {
        const v: Val = { label: 'seat lip at the front', value: asTicks(0), status: 'assumed', origin: 'appDefault', source: 'seatLip' };
        inputs.set('seatLip', { path: 'seatLip', label: v.label, value: '0" (no table saw ticked)', status: 'assumed', origin: 'appDefault', note: 'Without a table saw nothing is ripped, so the seat is flush with the cubbies. Tick the table saw for a 3/4" lip.' });
        return v;
      })();

  const listed = () => [...inputs.values()];
  if (issues.some((i) => i.severity === 'error')) return blockedPlan(listed(), issues);
  if (!Number.isInteger(bays) || bays < 1 || bays > 8) {
    issues.push({ code: 'HALL_BAYS', ruleId: 'E5', severity: 'error', partIds: [], inputPaths: ['bays'], explanation: `${bays} cubbies across cannot be built.`, suggestedFix: 'Choose between 1 and 8.' });
    return blockedPlan(listed(), issues);
  }

  // --- Sizes ------------------------------------------------------------------
  const fullWidth = derive('E2', 'overall width', W);
  const cubbyDepth = derive('E2', 'bench depth minus the seat lip', sum(D, [-1, lip]));
  const endHeight = derive('E3', 'seat height minus 2 x panel thickness (bottom and seat)', sum(S, [-2, tp]));
  const seatDepth = derive('E4', 'bench depth', D);
  // E5: equal cubbies. Any part of a tick left over goes to the last one.
  const bayOf = (thick: Val, rule: string) =>
    deriveByRule(rule, `overall width minus ${bays + 1} x thickness of the uprights, shared by ${bays} cubbies`, [W, thick], asTicks(Math.floor((W.value - (bays + 1) * thick.value) / bays)));
  const bay = bayOf(tp, 'E5');
  const sideLength = derive('E6', 'overall height minus seat height minus top board thickness', sum(H, [-1, S], [-1, tb]));
  const between = derive('E8', 'overall width minus 2 x board thickness (it fits between the sides)', sum(W, [-2, tb]));
  const upperBay = bayOf(tb, 'E9');
  const cubby = derive('E9', 'height inside the top cubbies', C);
  const railLength = derive('E10', 'overall width minus 2 x board thickness (it fits between the sides)', sum(W, [-2, tb]));
  const backWidth = derive('E11', 'overall width minus 2 x set-in', sum(W, [-2, setIn]));
  const backLength = derive('E11', 'overall height', H);
  const as = (rule: string, formula: string, v: Val) => derive(rule, formula, v);

  // --- E13: checks before anything is built -----------------------------------
  const problem = (code: string, ruleId: string, severity: ValidationIssue['severity'], partIds: PartId[], inputPaths: string[], explanation: string, suggestedFix: string) =>
    issues.push({ code, ruleId, severity, partIds, inputPaths, explanation, suggestedFix });

  if (D.value > pw.value) problem('HALL_SEAT_TOO_DEEP', 'E13', 'error', ['P05'], ['depth', 'materials.panelWidth'], `The seat is ${fmtIn(D.value)} deep, but the pine panels are only ${fmtIn(pw.value)} wide.`, `Make the depth ${fmtIn(pw.value)} or less.`);
  if (w12.value > D.value) problem('HALL_TOP_DEEPER_THAN_SEAT', 'E13', 'error', ['P06', 'P07'], ['depth'], 'The top section is deeper than the bench, so it would hang off the front of the seat.', `Make the depth at least ${fmtIn(w12.value)}.`);
  if (endHeight.result <= 0 || sideLength.result <= 0) problem('HALL_TOO_SHORT', 'E13', 'error', [], ['height', 'seatHeight'], 'The height is too small for a bench and a top section.', 'Make the height larger or the seat lower.');
  const shelfBottom = H.value - 2 * tb.value - C.value;
  const railTop = S.value + R.value + w4.value;
  const minGap = inch(4);
  if (shelfBottom - railTop < minGap) {
    problem('HALL_RAIL_HITS_SHELF', 'E13', 'error', ['P09', 'P11'], ['railAboveSeat', 'cubbyHeight', 'height'], `The hook rail would end ${fmtIn(Math.max(0, shelfBottom - railTop))} below the cubby shelf. Coats need at least 4" there to hang on the hooks.`, 'Lower the hook rail, make the top cubbies shorter, or make the hall tree taller.');
  }
  const longest = (id: string) => Math.max(...(catalog.stock.find((s) => s.id === id)! as Extract<Stock, { kind: 'board' }>).stockLengths.map(lengthOf));
  if (sideLength.result > longest('pine-1x12')) problem('HALL_SIDE_TOO_LONG', 'E13', 'error', ['P06', 'P07'], ['height'], `The sides of the top section would be ${fmtIn(sideLength.result)} long, longer than the longest 1x12 the app buys.`, 'Make the hall tree shorter, or raise the seat.');
  if (W.value > longest('pine-panel-16')) problem('HALL_TOO_WIDE', 'E13', 'error', ['P05'], ['width'], `The seat would be ${fmtIn(W.value)} long, longer than the longest pine panel sold.`, 'Make the hall tree narrower.');
  if (backWidth.result > sheetW.value) problem('HALL_BACK_TOO_NARROW', 'E11', 'error', ['P12'], ['width', 'materials.backSheetWidth'], `The back needs a sheet ${fmtIn(backWidth.result)} wide; a sheet of paneling is ${fmtIn(sheetW.value)}.`, `Make the hall tree ${fmtIn(sheetW.value + 2 * setIn.value)} wide or less.`);
  if (backLength.result > sheetL.value) problem('HALL_BACK_TOO_SHORT', 'E11', 'error', ['P12'], ['height', 'materials.backSheetLength'], `The back needs a sheet ${fmtIn(backLength.result)} long; a sheet of paneling is ${fmtIn(sheetL.value)}.`, `Make the hall tree ${fmtIn(sheetL.value)} tall or less.`);
  if (bay.result < inch(6)) problem('HALL_BAYS_TOO_NARROW', 'E13', 'error', ['P04'], ['bays', 'width'], `Each cubby would be only ${fmtIn(bay.result)} wide.`, 'Choose fewer cubbies.');
  if (issues.some((i) => i.severity === 'error')) return blockedPlan(listed(), issues);

  const tray = catalog.hardware.find((h) => h.id === 'boot-tray');
  const trayFits = tray?.kind === 'item' && tray.footprint ? lengthOf(tray.footprint.width) <= bay.result && lengthOf(tray.footprint.depth) <= cubbyDepth.result : false;
  if (tray?.kind === 'item' && tray.footprint && !trayFits) {
    problem('HALL_TRAY_DOES_NOT_FIT', 'E13', 'warning', ['P04'], ['bays', 'width', 'seatLip'], `A ${tray.name.toLowerCase()} will not fit in a cubby ${fmtIn(bay.result)} wide and ${fmtIn(cubbyDepth.result)} deep.`, 'Buy smaller trays, or choose fewer cubbies.');
  }
  // E9: the top dividers sit over the bottom ones. Different thicknesses move them apart.
  const lowerCentre = (i: number) => tp.value + i * bay.result + (i - 1) * tp.value + tp.value / 2;
  const upperCentre = (i: number) => tb.value + i * upperBay.result + (i - 1) * tb.value + tb.value / 2;
  const drift = bays > 1 ? Math.max(...Array.from({ length: bays - 1 }, (_, k) => Math.abs(lowerCentre(k + 1) - upperCentre(k + 1)))) : 0;
  if (drift > inch(1 / 16)) {
    problem('HALL_DIVIDERS_DO_NOT_LINE_UP', 'E9', 'warning', ['P04', 'P10'], ['materials.panelThickness', 'materials.boardThickness'], `The top dividers will sit up to ${fmtIn(drift)} to one side of the boot cubby dividers, because the panels and the boards are not the same thickness.`, 'That is fine to build. Measure both and type the real thicknesses so the marks are right.');
  }

  // --- E2-E11: the parts ------------------------------------------------------
  const panel = 'pine-panel-16';
  const parts: Part[] = [];
  const add = (id: PartId, name: string, colorRole: ColorRole, assembly: string, materialId: string, thickness: Val, len: Derivation, wid: Derivation, quantity: number, tradeTerm?: string, grain: GrainDirection = 'alongLength') => {
    if (quantity < 1) return;
    const t = as('M1', thickness.label, thickness);
    const ds = [t, len, wid];
    parts.push({ id, name, ...(tradeTerm ? { tradeTerm } : {}), colorRole, assembly, materialId, thickness: t.result, length: len.result, width: wid.result, grain, quantity, derivation: { thickness: t, length: len, width: wid }, status: statusOf(ds), needsCheck: needsCheck(ds) });
  };
  const panelWidthAsSold = as('E4', 'width of the pine panel, as sold', pw);
  add('P01', 'Bench bottom', 'bottom', 'Bench', panel, tp, fullWidth, cubbyDepth, 1);
  add('P02', 'Left end of the bench', 'leftSide', 'Bench', panel, tp, endHeight, cubbyDepth, 1);
  add('P03', 'Right end of the bench', 'rightSide', 'Bench', panel, tp, endHeight, cubbyDepth, 1);
  add('P04', 'Boot cubby divider', 'divider', 'Bench', panel, tp, endHeight, cubbyDepth, bays - 1, 'divider');
  add('P05', 'Bench seat', 'top', 'Bench', panel, tp, fullWidth, D.value === pw.value ? panelWidthAsSold : seatDepth, 1);
  const w12d = as('M1', 'width of a 1x12 as sold', w12);
  add('P06', 'Left side of the top section', 'leftSide', 'Top section', 'pine-1x12', tb, sideLength, w12d, 1);
  add('P07', 'Right side of the top section', 'rightSide', 'Top section', 'pine-1x12', tb, sideLength, w12d, 1);
  add('P08', 'Top board', 'top', 'Top section', 'pine-1x12', tb, fullWidth, w12d, 1);
  add('P09', 'Cubby shelf', 'divider', 'Top section', 'pine-1x12', tb, between, w12d, 1, 'shelf');
  add('P10', 'Top cubby divider', 'divider', 'Top section', 'pine-1x12', tb, cubby, w12d, bays - 1, 'divider');
  add('P11', 'Hook rail', 'support', 'Top section', 'pine-1x4-select', tb, railLength, as('M1', 'width of a 1x4 as sold', w4), 1, 'rail');
  add('P12', 'Back panel', 'back', 'Back', 'plybead-4x8', bt, backLength, backWidth, 1);
  const part = (id: PartId) => parts.find((p) => p.id === id);

  // --- A0: where every piece sits. x from the left end, y up from the floor, z out from the wall.
  const z0 = bt.value;
  const placements: Placement[] = [];
  const place = (partId: PartId, copy: number, x: number, y: number, z: number, sizeX: number, sizeY: number, sizeZ: number) => {
    if (!part(partId)) return;
    placements.push({ partId, copy, x: asTicks(x), y: asTicks(y), z: asTicks(z), sizeX: asTicks(sizeX), sizeY: asTicks(sizeY), sizeZ: asTicks(sizeZ) });
  };
  const Wv = W.value;
  const dz = cubbyDepth.result;
  place('P01', 1, 0, 0, z0, Wv, tp.value, dz);
  place('P02', 1, 0, tp.value, z0, tp.value, endHeight.result, dz);
  place('P03', 1, Wv - tp.value, tp.value, z0, tp.value, endHeight.result, dz);
  const lowerX = (i: number) => tp.value + i * bay.result + (i - 1) * tp.value;
  const upperX = (i: number) => tb.value + i * upperBay.result + (i - 1) * tb.value;
  for (let i = 1; i < bays; i += 1) place('P04', i, lowerX(i), tp.value, z0, tp.value, endHeight.result, dz);
  place('P05', 1, 0, S.value - tp.value, z0, Wv, tp.value, D.value);
  place('P06', 1, 0, S.value, z0, tb.value, sideLength.result, w12.value);
  place('P07', 1, Wv - tb.value, S.value, z0, tb.value, sideLength.result, w12.value);
  place('P08', 1, 0, H.value - tb.value, z0, Wv, tb.value, w12.value);
  const shelfY = H.value - tb.value - C.value - tb.value;
  place('P09', 1, tb.value, shelfY, z0, between.result, tb.value, w12.value);
  for (let i = 1; i < bays; i += 1) place('P10', i, upperX(i), H.value - tb.value - C.value, z0, tb.value, C.value, w12.value);
  place('P11', 1, tb.value, S.value + R.value, z0, railLength.result, w4.value, tb.value);
  place('P12', 1, setIn.value, 0, 0, backWidth.result, H.value, bt.value);
  const at = (id: PartId, copy = 1) => placements.find((p) => p.partId === id && p.copy === copy)!;
  const copies = (id: PartId): PieceRef[] => placements.filter((p) => p.partId === id).map((p) => ({ partId: p.partId, copy: p.copy }));
  const refs = (...ids: PartId[]) => ids.flatMap(copies);

  // --- E14, J4: steps, with glue faces and screws ---------------------------
  const steps: Step[] = [];
  const counts = new Map<string, number>();
  const hardwareCounts = new Map<string, number>();
  const tightScrews = { endInset: inch(2), spacing: inch(6) };
  const backScrews = { endInset: inch(1), spacing: inch(8) };
  const methods: PlanMethods = {
    solidWidths: has.tableSaw ? 'anyWidth' : 'boardsAsSold',
    sheetSaw: 'circularSaw',
    boardSaw: has.mitreSaw ? 'mitreSaw' : 'circularSaw',
    panel: 'panelOnBack',
    nailing: has.bradNailer ? 'bradNailer' : 'hammer',
    sanding: has.sander || approach === 'professional' ? 'sander' : 'sandingBlock',
    cutouts: 'jigsaw',
  };

  interface StepSpec {
    readonly chapter: StepChapter;
    readonly templateId: string;
    readonly scene: 'cabinet' | 'bench';
    readonly view?: 'front' | 'back';
    readonly pieces: readonly StepPiece[];
    readonly earlier: readonly PieceRef[];
    readonly values?: Step['values'];
    readonly joints?: readonly Joint[];
    /** Pairs that meet in this step: glue between them (unless dry), screws along the joint. */
    readonly meet?: readonly { readonly a: Placement; readonly b: Placement; readonly screws?: 'tight' | 'back' | 'none'; readonly glue?: boolean }[];
    readonly extraScrews?: readonly Point3[];
    readonly holes?: readonly Point3[];
    readonly fastener?: string;
    readonly hardware?: readonly StepHardware[];
    readonly tools: readonly string[];
  }
  const addStep = (spec: StepSpec) => {
    const glue: Patch[] = [];
    const screws: Point3[] = [...(spec.extraScrews ?? [])];
    for (const pair of spec.meet ?? []) {
      const patch = contact(pair.a, pair.b);
      if (!patch) continue;
      if (pair.glue !== false) glue.push(patch);
      if (pair.screws !== 'none') screws.push(...screwsAlong(patch, pair.screws === 'back' ? backScrews : tightScrews));
    }
    const fasteners: StepFastener[] = spec.fastener && screws.length > 0 ? [{ supplyId: spec.fastener, quantity: screws.length }] : [];
    for (const f of fasteners) counts.set(f.supplyId, (counts.get(f.supplyId) ?? 0) + f.quantity);
    for (const h of spec.hardware ?? []) hardwareCounts.set(h.hardwareId, (hardwareCounts.get(h.hardwareId) ?? 0) + h.quantity);
    const number = steps.length + 1;
    steps.push({
      id: `E-${String(number).padStart(2, '0')}`,
      number,
      chapter: spec.chapter,
      scene: spec.scene,
      view: spec.view ?? 'front',
      templateId: spec.templateId,
      values: spec.values ?? {},
      pieces: spec.pieces,
      partIds: [...new Set(spec.pieces.map((p) => p.partId))],
      earlierPieces: spec.earlier,
      repeat: 1,
      joints: spec.joints ?? [],
      glue: spec.meet?.some((p) => p.glue !== false) ? glue : [],
      screws,
      ...(spec.holes ? { holes: spec.holes } : {}),
      fasteners,
      hardware: spec.hardware ?? [],
      tools: spec.tools,
    });
  };
  const arrive = (from: StepPiece['from'], ...ids: PartId[]): StepPiece[] => refs(...ids).map((r) => ({ ...r, from }));
  const dividers = copies('P04').map((r) => at('P04', r.copy));
  const topDividers = copies('P10').map((r) => at('P10', r.copy));
  const sander = methods.sanding === 'sander' ? 'sander' : 'sandingBlock';
  const assemblyTools = ['drill', 'clamps', 'glue', 'measuring'];

  // Bench (E2-E5)
  // E14: pocket holes sit where the pocket screws will go, moved onto the face that is
  // drilled and 1 1/4" in from the edge that meets the other piece.
  const inset = inch(1.25);
  const holesAlong = (a: Placement, b: Placement, move: (p: Point3) => Partial<Record<'x' | 'y' | 'z', number>>): Point3[] => {
    const patch = contact(a, b);
    if (!patch) return [];
    return screwsAlong(patch, tightScrews).map((p) => {
      const moved = { ...p, ...move(p) };
      return { x: asTicks(moved.x), y: asTicks(moved.y), z: asTicks(moved.z) };
    });
  };
  const underSeat = S.value - tp.value - inset;
  const legHoles = [
    ...holesAlong(at('P05'), at('P02'), () => ({ x: tp.value, y: underSeat })),
    ...holesAlong(at('P05'), at('P03'), () => ({ x: Wv - tp.value, y: underSeat })),
    ...dividers.flatMap((d) => holesAlong(at('P05'), d, () => ({ x: d.x + tp.value, y: underSeat }))),
  ];
  const holesPerEnd = holesAlong(at('P05'), at('P02'), () => ({})).length;
  addStep({
    chapter: 'bench',
    templateId: 'hallPocketHolesBench',
    scene: 'bench',
    pieces: arrive('none', 'P02', 'P03', 'P04'),
    earlier: [],
    values: { holes: holesPerEnd, dividers: bays - 1 },
    holes: legHoles,
    tools: ['pocketHoleJig', 'drill', 'clamps'],
  });
  addStep({
    chapter: 'bench',
    templateId: 'hallBenchEnds',
    scene: 'bench',
    pieces: [...arrive('none', 'P01'), ...arrive('above', 'P02', 'P03')],
    earlier: [],
    joints: [{ method: 'screws', through: 'P01', face: 'underside', into: ['P02', 'P03'] }],
    meet: [{ a: at('P01'), b: at('P02') }, { a: at('P01'), b: at('P03') }],
    fastener: 'wood-screws-2',
    tools: assemblyTools,
  });
  if (bays > 1) {
    addStep({
      chapter: 'bench',
      templateId: 'hallBenchDividers',
      scene: 'bench',
      pieces: arrive('above', 'P04'),
      earlier: refs('P01', 'P02', 'P03'),
      values: { count: bays - 1, bay: bay.result, thickness: tp.value },
      joints: [{ method: 'screws', through: 'P01', face: 'underside', into: ['P04'] }],
      meet: dividers.map((d) => ({ a: at('P01'), b: d })),
      fastener: 'wood-screws-2',
      tools: assemblyTools,
    });
  }
  addStep({
    chapter: 'bench',
    templateId: 'hallBenchSeat',
    scene: 'bench',
    pieces: arrive('above', 'P05'),
    earlier: refs('P01', 'P02', 'P03', 'P04'),
    values: { lip: lip.value },
    joints: [
      { method: 'pocketScrews', through: 'P02', face: 'inside face', into: ['P05'] },
      { method: 'pocketScrews', through: 'P03', face: 'inside face', into: ['P05'] },
      ...(bays > 1 ? [{ method: 'pocketScrews' as const, through: 'P04' as PartId, face: 'inside face' as const, into: ['P05' as PartId] }] : []),
    ],
    meet: [at('P02'), at('P03'), ...dividers].map((b) => ({ a: at('P05'), b })),
    fastener: 'pocket-screws-coarse',
    tools: assemblyTools,
  });
  const halfPanel = Math.floor(tp.value / 2);
  const glideXs = [halfPanel, ...(bays > 1 ? [at('P04', Math.ceil((bays - 1) / 2)).x + halfPanel] : []), Wv - halfPanel];
  const glides = glideXs.flatMap((x) => [z0 + inch(1.5), z0 + dz - inch(1.5)].map((z) => ({ x: asTicks(x), y: asTicks(0), z: asTicks(z) })));
  addStep({
    chapter: 'bench',
    templateId: 'hallGlides',
    scene: 'bench',
    pieces: [],
    earlier: refs('P01', 'P02', 'P03', 'P04', 'P05'),
    values: { glides: glides.length },
    extraScrews: glides,
    hardware: [{ hardwareId: 'floor-glide', quantity: glides.length, unit: 'each' }],
    tools: ['drill'],
  });

  // Top section (E6-E10), built lying on its back on the floor.
  const sideHoles = [
    ...holesAlong(at('P06'), at('P05'), () => ({ x: tb.value, y: S.value + inset })),
    ...holesAlong(at('P07'), at('P05'), () => ({ x: Wv - tb.value, y: S.value + inset })),
  ];
  const shelfHoles = [
    ...holesAlong(at('P09'), at('P06'), () => ({ x: tb.value + inset, y: shelfY })),
    ...holesAlong(at('P09'), at('P07'), () => ({ x: Wv - tb.value - inset, y: shelfY })),
  ];
  const railHoles = [
    ...holesAlong(at('P11'), at('P06'), () => ({ x: tb.value + inset, z: z0 })),
    ...holesAlong(at('P11'), at('P07'), () => ({ x: Wv - tb.value - inset, z: z0 })),
  ];
  addStep({
    chapter: 'hutch',
    templateId: 'hallPocketHolesTop',
    scene: 'bench',
    pieces: arrive('none', 'P06', 'P07', 'P09', 'P11'),
    earlier: [],
    values: { side: sideHoles.length / 2, shelf: shelfHoles.length / 2, rail: railHoles.length / 2 },
    holes: [...sideHoles, ...shelfHoles, ...railHoles],
    tools: ['pocketHoleJig', 'drill', 'clamps'],
  });
  addStep({
    chapter: 'hutch',
    templateId: 'hallHutchTop',
    scene: 'bench',
    pieces: [...arrive('left', 'P06'), ...arrive('right', 'P07'), ...arrive('above', 'P08')],
    earlier: [],
    values: { length: sideLength.result },
    joints: [{ method: 'screws', through: 'P08', face: 'top face', into: ['P06', 'P07'] }],
    meet: [{ a: at('P08'), b: at('P06') }, { a: at('P08'), b: at('P07') }],
    fastener: 'wood-screws-2',
    tools: assemblyTools,
  });
  addStep({
    chapter: 'hutch',
    templateId: 'hallHutchShelf',
    scene: 'bench',
    pieces: arrive('front', 'P09'),
    earlier: refs('P06', 'P07', 'P08'),
    values: { cubby: C.value },
    joints: [{ method: 'pocketScrews', through: 'P09', face: 'underside', into: ['P06', 'P07'] }],
    meet: [{ a: at('P09'), b: at('P06') }, { a: at('P09'), b: at('P07') }],
    fastener: 'pocket-screws-coarse',
    tools: assemblyTools,
  });
  if (bays > 1) {
    addStep({
      chapter: 'hutch',
      templateId: 'hallHutchDividers',
      scene: 'bench',
      pieces: arrive('front', 'P10'),
      earlier: refs('P06', 'P07', 'P08', 'P09'),
      values: { count: bays - 1, bay: upperBay.result, thickness: tb.value },
      joints: [
        { method: 'screws', through: 'P08', face: 'top face', into: ['P10'] },
        { method: 'screws', through: 'P09', face: 'underside', into: ['P10'] },
      ],
      meet: topDividers.flatMap((d) => [{ a: at('P08'), b: d }, { a: at('P09'), b: d }]),
      fastener: 'wood-screws-2',
      tools: assemblyTools,
    });
  }
  addStep({
    chapter: 'hutch',
    templateId: 'hallHookRail',
    scene: 'bench',
    pieces: arrive('front', 'P11'),
    earlier: refs('P06', 'P07', 'P08', 'P09', 'P10'),
    values: { rail: R.value },
    joints: [{ method: 'pocketScrews', through: 'P11', face: 'back face', into: ['P06', 'P07'] }],
    meet: [{ a: at('P11'), b: at('P06') }, { a: at('P11'), b: at('P07') }],
    fastener: 'pocket-screws-coarse',
    tools: assemblyTools,
  });

  // E15: sand and finish before the back goes on.
  const wood = refs('P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11');
  addStep({ chapter: 'finish', templateId: 'hallSand', scene: 'bench', pieces: [], earlier: wood, tools: [sander] });
  addStep({ chapter: 'finish', templateId: 'hallStain', scene: 'bench', pieces: [], earlier: wood, values: { coats: 3 }, tools: ['brush'] });
  addStep({ chapter: 'finish', templateId: 'hallPaintBack', scene: 'bench', pieces: arrive('none', 'P12'), earlier: [], values: { coats: 2 }, tools: ['brush'] });

  // Putting it together and in place.
  const bench = refs('P01', 'P02', 'P03', 'P04', 'P05');
  const top = refs('P06', 'P07', 'P08', 'P09', 'P10', 'P11');
  addStep({ chapter: 'install', templateId: 'hallSetBench', scene: 'cabinet', pieces: arrive('front', 'P01', 'P02', 'P03', 'P04', 'P05'), earlier: [], tools: ['measuring'] });
  addStep({
    chapter: 'install',
    templateId: 'hallTopOnBench',
    scene: 'cabinet',
    pieces: arrive('above', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11'),
    earlier: bench,
    joints: [
      { method: 'pocketScrews', through: 'P06', face: 'inside face', into: ['P05'] },
      { method: 'pocketScrews', through: 'P07', face: 'inside face', into: ['P05'] },
    ],
    meet: [{ a: at('P06'), b: at('P05'), glue: false }, { a: at('P07'), b: at('P05'), glue: false }],
    fastener: 'pocket-screws-coarse',
    tools: ['drill', 'clamps', 'measuring'],
  });
  const behind = placements.filter((p) => p.partId !== 'P12' && p.partId !== 'P11');
  addStep({
    chapter: 'install',
    templateId: 'hallBack',
    scene: 'cabinet',
    view: 'back',
    pieces: arrive('back', 'P12'),
    earlier: [...bench, ...top],
    values: { spacing: backScrews.spacing },
    joints: [{ method: 'screws', through: 'P12', into: ['P01', 'P02', 'P03', 'P05', 'P06', 'P07', 'P08', 'P09'] }],
    meet: behind.map((b) => ({ a: at('P12'), b, screws: 'back' as const, glue: false })),
    fastener: 'wood-screws-1-1-4',
    tools: ['drill', 'measuring'],
  });
  addStep({
    chapter: 'install',
    templateId: 'hallAnchor',
    scene: 'cabinet',
    pieces: [],
    earlier: [...bench, ...top, ...refs('P12')],
    values: { height: H.value },
    joints: [
      { method: 'screws', through: 'P11', into: [] },
      { method: 'screws', through: 'P12', into: [] },
    ],
    hardware: [{ hardwareId: 'wall-anchor-screw', quantity: 4, unit: 'each' }],
    tools: ['studFinder', 'drill', 'measuring'],
  });
  const hookCentres = Array.from({ length: bays }, (_, i) => asTicks(tb.value + i * (upperBay.result + tb.value) + Math.floor(upperBay.result / 2)));
  addStep({
    chapter: 'install',
    templateId: 'hallHooks',
    scene: 'cabinet',
    pieces: [],
    earlier: [...bench, ...top, ...refs('P12')],
    values: { hooks: bays, first: hookCentres[0]!, spacing: asTicks(upperBay.result + tb.value) },
    extraScrews: hookCentres.map((x) => ({ x, y: asTicks(S.value + R.value + Math.floor(w4.value / 2)), z: asTicks(z0 + tb.value) })),
    hardware: [{ hardwareId: 'coat-hook-double', quantity: bays, unit: 'each' }],
    tools: ['drill', 'measuring'],
  });
  addStep({
    chapter: 'install',
    templateId: 'hallTrays',
    scene: 'cabinet',
    pieces: [],
    earlier: [...bench, ...top, ...refs('P12')],
    values: { trays: bays, fits: trayFits ? 1 : 0 },
    hardware: [{ hardwareId: 'boot-tray', quantity: bays, unit: 'each' }],
    tools: [],
  });

  // --- C1-C9: cutting, using the measured sizes she typed ---------------------
  const measured: MaterialCatalog = {
    ...catalog,
    stock: catalog.stock.map((s) => {
      if (s.id === 'pine-panel-16' && s.kind === 'board') return { ...s, actualThickness: m.panelThickness, actualWidth: m.panelWidth };
      if (s.id === 'pine-1x12' && s.kind === 'board') return { ...s, actualThickness: m.boardThickness, actualWidth: m.wideBoardWidth };
      if (s.id === 'pine-1x4-select' && s.kind === 'board') return { ...s, actualThickness: m.boardThickness, actualWidth: m.railBoardWidth };
      if (s.id === 'plybead-4x8' && s.kind === 'sheet') return { ...s, actualThickness: m.backThickness, sheetWidth: m.backSheetWidth, sheetLength: m.backSheetLength };
      return s;
    }),
  };
  const diagrams = cutDiagrams(parts, measured, {
    kerf: kerf.value,
    keepOffcutsFrom: keepFrom.value,
    allowLongCutsFirst: false,
    sheetSaw: 'circularSaw',
    boardSaw: methods.boardSaw,
    ripToWidth: true,
    bestLengths: true,
  });
  const ripping = diagrams.some((d) => d.steps.some((s) => s.kind === 'strip' && d.kind === 'board'));

  // --- T2: tools for this plan ------------------------------------------------
  const needs = new Map<ToolId, string[]>();
  const need = (id: ToolId, why: string) => needs.set(id, [...(needs.get(id) ?? []), why]);
  need('measuring', 'Every step.');
  need('clamps', 'Holding joints while you screw them.');
  need('drill', 'Pocket holes and every screw.');
  need('pocketHoleJig', 'The joints you cannot see from the front.');
  if (ripping) need('tableSaw', 'Ripping the pine panels to width for the bench.');
  need(methods.boardSaw, 'Cutting boards and panels to length.');
  need('circularSaw', 'The one cut across the paneling sheet for the back.');
  if (methods.sanding === 'sander') need('sander', 'Smoothing every piece before finishing.');
  const tools: PlanTool[] = [...needs].map(([id, usedFor]) => ({ id, kind: 'tool', name: toolName(id), status: has[id] ? 'have' : 'buyOrBorrow', usedFor }));
  if (methods.sanding === 'sandingBlock') tools.push({ id: 'sandingBlock', kind: 'tool', name: handTools.sandingBlock, status: 'required', usedFor: ['Smoothing every piece before finishing.'] });
  tools.push({ id: 'studFinder', kind: 'tool', name: 'Stud finder', status: 'required', usedFor: ['Finding the wall studs the hall tree is screwed to.'] });
  tools.push({ id: 'brush', kind: 'tool', name: 'Brushes, a small roller and lint-free rags', status: 'required', usedFor: ['Stain, topcoat and paint.'] });
  if (methods.sanding === 'sandingBlock' && !has.sander) tools.push({ id: 'sander', kind: 'tool', name: toolName('sander'), status: 'optional', usedFor: ['Makes sanding twelve pieces much quicker.'] });
  for (const gear of safetyGear) tools.push({ id: gear.id, kind: 'safety', name: gear.name, status: 'required', usedFor: [gear.usedFor] });
  for (const t of tools.filter((t) => t.status === 'buyOrBorrow')) {
    issues.push({ code: 'TOOL_TO_BUY_OR_BORROW', ruleId: 'T2', severity: 'info', partIds: [], inputPaths: [`tools.${t.id}`], explanation: `This plan needs a tool that is not ticked: ${t.name}. It is used for: ${t.usedFor.join(' ').replace(/\.$/, '').toLowerCase()}.`, suggestedFix: 'Buy or borrow one, or tick it on the Choices screen if you already have it.' });
  }

  const hardware: HardwareLine[] = [...hardwareCounts].map(([hardwareId, quantity]) => ({ hardwareId, name: catalog.hardware.find((h) => h.id === hardwareId)?.name ?? hardwareId, quantity, unit: 'each', status: 'confirmed' }));
  const supplyIds = ['pocket-screws-coarse', 'wood-screws-2', 'wood-screws-1-1-4', 'wood-glue', 'sandpaper', 'gel-stain', 'polyurethane', 'primer', 'enamel-paint'];
  const supplies = supplyIds.flatMap((id) => {
    const s = catalog.supplies.find((x) => x.id === id);
    if (!s) return [];
    const quantity = counts.get(id);
    return [{ ...s, ...(quantity ? { quantity } : {}) }];
  });

  return {
    inputs: listed(),
    issues,
    canGeneratePlan: true,
    hallTree: {
      width: W.value,
      height: H.value,
      seatHeight: S.value,
      bayWidth: bay.result,
      upperBayWidth: upperBay.result,
      railBottom: asTicks(S.value + R.value),
      shelfTop: asTicks(shelfY + tb.value),
      hookCentres,
    },
    openings: [],
    parts,
    cutDiagrams: diagrams,
    materials: shoppingList(diagrams, parts, measured),
    hardware,
    methods,
    tools,
    supplies,
    placements,
    steps,
  };
}

/** Tape-measure text for an issue's words. */
const fmtIn = (ticks: number): string => formatLength(asTicks(Math.max(0, Math.round(ticks)))).text;
