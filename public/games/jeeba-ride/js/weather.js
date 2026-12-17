import * as THREE from '../vendor/three.min.js';

// Smooth weather & day/night lighting, sky, stars, moon, rain/snow particles, lightning flash

const QUALITY_PRESETS = {
  low: { rainCount: 450, snowCount: 380, fogNear: 120, fogFar: 420, shadowSize: 512 },
  medium: { rainCount: 1100, snowCount: 900, fogNear: 160, fogFar: 560, shadowSize: 1024 },
  high: { rainCount: 2000, snowCount: 1500, fogNear: 200, fogFar: 680, shadowSize: 2048 },
};

const MOODS = {
  rainy_day: {
    sky: 0x5c6f82,
    fog: 0x627588,
    hemiSky: 0x9ab0c7,
    hemiGround: 0x2d323a,
    hemiInt: 0.72,
    sunColor: 0xcbd8e6,
    sunInt: 0.85,
    sunPos: [140, 210, 120],
    exposure: 1.0,
    wetness: 0.92,
    snowAmount: 0,
  },
  rainy_night: {
    sky: 0x0b1220,
    fog: 0x0e1728,
    hemiSky: 0x2b4166,
    hemiGround: 0x0f141d,
    hemiInt: 0.42,
    sunColor: 0x6688bb,
    sunInt: 0.42,
    sunPos: [-120, 180, -140],
    exposure: 0.95,
    wetness: 0.95,
    snowAmount: 0,
  },
  winter_day: {
    sky: 0xb7cde2,
    fog: 0xc7dae9,
    hemiSky: 0xe3f0fa,
    hemiGround: 0x738191,
    hemiInt: 0.86,
    sunColor: 0xeaf4ff,
    sunInt: 1.15,
    sunPos: [170, 180, 140],
    exposure: 1.08,
    wetness: 0.15,
    snowAmount: 1.0,
  },
  winter_night: {
    sky: 0x0e192d,
    fog: 0x13223b,
    hemiSky: 0x3b5888,
    hemiGround: 0x1b2638,
    hemiInt: 0.48,
    sunColor: 0x8db2ea,
    sunInt: 0.55,
    sunPos: [-130, 175, -120],
    exposure: 0.98,
    wetness: 0.12,
    snowAmount: 1.0,
  },
  summer_day: {
    sky: 0x5ba8ec,
    fog: 0x87c2f5,
    hemiSky: 0xdff0ff,
    hemiGround: 0x454f44,
    hemiInt: 0.78,
    sunColor: 0xfff1cf,
    sunInt: 1.65,
    sunPos: [200, 260, 150],
    exposure: 1.08,
    wetness: 0.0,
    snowAmount: 0,
  },
  summer_night: {
    sky: 0x090f1f,
    fog: 0x0d152a,
    hemiSky: 0x2e4570,
    hemiGround: 0x10131a,
    hemiInt: 0.40,
    sunColor: 0x8aa8dd,
    sunInt: 0.45,
    sunPos: [-130, 190, -140],
    exposure: 0.96,
    wetness: 0.0,
    snowAmount: 0,
  },
};

export class WeatherSystem {
  constructor(scene, renderer, soundEngine, isSoftwareGl) {
    this.scene = scene;
    this.renderer = renderer;
    this.sound = soundEngine;
    this.isSoftwareGl = isSoftwareGl;

    this.weather = 'rainy';
    this.time = 'day';
    this.quality = 'medium';

    // Scratch colors & vectors (zero allocations in update loop)
    this.curSky = new THREE.Color(MOODS.rainy_day.sky);
    this.curFog = new THREE.Color(MOODS.rainy_day.fog);
    this.targetSky = new THREE.Color(MOODS.rainy_day.sky);
    this.targetFog = new THREE.Color(MOODS.rainy_day.fog);
    this._tmpColorA = new THREE.Color();
    this._tmpColorB = new THREE.Color();
    this._tmpVec = new THREE.Vector3();

    this.curWetness = 0.9;
    this.curSnow = 0;
    this.nightMix = 0;
    this.thunderTimer = 11;
    this.lightningFlash = 0;

    // Scene lighting
    this.scene.background = this.curSky;
    this.fog = new THREE.Fog(this.curFog.getHex(), 160, 560);
    this.scene.fog = this.fog;

    this.hemiLight = new THREE.HemisphereLight(0x9ab0c7, 0x2d323a, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xcbd8e6, 0.9);
    this.sunLight.position.set(140, 210, 120);
    if (!isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 20;
      this.sunLight.shadow.camera.far = 520;
      const d = 140;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0007;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sky elements: Sun disc + soft glow, Moon disc, Stars
    this.skyGroup = new THREE.Group();
    this.scene.add(this.skyGroup);

    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(22, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff3c8, fog: false, transparent: true, opacity: 0.9 })
    );
    this.skyGroup.add(this.sunDisc);

    this.sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(42, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffdf8d,
        fog: false,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
    );
    this.skyGroup.add(this.sunHalo);

    this.moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(16, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xeaf2ff, fog: false, transparent: true, opacity: 0 })
    );
    this.skyGroup.add(this.moonDisc);

    // Stars
    const starCount = 450;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 720;
      starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 35;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xeaf2ff,
      size: 2.3,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.skyGroup.add(this.stars);

    // Rain particle lines (pre-allocated max pool 2000)
    this.maxRain = 2000;
    this.activeRain = QUALITY_PRESETS.medium.rainCount;
    this.rainArr = new Float32Array(this.maxRain * 6);
    this.rainSpeed = new Float32Array(this.maxRain);
    for (let i = 0; i < this.maxRain; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 44;
      const rz = (Math.random() - 0.5) * 90;
      this.rainSpeed[i] = 28 + Math.random() * 14;
      const idx = i * 6;
      this.rainArr[idx] = rx;
      this.rainArr[idx + 1] = ry;
      this.rainArr[idx + 2] = rz;
      this.rainArr[idx + 3] = rx - 0.14;
      this.rainArr[idx + 4] = ry - 1.15;
      this.rainArr[idx + 5] = rz - 0.08;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainAttr = new THREE.BufferAttribute(this.rainArr, 3);
    this.rainAttr.setUsage(THREE.DynamicDrawUsage);
    this.rainGeo.setAttribute('position', this.rainAttr);
    this.rainGeo.setDrawRange(0, this.activeRain * 2);
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xb7d4ef,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Snowflakes (pre-allocated max pool 1500)
    this.maxSnow = 1500;
    this.activeSnow = QUALITY_PRESETS.medium.snowCount;
    this.snowArr = new Float32Array(this.maxSnow * 3);
    this.snowSpeed = new Float32Array(this.maxSnow);
    for (let i = 0; i < this.maxSnow; i++) {
      this.snowArr[i * 3] = (Math.random() - 0.5) * 95;
      this.snowArr[i * 3 + 1] = Math.random() * 42;
      this.snowArr[i * 3 + 2] = (Math.random() - 0.5) * 95;
      this.snowSpeed[i] = 3.2 + Math.random() * 2.6;
    }
    this.snowGeo = new THREE.BufferGeometry();
    this.snowAttr = new THREE.BufferAttribute(this.snowArr, 3);
    this.snowAttr.setUsage(THREE.DynamicDrawUsage);
    this.snowGeo.setAttribute('position', this.snowAttr);
    this.snowGeo.setDrawRange(0, this.activeSnow);
    this.snowMat = new THREE.PointsMaterial({
      color: 0xf4f8ff,
      size: 0.24,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(this.snowGeo, this.snowMat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);

    // Puddle ripple rings around player during rain
    this.ripples = [];
    const rippleGeo = new THREE.RingGeometry(0.18, 0.24, 16);
    rippleGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xaad0f5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(rippleGeo, mat);
      mesh.position.set((Math.random() - 0.5) * 26, 0.04, (Math.random() - 0.5) * 26);
      this.scene.add(mesh);
      this.ripples.push({ mesh, age: Math.random(), life: 0.8 + Math.random() * 0.5, ox: mesh.position.x, oz: mesh.position.z });
    }

    // Material references registered by world.js to smoothly update road wetness & snow tint
    this.linkedMaterials = {
      road: null,
      sidewalk: null,
      grass: null,
      roofs: null,
      windowGlow: null,
      lampGlow: null,
      billboardMat: null,
    };

    this.baseColors = {
      roadDry: new THREE.Color(0x2d323b),
      roadWet: new THREE.Color(0x1b2029),
      roadSnow: new THREE.Color(0xcbd6e3),
      sidewalkDry: new THREE.Color(0x8e95a0),
      sidewalkSnow: new THREE.Color(0xe6eef6),
      grassDry: new THREE.Color(0x3b7a46),
      grassSnow: new THREE.Color(0xdde8f2),
      roofDry: new THREE.Color(0x474f5c),
      roofSnow: new THREE.Color(0xeef4fa),
    };
  }

  registerWorldMaterials(mats) {
    Object.assign(this.linkedMaterials, mats);
  }

  setWeather(weather) {
    this.weather = weather;
  }

  setTime(time) {
    this.time = time;
  }

  setQuality(quality) {
    this.quality = quality;
    const p = QUALITY_PRESETS[quality] || QUALITY_PRESETS.medium;
    this.activeRain = Math.min(this.maxRain, p.rainCount);
    this.activeSnow = Math.min(this.maxSnow, p.snowCount);
    this.rainGeo.setDrawRange(0, this.activeRain * 2);
    this.snowGeo.setDrawRange(0, this.activeSnow);
    this.fog.near = p.fogNear;
    this.fog.far = p.fogFar;
    if (!this.isSoftwareGl && this.sunLight.shadow) {
      if (quality === 'low') {
        this.sunLight.castShadow = false;
      } else {
        this.sunLight.castShadow = true;
        if (this.sunLight.shadow.mapSize.width !== p.shadowSize) {
          this.sunLight.shadow.mapSize.set(p.shadowSize, p.shadowSize);
          if (this.sunLight.shadow.map) {
            this.sunLight.shadow.map.dispose();
            this.sunLight.shadow.map = null;
          }
        }
      }
    }
  }

  update(dt, focusX, focusZ, inInterior) {
    const key = `${this.weather}_${this.time}`;
    const target = MOODS[key] || MOODS.rainy_day;
    const lerpRate = Math.min(1, dt * 1.45); // ~2s smooth transition

    this.targetSky.setHex(target.sky);
    this.targetFog.setHex(target.fog);
    this.curSky.lerp(this.targetSky, lerpRate);
    this.curFog.lerp(this.targetFog, lerpRate);
    this.fog.color.copy(this.curFog);

    this._tmpColorA.setHex(target.hemiSky);
    this.hemiLight.color.lerp(this._tmpColorA, lerpRate);
    this._tmpColorA.setHex(target.hemiGround);
    this.hemiLight.groundColor.lerp(this._tmpColorA, lerpRate);
    this.hemiLight.intensity += (target.hemiInt - this.hemiLight.intensity) * lerpRate;

    this._tmpColorA.setHex(target.sunColor);
    this.sunLight.color.lerp(this._tmpColorA, lerpRate);
    this.sunLight.intensity += (target.sunInt - this.sunLight.intensity) * lerpRate;
    this.renderer.toneMappingExposure += (target.exposure - this.renderer.toneMappingExposure) * lerpRate;

    // Move shadow-casting directional sun centered around player for crisp shadows everywhere
    this._tmpVec.set(target.sunPos[0], target.sunPos[1], target.sunPos[2]);
    this.sunLight.position.set(focusX + this._tmpVec.x, this._tmpVec.y, focusZ + this._tmpVec.z);
    this.sunLight.target.position.set(focusX, 0, focusZ);
    this.sunLight.target.updateMatrixWorld();

    // Thunder & lightning during rain
    if (this.weather === 'rainy' && !inInterior) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 14 + Math.random() * 18;
        this.lightningFlash = 1.0;
        this.sound.playThunder();
      }
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
      this.sunLight.intensity += this.lightningFlash * 2.2;
      this.curSky.offsetHSL(0, 0, this.lightningFlash * 0.14);
    }

    // Wetness & snow surface transitions
    this.curWetness += (target.wetness - this.curWetness) * lerpRate;
    this.curSnow += (target.snowAmount - this.curSnow) * lerpRate;
    const targetNight = this.time === 'night' ? 1 : 0;
    this.nightMix += (targetNight - this.nightMix) * lerpRate;

    // Sky sun/moon/stars
    this.skyGroup.position.set(focusX, 0, focusZ);
    this.sunDisc.position.set(target.sunPos[0] * 2.6, target.sunPos[1] * 1.9, target.sunPos[2] * 2.6);
    this.sunHalo.position.copy(this.sunDisc.position);
    const sunShow = this.time === 'day' ? (this.weather === 'summer' ? 1.0 : 0.25) : 0;
    this.sunDisc.material.opacity += (sunShow - this.sunDisc.material.opacity) * lerpRate;
    this.sunHalo.material.opacity += ((this.weather === 'summer' && this.time === 'day' ? 0.24 : 0) - this.sunHalo.material.opacity) * lerpRate;

    this.moonDisc.position.set(-280, 290, -260);
    this.moonDisc.material.opacity += ((this.time === 'night' ? 0.95 : 0) - this.moonDisc.material.opacity) * lerpRate;
    this.starMat.opacity += ((this.time === 'night' ? (this.weather === 'rainy' ? 0.28 : 0.92) : 0) - this.starMat.opacity) * lerpRate;

    // Update linked NYC materials (road wetness, snow cover, night lights)
    const lm = this.linkedMaterials;
    if (lm.road) {
      this._tmpColorA.copy(this.baseColors.roadDry).lerp(this.baseColors.roadWet, this.curWetness);
      this._tmpColorA.lerp(this.baseColors.roadSnow, this.curSnow * 0.72);
      lm.road.color.copy(this._tmpColorA);
      lm.road.roughness = 0.85 - this.curWetness * 0.56 + this.curSnow * 0.2;
      lm.road.metalness = this.curWetness * 0.24;
    }
    if (lm.sidewalk) {
      lm.sidewalk.color.copy(this.baseColors.sidewalkDry).lerp(this.baseColors.sidewalkSnow, this.curSnow * 0.82);
      lm.sidewalk.roughness = 0.88 - this.curWetness * 0.35;
    }
    if (lm.grass) {
      lm.grass.color.copy(this.baseColors.grassDry).lerp(this.baseColors.grassSnow, this.curSnow * 0.92);
    }
    if (lm.roofs) {
      lm.roofs.color.copy(this.baseColors.roofDry).lerp(this.baseColors.roofSnow, this.curSnow * 0.9);
    }
    if (lm.windowGlow) {
      lm.windowGlow.emissiveIntensity = 0.12 + this.nightMix * 1.45;
    }
    if (lm.lampGlow) {
      lm.lampGlow.emissiveIntensity = 0.08 + this.nightMix * 2.1;
    }

    // Rain / Snow particle update (hidden inside interiors so indoor performance is ultra smooth)
    const rainActive = this.weather === 'rainy' && !inInterior;
    const snowActive = this.weather === 'winter' && !inInterior;
    this.rainLines.visible = rainActive;
    this.snowPoints.visible = snowActive;

    if (rainActive) {
      this.rainLines.position.set(focusX, 0, focusZ);
      const arr = this.rainArr;
      for (let i = 0; i < this.activeRain; i++) {
        const idx = i * 6;
        const drop = this.rainSpeed[i] * dt;
        arr[idx + 1] -= drop;
        arr[idx + 4] -= drop;
        if (arr[idx + 1] < 0) {
          const ry = 36 + Math.random() * 10;
          arr[idx + 1] = ry;
          arr[idx + 4] = ry - 1.15;
        }
      }
      this.rainAttr.needsUpdate = true;
    }

    if (snowActive) {
      this.snowMat.opacity = 0.88;
      this.snowPoints.position.set(focusX, 0, focusZ);
      const arr = this.snowArr;
      const t = performance.now() * 0.001;
      for (let i = 0; i < this.activeSnow; i++) {
        const idx = i * 3;
        arr[idx + 1] -= this.snowSpeed[i] * dt;
        arr[idx] += Math.sin(t + i * 0.7) * 0.7 * dt;
        if (arr[idx + 1] < 0) {
          arr[idx + 1] = 36 + Math.random() * 8;
        }
      }
      this.snowAttr.needsUpdate = true;
    }

    // Rain puddles ripples around player
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      if (!rainActive) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.visible = true;
      r.age += dt;
      if (r.age >= r.life) {
        r.age = 0;
        r.ox = focusX + (Math.random() - 0.5) * 26;
        r.oz = focusZ + (Math.random() - 0.5) * 26;
      }
      const p = r.age / r.life;
      r.mesh.position.set(r.ox, 0.04, r.oz);
      const sc = 0.4 + p * 2.2;
      r.mesh.scale.set(sc, 1, sc);
      r.mesh.material.opacity = (1 - p) * 0.38;
    }
  }
}
