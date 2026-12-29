import{D as e,E as t,J as n,O as r,bt as i,ct as a,ft as o,gt as s,i as c,lt as l,mt as u,ot as d,pt as f,q as p,st as m,ut as h,vt as g,xt as _,yt as v}from"./index-BW5z6tK2.js";var y=`#version 300 es
in vec2 at; out vec2 v;
void main() { v = vec2(at.x * .5 + .5, .5 - at.y * .5); gl_Position = vec4(at, 0., 1.); }`,b=`#version 300 es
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
}`,x=`
uniform vec4 uCover; uniform vec3 uWalk; uniform vec2 uView, uCamera; uniform float uFocus;
vec2 units() { return vec2(uView.x / uView.y, 1.) * 1000.; }
vec2 onward(vec2 p) { return (uWalk.xy - p) * uWalk.z; }
vec2 slide(vec2 p) { return uCamera * uCover.zw + onward(p); }
vec2 base(vec2 p) { return onward(p) * ${m.toFixed(2)} - uCamera * uCover.zw * uFocus; }
`,S=`#version 300 es
precision highp float;
uniform sampler2D uMap, uColour;
uniform vec4 uClear[24]; uniform float uClears, uColoured;
${x}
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
}`,C=`#version 300 es
precision highp float;
uniform sampler2D uPicture, uMap, uGround, uWord;
uniform vec3 uPaper, uPen; uniform vec4 uWordBox, uGlass, uRim;
uniform vec2 uFace;
uniform float uAspect, uDpr, uGrain, uFine, uOver, uDraw, uBody, uFill, uTea, uWordAt, uWordFar, uWordDone, uWordUndo;
${x}
in vec2 v; out vec4 o;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float blob(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }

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
}`,w=`#version 300 es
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
}`,T={chai:[`idle`,`listening`],auto:[`idle`,`listening`,`wrong`],pharmacy:[`idle`],lab:[`idle`],pocket:[`idle`]},E=(e,t,n)=>`scenes/${e}/film-${t}-${n}.mp4`,D=T,O=new Map,k;function A(e){e.pause(),e.removeAttribute(`src`),e.load()}var j=()=>!!navigator.connection?.saveData;function M(e,t,n){if(!D[e].includes(t)||j())return null;k??=function(){if(innerWidth<=820)return!1;let e=navigator;return/2g|3g/.test(e.connection?.effectiveType??``)||(e.hardwareConcurrency??8)<4||(e.deviceMemory??8)<4?!1:innerHeight*devicePixelRatio>860}();let r=[e,t,n].join(`-`),i=O.get(r);return i||(i=document.createElement(`video`),Object.assign(i,{muted:!0,loop:!0,playsInline:!0,preload:`auto`,disablePictureInPicture:!0}),i.src=`./`+E(e,t,n===`desktop`&&k?`desktop-1440`:n),O.set(r,i)),i}function N(e){for(let t of O.values())e.has(t)&&!document.hidden?t.paused&&t.play().catch(()=>{}):t.paused||t.pause()}function P(e,t){for(let[n,r]of O)n.startsWith(e+`-`)&&n.endsWith(`-`+t)&&(A(r),O.delete(n))}var F=`button, input, textarea, select, img, svg, canvas, [role="img"]`,I=({scene:e,form:t})=>e+`-`+t,L=e=>e!==null&&e.videoWidth>0&&e.readyState>=2,R=e=>[1,3,5].map(t=>parseInt(e.slice(t,t+2),16)/255),z=R(c.paper),B=R(c.pen),V=.62,H=.12,U=(e,t,n)=>Math.abs(t-e)<=n?t:e+Math.sign(t-e)*n,W=class{canvas=document.createElement(`canvas`);gl;programs;uniforms=new Map;quad;films;loaded=[``,``];lay;colour;letters;host=null;plates=new Map;layers=new Map;on=null;busy=!1;single=null;stands=null;along=0;aim=0;deep=[];feeling=null;seen=!1;last=0;drawn=0;time=Math.random()*40;camera=[0,0];eye=[0,0];speed=0;pale=0;paleAim=0;voice=0;wet=0;dry=0;gazing=null;gazed=[.5,.5,.3];closeness=0;word={text:``,frame:null,done:0,undo:0,ratio:1,busy:!1};rooms=new Map;counted=0;held=!1;scale=1;strikes=0;beats=[];warm=0;livelyUntil=0;retired=!1;resizer;onTooHeavy=()=>{};constructor(){let e=location.search.includes(`renderer=lens`),t=this.canvas.getContext(`webgl2`,{alpha:!1,antialias:!1,depth:!1,stencil:!1,powerPreference:`high-performance`,failIfMajorPerformanceCaveat:!e});if(!t)throw Error(`No fast WebGL2 on this device`);let n=t.getExtension(`WEBGL_debug_renderer_info`),r=[t.getParameter(t.RENDERER),n&&t.getParameter(n.UNMASKED_RENDERER_WEBGL)].join(` `);if(o(r)&&!e)throw t.getExtension(`WEBGL_lose_context`)?.loseContext(),Error(`No graphics card behind WebGL2`);if(!t.getExtension(`EXT_color_buffer_float`)&&!t.getExtension(`EXT_color_buffer_half_float`))throw Error(`Cannot draw distances on this device`);this.gl=t,this.canvas.className=`stage-lens`,this.canvas.setAttribute(`aria-hidden`,`true`),this.programs={unpack:this.program(b),ground:this.program(S),page:this.program(C),brush:this.program(w)},this.quad=t.createVertexArray(),t.bindVertexArray(this.quad),t.bindBuffer(t.ARRAY_BUFFER,t.createBuffer()),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0),this.films=[this.texture(),this.texture()],this.letters=this.texture(!0),this.lay=this.sheet(),this.colour=this.sheet(),this.resizer=new ResizeObserver(()=>{this.fit(),this.redraw()}),this.canvas.addEventListener(`webglcontextlost`,e=>{e.preventDefault(),this.retire()}),document.addEventListener(`visibilitychange`,()=>this.wake());let i=scrollY;window.addEventListener(`scroll`,()=>{let e=scrollY-i;i=scrollY,e&&this.moved(e)},{passive:!0}),window.addEventListener(`pointermove`,e=>{e.pointerType!==`touch`&&this.look(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1)},{passive:!0}),document.documentElement.addEventListener(`pointerleave`,()=>this.look(0,0))}look(e,t){this.eye=[e,t],this.lively(1500)}lively(e){this.livelyUntil=Math.max(this.livelyUntil,performance.now()+e)}fade(e){this.paleAim=e,this.redraw()}get showing(){return this.host&&this.on&&this.on.draw>.5?this.on.plate.key:``}under(e,t){if(!this.showing)return null;let n=this.canvas.getBoundingClientRect(),[r,i,a,o]=this.on.cover;return[r+(e-n.left)/n.width*a,i+(t-n.top)/n.height*o]}spot(e){if(!this.showing)return null;let t=this.canvas.getBoundingClientRect(),[n,r,i,a]=this.on.cover;return[t.left+(e[0]-n)/i*t.width,t.top+(e[1]-r)/a*t.height]}moved(e){this.speed=Math.max(-90,Math.min(90,e)),this.camera[1]=Math.max(-2.2,Math.min(2.2,this.camera[1]+this.speed*.008)),this.lively(900),this.redraw()}gaze(e){this.gazing=e,e&&(this.gazed=e),this.lively(3e3),this.redraw()}feel(e,t){this.feeling={scene:e,mood:t},this.lively(600)}hold(e){this.held=e,e&&N(new Set),this.wake(),this.redraw()}attach(e){this.retired||this.host===e||(this.host=e,e.append(this.canvas),this.resizer.disconnect(),this.resizer.observe(e),this.fit(),this.wake())}release(e){e===this.host&&this.leave()}leave(){this.host=null,document.documentElement.removeAttribute(`data-street`),this.wake(),N(new Set),this.resizer.disconnect(),this.canvas.remove()}show(e){this.single=e,e&&this.plate(e),this.lively(1200),this.redraw()}route(e){this.stands=e?.length?e:null,this.lively(1200),this.redraw()}go(e,t){this.deep=t,Math.abs(e-this.aim)<1e-5&&this.stands||(this.aim=e,Math.abs(e-this.along)>1.6&&(this.along=e),this.lively(1200),this.redraw())}plate(e){let t=I(e),{scene:n,form:r}=e,i=this.plates.get(t);if(!i){let e={key:t,scene:n,form:r,points:a[n][r],still:null,other:null,mix:0,picture:this.sheet(!0),map:this.sheet(),stamp:``,used:0};i=e,this.plates.set(t,i),(e=>fetch(e).then(t=>t.ok?t.blob():Promise.reject(Error(e+` `+t.status))).then(e=>createImageBitmap(e)).catch(async()=>{let t=new Image;return t.src=e,await t.decode(),t}))(s(n,r)).then(n=>{if(this.plates.get(t)!==e||e.stamp)return void(n instanceof HTMLImageElement||n.close());e.still=n,this.lively(200),this.redraw()}).catch(()=>{}),this.tidy()}return i.used=performance.now(),i}tidy(){for(;this.plates.size>5;){let e=[...this.plates.values()].filter(e=>!this.layers.has(e.key)).sort((e,t)=>e.used-t.used)[0];if(!e)return;for(let{texture:t,buffer:n}of[e.picture,e.map])this.gl.deleteTexture(t),this.gl.deleteFramebuffer(n);this.plates.delete(e.key),P(e.scene,e.form)}}get running(){return!this.held&&!document.hidden&&!!this.host&&!this.retired}wake(){t(`draw`,this.tick),this.last=this.warm=this.beats.length=0,this.running?e(`draw`,this.tick):N(new Set)}redraw(){this.running||e(`draw`,this.still)}still=()=>{this.running||this.draw(0)};tick=t=>{if(this.last&&this.pace((t-this.last)/1e3),this.last=t,!this.running)return;e(`draw`,this.tick);let n=t<this.livelyUntil||this.voice>.02||this.wet>0||Math.abs(this.aim-this.along)>5e-4||this.busy,r=this.drawn?(t-this.drawn)/1e3:1/60;!n&&r<.013||(this.drawn=t,this.draw(Math.min(.1,r)))};pace(e){if(++this.warm<3||(this.beats.push(e),this.beats.length<3||this.beats.reduce((e,t)=>e+t,0)<.7))return;let t=this.beats.sort((e,t)=>e-t)[this.beats.length>>1];this.beats=[];let n=g(this.scale,t);if(n&&(this.strikes=0),n!==this.scale){if(n)this.scale=n;else if(!function(){if(k===!1)return!1;k=!1;for(let[e,t]of O)t.src.endsWith(`-1440.mp4`)&&(A(t),O.delete(e));return!0}()&&++this.strikes>3)return this.retire();else this.scale=Math.min(this.scale,.56);this.warm=0,this.fit()}}retire(){this.retired=!0,this.leave(),this.onTooHeavy()}fit(){if(!this.host)return;let{clientWidth:e,clientHeight:t}=this.host;if(!e||!t)return;let n=Math.min(Math.min(devicePixelRatio||1,2)*this.scale,2560/e,1600/t),r=Math.round(e*n),i=Math.round(t*n);(this.canvas.width!==r||this.canvas.height!==i)&&(this.canvas.width=r,this.canvas.height=i)}wanted(e){let{stands:t,single:n}=this,r={draw:1,body:1,walked:0};if(!t)return n&&{layers:[{a:n,b:n,t:0,...r,colour:n.colour??0}],word:n.frame.word===null?``:n.word??``,at:n.frame};let i=Math.max(0,Math.min(t.length-1,this.along)),a=Math.floor(i),o=e?Math.round(i-a):i-a,s=t[a],c=t[a+1]??s,l=o<.5?s:c,u={word:l.frame.word===null?``:(o<.34?s.word:o>.66?c.word:``)??``,at:l.frame},d=e?0:H*(this.deep[a]??0),f=v(0,1,o);if(I(s)===I(c))return{layers:[{a:s,b:c,t:f,...r,walked:d*(1-f)+H*Math.sin(Math.PI*o),colour:l.colour??0}],...u};let p={a:s,b:s,t:0,draw:1-v(.24,.74,o),body:1-v(.06,.42,o),walked:d+(V-d)*Math.min(1,o/.74)**1.6,colour:s.colour??0},m={a:c,b:c,t:0,draw:v(.26,.78,o),body:v(.6,1,o),walked:-.5*Math.min(1,(1-o)/.74)**1.6,colour:c.colour??0};return{layers:o<.5?[m,p]:[p,m],...u}}draw(e){let{gl:t,host:r,layers:i}=this;if(!r||t.isContextLost())return;let a=r.clientWidth,o=r.clientHeight;if(!a||!o)return;this.time+=e;let s=!e,c={width:a,height:o};this.along=s||Math.abs(this.aim-this.along)<4e-4?this.aim:f(this.along,this.aim,8,e);let l=this.wanted(s),p=new Set(i.keys()),m=new Set;this.pale=s?this.paleAim:f(this.pale,this.paleAim,this.paleAim>this.pale?26:9,e),this.closeness=s?+!!this.gazing:f(this.closeness,+!!this.gazing,2.4,e),this.busy=!1,this.on=null;for(let t of l?.layers??[]){let n=this.plate(t.a),r=i.get(n.key);if(!r){if(!t.draw||!this.feed(n,e,m))continue;r={plate:n,cover:[0,0,1,1],walked:0,way:s||this.seen||t.draw<1?0:-.4,draw:this.seen||s?t.draw:0,body:this.seen||s?t.body:0,fill:t.colour,tea:1,seconds:this.stands&&t.draw<1?1:2},this.seen=!1,i.set(n.key,r)}else if(!this.feed(n,e,m))continue;p.delete(n.key),this.on=r,r.draw=s?t.draw:U(r.draw,t.draw,e/(t.draw>r.draw?r.seconds:.5)),r.body=s?t.body:U(r.body,Math.min(t.body,v(.45,.95,r.draw)),e/(r.body<t.body?.8:.4)),r.fill=s?t.colour:f(r.fill,t.colour,1.3,e),Math.abs(r.draw-t.draw)+Math.abs(r.body-t.body)+Math.abs(r.fill-t.colour)>.004&&(this.busy=!0),r.way=s?0:f(r.way,0,1.7,e),r.way<-.004&&(this.busy=!0),r.walked=t.walked+r.way;let a=u(h(c,n.picture,t.a.frame),h(c,n.picture,t.b.frame),t.t);if(this.closeness>.001){let{size:e,point:r,at:i}=t.b.frame,[o,s]=this.gazed,l=h(c,n.picture,d()?{size:e*1.38,point:this.gazed,at:[.67,.47]}:{size:e*1.12,point:[o,Math.min(r[1],s-.12)],at:[.5,i[1]]});l[0]=Math.max(d()?-1:0,Math.min(1-l[2],l[0])),a=u(a,l,v(0,1,this.closeness))}r.cover=a}for(let t of p){let n=i.get(t);n.draw=s?0:U(n.draw,0,e/.7),n.walked=f(n.walked,V,2.4,e),n.body=Math.min(n.body,v(.35,1,n.draw)),n.draw<=.01||!this.feed(n.plate,e,m)?i.delete(t):this.busy=!0}e&&N(m);let g=[...i.values()].filter(e=>e.draw>0).sort((e,t)=>(e===this.on?9:e.draw)-(t===this.on?9:t.draw)).slice(-2),{on:_}=this;if(_&&this.stands&&!this.busy)for(let e of[Math.floor(this.along)+1,Math.ceil(this.along)-1]){let t=this.stands[e]&&this.plate(this.stands[e]);if(t&&!t.stamp&&t.still&&performance.now()>this.livelyUntil){this.feed(t,0,new Set);break}}let y=s?[0,0]:[Math.sin(this.time*.23)*.3+Math.sin(this.time*.11+1)*.18,Math.cos(this.time*.19)*.26];this.camera[0]=s?0:f(this.camera[0],this.eye[0]+y[0],3.2,e),this.camera[1]=s?0:f(this.camera[1],this.eye[1]*.75+y[1],3.2,e),this.speed=s?0:f(this.speed,0,9,e);let b=n();if(this.voice=s?0:f(this.voice,b,b>this.voice?22:5,e),!g.length)return this.blank();document.documentElement.setAttribute(`data-street`,``),this.spell(_?l.word:``,l?.at??null,e,s),t.disable(t.BLEND),t.bindVertexArray(this.quad),_&&this.crayon(_,a,o,e);let x=this.blanks(o,e);for(let t of g)this.paint(t,x,a,o,t!==g[0],e);t.bindVertexArray(null)}blank(){let{gl:e}=this;e.bindFramebuffer(e.FRAMEBUFFER,null),e.clearColor(z[0],z[1],z[2],1),e.clear(e.COLOR_BUFFER_BIT)}crayon({plate:e,cover:t},n,r,i){let{gl:a,colour:o}=this,s=n>r?1:.6,c=Math.ceil(n/4),l=Math.ceil(r/4);(o.width!==c||o.height!==l)&&(this.size(o,c,l,a.R8,a.RED,a.UNSIGNED_BYTE),a.clearColor(0,0,0,1),a.clear(a.COLOR_BUFFER_BIT),this.wet=0);let u=[],d=(e,i,a)=>{let[o,c,l,d]=t,f=(e[0]-o)/l*n/r*1e3,p=(e[1]-c)/d*1e3;u.push([f,p,f,p,i*s,a])};if(this.voice>.03&&d(p()>0?e.points.near:e.points.face,110+240*this.voice,.5+.5*Math.min(1,this.voice*2)),this.closeness>.05&&d(this.gazed,340*this.closeness,this.closeness),!u.length&&this.wet<=0)return;let{brush:f}=this.programs;a.useProgram(f),a.bindFramebuffer(a.FRAMEBUFFER,o.buffer),a.viewport(0,0,c,l),a.enable(a.BLEND),a.blendFunc(a.ONE,a.ONE),this.dry+=i?i*255/2.1:255;let m=Math.floor(this.dry);m>0&&(this.dry-=m,this.wet-=m/255,a.blendEquation(a.FUNC_REVERSE_SUBTRACT),this.set(f,`uDry`,m/255),a.drawArrays(a.TRIANGLES,0,3)),u.length&&(this.wet=1.05,a.blendEquation(a.MAX),this.set(f,`uDry`,0),this.set(f,`uLines`,u.length),this.set(f,`uView`,n,r),a.uniform4fv(this.where(f,`uLine[0]`),u.flatMap(e=>e.slice(0,4))),a.uniform2fv(this.where(f,`uWidth[0]`),u.flatMap(e=>e.slice(4))),a.drawArrays(a.TRIANGLES,0,3)),a.blendEquation(a.FUNC_ADD),a.disable(a.BLEND)}blanks(e,t){let n=performance.now();n-this.counted>250&&(this.counted=n,this.count());let r=this.canvas.getBoundingClientRect(),i=1e3/e,a=[],o=r.width*.085,s=Math.max(0,this.speed)*2.5,c=Math.max(0,-this.speed)*2.5;for(let e of this.rooms.values()){let n=e.words.getBoundingClientRect(),{pad:l,aim:u}=e;if(!n.width||!n.height||n.bottom<r.top-120||n.top>r.bottom+120||n.right<r.left||n.left>r.right){e.inset=u;continue}e.inset=t?e.inset.map((e,n)=>f(e,u[n],6,t)):u;let[d,p,m,h]=e.inset,g=n.top+p-r.top-l-s,[_,v,y]=e.hem?[-900,-900,-900]:[n.left+d-r.left-l,r.right-n.right+m-l,r.bottom-n.bottom+h-l-c];if(a.push((_<o?-900:_)*i,(g<70?-900:g)*i,(r.width-(v<o?-900:v))*i,(r.height-(y<70?-900:y))*i),a.length===96)break}return a}count(){let e=this.rooms,t=innerHeight,n=document.createRange();this.rooms=new Map;let r=!d()&&!this.stands;for(let i of document.querySelectorAll(`[data-clear]`)){let a=!i.closest(`header`)&&(r||!d()&&i.matches(`.caption-track, .order-caption`));i.closest(`header`)||(r=!1);let o=i.getBoundingClientRect();if(!o.width||o.bottom<-t*.4||o.top>t*1.4)continue;let s=Number(i.dataset.clear)||0,c=[...i.childNodes].some(e=>e.nodeType===Node.TEXT_NODE&&e.nodeValue?.trim())||i.matches(`button, a, input, header`);for(let t of c?[i]:[...i.children]){if(t!==i&&t.dataset.clear)continue;let r=t.getBoundingClientRect();if(!r.width||!r.height)continue;let o=1e9,c=1e9,l=-1e9,u=-1e9;i.matches(`header`)&&(o=r.left,c=r.top,l=r.right,u=r.bottom);let d=document.createTreeWalker(t,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);for(let e=d.currentNode;e;e=d.nextNode()){let t=e instanceof Element?e:null;if((t?!t.matches(F):!e.nodeValue?.trim())||!(t??e.parentElement)?.checkVisibility?.({visibilityProperty:!0,opacityProperty:!0})&&`checkVisibility`in Element.prototype)continue;n.selectNode(e);let r=t?t.getBoundingClientRect():n.getBoundingClientRect();r.width&&r.height&&(o=Math.min(o,r.left),c=Math.min(c,r.top),l=Math.max(l,r.right),u=Math.max(u,r.bottom))}if(l<o)continue;let f=[Math.max(0,o-r.left),Math.max(0,c-r.top),Math.max(0,r.right-l),Math.max(0,r.bottom-u)];this.rooms.set(t,{words:t,pad:s,aim:f,inset:e.get(t)?.inset??f,hem:a})}}}paint(e,t,n,r,a,o){let{gl:s,lay:c}=this,{ground:u,page:d}=this.programs,p=n/r*1e3,{plate:m,walked:g}=e,[_,y,b,x]=e.cover,{reach:S=1,near:C,face:w,ahead:T,glass:E=[0,0,0,0]}=m.points,D=this.canvas.width,O=this.canvas.height,k=e=>{this.set(e,`uCover`,_,y,b,x),this.set(e,`uView`,n,r),this.set(e,`uCamera`,this.camera[0]*.032*S,this.camera[1]*.022*S),this.set(e,`uFocus`,C[2]*.3+w[2]*.7),this.set(e,`uWalk`,T[0],T[1],g)};(c.width!==D+1>>1||c.height!==O+1>>1)&&this.size(c,D+1>>1,O+1>>1,s.RGBA16F,s.RGBA,s.HALF_FLOAT),s.disable(s.BLEND),this.bind(u,{uMap:m.map.texture,uColour:this.colour.texture}),k(u);let A=e=>Math.max(0,e)*6*v(-.12,0,g),j=[A(_/b*p),A(y/x*1e3),A((1-_-b)/b*p),A((1-y-x)/x*1e3)];this.set(u,`uClears`,t.length/4),this.set(u,`uColoured`,+(this.wet>0&&e===this.on)),t.length&&s.uniform4fv(this.where(u,`uClear[0]`),t),s.bindFramebuffer(s.FRAMEBUFFER,c.buffer),s.viewport(0,0,c.width,c.height),s.drawArrays(s.TRIANGLES,0,3);let[M,N,P,F]=[(E[0]-_)/b*p,(E[1]-y)/x*1e3,(E[2]-_)/b*p,(E[3]-y)/x*1e3],I=1;for(let e=0;e<t.length;e+=4)M<t[e+2]+45&&P>t[e]-45&&N<t[e+3]+45&&F>t[e+1]-45&&(I=0);e.tea=o?f(e.tea,I,7,o):I,this.bind(d,{uPicture:m.picture.texture,uMap:m.map.texture,uGround:c.texture,uWord:this.letters}),k(d),this.set(d,`uRim`,...j);let{picture:L}=m;this.set(d,`uAspect`,L.width/L.height),this.set(d,`uDpr`,D/n),this.set(d,`uGrain`,n>r?1e3:660),this.set(d,`uFine`,Math.max(Math.log2(L.height/1512),Math.log2(b*L.width/D)-.7)),this.set(d,`uPaper`,z[0],z[1],z[2]),this.set(d,`uPen`,B[0],B[1],B[2]),this.set(d,`uGlass`,E[0]-.012,E[1]-.012,E[2]+.012,E[3]+.012),this.set(d,`uTea`,e.tea),this.set(d,`uDraw`,e.draw*(1-this.pale)),this.set(d,`uBody`,e.body*(1-this.pale)),this.set(d,`uFill`,e.fill),this.set(d,`uOver`,+!!a);let R=i(w,T,g);this.set(d,`uFace`,(R[0]-_)/b*p,(R[1]-y)/x*1e3);let{word:V}=this,H=e===this.on&&V.frame&&V.text&&V.done>0&&V.undo<1;if(this.set(d,`uWordAt`,+!!H),H){let e={width:n,height:r},[t,i,a,o]=l(e,h(e,L,V.frame),V.ratio,V.frame.word??void 0);this.set(d,`uWordBox`,t,i,a,o),this.set(d,`uWordFar`,w[2]+.1),this.set(d,`uWordDone`,V.done),this.set(d,`uWordUndo`,V.undo)}a&&(s.enable(s.BLEND),s.blendFunc(s.DST_COLOR,s.ZERO)),s.bindFramebuffer(s.FRAMEBUFFER,null),s.viewport(0,0,D,O),s.drawArrays(s.TRIANGLES,0,3),s.disable(s.BLEND)}spell(e,t,n,i){let{word:a}=this;if(a.busy)return;if(a.text===e){a.undo>0&&(a.undo=0,a.done=0),a.frame=t,a.text&&(a.done=i?1:Math.min(1,a.done+(this.on&&this.on.draw>.5?n/1.15:0)));return}if(a.text){if(a.undo=i?1:Math.min(1,a.undo+n/.5),a.undo>=1)a.text=``;else return}if(!e)return;a.busy=!0;let o=`700 400px "${Object.values(r).includes(e)?`Anek Sign`:`Anek Street`}"`;document.fonts.load(o,e).then(()=>{let n=document.createElement(`canvas`),r=n.getContext(`2d`,{alpha:!1});r.font=o;let{actualBoundingBoxAscent:i,actualBoundingBoxDescent:s,actualBoundingBoxLeft:c,actualBoundingBoxRight:l}=r.measureText(e),u=c+l,d=i+s,f=Math.min(2e3/u,1e3/d);n.width=Math.ceil(u*f)+48,n.height=Math.ceil(d*f)+48,r.fillRect(0,0,n.width,n.height),r.font=o,r.fillStyle=`white`,r.setTransform(f,0,0,f,24,24),r.fillText(e,c,i);let{gl:p}=this;p.bindTexture(p.TEXTURE_2D,this.letters),p.texImage2D(p.TEXTURE_2D,0,p.RGBA,p.RGBA,p.UNSIGNED_BYTE,n),p.generateMipmap(p.TEXTURE_2D),Object.assign(a,{text:e,frame:t,ratio:n.width/n.height,done:0,undo:0})}).catch(()=>{}).finally(()=>{a.busy=!1,this.lively(2e3),this.redraw()})}feed(e,t,n){let{scene:r,form:i}=e,a=M(r,`idle`,i),o=L(a)?a:e.still;if(n.add(a).add(e.other),!o)return e.stamp!==``;let s=this.feeling?.scene===r?((e,t)=>D[e].includes(t)?t:t===`speaking`&&D[e].includes(`listening`)?`listening`:`idle`)(r,this.feeling.mood):`idle`,c=s===`idle`?null:M(r,s,i);e.other!==c&&e.mix===0&&(e.other=c,c&&(c.currentTime=0));let l=L(e.other)?e.other:null,u=l&&l===c?1:0;e.mix=t?f(e.mix,u,9,t):u,e.mix<.003&&!u&&(e.mix=0),e.mix>.997&&(e.mix=1),n.add(e.other);let{gl:d}=this,p=t=>t instanceof HTMLVideoElement?t.src+t.currentTime:e.key,m=[e.mix<1&&p(o),e.mix>0&&l&&p(l),e.mix].join();if(e.stamp===m)return!0;e.stamp=m;let h=(e,t)=>{let n=p(t);this.loaded[e]!==n&&(this.loaded[e]=n,d.bindTexture(d.TEXTURE_2D,this.films[e]),d.texImage2D(d.TEXTURE_2D,0,d.RGBA,d.RGBA,d.UNSIGNED_BYTE,t))},{width:g,height:_}=o instanceof HTMLVideoElement?{width:o.videoWidth,height:o.videoHeight}:o,v=Math.round(_*2/3);(e.mix<1||!l)&&h(0,o),e.mix>0&&l&&h(1,l),(e.picture.width!==g||e.picture.height!==v)&&(this.size(e.picture,g,v,d.RGBA8,d.RGBA,d.UNSIGNED_BYTE),this.size(e.map,g>>1,v>>1,d.RGBA8,d.RGBA,d.UNSIGNED_BYTE));let{unpack:y}=this.programs,b=e.mix===1&&l;d.disable(d.BLEND),d.bindVertexArray(this.quad),this.bind(y,{uFilm:this.films[+!!b],uNext:this.films[1]}),this.set(y,`uMix`,b?0:e.mix);for(let[t,n]of[e.picture,e.map].entries())d.bindFramebuffer(d.FRAMEBUFFER,n.buffer),d.viewport(0,0,n.width,n.height),this.set(y,`uSize`,n.width,n.height),this.set(y,`uMaps`,t),d.drawArrays(d.TRIANGLES,0,3);return d.bindFramebuffer(d.FRAMEBUFFER,null),d.bindTexture(d.TEXTURE_2D,e.picture.texture),d.generateMipmap(d.TEXTURE_2D),e.still&&!(e.still instanceof HTMLImageElement)&&e.still.close(),e.still=null,!0}bind(e,t){let{gl:n}=this;n.useProgram(e),Object.entries(t).forEach(([t,r],i)=>{n.activeTexture(n.TEXTURE0+i),n.bindTexture(n.TEXTURE_2D,r),n.uniform1i(this.where(e,t),i)}),n.activeTexture(n.TEXTURE0)}where(e,t){let n=this.uniforms.get(e);return n.has(t)||n.set(t,this.gl.getUniformLocation(e,t)),n.get(t)}set(e,t,...n){let r=this.where(e,t);n.length===1?this.gl.uniform1f(r,n[0]):n.length===2?this.gl.uniform2f(r,n[0],n[1]):n.length===3?this.gl.uniform3f(r,n[0],n[1],n[2]):this.gl.uniform4f(r,n[0],n[1],n[2],n[3])}program(e){let{gl:t}=this,n=t.createProgram();for(let[r,i]of[[t.VERTEX_SHADER,y],[t.FRAGMENT_SHADER,e]]){let e=t.createShader(r);if(t.shaderSource(e,i),t.compileShader(e),!t.getShaderParameter(e,t.COMPILE_STATUS))throw Error(`Lens: `+t.getShaderInfoLog(e));t.attachShader(n,e)}if(t.bindAttribLocation(n,0,`at`),t.linkProgram(n),!t.getProgramParameter(n,t.LINK_STATUS))throw Error(`Lens: `+t.getProgramInfoLog(n));return this.uniforms.set(n,new Map),n}texture(e=!1){let{gl:t}=this,n=t.createTexture();return t.bindTexture(t.TEXTURE_2D,n),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,1,1,0,t.RGBA,t.UNSIGNED_BYTE,new Uint8Array([0,0,0,255])),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,e?t.LINEAR_MIPMAP_LINEAR:t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),n}sheet(e=!1){return{texture:this.texture(e),buffer:this.gl.createFramebuffer(),width:0,height:0}}size(e,t,n,r,i,a){let{gl:o}=this;e.width=t,e.height=n,o.bindTexture(o.TEXTURE_2D,e.texture),o.texImage2D(o.TEXTURE_2D,0,r,t,n,0,i,a,null),o.bindFramebuffer(o.FRAMEBUFFER,e.buffer),o.framebufferTexture2D(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0,o.TEXTURE_2D,e.texture,0)}},G;function K(){if(G===void 0){try{G=new W}catch{G=null}G&&_(G)}return G?.retired?null:G}export{K as getLens};