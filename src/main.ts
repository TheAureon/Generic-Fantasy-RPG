import './ui/styles.css';
import { Game } from './game/Game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const game = new Game(canvas);
// exposed for debugging and automated tests
(window as unknown as { game: Game }).game = game;
game.init().catch((e) => {
  console.error(e);
  const ui = document.getElementById('ui')!;
  ui.innerHTML = `<div class="loading"><h1>Something went wrong</h1><p>${String(e)}</p></div>`;
});
