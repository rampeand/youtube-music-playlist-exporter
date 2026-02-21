'use strict';

require('dotenv').config();

const express = require('express');
const session = require('express-session');
const path = require('path');
const { google } = require('googleapis');

const app = express();
const PORT = process.env.PORT || 3000;

const SCOPES = ['https://www.googleapis.com/auth/youtube.readonly'];
const REDIRECT_URI = `http://localhost:${PORT}/auth/callback`;

// ─── Middleware ─────────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
    secret: process.env.SESSION_SECRET || 'fallback-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 } // 24 hours
}));

// ─── Helper: Build OAuth2 Client for a request ──────────────────────────────────
// Credentials are taken from session (user-entered via UI) with fallback to .env
function getOAuth2Client(req) {
    const clientId = req.session.clientId || process.env.CLIENT_ID || '';
    const clientSecret = req.session.clientSecret || process.env.CLIENT_SECRET || '';
    return new google.auth.OAuth2(clientId, clientSecret, REDIRECT_URI);
}

// ─── Auth Middleware ────────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
    if (!req.session.tokens) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    next();
}

// ─── Credentials Route ──────────────────────────────────────────────────────────
// POST /auth/credentials  { clientId, clientSecret }
//   Stores credentials in the session. Validates they are non-empty.
app.post('/auth/credentials', (req, res) => {
    const { clientId, clientSecret } = req.body;
    if (!clientId || !clientSecret) {
        return res.status(400).json({ error: 'Both Client ID and Client Secret are required.' });
    }
    req.session.clientId = clientId.trim();
    req.session.clientSecret = clientSecret.trim();
    // Clear any previous auth tokens when credentials change
    req.session.tokens = null;
    res.json({ success: true });
});

// GET /auth/credentials/status
//   Returns whether credentials are configured (from session or .env)
app.get('/auth/credentials/status', (req, res) => {
    const clientId = req.session.clientId || process.env.CLIENT_ID || '';
    res.json({ configured: clientId.length > 0 });
});

// ─── Auth Routes ────────────────────────────────────────────────────────────────
app.get('/auth', (req, res) => {
    const oauth2Client = getOAuth2Client(req);
    if (!oauth2Client._clientId) {
        return res.redirect('/?error=no_credentials');
    }
    const url = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: SCOPES,
        prompt: 'consent'
    });
    res.redirect(url);
});

app.get('/auth/callback', async (req, res) => {
    const { code, error } = req.query;

    if (error) {
        return res.redirect('/?error=' + encodeURIComponent(error));
    }

    try {
        const oauth2Client = getOAuth2Client(req);
        const { tokens } = await oauth2Client.getToken(code);
        req.session.tokens = tokens;
        res.redirect('/?authenticated=true');
    } catch (err) {
        console.error('Token exchange error:', err.message);
        res.redirect('/?error=token_exchange_failed');
    }
});

app.get('/auth/status', (req, res) => {
    res.json({ authenticated: !!req.session.tokens });
});

app.get('/auth/logout', (req, res) => {
    req.session.tokens = null;
    res.json({ success: true });
});

// ─── API: List All Playlists ────────────────────────────────────────────────────
app.get('/api/playlists', requireAuth, async (req, res) => {
    try {
        const oauth2Client = getOAuth2Client(req);
        oauth2Client.setCredentials(req.session.tokens);
        const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
        const playlists = [];
        let pageToken = undefined;

        do {
            const response = await youtube.playlists.list({
                part: 'snippet,contentDetails',
                mine: true,
                maxResults: 50,
                pageToken
            });

            const items = response.data.items || [];
            playlists.push(...items.map(item => ({
                id: item.id,
                title: item.snippet.title,
                description: item.snippet.description,
                thumbnail: item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || null,
                itemCount: item.contentDetails.itemCount
            })));

            pageToken = response.data.nextPageToken;
        } while (pageToken);

        res.json({ playlists });
    } catch (err) {
        console.error('Playlists error:', err.message);
        res.status(500).json({ error: 'Failed to fetch playlists', details: err.message });
    }
});

// ─── Helper: Parse Music Metadata From Video ────────────────────────────────────
function parseMusicMetadata(video) {
    const snippet = video.snippet || {};
    const rawTitle = snippet.title || '';
    const channelTitle = snippet.videoOwnerChannelTitle || snippet.channelTitle || '';
    const description = snippet.description || '';
    const publishedAt = snippet.publishedAt || '';

    let artist = '';
    let songTitle = rawTitle;
    let album = '';
    let year = '';

    // 1. Artist from channel title: YouTube Music topic channels are named "Artist - Topic"
    if (channelTitle.endsWith(' - Topic')) {
        artist = channelTitle.replace(/ - Topic$/, '').trim();
    }

    // 2. Try to parse "Artist - Song Title" format from the video title
    const dashPattern = /^(.+?)\s[-–—]\s(.+)$/;
    const dashMatch = rawTitle.match(dashPattern);
    if (dashMatch) {
        if (!artist) {
            artist = dashMatch[1].trim();
        }
        songTitle = dashMatch[2].trim();
    }

    // 3. If still no artist, use channel title directly
    if (!artist) {
        artist = channelTitle;
    }

    // 4. Extract year from publishedAt (fallback)
    if (publishedAt) {
        year = publishedAt.substring(0, 4);
    }

    // 5. Try to extract album from description
    const descLines = description.split('\n').map(l => l.trim()).filter(Boolean);
    if (descLines.length > 0) {
        for (const line of descLines.slice(0, 5)) {
            const albumMatch = line.match(/^(?:album|from(?: the)? album)[:\s]+['"]?(.+?)['"]?$/i);
            if (albumMatch) {
                album = albumMatch[1].trim();
                break;
            }
        }
        if (!album && descLines[0] && descLines[0].length < 100 && !descLines[0].startsWith('http')) {
            if (descLines[0].split(' ').length <= 8 && !/[.!?]$/.test(descLines[0])) {
                album = descLines[0];
            }
        }
    }

    return { artist, songTitle, album, year };
}

// ─── Helper: Fetch All Playlist Items (paginated) ───────────────────────────────
async function fetchPlaylistItems(youtube, playlistId) {
    const videoIds = [];
    let pageToken = undefined;

    do {
        const response = await youtube.playlistItems.list({
            part: 'snippet,contentDetails',
            playlistId,
            maxResults: 50,
            pageToken
        });

        const items = response.data.items || [];
        for (const item of items) {
            const videoId = item.contentDetails?.videoId;
            if (videoId) videoIds.push(videoId);
        }

        pageToken = response.data.nextPageToken;
    } while (pageToken);

    return videoIds;
}

// ─── Helper: Fetch Video Details in Batches ─────────────────────────────────────
async function fetchVideoDetails(youtube, videoIds) {
    const videos = [];
    const batchSize = 50;

    for (let i = 0; i < videoIds.length; i += batchSize) {
        const batch = videoIds.slice(i, i + batchSize);
        const response = await youtube.videos.list({
            part: 'snippet,topicDetails,recordingDetails',
            id: batch.join(','),
            maxResults: 50
        });
        videos.push(...(response.data.items || []));
    }

    return videos;
}

// ─── API: Get Playlist Tracks ───────────────────────────────────────────────────
app.get('/api/playlist/:id/items', requireAuth, async (req, res) => {
    try {
        const oauth2Client = getOAuth2Client(req);
        oauth2Client.setCredentials(req.session.tokens);
        const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
        const videoIds = await fetchPlaylistItems(youtube, req.params.id);
        const videos = await fetchVideoDetails(youtube, videoIds);
        const tracks = videos.map(video => parseMusicMetadata(video));
        res.json({ tracks, total: tracks.length });
    } catch (err) {
        console.error('Playlist items error:', err.message);
        res.status(500).json({ error: 'Failed to fetch playlist items', details: err.message });
    }
});

// ─── API: Export Playlist to CSV ────────────────────────────────────────────────
app.get('/api/playlist/:id/export', requireAuth, async (req, res) => {
    try {
        const oauth2Client = getOAuth2Client(req);
        oauth2Client.setCredentials(req.session.tokens);
        const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
        const { name: playlistName = 'playlist' } = req.query;

        const videoIds = await fetchPlaylistItems(youtube, req.params.id);
        const videos = await fetchVideoDetails(youtube, videoIds);

        const escapeCSV = (val) => {
            const str = String(val || '');
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
        };

        const header = ['Artist Name', 'Song Title', 'Album Name', 'Year of Release'];
        const rows = videos.map(video => {
            const { artist, songTitle, album, year } = parseMusicMetadata(video);
            return [escapeCSV(artist), escapeCSV(songTitle), escapeCSV(album), escapeCSV(year)];
        });

        const csvContent = [header, ...rows].map(row => row.join(',')).join('\r\n');
        const safeName = playlistName.replace(/[^a-z0-9_\-\s]/gi, '_');
        const filename = `${safeName}_playlist.csv`;

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send('\uFEFF' + csvContent); // BOM for Excel UTF-8 compatibility
    } catch (err) {
        console.error('Export error:', err.message);
        res.status(500).json({ error: 'Failed to export playlist', details: err.message });
    }
});

// ─── Start Server ───────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`\n🎵 YouTube Music Playlist Exporter`);
    console.log(`   Server running at: http://localhost:${PORT}`);
    console.log(`   Open the URL above in your browser\n`);
});
