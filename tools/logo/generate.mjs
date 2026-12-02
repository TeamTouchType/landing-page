// Draws the Team Touch Type keycap logo from params.json and writes the site's SVGs into assets/.
//
//   node tools/logo/generate.mjs
//
// Coordinates are in the pixel space of the owner's reference logo (1774x887), which the numbers
// in params.json were fitted against. Each key is the inner edge of its outline: top corners are
// rounded chamfers, the sides slant out from the middle key, and the face, shading and T lean with
// them. Each key's outline is a separate, slightly larger ink shape drawn underneath, so the outer
// border is ~19 px and the gaps between keys read as thinner dividers.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const P = JSON.parse(readFileSync(join(here, 'params.json'), 'utf8'));

const C = {
  ink: '#1c1e1f', face: '#f7f9f6', lside: '#d3d6d7', rside: '#bec0c3',
  front: '#818387', frontEdge: '#5d5f63',
};
const YREF = 300;   // side lines are x at y=300 plus a slope (dx per dy)
const STEM_Y = 335; // the T stems' x-range is measured at this row
const KC = 0.5523;  // cubic Bezier circle constant

const xat = (x0, s, y) => x0 + s * (y - YREF);
function toward(a, b, d) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  return [a[0] + (dx / L) * d, a[1] + (dy / L) * d];
}
const unit = (a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  return [dx / L, dy / L];
};
const f = (p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1);
const pts = (ps) => ps.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');

/** Closed path through `corners` ([point, radius] pairs), each corner rounded by its radius. */
function rounded(cs) {
  const n = cs.length, segs = [];
  for (let i = 0; i < n; i++) {
    const [c, r0] = cs[i], p = cs[(i + n - 1) % n][0], q = cs[(i + 1) % n][0];
    const r = Math.max(0.01, Math.min(r0, 0.49 * Math.hypot(c[0] - p[0], c[1] - p[1]), 0.49 * Math.hypot(c[0] - q[0], c[1] - q[1])));
    segs.push([toward(c, p, r), toward(c, p, r * (1 - KC)), toward(c, q, r * (1 - KC)), toward(c, q, r)]);
  }
  let d = 'M' + f(segs[0][3]) + ' ';
  for (let i = 1; i <= n; i++) {
    const [a, ca, cb, b] = segs[i % n];
    d += `L${f(a)} C${f(ca)} ${f(cb)} ${f(b)} `;
  }
  return d + 'Z';
}

// Letters for single keycaps (J, F), drawn on the middle key in the T's stroke weights:
// 35 px verticals and ~30 px horizontals, inside the T's box (x 821-952, y 300.5-436).
const GLYPHS = {
  F: `<path d="M841 300.5 H941 V330 H876 V355 H928 V383.5 H876 V436 H841 Z" fill="${C.ink}"/>`,
  J: `<path d="M893 300.5 H928 V388 C928 420 908 438 879 438 C851 438 834 420 834 393 V381 H868 V391 ` +
     `C868 402 872 407 880 407 C889 407 893 401 893 390 Z" fill="${C.ink}"/>`,
};

function key(id, k, glyph) {
  const T = P.top, B = P.bot, M = (T + B) / 2;
  const tl = [xat(k.l0, k.ls, T), T], tr = [xat(k.r0, k.rs, T), T];
  const br = [xat(k.r0, k.rs, B), B], bl = [xat(k.l0, k.ls, B), B];
  const lm = [xat(k.l0, k.ls, M) + k.lm, M], rm = [xat(k.r0, k.rs, M) + k.rm, M];
  // Top corners are rounded chamfers: cut back `len` along each edge, each bend rounded by `r`.
  const ch = (c, prev, next, len, r) => [[toward(c, prev, len), r], [toward(c, next, len), r]];
  const path = rounded([...ch(tl, lm, tr, k.ctl, k.rtl), ...ch(tr, tl, rm, k.ctr, k.rtr),
    [rm, P.bulge_r], [br, k.rbr], [bl, k.rbl], [lm, P.bulge_r]]);

  const T2 = T - P.owt, B2 = B + P.owb;
  const otl = [xat(k.l0 - P.ow, k.ls, T2), T2], otr = [xat(k.r0 + P.ow, k.rs, T2), T2];
  const obr = [xat(k.r0 + P.ow, k.rs, B2), B2], obl = [xat(k.l0 - P.ow, k.ls, B2), B2];
  const olm = [lm[0] - P.ow, M], orm = [rm[0] + P.ow, M];
  const ink = rounded([...ch(otl, olm, otr, k.octl, k.ortl), ...ch(otr, otl, orm, k.octr, k.ortr),
    [orm, P.bulge_r], [obr, k.orbr], [obl, k.orbl], [olm, P.bulge_r]]);

  const FT = P.face_top, FB = P.face_bot;
  const ftl = [xat(k.fl0, k.fls, FT), FT], ftr = [xat(k.fr0, k.frs, FT), FT];
  const fbr = [xat(k.fr0, k.frs, FB), FB], fbl = [xat(k.fl0, k.fls, FB), FB];
  const face = rounded([[ftl, P.face_rt], [ftr, P.face_rt], [fbr, P.face_rb], [fbl, P.face_rb]]);

  // The front's diagonals start on the face's rounded bottom corners and run to the key's bottom corners.
  const arcMid = (c, p1, p2, r) => {
    const u = unit(c, p1), v = unit(c, p2);
    return [c[0] + (u[0] + v[0]) * r * 0.2929, c[1] + (u[1] + v[1]) * r * 0.2929];
  };
  const mL = arcMid(fbl, ftl, fbr, P.face_rb), mR = arcMid(fbr, ftr, fbl, P.face_rb);
  const fbrU = [mR[0] + k.ur, mR[1] + P.uy], fblU = [mL[0] + k.ul, mL[1] + P.uy];
  const brD = [br[0] + k.dr, B], blD = [bl[0] + k.dl, B];
  const ext = (a, b) => [b[0] + (b[0] - a[0]) * 3, b[1] + (b[1] - a[1]) * 3];
  const big = 200, fcx = (ftl[0] + ftr[0]) / 2;
  // Right-side shade covers everything right of the face's centre line (the face hides the middle).
  const rside = [[fcx, T - big], [ftr[0] + big * 3, T - big], [brD[0] + big * 3, B + big], ext(fbrU, brD), fbrU, [fcx, fbrU[1]]];
  // Front shade: between the diagonals, tucked up under the face.
  const front = [fblU, [fcx, FB - 30], fbrU, ext(fbrU, brD), ext(fblU, blD)];

  // The T: a level crossbar and a stem that leans with the key.
  const sx = (x, y) => x + k.lean * (y - STEM_Y);
  const y0 = P.bar_y0, y1 = P.stem_bot;
  const stem = [[sx(k.stem0, y0), y0], [sx(k.stem1, y0), y0], [sx(k.stem1, y1), y1], [sx(k.stem0, y1), y1]];

  return {
    under: `<path d="${ink}" fill="${C.ink}"/>`,
    over:
      `<clipPath id="tt-c${id}"><path d="${path}"/></clipPath><g clip-path="url(#tt-c${id})">` +
      `<path d="${path}" fill="${C.lside}"/>` +
      `<polygon points="${pts(rside)}" fill="${C.rside}"/>` +
      `<linearGradient id="tt-fg${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${(B - P.fe_h).toFixed(1)}" x2="0" y2="${B}">` +
      `<stop offset="0" stop-color="${C.front}"/><stop offset="1" stop-color="${C.frontEdge}"/></linearGradient>` +
      `<polygon points="${pts(front)}" fill="url(#tt-fg${id})"/>` +
      `<path d="${face}" fill="${C.face}"/>` +
      (glyph ? GLYPHS[glyph] + '</g>' :
      `<rect x="${k.bar0}" y="${y0}" width="${(k.bar1 - k.bar0).toFixed(1)}" height="${(P.bar_y1 - y0).toFixed(1)}" rx="${P.t_r}" fill="${C.ink}"/>` +
      `<path d="${rounded(stem.map((p) => [p, P.t_r]))}" fill="${C.ink}"/></g>`),
  };
}

function svg(viewBox, keyIds, extra = '', glyph = null, label = 'Team Touch Type') {
  const parts = keyIds.map((i) => key(i, P.keys[i], glyph));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${label}">` +
    `<!-- Generated by tools/logo/generate.mjs from params.json; edit those, not this file. -->` +
    parts.map((p) => p.under).join('') + parts.map((p) => p.over).join('') + extra + '</svg>\n';
}

const wordmark =
  `<text x="886" y="693.5" text-anchor="middle" textLength="1198" lengthAdjust="spacingAndGlyphs" fill="${C.ink}" ` +
  `font-family="'Space Grotesk', Arial, sans-serif" font-weight="700" font-size="83">TEAM TOUCH TYPE</text>`;

const out = {
  'assets/logo-mark.svg': svg('300 214 1175 388', [0, 1, 2]),
  'assets/logo.svg': svg('260 214 1255 496', [0, 1, 2], wordmark),
  'assets/touchtype.svg': svg('688 214 398 388', [1]),
  // The About page's keycaps for Josh and Fergus: the middle key with their initial.
  'assets/key-j.svg': svg('688 214 398 388', [1], '', 'J', 'J'),
  'assets/key-f.svg': svg('688 214 398 388', [1], '', 'F', 'F'),
};
for (const [rel, text] of Object.entries(out)) {
  writeFileSync(join(root, rel), text);
  console.log('wrote', rel, text.length, 'bytes');
}
