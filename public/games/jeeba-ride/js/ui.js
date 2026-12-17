import { HIDDEN_PLACES } from './places.js';
import { INTERIOR_META } from './interiors.js';
import { VEHICLE_ORDER, VEHICLE_SPECS } from './vehicle.js';

// HUD, Start/Loading Screen, Pause & Settings Modal, Checklist, Help, Photo Mode & All-20 Celebration

export class GameUI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.el = {
      startScreen: document.getElementById('startScreen'),
      loadingBox: document.getElementById('loadingBox'),
      loadingFill: document.getElementById('loadingFill'),
      loadingText: document.getElementById('loadingText'),
      startActions: document.getElementById('startActions'),
      btnContinue: document.getElementById('btnContinue'),
      btnNewGame: document.getElementById('btnNewGame'),

      hud: document.getElementById('hud'),
      btnBackGames: document.getElementById('btnBackGames'),
      foundBadge: document.getElementById('foundBadge'),
      weatherBadge: document.getElementById('weatherBadge'),
      compassStrip: document.getElementById('compassStrip'),
      speedValue: document.getElementById('speedValue'),
      vehicleValue: document.getElementById('vehicleValue'),
      interactPrompt: document.getElementById('interactPrompt'),
      toast: document.getElementById('toast'),
      minimapWrap: document.getElementById('minimapWrap'),
      minimapCanvas: document.getElementById('minimapCanvas'),

      fadeOverlay: document.getElementById('fadeOverlay'),
      photoBar: document.getElementById('photoBar'),
      btnSavePhoto: document.getElementById('btnSavePhoto'),
      btnExitPhoto: document.getElementById('btnExitPhoto'),

      pauseModal: document.getElementById('pauseModal'),
      checklistModal: document.getElementById('checklistModal'),
      helpModal: document.getElementById('helpModal'),
      winModal: document.getElementById('winModal'),
      confettiCanvas: document.getElementById('confettiCanvas'),
    };

    this.mmCtx = this.el.minimapCanvas.getContext('2d');
    this.toastTimer = 0;
    this.minimapVisible = true;
    this.photoMode = false;
    this.activeModal = null; // 'pause' | 'checklist' | 'help' | 'win' | null
    this.confirmResetPending = false;
    this.confettiPieces = [];
    this.confettiActive = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.el.btnBackGames.addEventListener('click', () => {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'jeeba-back-to-games' }, window.location.origin);
      } else {
        window.location.href = '/games';
      }
    });

    this.el.btnContinue.addEventListener('click', () => this.cb.onStart(true));
    this.el.btnNewGame.addEventListener('click', () => this.cb.onStart(false));

    document.getElementById('btnHudChecklist').addEventListener('click', () => this.toggleModal('checklist'));
    document.getElementById('btnHudHelp').addEventListener('click', () => this.toggleModal('help'));
    document.getElementById('btnHudSettings').addEventListener('click', () => this.toggleModal('pause'));
    this.el.foundBadge.addEventListener('click', () => this.toggleModal('checklist'));

    document.getElementById('btnResume').addEventListener('click', () => this.closeModals());
    document.getElementById('btnCloseChecklist').addEventListener('click', () => this.closeModals());
    document.getElementById('btnCloseHelp').addEventListener('click', () => this.closeModals());
    document.getElementById('btnWinContinue').addEventListener('click', () => {
      this.confettiActive = false;
      this.closeModals();
    });

    this.el.btnSavePhoto.addEventListener('click', () => this.cb.onCapturePhoto());
    this.el.btnExitPhoto.addEventListener('click', () => this.cb.onTogglePhoto());

    // Settings controls inside Pause modal
    const setVehicle = document.getElementById('setVehicle');
    const setWeather = document.getElementById('setWeather');
    const setTime = document.getElementById('setTime');
    const setCamera = document.getElementById('setCamera');
    const setQuality = document.getElementById('setQuality');
    const setMusicOn = document.getElementById('setMusicOn');
    const setMusicVol = document.getElementById('setMusicVol');
    const setSfxOn = document.getElementById('setSfxOn');
    const setSfxVol = document.getElementById('setSfxVol');
    const setAmbientOn = document.getElementById('setAmbientOn');
    const setHintArrow = document.getElementById('setHintArrow');

    const emit = (patch) => this.cb.onSettingChange(patch);
    setVehicle.addEventListener('change', (e) => emit({ vehicle: e.target.value }));
    setWeather.addEventListener('change', (e) => emit({ weather: e.target.value }));
    setTime.addEventListener('change', (e) => emit({ time: e.target.value }));
    setCamera.addEventListener('change', (e) => emit({ camera: e.target.value }));
    setQuality.addEventListener('change', (e) => emit({ quality: e.target.value }));
    setMusicOn.addEventListener('change', (e) => emit({ musicOn: e.target.checked }));
    setMusicVol.addEventListener('input', (e) => emit({ musicVol: Number(e.target.value) }));
    setSfxOn.addEventListener('change', (e) => emit({ sfxOn: e.target.checked }));
    setSfxVol.addEventListener('input', (e) => emit({ sfxVol: Number(e.target.value) }));
    setAmbientOn.addEventListener('change', (e) => emit({ ambientOn: e.target.checked }));
    setHintArrow.addEventListener('change', (e) => emit({ showHintArrow: e.target.checked }));

    // Inline confirmation for Reset Progress (never uses window.confirm)
    const btnResetAsk = document.getElementById('btnResetAsk');
    const resetConfirmRow = document.getElementById('resetConfirmRow');
    const btnResetConfirm = document.getElementById('btnResetConfirm');
    const btnResetCancel = document.getElementById('btnResetCancel');

    btnResetAsk.addEventListener('click', () => {
      btnResetAsk.classList.add('hidden');
      resetConfirmRow.classList.remove('hidden');
    });
    btnResetCancel.addEventListener('click', () => {
      resetConfirmRow.classList.add('hidden');
      btnResetAsk.classList.remove('hidden');
    });
    btnResetConfirm.addEventListener('click', () => {
      resetConfirmRow.classList.add('hidden');
      btnResetAsk.classList.remove('hidden');
      this.cb.onResetProgress();
      this.closeModals();
    });
  }

  setLoadingProgress(pct, label) {
    this.el.loadingFill.style.width = `${Math.round(pct * 100)}%`;
    this.el.loadingText.textContent = label;
  }

  showStartButtons(hasSave) {
    this.el.loadingBox.classList.add('hidden');
    this.el.startActions.classList.remove('hidden');
    this.el.btnContinue.classList.toggle('hidden', !hasSave);
    this.el.btnNewGame.textContent = hasSave ? 'New Game' : 'Start Ride';
  }

  hideStartScreen() {
    this.el.startScreen.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
  }

  syncSettingsUI(save) {
    document.getElementById('setVehicle').value = save.vehicle;
    document.getElementById('setWeather').value = save.weather;
    document.getElementById('setTime').value = save.time;
    document.getElementById('setCamera').value = save.camera;
    document.getElementById('setQuality').value = save.quality;
    document.getElementById('setMusicOn').checked = save.musicOn;
    document.getElementById('setMusicVol').value = save.musicVol;
    document.getElementById('setSfxOn').checked = save.sfxOn;
    document.getElementById('setSfxVol').value = save.sfxVol;
    document.getElementById('setAmbientOn').checked = save.ambientOn;
    document.getElementById('setHintArrow').checked = save.showHintArrow;

    const wLabel = save.weather.charAt(0).toUpperCase() + save.weather.slice(1);
    const tLabel = save.time === 'night' ? 'Night' : 'Day';
    this.el.weatherBadge.textContent = `${wLabel} · ${tLabel}`;
    this.el.vehicleValue.textContent = VEHICLE_SPECS[save.vehicle]?.name || 'Cycle';
    this.el.foundBadge.textContent = `Found ${save.foundPlaces.length}/20`;
  }

  toggleModal(name) {
    if (this.activeModal === name) {
      this.closeModals();
      return;
    }
    this.closeModals();
    this.activeModal = name;
    if (document.pointerLockElement) document.exitPointerLock?.();

    if (name === 'pause') this.el.pauseModal.classList.remove('hidden');
    if (name === 'checklist') {
      this.cb.onRefreshChecklist();
      this.el.checklistModal.classList.remove('hidden');
    }
    if (name === 'help') this.el.helpModal.classList.remove('hidden');
    if (name === 'win') {
      this.el.winModal.classList.remove('hidden');
      this._startConfetti();
    }
  }

  closeModals() {
    this.activeModal = null;
    this.el.pauseModal.classList.add('hidden');
    this.el.checklistModal.classList.add('hidden');
    this.el.helpModal.classList.add('hidden');
    this.el.winModal.classList.add('hidden');
    document.getElementById('resetConfirmRow').classList.add('hidden');
    document.getElementById('btnResetAsk').classList.remove('hidden');
  }

  renderChecklist(foundIds, visitedIds) {
    const foundSet = new Set(foundIds);
    const visitSet = new Set(visitedIds);
    document.getElementById('clPlacesCount').textContent = `${foundSet.size} / 20`;
    document.getElementById('clInteriorsCount').textContent = `${visitSet.size} / 10`;

    const placesList = document.getElementById('clPlacesList');
    placesList.innerHTML = '';
    for (const p of HIDDEN_PLACES) {
      const done = foundSet.has(p.id);
      const row = document.createElement('div');
      row.className = `cl-row ${done ? 'done' : ''}`;
      row.innerHTML = `
        <span class="cl-check">${done ? '✓' : '○'}</span>
        <span class="cl-main">
          <strong>${p.name}</strong>
          <small>${done ? 'Discovered!' : p.hint}</small>
        </span>
      `;
      placesList.appendChild(row);
    }

    const intList = document.getElementById('clInteriorsList');
    intList.innerHTML = '';
    for (const m of INTERIOR_META) {
      const done = visitSet.has(m.id);
      const row = document.createElement('div');
      row.className = `cl-row ${done ? 'done' : ''}`;
      row.innerHTML = `
        <span class="cl-check">${done ? '✓' : '○'}</span>
        <span class="cl-main"><strong>${m.name}</strong></span>
      `;
      intList.appendChild(row);
    }
  }

  showToast(text, duration = 4.2) {
    this.el.toast.textContent = text;
    this.el.toast.classList.remove('hidden');
    this.toastTimer = duration;
  }

  setInteractPrompt(text) {
    if (text) {
      this.el.interactPrompt.textContent = text;
      this.el.interactPrompt.classList.remove('hidden');
    } else {
      this.el.interactPrompt.classList.add('hidden');
    }
  }

  toggleMinimap() {
    this.minimapVisible = !this.minimapVisible;
    this.el.minimapWrap.classList.toggle('hidden', !this.minimapVisible || this.photoMode);
  }

  setPhotoMode(on) {
    this.photoMode = on;
    this.el.hud.classList.toggle('hidden', on);
    this.el.photoBar.classList.toggle('hidden', !on);
    if (on && document.pointerLockElement) document.exitPointerLock?.();
  }

  pulseFade() {
    this.el.fadeOverlay.classList.add('active');
    setTimeout(() => this.el.fadeOverlay.classList.remove('active'), 260);
  }

  updateHUD(dt, speedMs, yawRad, px, pz, foundIds, world, inInterior) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.add('hidden');
    }

    const kmh = Math.round(Math.abs(speedMs) * 3.6);
    this.el.speedValue.textContent = inInterior ? 'On Foot' : `${kmh} km/h`;

    // Compass heading (-Z is North = 0 deg, yaw increases CCW)
    const deg = (((-yawRad * 180) / Math.PI) % 360 + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const idx = Math.round(deg / 45) % 8;
    const left = dirs[(idx + 7) % 8];
    const right = dirs[(idx + 1) % 8];
    this.el.compassStrip.innerHTML = `<span class="dim">${left}</span><strong>${dirs[idx]} · ${Math.round(deg)}°</strong><span class="dim">${right}</span>`;

    // Circular Mini-map
    if (this.minimapVisible && !this.photoMode) {
      this._drawMinimap(px, pz, yawRad, foundIds, world, inInterior);
    }

    if (this.confettiActive) {
      this._updateConfetti(dt);
    }
  }

  _drawMinimap(px, pz, yawRad, foundIds, world, inInterior) {
    const ctx = this.mmCtx;
    const S = 152;
    const R = S / 2;
    ctx.clearRect(0, 0, S, S);

    ctx.save();
    ctx.beginPath();
    ctx.arc(R, R, R - 2, 0, Math.PI * 2);
    ctx.clip();

    // Background water
    ctx.fillStyle = '#0c2742';
    ctx.fillRect(0, 0, S, S);

    if (inInterior) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('INDOORS', R, R + 4);
      ctx.restore();
      return;
    }

    const scale = 0.24; // 150m radius visible
    ctx.translate(R, R);
    ctx.rotate(yawRad); // Rotate map so player forward (-Z) points UP

    const wx = (x) => (x - px) * scale;
    const wz = (z) => (z - pz) * scale;

    // Manhattan & Brooklyn Bank slabs
    ctx.fillStyle = '#222836';
    ctx.fillRect(wx(-340), wz(-390), 680 * scale, 730 * scale);
    ctx.fillRect(wx(485), wz(-160), 110 * scale, 460 * scale);

    // Central Park green
    ctx.fillStyle = '#1f5432';
    ctx.fillRect(wx(-190), wz(-370), 300 * scale, 200 * scale);

    // Buildings
    for (const b of world.buildingBlocks) {
      ctx.fillStyle = b.color;
      ctx.fillRect(wx(b.x - b.w / 2), wz(b.z - b.d / 2), b.w * scale, b.d * scale);
    }

    // Brooklyn Bridge line
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(wx(225), wz(233), 310 * scale, 14 * scale);

    // Discovered gold dots
    const fSet = new Set(foundIds);
    for (const p of HIDDEN_PLACES) {
      if (!fSet.has(p.id)) continue;
      const mx = p.insideInterior ? p.mapX : p.x;
      const mz = p.insideInterior ? p.mapZ : p.z;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(wx(mx), wz(mz), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Player arrow at center
    ctx.fillStyle = '#8b84ff';
    ctx.beginPath();
    ctx.moveTo(R, R - 7);
    ctx.lineTo(R + 5, R + 5);
    ctx.lineTo(R, R + 2);
    ctx.lineTo(R - 5, R + 5);
    ctx.closePath();
    ctx.fill();
  }

  _startConfetti() {
    const c = this.el.confettiCanvas;
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    this.confettiPieces = [];
    const cols = ['#fbbf24', '#6366f1', '#10b981', '#ec4899', '#38bdf8'];
    for (let i = 0; i < 95; i++) {
      this.confettiPieces.push({
        x: Math.random() * c.width,
        y: -Math.random() * c.height,
        vy: 90 + Math.random() * 140,
        vx: (Math.random() - 0.5) * 60,
        sz: 5 + Math.random() * 6,
        col: cols[i % cols.length],
        rot: Math.random() * Math.PI * 2,
      });
    }
    this.confettiActive = true;
  }

  _updateConfetti(dt) {
    const c = this.el.confettiCanvas;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    for (const p of this.confettiPieces) {
      p.y += p.vy * dt;
      p.x += p.vx * dt;
      p.rot += dt * 3;
      if (p.y > c.height + 20) p.y = -15;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.col;
      ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz * 0.6);
      ctx.restore();
    }
  }
}
