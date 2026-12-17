// LocalStorage persistence for Jeeba Ride (key: jeebaRide_v1)

export const STORAGE_KEY = 'jeebaRide_v1';

export const DEFAULT_SAVE = {
  vehicle: 'cycle',
  weather: 'rainy',
  time: 'day',
  camera: 'tpp',
  musicOn: true,
  musicVol: 35,
  sfxOn: true,
  sfxVol: 80,
  ambientOn: true,
  quality: 'medium',
  showHintArrow: false,
  foundPlaces: [],
  visitedInteriors: [],
  lastPos: { x: -40, z: 26, yaw: 0 },
};

function sanitizeSave(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const validVehicles = ['cycle', 'bike', 'motorcycle', 'truck'];
  const validWeathers = ['rainy', 'winter', 'summer'];
  const validTimes = ['day', 'night'];
  const validCameras = ['tpp', 'fpp'];
  const validQualities = ['low', 'medium', 'high'];

  const clampNum = (v, min, max, fallback) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

  const lastPosRaw = s.lastPos && typeof s.lastPos === 'object' ? s.lastPos : {};
  return {
    vehicle: validVehicles.includes(s.vehicle) ? s.vehicle : DEFAULT_SAVE.vehicle,
    weather: validWeathers.includes(s.weather) ? s.weather : DEFAULT_SAVE.weather,
    time: validTimes.includes(s.time) ? s.time : DEFAULT_SAVE.time,
    camera: validCameras.includes(s.camera) ? s.camera : DEFAULT_SAVE.camera,
    musicOn: typeof s.musicOn === 'boolean' ? s.musicOn : DEFAULT_SAVE.musicOn,
    musicVol: clampNum(s.musicVol, 0, 100, DEFAULT_SAVE.musicVol),
    sfxOn: typeof s.sfxOn === 'boolean' ? s.sfxOn : DEFAULT_SAVE.sfxOn,
    sfxVol: clampNum(s.sfxVol, 0, 100, DEFAULT_SAVE.sfxVol),
    ambientOn: typeof s.ambientOn === 'boolean' ? s.ambientOn : DEFAULT_SAVE.ambientOn,
    quality: validQualities.includes(s.quality) ? s.quality : DEFAULT_SAVE.quality,
    showHintArrow: typeof s.showHintArrow === 'boolean' ? s.showHintArrow : DEFAULT_SAVE.showHintArrow,
    foundPlaces: Array.isArray(s.foundPlaces)
      ? Array.from(new Set(s.foundPlaces.filter((id) => typeof id === 'string')))
      : [],
    visitedInteriors: Array.isArray(s.visitedInteriors)
      ? Array.from(new Set(s.visitedInteriors.filter((id) => typeof id === 'string')))
      : [],
    lastPos: {
      x: clampNum(lastPosRaw.x, -580, 580, DEFAULT_SAVE.lastPos.x),
      z: clampNum(lastPosRaw.z, -580, 580, DEFAULT_SAVE.lastPos.z),
      yaw: clampNum(lastPosRaw.yaw, -Math.PI * 4, Math.PI * 4, DEFAULT_SAVE.lastPos.yaw),
    },
  };
}

export function loadSave() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return sanitizeSave(null);
    return sanitizeSave(JSON.parse(raw));
  } catch {
    return sanitizeSave(null);
  }
}

export function hasSavedProgress() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = sanitizeSave(JSON.parse(raw));
    const moved =
      Math.hypot(parsed.lastPos.x - DEFAULT_SAVE.lastPos.x, parsed.lastPos.z - DEFAULT_SAVE.lastPos.z) > 2;
    return parsed.foundPlaces.length > 0 || parsed.visitedInteriors.length > 0 || moved;
  } catch {
    return false;
  }
}

export function writeSave(state) {
  try {
    const clean = sanitizeSave(state);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function resetProgress(keepPreferences = true, currentState = null) {
  const base = keepPreferences && currentState
    ? {
        ...DEFAULT_SAVE,
        musicOn: currentState.musicOn,
        musicVol: currentState.musicVol,
        sfxOn: currentState.sfxOn,
        sfxVol: currentState.sfxVol,
        ambientOn: currentState.ambientOn,
        quality: currentState.quality,
      }
    : { ...DEFAULT_SAVE, lastPos: { ...DEFAULT_SAVE.lastPos } };
  writeSave(base);
  return sanitizeSave(base);
}
