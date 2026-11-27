import { Board, collapse } from 'miaoda-game-match3-core';
import { SIZE, cellIndex, position, type Grid, type Piece } from '../../../shared/board';
import type { PieceSource } from '../model/source';

function collapseWithBlockers(grid: Grid, blockers: Set<number>, source: PieceSource, width: number, height: number): Grid {
  const next: (Piece | null)[] = Array.from({ length: width * height }, () => null);
  const spawnPiece = () => source.piece(source.color());

  for (let x = 0; x < width; x++) {
    const obstacleRows: number[] = [];
    for (let y = 0; y < height; y++) {
      if (blockers.has(cellIndex(x, y, width))) obstacleRows.push(y);
    }

    let segmentBottom = height - 1;
    for (let o = obstacleRows.length - 1; o >= -1; o--) {
      const obstacleRow = o >= 0 ? obstacleRows[o] : -1;
      const segmentTop = obstacleRow + 1;
      const segmentBottomCurrent = segmentBottom;
      if (segmentTop <= segmentBottomCurrent) {
        let writeY = segmentBottomCurrent;
        for (let y = segmentBottomCurrent; y >= segmentTop; y--) {
          const index = cellIndex(x, y, width);
          const piece = grid.pieces[index];
          if (piece) {
            next[cellIndex(x, writeY, width)] = piece;
            writeY--;
          }
        }
        // Only the segment connected to the top boundary receives new beads.
        if (segmentTop === 0) {
          for (let y = writeY; y >= segmentTop; y--) {
            next[cellIndex(x, y, width)] = spawnPiece();
          }
        }
      }
      segmentBottom = obstacleRow - 1;
    }
  }

  return { ...grid, pieces: next };
}

export function settle(grid: Grid, source: PieceSource): Grid {
  const blockers = new Set<number>([
    ...(grid.blockers ?? []),
    ...(grid.miners?.map(miner => miner.index) ?? []),
  ]);
  const width = SIZE;
  const height = SIZE;

  if (blockers.size) {
    return collapseWithBlockers(grid, blockers, source, width, height);
  }

  const board = new Board({ width, height });
  const pieces = new Map<number, Piece>();
  grid.pieces.forEach((piece, index) => {
    const { x, y } = position(index);
    if (piece) pieces.set(piece.id, piece);
    board.set(x, y, piece?.id ?? null);
  });
  collapse(board, () => {
    const piece = source.piece(source.color());
    pieces.set(piece.id, piece);
    return piece.id;
  });
  return {
    ...grid,
    pieces: grid.pieces.map((_, index) => {
      const { x, y } = position(index);
      return pieces.get(Number(board.get(x, y))) ?? null;
    }),
  };
}

/** Pack existing beads around moved miners without creating replacement beads. */
export function packAroundMiners(grid: Grid, miners: { index: number }[]): Grid {
  const blockers = new Set(miners.map(miner => miner.index));
  const next = Array.from({ length: SIZE * SIZE }, () => null as Piece | null);
  for (let x = 0; x < SIZE; x++) {
    let writeY = SIZE - 1;
    for (let y = SIZE - 1; y >= 0; y--) {
      const index = cellIndex(x, y);
      if (blockers.has(index)) continue;
      const piece = grid.pieces[index];
      if (piece) {
        while (writeY >= 0 && blockers.has(cellIndex(x, writeY))) writeY--;
        if (writeY >= 0) {
          next[cellIndex(x, writeY)] = piece;
          writeY--;
        }
      }
    }
  }
  return { ...grid, pieces: next, miners: grid.miners };
}
