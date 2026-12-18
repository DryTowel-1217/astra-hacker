let epochAtZero=Date.now()-performance.now();
export const serverNow=()=>epochAtZero+performance.now();
// Use the original input event, even if the main thread handled it a frame later.
export function eventTime(event) {
  const stamp=event.timeStamp;
  return stamp>0 && stamp<=performance.now() ? epochAtZero+stamp : serverNow();
}
export function syncServerClock(socket) {
  const started=performance.now();
  socket.timeout(2000).emit('syncClock',{},(error,result)=>{
    const ended=performance.now();
    if(!error&&Number.isFinite(result?.now))epochAtZero=result.now-(started+ended)/2;
  });
}
