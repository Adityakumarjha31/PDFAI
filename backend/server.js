const express = require('express');
const multer = require('multer');
const pdf = require('pdf-parse');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
require('dotenv').config(); 
const OpenAI = require('openai');

const app = express();
app.use(cors());
app.use(express.json());
const storage = multer.memoryStorage();
const upload = multer({ storage });
const PORT = process.env.PORT || 4000;
const OPENAI_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.MODEL || 'gpt-4o-mini';

if (!OPENAI_KEY) {
  console.warn('Warning: OPENAI_API_KEY is not set in backend/.env or environment');
}
const openai = new OpenAI({ apiKey: OPENAI_KEY });
const SAMPLE_PDF_PATH = '/mnt/data/openai-pdf-main/openai-pdf-main/src/main/resources/io/thoqbk/openaipdf/sample-invoice.pdf';
function tryParseJSON(text) {
  if (!text) return null;
  const first = text.indexOf('[');
  const last = text.lastIndexOf(']');
  if (first !== -1 && last !== -1) {
    const sub = text.slice(first, last + 1);
    try { return JSON.parse(sub); } catch (e) {}
  }
  try { return JSON.parse(text); } catch (e) { return null; }
}
function buildPrompt(docText, rules) {
  return `
You are given a document text and a list of simple user rules.
For each rule, return an object with:
- rule (the original rule text)
- status: "pass" or "fail"
- evidence: one short sentence or excerpt that supports the decision (if possible include page number)
- reasoning: 1-2 short sentences why pass or fail
- confidence: integer 0-100

Return ONLY a JSON array. Example:
[
  {
    "rule":"Document must mention a date.",
    "status":"pass",
    "evidence":"Found: Published 2024",
    "reasoning":"Document includes a publication year.",
    "confidence": 92
  }
]

Document (first 20000 chars):
${docText.slice(0,20000)}
Rules:
${rules.map((r,i)=> `${i+1}. ${r}`).join('\n')}

If you only saw part of the document say that in the reasoning. Return the JSON array now.
`.trim();
}
async function askModelForRules(text, rules) {
  const prompt = buildPrompt(text, rules);
  let resp;
  try {
    resp = await openai.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: 'You must output strict JSON array with the fields specified.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.0,
      max_tokens: 900
    });
  } catch (err) {console.error('OpenAI request error:', err?.message || err);
    return { error: 'OpenAI request failed: ' + (err?.message || 'unknown') };
  }
  const raw = resp?.choices?.[0]?.message?.content || '';
  const parsed = tryParseJSON(raw);
  if (!parsed) {
    return { error: 'Could not parse JSON from model', raw };
  }
  const results = parsed.map((o, idx) => {
    const ruleText = o.rule || rules[idx] || '';
    const status = (o.status || '').toString().toLowerCase() === 'pass' ? 'pass' : 'fail';
    const evidence = o.evidence || '';
    const reasoning = o.reasoning || '';
    let confidence = 0;
    if (typeof o.confidence === 'number') confidence = Math.max(0, Math.min(100, Math.round(o.confidence)));
    else if (typeof o.confidence === 'string') confidence = Math.max(0, Math.min(100, Math.round(Number(o.confidence) || 0)));
    return { rule: ruleText, status, evidence, reasoning, confidence };
  });

  return { results };
}
app.post('/api/check', upload.single('pdf'), async (req,res) => {
  try {
    const file = req.file; 
    const rulesRaw = req.body.rules || '[]';
    let rules;
    try { rules = JSON.parse(rulesRaw); } catch (e) { rules = []; }

    if (!file) return res.status(400).json({ error: 'No PDF uploaded' });
    if (!Array.isArray(rules) || rules.length === 0) {
      return res.status(400).json({ error: 'Rules not sent or invalid. Please send rules as JSON array.' });
    }

    const data = await pdf(file.buffer);
    const text = data?.text || '';

    const answer = await askModelForRules(text, rules);
    return res.json(answer);
  } catch (err) {
    console.error('server err', err);
    return res.status(500).json({ error: err?.message || 'server error' });
  }
});
app.get('/api/check-sample', async (req,res) => {
  try {
    let rules = [];
    if (req.query.rules) {if (Array.isArray(req.query.rules)) rules = req.query.rules;
      else {
        try { rules = JSON.parse(req.query.rules); } catch (e) { rules = [ req.query.rules ]; }
      }
    } else if (req.query['rules[]']) {
    
      rules = Array.isArray(req.query['rules[]']) ? req.query['rules[]'] : [req.query['rules[]']];
    }

    if (!Array.isArray(rules) || rules.length === 0) {
      return res.status(400).json({ error: 'Please provide rules (either rules[]=... or rules as JSON array in query)' });
    }
    const abs = SAMPLE_PDF_PATH;
    if (!fs.existsSync(abs)) return res.status(500).json({ error: `Sample PDF not found at ${abs}` });
    const buf = fs.readFileSync(abs);
    const data = await pdf(buf);
    const text = data?.text || '';
    const answer = await askModelForRules(text, rules);
    return res.json(answer);
  } catch (err) {
    console.error('sample err', err);
    return res.status(500).json({ error: err?.message || 'server error' });
  }
});
app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
  console.log(`Sample PDF path used: ${SAMPLE_PDF_PATH}`);
});
