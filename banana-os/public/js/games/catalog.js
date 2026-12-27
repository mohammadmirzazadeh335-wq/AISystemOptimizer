// Catalogue of built-in arcade games. Shared by Banana Arcade and Game Center.
import { mountSnake, mount2048, mountTicTacToe, mountMinesweeper, mountSudoku, mountPong } from './views.js';
import { mountChess, mountConnect4, mountSolitaire } from './boardViews.js';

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
  {
    id: 'chess', name: 'Chess', icon: 'chess', tone: 'graphite', category: 'Strategy',
    modes: [{ id: 'ai', label: 'vs Computer' }, { id: '2p', label: '2 Players' }],
    desc: 'Full rules: castling, en passant, promotion, check, checkmate, stalemate and the fifty-move rule.',
    controls: 'Mouse · arrows + Enter · D-pad + A',
    mount: (body, mode) => mountChess(body, mode),
  },
  {
    id: 'connect4', name: 'Connect Four', icon: 'circle', tone: 'banana', category: 'Strategy',
    modes: [{ id: 'ai', label: 'vs Computer' }, { id: '2p', label: '2 Players' }],
    desc: 'Drop discs into seven columns. Get four in a row horizontally, vertically or diagonally before your opponent does.',
    controls: 'Click · ← → + Enter · D-pad + A',
    mount: (body, mode) => mountConnect4(body, mode),
  },
  {
    id: 'solitaire', name: 'Solitaire', icon: 'spade', tone: 'purple', category: 'Cards',
    modes: [{ id: '1p', label: 'Klondike' }],
    desc: 'Classic Klondike. Build the tableau in alternating colours and send each suit up to its foundation. Undo is unlimited.',
    controls: 'Click · double-click to auto-play · D-pad + A',
    mount: (body) => mountSolitaire(body),
  },
];

export function arcadeGame(id) {
  return ARCADE_GAMES.find((g) => g.id === id) || null;
}
