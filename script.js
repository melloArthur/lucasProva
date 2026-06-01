let questions = [];
let mode = 'study';
let filteredQuestions = [];
let examIndex = 0;
let examAnswers = {};

const els = {
  topicFilter: document.getElementById('topicFilter'),
  questionSearch: document.getElementById('questionSearch'),
  quizArea: document.getElementById('quizArea'),
  quizStats: document.getElementById('quizStats'),
  progressBar: document.getElementById('progressBar'),
  studyModeBtn: document.getElementById('studyModeBtn'),
  examModeBtn: document.getElementById('examModeBtn'),
  restartBtn: document.getElementById('restartBtn'),
  contentSearch: document.getElementById('contentSearch'),
  tocLinks: Array.from(document.querySelectorAll('.toc a')),
};

document.addEventListener('DOMContentLoaded', init);

async function init() {
  setupContentSearch();
  setupTocObserver();
  bindEvents();
  await loadQuestions();
}

function bindEvents() {
  els.studyModeBtn.addEventListener('click', () => setMode('study'));
  els.examModeBtn.addEventListener('click', () => setMode('exam'));
  els.topicFilter.addEventListener('change', resetAndRender);
  els.questionSearch.addEventListener('input', resetAndRender);
  els.restartBtn.addEventListener('click', resetAndRender);
}

async function loadQuestions() {
  try {
    const response = await fetch('questoes.json');
    if (!response.ok) throw new Error('Não foi possível carregar questoes.json');
    questions = await response.json();
    populateTopics();
    resetAndRender();
  } catch (error) {
    els.quizArea.innerHTML = `<div class="no-results"><strong>Erro ao carregar questões.</strong><br>${error.message}<br>Em acesso local por file://, alguns navegadores bloqueiam fetch(). Use um servidor local ou o GitHub Pages.</div>`;
  }
}

function populateTopics() {
  const topics = [...new Set(questions.map(q => q.topico))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  for (const topic of topics) {
    const option = document.createElement('option');
    option.value = topic;
    option.textContent = topic;
    els.topicFilter.appendChild(option);
  }
}

function setMode(nextMode) {
  mode = nextMode;
  els.studyModeBtn.classList.toggle('active', mode === 'study');
  els.examModeBtn.classList.toggle('active', mode === 'exam');
  resetAndRender();
}

function resetAndRender() {
  examIndex = 0;
  examAnswers = {};
  filteredQuestions = getFilteredQuestions();
  if (mode === 'study') renderStudyMode();
  if (mode === 'exam') renderExamMode();
}

function getFilteredQuestions() {
  const topic = els.topicFilter.value;
  const query = normalizeText(els.questionSearch.value.trim());
  return questions.filter(q => {
    const topicMatches = topic === 'todos' || q.topico === topic;
    const haystack = normalizeText(`${q.enunciado} ${q.topico} ${q.dificuldade} ${Object.values(q.alternativas).join(' ')} ${q.justificativa}`);
    const queryMatches = !query || haystack.includes(query);
    return topicMatches && queryMatches;
  });
}

function renderStudyMode() {
  updateProgress(0);
  els.quizStats.textContent = `${filteredQuestions.length} questão(ões) encontradas no modo estudo.`;
  if (!filteredQuestions.length) {
    els.quizArea.innerHTML = '<div class="no-results">Nenhuma questão encontrada para os filtros selecionados.</div>';
    return;
  }
  els.quizArea.innerHTML = filteredQuestions.map(q => questionTemplate(q, false)).join('');
  document.querySelectorAll('[data-study-question]').forEach(card => {
    const id = Number(card.dataset.studyQuestion);
    const q = questions.find(item => item.id === id);
    card.querySelectorAll('.alt-btn').forEach(btn => {
      btn.addEventListener('click', () => revealStudyAnswer(card, q, btn.dataset.alt));
    });
  });
}

function revealStudyAnswer(card, q, selected) {
  card.querySelectorAll('.alt-btn').forEach(btn => {
    btn.disabled = true;
    if (btn.dataset.alt === q.correta) btn.classList.add('correct');
    if (btn.dataset.alt === selected && selected !== q.correta) btn.classList.add('incorrect');
  });
  const box = card.querySelector('.justification');
  box.classList.remove('hidden');
  const acertou = selected === q.correta;
  box.innerHTML = `<strong>${acertou ? 'Resposta correta.' : 'Resposta incorreta.'}</strong> Alternativa correta: ${q.correta}. ${escapeHtml(q.justificativa)}`;
}

function renderExamMode() {
  if (!filteredQuestions.length) {
    updateProgress(0);
    els.quizStats.textContent = 'Nenhuma questão encontrada no simulado.';
    els.quizArea.innerHTML = '<div class="no-results">Ajuste o filtro ou a busca para iniciar o simulado.</div>';
    return;
  }
  renderExamQuestion();
}

function renderExamQuestion() {
  const q = filteredQuestions[examIndex];
  const answered = Object.keys(examAnswers).length;
  els.quizStats.textContent = `Questão ${examIndex + 1} de ${filteredQuestions.length} | Respondidas: ${answered}/${filteredQuestions.length}`;
  updateProgress((answered / filteredQuestions.length) * 100);
  els.quizArea.innerHTML = questionTemplate(q, true);
  const card = els.quizArea.querySelector('.question-card');
  const saved = examAnswers[q.id];
  card.querySelectorAll('.alt-btn').forEach(btn => {
    if (saved === btn.dataset.alt) btn.classList.add('selected');
    btn.addEventListener('click', () => {
      examAnswers[q.id] = btn.dataset.alt;
      card.querySelectorAll('.alt-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      const answeredNow = Object.keys(examAnswers).length;
      els.quizStats.textContent = `Questão ${examIndex + 1} de ${filteredQuestions.length} | Respondidas: ${answeredNow}/${filteredQuestions.length}`;
      updateProgress((answeredNow / filteredQuestions.length) * 100);
    });
  });
  const nav = document.createElement('div');
  nav.className = 'exam-nav';
  nav.innerHTML = `
    <button class="button secondary" type="button" ${examIndex === 0 ? 'disabled' : ''} id="prevQuestion">Anterior</button>
    <button class="button primary" type="button" id="nextQuestion">${examIndex === filteredQuestions.length - 1 ? 'Finalizar simulado' : 'Próxima'}</button>
  `;
  els.quizArea.appendChild(nav);
  document.getElementById('prevQuestion').addEventListener('click', () => {
    if (examIndex > 0) {
      examIndex -= 1;
      renderExamQuestion();
    }
  });
  document.getElementById('nextQuestion').addEventListener('click', () => {
    if (!examAnswers[q.id]) {
      alert('Selecione uma alternativa antes de continuar.');
      return;
    }
    if (examIndex < filteredQuestions.length - 1) {
      examIndex += 1;
      renderExamQuestion();
    } else {
      renderResult();
    }
  });
}

function renderResult() {
  const total = filteredQuestions.length;
  const hits = filteredQuestions.filter(q => examAnswers[q.id] === q.correta).length;
  const percent = Math.round((hits / total) * 100);
  els.quizStats.textContent = `Resultado final: ${hits}/${total} acertos (${percent}%).`;
  updateProgress(100);
  const corrections = filteredQuestions.map(q => {
    const userAnswer = examAnswers[q.id];
    const status = userAnswer === q.correta ? 'correct' : 'incorrect';
    return `
      <div class="question-card">
        <div class="question-meta">
          <span class="badge">Questão ${q.id}</span>
          <span class="badge">${escapeHtml(q.topico)}</span>
          <span class="badge ${q.dificuldade === 'difícil' ? 'difficult' : ''}">${escapeHtml(q.dificuldade)}</span>
        </div>
        <p class="question-title">${escapeHtml(q.enunciado)}</p>
        <p><strong>Sua resposta:</strong> ${userAnswer || 'não respondida'} | <strong>Correta:</strong> ${q.correta}</p>
        <div class="justification ${status}">${escapeHtml(q.justificativa)}</div>
      </div>
    `;
  }).join('');
  els.quizArea.innerHTML = `
    <div class="result-box">
      <p class="eyebrow">Desempenho</p>
      <h3 class="result-score">${percent}%</h3>
      <p>Você acertou ${hits} de ${total} questão(ões).</p>
      <button class="button primary" type="button" id="tryAgain">Refazer simulado</button>
    </div>
    <h3>Correção comentada</h3>
    ${corrections}
  `;
  document.getElementById('tryAgain').addEventListener('click', resetAndRender);
}

function questionTemplate(q, exam) {
  const alternatives = Object.entries(q.alternativas).map(([letter, text]) => `
    <button class="alt-btn" type="button" data-alt="${letter}"><strong>${letter})</strong> ${escapeHtml(text)}</button>
  `).join('');
  return `
    <article class="question-card" ${exam ? '' : `data-study-question="${q.id}"`}>
      <div class="question-meta">
        <span class="badge">Questão ${q.id}</span>
        <span class="badge">${escapeHtml(q.topico)}</span>
        <span class="badge ${q.dificuldade === 'difícil' ? 'difficult' : ''}">${escapeHtml(q.dificuldade)}</span>
      </div>
      <p class="question-title">${escapeHtml(q.enunciado)}</p>
      <div class="alternatives">${alternatives}</div>
      ${exam ? '' : '<div class="justification hidden"></div>'}
    </article>
  `;
}

function updateProgress(percent) {
  els.progressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
}

function setupContentSearch() {
  const sections = Array.from(document.querySelectorAll('[data-searchable]'));
  els.contentSearch.addEventListener('input', () => {
    const q = normalizeText(els.contentSearch.value.trim());
    sections.forEach(section => {
      const matches = !q || normalizeText(section.textContent).includes(q);
      section.classList.toggle('hidden', !matches);
    });
  });
}

function setupTocObserver() {
  const ids = els.tocLinks.map(link => document.querySelector(link.getAttribute('href'))).filter(Boolean);
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        els.tocLinks.forEach(link => link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`));
      }
    });
  }, { rootMargin: '-35% 0px -55% 0px', threshold: 0.01 });
  ids.forEach(section => observer.observe(section));
}

function normalizeText(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
