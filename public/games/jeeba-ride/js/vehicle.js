import * as THREE from '../vendor/three.min.js';

// Four playable vehicles (Cycle, Bike, Motorcycle, Truck) + cape-wearing Jeeba character + FPP rigs

export const VEHICLE_ORDER = ['cycle', 'bike', 'motorcycle', 'truck'];

export const VEHICLE_SPECS = {
  cycle: {
    name: 'Cycle',
    maxSpeed: 18,
    boostSpeed: 25,
    accel: 16,
    brake: 26,
    drag: 3.4,
    turnRate: 2.35,
    leanFactor: 0.28,
    radius: 0.85,
    camDist: 5.2,
    camHeight: 2.4,
    fppHeight: 1.48,
    fppZ: -0.22,
  },
  bike: {
    name: 'Bike',
    maxSpeed: 27,
    boostSpeed: 36,
    accel: 22,
    brake: 32,
    drag: 3.1,
    turnRate: 2.15,
    leanFactor: 0.22,
    radius: 0.95,
    camDist: 5.8,
    camHeight: 2.55,
    fppHeight: 1.45,
    fppZ: -0.28,
  },
  motorcycle: {
    name: 'Motorcycle',
    maxSpeed: 38,
    boostSpeed: 50,
    accel: 30,
    brake: 38,
    drag: 2.8,
    turnRate: 2.0,
    leanFactor: 0.36,
    radius: 1.05,
    camDist: 6.2,
    camHeight: 2.65,
    fppHeight: 1.38,
    fppZ: -0.35,
  },
  truck: {
    name: 'Truck',
    maxSpeed: 22,
    boostSpeed: 28,
    accel: 11.5,
    brake: 22,
    drag: 2.4,
    turnRate: 1.25,
    leanFactor: 0.04,
    radius: 1.65,
    camDist: 9.4,
    camHeight: 3.85,
    fppHeight: 1.98,
    fppZ: -0.95,
  },
};

function createCapeEmblemTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4338ca';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffd34e';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(78, 24);
  ctx.lineTo(78, 44);
  ctx.moveTo(78, 66);
  ctx.lineTo(78, 72);
  ctx.arc(54, 72, 24, 0, Math.PI * 0.5, false);
  ctx.lineTo(42, 96);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildJeebaRider(capeTex, inTruck = false) {
  const rider = new THREE.Group();

  const suitMat = new THREE.MeshStandardMaterial({ color: 0x3b33c9, roughness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffd34e, roughness: 0.4, metalness: 0.2 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c49c, roughness: 0.65 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x1e2442, roughness: 0.3, metalness: 0.25 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x72b6ff, roughness: 0.15, metalness: 0.5 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.28), suitMat);
  torso.position.set(0, 0.35, 0);
  torso.castShadow = true;
  rider.add(torso);

  // Chest badge
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.04), accentMat);
  badge.position.set(0, 0.42, -0.14);
  rider.add(badge);

  // Head + cartoon helmet
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  head.position.set(0, 0.78, -0.02);
  head.castShadow = true;
  rider.add(head);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.64), helmetMat);
  helmet.position.set(0, 0.80, -0.02);
  rider.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.16), visorMat);
  visor.position.set(0, 0.79, -0.15);
  rider.add(visor);

  // Arms reaching forward to handlebars / steering wheel
  const armGeo = new THREE.BoxGeometry(0.12, 0.44, 0.12);
  const armL = new THREE.Mesh(armGeo, suitMat);
  armL.position.set(-0.27, 0.44, -0.22);
  armL.rotation.x = inTruck ? 1.15 : 0.95;
  rider.add(armL);

  const armR = new THREE.Mesh(armGeo, suitMat);
  armR.position.set(0.27, 0.44, -0.22);
  armR.rotation.x = inTruck ? 1.15 : 0.95;
  rider.add(armR);

  // Flowing cape (hidden inside closed cab or tucked cleanly)
  let cape = null;
  if (!inTruck) {
    const capeGeo = new THREE.PlaneGeometry(0.56, 0.86, 1, 4);
    capeGeo.translate(0, -0.43, 0);
    const capeMat = new THREE.MeshStandardMaterial({
      map: capeTex,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    cape = new THREE.Mesh(capeGeo, capeMat);
    cape.position.set(0, 0.58, 0.15);
    cape.rotation.x = 0.45;
    cape.castShadow = true;
    rider.add(cape);
  }

  return { group: rider, cape };
}

function makeWheel(radius, width, hubColor = 0xd2dae6) {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.82 });
  const rimMat = new THREE.MeshStandardMaterial({ color: hubColor, roughness: 0.35, metalness: 0.65 });
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 12), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(tire, rim);
  return g;
}

export class VehicleController {
  constructor(scene) {
    this.scene = scene;
    this.capeTex = createCapeEmblemTexture();

    this.root = new THREE.Group();
    this.root.position.set(-40, 0, 26);
    this.scene.add(this.root);

    this.leanGroup = new THREE.Group();
    this.root.add(this.leanGroup);

    this.models = {};
    this.fppRigs = {};
    this.wheels = {};
    this.capes = {};
    this.wiperL = null;
    this.wiperR = null;
    this.headlightMats = [];

    this._buildAllVehicles();

    // Headlight SpotLight attached to root
    this.headlight = new THREE.SpotLight(0xfff5da, 0, 48, Math.PI / 4.2, 0.45, 1.3);
    this.headlight.position.set(0, 1.25, -0.8);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, 0.1, -18);
    this.root.add(this.headlight);
    this.root.add(this.headlightTarget);
    this.headlight.target = this.headlightTarget;

    // Physics state
    this.type = 'cycle';
    this.speed = 0;
    this.yaw = 0;
    this.steerAngle = 0;
    this.leanAngle = 0;
    this.groundY = 0;
    this.wheelSpin = 0;
    this.cameraMode = 'tpp';

    this.setVehicle('cycle');
  }

  _buildAllVehicles() {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xdbe3ee, roughness: 0.25, metalness: 0.8 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x252b34, roughness: 0.5, metalness: 0.4 });
    const lampGlow = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffe89e,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    this.headlightMats.push(lampGlow);

    // ---------------- 1. CYCLE ----------------
    const cycleG = new THREE.Group();
    const cycleFrameMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.35, metalness: 0.45 });
    const cwFront = makeWheel(0.36, 0.08);
    cwFront.position.set(0, 0.36, -0.68);
    const cwBack = makeWheel(0.36, 0.08);
    cwBack.position.set(0, 0.36, 0.66);
    const cBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.32), cycleFrameMat);
    cBar.position.set(0, 0.72, -0.02);
    const cPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), cycleFrameMat);
    cPost.position.set(0, 0.68, 0.34);
    const cFork = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 8), chrome);
    cFork.position.set(0, 0.72, -0.58);
    cFork.rotation.x = 0.2;
    const cHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 8), chrome);
    cHandle.rotation.z = Math.PI / 2;
    cHandle.position.set(0, 1.06, -0.50);
    const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.28), darkMetal);
    cSeat.position.set(0, 0.94, 0.32);
    const cLamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), lampGlow);
    cLamp.position.set(0, 0.98, -0.62);
    const cRider = buildJeebaRider(this.capeTex, false);
    cRider.group.position.set(0, 0.85, 0.14);
    cRider.group.rotation.x = -0.18;
    cycleG.add(cwFront, cwBack, cBar, cPost, cFork, cHandle, cSeat, cLamp, cRider.group);
    this.models.cycle = cycleG;
    this.wheels.cycle = [cwFront, cwBack];
    this.capes.cycle = cRider.cape;

    // ---------------- 2. BIKE (Modern Commuter E-Bike / Scooter) ----------------
    const bikeG = new THREE.Group();
    const bikeBodyMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.35, metalness: 0.35 });
    const bwFront = makeWheel(0.35, 0.16);
    bwFront.position.set(0, 0.35, -0.74);
    const bwBack = makeWheel(0.35, 0.16);
    bwBack.position.set(0, 0.35, 0.72);
    const bDeck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 1.15), darkMetal);
    bDeck.position.set(0, 0.42, 0.06);
    const bFront = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.65, 0.32), bikeBodyMat);
    bFront.position.set(0, 0.72, -0.60);
    bFront.rotation.x = 0.16;
    const bSeat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.56), darkMetal);
    bSeat.position.set(0, 0.78, 0.28);
    const bHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), chrome);
    bHandle.rotation.z = Math.PI / 2;
    bHandle.position.set(0, 1.05, -0.52);
    const bLamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.08), lampGlow);
    bLamp.position.set(0, 0.88, -0.77);
    const bRider = buildJeebaRider(this.capeTex, false);
    bRider.group.position.set(0, 0.78, 0.16);
    bRider.group.rotation.x = -0.14;
    bikeG.add(bwFront, bwBack, bDeck, bFront, bSeat, bHandle, bLamp, bRider.group);
    this.models.bike = bikeG;
    this.wheels.bike = [bwFront, bwBack];
    this.capes.bike = bRider.cape;

    // ---------------- 3. MOTORCYCLE ----------------
    const motoG = new THREE.Group();
    const motoMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.28, metalness: 0.55 });
    const mwFront = makeWheel(0.38, 0.20, 0xfbbf24);
    mwFront.position.set(0, 0.38, -0.84);
    const mwBack = makeWheel(0.39, 0.24, 0xfbbf24);
    mwBack.position.set(0, 0.39, 0.80);
    const mEngine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.82), darkMetal);
    mEngine.position.set(0, 0.46, 0.02);
    const mTank = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.64), motoMat);
    mTank.position.set(0, 0.82, -0.24);
    const mFairing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.42), motoMat);
    mFairing.position.set(0, 0.86, -0.68);
    mFairing.rotation.x = 0.24;
    const mWindscreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.40, 0.26, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.5, roughness: 0.1 })
    );
    mWindscreen.position.set(0, 1.12, -0.66);
    mWindscreen.rotation.x = -0.45;
    const mHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 8), chrome);
    mHandle.rotation.z = Math.PI / 2;
    mHandle.position.set(0, 1.02, -0.50);
    const mSeat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.62), darkMetal);
    mSeat.position.set(0, 0.78, 0.32);
    const mPipeL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.78, 8), chrome);
    mPipeL.rotation.x = Math.PI / 2;
    mPipeL.position.set(-0.26, 0.36, 0.55);
    const mPipeR = mPipeL.clone();
    mPipeR.position.x = 0.26;
    const mLamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.08), lampGlow);
    mLamp.position.set(0, 0.86, -0.90);
    const mRider = buildJeebaRider(this.capeTex, false);
    mRider.group.position.set(0, 0.76, 0.16);
    mRider.group.rotation.x = -0.26;
    motoG.add(mwFront, mwBack, mEngine, mTank, mFairing, mWindscreen, mHandle, mSeat, mPipeL, mPipeR, mLamp, mRider.group);
    this.models.motorcycle = motoG;
    this.wheels.motorcycle = [mwFront, mwBack];
    this.capes.motorcycle = mRider.cape;

    // ---------------- 4. TRUCK ----------------
    const truckG = new THREE.Group();
    const truckBodyMat = new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.42, metalness: 0.32 });
    const truckCargoMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
      metalness: 0.3,
    });

    const twFL = makeWheel(0.46, 0.26); twFL.position.set(-0.98, 0.46, -1.25);
    const twFR = makeWheel(0.46, 0.26); twFR.position.set(0.98, 0.46, -1.25);
    const twRL = makeWheel(0.46, 0.26); twRL.position.set(-0.98, 0.46, 1.25);
    const twRR = makeWheel(0.46, 0.26); twRR.position.set(0.98, 0.46, 1.25);

    const tChassis = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.35, 3.85), darkMetal);
    tChassis.position.set(0, 0.56, 0);
    tChassis.castShadow = true;

    const tHood = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.72, 1.05), truckBodyMat);
    tHood.position.set(0, 1.08, -1.35);
    tHood.castShadow = true;

    const tCab = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.38, 1.22), truckBodyMat);
    tCab.position.set(0, 1.44, -0.35);
    tCab.castShadow = true;

    const tWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.62, 0.08), glassMat);
    tWindshield.position.set(0, 1.72, -0.96);

    const tBed = new THREE.Mesh(new THREE.BoxGeometry(2.02, 1.48, 2.08), truckCargoMat);
    tBed.position.set(0, 1.48, 1.10);
    tBed.castShadow = true;

    const tLampL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), lampGlow);
    tLampL.position.set(-0.68, 0.94, -1.90);
    const tLampR = tLampL.clone();
    tLampR.position.x = 0.68;

    const tRider = buildJeebaRider(this.capeTex, true);
    tRider.group.position.set(-0.42, 0.96, -0.35);
    tRider.group.scale.setScalar(0.88);

    truckG.add(twFL, twFR, twRL, twRR, tChassis, tHood, tCab, tWindshield, tBed, tLampL, tLampR, tRider.group);
    this.models.truck = truckG;
    this.wheels.truck = [twFL, twFR, twRL, twRR];

    // Add all vehicle models to leanGroup
    for (const k of VEHICLE_ORDER) {
      this.models[k].visible = false;
      this.leanGroup.add(this.models[k]);
    }

    // ---------------- FPP COCKPIT RIGS ----------------
    // 1. Handlebar FPP rig (shared/customized for Cycle, Bike, Motorcycle)
    const makeHandleFpp = (barColor, hasScreen) => {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.54, 10), chrome);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, -0.24, -0.42);
      const gripMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.7 });
      const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 10), gripMat);
      gripL.rotation.z = Math.PI / 2;
      gripL.position.set(-0.22, -0.24, -0.42);
      const gripR = gripL.clone();
      gripR.position.x = 0.22;
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.18), new THREE.MeshStandardMaterial({ color: barColor, roughness: 0.4 }));
      stem.position.set(0, -0.26, -0.40);
      const handMat = new THREE.MeshStandardMaterial({ color: 0x3b33c9, roughness: 0.55 });
      const handL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.14), handMat);
      handL.position.set(-0.20, -0.21, -0.37);
      const handR = handL.clone();
      handR.position.x = 0.20;
      g.add(bar, gripL, gripR, stem, handL, handR);
      if (hasScreen) {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), darkMetal);
        dial.rotation.x = Math.PI / 2.6;
        dial.position.set(0, -0.19, -0.46);
        g.add(dial);
      }
      g.visible = false;
      return g;
    };

    this.fppRigs.cycle = makeHandleFpp(0x3b82f6, false);
    this.fppRigs.bike = makeHandleFpp(0x10b981, true);
    this.fppRigs.motorcycle = makeHandleFpp(0xe11d48, true);

    // 2. Truck FPP rig: Dashboard + Steering wheel + Rainy Windscreen Wipers!
    const truckFpp = new THREE.Group();
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.28, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.7 })
    );
    dash.position.set(0, -0.36, -0.56);
    const wheelRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.022, 8, 22),
      new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.6 })
    );
    wheelRing.position.set(0, -0.22, -0.44);
    wheelRing.rotation.x = -0.35;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.025, 0.025), darkMetal);
    wheelRing.add(spoke);
    this.truckSteerWheel = wheelRing;

    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.07, 0.08), darkMetal);
    frameTop.position.set(0, 0.34, -0.66);

    const wiperMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.6 });
    this.wiperL = new THREE.Group();
    this.wiperL.position.set(-0.34, -0.20, -0.65);
    const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.44, 0.02), wiperMat);
    bladeL.position.y = 0.22;
    this.wiperL.add(bladeL);

    this.wiperR = new THREE.Group();
    this.wiperR.position.set(0.28, -0.20, -0.65);
    const bladeR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.44, 0.02), wiperMat);
    bladeR.position.y = 0.22;
    this.wiperR.add(bladeR);

    truckFpp.add(dash, wheelRing, frameTop, this.wiperL, this.wiperR);
    truckFpp.visible = false;
    this.fppRigs.truck = truckFpp;
  }

  attachFppToCamera(camera) {
    for (const k of VEHICLE_ORDER) {
      camera.add(this.fppRigs[k]);
    }
  }

  setVehicle(type) {
    if (!VEHICLE_SPECS[type]) return;
    this.type = type;
    for (const k of VEHICLE_ORDER) {
      this.models[k].visible = k === type;
    }
    this._syncVisibility();
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this._syncVisibility();
  }

  _syncVisibility() {
    const isFpp = this.cameraMode === 'fpp';
    this.leanGroup.visible = !isFpp;
    for (const k of VEHICLE_ORDER) {
      this.fppRigs[k].visible = isFpp && k === this.type;
    }
  }

  setPosition(x, y, z, yaw = 0) {
    this.root.position.set(x, y, z);
    this.yaw = yaw;
    this.root.rotation.y = yaw;
    this.speed = 0;
    this.groundY = y;
  }

  update(dt, input, world, timeMode, weatherMode, inInterior) {
    if (inInterior) {
      this.root.visible = true; // Stay parked visibly outside windows!
      this.leanGroup.visible = true;
      for (const k of VEHICLE_ORDER) this.fppRigs[k].visible = false;
      this.headlight.intensity = timeMode === 'night' ? 1.5 : 0;
      return;
    }
    this._syncVisibility();

    const spec = VEHICLE_SPECS[this.type];
    const maxS = input.shift ? spec.boostSpeed : spec.maxSpeed;

    // Acceleration / Brake / Coast
    if (input.forward) {
      this.speed += spec.accel * (input.shift ? 1.3 : 1.0) * dt;
    } else if (input.backward) {
      if (this.speed > 0.5) {
        this.speed -= spec.brake * dt;
      } else {
        this.speed -= spec.accel * 0.55 * dt;
      }
    } else {
      // Natural rolling friction
      const sign = Math.sign(this.speed);
      const decel = spec.drag * dt;
      this.speed = Math.abs(this.speed) <= decel ? 0 : this.speed - sign * decel;
    }

    if (input.brake) {
      const sign = Math.sign(this.speed);
      const b = spec.brake * 1.35 * dt;
      this.speed = Math.abs(this.speed) <= b ? 0 : this.speed - sign * b;
    }

    this.speed = Math.max(-maxS * 0.42, Math.min(maxS, this.speed));

    // Steering (speed-sensitive feel; allows gentle stationary pivot so players never get stuck!)
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const dirSign = this.speed < -0.3 ? -1 : 1;
    const speedFactor = 0.35 + Math.min(1, Math.abs(this.speed) / 8) * 0.65;
    this.yaw += steerInput * spec.turnRate * speedFactor * dirSign * dt;

    // Lean visual
    const targetLean = steerInput * spec.leanFactor * Math.min(1, Math.abs(this.speed) / 14);
    this.leanAngle += (targetLean - this.leanAngle) * Math.min(1, dt * 8);
    this.leanGroup.rotation.z = this.leanAngle;

    // Move & slide against world colliders + water check
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const dx = -sinY * this.speed * dt;
    const dz = -cosY * this.speed * dt;

    let nx = this.root.position.x + dx;
    let nz = this.root.position.z + dz;

    const resolved = world.resolveMovement(
      this.root.position.x,
      this.root.position.z,
      nx,
      nz,
      spec.radius
    );
    nx = resolved.x;
    nz = resolved.z;
    if (resolved.hit) {
      this.speed *= 0.62;
    }

    const targetY = world.getGroundY(nx, nz);
    this.groundY += (targetY - this.groundY) * Math.min(1, dt * 16);

    this.root.position.set(nx, this.groundY, nz);
    this.root.rotation.y = this.yaw;

    // Wheel spin + cape flutter
    this.wheelSpin -= this.speed * dt * 2.2;
    const wheels = this.wheels[this.type];
    if (wheels) {
      for (let i = 0; i < wheels.length; i++) {
        wheels[i].rotation.x = this.wheelSpin;
      }
    }
    const cape = this.capes[this.type];
    if (cape) {
      const spdNorm = Math.min(1, Math.abs(this.speed) / 24);
      const t = performance.now() * 0.008;
      cape.rotation.x = 0.25 + spdNorm * 0.92 + Math.sin(t) * (0.04 + spdNorm * 0.09);
    }

    // Truck steering wheel & windscreen wipers in Rainy weather
    if (this.truckSteerWheel) {
      this.truckSteerWheel.rotation.z = steerInput * 0.55;
    }
    if (this.wiperL && this.wiperR) {
      const rainy = weatherMode === 'rainy';
      this.wiperL.visible = rainy;
      this.wiperR.visible = rainy;
      if (rainy) {
        const sweep = Math.sin(performance.now() * 0.0055) * 0.65 - 0.15;
        this.wiperL.rotation.z = sweep;
        this.wiperR.rotation.z = sweep;
      }
    }

    // Headlights at night
    const isNight = timeMode === 'night';
    const targetLight = isNight ? (this.type === 'cycle' ? 3.8 : 6.5) : 0;
    this.headlight.intensity += (targetLight - this.headlight.intensity) * Math.min(1, dt * 4);
    for (let i = 0; i < this.headlightMats.length; i++) {
      this.headlightMats[i].emissiveIntensity = isNight ? 2.4 : 0.18;
    }
  }
}
