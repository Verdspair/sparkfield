import * as THREE from 'three';
import {
  createArchRibPart,
  createBevelExtrudePart,
  createBevelShapePart,
  createChamferedHexPart,
  createCurvedBladePart,
  createFacetedCrystalPart,
  createGearWheelPart,
  createLathePart,
  createLoftSurfacePart,
  createOrganicShellPart,
  createTaperedTubePart,
  createTubePathPart,
  makeTransform,
  normalizeBoxUvs,
  trackGeo,
  type BespokeUnitBuilder,
  type GeometryPartSpec,
  type RgbTriple,
  type UnitBlueprintParts,
  type UnitBuilderContext,
  type UnitMoveStyle,
  type Vec3Tuple,
} from './unitBuilderCore.js';

type Point2 = readonly [number, number];
const TAU = Math.PI * 2;
const QUARTER = Math.PI / 2;
const SIDES = [-1, 1] as const;
const CARBON: RgbTriple = [0.105, 0.126, 0.156];
const FORGE: RgbTriple = [0.27, 0.12, 0.061];
const BRONZE: RgbTriple = [0.60, 0.31, 0.145];
const GOLD: RgbTriple = [0.91, 0.62, 0.27];
const PALE_GOLD: RgbTriple = [0.98, 0.81, 0.48];
const AMBER: RgbTriple = [1, 0.60, 0.14];
const FROST: RgbTriple = [0.49, 0.92, 1];
const CYAN: RgbTriple = [0.17, 0.89, 1];
const MAGENTA: RgbTriple = [1, 0.16, 0.50];

function layers() {
  return {
    armor: [] as GeometryPartSpec[],
    matte: [] as GeometryPartSpec[],
    trim: [] as GeometryPartSpec[],
    crystal: [] as GeometryPartSpec[],
    energy: [] as GeometryPartSpec[],
  };
}

function part(
  out: UnitBlueprintParts,
  bucket: GeometryPartSpec[],
  geo: THREE.BufferGeometry,
  colorRgb: RgbTriple,
  matrix?: THREE.Matrix4,
): void {
  trackGeo(out, geo);
  bucket.push(matrix ? { geo, colorRgb, matrix } : { geo, colorRgb });
}

function plate(points: readonly Point2[], depth: number, bevel = 0.008): THREE.BufferGeometry {
  return createBevelExtrudePart(points, depth, bevel, bevel, 1, 2);
}

function tube(points: readonly Vec3Tuple[], radius: number, steps = 8, radial = 5): THREE.BufferGeometry {
  return createTubePathPart(points, radius, steps, radial);
}

function mirror(side: number): THREE.Matrix4 {
  return makeTransform(0, 0, 0, 0, 0, 0, side, 1, 1);
}

function taper(points: readonly Vec3Tuple[], root: number, tip: number, steps: number, radial: number): THREE.BufferGeometry {
  const geo = createTaperedTubePart(points, root, tip, steps, radial);
  const idx = geo.getIndex()!;
  const normals = geo.getAttribute('normal');
  const positions = geo.getAttribute('position');
  const a = new THREE.Vector3().fromBufferAttribute(positions, idx.getX(0));
  const b = new THREE.Vector3().fromBufferAttribute(positions, idx.getX(1));
  const c = new THREE.Vector3().fromBufferAttribute(positions, idx.getX(2));
  if (b.sub(a).cross(c.sub(a)).dot(new THREE.Vector3().fromBufferAttribute(normals, idx.getX(0))) < 0) {
    for (let i = 0; i < idx.count; i += 3) {
      const j = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, j);
    }
  }
  return geo;
}

function sculpt(rings: readonly (readonly Vec3Tuple[])[], hard = false): THREE.BufferGeometry {
  const geo = createLoftSurfacePart(rings);
  const idx = geo.getIndex()!;
  const n = rings[0]!.length;
  for (let i = idx.count - n * 6; i < idx.count; i += 3) {
    const b = idx.getX(i + 1);
    idx.setX(i + 1, idx.getX(i + 2));
    idx.setX(i + 2, b);
  }
  if (hard) {
    const faces = geo.toNonIndexed();
    geo.dispose();
    faces.computeVertexNormals();
    return normalizeBoxUvs(faces);
  }
  geo.computeVertexNormals();
  return normalizeBoxUvs(geo);
}

type DeckLevel = readonly [y: number, halfX: number, halfZ: number, centerZ: number];

function deck(plan: readonly Point2[], levels: readonly DeckLevel[], hard = false): THREE.BufferGeometry {
  return sculpt(levels.map(([y, w, d, cz]) => plan.map(([x, z]): Vec3Tuple => [x * w, y, cz + z * d])), hard);
}

type FoldSection = readonly [z: number, centerX: number, y: number, width: number, crown: number, keel: number];

function folded(sections: readonly FoldSection[], hard = false): THREE.BufferGeometry {
  return sculpt(sections.map(([z, x, y, w, crown, keel]): Vec3Tuple[] => [
    [x + w, y, z], [x + w * 0.64, y - keel * 0.38, z], [x, y - keel, z],
    [x - w * 0.64, y - keel * 0.38, z], [x - w, y, z], [x - w * 0.60, y + crown * 0.56, z],
    [x, y + crown, z], [x + w * 0.60, y + crown * 0.56, z],
  ]), hard);
}

function shapeFootprint(out: UnitBlueprintParts, width: number, depth: number): void {
  const scale = makeTransform(0, 0, 0, 0, 0, 0, width, 1, depth);
  const update = (specs: GeometryPartSpec[] | undefined) => {
    if (!specs) return;
    for (let i = 0; i < specs.length; i += 1) {
      const s = specs[i]!;
      specs[i] = { ...s, matrix: s.matrix ? scale.clone().multiply(s.matrix) : scale };
    }
  };
  for (const layer of [out.armor, out.matte, out.trim, out.energy, out.crystal]) update(layer);
  for (let i = 0; i < out.articulated.length; i += 1) {
    const group = out.articulated[i]!;
    const [x, y, z] = group.pivot;
    for (const layer of [group.armor, group.matte, group.trim, group.energy, group.crystal]) update(layer);
    out.articulated[i] = { ...group, pivot: [x * width, y, z * depth] };
  }
}

function configure(out: UnitBlueprintParts, style: UnitMoveStyle, top: number, glow: number, glass = glow, opacity = 0.52): void {
  out.moveStyle = style;
  out.headTopLocalY = top;
  out.weaponGlowHex = glow;
  out.crystalHex = glass;
  out.crystalOpacity = opacity;
  out.crystalIntensity = 0.45;
}

function buildS01(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const crabPlan: Point2[] = [[0.92, -0.57], [1, 0.28], [0.64, 0.96], [-0.64, 0.96], [-1, 0.28], [-0.92, -0.57], [-0.50, -1], [0.50, -1]];
  part(out, out.armor, deck(crabPlan, [
    [0.44, 0.27, 0.30, -0.10], [0.53, 0.43, 0.41, -0.08], [0.69, 0.45, 0.40, -0.07],
    [0.88, 0.37, 0.35, -0.10], [1.00, 0.26, 0.25, -0.16], [1.035, 0.19, 0.19, -0.17],
  ], true), GOLD);
  part(out, out.matte, deck(crabPlan, [[0.39, 0.24, 0.28, -0.08], [0.48, 0.35, 0.34, -0.07], [0.55, 0.37, 0.35, -0.07]], true), FORGE);
  part(out, out.armor, deck(crabPlan, [[0.78, 0.23, 0.13, -0.43], [0.92, 0.23, 0.14, -0.44], [1.00, 0.15, 0.12, -0.43]], true), BRONZE);
  for (let i = 0; i < 6; i += 1) {
    const z = -0.382 + i * 0.071;
    const w = 0.20 + i * 0.012;
    part(out, out.armor, plate([[-w, -0.028], [w, -0.028], [w - 0.026, 0.026], [-w + 0.026, 0.026]], 0.035, 0.007),
      i % 2 ? GOLD : PALE_GOLD, makeTransform(0, 1.045 - 0.0032 * (i - 2) ** 2, z, -0.51));
  }
  for (const side of SIDES) {
    const flip = mirror(side);
    part(out, out.armor, tube([
      [0.095, 0.93, -0.43], [0.12, 1.085, -0.46], [0.19, 1.11, -0.45],
      [0.215, 1.035, -0.42], [0.173, 1.007, -0.38],
    ], 0.019, 10), PALE_GOLD, flip);
    for (let i = 0; i < 3; i += 1) {
      const z = 0.21 - i * 0.255;
      const toeZ = z + (1 - i) * 0.055;
      const reach = i === 1 ? 0.61 : 0.55;
      part(out, out.matte, tube([[0.27, 0.53, z], [0.42, 0.66, z - 0.032], [reach - 0.09, 0.48, z - 0.014], [reach, 0.24, toeZ]], 0.046, 8), FORGE, flip);
      part(out, out.armor, tube([[0.34, 0.59, z + 0.065], [0.445, 0.61, z + 0.056], [reach - 0.017, 0.26, toeZ + 0.051]], 0.017, 6), GOLD, flip);
      part(out, out.armor, plate([[-0.089, -0.074], [0.045, -0.096], [0.087, -0.043], [0.084, 0.081], [-0.053, 0.104], [-0.095, 0.061]], 0.086, 0.012),
        BRONZE, makeTransform(side * (reach - 0.014), 0.222, toeZ, QUARTER, 0, 0));
      for (let g = -1; g <= 1; g += 1) {
        part(out, out.matte, plate([[-0.073, -0.010], [0.073, -0.010], [0.077, 0.011], [-0.071, 0.011]], 0.008, 0.0015),
          CARBON, makeTransform(side * (reach - 0.014), 0.277, toeZ + g * 0.049, QUARTER));
      }
    }
    part(out, out.energy, createFacetedCrystalPart(0.073, 0.035, 5), AMBER, makeTransform(side * 0.16, 0.687, 0.326, 0, 0, 1.18));
    const claw = layers();
    part(out, claw.armor, folded([[0.00, 0, 0, 0.070, 0.060, 0.059], [0.13, 0.104, -0.02, 0.087, 0.075, 0.070],
      [0.24, 0.096, -0.058, 0.095, 0.077, 0.065], [0.32, -0.009, -0.077, 0.112, 0.095, 0.092], [0.42, -0.126, -0.083, 0.084, 0.065, 0.060]], true), BRONZE, flip);
    part(out, claw.armor, tube([[0.026, -0.006, 0.039], [0.128, 0.020, 0.158], [0.055, 0.025, 0.315], [-0.108, 0.025, 0.408]], 0.027, 9), PALE_GOLD, flip);
    part(out, claw.armor, plate([[-0.057, 0.098], [-0.147, 0.131], [-0.273, 0.108], [-0.326, 0.035], [-0.255, 0.059], [-0.116, 0.024], [-0.046, 0.037]], 0.033), GOLD,
      flip.clone().multiply(makeTransform(0, -0.045, 0.397)));
    part(out, claw.armor, plate([[-0.060, -0.070], [-0.144, -0.143], [-0.264, -0.097], [-0.326, -0.016], [-0.227, -0.056], [-0.111, -0.018]], 0.042), GOLD,
      flip.clone().multiply(makeTransform(0, -0.075, 0.402)));
    part(out, claw.crystal, plate([[0, 0.162], [0.156, 0.079], [0.156, -0.079], [0, -0.162]], 0.014, 0.004),
      PALE_GOLD, flip.clone().multiply(makeTransform(-0.344, -0.132, 0.445, 0, 0, 0.38)));
    out.articulated.push({ name: side < 0 ? 'port_shield_claw' : 'starboard_shield_claw', pivot: [side * 0.372, 0.73, 0.18],
      motion: side < 0 ? 'flap_left' : 'flap_right', speed: 2.0, amp: 0.105, castBoost: 2.7, attackBoost: 1.7, ...claw });
  }
  shapeFootprint(out, 0.93, 0.93);
  configure(out, 'heavy_tread', 1.13, 0xffa536, 0xffc360, 0.64);
}

function foilOutline(points: readonly Point2[]): THREE.Shape {
  const mesh = new THREE.Shape();
  const inner = new THREE.Path();
  const cx = points.reduce((sum, [x]) => sum + x, 0) / points.length;
  const cz = points.reduce((sum, [, z]) => sum + z, 0) / points.length;
  points.forEach(([x, z], i) => {
    const ix = cx + (x - cx) * 0.73;
    const iz = cz + (z - cz) * 0.65;
    if (i === 0) {
      mesh.moveTo(x, z);
      inner.moveTo(ix, iz);
    } else {
      mesh.lineTo(x, z);
      inner.lineTo(ix, iz);
    }
  });
  mesh.closePath();
  inner.closePath();
  mesh.holes.push(inner);
  return mesh;
}

function buildS02(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  part(out, out.armor, createLathePart([
    [0.008, -0.32], [0.041, -0.27], [0.055, -0.23], [0.053, -0.20], [0.082, -0.14], [0.091, -0.10],
    [0.078, -0.069], [0.114, -0.03], [0.126, 0.039], [0.111, 0.105], [0.076, 0.142], [0.094, 0.186],
    [0.090, 0.232], [0.055, 0.273], [0.008, 0.28],
  ], 16), BRONZE, makeTransform(0, 0.91, 0.019, QUARTER - 0.24));
  part(out, out.armor, folded([[-0.17, 0, 1.00, 0.038, 0.014, 0.03], [-0.05, 0, 1.03, 0.093, 0.043, 0.031],
    [0.093, 0, 1.05, 0.074, 0.037, 0.036], [0.18, 0, 1.057, 0.020, 0.014, 0.019]], true), GOLD);
  part(out, out.armor, tube([[0, 0.80, -0.24], [0, 0.72, -0.34], [0.025, 0.59, -0.39], [0.034, 0.53, -0.34], [0.022, 0.55, -0.28]], 0.025, 13, 6), BRONZE);
  part(out, out.energy, taper([[0.034, 0.53, -0.338], [0.023, 0.55, -0.276], [0.014, 0.58, -0.237]], 0.018, 0.002, 6, 5), CYAN);
  const foilShapes: readonly (readonly Point2[])[] = [
    [[0.009, 0.040], [0.25, -0.048], [0.46, -0.27], [0.43, -0.40], [0.29, -0.44], [0.106, -0.24]],
    [[0.018, 0.035], [0.21, 0.04], [0.55, 0.046], [0.52, 0.188], [0.40, 0.242], [0.13, 0.141]],
    [[0.011, 0.065], [0.16, 0.147], [0.39, 0.226], [0.42, 0.328], [0.30, 0.437], [0.15, 0.323]],
  ];
  for (const side of SIDES) {
    part(out, out.armor, tube([[side * 0.04, 1.025, 0.24], [side * 0.094, 1.111, 0.288], [side * 0.153, 1.18, 0.309]], 0.011, 7), PALE_GOLD);
    part(out, out.crystal, createFacetedCrystalPart(0.116, 0.058, 8, 0.32, 0.24), FROST,
      makeTransform(side * 0.059, 0.985, 0.260, QUARTER, side * 0.19, 0));
    for (let i = 0; i < 3; i += 1) {
      part(out, out.energy, createFacetedCrystalPart(0.031, 0.014, 4, 0.31, 0.24), CYAN,
        makeTransform(side * (0.041 + i * 0.018), 0.993 + i * 0.005, 0.300 - i * 0.006, QUARTER));
    }
    const foil = layers();
    for (let i = 0; i < foilShapes.length; i += 1) {
      const pts = foilShapes[i]!;
      const wing = mirror(side).multiply(makeTransform(0, (1 - i) * 0.024, 0, -QUARTER + 0.11 * (i - 1), 0.035, 0.11 - i * 0.061));
      part(out, foil.armor, createBevelShapePart(foilOutline(pts), 0.020, 0.008, 0.006, 1, 2), i === 1 ? PALE_GOLD : GOLD, wing);
      const cx = pts.reduce((sum, [x]) => sum + x, 0) / pts.length;
      const cy = pts.reduce((sum, [, y]) => sum + y, 0) / pts.length;
      const fill = pts.map(([x, y]): Point2 => [cx + (x - cx) * 0.57, cy + (y - cy) * 0.46]);
      part(out, foil.crystal, plate(fill, 0.008, 0.002), i === 1 ? [0.97, 0.90, 0.55] : [0.73, 0.92, 0.75], wing);
      const [a, b, c, d, e, f] = pts;
      part(out, foil.armor, tube([[a![0], a![1], 0.022], [cx * 0.83, cy * 0.87, 0.038], [d![0], d![1], 0.018]], 0.009, 7, 4), PALE_GOLD, wing);
      part(out, foil.armor, tube([[b![0], b![1], 0.017], [cx, cy, 0.039], [e![0], e![1], 0.017]], 0.007, 6, 4), GOLD, wing);
      part(out, foil.armor, tube([[c![0], c![1], 0.020], [cx * 1.09, cy, 0.030], [f![0], f![1], 0.018]], 0.006, 5, 4), GOLD, wing);
    }
    out.articulated.push({ name: side < 0 ? 'port_solar_foils' : 'starboard_solar_foils', pivot: [side * 0.116, 0.945, 0.016],
      motion: side < 0 ? 'flap_left' : 'flap_right', speed: 2.15, amp: 0.29, phase: 0.28, castBoost: 3.5, attackBoost: 1.55, ...foil });
  }
  configure(out, 'aero_bank', 1.21, 0x59f1f2, 0xe7e7a4, 0.43);
}

function buildS03(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const porcelain: RgbTriple = [0.91, 0.96, 0.97];
  const shadow: RgbTriple = [0.42, 0.58, 0.68];
  const seam: RgbTriple = [0.11, 0.24, 0.33];
  part(out, out.armor, folded([[-0.51, 0, 0.85, 0.037, 0.020, 0.020], [-0.31, 0, 0.88, 0.128, 0.118, 0.073],
    [-0.09, 0, 0.89, 0.214, 0.267, 0.132], [0.123, 0, 0.868, 0.150, 0.193, 0.123],
    [0.43, 0, 0.845, 0.054, 0.035, 0.050], [0.60, 0, 0.794, 0.005, 0.005, 0.009]], true), porcelain);
  part(out, out.armor, folded([[-0.36, 0, 0.807, 0.067, 0.022, 0.020], [-0.11, 0, 0.771, 0.128, 0.020, 0.070],
    [0.19, 0, 0.741, 0.071, 0.029, 0.026], [0.545, 0, 0.797, 0.008, 0.010, 0.007]], true), shadow);
  part(out, out.crystal, folded([[-0.020, 0, 1.074, 0.036, 0.088, 0.032], [0.132, 0, 1.016, 0.058, 0.157, 0.019],
    [0.29, 0, 0.954, 0.041, 0.060, 0.016], [0.422, 0, 0.885, 0.009, 0.008, 0.012]], true), [0.64, 0.92, 1]);
  const limbs = layers();
  for (const side of SIDES) {
    const flip = mirror(side);
    part(out, out.armor, folded([[-0.64, 0.286, 0.945, 0.003, 0.006, 0.006], [-0.49, 0.222, 0.926, 0.045, 0.035, 0.016],
      [-0.34, 0.176, 0.900, 0.064, 0.047, 0.035], [-0.23, 0.104, 0.866, 0.036, 0.025, 0.033]], true), porcelain, flip);
    part(out, out.energy, taper([[side * 0.22, 0.94, -0.46], [side * 0.253, 0.95, -0.55], [side * 0.286, 0.95, -0.637]], 0.014, 0.0015, 6, 4), CYAN);
    part(out, out.energy, taper([[side * 0.128, 0.966, 0.15], [side * 0.056, 0.890, 0.38], [side * 0.006, 0.800, 0.599]], 0.015, 0.003, 10, 5), CYAN);
    part(out, limbs.armor, folded([[-0.52, 0.607, -0.060, 0.008, 0.008, 0.008], [-0.40, 0.533, -0.008, 0.077, 0.046, 0.014],
      [-0.23, 0.414, 0.018, 0.161, 0.118, 0.043], [-0.124, 0.307, 0.053, 0.176, 0.107, 0.040],
      [-0.018, 0.218, 0.058, 0.116, 0.066, 0.029], [0.105, 0.152, 0.045, 0.024, 0.022, 0.038]], true), porcelain, flip);
    part(out, limbs.armor, folded([[-0.43, 0.520, -0.025, 0.013, 0.009, 0.012], [-0.33, 0.432, 0.008, 0.088, 0.035, 0.018],
      [-0.23, 0.342, 0.058, 0.090, 0.035, 0.041], [-0.17, 0.245, 0.071, 0.050, 0.017, 0.023]], true), shadow, flip);
    part(out, limbs.armor, folded([[-0.461, 0.583, -0.041, 0.004, 0.005, 0.005], [-0.35, 0.514, 0.014, 0.024, 0.033, 0.015],
      [-0.25, 0.466, 0.055, 0.030, 0.067, 0.017], [-0.128, 0.376, 0.122, 0.011, 0.013, 0.014]], true), seam, flip);
    part(out, limbs.energy, taper([[0.222, 0.111, 0.058], [0.359, 0.147, -0.105], [0.515, 0.089, -0.253], [0.61, -0.054, -0.515]], 0.016, 0.004, 13, 5), CYAN, flip);
    part(out, limbs.armor, folded([[-0.341, 0.467, 0.045, 0.009, 0.01, 0.009], [-0.244, 0.388, 0.096, 0.065, 0.033, 0.022],
      [-0.123, 0.282, 0.116, 0.112, 0.053, 0.035], [-0.011, 0.194, 0.103, 0.081, 0.047, 0.035],
      [0.065, 0.142, 0.088, 0.031, 0.017, 0.017]], true), porcelain, flip);
    part(out, limbs.armor, folded([[-0.502, 0.593, -0.051, 0.007, 0.005, 0.007], [-0.422, 0.533, -0.018, 0.057, 0.016, 0.009],
      [-0.30, 0.446, 0.024, 0.075, 0.026, 0.017], [-0.201, 0.386, 0.05, 0.067, 0.032, 0.018]], true), shadow, flip);
    part(out, out.armor, tube([[0.031, 0.900, -0.468], [0.079, 0.960, -0.295], [0.115, 0.996, -0.16],
      [0.141, 0.978, 0.039], [0.101, 0.935, 0.23]], 0.011, 9, 5), seam, flip);
    part(out, limbs.armor, tube([[0.168, 0.109, 0.055], [0.247, 0.168, -0.082], [0.357, 0.143, -0.186],
      [0.49, 0.079, -0.326]], 0.008, 10, 5), shadow, flip);
    part(out, out.armor, folded([[-0.28, 0.091, 0.911, 0.008, 0.009, 0.007], [-0.175, 0.132, 0.991, 0.039, 0.042, 0.02],
      [-0.063, 0.138, 1.004, 0.056, 0.052, 0.024], [0.084, 0.122, 0.968, 0.036, 0.034, 0.018],
      [0.199, 0.094, 0.931, 0.014, 0.017, 0.012]], true), shadow, flip);
    for (let j = 0; j < 4; j += 1) {
      part(out, limbs.armor, plate([[0, 0.0], [0.035, -0.012], [0.106, -0.062], [0.055, -0.011]], 0.009, 0.003), shadow,
        flip.clone().multiply(makeTransform(0.285 + 0.053 * j, 0.134 - j * 0.018, -0.166 - j * 0.060, -1.42, 0.22, -0.18)));
    }
  }
  out.articulated.push({ name: 'variable_crease_wings', pivot: [0, 0.869, 0.05], motion: 'wings_spread',
    speed: 2.9, amp: 0.34, castBoost: 3.2, attackBoost: 2.0, ...limbs });
  shapeFootprint(out, 0.88, 0.87);
  configure(out, 'phase_blink', 1.22, 0x54e7ff, 0x93f5ff);
}

function radialPlan(count: number, angularOffset = 0): Point2[] {
  return Array.from({ length: count }, (_, i) => {
    const theta = angularOffset + i * TAU / count;
    return [Math.cos(theta), Math.sin(theta)] as const;
  });
}

function buildS05(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const bronze: RgbTriple = [0.49, 0.31, 0.20];
  const oxide: RgbTriple = [0.18, 0.36, 0.30];
  const coreGold: RgbTriple = [1, 0.83, 0.50];
  const dials = layers();
  const core = layers();
  const basePlan = radialPlan(9, TAU / 36);
  part(out, out.armor, deck(basePlan, [[0.30, 0.17, 0.16, 0], [0.34, 0.29, 0.27, 0], [0.415, 0.36, 0.33, 0],
    [0.48, 0.32, 0.29, 0], [0.52, 0.24, 0.22, 0]], true), bronze);
  const arcEnd = 1.79 / 2;
  for (let i = 0; i < 3; i += 1) {
    const theta = i * TAU / 3 + 0.52;
    const support = makeTransform(0, 0.89, 0, 0, theta, 0);
    part(out, out.armor, createArchRibPart(0.565, 0.491, arcEnd * 2, 0.045, 0.009), i === 0 ? BRONZE : bronze, support);
    part(out, out.armor, createArchRibPart(0.548, 0.528, 1.53, 0.008, 0.002), PALE_GOLD,
      support.clone().multiply(makeTransform(0, 0, 0.028)));
    for (const sign of SIDES) {
      part(out, out.armor, createChamferedHexPart(0.065, 0.040, 0.006), GOLD,
        support.clone().multiply(makeTransform(0.529 * Math.cos(arcEnd), sign * 0.529 * Math.sin(arcEnd), 0)));
    }
    part(out, out.energy, createFacetedCrystalPart(0.070, 0.024, 5, 0.38, 0.3), [1, 0.80, 0.39],
      support.clone().multiply(makeTransform(0.559, 0, 0.031)));
    const needle = makeTransform(0, -0.042, 0, 0, theta + 0.32, 0);
    part(out, dials.armor, plate([[0.16, -0.015], [0.311, -0.034], [0.388, 0], [0.296, 0.045], [0.231, 0.017]], 0.021, 0.005),
      PALE_GOLD, needle.clone().multiply(makeTransform(0, 0, 0, QUARTER, 0, 0)));
    part(out, dials.armor, plate([[0.251, -0.013], [0.366, 0.0], [0.245, 0.018]], 0.009, 0.002), oxide,
      needle.clone().multiply(makeTransform(0, 0.014, 0, QUARTER, 0, 0)));
  }
  part(out, out.armor, deck(basePlan, [[1.284, 0.31, 0.31, 0], [1.335, 0.35, 0.35, 0], [1.376, 0.25, 0.25, 0],
    [1.43, 0.17, 0.17, 0], [1.48, 0.13, 0.13, 0], [1.505, 0.054, 0.054, 0]], true), bronze);
  part(out, out.crystal, createFacetedCrystalPart(0.145, 0.063, 6, 0.56, 0.34), coreGold, makeTransform(0, 1.494, 0));
  part(out, dials.armor, createGearWheelPart(0.419, 0.354, 10, 0.028, 0.005), GOLD, makeTransform(0, 0.014, 0, QUARTER));
  part(out, core.armor, createLathePart([
    [0.032, -0.346], [0.098, -0.340], [0.160, -0.317], [0.178, -0.279], [0.161, -0.246], [0.171, -0.220],
    [0.126, -0.211], [0.117, -0.222], [0.084, -0.263], [0.028, -0.295],
  ], 16), BRONZE);
  part(out, core.armor, createLathePart([
    [0.030, 0.29], [0.079, 0.257], [0.115, 0.213], [0.161, 0.211], [0.178, 0.236], [0.166, 0.255],
    [0.179, 0.304], [0.147, 0.332], [0.102, 0.351], [0.031, 0.359],
  ], 16), GOLD);
  part(out, core.crystal, createLathePart([
    [0.144, -0.276], [0.137, -0.225], [0.107, -0.184], [0.063, -0.133], [0.022, -0.043],
    [0.015, 0.005], [0.029, 0.075], [0.076, 0.150], [0.135, 0.215], [0.145, 0.277],
  ], 18), coreGold);
  part(out, core.energy, taper([[0, -0.225, 0], [-0.008, -0.093, 0.008], [0.006, 0.035, -0.007],
    [0, 0.196, 0]], 0.012, 0.006, 10, 5), AMBER);
  for (let i = 0; i < 11; i += 1) {
    const drift = i * 2.4;
    const y = -0.194 + i * 0.036;
    const r = 0.012 + Math.abs(y) * 0.31;
    part(out, core.energy, createFacetedCrystalPart(0.017 + (i % 3) * 0.007, 0.008, 4, 0.47, 0.38), coreGold,
      makeTransform(Math.cos(drift) * r, y, Math.sin(drift) * r, drift, i * 0.55, 0.32));
  }
  for (const side of SIDES) {
    part(out, core.armor, tube([[side * 0.132, -0.248, 0], [side * 0.198, -0.129, 0],
      [side * 0.206, 0.121, 0], [side * 0.132, 0.238, 0]], 0.014, 8, 5), PALE_GOLD);
    part(out, core.energy, createFacetedCrystalPart(0.108, 0.083, 7, 0.36, 0.34), AMBER, makeTransform(0, side * 0.205, 0));
  }
  out.articulated.push({ name: 'orrery_index_ring', pivot: [0, 0.894, 0], motion: 'spin_y',
    speed: 0.87, amp: 0.25, phase: 0.28, castBoost: 3.1, attackBoost: 1.6, ...dials });
  out.articulated.push({ name: 'suspended_hourglass', pivot: [0, 0.895, 0], motion: 'spin_z',
    speed: -0.54, amp: 0.25, phase: -0.24, castBoost: 2.9, attackBoost: 1.4, ...core });
  configure(out, 'gyro_orbit', 1.60, 0xffc562, 0xffdf8d, 0.50);
}

function buildS06(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const ice: RgbTriple = [0.35, 0.76, 0.90];
  const deep: RgbTriple = [0.10, 0.35, 0.59];
  const white: RgbTriple = [0.73, 0.98, 1];
  const bells = [
    { width: 0.529, y: 0.992, dome: 0.565, height: 0.095, u: 32, v: 8 },
    { width: 0.462, y: 0.863, dome: 0.362, height: 0.082, u: 28, v: 6 },
    { width: 0.304, y: 0.803, dome: 0.250, height: 0.057, u: 24, v: 6 },
  ];
  const bellPoint = (i: number, u: number, v: number): Vec3Tuple => {
    const p = bells[i]!;
    const theta = -u * TAU + i * 0.27;
    const wave = Math.sin(6 * theta + i * 1.2);
    const r = p.width * (0.016 + 0.984 * Math.sin(v * QUARTER)) * (1 + (0.078 * wave + 0.042 * Math.cos(3 * theta)) * v ** 2);
    const x = Math.cos(theta) * r;
    const y = p.y + p.dome * Math.cos(v * QUARTER) ** 1.52 + p.height * wave * v ** 3;
    return [x, y, Math.sin(theta) * r * (0.91 + 0.034 * Math.cos(2 * theta))];
  };
  for (let i = 0; i < bells.length; i += 1) {
    const p = bells[i]!;
    part(out, i === 1 ? out.armor : out.crystal, normalizeBoxUvs(createOrganicShellPart(p.u, p.v, (u, v) => bellPoint(i, u, v))),
      i === 1 ? deep : i === 2 ? white : ice);
    const lip = Array.from({ length: 24 }, (_, j) => bellPoint(i, j / 24, 1));
    part(out, i === 1 ? out.energy : out.armor, createTubePathPart(lip, i === 1 ? 0.010 : 0.016, 36, 5, true), i === 1 ? CYAN : white);
  }
  for (let i = 0; i < 6; i += 1) {
    const u = i / 6 + 0.042;
    const ridge = [0.21, 0.38, 0.61, 0.85, 0.99].map((v, j) => {
      const [x, y, z] = bellPoint(0, u + j * 0.006, v);
      return [x, y + 0.006, z] as const;
    });
    part(out, out.armor, taper(ridge, 0.018, 0.006, 8, 4), ice);
  }
  part(out, out.armor, createFacetedCrystalPart(0.156, 0.096, 7, 0.45, 0.50), white, makeTransform(0, 1.48, 0));
  const tendrils = layers();
  const lightCore = layers();
  for (let i = 0; i < 6; i += 1) {
    const t = i * TAU / 6;
    const long = i % 2 === 0;
    const tip = long ? -0.535 : -0.373;
    const path = [[0.22, 0.086, 0], [0.34, -0.048, 0.12], [0.35, -0.181, 0.28],
      [0.38, tip * 0.72, 0.47], [long ? 0.44 : 0.36, tip * 0.94, 0.72], [long ? 0.41 : 0.31, tip, 0.87]].map(([r, y, a]): Vec3Tuple =>
      [Math.cos(t + a!) * r!, y!, Math.sin(t + a!) * r!]);
    part(out, tendrils.armor, tube(path, long ? 0.022 : 0.027, 14, 5), i % 2 === 0 ? ice : deep);
    part(out, tendrils.energy, taper(path.map(([x, y, z]) => [x * 1.065, y - 0.006, z * 1.065]),
      0.013, 0.003, 11, 4), long ? CYAN : [0.42, 0.64, 1]);
    const [x, y, z] = path[path.length - 1]!;
    part(out, tendrils.energy, createFacetedCrystalPart(long ? 0.061 : 0.078, long ? 0.029 : 0.032, 5, 0.41, 0.51), CYAN,
      makeTransform(x, y, z, 0.21, 0, -0.24));
  }
  part(out, tendrils.energy, createFacetedCrystalPart(0.420, 0.155, 7, 0.46, 0.40), [0.30, 0.86, 1],
    makeTransform(0, 0.046, 0));
  for (let i = 0; i < 3; i += 1) {
    const t = i * TAU / 3;
    part(out, lightCore.crystal, createFacetedCrystalPart(0.18, 0.045, 5, 0.38, 0.47), white,
      makeTransform(0.177 * Math.cos(t), -0.05 - i * 0.023, 0.177 * Math.sin(t), 0.23, 0, 0.20));
  }
  out.articulated.push({ name: 'six_breathing_filaments', pivot: [0, 0.802, 0], motion: 'bob_pulse',
    speed: 2.35, amp: 0.052, phase: 0.55, castBoost: 2.55, attackBoost: 1.52, ...tendrils });
  out.articulated.push({ name: 'subglacial_ice_heart', pivot: [0, 0.848, 0], motion: 'spin_y',
    speed: -1.32, amp: 0.1, castBoost: 3.1, attackBoost: 1.6, ...lightCore });
  configure(out, 'jelly_pulse', 1.62, 0x40cfff, 0x90eaff, 0.58);
}

function buildS07(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const navy: RgbTriple = [0.14, 0.24, 0.40];
  const cobalt: RgbTriple = [0.24, 0.40, 0.60];
  const titanium: RgbTriple = [0.64, 0.75, 0.84];
  const retina: RgbTriple = [0.68, 0.91, 1.0];
  const ovoid = radialPlan(10, 0.16);
  part(out, out.armor, deck(ovoid, [[0.49, 0.095, 0.12, -0.04], [0.57, 0.166, 0.168, -0.02],
    [0.70, 0.24, 0.20, -0.019], [0.83, 0.25, 0.25, -0.038], [0.96, 0.205, 0.223, -0.07],
    [1.07, 0.153, 0.16, -0.064], [1.14, 0.078, 0.111, -0.07]], false), navy);
  part(out, out.armor, folded([[-0.21, 0, 1.167, 0.086, 0.081, 0.075], [-0.10, 0, 1.183, 0.232, 0.176, 0.111],
    [0.11, 0, 1.179, 0.287, 0.157, 0.106], [0.223, 0, 1.143, 0.243, 0.108, 0.16], [0.28, 0, 1.14, 0.158, 0.051, 0.079]], false), titanium);
  part(out, out.armor, folded([[0.205, 0, 1.086, 0.059, 0.053, 0.028], [0.298, 0, 1.061, 0.048, 0.063, 0.062],
    [0.39, 0, 0.989, 0.016, 0.014, 0.014], [0.406, 0, 0.958, 0.004, 0.004, 0.007]], true), PALE_GOLD);
  for (let i = 0; i < 4; i += 1) {
    const r = 0.142 - i * 0.024;
    part(out, out.armor, plate([[-r, 0.018], [-r * 0.81, 0.042], [0, 0.017], [r * 0.81, 0.042],
      [r, 0.018], [0, -0.051]], 0.025, 0.006), i % 2 ? navy : cobalt,
      makeTransform(0, 0.92 - i * 0.075, 0.2 - i * 0.004, 0.19));
  }
  for (const side of SIDES) {
    const flip = mirror(side);
    part(out, out.armor, folded([[-0.27, 0.221, 1.47, 0.008, 0.013, 0.008], [-0.18, 0.198, 1.353, 0.054, 0.089, 0.044],
      [-0.10, 0.174, 1.287, 0.079, 0.061, 0.033], [0.038, 0.138, 1.274, 0.093, 0.035, 0.021]], true), navy, flip);
    const eye = makeTransform(side * 0.139, 1.157, 0.223, QUARTER - 0.12, side * 0.155, 0);
    part(out, out.armor, createLathePart([
      [0.080, -0.041], [0.112, -0.032], [0.131, -0.013], [0.128, 0.015], [0.116, 0.023], [0.123, 0.035],
      [0.113, 0.053], [0.095, 0.058], [0.093, 0.042], [0.074, 0.033],
    ], 16), CARBON, eye);
    part(out, out.armor, createLathePart([[0.112, 0.052], [0.111, 0.064], [0.098, 0.071], [0.087, 0.068], [0.091, 0.054]], 14), PALE_GOLD, eye);
    part(out, out.crystal, createFacetedCrystalPart(0.082, 0.087, 10, 0.42, 0.29), retina,
      eye.clone().multiply(makeTransform(0, 0.054, 0)));
    part(out, out.energy, createFacetedCrystalPart(0.025, 0.039, 7, 0.46, 0.31), CYAN,
      eye.clone().multiply(makeTransform(0, 0.103, 0)));
    part(out, out.armor, tube([[0.079, 0.58, 0.074], [0.130, 0.527, 0.141], [0.130, 0.501, 0.205]], 0.019, 7), PALE_GOLD, flip);
    const wing = layers();
    part(out, wing.armor, folded([[-0.25, 0.185, -0.139, 0.057, 0.037, 0.035], [-0.10, 0.198, -0.052, 0.104, 0.095, 0.058],
      [0.018, 0.187, 0.010, 0.143, 0.11, 0.049], [0.132, 0.104, 0.019, 0.12, 0.062, 0.049],
      [0.20, 0.053, -0.007, 0.055, 0.032, 0.028]], true), cobalt, flip);
    for (let j = 0; j < 5; j += 1) {
      const x = 0.087 + j * 0.054;
      const y = -0.086 - j * 0.033;
      const z = 0.118 - j * 0.044;
      part(out, wing.armor, createCurvedBladePart(0.32 + 0.028 * j, 0.079, 0.022, 0.091, 0.041, 4),
        j % 2 ? titanium : navy, flip.clone().multiply(makeTransform(x, y, z, -2.06 - j * 0.09, -0.53 + j * 0.04, 0.55 - j * 0.11)));
      if (j < 4) {
        part(out, wing.armor, plate([[0, 0.019], [0.06, 0.04], [0.158, 0.011], [0.10, -0.027], [0.018, -0.017]], 0.021, 0.004),
          j % 2 ? cobalt : titanium, flip.clone().multiply(makeTransform(x, y + 0.065, z - 0.066, -1.28, 0.25, 0.37)));
      }
    }
    const dial = flip.clone().multiply(makeTransform(0.184, 0.045, 0.137, -0.68, 0.16, 0.02));
    part(out, wing.armor, createGearWheelPart(0.115, 0.075, 7, 0.019, 0.0038), GOLD, dial);
    part(out, wing.energy, plate([[-0.056, -0.009], [0.038, -0.013], [0.061, 0.012], [0.006, 0.015]], 0.011, 0.002), CYAN, dial);
    out.articulated.push({ name: side < 0 ? 'port_star_chart_wing' : 'starboard_star_chart_wing', pivot: [side * 0.225, 0.995, -0.056],
      motion: side < 0 ? 'flap_left' : 'flap_right', speed: 1.92, amp: 0.18, phase: -0.88, castBoost: 2.65, attackBoost: 1.48, ...wing });
  }
  shapeFootprint(out, 0.90, 0.88);
  configure(out, 'aero_bank', 1.50, 0x73d9ff, 0xa6e8ff, 0.61);
}

function buildS08(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const obsidian: RgbTriple = [0.105, 0.095, 0.155];
  const basalt: RgbTriple = [0.24, 0.195, 0.34];
  const edgeColor: RgbTriple = [0.61, 0.48, 0.66];
  const shear = layers();
  for (const side of SIDES) {
    const flip = mirror(side);
    part(out, out.armor, folded([[-0.55, 0.255, 0.82, 0.032, 0.045, 0.043], [-0.40, 0.247, 0.83, 0.116, 0.109, 0.075],
      [-0.23, 0.259, 0.824, 0.133, 0.132, 0.087], [0.067, 0.284, 0.835, 0.111, 0.108, 0.107],
      [0.32, 0.255, 0.880, 0.089, 0.089, 0.068], [0.52, 0.219, 0.914, 0.059, 0.052, 0.043],
      [0.66, 0.188, 0.951, 0.007, 0.009, 0.008]], true), obsidian, flip);
    part(out, out.armor, folded([[-0.423, 0.258, 0.91, 0.032, 0.041, 0.042], [-0.226, 0.276, 0.929, 0.079, 0.067, 0.025],
      [0.177, 0.304, 0.928, 0.047, 0.080, 0.032], [0.425, 0.240, 0.947, 0.047, 0.043, 0.028],
      [0.605, 0.2, 0.949, 0.012, 0.011, 0.009]], true), basalt, flip);
    part(out, out.armor, folded([[-0.48, 0.148, 0.805, 0.021, 0.026, 0.029], [-0.36, 0.127, 0.809, 0.035, 0.039, 0.043],
      [0.131, 0.137, 0.826, 0.025, 0.035, 0.025], [0.489, 0.158, 0.903, 0.015, 0.022, 0.023]], true), edgeColor, flip);
    part(out, out.energy, tube([[0.145, 0.831, -0.458], [0.105, 0.831, -0.335], [0.113, 0.85, 0.141], [0.151, 0.92, 0.455],
      [0.181, 0.95, 0.625]], 0.009, 13, 5), MAGENTA, flip);
    part(out, out.energy, folded([[-0.708, 0.31, 0.748, 0.004, 0.005, 0.006], [-0.62, 0.275, 0.769, 0.047, 0.025, 0.020],
      [-0.51, 0.253, 0.809, 0.036, 0.027, 0.026], [-0.431, 0.231, 0.853, 0.027, 0.023, 0.027]], true), [1, 0.24, 0.61], flip);
    part(out, out.crystal, folded([[-0.662, 0.229, 0.777, 0.004, 0.006, 0.006], [-0.57, 0.247, 0.792, 0.081, 0.057, 0.026],
      [-0.50, 0.273, 0.827, 0.069, 0.041, 0.037], [-0.434, 0.256, 0.847, 0.044, 0.029, 0.023]], true), [0.81, 0.28, 0.98], flip);
    part(out, out.armor, folded([[-0.454, 0.289, 0.902, 0.019, 0.026, 0.027], [-0.353, 0.321, 0.908, 0.057, 0.042, 0.034],
      [-0.203, 0.343, 0.910, 0.059, 0.042, 0.034], [-0.020, 0.347, 0.911, 0.040, 0.038, 0.031],
      [0.13, 0.331, 0.917, 0.018, 0.022, 0.016]], true), basalt, flip);
    part(out, out.armor, tube([[0.325, 0.917, -0.366], [0.396, 0.922, -0.245], [0.399, 0.935, -0.082],
      [0.34, 0.948, 0.134]], 0.012, 9, 5), edgeColor, flip);
    for (let i = 0; i < 6; i += 1) {
      const z = -0.247 + i * 0.078;
      part(out, out.armor, plate([[0, 0.022], [0.117, -0.034], [0.163, -0.018], [0.042, 0.044]], 0.011, 0.003),
        i % 2 ? edgeColor : basalt, flip.clone().multiply(makeTransform(0.216, 0.998 - i * 0.004, z, -1.41, 0.03, -0.26)));
    }
    const bladeMount = flip.clone().multiply(makeTransform(0, 0, 0, 0, 0, 0, 0.97, 1, 0.90));
    part(out, shear.armor, folded([[-0.442, 0.661, -0.041, 0.006, 0.007, 0.006], [-0.323, 0.547, -0.011, 0.053, 0.038, 0.025],
      [-0.16, 0.429, 0.015, 0.081, 0.045, 0.029], [-0.018, 0.319, 0.028, 0.034, 0.032, 0.026],
      [0.103, 0.299, 0.019, 0.012, 0.012, 0.012]], true), edgeColor, bladeMount);
    part(out, shear.armor, folded([[-0.372, 0.558, -0.026, 0.01, 0.014, 0.008], [-0.264, 0.478, 0.013, 0.059, 0.034, 0.023],
      [-0.108, 0.404, 0.025, 0.05, 0.031, 0.026], [0.022, 0.32, 0.035, 0.021, 0.013, 0.021]], true), basalt, bladeMount);
    part(out, shear.energy, taper([[0.352, 0.051, 0.012], [0.472, 0.057, -0.178], [0.582, 0.020, -0.305],
      [0.661, -0.038, -0.441]], 0.021, 0.003, 11, 5), MAGENTA, bladeMount);
  }
  part(out, shear.armor, createChamferedHexPart(0.126, 0.059, 0.009, 0.081), basalt, makeTransform(0, -0.012, 0.02, 0, 0, QUARTER));
  part(out, shear.energy, createChamferedHexPart(0.121, 0.014, 0.004, 0.098), MAGENTA, makeTransform(0, -0.012, 0.061, 0, 0, QUARTER));
  out.articulated.push({ name: 'accelerator_and_shear_edges', pivot: [0, 0.86, 0.029], motion: 'recoil_z',
    speed: 6.7, amp: 0.078, castBoost: 2.7, attackBoost: 2.0, ...shear });
  shapeFootprint(out, 0.88, 0.86);
  configure(out, 'phase_blink', 1.03, 0xf9389c, 0xad37f7, 0.60);
}

function buildS09(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const obsidian: RgbTriple = [0.15, 0.117, 0.21];
  const gunmetal: RgbTriple = [0.28, 0.29, 0.39];
  const tungsten: RgbTriple = [0.54, 0.47, 0.68];
  const plasma: RgbTriple = [1, 0.30, 0.65];
  const claws: Point2[] = [[-0.101, 0.068], [-0.102, -0.032], [-0.061, -0.09], [0.018, -0.14], [0.066, -0.082],
    [0.091, -0.023], [0.083, 0.091], [0.019, 0.116]];
  part(out, out.armor, deck(radialPlan(7, 0.29), [[0.26, 0.188, 0.19, -0.14], [0.31, 0.277, 0.25, -0.087],
    [0.46, 0.255, 0.229, -0.074], [0.57, 0.199, 0.169, -0.111], [0.67, 0.107, 0.097, -0.08]], true), obsidian);
  for (let i = 0; i < 3; i += 1) {
    const theta = (i - 1) * 2.19;
    const root = makeTransform(0, 0, -0.123, 0, theta, 0);
    part(out, out.armor, tube([[0, 0.443, 0.10], [0, 0.509, 0.24], [0, 0.352, 0.38], [0, 0.230, 0.422]],
      0.044, 9, 6), gunmetal, root);
    part(out, out.armor, tube([[0.05, 0.458, 0.15], [0.05, 0.406, 0.32], [0, 0.236, 0.448]], 0.021, 7, 5), tungsten, root);
    part(out, out.armor, plate(claws, 0.086, 0.011), i === 1 ? tungsten : gunmetal,
      root.clone().multiply(makeTransform(0, 0.227, 0.454, QUARTER)));
    for (let j = -1; j <= 1; j += 1) {
      part(out, out.armor, folded([[0.433, j * 0.049, 0.224, 0.026, 0.040, 0.015], [0.522, j * 0.053, 0.199, 0.021, 0.024, 0.015],
        [0.579 - Math.abs(j) * 0.019, j * 0.06, 0.179, 0.006, 0.006, 0.008]], true), tungsten, root);
    }
  }
  part(out, out.armor, folded([[-0.43, 0, 0.695, 0.081, 0.078, 0.048], [-0.295, 0, 0.724, 0.128, 0.101, 0.127],
    [-0.05, 0, 0.752, 0.106, 0.104, 0.105], [0.271, 0, 0.797, 0.074, 0.062, 0.052],
    [0.547, 0, 0.815, 0.045, 0.037, 0.036], [0.613, 0, 0.823, 0.031, 0.026, 0.022]], true), gunmetal);
  part(out, out.armor, createArchRibPart(0.613, 0.537, 2.78, 0.061, 0.008), obsidian,
    makeTransform(0, 0.834, -0.055, -1.43, 0, QUARTER));
  part(out, out.armor, createArchRibPart(0.586, 0.553, 2.79, 0.024, 0.005), tungsten,
    makeTransform(0, 1.014, -0.062, -1.44, 0, QUARTER));
  const carriage = layers();
  for (const side of SIDES) {
    const flip = mirror(side);
    part(out, out.energy, tube([[0.073, 0.868, -0.683], [0.311, 0.913, -0.593], [0.493, 0.931, -0.434],
      [0.576, 0.90, -0.219], [0.596, 0.879, -0.168]], 0.011, 13, 5), plasma, flip);
    part(out, out.armor, tube([[0.275, 0.684, -0.424], [0.502, 0.695, -0.337], [0.586, 0.819, -0.198], [0.562, 0.983, -0.145]],
      0.028, 10, 5), gunmetal, flip);
    part(out, out.energy, tube([[0.56, 1.047, -0.168], [0.323, 0.987, -0.209], [0.13, 0.935, -0.260], [0, 0.91, -0.289]],
      0.008, 10, 4), [0.80, 0.38, 0.99], flip);
    part(out, out.armor, folded([[-0.369, 0.072, 0.818, 0.026, 0.035, 0.02], [0.04, 0.063, 0.870, 0.017, 0.025, 0.031],
      [0.427, 0.056, 0.877, 0.017, 0.021, 0.04], [0.60, 0.046, 0.878, 0.016, 0.013, 0.029]], true), tungsten, flip);
    for (let j = 0; j < 3; j += 1) {
      part(out, out.armor, createChamferedHexPart(0.04, 0.020, 0.005, 0.019), tungsten,
        makeTransform(side * (0.50 - j * 0.083), 0.94 + j * 0.014, -0.415 - j * 0.077, QUARTER, 0, j * 0.16));
    }
    part(out, carriage.armor, plate([[-0.043, 0.06], [0.038, 0.055], [0.067, -0.057], [0.019, -0.074], [-0.058, -0.023]], 0.065, 0.008),
      obsidian, makeTransform(side * 0.042, -0.018, -0.346, 0.19, 0, side * 0.1));
  }
  part(out, carriage.energy, folded([[-0.343, 0, -0.01, 0.03, 0.037, 0.03], [-0.174, 0, -0.004, 0.023, 0.026, 0.018],
    [0.277, 0, 0.013, 0.017, 0.018, 0.015], [0.461, 0, 0.035, 0.016, 0.018, 0.013], [0.65, 0, 0.053, 0.004, 0.004, 0.005]], true), plasma);
  part(out, carriage.armor, folded([[0.413, 0, 0.029, 0.017, 0.015, 0.016], [0.489, 0, 0.042, 0.073, 0.029, 0.029],
    [0.552, 0, 0.047, 0.047, 0.024, 0.018], [0.663, 0, 0.052, 0.004, 0.005, 0.005]], true), tungsten);
  out.articulated.push({ name: 'draw_carriage_tungsten_quarrel', pivot: [0, 0.912, 0], motion: 'recoil_z',
    speed: 4.8, amp: 0.114, castBoost: 3.15, attackBoost: 2.0, ...carriage });
  configure(out, 'heavy_tread', 1.08, 0xfa63c0, 0xfb91e1);
}

function buildS10(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const firedCopper: RgbTriple = [0.60, 0.246, 0.127];
  const oxideRed: RgbTriple = [0.30, 0.101, 0.077];
  const beam: RgbTriple = [1, 0.30, 0.083];
  const carapacePlan = radialPlan(8, -0.29);
  part(out, out.armor, deck(carapacePlan, [[0.36, 0.24, 0.26, -0.04], [0.414, 0.38, 0.42, -0.013],
    [0.495, 0.42, 0.44, -0.017], [0.61, 0.37, 0.375, -0.005], [0.70, 0.302, 0.324, -0.042],
    [0.755, 0.21, 0.269, -0.085]], true), firedCopper);
  part(out, out.armor, folded([[-0.103, 0, 0.556, 0.19, 0.13, 0.055], [0.132, 0, 0.528, 0.255, 0.126, 0.057],
    [0.36, 0, 0.494, 0.22, 0.087, 0.048], [0.516, 0, 0.464, 0.11, 0.037, 0.029], [0.575, 0, 0.451, 0.054, 0.012, 0.021]], true), oxideRed);
  for (let j = 0; j < 4; j += 1) {
    const z = -0.205 + j * 0.098;
    const w = 0.24 + (j < 2 ? j : 3 - j) * 0.04;
    part(out, out.armor, plate([[-w, 0.035], [-w * 0.93, -0.033], [-w * 0.3, -0.053], [w * 0.3, -0.053],
      [w * 0.93, -0.033], [w, 0.035], [0, 0.068]], 0.037, 0.007), j % 2 === 0 ? firedCopper : BRONZE,
      makeTransform(0, 0.713 - j * 0.019, z, QUARTER + 0.07 * j));
  }
  for (const side of SIDES) {
    const flip = mirror(side);
    for (let i = 0; i < 2; i += 1) {
      const z = 0.18 - i * 0.355;
      const end = z + (i === 0 ? 0.145 : -0.126);
      part(out, out.armor, tube([[0.235, 0.465, z], [0.424, 0.521, z + 0.036], [0.536, 0.388, end - 0.065], [0.587, 0.242, end]],
        0.045, 9, 6), oxideRed, flip);
      part(out, out.armor, tube([[0.306, 0.503, z], [0.421, 0.493, z + 0.073], [0.564, 0.258, end + 0.027]], 0.023, 8, 5), PALE_GOLD, flip);
      part(out, out.armor, plate([[-0.098, -0.058], [-0.009, -0.123], [0.076, -0.075], [0.093, -0.028],
        [0.071, 0.080], [-0.043, 0.080], [-0.081, 0.043]], 0.069, 0.009), firedCopper,
        makeTransform(side * 0.592, 0.218, end, QUARTER, 0, side * 0.25));
    }
    part(out, out.armor, createCurvedBladePart(0.395, 0.219, 0.041, 0.048, 0.060, 6), BRONZE,
      flip.clone().multiply(makeTransform(0.275, 0.64, 0.244, -1.77, 0.06, -0.22)));
    part(out, out.armor, plate([[0, 0.019], [0.066, 0.105], [0.136, 0.047], [0.152, -0.104], [0.043, -0.133]], 0.028, 0.006),
      GOLD, flip.clone().multiply(makeTransform(0.318, 0.643, -0.044, -1.17, 0.19, 0.17)));
    for (let i = 0; i < 3; i += 1) {
      part(out, out.energy, createFacetedCrystalPart(0.053, 0.029 - i * 0.004, 5), beam,
        makeTransform(side * (0.068 + i * 0.054), 0.497 + i * 0.021, 0.498 - i * 0.051, QUARTER, side * 0.15, 0));
    }
  }
  part(out, out.armor, deck(radialPlan(7, 0.16), [[0.60, 0.136, 0.134, -0.25], [0.69, 0.165, 0.165, -0.26],
    [0.815, 0.135, 0.137, -0.26], [0.851, 0.096, 0.105, -0.255]], true), oxideRed);
  const tail = layers();
  const ram = layers();
  const tailPivot: Vec3Tuple = [0, 0.754, -0.251];
  const joints: readonly Vec3Tuple[] = [[0, -0.035, 0.012], [0, 0.186, -0.112], [0, 0.426, -0.134],
    [0, 0.608, -0.094], [0, 0.703, 0.031], [0, 0.719, 0.228]];
  for (let i = 0; i < 5; i += 1) {
    const start = new THREE.Vector3(...joints[i]!);
    const end = new THREE.Vector3(...joints[i + 1]!);
    const len = start.distanceTo(end);
    const w = 0.110 - i * 0.010;
    const axis = end.clone().sub(start).multiplyScalar(1 / len);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    const m = new THREE.Matrix4().compose(start, q, new THREE.Vector3(1, 1, 1));
    part(out, tail.armor, folded([[-0.019, 0, 0, w * 0.49, w * 0.46, w * 0.44], [len * 0.22, 0, 0, w, w * 0.78, w * 0.66],
      [len * 0.65, 0, 0, w * 0.91, w * 0.73, w * 0.67], [len * 0.90, 0, 0, w * 0.54, w * 0.51, w * 0.53],
      [len + 0.014, 0, 0, w * 0.47, w * 0.40, w * 0.37]], true), i % 2 === 0 ? firedCopper : GOLD, m);
    for (const side of SIDES) {
      part(out, tail.armor, tube([[side * w * 0.56, -0.01, 0.016], [side * w * 0.95, -0.017, len * 0.50],
        [side * w * 0.54, -0.004, len - 0.003]], 0.012, 5, 4), PALE_GOLD, m);
    }
  }
  part(out, tail.armor, folded([[0.138, 0, 0.718, 0.057, 0.064, 0.046], [0.228, 0, 0.725, 0.106, 0.080, 0.098],
    [0.299, 0, 0.716, 0.108, 0.075, 0.077], [0.404, 0, 0.684, 0.066, 0.059, 0.064],
    [0.526, 0, 0.656, 0.052, 0.037, 0.056], [0.575, 0, 0.650, 0.043, 0.036, 0.042]], true), oxideRed);
  for (const side of SIDES) {
    part(out, tail.armor, tube([[side * 0.074, 0.754, 0.225], [side * 0.104, 0.757, 0.292], [side * 0.073, 0.721, 0.418],
      [side * 0.041, 0.682, 0.561]], 0.016, 8), PALE_GOLD);
    part(out, tail.energy, createFacetedCrystalPart(0.16, 0.034, 5, 0.35, 0.31), beam,
      makeTransform(side * 0.086, 0.703, 0.32, 1.73, -side * 0.13, 0));
  }
  part(out, tail.armor, createChamferedHexPart(0.055, 0.034, 0.006, 0.025), GOLD, makeTransform(0, 0.652, 0.566, 0.16, 0, 0));
  part(out, tail.energy, createFacetedCrystalPart(0.154, 0.025, 5), beam, makeTransform(0, 0.648, 0.577, 1.68));
  part(out, ram.armor, folded([[-0.14, 0, 0.001, 0.053, 0.05, 0.038], [-0.076, 0, 0, 0.086, 0.066, 0.054],
    [0.042, 0, -0.016, 0.073, 0.065, 0.055], [0.171, 0, -0.033, 0.049, 0.038, 0.024]], true), GOLD);
  part(out, ram.energy, plate([[-0.029, -0.093], [0.029, -0.091], [0.039, 0.046], [0.022, 0.131], [-0.021, 0.132], [-0.039, 0.047]],
    0.015, 0.004), beam, makeTransform(0, 0.047, 0.003, QUARTER));
  const terminalSweep = makeTransform(0, 0, 0, 0, 0, 0, 1, 0.90, 0.85);
  for (const layer of [tail.armor, tail.energy]) {
    for (let i = 0; i < layer.length; i += 1) {
      const s = layer[i]!;
      layer[i] = { ...s, matrix: s.matrix ? terminalSweep.clone().multiply(s.matrix) : terminalSweep };
    }
  }
  out.articulated.push({ name: 'five_link_stinger_cannon', pivot: tailPivot, motion: 'hammer_slam',
    speed: 2.35, amp: -0.14, phase: 0.23, castBoost: 3.25, attackBoost: 1.85, ...tail });
  out.articulated.push({ name: 'stinger_recoil_accumulator', pivot: [0, 0.776, -0.127], motion: 'recoil_z',
    speed: 4.1, amp: 0.087, castBoost: 2.85, attackBoost: 1.85, ...ram });
  shapeFootprint(out, 0.91, 0.90);
  configure(out, 'heavy_tread', 1.51, 0xff6125, 0xffa54f);
}

export const UNIT_PACK_1_BUILDERS: Readonly<Record<string, BespokeUnitBuilder>> = {
  S01: buildS01,
  S02: buildS02,
  S03: buildS03,
  S05: buildS05,
  S06: buildS06,
  S07: buildS07,
  S08: buildS08,
  S09: buildS09,
  S10: buildS10,
};
