// All times are relative to the server's starting gun. Rejoining or receiving
// a late portrait seeks directly to the same shot as the rest of the room.
const title=5, straight=1.65, grid=1.85, countdown=4
const parade=(count:number)=>Math.min(10.5,3+count*1.1)
export const openingSeconds=(count:number)=>title+parade(count)+straight+grid+countdown

export function openingAt(t:number,count:number){
  if(t>=-countdown)return null
  const left=-t-countdown
  if(left<=grid)return {shot:'grid',u:1-left/grid} as const
  if(left<=grid+straight)return {shot:'straight',u:1-(left-grid)/straight} as const
  const duration=parade(count)
  const elapsed=duration+grid+straight-left
  if(elapsed<0)return {shot:'title',u:Math.max(0,1+elapsed/title)} as const
  const position=elapsed*count/duration
  const index=Math.min(count-1,Math.floor(position))
  const progress=position-index
  // Slow down over each face, with continuous velocity through the lane boundaries.
  const cursor=position-.5+.125*Math.sin(position*2*Math.PI)
  return {shot:'parade',u:elapsed/duration,index,progress,cursor} as const
}
