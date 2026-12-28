import {useRef,useLayoutEffect,type MutableRefObject} from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { Mesh, SRGBColorSpace, ShaderMaterial } from 'three'

export type Motion={x:number;y:number;step:number; hover:number;u:number;v:number}
type Props={motion:MutableRefObject<Motion>;images:string[];ready:()=>void}
const vertex=`
varying vec2 coord;
void main(){
  coord=uv;
  vec3 pos=position;
  // Shallow convex surface to catch the moving studio light.
  pos.z+=0.042*(1.-(2.*uv.x-1.)*(2.*uv.x-1.));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
}`
const fragment=`
uniform sampler2D photo;
uniform vec2 beam;
varying vec2 coord;
void main(){
  vec4 color=texture2D(photo,coord);
  float shine=(1.-smoothstep(0.,.52,distance(beam,coord)))*.23;
  color.rgb*=1.+shine;
  gl_FragColor=color;
  #include <colorspace_fragment>
}`
function Garments({motion,images,ready}:Props){
  const maps=useTexture(images)
  const {size,invalidate}=useThree()
  useLayoutEffect(()=>{
    const move=()=>invalidate()
    window.addEventListener("pointermove",move)
    return ()=>window.removeEventListener("pointermove",move)
  },[invalidate])
  const refs=useRef<(Mesh|null)[]>([])
  useLayoutEffect(()=>{maps.forEach(map=>{map.colorSpace=SRGBColorSpace;map.needsUpdate=true})
    const frame=requestAnimationFrame(ready)
    return ()=>cancelAnimationFrame(frame)
  },[maps,ready])
  useFrame(()=>{
    const {x,y}=motion.current
    refs.current.forEach((mesh,i)=>{
      if(!mesh)return
      const sign=i?1:-1
      mesh.rotation.y+=((x*.085-sign*.06)-mesh.rotation.y)*.07
      mesh.rotation.x+=(-y*.075-mesh.rotation.x)*.07
      mesh.rotation.z+=((sign*-.053+x*.017)-mesh.rotation.z)*.06
      if(Math.abs(x*.085-sign*.06-mesh.rotation.y)+Math.abs(-y*.075-mesh.rotation.x)>.0008)invalidate()
      const uniforms=(mesh.material as ShaderMaterial).uniforms
      uniforms.beam.value=[.55+x*.7-sign*.36,.55-y*.7]
    })
  })
  return maps.map((map,i)=>{
    const h=size.height*(i?.965:1)
    return <mesh key={i} ref={m=>{refs.current[i]=m}} renderOrder={i} scale={[h,h,h]} position={[(i?.455:-.42)*size.height,i?-size.height*.011:0,0]} rotation={[0,0,i?-.053:.053]}>
      <planeGeometry args={[1,1,28,2]}/>
      <shaderMaterial depthWrite={false} transparent vertexShader={vertex} fragmentShader={fragment} uniforms={{photo:{value:map},beam:{value:[.5,.5]}}}/>
    </mesh>
  })
}
export default function Scene(props:Props){
  return <Canvas frameloop="demand" resize={{offsetSize:true}} orthographic camera={{position:[0,0,400],zoom:1,near:1,far:800}} dpr={[1.25,2]} gl={{alpha:true,antialias:true,powerPreference:'low-power'}}><Garments {...props}/></Canvas>
}
