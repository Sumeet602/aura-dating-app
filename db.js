const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'aura.db');

let db;

async function getDb() {
  if (db) return db;
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    db = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    db = new SQL.Database();
  }
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      age INTEGER,
      city TEXT,
      bio TEXT,
      photo_url TEXT,
      tags TEXT DEFAULT '[]',
      photos TEXT DEFAULT '[]',
      id_verified INTEGER DEFAULT 0,
      id_doc_type TEXT,
      id_submitted_at DATETIME,
      gender TEXT DEFAULT 'other',
      looking_for TEXT DEFAULT 'everyone',
      FOREIGN KEY (id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS swipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      swiper_id INTEGER NOT NULL,
      swiped_id INTEGER NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('left','right','super')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(swiper_id, swiped_id),
      FOREIGN KEY (swiper_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (swiped_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Migrate existing DB: add new columns if they don't exist
  const cols = db.exec("PRAGMA table_info(profiles)")[0]?.values.map(r => r[1]) || [];
  if (!cols.includes('photos'))           db.run("ALTER TABLE profiles ADD COLUMN photos TEXT DEFAULT '[]'");
  if (!cols.includes('id_verified'))      db.run('ALTER TABLE profiles ADD COLUMN id_verified INTEGER DEFAULT 0');
  if (!cols.includes('id_doc_type'))      db.run('ALTER TABLE profiles ADD COLUMN id_doc_type TEXT');
  if (!cols.includes('id_submitted_at'))  db.run('ALTER TABLE profiles ADD COLUMN id_submitted_at DATETIME');
  if (!cols.includes('gender'))            db.run("ALTER TABLE profiles ADD COLUMN gender TEXT DEFAULT 'other'");
  if (!cols.includes('looking_for'))       db.run("ALTER TABLE profiles ADD COLUMN looking_for TEXT DEFAULT 'everyone'");

  // Seed demo profiles if none exist
  const profileCount = get('SELECT COUNT(*) as c FROM profiles');
  if (!profileCount || profileCount.c === 0) {
    seedDemoProfiles();
  } else {
    ensureMinimumWomenProfiles(15);
  }

  save();
  return db;
}

function seedDemoProfiles() {
  const bcrypt = require('bcryptjs');
  // Unsplash portrait photos — real people, matched by gender & vibe
  const demos = [
    { name: 'Sofia',    age: 26, city: 'New York',    img: 'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=400&h=500&fit=crop&crop=face',    tags: ['Art','Travel','Coffee'],        bio: 'Art lover and world traveler ✈️',          gender: 'woman' },
    { name: 'Marcus',   age: 29, city: 'London',      img: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&h=500&fit=crop&crop=face',   tags: ['Music','Fitness','Tech'],       bio: 'Musician by night, coder by day 🎸',       gender: 'man' },
    { name: 'Priya',    age: 24, city: 'Toronto',     img: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=400&h=500&fit=crop&crop=face',    tags: ['Books','Cooking','Yoga'],       bio: 'Bookworm who loves to cook 📚',            gender: 'woman' },
    { name: 'Amara',    age: 27, city: 'Lagos',       img: 'https://images.unsplash.com/photo-1523824921871-d6f1a15151f1?w=400&h=500&fit=crop&crop=face',    tags: ['Fashion','Dance','Tech'],       bio: 'Fashion designer & tech enthusiast 💃',    gender: 'woman' },
    { name: 'Yuki',     age: 23, city: 'Tokyo',       img: 'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=400&h=500&fit=crop&crop=face',     tags: ['Gaming','Anime','Art'],         bio: 'Gamer girl with a creative soul 🎮',       gender: 'non-binary' },
    { name: 'Isabella', age: 25, city: 'Barcelona',   img: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&h=500&fit=crop&crop=face', tags: ['Food','Hiking','Cinema'],       bio: 'Foodie who hikes on weekends 🏔️',          gender: 'woman' },
    { name: 'Liam',     age: 28, city: 'Sydney',      img: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=500&fit=crop&crop=face',     tags: ['Surf','Photography','Travel'],  bio: 'Surfer and travel photographer 🌊',         gender: 'man' },
    { name: 'Zara',     age: 26, city: 'Dubai',       img: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=500&fit=crop&crop=face',     tags: ['Luxury','Fitness','Music'],     bio: 'Fitness coach with a love for music 🎵',   gender: 'woman' },
    { name: 'Ethan',    age: 30, city: 'Chicago',     img: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=400&h=500&fit=crop&crop=face',    tags: ['Sports','BBQ','Comedy'],        bio: 'Sports fanatic and amateur chef 🏈',        gender: 'man' },
    { name: 'Mia',      age: 22, city: 'Paris',       img: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=500&fit=crop&crop=face',      tags: ['Fashion','Art','Coffee'],       bio: 'Parisian art student ☕',                  gender: 'woman' },
    { name: 'Noah',     age: 27, city: 'Berlin',      img: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&h=500&fit=crop&crop=face',     tags: ['Music','Cycling','Coffee'],     bio: 'DJ and cycling enthusiast 🚴',              gender: 'man' },
    { name: 'Chloe',    age: 25, city: 'Melbourne',   img: 'https://images.unsplash.com/photo-1502767089025-6572583495b9?w=400&h=500&fit=crop&crop=face',   tags: ['Yoga','Nature','Reading'],      bio: 'Yoga teacher who loves the outdoors 🌿',   gender: 'woman' },
    { name: 'Aiden',    age: 31, city: 'Toronto',     img: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400&h=500&fit=crop&crop=face',    tags: ['Hiking','Photography','Dogs'],  bio: 'Dog dad and landscape photographer 🐕',    gender: 'man' },
    { name: 'Luna',     age: 24, city: 'Mexico City', img: 'https://images.unsplash.com/photo-1526510747491-58f928ec870f?w=400&h=500&fit=crop&crop=face',     tags: ['Dance','Art','Travel'],         bio: 'Dancer and muralist 🎨',                   gender: 'non-binary' },
    { name: 'James',    age: 29, city: 'Cape Town',   img: 'https://images.unsplash.com/photo-1463453091185-61582044d556?w=400&h=500&fit=crop&crop=face',    tags: ['Surf','Wine','Cooking'],        bio: 'Surfer who cooks gourmet meals 🍷',         gender: 'man' },
    { name: 'Aria',     age: 24, city: 'Los Angeles', img: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&h=500&fit=crop&crop=face',    tags: ['Yoga','Music','Beach'],         bio: 'Sunset chaser and yoga addict 🌅',          gender: 'woman' },
    { name: 'Ryan',     age: 27, city: 'Miami',       img: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=400&h=500&fit=crop&crop=face',      tags: ['Beach','Fitness','Travel'],     bio: 'Beach volleyball player & traveler 🏐',    gender: 'man' },
    { name: 'Nadia',    age: 25, city: 'Amsterdam',   img: 'https://images.unsplash.com/photo-1521146764736-56c929d59c83?w=400&h=500&fit=crop&crop=face',    tags: ['Art','Cycling','Coffee'],       bio: 'Cycling through life one canal at a time 🚲', gender: 'woman' },
    { name: 'Carlos',   age: 28, city: 'Madrid',      img: 'https://images.unsplash.com/photo-1504257432389-52343af06ae3?w=400&h=500&fit=crop&crop=face',    tags: ['Football','Cooking','Music'],   bio: 'Chef who plays football on weekends ⚽',    gender: 'man' },
    { name: 'Hana',     age: 23, city: 'Seoul',       img: 'https://images.unsplash.com/photo-1513097633097-329a3a64e0d4?w=400&h=500&fit=crop&crop=face',      tags: ['Kpop','Fashion','Travel'],      bio: 'K-pop fan with a passion for fashion 💅',  gender: 'non-binary' },
    { name: 'Olivia',   age: 24, city: 'London',      img: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=500&fit=crop&crop=face',     tags: ['Baking','Hiking','Travel'],    bio: 'Baker and weekend hiker 🥐',                 gender: 'woman' },
    { name: 'Emma',     age: 26, city: 'Dublin',      img: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=400&h=500&fit=crop&crop=face',     tags: ['Music','Yoga','Books'],      bio: 'Singer and yoga enthusiast 🎶',            gender: 'woman' },
    { name: 'Grace',    age: 25, city: 'Lisbon',      img: 'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=400&h=500&fit=crop&crop=face',     tags: ['Photography','Coffee','Design'], bio: 'Designer who loves coffee and photos ☕',    gender: 'woman' },
    { name: 'Sabrina',  age: 27, city: 'Rome',        img: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&h=500&fit=crop&crop=face',    tags: ['Art','Food','Travel'],          bio: 'Painter & pasta lover 🎨',                 gender: 'woman' },
    { name: 'Ava',      age: 24, city: 'Austin',      img: 'https://images.unsplash.com/photo-1501004318641-b39e6451bec6?w=400&h=500&fit=crop&crop=face',    tags: ['Brunch','Yoga','Design'],      bio: 'Creative with a passion for brunch spots 🥐', gender: 'woman' },
    { name: 'Bella',    age: 25, city: 'Seattle',     img: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&h=500&fit=crop&crop=face',    tags: ['Coffee','Hiking','Books'],      bio: 'Coffee shop regular and mountain lover ☕',   gender: 'woman' },
    { name: 'Diana',    age: 26, city: 'Rome',        img: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&h=500&fit=crop&crop=face',    tags: ['Art','Wine','Travel'],         bio: 'Artist and wine explorer 🍷',                    gender: 'woman' },
    { name: 'Elena',    age: 24, city: 'Milan',       img: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=500&fit=crop&crop=face',    tags: ['Fashion','Design','Travel'],    bio: 'Fashion student with a love for city style 👗', gender: 'woman' },
    { name: 'Fiona',    age: 28, city: 'Dublin',      img: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&h=500&fit=crop&crop=face',    tags: ['Music','Running','Coffee'],     bio: 'Runner who lives for live music 🎶',         gender: 'woman' },
    { name: 'Gigi',     age: 27, city: 'Paris',       img: 'https://images.unsplash.com/photo-1502767089025-6572583495b9?w=400&h=500&fit=crop&crop=face',    tags: ['Makeup','Art','Yoga'],         bio: 'Beauty blogger and yoga lover 💄',               gender: 'woman' },
    { name: 'Harper',   age: 25, city: 'Toronto',     img: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=500&fit=crop&crop=face',    tags: ['Books','Tea','Design'],        bio: 'Book lover with exceptional style 📚',       gender: 'woman' },
    { name: 'Jade',     age: 23, city: 'Berlin',      img: 'https://images.unsplash.com/photo-1521146764736-56c929d59c83?w=400&h=500&fit=crop&crop=face',    tags: ['Photography','Travel','Coffee'],bio: 'Photography graduate chasing city light 📸',     gender: 'woman' },
    { name: 'Lila',     age: 24, city: 'Barcelona',   img: 'https://images.unsplash.com/photo-1513097633097-329a3a64e0d4?w=400&h=500&fit=crop&crop=face',    tags: ['Dance','Art','Food'],          bio: 'Dancer with a love for tapas and art 💃',      gender: 'woman' },
  ];
  const hash = bcrypt.hashSync('demo1234', 10);
  for (const u of demos) {
    try {
      db.run('INSERT INTO users (email, password) VALUES (?, ?)', [`${u.name.toLowerCase()}@aura.demo`, hash]);
      const row = get('SELECT last_insert_rowid() as id');
      db.run(
        'INSERT INTO profiles (id, name, age, city, bio, photo_url, tags, photos, gender) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [row.id, u.name, u.age, u.city, u.bio, u.img, JSON.stringify(u.tags), JSON.stringify([u.img]), u.gender]
      );
    } catch (_) { /* skip duplicates */ }
  }
  save();
}

function ensureMinimumWomenProfiles(minCount) {
  const existing = get(`SELECT COUNT(*) as c FROM profiles WHERE gender = 'woman'`);
  const count = existing?.c || 0;
  if (count >= minCount) return;

  const women = [
    { name: 'Sofia', age: 26, city: 'New York', img: 'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=400&h=500&fit=crop&crop=face', tags: ['Art','Travel','Coffee'], bio: 'Art lover and world traveler ✈️' },
    { name: 'Priya', age: 24, city: 'Toronto', img: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=400&h=500&fit=crop&crop=face', tags: ['Books','Cooking','Yoga'], bio: 'Bookworm who loves to cook 📚' },
    { name: 'Amara', age: 27, city: 'Lagos', img: 'https://images.unsplash.com/photo-1523824921871-d6f1a15151f1?w=400&h=500&fit=crop&crop=face', tags: ['Fashion','Dance','Tech'], bio: 'Fashion designer & tech enthusiast 💃' },
    { name: 'Isabella', age: 25, city: 'Barcelona', img: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&h=500&fit=crop&crop=face', tags: ['Food','Hiking','Cinema'], bio: 'Foodie who hikes on weekends 🏔️' },
    { name: 'Zara', age: 26, city: 'Dubai', img: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=500&fit=crop&crop=face', tags: ['Luxury','Fitness','Music'], bio: 'Fitness coach with a love for music 🎵' },
    { name: 'Mia', age: 22, city: 'Paris', img: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=500&fit=crop&crop=face', tags: ['Fashion','Art','Coffee'], bio: 'Parisian art student ☕' },
    { name: 'Chloe', age: 25, city: 'Melbourne', img: 'https://images.unsplash.com/photo-1502767089025-6572583495b9?w=400&h=500&fit=crop&crop=face', tags: ['Yoga','Nature','Reading'], bio: 'Yoga teacher who loves the outdoors 🌿' },
    { name: 'Aria', age: 24, city: 'Los Angeles', img: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&h=500&fit=crop&crop=face', tags: ['Yoga','Music','Beach'], bio: 'Sunset chaser and yoga addict 🌅' },
    { name: 'Nadia', age: 25, city: 'Amsterdam', img: 'https://images.unsplash.com/photo-1521146764736-56c929d59c83?w=400&h=500&fit=crop&crop=face', tags: ['Art','Cycling','Coffee'], bio: 'Cycling through life one canal at a time 🚲' },
    { name: 'Olivia', age: 24, city: 'London', img: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=500&fit=crop&crop=face', tags: ['Baking','Hiking','Travel'], bio: 'Baker and weekend hiker 🥐' },
    { name: 'Emma', age: 26, city: 'Dublin', img: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=400&h=500&fit=crop&crop=face', tags: ['Music','Yoga','Books'], bio: 'Singer and yoga enthusiast 🎶' },
    { name: 'Grace', age: 25, city: 'Lisbon', img: 'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=400&h=500&fit=crop&crop=face', tags: ['Photography','Coffee','Design'], bio: 'Designer who loves coffee and photos ☕' },
    { name: 'Sabrina', age: 27, city: 'Rome', img: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&h=500&fit=crop&crop=face', tags: ['Art','Food','Travel'], bio: 'Painter & pasta lover 🎨' },
    { name: 'Ava', age: 24, city: 'Austin', img: 'https://images.unsplash.com/photo-1501004318641-b39e6451bec6?w=400&h=500&fit=crop&crop=face', tags: ['Brunch','Yoga','Design'], bio: 'Creative with a passion for brunch spots 🥐' },
    { name: 'Bella', age: 25, city: 'Seattle', img: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&h=500&fit=crop&crop=face', tags: ['Coffee','Hiking','Books'], bio: 'Coffee shop regular and mountain lover ☕' },
    { name: 'Diana', age: 26, city: 'Rome', img: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&h=500&fit=crop&crop=face', tags: ['Art','Wine','Travel'], bio: 'Artist and wine explorer 🍷' },
    { name: 'Elena', age: 24, city: 'Milan', img: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=500&fit=crop&crop=face', tags: ['Fashion','Design','Travel'], bio: 'Fashion student with a love for city style 👗' },
    { name: 'Fiona', age: 28, city: 'Dublin', img: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&h=500&fit=crop&crop=face', tags: ['Music','Running','Coffee'], bio: 'Runner who lives for live music 🎶' },
    { name: 'Gigi', age: 27, city: 'Paris', img: 'https://images.unsplash.com/photo-1502767089025-6572583495b9?w=400&h=500&fit=crop&crop=face', tags: ['Makeup','Art','Yoga'], bio: 'Beauty blogger and yoga lover 💄' },
    { name: 'Harper', age: 25, city: 'Toronto', img: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=500&fit=crop&crop=face', tags: ['Books','Tea','Design'], bio: 'Book lover with exceptional style 📚' },
    { name: 'Jade', age: 23, city: 'Berlin', img: 'https://images.unsplash.com/photo-1521146764736-56c929d59c83?w=400&h=500&fit=crop&crop=face', tags: ['Photography','Travel','Coffee'], bio: 'Photography graduate chasing city light 📸' },
    { name: 'Lila', age: 24, city: 'Barcelona', img: 'https://images.unsplash.com/photo-1513097633097-329a3a64e0d4?w=400&h=500&fit=crop&crop=face', tags: ['Dance','Art','Food'], bio: 'Dancer with a love for tapas and art 💃' },
  ];
  const hash = require('bcryptjs').hashSync('demo1234', 10);
  for (const u of women) {
    try {
      db.run('INSERT INTO users (email, password) VALUES (?, ?)', [`${u.name.toLowerCase()}@aura.demo`, hash]);
      const row = get('SELECT last_insert_rowid() as id');
      db.run(
        'INSERT INTO profiles (id, name, age, city, bio, photo_url, tags, photos, gender) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [row.id, u.name, u.age, u.city, u.bio, u.img, JSON.stringify(u.tags), JSON.stringify([u.img]), 'woman']
      );
    } catch (_) {
      continue;
    }
  }
  save();
}

function save() {
  if (db) fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

// Helper: run a write statement and save
function run(sql, params = []) {
  db.run(sql, params);
  save();
  return db;
}

// Helper: get one row
function get(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (stmt.step()) {
    const row = stmt.getAsObject();
    stmt.free();
    return row;
  }
  stmt.free();
  return null;
}

// Helper: get all rows
function all(sql, params = []) {
  const results = [];
  const stmt = db.prepare(sql);
  stmt.bind(params);
  while (stmt.step()) results.push(stmt.getAsObject());
  stmt.free();
  return results;
}

// Helper: insert and return last insert id
function insert(sql, params = []) {
  db.run(sql, params);
  const row = get('SELECT last_insert_rowid() as id');
  save();
  return row.id;
}

module.exports = { getDb, run, get, all, insert, save };
