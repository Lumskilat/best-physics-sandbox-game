// Emberworks Foundry — deterministic screenshot scenes.
// ?shot=<name>&seed=<n> builds a fixed scene, simulates a fixed number of
// frames, then stops the loop so a headless screenshot captures a stable frame.
import { GROUND_Y, rng } from './config.js';
import { MODES } from './world.js';
import * as P from './parts.js';

// Returns how many fixed 1/60s steps to simulate before the capture.
export function setupShot(world, name, seed = 1) {
  const r = rng(seed);
  if (name === 'cover') {
    world.loadDemo(seed);
    // Frame the action tighter: the rocket cart (x~380) and the exploding
    // tower (x~1020) are the subjects, and at 1x the cart reads small.
    // Zoom 1.5x on the band between them so the vehicle is unmissable
    // while the tower blast and the balloon stay in frame. cx 610 keeps
    // the cart clear of the (screen-space) toolbar at the left; cy 440
    // keeps the rising balloon and the ground both in frame.
    world.shotCam = { cx: 610, cy: 440, zoom: 1.5 };
    // the rope swing gets flung across the sky by the bomb blast and draws
    // a giant zigzag — drop it for the cover (the swing ball stays)
    const rope = world.parts.find((p) => p.type === 'rope');
    if (rope) world.removePart(rope);
    // a bomb at the tower's foot (short fuse) + a ball to the tower's flank
    const bomb = P.makeBomb(world.engine, 950, GROUND_Y - 14);
    bomb.meta.fuse = 0.9;
    world.addPart(bomb);
    world.addPart(P.makeBall(world.engine, 880, 300, 22));
    // a rocket cart: rocket strapped to a cart, aimed up-right
    const { body, wheels } = P.makeCart(world.engine, 380, GROUND_Y);
    world.addPart(body); wheels.forEach((w) => world.addPart(w));
    world.addPart(P.makeRocket(world.engine, 380, GROUND_Y - 70, -0.5));
    return 60;
  }
  if (name === 'collapse') {
    world.loadChallenge(MODES.FURNACE);
    const b1 = P.makeBomb(world.engine, 975, GROUND_Y - 14);
    b1.meta.fuse = 0.4;
    world.addPart(b1);
    const b2 = P.makeBomb(world.engine, 1035, GROUND_Y - 14);
    b2.meta.fuse = 0.7;
    world.addPart(b2);
    world.addPart(P.makeBall(world.engine, 820, 260, 24));
    world.addPart(P.makeBall(world.engine, 700, 180, 20));
    // Capture at 27 frames (0.45 s): the first bomb (fuse 0.4) detonated
    // 3 frames earlier, so the base is freshly shattered and the blast
    // is still bright, but the upper tower is still readable as a
    // diagonal cascade of bricks mid-fall. At 30 the bricks have already
    // scattered into a flat row and the spark cloud dominates; at 36
    // only a particle cloud was left. A 1.5x zoom was tried and dropped:
    // it cropped the flying bricks off at the top edge.
    return 27;
  }
  if (name === 'flight') {
    world.loadChallenge(MODES.GAP);
    // strap a rocket to the challenge cart and let it fly the gap
    const cart = world.parts.find((p) => p.meta.isCart);
    const rk = P.makeRocket(world.engine, 300, GROUND_Y - 80, -0.45);
    if (cart) P.strapRocket(world.engine, rk, cart);
    world.addPart(rk);
    world.addPart(P.makeBalloon(world.engine, 640, 260));
    world.addPart(P.makeBalloon(world.engine, 760, 200));
    return 45;
  }
  if (name === 'build') {
    world.loadChallenge(MODES.BRIDGE);
    // Frame the gorge front and centre: with this camera the bridge deck
    // (world y ~640-706) lands in the middle third of the frame and the
    // gorge spans the middle of the screen. The backdrop stays screen-space
    // (see Renderer.draw); only the world layer is reframed, so the toolbar
    // and the challenge panel stay visible.
    world.shotCam = { cx: 660, cy: 645, zoom: 1.5 };
    const pins = world.parts.filter((p) => p.type === 'pin');
    // A proper truss bridge, staged for the photo: a plank deck, a second
    // plank layer beneath it, a lower chord and diagonal braces. Every
    // plank end is pinned to the banks so the structure holds its shape
    // for the shot instead of sliding into the gorge.
    const deck = [
      [450, 640, 540, 650], [540, 650, 640, 658],
      [640, 658, 740, 650], [740, 650, 870, 640],
    ];
    const under = [
      [470, 664, 560, 672], [560, 672, 660, 676],
      [660, 676, 760, 672], [760, 672, 850, 664],
    ];
    const chord = [[480, 692, 660, 706], [660, 706, 840, 692]];
    const braces = [
      [540, 650, 480, 692], [540, 650, 660, 706],
      [740, 650, 660, 706], [740, 650, 840, 692],
    ];
    const pinBoth = (pl) => {
      world.engine.points[pl.pts[0]].pinned = true;
      world.engine.points[pl.pts[pl.pts.length - 1]].pinned = true;
    };
    const deckPlanks = [];
    for (const [x1, y1, x2, y2] of [...deck, ...under, ...chord, ...braces]) {
      const pl = P.makePlank(world.engine, x1, y1, x2, y2);
      world.addPart(pl);
      pinBoth(pl);
      deckPlanks.push(pl);
    }
    // suspension ropes from the bank pins down to the middle of the deck
    world.addPart(P.makeRope(world.engine, 460, 638, 650, 656, pins[0], deckPlanks[1]));
    world.addPart(P.makeRope(world.engine, 860, 638, 650, 656, pins[1], deckPlanks[1]));
    // the challenge cart belongs ON the bridge, not on the bank: remove the
    // one loadChallenge parked at x=300 and drive a fresh one on from the
    // left end — it self-drives right and settles mid-bridge by capture.
    const oldCart = world.parts.find((p) => p.meta.isCart);
    if (oldCart) {
      for (const w of world.parts.filter((p) => p.type === 'wheel')) world.removePart(w);
      world.removePart(oldCart);
    }
    const { body, wheels } = P.makeCart(world.engine, 560, 654);
    // parked for the photo: kill the self-drive so it settles upright on
    // the deck instead of tipping as it powers over the plank joints
    wheels.forEach((w) => { w.meta.drive = 0; });
    world.addPart(body); wheels.forEach((w) => world.addPart(w));
    // cargo sitting on the deck (clear of the cart's path so it stays upright)
    world.addPart(P.makeBox(world.engine, 760, GROUND_Y - 62, 40, 40, 0.15));
    // a crate and a ball waiting on the near bank
    world.addPart(P.makeBox(world.engine, 380, GROUND_Y - 60, 44, 44, 0.2));
    world.addPart(P.makeBall(world.engine, 300, GROUND_Y - 100, 18));
    void r;
    return 70;
  }
  // unknown shot: plain demo, settled
  world.loadDemo(seed);
  return 90;
}
