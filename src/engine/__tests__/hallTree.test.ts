/**
 * The hall tree (docs/RULES.md, section E). Expected sizes are the worked
 * example in the rules; the last block keeps the mistakes found in the
 * plan Ashley started from (docs/HALL-TREE.md) as tests.
 */
import { describe, expect, it } from 'vitest';
import { defaultCatalog } from '../defaults/catalog';
import { garageHallTree, hallTreeDefaults } from '../defaults/hallTree';
import { userChoice, userEntered } from '../defaults/values';
import { generateHallTree } from '../hallTree';
import type { HallTreeDesign, MaterialCatalog, PlanResult } from '../types';
import { parseLength } from '../units';

const t = (text: string) => {
  const parsed = parseLength(text, 'in');
  if (!parsed.ok) throw new Error(text);
  return parsed.ticks;
};
const plan = (design: HallTreeDesign = garageHallTree, catalog: MaterialCatalog = defaultCatalog) => generateHallTree(design, hallTreeDefaults, catalog);
const withOverrides = (overrides: HallTreeDesign['overrides'], sizes: Partial<Record<'width' | 'depth' | 'height', string>> = {}): HallTreeDesign => ({
  ...garageHallTree,
  ...Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, userEntered(v)])),
  overrides: { ...garageHallTree.overrides, ...overrides, tools: { ...garageHallTree.overrides.tools, ...overrides.tools } },
});
const part = (p: PlanResult, id: string) => p.parts.find((x) => x.id === id)!;
const size = (p: PlanResult, id: string) => [part(p, id).length, part(p, id).width];

describe('hall tree: garage hall tree, 48" x 16" x 84"', () => {
  const p = plan();

  it('builds a plan with no errors', () => {
    expect(p.canGeneratePlan).toBe(true);
    expect(p.issues.filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('sizes every part as the worked example says', () => {
    expect(size(p, 'P01')).toEqual([t('48'), t('15 1/4')]);
    expect(size(p, 'P02')).toEqual([t('16'), t('15 1/4')]);
    expect(size(p, 'P04')).toEqual([t('16'), t('15 1/4')]);
    expect(part(p, 'P04').quantity).toBe(3);
    expect(size(p, 'P05')).toEqual([t('48'), t('16')]);
    expect(size(p, 'P06')).toEqual([t('65 3/4'), t('11 1/4')]);
    expect(size(p, 'P08')).toEqual([t('48'), t('11 1/4')]);
    expect(size(p, 'P09')).toEqual([t('46 1/2'), t('11 1/4')]);
    expect(size(p, 'P10')).toEqual([t('14'), t('11 1/4')]);
    expect(size(p, 'P11')).toEqual([t('46 1/2'), t('3 1/2')]);
    expect(size(p, 'P12')).toEqual([t('84'), t('47 7/8')]);
  });

  it('makes every cubby the same width, top and bottom', () => {
    expect(p.hallTree!.bayWidth).toBe(t('11 1/16'));
    expect(p.hallTree!.upperBayWidth).toBe(t('11 1/16'));
  });

  it('adds up: every sum derivation equals its inputs', () => {
    for (const x of p.parts) {
      for (const d of Object.values(x.derivation)) {
        if (d.kind !== 'sum') continue;
        expect(d.inputs.reduce((total, i) => total + (i.times ?? 1) * i.value, 0), `${x.id} ${d.formula}`).toBe(d.result);
      }
    }
  });

  it('puts no two pieces in the same space, and stacks to the full height', () => {
    const ps = p.placements;
    for (let i = 0; i < ps.length; i += 1) {
      for (let j = i + 1; j < ps.length; j += 1) {
        const [a, b] = [ps[i]!, ps[j]!];
        const overlap = (lo1: number, s1: number, lo2: number, s2: number) => Math.min(lo1 + s1, lo2 + s2) - Math.max(lo1, lo2) > 0;
        const clash = overlap(a.x, a.sizeX, b.x, b.sizeX) && overlap(a.y, a.sizeY, b.y, b.sizeY) && overlap(a.z, a.sizeZ, b.z, b.sizeZ);
        expect(clash, `${a.partId}#${a.copy} and ${b.partId}#${b.copy}`).toBe(false);
      }
    }
    expect(Math.max(...ps.map((x) => x.y + x.sizeY))).toBe(t('84'));
    expect(Math.max(...ps.map((x) => x.x + x.sizeX))).toBe(t('48'));
  });

  it('places every piece it lists, once per copy', () => {
    for (const x of p.parts) expect(p.placements.filter((pl) => pl.partId === x.id).length, x.id).toBe(x.quantity);
  });

  it('buys the least wood: one 48" and two 72" panels, three 8\' 1x12s, one 4\' 1x4, one sheet', () => {
    const buy = p.materials.map((m) => `${m.quantity} ${m.materialId} ${m.stockLength ?? ''}`);
    expect(buy).toEqual([`1 pine-panel-16 ${t('48')}`, `2 pine-panel-16 ${t('72')}`, `3 pine-1x12 ${t('96')}`, `1 pine-1x4-select ${t('48')}`, '1 plybead-4x8 ']);
  });

  it('places every piece on exactly one board or sheet, with no overlaps', () => {
    for (const x of p.parts) {
      const placed = p.cutDiagrams.flatMap((d) => d.pieces).filter((pc) => pc.partId === x.id);
      expect(placed.length, x.id).toBe(x.quantity);
    }
    for (const d of p.cutDiagrams) {
      const used = d.pieces.reduce((total, pc) => total + pc.along, 0) + (d.pieces.length - 1) * d.kerf;
      expect(used, d.id).toBeLessThanOrEqual(d.stockLength);
    }
  });

  it('rips the bench panels first, on boards that hold one width only', () => {
    const ripped = p.cutDiagrams.filter((d) => d.steps[0]?.kind === 'strip' && d.kind === 'board');
    expect(ripped.length).toBe(2);
    for (const d of ripped) {
      expect(d.steps[0]!.measure).toBe(t('15 1/4'));
      expect(new Set(d.pieces.map((pc) => pc.across)).size).toBe(1);
    }
    expect(p.tools.find((x) => x.id === 'tableSaw')?.status).toBe('have');
  });

  it('counts screws from the steps, and lists the hardware', () => {
    const fromSteps = (id: string) => p.steps.flatMap((s) => s.fasteners).filter((f) => f.supplyId === id).reduce((n, f) => n + f.quantity, 0);
    for (const id of ['pocket-screws-coarse', 'wood-screws-2', 'wood-screws-1-1-4']) expect(p.supplies.find((s) => s.id === id)?.quantity, id).toBe(fromSteps(id));
    const hw = Object.fromEntries(p.hardware.map((h) => [h.hardwareId, h.quantity]));
    expect(hw).toEqual({ 'floor-glide': 6, 'wall-anchor-screw': 4, 'coat-hook-double': 4, 'boot-tray': 4 });
  });

  it('shows a pocket hole on the picture for every pocket screw, on the piece that is drilled', () => {
    const pocket = (ids: string[]) =>
      p.steps.filter((s) => s.joints.some((j) => j.method === 'pocketScrews' && ids.includes(j.through))).flatMap((s) => s.fasteners).reduce((n, f) => n + f.quantity, 0);
    const bench = p.steps.find((s) => s.templateId === 'hallPocketHolesBench')!;
    const top = p.steps.find((s) => s.templateId === 'hallPocketHolesTop')!;
    expect(bench.holes!.length).toBe(pocket(['P02', 'P03', 'P04']));
    expect(top.holes!.length).toBe(pocket(['P06', 'P07', 'P09', 'P11']));
    // Each hole sits on a face of one of the pieces being drilled.
    for (const step of [bench, top]) {
      const mine = p.placements.filter((pl) => step.partIds.includes(pl.partId));
      for (const h of step.holes!) {
        const on = mine.some((pl) => h.x >= pl.x && h.x <= pl.x + pl.sizeX && h.y >= pl.y && h.y <= pl.y + pl.sizeY && h.z >= pl.z && h.z <= pl.z + pl.sizeZ);
        expect(on, JSON.stringify(h)).toBe(true);
      }
    }
    // Drilled just before each part is built.
    const ids = p.steps.map((s) => s.templateId);
    expect(ids.indexOf('hallPocketHolesTop')).toBe(ids.indexOf('hallHutchTop') - 1);
  });

  it('puts a coat hook in the middle of each top cubby', () => {
    expect(p.hallTree!.hookCentres.length).toBe(4);
    const spacing = p.hallTree!.hookCentres[1]! - p.hallTree!.hookCentres[0]!;
    expect(spacing).toBe(t('11 1/16') + t('3/4'));
  });

  it('always fixes it to the wall, and finishes before the back goes on', () => {
    const ids = p.steps.map((s) => s.templateId);
    expect(ids).toContain('hallAnchor');
    expect(ids.indexOf('hallStain')).toBeLessThan(ids.indexOf('hallBack'));
    expect(ids.indexOf('hallPaintBack')).toBeLessThan(ids.indexOf('hallBack'));
  });
});

describe('hall tree: the plan follows the tools and the sizes', () => {
  it('with no table saw, nothing is ripped and the seat is flush', () => {
    const p = plan(withOverrides({ tools: { tableSaw: userChoice(false) } }));
    expect(p.canGeneratePlan).toBe(true);
    expect(part(p, 'P01').width).toBe(t('16'));
    expect(p.cutDiagrams.some((d) => d.steps.some((s) => s.kind === 'strip' && d.kind === 'board'))).toBe(false);
    expect(p.tools.some((x) => x.id === 'tableSaw')).toBe(false);
  });

  it('refuses a width the paneling sheet cannot cover', () => {
    const p = plan(withOverrides({}, { width: '60' }));
    expect(p.canGeneratePlan).toBe(false);
    expect(p.issues.map((i) => i.code)).toContain('HALL_BACK_TOO_NARROW');
  });

  it('refuses a hook rail that leaves no room for coats under the shelf', () => {
    const p = plan(withOverrides({ railAboveSeat: userEntered('49') }));
    expect(p.issues.map((i) => i.code)).toContain('HALL_RAIL_HITS_SHELF');
  });

  it('uses the panel width she measures: a 15 1/4" panel cannot make a 16" seat', () => {
    const narrow = withOverrides({ materials: { panelWidth: userEntered('15 1/4') } });
    expect(plan(narrow).issues.map((i) => i.code)).toContain('HALL_SEAT_TOO_DEEP');
    const fixed = plan({ ...narrow, depth: userEntered('15 1/4') });
    expect(fixed.canGeneratePlan).toBe(true);
    expect(part(fixed, 'P01').width).toBe(t('14 1/2'));
  });

  it('plans Home Depot panels: 21/32" thick and 17 1/4" wide, ripped for the seat too', () => {
    const p = plan(withOverrides({ materials: { panelThickness: userEntered('21/32'), panelWidth: userEntered('17 1/4'), backSheetWidth: userEntered('48'), backSheetLength: userEntered('96') } }));
    expect(p.canGeneratePlan).toBe(true);
    expect(part(p, 'P05').width).toBe(t('16'));
    expect(p.steps.every((s) => [...s.screws, ...(s.holes ?? [])].every((pt) => Number.isInteger(pt.x) && Number.isInteger(pt.y) && Number.isInteger(pt.z)))).toBe(true);
  });

  it('with 5/8" panels, the ends grow to keep the seat height and the dividers still line up within 1/16"', () => {
    const p = plan(withOverrides({ materials: { panelThickness: userEntered('5/8') } }));
    expect(p.canGeneratePlan).toBe(true);
    expect(p.issues.map((i) => i.code)).not.toContain('HALL_DIVIDERS_DO_NOT_LINE_UP');
    expect(part(p, 'P02').length).toBe(t('16 1/4'));
  });
});

describe("hall tree: the mistakes in Ashley's starting plan stay fixed", () => {
  const p = plan();

  it('1. the cubby shelf fits between the sides: 46 1/2", not 48"', () => {
    expect(part(p, 'P09').length).toBe(t('46 1/2'));
  });

  it('2. the hook rail fits between the sides too: 46 1/2", not 48"', () => {
    expect(part(p, 'P11').length).toBe(t('46 1/2'));
  });

  it('3. the sides are 65 3/4", so the whole thing is 84", not 84 1/4"', () => {
    expect(part(p, 'P06').length).toBe(t('65 3/4'));
  });

  it('4. the top cubbies are 11 1/16" wide, not 11 1/4", so they line up with the boot cubbies', () => {
    expect(p.hallTree!.upperBayWidth).toBe(p.hallTree!.bayWidth);
    expect(p.hallTree!.upperBayWidth).not.toBe(t('11 1/4'));
  });

  it('5. two 48" panels cannot make five 16" ends and dividers: only four fit with the saw cuts', () => {
    const only48: MaterialCatalog = {
      ...defaultCatalog,
      stock: defaultCatalog.stock.map((s) => (s.id === 'pine-panel-16' && s.kind === 'board' ? { ...s, stockLengths: [userEntered('48')] } : s)),
    };
    const p48 = plan(garageHallTree, only48);
    const legBoards = p48.cutDiagrams.filter((d) => d.materialId === 'pine-panel-16' && d.pieces.some((pc) => ['P02', 'P03', 'P04'].includes(pc.partId)));
    const legsPerBoard = Math.max(...legBoards.map((d) => d.pieces.filter((pc) => ['P02', 'P03', 'P04'].includes(pc.partId)).length));
    expect(legsPerBoard).toBeLessThanOrEqual(2);
  });

  it('6. the back is 47 7/8" wide: a 4 x 8 sheet of this paneling is not 48"', () => {
    expect(part(p, 'P12').width).toBe(t('47 7/8'));
  });

  it('7. the 3/4" seat lip is real: the bench bottom, ends and dividers are ripped to 15 1/4"', () => {
    for (const id of ['P01', 'P02', 'P03', 'P04']) expect(part(p, id).width, id).toBe(t('15 1/4'));
  });

  it('8. the top section is screwed to the seat, not held on by the thin back alone', () => {
    const join = p.steps.find((s) => s.templateId === 'hallTopOnBench')!;
    expect(join.joints.map((j) => j.through)).toEqual(['P06', 'P07']);
    expect(join.fasteners[0]!.quantity).toBeGreaterThanOrEqual(4);
  });
});
