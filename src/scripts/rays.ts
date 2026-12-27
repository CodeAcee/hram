/** Власний шейдер: білі снопи світла згори ліворуч і пил у них. Без WebGL лишається градієнт. */
const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const FRAG = `precision highp float;
uniform vec2 r;uniform float t;
float h(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*97.);}
float n(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(vec2(i,3.)),h(vec2(i+1.,3.)),f);}
void main(){
  vec2 u=gl_FragCoord.xy/r;float as=r.x/r.y;
  vec2 d=vec2((u.x-.12)*as,1.28-u.y);
  float g=atan(d.x,d.y)+4.;
  float b=n(g*9.+t*.10)*.6+n(g*21.-t*.13+7.)*.4;
  b=smoothstep(.36,.80,b)*smoothstep(-.05,.45,u.y)*exp(-length(d)*.35);
  float m=0.;
  for(int i=0;i<3;i++){
    float s=9.+float(i)*6.;
    vec2 q=vec2(u.x*as,u.y)*s+vec2(t*.10,t*(.14+.05*float(i)))+40.;
    vec2 c=floor(q);float k=h(c+float(i)*17.);
    vec2 o=vec2(h(c+1.3),h(c+5.1))*.7+.15;
    m+=step(.72,k)*(1.-smoothstep(0.,.055,length(fract(q)-o)))*(.5+.5*sin(t*.8+k*40.));
  }
  float al=clamp(b*.95+m*(.25+b)*.8,0.,.88);
  gl_FragColor=vec4(vec3(1.,.975,.89)*al,al);
}`;

export function rays(cv: HTMLCanvasElement) {
  const gl = cv.getContext("webgl");
  if (!gl) return;
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const r = gl.getUniformLocation(p, "r");
  const t = gl.getUniformLocation(p, "t");

  const still = matchMedia("(prefers-reduced-motion:reduce)");
  let visible = false;
  let frame = 0;
  const paint = (ms: number) => {
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(r, cv.width, cv.height);
    gl.uniform1f(t, 20 + ms / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const loop = (ms: number) => {
    paint(ms);
    frame = visible && !still.matches ? requestAnimationFrame(loop) : 0;
  };
  // 1 піксель canvas = 1 CSS-піксель: промені м'які, а телефон не гріється
  new ResizeObserver(() => {
    cv.width = cv.clientWidth;
    cv.height = cv.clientHeight;
    paint(performance.now());
  }).observe(cv);
  new IntersectionObserver((e) => {
    visible = e[e.length - 1].isIntersecting;
    if (visible && !frame) frame = requestAnimationFrame(loop);
  }).observe(cv);
}
