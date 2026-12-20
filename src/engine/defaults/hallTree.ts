/**
 * Every value the app decides for a hall tree (docs/RULES.md, section E).
 * Data only: the rules that use these live in src/engine/hallTree.ts.
 *
 * The starting sizes are the ones in Ashley's plan of 20 Dec: 48" wide,
 * 16" deep, 84" high, with a 17 1/2" seat and 14" top cubbies.
 */
import type { HallTreeDesign, HallTreeOptions } from '../types';
import { defaultTools } from './tools';
import { appDefault, checkAtCutting, defaultChoice, userChoice, userEntered } from './values';

export const hallTreeDefaults: HallTreeOptions = {
  approach: defaultChoice('useWhatIOwn', 'Uses the tools you have ticked, and buys as little as possible.'),
  tools: defaultTools,
  seatHeight: appDefault('17 1/2', 'A comfortable bench height for pulling boots on. It is the height in your plan.'),
  seatLip: appDefault('3/4', 'The seat sticks out past the boot cubbies, so heels do not catch the front edges.'),
  cubbyHeight: appDefault('14', 'Room for hats, gloves and a small basket. It is the height in your plan.'),
  railAboveSeat: appDefault('42', 'Coat hooks a child can reach from the floor and an adult can reach easily.'),
  backSetIn: appDefault('1/16', 'The back stops just short of each end, so its edge never shows past the sides.'),
  bays: defaultChoice(4, 'Four cubbies, top and bottom: one for each of you.'),
  kerf: appDefault('1/8', 'The width of wood a saw blade turns to dust.'),
  keepOffcutsFrom: appDefault('6', 'Leftovers this long are worth labelling and keeping.'),
  materials: {
    panelThickness: checkAtCutting('3/4', 'Edge-glued panels are sold as 3/4" but some are 5/8". Measure yours.'),
    panelWidth: checkAtCutting('16', 'Sold as 16" wide. Some measure 15 1/4". Measure yours.'),
    boardThickness: checkAtCutting('3/4', 'A 1x board is 3/4" thick.'),
    wideBoardWidth: checkAtCutting('11 1/4', 'A 1x12 is really 11 1/4" wide.'),
    railBoardWidth: checkAtCutting('3 1/2', 'A 1x4 is really 3 1/2" wide.'),
    backThickness: checkAtCutting('5/16', 'Grooved plywood paneling is sold as 11/32" and measures about 5/16".'),
    backSheetWidth: checkAtCutting('47 7/8', 'A "4 x 8" sheet of grooved paneling is really 47 7/8" wide.'),
    backSheetLength: checkAtCutting('95 7/8', 'A "4 x 8" sheet of grooved paneling is really 95 7/8" long.'),
  },
};

/** The garage hall tree from Ashley's photo and plan (20 Dec). She now has a table saw. */
export const garageHallTree: HallTreeDesign = {
  projectType: 'hallTree',
  id: 'hall-tree-01',
  name: 'Garage hall tree',
  width: userEntered('48'),
  depth: userEntered('16'),
  height: userEntered('84'),
  overrides: { tools: { tableSaw: userChoice(true) } },
};
