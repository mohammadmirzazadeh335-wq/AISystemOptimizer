// ============================================================
//  LAST SHELTER — procedural humanoid rig
//  Builds a detailed articulated humanoid from Three.js primitives.
//  All joints are named groups so an animator can pose them.
// ============================================================
import * as THREE from 'three';

/**
 * buildHumanoidRig — creates a detailed humanoid mesh tree.
 *
 * opts:
 *   skin        : color for skin/hands/face
 *   jacket      : color for torso/arms/hood
 *   pants       : color for legs
 *   boots       : color for boots
 *   accent      : color for hood/cap/belt/etc.
 *   heightScale : overall scale (1.0 = normal)
 *   scale       : same as heightScale (alias)
 *   hood        : boolean (hood over head)
 *   cap         : boolean (worn cap, color accent)
 *   backpack    : boolean
 *   face        : boolean (add eyes via simple dark spheres)
 *   zombie      : bool — hunched posture + greenish palette hints
 *   hair        : color of a cap-like hair (default null)
 *   shoulders   : extra fluffiness for shoulders (Zombi/heavy)
 */
export function buildHumanoidRig(opts = {}) {
  const skin = opts.skin ?? 0xc9a184;
  const jacket = opts.jacket ?? 0x3a4a3a;
  const pants = opts.pants ?? 0x2e3c2e;
  const bootsC = opts.boots ?? 0x241a12;
  const accent = opts.accent ?? 0x1e2a1e;
  const scale = opts.heightScale ?? opts.scale ?? 1;
  const zombie = !!opts.zombie;

  const mat = (color, rough = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness, flatShading: false });
  const skinMat = mat(skin, 0.72);
  const jacketMat = mat(jacket, 0.9);
  const pantsMat = mat(pants, 0.92);
  const bootsMat = mat(bootsC, 0.85, 0.1);
  const accentMat = mat(accent, 0.8, 0.15);

  const root = new THREE.Group();
  root.name = 'humanoid';

  const joints = {};

  // --- waist / hips pivot ---
  const waist = new THREE.Group();
  waist.position.y = 0.92 * scale;
  root.add(waist);
  joints.waist = waist;

  // --- torso ---
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.36 * scale, 0.5 * scale, 4, 10),
    jacketMat
  );
  torso.position.y = 0.42 * scale;
  torso.castShadow = true;
  waist.add(torso);
  joints.torso = waist; // animator uses waist for torso pitch (lean)

  // belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.66 * scale, 0.12 * scale, 0.4 * scale), accentMat);
  belt.position.y = 0.16 * scale;
  waist.add(belt);

  // chest pocket detail
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.3 * scale, 0.18 * scale, 0.06 * scale), accentMat);
  pocket.position.set(0.08 * scale, 0.4 * scale, 0.36 * scale);
  waist.add(pocket);

  // chest strap — angled carry web across the chest
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08 * scale, 0.52 * scale, 0.05 * scale), accentMat);
  strap.position.set(-0.1 * scale, 0.42 * scale, 0.37 * scale);
  strap.rotation.z = 0.55;
  waist.add(strap);

  // collar bump at the neck opening
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21 * scale, 0.07 * scale, 6, 12), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.7 * scale;
  waist.add(collar);

  // --- neck & head ---
  const neck = new THREE.Group();
  neck.position.y = 0.78 * scale;
  waist.add(neck);
  joints.neck = neck;

  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * scale, 0.15 * scale, 0.18 * scale, 8), skinMat);
  neckMesh.position.y = 0.06 * scale;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.y = 0.14 * scale;
  neck.add(head);
  joints.head = head;

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3 * scale, 12, 10), skinMat);
  skull.position.y = 0.26 * scale;
  skull.castShadow = true;
  skull.scale.set(1, 1.08, 0.92);
  head.add(skull);

  // jaw/chin
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.2 * scale, 10, 8), skinMat);
  jaw.position.y = 0.1 * scale;
  jaw.scale.set(0.85, 0.55, 0.75);
  head.add(jaw);

  // eyes (simple dark spheres)
  if (opts.face !== false) {
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.4 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045 * scale, 6, 6), eyeMat);
      eye.position.set(s * 0.1 * scale, 0.28 * scale, 0.26 * scale);
      head.add(eye);
    }
  }

  // nose hint
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05 * scale, 0.12 * scale, 6), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.21 * scale, 0.3 * scale);
  head.add(nose);

  // hood (simple rear shell + rim)
  if (opts.hood) {
    const hoodMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36 * scale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), jacketMat);
    hoodMesh.position.y = 0.28 * scale;
    hoodMesh.castShadow = true;
    head.add(hoodMesh);
    // hood rim — tattered front
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3 * scale, 0.055 * scale, 6, 14), jacketMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.06 * scale;
    rim.position.z = 0.05 * scale;
    head.add(rim);
    // neck shadow ring
    const neckShadow = new THREE.Mesh(new THREE.TorusGeometry(0.22 * scale, 0.06 * scale, 6, 12), accentMat);
    neckShadow.rotation.x = Math.PI / 2;
    neckShadow.position.y = -0.04 * scale;
    head.add(neckShadow);
  } else if (opts.cap) {
    const capMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * scale, 0.3 * scale, 0.16 * scale, 12, 1, true), accentMat);
    capMesh.position.y = 0.4 * scale;
    head.add(capMesh);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * scale, 0.36 * scale, 0.05 * scale, 12), accentMat);
    brim.position.set(0, 0.33 * scale, 0.22 * scale);
    head.add(brim);
  } else if (opts.hair) {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.31 * scale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(opts.hair, 0.95));
    hair.position.y = 0.32 * scale;
    head.add(hair);
  }

  // --- arms ---
  function buildArm(side) {
    // side: -1 left, +1 right
    const s = side;
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.5 * scale, 0.62 * scale, 0);
    waist.add(shoulder);

    // shoulder pad
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.2 * scale, 8, 8), jacketMat);
    pad.scale.set(1.1, 0.8, 1);
    pad.castShadow = true;
    shoulder.add(pad);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13 * scale, 0.4 * scale, 3, 8), jacketMat);
    upperArm.position.y = -0.26 * scale;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.5 * scale;
    shoulder.add(elbow);

    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.12 * scale, 8, 8), jacketMat);
    elbowBall.position.y = 0;
    elbow.add(elbowBall);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * scale, 0.34 * scale, 3, 8), skinMat);
    forearm.position.y = -0.22 * scale;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.position.y = -0.44 * scale;
    elbow.add(hand);

    const handMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 8, 8), skinMat);
    handMesh.castShadow = true;
    hand.add(handMesh);

    return { shoulder, elbow, hand };
  }

  joints.armL = buildArm(-1);
  joints.armR = buildArm(1);

  // --- legs ---
  function buildLeg(side) {
    const s = side;
    const hip = new THREE.Group();
    hip.position.set(s * 0.2 * scale, -0.02 * scale, 0);
    waist.add(hip);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.19 * scale, 0.38 * scale, 3, 8), pantsMat);
    thigh.position.y = -0.24 * scale;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.5 * scale;
    hip.add(knee);

    const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 8), pantsMat);
    knee.add(kneeBall);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.14 * scale, 0.34 * scale, 3, 8), pantsMat);
    shin.position.y = -0.22 * scale;
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24 * scale, 0.16 * scale, 0.42 * scale), bootsMat);
    boot.position.set(0, -0.46 * scale, 0.08 * scale);
    boot.castShadow = true;
    knee.add(boot);
    // boot heel flare
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.25 * scale, 0.07 * scale, 0.14 * scale), bootsMat);
    heel.position.set(0, -0.5 * scale, -0.12 * scale);
    heel.castShadow = true;
    knee.add(heel);

    return { hip, knee, boot: knee };
  }

  joints.legL = buildLeg(-1);
  joints.legR = buildLeg(1);

  // --- weapon holder on right hand ---
  joints.weaponHolder = joints.armR.hand;

  // --- zombie hunch ---
  if (zombie) {
    // hunch the torso forward and lower the head (done by animator via joints.waist.rotation)
  }

  root.traverse(o => { if (o.isMesh) o.castShadow = o.castShadow !== false; });

  return { root, joints };
}

/**
 * poseRig — sets named joints from a pose object.
 * pose: { waist: {x,y,z}, head: {x,y,z}, armL: {x,y,z}, armR: {...},
 *         elbowL: {x}, elbowR: {x}, legL: {x}, kneeL: {x}, legR: {x}, kneeR: {x},
 *         neck: {x}, breath: 0..1 }
 */
export function poseRig(rig, pose) {
  const j = rig.joints;
  if (pose.waist) j.waist.rotation.set(pose.waist.x ?? 0, pose.waist.y ?? 0, pose.waist.z ?? 0);
  if (pose.neck) j.neck.rotation.set(pose.neck.x ?? 0, pose.neck.y ?? 0, pose.neck.z ?? 0);
  if (pose.head) j.head.rotation.set(pose.head.x ?? 0, pose.head.y ?? 0, pose.head.z ?? 0);
  if (pose.armL) j.armL.shoulder.rotation.set(pose.armL.x ?? 0, pose.armL.y ?? 0, pose.armL.z ?? 0);
  if (pose.elbowL) j.armL.elbow.rotation.set(pose.elbowL.x ?? 0, 0, 0);
  if (pose.armR) j.armR.shoulder.rotation.set(pose.armR.x ?? 0, pose.armR.y ?? 0, pose.armR.z ?? 0);
  if (pose.elbowR) j.armR.elbow.rotation.set(pose.elbowR.x ?? 0, 0, 0);
  if (pose.legL) j.legL.hip.rotation.set(pose.legL.x ?? 0, 0, 0);
  if (pose.kneeL) j.legL.knee.rotation.set(pose.kneeL.x ?? 0, 0, 0);
  if (pose.legR) j.legR.hip.rotation.set(pose.legR.x ?? 0, 0, 0);
  if (pose.kneeR) j.legR.knee.rotation.set(pose.kneeR.x ?? 0, 0, 0);
  if (pose.root) rig.root.position.y = pose.root.y ?? rig.root.position.y;
  if (pose.rootRot) rig.root.rotation.set(pose.rootRot.x ?? 0, pose.rootRot.y ?? 0, pose.rootRot.z ?? 0);
}
