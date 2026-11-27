import { SIZE, position, type Grid } from '../../../shared/board';
import { cellIndex, type BeadTrack } from '../../../shared/evacuation';

/**
 * Reconstruct conservative one-cell fall tracks from a pre-clear board,
 * the indices removed by a wave, and its settled board. Spawn offsets follow
 * the low-to-high refill order used by the board generator.
 */
export function deriveFallTracks(beforeWave: Grid, cleared: number[], settled: Grid, width = SIZE): BeadTrack[] {
  const afterClear = beforeWave.pieces.slice();
  for (const index of cleared) afterClear[index] = null;

  const beforeIndexById = new Map<number, number>();
  afterClear.forEach((piece, index) => {
    if (piece) beforeIndexById.set(piece.id, index);
  });

  const newByColumn = new Map<number, number[]>();
  settled.pieces.forEach((piece, index) => {
    if (!piece) return;
    if (!beforeIndexById.has(piece.id)) {
      const { x } = position(index);
      if (!newByColumn.has(x)) newByColumn.set(x, []);
      newByColumn.get(x)!.push(index);
    }
  });
  for (const indexes of newByColumn.values()) indexes.sort((a, b) => b - a); // bottom first

  const tracks: BeadTrack[] = [];
  settled.pieces.forEach((piece, finalIndex) => {
    if (!piece) return;
    const initialIndex = beforeIndexById.get(piece.id);
    const finalPos = position(finalIndex);
    if (initialIndex !== undefined) {
      const initialPos = position(initialIndex);
      if (initialPos.x === finalPos.x && initialIndex !== finalIndex && finalPos.y > initialPos.y) {
        tracks.push({
          id: piece.id,
          path: Array.from({ length: finalPos.y - initialPos.y + 1 }, (_, step) => cellIndex(finalPos.x, initialPos.y + step, width)),
        });
      }
      return;
    }

    const columnNew = newByColumn.get(finalPos.x) ?? [];
    const bottomOrder = columnNew.indexOf(finalIndex);
    tracks.push({
      id: piece.id,
      start: bottomOrder + 1,
      path: Array.from({ length: finalPos.y + 1 }, (_, y) => cellIndex(finalPos.x, y, width)),
    });
  });
  return tracks;
}

export function offsetTracks(tracks: BeadTrack[], offset: number): BeadTrack[] {
  return tracks.map(track => ({ ...track, start: (track.start ?? 0) + offset }));
}

export function trackDuration(tracks: BeadTrack[], width = SIZE): number {
  return tracks.reduce((max, track) => {
    const path = track.path ?? track.positions ?? track.cells ?? [];
    return Math.max(max, (track.start ?? 0) + path.length);
  }, 0);
}
