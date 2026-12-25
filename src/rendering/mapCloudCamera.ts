/** Position the decorative cloud field in map coordinates, not screen coordinates.
 * It reads only the displayed camera; it never consults hidden map data. */
export function bindMapCloudCamera(viewport:HTMLElement, svg:SVGSVGElement, origin:()=>{x:number;y:number;scaleFactor?:number}=()=>({x:0,y:0})) {
  let frame=0;
  const update=()=>{
    frame=0;
    const m=svg.getScreenCTM();if(!m)return;
    const bounds=viewport.getBoundingClientRect(),at=origin();
    const scale=Math.hypot(m.a,m.b)*(at.scaleFactor??1);
    const x=m.a*at.x+m.c*at.y+m.e-bounds.left;
    const y=m.b*at.x+m.d*at.y+m.f-bounds.top;
    // Keep the period numerically bounded even on very large worlds.
    const size=Math.max(24,640*scale);
    const wrap=(v:number)=>((v%size)+size)%size;
    viewport.style.setProperty('--cloud-x',wrap(x)+'px');
    viewport.style.setProperty('--cloud-y',wrap(y)+'px');
    viewport.style.setProperty('--cloud-size',size+'px');
    viewport.dataset.cloudCamera='ready';
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update)};
  const observer=new MutationObserver(schedule);
  observer.observe(svg,{attributes:true,attributeFilter:['viewBox','style','width','height']});
  const resize=new ResizeObserver(schedule);resize.observe(viewport);resize.observe(svg);
  viewport.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});
  update();
  return ()=>{if(frame)cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();viewport.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule)};
}
