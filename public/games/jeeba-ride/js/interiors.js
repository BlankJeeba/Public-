import * as THREE from '../vendor/three.min.js';

// On-demand 3D interior loader & disputer for 10 NYC locations (including 3-floor City Mall + Rooftop Terrace)

export const INTERIOR_META = [
  { id: 'bookstore', name: 'Corner Bookstore' },
  { id: 'pizza', name: 'Pizza Slice Shop' },
  { id: 'giftshop', name: 'Times Square Gift Shop' },
  { id: 'coffee', name: 'Coffee Shop' },
  { id: 'sneakers', name: 'Sneaker Store' },
  { id: 'toys', name: 'Toy Store' },
  { id: 'gallery', name: 'Art Gallery' },
  { id: 'jewellery', name: 'Jewellery Store' },
  { id: 'grandcentral', name: 'Grand Central Terminal' },
  { id: 'mall', name: 'City Mall' },
];

function makeCanvasTex(drawFn, w = 256, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class InteriorManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.activeId = null;
    this.activeName = '';
    this.colliders = [];
    this.bounds = { minX: -9, maxX: 9, minZ: -9, maxZ: 9 };
    this.exitPos = { x: 0, z: 8.2 };
    this.playerPos = new THREE.Vector3(0, 0, 6);
    this.playerYaw = 0;
    this.playerPitch = 0;
    this.stepAccum = 0;
    this.windowGlowMats = [];
    this.weatherBackdropMat = null;
    this.clockMesh = null;
    this.rocketMesh = null;
    this.fountainRing = null;
  }

  enter(id) {
    this.disposeCurrent();
    const meta = INTERIOR_META.find((m) => m.id === id);
    if (!meta) return;
    this.activeId = id;
    this.activeName = meta.name;
    this.group.visible = true;
    this.playerPitch = 0;
    this.playerYaw = 0;
    this.stepAccum = 0;

    // Room ambient fill light
    const amb = new THREE.AmbientLight(0xfff5e4, 0.85);
    const key = new THREE.PointLight(0xffe8c2, 1.4, 38, 1.2);
    key.position.set(0, 6.2, 0);
    this.group.add(amb, key);

    if (id === 'grandcentral') {
      this._buildGrandCentral();
    } else if (id === 'mall') {
      this._buildCityMall();
    } else {
      this._buildShopRoom(id);
    }
  }

  disposeCurrent() {
    while (this.group.children.length > 0) {
      const obj = this.group.children[0];
      this.group.remove(obj);
      obj.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) {
            if (m.map) m.map.dispose();
            m.dispose();
          }
        }
      });
    }
    this.activeId = null;
    this.activeName = '';
    this.colliders = [];
    this.windowGlowMats = [];
    this.weatherBackdropMat = null;
    this.clockMesh = null;
    this.rocketMesh = null;
    this.fountainRing = null;
    this.group.visible = false;
  }

  _addBox(w, h, d, color, x, y, z, collide = false, opts = {}) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.65,
      metalness: opts.metalness ?? 0.1,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      map: opts.map ?? null,
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    this.group.add(m);
    if (collide) {
      this.colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        floorY: opts.floorY ?? 0,
      });
    }
    return m;
  }

  _addExitDoor(x, y, z) {
    const doorTex = makeCanvasTex((ctx) => {
      ctx.fillStyle = '#065f46';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, 236, 236);
      ctx.fillStyle = '#ecfdf5';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EXIT [E]', 128, 120);
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('Back to NYC', 128, 162);
    });
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 3.2, 0.25),
      new THREE.MeshBasicMaterial({ map: doorTex })
    );
    m.position.set(x, y + 1.6, z);
    this.group.add(m);
    this.exitPos = { x, z };
  }

  _addWindowBackdrop(w, h, x, y, z, ry = 0) {
    // Glass window + reactive exterior sky/rain/snow backdrop
    const backMat = new THREE.MeshBasicMaterial({ color: 0x627588 });
    this.weatherBackdropMat = backMat;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), backMat);
    back.position.set(x, y, z);
    back.rotation.y = ry;
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28, roughness: 0.08 })
    );
    glass.position.set(x, y, z + (ry === 0 ? 0.06 : 0));
    glass.rotation.y = ry;
    this.group.add(back, glass);
  }

  _buildShopRoom(id) {
    const W = 18;
    const D = 18;
    const H = 5.4;
    this.bounds = { minX: -8.3, maxX: 8.3, minZ: -8.3, maxZ: 8.3 };
    this.playerPos.set(0, 0, 5.8);

    const floorPalettes = {
      bookstore: 0x7c4a28,
      pizza: 0xd4cfc7,
      giftshop: 0x1e1b4b,
      coffee: 0x5c3a21,
      sneakers: 0xe2e8f0,
      toys: 0xfef3c7,
      gallery: 0xe5e7eb,
      jewellery: 0x0f172a,
    };
    const wallPalettes = {
      bookstore: 0xe6dcc8,
      pizza: 0xfef2f2,
      giftshop: 0x2e1065,
      coffee: 0xd6bfa3,
      sneakers: 0xf8fafc,
      toys: 0xfce7f3,
      gallery: 0xffffff,
      jewellery: 0x1e293b,
    };

    // Floor & Ceiling
    let floorTex = null;
    if (id === 'pizza') {
      floorTex = makeCanvasTex((ctx) => {
        for (let y = 0; y < 256; y += 32) {
          for (let x = 0; x < 256; x += 32) {
            ctx.fillStyle = ((x + y) / 32) % 2 === 0 ? '#f8fafc' : '#991b1b';
            ctx.fillRect(x, y, 32, 32);
          }
        }
      });
    }
    this._addBox(W, 0.4, D, floorPalettes[id] || 0xd1d5db, 0, -0.2, 0, false, { map: floorTex });
    this._addBox(W, 0.4, D, 0xf1f5f9, 0, H + 0.2, 0, false);

    // 4 Walls
    const wc = wallPalettes[id] || 0xf1f5f9;
    this._addBox(W, H, 0.4, wc, 0, H / 2, -D / 2);
    this._addBox(W, H, 0.4, wc, 0, H / 2, D / 2);
    this._addBox(0.4, H, D, wc, -W / 2, H / 2, 0);
    this._addBox(0.4, H, D, wc, W / 2, H / 2, 0);

    // Streetfront Window on South wall (next to Exit Door)
    this._addWindowBackdrop(6.2, 3.2, -4.6, 2.3, D / 2 - 0.28, Math.PI);
    this._addExitDoor(4.8, 0, D / 2 - 0.25);

    // Custom themed furnishings per store
    if (id === 'bookstore') {
      const bookTex = makeCanvasTex((ctx) => {
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(0, 0, 256, 256);
        const cols = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#eab308'];
        for (let y = 10; y < 240; y += 44) {
          for (let x = 8; x < 242; x += 14) {
            ctx.fillStyle = cols[(x + y) % cols.length];
            ctx.fillRect(x, y, 10, 32);
          }
        }
      });
      this._addBox(14, 3.6, 1.1, 0xffffff, 0, 1.8, -7.8, true, { map: bookTex });
      this._addBox(1.1, 3.6, 10, 0xffffff, -7.8, 1.8, -1, true, { map: bookTex });
      this._addBox(1.1, 3.6, 10, 0xffffff, 7.8, 1.8, -1, true, { map: bookTex });
      this._addBox(4.8, 1.0, 1.6, 0x92400e, 0, 0.5, -1.5, true); // Center table
      this._addBox(2.0, 0.8, 2.0, 0xb45309, -4.5, 0.4, 2.5, true); // Reading lounge
    } else if (id === 'pizza') {
      this._addBox(10, 1.15, 1.8, 0xb91c1c, 0, 0.58, -5.8, true); // Counter
      // Pizza trays
      for (let x = -3; x <= 3; x += 2) {
        const pie = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.65, 0.08, 12),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
        );
        pie.position.set(x, 1.22, -5.8);
        this.group.add(pie);
      }
      const neon = makeCanvasTex((ctx) => {
        ctx.fillStyle = '#450a0a';
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 46px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('HOT PIZZA', 128, 118);
        ctx.fillStyle = '#f87171';
        ctx.font = 'bold 28px system-ui, sans-serif';
        ctx.fillText('$1.50 SLICE', 128, 175);
      });
      this._addBox(5.2, 2.2, 0.2, 0xffffff, 0, 3.6, -8.6, false, { map: neon, emissive: 0xffd54f, emissiveIntensity: 0.45 });
      this._addBox(2.2, 0.9, 1.6, 0x991b1b, -5.5, 0.45, 0, true);
      this._addBox(2.2, 0.9, 1.6, 0x991b1b, 5.5, 0.45, 0, true);
    } else if (id === 'giftshop') {
      this._addBox(12, 3.2, 1.0, 0x6d28d9, 0, 1.6, -7.8, true);
      for (let x = -4.5; x <= 4.5; x += 2.2) {
        this._addBox(0.8, 1.2, 0.8, 0x34d399, x, 2.0, -7.2, false, { emissive: 0x10b981, emissiveIntensity: 0.35 });
      }
      const sign = makeCanvasTex((ctx) => {
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#f472b6';
        ctx.font = 'bold 44px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('I LOVE NYC', 128, 130);
      });
      this._addBox(6, 2.2, 0.2, 0xffffff, 0, 3.9, -8.6, false, { map: sign, emissive: 0xffffff, emissiveIntensity: 0.3 });
      this._addBox(3.5, 1.0, 3.5, 0x4c1d95, 0, 0.5, -1, true);
    } else if (id === 'coffee') {
      this._addBox(9.5, 1.15, 1.8, 0x451a03, -1, 0.58, -5.5, true); // Espresso bar
      this._addBox(1.8, 0.95, 1.0, 0x94a3b8, -2.5, 1.6, -5.5, false, { metalness: 0.8, roughness: 0.2 }); // Espresso machine
      for (const [tx, tz] of [[-5, 1], [5, 1], [5, -3]]) {
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 14), new THREE.MeshStandardMaterial({ color: 0x78350f }));
        tbl.position.set(tx, 0.85, tz);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.85, 8), new THREE.MeshStandardMaterial({ color: 0x1f2937 }));
        leg.position.set(tx, 0.42, tz);
        this.group.add(tbl, leg);
        this.colliders.push({ minX: tx - 0.9, maxX: tx + 0.9, minZ: tz - 0.9, maxZ: tz + 0.9, floorY: 0 });
      }
    } else if (id === 'sneakers') {
      const shoeCols = [0xef4444, 0x3b82f6, 0xfbbf24, 0x10b981, 0xec4899];
      this._addBox(14, 3.8, 0.5, 0x1e293b, 0, 1.9, -8.4, true);
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 5; i++) {
          this._addBox(1.2, 0.55, 0.7, shoeCols[(i + row * 2) % shoeCols.length], -4.8 + i * 2.4, 1.3 + row * 1.4, -7.8, false, { emissive: 0x111111, emissiveIntensity: 0.2 });
        }
      }
      this._addBox(4.6, 0.65, 1.8, 0x4f46e5, 0, 0.33, 0, true); // Center try-on bench
    } else if (id === 'toys') {
      const colors = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e];
      for (let i = 0; i < 4; i++) {
        this._addBox(1.6, 1.6, 1.6, colors[i], -5 + i * 3.3, 0.8, -6.5, true);
      }
      // Spinning toy rocket centerpiece
      const rocket = new THREE.Mesh(
        new THREE.ConeGeometry(0.9, 2.8, 10),
        new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.3 })
      );
      rocket.position.set(0, 2.1, -0.5);
      this.group.add(rocket);
      this.rocketMesh = rocket;
      this._addBox(2.2, 0.7, 2.2, 0x38bdf8, 0, 0.35, -0.5, true);
    } else if (id === 'gallery') {
      const artTex1 = makeCanvasTex((ctx) => {
        ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(95, 120, 62, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(130, 80, 90, 120);
      });
      const artTex2 = makeCanvasTex((ctx) => {
        ctx.fillStyle = '#fef3c7'; ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#4f46e5'; ctx.fillRect(30, 40, 85, 175);
        ctx.fillStyle = '#f59e0b'; ctx.fillRect(140, 60, 80, 140);
      });
      this._addBox(3.8, 2.6, 0.18, 0xffffff, -3.8, 2.4, -8.6, false, { map: artTex1 });
      this._addBox(3.8, 2.6, 0.18, 0xffffff, 3.8, 2.4, -8.6, false, { map: artTex2 });
      // Center sculpture
      const ped = this._addBox(2.0, 1.2, 2.0, 0xf8fafc, 0, 0.6, -1, true);
      const sculp = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.65, 0.2, 48, 8),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.2 })
      );
      sculp.position.set(0, 2.1, -1);
      this.group.add(ped, sculp);
    } else if (id === 'jewellery') {
      this._addBox(3.2, 1.1, 1.6, 0x334155, -3.2, 0.55, -2.5, true);
      this._addBox(3.2, 1.1, 1.6, 0x334155, 3.2, 0.55, -2.5, true);
      for (const gx of [-3.2, 3.2]) {
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.35, 0),
          new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.5 })
        );
        gem.position.set(gx, 1.45, -2.5);
        this.group.add(gem);
      }
      const chand = new THREE.Mesh(
        new THREE.CylinderGeometry(1.6, 0.8, 0.8, 12),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.9 })
      );
      chand.position.set(0, 4.4, 0);
      this.group.add(chand);
    }
  }

  _buildGrandCentral() {
    // High vaulted concourse + arched windows + famous 4-sided golden central clock
    const W = 38;
    const D = 30;
    const H = 14;
    this.bounds = { minX: -18, maxX: 18, minZ: -14, maxZ: 14 };
    this.playerPos.set(0, 0, 10.5);

    this._addBox(W, 0.4, D, 0xd8cfc2, 0, -0.2, 0); // Marble floor
    this._addBox(W, 0.6, D, 0x0f5156, 0, H + 0.3, 0, false, { emissive: 0x0c3d42, emissiveIntensity: 0.45 }); // Celestial teal ceiling
    this._addBox(W, H, 0.5, 0xd6cab6, 0, H / 2, -D / 2);
    this._addBox(W, H, 0.5, 0xd6cab6, 0, H / 2, D / 2);
    this._addBox(0.5, H, D, 0xd6cab6, -W / 2, H / 2, 0);
    this._addBox(0.5, H, D, 0xd6cab6, W / 2, H / 2, 0);

    this._addWindowBackdrop(18, 9, 0, 7.2, -D / 2 + 0.35, 0);
    this._addExitDoor(0, 0, D / 2 - 0.35);

    // Famous central information booth & 4-sided golden clock
    const booth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.8, 1.35, 8),
      new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.45, metalness: 0.35 })
    );
    booth.position.set(0, 0.68, 0);
    this.group.add(booth);
    this.colliders.push({ minX: -2.8, maxX: 2.8, minZ: -2.8, maxZ: 2.8, floorY: 0 });

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 2.8, 10),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.2 })
    );
    pole.position.set(0, 2.4, 0);
    const clock = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.9, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.75, metalness: 0.5 })
    );
    clock.position.set(0, 4.1, 0);
    this.group.add(pole, clock);
    this.clockMesh = clock;

    // Ticket windows on west side
    for (let z = -9; z <= 9; z += 4.5) {
      this._addBox(1.8, 3.2, 2.4, 0x78350f, -17.5, 1.6, z, true);
    }
  }

  _buildCityMall() {
    // 3 small floors (Y = 0, 4.8, 9.6) connected by walkable ramps, food court, fountain, glass roof, rooftop exit (#19!)
    const W = 32;
    const D = 46;
    const H = 15.2;
    this.bounds = { minX: -15.2, maxX: 15.2, minZ: -22.2, maxZ: 22.2 };
    this.playerPos.set(0, 0, 17.5);

    // Ground Floor (Y=0)
    this._addBox(W, 0.4, D, 0xe2e8f0, 0, -0.2, 0);
    // Exterior walls
    this._addBox(W, H, 0.5, 0xcbd5e1, 0, H / 2, D / 2);
    this._addBox(0.5, H, D, 0xcbd5e1, -W / 2, H / 2, 0);
    this._addBox(0.5, H, D, 0xcbd5e1, W / 2, H / 2, 0);
    // North wall stops at Z=-14 on Floor 3 so Z=-14..-22 on Floor 3 opens to the Sky Rooftop Terrace (#19)!
    this._addBox(W, 9.8, 0.5, 0xcbd5e1, 0, 4.9, -13.5);
    this._addBox(W, 1.2, 0.4, 0x94a3b8, 0, 10.2, -22.5); // Rooftop safety parapet

    // Glass Skylight Roof over main atrium (Z = -13..22)
    const skyRoof = new THREE.Mesh(
      new THREE.PlaneGeometry(W, 35),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    skyRoof.rotation.x = Math.PI / 2;
    skyRoof.position.set(0, H, 4.5);
    this.group.add(skyRoof);

    this._addWindowBackdrop(12, 4, -8, 2.4, D / 2 - 0.35, Math.PI);
    this._addExitDoor(0, 0, D / 2 - 0.35);

    // Ground Floor Fountain centerpiece
    const fPool = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.8, 0.6, 18), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
    fPool.position.set(0, 0.3, 4);
    const fRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.2, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5 })
    );
    fRing.rotation.x = Math.PI / 2;
    fRing.position.set(0, 1.2, 4);
    this.group.add(fPool, fRing);
    this.fountainRing = fRing;

    // Floor 2 Deck (Y = 4.8): Left & Right balconies + bridge
    this._addBox(11, 0.3, 34, 0xf1f5f9, -10.5, 4.65, 4);
    this._addBox(11, 0.3, 34, 0xf1f5f9, 10.5, 4.65, 4);
    this._addBox(10, 0.3, 10, 0xf1f5f9, 0, 4.65, -8);

    // Escalator/Ramp 1->2 on West side (X = -10.5, Z = 16 down to Z = 4)
    const ramp12 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 13.0), new THREE.MeshStandardMaterial({ color: 0x4f46e5 }));
    ramp12.position.set(-10.5, 2.4, 10);
    ramp12.rotation.x = -Math.atan2(4.8, 12);
    this.group.add(ramp12);

    // Floor 3 Deck (Y = 9.6): Full Food Court + Rooftop Terrace extending North to Z = -22!
    this._addBox(11, 0.3, 36, 0xf8fafc, -10.5, 9.45, -4);
    this._addBox(11, 0.3, 36, 0xf8fafc, 10.5, 9.45, -4);
    this._addBox(32, 0.3, 14, 0xdbeafe, 0, 9.45, -15.5); // Floor 3 Food Court & Sky Terrace

    // Escalator/Ramp 2->3 on East side (X = +10.5, Z = 12 down to Z = 0)
    const ramp23 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 13.0), new THREE.MeshStandardMaterial({ color: 0x059669 }));
    ramp23.position.set(10.5, 7.2, 6);
    ramp23.rotation.x = -Math.atan2(4.8, 12);
    this.group.add(ramp23);

    // Food court tables & Rooftop Terrace plants/sign on Floor 3
    for (const tx of [-7, 0, 7]) {
      this._addBox(2.0, 0.9, 2.0, 0xd97706, tx, 10.05, -11.5);
    }
    const roofSign = makeCanvasTex((ctx) => {
      ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 34px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('ROOFTOP', 128, 110);
      ctx.fillText('TERRACE', 128, 155);
    });
    this._addBox(4.8, 1.8, 0.3, 0xffffff, 0, 12.2, -13.2, false, { map: roofSign, emissive: 0xfbbf24, emissiveIntensity: 0.4 });
  }

  _getMallFloorY(x, z, curY) {
    // Ramp 1 -> 2 at X in [-12.5, -8.5], Z in [4, 16]
    if (x >= -12.5 && x <= -8.5 && z >= 4 && z <= 16 && curY < 5.5) {
      return Math.max(0, Math.min(4.8, ((16 - z) / 12) * 4.8));
    }
    // Ramp 2 -> 3 at X in [8.5, 12.5], Z in [0, 12]
    if (x >= 8.5 && x <= 12.5 && z >= 0 && z <= 12 && curY >= 4.0) {
      return Math.max(4.8, Math.min(9.6, 4.8 + ((12 - z) / 12) * 4.8));
    }
    // Level 3 platforms
    if (curY >= 8.5) {
      if (z <= -8.5 || Math.abs(x) >= 4.8) return 9.6;
    }
    // Level 2 platforms
    if (curY >= 3.8 && curY < 8.5) {
      if (Math.abs(x) >= 4.8 || (z <= -3 && z >= -13)) return 4.8;
    }
    return 0;
  }

  update(dt, input, sound, weatherState, timeState) {
    if (!this.activeId) return;

    // Update window backdrop color to reflect outside weather & time
    if (this.weatherBackdropMat) {
      const isNight = timeState === 'night';
      const targetHex =
        weatherState === 'rainy'
          ? (isNight ? 0x101c30 : 0x5c7288)
          : weatherState === 'winter'
          ? (isNight ? 0x132440 : 0xc0d6ea)
          : (isNight ? 0x0b1224 : 0x6cb7f0);
      this.weatherBackdropMat.color.setHex(targetHex);
    }

    if (this.clockMesh) this.clockMesh.rotation.y += dt * 0.4;
    if (this.rocketMesh) this.rocketMesh.rotation.y += dt * 1.1;
    if (this.fountainRing) this.fountainRing.rotation.z += dt * 1.2;

    // First-person movement inside active interior
    const moveFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const moveStrafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const speed = input.shift ? 7.8 : 4.8;

    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    let vx = (-sinY * moveFwd + cosY * moveStrafe);
    let vz = (-cosY * moveFwd - sinY * moveStrafe);
    const mag = Math.hypot(vx, vz);
    if (mag > 0.001) {
      vx = (vx / mag) * speed * dt;
      vz = (vz / mag) * speed * dt;
      this.stepAccum += speed * dt;
      if (this.stepAccum > 1.85) {
        this.stepAccum = 0;
        sound.playFootstep();
      }
    }

    let nx = Math.max(this.bounds.minX, Math.min(this.bounds.maxX, this.playerPos.x + vx));
    let nz = Math.max(this.bounds.minZ, Math.min(this.bounds.maxZ, this.playerPos.z + vz));

    // Collider check on current floor
    for (const c of this.colliders) {
      if (Math.abs((c.floorY ?? 0) - this.playerPos.y) > 2.0) continue;
      const r = 0.55;
      const cx = Math.max(c.minX, Math.min(nx, c.maxX));
      const cz = Math.max(c.minZ, Math.min(nz, c.maxZ));
      const dx = nx - cx;
      const dz = nz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        const d = Math.sqrt(d2);
        if (d > 0.001) {
          nx += (dx / d) * (r - d);
          nz += (dz / d) * (r - d);
        }
      }
    }

    if (this.activeId === 'mall') {
      const targetY = this._getMallFloorY(nx, nz, this.playerPos.y);
      this.playerPos.y += (targetY - this.playerPos.y) * Math.min(1, dt * 15);
    }
    this.playerPos.x = nx;
    this.playerPos.z = nz;
  }

  isNearExit() {
    if (!this.activeId) return false;
    return this.playerPos.y < 1.2 && Math.hypot(this.playerPos.x - this.exitPos.x, this.playerPos.z - this.exitPos.z) < 4.5;
  }
}
