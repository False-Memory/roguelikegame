// A server for trying the online parts on one computer, without sign-in:  node dev-online.js [port]
// Whoever says {t:"hello", token:"player 11"} is player 11. Everything is forgotten when it stops. It listens on this
// computer only and is not part of the hosted server (Dockerfile).
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createOnline } from './online.js'

export function devServer() {
  const online = createOnline({ db: new DatabaseSync(':memory:'), origin: 'http://localhost', playerOf: async token => {
    const m = /^player (\d{1,6})$/.exec(token)
    if (!m) throw Error('no such player')
    return +m[1]
  } })
  const server = createServer((req, res) => { res.writeHead(404); res.end() })
  // A desktop game sends no origin.
  server.on('upgrade', (req, socket, head) => { req.headers.origin = 'http://localhost'; online.upgrade(req, socket, head) })
  server.online = online
  return server
}
if (import.meta.main) {
  const port = +process.argv[2] || 8787
  devServer().listen(port, '127.0.0.1', () => console.log(`online test server on ws://127.0.0.1:${port}/api/online`))
}
