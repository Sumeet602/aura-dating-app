const initSqlJs = require('sql.js');
const fs = require('fs');
const DB = 'aura.db';

initSqlJs().then(SQL => {
  const db = new SQL.Database(fs.readFileSync(DB));
  // Remove personal name (set to 'Anonymous') and set only the profile photo to a male placeholder
  db.run("UPDATE profiles SET name = 'Anonymous', photo_url = 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&h=500&fit=crop&crop=face', photos = '[\"https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&h=500&fit=crop&crop=face\"]' WHERE id = 1");
  fs.writeFileSync(DB, Buffer.from(db.export()));
  const counts = db.exec("SELECT gender, COUNT(*) as c FROM profiles GROUP BY gender") || [];
  const me = db.exec("SELECT id,name,gender,looking_for FROM profiles WHERE id=1") || [];
  console.log(JSON.stringify({counts, me}, null, 2));
}).catch(e => { console.error(e && e.toString ? e.toString() : e); process.exit(1); });
