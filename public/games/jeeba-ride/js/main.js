import * as THREE from '../vendor/three.min.js';
import { RoomEnvironment } from '../vendor/three.min.js';
import { loadSave, hasSavedProgress, writeSave, resetProgress } from './save.js';
import { SoundEngine } from './audio.js';
import { WeatherSystem } from './weather.js';
import { VehicleController, VEHICLE_ORDER, VEHICLE_SPECS } from './vehicle.js';
import { NYCWorld } from './world.js';
import { InteriorManager } from './interiors.js';
import { PlacesManager, HIDDEN_PLACES } from './places.js';
import { GameUI } from './ui.js';

// Jeeba Ride Main Entry Point

const canvas = document.getElementById('gameCanvas');

// Software WebGL check for graceful performance tuning
const glCheck = canvas.getContext('webgl2') || canvas.getContext('webgl');
let rendererInfo = '';
if (glCheck) {
  const dbg = glCheck.getExtension('WEBGL_debug_renderer_info');
  if (dbg) rendererInfo = glCheck.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '';
}
const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererInfo);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isSoftwareGl,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
if (!isSoftwareGl) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 1100);
scene.add(camera);

let saveState = loadSave();
const sound = new SoundEngine();
sound.applySettings(saveState);

const weather = new WeatherSystem(scene, renderer, sound, isSoftwareGl);
const world = new NYCWorld(scene, weather);
const vehicle = new VehicleController(scene);
vehicle.attachFppToCamera(camera);
const interiors = new InteriorManager(scene);
const places = new PlacesManager(scene);

let gameStarted = false;
let contextLost = false;
let savedOutdoorPos = null;
let autoSaveTimer = 0;

// Camera orbit / mouse-look state
let camYawOffset = 0;
let camPitch = 0.14;
let isDraggingMouse = false;
const camTargetPos = new THREE.Vector3();
const camLookAt = new THREE.Vector3();

const input = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  shift: false,
  brake: false,
};

const ui = new GameUI({
  onStart(useSaved) {
    sound.unlock();
    if (!useSaved) {
      saveState = resetProgress(true, saveState);
    }
    applyFullStateToWorld();
    gameStarted = true;
    ui.hideStartScreen();
    ui.showToast('Welcome to New York! Press [H] for nearest place hint or [Esc] for Settings.', 5.0);
  },
  onSettingChange(patch) {
    saveState = { ...saveState, ...patch };
    if (patch.vehicle) {
      vehicle.setVehicle(saveState.vehicle);
      ui.showToast(`Switched to ${VEHICLE_SPECS[saveState.vehicle].name}`);
    }
    if (patch.weather) weather.setWeather(saveState.weather);
    if (patch.time) weather.setTime(saveState.time);
    if (patch.camera) vehicle.setCameraMode(saveState.camera);
    if (patch.quality) weather.setQuality(saveState.quality);
    sound.applySettings(saveState);
    ui.syncSettingsUI(saveState);
    writeSave(saveState);
  },
  onRefreshChecklist() {
    ui.renderChecklist(saveState.foundPlaces, saveState.visitedInteriors);
  },
  onResetProgress() {
    saveState = resetProgress(true, saveState);
    if (interiors.activeId) exitCurrentInterior(false);
    applyFullStateToWorld();
    ui.showToast('Progress reset. Fresh ride started!');
  },
  onTogglePhoto() {
    ui.setPhotoMode(!ui.photoMode);
  },
  onCapturePhoto() {
    renderer.render(scene, camera);
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `jeeba-ride-nyc-${Date.now()}.png`;
    a.click();
    ui.showToast('Photo saved!');
  },
});

function applyFullStateToWorld() {
  weather.setWeather(saveState.weather);
  weather.setTime(saveState.time);
  weather.setQuality(saveState.quality);
  vehicle.setVehicle(saveState.vehicle);
  vehicle.setCameraMode(saveState.camera);
  places.loadFound(saveState.foundPlaces);

  const gy = world.getGroundY(saveState.lastPos.x, saveState.lastPos.z);
  vehicle.setPosition(saveState.lastPos.x, gy, saveState.lastPos.z, saveState.lastPos.yaw);
  camYawOffset = 0;
  camPitch = 0.14;
  ui.syncSettingsUI(saveState);
}

function enterInterior(door) {
  sound.playDoorTransition();
  ui.pulseFade();
  savedOutdoorPos = {
    x: vehicle.root.position.x,
    y: vehicle.root.position.y,
    z: vehicle.root.position.z,
    yaw: vehicle.yaw,
  };
  world.group.visible = false;
  interiors.enter(door.id);
  camYawOffset = 0;
  camPitch = 0;
  if (!saveState.visitedInteriors.includes(door.id)) {
    saveState.visitedInteriors = [...saveState.visitedInteriors, door.id];
    writeSave(saveState);
  }
  ui.showToast(`Entered ${door.name}. Walk around and use [E] near the Exit door to leave.`);
}

function exitCurrentInterior(playSound = true) {
  if (playSound) sound.playDoorTransition();
  ui.pulseFade();
  interiors.disposeCurrent();
  world.group.visible = true;
  if (savedOutdoorPos) {
    vehicle.setPosition(savedOutdoorPos.x, savedOutdoorPos.y, savedOutdoorPos.z, savedOutdoorPos.yaw);
    savedOutdoorPos = null;
  }
  camYawOffset = 0;
  camPitch = 0.14;
}

// Async chunked bootstrap so loading bar advances visibly without freezing tab
async function initWorldAsync() {
  const yieldFrame = () => new Promise((r) => requestAnimationFrame(r));

  ui.setLoadingProgress(0.18, 'Shaping Manhattan & East River...');
  await yieldFrame();
  world.buildBaseAndWater();

  ui.setLoadingProgress(0.45, 'Raising landmarks & Brooklyn Bridge...');
  await yieldFrame();
  world.buildLandmarksAndBridge();

  ui.setLoadingProgress(0.68, 'Opening 10 NYC shops & terminals...');
  await yieldFrame();
  world.buildEnterableFacades();

  ui.setLoadingProgress(0.86, 'Populating streets, parks & taxis...');
  await yieldFrame();
  world.buildCityBlocksAndProps();

  ui.setLoadingProgress(1.0, 'Ready to explore!');
  applyFullStateToWorld();
  renderer.compile(scene, camera);
  await yieldFrame();
  ui.showStartButtons(hasSavedProgress());
}

// Input listeners
function handleKey(e, isDown) {
  const code = e.code;
  if (code === 'KeyW' || code === 'ArrowUp') input.forward = isDown;
  if (code === 'KeyS' || code === 'ArrowDown') input.backward = isDown;
  if (code === 'KeyA' || code === 'ArrowLeft') input.left = isDown;
  if (code === 'KeyD' || code === 'ArrowRight') input.right = isDown;
  if (code === 'ShiftLeft' || code === 'ShiftRight') input.shift = isDown;
  if (code === 'Space') {
    input.brake = isDown;
    if (gameStarted && !ui.activeModal) e.preventDefault();
  }

  if (!isDown || !gameStarted) return;
  sound.unlock();

  if (code === 'Escape') {
    if (ui.photoMode) {
      ui.setPhotoMode(false);
    } else if (ui.activeModal) {
      ui.closeModals();
    } else {
      ui.toggleModal('pause');
    }
    return;
  }

  if (ui.activeModal) {
    if (code === 'KeyL' && ui.activeModal === 'checklist') ui.closeModals();
    return;
  }

  if (code === 'KeyP') {
    ui.setPhotoMode(!ui.photoMode);
  } else if (code === 'KeyM') {
    ui.toggleMinimap();
  } else if (code === 'KeyL') {
    ui.toggleModal('checklist');
  } else if (code === 'KeyC' && !interiors.activeId) {
    const nextCam = saveState.camera === 'tpp' ? 'fpp' : 'tpp';
    saveState.camera = nextCam;
    vehicle.setCameraMode(nextCam);
    camYawOffset = 0;
    ui.syncSettingsUI(saveState);
    writeSave(saveState);
    ui.showToast(`Camera: ${nextCam === 'fpp' ? 'First-person' : 'Third-person'}`);
  } else if (code === 'KeyV' && !interiors.activeId) {
    const idx = VEHICLE_ORDER.indexOf(saveState.vehicle);
    const nextVeh = VEHICLE_ORDER[(idx + 1) % VEHICLE_ORDER.length];
    saveState.vehicle = nextVeh;
    vehicle.setVehicle(nextVeh);
    ui.syncSettingsUI(saveState);
    writeSave(saveState);
    ui.showToast(`Vehicle: ${VEHICLE_SPECS[nextVeh].name}`);
  } else if (code === 'KeyB' && !interiors.activeId) {
    sound.playBellOrHorn(saveState.vehicle);
  } else if (code === 'KeyR' && !interiors.activeId) {
    const spot = world.getNearestRoadSpot(vehicle.root.position.x, vehicle.root.position.z);
    vehicle.setPosition(spot.x, spot.y, spot.z, spot.yaw);
    ui.showToast('Reset to nearest road');
  } else if (code === 'KeyH') {
    const px = interiors.activeId ? interiors.playerPos.x : vehicle.root.position.x;
    const pz = interiors.activeId ? interiors.playerPos.z : vehicle.root.position.z;
    const nearest = places.getNearestUnfound(px, pz, interiors.activeId);
    if (nearest) {
      ui.showToast(`Hint (${nearest.dist}m away): ${nearest.place.hint}`, 5.5);
    } else {
      ui.showToast('You found all 20 hidden places!');
    }
  } else if (code === 'KeyE') {
    if (interiors.activeId) {
      if (interiors.isNearExit()) {
        exitCurrentInterior(true);
      } else {
        ui.showToast('Walk over to the glowing EXIT [E] door to head back outside.');
      }
    } else {
      const door = world.getNearestDoor(vehicle.root.position.x, vehicle.root.position.z);
      if (door) enterInterior(door);
    }
  }
}

window.addEventListener('keydown', (e) => handleKey(e, true));
window.addEventListener('keyup', (e) => handleKey(e, false));

// Mouse Look: Pointer Lock on click + Drag fallback inside iframes
canvas.addEventListener('click', () => {
  if (!gameStarted || ui.activeModal) return;
  sound.unlock();
  if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
    try {
      const p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Fallback drag look remains active
    }
  }
});

canvas.addEventListener('mousedown', () => { isDraggingMouse = true; });
window.addEventListener('mouseup', () => { isDraggingMouse = false; });

window.addEventListener('mousemove', (e) => {
  if (!gameStarted || ui.activeModal) return;
  const locked = document.pointerLockElement === canvas;
  if (!locked && !isDraggingMouse) return;
  const sens = 0.0028;
  if (interiors.activeId) {
    interiors.playerYaw -= e.movementX * sens;
    interiors.playerPitch = Math.max(-0.9, Math.min(0.9, interiors.playerPitch - e.movementY * sens));
  } else {
    camYawOffset -= e.movementX * sens;
    camPitch = Math.max(-0.22, Math.min(0.75, camPitch + e.movementY * sens));
  }
});

// Touch controls support for mobile/tablet users
document.querySelectorAll('[data-touch]').forEach((btn) => {
  const key = btn.getAttribute('data-touch');
  const setFlag = (v) => {
    sound.unlock();
    if (key === 'fwd') input.forward = v;
    if (key === 'back') input.backward = v;
    if (key === 'left') input.left = v;
    if (key === 'right') input.right = v;
    if (key === 'act' && v) handleKey({ code: 'KeyE', preventDefault() {} }, true);
    if (key === 'horn' && v) handleKey({ code: 'KeyB', preventDefault() {} }, true);
  };
  btn.addEventListener('touchstart', (e) => { e.preventDefault(); setFlag(true); }, { passive: false });
  btn.addEventListener('touchend', (e) => { e.preventDefault(); setFlag(false); }, { passive: false });
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.addEventListener('visibilitychange', () => {
  sound.setVisibilityMuted(document.hidden);
  if (document.hidden) {
    input.forward = input.backward = input.left = input.right = input.shift = input.brake = false;
  }
});

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
});

function updateCamera(dt) {
  if (interiors.activeId) {
    camera.position.set(interiors.playerPos.x, interiors.playerPos.y + 1.68, interiors.playerPos.z);
    const lookX = interiors.playerPos.x - Math.sin(interiors.playerYaw) * Math.cos(interiors.playerPitch) * 6;
    const lookY = interiors.playerPos.y + 1.68 + Math.sin(interiors.playerPitch) * 6;
    const lookZ = interiors.playerPos.z - Math.cos(interiors.playerYaw) * Math.cos(interiors.playerPitch) * 6;
    camera.lookAt(lookX, lookY, lookZ);
    return;
  }

  const spec = VEHICLE_SPECS[vehicle.type];
  const vx = vehicle.root.position.x;
  const vy = vehicle.root.position.y;
  const vz = vehicle.root.position.z;

  if (saveState.camera === 'fpp') {
    const totalYaw = vehicle.yaw + camYawOffset * 0.45;
    const cosY = Math.cos(vehicle.yaw);
    const sinY = Math.sin(vehicle.yaw);
    const eyeX = vx - sinY * spec.fppZ;
    const eyeY = vy + spec.fppHeight;
    const eyeZ = vz - cosY * spec.fppZ;
    camera.position.set(eyeX, eyeY, eyeZ);
    camLookAt.set(
      eyeX - Math.sin(totalYaw) * 10,
      eyeY - camPitch * 4.5,
      eyeZ - Math.cos(totalYaw) * 10
    );
    camera.lookAt(camLookAt);
  } else {
    // Smooth third-person orbit camera gently returning behind rider if not looking manually
    if (!isDraggingMouse && document.pointerLockElement !== canvas) {
      camYawOffset *= Math.max(0, 1 - dt * 1.4);
    }
    const camYaw = vehicle.yaw + camYawOffset;
    const dist = spec.camDist;
    const h = spec.camHeight + camPitch * 3.2;
    camTargetPos.set(
      vx + Math.sin(camYaw) * dist,
      Math.max(vy + 0.8, vy + h),
      vz + Math.cos(camYaw) * dist
    );
    camera.position.lerp(camTargetPos, Math.min(1, dt * 10));
    camLookAt.set(vx, vy + 1.25, vz);
    camera.lookAt(camLookAt);
  }
}

// Frame loop with software-WebGL fence pacing when needed
let lastTime = performance.now();
function frame(now) {
  if (!isSoftwareGl) requestAnimationFrame(frame);
  if (contextLost || document.hidden) {
    lastTime = now;
    if (isSoftwareGl) setTimeout(() => frame(performance.now()), 50);
    return;
  }

  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  const isPaused = !gameStarted || Boolean(ui.activeModal);
  const inInt = Boolean(interiors.activeId);

  if (!isPaused) {
    if (inInt) {
      interiors.update(dt, input, sound, saveState.weather, saveState.time);
      ui.setInteractPrompt(interiors.isNearExit() ? 'Press [E] to exit back to NYC' : '');
    } else {
      vehicle.update(dt, input, world, saveState.time, saveState.weather, false);
      world.updateSteam(dt);
      const nearDoor = world.getNearestDoor(vehicle.root.position.x, vehicle.root.position.z);
      ui.setInteractPrompt(nearDoor ? `Press [E] to enter ${nearDoor.name}` : '');
    }

    const px = inInt ? interiors.playerPos.x : vehicle.root.position.x;
    const py = inInt ? interiors.playerPos.y : vehicle.root.position.y;
    const pz = inInt ? interiors.playerPos.z : vehicle.root.position.z;

    places.update(dt, px, py, pz, interiors.activeId, saveState.showHintArrow, (place, totalCount) => {
      if (!saveState.foundPlaces.includes(place.id)) {
        saveState.foundPlaces = [...saveState.foundPlaces, place.id];
        writeSave(saveState);
        ui.syncSettingsUI(saveState);
      }
      const allDone = totalCount >= HIDDEN_PLACES.length;
      sound.playDiscoveryChime(allDone);
      ui.showToast(`Hidden place found: ${place.name}! (${totalCount}/20)`, 5.2);
      if (allDone) {
        document.getElementById('winVisitedText').textContent = `${saveState.visitedInteriors.length}/10 interiors visited`;
        ui.toggleModal('win');
      }
    });

    autoSaveTimer += dt;
    if (!inInt && autoSaveTimer > 3.0) {
      autoSaveTimer = 0;
      saveState.lastPos = {
        x: Math.round(vehicle.root.position.x * 10) / 10,
        z: Math.round(vehicle.root.position.z * 10) / 10,
        yaw: Math.round(vehicle.yaw * 100) / 100,
      };
      writeSave(saveState);
    }
  } else if (!gameStarted) {
    // Gentle scenic camera orbit over Midtown before clicking Start
    const t = now * 0.00018;
    camera.position.set(-40 + Math.cos(t) * 58, 22, 12 + Math.sin(t) * 58);
    camera.lookAt(-40, 8, -20);
  }

  const focusX = inInt ? 0 : vehicle.root.position.x;
  const focusZ = inInt ? 0 : vehicle.root.position.z;
  weather.update(dt, focusX, focusZ, inInt);

  const subDist = inInt ? 999 : world.getNearestSubwayDist(vehicle.root.position.x, vehicle.root.position.z);
  sound.update(dt, {
    paused: isPaused,
    inInterior: inInt,
    vehicle: saveState.vehicle,
    speed: vehicle.speed,
    maxSpeed: VEHICLE_SPECS[saveState.vehicle].maxSpeed,
    weather: saveState.weather,
    time: saveState.time,
    nearestSubwayDist: subDist,
  });

  if (gameStarted) {
    updateCamera(dt);
    const px = inInt ? interiors.playerPos.x : vehicle.root.position.x;
    const pz = inInt ? interiors.playerPos.z : vehicle.root.position.z;
    const yaw = inInt ? interiors.playerYaw : vehicle.yaw;
    ui.updateHUD(dt, vehicle.speed, yaw, px, pz, saveState.foundPlaces, world, inInt);
  }

  renderer.render(scene, camera);

  if (isSoftwareGl) {
    const gl = renderer.getContext();
    if (gl && gl.fenceSync) {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
          gl.deleteSync(sync);
          requestAnimationFrame(frame);
        } else {
          setTimeout(poll, 16);
        }
      };
      setTimeout(poll, 16);
    } else {
      requestAnimationFrame(frame);
    }
  }
}

initWorldAsync();
requestAnimationFrame(frame);
