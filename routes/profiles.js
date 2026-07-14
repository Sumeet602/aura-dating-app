const router = require('express').Router();
const { getDb, get, all, run } = require('../db');
const auth = require('../middleware');

function normalizePreference(value) {
  if (!value) return 'everyone';
  const map = {
    everyone: 'everyone', all: 'everyone', any: 'everyone', anyone: 'everyone',
    woman: 'woman', women: 'woman', female: 'woman', girl: 'woman', girls: 'woman',
    man: 'man', men: 'man', male: 'man', guy: 'man', guys: 'man',
    'non-binary': 'non-binary', nonbinary: 'non-binary', nb: 'non-binary', 'non binary': 'non-binary',
    lgbtq: 'lgbtq', lgbt: 'lgbtq', queer: 'lgbtq', rainbow: 'lgbtq'
  };
  const normalized = map[String(value).toLowerCase().trim()];
  return normalized || 'everyone';
}

const VALID_GENDERS = new Set(['man', 'woman', 'non-binary', 'transgender', 'genderfluid', 'other']);

// GET /api/profiles — filtered by user's looking_for preference (or ?gender= override)
router.get('/', auth, async (req, res) => {
  await getDb();

  // Determine gender filter: explicit query param > user's saved looking_for
  let genderFilter;
  if (req.query.gender !== undefined) {
    genderFilter = normalizePreference(req.query.gender);
  } else {
    const me = get('SELECT looking_for FROM profiles WHERE id = ?', [req.user.id]);
    genderFilter = normalizePreference(me?.looking_for || 'everyone');
  }

  const swiped = all('SELECT swiped_id FROM swipes WHERE swiper_id = ?', [req.user.id]).map(r => r.swiped_id);
  const exclude = [req.user.id, ...swiped];
  const placeholders = exclude.map(() => '?').join(',');

  let profiles;
  if (genderFilter === 'everyone') {
    profiles = all(`SELECT * FROM profiles WHERE id NOT IN (${placeholders})`, exclude);
  } else if (genderFilter === 'lgbtq') {
    // LGBTQ+ simplified to non-binary only (transgender/genderfluid filters removed)
    profiles = all(
      `SELECT * FROM profiles WHERE id NOT IN (${placeholders}) AND gender IN ('non-binary')`,
      exclude
    );
  } else {
    profiles = all(
      `SELECT * FROM profiles WHERE id NOT IN (${placeholders}) AND gender = ?`,
      [...exclude, normalizePreference(genderFilter)]
    );
  }

  res.json(profiles.map(p => ({
    ...p,
    tags: JSON.parse(p.tags || '[]'),
    photos: JSON.parse(p.photos || '[]')
  })));
});

// GET /api/profiles/me
router.get('/me', auth, async (req, res) => {
  await getDb();
  const profile = get('SELECT * FROM profiles WHERE id = ?', [req.user.id]);
  if (!profile) return res.status(404).json({ error: 'Profile not found' });
  res.json({ ...profile, tags: JSON.parse(profile.tags || '[]'), photos: JSON.parse(profile.photos || '[]') });
});

// PUT /api/profiles/me
router.put('/me', auth, async (req, res) => {
  await getDb();
  const { name, age, city, bio, photo_url, tags, photos, gender, looking_for } = req.body;
  const current = get('SELECT * FROM profiles WHERE id = ?', [req.user.id]);
  if (!current) return res.status(404).json({ error: 'Profile not found' });

  // Validate photos max 5
  const photosArr = Array.isArray(photos) ? photos.slice(0, 5) : JSON.parse(current.photos || '[]');
  const safeLookingFor = normalizePreference(looking_for ?? current.looking_for ?? 'everyone');
  const requestedGender = String(gender ?? current.gender ?? 'other').toLowerCase().trim();
  const safeGender = VALID_GENDERS.has(requestedGender) ? requestedGender : (current.gender || 'other');

  run(`UPDATE profiles SET name=?, age=?, city=?, bio=?, photo_url=?, tags=?, photos=?, gender=?, looking_for=? WHERE id=?`, [
    name ?? current.name,
    age ?? current.age,
    city ?? current.city,
    bio ?? current.bio,
    photo_url ?? current.photo_url,
    tags ? JSON.stringify(tags) : current.tags,
    JSON.stringify(photosArr),
    safeGender,
    safeLookingFor,
    req.user.id
  ]);
  const updated = get('SELECT * FROM profiles WHERE id = ?', [req.user.id]);
  res.json({ ...updated, tags: JSON.parse(updated.tags || '[]'), photos: JSON.parse(updated.photos || '[]') });
});

// POST /api/profiles/verify — submit ID verification (once per user)
router.post('/verify', auth, async (req, res) => {
  await getDb();
  const { doc_type } = req.body;
  const validDocs = ['passport', 'national_id', 'drivers_license', 'voter_id'];
  if (!doc_type || !validDocs.includes(doc_type)) {
    return res.status(400).json({ error: 'Invalid document type' });
  }
  const profile = get('SELECT id_verified FROM profiles WHERE id = ?', [req.user.id]);
  if (!profile) return res.status(404).json({ error: 'Profile not found' });
  if (profile.id_verified) return res.status(409).json({ error: 'Already verified' });

  run(`UPDATE profiles SET id_verified=1, id_doc_type=?, id_submitted_at=CURRENT_TIMESTAMP WHERE id=?`,
    [doc_type, req.user.id]);
  res.json({ success: true, message: 'Identity verified successfully' });
});

// DELETE /api/profiles/verify — reset ID verification so user can re-verify
router.delete('/verify', auth, async (req, res) => {
  await getDb();
  const profile = get('SELECT id_verified FROM profiles WHERE id = ?', [req.user.id]);
  if (!profile) return res.status(404).json({ error: 'Profile not found' });
  if (!profile.id_verified) return res.status(400).json({ error: 'Not verified yet' });
  run(`UPDATE profiles SET id_verified=0, id_doc_type=NULL, id_submitted_at=NULL WHERE id=?`, [req.user.id]);
  res.json({ success: true });
});

// GET /api/profiles/:id
router.get('/:id', auth, async (req, res) => {
  await getDb();
  const profile = get('SELECT * FROM profiles WHERE id = ?', [req.params.id]);
  if (!profile) return res.status(404).json({ error: 'Profile not found' });
  res.json({ ...profile, tags: JSON.parse(profile.tags || '[]'), photos: JSON.parse(profile.photos || '[]') });
});

module.exports = router;
