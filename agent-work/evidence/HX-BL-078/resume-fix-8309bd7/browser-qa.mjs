import app from './app.mjs';

let reopenCount = 0;
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/open') return app.fetch(request, env);
    const input = await request.clone().json();
    if (input.resume !== true || ++reopenCount > 2) return app.fetch(request, env);
    const allowedCompetingProposals = reopenCount === 1 ? 3 : 1;
    let competed = 0;
    const db = env.DB;
    const qaDb = {prepare(sql){
      const statement = db.prepare(sql);
      if (!sql.startsWith('UPDATE vtt_rooms')) return statement;
      return {bind(...parameters){
        const command = statement.bind(...parameters);
        return {async run(){
          if (competed < allowedCompetingProposals) {
            const room = await db.prepare('SELECT player_path FROM vtt_rooms WHERE master_key = ?').bind(parameters[3]).first();
            const pending = await app.fetch(new Request(url.origin + '/state', {
              method:'POST', headers:{'content-type':'application/json','x-preview-room':room.player_path},
              body:JSON.stringify({kind:'propose',direction:competed++ % 2})
            }), env);
            if (!pending.ok) throw new Error('QA proposal failed');
          }
          return command.run();
        }};
      }};
    }};
    return app.fetch(request,{...env,DB:qaDb});
  }
};
