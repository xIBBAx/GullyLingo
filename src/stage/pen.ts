/**
 * The pen. Every street on this site is one drawing in blue ink on white paper.
 *
 * Nothing here is a finished picture. The shaders look at the painting, find
 * where its painter put a line or a shadow, and draw that with strokes that have
 * a beginning and an end. So a street can be drawn while you watch, taken off
 * the page again, stopped short of a paragraph, or coloured in by a voice.
 */
import { AIR } from './lens-scenes.js'

/** How many places on the page can ask for blank paper at once. */
export const ZONES = 24

const NOISE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float blob(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
`

export const VERTEX = `#version 300 es
in vec2 at; out vec2 v;
void main() { v = vec2(at.x * .5 + .5, .5 - at.y * .5); gl_Position = vec4(at, 0., 1.); }`

/**
 * One film carries three pictures: the painting on top, and under it who stands
 * in front and how near everything is. This lays them out as textures, and mixes
 * two films while one gives way to the other.
 */
export const UNPACK = `#version 300 es
precision highp float;
uniform sampler2D uFilm, uNext;
uniform vec2 uSize; uniform float uMix, uMaps;
out vec4 o;
vec3 look(vec2 at) { vec3 a = texture(uFilm, at).rgb; return uMix > .002 ? mix(a, texture(uNext, at).rgb, uMix) : a; }
void main() {
  // Half a point of room at every border, or one picture would leak into the next.
  vec2 at = clamp(gl_FragCoord.xy / uSize, .75 / uSize, 1. - .75 / uSize);
  if (uMaps < .5) o = vec4(look(vec2(at.x, at.y * 2. / 3.)), 1.);
  else o = vec4(look(vec2(at.x * .5, (2. + at.y) / 3.)).g, look(vec2(.5 + at.x * .5, (2. + at.y) / 3.)).g, 0., 1.);
}`

// uCamera is a step to the side and uWalk a walk ahead: towards which point, and how
// far. Both move what is near more than what is far away. A point of the page looks
// at \`base + slide * depth\` further along in the painting.
const PLACE = `
uniform vec4 uCover; uniform vec3 uWalk; uniform vec2 uView, uCamera; uniform float uFocus;
vec2 units() { return vec2(uView.x / uView.y, 1.) * 1000.; }
vec2 onward(vec2 p) { return (uWalk.xy - p) * uWalk.z; }
vec2 slide(vec2 p) { return uCamera * uCover.zw + onward(p); }
vec2 base(vec2 p) { return onward(p) * ${AIR.toFixed(2)} - uCamera * uCover.zw * uFocus; }
`

/**
 * Half size is enough for what is smooth: how far each point slides when the
 * camera steps aside, how much blank paper the words need, and where the street
 * has been coloured in.
 */
export const GROUND = `#version 300 es
precision highp float;
uniform sampler2D uMap, uColour;
uniform vec4 uClear[${ZONES}]; uniform float uClears, uColoured;
${PLACE}
in vec2 v; out vec4 o;
float near(vec2 p) { return texture(uMap, p).g; }
// Walk a ray from the near side until it meets the street. A longer way needs more steps.
vec2 march(vec2 p) {
  vec2 from = p + base(p), by = slide(p);
  int steps = abs(uWalk.z) > .001 ? 40 : 14;
  float dz = 1. / float(steps), z = 1.;
  for (int i = 0; i < steps; i++) { if (near(from + by * z) >= z) break; z -= dz; }
  float a = max(z, 0.), b = z + dz;
  for (int i = 0; i < 5; i++) { float m = .5 * (a + b); if (near(from + by * m) >= m) a = m; else b = m; }
  return from + by * a - p;
}
// Two blank places close to each other become one. A narrow gap between two
// paragraphs is no place for a drawing.
float join(float a, float b) { float h = max(230. - abs(a - b), 0.) / 230.; return min(a, b) - h * h * 57.5; }
void main() {
  vec2 p = uCover.xy + v * uCover.zw, g = v * units();
  // Blank paper around everything there is to read.
  float room = 400.;
  for (int i = 0; i < int(uClears); i++) {
    vec2 out_ = max(uClear[i].xy - g, g - uClear[i].zw);
    room = join(room, length(max(out_, 0.)) + min(max(out_.x, out_.y), 0.));
  }
  o = vec4(march(p), room / 100., uColoured > .5 ? texture(uColour, vec2(v.x, 1. - v.y)).r : 0.);
}`

export const PAGE = `#version 300 es
precision highp float;
uniform sampler2D uPicture, uMap, uGround, uWord;
uniform vec3 uPaper, uPen; uniform vec4 uWordBox, uGlass, uRim;
uniform vec2 uFace;
uniform float uAspect, uDpr, uGrain, uFine, uOver, uDraw, uBody, uFill, uTea, uWordAt, uWordFar, uWordDone, uWordUndo;
${PLACE}
in vec2 v; out vec4 o;
${NOISE}
const vec3 LIGHT = vec3(.38, .53, .09);
float light(vec2 p, float lod) { return dot(textureLod(uPicture, p, lod).rgb, LIGHT); }
float soft(vec2 p, float lod) {
  lod = max(0., lod + uFine);
  vec2 e = exp2(lod) * .55 / vec2(textureSize(uPicture, 0));
  return .25 * (light(p + e, lod) + light(p - e, lod) + light(p + vec2(e.x, -e.y), lod) + light(p + vec2(-e.x, e.y), lod));
}

/**
 * One hand's worth of parallel strokes. Each has its own start, length, weight
 * and wobble. A stroke appears once the place is dark enough to want it, and it
 * grows from its start to its end as \`done\` goes from 0 to 1.
 */
float strokes(vec2 q, float angle, float gap, float len, float want, float seed, float px, float done) {
  if (want <= .001 || done <= .001) return 0.;
  vec2 t = vec2(cos(angle), sin(angle)), n = vec2(-t.y, t.x);
  float bend = (blob(q * .007 + seed) - .5) * gap * 3. + (blob(q * .04 + seed * 3.1) - .5) * gap * .5;
  float across = (dot(q, n) + bend) / gap, along = dot(q, t);
  float row = floor(across), a = along / len + hash(vec2(row, seed)) * 9.;
  float k = floor(a), u = a - k, r = hash(vec2(k * 1.31 + seed, row)), r2 = hash(vec2(row * 1.7, k + seed * 5.));
  float from = r * .16, to = 1. - .2 * r2;
  float reach = mix(from, to, smoothstep(0., 1., done * 1.6 - .6 * r2));
  float touch = smoothstep(from, from + .05, u) * (1. - smoothstep(reach - .14, reach + .001, u));
  float off = abs(fract(across) - .5 + (r - .5) * .3) * gap;
  float here = smoothstep(r * .8 - .12, r * .8 + .12, want);
  float w = (.46 + .42 * want + .16 * r2) * (.5 + .5 * touch);
  return here * touch * (1. - smoothstep(w - px * .5, w + px * .9, off)) * (.74 + .26 * r2);
}
// Four layers, from a light tone to a dark one. The hand turns with the thing it shades.
float hatch(vec2 q, float d, float tone, float px, float keep, vec3 go) {
  float at = d * 7. + (blob(q * .006) - .5) * 1.3, k = floor(at), turn = (hash(vec2(k, 4.)) - .5) * 1.5;
  float ink = strokes(q, -.72 + turn, 6.2, 70., smoothstep(.74, .40, tone) * keep, 1. + k, px, go.x) * .52;
  ink += strokes(q, -1.22 + turn, 5.2, 52., smoothstep(.50, .22, tone) * keep, 2. + k, px, go.y) * .58;
  ink += strokes(q, -.30 + turn, 4.4, 60., smoothstep(.32, .10, tone) * keep, 3. + k, px, go.z) * .62;
  ink += strokes(q, -.90 + turn, 3.0, 44., smoothstep(.17, .03, tone) * keep, 4. + k, px, go.z) * .75;
  return ink;
}
// Where something near meets something far the half-size drawing jumps, so look four times.
vec4 ground(vec2 at) {
  vec2 e = .5 / vec2(textureSize(uGround, 0));
  return .25 * (texture(uGround, at + e) + texture(uGround, at - e) + texture(uGround, at + vec2(e.x, -e.y)) + texture(uGround, at + vec2(-e.x, e.y)));
}

void main() {
  vec4 under = ground(vec2(v.x, 1. - v.y));
  vec2 straight = uCover.xy + v * uCover.zw, p = straight + under.xy, g = v * units();
  vec2 map = texture(uMap, p).rg;
  float body = map.r, d = map.g, far = 1. - d;
  // The glass has its colour or it has not. Half a glass of tea helps nobody.
  if (all(greaterThan(p, uGlass.xy)) && all(lessThan(p, uGlass.zw))) body *= uTea;
  // Strokes belong to the thing they are drawn on. They move with it, not with the page.
  vec2 q = p * vec2(uAspect, 1.) * uGrain;
  float px = uGrain * uCover.w / (uView.y * uDpr);
  vec2 outside = max(-p, p - 1.);
  float inside = step(max(outside.x, outside.y), 0.);

  vec3 k = textureLod(uPicture, p, max(0., uFine)).rgb;
  float L = dot(k, LIGHT), A = soft(p, 1.2), B = soft(p, 2.6), C = soft(p, 4.2);
  float haze = smoothstep(.62, 1., far), n = blob(q * .045), wide = blob(q * .009 + 3.);

  float order = .55 * blob(q * .004 + 7.) + .3 * far;
  float go = clamp(uDraw * 1.9 - order, 0., 1.);
  // The drawing ends before its own sheet does. A word that stands in it can be wider.
  vec2 at = uWalk.z < -.001 ? p : straight;
  vec4 rim = vec4(at, 1. - at) / uCover.zwzw * units().xyxy + uRim;
  float words = under.z, room = min(words, min(min(rim.x, rim.y), min(rim.z, rim.w)) * .01);
  float keep = clamp(room * 1.5 - .7 * wide - .1, 0., 1.) * inside;

  // Thin lines where the painter drew lines, and a heavier one where a dark shape begins.
  float line = smoothstep(.085, .20, (B - L) / (B + .10));
  line = max(line, smoothstep(.27, .36, (C - A) / (C + .12)) * .8) * mix(1., .42, haze);
  line *= smoothstep(n * .55, n * .55 + .2, go) * smoothstep(.42, .56, room + ((n - .5) * .8 + (wide - .5) * .5) * smoothstep(.1, .9, room)) * inside;

  float tone = mix(pow(clamp(B, 0., 1.), .60), 1., .72 * haze);
  float ink = hatch(q, d, tone, px, keep, vec3(smoothstep(.15, .6, go), smoothstep(.35, .8, go), smoothstep(.55, 1., go)));
  ink = mix(ink, 1.15, line);
  ink *= .88 + .2 * blob(q * .9);

  // A word can stand in the street. Whoever is nearer stands in front of it.
  float word = 0.;
  if (uWordAt > 0.) {
    vec2 at = (straight + base(straight) + slide(straight) * uWordFar - uWordBox.xy) / uWordBox.zw;
    vec2 room2 = min(at, 1. - at);
    if (min(room2.x, room2.y) > 0.) {
      word = textureLod(uWord, at, log2(max(1., uCover.z / uWordBox.z * float(textureSize(uWord, 0).x) / (uView.x * uDpr)))).r;
      // It stands back wherever there is something to read.
      word = smoothstep(.35, .65, word) * smoothstep(.02, .16, words) * (1. - smoothstep(uWordFar - .02, uWordFar + .015, d) * inside) * (1. - smoothstep(.35, .65, body) * inside);
      float hand = at.x * .82 + .18 * at.y + (n - .5) * .06;
      float done = clamp((uWordDone * 1.24 - hand) / .2, 0., 1.) * (1. - clamp((uWordUndo * 1.24 - hand) / .2, 0., 1.));
      float full = smoothstep(.72, 1., done);
      float laid = mix(strokes(q, -.9, 5.4, 84., 1., 9., px, done) , 1., full);
      word *= laid;
      ink = mix(ink, 1. + .2 * strokes(q, -.9, 3.2, 120., 1., 9., px, 1.), word);
    }
  }
  vec3 page = uPaper * exp(log(uPen) * ink * .95);

  // The same ink, thinned with water, for the shadows.
  float wash = smoothstep(.62, .12, mix(C, B, .5)) * (1. - .8 * haze) * (.82 + .36 * blob(q * .011 + 5.)) * smoothstep(.45, .9, go) * smoothstep(.3, .9, keep);
  wash = floor(wash * 3. + .5 * blob(q * .03)) / 3. * .5 + wash * .5;
  page = mix(page, page * vec3(.70, .785, 1.), wash * (1. - word) * inside);

  // What the painter's own colours look like in the morning.
  vec3 hue = mix(vec3(dot(k, vec3(.2126, .7152, .0722))), k, .86) * vec3(.975, 1., 1.055);
  hue = pow(clamp(hue, 0., 1.), vec3(.80));
  hue = mix(hue, hue * hue * (3. - 2. * hue), .35);

  // A voice lays colour on the street around whoever is speaking, stroke by stroke.
  // What has been learnt here stays. It spreads from whoever taught it.
  float spread = uFill <= 0. ? 0. : smoothstep(0., 1., (uFill * 1900. - 100. - length((g - uFace) * vec2(.8, 1.)) + (wide - .5) * 420. + (n - .5) * 90.) / 200.);
  float want = max(under.w, spread) * inside * (1. - word) * smoothstep(.12, 1.05, room + (wide - .5) * .3);
  if (want > .004) {
    float laid = smoothstep(.52, .72, want + (n - .5) * .3);
    laid = max(laid, strokes(q, -.62, 13., 150., smoothstep(.08, .55, want), 21., px, 1.));
    laid = max(laid, strokes(q, -1.02, 11., 120., smoothstep(.22, .7, want), 22., px, 1.));
    page = mix(page, hue, laid * smoothstep(.0, .3, go));
  }
  // The person is never only ink. Their colour runs out from the face.
  float reached = 1.;
  if (uBody < .999) {
    float near = (uBody * 1700. - 260. - length(g - uFace) + (wide - .5) * 260.) / 260.;
    reached = max(smoothstep(.62, .82, near + (n - .5) * .3), max(strokes(q, -.62, 11., 130., smoothstep(0., .55, near), 31., px, 1.), strokes(q, -1.02, 9., 100., smoothstep(.2, .75, near), 32., px, 1.)));
  }
  // Words come first. Whoever stands where somebody is reading gives way too.
  reached *= smoothstep(.02, .42, room + (n - .5) * .3 + (wide - .5) * .25);
  page = mix(page, hue, smoothstep(.3, .7, body) * reached * inside);
  o = vec4(uOver > .5 ? page / uPaper : page, 1.);
}`

/** Colour that was laid on the street. New strokes go on top and all of it slowly dries out. */
export const BRUSH = `#version 300 es
precision highp float;
uniform vec4 uLine[6]; uniform vec2 uWidth[6]; uniform float uLines, uDry; uniform vec2 uView;
in vec2 v; out vec4 o;
void main() {
  if (uDry > 0.) { o = vec4(uDry); return; }
  vec2 g = v * vec2(uView.x / uView.y, 1.) * 1000.; float most = 0.;
  for (int i = 0; i < int(uLines); i++) {
    vec2 a = uLine[i].xy, b = uLine[i].zw - a, c = g - a;
    float along = clamp(dot(c, b) / max(dot(b, b), 1e-3), 0., 1.);
    most = max(most, uWidth[i].y * smoothstep(uWidth[i].x, uWidth[i].x * .25, length(c - b * along)));
  }
  o = vec4(most);
}`
