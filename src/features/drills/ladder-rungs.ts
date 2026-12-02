import { toFen, type Fen } from '@/domain'

/**
 * The calculation ladder's rungs: content, like the puzzle pack, not user data.
 *
 * Each rung is a start position, a line of moves to hold in the head, and the move that
 * follows. Every line is a forcing sequence from the Opera Game (Paris, 1858) or a
 * well-known mating pattern. Rungs get deeper two moves at a time.
 */
export interface LadderRung {
  readonly id: string
  /** How many moves the learner holds before the answer: 2, 4 or 6. */
  readonly depth: 2 | 4 | 6
  readonly title: string
  readonly fen: Fen
  /** SAN, in order, from `fen`. */
  readonly line: readonly string[]
  /** The move after the line. */
  readonly target: string
  readonly source: string
  readonly why: string
}

export const LADDER_RUNGS: readonly LadderRung[] = [
  {
    id: 'c1',
    depth: 2,
    title: 'Two moves, then strike',
    fen: toFen('4kb1r/p2r1ppp/4qn2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 2 15'),
    line: ['Bxd7+', 'Nxd7'],
    target: 'Qb8+',
    source: 'Opera Game, Paris 1858',
    why: 'After 15…Nxd7 the d-file is open and the knight on d7 is the only thing covering d8. 16.Qb8+! drags it away, and 17.Rd8# follows: the bishop on g5 covers e7.',
  },
  {
    id: 'c2',
    depth: 2,
    title: 'The knight comes back',
    fen: toFen('4r2k/6pp/8/6N1/2Q5/8/6PP/6K1 w - - 0 1'),
    line: ['Nf7+', 'Kg8'],
    target: 'Nh6+',
    source: 'Smothered mate pattern',
    why: 'Nh6+ is double check: the knight checks, and moving it opens the queen’s diagonal from c4 to g8. Against double check only the king can move, and h8 is its only square.',
  },
  {
    id: 'c3',
    depth: 4,
    title: 'The queen offer',
    fen: toFen('4r2k/6pp/8/6N1/2Q5/8/6PP/6K1 w - - 0 1'),
    line: ['Nf7+', 'Kg8', 'Nh6+', 'Kh8'],
    target: 'Qg8+',
    source: 'Smothered mate pattern',
    why: 'Qg8+! The king can’t take because the knight on h6 covers g8, so the rook must. Now the king is boxed in by its own rook and pawns.',
  },
  {
    id: 'c4',
    depth: 4,
    title: 'After the grab',
    fen: toFen('r1b1kbnr/pppp1Npp/8/6q1/2BnP3/8/PPPP1PPP/RNBQK2R b KQkq - 0 5'),
    line: ['Qxg2', 'Rf1', 'Qxe4+', 'Be2'],
    target: 'Nf3#',
    source: 'Italian trap',
    why: 'Nf3# The bishop on e2 is pinned to the king by the queen on e4, so it can’t take the knight. The rook on f1 and the queen on d1 take the king’s last squares.',
  },
  {
    id: 'c5',
    depth: 4,
    title: 'Open the d-file',
    fen: toFen('4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2K4R w k - 0 14'),
    line: ['Rd1', 'Qe6', 'Bxd7+', 'Nxd7'],
    target: 'Qb8+',
    source: 'Opera Game, Paris 1858',
    why: 'After 15…Nxd7 the d-file is open and the knight on d7 is the only thing covering d8. 16.Qb8+! drags it away, and 17.Rd8# follows: the bishop on g5 covers e7.',
  },
  {
    id: 'c6',
    depth: 6,
    title: 'Smothered, all the way',
    fen: toFen('4r2k/6pp/8/6N1/2Q5/8/6PP/6K1 w - - 0 1'),
    line: ['Nf7+', 'Kg8', 'Nh6+', 'Kh8', 'Qg8+', 'Rxg8'],
    target: 'Nf7#',
    source: 'Smothered mate pattern',
    why: 'Nf7# The knight returns to f7. The king on h8 is surrounded by its own rook on g8 and pawns on g7 and h7: smothered.',
  },
  {
    id: 'c7',
    depth: 6,
    title: 'Morphy’s finish, from move 13',
    fen: toFen('3rkb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R w k - 3 13'),
    line: ['Rxd7', 'Rxd7', 'Rd1', 'Qe6', 'Bxd7+', 'Nxd7'],
    target: 'Qb8+',
    source: 'Opera Game, Paris 1858',
    why: 'After 15…Nxd7 the d-file is open and the knight on d7 is the only thing covering d8. 16.Qb8+! drags it away, and 17.Rd8# follows: the bishop on g5 covers e7.',
  },
]

export const LADDER_DEPTHS = [2, 4, 6] as const
