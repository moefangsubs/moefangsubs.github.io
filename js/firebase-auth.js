const MOECHOICE_API_URL = 'https://site.diskon.cloud/~moefa404/store/data/moechoice/api.php';

function checkIsIndexPage() {
    const path = window.location.pathname.toLowerCase();
    return path === '/' || path.endsWith('/index.html') || path.endsWith('moefangsubs.github.io') || path.endsWith('moefangsubs.github.io/');
} 

function getIndexRedirectTarget() {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
        return 'index.html';
    }
    return '/index.html';
}

async function verifyMoeChoiceGatekeeper(user) {
    try {
        const res = await fetch(`${MOECHOICE_API_URL}?action=check_status`, {
            method: 'POST',
            headers: {
                'Content-Type': 'text/plain;charset=UTF-8'
            },
            body: JSON.stringify({
                uid: user.uid,
                email: user.email
            })
        });

        const data = await res.json();
        if (!data || !data.success) return;

        if (data.status === 'BELUM_VOTE') {
            window.location.replace('vote.html');
        } else if (data.status === 'SUDAH_VOTE' && data.canRevote) {
            injectMoeChoiceRevoteBanner();
        }
    } catch (err) {
        console.error('Gatekeeper MoeChoice error:', err);
    }
}

document.addEventListener('DOMContentLoaded', function() {
    const isIndexPage = checkIsIndexPage();
    const isVotePage = window.location.pathname.toLowerCase().includes('vote.html');
    const loginBox = document.getElementById('login-box');
    const welcomeBackBox = document.getElementById('welcome-back-box');
    const messageArea = document.getElementById('message-area');
    const googleLoginBtn = document.getElementById('google-login-btn');

    function showMessage(message, isError = false) {
        if (!messageArea) return;
        messageArea.textContent = message;
        messageArea.style.backgroundColor = isError ? '#c70000' : 'var(--moe)';
        messageArea.classList.add('show');
        setTimeout(() => { messageArea.classList.remove('show'); }, 4000);
    }

    auth.onAuthStateChanged(async (user) => {
        if (user) {
            if (typeof rtdb !== 'undefined') {
                const userStatusRef = rtdb.ref('/onlineUsers/' + user.uid);
                userStatusRef.set(true);
                userStatusRef.onDisconnect().remove();
            }

            if (isIndexPage) {
                if (loginBox) loginBox.style.display = 'none';
                if (welcomeBackBox) {
                    const usernameEl = document.getElementById('welcome-username');
                    if (usernameEl) usernameEl.textContent = user.displayName;
                    welcomeBackBox.style.display = 'block';
                }
            } else {
                if (typeof fetchTrakteerUrlAndInject === 'function') {
                    fetchTrakteerUrlAndInject();
                }
                if (!isVotePage) {
                    await verifyMoeChoiceGatekeeper(user);
                }
            }
        } else {
            if (!isIndexPage) {
                window.location.replace(getIndexRedirectTarget());
            } else {
                if (loginBox) loginBox.style.display = 'block';
                if (welcomeBackBox) welcomeBackBox.style.display = 'none';
            }
        }
    });

    if (googleLoginBtn) {
        googleLoginBtn.addEventListener('click', () => {
            const provider = new firebase.auth.GoogleAuthProvider();
            showMessage('Membuka jendela login Google...', false);

            auth.signInWithPopup(provider)
                .then((result) => {
                    const user = result.user;
                    showMessage(`Selamat datang, ${user.displayName}!`, false);
                }).catch((error) => {
                    if (error.code === 'auth/popup-closed-by-user') {
                        showMessage('Jendela login ditutup sebelum selesai.', true);
                    } else {
                        showMessage('Gagal login dengan Google. Coba lagi.', true);
                    }
                    console.error('Google Sign-In Error:', error);
                });
        });
    }
});


function injectMoeChoiceRevoteBanner() {
    if (document.getElementById('moechoice-revote-banner')) return;

    const style = document.createElement('style');
    style.textContent = `
        #moechoice-revote-banner {
            position: fixed;
            right: 18px;
            bottom: 18px;
            z-index: 9500;
            background: linear-gradient(135deg, #440079, #7000c7);
            color: #ffffff;
            border: 2px solid #d9a7ff;
            border-radius: 16px;
            padding: 14px 16px;
            max-width: 310px;
            box-shadow: 0 12px 30px rgba(68, 0, 121, 0.38);
            font-family: 'M PLUS Rounded 1c', sans-serif;
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        #moechoice-revote-banner .revote-banner-title {
            font-weight: 800;
            font-size: 0.92rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        #moechoice-revote-banner .revote-banner-desc {
            font-size: 0.8rem;
            line-height: 1.45;
            color: #f3e8ff;
        }
        #moechoice-revote-banner .revote-banner-btn {
            display: inline-block;
            text-align: center;
            background: #ffffff;
            color: #440079;
            font-weight: 800;
            font-size: 0.82rem;
            padding: 8px 14px;
            border-radius: 999px;
            text-decoration: none;
            transition: transform 0.18s ease, background-color 0.18s ease;
        }
        #moechoice-revote-banner .revote-banner-btn:hover {
            background: #f3e8ff;
            transform: translateY(-1px);
        }
        #moechoice-revote-banner .revote-banner-close {
            background: none;
            border: none;
            color: #e9d5ff;
            font-size: 1.1rem;
            cursor: pointer;
            padding: 0 4px;
            line-height: 1;
        }
    `;
    document.head.appendChild(style);

    const banner = document.createElement('div');
    banner.id = 'moechoice-revote-banner';
    banner.innerHTML = `
        <div class="revote-banner-title">
            <span>MoeChoice 2026 — Re-Vote</span>
            <button type="button" class="revote-banner-close" aria-label="Tutup">&times;</button>
        </div>
        <div class="revote-banner-desc">Database lagu baru telah diperbarui! Kamu memiliki 1x kesempatan untuk mengubah pilihanmu.</div>
        <a href="vote.html" class="revote-banner-btn">RE-VOTE SEKARANG &raquo;</a>
    `;
    document.body.appendChild(banner);

    banner.querySelector('.revote-banner-close').addEventListener('click', () => {
        banner.remove();
    });
}
