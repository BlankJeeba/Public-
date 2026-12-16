/**
 * ============================================================================
 * BLANKJEEBA GAMES LIST (/games)
 * ============================================================================
 * How to add a new game later:
 *   1. Copy your new game's .html file into the `public/games/` folder.
 *   2. Add one new line inside `GAMES` below, like this:
 *        { name: 'My New Game', file: '/games/my-new-game.html' },
 *   That's it! The Games page will show it automatically.
 * ============================================================================
 */

export interface GameItem {
  name: string;
  file: string;
}

export const GAMES: GameItem[] = [
  { name: 'Jeeba Jeopardy L33', file: '/games/jeeba-jeopardy-lesson-33.html' },
];
