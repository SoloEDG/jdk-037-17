import type { Level } from '../../../shared/levels';

export const levels: Level[] = [
  { id: 1, name: '浅层晶脉', seed: 37917, moves: 18,
    objectives: [{ color: 'emerald', count: 12 }, { color: 'amber', count: 10 }], armor: [] },
  { id: 2, name: '凝霜断层', seed: 10832, moves: 20,
    objectives: [{ armor: 8 }, { color: 'sapphire', count: 18 }],
    armor: [[19, 1], [20, 1], [27, 2], [28, 2], [35, 1], [36, 1]],
    starters: [[27, 'row'], [28, 'column']] },
  { id: 3, name: '棱镜矿心', seed: 62859, moves: 23,
    objectives: [{ armor: 14 }, { color: 'violet', count: 22 }, { color: 'ruby', count: 18 }],
    armor: [[18, 2], [19, 1], [20, 1], [26, 2], [27, 2], [28, 2], [34, 1], [35, 1], [36, 2]],
    starters: [[27, 'prism'], [28, 'burst']] },
  { id: 4, name: '清霜关', seed: 73017, moves: 24,
    objectives: [{ armor: 10 }, { evacuation: 2 }],
    armor: [[12, 1], [13, 1], [20, 2], [21, 1], [28, 2], [29, 2], [36, 1], [37, 2], [44, 2], [45, 1], [52, 1], [53, 2]],
    evacuation: {
      target: 2,
      activeMiners: [19],
      buriedMiners: [37, 53],
      exits: [17, 22],
      exitLabels: ['西出口', '东出口'],
      shelters: [18, 19, 20, 25, 26, 27, 44, 45, 52, 53, 59, 60, 61, 62],
      defaultMode: 'conservative',
      // A bead falls through the west exit at sub-step 2 and settles below it.
      previewMiner: 19,
      previewTracks: [
        { id: '落珠·西廊', path: [1, 9, 17, 25, 33] },
      ],
    },
  },
];
