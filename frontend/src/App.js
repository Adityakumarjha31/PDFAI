import React, { useState } from 'react';
export default function App() {
  const [file, setFile] = useState(null);
  const [rules, setRules] = useState(['The document must have a purpose section.','The document must mention at least one date.','The document must define at least one term.']);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
 function onFile(e) {
    setFile(e.target.files[0]);
  }
 function setRule(i, v) {
    const c = [...rules];
    c[i] = v;
    setRules(c);
  }
async function checkWithUpload() {
    setErr(''); setResults([]); setLoading(true);
    if (!file) { setErr('Please upload a PDF file'); setLoading(false); return; }
    const usedRules = rules.filter(r => r && r.trim() !== '');
    if (usedRules.length === 0) { setErr('Enter at least one rule'); setLoading(false); return; }
    try {
      const fd = new FormData();
      fd.append('pdf', file);
      fd.append('rules', JSON.stringify(usedRules));
 const res = await fetch('http://localhost:4000/api/check', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) { setErr(data.error || 'Server error'); }
      else {
        if (data.results) setResults(data.results);
        else setErr(JSON.stringify(data));
      }
    } catch (e) {
      console.error(e); setErr('Network error or backend not running');
    } finally { setLoading(false); }
  }
  async function checkSample() {
    setErr(''); setResults([]); setLoading(true);
    const usedRules = rules.filter(r => r && r.trim() !== '');
    if (usedRules.length === 0) { setErr('Enter at least one rule'); setLoading(false); return; }
    try { const url = `http://localhost:4000/api/check-sample?rules=${encodeURIComponent(JSON.stringify(usedRules))}`;
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) { setErr(data.error || 'Server error'); }
      else {
        if (data.results) setResults(data.results);
        else setErr(JSON.stringify(data));
      }
    } catch (e) {
      console.error(e); setErr('Network error or backend not running');
    } finally { setLoading(false); }
  }
  return (
    <div style={{ maxWidth: 900, margin: '30px auto', fontFamily: 'Arial, sans-serif', padding: 12 }}>
      <h1>NIYAMR AI — PDF Rule Checker</h1>
      <p>Upload PDF or use sample PDF. Enter up to 3 simple rules, then click check.</p>

      <div style={{ marginBottom: 12 }}>
        <label>Upload PDF</label><br/>
        <input type="file" accept="application/pdf" onChange={onFile} />
      </div>

      <div style={{ marginBottom: 8 }}>
        <label>Rule 1</label><br/>
        <input style={{ width:'100%', padding:8 }} value={rules[0]} onChange={(e)=>setRule(0,e.target.value)} />
      </div>
      <div style={{ marginBottom: 8 }}>
        <label>Rule 2</label><br/>
        <input style={{ width:'100%', padding:8 }} value={rules[1]} onChange={(e)=>setRule(1,e.target.value)} />
      </div>
      <div style={{ marginBottom: 8 }}>
        <label>Rule 3</label><br/>
        <input style={{ width:'100%', padding:8 }} value={rules[2]} onChange={(e)=>setRule(2,e.target.value)} />
      </div>

      <div style={{ margin:'12px 0' }}>
        <button onClick={checkWithUpload} disabled={loading} style={{ padding:'8px 12px', marginRight:8 }}>{loading ? 'Checking...' : 'Check (upload file)'}</button>
        <button onClick={checkSample} disabled={loading} style={{ padding:'8px 12px' }}>{loading ? 'Checking...' : 'Check sample PDF (server)'}</button>
      </div>

      { err && <div style={{ color:'red', marginBottom:12 }}>{err}</div> }
      { results.length > 0 && (
        <div style={{ marginTop:20 }}>
          <h2>Results</h2>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ textAlign:'left', borderBottom:'1px solid #ddd' }}>
                <th style={{ padding:10 }}>Rule</th>
                <th style={{ padding:8 }}>Status</th>
                <th style={{ padding:8 }}>Evidence</th>
                <th style={{ padding:8 }}>Reasoning</th>
                <th style={{ padding:8 }}>Confidence</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} style={{ borderBottom:'1px solid #eee' }}>
                  <td style={{ padding:10 }}>{r.rule}</td>
                  <td style={{ padding:8 }}>{r.status}</td>
                  <td style={{ padding:8 }}>{r.evidence}</td>
                  <td style={{ padding:8 }}>{r.reasoning}</td>
                  <td style={{ padding:8 }}>{r.confidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) }
    </div>
  );
}
