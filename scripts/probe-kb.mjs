import { composeKnowledgeReply, retrieveKnowledgeScored } from '../server/knowledge.ts'

for (const q of ['我感冒了', '请给我一些口腔护理建议。', '今天天气怎么样', '量子力学是什么']) {
  const s = retrieveKnowledgeScored(q, 2)
  console.log(q, '->', composeKnowledgeReply(q) ? 'KB' : 'LLM', s.map((x) => x.score + ':' + x.chunk.title.slice(0, 20)).join(' | ') || '(none)')
}
