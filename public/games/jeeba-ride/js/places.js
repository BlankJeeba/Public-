import * as THREE from '../vendor/three.min.js';

// 20 Hidden Places across NYC + distance-gated gentle golden sparkle beacons + optional hint arrow

export const HIDDEN_PLACES = [
  { id: 'times_square_steps', name: 'Times Square red steps', x: -120, y: 4.1, z: -106, hint: 'Climb the glowing red staircase in Midtown.' },
  { id: 'cp_stone_bridge', name: 'Central Park stone bridge', x: -95, y: 1.8, z: -265, hint: 'Cross the stone bridge over Central Park Lake.' },
  { id: 'cp_fountain', name: 'Central Park fountain', x: -22, y: 0.9, z: -252, hint: 'Check beside the grand park fountain.' },
  { id: 'empire_plaza', name: 'Empire State entrance plaza', x: -31, y: 0.4, z: -12, hint: 'Visit the 5th Ave doorway of the Empire State Building.' },
  { id: 'flatiron_corner', name: 'Flatiron corner', x: -46, y: 0.4, z: 74, hint: 'Find the sharp triangular corner at 23rd & 5th Ave.' },
  { id: 'liberty_viewpoint', name: 'Statue of Liberty viewpoint', x: -200, y: 0.8, z: 376, hint: 'Ride out to the end of the southern Ferry Dock.' },
  { id: 'east_river_pier', name: 'East River pier', x: 366, y: 0.8, z: 80, hint: 'Go to the tip of the wooden pier off East 23rd St.' },
  { id: 'subway_entrance', name: 'Subway station platform entrance', x: -142, y: 0.4, z: 30, hint: 'Listen for train rumble near 7th Ave & 34th St.' },
  { id: 'roof_garden', name: 'Roof garden', x: 158, y: 6.2, z: 120, hint: 'Drive up the ramp onto a low brick rooftop near 1st Ave.' },
  { id: 'food_cart', name: 'Street food cart corner', x: 14, y: 0.4, z: 122, hint: 'Look for the red-umbrella street food cart near 8th St.' },
  { id: 'washington_arch', name: 'Washington Square arch', x: -120, y: 0.4, z: 160, hint: 'Pass straight under the marble arch at 8th St & 7th Ave.' },
  { id: 'brooklyn_bridge_tower', name: 'Brooklyn Bridge walkway', x: 355, y: 10.7, z: 240, hint: 'Ride up the Brooklyn Bridge to its tall West Stone Tower.' },
  { id: 'brooklyn_bench', name: 'Brooklyn bank waterfront bench', x: 503, y: 0.4, z: 168, hint: 'Cross to Brooklyn and visit the bench facing Manhattan.' },
  { id: 'rockefeller_plaza', name: 'Rockefeller Plaza', x: -68, y: 0.8, z: -112, hint: 'Stop by the golden ring plaza between 42nd & 59th.' },
  { id: 'cp_bandstand', name: 'Central Park bandstand', x: 52, y: 0.8, z: -225, hint: 'Spot the octagonal music gazebo on Central Park East.' },
  { id: 'cp_boathouse', name: 'Central Park boathouse', x: -56, y: 0.8, z: -290, hint: 'Follow the northeast shore of the park lake.' },
  { id: 'stone_tunnel', name: 'Tree-lined stone tunnel', x: -148, y: 0.4, z: -218, hint: 'Ride through the stone archway in west Central Park.' },
  { id: 'grand_central_alley', name: 'Secret side alley behind Grand Central', x: 65, y: 0.4, z: -118, hint: 'Peek quietly behind the east side of Grand Central Terminal.' },
  { id: 'mall_rooftop', name: 'Mall rooftop terrace', x: 0, y: 9.8, z: -18, insideInterior: 'mall', mapX: 158, mapZ: -26, hint: 'Enter City Mall (3rd Ave & 34th/42nd) and climb up to the rooftop terrace.' },
  { id: 'cp_hilltop', name: 'Quiet hilltop', x: 40, y: 3.8, z: -335, hint: 'Climb the rocky hill at the north edge of Central Park.' },
];

export class PlacesManager {
  constructor(scene) {
    this.scene = scene;
    this.foundSet = new Set();
    this.beacons = [];

    // Beacon geometry shared across places
    const ringGeo = new THREE.RingGeometry(1.1, 1.5, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const gemGeo = new THREE.OctahedronGeometry(0.42, 0);

    for (const p of HIDDEN_PLACES) {
      const g = new THREE.Group();
      g.position.set(p.x, p.y + 0.15, p.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const gemMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfbbf24,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0,
        roughness: 0.2,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      const gem = new THREE.Mesh(gemGeo, gemMat);
      gem.position.y = 1.45;
      g.add(ring, gem);
      g.visible = false;
      this.scene.add(g);

      this.beacons.push({ place: p, group: g, ring, ringMat, gem, gemMat });
    }

    // Optional Hint Arrow hovering above player when enabled in Settings
    this.hintArrow = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.85, 8),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    shaft.rotation.x = -Math.PI / 2;
    this.hintArrow.add(shaft);
    this.hintArrow.visible = false;
    this.scene.add(this.hintArrow);
  }

  loadFound(ids) {
    this.foundSet = new Set(ids || []);
  }

  getNearestUnfound(px, pz, activeInteriorId) {
    let best = null;
    let bestDist = Infinity;
    for (const p of HIDDEN_PLACES) {
      if (this.foundSet.has(p.id)) continue;
      if (activeInteriorId) {
        if (p.insideInterior === activeInteriorId) {
          const d = Math.hypot(px - p.x, pz - p.z);
          if (d < bestDist) { bestDist = d; best = p; }
        }
        continue;
      }
      const tx = p.insideInterior ? p.mapX : p.x;
      const tz = p.insideInterior ? p.mapZ : p.z;
      const d = Math.hypot(px - tx, pz - tz);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best ? { place: best, dist: Math.round(bestDist) } : null;
  }

  update(dt, px, py, pz, activeInteriorId, showHintArrow, onDiscover) {
    const t = performance.now() * 0.0025;

    for (const b of this.beacons) {
      const p = b.place;
      const found = this.foundSet.has(p.id);
      if (found) {
        b.group.visible = false;
        continue;
      }

      const modeMatches = p.insideInterior ? activeInteriorId === p.insideInterior : !activeInteriorId;
      if (!modeMatches) {
        b.group.visible = false;
        continue;
      }

      const d2D = Math.hypot(px - p.x, pz - p.z);
      const dY = Math.abs(py - p.y);

      // Gentle sparkle beacon only appears within ~12 meters so it stays a hidden discovery!
      if (d2D <= 13.5 && dY <= 5.0) {
        b.group.visible = true;
        const fade = Math.max(0.15, 1 - d2D / 13.5);
        b.ringMat.opacity = fade * 0.72;
        b.gemMat.opacity = fade;
        b.gem.rotation.y = t * 1.4;
        b.gem.position.y = 1.4 + Math.sin(t * 2.2) * 0.22;
        b.ring.scale.setScalar(0.95 + Math.sin(t * 2.5) * 0.1);
      } else {
        b.group.visible = false;
      }

      // Trigger discovery within 4.2m horizontally & 3.0m vertically
      if (d2D < 4.4 && dY < 3.0) {
        this.foundSet.add(p.id);
        b.group.visible = false;
        onDiscover(p, this.foundSet.size);
      }
    }

    // Optional Hint Arrow (off by default)
    if (showHintArrow && this.foundSet.size < HIDDEN_PLACES.length) {
      const nearest = this.getNearestUnfound(px, pz, activeInteriorId);
      if (nearest) {
        const tx = nearest.place.insideInterior && !activeInteriorId ? nearest.place.mapX : nearest.place.x;
        const tz = nearest.place.insideInterior && !activeInteriorId ? nearest.place.mapZ : nearest.place.z;
        this.hintArrow.visible = true;
        this.hintArrow.position.set(px, py + 2.6, pz);
        this.hintArrow.rotation.y = Math.atan2(-(tx - px), -(tz - pz));
      } else {
        this.hintArrow.visible = false;
      }
    } else {
      this.hintArrow.visible = false;
    }
  }
}
