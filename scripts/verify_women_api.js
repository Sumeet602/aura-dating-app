const fetch = globalThis.fetch || require('node-fetch');

(async () => {
  try {
    const loginRes = await fetch('http://localhost:4000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'sofia@aura.demo', password: 'demo1234' })
    });
    const loginJson = await loginRes.json();
    if (!loginRes.ok) {
      console.error('Login failed:', loginJson);
      process.exit(1);
    }
    const token = loginJson.token;
    const res = await fetch('http://localhost:4000/api/profiles?gender=woman', {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token }
    });
    const data = await res.json();
    console.log('status', res.status);
    console.log('women count', Array.isArray(data) ? data.length : 'not array');
    if (Array.isArray(data)) console.log(data.slice(0, 10).map(p => ({ id: p.id, name: p.name, gender: p.gender })));
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
