import 'dotenv/config'

const base = (process.env.OPENAI_BASE_URL || '').replace(/\/$/, '')
const model = process.env.OPENAI_MODEL
const key = process.env.OPENAI_API_KEY

async function probe(label, body) {
  const t0 = Date.now()
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(body),
  })
  console.log(label, 'http', res.status, 'connect_ms', Date.now() - t0)
  if (!res.ok || !res.body) {
    console.log(await res.text())
    return
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  let first = 0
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
        console.log(label, 'first_token_ms', first || -1, 'done_ms', Date.now() - t0, 'chars', out.length)
        return
      }
      try {
        const data = JSON.parse(payload)
        const delta = data.choices?.[0]?.delta?.content
        if (delta) {
          if (!first) first = Date.now() - t0
          out += delta
        }
      } catch {}
    }
  }
  console.log(label, 'first_token_ms', first || -1, 'end_ms', Date.now() - t0, 'chars', out.length)
}

await probe('thinking-off', {
  model,
  stream: true,
  thinking: { type: 'disabled' },
  max_tokens: 120,
  messages: [
    { role: 'system', content: '你是健康助手，简短回答。' },
    { role: 'user', content: '量子力学是什么，用两句话说明' },
  ],
})
