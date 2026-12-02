// Repair a cutout: alpha = max(model alpha, colour-difference-from-background mask [, convex hull of a colour]).
import sharp from 'sharp';
const [srcJpg, cutPng, outPng, lo='30', hi='70', hullColour=''] = process.argv.slice(2);
const src = await sharp(srcJpg).raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = src.info; const s = src.data;
const cut = await sharp(cutPng).ensureAlpha().raw().toBuffer(); // RGBA
const A = i => cut[i*4+3] / 255;
// region where the object may be: model alpha > 0.03, dilated ~25px
const reg = new Uint8Array(W*H);
for (let i=0;i<W*H;i++) if (A(i) > 0.03) reg[i]=1;
const dil = (m, r) => { const o=new Uint8Array(W*H); for(let y=0;y<H;y++)for(let x=0;x<W;x++){ if(!m[y*W+x])continue; for(let dy=-r;dy<=r;dy+=r>>1||1)for(let dx=-r;dx<=r;dx+=r>>1||1){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<W&&Y<H)o[Y*W+X]=1;} } return o; };
let region = reg; for (let k=0;k<5;k++) region = dil(region, 5);
// background: quadratic fit per channel on pixels outside region (sampled)
const rows=[], vals=[[],[],[]];
for (let y=0;y<H;y+=6) for (let x=0;x<W;x+=6){ const i=y*W+x; if(region[i])continue; const u=x/W,v=y/H; rows.push([1,u,v,u*u,v*v,u*v]); for(let c=0;c<3;c++) vals[c].push(s[i*3+c]); }
const solve = (X, yv) => { const n=6, M=Array.from({length:n},()=>new Array(n+1).fill(0));
  for (let r=0;r<X.length;r++) for(let a=0;a<n;a++){ for(let b=0;b<n;b++) M[a][b]+=X[r][a]*X[r][b]; M[a][n]+=X[r][a]*yv[r]; }
  for (let c=0;c<n;c++){ let p=c; for(let r=c+1;r<n;r++) if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r; [M[c],M[p]]=[M[p],M[c]]; for(let r=0;r<n;r++){ if(r===c)continue; const f=M[r][c]/M[c][c]; for(let k=c;k<=n;k++) M[r][k]-=f*M[c][k]; } }
  return M.map((r,i)=>r[n]/r[i]); };
const coef = vals.map(v => solve(rows, v));
const bg = (x,y,c) => { const u=x/W,v=y/H, f=[1,u,v,u*u,v*v,u*v]; return f.reduce((a,t,k)=>a+t*coef[c][k],0); };
const L=+lo, Hh=+hi, ss=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const out = Buffer.from(cut);
// optional convex hull of pixels matching a colour (e.g. red stripes of the popper cone)
let hull = null;
if (hullColour === 'red') {
  const pts=[]; for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x; if(!region[i])continue; const r=s[i*3],g=s[i*3+1],b=s[i*3+2]; if(r>140&&g<90&&b<110&&r-g>80) pts.push([x,y]);}
  // keep the biggest blob only: discard points far from the median (confetti has no red anyway)
  pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]); const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const lw=[]; for(const p of pts){while(lw.length>=2&&cr(lw[lw.length-2],lw[lw.length-1],p)<=0)lw.pop();lw.push(p);}
  const up=[]; for(const p of [...pts].reverse()){while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p);}
  hull = lw.slice(0,-1).concat(up.slice(0,-1));
  console.log('hull pts', hull.length);
}
const inHull = (x,y) => { if(!hull) return false; let ins=false; for(let i=0,j=hull.length-1;i<hull.length;j=i++){const [xi,yi]=hull[i],[xj,yj]=hull[j]; if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi)) ins=!ins;} return ins; };
for (let y=0;y<H;y++) for (let x=0;x<W;x++){ const i=y*W+x; if(!region[i]) continue;
  let d=0; for(let c=0;c<3;c++) d=Math.max(d, Math.abs(s[i*3+c]-bg(x,y,c)));
  let a = Math.max(A(i), ss((d-L)/(Hh-L)));
  if (hull && inHull(x,y)) a = 1;
  out[i*4]=s[i*3]; out[i*4+1]=s[i*3+1]; out[i*4+2]=s[i*3+2]; out[i*4+3]=Math.round(a*255); }
await sharp(out,{raw:{width:W,height:H,channels:4}}).png().toFile(outPng);
console.log('ok', outPng);
