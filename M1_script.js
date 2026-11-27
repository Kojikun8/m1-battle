// ==========================================
// 【設定】Google Apps ScriptのURLとプレイヤー名
const GAS_URL = "https://script.google.com/macros/s/AKfycbwJdlC2GlVPLrjKnAcNQyBRLE8DcBDYhUUBOcA5EKvnOe14oJ8x88bFDlw58c3a4lSH/exec";
const NAME_A = "あかねちゃん";
const NAME_B = "凛太郎";

const MAIN_LIMIT = 9;     // 決勝進出者数
const RESERVE_LIMIT = 3;  // 予備選択数
// ==========================================

// M-1グランプリ2026 準決勝進出者（30組）
const PERFORMERS = [
    "真空ジェシカ", "ヤーレンズ",
    "十九人", "大王",
    "豪快キャプテン", "ひつじねいり",
    "めぞん", "少女仮面",
    "フランツ", "オッパショ石",
    "イチゴ", "ちゃんぴおんず",
    "ダブルヒガシ", "オズワルド",
    "インテイク", "ママタルト",
    "ケビンス", "華山",
    "ネコニスズ", "しんみ",
    "ドーナツ・ピーナツ", "ダンビラムーチョ",
    "4000", "ミキ",
    "スタミナパン", "ジョックロック",
    "三遊間", "空前メテオ",
    "キュウ", "アインシュタイン"
];

let appState = {
    playerA: { main: [], reserve: [] },
    playerB: { main: [], reserve: [] },
    submittedA: false,
    submittedB: false,
    locked: false
};

let currentPlayer = "";
let predictionStep = 1; // 1: 決勝進出9組, 2: 予備3組
let tempSelection = { main: [], reserve: [] };
let officialSelection = [];
let searchQuery = "";
let pollingInterval = null;

window.onload = () => {
    if (GAS_URL.includes("ここに")) {
        alert("M1_script.js の GAS_URL を設定してください。");
    }
    applyNames();
    fetchData();
    startPolling();
};

function applyNames() {
    document.getElementById("name-a-display").innerText = NAME_A;
    document.getElementById("name-b-display").innerText = NAME_B;
    document.getElementById("label-score-a").innerText = NAME_A;
    document.getElementById("label-score-b").innerText = NAME_B;
}

// === 通信処理 ===
async function fetchData() {
    updateStatusIndicator("SYNCING", "sync");
    try {
        const res = await fetch(GAS_URL);
        const data = await res.json();
        if (JSON.stringify(data) !== JSON.stringify(appState)) {
            appState = data;
            renderTopScreen();
        }
        updateStatusIndicator("ONLINE", "ok");
    } catch (e) {
        console.error(e);
        updateStatusIndicator("OFFLINE", "error");
    }
}

async function saveData() {
    updateStatusIndicator("SAVING", "sync");
    try {
        await fetch(GAS_URL, {
            method: "POST",
            body: JSON.stringify(appState)
        });
        await fetchData();
    } catch (e) {
        console.error(e);
        alert("データの保存に失敗しました。通信環境を確認してください。");
        updateStatusIndicator("ERROR", "error");
    }
}

function startPolling() {
    if (pollingInterval) clearInterval(pollingInterval);
    pollingInterval = setInterval(fetchData, 3500);
}

function updateStatusIndicator(msg, state) {
    const textEl = document.getElementById("connection-status");
    const dotEl = document.getElementById("status-dot");
    if (textEl) textEl.innerText = msg;
    if (dotEl) dotEl.className = "status-dot " + state;
}

// === トップ画面描画 ===
function renderTopScreen() {
    const btnA = document.getElementById("btn-player-a");
    const btnB = document.getElementById("btn-player-b");
    const badgeA = document.getElementById("badge-a");
    const badgeB = document.getElementById("badge-b");

    btnA.classList.toggle("done", !!appState.submittedA);
    btnB.classList.toggle("done", !!appState.submittedB);

    badgeA.innerText = appState.submittedA ? "COMPLETED" : "WAITING";
    badgeA.className = "player-badge " + (appState.submittedA ? "done" : "waiting");

    badgeB.innerText = appState.submittedB ? "COMPLETED" : "WAITING";
    badgeB.className = "player-badge " + (appState.submittedB ? "done" : "waiting");

    const commonArea = document.getElementById("common-area");
    if (appState.submittedA && appState.submittedB) {
        commonArea.style.display = "block";
    } else {
        commonArea.style.display = "none";
    }

    // トップ画面にいるときのみロック状態を自動遷移
    const isTopActive = document.getElementById("screen-select-player").classList.contains("active");
    if (appState.locked && isTopActive) {
        setupResultScreen();
        switchScreen("screen-result");
    }
}

// === 予想入力（2ステップ制） ===
function selectPlayer(player) {
    if (appState.locked) {
        alert("結果入力モードに入っているため予想は変更できません。");
        return;
    }
    const isSubmitted = player === "A" ? appState.submittedA : appState.submittedB;
    if (isSubmitted && !confirm("すでに入力完了しています。予想を修正しますか？")) {
        return;
    }

    currentPlayer = player;
    const saved = player === "A" ? appState.playerA : appState.playerB;
    tempSelection = {
        main: [...(saved.main || [])],
        reserve: [...(saved.reserve || [])]
    };
    predictionStep = 1;
    clearSearch(false);
    renderPredictionStep();
    switchScreen("screen-prediction");
}

function renderPredictionStep() {
    const playerName = currentPlayer === "A" ? NAME_A : NAME_B;
    document.getElementById("current-player-name").innerText = playerName;

    const pill1 = document.getElementById("step-pill-1");
    const pill2 = document.getElementById("step-pill-2");
    const stepTitle = document.getElementById("step-title");
    const maxEl = document.getElementById("current-step-max");
    const progressEl = document.getElementById("progress-fill");
    const backBtn = document.getElementById("btn-step-back");

    if (predictionStep === 1) {
        pill1.className = "step-pill active";
        pill2.className = "step-pill";
        stepTitle.innerText = `STEP 1：決勝進出予想（${MAIN_LIMIT}組）`;
        maxEl.innerText = `/ ${MAIN_LIMIT}`;
        progressEl.className = "progress-fill";
        backBtn.innerText = "トップへ";
    } else {
        pill1.className = "step-pill";
        pill2.className = "step-pill active reserve-mode";
        stepTitle.innerText = `STEP 2：予備予想（${RESERVE_LIMIT}組）`;
        maxEl.innerText = `/ ${RESERVE_LIMIT}`;
        progressEl.className = "progress-fill reserve-mode";
        backBtn.innerText = "本命を選び直す";
    }

    renderPerformerGrid();
    updateStepStatus();
}

function renderPerformerGrid() {
    const list = document.getElementById("performer-list");
    list.innerHTML = "";

    const filtered = PERFORMERS.filter(name =>
        !searchQuery || name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    filtered.forEach(name => {
        const div = document.createElement("div");
        div.className = "performer-card";

        const isMain = tempSelection.main.includes(name);
        const isReserve = tempSelection.reserve.includes(name);

        let tagHtml = "";
        if (predictionStep === 1) {
            if (isMain) {
                div.classList.add("selected-main");
                tagHtml = `<span class="card-sub-tag main">FINALIST</span>`;
            }
            div.onclick = () => togglePrediction(name);
        } else {
            if (isMain) {
                div.classList.add("locked-main");
                tagHtml = `<span class="card-sub-tag main">本命選択済</span>`;
            } else if (isReserve) {
                div.classList.add("selected-reserve");
                tagHtml = `<span class="card-sub-tag reserve">RESERVE</span>`;
                div.onclick = () => togglePrediction(name);
            } else {
                div.onclick = () => togglePrediction(name);
            }
        }

        div.innerHTML = `<span>${escapeHtml(name)}</span>${tagHtml}`;
        list.appendChild(div);
    });
}

function togglePrediction(name) {
    if (predictionStep === 1) {
        if (tempSelection.main.includes(name)) {
            tempSelection.main = tempSelection.main.filter(n => n !== name);
        } else {
            if (tempSelection.main.length >= MAIN_LIMIT) return;
            tempSelection.main.push(name);
            tempSelection.reserve = tempSelection.reserve.filter(n => n !== name);
        }
    } else {
        if (tempSelection.main.includes(name)) return;
        if (tempSelection.reserve.includes(name)) {
            tempSelection.reserve = tempSelection.reserve.filter(n => n !== name);
        } else {
            if (tempSelection.reserve.length >= RESERVE_LIMIT) return;
            tempSelection.reserve.push(name);
        }
    }

    renderPerformerGrid();
    updateStepStatus();
}

function updateStepStatus() {
    const activeList = predictionStep === 1 ? tempSelection.main : tempSelection.reserve;
    const limit = predictionStep === 1 ? MAIN_LIMIT : RESERVE_LIMIT;
    const count = activeList.length;

    document.getElementById("current-step-count").innerText = count;
    document.getElementById("progress-fill").style.width = `${(count / limit) * 100}%`;

    const chipsContainer = document.getElementById("selected-chips");
    if (count === 0) {
        chipsContainer.innerHTML = `<span class="chip-placeholder">下の一覧からタップして選択してください</span>`;
    } else {
        chipsContainer.innerHTML = activeList.map(name => `
            <span class="chip ${predictionStep === 2 ? "reserve" : ""}" onclick="togglePrediction('${escapeJs(name)}')">
                ${escapeHtml(name)} ×
            </span>
        `).join("");
    }

    const nextBtn = document.getElementById("btn-step-next");
    if (predictionStep === 1) {
        nextBtn.disabled = count !== MAIN_LIMIT;
        nextBtn.innerText = count === MAIN_LIMIT
            ? `次へ：予備 ${RESERVE_LIMIT}組を選ぶ`
            : `あと ${MAIN_LIMIT - count} 組選択`;
    } else {
        nextBtn.disabled = count !== RESERVE_LIMIT;
        nextBtn.innerText = count === RESERVE_LIMIT
            ? "この内容で予想を確定する"
            : `あと ${RESERVE_LIMIT - count} 組選択`;
    }
}

function handleStepBack() {
    if (predictionStep === 2) {
        predictionStep = 1;
        clearSearch(false);
        renderPredictionStep();
        window.scrollTo(0, 0);
    } else {
        backToTop();
    }
}

async function handleStepNext() {
    if (predictionStep === 1) {
        if (tempSelection.main.length !== MAIN_LIMIT) return;
        predictionStep = 2;
        clearSearch(false);
        renderPredictionStep();
        window.scrollTo(0, 0);
    } else {
        if (tempSelection.reserve.length !== RESERVE_LIMIT) return;
        await submitPrediction();
    }
}

function filterPerformers() {
    const input = document.getElementById("performer-search");
    searchQuery = input.value.trim();
    document.getElementById("search-clear").style.display = searchQuery ? "block" : "none";
    renderPerformerGrid();
}

function clearSearch(rerender = true) {
    searchQuery = "";
    const input = document.getElementById("performer-search");
    if (input) input.value = "";
    const btn = document.getElementById("search-clear");
    if (btn) btn.style.display = "none";
    if (rerender) renderPerformerGrid();
}

async function submitPrediction() {
    if (currentPlayer === "A") {
        appState.playerA = tempSelection;
        appState.submittedA = true;
    } else {
        appState.playerB = tempSelection;
        appState.submittedB = true;
    }
    await saveData();
    backToTop();
}

// === 共通：予想比較テーブル生成（一致を上に並べてハイライト） ===
function buildComparisonHtml(officialResults = null) {
    const mainA = appState.playerA.main || [];
    const mainB = appState.playerB.main || [];
    const resA = appState.playerA.reserve || [];
    const resB = appState.playerB.reserve || [];

    const mainMatches = mainA.filter(n => mainB.includes(n));
    const uniqueMainA = mainA.filter(n => !mainMatches.includes(n));
    const uniqueMainB = mainB.filter(n => !mainMatches.includes(n));

    const resMatches = resA.filter(n => resB.includes(n));
    const uniqueResA = resA.filter(n => !resMatches.includes(n));
    const uniqueResB = resB.filter(n => !resMatches.includes(n));

    const renderCell = (name, opponentOtherPool, otherLabel) => {
        if (!name) return `<div class="comp-cell"><span class="comp-name">-</span></div>`;

        const isHit = officialResults ? officialResults.includes(name) : false;
        const isMiss = officialResults ? !isHit : false;
        const isCross = opponentOtherPool.includes(name);

        let cls = "comp-cell";
        if (isHit) cls += " is-hit";
        else if (isMiss) cls += " is-miss";

        let tags = "";
        if (isHit) tags += `<span class="mini-tag hit">HIT</span>`;
        if (isCross) tags += `<span class="mini-tag cross">${otherLabel}</span>`;

        return `
            <div class="${cls}">
                <span class="comp-name">${escapeHtml(name)}</span>
                ${tags}
            </div>
        `;
    };

    let html = `<div class="comp-table">`;
    html += `
        <div class="comp-head">
            <div class="comp-head-cell">${escapeHtml(NAME_A)}</div>
            <div class="comp-head-cell">${escapeHtml(NAME_B)}</div>
        </div>
    `;

    // 本命セクション
    html += `
        <div class="comp-section-bar">
            <span>FINALIST PREDICTION (${MAIN_LIMIT})</span>
            <span>一致 ${mainMatches.length}組</span>
        </div>
    `;

    mainMatches.forEach(name => {
        html += `
            <div class="comp-row is-match">
                ${renderCell(name, [], "")}
                ${renderCell(name, [], "")}
                <span class="match-center-pill">MATCH</span>
            </div>
        `;
    });

    const maxMainUnique = Math.max(uniqueMainA.length, uniqueMainB.length);
    for (let i = 0; i < maxMainUnique; i++) {
        html += `
            <div class="comp-row">
                ${renderCell(uniqueMainA[i], resB, "相手:予備")}
                ${renderCell(uniqueMainB[i], resA, "相手:予備")}
            </div>
        `;
    }

    // 予備セクション
    html += `
        <div class="comp-section-bar">
            <span>RESERVE (${RESERVE_LIMIT})</span>
            <span>一致 ${resMatches.length}組</span>
        </div>
    `;

    resMatches.forEach(name => {
        html += `
            <div class="comp-row is-match">
                ${renderCell(name, [], "")}
                ${renderCell(name, [], "")}
                <span class="match-center-pill">MATCH</span>
            </div>
        `;
    });

    const maxResUnique = Math.max(uniqueResA.length, uniqueResB.length);
    for (let i = 0; i < maxResUnique; i++) {
        html += `
            <div class="comp-row">
                ${renderCell(uniqueResA[i], mainB, "相手:本命")}
                ${renderCell(uniqueResB[i], mainA, "相手:本命")}
            </div>
        `;
    }

    html += `</div>`;
    return {
        html,
        mainMatchCount: mainMatches.length,
        resMatchCount: resMatches.length
    };
}

// === 予想公開画面 ===
function goToReveal() {
    const result = buildComparisonHtml(null);
    document.getElementById("reveal-container").innerHTML = result.html;
    document.getElementById("reveal-summary").innerHTML = `
        <div class="summary-stat">
            <div class="summary-stat-label">本命の一致数</div>
            <div class="summary-stat-val">${result.mainMatchCount} / ${MAIN_LIMIT}</div>
        </div>
        <div class="summary-stat">
            <div class="summary-stat-label">予備の一致数</div>
            <div class="summary-stat-val">${result.resMatchCount} / ${RESERVE_LIMIT}</div>
        </div>
    `;
    switchScreen("screen-reveal");
}

// === 結果発表・判定画面 ===
async function goToResultEntry() {
    if (!appState.locked) {
        appState.locked = true;
        await saveData();
    }
    setupResultScreen();
    switchScreen("screen-result");
}

function setupResultScreen() {
    const list = document.getElementById("official-list");
    list.innerHTML = "";

    PERFORMERS.forEach(name => {
        const div = document.createElement("div");
        div.className = "performer-card";
        const isSelected = officialSelection.includes(name);
        if (isSelected) div.classList.add("selected-official");

        div.innerHTML = `<span>${escapeHtml(name)}</span>${isSelected ? '<span class="card-sub-tag official">FINALIST</span>' : ""}`;
        div.onclick = () => toggleOfficial(name);
        list.appendChild(div);
    });

    updateOfficialCounter();
}

function toggleOfficial(name) {
    if (officialSelection.includes(name)) {
        officialSelection = officialSelection.filter(n => n !== name);
    } else {
        if (officialSelection.length >= MAIN_LIMIT) return;
        officialSelection.push(name);
    }
    setupResultScreen();
}

function updateOfficialCounter() {
    const count = officialSelection.length;
    document.getElementById("official-count").innerText = count;
    document.getElementById("official-progress-fill").style.width = `${(count / MAIN_LIMIT) * 100}%`;

    const btn = document.getElementById("btn-judge");
    btn.disabled = count !== MAIN_LIMIT;
    btn.innerText = count === MAIN_LIMIT
        ? "勝敗を判定する"
        : `公式進出者をあと ${MAIN_LIMIT - count} 組選択`;
}

function calculateResult() {
    if (officialSelection.length !== MAIN_LIMIT) {
        alert(`公式発表の ${MAIN_LIMIT} 組を選択してください。`);
        return;
    }

    const scoreA = countHits(appState.playerA.main, officialSelection);
    const scoreB = countHits(appState.playerB.main, officialSelection);
    const subA = countHits(appState.playerA.reserve, officialSelection);
    const subB = countHits(appState.playerB.reserve, officialSelection);

    document.getElementById("score-a").innerText = scoreA;
    document.getElementById("sub-a").innerText = subA;
    document.getElementById("score-b").innerText = scoreB;
    document.getElementById("sub-b").innerText = subB;

    const cardA = document.getElementById("score-card-a");
    const cardB = document.getElementById("score-card-b");
    cardA.classList.remove("winner");
    cardB.classList.remove("winner");

    let winnerText = "";
    let subText = "";

    if (scoreA > scoreB) {
        winnerText = `${NAME_A} WIN`;
        subText = `本命的中数で ${scoreA - scoreB} 組差の勝利`;
        cardA.classList.add("winner");
    } else if (scoreB > scoreA) {
        winnerText = `${NAME_B} WIN`;
        subText = `本命的中数で ${scoreB - scoreA} 組差の勝利`;
        cardB.classList.add("winner");
    } else if (subA > subB) {
        winnerText = `${NAME_A} WIN`;
        subText = `本命同点・予備的中数で勝利`;
        cardA.classList.add("winner");
    } else if (subB > subA) {
        winnerText = `${NAME_B} WIN`;
        subText = `本命同点・予備的中数で勝利`;
        cardB.classList.add("winner");
    } else {
        winnerText = "DRAW";
        subText = "本命・予備ともに完全引き分け";
    }

    document.getElementById("winner-announce").innerText = winnerText;
    document.getElementById("winner-sub").innerText = subText;

    const comp = buildComparisonHtml(officialSelection);
    document.getElementById("result-comparison-container").innerHTML = comp.html;

    const resultArea = document.getElementById("battle-result");
    resultArea.style.display = "block";
    resultArea.scrollIntoView({ behavior: "smooth", block: "start" });
}

function countHits(picks, official) {
    return picks ? picks.filter(p => official.includes(p)).length : 0;
}

// === 画面遷移・リセット ===
function switchScreen(id) {
    document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
    document.getElementById(id).classList.add("active");
    window.scrollTo(0, 0);
}

function backToTop() {
    renderTopScreen();
    switchScreen("screen-select-player");
}

async function resetApp() {
    if (!confirm("全データをリセットして最初からやり直しますか？")) return;
    appState = {
        playerA: { main: [], reserve: [] },
        playerB: { main: [], reserve: [] },
        submittedA: false,
        submittedB: false,
        locked: false
    };
    officialSelection = [];
    await saveData();
    location.reload();
}

// === エスケープ処理 ===
function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function escapeJs(str) {
    return String(str).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}