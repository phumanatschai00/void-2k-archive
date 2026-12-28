import {useEffect,useRef} from 'react'

// A distressed foil print rendered at high resolution, independent of viewport.
export function ArchiveType(){
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const c=ref.current!
    const draw=()=>{
      const ctx=c.getContext('2d',{willReadFrequently:true})!
      const w=c.width,h=c.height
      ctx.clearRect(0,0,w,h)
      ctx.save()
      const text='ARCHIVE // Y2K'
      ctx.font='500px Anton, Impact, sans-serif'
      ctx.letterSpacing='-10px'
      const m=ctx.measureText(text)
      ctx.scale((w-8)/m.width,(h-6)/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent))
      ctx.fillText(text,2,m.actualBoundingBoxAscent+2)
      ctx.restore()
      const pixels=ctx.getImageData(0,0,w,h)
      const data=pixels.data
      let seed=234091
      const rand=()=>((seed=seed*16807%2147483647)/2147483647)
      for(let y=0;y<h;y++){
        const band=(rand()-.5)*8
        for(let x=0;x<w;x++){
          const n=(x+w*y)*4
          if(!data[n+3])continue
          const t=y/h
          const grain=(rand()-.48)*32+band
          const speck=rand()>.982?rand()*110:0
          const v=222-t*t*129+grain-speck+8*Math.sin(.016*x+5*t)
          data[n]=v
          data[n+1]=v
          data[n+2]=v-1
        }
      }
      ctx.putImageData(pixels,0,0)
      ctx.globalCompositeOperation='destination-out'
      for(let i=0;i<13500;i++){
        const x=rand()*w,y=rand()*h,r=rand()
        ctx.fillStyle='rgba(0,0,0,'+rand()*.68+')'
        ctx.fillRect(x,y,1+4*r**4,1+rand()*3)
        if(i%120===0)ctx.fillRect(x,y,20+rand()*180,rand()*2)
      }
      ctx.globalCompositeOperation='source-over'
    }
    document.fonts.load('500px Anton').then(draw)
  },[])
  return <h1 className="archive-title"><span className="sr-only">Archive // Y2K</span><canvas width="2880" height="540" ref={ref}/></h1>
}
