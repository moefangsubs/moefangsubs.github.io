// ----------------------
// MoeChoice 2026 Frontend
// ----------------------
const API_BASE_URL = 'https://site.diskon.cloud/~moefa404/store/data/moechoice/api.php';
const DRAFT_STORAGE_KEY = 'moechoice_2026_draft_v3';

let currentUser = null;
let currentIdToken = '';
let userStatus = 'voter';
let pollCategories = [];
let currentStepIndex = 0;
let selections = {};
let showGraduatedState = {};
let customVarietyRows = [];
let customCombos = [];
let openKoujichuuGroupId = null;
let editingFromFinish = false;
let isTransitioningPage = false;
let miniTrayCollapsed = false;
let lastRenderedTrayCatId = null;
let lastRenderedTrayIds = [];

const STAGES = [
    { id: 1, label: 'Tahap 1: Member' },
    { id: 2, label: 'Tahap 2: Diskografi' },
    { id: 3, label: 'Tahap 3: Unit & Gen' },
    { id: 4, label: 'Tahap 4: Visual' },
    { id: 5, label: 'Tahap 5: Community' }
];

document.addEventListener('DOMContentLoaded', () => {
    const loadingScreen = document.getElementById('loading-screen');
    const btnNext = document.getElementById('btn-next');
    const btnPrev = document.getElementById('btn-prev');
    const btnReset = document.getElementById('btn-reset');
    const modal = document.getElementById('center-modal');
    const modalClose = document.getElementById('center-modal-close');
    const resetModal = document.getElementById('reset-modal');
    const resetModalClose = document.getElementById('reset-modal-close');
    const resetCancelBtn = document.getElementById('reset-cancel-btn');
    const resetConfirmBtn = document.getElementById('reset-confirm-btn');

    modalClose.addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
    });

    const closeResetModal = () => resetModal.classList.add('hidden');
    resetModalClose.addEventListener('click', closeResetModal);
    resetCancelBtn.addEventListener('click', closeResetModal);
    resetModal.addEventListener('click', (e) => {
        if (e.target === resetModal) closeResetModal();
    });

    btnReset.addEventListener('click', () => {
        resetModal.classList.remove('hidden');
    });

    resetConfirmBtn.addEventListener('click', () => {
        closeResetModal();
        resetCurrentPageSelections();
    });

    const miniTrayToggle = document.getElementById('mini-tray-toggle');
    if (miniTrayToggle) {
        miniTrayToggle.addEventListener('click', () => {
            miniTrayCollapsed = !miniTrayCollapsed;
            updateMiniTrayCollapseUI();
        });
    }

    firebase.auth().onAuthStateChanged(async (user) => {
        if (!user) {
            window.location.replace('index.html');
            return;
        }

        currentUser = user;
        currentIdToken = await user.getIdToken();

        try {
            const statusRes = await callBackend('check_status', {
                uid: user.uid,
                email: user.email
            });

            if (statusRes.role) {
                userStatus = statusRes.role;
            }

            if (statusRes.status === 'SUDAH_VOTE') {
                if (userStatus === 'admin') {
                    await renderResultsView();
                } else {
                    renderAlreadyVotedView();
                }
                loadingScreen.style.display = 'none';
                return;
            }

            const initRes = await callBackend('get_categories', {
                uid: user.uid,
                email: user.email
            });

            if (!initRes.success) {
                throw new Error(initRes.message || 'Gagal memuat kategori.');
            }

            pollCategories = initRes.categories || [];
            loadDraftFromStorage();
            loadingScreen.style.display = 'none';
            playOpeningSplashThenIntro();
        } catch (err) {
            console.error(err);
            loadingScreen.style.display = 'none';
            alert('Terjadi kesalahan saat memuat sistem voting. Silakan muat ulang halaman.');
        }
    });

    btnNext.addEventListener('click', async () => {
        const page = pollCategories[currentStepIndex];
        if (!page || isTransitioningPage) return;

        if (page.type === 'finish') {
            await handleFinalSubmit();
            return;
        }

        if (editingFromFinish) {
            editingFromFinish = false;
            const finishIdx = pollCategories.findIndex(c => c.type === 'finish');
            if (finishIdx > -1) {
                transitionToPage(finishIdx, 'finish');
            }
            return;
        }

        if (currentStepIndex < pollCategories.length - 1) {
            transitionToPage(currentStepIndex + 1, 'next');
        }
    });

    btnPrev.addEventListener('click', () => {
        if (isTransitioningPage) return;
        if (editingFromFinish) {
            editingFromFinish = false;
            const finishIdx = pollCategories.findIndex(c => c.type === 'finish');
            if (finishIdx > -1) {
                transitionToPage(finishIdx, 'finish');
            }
            return;
        }
        if (currentStepIndex > 0) {
            transitionToPage(currentStepIndex - 1, 'prev');
        }
    });
});

function playOpeningSplashThenIntro() {
    const splash = document.getElementById('opening-splash');
    const pageContent = document.getElementById('page-content');
    if (!splash) {
        renderPage(0, 'init');
        return;
    }

    splash.classList.remove('hidden');
    void splash.offsetWidth;
    splash.classList.add('play-anim');

    setTimeout(() => {
        splash.classList.add('hidden');
        splash.classList.remove('play-anim');
        renderPage(0, 'init');
        pageContent.classList.add('fade-in');
        setTimeout(() => {
            pageContent.classList.remove('fade-in');
        }, 480);
    }, 2800);
}

async function callBackend(action, payload = {}) {
    const response = await fetch(`${API_BASE_URL}?action=${encodeURIComponent(action)}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'text/plain;charset=UTF-8'
        },
        body: JSON.stringify({
            ...payload,
            idToken: currentIdToken
        })
    });
    return await response.json();
}

function loadDraftFromStorage() {
    try {
        const raw = localStorage.getItem(`${DRAFT_STORAGE_KEY}_${currentUser.uid}`);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                selections = parsed.selections || {};
                customVarietyRows = Array.isArray(parsed.customVarietyRows) ? parsed.customVarietyRows : [];
                customCombos = Array.isArray(parsed.customCombos) ? parsed.customCombos : [];
            }
        }
    } catch (e) {
        selections = {};
        customVarietyRows = [];
        customCombos = [];
    }
}

function saveDraftToStorage() {
    try {
        localStorage.setItem(`${DRAFT_STORAGE_KEY}_${currentUser.uid}`, JSON.stringify({
            selections: selections,
            customVarietyRows: customVarietyRows,
            customCombos: customCombos
        }));
    } catch (e) {}
}

function showToast(msg, isError = false) {
    const toast = document.getElementById('toast-notice');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.toggle('toast-error', !!isError);
    toast.classList.remove('hidden');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}

function smoothScrollTop() {
    const targets = [
        document.scrollingElement,
        document.documentElement,
        document.body,
        document.getElementById('main-app')
    ].filter(Boolean);

    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });

    targets.forEach(el => {
        if (typeof el.scrollTo === 'function') {
            el.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
        } else {
            el.scrollTop = 0;
        }
    });
}

function transitionToPage(targetIndex, direction = 'next') {
    if (isTransitioningPage) return;
    isTransitioningPage = true;
    const pageContent = document.getElementById('page-content');
    pageContent.classList.remove('fade-in');
    pageContent.classList.add('fade-out');
    smoothScrollTop();

    setTimeout(() => {
        currentStepIndex = targetIndex;
        renderPage(currentStepIndex, direction);
        pageContent.classList.remove('fade-out');
        void pageContent.offsetWidth;
        pageContent.classList.add('fade-in');

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                smoothScrollTop();
            });
        });

        setTimeout(() => {
            pageContent.classList.remove('fade-in');
            isTransitioningPage = false;
        }, 480);
    }, 340);
}

function getLockedHitKiganIds() {
    const kjSelections = selections['cat_koujichuu_moment'] || [];
    const hkCat = pollCategories.find(c => c.id === 'cat_hit_kigan');
    if (!hkCat) return [];
    const hkIdSet = new Set((hkCat.items || []).map(it => it.id));
    return kjSelections.filter(id => hkIdSet.has(id)).slice(0, hkCat.max || 5);
}

function syncHitKiganSelections() {
    const lockedIds = getLockedHitKiganIds();
    const current = selections['cat_hit_kigan'] || [];
    const hkCat = pollCategories.find(c => c.id === 'cat_hit_kigan');
    const maxAllowed = hkCat ? hkCat.max : 5;

    const merged = [...lockedIds];
    for (const id of current) {
        if (!merged.includes(id) && merged.length < maxAllowed) {
            merged.push(id);
        }
    }
    selections['cat_hit_kigan'] = merged;
    saveDraftToStorage();
    return lockedIds;
}

function resetCurrentPageSelections() {
    const config = pollCategories[currentStepIndex];
    if (!config || config.type !== 'poll') return;

    stopBackgroundMusic();

    if (config.id === 'cat_hit_kigan') {
        const lockedIds = getLockedHitKiganIds();
        selections[config.id] = [...lockedIds];
    } else if (config.id === 'cat_variety_show') {
        selections[config.id] = [];
        customVarietyRows = [];
    } else {
        selections[config.id] = [];
    }

    saveDraftToStorage();
    renderPage(currentStepIndex, 'reset');
    showToast('Pilihan pada halaman ini telah direset.');
}

function renderStageStepper(activeStage) {
    const stepper = document.getElementById('stage-stepper');
    if (!activeStage) {
        stepper.classList.add('hidden');
        return;
    }
    stepper.classList.remove('hidden');
    stepper.innerHTML = STAGES.map(st => {
        let cls = 'stage-pill';
        if (st.id === activeStage) cls += ' active';
        else if (st.id < activeStage) cls += ' completed';
        return `<span class="${cls}">${st.label}</span>`;
    }).join('');
}

function renderPage(index, direction = 'next') {
    const config = pollCategories[index];
    const pageContent = document.getElementById('page-content');
    const progressBar = document.getElementById('progress-bar');
    const navControls = document.getElementById('nav-controls');
    const btnPrev = document.getElementById('btn-prev');
    const btnNext = document.getElementById('btn-next');
    const btnReset = document.getElementById('btn-reset');
    const indicatorEl = document.getElementById('selection-indicator');
    const miniTray = document.getElementById('mini-selected-tray');
    const nextBubble = document.getElementById('next-bubble');

    stopBackgroundMusic();

    if (config.id === 'cat_hit_kigan') {
        const lockedIds = syncHitKiganSelections();
        if (direction === 'next' && !editingFromFinish && lockedIds.length >= config.max) {
            showToast('5 Hit Kigan sudah otomatis terpilih dari Koujichuu. Lanjut ke kategori berikutnya.');
            if (index < pollCategories.length - 1) {
                currentStepIndex = index + 1;
                renderPage(currentStepIndex, 'next');
                return;
            }
        }
    }

    pageContent.innerHTML = '';

    const progress = ((index + 1) / pollCategories.length) * 100;
    progressBar.style.width = `${progress}%`;

    renderStageStepper(config.stage || null);

    if (config.type === 'intro') {
        navControls.classList.add('hidden');
        indicatorEl.innerHTML = '';
        miniTray.innerHTML = '';
        hideMiniTrayFloating();
        nextBubble.classList.add('hidden');
        pageContent.innerHTML = `
            <div class="intro-box">
                <h1 class="intro-title">${escapeHtml(config.title)}</h1>
                <div class="intro-text">${escapeHtml(config.desc)}</div>
                <button type="button" id="btn-start-vote" class="btn-start-vote">MULAI VOTE <i class="fas fa-arrow-right"></i></button>
            </div>
        `;
        const startBtn = document.getElementById('btn-start-vote');
        startBtn.addEventListener('click', () => {
            transitionToPage(1, 'next');
        });
        return;
    }

    navControls.classList.remove('hidden');
    btnPrev.classList.toggle('hidden', index === 0);
    btnReset.classList.toggle('hidden', config.type !== 'poll');

    if (config.type === 'finish') {
        btnNext.textContent = 'KIRIM VOTE SEKARANG';
        btnNext.disabled = false;
        indicatorEl.innerHTML = '';
        miniTray.innerHTML = '';
        hideMiniTrayFloating();
        nextBubble.classList.add('hidden');
        renderFinishSummary(config);
        return;
    }

    renderPollCategory(config);
    renderMiniSelectedTray(config);
    updateValidationUI(config);
}

function renderFinishSummary(config) {
    const pageContent = document.getElementById('page-content');
    const pollList = pollCategories.filter(c => c.type === 'poll');

    let summaryHTML = '<div class="finish-review-wrapper">';
    pollList.forEach(cat => {
        const catIdx = pollCategories.findIndex(c => c.id === cat.id);
        const chosenIds = selections[cat.id] || [];
        const itemMap = {};
        (cat.items || []).forEach(it => {
            itemMap[it.id] = it;
        });
        if (cat.id === 'cat_combination') {
            customCombos.forEach(cc => {
                itemMap[cc.id] = cc;
            });
        }

        summaryHTML += `<div class="review-category-box">`;
        summaryHTML += `<div class="review-header-row">`;
        summaryHTML += `<h4 class="review-category-title">${escapeHtml(cat.title)}</h4>`;
        summaryHTML += `<button type="button" class="btn-edit-cat" data-edit-index="${catIdx}"><i class="fas fa-pen"></i> Edit</button>`;
        summaryHTML += `</div>`;

        if (chosenIds.length === 0) {
            summaryHTML += `<div class="review-empty-note">(Tidak ada pilihan / Dilewati)</div>`;
        } else {
            summaryHTML += `<ol class="review-category-list">`;
            chosenIds.forEach(id => {
                const meta = itemMap[id];
                let label = meta ? meta.title : id;
                if (meta && meta.memberRomaji) {
                    label = `${meta.memberRomaji} — ${meta.title}`;
                }
                summaryHTML += `<li>${escapeHtml(label)}</li>`;
            });
            summaryHTML += `</ol>`;
        }
        summaryHTML += `</div>`;
    });
    summaryHTML += '</div>';

    pageContent.innerHTML = `
        <div class="intro-box">
            <h1 class="intro-title">${escapeHtml(config.title)}</h1>
            <div class="intro-text">${escapeHtml(config.desc)}</div>
        </div>
        ${summaryHTML}
    `;

    pageContent.querySelectorAll('.btn-edit-cat').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetIdx = parseInt(btn.dataset.editIndex, 10);
            if (!isNaN(targetIdx)) {
                editingFromFinish = true;
                transitionToPage(targetIdx, 'edit');
            }
        });
    });
}

function renderPollCategory(config) {
    const pageContent = document.getElementById('page-content');

    const header = document.createElement('div');
    header.className = 'poll-header';
    header.innerHTML = `
        <h2 class="poll-title">${escapeHtml(config.title)}</h2>
        <p class="poll-desc">${escapeHtml(config.desc).replace(/\n/g, '<br>')}</p>
    `;
    pageContent.appendChild(header);

    if (config.id === 'cat_hit_kigan') {
        const lockedIds = getLockedHitKiganIds();
        const notice = document.createElement('div');
        notice.className = 'hitkigan-sync-notice';
        notice.innerHTML = lockedIds.length > 0
            ? `<strong>Info Sinkronisasi:</strong> ${lockedIds.length} episode Hit Kigan yang kamu pilih pada kategori <em>5 TOP KOUJICHUU MEMORABLE MOMENT</em> otomatis terpilih dan terkunci di sini. Untuk mengubahnya, silakan kembali ke kategori Koujichuu tersebut.`
            : `<strong>Info:</strong> Jika kamu sebelumnya memilih episode Hit Kigan di kategori <em>5 TOP KOUJICHUU MEMORABLE MOMENT</em>, pilihan tersebut akan otomatis terkunci di sini. Silakan pilih 5 Hit Kigan favoritmu.`;
        pageContent.appendChild(notice);
    }

    const itemsContainer = document.createElement('div');
    itemsContainer.style.width = '100%';

    if (config.hasGradToggle) {
        if (showGraduatedState[config.id] === undefined) {
            showGraduatedState[config.id] = false;
        }
        const toolbar = document.createElement('div');
        toolbar.className = 'poll-toolbar';

        const label = document.createElement('label');
        label.className = 'toggle-grad-label';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = showGraduatedState[config.id];
        checkbox.addEventListener('change', () => {
            showGraduatedState[config.id] = checkbox.checked;
            renderItemsContainer(itemsContainer, config);
        });
        label.appendChild(checkbox);
        label.appendChild(document.createTextNode('Tampilkan Member Lulus (OG)'));
        toolbar.appendChild(label);

        pageContent.appendChild(toolbar);
    }

    pageContent.appendChild(itemsContainer);
    renderItemsContainer(itemsContainer, config);

    if (config.allowCustomVariety) {
        renderCustomVarietySection(pageContent, config);
    }

    if (config.allowCustomCombo) {
        renderCustomComboBuilder(pageContent, config, itemsContainer);
    }
}

function renderItemsContainer(container, config) {
    container.innerHTML = '';
    const includeGrad = !!showGraduatedState[config.id];

    if (config.layout === 'variety-split') {
        const groupOrder = [];
        const groupMap = {};
        (config.items || []).forEach(it => {
            const g = it.group || 'Lainnya';
            if (!groupMap[g]) {
                groupMap[g] = [];
                groupOrder.push(g);
            }
            groupMap[g].push(it);
        });

        groupOrder.forEach(gName => {
            const block = document.createElement('div');
            block.className = 'variety-group-block';
            block.innerHTML = `<h3 class="gen-heading">${escapeHtml(gName)}</h3>`;

            const flexWrap = document.createElement('div');
            flexWrap.className = 'variety-split-flex';
            groupMap[gName].forEach(item => flexWrap.appendChild(createCardElement(item, config)));
            block.appendChild(flexWrap);
            container.appendChild(block);
        });
        return;
    }

    if (config.layout === 'koujichuu-accordion') {
        renderKoujichuuAccordion(container, config);
        return;
    }

    let sourceItems = config.items || [];
    if (config.id === 'cat_combination' && customCombos.length > 0) {
        sourceItems = [...sourceItems, ...customCombos];
    }

    const filteredItems = sourceItems.filter(item => {
        if (config.hasGradToggle && !includeGrad && item.status === 'lulus') {
            return false;
        }
        return true;
    });

    if (config.groupByGen) {
        const genOrder = ['1期', '2期', '3期', '4期', '5期', '6期'];
        const genLabels = {
            '1期': '1st Generation (1期生)',
            '2期': '2nd Generation (2期生)',
            '3期': '3rd Generation (3期生)',
            '4期': '4th Generation (4期生)',
            '5期': '5th Generation (5期生)',
            '6期': '6th Generation (6期生)'
        };

        genOrder.forEach(genKey => {
            const genItems = filteredItems.filter(it => it.gen === genKey);
            if (genItems.length === 0) return;

            const section = document.createElement('div');
            section.className = 'gen-section';
            section.innerHTML = `<h3 class="gen-heading">${genLabels[genKey] || genKey}</h3>`;

            const grid = document.createElement('div');
            grid.className = 'poll-grid default-grid';
            genItems.forEach(item => grid.appendChild(createCardElement(item, config)));
            section.appendChild(grid);
            container.appendChild(section);
        });
    } else if (config.groupBySingle) {
        const singleGroups = [];
        const groupMap = {};

        filteredItems.forEach(item => {
            const gTitle = item.singleGroup || 'Lainnya';
            if (!groupMap[gTitle]) {
                groupMap[gTitle] = [];
                singleGroups.push({ title: gTitle, items: groupMap[gTitle] });
            }
            groupMap[gTitle].push(item);
        });

        singleGroups.forEach(grp => {
            const section = document.createElement('div');
            section.className = 'gen-section';
            section.innerHTML = `<h3 class="gen-heading">${escapeHtml(grp.title)}</h3>`;

            const grid = document.createElement('div');
            grid.className = 'poll-grid mv-compact-grid';
            grp.items.forEach(item => grid.appendChild(createCardElement(item, config)));
            section.appendChild(grid);
            container.appendChild(section);
        });
    } else {
        const grid = document.createElement('div');
        let gridClass = 'default-grid';
        if (config.layout === 'wide') gridClass = 'wide-grid';
        else if (config.layout === 'mv-compact') gridClass = 'mv-compact-grid';
        else if (config.layout === 'pb') gridClass = 'pb-grid';
        else if (config.layout === 'uniform') gridClass = 'uniform-grid';

        grid.className = `poll-grid ${gridClass}`;
        filteredItems.forEach(item => grid.appendChild(createCardElement(item, config)));
        container.appendChild(grid);
    }
}

function renderKoujichuuAccordion(container, config) {
    const groups = config.koujichuuGroups || [];
    const wrapper = document.createElement('div');
    wrapper.className = 'koujichuu-accordion';

    groups.forEach(grp => {
        const isOpen = openKoujichuuGroupId === grp.groupId;
        const card = document.createElement('div');
        card.className = `kj-category-card ${isOpen ? 'open' : ''}`;
        card.dataset.groupId = grp.groupId;

        const header = document.createElement('div');
        header.className = 'kj-category-header';
        header.innerHTML = `
            <div class="kj-header-top">
                <h3 class="kj-cat-title">${escapeHtml(grp.title)}</h3>
                <i class="fas fa-chevron-down kj-toggle-icon"></i>
            </div>
            <p class="kj-cat-desc">${escapeHtml(grp.desc)}</p>
            <div class="kj-selected-badges"></div>
        `;

        header.addEventListener('click', () => {
            const currentlyOpen = card.classList.contains('open');
            wrapper.querySelectorAll('.kj-category-card.open').forEach(c => c.classList.remove('open'));
            if (currentlyOpen) {
                openKoujichuuGroupId = null;
            } else {
                openKoujichuuGroupId = grp.groupId;
                card.classList.add('open');
            }
        });

        const collapseWrap = document.createElement('div');
        collapseWrap.className = 'kj-episode-collapse';

        const collapseInner = document.createElement('div');
        collapseInner.className = 'kj-episode-collapse-inner';

        const epList = document.createElement('div');
        epList.className = 'kj-episode-list';

        (grp.episodes || []).forEach(ep => {
            const epItem = {
                id: ep.id,
                ep: ep.ep,
                epTitle: ep.title,
                title: `${ep.ep} | ${ep.title}`,
                sub: ep.sub
            };
            const epCard = createCardElement(epItem, config);
            epCard.classList.add('kj-episode-item');
            epList.appendChild(epCard);
        });

        collapseInner.appendChild(epList);
        collapseWrap.appendChild(collapseInner);
        card.appendChild(header);
        card.appendChild(collapseWrap);
        wrapper.appendChild(card);
    });

    container.innerHTML = '';
    container.appendChild(wrapper);
    refreshKoujichuuBadges(config);
}

function refreshKoujichuuBadges(config) {
    if (config.layout !== 'koujichuu-accordion') return;
    const selectedList = selections[config.id] || [];
    const groups = config.koujichuuGroups || [];

    groups.forEach(grp => {
        const card = document.querySelector(`.kj-category-card[data-group-id="${grp.groupId}"]`);
        if (!card) return;
        const badgeContainer = card.querySelector('.kj-selected-badges');
        if (!badgeContainer) return;

        const chosenInGroup = (grp.episodes || []).filter(ep => selectedList.includes(ep.id));
        badgeContainer.innerHTML = chosenInGroup
            .map(ep => `<span class="kj-ep-badge">${escapeHtml(ep.ep)}</span>`)
            .join('');
    });
}

function renderCustomVarietySection(parentEl, config) {
    const box = document.createElement('div');
    box.className = 'custom-section-box';
    box.innerHTML = `
        <h4>Input Judul Acara Custom (Maksimal 5 Box)</h4>
        <p class="custom-warning-note">Perhatian: Satu box untuk satu judul acara (tanpa koma atau simbol khusus, satu baris). Jika yang diinput bukan judul acara Nogizaka46 yang valid, maka pilihan tersebut dianggap gugur / tidak dihitung.</p>
        <div id="custom-variety-rows" class="custom-rows-list"></div>
        <button type="button" id="btn-add-custom-variety" class="btn-small"><i class="fas fa-plus"></i> Tambah Box Custom</button>
    `;
    parentEl.appendChild(box);

    const rowsEl = box.querySelector('#custom-variety-rows');
    const addBtn = box.querySelector('#btn-add-custom-variety');

    const syncCustomVarietyToSelections = () => {
        const officialIds = new Set((config.items || []).map(it => it.id));
        const currentOfficial = (selections[config.id] || []).filter(id => officialIds.has(id));
        const validCustoms = customVarietyRows
            .map(v => v.trim())
            .filter(v => v.length >= 2);

        const merged = [...currentOfficial];
        for (const c of validCustoms) {
            if (!merged.includes(c) && merged.length < config.max) {
                merged.push(c);
            }
        }
        selections[config.id] = merged;
        saveDraftToStorage();
        renderMiniSelectedTray(config);
        updateValidationUI(config);
    };

    const redrawRows = () => {
        rowsEl.innerHTML = '';
        customVarietyRows.forEach((val, idx) => {
            const row = document.createElement('div');
            row.className = 'custom-input-row';

            const input = document.createElement('input');
            input.type = 'text';
            input.maxLength = 80;
            input.placeholder = `Judul acara custom #${idx + 1}`;
            input.value = val;

            input.addEventListener('input', () => {
                const sanitized = input.value.replace(/[,;<>"{}\[\]\\|`~^$%*=+@#?!]/g, '');
                if (sanitized !== input.value) {
                    input.value = sanitized;
                }
                customVarietyRows[idx] = sanitized;
                syncCustomVarietyToSelections();
            });

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'btn-small btn-remove';
            delBtn.innerHTML = '<i class="fas fa-trash"></i> Hapus';
            delBtn.addEventListener('click', () => {
                customVarietyRows.splice(idx, 1);
                syncCustomVarietyToSelections();
                redrawRows();
            });

            row.appendChild(input);
            row.appendChild(delBtn);
            rowsEl.appendChild(row);
        });

        addBtn.disabled = customVarietyRows.length >= 5;
    };

    addBtn.addEventListener('click', () => {
        if (customVarietyRows.length >= 5) return;
        customVarietyRows.push('');
        redrawRows();
    });

    redrawRows();
}

function renderCustomComboBuilder(parentEl, config, itemsContainer) {
    const memberOpts = config.comboMemberOptions || [];
    const activeMembers = memberOpts.filter(m => m.status !== 'lulus');
    const gradMembers = memberOpts.filter(m => m.status === 'lulus');

    const box = document.createElement('div');
    box.className = 'combo-builder-box';
    box.innerHTML = `
        <h4>Buat Kombinasi Member Sendiri (Gen 3 – Gen 6, Maksimal 4 Member)</h4>
        <div class="combo-dropdown-row" id="combo-dropdown-row"></div>
        <button type="button" id="btn-add-custom-combo" class="btn-small"><i class="fas fa-plus"></i> Tambahkan Kombinasi</button>
        <div id="combo-error-msg" class="combo-error-msg hidden"></div>
    `;
    parentEl.appendChild(box);

    const rowEl = box.querySelector('#combo-dropdown-row');
    const addBtn = box.querySelector('#btn-add-custom-combo');
    const errEl = box.querySelector('#combo-error-msg');

    const selects = [];
    for (let i = 0; i < 4; i++) {
        const sel = document.createElement('select');
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = i < 2 ? `Pilih Member ${i + 1} (Wajib)` : `Pilih Member ${i + 1} (Opsional)`;
        sel.appendChild(placeholder);

        activeMembers.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m.romaji;
            opt.textContent = `[${m.gen}] ${m.romaji}`;
            sel.appendChild(opt);
        });

        if (gradMembers.length > 0) {
            const sep = document.createElement('option');
            sep.disabled = true;
            sep.textContent = '---Member lulus---';
            sel.appendChild(sep);

            gradMembers.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m.romaji;
                opt.textContent = `[${m.gen}] ${m.romaji}`;
                sel.appendChild(opt);
            });
        }

        rowEl.appendChild(sel);
        selects.push(sel);
    }

    addBtn.addEventListener('click', () => {
        errEl.classList.add('hidden');
        const pickedRomaji = selects.map(s => s.value).filter(v => v !== '');
        const uniquePicked = [...new Set(pickedRomaji)];

        if (uniquePicked.length < 2) {
            errEl.textContent = 'Pilih minimal 2 member yang berbeda.';
            errEl.classList.remove('hidden');
            return;
        }

        const memberMap = {};
        const orderIndexMap = {};
        memberOpts.forEach((m, i) => {
            memberMap[m.romaji] = m;
            orderIndexMap[m.romaji] = i;
        });

        uniquePicked.sort((a, b) => (orderIndexMap[a] || 0) - (orderIndexMap[b] || 0));

        const canonicalId = uniquePicked.join(' x ');
        const allExisting = [...(config.items || []), ...customCombos];
        const exists = allExisting.some(it => it.id.toLowerCase() === canonicalId.toLowerCase());

        if (exists) {
            errEl.textContent = 'Sudah ada di atas, silakan pilih';
            errEl.classList.remove('hidden');
            return;
        }

        const jpNames = uniquePicked.map(ro => memberMap[ro] ? memberMap[ro].jp : ro);
        const photos = uniquePicked.map(ro => memberMap[ro] ? memberMap[ro].img : '').filter(Boolean);

        const newCombo = {
            id: canonicalId,
            title: uniquePicked.join(' × '),
            sub: jpNames.join('×'),
            img: '',
            fallbackImgs: photos
        };

        customCombos.push(newCombo);
        if (!selections[config.id]) selections[config.id] = [];
        if (selections[config.id].length < config.max) {
            selections[config.id].push(newCombo.id);
        }

        saveDraftToStorage();
        renderItemsContainer(itemsContainer, config);
        renderMiniSelectedTray(config);
        updateValidationUI(config);
        selects.forEach(s => { s.value = ''; });
        showToast(`Kombinasi ${newCombo.title} ditambahkan!`);
    });
}

function getRankMedalClass(method, rankNumber) {
    if (method !== 1) return '';
    if (rankNumber === 1) return 'rank-gold';
    if (rankNumber === 2) return 'rank-silver';
    if (rankNumber === 3) return 'rank-bronze';
    return '';
}

function spawnClickParticles(element, rankClass) {
    const rect = element.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let colors = ['#7000c7', '#a22bff', '#d9a7ff', '#c084fc', '#ffffff'];
    if (rankClass === 'rank-gold') colors = ['#ffd700', '#f5c542', '#fff3b0', '#d4af37', '#ffea75'];
    else if (rankClass === 'rank-silver') colors = ['#cbd5e1', '#e2e8f0', '#94a3b8', '#ffffff', '#64748b'];
    else if (rankClass === 'rank-bronze') colors = ['#cd7f32', '#e59f5c', '#f6c89f', '#b5651d', '#f5b076'];

    const particleCount = 30;
    for (let i = 0; i < particleCount; i++) {
        const p = document.createElement('span');
        p.className = 'choice-particle';
        const angle = (Math.PI * 2 * i) / particleCount + (Math.random() * 0.35);
        const dist = 35 + Math.random() * 90;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist - 30;
        const size = 5 + Math.random() * 5.5;
        const color = colors[i % colors.length];

        p.style.width = `${size.toFixed(1)}px`;
        p.style.height = `${size.toFixed(1)}px`;
        p.style.left = `${cx}px`;
        p.style.top = `${cy}px`;
        p.style.background = color;
        p.style.boxShadow = `0 0 10px ${color}`;
        p.style.setProperty('--dx', `${dx.toFixed(1)}px`);
        p.style.setProperty('--dy', `${dy.toFixed(1)}px`);

        document.body.appendChild(p);
        setTimeout(() => p.remove(), 3000);
    }
}

function triggerLimitShake(cardElement, maxCount) {
    if (cardElement) {
        cardElement.classList.remove('limit-shake');
        void cardElement.offsetWidth;
        cardElement.classList.add('limit-shake');
        setTimeout(() => {
            cardElement.classList.remove('limit-shake');
        }, 540);
    }
    showToast(`Batas maksimal (${maxCount} pilihan) sudah tercapai! Tidak bisa memilih lagi.`, true);
}

function createCardElement(item, config) {
    const card = document.createElement('div');
    let extraClass = '';
    if (config.layout === 'pb') extraClass = 'pb-card';
    else if (config.layout === 'uniform') extraClass = 'uniform-card';
    else if (!item.img && (!item.fallbackImgs || item.fallbackImgs.length === 0)) extraClass = 'text-card';

    card.className = `poll-item ${extraClass}`;
    card.dataset.id = item.id;

    const lockedHitKiganIds = config.id === 'cat_hit_kigan' ? getLockedHitKiganIds() : [];
    const isLocked = lockedHitKiganIds.includes(item.id);
    if (isLocked) {
        card.classList.add('locked-item');
    }

    const selectedList = selections[config.id] || [];
    const rankIdx = selectedList.indexOf(item.id);
    if (rankIdx > -1) {
        const rankNum = rankIdx + 1;
        card.classList.add('selected');
        const medalCls = getRankMedalClass(config.scoringMethod, rankNum);
        if (medalCls) card.classList.add(medalCls);
        card.dataset.rank = rankNum;
    }

    let html = '';
    if (item.fallbackImgs && item.fallbackImgs.length > 0) {
        const collageHtml = item.fallbackImgs.map(u => `<img src="${escapeHtml(u)}" loading="lazy">`).join('');
        if (item.img) {
            html += `
                <div class="poll-img-container">
                    <img src="${escapeHtml(item.img)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='grid';">
                    <div class="combo-collage" style="display:none;">${collageHtml}</div>
                </div>
            `;
        } else {
            html += `
                <div class="poll-img-container">
                    <div class="combo-collage">${collageHtml}</div>
                </div>
            `;
        }
    } else if (item.img) {
        const defaultFallback = 'https://ik.imagekit.io/moearchive/poll/nogi.png';
        const singleFallback = item.fallbackImg || '';
        const onErrAttr = singleFallback
            ? `if(!this.dataset.fb){this.dataset.fb='1';this.src='${escapeHtml(singleFallback)}';}else{this.onerror=null;this.src='${defaultFallback}';}`
            : `this.onerror=null;this.src='${defaultFallback}';`;

        html += `
            <div class="poll-img-container">
                <img src="${escapeHtml(item.img)}" loading="lazy" onerror="${onErrAttr}">
            </div>
        `;
    }

    html += `<div class="poll-info">`;
    if (config.layout === 'pb') {
        if (item.memberRomaji) {
            html += `<span class="pb-member-sub">${escapeHtml(item.memberRomaji)}</span>`;
        }
        html += `<span class="poll-title-main">${escapeHtml(item.title)}</span>`;
    } else if (item.ep) {
        const cleanEp = String(item.ep).replace(/^Ep\.\s*/i, '');
        const epTitle = item.epTitle || item.title;
        html += `<span class="poll-title-main"><span class="ep-code">${escapeHtml(cleanEp)}</span><span class="ep-sep">|</span><span class="ep-title">${escapeHtml(epTitle)}</span></span>`;
        if (item.sub) {
            html += `<span class="poll-title-sub">${escapeHtml(item.sub)}</span>`;
        }
    } else {
        html += `<span class="poll-title-main">${escapeHtml(item.title)}</span>`;
        if (item.sub) {
            html += `<span class="poll-title-sub">${escapeHtml(item.sub)}</span>`;
        }
    }

    if (item.membersText) {
        html += `<div class="unit-member-list">${escapeHtml(item.membersText)}</div>`;
    }

    if (item.centerSingles && item.centerSingles.length > 0) {
        html += `<button type="button" class="center-detail-btn">Single (${item.centerSingles.length})</button>`;
    }

    html += `</div>`;
    card.innerHTML = html;

    if (item.centerSingles && item.centerSingles.length > 0) {
        const detailBtn = card.querySelector('.center-detail-btn');
        detailBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openCenterModal(item);
        });
    }

    card.addEventListener('click', () => {
        if (isLocked) {
            showToast('Pilihan ini terkunci dari kategori Koujichuu. Kembali ke Koujichuu untuk mengubah.', true);
            return;
        }
        toggleItemSelection(config, item.id, card);
    });

    return card;
}

function openCenterModal(item) {
    const modal = document.getElementById('center-modal');
    document.getElementById('center-modal-title').textContent = item.title;
    document.getElementById('center-modal-sub').textContent = item.sub || '';
    const listEl = document.getElementById('center-modal-list');
    const fallbackCover = 'https://ik.imagekit.io/moearchive/singlealbum/v2/n46_cover_x.jpg';

    listEl.innerHTML = (item.centerSingles || []).map(s => {
        if (typeof s === 'string') {
            return `<div class="center-single-card"><div class="center-single-caption">${escapeHtml(s)}</div></div>`;
        }
        return `
            <div class="center-single-card">
                <img src="${escapeHtml(s.cover || fallbackCover)}" alt="${escapeHtml(s.title)}" loading="lazy" onerror="this.onerror=null;this.src='${fallbackCover}';">
                <div class="center-single-caption">
                    <span class="center-single-num">${escapeHtml(s.num || '')}</span>
                    ${escapeHtml(s.title || '')}
                </div>
            </div>
        `;
    }).join('');
    modal.classList.remove('hidden');
}

function toggleItemSelection(config, itemId, cardElement = null) {
    if (config.id === 'cat_hit_kigan' && getLockedHitKiganIds().includes(itemId)) {
        showToast('Pilihan ini terkunci dari kategori Koujichuu.', true);
        return;
    }

    if (!selections[config.id]) {
        selections[config.id] = [];
    }
    const list = selections[config.id];
    const existingIdx = list.indexOf(itemId);

    if (existingIdx > -1) {
        list.splice(existingIdx, 1);
        if (isSongCategory(config.id) && activeTrackId === itemId) {
            stopBackgroundMusic();
        }
    } else {
        if (list.length >= config.max) {
            triggerLimitShake(cardElement, config.max);
            return;
        }
        list.push(itemId);
        const rankNum = list.length;
        const medalCls = getRankMedalClass(config.scoringMethod, rankNum);
        if (cardElement) {
            spawnClickParticles(cardElement, medalCls);
        }
        if (isSongCategory(config.id)) {
            const selectedItem = (config.items || []).find(it => it.id === itemId);
            if (selectedItem) {
                playSongCrossfade(selectedItem);
            }
        }
    }

    saveDraftToStorage();
    refreshCardRanks(config);
    refreshKoujichuuBadges(config);
    renderMiniSelectedTray(config);
    updateValidationUI(config);
}

function refreshCardRanks(config) {
    const list = selections[config.id] || [];
    document.querySelectorAll('.poll-item').forEach(el => {
        el.classList.remove('selected', 'rank-gold', 'rank-silver', 'rank-bronze');
        el.removeAttribute('data-rank');

        const idx = list.indexOf(el.dataset.id);
        if (idx > -1) {
            const rankNum = idx + 1;
            el.classList.add('selected');
            const medalCls = getRankMedalClass(config.scoringMethod, rankNum);
            if (medalCls) el.classList.add(medalCls);
            el.setAttribute('data-rank', rankNum);
        }
    });
}

function hideMiniTrayFloating() {
    const floating = document.getElementById('mini-tray-floating');
    if (floating) floating.classList.add('hidden');
    lastRenderedTrayCatId = null;
    lastRenderedTrayIds = [];
}

function updateMiniTrayCollapseUI() {
    const floating = document.getElementById('mini-tray-floating');
    const arrow = document.getElementById('mini-tray-arrow');
    if (!floating || !arrow) return;
    floating.classList.toggle('collapsed', miniTrayCollapsed);
    arrow.textContent = miniTrayCollapsed ? '▲' : '▼';
}

function renderMiniSelectedTray(config) {
    const floating = document.getElementById('mini-tray-floating');
    const tray = document.getElementById('mini-selected-tray');
    if (!tray || !floating) return;

    const chosenIds = selections[config.id] || [];
    const isSameCategory = lastRenderedTrayCatId === config.id;
    const prevIds = isSameCategory ? [...lastRenderedTrayIds] : [];

    const itemMap = {};
    (config.items || []).forEach(it => {
        itemMap[it.id] = it;
    });
    if (config.id === 'cat_combination') {
        customCombos.forEach(cc => {
            itemMap[cc.id] = cc;
        });
    }

    if (!isSameCategory) {
        tray.innerHTML = '';
    }

    const activeDomMap = {};
    Array.from(tray.children).forEach(ch => {
        if (!ch.classList.contains('mini-exit') && ch.dataset.id) {
            activeDomMap[ch.dataset.id] = ch;
        }
    });

    const removedIds = prevIds.filter(id => !chosenIds.includes(id));
    if (isSameCategory && removedIds.length > 0) {
        const trayRect = tray.getBoundingClientRect();
        removedIds.forEach(remId => {
            const el = activeDomMap[remId];
            if (el) {
                const elRect = el.getBoundingClientRect();
                const offsetTop = (elRect.top - trayRect.top) + tray.scrollTop;
                const elWidth = elRect.width;

                delete activeDomMap[remId];
                el.style.position = 'absolute';
                el.style.top = `${offsetTop}px`;
                el.style.left = '6px';
                el.style.width = `${elWidth}px`;
                el.style.zIndex = '5';
                el.classList.remove('mini-enter');
                el.classList.add('mini-exit');

                setTimeout(() => {
                    el.remove();
                    if ((selections[config.id] || []).length === 0 && tray.children.length === 0) {
                        floating.classList.add('hidden');
                    }
                }, 240);
            }
        });
    }

    if (chosenIds.length === 0) {
        lastRenderedTrayCatId = config.id;
        lastRenderedTrayIds = [];
        const hasExiting = Array.from(tray.children).some(ch => ch.classList.contains('mini-exit'));
        if (!hasExiting) {
            tray.innerHTML = '';
            floating.classList.add('hidden');
        }
        return;
    }

    floating.classList.remove('hidden');
    updateMiniTrayCollapseUI();

    const fragment = document.createDocumentFragment();

    chosenIds.forEach((id, idx) => {
        const meta = itemMap[id] || { title: id, img: '' };
        const rankNum = idx + 1;
        const medalCls = getRankMedalClass(config.scoringMethod, rankNum);
        const thumbSrc = meta.img || (meta.fallbackImgs && meta.fallbackImgs[0]) || '';

        let chip = activeDomMap[id];
        if (chip) {
            chip.className = `mini-card ${medalCls}`;
            chip.title = `Klik untuk batal memilih: #${rankNum} ${meta.title}`;
            const rankEl = chip.querySelector('.mini-card-rank');
            if (rankEl) rankEl.textContent = `#${rankNum}`;
            fragment.appendChild(chip);
        } else {
            chip = document.createElement('div');
            chip.dataset.id = id;
            chip.className = `mini-card ${medalCls}${isSameCategory ? ' mini-enter' : ''}`;
            chip.title = `Klik untuk batal memilih: #${rankNum} ${meta.title}`;
            chip.innerHTML = `
                <span class="mini-card-rank">#${rankNum}</span>
                ${thumbSrc ? `<img src="${escapeHtml(thumbSrc)}" class="mini-card-thumb" onerror="this.style.display='none'">` : ''}
                <span class="mini-card-title">${escapeHtml(meta.title)}</span>
            `;
            chip.addEventListener('click', () => {
                toggleItemSelection(config, id);
            });
            if (isSameCategory) {
                chip.addEventListener('animationend', () => {
                    chip.classList.remove('mini-enter');
                }, { once: true });
            }
            fragment.appendChild(chip);
        }
    });

    const exitingNodes = Array.from(tray.children).filter(ch => ch.classList.contains('mini-exit'));
    tray.innerHTML = '';
    tray.appendChild(fragment);
    exitingNodes.forEach(ex => tray.appendChild(ex));

    lastRenderedTrayCatId = config.id;
    lastRenderedTrayIds = [...chosenIds];
}

function updateValidationUI(config) {
    const indicatorEl = document.getElementById('selection-indicator');
    const btnNext = document.getElementById('btn-next');
    const nextBubble = document.getElementById('next-bubble');
    const selectedCount = (selections[config.id] || []).length;

    indicatorEl.innerHTML = '';
    const maxDots = Math.min(config.max, 10);
    for (let i = 0; i < maxDots; i++) {
        const dot = document.createElement('span');
        let cls = 'dot ';
        if (i < selectedCount) cls += 'filled';
        else if (i < config.min) cls += 'empty min-target';
        else cls += 'empty';
        dot.className = cls;
        indicatorEl.appendChild(dot);
    }

    const isValid = selectedCount >= config.min && selectedCount <= config.max;
    btnNext.disabled = !isValid;

    if (config.min < config.max && selectedCount >= config.min && selectedCount < config.max) {
        nextBubble.textContent = `Kamu boleh Next, tapi bisa maksimal ${config.max}`;
        nextBubble.classList.remove('hidden');
    } else {
        nextBubble.classList.add('hidden');
    }

    if (editingFromFinish) {
        btnNext.textContent = isValid ? `DONE (${selectedCount}/${config.max})` : `Pilih ${config.min}-${config.max} (${selectedCount})`;
        return;
    }

    if (config.min === 0 && selectedCount === 0) {
        btnNext.textContent = 'SKIP >';
    } else if (isValid) {
        btnNext.textContent = `NEXT (${selectedCount}/${config.max}) >`;
    } else if (config.min === config.max) {
        btnNext.textContent = `Pilih ${config.max} (${selectedCount}/${config.max})`;
    } else {
        btnNext.textContent = `Min ${config.min} - Max ${config.max} (${selectedCount})`;
    }
}

async function handleFinalSubmit() {
    const btnNext = document.getElementById('btn-next');
    btnNext.disabled = true;
    btnNext.textContent = 'Menyimpan Vote...';

    try {
        const res = await callBackend('submit_vote', {
            uid: currentUser.uid,
            email: currentUser.email,
            displayName: currentUser.displayName || '',
            selections: selections
        });

        if (!res.success) {
            alert(res.message || 'Validasi gagal. Periksa kembali pilihanmu.');
            btnNext.disabled = false;
            btnNext.textContent = 'KIRIM VOTE SEKARANG';
            return;
        }

        localStorage.removeItem(`${DRAFT_STORAGE_KEY}_${currentUser.uid}`);
        alert('Terima kasih! Voting kamu telah berhasil tercatat.');
        window.location.replace('sitemap.html');
    } catch (err) {
        console.error(err);
        alert('Gagal mengirim vote ke server. Silakan coba lagi.');
        btnNext.disabled = false;
        btnNext.textContent = 'KIRIM VOTE SEKARANG';
    }
}

function renderAlreadyVotedView() {
    const mainApp = document.getElementById('main-app');
    const pageContent = document.getElementById('page-content');
    const navControls = document.getElementById('nav-controls');
    const stepper = document.getElementById('stage-stepper');

    if (mainApp) mainApp.style.maxWidth = '';
    if (navControls) navControls.classList.add('hidden');
    hideMiniTrayFloating();
    if (stepper) stepper.classList.add('hidden');

    pageContent.innerHTML = `
        <div class="intro-box">
            <h1 class="intro-title">Vote Sudah Dilakukan</h1>
            <div class="intro-text">Terima kasih! Akun kamu sudah mengirimkan suara pada MoeChoice 2026 dan setiap akun hanya dapat melakukan voting satu kali.</div>
            <div style="margin-top:20px;text-align:center;">
                <a href="sitemap.html" class="btn-nav btn-primary" style="display:inline-block;">Kembali ke Sitemap</a>
            </div>
        </div>
    `;
}

async function renderResultsView() {
    if (userStatus !== 'admin') {
        renderAlreadyVotedView();
        return;
    }

    const mainApp = document.getElementById('main-app');
    const pageContent = document.getElementById('page-content');
    const navControls = document.getElementById('nav-controls');
    const stepper = document.getElementById('stage-stepper');

    mainApp.style.maxWidth = '100%';
    if (navControls) navControls.classList.add('hidden');
    hideMiniTrayFloating();
    if (stepper) stepper.classList.add('hidden');

    const res = await callBackend('get_results', {
        uid: currentUser.uid,
        email: currentUser.email
    });

    if (!res.success) {
        pageContent.innerHTML = '<h2>Terima kasih telah berpartisipasi dalam MoeChoice 2026!</h2>';
        return;
    }

    const categoriesResult = res.results || [];
    let currentSlide = 0;

    pageContent.innerHTML = `
        ${res.totalVoters !== undefined ? `<div style="margin-bottom:10px;color:var(--moe);font-weight:700;text-align:center;">Total Voters: ${res.totalVoters}</div>` : ''}
        <div class="result-container-wrapper">
            <button id="res-prev" class="result-nav-btn">&#10094;</button>
            <div class="result-slides" id="result-slides"></div>
            <button id="res-next" class="result-nav-btn">&#10095;</button>
        </div>
        <div style="margin-top:20px;text-align:center;">
            <a href="sitemap.html" class="btn-nav btn-primary" style="display:inline-block;">Kembali ke Sitemap</a>
        </div>
    `;

    const slidesEl = document.getElementById('result-slides');
    categoriesResult.forEach(cat => {
        const slide = document.createElement('div');
        slide.className = 'result-slide';

        const top3 = cat.ranking.slice(0, 3);
        const rank45 = cat.ranking.slice(3, 5);
        const rest = cat.ranking.slice(5, 15);

        const renderPodiumCard = (row) => `
            <div class="podium-card rank-${row.rank}">
                <div class="rank-badge">#${row.rank}</div>
                ${row.img ? `<div class="podium-img-wrapper"><img src="${escapeHtml(row.img)}" onerror="this.src='https://ik.imagekit.io/moearchive/poll/nogi.png'"></div>` : ''}
                <div class="podium-name">${escapeHtml(row.title)}</div>
                <div class="podium-votes">${row.score} Poin</div>
            </div>
        `;

        slide.innerHTML = `
            <h2 class="res-title">${escapeHtml(cat.title)}</h2>
            <div class="podium-container">${top3.map(renderPodiumCard).join('')}</div>
            ${rank45.length ? `<div class="podium-row-2">${rank45.map(renderPodiumCard).join('')}</div>` : ''}
            ${rest.length ? `
                <div class="result-list-container">
                    ${rest.map(r => `
                        <div class="res-list-item">
                            <span>#${r.rank} ${escapeHtml(r.title)}</span>
                            <strong>${r.score} Poin</strong>
                        </div>
                    `).join('')}
                </div>
            ` : ''}
        `;
        slidesEl.appendChild(slide);
    });

    const updateSlide = () => {
        slidesEl.style.transform = `translateX(-${currentSlide * 100}%)`;
    };

    document.getElementById('res-prev').addEventListener('click', () => {
        currentSlide = currentSlide > 0 ? currentSlide - 1 : categoriesResult.length - 1;
        updateSlide();
    });
    document.getElementById('res-next').addEventListener('click', () => {
        currentSlide = currentSlide < categoriesResult.length - 1 ? currentSlide + 1 : 0;
        updateSlide();
    });
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// ----------------------
// Background Audio Crossfade Engine
// ----------------------
const SONG_CATEGORY_IDS = new Set([
    'cat_main_new', 'cat_main_all',
    'cat_under_new', 'cat_under_all', 'cat_solo_song',
    'cat_unit_new', 'cat_unit_all',
    'cat_gen2_song', 'cat_gen3_song', 'cat_gen4_song', 'cat_gen5_song', 'cat_gen6_song',
    'cat_mv_new', 'cat_mv_all'
]);

const audioDecks = [new Audio(), new Audio()];
let activeDeckIndex = 0;
let activeTrackId = null;
let fadeTimers = [null, null];
let playRequestId = 0;
let playDebounceTimer = null;
const previewUrlCache = new Map();
const MAX_AUDIO_VOLUME = 0.45;
const FADE_DURATION_MS = 900;
const CLICK_DEBOUNCE_MS = 180;

audioDecks.forEach((deck, idx) => {
    deck.crossOrigin = 'anonymous';
    deck.preload = 'auto';
    deck.volume = 0;
    deck.addEventListener('ended', () => {
        if (idx === activeDeckIndex) {
            activeTrackId = null;
            updatePlayingCardUI(null);
        }
    });
});

function isSongCategory(catId) {
    return SONG_CATEGORY_IDS.has(catId);
}

function normalizeTrackTitle(str) {
    return String(str || '')
        .toLowerCase()
        .replace(/[\s　・\-~～!！?？。、.,'"「」()（）…]/g, '');
}

function isValidArtistMatch(artistName, releaseKey) {
    const artist = String(artistName || '').toLowerCase();
    const rKey = String(releaseKey || '').toLowerCase();
    if (rKey.startsWith('akb')) {
        return (
            artist.includes('akb48') ||
            artist.includes('坂道akb') ||
            artist.includes('sakamichi') ||
            artist.includes('こじ坂') ||
            artist.includes('kojizaka') ||
            artist.includes('乃木坂46')
        );
    }
    return (
        artist.includes('乃木坂46') ||
        artist.includes('nogizaka46') ||
        artist.includes('honeyworks') ||
        artist.includes('からあげ姉妹')
    );
}

function pickBestItunesTrack(results, targetNorms, releaseKey) {
    const playable = results.filter(r =>
        r.previewUrl &&
        !/off\s*vocal|instrumental|カラオケ/i.test(r.trackName || '')
    );
    if (playable.length === 0) return null;

    const artistMatched = playable.filter(r => isValidArtistMatch(r.artistName, releaseKey));

    for (const pool of [artistMatched, playable]) {
        const exact = pool.find(r => {
            const norm = normalizeTrackTitle(r.trackName);
            return targetNorms.includes(norm);
        });
        if (exact) return exact.previewUrl;

        const partial = pool.find(r => {
            const norm = normalizeTrackTitle(r.trackName);
            return targetNorms.some(tn => tn.length >= 3 && (norm.startsWith(tn) || tn.startsWith(norm)));
        });
        if (partial) return partial.previewUrl;
    }

    if (artistMatched.length > 0) {
        const loose = artistMatched.find(r => {
            const norm = normalizeTrackTitle(r.trackName);
            return targetNorms.some(tn => tn.length >= 3 && (norm.includes(tn) || tn.includes(norm)));
        });
        if (loose) return loose.previewUrl;
    }

    return null;
}

async function fetchItunesPreviewUrl(item) {
    const cacheKey = item.id;
    if (previewUrlCache.has(cacheKey)) {
        return previewUrlCache.get(cacheKey);
    }

    const targetJp = String(item.sub || item.title || '').trim();
    const targetRo = String(item.title || '').trim();
    const targetNorms = Array.from(new Set([
        normalizeTrackTitle(targetJp),
        normalizeTrackTitle(targetRo)
    ].filter(Boolean)));

    const rKey = String(item.releaseKey || '').toLowerCase();
    const unitName = String(item.unitName || '').trim();

    const queries = [];
    if (rKey.startsWith('akb')) {
        if (unitName) queries.push(`${unitName} ${targetJp}`);
        queries.push(`AKB48 ${targetJp}`);
        queries.push(`坂道AKB ${targetJp}`);
        queries.push(`${targetJp}`);
    } else {
        queries.push(`乃木坂46 ${targetJp}`);
        if (targetRo && targetRo.toLowerCase() !== targetJp.toLowerCase()) {
            queries.push(`乃木坂46 ${targetRo}`);
        }
        queries.push(`${targetJp}`);
    }

    const uniqueQueries = Array.from(new Set(queries));

    for (const q of uniqueQueries) {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=JP&entity=song&limit=20`;
        try {
            const res = await fetch(url);
            const data = await res.json();
            if (data && Array.isArray(data.results) && data.results.length > 0) {
                const matchedUrl = pickBestItunesTrack(data.results, targetNorms, rKey);
                if (matchedUrl) {
                    previewUrlCache.set(cacheKey, matchedUrl);
                    return matchedUrl;
                }
            }
        } catch (e) {}
    }

    previewUrlCache.set(cacheKey, null);
    return null;
}

function fadeAudio(deckIdx, targetVolume, stopOnZero = false) {
    if (fadeTimers[deckIdx]) {
        clearInterval(fadeTimers[deckIdx]);
        fadeTimers[deckIdx] = null;
    }

    const audio = audioDecks[deckIdx];
    const startVolume = audio.volume;
    const steps = 25;
    const stepTime = FADE_DURATION_MS / steps;
    const volumeStep = (targetVolume - startVolume) / steps;
    let currentStep = 0;

    fadeTimers[deckIdx] = setInterval(() => {
        currentStep++;
        const nextVol = Math.max(0, Math.min(1, startVolume + (volumeStep * currentStep)));
        audio.volume = nextVol;

        if (currentStep >= steps) {
            clearInterval(fadeTimers[deckIdx]);
            fadeTimers[deckIdx] = null;
            audio.volume = targetVolume;
            if (stopOnZero && targetVolume === 0) {
                audio.pause();
                audio.currentTime = 0;
            }
        }
    }, stepTime);
}

function updatePlayingCardUI(trackId) {
    document.querySelectorAll('.audio-eq-overlay').forEach(el => el.remove());
    if (!trackId) return;

    const cards = document.querySelectorAll('.poll-item');
    for (const card of cards) {
        if (card.dataset.id === trackId) {
            const imgBox = card.querySelector('.poll-img-container');
            if (imgBox) {
                const overlay = document.createElement('div');
                overlay.className = 'audio-eq-overlay';
                overlay.innerHTML = '<span class="eq-bar"></span><span class="eq-bar"></span><span class="eq-bar"></span><span class="eq-bar"></span>';
                imgBox.appendChild(overlay);
            }
            break;
        }
    }
}

function stopBackgroundMusic() {
    playRequestId++;
    activeTrackId = null;
    updatePlayingCardUI(null);
    if (playDebounceTimer) {
        clearTimeout(playDebounceTimer);
        playDebounceTimer = null;
    }
    fadeAudio(0, 0, true);
    fadeAudio(1, 0, true);
}

function playSongCrossfade(item) {
    if (!item || activeTrackId === item.id) return;
    activeTrackId = item.id;
    const reqId = ++playRequestId;

    if (playDebounceTimer) {
        clearTimeout(playDebounceTimer);
    }

    playDebounceTimer = setTimeout(async () => {
        if (reqId !== playRequestId) return;

        const previewUrl = await fetchItunesPreviewUrl(item);
        if (!previewUrl || reqId !== playRequestId) {
            if (reqId === playRequestId) updatePlayingCardUI(null);
            return;
        }

        const outgoingIdx = activeDeckIndex;
        const incomingIdx = activeDeckIndex === 0 ? 1 : 0;
        activeDeckIndex = incomingIdx;

        fadeAudio(outgoingIdx, 0, true);

        if (fadeTimers[incomingIdx]) {
            clearInterval(fadeTimers[incomingIdx]);
            fadeTimers[incomingIdx] = null;
        }

        const incomingAudio = audioDecks[incomingIdx];
        incomingAudio.pause();
        incomingAudio.src = previewUrl;
        incomingAudio.currentTime = 0;
        incomingAudio.volume = 0;

        try {
            await incomingAudio.play();
            if (reqId !== playRequestId) {
                incomingAudio.pause();
                incomingAudio.currentTime = 0;
                incomingAudio.volume = 0;
                return;
            }
            updatePlayingCardUI(item.id);
            fadeAudio(incomingIdx, MAX_AUDIO_VOLUME, false);
        } catch (e) {
            if (reqId === playRequestId) updatePlayingCardUI(null);
        }
    }, CLICK_DEBOUNCE_MS);
}
