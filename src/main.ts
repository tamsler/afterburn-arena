import './ui/style.css';
import { Game } from './game';
import { loadSettings } from './settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function fail(message: string): void {
  $('error').hidden = false;
  $('error').querySelector('p')!.textContent = message;
}

if (!document.createElement('canvas').getContext('webgl2')) {
  fail('This browser or computer does not provide WebGL 2, which the game needs. Try a current version of Chrome, Edge, Firefox or Safari, and check that hardware acceleration is turned on.');
} else {
  try {
    const game = new Game($<HTMLCanvasElement>('view'), $('hud'), $('menu'), loadSettings());
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) Object.assign(window, { game });
    game.run();
  } catch (error) {
    console.error(error);
    fail('The 3D view could not be started. Reload the page, and check that hardware acceleration is turned on in your browser.');
  }
}
