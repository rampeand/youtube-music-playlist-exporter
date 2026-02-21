# YouTube Music Playlist Exporter

A web app that authenticates with your Google account, displays all your YouTube Music playlists, and lets you export them to CSV files.

## Features
- 🔐 Secure Google OAuth2 login (read-only access)
- 📋 Lists all your YouTube playlists
- 📥 One-click CSV export per playlist
- 📊 CSV columns: **Artist Name**, **Song Title**, **Album Name**, **Year of Release**

---

## Prerequisites
- [Node.js](https://nodejs.org/) v18 or later
- A Google Cloud project with YouTube Data API v3 enabled

## Setup

### 1. Google Cloud Credentials

1. Go to [https://console.cloud.google.com/](https://console.cloud.google.com/)
2. Create or select a project
3. Navigate to **APIs & Services → Library**, enable **YouTube Data API v3**
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth 2.0 Client ID**
5. Application type: **Web application**
6. Add authorized redirect URI: `http://localhost:3000/auth/callback`
7. Copy the **Client ID** and **Client Secret**

> ⚠️ You may also need to add your Google account as a **test user** under **OAuth consent screen → Test users** while the app is in testing mode.

### 2. Configure Environment

Edit the `.env` file in the project root:

```
CLIENT_ID=your-actual-client-id
CLIENT_SECRET=your-actual-client-secret
SESSION_SECRET=any-random-string-you-choose
PORT=3000
```

### 3. Install & Run

```bash
npm install
node server.js
```

Open your browser and go to: **http://localhost:3000**

---

## Usage

1. Click **Sign in with Google** and authorize the app
2. You'll be redirected back and your playlists will load automatically
3. Click **Export to CSV** next to any playlist to download it
4. Open the `.csv` file in Excel or Google Sheets

---

## Notes on Metadata

The YouTube Data API provides metadata based on what's available for each video:

| Field | Source |
|---|---|
| **Artist Name** | Channel title (strips "- Topic" suffix for YouTube Music uploads) or parsed from `"Artist - Song"` title format |
| **Song Title** | Video title (or the portion after ` - ` if in artist-song format) |
| **Album Name** | Parsed from video description if present |
| **Year of Release** | Year from the video's published date |

For official YouTube Music topic channel uploads, metadata is most accurate. For other videos in playlists, some fields may be blank — this is expected due to API limitations.

---

## Project Structure

```
zonal-gravity/
├── server.js          # Express server, OAuth2, API routes
├── package.json
├── .env               # Your credentials (do not commit!)
├── .env.example       # Template for credentials
└── public/
    ├── index.html     # Main page
    ├── style.css      # Dark theme styles
    └── app.js         # Client-side logic
```
