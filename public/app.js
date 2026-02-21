'use strict';

// ─── State ──────────────────────────────────────────────────────────────────────
let isAuthenticated = false;
let credentialsConfigured = false;

// ─── DOM Refs ───────────────────────────────────────────────────────────────────
const heroSection = document.getElementById('hero-section');
const dashboardSection = document.getElementById('dashboard-section');
const userControls = document.getElementById('user-controls');
const logoutBtn = document.getElementById('logout-btn');
const loadPlaylistsBtn = document.getElementById('load-playlists-btn');
const playlistGrid = document.getElementById('playlist-grid');
const loadingState = document.getElementById('loading-state');
const errorState = document.getElementById('error-state');
const errorMessage = document.getElementById('error-message');
const emptyState = document.getElementById('empty-state');
const playlistCountLabel = document.getElementById('playlist-count-label');
const exportOverlay = document.getElementById('export-overlay');
const exportOverlayLabel = document.getElementById('export-overlay-label');
const toast = document.getElementById('toast');

// Setup flow
const stepCredentials = document.getElementById('step-credentials');
const stepSignin = document.getElementById('step-signin');
const credentialsForm = document.getElementById('credentials-form');
const inputClientId = document.getElementById('input-client-id');
const inputClientSecret = document.getElementById('input-client-secret');
const credentialsError = document.getElementById('credentials-error');
const saveCredentialsBtn = document.getElementById('save-credentials-btn');
const editCredentialsBtn = document.getElementById('edit-credentials-btn');
const toggleSecretBtn = document.getElementById('toggle-secret-btn');

// ─── Toast ───────────────────────────────────────────────────────────────────────
let toastTimer = null;
function showToast(message, type = 'info') {
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.className = 'toast'; }, 3500);
}

// ─── Show/Hide Sections ───────────────────────────────────────────────────────────
function showHero() {
    heroSection.classList.remove('hidden');
    dashboardSection.classList.add('hidden');
    userControls.classList.add('hidden');
}

function showDashboard() {
    heroSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    userControls.classList.remove('hidden');
}

function showCredentialsStep() {
    stepCredentials.classList.remove('hidden');
    stepSignin.classList.add('hidden');
}

function showSigninStep() {
    stepCredentials.classList.add('hidden');
    stepSignin.classList.remove('hidden');
}

// ─── Loading / Error state helpers ───────────────────────────────────────────────
function showLoading() {
    loadingState.classList.remove('hidden');
    errorState.classList.add('hidden');
    emptyState.classList.add('hidden');
    playlistGrid.innerHTML = '';
}

function hideLoading() {
    loadingState.classList.add('hidden');
}

function showError(msg) {
    errorMessage.textContent = msg;
    errorState.classList.remove('hidden');
    hideLoading();
}

function showEmpty() {
    emptyState.classList.remove('hidden');
    hideLoading();
}

// ─── Toggle Client Secret Visibility ────────────────────────────────────────────
toggleSecretBtn.addEventListener('click', () => {
    const isPassword = inputClientSecret.type === 'password';
    inputClientSecret.type = isPassword ? 'text' : 'password';
    toggleSecretBtn.setAttribute('aria-label', isPassword ? 'Hide secret' : 'Show secret');
    // Swap icon
    document.getElementById('eye-icon').innerHTML = isPassword
        ? `<path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46A11.804 11.804 0 0 0 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z" fill="currentColor"/>`
        : `<path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" fill="currentColor"/>`;
});

// ─── Credentials Form Submit ──────────────────────────────────────────────────────
credentialsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    credentialsError.classList.add('hidden');
    inputClientId.classList.remove('error');
    inputClientSecret.classList.remove('error');

    const clientId = inputClientId.value.trim();
    const clientSecret = inputClientSecret.value.trim();

    if (!clientId) {
        inputClientId.classList.add('error');
        showFieldError('Client ID is required.');
        inputClientId.focus();
        return;
    }
    if (!clientSecret) {
        inputClientSecret.classList.add('error');
        showFieldError('Client Secret is required.');
        inputClientSecret.focus();
        return;
    }

    saveCredentialsBtn.disabled = true;
    saveCredentialsBtn.textContent = 'Saving…';

    try {
        const res = await fetch('/auth/credentials', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clientId, clientSecret })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save credentials');

        credentialsConfigured = true;
        showSigninStep();
        showToast('Credentials saved — ready to sign in!', 'success');
    } catch (err) {
        showFieldError(err.message);
    } finally {
        saveCredentialsBtn.disabled = false;
        saveCredentialsBtn.innerHTML = `Save &amp; Continue <svg class="btn-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8-8-8z" fill="currentColor"/></svg>`;
    }
});

function showFieldError(msg) {
    credentialsError.textContent = msg;
    credentialsError.classList.remove('hidden');
}

editCredentialsBtn.addEventListener('click', () => {
    showCredentialsStep();
    inputClientId.focus();
});

// ─── Init ────────────────────────────────────────────────────────────────────────
async function init() {
    const params = new URLSearchParams(window.location.search);
    if (params.has('error')) {
        const err = params.get('error');
        showToast(`Authentication failed: ${err}`, 'error');
        window.history.replaceState({}, '', '/');
    }

    // Check credentials & auth status in parallel
    const [authRes, credRes] = await Promise.all([
        fetch('/auth/status').then(r => r.json()).catch(() => ({ authenticated: false })),
        fetch('/auth/credentials/status').then(r => r.json()).catch(() => ({ configured: false }))
    ]);

    isAuthenticated = authRes.authenticated;
    credentialsConfigured = credRes.configured;

    if (isAuthenticated) {
        showDashboard();
        if (params.has('authenticated')) {
            window.history.replaceState({}, '', '/');
            loadPlaylists();
        }
    } else {
        showHero();
        if (credentialsConfigured) {
            showSigninStep();
        } else {
            showCredentialsStep();
        }
    }
}

// ─── Load Playlists ──────────────────────────────────────────────────────────────
async function loadPlaylists() {
    if (!isAuthenticated) return;

    showLoading();
    loadPlaylistsBtn.disabled = true;
    loadPlaylistsBtn.textContent = 'Loading…';

    try {
        const res = await fetch('/api/playlists');

        if (res.status === 401) {
            isAuthenticated = false;
            showHero();
            showToast('Session expired. Please sign in again.', 'error');
            return;
        }

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.details || err.error || `HTTP ${res.status}`);
        }

        const data = await res.json();
        const playlists = data.playlists || [];

        hideLoading();

        if (playlists.length === 0) {
            showEmpty();
            playlistCountLabel.textContent = 'No playlists found';
            return;
        }

        playlistCountLabel.textContent = `${playlists.length} playlist${playlists.length !== 1 ? 's' : ''} found`;
        renderPlaylists(playlists);
    } catch (err) {
        console.error('Failed to load playlists:', err);
        showError(`Could not load playlists: ${err.message}`);
        showToast('Failed to load playlists', 'error');
    } finally {
        loadPlaylistsBtn.disabled = false;
        loadPlaylistsBtn.innerHTML = `
      <svg class="btn-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M17.65 6.35a7.958 7.958 0 0 0-6.15-2.35c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" fill="currentColor"/>
      </svg>
      Load Playlists`;
    }
}

// ─── Render Playlist Cards ───────────────────────────────────────────────────────
function renderPlaylists(playlists) {
    playlistGrid.innerHTML = '';
    playlists.forEach(playlist => {
        const card = document.createElement('div');
        card.className = 'playlist-card';
        card.setAttribute('role', 'listitem');
        const trackWord = playlist.itemCount === 1 ? 'track' : 'tracks';
        const thumbHtml = playlist.thumbnail
            ? `<img class="playlist-thumbnail" src="${escapeHtml(playlist.thumbnail)}" alt="${escapeHtml(playlist.title)} thumbnail" loading="lazy" />`
            : `<div class="playlist-thumbnail-placeholder" aria-hidden="true">🎵</div>`;
        const descHtml = playlist.description
            ? `<p class="playlist-description">${escapeHtml(playlist.description)}</p>` : '';

        card.innerHTML = `
      <div class="playlist-card-top">
        ${thumbHtml}
        <div class="playlist-info">
          <div class="playlist-name" title="${escapeHtml(playlist.title)}">${escapeHtml(playlist.title)}</div>
          <div class="playlist-meta">${playlist.itemCount} ${trackWord}</div>
        </div>
      </div>
      ${descHtml}
      <div class="playlist-card-footer">
        <button
          class="btn btn-export"
          id="export-btn-${escapeHtml(playlist.id)}"
          aria-label="Export ${escapeHtml(playlist.title)} to CSV"
          onclick="exportPlaylist('${escapeHtml(playlist.id)}', '${escapeHtml(playlist.title).replace(/'/g, "\\'")}')"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" fill="currentColor"/>
          </svg>
          Export to CSV
        </button>
      </div>`;

        playlistGrid.appendChild(card);
    });
}

// ─── Export Playlist ─────────────────────────────────────────────────────────────
async function exportPlaylist(playlistId, playlistName) {
    const btn = document.getElementById(`export-btn-${playlistId}`);
    if (btn) btn.disabled = true;

    exportOverlayLabel.textContent = `Fetching tracks from "${playlistName}"…`;
    exportOverlay.classList.remove('hidden');

    try {
        const res = await fetch(`/api/playlist/${playlistId}/export?name=${encodeURIComponent(playlistName)}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.details || err.error || `HTTP ${res.status}`);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${playlistName.replace(/[^a-z0-9_\-\s]/gi, '_')}_playlist.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(`✓ "${playlistName}" exported successfully!`, 'success');
    } catch (err) {
        console.error('Export failed:', err);
        showToast(`Export failed: ${err.message}`, 'error');
    } finally {
        exportOverlay.classList.add('hidden');
        if (btn) btn.disabled = false;
    }
}

// ─── Logout ──────────────────────────────────────────────────────────────────────
async function logout() {
    try { await fetch('/auth/logout'); } catch { /* ignore */ }
    isAuthenticated = false;
    playlistGrid.innerHTML = '';
    playlistCountLabel.textContent = 'Load your playlists to get started';
    showHero();
    if (credentialsConfigured) showSigninStep(); else showCredentialsStep();
    showToast('Disconnected from Google account', 'info');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────────
function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// ─── Event Listeners ──────────────────────────────────────────────────────────────
logoutBtn.addEventListener('click', logout);
loadPlaylistsBtn.addEventListener('click', loadPlaylists);

// ─── Kick Off ────────────────────────────────────────────────────────────────────
init();
