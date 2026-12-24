/* The drop: a split view of the sea off the Waianae coast. Plain WebGL, no libraries.
   Boat, fish and light are built from code in this file. Units are metres. */
(function () {
  "use strict";
  var host = document.getElementById("dive"), pin = document.getElementById("pin"), cv = document.getElementById("sea");
  if (!host || !cv) { return; }
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var grab = window.__grab || null; /* used only when the still frame is rendered */
  if (still && !grab) { host.classList.add("is-still"); return; }
  var gl = cv.getContext("webgl", { antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: !!grab });
  if (!gl) { host.classList.add("is-still"); return; }
  gl.getExtension("OES_standard_derivatives");

  /* ---------- shaders ---------- */
  var COMMON = [
    "precision highp float;",
    "uniform vec3 uCam;uniform float uT,uF,uShift,uAsp;",
    "float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
    "float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}",
    "float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}",
    "const vec3 SUN=vec3(.20,.93,-.31);",
    /* the edge where the lens itself meets the water */
    "float lens(float x){return .10*sin(x*1.15+uT*.85)+.055*sin(x*2.3-uT*1.25+1.)+.022*sin(x*5.1+uT*2.1)+.008*sin(x*11.-uT*3.);}",
    "float lineAt(float px){return (lens(px*uAsp/uF*3.+uCam.x)-uCam.y)*uF/3.+uShift;}",
    /* colour of open water looking along d from depth m */
    "vec3 sea(vec3 d,float m){float k=exp(-m*.034);float up=d.y*.5+.5;",
    " vec3 lo=mix(vec3(.002,.016,.070),vec3(.000,.060,.200),k);",
    " vec3 hi=mix(vec3(.004,.085,.270),vec3(.012,.500,.640),k);",
    " float g=smoothstep(.24,.74,up);vec3 c=mix(lo,hi,g);",
    " c+=vec3(.05,.24,.22)*k*smoothstep(.52,.90,up);return c;}",
    "vec3 tone(vec3 c){c=max(c,0.);c=c*(1.+c*.12)/(1.+c*.38);c=pow(c,vec3(.4545));float l=dot(c,vec3(.30,.59,.11));return clamp(mix(vec3(l),c,1.16),0.,1.);}"
  ].join("\n");

  var BG_V = "attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,.9999,1.);}";
  var BG_F = COMMON + [
    "varying vec2 v;",
    "vec3 skyc(vec3 d){float e=max(d.y,0.)*mix(1.,1.7,smoothstep(.55,1.25,uAsp));float a=d.x/-d.z;float s=exp(-pow((a-.17)*1.7,2.));",
    " vec3 z=vec3(.018,.092,.290),m=vec3(.050,.215,.450),w=mix(vec3(.80,.40,.36),vec3(1.25,.62,.22),s),h=mix(vec3(.95,.50,.34),vec3(1.9,1.10,.42),s);",
    " vec3 c=mix(h,w,smoothstep(0.,.13,e));c=mix(c,m,smoothstep(.09,.30,e));c=mix(c,z,smoothstep(.24,.60,e));return c;}",
    "float ridge(float a,float s,float o){float h=0.,k=.5,f=s;for(int i=0;i<5;i++){h+=k*(1.-abs(2.*vn(vec2(a*f+o,o*3.1))-1.));f*=2.07;k*=.48;}return h;}",
    "vec3 air(vec3 d){float a=d.x/-d.z,e=d.y/length(d.xz);",
    " if(e>-.0015){vec3 c=skyc(d);",
    "  vec2 q=vec2(a*1.9-uT*.004+e*.5,e*8.2);float w1=fbm(q*2.1+3.);float n=fbm(q*1.6+w1*.9)*.72+fbm(q*7.3+w1*2.4)*.28;float s=exp(-pow((a-.17)*1.5,2.));",
    "  float nb=fbm(q*1.6+w1*.9+vec2(-.02,.13))*.72+fbm(q*7.3+w1*2.4+vec2(-.05,.5))*.28;",
    "  float cl=smoothstep(.47,.70,n)*smoothstep(.07,.17,e);float lit=clamp((n-nb)*5.5+.42,0.,1.);",
    "  vec3 cc=mix(mix(vec3(.23,.27,.44),vec3(.42,.30,.40),s),mix(vec3(1.05,.52,.42),vec3(1.9,.95,.42),s),lit);",
    "  c=mix(c,cc,cl*(.50+.36*smoothstep(.47,.8,n)));",
    /* sun just clearing the ridge */
    "  vec2 sd=vec2(a-.175,e-.092);float r=length(sd);c+=vec3(1.9,1.15,.45)*exp(-r*13.)+vec3(3.,2.3,1.3)*smoothstep(.022,.015,r);",
    /* Waianae range: far crest, then a fluted nearer face */
    "  float h1=.052+.085*pow(ridge(a,2.3,4.7),1.7)*smoothstep(-1.1,-.15,a)*(1.-.45*smoothstep(.5,1.1,a));",
    "  h1-=.030*exp(-pow((a-.175)*9.,2.));",
    "  if(e<h1){float t=e/h1;float fl=ridge(a+t*.035+.012*vn(vec2(a*60.,t*5.)),19.,9.);vec3 mc=mix(vec3(.44,.27,.27),vec3(.085,.125,.235),smoothstep(.0,.95,t));mc*=.80+.36*smoothstep(.25,.95,fl);mc+=vec3(.75,.36,.14)*s*(1.-t)*.55;",
    "   mc+=vec3(1.4,.75,.28)*smoothstep(.004,.0,h1-e)*(.25+s);c=mc;}",
    "  float h2=.010+.047*pow(ridge(a,5.1,1.3),1.6);",
    "  if(e<h2){float t=e/h2;float fl=ridge(a-t*.022+.006*vn(vec2(a*120.,t*6.)),41.,2.);c=mix(vec3(.22,.165,.175),vec3(.030,.062,.075),smoothstep(0.,.8,t))*(.74+.48*smoothstep(.3,.95,fl));c+=vec3(.5,.25,.1)*s*(1.-t)*.35;",
    "   float cell=floor(a*150.);float on=step(.80,hash(vec2(cell,3.)));vec2 lp=vec2((fract(a*150.)-.5)/150.,e-.0042-.004*hash(vec2(cell,9.)));c+=on*vec3(2.2,1.45,.7)*smoothstep(.0014,.0003,length(lp));}",
    "  return c;}",
    " float eye=uCam.y+1.15;float t=eye/max(-d.y,.0012);vec2 P=d.xz*t+vec2(uCam.x,0.);float far=1./(1.+t*.035);",
    " vec2 g=vec2(0.);vec2 w=P*vec2(.36,.60);",
    " g.x=(fbm(w+vec2(.12+uT*.32,uT*.2))-fbm(w-vec2(.12-uT*.32,-uT*.2)));g.y=(fbm(w+vec2(uT*.32,.12+uT*.2))-fbm(w-vec2(-uT*.32,.12-uT*.2)));",
    " float sw=sin(P.y*.55+P.x*.13-uT*.9)*.5+sin(P.y*.9-P.x*.22-uT*1.2+1.)*.3;vec3 n=normalize(vec3(-g.x*1.25*far,1.,-(g.y*2.1+sw*.10)*mix(far,1.,.12)));vec3 r=reflect(normalize(d),n);r.y=abs(r.y)+.015;",
    " float fr=.03+.97*pow(1.-clamp(dot(-normalize(d),n),0.,1.),5.);",
    " vec3 rc=skyc(normalize(r));float re=r.y/length(r.xz);float ra=r.x/-r.z;rc=mix(vec3(.13,.12,.17),rc,smoothstep(.02,.10,re));",
    " vec3 c=mix(vec3(.010,.085,.150),rc,clamp(fr*1.05+.04,0.,1.));",
    " float gl=exp(-pow((ra-.175)*7.,2.))*exp(-pow((re-.095)*8.,2.));c+=vec3(2.6,1.45,.55)*gl*(.35+.65*far);c=mix(c,vec3(.62,.36,.26),.55*smoothstep(60.,420.,t));",
    " return c;}",
    "vec3 under(vec3 d,vec2 p){float m=max(-uCam.y,.12);vec3 c=sea(d,m);float k=exp(-m*.030);",
    /* underside of the surface: a wrinkled mirror with bright cracks */
    " if(d.y>.004){float t=(m+.25)/d.y;vec2 P=d.xz*t+vec2(uCam.x,0.);float fade=exp(-t*.030);vec2 w=P*.55;",
    "  float a=fbm(w+vec2(uT*.35,uT*.18)),b=fbm(w*1.9-vec2(uT*.42,-uT*.25)+a*1.4);float cr=1.-abs(2.*b-1.);cr=pow(cr,7.);",
    "  float win=smoothstep(.50,.80,d.y+ (a-.5)*.55);",
    "  vec3 mir=mix(vec3(.010,.26,.42),vec3(.05,.55,.66),a);vec3 su=mir+vec3(.75,1.05,.85)*cr*1.25+win*vec3(1.1,1.05,.75);",
    "  c=mix(c,su,fade*smoothstep(.004,.05,d.y));}",
    /* shafts fan out from the refracted sun */
    " vec2 o=vec2(.55,(3.2+m*.20)+.6);vec2 q=vec2(p.x*uAsp,p.y-uShift)-o;float an=q.x/-q.y;",
    " float s1=(.5*vn(vec2(an*5.+uT*.035,uT*.09))+.5*vn(vec2(an*11.-uT*.05,uT*.12+4.))),s2=vn(vec2(an*21.-uT*.06,uT*.16+7.)),s3=vn(vec2(an*47.+uT*.05,uT*.2+3.));",
    " float sh=pow(s1,2.2)*.42+pow(s2,2.6)*s1*1.05+pow(s3,2.6)*.55*s1;float fall=smoothstep(-1.25,1.05,p.y);",
    " c+=vec3(.16,.72,.70)*sh*k*fall*(.50+.60*exp(-an*an*1.6))*1.75;",
    " c*=1.-.28*smoothstep(.4,1.7,length(vec2(p.x*min(uAsp,1.2),p.y*.9)));return c;}",
    "void main(){float L=lineAt(v.x);vec3 c;vec2 s=vec2(v.x*uAsp,v.y-uShift);",
    " if(v.y>L){c=air(normalize(vec3(s/uF,-1.)));}else{c=under(normalize(vec3(s/(uF*1.33),-1.)),v);}",
    " c=tone(c);c+=(hash(gl_FragCoord.xy+fract(uT))-.5)*.014;gl_FragColor=vec4(c,1.);}"
  ].join("\n");

  /* The film of water climbing the glass, drawn last. */
  var LN_F = COMMON + [
    "varying vec2 v;uniform float uPx;",
    "void main(){float L=lineAt(v.x);float d=(v.y-L)/uPx;",
    " float th=9.+5.*vn(vec2(v.x*4.*uAsp+uT*.4,uT*.3));",
    " if(d>th||d<-26.){discard;}",
    " float up=smoothstep(0.,1.,d/th);vec3 c;float a;",
    " if(d>0.){c=mix(vec3(.01,.16,.24),vec3(.62,.82,.80),pow(up,5.));a=mix(.86,.60,up)*smoothstep(1.,.90,up);",
    "  c+=vec3(1.3,.85,.45)*pow(max(0.,1.-abs(up-.55)*3.),3.)*(.35+.65*vn(vec2(v.x*uAsp*9.-uT*.5,2.)));}",
    " else{float q=1.+d/26.;c=vec3(.42,.86,.88);a=pow(max(q,0.),2.6)*.42;}",
    " gl_FragColor=vec4(tone(c),a);}"
  ].join("\n");

  var MS_V = COMMON + [
    "attribute vec3 a_p,a_n;attribute vec2 a_u;attribute vec4 a_c;",
    "uniform mat4 uM;uniform vec4 uW;uniform float uSub,uLen,uMir;",
    "varying vec3 vW,vN;varying vec2 vU;varying vec4 vC;varying vec2 vS;varying vec3 vL;",
    "void main(){vec3 p=a_p,n=a_n;vL=p;",
    " if(uW.x>0.){float s=clamp(.45-p.x/uLen,0.,1.2);float e=pow(s,uW.w);float ph=uW.y*s-uW.z;float A=uW.x*uLen;",
    "  p.z+=A*(e+.05)*sin(ph);float dz=-A/uLen*(uW.w*pow(max(s,.001),uW.w-1.)*sin(ph)+(e+.05)*uW.y*cos(ph));n=normalize(vec3(n.x-n.z*dz,n.y,n.z));}",
    " vec4 w=uM*vec4(p,1.);if(uMir>.5){w.y=-1.62-w.y;w.x+=sin(w.y*5.+uT*2.2)*.05*(1.+max(0.,-.81-w.y)*.5);}vW=w.xyz;vN=mat3(uM)*n;vU=a_u;vC=a_c;",
    " float z=uCam.z-w.z,f=uF*(uSub>.5?1.33:1.);",
    " gl_Position=vec4((w.x-uCam.x)*f/uAsp,(w.y-uCam.y)*f+uShift*z,(z*(160.+.4)-2.*160.*.4)/(160.-.4),z);vS=gl_Position.xy/z;vS=vec2(vS.x,0.);}"
  ].join("\n");
  var MS_F = "#extension GL_OES_standard_derivatives : enable\n" + COMMON + [
    "uniform sampler2D uTex;uniform float uSub,uMode,uFill,uMir;uniform vec2 uRes;",
    "varying vec3 vW,vN;varying vec2 vU;varying vec4 vC;varying vec3 vL;",
    "float caus(vec2 p){float a=vn(p*1.7+uT*.6),b=vn(p*2.9-uT*.5+a*2.);return pow(1.-abs(2.*b-1.),5.);}",
    "void main(){vec2 sc=gl_FragCoord.xy/uRes*2.-1.;float L=lineAt(sc.x);",
    " if(uSub>.5){if(sc.y>L)discard;if(uMir<-.5&&vW.y>-.02+.012*sin(vW.x*3.+uT*2.))discard;}else{if(sc.y<L)discard;}",
    " float pl=-.81+.05*sin(vW.x*2.1+uT*1.6)+.03*sin(vW.x*5.3-uT*2.3);if(uSub<.5&&uMode<.5){if(uMir<.5&&vW.y<pl&&vC.a!=.99)discard;if(uMir>.5&&vW.y>pl)discard;}",
    " vec3 V=uCam-vW;float dist=length(V);V/=dist;vec3 N=normalize(vN);if(uMode>.5&&vC.a<.02){N=-N;}else if(dot(N,V)<0.){N=-N;}",
    " vec3 base=vC.rgb;float alpha=1.,metal=0.,fin=0.;",
    " if(uMode>.5){if(vC.a<.02){vec4 t=texture2D(uTex,vU);base=t.rgb*t.rgb;base=mix(base,base*base*1.5,.35);metal=t.a;",
    "   float sc2=vn(vec2(vU.x*420.,vU.y*150.));N=normalize(N+(sc2-.5)*.10*metal);}",
    "  else{fin=1.;base*=base;float n=vC.a*100.;float r=abs(fract(vU.x*n)-.5)*2.;float fw=clamp(fwidth(vU.x*n)*1.2,0.,1.);r=mix(smoothstep(.25,.95,r),.45,fw);",
    "   base*=.62+.62*r;alpha=mix(.97,.80+.2*r,vU.y);alpha*=1.-smoothstep(.93,1.,vU.y)*.5*(1.-r);}}",
    " else{if(vC.a>.55&&vC.a<.65){float y=vU.x;float f=fwidth(y)+.004;base=mix(vec3(.36,.075,.055),vec3(.035,.095,.25),smoothstep(-f,f,y-.10));base=mix(base,vec3(.93),smoothstep(-f,f,y-.17));base=mix(base,vec3(.035,.095,.25),smoothstep(-f,f,y-.205)*(1.-smoothstep(-f,f,y-.245)));base=mix(base,vec3(.36,.19,.10),smoothstep(.945,.955,vU.y));base*=1.-.16*(1.-smoothstep(0.,.012,abs(vU.y-.80)));}",
    "  base*=base;}",
    " vec3 c;",
    " if(uSub>.5){float m=max(-vW.y,0.);float k=exp(-m*.030);vec3 lt=mix(vec3(.10,.34,.62),vec3(1.05,1.20,1.10),k);",
    "  float nl=dot(N,SUN);float w=pow(clamp(nl*.55+.45,0.,1.),1.5);",
    "  float ca=caus(vW.xz*1.3+vW.y*.35)*exp(-m*.085)*smoothstep(.05,.8,N.y+.25);",
    "  vec3 dif=lt*(w*1.75+ca*2.6)+vec3(.01,.06,.12)*(.45+.55*k);",
    "  float cam=clamp(dot(N,V),0.,1.);dif+=uFill*vec3(.80,.86,.90)*(cam*.75+.12);",
    "  if(fin>.5){w=.55;dif=lt*1.05+vec3(.01,.06,.12)+uFill*vec3(.55,.60,.62);}vec3 R=reflect(-V,N);vec3 env=sea(R,m)*1.0+lt*pow(clamp(R.y*.5+.5,0.,1.),6.)*1.3;",
    "  float fr=pow(1.-cam,3.);c=base*dif;c+=env*mix(vec3(1.),base*1.6+.15,.7)*(metal*(.20+.38*fr)+.12*fr)*(1.-fin);",
    "  float sp=pow(max(dot(R,SUN),0.),36.);c+=lt*sp*(.35+1.4*metal)*(1.-fin);",
    "  c+=uFill*pow(max(dot(N,normalize(V+vec3(-.15,.35,.1))),0.),60.)*metal*vec3(.9,1.,1.)*.55;",
    "  if(fin>.5){c+=base*lt*.35*pow(max(dot(-N,SUN),0.),1.);}",
    "  vec3 dr=-V;c=mix(sea(dr,max(-uCam.y,.1)),c,exp(-max(dist-8.5,0.)*(uMir<-.5?.030:.060)));if(uMir<-.5){c+=lt*.55*smoothstep(-.10,-.02,vW.y)*k;}",
    " }else{vec3 S=normalize(vec3(.17,.16,-1.));float nl=max(dot(N,S),0.);float sky=N.y*.5+.5;",
    "  vec3 amb=mix(vec3(.10,.13,.20),vec3(.20,.33,.56),sky)+vec3(.17,.17,.23)*clamp(N.z*.7+.3,0.,1.)+vec3(.42,.20,.10)*clamp(-N.x*.6+.2,0.,1.);",
    "  c=base*(amb*1.05+vec3(2.6,1.35,.55)*nl);float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);c+=vec3(1.5,.80,.34)*rim*.45*smoothstep(-.4,.5,dot(N,S)+.3);",
    "  vec3 R=reflect(-V,N);if(vC.a>.7){c=mix(c,mix(vec3(.10,.13,.20),vec3(.75,.62,.60),smoothstep(-.1,.45,R.y)),.55);}",
    "  c+=vC.a>.2&&vC.a<.5?base*3.4:vec3(0.);}",
    " if(uMode<.5&&uSub<.5){float wl=vW.y-pl;if(uMir>.5){float h=-wl;alpha=.62*exp(-h*.30)*smoothstep(.25,.62,vn(vec2(vW.x*.7+uT*.2,vW.y*4.5+uT*1.1))+.18*exp(-h));c=c*.62+vec3(.0,.02,.05);}else{c=mix(vec3(.95,.86,.80),c,smoothstep(.0,.035+.05*vn(vec2(vW.x*4.,uT)),wl));c*=mix(.72,1.,smoothstep(0.,.5,wl));}}",
    " c=tone(c);gl_FragColor=vec4(c,alpha);}"
  ].join("\n");

  var PT_V = COMMON + "attribute vec4 a;uniform float uPx;varying float o;void main(){float rg=26.;vec3 p=a.xyz*vec3(14.,rg,15.);p.x+=sin(uT*.13+a.w*40.)*.6;p.y=uCam.y+mod(p.y-uCam.y-uT*.10*(.4+a.w),rg)-rg*.5;p.x+=uCam.x-7.;float z=uCam.z-(p.z-1.);gl_Position=vec4((p.x-uCam.x)*uF*1.33/uAsp,(p.y-uCam.y)*uF*1.33+uShift*z,0.,z);float s=.5+a.w;gl_PointSize=clamp(uPx*s*22./z,1.,uPx*7.);o=(.10+.34*a.w)*smoothstep(-.4,-2.,p.y)*smoothstep(1.,3.,z);}";
  var PT_F = COMMON + "varying float o;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.72,.90,.95),o*smoothstep(1.,.1,r));}";

  function sh(t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { throw new Error(gl.getShaderInfoLog(x)); } return x; }
  function prog(vs, fs, attrs) {
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    attrs.forEach(function (a, i) { gl.bindAttribLocation(p, i, a); }); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { throw new Error(gl.getProgramInfoLog(p)); }
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return { p: p, u: u };
  }

  /* ---------- small maths ---------- */
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  /* monotone cubic through rows [x, v1, v2...] */
  function curve(rows) {
    var n = rows.length, k = rows[0].length - 1, m = [], i, j;
    for (j = 1; j <= k; j++) {
      var d = [], t = [];
      for (i = 0; i < n - 1; i++) { d[i] = (rows[i + 1][j] - rows[i][j]) / (rows[i + 1][0] - rows[i][0]); }
      for (i = 0; i < n; i++) { t[i] = i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]); }
      m[j] = t;
    }
    return function (x) {
      x = clamp(x, rows[0][0], rows[n - 1][0]); var a = 0; while (a < n - 2 && x > rows[a + 1][0]) { a++; }
      var h = rows[a + 1][0] - rows[a][0], s = (x - rows[a][0]) / h, s2 = s * s, s3 = s2 * s, o = [];
      for (var q = 1; q <= k; q++) { o.push((2 * s3 - 3 * s2 + 1) * rows[a][q] + (s3 - 2 * s2 + s) * h * m[q][a] + (-2 * s3 + 3 * s2) * rows[a + 1][q] + (s3 - s2) * h * m[q][a + 1]); }
      return o;
    };
  }
  /* smooth polyline sampler */
  function spline(pts) {
    var n = pts.length;
    return function (s) {
      var f = clamp(s, 0, 1) * (n - 1), i = Math.min(Math.floor(f), n - 2), t = f - i, P = function (k) { return pts[clamp(k, 0, n - 1)]; };
      var a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), o = [];
      for (var k = 0; k < 3; k++) { var A = a[k] || 0, B = b[k] || 0, C = c[k] || 0, D = d[k] || 0; o.push(.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t * t + (3 * B - A - 3 * C + D) * t * t * t)); }
      return o;
    };
  }

  /* ---------- meshes ---------- */
  function Mesh() { this.v = []; this.i = []; }
  Mesh.prototype.grid = function (nu, nv, fn, close) {
    var P = [], b = this.v.length / 12, i, j, a = this;
    for (i = 0; i <= nu; i++) { for (j = 0; j <= nv; j++) { P.push(fn(i / nu, j / nv)); } }
    var W = nv + 1, at = function (i, j) { if (close) { j = (j + nv) % nv; } else { j = clamp(j, 0, nv); } return P[clamp(i, 0, nu) * W + j].p; };
    for (i = 0; i <= nu; i++) { for (j = 0; j <= nv; j++) {
      var u0 = at(i - 1, j), u1 = at(i + 1, j), v0 = at(i, j - 1), v1 = at(i, j + 1);
      var ax = u1[0] - u0[0], ay = u1[1] - u0[1], az = u1[2] - u0[2], bx = v1[0] - v0[0], by = v1[1] - v0[1], bz = v1[2] - v0[2];
      var n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], l = Math.hypot(n[0], n[1], n[2]) || 1, q = P[i * W + j];
      a.v.push(q.p[0], q.p[1], q.p[2], n[0] / l, n[1] / l, n[2] / l, q.u[0], q.u[1], q.c[0], q.c[1], q.c[2], q.c[3]);
      if (i < nu && j < nv) { var o = b + i * W + j; a.i.push(o, o + 1, o + W, o + 1, o + W + 1, o + W); }
    } }
  };
  Mesh.prototype.poly = function (pts, c) { /* flat convex polygon */
    var b = this.v.length / 12, a = pts[0], B = pts[1], C = pts[pts.length - 1];
    var x = [B[0] - a[0], B[1] - a[1], B[2] - a[2]], y = [C[0] - a[0], C[1] - a[1], C[2] - a[2]], n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, me = this;
    pts.forEach(function (p) { me.v.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, 0, 0, c[0], c[1], c[2], c[3] || 0); });
    for (var i = 1; i < pts.length - 1; i++) { this.i.push(b, b + i, b + i + 1); }
  };
  Mesh.prototype.tube = function (a, b, r0, r1, c, seg) {
    var d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]); d = d.map(function (x) { return x / l; });
    var up = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0], s = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], sl = Math.hypot(s[0], s[1], s[2]); s = s.map(function (x) { return x / sl; });
    var t = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
    this.grid(1, seg || 6, function (u, v) { var r = lerp(r0, r1, u), A = v * 6.2832, cx = Math.cos(A) * r, sy = Math.sin(A) * r; return { p: [0, 1, 2].map(function (k) { return a[k] + (b[k] - a[k]) * u + s[k] * cx + t[k] * sy; }), u: [0, 0], c: c }; }, true);
  };
  Mesh.prototype.make = function () {
    var vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(this.i), gl.STATIC_DRAW); return { vb: vb, ib: ib, n: this.i.length };
  };

  /* Fish: x runs 0 at the tip of the snout to 1 at the fork of the tail, as fractions of length. */
  function hex(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); }
  function fishMesh(L, rows, fins) {
    var f = curve(rows), m = new Mesh(), x1 = rows[rows.length - 1][0];
    m.grid(96, 36, function (u, v) {
      var x = x1 * (u < .3 ? u * u * .5 / .3 + u * .5 : u), r = f(x), A = v * 6.28319, s = Math.sin(A), c = Math.cos(A), mid = (r[0] + r[1]) / 2, hh = (r[0] - r[1]) / 2;
      var y = mid + hh * s, z = r[2] * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), .86);
      return { p: [(.45 - x) * L, y * L, z * L], u: [x, (s + 1) / 2], c: [0, 0, 0, 0] };
    }, true);
    fins.forEach(function (n) {
      var A = spline(n.a), B = spline(n.b), c0 = hex(n.c[0]), c1 = hex(n.c[1]), sides = n.pair ? [1, -1] : [1];
      sides.forEach(function (sg) {
        m.grid(n.nu || 14, n.nv || 5, function (u, v) {
          var a = A(u), b = B(u), al = n.span ? v : u, ac = n.span ? u : v, bow = (n.bow || 0) * Math.sin(v * 3.1416);
          var p = [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2] || 0, b[2] || 0, v) + bow];
          return { p: [(.45 - p[0]) * L, p[1] * L, p[2] * L * sg], u: [ac, al], c: [lerp(c0[0], c1[0], al), lerp(c0[1], c1[1], al), lerp(c0[2], c1[2], al), (n.rays || 12) / 100] };
        });
      });
    });
    var o = m.make(); o.prof = f; return o;
  }

  function finlets(x0, x1, n, top, prof, c, size) {
    var out = []; for (var i = 0; i < n; i++) { var x = lerp(x0, x1, i / (n - 1)), y = prof(x)[top ? 0 : 1], s = top ? 1 : -1, z = size * (1 - .35 * i / n); out.push({ a: [[x, y - s * .003], [x + z * .55, y + s * z * .55], [x + z * 1.35, y + s * z * .72]], b: [[x + z * .75, y - s * .003], [x + z * .95, y + s * z * .25], [x + z * 1.35, y + s * z * .70]], c: c, nu: 4, nv: 2, rays: 3 }); } return out;
  }
  function tail(x, y0, tipx, tipy, fork, c, lead, rays) { /* two lobes, leading edge then trailing edge */
    return [1, -1].map(function (s) { return { a: [[x, y0 * s], [lerp(x, tipx, .20), lerp(y0, tipy, lead * .86) * s], [lerp(x, tipx, .52), lerp(y0, tipy, lead + .30) * s], [lerp(x, tipx, .80), lerp(y0, tipy, .92) * s], [tipx, tipy * s]], b: [[fork, 0], [lerp(fork, tipx, .10), tipy * .20 * s], [lerp(fork, tipx, .40), tipy * .48 * s], [lerp(fork, tipx, .78), tipy * .80 * s], [tipx + .002, tipy * .995 * s]], c: c, nu: 16, nv: 6, rays: rays || 9 }; });
  }

  /* ---------- painted skins: u snout to tail, v belly (0) to back (1); alpha = shine ---------- */
  function rnd(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function skin(prof, paint) {
    var W = 1024, H = 512, c = document.createElement("canvas"); c.width = W; c.height = H; var g = c.getContext("2d");
    var k = {
      g: g, W: W, H: H, r: rnd(7),
      grad: function (st) { var q = g.createLinearGradient(0, 0, 0, H); st.forEach(function (s) { q.addColorStop(1 - s[0], s[1]); }); g.fillStyle = q; g.fillRect(0, 0, W, H); },
      /* point given in body fractions (x, y) */
      at: function (x, y) { var p = prof(x), s = clamp((y - p[1]) / (p[0] - p[1]), 0, 1); return [x * W, (1 - s) * H]; },
      dot: function (x, y, r, col) { var p = prof(x), a = k.at(x, y); g.fillStyle = col; g.beginPath(); g.ellipse(a[0], a[1], r * W, r * H / (p[0] - p[1]), 0, 0, 7); g.fill(); },
      line: function (pts, w, col) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); pts.forEach(function (p, i) { var a = k.at(p[0], p[1]); if (i) { g.lineTo(a[0], a[1]); } else { g.moveTo(a[0], a[1]); } }); g.stroke(); },
      shade: function (x0, x1, c0, c1) { var q = g.createLinearGradient(x0 * W, 0, x1 * W, 0); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.fillRect(Math.min(x0, x1) * W, 0, Math.abs(x1 - x0) * W, H); },
      arc: function (x, y0, y1, b, w, col) { var p = []; for (var i = 0; i <= 14; i++) { var t = i / 14; p.push([x + b * Math.sin(t * 3.1416), lerp(y0, y1, t)]); } k.line(p, w, col); },
      gill: function (x, y0, y1, b, s) { [[26, .07], [15, .10], [7, .16], [2.5, .34]].forEach(function (q) { k.arc(x, y0, y1, b, q[0], 'rgba(8,26,48,' + q[1] * s + ')'); }); k.arc(x + .006, y0, y1, b, 5, 'rgba(235,248,255,' + .18 * s + ')'); },
      eye: function (x, y, r, iris) { k.dot(x, y, r * 1.22, "rgba(8,18,32,.75)"); k.dot(x, y, r, iris); k.dot(x, y, r * .62, "#05070c"); k.dot(x - r * .25, y + r * .32, r * .20, "#f4fbff"); }
    };
    paint(k);
    var d = g.getImageData(0, 0, W, H), a = d.data; for (var i = 0; i < a.length; i += 4) { var l = (a[i] + a[i + 1] + a[i + 2]) / 765; a[i + 3] = clamp(40 + l * 200, 0, 235); }
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(a.buffer));
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); return t;
  }

  var S = {};
  function build() {
    var r, f, i, x;
    /* Mahimahi, bull: near-vertical forehead, one long dorsal from the nape, deep fork. */
    r = [[0, .002, -.012, .004], [.006, .044, -.028, .015], [.02, .084, -.045, .025], [.045, .111, -.062, .035], [.09, .122, -.078, .043], [.16, .116, -.090, .047], [.28, .100, -.088, .046], [.42, .080, -.074, .040], [.58, .058, -.056, .030], [.74, .038, -.037, .020], [.86, .022, -.022, .012], [.93, .018, -.018, .008], [.96, .016, -.016, .003]];
    f = curve(r);
    var bT = [], eT = [], bA = [], eA = [], hT = [[.05, .012], [.09, .062], [.15, .088], [.24, .084], [.36, .070], [.5, .056], [.64, .044], [.78, .034], [.89, .026]], hA = [[.50, .010], [.53, .052], [.58, .044], [.68, .032], [.79, .026], [.89, .024]];
    hT.forEach(function (h) { bT.push([h[0], f(h[0])[0] - .006]); eT.push([h[0] + .02 + h[1] * .42, f(h[0])[0] + h[1]]); });
    hA.forEach(function (h) { bA.push([h[0], f(h[0])[1] + .006]); eA.push([h[0] + .015 + h[1] * .4, f(h[0])[1] - h[1]]); });
    S.mahi = { L: 1.25, w: [.060, 6.6, 6.0, 1.7], m: fishMesh(1.25, r, [
      { a: bT, b: eT, c: ["#1f7f8d", "#2a63d8"], nu: 60, nv: 5, span: 1, rays: 58 }, { a: bA, b: eA, c: ["#d9c33a", "#7fc6b0"], nu: 26, nv: 3, span: 1, rays: 27 },
      { a: [[.168, -.024, .044], [.19, -.012, .060], [.235, -.016, .072], [.31, -.060, .076]], b: [[.168, -.032, .044], [.19, -.046, .056], [.235, -.055, .068], [.311, -.061, .076]], c: ["#4f9f8a", "#cfd45a"], pair: 1, rays: 10 },
      { a: [[.165, -.086, .012], [.21, -.108, .018], [.30, -.122, .020]], b: [[.19, -.088, .012], [.235, -.100, .018], [.302, -.121, .020]], c: ["#2b7fb0", "#e8d94c"], pair: 1, rays: 5 }
    ].concat(tail(.945, .017, 1.145, .165, .995, ["#c8b83a", "#f2d73c"], .42))) };
    S.mahi.t = skin(f, function (k) {
      k.grad([[0, "#f4efb4"], [.16, "#f6e26a"], [.38, "#e6d944"], [.55, "#9fd05a"], [.70, "#35b190"], [.84, "#1586a8"], [1, "#0d5f9c"]]);
      k.shade(.0, .16, "rgba(60,150,120,.55)", "rgba(60,150,120,0)"); k.shade(1, .8, "rgba(240,215,60,.6)", "rgba(240,215,60,0)");
      for (var i = 0; i < 520; i++) { var x = .05 + k.r() * .87, p = f(x), y = lerp(p[1], p[0], .10 + k.r() * .80), s = (.0011 + k.r() * k.r() * .0034) * (x < .2 ? .8 : 1); k.dot(x, y, s, k.r() < .72 ? "rgba(16,92,190," + (.55 + k.r() * .4) + ")" : "rgba(120,240,214,.75)"); }
      k.gill(.148, .078, -.076, .022, .9);
      k.line([[.001, -.010], [.022, -.019], [.048, -.030], [.060, -.034]], 5, "rgba(10,40,60,.85)"); k.line([[.002, -.016], [.03, -.029], [.058, -.038]], 3, "rgba(255,255,220,.5)");
      k.line([[.15, .035], [.20, .050], [.26, .036], [.34, .016], [.5, .004], [.92, 0]], 2.5, "rgba(12,80,110,.55)");
      k.eye(.062, .016, .0112, "#d9c86a");
    });
    /* Ono: long spear head, low spiny dorsal, cobalt bars. */
    r = [[0, .002, -.002, .002], [.03, .012, -.014, .008], [.08, .025, -.028, .016], [.15, .040, -.044, .026], [.24, .055, -.058, .036], [.36, .063, -.066, .042], [.5, .061, -.064, .041], [.64, .048, -.050, .032], [.78, .028, -.030, .018], [.87, .014, -.015, .011], [.93, .010, -.010, .013], [.955, .012, -.012, .004]];
    f = curve(r); bT = []; eT = [];
    for (i = 0; i <= 25; i++) { x = lerp(.185, .525, i / 25); var h = lerp(.040, .026, i / 25) * smooth(0, .06, i / 25) * (1 - .8 * smooth(.9, 1, i / 25)); bT.push([x, f(x)[0] - .004]); eT.push([x + .016, f(x)[0] + h]); }
    S.ono = { L: 1.6, w: [.050, 6.2, 7.0, 2.3], m: fishMesh(1.6, r, [
      { a: bT, b: eT, c: ["#23508a", "#3f8fd6"], nu: 50, nv: 3, span: 1, rays: 25 },
      { a: [[.555, .054], [.585, .088], [.625, .108]], b: [[.625, .046], [.618, .064], [.628, .107]], c: ["#1d4576", "#33659f"], rays: 6 }, { a: [[.575, -.056], [.605, -.090], [.645, -.108]], b: [[.645, -.048], [.638, -.066], [.648, -.107]], c: ["#5d7f9d", "#9fb9cc"], rays: 6 },
      { a: [[.208, -.004, .034], [.235, .005, .046], [.305, -.016, .054]], b: [[.208, -.010, .034], [.235, -.018, .044], [.306, -.017, .054]], c: ["#24507f", "#4a7dab"], pair: 1, rays: 8 },
      { a: [[.232, -.056, .010], [.26, -.068, .012], [.285, -.074, .012]], b: [[.246, -.056, .010], [.268, -.064, .012], [.286, -.073, .012]], c: ["#8fa9bd", "#b8ccd8"], pair: 1, rays: 4 }
    ].concat(finlets(.655, .895, 9, true, f, ["#2a5c95", "#4a86c0"], .017), finlets(.670, .895, 9, false, f, ["#7f9db4", "#a9c0d0"], .015), tail(.94, .011, 1.045, .112, .985, ["#1d3f6b", "#2f5f94"], .40))) };
    S.ono.t = skin(f, function (k) {
      k.grad([[0, "#f3f7f8"], [.25, "#dde8ec"], [.45, "#b9d0dc"], [.62, "#7fb0cf"], [.76, "#2f78ad"], [.88, "#114a80"], [1, "#0a3463"]]);
      for (var i = 0; i < 27; i++) { var x = .20 + i * .0268 + (k.r() - .5) * .006, p = f(x), b = lerp(p[1], p[0], .16 + k.r() * .10); k.arc(x, p[0], b, .008, 9 - i * .10, "rgba(14,64,168,.80)"); k.arc(x + .001, p[0], b + .012, .008, 4, "rgba(60,150,245,.55)"); if (i % 4 === 2) { k.line([[x + .006, lerp(b, p[0], .55)], [x + .017, b + .006]], 6, "rgba(14,64,168,.7)"); } }
      k.gill(.196, .044, -.046, .014, 1);
      k.line([[.002, -.001], [.04, -.004], [.085, -.011], [.108, -.016]], 5, "rgba(10,30,55,.9)");
      k.line([[.20, .030], [.30, .034], [.345, .028], [.37, -.012], [.42, -.016], [.6, -.008], [.92, 0]], 2.2, "rgba(10,45,90,.55)");
      k.eye(.112, .008, .0088, "#cfd8da");
    });
    /* Ahi (yellowfin): deep shoulders, long sickle second dorsal and anal fins, yellow finlets. */
    r = [[0, .001, -.005, .004], [.02, .023, -.028, .018], [.06, .053, -.060, .042], [.12, .085, -.093, .064], [.20, .113, -.123, .083], [.30, .129, -.139, .093], [.40, .130, -.138, .093], [.52, .112, -.118, .079], [.64, .080, -.084, .055], [.76, .044, -.046, .030], [.86, .018, -.019, .016], [.91, .012, -.012, .021], [.945, .013, -.013, .005]];
    f = curve(r); bT = []; eT = [];
    for (i = 0; i <= 13; i++) { x = lerp(.265, .48, i / 13); bT.push([x, f(x)[0] - .005]); eT.push([x + .035 * (1 - i / 13) + .012, f(x)[0] + lerp(.088, .012, Math.pow(i / 13, .62)) * smooth(0, .05, i / 13 + .02)]); }
    S.ahi = { L: 1.55, w: [.048, 5.2, 7.4, 3.1], m: fishMesh(1.55, r, [
      { a: bT, b: eT, c: ["#40596b", "#c4a62f"], nu: 26, nv: 4, span: 1, rays: 13 },
      { a: [[.500, .112], [.545, .175], [.625, .245], [.735, .292]], b: [[.575, .094], [.592, .150], [.650, .222], [.737, .291]], c: ["#caa21c", "#f6d11f"], rays: 6 },
      { a: [[.530, -.112], [.575, -.180], [.655, -.250], [.765, -.300]], b: [[.605, -.092], [.622, -.152], [.680, -.226], [.767, -.299]], c: ["#d8b325", "#f9d928"], rays: 6 },
      { a: [[.258, .000, .088], [.29, .016, .108], [.36, .017, .124], [.45, .000, .132], [.555, -.040, .126]], b: [[.258, -.010, .088], [.29, -.026, .104], [.36, -.034, .118], [.45, -.037, .128], [.556, -.041, .126]], c: ["#1c3c5e", "#4d6470"], pair: 1, nu: 18, rays: 9 },
      { a: [[.285, -.132, .012], [.32, -.156, .016], [.375, -.172, .018]], b: [[.31, -.134, .012], [.335, -.150, .016], [.376, -.171, .018]], c: ["#b9a640", "#d9c659"], pair: 1, rays: 4 }
    ].concat(finlets(.610, .885, 9, true, f, ["#e2b81b", "#ffe04a"], .023), finlets(.635, .885, 9, false, f, ["#e2b81b", "#ffe04a"], .021), tail(.93, .012, 1.075, .205, .962, ["#4b5a55", "#b79a35"], .38))) };
    S.ahi.t = skin(f, function (k) {
      k.grad([[0, "#eef3f3"], [.22, "#dfe8ea"], [.42, "#c4d4da"], [.55, "#b7c08a"], [.63, "#c9a93c"], [.70, "#4a7d8c"], [.80, "#174f86"], [1, "#07264f"]]);
      for (var i = 0; i < 19; i++) { var x = .30 + i * .031, p = f(x); if (i % 2) { for (var j = 0; j < 7; j++) { k.dot(x + .004 * Math.sin(j), lerp(p[1], p[0], .10 + j * .055), .0022, "rgba(255,255,255,.75)"); } } else { k.arc(x, lerp(p[1], p[0], .46), lerp(p[1], p[0], .08), .010, 4, "rgba(255,255,255,.60)"); } }
      k.gill(.205, .084, -.094, .030, 1); k.gill(.165, .056, -.070, .020, .35);
      k.line([[.001, -.004], [.035, -.013], [.072, -.028], [.088, -.036]], 5, "rgba(12,26,44,.85)"); k.shade(0, .06, "rgba(20,50,80,.45)", "rgba(20,50,80,0)");
      k.line([[.22, .046], [.30, .062], [.42, .048], [.6, .020], [.92, 0]], 2, "rgba(10,40,70,.45)");
      k.eye(.098, .010, .0165, "#cfd6cf");
    });
    /* Blue marlin: round bill, falcate dorsal lobe that drops to a low ridge, two dorsals, two anals, twin keels. */
    r = [[0, .0022, -.0016, .0018], [.06, .0052, -.0036, .0048], [.108, .0088, -.0062, .0085], [.122, .0105, -.0165, .0115], [.16, .020, -.031, .020], [.20, .035, -.046, .028], [.25, .061, -.062, .037], [.31, .083, -.075, .044], [.38, .088, -.083, .047], [.48, .081, -.084, .046], [.60, .065, -.071, .038], [.72, .045, -.051, .028], [.83, .024, -.027, .016], [.90, .0145, -.0145, .0145], [.94, .013, -.013, .009], [.958, .012, -.012, .003]];
    f = curve(r); bT = []; eT = [];
    [[.243, .006], [.262, .060], [.285, .094], [.31, .090], [.34, .062], [.375, .038], [.42, .024], [.50, .017], [.60, .014], [.70, .012], [.755, .003]].forEach(function (h) { bT.push([h[0], f(h[0])[0] - .005]); eT.push([h[0] + .012 + h[1] * .52, f(h[0])[0] + h[1]]); });
    S.marlin = { L: 3.9, w: [.044, 5.6, 3.6, 2.7], m: fishMesh(3.9, r, [
      { a: bT, b: eT, c: ["#12306e", "#1b49a4"], nu: 64, nv: 5, span: 1, rays: 41 },
      { a: [[.795, .030], [.822, .050], [.862, .060]], b: [[.838, .022], [.845, .036], [.864, .059]], c: ["#173a72", "#24549a"], rays: 6 }, { a: [[.800, -.032], [.826, -.052], [.866, -.062]], b: [[.843, -.023], [.850, -.037], [.868, -.061]], c: ["#33567f", "#4d7299"], rays: 6 },
      { a: [[.628, -.066], [.652, -.112], [.700, -.146]], b: [[.712, -.052], [.698, -.090], [.703, -.145]], c: ["#21467a", "#2f5b94"], rays: 9 },
      { a: [[.278, -.034, .041], [.310, -.036, .058], [.365, -.068, .072], [.450, -.128, .074]], b: [[.279, -.044, .040], [.308, -.066, .054], [.360, -.095, .068], [.451, -.129, .074]], c: ["#1b3f77", "#2c5b98"], pair: 1, nu: 16, rays: 10 },
      { a: [[.300, -.073, .010], [.35, -.116, .014], [.405, -.150, .015]], b: [[.312, -.073, .010], [.364, -.108, .014], [.407, -.149, .015]], c: ["#1a3a6c", "#2a568f"], pair: 1, rays: 4 }
    ].concat(tail(.944, .012, 1.085, .190, .966, ["#122f66", "#1e4c94"], .36, 8))) };
    S.marlin.t = skin(f, function (k) {
      k.grad([[0, "#f6fafb"], [.24, "#e3ecf0"], [.40, "#b4cedd"], [.50, "#5f9ac4"], [.58, "#1f62a8"], [.72, "#0f3f86"], [1, "#081f4d"]]);
      k.shade(0, .19, "rgba(24,42,72,.95)", "rgba(24,42,72,.0)");
      for (var i = 0; i < 15; i++) { var x = .30 + i * .0415, p = f(x), n = 7; k.arc(x, lerp(p[1], p[0], .93), lerp(p[1], p[0], .24), .007, 8, "rgba(120,196,250,.30)"); for (var j = 0; j < n; j++) { k.dot(x + .007 * Math.sin(j / n * 3.1), lerp(p[1], p[0], .30 + j * .085), .0022, "rgba(150,215,255,.55)"); } }
      k.gill(.268, .056, -.056, .022, 1);
      k.line([[.108, -.0055], [.15, -.0075], [.185, -.013], [.206, -.020]], 5, "rgba(6,16,36,.9)");
      k.eye(.200, .005, .0100, "#b9d6e2");
    });
    /* Slender metal jig */
    r = [[0, .004, -.004, .004], [.08, .035, -.035, .022], [.4, .075, -.065, .04], [.75, .05, -.045, .03], [1, .006, -.006, .006]]; f = curve(r);
    S.jig = { L: .5, w: [0, 0, 0, 1], m: fishMesh(.5, r, [{ a: [[1, .01], [1.09, -.01], [1.13, -.06]], b: [[1, -.004], [1.07, -.02], [1.115, -.06]], c: ["#d8dde2", "#ffffff"], nu: 6, nv: 2, rays: 3 }]) };
    S.jig.t = skin(f, function (k) { k.grad([[0, "#ffffff"], [.45, "#e8f1f4"], [.56, "#ff5a4a"], [.72, "#ff3b6b"], [1, "#1b5fd0"]]); k.eye(.12, .008, .02, "#ffe04a"); });
    S.boat = boat();
  }

  /* ---------- a 12 metre sportfisher ---------- */
  function boat() {
    var m = new Mesh(), white = [.93, .94, .95, 0], navy = [.10, .20, .38, 0], glass = [.07, .10, .15, .8], wood = [.62, .42, .25, 0], metal = [.72, .75, .78, 0], lamp = [1, .80, .45, .3], dark = [.10, .11, .13, 0];
    /* hull stations: x, sheer y, sheer half beam, chine y, chine half beam, keel y */
    var H = curve([[-6, 1.12, 1.95, .05, 1.78, -.62], [-3.5, 1.10, 2.12, .02, 1.92, -.78], [-1, 1.30, 2.16, .05, 1.90, -.86], [1.5, 1.62, 2.06, .16, 1.62, -.84], [3.6, 1.95, 1.62, .42, 1.02, -.66], [5.2, 2.22, .92, .80, .42, -.20], [6.1, 2.38, .34, 1.30, .10, .72], [6.6, 2.46, .02, 2.05, .01, 1.85]]);
    [1, -1].forEach(function (s) {
      m.grid(44, 14, function (u, v) {
        var x = lerp(-6, 6.6, u), q = H(x), y, z;
        if (v < .35) { var t = v / .35; y = lerp(q[4], q[2], t); z = q[3] * t; } else { t = (v - .35) / .65; y = lerp(q[2], q[0], t); z = lerp(q[3], q[1], Math.pow(t, lerp(.75, 1.5, smooth(1, 5.5, x)))); }
        return { p: [x, y, z * s], u: [y - .10 * smooth(2, 6.4, x), v], c: [1, 1, 1, .6] };
      });
    });
    /* transom, foredeck, cockpit sole */
    var q = H(-6); m.poly([[-6, q[4], 0], [-6, q[2], q[3]], [-6, q[0], q[1]], [-6, q[0], -q[1]], [-6, q[2], -q[3]]], navy);
    m.grid(26, 4, function (u, v) { var x = lerp(-1.4, 6.55, u), q = H(x), z = lerp(-1, 1, v) * q[1]; return { p: [x, q[0] + .10 * (1 - Math.pow(v * 2 - 1, 2)), z], u: [0, 0], c: white }; });
    m.poly([[-6, .55, -1.9], [-1.4, .55, -2.1], [-1.4, .55, 2.1], [-6, .55, 1.9]], [.72, .64, .52, 0]);
    /* a body extruded from a side profile, narrower at the top */
    function block(pts, w, tum, c) {
      var ys = pts.map(function (p) { return p[1]; }), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys), wd = function (p) { return w - tum * (p[1] - y0) / (y1 - y0) - (p[2] || 0); };
      m.poly(pts.map(function (p) { return [p[0], p[1], wd(p)]; }), c); m.poly(pts.slice().reverse().map(function (p) { return [p[0], p[1], -wd(p)]; }), c);
      pts.forEach(function (p, i) { var n = pts[(i + 1) % pts.length]; m.poly([[p[0], p[1], wd(p)], [p[0], p[1], -wd(p)], [n[0], n[1], -wd(n)], [n[0], n[1], wd(n)]], c); });
    }
    block([[-1.5, 1.0], [3.7, 1.95, .35], [2.35, 2.85, .1], [1.95, 3.08], [-1.5, 3.08]], 1.72, .22, white);
    [1, -1].forEach(function (s) { /* side glass and a lit cabin door */
      m.poly([[-1.0, 2.12, 1.625 * s], [2.72, 2.24, 1.50 * s], [2.05, 2.80, 1.555 * s], [-1.0, 2.80, 1.555 * s]], glass);
      m.poly([[-1.0, 2.10, 1.632 * s], [-.92, 2.10, 1.632 * s], [-.92, 2.82, 1.562 * s], [-1.0, 2.82, 1.562 * s]], white);
      m.poly([[.70, 2.12, 1.632 * s], [.78, 2.12, 1.632 * s], [.78, 2.82, 1.562 * s], [.70, 2.82, 1.562 * s]], white);
    });
    m.poly([[-1.53, .62, .95], [-1.53, .62, .15], [-1.53, 2.75, .15], [-1.53, 2.75, .95]], lamp); m.poly([[-1.53, 1.5, -.2], [-1.53, 1.5, -1.2], [-1.53, 2.7, -1.2], [-1.53, 2.7, -.2]], glass);
    m.poly([[3.50, 2.14, 1.16], [3.50, 2.14, -1.16], [2.50, 2.80, -1.28], [2.50, 2.80, 1.28]], glass);
    /* overhang and flybridge */
    block([[-2.5, 3.08], [2.0, 3.08], [2.0, 3.18], [-2.5, 3.18]], 1.72, 0, white);
    block([[-1.0, 3.18], [1.95, 3.18, .15], [1.55, 3.98, .1], [-1.0, 3.70]], 1.50, .12, white);
    m.poly([[-.9, 3.60, 1.462], [1.62, 3.80, 1.33], [1.58, 3.90, 1.32], [-.9, 3.70, 1.45]], navy); m.poly([[-.9, 3.60, -1.462], [1.62, 3.80, -1.33], [1.58, 3.90, -1.32], [-.9, 3.70, -1.45]], navy);
    block([[-1.55, 5.28], [1.35, 5.34], [1.45, 5.42], [1.3, 5.48], [-1.55, 5.42]], 1.40, .05, white);
    [1, -1].forEach(function (s) {
      m.tube([1.35, 3.95, 1.30 * s], [1.05, 5.32, 1.22 * s], .035, .035, metal); m.tube([-.95, 3.70, 1.36 * s], [-1.15, 5.30, 1.28 * s], .035, .035, metal); m.tube([.2, 3.86, 1.36 * s], [-.1, 5.30, 1.28 * s], .03, .03, metal);
      m.tube([-2.4, 3.18, 1.62 * s], [-2.5, 1.12, 1.85 * s], .035, .035, metal);
      /* tower legs, outriggers, bow rail */
      m.tube([.9, 5.45, 1.1 * s], [.35, 7.05, .55 * s], .03, .026, metal); m.tube([-1.1, 5.42, 1.1 * s], [-.45, 7.05, .55 * s], .03, .026, metal);
      m.tube([.65, 6.2, .84 * s], [-.75, 6.2, .84 * s], .02, .02, metal);
      m.tube([.55, 2.05, 1.78 * s], [-2.9, 8.9, 3.5 * s], .040, .012, metal, 5);
      for (var i = 0; i < 6; i++) { var x = 1.6 + i * .84, a = H(x), b = H(Math.min(x + .84, 6.5)); m.tube([x, a[0], a[1] * .94 * s], [x, a[0] + .55, a[1] * .92 * s], .016, .016, metal, 5); m.tube([x, a[0] + .55, a[1] * .92 * s], [Math.min(x + .84, 6.5), b[0] + .55, b[1] * .92 * s], .020, .020, metal, 5); }
      /* rods in the covering boards */
      m.tube([-3.0, 1.1, 1.98 * s], [-3.7, 3.3, 2.35 * s], .024, .008, dark, 5); m.tube([-4.3, 1.1, 1.94 * s], [-5.2, 3.2, 2.4 * s], .024, .008, dark, 5);
    });
    block([[-.75, 7.05], [.65, 7.05], [.62, 7.12], [-.72, 7.12]], .72, .02, white);
    m.tube([-.5, 7.12, .4], [-.62, 9.3, .4], .012, .006, white, 4); m.tube([.4, 7.12, 0], [.4, 7.45, 0], .02, .02, metal, 5); m.tube([.34, 7.45, 0], [.46, 7.55, 0], .055, .055, lamp, 6);
    block([[-.2, 5.48], [.5, 5.48], [.45, 5.68], [-.15, 5.68]], .36, .06, white);
    /* helm chair and a fighting chair */
    block([[-.45, 3.7], [-.05, 3.7], [-.05, 4.25], [-.14, 4.25], [-.16, 3.95], [-.45, 3.95]], .30, 0, [.55, .57, .60, 0]);
    m.tube([-3.9, .55, 0], [-3.9, 1.15, 0], .07, .06, metal); block([[-4.25, 1.15], [-3.5, 1.15], [-3.35, 1.95], [-3.5, 1.95], [-3.62, 1.27], [-4.25, 1.27]], .34, 0, wood);
    /* a deckhand and an angler with a bent rod on the near side */
    function person(x, y, z, lean, top, legs) {
      m.tube([x - .09, y, z], [x - .05 + lean * .5, y + .82, z], .085, .10, legs, 7); m.tube([x + .12, y, z], [x + .05 + lean * .5, y + .82, z], .085, .10, legs, 7);
      m.tube([x + lean * .5, y + .78, z], [x + lean, y + 1.38, z], .15, .20, top, 9); m.tube([x + lean, y + 1.38, z], [x + lean * 1.05, y + 1.50, z], .14, .06, top, 8); m.tube([x + lean * 1.06, y + 1.46, z], [x + lean * 1.12, y + 1.76, z], .095, .10, [.55, .38, .28, 0], 8); m.tube([x + lean * 1.12, y + 1.70, z], [x + lean * 1.14, y + 1.82, z], .115, .07, navy, 8);
    }
    person(-5.15, .62, 1.35, -.10, [.80, .25, .16, 0], [.24, .27, .32, 0]); person(-2.5, .60, .9, .05, [.25, .55, .62, 0], [.55, .50, .40, 0]);
    m.tube([-5.2, 1.85, 1.35], [-5.62, 1.62, 1.75], .05, .045, [.55, .38, .28, 0], 6); m.tube([-5.18, 1.90, 1.2], [-5.95, 1.92, 1.80], .05, .045, [.55, .38, .28, 0], 6);
    var R = spline([[-5.45, 1.50, 1.66], [-5.95, 1.92, 1.82], [-6.45, 2.42, 1.98], [-6.95, 2.72, 2.14], [-7.30, 2.70, 2.24]]);
    for (var i = 0; i < 9; i++) { m.tube(R(i / 9), R((i + 1) / 9), lerp(.030, .010, i / 9), lerp(.030, .010, (i + 1) / 9), dark, 5); }
    m.tube([-5.86, 1.72, 1.72], [-5.86, 1.72, 1.92], .09, .09, [.80, .62, .25, 0], 8);
    var o = m.make(); o.tip = [-7.30, 2.70, 2.24]; return o;
  }

  /* ---------- scene state ---------- */
  var FT = 3.28084, MAX = 300, bg, ln, ms, pt, quad, pts, lineBuf;
  var ACTS = [ /* depth in feet, side it turns to, near point */
    { k: "mahi", ft: 20, label: "a-mahi" }, { k: "ono", ft: 58, label: "a-ono" }, { k: "marlin", ft: 130, label: "a-marlin" }, { k: "ahi", ft: 250, label: "a-ahi" }];
  var KEY = curve([[0, 0], [1, 0], [3.6, 7], [6.5, 16], [10, 25], [13.5, 52], [17, 64], [20.5, 118], [25.5, 140], [30, 238], [35.5, 262], [39, 300]]);
  var END = 39, REST = 43, UP = 48, LOOP = 54;
  var st = { t: 0, clock: 0, auto: true, ft: 0, vis: true, scale: 1, on: false };
  var W, H, asp, F, shift, D, wide, laneX;

  function layout() {
    var w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) { return; }
    var pr = grab ? grab.pr || 1 : Math.min(window.devicePixelRatio || 1, 1.75) * st.scale; W = Math.round(w * pr); H = Math.round(h * pr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    asp = w / h; wide = smooth(.75, 1.5, asp); D = lerp(27, 21, wide);
    var span = lerp(15.8, 27.5, wide); if (asp > 1.9) { span *= asp / 1.9; } F = D * 2 * asp / span; shift = lerp(.075, .02, wide); laneX = lerp(0, 4.6, wide) * (asp > 1.9 ? asp / 1.9 : 1);
  }
  function mat(x, y, z, yaw, pitch, roll) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    /* roll about x, then pitch about z, then yaw about y */
    return new Float32Array([cy * cp, sp, -sy * cp, 0, -cy * sp * cr + sy * sr, cp * cr, sy * sp * cr + cy * sr, 0, cy * sp * sr + sy * cr, -cp * sr, -sy * sp * sr + cy * cr, 0, x, y, z, 1]);
  }
  function mul(M, p) { return [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]]; }
  function base(P, camY) { gl.useProgram(P.p); gl.uniform3f(P.u.uCam, 0, camY, D); gl.uniform1f(P.u.uT, st.clock); gl.uniform1f(P.u.uF, F); gl.uniform1f(P.u.uShift, shift); gl.uniform1f(P.u.uAsp, asp); }
  function bindMesh(o) {
    gl.bindBuffer(gl.ARRAY_BUFFER, o.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.ib);
    [[3, 0], [3, 12], [2, 24], [4, 32]].forEach(function (a, i) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[0], gl.FLOAT, false, 48, a[1]); });
  }
  function drawFish(s, M, sub, fill, speed) {
    bindMesh(s.m); var u = ms.u; gl.uniformMatrix4fv(u.uM, false, M); gl.uniform4f(u.uW, s.w[0], s.w[1], st.clock * s.w[2] * (speed || 1), s.w[3]); gl.uniform1f(u.uLen, s.L); gl.uniform1f(u.uSub, 1); gl.uniform1f(u.uMode, 1); gl.uniform1f(u.uFill, fill);
    gl.bindTexture(gl.TEXTURE_2D, s.t); gl.drawElements(gl.TRIANGLES, s.m.n, gl.UNSIGNED_SHORT, 0);
  }
  /* A fish swims an oval round the line; ph = 0 is the closest point, side-on to us. */
  function swim(s, cx, y, cz, rx, rz, ph, dir, fill, sc) {
    var x = cx + rx * Math.sin(ph) * dir, z = cz + rz * Math.cos(ph), dx = rx * Math.cos(ph) * dir, dz = -rz * Math.sin(ph);
    var yaw = Math.atan2(-dz, dx), t = st.clock; drawFish(s, mat(x, y + Math.sin(t * .7 + cx) * .10, z, yaw, Math.sin(t * .55 + cx * 3) * .035, Math.sin(t * .8 + cx) * .05 - dir * .06), 1, fill, sc);
  }

  function follow(d) { var q = d - 1.2; return q <= 0 ? 0 : q * q / (q + 1.4); }
  function camAt(ft) { return .34 - follow(ft / FT); }
  /* height that puts something at distance z on a chosen line of the screen (0 middle, -1 bottom) */
  function hy(ft, z, v) { return camAt(ft) + (v - shift) * z / (F * 1.33); }
  function frame() {
    var d = st.ft / FT, camY = .34 - follow(d), t = st.clock, i;
    if (!grab || !grab.fix) { camY += Math.sin(t * .8) * .05; }
    gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    base(bg, camY); full(); gl.enable(gl.DEPTH_TEST);

    /* particles in the water */
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (camY < -1.2) { base(pt, camY); gl.uniform1f(pt.u.uPx, W / cv.clientWidth); gl.bindBuffer(gl.ARRAY_BUFFER, pts); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, 260); }
    gl.depthMask(true);

    base(ms, camY); gl.uniform2f(ms.u.uRes, W, H); gl.uniform1i(ms.u.uTex, 0);
    /* boat, drawn once through air and once through water, so the hull breaks at the line */
    var bx = lerp(.45, 4.9, wide) * (asp > 1.9 ? asp / 1.9 : 1), by = -.02 + Math.sin(t * .95) * .10 + Math.sin(t * .53) * .06, BM = mat(bx, by - .88, 0, .42 + Math.sin(t * .21) * .02, Math.sin(t * .95 + .9) * .030, Math.sin(t * .72) * .055), tip = mul(BM, S.boat.tip), BU = BM.slice(); BU[13] += .84;
    if (camY > -60) {
      bindMesh(S.boat); gl.uniformMatrix4fv(ms.u.uM, false, BM); gl.uniform4f(ms.u.uW, 0, 0, 0, 1); gl.uniform1f(ms.u.uLen, 1); gl.uniform1f(ms.u.uMode, 0); gl.uniform1f(ms.u.uFill, .0);
      if (camY > -2) {
        gl.uniform1f(ms.u.uSub, 0); gl.uniform1f(ms.u.uMir, 1); gl.depthMask(false); gl.drawElements(gl.TRIANGLES, S.boat.n, gl.UNSIGNED_SHORT, 0); gl.depthMask(true);
        gl.uniform1f(ms.u.uMir, 0); gl.drawElements(gl.TRIANGLES, S.boat.n, gl.UNSIGNED_SHORT, 0);
      }
      gl.uniformMatrix4fv(ms.u.uM, false, BU); gl.uniform1f(ms.u.uSub, 1); gl.uniform1f(ms.u.uFill, .10); gl.uniform1f(ms.u.uMir, -1); gl.drawElements(gl.TRIANGLES, S.boat.n, gl.UNSIGNED_SHORT, 0); gl.uniform1f(ms.u.uMir, 0);
    }
    /* lure and line */
    var lx = lerp(tip[0], laneX, smooth(0, 14, d) * lerp(1, .78, smooth(0, 10, d))), lz = lerp(tip[2], 8.5, smooth(0, 10, d)), ly = lerp(tip[1] - .5, -d - .35, smooth(0, .8, d)), fl = d > .8 ? 1 : .2;
    var jx = lx + Math.sin(t * 2.3) * .10 * fl, JM = mat(jx, ly, lz, Math.sin(t * 1.7) * .8 * fl, 1.35 + Math.sin(t * 3.1) * .35 * fl, t * 1.3 * fl);
    var jv = S.jig; if (d < .8) { bindMesh(jv.m); gl.uniformMatrix4fv(ms.u.uM, false, JM); gl.uniform4f(ms.u.uW, 0, 0, 0, 1); gl.uniform1f(ms.u.uLen, jv.L); gl.uniform1f(ms.u.uMode, 1); gl.uniform1f(ms.u.uSub, 0); gl.bindTexture(gl.TEXTURE_2D, jv.t); gl.drawElements(gl.TRIANGLES, jv.m.n, gl.UNSIGNED_SHORT, 0); }
    else { drawFish(jv, JM, 1, .9); }
    if (!grab || !grab.noline) { rope(tip, [jx, ly + .2, lz], camY); }

    /* cast */
    var near = D - lerp(9.6, 8.6, wide), ft = st.ft, ease = function (a, k) { var q = (ft - a) * k; return q / (1 + Math.abs(q) * .16); };
    var mid = lerp(-.10, -.12, wide), K = asp / (F * 1.33), u = lerp(0, .24, wide), X = function (z, o) { return (u + (o || 0)) * z * K; };
    /* the big one, cruising under the boat before anyone knows it is there */
    if (ft < 60) { var g = grab && grab.open !== undefined ? grab.open : -.06 + st.t * .045 + ft * .045, zo = lerp(10.6, 9.4, wide); if (g < 2.6) { swim(S.marlin, X(zo, lerp(.17, .24, wide)), hy(0, zo, lerp(-.37, -.55, wide)), D - zo - 6, lerp(8, 10, wide), 6, g, 1, .34, .8); } }
    if (ft < 75) { var pm = ease(20, .10) + Math.sin(t * .23) * .05, z1 = lerp(4.2, 3.7, wide); swim(S.mahi, X(z1), hy(20, z1, mid), D - z1 - 5.4, 5, 5.4, pm - .1, -1, .42); swim(S.mahi, X(7.4, .2), hy(20, 7.4, mid - .42), D - 7.4 - 4.5, 5.2, 4.5, pm - .62, -1, .30); }
    if (ft > 22 && ft < 130) { var po = ease(58, .075) + Math.sin(t * .2) * .04, z2 = lerp(5.6, 4.1, wide); swim(S.ono, X(z2), hy(58, z2, mid), D - z2 - 5.6, 6, 5.6, po, 1, .44); swim(S.ono, X(9, -.2), hy(58, 9, mid - .36), D - 9 - 5, 6, 5, po - .45, 1, .3); }
    if (ft > 72 && ft < 235) { var pk = ease(130, .050) + Math.sin(t * .17) * .05, z3 = lerp(10.0, 6.5, wide); swim(S.marlin, X(z3), hy(130, z3, mid), D - z3 - 7, 9, 7, pk, -1, .52, .9); }
    if (ft > 165) { var pa = ease(252, .034) + Math.sin(t * .16) * .08, z4 = lerp(5.4, 4.5, wide); for (i = 0; i < 7; i++) { var zi = z4 + [0, 2.2, 3.4, 5, 5.5, 4, 7][i]; swim(S.ahi, X(zi, (i % 3 - 1) * .12), hy(252, zi, mid + [0, -.36, .34, .10, -.52, .50, -.14][i]), D - zi - 6, 6.4, 6, pa + [0, -.30, .34, -.62, .42, -.55, .15][i], 1, i ? .36 : .50); } }

    /* water on the glass */
    var ly0 = (-camY) * F / 3 + shift; if (ly0 < 1.6) { gl.disable(gl.DEPTH_TEST); base(ln, camY); gl.uniform1f(ln.u.uPx, 2 / cv.clientHeight); full(); }
    gl.disable(gl.BLEND);
  }
  function full() { gl.bindBuffer(gl.ARRAY_BUFFER, quad); for (var i = 1; i < 4; i++) { gl.disableVertexAttribArray(i); } gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  var ropeV = new Float32Array(25 * 2 * 12), ropeO = null;
  function rope(a, b, camY) { /* one thin ribbon from rod tip to lure, a constant width on screen */
    var n = 24, top = [a[0], Math.min(a[1], camY + 24), a[2]], k = a[1] > camY + 24 ? (a[1] - (camY + 24)) / (a[1] - b[1]) : 0; top[0] = lerp(a[0], b[0], k); top[2] = lerp(a[2], b[2], k);
    for (var i = 0; i <= n; i++) { var s = i / n, x = lerp(top[0], b[0], s) + Math.sin(s * 3.1416) * .16 * Math.sin(st.clock * .5), y = lerp(top[1], b[1], s), z = lerp(top[2], b[2], s), w = (D - z) * .0011; for (var j = 0; j < 2; j++) { ropeV.set([x + (j ? w : -w), y, z, 0, .3, 1, 0, 0, .80, .93, .95, 0], (i * 2 + j) * 12); } }
    if (!ropeO) { var id = []; for (i = 0; i < n; i++) { id.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } ropeO = { vb: gl.createBuffer(), ib: gl.createBuffer(), n: id.length }; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ropeO.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(id), gl.STATIC_DRAW); }
    gl.bindBuffer(gl.ARRAY_BUFFER, ropeO.vb); gl.bufferData(gl.ARRAY_BUFFER, ropeV, gl.DYNAMIC_DRAW); bindMesh(ropeO);
    gl.uniformMatrix4fv(ms.u.uM, false, mat(0, 0, 0, 0, 0, 0)); gl.uniform4f(ms.u.uW, 0, 0, 0, 1); gl.uniform1f(ms.u.uMode, 0); gl.uniform1f(ms.u.uFill, .7);
    for (i = 0; i < 2; i++) { gl.uniform1f(ms.u.uSub, i); gl.drawElements(gl.TRIANGLES, ropeO.n, gl.UNSIGNED_SHORT, 0); }
  }

  /* ---------- page furniture ---------- */
  var num = document.getElementById("depth-n"), rail = document.getElementById("depth"), pause = document.getElementById("dive-pause"), copy = document.getElementById("dive-top"), lab = {}, lastN = -1, scrub = null, held = false;
  ACTS.forEach(function (a) { lab[a.k] = document.getElementById(a.label); });
  function auto(t) { t = t % LOOP; return t < END ? KEY(t)[0] : t < REST ? MAX : t < UP ? MAX * (1 - smooth(REST, UP, t)) : 0; }
  function scrollFt() { var run = host.offsetHeight - pin.offsetHeight; if (run < 40) { return 0; } return clamp((60 - host.getBoundingClientRect().top) / run, 0, 1) * MAX; }
  function ui() {
    var n = Math.round(st.ft); if (n !== lastN) { lastN = n; if (num) { num.textContent = n; } if (rail && !held) { rail.value = n; } if (rail) { rail.style.setProperty("--p", (n / MAX * 100) + "%"); rail.setAttribute("aria-valuetext", n + " feet"); } }
    ACTS.forEach(function (a) { var w = a.ft < 40 ? 9 : a.ft < 100 ? 16 : 32; if (lab[a.k]) { lab[a.k].classList.toggle("on", Math.abs(st.ft - a.ft) < w); } });
    if (copy) { var y = smooth(9, 34, st.ft); copy.style.transform = "translate3d(0," + (-y * 60) + "vh,0)"; copy.style.opacity = 1 - smooth(16, 30, st.ft); copy.style.visibility = st.ft > 32 ? "hidden" : ""; }
  }

  var last = 0, slow = 0, seen = 0, raf = 0;
  function tick(now) {
    raf = requestAnimationFrame(tick); var dt = Math.min((now - last) / 1000 || .016, .1); last = now;
    if (seen++ > 30 && seen < 400) { slow = slow * .95 + dt * .05; if (seen % 60 === 0 && slow > .024 && st.scale > .55) { st.scale *= .8; layout(); } }
    st.clock += dt; if (st.auto) { st.t += dt; }
    var goal = scrub !== null ? scrub : auto(st.t), s = scrollFt(); if (s > goal) { goal = s; if (scrub === null && st.auto && st.t % LOOP > END) { st.t = END - 1; } }
    st.ft += (goal - st.ft) * (1 - Math.exp(-dt * (scrub !== null || s ? 5 : 12))); frame(); ui();
    if (!st.on) { st.on = true; host.classList.add("is-live"); }
  }
  function run(on) { if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } }

  function start() {
    try {
      bg = prog(BG_V, BG_F, ["p"]); ln = prog(BG_V, LN_F, ["p"]); ms = prog(MS_V, MS_F, ["a_p", "a_n", "a_u", "a_c"]); pt = prog(PT_V, PT_F, ["a"]);
      quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var r = rnd(11), a = []; for (var i = 0; i < 1040; i++) { a.push(r()); } pts = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pts); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
      build();
    } catch (e) { host.classList.add("is-still"); if (window.console && grab) { console.log(e.message); } return; }
    layout();
    if (grab) { window.__shot = function (o) { for (var k in o) { grab[k] = o[k]; } st.ft = o.ft || 0; st.clock = o.clock === undefined ? 2 : o.clock; st.t = o.t || 0; layout(); frame(); ui(); host.classList.add("is-live"); }; window.__shot(grab); return; }
    window.addEventListener("resize", layout);
    if (rail) {
      var set = function () { scrub = +rail.value; }; rail.addEventListener("input", set); rail.addEventListener("pointerdown", function () { held = true; }); window.addEventListener("pointerup", function () { held = false; });
    }
    /* drag the water with a mouse; on touch, scrolling the page does the same job */
    var y0 = null, f0 = 0; cv.addEventListener("pointerdown", function (e) { if (e.pointerType === "mouse") { y0 = e.clientY; f0 = st.ft; cv.setPointerCapture(e.pointerId); cv.classList.add("grab"); } });
    cv.addEventListener("pointermove", function (e) { if (y0 !== null) { scrub = clamp(f0 + (y0 - e.clientY) * .45, 0, MAX); } });
    var drop = function () { y0 = null; cv.classList.remove("grab"); }; cv.addEventListener("pointerup", drop); cv.addEventListener("pointercancel", drop);
    if (pause) { pause.hidden = false; pause.addEventListener("click", function () { var on = pause.getAttribute("aria-pressed") !== "true"; pause.setAttribute("aria-pressed", String(on)); pause.classList.toggle("paused", on); st.auto = !on; scrub = null; if (on) { scrub = st.ft; run(false); } else { scrub = null; st.t = nearT(st.ft); run(true); } }); }
    var inV = true, sync = function () { var p = pause && pause.getAttribute("aria-pressed") === "true"; run(inV && !document.hidden && !p); };
    if ("IntersectionObserver" in window) { new IntersectionObserver(function (e) { inV = e[0].isIntersecting; sync(); }).observe(host); }
    document.addEventListener("visibilitychange", sync); cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); run(false); host.classList.remove("is-live"); host.classList.add("is-still"); });
    run(true);
  }
  function nearT(ft) { for (var t = 0; t < END; t += .1) { if (KEY(t)[0] >= ft) { return t; } } return END; }
  /* the still frame paints first, then the scene takes over */
  if (grab) { start(); } else { requestAnimationFrame(function () { setTimeout(start, 30); }); }
})();
