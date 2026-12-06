// ---- Mars Life Line style header (isolated baseline test, metalness: 0.02 to force GPU material-faithful route) ----
const PALETTE = {
  'shadow-plum': 0x765768,
  'regolith-mid': 0xB95C40,
  'regolith-light': 0xE6A26A
};
function styleMaterials() {
  return {
    rock: gameMaterial(PALETTE['regolith-mid'], { roughness: 0.95, metalness: 0.02, name: 'matte-environment' })
  };
}
function geometryBuilder(){
  const pos=[];
  const tri=(a,b,c)=>pos.push(...a,...b,...c);
  const quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d);};
  const finish=()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g;};
  return {tri,quad,finish};
}
function part(parent,name,geo,mat,pos=[0,0,0],rot=[0,0,0]){const p=createPart(name,geo,mat,{parent,position:pos,rotation:rot});p.name=name;return p;}
function rockGeometry(w,h,d,seed=1,n=7){
 const points=[],g=geometryBuilder(),rnd=i=>{const t=Math.sin(seed*17.17+i*43.31)*143758.5453;return t-Math.floor(t);};
 for(let k=0;k<3;k++)for(let i=0;i<n;i++){
  const a=(i/n+(k===2?0.055:0.008))*Math.PI*2+(rnd(i+7*k)-0.5)*0.18;
  const rad=(k===0?0.72:k===1?1:0.58)*(0.85+rnd(i*3+k)*0.26);
  points.push([Math.cos(a)*w*0.5*rad+(k===2?0.055*w:0),k===0?0:k===1?h*(0.32+rnd(i+50)*0.28):h*(0.70+rnd(i+80)*0.27),Math.sin(a)*d*0.5*rad]);
 }
 points.push([w*0.04,h,d*0.025]);
 for(let a=0;a<points.length-2;a++)for(let b=a+1;b<points.length-1;b++)for(let c=b+1;c<points.length;c++){
  if(points[a][1]===0&&points[b][1]===0&&points[c][1]===0)continue;
  const A=new THREE.Vector3(...points[a]),B=new THREE.Vector3(...points[b]),C=new THREE.Vector3(...points[c]);
  const normal=B.clone().sub(A).cross(C.clone().sub(A));if(normal.lengthSq()<1e-12)continue;
  let pos=false,neg=false;
  for(let i=0;i<points.length;i++){if(i===a||i===b||i===c)continue;const distance=normal.dot(new THREE.Vector3(...points[i]).sub(A));if(distance>1e-8)pos=true;if(distance<-1e-8)neg=true;if(pos&&neg)break;}
  if(pos&&neg)continue;if(pos)g.tri(points[a],points[c],points[b]);else g.tri(points[a],points[b],points[c]);
 }
 for(let i=1;i<n-1;i++)g.tri(points[0],points[i],points[i+1]);
 return tintStone(g.finish(),seed);
}
function stoneMaterial(m){const mat=m.rock.clone();mat.color.setRGB(1,1,1);mat.vertexColors=true;return mat;}
function tintStone(geo,seed){const normal=geo.getAttribute('normal'),colors=[];for(let i=0;i<normal.count;i+=3){const y=normal.getY(i),c=new THREE.Color(PALETTE['regolith-mid']);if(y>0)c.lerp(new THREE.Color(PALETTE['regolith-light']),0.12+0.32*y);else c.lerp(new THREE.Color(PALETTE['shadow-plum']),0.08);c.multiplyScalar(0.97+0.04*Math.sin(i*0.71+seed));for(let j=0;j<3;j++)colors.push(c.r,c.g,c.b);}geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return geo;}

const meta={name:'mars-baseline-rock-boulders-gpu'};

async function build(){const root=createRoot('mars-baseline-rock-boulders-gpu'),m=styleMaterials(),mat=stoneMaterial(m);
for(const [i,s] of [[1.9,1.1,1.65,-3.0,0],[2,2.1,1.7,-0.8,0],[1.65,1.5,1.4,1.35,0],[2.25,0.95,1.6,3.5,0]].entries()){const [w,h,d,x,z]=s;part(root,'boulder_variant_'+(i+1),rockGeometry(w,h,d,41+i*11),mat,[x,0,z]);}
defineBudget({triangles:1600},root);return root;}