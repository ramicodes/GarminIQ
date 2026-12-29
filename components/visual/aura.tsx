"use client";

import { useEffect, useRef } from "react";

const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

/** Slowly folding noise, coloured as a wide aurora ("field") or a glowing sphere ("orb"). */
const FRAGMENT = `
precision mediump float;
uniform vec2 size; uniform float time; uniform float light; uniform float orb;
uniform vec3 base; uniform vec3 a; uniform vec3 b; uniform vec3 c;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,s=.5;for(int i=0;i<4;i++){v+=s*noise(p);p=p*2.03+vec2(17.,9.);s*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/size; vec2 q=(gl_FragCoord.xy-.5*size)/min(size.x,size.y);
  float t=time*.06;
  if(orb<.5){
    vec2 w=vec2(fbm(q*1.4+t),fbm(q*1.4-t+4.));
    float n=fbm(q*1.3+w*1.9+vec2(t*.6,-t*.4)); float m=fbm(q*1.1-w*1.5+8.);
    vec3 col=mix(a,b,smoothstep(.32,.68,n)); col=mix(col,c,smoothstep(.5,.78,m));
    float strength=smoothstep(.3,.8,n*.6+m*.55)*mix(.34,.17,light);
    strength*=mix(.55,1.,smoothstep(0.,.9,uv.y));
    gl_FragColor=vec4(mix(base,col,strength),1.);
  }else{
    float r=length(q)*2.; float an=time*.12;
    vec2 d=mat2(cos(an),-sin(an),sin(an),cos(an))*q*2.2;
    vec2 w=vec2(fbm(d+t*2.),fbm(d-t*2.+5.));
    float n=fbm(d*1.2+w*2.2);
    float edge=.80+.045*(fbm(q*3.+t*4.)-.5);
    float body=smoothstep(edge,edge-.02,r);
    float rim=smoothstep(.35,edge,r)*body;
    float glow=exp(-max(r-edge,0.)*9.)*(1.-body)*smoothstep(1.,.85,r);
    vec3 col=mix(a,b,smoothstep(.3,.7,n)); col=mix(col,c,smoothstep(.45,.75,w.x));
    vec3 inside=mix(base,col,mix(.10+.75*rim*rim,.08+.55*rim*rim,light));
    float alpha=body+glow*.55;
    gl_FragColor=vec4(mix(col,inside,body)*alpha,alpha);
  }
}`;

function compile(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!program || !shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program!);
  return gl.getProgramParameter(program!, gl.LINK_STATUS) ? program : null;
}

const tint = (color: string, alpha: number) => `rgb(var(--${color}) / ${alpha})`;
const stillField = ([a, b, c]: readonly string[]) =>
  `radial-gradient(60% 55% at 12% 0%, ${tint(a, 0.22)}, transparent), radial-gradient(55% 60% at 95% 12%, ${tint(b, 0.2)}, transparent), radial-gradient(60% 50% at 60% 100%, ${tint(c, 0.12)}, transparent)`;
const stillOrb = ([a, b]: readonly string[]) =>
  `radial-gradient(closest-side, transparent 48%, ${tint(b, 0.35)} 62%, ${tint(a, 0.75)} 73%, ${tint(a, 0.2)} 86%, transparent)`;

const FRAME_MS = 1000 / 30;
/** A device that needs longer than this for many frames gets a still picture instead of a slow page. */
const SLOW_DRAW_MS = 8;
const MAX_SLOW_FRAMES = 6;

/** True when the browser imitates a graphics chip in software. */
function drawnByProcessor(gl: WebGLRenderingContext) {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/**
 * Decoration only: hidden from screen readers and still when the person prefers less motion.
 * It is drawn live, so unlike a GIF there is nothing to download and it follows the theme.
 */
export function Aura({ colors, variant = "field", className }: {
  /** Three colour token names, such as "sleep". */
  colors: readonly [string, string, string];
  variant?: "field" | "orb";
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorsRef = useRef(colors);
  colorsRef.current = colors;

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", { antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
    const program = gl && !drawnByProcessor(gl) && compile(gl);
    // Without a graphics chip, drawing would slow the whole page, so the still colours below remain.
    if (!canvas || !gl || !program) return;
    canvas.style.backgroundImage = "none";
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, "p");
    gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const places = { size: uniform("size"), time: uniform("time"), light: uniform("light"), orb: uniform("orb"), base: uniform("base"), a: uniform("a"), b: uniform("b"), c: uniform("c") };

    const styles = getComputedStyle(document.documentElement);
    const read = (name: string) => styles.getPropertyValue(`--${name}`).trim().split(/\s+/).map((part) => Number(part) / 255);
    let base = read("canvas");
    let targets = colorsRef.current.map(read);
    const shown = colorsRef.current.map(read);
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    let frame = 0;
    let last = 0;
    let slowFrames = 0;
    const isStill = () => still.matches || slowFrames >= MAX_SLOW_FRAMES;

    const draw = (now: number) => {
      // The wide field is soft anyway, so it is drawn small and stretched.
      const scale = variant === "field" ? 0.25 : Math.min(devicePixelRatio, 1.5);
      const width = Math.max(1, Math.round(canvas.clientWidth * scale));
      const height = Math.max(1, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      targets.forEach((target, index) => {
        // Colours drift to a new selection instead of jumping.
        shown[index] = shown[index].map((value, channel) => value + (target[channel] - value) * (isStill() ? 1 : 0.08));
      });
      gl.uniform2f(places.size, width, height);
      gl.uniform1f(places.time, still.matches ? 20 : 20 + now / 1000);
      gl.uniform1f(places.light, document.documentElement.dataset.theme === "light" ? 1 : 0);
      gl.uniform1f(places.orb, variant === "orb" ? 1 : 0);
      gl.uniform3fv(places.base, base);
      gl.uniform3fv(places.a, shown[0]);
      gl.uniform3fv(places.b, shown[1]);
      gl.uniform3fv(places.c, shown[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (!visible || now - last < FRAME_MS) return;
      last = now;
      const began = performance.now();
      draw(now);
      if (performance.now() - began > SLOW_DRAW_MS) slowFrames += 1;
      if (isStill()) {
        cancelAnimationFrame(frame);
        redraw();
      }
    };
    const redraw = () => draw(last);
    const start = () => {
      cancelAnimationFrame(frame);
      if (isStill()) redraw();
      else frame = requestAnimationFrame(loop);
    };
    // Begins once the page itself is ready to use.
    const idle = typeof requestIdleCallback === "function" ? requestIdleCallback(start, { timeout: 1500 }) : null;
    if (idle === null) start();

    const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    sight.observe(canvas);
    // While animating, the next frame picks these up; while still, one redraw does.
    const onChange = () => {
      base = read("canvas");
      targets = colorsRef.current.map(read);
      if (isStill()) redraw();
    };
    const theme = new MutationObserver(onChange);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const resize = new ResizeObserver(onChange);
    resize.observe(canvas);
    canvas.addEventListener("aura:colors", onChange);
    still.addEventListener("change", start);
    return () => {
      if (idle !== null) cancelIdleCallback(idle);
      cancelAnimationFrame(frame);
      sight.disconnect();
      theme.disconnect();
      resize.disconnect();
      canvas.removeEventListener("aura:colors", onChange);
      still.removeEventListener("change", start);
    };
  }, [variant]);

  const key = colors.join();
  useEffect(() => { canvasRef.current?.dispatchEvent(new Event("aura:colors")); }, [key]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} style={{ backgroundImage: variant === "field" ? stillField(colors) : stillOrb(colors) }} />;
}
