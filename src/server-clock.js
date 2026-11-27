let epochAtZero=Date.now()-performance.now();
export const serverNow=()=>epochAtZero+performance.now();
export function syncServerClock(socket) {
  const started=performance.now();
  socket.timeout(2000).emit('syncClock',{},(error,result)=>{
    const ended=performance.now();
    if(!error&&Number.isFinite(result?.now))epochAtZero=result.now-(started+ended)/2;
  });
}
