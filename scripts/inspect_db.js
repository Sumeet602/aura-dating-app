const initSqlJs = require('sql.js');
const fs = require('fs');

initSqlJs().then(SQL => {
  const db = new SQL.Database(fs.readFileSync('aura.db'));
  const genders = db.exec("SELECT gender, COUNT(*) as c FROM profiles GROUP BY gender") || [];
  const women = db.exec("SELECT id,name,gender,photo_url,looking_for FROM profiles WHERE gender='woman' ORDER BY id LIMIT 20") || [];
  const self = db.exec("SELECT id,name,gender,looking_for,photo_url,photos FROM profiles WHERE id = 1") || [];
  console.log(JSON.stringify({ genders, women, self }, null, 2));
}).catch(err => {
  console.error(err && err.toString ? err.toString() : err);
  process.exit(1);
});
