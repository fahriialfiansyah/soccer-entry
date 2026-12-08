// Boot and the frame loop. The app moves between four screens: title, match, paused and the
// half-time / full-time report. The match advances in fixed steps (slowed down for a goal), the
// human controls are read once per frame, and every match event reaches the sound.
//
// ?shot=title|play|goal|kickoff|end stages that scene for a screenshot instead of running the loop,
// paints it and sets window.__shotReady.
import { MATCH, STEP } from './config.js';
import { CLUBS } from './clubs.js';
import { createAudio } from './audio.js';
import { snapCamera, updateCameraFrame } from './camera.js';
import { createInput } from './input.js';
import { updateControl } from './human-control.js';
import { createMenuState, drawPause, drawReport, drawTitle } from './menus.js';
import { advanceScene, aimCamera, createScene, timeScale } from './scene.js';
import { drawScene } from './render-scene.js';
import { stageShot } from './shots.js';
import { updateCrowd } from './crowd.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);

function fit(scene) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene.cam.width = w;
  scene.cam.height = h;
  updateCameraFrame(scene.cam);
}

function runShot(name) {
  const staged = stageShot(name);
  fit(staged.scene);
  snapCamera(staged.scene.cam, staged.scene.view, staged.focusX, staged.focusY);
  fit(staged.scene);
  drawScene(ctx, staged.scene, staged.overlay ? 'none' : 'full');
  if (staged.overlay === 'title') drawTitle(ctx, staged.scene.cam, staged.menu, 0);
  if (staged.overlay === 'report') drawReport(ctx, staged.scene.cam, staged.scene.world, true);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  const menu = createMenuState();
  let screen = 'title';
  let scene = titleScene();
  let areas = [];
  let accumulator = 0;
  let last = performance.now();
  let clock = 0;

  function titleScene() {
    const s = createScene({ home: menu.home, away: menu.away, seed: 3, humanTeam: -1 });
    s.view = 'wide';
    snapCamera(s.cam, 'wide');
    return s;
  }

  function startMatch() {
    scene = createScene({
      home: menu.home,
      away: menu.away,
      seed: Math.floor(Math.random() * 1e9),
      halfSeconds: MATCH.halfOptions[menu.length],
      difficulty: menu.difficulty,
      humanTeam: 0,
    });
    screen = 'match';
    accumulator = 0;
  }

  function onEvent(e) {
    if (e.type === 'kick') audio.kick(e.power);
    else if (e.type === 'whistle') audio.whistle(e.kind);
    else if (e.type === 'goal') audio.roar();
    else if (e.type === 'miss' || (e.type === 'save' && e.kind === 'parry')) audio.ooh();
    else if (e.type === 'post') {
      audio.woodwork();
      audio.ooh();
    }
    if (e.type === 'goal') {
      const t = scene.world.teams[e.team];
      status.textContent = `Goal for ${t.club.name}. ${scene.world.teams[0].score} - ${scene.world.teams[1].score}`;
    }
  }

  function cycleClub(key, delta) {
    const other = key === 'home' ? menu.away : menu.home;
    let v = menu[key];
    do v = (v + delta + CLUBS.length) % CLUBS.length;
    while (v === other);
    menu[key] = v;
    scene = titleScene();
  }

  function changeRow(row, delta) {
    if (row === 0) cycleClub('home', delta);
    else if (row === 1) cycleClub('away', delta);
    else if (row === 2) menu.length = (menu.length + delta + MATCH.halfOptions.length) % MATCH.halfOptions.length;
    else if (row === 3) menu.difficulty = (menu.difficulty + delta + 3) % 3;
  }

  function handleTitle() {
    if (input.wasPressed('ArrowUp', 'KeyW')) menu.row = (menu.row + 4) % 5;
    if (input.wasPressed('ArrowDown', 'KeyS')) menu.row = (menu.row + 1) % 5;
    if (input.wasPressed('ArrowLeft', 'KeyA')) changeRow(menu.row, -1);
    if (input.wasPressed('ArrowRight', 'KeyD')) changeRow(menu.row, 1);
    if (input.wasPressed('Enter', 'Space') && (menu.row === 4 || input.wasPressed('Enter'))) startMatch();
    for (const c of input.takeClicks()) {
      const hit = areas.find((a) => c.x >= a.x && c.x <= a.x + a.w && c.y >= a.y && c.y <= a.y + a.h);
      if (!hit) continue;
      if (hit.id === 'start') startMatch();
      else if (hit.id.startsWith('row-')) menu.row = Number(hit.id.slice(4));
      else {
        const [id, dir] = hit.id.split('-');
        const row = ['home', 'away', 'length', 'difficulty'].indexOf(id);
        menu.row = row;
        changeRow(row, dir === 'next' ? 1 : -1);
      }
    }
  }

  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    clock += dt;
    if (input.wasPressed('KeyM')) audio.toggleMute();
    if (screen === 'title') {
      handleTitle();
      if (screen === 'title') {
        updateCrowd(scene.crowd, scene.world, dt);
        aimCamera(scene, dt);
      }
    } else if (screen === 'match') {
      if (input.wasPressed('KeyP', 'Escape')) screen = 'paused';
      updateControl(scene.control, scene.world, input, scene.cam, dt);
      accumulator += dt * timeScale(scene);
      while (accumulator >= STEP) {
        advanceScene(scene, STEP, onEvent);
        accumulator -= STEP;
      }
      const w = scene.world;
      if ((w.phase === 'halftime' || w.phase === 'fulltime') && w.phaseTime > 2) screen = 'report';
      scene.view = w.phase === 'halftime' || w.phase === 'fulltime' ? 'wide' : 'play';
      aimCamera(scene, dt);
      input.takeClicks();
    } else if (screen === 'paused') {
      if (input.wasPressed('KeyP', 'Escape') || input.takeClicks().length) screen = 'match';
      else if (input.wasPressed('KeyR')) startMatch();
      else if (input.wasPressed('KeyT')) {
        screen = 'title';
        scene = titleScene();
      }
    } else if (screen === 'report') {
      const w = scene.world;
      updateCrowd(scene.crowd, w, dt);
      const go = input.wasPressed('Enter', 'Space') || input.takeClicks().length > 0;
      if (input.wasPressed('KeyT')) {
        screen = 'title';
        scene = titleScene();
      } else if (go && w.phase === 'halftime') {
        w.startSecondHalf();
        screen = 'match';
      } else if (go) startMatch();
    }
    if (input.wasPressed('Enter', 'Space', 'Mouse0', 'KeyJ', 'KeyW', 'ArrowUp')) audio.unlock();
    audio.setCrowd(Math.min(1, scene.crowd.hum * 0.8 + Math.max(...scene.crowd.cheer) + scene.crowd.ooh * 0.5));

    fit(scene);
    drawScene(ctx, scene, screen === 'title' || screen === 'report' ? 'none' : 'full');
    if (screen === 'title') areas = drawTitle(ctx, scene.cam, menu, clock);
    else if (screen === 'paused') areas = drawPause(ctx, scene.cam);
    else if (screen === 'report') areas = drawReport(ctx, scene.cam, scene.world, scene.world.phase === 'fulltime');
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (shot) runShot(shot);
else runGame();
