// WebSocket framing (RFC 6455) for online.js: small text messages in, text messages out, ping and close. No extension,
// no binary and no message in several parts: the game sends none of them, and anything else closes the connection.
import { createHash } from 'node:crypto'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

// Answers an HTTP upgrade. Returns null (and closes the socket) when it is not a WebSocket request, or
// {send(text), close(code), ping(), waiting(), onText, onClose, onPong}. The two callbacks are set by the caller at once.
export function accept(req, socket, head, { maxBytes = 65536 } = {}) {
  const key = req.headers['sec-websocket-key']
  if (req.method !== 'GET' || (req.headers.upgrade || '').toLowerCase() !== 'websocket' ||
      req.headers['sec-websocket-version'] !== '13' || !/^[A-Za-z0-9+/]{22}==$/.test(key || '')) {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
    return null
  }
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
    createHash('sha1').update(key + GUID).digest('base64') + '\r\n\r\n')
  socket.setTimeout(0)
  socket.setNoDelay(true)
  let buf = head && head.length ? Buffer.from(head) : Buffer.alloc(0)
  let open = true
  const frame = (op, body) => {
    const n = body.length
    const h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10)
    if (n >= 126) {
      h[0] = 0x80 | op
      if (n < 65536) { h[1] = 126; h.writeUInt16BE(n, 2) } else { h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2) }
    }
    if (socket.writable) socket.write(Buffer.concat([h, body]))
  }
  const gone = () => { if (open) { open = false; wire.onClose() } }
  const wire = {
    onText() {}, onClose() {}, onPong() {},
    send(text) { if (open) frame(1, Buffer.from(text)) },
    ping() { if (open) frame(9, Buffer.alloc(0)) },
    waiting() { return socket.writableLength },
    close(code = 1000) {
      if (!open) return
      const b = Buffer.alloc(2)
      b.writeUInt16BE(code)
      frame(8, b)
      socket.end()
      setTimeout(() => socket.destroy(), 2000).unref()
      gone()
    }
  }
  const read = () => {
    while (open && buf.length >= 2) {
      const op = buf[0] & 15, masked = buf[1] & 128
      let n = buf[1] & 127, at = 2
      if (!(buf[0] & 128) || (buf[0] & 0x70) || !masked || ![1, 8, 9, 10].includes(op) || (op > 7 && n > 125)) return wire.close(1002)
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4 }
      else if (n === 127) return wire.close(1009)
      if (n > maxBytes) return wire.close(1009)
      if (buf.length < at + 4 + n) return
      const mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + n))
      buf = buf.subarray(at + 4 + n)
      for (let i = 0; i < n; i++) body[i] ^= mask[i & 3]
      if (op === 1) wire.onText(body.toString())
      else if (op === 8) return wire.close(1000)
      else if (op === 9) frame(10, body)
      else wire.onPong()
    }
  }
  socket.on('data', d => { if (open) { buf = buf.length ? Buffer.concat([buf, d]) : d; read() } })
  socket.on('end', () => socket.end())
  socket.on('error', () => socket.destroy())
  socket.on('close', gone)
  if (buf.length) setImmediate(read)
  return wire
}
