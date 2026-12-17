import * as THREE from '../vendor/three.min.js';

// Compact stylised New York City open world (~1.2km x 1.2km)

export const AVENUES = [-280, -200, -120, -40, 40, 120, 200, 280];
export const STREETS = [-320, -240, -160, -80, 0, 80, 160, 240, 315];

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#313742';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle asphalt grain
  for (let i = 0; i < 1600; i++) {
    const shade = 44 + ((i * 37) % 18);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
    ctx.fillRect((i * 73) % 256, (i * 139) % 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#222a38';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 8; y < 252; y += 16) {
    for (let x = 8; x < 122; x += 20) {
      const lit = ((x * 13 + y * 29) % 7) > 1;
      ctx.fillStyle = lit ? '#ffd98a' : '#2f3d54';
      ctx.fillRect(x, y, 12, 10);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBillboardTexture(title, subtitle, bg1, bg2, accent) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, bg1);
  grad.addColorStop(1, bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 58);
  ctx.fillStyle = accent;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(subtitle, 128, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(text, bg, fg = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = fg;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class NYCWorld {
  constructor(scene, weatherSystem) {
    this.scene = scene;
    this.weather = weatherSystem;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.colliders = []; // { minX, maxX, minZ, maxZ }
    this.interiorDoors = []; // { id, name, x, z, spawnYaw }
    this.subwaySpots = []; // { x, z }
    this.steamPuffs = [];
    this.buildingBlocks = []; // For minimap rendering!

    this._initMaterials();
  }

  _initMaterials() {
    this.mats = {
      road: new THREE.MeshStandardMaterial({
        map: makeRoadTexture(),
        color: 0x2d323b,
        roughness: 0.72,
        metalness: 0.12,
      }),
      sidewalk: new THREE.MeshStandardMaterial({ color: 0x8e95a0, roughness: 0.88 }),
      grass: new THREE.MeshStandardMaterial({ color: 0x3b7a46, roughness: 0.92 }),
      water: new THREE.MeshStandardMaterial({
        color: 0x164e78,
        roughness: 0.18,
        metalness: 0.48,
      }),
      roofs: new THREE.MeshStandardMaterial({ color: 0x474f5c, roughness: 0.85 }),
      windowGlow: new THREE.MeshStandardMaterial({
        map: makeWindowTexture(),
        emissiveMap: makeWindowTexture(),
        emissive: 0xffd584,
        emissiveIntensity: 0.15,
        roughness: 0.4,
      }),
      lampGlow: new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xffd277,
        emissiveIntensity: 0.15,
        roughness: 0.25,
      }),
      stone: new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.8 }),
      redSteps: new THREE.MeshStandardMaterial({
        color: 0xd92638,
        emissive: 0x4f0a12,
        emissiveIntensity: 0.35,
        roughness: 0.45,
      }),
      wood: new THREE.MeshStandardMaterial({ color: 0x8a5b36, roughness: 0.82 }),
      liberty: new THREE.MeshStandardMaterial({ color: 0x5ea892, roughness: 0.55, metalness: 0.15 }),
    };

    this.weather.registerWorldMaterials({
      road: this.mats.road,
      sidewalk: this.mats.sidewalk,
      grass: this.mats.grass,
      roofs: this.mats.roofs,
      windowGlow: this.mats.windowGlow,
      lampGlow: this.mats.lampGlow,
    });
  }

  _addCollider(cx, cz, w, d) {
    this.colliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
    });
  }

  buildBaseAndWater() {
    // Ocean / East River / Hudson base plane
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), this.mats.water);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.85;
    water.receiveShadow = true;
    this.group.add(water);

    // Manhattan landmass (-340..340 in X, -390..340 in Z)
    const manhattan = new THREE.Mesh(new THREE.BoxGeometry(680, 1.0, 730), this.mats.sidewalk);
    manhattan.position.set(0, -0.45, -25);
    manhattan.receiveShadow = true;
    this.group.add(manhattan);

    // Manhattan Road Grid (Asphalt corridors raised slightly over sidewalk slab, sidewalks around blocks)
    const roadMat = this.mats.road;
    const laneMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xe5e7eb });

    // Avenues (North-South)
    for (const ax of AVENUES) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(15, 706), roadMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(ax, 0.02, -25);
      road.receiveShadow = true;
      this.group.add(road);

      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 700), laneMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(ax, 0.03, -25);
      this.group.add(stripe);
    }

    // Streets (East-West)
    for (const sz of STREETS) {
      // Skip street asphalt through heart of Central Park (-240 inside park becomes path)
      if (sz === -240) {
        const wRoad = new THREE.Mesh(new THREE.PlaneGeometry(140, 15), roadMat);
        wRoad.rotation.x = -Math.PI / 2;
        wRoad.position.set(-265, 0.021, sz);
        wRoad.receiveShadow = true;
        const eRoad = new THREE.Mesh(new THREE.PlaneGeometry(210, 15), roadMat);
        eRoad.rotation.x = -Math.PI / 2;
        eRoad.position.set(225, 0.021, sz);
        eRoad.receiveShadow = true;
        this.group.add(wRoad, eRoad);
        continue;
      }
      const road = new THREE.Mesh(new THREE.PlaneGeometry(666, 15), roadMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(0, 0.021, sz);
      road.receiveShadow = true;
      this.group.add(road);
    }

    // Crosswalks at major intersections
    const crossGeo = new THREE.PlaneGeometry(1.1, 3.6);
    const crossCount = AVENUES.length * STREETS.length * 4;
    const crossMesh = new THREE.InstancedMesh(crossGeo, crossMat, crossCount);
    crossMesh.receiveShadow = false;
    const dummy = new THREE.Object3D();
    let ci = 0;
    for (const ax of AVENUES) {
      for (const sz of STREETS) {
        if (sz === -240 && ax >= -190 && ax <= 110) continue;
        for (let k = -1.5; k <= 1.5; k += 1) {
          dummy.position.set(ax + k * 2.6, 0.032, sz + 9.4);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.updateMatrix();
          if (ci < crossCount) crossMesh.setMatrixAt(ci++, dummy.matrix);
        }
      }
    }
    crossMesh.count = ci;
    crossMesh.instanceMatrix.needsUpdate = true;
    crossMesh.computeBoundingSphere();
    this.group.add(crossMesh);

    // Brooklyn Bank (East across East River: X 485..595, Z -160..300)
    const brooklynBase = new THREE.Mesh(new THREE.BoxGeometry(110, 1.0, 460), this.mats.sidewalk);
    brooklynBase.position.set(540, -0.45, 70);
    brooklynBase.receiveShadow = true;
    const brooklynPark = new THREE.Mesh(new THREE.PlaneGeometry(64, 420), this.mats.grass);
    brooklynPark.rotation.x = -Math.PI / 2;
    brooklynPark.position.set(520, 0.06, 70);
    brooklynPark.receiveShadow = true;
    const brooklynRoad = new THREE.Mesh(new THREE.PlaneGeometry(16, 380), roadMat);
    brooklynRoad.rotation.x = -Math.PI / 2;
    brooklynRoad.position.set(542, 0.07, 70);
    this.group.add(brooklynBase, brooklynPark, brooklynRoad);

    // Brooklyn Waterfront Bench (#13) at (505, 168)
    const bench = new THREE.Group();
    const bSeat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 3.2), this.mats.wood);
    bSeat.position.y = 0.55;
    const bBack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 3.2), this.mats.wood);
    bBack.position.set(0.38, 0.85, 0);
    bench.add(bSeat, bBack);
    bench.position.set(503, 0.05, 168);
    this.group.add(bench);

    // Brooklyn row of brownstones
    const bStoneMat = new THREE.MeshStandardMaterial({ color: 0x8b4d3b, roughness: 0.78 });
    for (let z = -100; z <= 200; z += 42) {
      if (Math.abs(z - 240) < 35) continue;
      const bh = 16 + ((z + 200) % 14);
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(24, bh, 30), bStoneMat);
      bldg.position.set(574, bh / 2, z);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      this.group.add(bldg);
      this._addCollider(574, z, 24, 30);
    }

    // Distant outer skyline silhouette ring (atmospheric depth)
    const silMat = new THREE.MeshBasicMaterial({ color: 0x293446 });
    const silGeo = new THREE.BoxGeometry(24, 1, 24);
    const silCount = 64;
    const silMesh = new THREE.InstancedMesh(silGeo, silMat, silCount);
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    for (let i = 0; i < silCount; i++) {
      const ang = (i / silCount) * Math.PI * 2;
      const r = 740 + (i % 3) * 45;
      const h = 45 + ((i * 29) % 110);
      pos.set(Math.cos(ang) * r, h / 2 - 2, Math.sin(ang) * r);
      sc.set(1 + (i % 2) * 0.6, h, 1 + (i % 3) * 0.5);
      m4.compose(pos, q, sc);
      silMesh.setMatrixAt(i, m4);
    }
    silMesh.instanceMatrix.needsUpdate = true;
    silMesh.computeBoundingSphere();
    this.group.add(silMesh);
  }

  buildLandmarksAndBridge() {
    // 1. Central Park (X: -190..110, Z: -370..-170)
    const parkLawn = new THREE.Mesh(new THREE.PlaneGeometry(300, 200), this.mats.grass);
    parkLawn.rotation.x = -Math.PI / 2;
    parkLawn.position.set(-40, 0.05, -270);
    parkLawn.receiveShadow = true;
    this.group.add(parkLawn);

    // Park gravel paths
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xa89f8d, roughness: 0.92 });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(260, 7.5), pathMat);
    p1.rotation.x = -Math.PI / 2;
    p1.position.set(-40, 0.065, -218);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 180), pathMat);
    p2.rotation.x = -Math.PI / 2;
    p2.position.set(-22, 0.065, -270);
    const p3 = new THREE.Mesh(new THREE.PlaneGeometry(180, 7.5), pathMat);
    p3.rotation.x = -Math.PI / 2;
    p3.position.set(-10, 0.065, -242);
    this.group.add(p1, p2, p3);

    // Central Park Lake (-95, -265)
    const lakeGeo = new THREE.CircleGeometry(32, 24);
    lakeGeo.rotateX(-Math.PI / 2);
    const lake = new THREE.Mesh(lakeGeo, this.mats.water);
    lake.scale.set(1.25, 1, 0.85);
    lake.position.set(-95, 0.08, -265);
    this.group.add(lake);

    // Central Park Stone Bridge (#2 at -95, -265 across lake!)
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(58, 0.6, 7.5), this.mats.stone);
    bridgeDeck.position.set(-95, 1.3, -265);
    bridgeDeck.castShadow = true;
    bridgeDeck.receiveShadow = true;
    const paraL = new THREE.Mesh(new THREE.BoxGeometry(58, 0.9, 0.5), this.mats.stone);
    paraL.position.set(-95, 1.9, -268.6);
    const paraR = paraL.clone();
    paraR.position.z = -261.4;
    this.group.add(bridgeDeck, paraL, paraR);

    // Central Park Fountain (#3 at -22, -242)
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8.2, 0.8, 20), this.mats.stone);
    fBase.position.set(-22, 0.45, -242);
    const fWater = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 0.15, 20), this.mats.water);
    fWater.position.set(-22, 0.82, -242);
    const fSpire = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 3.2, 12), this.mats.stone);
    fSpire.position.set(-22, 2.0, -242);
    this.group.add(fBase, fWater, fSpire);
    this._addCollider(-22, -242, 14, 14);

    // Central Park Bandstand (#15 at +52, -225)
    const bsBase = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.5, 0.7, 8), this.mats.stone);
    bsBase.position.set(52, 0.38, -225);
    const bsRoof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 3.2, 8), new THREE.MeshStandardMaterial({ color: 0x3b6e5c, roughness: 0.6 }));
    bsRoof.position.set(52, 5.4, -225);
    this.group.add(bsBase, bsRoof);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.8, 8), this.mats.stone);
      col.position.set(52 + Math.cos(a) * 5.2, 2.5, -225 + Math.sin(a) * 5.2);
      this.group.add(col);
    }

    // Central Park Boathouse (#16 at -56, -280)
    const bh = new THREE.Mesh(new THREE.BoxGeometry(12, 4.5, 9), this.mats.wood);
    bh.position.set(-56, 2.3, -280);
    bh.castShadow = true;
    const bhRoof = new THREE.Mesh(new THREE.ConeGeometry(9.2, 3.0, 4), new THREE.MeshStandardMaterial({ color: 0x265947, roughness: 0.7 }));
    bhRoof.rotation.y = Math.PI / 4;
    bhRoof.position.set(-56, 6.0, -280);
    this.group.add(bh, bhRoof);
    this._addCollider(-56, -280, 12, 9);

    // Tree-lined Stone Tunnel (#17 at -148, -218) - rideable through!
    const tWallL = new THREE.Mesh(new THREE.BoxGeometry(16, 4.8, 1.4), this.mats.stone);
    tWallL.position.set(-148, 2.4, -222.5);
    const tWallR = tWallL.clone();
    tWallR.position.z = -213.5;
    const tRoof = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 10.4), this.mats.stone);
    tRoof.position.set(-148, 5.2, -218);
    this.group.add(tWallL, tWallR, tRoof);
    this._addCollider(-148, -222.5, 16, 1.4);
    this._addCollider(-148, -213.5, 16, 1.4);

    // Quiet Hilltop at north edge of Central Park (#20 at +40, -335)
    const hill = new THREE.Mesh(new THREE.CylinderGeometry(16, 24, 3.6, 16), this.mats.grass);
    hill.position.set(40, 1.8, -335);
    hill.receiveShadow = true;
    const hillRock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), this.mats.stone);
    hillRock.position.set(44, 3.6, -337);
    this.group.add(hill, hillRock);

    // 2. Times Square (-120, -80) & Red Steps (#1 at -120, -104)
    for (let s = 0; s < 6; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(14, 0.75, 1.6), this.mats.redSteps);
      step.position.set(-120, 0.38 + s * 0.72, -98 - s * 1.6);
      step.castShadow = true;
      step.receiveShadow = true;
      this.group.add(step);
    }
    const tsBillboards = [
      { x: -144, y: 20, z: -80, ry: Math.PI / 2, t: 'JEEBA COLA', s: 'REFRESH NYC', c1: '#dc2626', c2: '#7f1d1d', a: '#fde047' },
      { x: -96, y: 22, z: -80, ry: -Math.PI / 2, t: 'BROADWAY LIVE', s: 'TONIGHT 8 PM', c1: '#4f46e5', c2: '#1e1b4b', a: '#38bdf8' },
      { x: -120, y: 26, z: -116, ry: 0, t: 'TIMES SQUARE', s: 'HEART OF NEW YORK', c1: '#0284c7', c2: '#0f172a', a: '#f472b6' },
      { x: -144, y: 34, z: -98, ry: Math.PI / 2, t: 'STAR COFFEE', s: 'OPEN 24 HOURS', c1: '#059669', c2: '#064e3b', a: '#fef08a' },
    ];
    for (const b of tsBillboards) {
      const tex = makeBillboardTexture(b.t, b.s, b.c1, b.c2, b.a);
      const bMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: 0.78,
        roughness: 0.3,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 0.8), bMat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.rotation.y = b.ry;
      this.group.add(mesh);
    }

    // 3. Empire State Building (X: -16, Z: -20)
    const esbMat = new THREE.MeshStandardMaterial({ color: 0xc2bcb0, roughness: 0.65 });
    const esbBase = new THREE.Mesh(new THREE.BoxGeometry(26, 22, 26), esbMat);
    esbBase.position.set(-16, 11, -20);
    const esbMid = new THREE.Mesh(new THREE.BoxGeometry(17, 62, 17), this.mats.windowGlow);
    esbMid.position.set(-16, 53, -20);
    const esbTop = new THREE.Mesh(new THREE.BoxGeometry(11, 28, 11), esbMat);
    esbTop.position.set(-16, 98, -20);
    const esbSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 2.2, 26, 10), this.mats.lampGlow);
    esbSpire.position.set(-16, 125, -20);
    esbBase.castShadow = true;
    this.group.add(esbBase, esbMid, esbTop, esbSpire);
    this._addCollider(-16, -20, 26, 26);
    this.buildingBlocks.push({ x: -16, z: -20, w: 26, d: 26, color: '#a5b4fc' });

    // 4. Chrysler Building (X: +96, Z: -54)
    const chrysBody = new THREE.Mesh(new THREE.BoxGeometry(20, 74, 20), this.mats.windowGlow);
    chrysBody.position.set(96, 37, -54);
    this.group.add(chrysBody);
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.78 });
    for (let t = 0; t < 4; t++) {
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(7.5 - t * 1.4, 8.2 - t * 1.4, 4.2, 12), silverMat);
      arch.position.set(96, 76 + t * 4.2, -54);
      this.group.add(arch);
    }
    const chrysSpire = new THREE.Mesh(new THREE.ConeGeometry(1.4, 18, 8), silverMat);
    chrysSpire.position.set(96, 99, -54);
    this.group.add(chrysSpire);
    this._addCollider(96, -54, 20, 20);
    this.buildingBlocks.push({ x: 96, z: -54, w: 20, d: 20, color: '#cbd5e1' });

    // 5. One World Trade Center (X: -222, Z: +272)
    const owtcMat = new THREE.MeshStandardMaterial({
      color: 0x6ba7d6,
      roughness: 0.18,
      metalness: 0.65,
      emissive: 0x102845,
      emissiveIntensity: 0.35,
    });
    const owtc = new THREE.Mesh(new THREE.CylinderGeometry(10, 15, 138, 4), owtcMat);
    owtc.rotation.y = Math.PI / 4;
    owtc.position.set(-222, 69, 272);
    const owtcSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.9, 28, 8), silverMat);
    owtcSpire.position.set(-222, 152, 272);
    this.group.add(owtc, owtcSpire);
    this._addCollider(-222, 272, 22, 22);
    this.buildingBlocks.push({ x: -222, z: 272, w: 22, d: 22, color: '#60a5fa' });

    // 6. Flatiron Building (Triangular wedge at -46, +56)
    const flatShape = new THREE.Shape();
    flatShape.moveTo(0, 16);
    flatShape.lineTo(-9, -12);
    flatShape.lineTo(9, -12);
    flatShape.closePath();
    const flatGeo = new THREE.ExtrudeGeometry(flatShape, { depth: 46, bevelEnabled: false });
    flatGeo.rotateX(-Math.PI / 2);
    const flatMat = new THREE.MeshStandardMaterial({ color: 0xd6cbb8, roughness: 0.72 });
    const flat = new THREE.Mesh(flatGeo, flatMat);
    flat.position.set(-46, 0, 56);
    flat.castShadow = true;
    this.group.add(flat);
    this._addCollider(-46, 56, 18, 22);
    this.buildingBlocks.push({ x: -46, z: 56, w: 18, d: 22, color: '#d6cbb8' });

    // 7. Rockefeller Plaza (#14 at -68, -122)
    const rockPlinth = new THREE.Mesh(new THREE.BoxGeometry(26, 0.4, 24), this.mats.stone);
    rockPlinth.position.set(-68, 0.2, -122);
    const rockPool = new THREE.Mesh(new THREE.PlaneGeometry(14, 12), this.mats.water);
    rockPool.rotation.x = -Math.PI / 2;
    rockPool.position.set(-68, 0.44, -122);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.8 });
    const rockStatue = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.45, 10, 20), goldMat);
    rockStatue.position.set(-68, 3.2, -129);
    const rockTower = new THREE.Mesh(new THREE.BoxGeometry(20, 72, 16), this.mats.stone);
    rockTower.position.set(-68, 36, -142);
    this.group.add(rockPlinth, rockPool, rockStatue, rockTower);
    this._addCollider(-68, -142, 20, 16);

    // 8. Washington Square Arch (#11 at -120, +160) — ride straight through!
    const archLegL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 12, 5.2), this.mats.stone);
    archLegL.position.set(-127.5, 6, 160);
    const archLegR = archLegL.clone();
    archLegR.position.x = -112.5;
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(20, 4.4, 5.4), this.mats.stone);
    archTop.position.set(-120, 13.8, 160);
    this.group.add(archLegL, archLegR, archTop);
    this._addCollider(-127.5, 160, 4.2, 5.2);
    this._addCollider(-112.5, 160, 4.2, 5.2);

    // 9. Brooklyn Bridge (rideable Z = +240, X = +225 .. +535!)
    this._buildBrooklynBridge();

    // 10. East River Pier (#7 at Z = +80, X = +330..+372)
    const pier = new THREE.Mesh(new THREE.BoxGeometry(44, 0.8, 11), this.mats.wood);
    pier.position.set(350, 0.25, 80);
    pier.receiveShadow = true;
    this.group.add(pier);
    for (let px = 334; px <= 368; px += 8) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.5, 8), this.mats.wood);
      post.position.set(px, 0.9, 75);
      const post2 = post.clone();
      post2.position.z = 85;
      this.group.add(post, post2);
    }

    // 11. Ferry Dock (#6 at X = -200, Z = +335..+382) + Statue of Liberty Island (-265, +458)
    const ferryDock = new THREE.Mesh(new THREE.BoxGeometry(14, 0.8, 48), this.mats.wood);
    ferryDock.position.set(-200, 0.25, 358);
    this.group.add(ferryDock);

    const isl = new THREE.Mesh(new THREE.CylinderGeometry(28, 34, 2.2, 12), this.mats.grass);
    isl.position.set(-265, 0.2, 458);
    const ped1 = new THREE.Mesh(new THREE.BoxGeometry(18, 10, 18), this.mats.stone);
    ped1.position.set(-265, 6, 458);
    const ped2 = new THREE.Mesh(new THREE.BoxGeometry(12, 14, 12), this.mats.stone);
    ped2.position.set(-265, 18, 458);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.5, 22, 12), this.mats.liberty);
    body.position.set(-265, 36, 458);
    const head = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 10), this.mats.liberty);
    head.position.set(-265, 49, 458);
    const torchArm = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 10, 8), this.mats.liberty);
    torchArm.position.set(-261, 52, 454);
    torchArm.rotation.z = -0.3;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.2, 8), this.mats.lampGlow);
    flame.position.set(-259.5, 58, 454);
    this.group.add(isl, ped1, ped2, body, head, torchArm, flame);

    // 12. Roof Garden Ramp Building (#9 at X = +158, Z = +120)
    const rgBldg = new THREE.Mesh(new THREE.BoxGeometry(24, 6.0, 22), new THREE.MeshStandardMaterial({ color: 0xa45d44, roughness: 0.78 }));
    rgBldg.position.set(158, 3.0, 120);
    rgBldg.receiveShadow = true;
    const rgLawn = new THREE.Mesh(new THREE.PlaneGeometry(22, 20), this.mats.grass);
    rgLawn.rotation.x = -Math.PI / 2;
    rgLawn.position.set(158, 6.02, 120);
    // Rideable ramp from X=131 (Y=0) up to X=146 (Y=6.0)
    const rampLen = Math.hypot(16, 6);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.6, 8), this.mats.stone);
    ramp.position.set(138.5, 2.85, 120);
    ramp.rotation.z = Math.atan2(6, 16);
    ramp.receiveShadow = true;
    this.group.add(rgBldg, rgLawn, ramp);
    this.buildingBlocks.push({ x: 158, z: 120, w: 24, d: 22, color: '#4ade80' });

    // 13. Street Food Cart Corner (#10 at X = +14, Z = +118)
    const cartBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 1.4), silverMat);
    cartBody.position.set(14, 0.8, 118);
    const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), silverMat);
    umbPole.position.set(14, 2.1, 118);
    const umbTop = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 })
    );
    umbTop.position.set(14, 3.3, 118);
    this.group.add(cartBody, umbPole, umbTop);
    this._addCollider(14, 118, 2.8, 1.6);

    // 14. Subway Station Entrances (#8 at -142, +24 + 3 more around city)
    const subCoords = [
      { x: -142, z: 24 },
      { x: 24, z: -60 },
      { x: -102, z: 140 },
      { x: 180, z: 60 },
    ];
    const greenRailMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 });
    const globeMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.6 });
    for (const sc of subCoords) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 2.4), greenRailMat);
      box.position.set(sc.x, 0.6, sc.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), greenRailMat);
      pole.position.set(sc.x - 1.9, 1.5, sc.z - 1.0);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), globeMat);
      globe.position.set(sc.x - 1.9, 2.8, sc.z - 1.0);
      this.group.add(box, pole, globe);
      this._addCollider(sc.x, sc.z, 4.2, 2.4);
      this.subwaySpots.push(sc);
    }
  }

  _buildBrooklynBridge() {
    // Smooth deck segments from X=225 to X=535 along Z=240 (width 13m)
    const startX = 225;
    const endX = 535;
    const segs = 24;
    const span = endX - startX;
    for (let i = 0; i < segs; i++) {
      const x0 = startX + (i / segs) * span;
      const x1 = startX + ((i + 1) / segs) * span;
      const xm = (x0 + x1) * 0.5;
      const y0 = this._bridgeElevation(x0);
      const y1 = this._bridgeElevation(x1);
      const ym = (y0 + y1) * 0.5;
      const len = Math.hypot(x1 - x0, y1 - y0) + 0.15;
      const pitch = Math.atan2(y1 - y0, x1 - x0);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.7, 13), this.mats.road);
      seg.position.set(xm, ym - 0.3, 240);
      seg.rotation.z = pitch;
      seg.receiveShadow = true;
      this.group.add(seg);

      // Guardrails
      const railL = new THREE.Mesh(new THREE.BoxGeometry(len, 1.0, 0.4), this.mats.stone);
      railL.position.set(xm, ym + 0.5, 233.7);
      railL.rotation.z = pitch;
      const railR = railL.clone();
      railR.position.z = 246.3;
      this.group.add(railL, railR);
    }

    // Two grand Gothic Stone Towers (West tower at X=355, East tower at X=455)
    for (const tx of [355, 455]) {
      const ty = this._bridgeElevation(tx);
      const colL = new THREE.Mesh(new THREE.BoxGeometry(5.5, 34, 2.2), this.mats.stone);
      colL.position.set(tx, ty + 14, 233.8);
      const colR = colL.clone();
      colR.position.z = 246.2;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(5.5, 6.5, 14.6), this.mats.stone);
      topBar.position.set(tx, ty + 28, 240);
      this.group.add(colL, colR, topBar);
      this._addCollider(tx, 233.8, 5.5, 2.2);
      this._addCollider(tx, 246.2, 5.5, 2.2);
    }

    // Suspension cables
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.6 });
    const cableSpans = [
      [250, 2, 355, 39],
      [355, 39, 455, 39],
      [455, 39, 515, 3],
    ];
    for (const [x1, y1, x2, y2] of cableSpans) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      for (const cz of [234, 246]) {
        const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, len, 6), cableMat);
        cab.position.set((x1 + x2) / 2, (y1 + y2) / 2, cz);
        cab.rotation.z = ang + Math.PI / 2;
        this.group.add(cab);
      }
    }
  }

  _bridgeElevation(x) {
    if (x < 225 || x > 535) return 0;
    const t = (x - 225) / (535 - 225);
    return Math.sin(t * Math.PI) * 11.5;
  }

  buildEnterableFacades() {
    // All 10 Enterable Interiors facades positioned clearly along Manhattan avenues/streets!
    const defs = [
      { id: 'bookstore', name: 'Corner Bookstore', x: -154, z: 120, w: 20, h: 14, d: 18, color: 0x92400e, doorSide: 'south', doorPos: [-154, 130], yaw: 0 },
      { id: 'pizza', name: 'Pizza Slice Shop', x: -78, z: 24, w: 18, h: 12, d: 16, color: 0xdc2626, doorSide: 'south', doorPos: [-78, 33], yaw: 0 },
      { id: 'giftshop', name: 'Times Square Gift Shop', x: -154, z: -56, w: 20, h: 16, d: 18, color: 0x7c3aed, doorSide: 'east', doorPos: [-143, -56], yaw: Math.PI / 2 },
      { id: 'coffee', name: 'Coffee Shop', x: -14, z: 120, w: 18, h: 12, d: 16, color: 0x78350f, doorSide: 'west', doorPos: [-24, 120], yaw: -Math.PI / 2 },
      { id: 'sneakers', name: 'Sneaker Store', x: -78, z: -38, w: 20, h: 14, d: 16, color: 0x0284c7, doorSide: 'west', doorPos: [-89, -38], yaw: -Math.PI / 2 },
      { id: 'toys', name: 'Toy Store', x: 78, z: 40, w: 20, h: 15, d: 18, color: 0xec4899, doorSide: 'west', doorPos: [67, 40], yaw: -Math.PI / 2 },
      { id: 'gallery', name: 'Art Gallery', x: -236, z: 120, w: 22, h: 14, d: 18, color: 0x475569, doorSide: 'east', doorPos: [-224, 120], yaw: Math.PI / 2 },
      { id: 'jewellery', name: 'Jewellery Store', x: 16, z: -134, w: 18, h: 14, d: 16, color: 0x0f766e, doorSide: 'south', doorPos: [16, -125], yaw: 0 },
      { id: 'grandcentral', name: 'Grand Central Terminal', x: 40, z: -116, w: 34, h: 22, d: 24, color: 0xc2b59b, doorSide: 'south', doorPos: [40, -103], yaw: 0 },
      { id: 'mall', name: 'City Mall', x: 158, z: -26, w: 30, h: 24, d: 26, color: 0x334155, doorSide: 'west', doorPos: [142, -26], yaw: -Math.PI / 2 },
    ];

    const doorFrameMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });

    for (const b of defs) {
      const mat = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.6 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
      mesh.position.set(b.x, b.h / 2, b.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this._addCollider(b.x, b.z, b.w, b.d);
      this.buildingBlocks.push({ x: b.x, z: b.z, w: b.w, d: b.d, color: '#fbbf24' });

      // Glowing doorway marker + store sign
      const signTex = makeSignTexture(b.name.toUpperCase(), '#111827', '#fde047');
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(b.w - 2, 12), 2.5), signMat);
      const door = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.0, 0.5), doorFrameMat);

      if (b.doorSide === 'south') {
        door.position.set(b.x, 2.0, b.z + b.d / 2 + 0.15);
        sign.position.set(b.x, 5.4, b.z + b.d / 2 + 0.2);
      } else if (b.doorSide === 'west') {
        door.rotation.y = Math.PI / 2;
        door.position.set(b.x - b.w / 2 - 0.15, 2.0, b.z);
        sign.rotation.y = -Math.PI / 2;
        sign.position.set(b.x - b.w / 2 - 0.2, 5.4, b.z);
      } else {
        door.rotation.y = Math.PI / 2;
        door.position.set(b.x + b.w / 2 + 0.15, 2.0, b.z);
        sign.rotation.y = Math.PI / 2;
        sign.position.set(b.x + b.w / 2 + 0.2, 5.4, b.z);
      }
      this.group.add(door, sign);

      // Floor trigger ring outside door
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.5, 20),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(b.doorPos[0], 0.05, b.doorPos[1]);
      this.group.add(ring);

      this.interiorDoors.push({
        id: b.id,
        name: b.name,
        x: b.doorPos[0],
        z: b.doorPos[1],
        spawnYaw: b.yaw,
      });
    }
  }

  buildCityBlocksAndProps() {
    // Procedural Manhattan skyline blocks (skipping streets, avenues, Central Park, landmarks & interior buildings)
    const blockColors = [0x475569, 0x64748b, 0x7c5b4b, 0x4b5563, 0x3b495e, 0x8a7968];
    const bGeos = new THREE.BoxGeometry(1, 1, 1);
    const roofGeo = new THREE.BoxGeometry(1, 0.4, 1);

    const placements = [];
    for (let ai = 0; ai < AVENUES.length - 1; ai++) {
      for (let si = 0; si < STREETS.length - 1; si++) {
        const cx = (AVENUES[ai] + AVENUES[ai + 1]) * 0.5;
        const cz = (STREETS[si] + STREETS[si + 1]) * 0.5;

        // Skip Central Park area
        if (cx >= -190 && cx <= 110 && cz <= -170 && cz >= -370) continue;
        // Skip landmark / special blocks
        if (Math.abs(cx - (-16)) < 28 && Math.abs(cz - (-20)) < 28) continue; // ESB
        if (Math.abs(cx - 96) < 28 && Math.abs(cz - (-54)) < 28) continue; // Chrysler
        if (Math.abs(cx - (-46)) < 28 && Math.abs(cz - 56) < 28) continue; // Flatiron
        if (Math.abs(cx - (-68)) < 28 && Math.abs(cz - (-122)) < 32) continue; // Rockefeller
        if (Math.abs(cx - 40) < 30 && Math.abs(cz - (-116)) < 30) continue; // Grand Central
        if (Math.abs(cx - 158) < 28 && Math.abs(cz - (-26)) < 28) continue; // City Mall
        if (Math.abs(cx - 158) < 28 && Math.abs(cz - 120) < 28) continue; // Roof Garden
        if (Math.abs(cx - (-222)) < 30 && Math.abs(cz - 272) < 30) continue; // One WTC

        // Place 2 towers per block with alley space between them
        const offsets = [[-13, -12], [13, 12]];
        for (const [ox, oz] of offsets) {
          const bx = cx + ox;
          const bz = cz + oz;
          // Skip if near any interior building or hidden landmark
          const tooClose = this.colliders.some(
            (c) => bx > c.minX - 16 && bx < c.maxX + 16 && bz > c.minZ - 16 && bz < c.maxZ + 16
          );
          if (tooClose) continue;
          const w = 18 + (Math.abs(bx + bz) % 7);
          const d = 18 + (Math.abs(bx * 3 + bz) % 7);
          const midtown = Math.abs(bz + 40) < 120 && Math.abs(bx) < 180;
          const h = (midtown ? 28 : 14) + ((Math.abs(bx * 7 + bz * 11)) % (midtown ? 48 : 22));
          placements.push({ x: bx, z: bz, w, d, h, ci: Math.abs(bx + bz) % blockColors.length });
          this._addCollider(bx, bz, w, d);
          this.buildingBlocks.push({ x: bx, z: bz, w, d, color: '#475569' });
        }
      }
    }

    const bInst = new THREE.InstancedMesh(bGeos, this.mats.windowGlow, placements.length);
    const rInst = new THREE.InstancedMesh(roofGeo, this.mats.roofs, placements.length);
    bInst.castShadow = true;
    bInst.receiveShadow = true;
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const c = new THREE.Color();

    placements.forEach((p, i) => {
      pos.set(p.x, p.h / 2, p.z);
      sc.set(p.w, p.h, p.d);
      m4.compose(pos, q, sc);
      bInst.setMatrixAt(i, m4);
      c.setHex(blockColors[p.ci]);
      bInst.setColorAt(i, c);

      pos.set(p.x, p.h + 0.2, p.z);
      sc.set(p.w + 0.3, 1, p.d + 0.3);
      m4.compose(pos, q, sc);
      rInst.setMatrixAt(i, m4);
    });
    bInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    bInst.computeBoundingSphere();
    rInst.instanceMatrix.needsUpdate = true;
    rInst.computeBoundingSphere();
    this.group.add(bInst, rInst);

    // Trees (Central Park + Street trees) via InstancedMesh
    const treeCoords = [];
    for (let i = 0; i < 210; i++) {
      const tx = -182 + ((i * 79) % 284);
      const tz = -360 + ((i * 113) % 182);
      if (Math.hypot(tx + 95, tz + 265) < 38) continue; // Keep out of lake
      if (Math.abs(tx + 22) < 12 || Math.abs(tz + 218) < 9 || Math.abs(tz + 242) < 9) continue; // Keep paths clear
      if (Math.hypot(tx - 40, tz + 335) < 14) continue; // Hilltop clearing
      treeCoords.push([tx, tz, 0.8 + (i % 4) * 0.22]);
    }
    // Avenue trees
    for (const ax of [-200, -120, -40, 40, 120, 200]) {
      for (let z = -135; z <= 285; z += 38) {
        if (Math.abs(z - 240) < 20 || Math.abs(z - 160) < 20) continue;
        treeCoords.push([ax - 10.5, z, 0.72]);
      }
    }

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.8, 7);
    const crownGeo = new THREE.DodecahedronGeometry(2.1, 1);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2f7539, roughness: 0.85 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length);
    crowns.castShadow = true;
    treeCoords.forEach(([tx, tz, s], i) => {
      pos.set(tx, 1.4 * s, tz);
      sc.set(s, s, s);
      m4.compose(pos, q, sc);
      trunks.setMatrixAt(i, m4);

      pos.set(tx, 3.6 * s, tz);
      sc.set(s, s * 1.1, s);
      m4.compose(pos, q, sc);
      crowns.setMatrixAt(i, m4);
    });
    trunks.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.instanceMatrix.needsUpdate = true;
    crowns.computeBoundingSphere();
    this.group.add(trunks, crowns);

    // Street Lamps along avenues (poles + glowing bulbs)
    const lampCoords = [];
    for (const ax of AVENUES) {
      for (let z = -300; z <= 290; z += 44) {
        if (z < -165 && ax >= -190 && ax <= 110) continue;
        lampCoords.push([ax + 9.2, z]);
      }
    }
    const poleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x27303d, roughness: 0.5, metalness: 0.5 }),
      lampCoords.length
    );
    const bulbInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.32, 8, 6),
      this.mats.lampGlow,
      lampCoords.length
    );
    lampCoords.forEach(([lx, lz], i) => {
      pos.set(lx, 3.1, lz);
      sc.set(1, 1, 1);
      m4.compose(pos, q, sc);
      poleInst.setMatrixAt(i, m4);

      pos.set(lx - 0.5, 6.2, lz);
      m4.compose(pos, q, sc);
      bulbInst.setMatrixAt(i, m4);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    bulbInst.instanceMatrix.needsUpdate = true;
    bulbInst.computeBoundingSphere();
    this.group.add(poleInst, bulbInst);

    // Static Parked Cars, Yellow Taxis & City Buses along road curbs
    this._buildStaticVehicles();

    // Soft rising Manhole Steam wisps at 6 Manhattan intersections
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.24, depthWrite: false });
    const steamGeo = new THREE.SphereGeometry(0.6, 8, 6);
    const steamSpots = [[-120, -40], [-40, 80], [40, 0], [-200, 80], [120, -80], [-40, -160]];
    for (const [sx, sz] of steamSpots) {
      for (let k = 0; k < 3; k++) {
        const puff = new THREE.Mesh(steamGeo, steamMat);
        puff.position.set(sx + 2.5, 0.5 + k * 1.1, sz);
        this.group.add(puff);
        this.steamPuffs.push({ mesh: puff, baseX: sx + 2.5, baseZ: sz, phase: k * 2.1 });
      }
    }
  }

  _buildStaticVehicles() {
    // Stationary parked yellow NYC taxis, parked civilian cars, and city buses near curbs
    const cars = [];
    const buses = [];
    for (let si = 1; si < STREETS.length - 1; si++) {
      const sz = STREETS[si];
      if (sz === -240) continue;
      for (let ai = 0; ai < AVENUES.length - 1; ai++) {
        const ax = AVENUES[ai];
        // Curbside parked cars/taxis safely out of driving center (x + 5.8)
        if (((ai + si) % 2) === 0 && !(ax === -40 && sz === 0)) {
          const cx = ax + 5.6;
          const cz = sz + 26;
          const isTaxi = ((ai * 3 + si) % 2) === 0;
          cars.push({ x: cx, z: cz, taxi: isTaxi });
          this._addCollider(cx, cz, 2.1, 4.2);
        }
        if (((ai + si) % 5) === 1 && ai > 0 && ai < 6) {
          const bx = ax - 5.5;
          const bz = sz + 34;
          buses.push({ x: bx, z: bz });
          this._addCollider(bx, bz, 2.5, 8.2);
        }
      }
    }

    const carGeo = new THREE.BoxGeometry(2.0, 1.35, 4.1);
    const carMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 });
    const carInst = new THREE.InstancedMesh(carGeo, carMat, cars.length);
    carInst.castShadow = true;

    const busGeo = new THREE.BoxGeometry(2.4, 2.8, 8.0);
    const busMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 });
    const busInst = new THREE.InstancedMesh(busGeo, busMat, buses.length);
    busInst.castShadow = true;

    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3(1, 1, 1);
    const col = new THREE.Color();
    const carPalette = [0x94a3b8, 0x334155, 0x1d4ed8, 0xb91c1c, 0xe2e8f0];

    cars.forEach((c, i) => {
      pos.set(c.x, 0.72, c.z);
      m4.compose(pos, q, sc);
      carInst.setMatrixAt(i, m4);
      col.setHex(c.taxi ? 0xfacc15 : carPalette[i % carPalette.length]);
      carInst.setColorAt(i, col);
    });
    carInst.instanceMatrix.needsUpdate = true;
    if (carInst.instanceColor) carInst.instanceColor.needsUpdate = true;
    carInst.computeBoundingSphere();

    buses.forEach((b, i) => {
      pos.set(b.x, 1.45, b.z);
      m4.compose(pos, q, sc);
      busInst.setMatrixAt(i, m4);
    });
    busInst.instanceMatrix.needsUpdate = true;
    busInst.computeBoundingSphere();

    this.group.add(carInst, busInst);
  }

  getGroundY(x, z) {
    // Brooklyn Bridge rideable elevation
    if (z >= 232 && z <= 248 && x >= 225 && x <= 535) {
      return this._bridgeElevation(x);
    }
    // Roof Garden Ramp & Terrace (#9)
    if (z >= 110 && z <= 130 && x >= 131 && x <= 170) {
      if (x <= 146) {
        return Math.max(0, ((x - 131) / 15) * 6.0);
      }
      return 6.0;
    }
    // Central Park Stone Bridge (#2)
    if (z >= -269 && z <= -261 && x >= -124 && x <= -66) {
      return 1.65;
    }
    // Times Square Red Steps (#1)
    if (x >= -127 && x <= -113 && z <= -97 && z >= -108) {
      return Math.min(4.2, Math.max(0, (-97 - z) * 0.42));
    }
    // Central Park Quiet Hilltop (#20)
    const distHill = Math.hypot(x - 40, z + 335);
    if (distHill < 22) {
      return Math.max(0, (1 - distHill / 22) * 3.6);
    }
    return 0;
  }

  resolveMovement(oldX, oldZ, newX, newZ, radius) {
    let rx = newX;
    let rz = newZ;
    let hit = false;

    // 1. Water & island shoreline clamping (unless on Brooklyn Bridge, Pier, or Ferry Dock!)
    const onBridge = rz >= 233 && rz <= 247 && rx >= 220 && rx <= 540;
    const onPier = rz >= 74 && rz <= 86 && rx >= 325 && rx <= 370;
    const onFerryDock = rx >= -207 && rx <= -193 && rz >= 325 && rz <= 380;
    const onBrooklynBank = rx >= 488 && rx <= 590 && rz >= -155 && rz <= 295;

    if (!onBridge && !onPier && !onFerryDock && !onBrooklynBank) {
      if (rx < -336 + radius) { rx = -336 + radius; hit = true; }
      if (rx > 336 - radius) { rx = 336 - radius; hit = true; }
      if (rz < -386 + radius) { rz = -386 + radius; hit = true; }
      if (rz > 336 - radius) { rz = 336 - radius; hit = true; }
    } else if (onBrooklynBank) {
      if (rx < 488 + radius) { rx = 488 + radius; hit = true; }
      if (rx > 588 - radius) { rx = 588 - radius; hit = true; }
      if (rz < -152 + radius) { rz = -152 + radius; hit = true; }
      if (rz > 292 - radius) { rz = 292 - radius; hit = true; }
    }

    // 2. Circle vs AABB smooth wall sliding
    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      const cx = Math.max(b.minX, Math.min(rx, b.maxX));
      const cz = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - cx;
      const dz = rz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        hit = true;
        const d = Math.sqrt(d2);
        if (d > 0.0001) {
          const push = radius - d;
          rx += (dx / d) * push;
          rz += (dz / d) * push;
        } else {
          // Inside AABB fallback: push back along smallest penetration axis
          rx = oldX;
          rz = oldZ;
        }
      }
    }

    return { x: rx, z: rz, hit };
  }

  getNearestRoadSpot(x, z) {
    // Brooklyn Bank has its own road at X=542
    if (x > 460) {
      return { x: 542, z: Math.max(-110, Math.min(240, z)), y: 0.07, yaw: 0 };
    }
    let bestAx = -40;
    let bestAd = Infinity;
    for (const ax of AVENUES) {
      const d = Math.abs(x - ax);
      if (d < bestAd) { bestAd = d; bestAx = ax; }
    }
    let bestSz = 0;
    let bestSd = Infinity;
    for (const sz of STREETS) {
      const d = Math.abs(z - sz);
      if (d < bestSd) { bestSd = d; bestSz = sz; }
    }
    if (bestSz === -240 && bestAx >= -190 && bestAx <= 110) bestSz = -160;
    return { x: bestAx, z: bestSz, y: 0.04, yaw: 0 };
  }

  getNearestDoor(x, z) {
    let nearest = null;
    let minD = 5.5;
    for (const d of this.interiorDoors) {
      const dist = Math.hypot(x - d.x, z - d.z);
      if (dist < minD) {
        minD = dist;
        nearest = d;
      }
    }
    return nearest;
  }

  getNearestSubwayDist(x, z) {
    let min = 999;
    for (let i = 0; i < this.subwaySpots.length; i++) {
      const s = this.subwaySpots[i];
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < min) min = d;
    }
    return min;
  }

  updateSteam(dt) {
    for (let i = 0; i < this.steamPuffs.length; i++) {
      const sp = this.steamPuffs[i];
      sp.phase = (sp.phase + dt * 0.7) % 3.0;
      const p = sp.phase / 3.0;
      sp.mesh.position.set(sp.baseX + Math.sin(p * 4) * 0.25, 0.3 + p * 3.2, sp.baseZ);
      const sc = 0.5 + p * 1.6;
      sp.mesh.scale.setScalar(sc);
    }
  }
}
