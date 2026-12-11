// Keep the original development entry point on the same battle-capable server.
import {createCoopServer} from './server/index.mjs';
const app=await createCoopServer({port:Number(process.env.PORT)||4178});
console.log(`The Long Reckoning · http://localhost:${app.address.port} · battle co-op enabled`);
const shutdown=async()=>{await app.close();process.exit(0);};
process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
