import 'dotenv/config'

const base = (process.env.OPENAI_BASE_URL || '').replace(/\/$/, '')
const model = process.env.OPENAI_MODEL
const key = process.env.OPENAI_API_KEY

const t0 = Date.now()
const res = await fetch(`${base}/chat/completions`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${key}`,
  },
  body: JSON.stringify({
    model,
    stream: true,
    messages: [{ role: 'user', content: '请给我一些口腔护理建议，列5条即可。' }],
    max_tokens: 200,
  }),
})

console.log('http', res.status, 'ms', Date.now() - t0)
if (!res.ok || !res.body) {
  console.log(await res.text())
  process.exit(1)
}

const reader = res.body.getReader()
const decoder = new TextDecoder()
let first = 0
let buf = ''
let out = ''
while (true) {
  const { value, done } = await reader.read()
  if (done) break
  buf += decoder.decode(value, { stream: true })
  const lines = buf.split('\n')
  buf = lines.pop() || ''
  for (const line of lines) {
    if (!line.startsWith('data:')) continue
    const payload = line.slice(5).trim()
    if (payload === '[DONE]') {
      console.log('done ms', Date.now() - t0, 'chars', out.length)
      process.exit(0)
    }
    try {
      const data = JSON.parse(payload)
      const delta = data.choices?.[0]?.delta?.content
      if (delta) {
        if (!first) {
          first = Date.now() - t0
          console.log('first_token_ms', first)
        }
        out += delta
      }
    } catch {
      // ignore
    }
  }
}
console.log('end ms', Date.now() - t0, 'first', first, 'chars', out.length)
