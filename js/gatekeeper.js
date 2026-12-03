// ----------------------
// Gatekeeper Config
// ----------------------
const MOECHOICE_API_URL = 'https://site.diskon.cloud/~moefa404/store/data/moechoice/api.php';

async function checkMoeChoiceAccess(user, currentPage) {
    if (!user) {
        if (!currentPage.endsWith('index.html') && currentPage !== '/') {
            window.location.replace('index.html');
        }
        return;
    }

    try {
        const idToken = await user.getIdToken();
        const res = await fetch(`${MOECHOICE_API_URL}?action=check_status`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${idToken}`
            },
            body: JSON.stringify({
                uid: user.uid,
                email: user.email
            })
        });

        const data = await res.json();
        if (!data.success) return;

        const isVotePage = currentPage.includes('vote.html');
        const isIndexPage = currentPage.endsWith('index.html') || currentPage === '/' || currentPage === '';

        if (data.status === 'BELUM_VOTE') {
            if (!isVotePage) {
                window.location.replace('vote.html');
            }
        } else if (data.status === 'SUDAH_VOTE') {
            if (isIndexPage) {
                window.location.replace('sitemap.html');
            }
        }
    } catch (err) {
        console.error('Gatekeeper check error:', err);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    if (typeof firebase !== 'undefined' && firebase.auth) {
        firebase.auth().onAuthStateChanged((user) => {
            const path = window.location.pathname;
            if (!path.includes('vote.html')) {
                checkMoeChoiceAccess(user, path);
            }
        });
    }
});
