let currentQuestions = [];
let currentIndex = 0;
let correctCount = 0;
let hearts = 5;
let selectedChoice = null;
let selectedWords = [];
let availableWords = [];
let matchPairs = [];
let selectedLeft = null;
let selectedRight = null;
let matchedKeys = new Set();
let clickedHotspot = null;
let imageLabels = [];
let activeLabelIndex = 0;
let labeledCoords = {};

function mascot() {
    return window.toothModalMascot || null;
}

function toggleTheme() {
    const html = document.documentElement;
    const isDark = html.classList.toggle('dark-theme');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
}

function closeLessonModal() {
    document.getElementById('lesson-modal').classList.add('hidden');
}

function startLesson(target) {
    const url = target === 'practice'
        ? '/api/get_random_questions'
        : `/api/get_lesson_questions/${target}`;

    if (mascot()) mascot().say("Haetaan tehtäviä...", "thinking", 1000);

    fetch(url)
        .then(res => res.json())
        .then(data => {
            if (!Array.isArray(data) || data.length === 0) {
                if (mascot()) mascot().say("Täällä ei ole vielä tehtäviä!", "surprised", 1500);
                alert('Tässä oppitunnissa ei ole vielä tehtäviä. Lisää tehtäviä Tehtävätehtaassa!');
                return;
            }
            currentQuestions = data;
            currentIndex = 0;
            correctCount = 0;
            hearts = 5;
            document.getElementById('lesson-modal').classList.remove('hidden');
            if (mascot()) {
                mascot().triggerGesture("bounce");
                mascot().say("Oppitunti alkaa! Tsemppiä!", "excited", 1300);
            }
            renderQuestion();
        });
}

function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function parsePct(val) {
    return parseFloat(String(val || '0').replace('%', '').trim());
}

function renderQuestion() {
    const qArea = document.getElementById('question-area');
    const fbArea = document.getElementById('feedback-area');
    fbArea.innerHTML = '';

    selectedChoice = null;
    selectedWords = [];
    availableWords = [];
    matchPairs = [];
    selectedLeft = null;
    selectedRight = null;
    matchedKeys = new Set();
    clickedHotspot = null;
    imageLabels = [];
    activeLabelIndex = 0;
    labeledCoords = {};

    const q = currentQuestions[currentIndex];
    const progressPct = Math.round(((currentIndex) / currentQuestions.length) * 100);

    if (mascot() && currentIndex > 0) {
        mascot().say(`Tehtävä ${currentIndex + 1} / ${currentQuestions.length}!`, "thinking", 1100);
    }

    let html = `
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
            <div style="flex:1; height:14px; background:var(--border-color); border-radius:999px; overflow:hidden;">
                <div style="width:${progressPct}%; height:100%; background:var(--duo-green); transition:width 0.25s ease;"></div>
            </div>
            <span style="font-weight:700;">❤️ ${hearts}</span>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
            <span style="opacity:0.75; font-size:13px;">Tehtävä ${currentIndex + 1} / ${currentQuestions.length}</span>
            <button type="button" class="btn" style="background:var(--duo-blue); padding:6px 12px; font-size:12px;" onclick="requestAiHint()">🤖 AI-vinkki</button>
        </div>
        <div id="ai-hint-box" style="display:none; background:rgba(28,176,246,0.12); border:2px solid var(--duo-blue); border-radius:10px; padding:10px; margin-bottom:12px; font-size:14px;"></div>
        <h3 style="margin-top:4px;">${escapeHtml(q.prompt)}</h3>
    `;

    if (q.type === 'hotspot') {
        html += `<div style="position:relative; display:inline-block; max-width:100%; margin:12px 0;">
            <img id="duo-interactive-img" src="${escapeHtml(q.image_url)}" alt="Anatomiakuva" onclick="handleHotspotClick(event)" style="max-width:100%; max-height:280px; cursor:crosshair; border-radius:12px; border:2px solid var(--border-color);">
            <div id="hotspot-marker" style="display:none; position:absolute; width:18px; height:18px; margin:-9px 0 0 -9px; border-radius:50%; background:var(--duo-blue); border:3px solid #fff; pointer-events:none;"></div>
        </div>
        <p id="hotspot-status" style="font-size:13px; opacity:0.8;">Klikkaa oikeaa kohtaa kuvasta.</p>
        <button class="btn" onclick="checkAnswer()">Tarkista</button>`;
    } else if (q.type === 'label_image') {
        imageLabels = (q.answer || '')
            .split(',')
            .map(part => {
                const [name, coords] = part.split('=').map(s => (s || '').trim());
                const [x, y] = (coords || '').split(',');
                return { name, x: parsePct(x), y: parsePct(y) };
            })
            .filter(item => item.name && !Number.isNaN(item.x) && !Number.isNaN(item.y));

        html += `<div id="label-chips-bar" style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:10px;"></div>`;
        html += `<div style="position:relative; display:inline-block; max-width:100%; margin:8px 0 12px 0;">
            <img id="duo-interactive-img" src="${escapeHtml(q.image_url)}" alt="Nimeämiskuva" onclick="handleLabelImageClick(event)" style="max-width:100%; max-height:280px; cursor:crosshair; border-radius:12px; border:2px solid var(--border-color);">
            <div id="label-markers-layer" style="position:absolute; inset:0; pointer-events:none;"></div>
        </div>
        <button class="btn" onclick="checkAnswer()">Tarkista kohdat</button>`;
    } else {
        if (q.image_url) {
            html += `<div style="margin: 12px 0; text-align:center;">
                <img src="${escapeHtml(q.image_url)}" alt="Anatomiakuva" style="max-width:100%; max-height:240px; border-radius:12px; border:2px solid var(--border-color);">
            </div>`;
        }

        if (q.type === 'choice') {
            const extraChoices = (q.choices || '')
                .split(',')
                .map(s => s.trim())
                .filter(Boolean);
            const options = shuffleArray([q.answer, ...extraChoices]);

            options.forEach(opt => {
                html += `<button class="choice-btn" onclick="selectChoice(this, '${escapeJs(opt)}')">${escapeHtml(opt)}</button>`;
            });
            html += `<button class="btn" style="margin-top:10px;" onclick="checkAnswer()">Tarkista</button>`;
        } else if (q.type === 'truefalse') {
            ['Totta', 'Epätosi'].forEach(opt => {
                html += `<button class="choice-btn" onclick="selectChoice(this, '${escapeJs(opt)}')">${escapeHtml(opt)}</button>`;
            });
            html += `<button class="btn" style="margin-top:10px;" onclick="checkAnswer()">Tarkista</button>`;
        } else if (q.type === 'matching') {
            matchPairs = (q.answer || '')
                .split(',')
                .map(pair => {
                    const [left, right] = pair.split('=').map(s => (s || '').trim());
                    return { left, right };
                })
                .filter(p => p.left && p.right);

            const leftItems = shuffleArray(matchPairs.map(p => p.left));
            const rightItems = shuffleArray(matchPairs.map(p => p.right));

            html += `<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:14px;">`;
            html += `<div>`;
            leftItems.forEach(item => {
                html += `<button type="button" class="choice-btn match-left" data-val="${escapeHtml(item)}" onclick="selectMatchSide('left', this, '${escapeJs(item)}')">${escapeHtml(item)}</button>`;
            });
            html += `</div><div>`;
            rightItems.forEach(item => {
                html += `<button type="button" class="choice-btn match-right" data-val="${escapeHtml(item)}" onclick="selectMatchSide('right', this, '${escapeJs(item)}')">${escapeHtml(item)}</button>`;
            });
            html += `</div></div>`;
            html += `<button class="btn" onclick="checkAnswer()">Tarkista parit</button>`;
        } else if (q.type === 'wordbank') {
            const answerWords = q.answer.trim().split(/\s+/).filter(Boolean);
            const distractorWords = (q.choices || '')
                .split(',')
                .map(s => s.trim())
                .filter(Boolean);
            availableWords = shuffleArray([...answerWords, ...distractorWords]);

            html += `<div id="selected-words-box" class="word-bank-slot"></div>`;
            html += `<div id="available-words-box" style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px;"></div>`;
            html += `<button class="btn" onclick="checkAnswer()">Tarkista</button>`;
        } else {
            html += `<input type="text" id="text-answer-input" placeholder="Kirjoita vastaus..." style="width:100%; padding:12px; font-size:16px; box-sizing:border-box; margin-bottom:12px;">`;
            html += `<button class="btn" onclick="checkAnswer()">Tarkista</button>`;
        }
    }

    qArea.innerHTML = html;

    if (q.type === 'wordbank') {
        renderWordBank();
    } else if (q.type === 'label_image') {
        renderLabelChips();
    }
}

function requestAiHint() {
    const q = currentQuestions[currentIndex];
    const box = document.getElementById('ai-hint-box');
    if (!box) return;
    box.style.display = 'block';
    box.textContent = '🤖 Paikallinen AI miettii vinkkiä...';
    if (mascot()) mascot().say("Mietitäänpä vinkkiä...", "thinking", 1100);

    fetch('/api/ai_hint', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
            prompt: q.prompt,
            type: q.type,
            answer: q.answer
        })
    })
    .then(res => res.json())
    .then(data => {
        const hintText = data.hint || 'Ei vinkkiä saatavilla.';
        box.textContent = `🤖 ${hintText}`;
        if (mascot()) {
            mascot().triggerGesture("nod");
            mascot().say(hintText, "thinking", 2200);
        }
    });
}

function handleHotspotClick(e) {
    const rect = e.target.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    clickedHotspot = { x: xPct, y: yPct };

    const marker = document.getElementById('hotspot-marker');
    if (marker) {
        marker.style.left = `${xPct}%`;
        marker.style.top = `${yPct}%`;
        marker.style.display = 'block';
    }
    const status = document.getElementById('hotspot-status');
    if (status) {
        status.textContent = `Valittu kohta: ${xPct.toFixed(1)}%, ${yPct.toFixed(1)}%`;
    }
    if (mascot()) mascot().say("Kohta merkitty!", "happy", 900);
}

function renderLabelChips() {
    const bar = document.getElementById('label-chips-bar');
    const layer = document.getElementById('label-markers-layer');
    if (!bar) return;

    bar.innerHTML = imageLabels.map((lbl, idx) => {
        const done = Boolean(labeledCoords[lbl.name]);
        const isActive = idx === activeLabelIndex;
        const border = isActive ? 'var(--duo-blue)' : (done ? 'var(--duo-green)' : 'var(--border-color)');
        return `<button type="button" class="word-chip" style="border-color:${border};" onclick="activeLabelIndex=${idx}; renderLabelChips();">
            ${done ? '✅ ' : ''}${escapeHtml(lbl.name)}
        </button>`;
    }).join('');

    if (layer) {
        layer.innerHTML = Object.entries(labeledCoords).map(([name, pt], i) =>
            `<span style="position:absolute; left:${pt.x}%; top:${pt.y}%; transform:translate(-50%,-50%); background:var(--duo-green); color:#fff; font-size:11px; font-weight:700; padding:2px 6px; border-radius:999px;">${i + 1}: ${escapeHtml(name)}</span>`
        ).join('');
    }
}

function handleLabelImageClick(e) {
    if (!imageLabels.length) return;
    const targetLabel = imageLabels[activeLabelIndex];
    if (!targetLabel) return;

    const rect = e.target.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    labeledCoords[targetLabel.name] = { x: xPct, y: yPct };

    if (activeLabelIndex < imageLabels.length - 1) {
        activeLabelIndex++;
    }
    renderLabelChips();
    if (mascot()) mascot().say(`Merkitty: ${targetLabel.name}`, "happy", 900);
}

function selectMatchSide(side, btn, val) {
    if (btn.disabled) return;
    const selector = side === 'left' ? '.match-left' : '.match-right';
    document.querySelectorAll(selector).forEach(b => {
        if (!b.disabled) b.classList.remove('selected');
    });
    btn.classList.add('selected');

    if (side === 'left') {
        selectedLeft = { val, btn };
    } else {
        selectedRight = { val, btn };
    }

    if (selectedLeft && selectedRight) {
        const isPair = matchPairs.some(p => p.left === selectedLeft.val && p.right === selectedRight.val);
        if (isPair) {
            selectedLeft.btn.disabled = true;
            selectedRight.btn.disabled = true;
            selectedLeft.btn.style.opacity = '0.55';
            selectedRight.btn.style.opacity = '0.55';
            matchedKeys.add(selectedLeft.val);
            if (mascot()) mascot().say("Pari löytyi!", "excited", 900);
        } else {
            selectedLeft.btn.classList.remove('selected');
            selectedRight.btn.classList.remove('selected');
            if (mascot()) mascot().say("Ei ihan pari — kokeile toista!", "oops", 1000);
        }
        selectedLeft = null;
        selectedRight = null;
    }
}

function renderWordBank() {
    const selBox = document.getElementById('selected-words-box');
    const availBox = document.getElementById('available-words-box');
    if (!selBox || !availBox) return;

    selBox.innerHTML = selectedWords.map((w, idx) =>
        `<button type="button" class="word-chip" onclick="removeWord(${idx})">${escapeHtml(w)}</button>`
    ).join('');

    availBox.innerHTML = availableWords.map((w, idx) =>
        `<button type="button" class="word-chip" onclick="addWord(${idx})">${escapeHtml(w)}</button>`
    ).join('');
}

function addWord(idx) {
    const [word] = availableWords.splice(idx, 1);
    selectedWords.push(word);
    renderWordBank();
}

function removeWord(idx) {
    const [word] = selectedWords.splice(idx, 1);
    availableWords.push(word);
    renderWordBank();
}

function selectChoice(btn, value) {
    document.querySelectorAll('.choice-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    selectedChoice = value;
    if (mascot()) mascot().say(`Valitsit: ${value}`, "thinking", 850);
}

function normalizeText(str) {
    return (str || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function checkAnswer() {
    const q = currentQuestions[currentIndex];
    const fbArea = document.getElementById('feedback-area');
    let isCorrect = false;

    if (q.type === 'choice' || q.type === 'truefalse') {
        isCorrect = normalizeText(selectedChoice) === normalizeText(q.answer);
    } else if (q.type === 'hotspot') {
        const [tx, ty] = (q.answer || '').split(',').map(parsePct);
        const tol = parseFloat(q.choices) || 12;
        if (clickedHotspot && !Number.isNaN(tx) && !Number.isNaN(ty)) {
            const dist = Math.hypot(clickedHotspot.x - tx, clickedHotspot.y - ty);
            isCorrect = dist <= tol;
        }
    } else if (q.type === 'label_image') {
        const tol = parseFloat(q.choices) || 14;
        if (imageLabels.length > 0 && Object.keys(labeledCoords).length === imageLabels.length) {
            isCorrect = imageLabels.every(lbl => {
                const pt = labeledCoords[lbl.name];
                if (!pt) return false;
                return Math.hypot(pt.x - lbl.x, pt.y - lbl.y) <= tol;
            });
        }
    } else if (q.type === 'matching') {
        isCorrect = matchPairs.length > 0 && matchedKeys.size === matchPairs.length;
    } else if (q.type === 'wordbank') {
        isCorrect = normalizeText(selectedWords.join(' ')) === normalizeText(q.answer);
    } else {
        const inp = document.getElementById('text-answer-input');
        isCorrect = normalizeText(inp ? inp.value : '') === normalizeText(q.answer);
    }

    if (isCorrect) {
        correctCount++;
        if (mascot()) mascot().reactToAnswer(true, "Mahtavaa! Juuri näin!");
        fbArea.innerHTML = `
            <div class="feedback-correct">
                <strong>✅ Oikein!</strong>
                <div style="margin-top:10px;"><button class="btn" onclick="nextQuestion()">Jatka</button></div>
            </div>
        `;
    } else {
        hearts = Math.max(0, hearts - 1);
        if (mascot()) mascot().reactToAnswer(false, "Ei aivan vielä — katsotaan oikea vastaus!");
        fbArea.innerHTML = `
            <div class="feedback-wrong">
                <strong>❌ Ei aivan oikein.</strong> Oikea vastaus: <strong>${escapeHtml(q.answer)}</strong>
                <div style="margin-top:10px;"><button class="btn" onclick="nextQuestion()">Jatka</button></div>
            </div>
        `;
    }
}

function nextQuestion() {
    currentIndex++;
    if (currentIndex < currentQuestions.length) {
        renderQuestion();
    } else {
        finishLesson();
    }
}

function finishLesson() {
    const xpEarned = Math.max(10, correctCount * 10);
    if (mascot()) {
        mascot().triggerGesture("bounce");
        mascot().say(`Hienoa työtä! Sait +${xpEarned} XP!`, "excited", 2200);
    }
    fetch('/api/complete_lesson', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ xp: xpEarned })
    }).then(() => {
        document.getElementById('question-area').innerHTML = `
            <div class="card" style="text-align:center;">
                <h2>🎉 Oppitunti suoritettu!</h2>
                <p>Oikein: <strong>${correctCount} / ${currentQuestions.length}</strong> | ❤️ ${hearts}</p>
                <p>Ansaitsit <strong>+${xpEarned} XP</strong> ja <strong>+5 💎</strong>!</p>
                <button class="btn" onclick="closeAndReload()">Palaa polulle</button>
            </div>
        `;
        document.getElementById('feedback-area').innerHTML = '';
    });
}

function closeAndReload() {
    closeLessonModal();
    location.reload();
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function escapeJs(str) {
    return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
function updateTopBarStats(stats) {
    if (!stats) return;
    const xpEl = document.getElementById('top-xp');
    const gemsEl = document.getElementById('top-gems');

    if (xpEl && typeof stats.xp !== 'undefined') xpEl.textContent = stats.xp;
    if (gemsEl && typeof stats.gems !== 'undefined') gemsEl.textContent = stats.gems;
}

function finishLesson() {
    const xpEarned = Math.max(10, correctCount * 10);
    if (mascot()) {
        mascot().triggerGesture("bounce");
        mascot().say(`Hienoa työtä! Sait +${xpEarned} XP!`, "excited", 2200);
    }
    fetch('/api/complete_lesson', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ xp: xpEarned })
    })
    .then(res => res.json())
    .then(data => {
        if (data && data.success) {
            updateTopBarStats(data);
        }
        document.getElementById('question-area').innerHTML = `
            <div class="card" style="text-align:center;">
                <h2>🎉 Oppitunti suoritettu!</h2>
                <p>Oikein: <strong>${correctCount} / ${currentQuestions.length}</strong> | ❤️ ${hearts}</p>
                <p>Ansaitsit <strong>+${xpEarned} XP</strong> ja <strong>+${(data && data.gems_gained) || 5} 💎</strong>!</p>
                <button class="btn" onclick="closeAndReload()">Palaa polulle</button>
            </div>
        `;
        document.getElementById('feedback-area').innerHTML = '';
    });
}