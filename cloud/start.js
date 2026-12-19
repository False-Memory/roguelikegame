import { createGame } from './server.js'
const { GAME_ORIGIN, CLERK_PUBLISHABLE_KEY, LEGACY_SAVE_BRIDGE } = process.env
if (!GAME_ORIGIN || new URL(GAME_ORIGIN).origin !== GAME_ORIGIN) throw Error('Set GAME_ORIGIN')
createGame({origin:GAME_ORIGIN,key:CLERK_PUBLISHABLE_KEY,legacyBridge:LEGACY_SAVE_BRIDGE,file:'/data/game.sqlite',root:'/game'}).listen(3000)
