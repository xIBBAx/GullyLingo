import{H as e,at as t,nt as n,ot as r,q as i,rt as a,st as o,ut as s}from"./index-CfYFDElM.js";var c=`#version 300 es
in vec2 at; out vec2 v;
void main() { v = vec2(at.x * .5 + .5, .5 - at.y * .5); gl_Position = vec4(at, 0., 1.); }`,l=`#version 300 es
precision highp float;
uniform sampler2D uPicture, uReaction, uDepth;
uniform vec4 uCover;
uniform vec2 uCamera, uView, uCentre;
uniform float uMix, uFocus, uAperture, uZoom, uTime, uTexels;
in vec2 v;

float depth(vec2 p) { return texture(uDepth, p).r; }
vec3 picture(vec2 p, float lod) {
  vec3 a = textureLod(uPicture, p, lod).rgb;
  return uMix > .002 ? mix(a, textureLod(uReaction, p, lod).rgb, uMix) : a;
}
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec2 straight() { return uCover.xy + ((v - .5) / uZoom + uCentre) * uCover.zw; }
float softness(float d) { return max(0., abs(d - uFocus) - .05) * uAperture; }
`,u=l+`
layout(location = 0) out vec2 oSlide;
layout(location = 1) out vec4 oSoft;

// Walk a ray from the near side until it meets the painting's surface.
vec2 march(vec2 p, vec2 shift, out float d) {
  const int STEPS = 14;
  float dz = 1. / float(STEPS), z = 1.;
  vec2 q = p;
  for (int i = 0; i < STEPS; i++) { q = p + shift * (z - uFocus); d = depth(q); if (d >= z) break; z -= dz; }
  float a = max(z, 0.), b = z + dz;
  for (int i = 0; i < 5; i++) { float m = .5 * (a + b); q = p + shift * (m - uFocus); if (depth(q) >= m) a = m; else b = m; }
  q = p + shift * (a - uFocus); d = depth(q); return q;
}

vec3 aperture(vec2 p, float d, float turn) {
  float blur = softness(d);
  if (blur < .35) return picture(p, 0.);
  vec2 px = uCover.zw / uView;
  float lod = max(0., log2(blur * uTexels * .5));
  vec3 sum = picture(p, lod); float all = 1.;
  float a = turn * 6.2831853;
  for (int i = 0; i < 14; i++) {
    a += 2.39996323;
    float r = sqrt((float(i) + .6) / 14.);
    vec2 q = p + vec2(cos(a), sin(a)) * r * blur * px;
    float e = depth(q);
    // Something sharp in front must not smear into the soft part behind it.
    float w = e > d + .06 ? smoothstep(0., 1., softness(e) / blur) : 1.;
    vec3 t = picture(q, lod);
    // Bright spots stay bright when they go soft, as they do in a real lens.
    w *= 1. + 1.6 * smoothstep(.72, 1., t.g);
    sum += t * w; all += w;
  }
  return sum / all;
}

void main() {
  vec2 p = straight(); float d;
  vec2 q = march(p, uCamera * uCover.zw, d);
  oSlide = q - p;
  oSoft = vec4(aperture(q, d, noise(gl_FragCoord.xy)), d);
}`,d=l+`
uniform sampler2D uSlide, uSoft, uBefore, uBeforeDepth;
uniform vec4 uBeforeCover;
uniform float uWalk, uFade;
uniform vec3 uTap;
uniform vec3 uLamp, uFace;
out vec4 o;

// Four soft points around this one, and only those at the same distance count.
// Otherwise every sleeve would wear a halo of the street behind it.
vec3 soft(vec2 at, float d) {
  vec2 px = .5 / vec2(textureSize(uSoft, 0));
  vec3 sum = vec3(0.); float all = 0.;
  for (int i = 0; i < 4; i++) {
    vec4 t = texture(uSoft, at + px * vec2(i & 1, i >> 1) * 2. - px);
    float w = 1. / (.006 + abs(t.a - d));
    sum += t.rgb * w; all += w;
  }
  return sum / all;
}

// Where something near meets something far, the half-size drawing jumps. Four
// looks at it, half a point apart, or the outline of a sleeve would show steps.
vec2 slide(vec2 at) {
  vec2 px = .5 / vec2(textureSize(uSlide, 0));
  return .25 * (texture(uSlide, at + px).xy + texture(uSlide, at - px).xy
    + texture(uSlide, at + vec2(px.x, -px.y)).xy + texture(uSlide, at + vec2(-px.x, px.y)).xy);
}

float near(vec2 s, float d, vec3 light, float reach, out vec3 to) {
  to = vec3((light.xy - s) * vec2(uView.x / uView.y, 1.), .2 + .34 * (1. - d));
  return 1. / (1. + reach * dot(to, to));
}

void main() {
  float grain = noise(gl_FragCoord.xy + fract(uTime) * 61.);
  vec2 back = vec2(v.x, 1. - v.y);
  vec2 p = straight() + slide(back);
  float d = depth(p), wave = 0.;
  if (uTap.z < 2.6) {
    // A tap sends light down the street. It reaches what is close by first, in
    // depth as well as across, and everything it passes gives a little.
    vec2 from = v - uTap.xy;
    float there = depth(uCover.xy + ((uTap.xy - .5) / uZoom + uCentre) * uCover.zw);
    float far = length(vec3(from * vec2(uView.x / uView.y, 1.), (d - there) * 1.5));
    wave = exp(-pow((far - uTap.z * .95) * 8., 2.)) * exp(-uTap.z * 1.5);
    p -= normalize(from + 1e-5) * wave * .014 * uCover.zw;
    d = depth(p);
  }
  float blur = softness(d);
  vec3 c = blur < 1.7 ? picture(p, 0.) : vec3(0.);
  if (blur > .45) c = mix(c, soft(back, d), smoothstep(.45, 1.7, blur));

  if (uLamp.z + uFace.z > .004) {
    vec2 e = vec2(2.6 / 1280., 2.6 / 720.);
    vec2 g = vec2(depth(p + vec2(e.x, 0.)) - depth(p - vec2(e.x, 0.)), depth(p + vec2(0., e.y)) - depth(p - vec2(0., e.y)));
    // The brushwork itself catches the light too.
    float l = dot(picture(p, 1.), vec3(.333));
    g += .17 * vec2(dot(picture(p + vec2(e.x, 0.), 1.), vec3(.333)) - l, dot(picture(p + vec2(0., e.y), 1.), vec3(.333)) - l);
    vec3 n = normalize(vec3(-g * 8., 1.));
    vec3 to;
    // The pointer is a lantern and a voice lights the face it comes from. They
    // only ever add light. Nothing on this street gets darker.
    float pool = near(v, d, uLamp, 8., to);
    c += c * (1.2 - c) * uLamp.z * pool * 1.5 * max(dot(n, normalize(to)), 0.);
    pool = near(v, d, uFace, 6., to);
    c += c * (1.15 - c) * uFace.z * pool * 1.7 * max(dot(n, normalize(to)), 0.);
  }
  c += c * (1.4 - c) * wave * 1.5 + wave * .05;
  // The street can empty out into blank paper, the far end first.
  c = mix(c, vec3(.957, .961, .961), smoothstep(0., 1., uFade * 1.3 - .3 * d));

  if (uWalk < 1.) {
    // Walk through the old painting. What is near goes past first.
    float t = uWalk;
    float was = texture(uBeforeDepth, uBeforeCover.xy + v * uBeforeCover.zw).r;
    vec2 centre = vec2(.5, .54);
    vec2 q = centre + (v - centre) / (1. + t * t * (.3 + 3.4 * was));
    float wide = 1. + 34. * t * t * was;
    vec3 old = vec3(0.); float turn = grain * 6.2831853;
    for (int i = 0; i < 8; i++) { turn += .78539816; old += texture(uBefore, vec2(q.x, 1. - q.y) + vec2(cos(turn), sin(turn)) * wide / uView).rgb; }
    old /= 8.;
    // The new one arrives from its far end, and what is near you comes last.
    float order = .1 + .5 * d + .14 * was + (grain - .5) * .05;
    float come = smoothstep(order, order + .28, t);
    c = mix(old, c, come) + come * (1. - come) * .26;
  }
  o = vec4(c + (grain - .5) * .016, 1.);
}`,f=`#version 300 es
precision highp float;
uniform sampler2D uSheet, uPicture;
uniform vec2 uGrid, uSmall, uSize; uniform float uFrom, uTo, uBlend;
out vec4 o;
float map(vec2 p, float n) { return texture(uSheet, (vec2(mod(n, uGrid.x), floor(n / uGrid.x)) + clamp(p, .5 / uSmall, 1. - .5 / uSmall)) / uGrid).r; }
float light(vec2 p, float lod) { return dot(textureLod(uPicture, p, lod).rgb, vec3(.333)); }
void main() {
  vec2 p = gl_FragCoord.xy / uSize;
  float here = light(p, 0.), sum = 0., all = 0.;
  for (int i = 0; i < 25; i++) {
    vec2 step = vec2(i % 5 - 2, i / 5 - 2);
    vec2 q = p + step * .8 / uSmall;
    float unlike = light(q, 1.) - here;
    float w = exp(-dot(step, step) * .28 - unlike * unlike * 90.) + 1e-4;
    sum += mix(map(q, uFrom), map(q, uTo), uBlend) * w; all += w;
  }
  o = vec4(sum / all);
}`,p=`#version 300 es
in vec4 seed;
uniform vec2 uCamera, uView, uCentre, uClear; uniform float uTime, uFocus, uZoom, uPixel;
out float vZ; out vec2 vAt; out float vGlow;
void main() {
  float z = .08 + .9 * seed.z;
  vec2 drift = vec2(sin(uTime * .11 + seed.w * 6.28) * .03 + uTime * .0035 * (seed.w - .35), -uTime * .0045 * (.4 + seed.w) + cos(uTime * .17 + seed.x * 9.) * .012);
  vec2 at = fract(seed.xy + drift) * 1.12 - .06;
  vAt = at; at -= uCamera * 1.1 * (z - uFocus); at = (at - uCentre) * uZoom + .5;
  float off = abs(z - uFocus);
  gl_PointSize = uPixel * (1.6 + 2.4 * z + 13. * off * off) * uView.y / 760.;
  vGlow = (.55 + .45 * sin(uTime * (.4 + seed.w) + seed.x * 20.)) / (1. + 9. * off) * (.35 + .65 * smoothstep(.0, .12, off));
  // Nothing drifts across a face. There it would only look like a fault.
  vGlow *= smoothstep(.1, .26, length((at - uClear) * vec2(uView.x / uView.y, 1.)));
  vZ = z; gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.);
}`,m=`#version 300 es
precision highp float;
uniform sampler2D uDepth, uPicture; uniform vec4 uCover; uniform vec2 uView; uniform float uStrength, uPixel;
in float vZ; in vec2 vAt; in float vGlow; out vec4 o;
void main() {
  vec2 p = uCover.xy + vAt * uCover.zw;
  // A speck behind the counter is hidden by the counter.
  if (texture(uDepth, p).r > vZ + .02) discard;
  float r = length(gl_PointCoord - .5) * 2.;
  float dark = 1. - textureLod(uPicture, p, 5.).r;
  float a = smoothstep(1., .1, r) * vGlow * uStrength * (.25 + dark);
  o = vec4(vec3(a), a);
}`,h=e=>e instanceof HTMLVideoElement?{width:e.videoWidth,height:e.videoHeight}:{width:e.naturalWidth,height:e.naturalHeight},g=e=>!!e&&h(e).width>0&&(e instanceof HTMLVideoElement?e.readyState>=2:e.complete),_=e=>e.follow?.texture??e.depth,v=new Map;function y(e){let t=v.get(e);return t||(t=new Promise((t,n)=>{let r=new Image;r.onload=()=>t(r),r.onerror=()=>{v.delete(e),n(Error(`No depth for this painting`))},r.src=e}),v.set(e,t)),t}var b=1250,x=class{canvas=document.createElement(`canvas`);gl;sight;trace;main;dust;uniforms=new Map;quad;specks;behind;grounds;host=null;plates=new Map;now=null;before=null;walk=1;walkFrom=0;scrubbing=!1;walkAim=1;ticket=0;frame=0;last=0;time=Math.random()*40;settled=0;camera=[0,0];aim=[0,0];focusOn=`face`;aperture=0;lamp=[.5,.4,0];lampAim=[.5,.4];lampOn=0;voice=0;pale=0;paleAim=0;tapped={x:.5,y:.5,at:-1e6};running=!1;visible=!0;scale=1;beats=[];warm=0;drawn=0;livelyUntil=0;retired=!1;watcher;resizer;onTooHeavy=()=>{};constructor(){let e=this.canvas.getContext(`webgl2`,{alpha:!1,antialias:!1,depth:!1,stencil:!1,powerPreference:`high-performance`,failIfMajorPerformanceCaveat:!location.search.includes(`renderer=lens`)});if(!e)throw Error(`No fast WebGL2 on this device`);let n=e.getExtension(`WEBGL_debug_renderer_info`),r=[e.getParameter(e.RENDERER),n&&e.getParameter(n.UNMASKED_RENDERER_WEBGL)].join(` `);if(t(r)&&!location.search.includes(`renderer=lens`))throw e.getExtension(`WEBGL_lose_context`)?.loseContext(),Error(`No graphics card behind WebGL2`);if(this.gl=e,this.canvas.className=`stage-lens`,this.canvas.setAttribute(`aria-hidden`,`true`),!e.getExtension(`EXT_color_buffer_float`)&&!e.getExtension(`EXT_color_buffer_half_float`))throw Error(`Cannot draw distances on this device`);this.sight=this.program(c,u,`at`),this.trace=this.program(c,f,`at`),this.main=this.program(c,d,`at`),this.dust=this.program(p,m,`seed`),this.quad=this.buffer(new Float32Array([-1,-1,3,-1,-1,3]),2);let i=new Float32Array(520);for(let e=0,t=.5;e<i.length;e++)t=(t*16807.13+.3719)%1,i[e]=t;this.specks=this.buffer(i,4),this.behind={texture:this.texture(!1),buffer:e.createFramebuffer(),width:0,height:0},this.grounds=[0,1].map(()=>({slide:this.texture(!1),soft:this.texture(!1),buffer:e.createFramebuffer(),width:0,height:0})),this.watcher=new IntersectionObserver(e=>{this.visible=e.at(-1).isIntersecting,this.wake()}),this.resizer=new ResizeObserver(()=>{this.fit(),this.running||this.draw(0)}),this.canvas.addEventListener(`webglcontextlost`,e=>{e.preventDefault(),this.retire()}),document.addEventListener(`visibilitychange`,()=>this.wake()),window.addEventListener(`pointermove`,e=>{if(e.pointerType===`touch`)return;let t=this.canvas.getBoundingClientRect();this.look(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1);let n=(e.clientX-t.left)/t.width,r=(e.clientY-t.top)/t.height,i=e.target instanceof Element&&!!e.target.closest(`.cinema-stage, .desktop-header-wrap`)&&!e.target.closest(`button, a`);this.lampOn=i&&n>0&&n<1&&r>0&&r<1?1:0,this.lampOn&&(this.lamp[2]<.02&&(this.lamp[0]=n,this.lamp[1]=r),this.lampAim=[n,r])},{passive:!0}),window.addEventListener(`click`,e=>{this.host&&e.detail&&this.touchAt(e.clientX,e.clientY)},{passive:!0}),document.documentElement.addEventListener(`pointerleave`,()=>{this.lampOn=0,this.look(0,0)}),window.addEventListener(`deviceorientation`,e=>{typeof e.gamma==`number`&&typeof e.beta==`number`&&this.look(Math.max(-1,Math.min(1,e.gamma/24)),Math.max(-1,Math.min(1,(e.beta-48)/26)))},{passive:!0})}look(e,t){this.aim=[e,t],this.livelyUntil=performance.now()+1500}focusTo(e){this.focusOn=e}fade(e){this.paleAim=e,this.running||(this.pale=e)}touchAt(e,t){let n=this.canvas.getBoundingClientRect(),r=(e-n.left)/n.width,i=(t-n.top)/n.height;r>0&&r<1&&i>0&&i<1&&(this.tapped={x:r,y:i,at:performance.now()},this.look((r-.5)*1.7,(i-.5)*1.7),this.livelyUntil=performance.now()+2600)}get showing(){return this.now?.view.key??``}under(e,t){if(!this.now||!this.host)return null;let n=this.canvas.getBoundingClientRect(),[r,i,a,o]=this.window(this.now),s=this.zoom(this.settled);return[r+(((e-n.left)/n.width-.5)/s+this.centre[0])*a,i+(((t-n.top)/n.height-.5)/s+this.centre[1])*o]}spot(e){if(!this.now?.source||!this.host)return null;let t=this.canvas.getBoundingClientRect(),[n,r]=this.onGlass(this.now,e);return[t.left+n*t.width,t.top+r*t.height]}step(e){this.camera[1]=Math.max(-2.6,Math.min(2.6,this.camera[1]+e*.012)),this.livelyUntil=performance.now()+900}gaze(e){this.gazing=e}gazing=null;closeness=0;centre=[.5,.5];pan=[0,0];hold(e){this.held=e,e?this.pause():this.host&&this.start()}held=!1;home=null;street=null;outside=!1;walking=!1;attach(e){this.home=e,this.choose()}offer(e){this.street=e,e||(this.walking=!1),this.choose()}goOutside(e){this.outside!==e&&(this.outside=e,this.choose())}choose(){if(this.retired)return;let e=this.street?.isConnected?this.street:null,t=e&&(e.clientWidth>820||this.outside||!this.home)?e:this.home;document.documentElement.toggleAttribute(`data-street`,!!(t&&t===e)),t&&this.enter(t)}enter(e){this.host!==e&&(this.host=e,e.append(this.canvas),this.watcher.disconnect(),this.watcher.observe(e),this.resizer.disconnect(),this.resizer.observe(e),this.fit())}release(e){if(e&&e===this.home)this.home=null;else if(e)return;e&&this.street?.isConnected&&this.walking||(this.host=null,document.documentElement.removeAttribute(`data-street`),this.pause(),this.watcher.disconnect(),this.resizer.disconnect(),this.canvas.remove(),this.leftAt=performance.now())}leftAt=0;async prepare(e,t=null,n=null){let r=this.plates.get(e.key);r||(r={view:e,video:t,reaction:n,picture:this.texture(!0),react:this.texture(!0),depth:this.texture(!1),hasDepth:!1,sheet:null,follow:null,source:null,stamp:{picture:``,react:``},mix:0,focus:e.face[2],cover:[0,0,1,1],used:performance.now()},this.plates.set(e.key,r),this.forget()),r.view=e,r.used=performance.now(),t&&r.video!==t&&(r.video=t,r.stamp.picture=``),r.reaction!==n&&(r.reaction=n,n&&(r.stamp.react=``));let[i]=await Promise.all([y(e.depth),e.still.decode().catch(()=>{})]);return r.hasDepth||(this.upload(r.depth,i,!0),r.hasDepth=!0),e.moving&&!r.sheet&&y(e.moving).then(t=>{!r.sheet&&this.plates.has(e.key)&&(this.upload(r.sheet=this.texture(!1),t,!0),r.stamp.picture=``)}).catch(()=>{}),r}async show(e,t,n){let r=++this.ticket,i;try{i=await this.prepare(e,t,n)}catch{r===this.ticket&&this.release();return}if(r===this.ticket&&this.host&&!this.walking){if(this.scrubbing=!1,this.now!==i){let e=this.now?.source&&performance.now()-Math.max(this.leftAt,this.last)<4e3;this.before=e?this.now:null,this.walk=+!this.before,this.walkFrom=performance.now(),this.before||(this.settled=0,this.aperture=0,this.camera=[0,0]),this.now=i}else this.before&&this.walk<1&&(this.walk=1);this.fit(),this.start()}}place(e,t,n){if(this.retired)return!1;let r=this.plates.get(e),i=this.plates.get(t);if(!r?.hasDepth||!i?.hasDepth||!this.host||!(r.source||this.feed(r))||!(i.source||this.feed(i)))return!1;this.ticket++,this.scrubbing=!0;let a=this.now!==i||this.before!==r;return a&&(this.walk=e===t?1:this.now===r?0:this.now===i?this.walk:n),this.before&&this.now!==r&&this.before===i&&(this.walk=1),this.before=r,this.now=i,this.walkAim=e===t?1:n,r.used=i.used=performance.now(),a&&this.fit(),this.held?(this.walk=this.walkAim,this.draw(0)):this.running||this.start(),!0}pause(){this.running=!1,cancelAnimationFrame(this.frame)}start(){this.held?this.draw(0):(this.running=!0,this.warm=0,this.beats.length=0,this.wake())}wake(){cancelAnimationFrame(this.frame),this.last=0,this.running&&this.visible&&!document.hidden&&this.host&&(this.frame=requestAnimationFrame(this.tick))}tick=e=>{if(this.last&&this.pace((e-this.last)/1e3),this.last=e,!this.running)return;this.frame=requestAnimationFrame(this.tick);let t=this.scrubbing||this.walk<1||this.settled<1||this.gazing||this.voice>.02||e<this.livelyUntil,n=this.drawn?(e-this.drawn)/1e3:1/60;!t&&n<.013||(this.drawn=e,this.draw(Math.min(.1,n)))};pace(e){if(++this.warm<3||(this.beats.push(e),this.beats.length<3||this.beats.reduce((e,t)=>e+t,0)<.7))return;let t=this.beats.sort((e,t)=>e-t)[this.beats.length>>1];this.beats=[];let n=s(this.scale,t);n?n!==this.scale&&(this.scale=n,this.warm=0,this.fit()):this.retire()}retire(){this.retired=!0,this.walking=!1,this.release(),this.onTooHeavy()}forget(){for(;this.plates.size>6;){let e=[...this.plates.values()].filter(e=>e!==this.now&&e!==this.before).sort((e,t)=>e.used-t.used)[0];if(!e)return;for(let t of[e.picture,e.react,e.depth,e.sheet,e.follow?.texture])t&&this.gl.deleteTexture(t);e.follow&&this.gl.deleteFramebuffer(e.follow.buffer),this.plates.delete(e.view.key)}}fit(){if(!this.host)return;let{clientWidth:e,clientHeight:t}=this.host;if(!e||!t)return;let n=e/t>1.2,r=Math.min(devicePixelRatio||1,2)*this.scale,i=Math.min(r,2560/e,1600/t),o=Math.round(e*i),s=Math.round(t*i);(this.canvas.width!==o||this.canvas.height!==s)&&(this.canvas.width=o,this.canvas.height=s);for(let r of[this.now,this.before])r?.source&&(r.cover=a({width:e,height:t},h(r.source),this.host===this.home||n?r.view.position:null,r.view.face))}draw(t){let{gl:n,now:i,host:a}=this;if(!i||!a||n.isContextLost()||!this.feed(i))return;let o=a.clientWidth,s=a.clientHeight;if(!o||!s)return;if(this.time+=t,!this.scrubbing&&this.walk<1){let e=Math.min(1,(performance.now()-this.walkFrom)/b);this.walk=e<.5?2*e*e:1-(2-2*e)**2/2}this.scrubbing&&(this.walk=Math.abs(this.walkAim-this.walk)<8e-4?this.walkAim:r(this.walk,this.walkAim,9,t));let c=this.walk<1&&this.before&&this.before!==i&&(this.feed(this.before)||this.before.source);this.settled=Math.min(1,this.settled+t*.75);let l=this.gazing;this.closeness=r(this.closeness,+!!l,2.1,t);let u=[Math.sin(this.time*.23)*.34+Math.sin(this.time*.11+1)*.2,Math.cos(this.time*.19)*.3];this.camera[0]=r(this.camera[0],this.aim[0]+u[0],3.2,t),this.camera[1]=r(this.camera[1],this.aim[1]*.75+u[1],3.2,t);let d=e();this.voice=r(this.voice,d,d>this.voice?24:6,t),this.pale=r(this.pale,this.paleAim,this.paleAim>this.pale?28:7,t),this.aperture=r(this.aperture,(l?26:this.focusOn===`near`||d>.02?11:7)*s/760,1.4,t);let f=l?this.onGlass(i,l):this.lampAim;this.lamp[0]=r(this.lamp[0],f[0],l?2.6:7,t),this.lamp[1]=r(this.lamp[1],f[1],l?2.6:7,t),this.lamp[2]=r(this.lamp[2],l?1.55:this.lampOn,l?1.8:3.4,t);for(let e of c?[i,this.before]:[i])e.mix=r(e.mix,+!!g(e.reaction),9,t),e.focus=r(e.focus,l?l[2]:this.focusOn===`near`?e.view.near[2]:e.view.face[2],l?2.4:3,t);if(this.follow(i,l,t),c){let e=this.walk>.12?2:1;this.target(e),this.paint(this.before,o,s,1,this.behind.buffer,e)}this.paint(i,o,s,c?this.walk:1,null),this.scatter(i,o,s,c?Math.abs(this.walk*2-1):1)}zoom(e){return 1+.075*e+.34*this.closeness}window(e){let[t,n,r,i]=e.cover;return[Math.max(0,Math.min(1-r,t+this.pan[0])),Math.max(0,Math.min(1-i,n+this.pan[1])),r,i]}onGlass(e,t){let[n,r,i,a]=this.window(e),o=this.zoom(this.settled);return[((t[0]-n)/i-this.centre[0])*o+.5,((t[1]-r)/a-this.centre[1])*o+.5]}follow(e,t,n){let[i,a,o,s]=e.cover,c=t?[Math.max(0,Math.min(1-o,t[0]-o/2))-i,Math.max(0,Math.min(1-s,t[1]-s/2))-a]:[0,0];this.pan[0]=r(this.pan[0],c[0],1.9,n),this.pan[1]=r(this.pan[1],c[1],1.9,n);let l=.5-.5/this.zoom(this.settled),u=t?[(t[0]-i-c[0])/o,(t[1]-a-c[1])/s]:[.5,.5];for(let e of[0,1]){let t=.5+Math.max(-l,Math.min(l,(u[e]-.5)*.9));this.centre[e]=.5+Math.max(-l,Math.min(l,r(this.centre[e],t,2.1,n)-.5))}}paint(e,t,n,r,i,a=1){let{gl:o}=this,s=Math.ceil(this.canvas.width/a),c=Math.ceil(this.canvas.height/a),l=this.settled*this.settled*(3-2*this.settled),[u,d,f,p]=this.window(e),m=this.onGlass(e,this.focusOn===`near`?e.view.near:e.view.face);o.disable(o.BLEND),o.bindVertexArray(this.quad);let g=this.before??e,{reach:v=1,soft:y=1}=e.view,b=(i,a)=>{o.useProgram(i),a.forEach(([e,t],n)=>{o.activeTexture(o.TEXTURE0+n),o.bindTexture(o.TEXTURE_2D,t),o.uniform1i(this.where(i,e),n)}),o.activeTexture(o.TEXTURE0);let s=(e,...t)=>this.set(i,e,t);return s(`uCover`,u,d,f,p),s(`uCamera`,this.camera[0]*.036*l*v,this.camera[1]*.024*l*v),s(`uView`,t,n),s(`uMix`,e.mix),s(`uFocus`,e.focus),s(`uAperture`,this.aperture*l*y),s(`uZoom`,this.zoom(l)-.06*(1-r)*l),s(`uCentre`,this.centre[0],this.centre[1]),s(`uTime`,this.time),s(`uTexels`,f*h(e.source).width/t),s},x=[[`uPicture`,e.picture],[`uReaction`,e.react],[`uDepth`,_(e)]],S=this.lay(this.grounds[+!!i],Math.ceil(s/2),Math.ceil(c/2));b(this.sight,x),o.viewport(0,0,S.width,S.height),o.drawArrays(o.TRIANGLES,0,3),o.bindFramebuffer(o.FRAMEBUFFER,i);let C=b(this.main,[...x,[`uSlide`,S.slide],[`uSoft`,S.soft],[`uBefore`,r<1?this.behind.texture:e.picture],[`uBeforeDepth`,_(g)]]);C(`uBeforeCover`,...this.window(g)),C(`uWalk`,r),C(`uFade`,this.pale),C(`uTap`,this.tapped.x,this.tapped.y,(performance.now()-this.tapped.at)/1e3),C(`uLamp`,this.lamp[0],this.lamp[1],this.lamp[2]*l),C(`uFace`,m[0],m[1],this.gazing?0:this.voice),o.viewport(0,0,s,c),o.drawArrays(o.TRIANGLES,0,3),o.bindVertexArray(null)}lay(e,t,n){let{gl:r}=this;return r.bindFramebuffer(r.FRAMEBUFFER,e.buffer),e.width===t&&e.height===n||(e.width=t,e.height=n,r.bindTexture(r.TEXTURE_2D,e.slide),r.texImage2D(r.TEXTURE_2D,0,r.RG16F,t,n,0,r.RG,r.HALF_FLOAT,null),r.bindTexture(r.TEXTURE_2D,e.soft),r.texImage2D(r.TEXTURE_2D,0,r.RGBA,t,n,0,r.RGBA,r.UNSIGNED_BYTE,null),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,e.slide,0),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT1,r.TEXTURE_2D,e.soft,0),r.drawBuffers([r.COLOR_ATTACHMENT0,r.COLOR_ATTACHMENT1])),e}scatter(e,t,n,r){let{gl:i}=this,a=this.settled*this.settled;i.enable(i.BLEND),i.blendFunc(i.ONE,i.ONE),i.useProgram(this.dust),i.bindVertexArray(this.specks),[[`uPicture`,e.picture],[`uDepth`,_(e)]].forEach(([e,t],n)=>{i.activeTexture(i.TEXTURE0+n),i.bindTexture(i.TEXTURE_2D,t),i.uniform1i(this.where(this.dust,e),n)}),i.activeTexture(i.TEXTURE0);let o=(e,...t)=>this.set(this.dust,e,t);o(`uCover`,...this.window(e)),o(`uCentre`,this.centre[0],this.centre[1]),o(`uCamera`,this.camera[0]*.036*a*(e.view.reach??1),this.camera[1]*.024*a*(e.view.reach??1)),o(`uView`,t,n),o(`uClear`,...this.onGlass(e,e.view.face)),o(`uTime`,this.time),o(`uFocus`,e.focus),o(`uZoom`,this.zoom(a)),o(`uPixel`,this.canvas.width/t),o(`uStrength`,.5*a*r*(1-this.pale)),i.drawArrays(i.POINTS,0,130),i.bindVertexArray(null)}feed(e){let t=g(e.video)?e.video:g(e.view.still)?e.view.still:null;if(!t)return!1;t!==e.source&&(e.source=t,e.stamp.picture=``,this.fit());let n=e=>e instanceof HTMLVideoElement?e.src+e.currentTime:e.currentSrc;return e.stamp.picture!==n(t)&&(e.stamp.picture=n(t),this.upload(e.picture,t),e.sheet&&t instanceof HTMLVideoElement&&this.measure(e,t.currentTime)),g(e.reaction)&&e.stamp.react!==n(e.reaction)&&(e.stamp.react=n(e.reaction),this.upload(e.react,e.reaction)),!0}measure(e,t){let{gl:r}=this,{from:i,to:a,blend:s}=o(t);e.follow||(e.follow={texture:this.texture(!1),buffer:r.createFramebuffer()},r.bindTexture(r.TEXTURE_2D,e.follow.texture),r.texImage2D(r.TEXTURE_2D,0,r.R8,960,540,0,r.RED,r.UNSIGNED_BYTE,null),r.bindFramebuffer(r.FRAMEBUFFER,e.follow.buffer),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,e.follow.texture,0)),r.bindFramebuffer(r.FRAMEBUFFER,e.follow.buffer),r.disable(r.BLEND),r.useProgram(this.trace),r.bindVertexArray(this.quad),[[`uSheet`,e.sheet],[`uPicture`,e.picture]].forEach(([e,t],n)=>{r.activeTexture(r.TEXTURE0+n),r.bindTexture(r.TEXTURE_2D,t),r.uniform1i(this.where(this.trace,e),n)}),r.activeTexture(r.TEXTURE0);let c=n.frames/n.columns;this.set(this.trace,`uGrid`,[n.columns,c]),this.set(this.trace,`uSmall`,[320,180]),this.set(this.trace,`uSize`,[960,540]),this.set(this.trace,`uFrom`,[i]),this.set(this.trace,`uTo`,[a]),this.set(this.trace,`uBlend`,[s]),r.viewport(0,0,960,540),r.drawArrays(r.TRIANGLES,0,3),r.bindVertexArray(null),r.bindFramebuffer(r.FRAMEBUFFER,null)}upload(e,t,n=!1){let{gl:r}=this;r.bindTexture(r.TEXTURE_2D,e),n?r.texImage2D(r.TEXTURE_2D,0,r.R8,r.RED,r.UNSIGNED_BYTE,t):(r.texImage2D(r.TEXTURE_2D,0,r.RGB,r.RGB,r.UNSIGNED_BYTE,t),r.generateMipmap(r.TEXTURE_2D))}target(e){let{gl:t,behind:n,canvas:r}=this,i=Math.ceil(r.width/e),a=Math.ceil(r.height/e);(n.width!==i||n.height!==a)&&(n.width=i,n.height=a,t.bindTexture(t.TEXTURE_2D,n.texture),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,i,a,0,t.RGBA,t.UNSIGNED_BYTE,null),t.bindFramebuffer(t.FRAMEBUFFER,n.buffer),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,n.texture,0))}where(e,t){let n=(e===this.main?`m`:e===this.sight?`s`:e===this.trace?`t`:`d`)+t;return this.uniforms.has(n)||this.uniforms.set(n,this.gl.getUniformLocation(e,t)),this.uniforms.get(n)}set(e,t,n){let r=this.where(e,t);n.length===1?this.gl.uniform1f(r,n[0]):n.length===2?this.gl.uniform2f(r,n[0],n[1]):n.length===3?this.gl.uniform3f(r,n[0],n[1],n[2]):this.gl.uniform4f(r,n[0],n[1],n[2],n[3])}program(e,t,n){let{gl:r}=this,i=r.createProgram();for(let[n,a]of[[r.VERTEX_SHADER,e],[r.FRAGMENT_SHADER,t]]){let e=r.createShader(n);if(r.shaderSource(e,a),r.compileShader(e),!r.getShaderParameter(e,r.COMPILE_STATUS))throw Error(`Lens: `+r.getShaderInfoLog(e));r.attachShader(i,e)}if(r.bindAttribLocation(i,0,n),r.linkProgram(i),!r.getProgramParameter(i,r.LINK_STATUS))throw Error(`Lens: `+r.getProgramInfoLog(i));return i}buffer(e,t){let{gl:n}=this,r=n.createVertexArray();return n.bindVertexArray(r),n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,e,n.STATIC_DRAW),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,t,n.FLOAT,!1,0,0),n.bindVertexArray(null),r}texture(e){let{gl:t}=this,n=t.createTexture();return t.bindTexture(t.TEXTURE_2D,n),t.texImage2D(t.TEXTURE_2D,0,t.RGB,1,1,0,t.RGB,t.UNSIGNED_BYTE,new Uint8Array([12,14,16])),e&&t.generateMipmap(t.TEXTURE_2D),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,e?t.LINEAR_MIPMAP_LINEAR:t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.MIRRORED_REPEAT),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.MIRRORED_REPEAT),n}},S;function C(){if(S===void 0){try{S=new x}catch{S=null}S&&i(S)}return S?.retired?null:S}export{C as getLens};