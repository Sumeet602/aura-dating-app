const initSqlJs = require('sql.js');
const fs = require('fs');

initSqlJs().then(SQL => {
  const db = new SQL.Database(fs.readFileSync('aura.db'));
  const swipes = db.exec('SELECT swiper_id, swiped_id, direction FROM swipes ORDER BY swiper_id, swiped_id') || [];
  const self = db.exec('SELECT id, name, gender FROM profiles WHERE id = 1') || [];
  const skipped = db.exec('SELECT p.id, p.name, p.gender FROM profiles p WHERE p.id NOT IN (SELECT swiped_id FROM swipes WHERE swiper_id = 1) AND p.id != 1 AND p.gender = "woman" ORDER BY p.id LIMIT 20') || [];
  console.log(JSON.stringify({ self, swipes, skipped }, null, 2));
}).catch(err => {
  console.error(err && err.toString ? err.toString() : err);
  process.exit(1);
});
