const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

const app = express();
app.use(cors());
app.use(express.json());

// Serve frontend static files
app.use(express.static(__dirname));

// API routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/profiles', require('./routes/profiles'));
app.use('/api/swipes', require('./routes/swipes'));
app.use('/api/messages', require('./routes/messages'));

// Health check
app.get('/api/health', (_, res) => res.json({ status: 'ok', app: 'Aura Dating API' }));

// Page routes
app.get('/login',     (_, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/dashboard', (_, res) => res.sendFile(path.join(__dirname, 'dashboard.html')));
app.get('/matches',   (_, res) => res.sendFile(path.join(__dirname, 'matches.html')));
app.get('/chat',      (_, res) => res.sendFile(path.join(__dirname, 'chat.html')));
app.get('/profile',   (_, res) => res.sendFile(path.join(__dirname, 'profile.html')));
app.get('/payment',   (_, res) => res.sendFile(path.join(__dirname, 'payment.html')));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
	const url = `http://localhost:${PORT}`;
	console.log(`Aura API running on ${url}`);

	// Open default browser on Windows
	try { exec(`start "" "${url}"`); } catch (e) { /* ignore */ }

	// Try to open Chrome explicitly if present
	const chromePaths = [
		'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
		'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
	];
	for (const p of chromePaths) {
		if (fs.existsSync(p)) {
			try { exec(`"${p}" --new-window "${url}"`); } catch (e) { /* ignore */ }
			break;
		}
	}
});
