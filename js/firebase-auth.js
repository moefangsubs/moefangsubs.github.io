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
