// Catalogue of built-in arcade games. Shared by Banana Arcade and Game Center.
import { mountSnake, mount2048, mountTicTacToe, mountMinesweeper, mountSudoku, mountPong } from './views.js';

export const ARCADE_GAMES = [
  {
    id: 'snake', name: 'Snake', icon: 'sparkle', tone: 'purple', category: 'Classic',
    modes: [{ id: '1p', label: 'Solo' }],
    desc: 'Grow your snake by eating food. Do not hit the walls or yourself.',
    controls: 'Arrows / WASD / D-pad',
    mount: (body) => mountSnake(body),
  },
  {
    id: 'pong', name: 'Pong', icon: 'control', tone: 'banana', category: 'Classic',
    modes: [{ id: 'ai', label: 'vs Computer' }, { id: '2p', label: '2 Players' }],
    desc: 'The original paddle duel. First to 7 points wins. Share one keyboard or use two controllers.',
    controls: 'W/S and ↑/↓ · left stick or D-pad',
    mount: (body, mode) => mountPong(body, { twoPlayer: mode === '2p' }),
  },
  {
    id: '2048', name: '2048', icon: 'grid', tone: 'gold', category: 'Puzzle',
    modes: [{ id: '1p', label: 'Solo' }],
    desc: 'Slide and merge tiles to reach 2048. Plan ahead: the board fills up fast.',
    controls: 'Arrows / WASD / D-pad',
    mount: (body) => mount2048(body),
  },
  {
    id: 'tictactoe', name: 'Tic Tac Toe', icon: 'flag', tone: 'purple', category: 'Classic',
    modes: [{ id: '2p', label: '2 Players' }, { id: 'ai', label: 'vs Computer' }],
    desc: 'Three in a row wins. The computer plays perfectly, so aim for a draw at least.',
    controls: 'Mouse · arrows + Enter · D-pad + A',
    mount: (body, mode) => mountTicTacToe(body, mode),
  },
  {
    id: 'minesweeper', name: 'Minesweeper', icon: 'sun', tone: 'graphite', category: 'Puzzle',
    modes: [{ id: '1p', label: 'Solo' }],
    desc: 'Reveal every safe cell without touching a mine. Numbers show nearby mines.',
    controls: 'Click · right-click flag · F · D-pad + A/B',
    mount: (body) => mountMinesweeper(body),
  },
  {
    id: 'sudoku', name: 'Sudoku', icon: 'chart', tone: 'banana', category: 'Puzzle',
    modes: [{ id: '1p', label: 'Solo' }],
    desc: 'Fill every row, column and 3×3 box with 1 to 9. A new puzzle every time.',
    controls: 'Click + 1–9 · arrows · D-pad + A',
    mount: (body) => mountSudoku(body),
  },
];

export function arcadeGame(id) {
  return ARCADE_GAMES.find((g) => g.id === id) || null;
}
