// Cesium 3D 专用。每种树形只上传一次网格，实例记录为两个 vec4。
import { buildTreeParts } from './tree-shape.js';
import { makeLeafTexture } from './foliage.js';

const vs = `
in vec3 point;
in vec3 direction;
in vec2 uv;
in vec4 rootHeight;
in vec4 shape;
out vec2 stLeaf;
out vec3 shade;
uniform vec3 foliage;
uniform vec3 bark;
void main() {
  mat2 rot = mat2(shape.x,shape.y,-shape.y,shape.x);
  vec3 local = rootHeight.xyz + vec3(rot*point.xy*shape.z,point.z*rootHeight.w);
  gl_Position = czm_modelViewProjection * vec4(local,1.);
  vec3 n = vec3(rot*direction.xy,direction.z);
  float light = dot(n,vec3(-.48,.36,.8));
  stLeaf = uv;
  shade = uv.x < 0.0 ? bark*(.77+.32*light) :
    foliage*shape.w*(.84+.29*point.z+.18*light);
}`;
const fs = `
in vec2 stLeaf;
in vec3 shade;
uniform sampler2D leaves;
void main() {
  vec3 rgb = shade;
  if(stLeaf.x >= 0.) {
    vec4 texel = texture(leaves,stLeaf);
    float footprint = max(length(dFdx(stLeaf)),length(dFdy(stLeaf)))*256.;
    if(texel.a < mix(.39,.14,smoothstep(1.,14.,footprint))) discard;
    rgb *= texel.rgb;
  }
  out_FragColor=vec4(rgb,1.);
}`;

// 将叶簇投影到侧面、顶面，供自动模式下非常远的树使用。
function distantTree(leaf, width, canvas) {
  const atlas=document.createElement('canvas');
  atlas.width=256;
  atlas.height=128;
  const ctx=atlas.getContext('2d');
  for(let i=0;i<leaf.p.length;i+=12){
    const p=leaf.p;
    const x=(p[i]+p[i+6])*.5/width+.5;
    const y=(p[i+1]+p[i+7])*.5/width+.5;
    const z=(p[i+2]+p[i+8])*.5;
    const size=Math.hypot(p[i]-p[i+3],p[i+1]-p[i+4])*128;
    ctx.drawImage(canvas,128*x-size/width/2,128*(1-z)-size/2,size/width,size);
    ctx.drawImage(canvas,128+128*x-size/width/2,128*(1-y)-size/width/2,size/width,size/width);
  }
  const vertices=[],indices=[];
  for(let plane=0;plane<3;plane++){
    const k=plane*4;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const x=plane===1?0:u-.5;
      const y=plane===0?0:plane===1?u-.5:v-.5;
      vertices.push(x,y,plane===2?.63:v,0,0,1,
        (plane===2?.5:0)+.015+.47*u,.02+.96*v);
    }
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  return {atlas,vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
}

export class ForestInstances {
  constructor(forest, trees, detail) {
    this.show = true;
    this.C = forest.C;
    this.stats = forest.stats;
    this.groups = [];
    this.textures = [];
    const C = this.C;
    this.bounds = C.BoundingSphere.fromPoints(trees.map(t=>t.position));
    this.model = C.Transforms.eastNorthUpToFixedFrame(this.bounds.center);
    const inverse = C.Matrix4.inverseTransformation(this.model,new C.Matrix4());
    this.auto = forest.detailOption === 'auto';
    let height = 0;
    for (const t of trees) {
      height = Math.max(height,t.treeHeight,t.crownWidth);
      const p = C.Matrix4.multiplyByPoint(inverse,t.position,new C.Cartesian3());
      t.record = new Float32Array([p.x,p.y,p.z,t.treeHeight,Math.cos(t.yaw),Math.sin(t.yaw),t.crownWidth,t.tint]);
      t.bound = new C.BoundingSphere(t.position,Math.hypot(t.treeHeight,t.crownWidth));
    }
    this.bounds.radius += height*2;
    this.overviewDistance = this.bounds.radius + 138 + 24*height;
    this.stats.triangles = 0;
    forest.species.forEach((sp,si)=>{
      for(let v=0;v<3;v++){
        const list = trees.filter(t=>t.species===si && t.variant===v);
        if(!list.length) continue;
        const color = (css,scale)=>{
          const c = C.Color.fromCssColorString(css);
          return new C.Cartesian3(c.red*scale,c.green*scale,c.blue*scale);
        };
        const group = {
          list, batches:[], canvas:makeLeafTexture(forest.seed+si*37+v*191,256,sp.form),
          tint:color(sp.color,forest.colorBrighten*(.94+v*.08)),
          trunk:color(sp.bark,forest.colorBrighten*.78)
        };
        for(const level of this.auto ? [0,1,2] : [detail]){
          const {bark,leaf,width} = buildTreeParts(forest.seed+si*977+v*131,sp.form,level);
          if(this.auto && level===0){
            group.far=distantTree(leaf,width,group.canvas);
            group.far.data=new Float32Array(list.length*8);
            group.far.count=0;
          }
          const vertices = [];
          for(const mesh of [bark,leaf]){
            for(let i=0;i<mesh.count;i++){
              const j=i*3;
              vertices.push(mesh.p[j]/width,mesh.p[j+1]/width,mesh.p[j+2],
                mesh.n[j],mesh.n[j+1],mesh.n[j+2],mesh===bark?-1:mesh.uv[i*2],mesh.uv[i*2+1]);
            }
          }
          const indices = new Uint16Array([...bark.i,...leaf.i.map(i=>i+bark.count)]);
          group.batches.push({vertices:new Float32Array(vertices),indices,
            data:new Float32Array(list.length*8),count:0});
          if(level===detail) this.stats.triangles += indices.length/3*list.length;
        }
        if(group.far) group.batches.push(group.far);
        this.groups.push(group);
      }
    });
  }

  init(context) {
    const C=this.C;
    this.shader=C.ShaderProgram.fromCache({context,vertexShaderSource:vs,fragmentShaderSource:fs,
      attributeLocations:{point:0,direction:1,uv:2,rootHeight:3,shape:4}});
    const renderState=C.RenderState.fromCache({depthTest:{enabled:true}});
    for(const group of this.groups){
      const upload = source => {
        const texture=new C.Texture({context,source,
        sampler:new C.Sampler({minificationFilter:C.TextureMinificationFilter.LINEAR_MIPMAP_LINEAR})});
      texture.generateMipmap();
      this.textures.push(texture);
        return texture;
      };
      const texture=upload(group.canvas);
      group.canvas=null;
      const uniformMap={leaves:()=>texture,foliage:()=>group.tint,bark:()=>group.trunk};
      for(const b of group.batches){
        let uniforms=uniformMap;
        if(b.atlas){
          const atlas=upload(b.atlas);
          uniforms={...uniformMap,leaves:()=>atlas};
          b.atlas=null;
        }
        const mesh=C.Buffer.createVertexBuffer({context,typedArray:b.vertices,usage:C.BufferUsage.STATIC_DRAW});
        b.instances=C.Buffer.createVertexBuffer({context,sizeInBytes:b.data.byteLength,usage:C.BufferUsage.DYNAMIC_DRAW});
        const indexBuffer=C.Buffer.createIndexBuffer({context,typedArray:b.indices,
          usage:C.BufferUsage.STATIC_DRAW,indexDatatype:C.IndexDatatype.UNSIGNED_SHORT});
        const attributes=[3,3,2,4,4].map((componentsPerAttribute,index)=>({
          index,componentsPerAttribute,componentDatatype:C.ComponentDatatype.FLOAT,
          vertexBuffer:index<3?mesh:b.instances,instanceDivisor:index<3?0:1,
          strideInBytes:32,offsetInBytes:[0,12,24,0,16][index]
        }));
        const vertexArray=new C.VertexArray({context,attributes,indexBuffer});
        b.command=new C.DrawCommand({owner:this,modelMatrix:this.model,boundingVolume:this.bounds,
          vertexArray,shaderProgram:this.shader,uniformMap:uniforms,renderState,pass:C.Pass.OPAQUE,
          primitiveType:C.PrimitiveType.TRIANGLES,count:b.indices.length});
        b.vertices=b.indices=null;
      }
    }
  }

  update(frame) {
    if(!this.show || !frame.passes.render) return;
    if(!this.shader) this.init(frame.context);
    const C=this.C, camera=frame.camera;
    const overview=this.auto && C.Cartesian3.distanceSquared(camera.positionWC,this.bounds.center) >
      this.overviewDistance*this.overviewDistance;
    // 全景直接复用远景实例缓冲，不对一万棵树逐一做视锥测试。
    const changed=overview ? !this.overview : this.overview || !C.Matrix4.equals(this.view,camera.viewMatrix) ||
      !C.Matrix4.equals(this.projection,camera.frustum.projectionMatrix);
    this.overview=overview;
    if(changed){
      this.view=C.Matrix4.clone(camera.viewMatrix,this.view);
      this.projection=C.Matrix4.clone(camera.frustum.projectionMatrix,this.projection);
    }
    let visible=0,triangles=0;
    for(const {list,batches} of this.groups){
      if(changed){
        for(const b of batches) b.count=0;
        if(overview){
          const b=batches[3];
          for(const t of list) b.data.set(t.record,b.count++*8);
        } else for(const t of list){
          if(frame.cullingVolume.computeVisibility(t.bound)===C.Intersect.OUTSIDE) continue;
          if(this.auto){
            const d=C.Cartesian3.distanceSquared(camera.positionWC,t.position);
            const near=Math.min(90,20+5*t.treeHeight)+(t.lod===2?10:0);
            const mid=50+12*t.treeHeight+((t.lod===1||t.lod===2)?18:0);
            const far=110+24*t.treeHeight+(t.lod===0?28:0);
            t.lod=d<near*near?2:d<mid*mid?1:d<far*far?0:3;
          }
          const b=batches[this.auto?t.lod:0];
          b.data.set(t.record,b.count++*8);
        }
      }
      for(const b of batches){
        if(!b.count) continue;
        if(changed) b.instances.copyFromArrayView(b.data.subarray(0,b.count*8));
        b.command.instanceCount=b.count;
        frame.commandList.push(b.command);
        visible+=b.count;
        triangles+=b.count*b.command.count/3;
      }
    }
    this.stats.visible=visible;
    this.stats.visibleTriangles=triangles;
  }

  isDestroyed(){ return false; }
  destroy(){
    for(const g of this.groups) for(const b of g.batches) b.command?.vertexArray.destroy();
    for(const texture of this.textures) texture.destroy();
    this.shader?.destroy();
    return this.C.destroyObject(this);
  }
}
