/**
 * ============================================================================
 * BLANKJEEBA GAMES LIST (/games)
 * ============================================================================
 * How to add a new game later:
 *   1. Copy your new game's .html file into the `public/games/` folder.
 *   2. Add one new line inside `GAMES` below, like this:
 *        { name: 'My New Game', file: '/games/my-new-game.html' },
 *      (You can also add an optional `description: 'Short tagline'`.)
 *   That's it! The Games page will show it automatically.
 * ============================================================================
 */

export interface GameItem {
  name: string;
  file: string;
  description?: string;
}

export const GAMES: GameItem[] = [
  { name: 'Jeeba Jeopardy L33', file: '/games/jeeba-jeopardy-lesson-33.html' },
  {
    name: 'Jeeba Math',
    description: 'Type fast, defeat the monsters',
    file: '/games/jeeba-math.html',
  },
  {
    name: 'Jeeba Typing',
    description: '100 levels, English & Hindi touch typing',
    file: '/games/jeeba-typing.html',
  },
  {
    name: 'Jeeba Ride',
    description: 'Explore a stylised New York City with Jeeba',
    file: '/games/jeeba-ride/index.html',
  },
];
