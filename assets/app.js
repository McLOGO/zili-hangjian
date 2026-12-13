/* ============================================================
   字裏行間 · 小學中文學習站
   ============================================================ */
(() => {
  'use strict';

  const DATA = window.SITE_DATA;
  if (!DATA) {
    document.body.innerHTML = '<p style="padding:40px;font-family:sans-serif">網站資料未能載入，請重新整理。</p>';
    return;
  }

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const CHARS = DATA.characters;
  const ARTICLES = DATA.articles;
  const CHAR_MAP = new Map(CHARS.map(c => [c.char, c]));
  const ARTICLE_MAP = new Map(ARTICLES.map(a => [a.id, a]));
  const GRADES = [1, 2, 3, 4, 5, 6];
  const GRADE_INFO = DATA.gradeInfo || {};
  const DOMAINS = DATA.domains || [];
  const SOURCES = DATA.sources || [];
  const POEMS = DATA.poems || [];
  const STORAGE_KEY = 'zili-progress-v1';
  const LIBRARY_KEY = 'zili-library-v1';
  const PROFILE_GRADES = { p2: 2, p4: 4 };

  const ICON_SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  const ICON_STOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>';

  /* ---------------------------------------------------------
     progress
     --------------------------------------------------------- */
  function defaultProgress() {
    return {
      practiced: {},
      articles: {},
      grade: 1,
      semester: 0,
      lastChar: null,
      lastArticle: null,
    };
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultProgress();
      const parsed = JSON.parse(raw);
      return {
        ...defaultProgress(),
        ...parsed,
        practiced: parsed.practiced && typeof parsed.practiced === 'object' ? parsed.practiced : {},
        articles: parsed.articles && typeof parsed.articles === 'object' ? parsed.articles : {},
      };
    } catch (err) {
      return defaultProgress();
    }
  }

  let progress = loadProgress();
  if (!GRADES.includes(progress.grade)) progress.grade = 1;

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (err) {
      /* localStorage might be unavailable; the site still works. */
    }
  }

  function updateProgressUI() {
    const practicedCount = Object.keys(progress.practiced).length;
    const completed = Object.values(progress.articles).filter(a => a && a.completed);
    const avg = completed.length
      ? Math.round(completed.reduce((sum, a) => sum + (a.bestScore || 0) / (a.total || 3), 0) / completed.length * 100)
      : null;

    const statChars = $('#stat-chars');
    const statArticles = $('#stat-articles');
    const statScore = $('#stat-score');
    if (statChars) statChars.textContent = String(practicedCount);
    if (statArticles) statArticles.textContent = String(completed.length);
    if (statScore) statScore.textContent = avg === null ? '—' : `${avg}%`;

    const header = $('#header-progress-text');
    if (header) header.textContent = `已練 ${practicedCount} / ${DATA.meta.characterCount} 字`;

    const badge = $('#practiced-badge');
    if (badge && state.selectedChar) {
      badge.hidden = !progress.practiced[state.selectedChar.char];
    }
  }

  function markPracticed(char) {
    if (!char || progress.practiced[char]) return;
    progress.practiced[char] = Date.now();
    saveProgress();
    updateProgressUI();
    showToast(`已記錄「${char}」的練習 ✓`);
  }

  function recordArticle(article, score, total) {
    const previous = progress.articles[article.id];
    progress.articles[article.id] = {
      completed: true,
      bestScore: Math.max(previous?.bestScore || 0, score),
      total,
      attempts: (previous?.attempts || 0) + 1,
      lastAt: Date.now(),
    };
    saveProgress();
    updateProgressUI();
  }



  /* ---------------------------------------------------------
     personal library (localStorage only)
     --------------------------------------------------------- */
  function defaultLibrary() {
    const profile = grade => ({
      grade,
      words: [],
      poems: [],
      stats: { dictation: { best: 0, total: 0 }, practice: { best: 0, total: 0 }, poemDictation: { best: 0, total: 0 } },
    });
    return {
      active: 'p2',
      profiles: { p2: profile(2), p4: profile(4) },
    };
  }

  function loadLibrary() {
    try {
      const raw = localStorage.getItem(LIBRARY_KEY);
      if (!raw) return defaultLibrary();
      const parsed = JSON.parse(raw);
      const base = defaultLibrary();
      const profiles = {};
      ['p2', 'p4'].forEach(id => {
        const source = parsed?.profiles?.[id] || {};
        profiles[id] = {
          ...base.profiles[id],
          ...source,
          grade: PROFILE_GRADES[id],
          words: Array.isArray(source.words) ? source.words : [],
          poems: Array.isArray(source.poems) ? source.poems : [],
          stats: {
            dictation: { ...base.profiles[id].stats.dictation, ...(source.stats?.dictation || {}) },
            practice: { ...base.profiles[id].stats.practice, ...(source.stats?.practice || {}) },
            poemDictation: { ...base.profiles[id].stats.poemDictation, ...(source.stats?.poemDictation || {}) },
          },
        };
      });
      return { active: parsed?.active === 'p4' ? 'p4' : 'p2', profiles };
    } catch (err) {
      return defaultLibrary();
    }
  }

  let library = loadLibrary();
  if (!['p2', 'p4'].includes(library.active)) library.active = 'p2';

  function saveLibrary() {
    try { localStorage.setItem(LIBRARY_KEY, JSON.stringify(library)); } catch (err) { /* ignore */ }
  }

  function profileId() {
    return library.active === 'p4' ? 'p4' : 'p2';
  }

  function currentProfile() {
    return library.profiles[profileId()];
  }

  function newId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function gradeVocab(grade) {
    const seen = new Set();
    const list = [];
    ARTICLES.filter(a => a.grade === grade).forEach(article => {
      (article.vocab || []).forEach(item => {
        if (!item?.word || seen.has(item.word)) return;
        seen.add(item.word);
        list.push({ ...item, source: 'grade' });
      });
    });
    return list;
  }

  function allPoemsForProfile() {
    const grade = currentProfile().grade;
    const builtIn = POEMS.filter(poem => poem.grade === grade).map(poem => ({ ...poem, custom: false }));
    const custom = currentProfile().poems.map(poem => ({ ...poem, custom: true, grade }));
    return [...builtIn, ...custom];
  }

  function profileWordPool(source) {
    const custom = currentProfile().words.map(item => ({ ...item, source: 'custom' }));
    const grade = gradeVocab(currentProfile().grade).map(item => ({ ...item, source: 'grade' }));
    if (source === 'custom') return custom;
    if (source === 'grade') return grade;
    return custom.length ? [...custom, ...grade.filter(item => !custom.some(c => c.word === item.word))] : grade;
  }

  function practicePool(source) {
    const custom = currentProfile().words.map(item => ({ ...item, source: 'custom' }));
    const grade = gradeVocab(currentProfile().grade).map(item => ({ ...item, source: 'grade' }));
    if (source === 'custom') return custom;
    if (source === 'grade') return grade;
    return [...custom, ...grade.filter(item => !custom.some(c => c.word === item.word))];
  }

  /* ---------------------------------------------------------
     speech
     --------------------------------------------------------- */
  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  let voices = [];
  let warnedNoVoice = false;

  function refreshVoices() {
    if (!synth) return;
    voices = synth.getVoices() || [];
  }

  function pickVoice() {
    if (!voices.length) refreshVoices();
    return (
      voices.find(v => /^zh[-_]HK$/i.test(v.lang)) ||
      voices.find(v => /^yue([-_]|$)/i.test(v.lang)) ||
      voices.find(v => /zh[-_]HK|yue|cantonese|粵|sinji/i.test(`${v.lang} ${v.name}`)) ||
      null
    );
  }

  if (synth) {
    refreshVoices();
    synth.onvoiceschanged = refreshVoices;
  }

  function speakText(text, options = {}) {
    if (!synth) {
      showToast('此瀏覽器未能提供語音，建議使用 Chrome 或 Safari。');
      return false;
    }
    if (!text) return false;
    refreshVoices();
    try { synth.cancel(); } catch (err) { /* ignore */ }

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-HK';
    utter.rate = options.rate ?? 0.85;
    utter.pitch = 1;
    utter.volume = 1;
    const voice = pickVoice();
    if (voice) utter.voice = voice;
    if (options.onstart) utter.onstart = options.onstart;
    if (options.onend) utter.onend = options.onend;
    utter.onerror = event => {
      if (event.error === 'canceled' || event.error === 'interrupted') return;
      if (!warnedNoVoice) {
        warnedNoVoice = true;
        showToast('語音播放失敗，請檢查系統的粵語語音設定。');
      }
    };
    try {
      synth.speak(utter);
      return true;
    } catch (err) {
      showToast('語音播放失敗，請再試一次。');
      return false;
    }
  }

  function isSpeakable(text) {
    return /[\u3400-\u9fffA-Za-z0-9]/.test(String(text || ''));
  }

  function charAudioPath(char) {
    return `assets/audio/chars/${encodeURIComponent(char)}.mp3?v=1`;
  }

  function wordAudioPath(word) {
    return `assets/audio/words/${encodeURIComponent(word)}.mp3?v=1`;
  }

  function sentenceAudioPath(articleId, index) {
    return `assets/audio/sentences/${articleId}-${String(index + 1).padStart(2, '0')}.mp3?v=1`;
  }

  function poemAudioPath(poemId) {
    return `assets/audio/poems/${encodeURIComponent(poemId)}.mp3?v=1`;
  }

  function poemLineAudioPath(poemId, index) {
    return `assets/audio/poems/${encodeURIComponent(poemId)}-${String(index + 1).padStart(2, '0')}.mp3?v=1`;
  }

  function stopAudio() {
    if (!state.audio) return;
    const audio = state.audio;
    state.audio = null;
    audio.onended = null;
    audio.onerror = null;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch (err) { /* ignore */ }
  }

  function playAudio(src, options = {}) {
    if (!src || typeof Audio === 'undefined') return false;
    stopAudio();
    const audio = new Audio(src);
    state.audio = audio;
    audio.preload = 'auto';
    if (options.rate) audio.playbackRate = options.rate;
    audio.onended = () => {
      if (state.audio === audio) state.audio = null;
      if (options.onend) options.onend();
    };
    audio.onerror = () => {
      if (state.audio === audio) state.audio = null;
      if (options.onerror) options.onerror();
    };
    const promise = audio.play();
    if (promise && promise.catch) {
      promise.catch(() => {
        if (state.audio === audio) state.audio = null;
        if (options.onerror) options.onerror();
      });
    }
    return true;
  }

  function speakChar(char) {
    stopReading();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    const data = CHAR_MAP.get(char);
    const fallback = data?.words?.[0] ? `${data.words[0]}，${char}。` : char;
    if (playAudio(charAudioPath(char), {
      onerror: () => speakText(fallback, { rate: 0.86 }),
    })) return true;
    return speakText(fallback, { rate: 0.86 });
  }

  function speakWord(word, options = {}) {
    stopReading();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    if (options.custom) return speakText(word, { rate: 0.9 });
    if (playAudio(wordAudioPath(word), {
      onerror: () => speakText(word, { rate: 0.88 }),
    })) return true;
    return speakText(word, { rate: 0.88 });
  }

  function testSpeech() {
    stopReading();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    if (playAudio('assets/audio/demo.mp3?v=1', {
      onerror: () => {
        refreshVoices();
        speakText('你好，我係字裏行間。點一點生字，就可以聽粵語讀音。', { rate: 0.88 });
      },
    })) return;
    refreshVoices();
    speakText('你好，我係字裏行間。點一點生字，就可以聽粵語讀音。', { rate: 0.88 });
  }

  /* ---------------------------------------------------------
     state
     --------------------------------------------------------- */
  const state = {
    view: 'home',
    grade: progress.grade,
    semester: Number(progress.semester) || 0,
    homeChar: null,
    homeArticle: null,
    selectedChar: null,
    selectedArticle: null,
    penColor: '#2c2a26',
    penSize: 7,
    guideVisible: true,
    strokes: [],
    currentStroke: null,
    canvasW: 0,
    canvasH: 0,
    canvasDpr: 1,
    quizAnswers: {},
    quizScore: 0,
    languageAnswer: null,
    promptArticleId: null,
    sentenceTexts: [],
    sentenceEls: [],
    reading: null,
    drawerChar: null,
    drawerSentence: '',
    strokeWriter: null,
    strokeChar: null,
    audio: null,
    profileId: library.active,
    studyTab: 'library',
    dictation: { items: [], index: 0, correct: 0, revealed: false, strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1 },
    practice: { questions: [], index: 0, score: 0, answered: false },
    recite: { poem: null, hidden: false, revealed: new Set(), lineIndex: -1, recorder: null, stream: null, recordUrl: '' },
    poemDictation: { poem: null, lines: [], index: 0, correct: 0, revealed: false, hintShown: false, strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1 },
    poemTrace: { poem: null, strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1, guideVisible: true },
    practiceTrace: { words: [], index: 0, strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1, guideVisible: true },
    english: { words: [], index: 0, score: 0, answered: false },
    englishPackId: null,
  };

  const els = {
    views: $$('.view'),
    navLinks: $$('.nav-link[data-nav]'),
    homeGradeTabs: $('#home-grade-tabs'),
    writeGradeTabs: $('#write-grade-tabs'),
    readGradeTabs: $('#read-grade-tabs'),
    curriculumGradeTabs: $('#curriculum-grade-tabs'),
    curriculumSummary: $('#curriculum-summary'),
    domainStrip: $('#domain-strip'),
    curriculumGradeTitle: $('#curriculum-grade-title'),
    curriculumUnitCount: $('#curriculum-unit-count'),
    unitGrid: $('#unit-grid'),
    curriculumSourceList: $('#curriculum-source-list'),
    readSemesterTabs: $('#read-semester-tabs'),
    articleUnit: $('#article-unit'),
    articleVocab: $('#article-vocab'),
    languageTaskType: $('#language-task-type'),
    languageTaskQuestion: $('#language-task-question'),
    languageTaskOptions: $('#language-task-options'),
    languageTaskFeedback: $('#language-task-feedback'),
    promptType: $('#prompt-type'),
    promptText: $('#prompt-text'),
    promptDraft: $('#prompt-draft'),
    promptStatus: $('#prompt-status'),
    unitPracticeCard: $('#unit-practice-card'),
    unitPracticeProgress: $('#unit-practice-progress'),
    unitPracticeIntro: $('#unit-practice-intro'),
    unitPracticeBody: $('#unit-practice-body'),
    practiceUnit: $('#practice-unit'),
    charGrid: $('#char-grid'),
    charCount: $('#char-count'),
    charPanelHint: $('#char-panel-hint'),
    charSearch: $('#char-search'),
    practiceGrade: $('#practice-grade'),
    practiceChar: $('#practice-char'),
    practiceJyutping: $('#practice-jyutping'),
    charMeaning: $('#char-meaning'),
    charWords: $('#char-words'),
    charSentence: $('#char-sentence'),
    practicedBadge: $('#practiced-badge'),
    traceGuide: $('#trace-guide'),
    canvas: $('#trace-canvas'),
    tianGrid: $('#tian-grid'),
    articleGrade: $('#article-grade'),
    articleTags: $('#article-tags'),
    articleLength: $('#article-length'),
    articleDone: $('#article-done'),
    articleTitle: $('#article-title'),
    articleBlurb: $('#article-blurb'),
    articleBody: $('#article-body'),
    articleKeyChars: $('#article-key-chars'),
    quizList: $('#quiz-list'),
    quizProgress: $('#quiz-progress'),
    quizResult: $('#quiz-result'),
    autoArticle: $('#auto-article'),
    shuffleArticle: $('#shuffle-article'),
    readAloud: $('#read-aloud'),
    readAloudHint: $('#read-aloud-hint'),
    articleShelf: $('#article-shelf'),
    shelfNote: $('#shelf-note'),
    homeCharGlyph: $('#home-char-glyph'),
    homeCharGrade: $('#home-char-grade'),
    homeCharWord: $('#home-char-word'),
    homeCharJyutping: $('#home-char-jyutping'),
    homeCharMeaning: $('#home-char-meaning'),
    homeArticleGrade: $('#home-article-grade'),
    homeArticleTitle: $('#home-article-title'),
    homeArticleBlurb: $('#home-article-blurb'),
    homeArticleTags: $('#home-article-tags'),
    homeArticleMeta: $('#home-article-meta'),
    drawer: $('#char-drawer'),
    drawerBackdrop: $('#drawer-backdrop'),
    drawerGrade: $('#drawer-grade'),
    drawerChar: $('#drawer-char'),
    drawerJyutping: $('#drawer-jyutping'),
    drawerMeaning: $('#drawer-meaning'),
    drawerWords: $('#drawer-words'),
    drawerSentence: $('#drawer-sentence'),
    strokeModal: $('#stroke-modal'),
    strokeTarget: $('#stroke-target'),
    strokeChar: $('#stroke-char'),
    strokeJyutping: $('#stroke-jyutping'),
    strokeNote: $('#stroke-note'),
    progressModal: $('#progress-modal'),
    progressSummary: $('#progress-summary'),
    progressCharList: $('#progress-char-list'),
    progressArticleList: $('#progress-article-list'),
    toast: $('#toast'),
    profileSwitch: $('#profile-switch'),
    studyTabs: $('#study-tabs'),
    studyPanels: $$('.study-panel'),
    wordImportForm: $('#word-import-form'),
    wordImportText: $('#word-import-text'),
    wordFile: $('#word-file'),
    wordImportStatus: $('#word-import-status'),
    studyWordCount: $('#study-word-count'),
    studyWordList: $('#study-word-list'),
    poemImportForm: $('#poem-import-form'),
    poemTitleInput: $('#poem-form-title'),
    poemAuthorInput: $('#poem-form-author'),
    poemDynastyInput: $('#poem-form-dynasty'),
    poemTitle: $('#poem-title'),
    poemAuthor: $('#poem-author'),
    poemDynasty: $('#poem-dynasty'),
    poemLinesInput: $('#poem-form-lines'),
    poemLines: $('#poem-lines'),
    poemFile: $('#poem-file'),
    poemImportStatus: $('#poem-import-status'),
    studyPoemCount: $('#study-poem-count'),
    studyPoemList: $('#study-poem-list'),
    studyStats: $('#study-stats'),
    textbookContent: $('#textbook-content'),
    englishWordList: $('#english-word-list'),
    englishPackSelect: $('#english-pack-select'),
    englishParagraph: $('#english-paragraph'),
    englishParagraphText: $('#english-paragraph-text'),
    englishParagraphPlay: $('#english-paragraph-play'),
    englishParagraphToggle: $('#english-paragraph-toggle'),
    englishSessionTitle: $('#english-session-title'),
    englishSourceLabel: $('#english-source-label'),
    englishSpellingStart: $('#english-spelling-start'),
    englishSpellingSession: $('#english-spelling-session'),
    englishSpellingProgress: $('#english-spelling-progress'),
    englishSpellingScore: $('#english-spelling-score'),
    englishSpellingMeaning: $('#english-spelling-meaning'),
    englishSpellingPlay: $('#english-spelling-play'),
    englishSpellingInput: $('#english-spelling-input'),
    englishSpellingCheck: $('#english-spelling-check'),
    englishSpellingReveal: $('#english-spelling-reveal'),
    englishSpellingFeedback: $('#english-spelling-feedback'),
    englishSpellingNext: $('#english-spelling-next'),
    englishSpellingSummary: $('#english-spelling-summary'),
    englishExit: $('#english-exit'),
    libraryJsonFile: $('#library-json-file'),
    libraryJsonStatus: $('#library-json-status'),
    dictationSource: $('#dictation-source'),
    dictationStart: $('#dictation-start'),
    dictationSession: $('#dictation-session'),
    dictationProgress: $('#dictation-progress'),
    dictationScore: $('#dictation-score'),
    dictationHint: $('#dictation-hint'),
    dictationPlay: $('#dictation-play'),
    dictationGrid: $('#dictation-grid'),
    dictationCanvas: $('#dictation-canvas'),
    dictationClear: $('#dictation-clear'),
    dictationReveal: $('#dictation-reveal'),
    dictationCorrect: $('#dictation-correct'),
    dictationRetry: $('#dictation-retry'),
    dictationAnswer: $('#dictation-answer'),
    dictationSummary: $('#dictation-summary'),
    dictationSourceLabel: $('#dictation-source-label'),
    practiceSource: $('#practice-source'),
    practiceStart: $('#practice-start'),
    practiceSession: $('#practice-session'),
    practiceProgress: $('#practice-progress'),
    practiceScore: $('#practice-score'),
    practiceQuestionText: $('#practice-question-text'),
    practicePlay: $('#practice-play'),
    practiceOptions: $('#practice-options'),
    practiceFeedback: $('#practice-feedback'),
    practiceNext: $('#practice-next'),
    practiceSummary: $('#practice-summary'),
    practiceSourceLabel: $('#practice-source-label'),
    practiceTraceStart: $('#practice-trace-start'),
    practiceTrace: $('#practice-trace'),
    practiceTraceTitle: $('#practice-trace-title'),
    practiceTraceProgress: $('#practice-trace-progress'),
    practiceTraceHint: $('#practice-trace-hint'),
    practiceTraceGrid: $('#practice-trace-grid'),
    practiceTraceCanvas: $('#practice-trace-canvas'),
    practiceTracePlay: $('#practice-trace-play'),
    practiceTraceGuideBtn: $('#practice-trace-guide-btn'),
    practiceTraceClear: $('#practice-trace-clear'),
    practiceTraceNext: $('#practice-trace-next'),
    practiceTraceBack: $('#practice-trace-back'),
    reciteBack: $('#recite-back'),
    reciteSourceLabel: $('#recite-source-label'),
    poemList: $('#poem-list'),
    poemReader: $('#poem-reader'),
    poemPlay: $('#poem-play'),
    poemLinesPlay: $('#poem-lines-play'),
    poemReciteToggle: $('#poem-recite-toggle'),
    poemShowAll: $('#poem-show-all'),
    poemRecord: $('#poem-record'),
    poemRecordPlay: $('#poem-record-play'),
    poemHint: $('#poem-hint'),
    poemStudy: $('#poem-study'),
    poemNotes: $('#poem-notes'),
    poemTranslation: $('#poem-translation'),
    poemDictate: $('#poem-dictate'),
    poemDictation: $('#poem-dictation'),
    poemDictationProgress: $('#poem-dictation-progress'),
    poemDictationScore: $('#poem-dictation-score'),
    poemDictationHint: $('#poem-dictation-hint'),
    poemDictationPlay: $('#poem-dictation-play'),
    poemDictationHintBtn: $('#poem-dictation-hint-btn'),
    poemDictationGrid: $('#poem-dictation-grid'),
    poemDictationCanvas: $('#poem-dictation-canvas'),
    poemDictationClear: $('#poem-dictation-clear'),
    poemDictationReveal: $('#poem-dictation-reveal'),
    poemDictationCorrect: $('#poem-dictation-correct'),
    poemDictationRetry: $('#poem-dictation-retry'),
    poemDictationAnswer: $('#poem-dictation-answer'),
    poemDictationSummary: $('#poem-dictation-summary'),
    poemDictationBack: $('#poem-dictation-back'),
    poemTraceBtn: $('#poem-trace-btn'),
    poemTrace: $('#poem-trace'),
    poemTraceTitle: $('#poem-trace-title'),
    poemTraceGuide: $('#poem-trace-guide'),
    poemTraceSheet: $('#poem-trace-sheet'),
    poemTraceCanvas: $('#poem-trace-canvas'),
    poemTracePlay: $('#poem-trace-play'),
    poemTraceGuideBtn: $('#poem-trace-guide-btn'),
    poemTraceClear: $('#poem-trace-clear'),
    poemTraceBack: $('#poem-trace-back'),
    poemTraceHint: $('#poem-trace-hint'),
  };

  /* ---------------------------------------------------------
     helpers
     --------------------------------------------------------- */
  function gradeLabel(grade) { return `P${grade}`; }
  function gradeChars(grade) { return CHARS.filter(c => c.grade === grade); }
  function firstCharOfGrade(grade) { return gradeChars(grade)[0] || CHARS[0]; }
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
  }

  let toastTimer = null;
  function showToast(message, duration = 2600) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), duration);
  }

  function debounce(fn, delay = 150) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  function splitSentences(text) {
    const matches = String(text).match(/[^。！？]+[。！？]?/g);
    return (matches || [text]).map(s => s.trim()).filter(Boolean);
  }

  function sentenceForChar(char) {
    const data = CHAR_MAP.get(char);
    if (!data) return '';
    const article = ARTICLE_MAP.get(data.articleId);
    if (!article) return '';
    for (const paragraph of article.paragraphs) {
      for (const sentence of splitSentences(paragraph)) {
        if (sentence.includes(char)) return sentence;
      }
    }
    return article.paragraphs[0] || '';
  }

  function otherArticle(grade, currentId) {
    const pool = ARTICLES.filter(a => a.grade === grade);
    return pool.find(a => a.id !== currentId) || pool[0] || null;
  }

  function recommendArticle(grade, options = {}) {
    const { excludeId = null, random = false, semester = state.semester } = options;
    const inSemester = a => !semester || a.semester === semester;
    let pool = ARTICLES.filter(a => a.grade === grade && inSemester(a) && a.id !== excludeId);
    if (!pool.length) pool = ARTICLES.filter(a => a.grade === grade && inSemester(a));
    if (!pool.length) pool = ARTICLES.filter(a => a.grade === grade);
    if (!pool.length) return null;
    const unread = pool.filter(a => !progress.articles[a.id]?.completed);
    const candidates = unread.length ? unread : pool;
    if (random) return candidates[Math.floor(Math.random() * candidates.length)];
    return candidates[0];
  }

  function pickHomeChar(grade) {
    const pool = gradeChars(grade);
    return pool.find(c => !progress.practiced[c.char]) || pool[0] || CHARS[0];
  }

  function practiceCountLabel(count) {
    return `${count} 個`;
  }

  function semesterLabel(semester) {
    return semester === 1 ? '上學期' : semester === 2 ? '下學期' : '全學年';
  }

  function unitLabel(article) {
    return article?.unitLabel || `${semesterLabel(article?.semester)} · 第${article?.unit || 1}單元`;
  }

  function promptKey(articleId) {
    return `zili-prompt-${articleId}`;
  }

  function displayTags(article) {
    const theme = article?.theme || '';
    const tags = (article?.tags || []).filter(tag => tag && tag !== theme && !theme.includes(tag) && !tag.includes(theme));
    return [theme, ...tags].filter(Boolean);
  }

  /* ---------------------------------------------------------
     view routing
     --------------------------------------------------------- */
  function setView(name, options = {}) {
    if (!['home', 'write', 'read', 'curriculum', 'study'].includes(name)) name = 'home';
    if (name !== 'read' && state.promptArticleId) savePromptDraft(true);
    if (name !== 'read') stopReading();
    if (name !== 'study') {
      stopPoemAudio();
      if (state.recite?.recorder) resetPoemRecording();
      resetPoemDictation();
      resetPoemTrace();
      resetPracticeTrace();
      resetEnglishSpelling();
    }
    state.view = name;
    els.views.forEach(view => view.classList.toggle('is-active', view.id === `view-${name}`));
    els.navLinks.forEach(link => link.classList.toggle('is-active', link.dataset.nav === name));
    if (location.hash !== `#${name}`) {
      history.replaceState(null, '', `#${name}`);
    }
    closeDrawer();
    if (name === 'home') {
      renderHome();
      updateProgressUI();
    }
    if (name === 'write') {
      requestAnimationFrame(resizeCanvas);
    }
    if (name === 'read') {
      if (!state.selectedArticle) loadArticle(recommendArticle(state.grade));
    }
    if (name === 'curriculum') {
      renderCurriculum();
    }
    if (name === 'study') {
      renderStudy();
    }
    if (!options.initial) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  /* ---------------------------------------------------------
     grade tabs
     --------------------------------------------------------- */
  function renderGradeTabs() {
    const markup = GRADES.map(grade => `
      <button class="grade-tab${grade === state.grade ? ' is-active' : ''}" type="button"
              role="tab" aria-selected="${grade === state.grade}" data-grade="${grade}">${gradeLabel(grade)}</button>
    `).join('');
    [els.homeGradeTabs, els.writeGradeTabs, els.readGradeTabs, els.curriculumGradeTabs].forEach(el => {
      if (el) el.innerHTML = markup;
    });
    renderSemesterTabs();
  }

  function renderSemesterTabs() {
    if (!els.readSemesterTabs) return;
    els.readSemesterTabs.querySelectorAll('.semester-tab').forEach(button => {
      const active = Number(button.dataset.semester) === state.semester;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
  }

  function setGrade(grade) {
    grade = Number(grade);
    if (!GRADES.includes(grade) || grade === state.grade) return;
    state.grade = grade;
    progress.grade = grade;
    saveProgress();

    state.homeChar = pickHomeChar(grade);
    state.homeArticle = recommendArticle(grade, { semester: 0 });
    state.selectedChar = firstCharOfGrade(grade);
    state.selectedArticle = recommendArticle(grade, { semester: state.semester });

    renderGradeTabs();
    renderHome();
    renderCharGrid();
    selectChar(state.selectedChar, { skipSave: true });
    loadArticle(state.selectedArticle, { silent: true });
    renderCurriculum();
    updateProgressUI();
  }

  /* ---------------------------------------------------------
     my learning: profile, library, imports
     --------------------------------------------------------- */
  function setProfile(id) {
    if (!['p2', 'p4'].includes(id)) return;
    library.active = id;
    state.profileId = id;
    saveLibrary();
    stopPoemAudio();
    resetPoemDictation();
    resetPoemTrace();
    resetPracticeTrace();
    resetEnglishSpelling();
    state.englishPackId = null;
    if (state.recite?.poem) closePoem();
    resetPoemRecording();
    state.dictation = { items: [], index: 0, correct: 0, revealed: false, strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1 };
    state.practice = { questions: [], index: 0, score: 0, answered: false };
    if (els.dictationSession) els.dictationSession.hidden = true;
    if (els.dictationSummary) els.dictationSummary.hidden = true;
    if (els.practiceSession) els.practiceSession.hidden = true;
    if (els.practiceSummary) els.practiceSummary.hidden = true;
    if (els.dictationSource) els.dictationSource.value = 'auto';
    if (els.practiceSource) els.practiceSource.value = 'auto';
    const grade = library.profiles[id].grade;
    if (state.grade !== grade) {
      setGrade(grade);
    }
    renderStudy();
  }

  function setStudyTab(tab) {
    if (!['library', 'textbook', 'english', 'dictation', 'practice', 'recite'].includes(tab)) return;
    resetPoemDictation();
    resetPoemTrace();
    resetPracticeTrace();
    resetEnglishSpelling();
    if (tab !== 'recite') {
      stopPoemAudio();
      if (state.recite?.recorder) resetPoemRecording();
    }
    state.studyTab = tab;
    if (els.studyTabs) {
      $$('.study-tab', els.studyTabs).forEach(button => {
        button.classList.toggle('is-active', button.dataset.studyTab === tab);
      });
    }
    $$('.study-panel').forEach(panel => {
      panel.classList.toggle('is-active', panel.id === `study-panel-${tab}`);
    });
    if (tab === 'library') renderLibrary();
    if (tab === 'textbook') renderTextbook();
    if (tab === 'english') renderEnglish();
    if (tab === 'recite') renderPoemLibrary();
    if (tab === 'dictation') {
      updateStudySourceLabels();
      requestAnimationFrame(resizeDictationCanvas);
    }
    if (tab === 'practice') updateStudySourceLabels();
  }

  function renderStudy() {
    if (!currentProfile()) return;
    state.profileId = library.active;
    $$('.profile-btn').forEach(button => {
      button.classList.toggle('is-active', button.dataset.profile === library.active);
    });
    renderLibrary();
    renderPoemLibrary();
    updateStudySourceLabels();
    setStudyTab(state.studyTab || 'library');
  }

  function updateStudySourceLabels() {
    const profile = currentProfile();
    const customCount = profile.words.length;
    const gradeCount = gradeVocab(profile.grade).length;
    const dictationSource = els.dictationSource?.value || 'auto';
    const practiceSource = els.practiceSource?.value || 'auto';
    if (els.dictationSourceLabel) {
      els.dictationSourceLabel.textContent = dictationSource === 'custom'
        ? `使用：我的詞語（${customCount} 個）`
        : dictationSource === 'grade'
          ? `使用：P${profile.grade} 課文詞語（${gradeCount} 個）`
          : customCount
            ? `使用：我的詞語（${customCount} 個，優先）`
            : `使用：P${profile.grade} 課文詞語（${gradeCount} 個）`;
    }
    if (els.practiceSourceLabel) {
      els.practiceSourceLabel.textContent = practiceSource === 'custom'
        ? `使用：我的詞語（${customCount} 個）`
        : practiceSource === 'grade'
          ? `使用：P${profile.grade} 課文詞語（${gradeCount} 個）`
          : customCount
            ? `使用：我的詞語 + P${profile.grade} 課文詞語`
            : `使用：P${profile.grade} 課文詞語（${gradeCount} 個）`;
    }
    if (els.reciteSourceLabel) {
      els.reciteSourceLabel.textContent = `P${profile.grade} 古詩 · ${allPoemsForProfile().length} 首`;
    }
  }

  function renderLibrary() {
    const profile = currentProfile();
    if (!profile) return;
    if (els.studyWordCount) els.studyWordCount.textContent = `${profile.words.length} 個`;
    if (els.studyPoemCount) els.studyPoemCount.textContent = `${profile.poems.length} 首`;

    if (els.studyWordList) {
      els.studyWordList.innerHTML = profile.words.length
        ? profile.words.map(item => `<span class="library-chip">
            ${escapeHTML(item.word)}
            ${item.jyutping ? `<small>${escapeHTML(item.jyutping)}</small>` : ''}
            <button class="chip-delete" type="button" data-delete-word="${item.id}" aria-label="刪除${escapeHTML(item.word)}">×</button>
          </span>`).join('')
        : '<p class="library-empty">還未加入詞語。可貼上或匯入 .txt / .csv；加入後默寫和詞語練習會優先使用。</p>';
    }

    if (els.studyPoemList) {
      els.studyPoemList.innerHTML = profile.poems.length
        ? profile.poems.map(poem => `<span class="library-chip">
            ${escapeHTML(poem.title)}
            <small>${escapeHTML(poem.author || '')}</small>
            <button class="chip-delete" type="button" data-delete-poem="${poem.id}" aria-label="刪除${escapeHTML(poem.title)}">×</button>
          </span>`).join('')
        : '<p class="library-empty">還未加入古詩。可貼上或匯入 .txt；加入後可在「背誦古詩」練習。</p>';
    }

    renderStudyStats();
  }

  function renderStudyStats() {
    if (!els.studyStats) return;
    const profile = currentProfile();
    const d = profile.stats?.dictation || { best: 0, total: 0 };
    const p = profile.stats?.practice || { best: 0, total: 0 };
    const pd = profile.stats?.poemDictation || { best: 0, total: 0 };
    els.studyStats.innerHTML = `
      <span class="study-stat"><strong>${profile.words.length}</strong> 個我的詞語</span>
      <span class="study-stat"><strong>${profile.poems.length}</strong> 首我的古詩</span>
      <span class="study-stat"><strong>${d.best || 0}/${d.total || 0}</strong> 默寫最佳</span>
      <span class="study-stat"><strong>${p.best || 0}/${p.total || 0}</strong> 練習最佳</span>
      <span class="study-stat"><strong>${pd.best || 0}/${pd.total || 0}</strong> 詩句默寫最佳</span>
    `;
  }

  function parseWordLines(text) {
    const items = [];
    String(text).split(/\r?\n/).forEach(line => {
      const raw = line.trim();
      if (!raw || raw.startsWith('#')) return;
      const parts = raw.split(/\s*[|\t]\s*/).map(part => part.trim());
      const word = parts[0].replace(/^[0-9０-９]+[.、．)]\s*/, '').replace(/^[•·]\s*/, '').trim();
      if (!word || word.length > 12) return;
      let jyutping = '';
      let meaning = '';
      if (parts.length >= 3) {
        jyutping = parts[1];
        meaning = parts.slice(2).join(' | ');
      } else if (parts.length === 2) {
        if (/^[a-z]+[1-6](\s+[a-z]+[1-6])*$/i.test(parts[1])) jyutping = parts[1];
        else meaning = parts[1];
      }
      items.push({ id: newId('w'), word, jyutping, meaning });
    });
    return items;
  }

  function importWords() {
    const profile = currentProfile();
    const incoming = parseWordLines(els.wordImportText?.value || '');
    if (!incoming.length) {
      if (els.wordImportStatus) els.wordImportStatus.textContent = '未找到可加入的詞語。';
      showToast('請每行輸入一個詞語。');
      return;
    }
    const existing = new Set(profile.words.map(item => item.word));
    const fresh = incoming.filter(item => !existing.has(item.word));
    profile.words = [...profile.words, ...fresh].slice(0, 200);
    saveLibrary();
    if (els.wordImportText) els.wordImportText.value = '';
    if (els.wordImportStatus) els.wordImportStatus.textContent = `已加入 ${fresh.length} 個詞語。`;
    renderLibrary();
    updateStudySourceLabels();
    showToast(fresh.length ? `已加入 ${fresh.length} 個詞語。` : '這些詞語已經存在。');
  }

  function importPoem() {
    const profile = currentProfile();
    const title = (els.poemTitleInput?.value || '').trim();
    const author = (els.poemAuthorInput?.value || '').trim();
    const dynasty = (els.poemDynastyInput?.value || '').trim();
    const lines = String(els.poemLinesInput?.value || '')
      .split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!title || !lines.length) {
      if (els.poemImportStatus) els.poemImportStatus.textContent = '請填詩題和詩句。';
      showToast('請填詩題和至少一句詩。');
      return;
    }
    const poem = {
      id: newId('poem'), title, author, dynasty, lines, grade: profile.grade,
      tags: ['自訂'], custom: true, createdAt: Date.now(),
    };
    profile.poems.push(poem);
    saveLibrary();
    if (els.poemImportForm) els.poemImportForm.reset();
    if (els.poemImportStatus) els.poemImportStatus.textContent = '已加入古詩。';
    renderLibrary();
    renderPoemLibrary();
    updateStudySourceLabels();
    showToast(`已加入〈${title}〉。`);
  }

  function removeWord(id) {
    const profile = currentProfile();
    profile.words = profile.words.filter(item => item.id !== id);
    saveLibrary();
    renderLibrary();
    updateStudySourceLabels();
  }

  function removePoem(id) {
    const profile = currentProfile();
    profile.poems = profile.poems.filter(item => item.id !== id);
    if (state.recite?.poem?.id === id) closePoem();
    saveLibrary();
    renderLibrary();
    renderPoemLibrary();
    updateStudySourceLabels();
  }

  function readFileIntoTextarea(file, target, statusEl) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (target) target.value = String(reader.result || '');
      if (statusEl) statusEl.textContent = '已讀取檔案，請按「加入」。';
    };
    reader.onerror = () => showToast('讀取檔案失敗。');
    reader.readAsText(file, 'utf-8');
  }

  function importLibraryJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        const profile = currentProfile();
        const existingWords = new Set(profile.words.map(item => item.word));
        const words = (Array.isArray(data.words) ? data.words : [])
          .map(item => typeof item === 'string' ? { word: item } : item)
          .filter(item => item?.word && !existingWords.has(item.word))
          .map(item => ({
            id: newId('w'),
            word: String(item.word).trim(),
            jyutping: String(item.jyutping || '').trim(),
            meaning: String(item.meaning || '').trim(),
          }))
          .filter(item => item.word && item.word.length <= 12);
        const existingTitles = new Set(profile.poems.map(item => item.title));
        const poems = (Array.isArray(data.poems) ? data.poems : [])
          .filter(item => item?.title && Array.isArray(item.lines) && item.lines.length)
          .filter(item => !existingTitles.has(String(item.title).trim()))
          .map(item => ({
            id: newId('poem'),
            title: String(item.title).trim(),
            author: String(item.author || '').trim(),
            dynasty: String(item.dynasty || '').trim(),
            lines: item.lines.map(line => String(line).trim()).filter(Boolean),
            grade: profile.grade,
            tags: ['自訂'],
            custom: true,
            createdAt: Date.now(),
          }))
          .filter(item => item.lines.length);
        profile.words = [...profile.words, ...words].slice(0, 200);
        profile.poems = [...profile.poems, ...poems];
        saveLibrary();
        renderLibrary();
        renderPoemLibrary();
        updateStudySourceLabels();
        if (els.libraryJsonStatus) els.libraryJsonStatus.textContent = `已匯入 ${words.length} 個詞語、${poems.length} 首古詩。`;
        showToast(`已匯入 ${words.length} 個詞語、${poems.length} 首古詩。`);
      } catch (err) {
        if (els.libraryJsonStatus) els.libraryJsonStatus.textContent = 'JSON 格式不正確，請檢查檔案。';
        showToast('匯入失敗，請檢查 JSON 檔案。');
      }
    };
    reader.onerror = () => showToast('讀取檔案失敗。');
    reader.readAsText(file, 'utf-8');
  }

  /* ---------------------------------------------------------
     dictation
     --------------------------------------------------------- */
  function shuffleArray(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function dictationPool(source) {
    const profile = currentProfile();
    const custom = profile.words.map(item => ({ ...item, source: 'custom' }));
    const grade = gradeVocab(profile.grade).map(item => ({ ...item, source: 'grade' }));
    if (source === 'custom') return custom;
    if (source === 'grade') return grade;
    return custom.length ? custom : grade;
  }

  function startDictation() {
    const source = els.dictationSource?.value || 'auto';
    const pool = dictationPool(source).filter(item => Array.from(item.word).length <= 6);
    if (!pool.length) {
      showToast(source === 'custom' ? '請先在「我的教材」加入詞語。' : '暫未有默寫詞語。');
      return;
    }
    const items = shuffleArray(pool).slice(0, Math.min(8, pool.length));
    state.dictation = { items, index: 0, correct: 0, revealed: false, strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1 };
    if (els.dictationSummary) els.dictationSummary.hidden = true;
    if (els.dictationSession) els.dictationSession.hidden = false;
    renderDictationItem();
  }

  function renderDictationItem() {
    const session = state.dictation;
    if (!session?.items?.length) return;
    if (session.index >= session.items.length) {
      finishDictation();
      return;
    }
    const item = session.items[session.index];
    session.revealed = false;
    session.strokes = [];
    session.currentStroke = null;
    if (els.dictationProgress) els.dictationProgress.textContent = `${session.index + 1} / ${session.items.length}`;
    if (els.dictationScore) els.dictationScore.textContent = `答對 ${session.correct}`;
    if (els.dictationHint) els.dictationHint.textContent = item.meaning || '聽讀音，寫出這個詞語。';
    if (els.dictationAnswer) {
      els.dictationAnswer.hidden = true;
      els.dictationAnswer.innerHTML = '';
    }
    if (els.dictationCorrect) els.dictationCorrect.hidden = true;
    if (els.dictationRetry) els.dictationRetry.hidden = true;
    if (els.dictationReveal) els.dictationReveal.hidden = false;

    const chars = Array.from(item.word);
    if (els.dictationGrid) {
      els.dictationGrid.style.setProperty('--cells', Math.max(1, Math.min(chars.length, 6)));
      els.dictationGrid.innerHTML = '';
      for (let i = 0; i < Math.min(chars.length, 6); i += 1) {
        const cell = document.createElement('div');
        cell.className = 'dictation-cell';
        els.dictationGrid.appendChild(cell);
      }
      if (els.dictationCanvas) els.dictationGrid.appendChild(els.dictationCanvas);
    }
    requestAnimationFrame(resizeDictationCanvas);
  }

  function resizeDictationCanvas() {
    const canvas = els.dictationCanvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.dictation.canvasW = rect.width;
    state.dictation.canvasH = rect.height;
    state.dictation.canvasDpr = dpr;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    drawDictationStrokes();
  }

  function drawDictationStrokes() {
    const canvas = els.dictationCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const d = state.dictation;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(d.canvasDpr, 0, 0, d.canvasDpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const w = d.canvasW;
    const h = d.canvasH;
    d.strokes.forEach(stroke => {
      if (!stroke.points?.length) return;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        ctx.arc(p.x * w, p.y * h, stroke.size / 2, 0, Math.PI * 2);
        ctx.fillStyle = stroke.color;
        ctx.fill();
        return;
      }
      stroke.points.forEach((point, index) => {
        const x = point.x * w;
        const y = point.y * h;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  }

  function dictationPoint(event) {
    const canvas = els.dictationCanvas;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function clearDictation() {
    state.dictation.strokes = [];
    state.dictation.currentStroke = null;
    drawDictationStrokes();
  }

  function revealDictation() {
    const session = state.dictation;
    const item = session?.items?.[session.index];
    if (!item || session.revealed) return;
    session.revealed = true;
    if (els.dictationAnswer) {
      els.dictationAnswer.hidden = false;
      els.dictationAnswer.innerHTML = `<strong>${escapeHTML(item.word)}</strong>${item.jyutping ? `<span>${escapeHTML(item.jyutping)}</span>` : ''}`;
    }
    if (els.dictationReveal) els.dictationReveal.hidden = true;
    if (els.dictationCorrect) els.dictationCorrect.hidden = false;
    if (els.dictationRetry) els.dictationRetry.hidden = false;
  }

  function markDictation(correct) {
    const session = state.dictation;
    if (!session?.items?.length || session.index >= session.items.length) return;
    if (correct) session.correct += 1;
    session.index += 1;
    renderDictationItem();
  }

  function retryDictation() {
    const session = state.dictation;
    if (!session?.items?.length) return;
    session.revealed = false;
    if (els.dictationAnswer) {
      els.dictationAnswer.hidden = true;
      els.dictationAnswer.innerHTML = '';
    }
    if (els.dictationCorrect) els.dictationCorrect.hidden = true;
    if (els.dictationRetry) els.dictationRetry.hidden = true;
    if (els.dictationReveal) els.dictationReveal.hidden = false;
    clearDictation();
  }

  function finishDictation() {
    const session = state.dictation;
    const total = session?.items?.length || 0;
    const correct = session?.correct || 0;
    if (els.dictationSession) els.dictationSession.hidden = true;
    if (els.dictationSummary) {
      els.dictationSummary.hidden = false;
      els.dictationSummary.innerHTML = `
        <strong>默寫完成</strong>
        <p>共 ${total} 題，答對 ${correct} 題。${correct === total ? '全部正確，非常認真！' : '再練習一次，記住容易寫錯的字。'}</p>
        <div class="dictation-actions">
          <button class="btn btn-primary btn-small" type="button" data-dictation-again>再默一次</button>
          <button class="btn btn-quiet btn-small" type="button" data-dictation-back>返回教材</button>
        </div>
      `;
    }
    const profile = currentProfile();
    const previous = profile.stats.dictation || { best: 0, total: 0 };
    if (correct > previous.best || (correct === previous.best && total > previous.total)) {
      profile.stats.dictation = { best: correct, total };
    }
    saveLibrary();
    renderStudyStats();
  }

  /* ---------------------------------------------------------
     word practice
     --------------------------------------------------------- */
  function buildPracticeQuestions(pool, count = 8) {
    const seen = new Set();
    const unique = [];
    pool.forEach(item => {
      if (!item?.word || seen.has(item.word)) return;
      seen.add(item.word);
      unique.push(item);
    });
    if (unique.length < 3) return [];
    const shuffled = shuffleArray(unique);
    const questions = [];
    for (let i = 0; i < Math.min(count, Math.max(unique.length, 4)); i += 1) {
      const target = shuffled[i % shuffled.length];
      const distractors = shuffleArray(unique.filter(item => item.word !== target.word)).slice(0, 2);
      if (distractors.length < 2) continue;
      const type = target.meaning && Math.random() < 0.55 ? 'meaning' : 'audio';
      const options = shuffleArray([target, ...distractors]);
      questions.push({
        target,
        type,
        options,
        answer: options.findIndex(item => item.word === target.word),
      });
    }
    return questions;
  }

  function startPractice() {
    resetPracticeTrace();
    const source = els.practiceSource?.value || 'auto';
    const pool = practicePool(source);
    if (pool.length < 3) {
      showToast(source === 'custom' ? '請先加入至少 3 個詞語，或改用本年級詞語。' : '暫未有足夠詞語練習。');
      return;
    }
    const questions = buildPracticeQuestions(pool, 8);
    if (!questions.length) {
      showToast('未能生成練習，請加入更多詞語。');
      return;
    }
    state.practice = { questions, index: 0, score: 0, answered: false };
    if (els.practiceSummary) els.practiceSummary.hidden = true;
    if (els.practiceSession) els.practiceSession.hidden = false;
    renderPracticeQuestion();
  }

  function renderPracticeQuestion() {
    const session = state.practice;
    if (!session?.questions?.length) return;
    if (session.index >= session.questions.length) {
      finishPractice();
      return;
    }
    const question = session.questions[session.index];
    session.answered = false;
    if (els.practiceProgress) els.practiceProgress.textContent = `${session.index + 1} / ${session.questions.length}`;
    if (els.practiceScore) els.practiceScore.textContent = `${session.score} 分`;
    if (els.practiceQuestionText) {
      els.practiceQuestionText.innerHTML = question.type === 'meaning'
        ? `哪個詞語的意思最接近？<br><span style="font-size:.72em;color:var(--muted)">「${escapeHTML(question.target.meaning)}」</span>`
        : '聽一聽，選出正確的詞語。';
    }
    if (els.practicePlay) {
      els.practicePlay.hidden = question.type !== 'audio';
      els.practicePlay.onclick = () => speakWord(question.target.word, { custom: question.target.source === 'custom' });
    }
    if (els.practiceOptions) {
      els.practiceOptions.innerHTML = question.options.map((item, index) => `
        <button class="option" type="button" data-practice-opt="${index}">
          <span class="opt-mark">${'ABC'[index]}</span><span>${escapeHTML(item.word)}</span>
        </button>
      `).join('');
    }
    if (els.practiceFeedback) {
      els.practiceFeedback.hidden = true;
      els.practiceFeedback.textContent = '';
    }
    if (els.practiceNext) els.practiceNext.hidden = true;
  }

  function answerPractice(index) {
    const session = state.practice;
    const question = session?.questions?.[session.index];
    if (!question || session.answered) return;
    session.answered = true;
    if (index === question.answer) session.score += 1;
    if (els.practiceScore) els.practiceScore.textContent = `${session.score} 分`;
    if (els.practiceOptions) {
      $$('.option', els.practiceOptions).forEach((button, buttonIndex) => {
        button.disabled = true;
        if (buttonIndex === question.answer) button.classList.add('is-correct');
        if (buttonIndex === index && index !== question.answer) button.classList.add('is-wrong');
      });
    }
    if (els.practiceFeedback) {
      els.practiceFeedback.hidden = false;
      els.practiceFeedback.textContent = `${index === question.answer ? '答對了！' : '再記一次：'}${question.target.word}${question.target.jyutping ? `（${question.target.jyutping}）` : ''}${question.target.meaning ? ` — ${question.target.meaning}` : ''}`;
    }
    if (els.practiceNext) els.practiceNext.hidden = false;
  }

  function nextPractice() {
    const session = state.practice;
    if (!session?.questions?.length) return;
    session.index += 1;
    renderPracticeQuestion();
  }

  function finishPractice() {
    const session = state.practice;
    const total = session?.questions?.length || 0;
    const score = session?.score || 0;
    if (els.practiceSession) els.practiceSession.hidden = true;
    if (els.practiceSummary) {
      els.practiceSummary.hidden = false;
      els.practiceSummary.innerHTML = `
        <strong>練習完成</strong>
        <p>共 ${total} 題，答對 ${score} 題。${score === total ? '全部正確，詞語記得很好！' : '再練習一次，留意答錯的詞語。'}</p>
        <div class="dictation-actions">
          <button class="btn btn-primary btn-small" type="button" data-practice-again>再練一次</button>
          <button class="btn btn-quiet btn-small" type="button" data-practice-back>返回教材</button>
        </div>
      `;
    }
    const profile = currentProfile();
    const previous = profile.stats.practice || { best: 0, total: 0 };
    if (score > previous.best || (score === previous.best && total > previous.total)) {
      profile.stats.practice = { best: score, total };
    }
    saveLibrary();
    renderStudyStats();
  }

  /* ---------------------------------------------------------
     poem recitation
     --------------------------------------------------------- */
  function stopPoemAudio() {
    stopAudio();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    $$('.poem-line.is-speaking').forEach(el => el.classList.remove('is-speaking'));
    if (state.recite) state.recite.lineIndex = -1;
  }

  function poemFullText(poem) {
    return (poem?.lines || []).join('');
  }

  function playPoemTTS(text, rate = 0.88) {
    return speakText(text, { rate });
  }

  function playPoemFull() {
    const poem = state.recite?.poem;
    if (!poem) return;
    stopPoemAudio();
    if (!poem.custom && playAudio(poemAudioPath(poem.id), {
      onerror: () => playPoemTTS(poemFullText(poem)),
    })) return;
    playPoemTTS(poemFullText(poem));
  }

  function playPoemLineAt(index) {
    const poem = state.recite?.poem;
    if (!poem) return;
    const lines = poem.lines || [];
    if (index >= lines.length) {
      stopPoemAudio();
      return;
    }
    state.recite.lineIndex = index;
    $$('.poem-line.is-speaking').forEach(el => el.classList.remove('is-speaking'));
    const lineEl = $(`.poem-line[data-poem-line="${index}"]`);
    lineEl?.classList.add('is-speaking');

    const speakLineTTS = () => {
      if (!synth) {
        showToast('語音檔未能播放，請重新整理再試。');
        stopPoemAudio();
        return;
      }
      const utter = new SpeechSynthesisUtterance(lines[index]);
      utter.lang = 'zh-HK';
      utter.rate = 0.84;
      utter.pitch = 1;
      const voice = pickVoice();
      if (voice) utter.voice = voice;
      utter.onend = () => {
        if (state.recite?.lineIndex === index) setTimeout(() => playPoemLineAt(index + 1), 180);
      };
      utter.onerror = event => {
        if (event.error === 'canceled' || event.error === 'interrupted') return;
        stopPoemAudio();
      };
      try { synth.speak(utter); } catch (err) { stopPoemAudio(); }
    };

    if (!poem.custom && playAudio(poemLineAudioPath(poem.id, index), {
      onend: () => {
        if (state.recite?.lineIndex === index) setTimeout(() => playPoemLineAt(index + 1), 180);
      },
      onerror: speakLineTTS,
    })) return;
    speakLineTTS();
  }

  function playPoemLines() {
    const poem = state.recite?.poem;
    if (!poem) return;
    stopPoemAudio();
    state.recite.lineIndex = 0;
    playPoemLineAt(0);
  }

  function renderPoemLibrary() {
    if (!els.poemList) return;
    const poems = allPoemsForProfile();
    if (!poems.length) {
      els.poemList.innerHTML = '<p class="library-empty">暫未有任何古詩。可在「我的教材」加入古詩。</p>';
      return;
    }
    els.poemList.innerHTML = poems.map(poem => `
      <div class="poem-card" data-poem-card="${poem.id}" role="button" tabindex="0">
        <div class="poem-card-meta"><span>${escapeHTML(poem.dynasty || '')}</span><span>${escapeHTML(poem.author || '')}</span></div>
        <strong>${escapeHTML(poem.title)}</strong>
        <small>${poem.lines.length} 句${poem.custom ? ' · 自訂' : ''}</small>
        <button class="poem-card-dictate" type="button" data-poem-dictate="${poem.id}">默寫</button>
        <button class="poem-card-dictate" type="button" data-poem-trace="${poem.id}">描字</button>
        ${poem.custom ? `<button class="poem-delete" type="button" data-delete-library-poem="${poem.id}" aria-label="刪除${escapeHTML(poem.title)}">×</button>` : ''}
      </div>
    `).join('');
  }

  function openPoem(poemId) {
    const poem = allPoemsForProfile().find(item => item.id === poemId);
    if (!poem) return;
    stopPoemAudio();
    resetPoemRecording();
    resetPoemDictation();
    resetPoemTrace();
    state.recite.poem = poem;
    state.recite.hidden = false;
    state.recite.revealed = new Set();
    state.recite.lineIndex = -1;
    if (els.poemList) els.poemList.hidden = true;
    if (els.poemReader) els.poemReader.hidden = false;
    if (els.reciteBack) els.reciteBack.hidden = false;
    renderPoemReader();
  }

  function renderPoemReader() {
    const poem = state.recite?.poem;
    if (!poem) return;
    if (els.poemTitle) els.poemTitle.textContent = poem.title;
    if (els.poemAuthor) els.poemAuthor.textContent = poem.author || '佚名';
    if (els.poemDynasty) els.poemDynasty.textContent = poem.dynasty || '';
    if (els.poemLines) {
      els.poemLines.innerHTML = poem.lines.map((line, index) => {
        const hidden = state.recite.hidden && !state.recite.revealed.has(index);
        const text = hidden ? `${Array.from(line)[0] || ''}……` : line;
        return `<button class="poem-line${hidden ? ' is-hidden' : ''}" type="button" data-poem-line="${index}" aria-label="${hidden ? `顯示第 ${index + 1} 句` : `第 ${index + 1} 句`}">${escapeHTML(text)}</button>`;
      }).join('');
    }
    if (els.poemReciteToggle) els.poemReciteToggle.textContent = state.recite.hidden ? '顯示詩句' : '背誦模式';
    if (els.poemShowAll) els.poemShowAll.hidden = !state.recite.hidden;
    if (els.poemHint) {
      els.poemHint.textContent = state.recite.hidden
        ? '背誦模式：點一句可以看答案；試試先背，再揭曉。'
        : '點詩句可以聽/看；按「背誦模式」隱藏詩句。';
    }
    if (els.poemStudy) {
      const hasNotes = (poem.notes && poem.notes.length) || poem.translation;
      els.poemStudy.hidden = !hasNotes;
      if (hasNotes) {
        if (els.poemNotes) {
          els.poemNotes.innerHTML = (poem.notes || []).map(note => `<p>${escapeHTML(note)}</p>`).join('');
        }
        if (els.poemTranslation) els.poemTranslation.textContent = poem.translation || '';
      }
    }
  }

  function togglePoemRecite() {
    if (!state.recite?.poem) return;
    state.recite.hidden = !state.recite.hidden;
    state.recite.revealed = new Set();
    stopPoemAudio();
    renderPoemReader();
  }

  function showAllPoem() {
    if (!state.recite?.poem) return;
    state.recite.hidden = false;
    state.recite.revealed = new Set();
    renderPoemReader();
  }

  function closePoem() {
    stopPoemAudio();
    resetPoemRecording();
    resetPoemDictation();
    resetPoemTrace();
    state.recite.poem = null;
    if (els.poemReader) els.poemReader.hidden = true;
    if (els.poemList) els.poemList.hidden = false;
    if (els.reciteBack) els.reciteBack.hidden = true;
    renderPoemLibrary();
  }

  function resetPoemRecording() {
    const rec = state.recite;
    if (!rec) return;
    if (rec.recorder) {
      rec.recorder.onstop = null;
      if (rec.recorder.state === 'recording') {
        try { rec.recorder.stop(); } catch (err) { /* ignore */ }
      }
    }
    rec.recorder = null;
    if (rec.stream) {
      rec.stream.getTracks().forEach(track => track.stop());
      rec.stream = null;
    }
    if (rec.recordUrl) {
      URL.revokeObjectURL(rec.recordUrl);
      rec.recordUrl = '';
    }
    if (els.poemRecord) els.poemRecord.textContent = '錄音';
    if (els.poemRecordPlay) els.poemRecordPlay.hidden = true;
  }

  async function togglePoemRecording() {
    const rec = state.recite;
    if (!rec) return;
    if (rec.recorder && rec.recorder.state === 'recording') {
      try { rec.recorder.stop(); } catch (err) { /* ignore */ }
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('此瀏覽器未能錄音，建議使用 Chrome 或 Safari。');
      return;
    }
    stopPoemAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      rec.stream = stream;
      const chunks = [];
      const recorder = new MediaRecorder(stream);
      rec.recorder = recorder;
      recorder.ondataavailable = event => {
        if (event.data && event.data.size) chunks.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' });
        if (rec.recordUrl) URL.revokeObjectURL(rec.recordUrl);
        rec.recordUrl = URL.createObjectURL(blob);
        rec.recorder = null;
        stream.getTracks().forEach(track => track.stop());
        rec.stream = null;
        if (els.poemRecord) els.poemRecord.textContent = '重新錄音';
        if (els.poemRecordPlay) els.poemRecordPlay.hidden = false;
        showToast('錄音完成，可以播放自己的背誦。');
      };
      recorder.start();
      if (els.poemRecord) els.poemRecord.textContent = '停止錄音';
    } catch (err) {
      showToast('未能開始錄音，請檢查麥克風權限。');
    }
  }

  function playPoemRecording() {
    if (!state.recite?.recordUrl) {
      showToast('還未錄音。');
      return;
    }
    playAudio(state.recite.recordUrl, {
      onerror: () => showToast('未能播放錄音。'),
    });
  }

  /* ---------------------------------------------------------
     poem dictation
     --------------------------------------------------------- */
  function isCjkCharacter(ch) {
    return /[\u3400-\u9fff]/.test(ch);
  }

  function poemDictationCells(line) {
    const count = Array.from(String(line || '')).filter(isCjkCharacter).length;
    return Math.max(1, Math.min(count || 1, 8));
  }

  function buildPoemDictationGrid(line) {
    const grid = els.poemDictationGrid;
    if (!grid) return;
    const cells = poemDictationCells(line);
    grid.style.setProperty('--cells', cells);
    grid.innerHTML = '';
    for (let i = 0; i < cells; i += 1) {
      const cell = document.createElement('div');
      cell.className = 'dictation-cell';
      grid.appendChild(cell);
    }
    if (els.poemDictationCanvas) grid.appendChild(els.poemDictationCanvas);
  }

  function resizePoemDictationCanvas() {
    const canvas = els.poemDictationCanvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.poemDictation.canvasW = rect.width;
    state.poemDictation.canvasH = rect.height;
    state.poemDictation.canvasDpr = dpr;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    drawPoemDictationStrokes();
  }

  function drawPoemDictationStrokes() {
    const canvas = els.poemDictationCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const d = state.poemDictation;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(d.canvasDpr, 0, 0, d.canvasDpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const w = d.canvasW;
    const h = d.canvasH;
    d.strokes.forEach(stroke => {
      if (!stroke.points?.length) return;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        ctx.arc(p.x * w, p.y * h, stroke.size / 2, 0, Math.PI * 2);
        ctx.fillStyle = stroke.color;
        ctx.fill();
        return;
      }
      stroke.points.forEach((point, index) => {
        const x = point.x * w;
        const y = point.y * h;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  }

  function poemDictationPoint(event) {
    const canvas = els.poemDictationCanvas;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function clearPoemDictationStrokes() {
    state.poemDictation.strokes = [];
    state.poemDictation.currentStroke = null;
    drawPoemDictationStrokes();
  }

  function speakPoemDictationLine() {
    const d = state.poemDictation;
    const line = d?.lines?.[d.index];
    if (!line || !d.poem) return;
    stopAudio();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    if (!d.poem.custom && playAudio(poemLineAudioPath(d.poem.id, line.lineIndex), {
      onerror: () => speakText(line.text, { rate: 0.9 }),
    })) return;
    speakText(line.text, { rate: 0.9 });
  }

  function startPoemDictation(poemId) {
    const poem = allPoemsForProfile().find(item => item.id === poemId);
    if (!poem) return;
    stopPoemAudio();
    if (state.recite?.recorder) resetPoemRecording();
    const lines = poem.lines
      .map((text, lineIndex) => ({ text, lineIndex }))
      .filter(line => Array.from(line.text).some(isCjkCharacter));
    if (!lines.length) {
      showToast('這首古詩沒有可默寫的句子。');
      return;
    }
    state.poemDictation = {
      poem, lines, index: 0, correct: 0, revealed: false, hintShown: false,
      strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1,
    };
    if (els.poemDictationSummary) els.poemDictationSummary.hidden = true;
    if (els.poemDictation) els.poemDictation.hidden = false;
    if (els.poemList) els.poemList.hidden = true;
    if (els.poemReader) els.poemReader.hidden = true;
    renderPoemDictation();
  }

  function renderPoemDictation() {
    const d = state.poemDictation;
    if (!d?.lines?.length) return;
    if (d.index >= d.lines.length) {
      finishPoemDictation();
      return;
    }
    const line = d.lines[d.index];
    d.revealed = false;
    d.hintShown = false;
    d.strokes = [];
    d.currentStroke = null;
    if (els.poemDictationProgress) els.poemDictationProgress.textContent = `${d.index + 1} / ${d.lines.length}`;
    if (els.poemDictationScore) els.poemDictationScore.textContent = `答對 ${d.correct}`;
    if (els.poemDictationHint) els.poemDictationHint.textContent = `聽讀音，寫出第 ${d.index + 1} 句。`;
    if (els.poemDictationAnswer) {
      els.poemDictationAnswer.hidden = true;
      els.poemDictationAnswer.innerHTML = '';
    }
    if (els.poemDictationCorrect) els.poemDictationCorrect.hidden = true;
    if (els.poemDictationRetry) els.poemDictationRetry.hidden = true;
    if (els.poemDictationReveal) els.poemDictationReveal.hidden = false;
    if (els.poemDictationHintBtn) els.poemDictationHintBtn.hidden = false;
    buildPoemDictationGrid(line.text);
    requestAnimationFrame(resizePoemDictationCanvas);
  }

  function showPoemDictationHint() {
    const d = state.poemDictation;
    const line = d?.lines?.[d.index];
    if (!line) return;
    d.hintShown = true;
    const first = Array.from(line.text).find(isCjkCharacter) || '';
    if (els.poemDictationHint) {
      els.poemDictationHint.textContent = `第 ${d.index + 1} 句 · 開頭：${first}`;
    }
  }

  function revealPoemDictation() {
    const d = state.poemDictation;
    const line = d?.lines?.[d.index];
    if (!line || d.revealed) return;
    d.revealed = true;
    if (els.poemDictationAnswer) {
      els.poemDictationAnswer.hidden = false;
      els.poemDictationAnswer.innerHTML = `<strong>${escapeHTML(line.text)}</strong>`;
    }
    if (els.poemDictationReveal) els.poemDictationReveal.hidden = true;
    if (els.poemDictationCorrect) els.poemDictationCorrect.hidden = false;
    if (els.poemDictationRetry) els.poemDictationRetry.hidden = false;
  }

  function markPoemDictation(correct) {
    const d = state.poemDictation;
    if (!d?.lines?.length || d.index >= d.lines.length) return;
    if (correct) d.correct += 1;
    d.index += 1;
    renderPoemDictation();
  }

  function retryPoemDictation() {
    const d = state.poemDictation;
    if (!d?.lines?.length) return;
    d.revealed = false;
    d.hintShown = false;
    if (els.poemDictationAnswer) {
      els.poemDictationAnswer.hidden = true;
      els.poemDictationAnswer.innerHTML = '';
    }
    if (els.poemDictationCorrect) els.poemDictationCorrect.hidden = true;
    if (els.poemDictationRetry) els.poemDictationRetry.hidden = true;
    if (els.poemDictationReveal) els.poemDictationReveal.hidden = false;
    if (els.poemDictationHintBtn) els.poemDictationHintBtn.hidden = false;
    if (els.poemDictationHint) els.poemDictationHint.textContent = `再寫一次，第 ${d.index + 1} 句。`;
    clearPoemDictationStrokes();
  }

  function finishPoemDictation() {
    const d = state.poemDictation;
    const total = d?.lines?.length || 0;
    const correct = d?.correct || 0;
    if (els.poemDictation) els.poemDictation.hidden = true;
    if (els.poemDictationSummary) {
      els.poemDictationSummary.hidden = false;
      els.poemDictationSummary.innerHTML = `
        <strong>詩句默寫完成</strong>
        <p>共 ${total} 句，答對 ${correct} 句。${correct === total ? '全部寫對了，背得很熟！' : '再默一次，記住容易寫錯的句子。'}</p>
        <div class="dictation-actions">
          <button class="btn btn-primary btn-small" type="button" data-poem-dictation-again>再默一次</button>
          <button class="btn btn-quiet btn-small" type="button" data-poem-dictation-back>返回詩選</button>
        </div>
      `;
    }
    if (els.poemList) els.poemList.hidden = false;
    const profile = currentProfile();
    const previous = profile.stats.poemDictation || { best: 0, total: 0 };
    if (correct > previous.best || (correct === previous.best && total > previous.total)) {
      profile.stats.poemDictation = { best: correct, total };
    }
    saveLibrary();
    renderStudyStats();
  }

  function exitPoemDictation() {
    resetPoemDictation();
    if (els.poemList) els.poemList.hidden = false;
    if (els.poemReader) els.poemReader.hidden = true;
    renderPoemLibrary();
  }

  function resetPoemDictation() {
    stopAudio();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    state.poemDictation = {
      poem: null, lines: [], index: 0, correct: 0, revealed: false, hintShown: false,
      strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1,
    };
    if (els.poemDictation) els.poemDictation.hidden = true;
    if (els.poemDictationSummary) els.poemDictationSummary.hidden = true;
  }

  /* ---------------------------------------------------------
     poem tracing (描字)
     --------------------------------------------------------- */
  function resetPoemTrace() {
    stopAudio();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    state.poemTrace = { poem: null, strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1, guideVisible: true };
    if (els.poemTrace) els.poemTrace.hidden = true;
  }

  function startPoemTrace(poemId) {
    const poem = allPoemsForProfile().find(item => item.id === poemId);
    if (!poem) return;
    stopPoemAudio();
    resetPoemDictation();
    if (state.recite?.recorder) resetPoemRecording();
    state.recite.poem = poem;
    state.poemTrace = { poem, strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1, guideVisible: true };
    if (els.poemTraceTitle) els.poemTraceTitle.textContent = poem.title;
    renderPoemTraceGuide(poem);
    if (els.poemList) els.poemList.hidden = true;
    if (els.poemReader) els.poemReader.hidden = true;
    if (els.poemTrace) els.poemTrace.hidden = false;
    if (els.poemTraceGuideBtn) els.poemTraceGuideBtn.textContent = '隱藏範字';
    requestAnimationFrame(() => {
      resizePoemTraceCanvas();
      setTimeout(resizePoemTraceCanvas, 250);
    });
  }

  function renderPoemTraceGuide(poem) {
    if (!els.poemTraceGuide) return;
    els.poemTraceGuide.innerHTML = poem.lines
      .map(line => `<div class="poem-trace-line">${escapeHTML(line)}</div>`)
      .join('');
    els.poemTraceGuide.classList.toggle('is-hidden', !state.poemTrace.guideVisible);
  }

  function resizePoemTraceCanvas() {
    const canvas = els.poemTraceCanvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.poemTrace.canvasW = rect.width;
    state.poemTrace.canvasH = rect.height;
    state.poemTrace.canvasDpr = dpr;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    drawPoemTraceStrokes();
  }

  function drawPoemTraceStrokes() {
    const canvas = els.poemTraceCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const d = state.poemTrace;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(d.canvasDpr, 0, 0, d.canvasDpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const w = d.canvasW;
    const h = d.canvasH;
    d.strokes.forEach(stroke => {
      if (!stroke.points?.length) return;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        ctx.arc(p.x * w, p.y * h, stroke.size / 2, 0, Math.PI * 2);
        ctx.fillStyle = stroke.color;
        ctx.fill();
        return;
      }
      stroke.points.forEach((point, index) => {
        const x = point.x * w;
        const y = point.y * h;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  }

  function poemTracePoint(event) {
    const canvas = els.poemTraceCanvas;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function clearPoemTraceStrokes() {
    state.poemTrace.strokes = [];
    state.poemTrace.currentStroke = null;
    drawPoemTraceStrokes();
  }

  function togglePoemTraceGuide() {
    state.poemTrace.guideVisible = !state.poemTrace.guideVisible;
    if (els.poemTraceGuide) els.poemTraceGuide.classList.toggle('is-hidden', !state.poemTrace.guideVisible);
    if (els.poemTraceGuideBtn) els.poemTraceGuideBtn.textContent = state.poemTrace.guideVisible ? '隱藏範字' : '顯示範字';
  }

  function exitPoemTrace() {
    resetPoemTrace();
    if (els.poemList) els.poemList.hidden = false;
    if (els.poemReader) els.poemReader.hidden = true;
    renderPoemLibrary();
  }

  /* ---------------------------------------------------------
     word tracing (詞語描紅)
     --------------------------------------------------------- */
  function resetPracticeTrace() {
    stopAudio();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    state.practiceTrace = { words: [], index: 0, strokes: [], currentStroke: null, canvasW: 0, canvasH: 0, canvasDpr: 1, guideVisible: true };
    if (els.practiceTrace) els.practiceTrace.hidden = true;
  }

  function practiceTracePool(source) {
    const seen = new Set();
    return practicePool(source)
      .filter(item => {
        const chars = Array.from(item.word || '');
        return chars.length >= 1 && chars.length <= 6 && chars.every(isCjkCharacter);
      })
      .filter(item => {
        if (!item?.word || seen.has(item.word)) return false;
        seen.add(item.word);
        return true;
      });
  }

  function startPracticeTrace(options = {}) {
    const source = els.practiceSource?.value || 'auto';
    const pool = options.words?.length ? options.words.slice() : practiceTracePool(source);
    if (!pool.length) {
      showToast(source === 'custom' ? '請先加入詞語，或改用本年級詞語。' : '暫未有可描紅的詞語。');
      return;
    }
    stopAudio();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    if (els.practiceSession) els.practiceSession.hidden = true;
    if (els.practiceSummary) els.practiceSummary.hidden = true;
    const words = options.all ? shuffleArray(pool) : shuffleArray(pool).slice(0, Math.min(8, pool.length));
    state.practiceTrace = {
      words, index: 0, strokes: [], currentStroke: null,
      canvasW: 0, canvasH: 0, canvasDpr: 1, guideVisible: true,
    };
    if (els.practiceTrace) els.practiceTrace.hidden = false;
    renderPracticeTraceWord();
  }

  function openWordTrace(words, all = false) {
    setStudyTab('practice');
    startPracticeTrace({ words, all });
  }

  function renderPracticeTraceWord() {
    const t = state.practiceTrace;
    if (!t?.words?.length) return;
    if (t.index >= t.words.length) {
      exitPracticeTrace();
      showToast('描紅完成，做得好！');
      return;
    }
    const item = t.words[t.index];
    t.strokes = [];
    t.currentStroke = null;
    t.guideVisible = true;
    if (els.practiceTraceProgress) els.practiceTraceProgress.textContent = `${t.index + 1} / ${t.words.length}`;
    if (els.practiceTraceHint) els.practiceTraceHint.textContent = item.meaning || '照住淺色範字，一筆一筆描。';
    if (els.practiceTraceGuideBtn) els.practiceTraceGuideBtn.textContent = '隱藏範字';
    buildPracticeTraceGrid(item.word);
    requestAnimationFrame(() => {
      resizePracticeTraceCanvas();
      setTimeout(resizePracticeTraceCanvas, 250);
    });
  }

  function buildPracticeTraceGrid(word) {
    const grid = els.practiceTraceGrid;
    if (!grid) return;
    const chars = Array.from(word || '').slice(0, 6);
    grid.style.setProperty('--cells', Math.max(1, chars.length));
    grid.classList.remove('practice-trace-guide-hidden');
    grid.innerHTML = '';
    chars.forEach(ch => {
      const cell = document.createElement('div');
      cell.className = 'dictation-cell';
      const guide = document.createElement('span');
      guide.className = 'dictation-guide-char';
      guide.textContent = ch;
      cell.appendChild(guide);
      grid.appendChild(cell);
    });
    if (els.practiceTraceCanvas) grid.appendChild(els.practiceTraceCanvas);
  }

  function resizePracticeTraceCanvas() {
    const canvas = els.practiceTraceCanvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.practiceTrace.canvasW = rect.width;
    state.practiceTrace.canvasH = rect.height;
    state.practiceTrace.canvasDpr = dpr;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    drawPracticeTraceStrokes();
  }

  function drawPracticeTraceStrokes() {
    const canvas = els.practiceTraceCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const t = state.practiceTrace;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(t.canvasDpr, 0, 0, t.canvasDpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const w = t.canvasW;
    const h = t.canvasH;
    t.strokes.forEach(stroke => {
      if (!stroke.points?.length) return;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        ctx.arc(p.x * w, p.y * h, stroke.size / 2, 0, Math.PI * 2);
        ctx.fillStyle = stroke.color;
        ctx.fill();
        return;
      }
      stroke.points.forEach((point, index) => {
        const x = point.x * w;
        const y = point.y * h;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  }

  function practiceTracePoint(event) {
    const canvas = els.practiceTraceCanvas;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function clearPracticeTraceStrokes() {
    state.practiceTrace.strokes = [];
    state.practiceTrace.currentStroke = null;
    drawPracticeTraceStrokes();
  }

  function speakPracticeTraceWord() {
    const t = state.practiceTrace;
    const item = t?.words?.[t.index];
    if (!item) return;
    speakWord(item.word, { custom: item.source === 'custom' });
  }

  function togglePracticeTraceGuide() {
    const t = state.practiceTrace;
    if (!t?.words?.length) return;
    t.guideVisible = !t.guideVisible;
    if (els.practiceTraceGrid) els.practiceTraceGrid.classList.toggle('practice-trace-guide-hidden', !t.guideVisible);
    if (els.practiceTraceGuideBtn) els.practiceTraceGuideBtn.textContent = t.guideVisible ? '隱藏範字' : '顯示範字';
  }

  function nextPracticeTrace() {
    const t = state.practiceTrace;
    if (!t?.words?.length) return;
    if (t.index >= t.words.length - 1) {
      exitPracticeTrace();
      showToast('描紅完成，做得好！');
      return;
    }
    t.index += 1;
    renderPracticeTraceWord();
  }

  function exitPracticeTrace() {
    resetPracticeTrace();
  }

  /* ---------------------------------------------------------
     P2 textbook unit view
     --------------------------------------------------------- */
  function renderTextbook() {
    const wrap = els.textbookContent;
    if (!wrap) return;
    const units = DATA.meta?.textbookUnits || [
      { grade: 2, unit: 4, title: '第四單元', lessons: ['p2-u4-l11', 'p2-u4-l12'] },
    ];
    let html = `
      <div class="page-head" style="margin-bottom:18px">
        <div>
          <span class="eyebrow">哥哥 · 弟弟的課本</span>
          <h1 style="font-size:40px">課文 · 生字詞 · 練習</h1>
          <p>P4 第六單元同 P2 第四單元課文集中在這裏；可以睇全文、聽粵語、描紅生字詞，或者打開閱讀版做練習。</p>
        </div>
      </div>`;
    units.forEach(unit => {
      const lessons = (unit.lessons || []).map(id => ARTICLE_MAP.get(id)).filter(Boolean);
      if (!lessons.length) return;
      const poems = (DATA.poems || []).filter(poem => poem.textbook && poem.grade === unit.grade);
      const gradeWords = gradeVocab(unit.grade);
      html += `
        <section class="textbook-unit-block">
          <div class="textbook-unit-head">
            <span class="eyebrow">${gradeLabel(unit.grade)} · ${unit.title}</span>
            <h2>${unit.grade === 4 ? '哥哥' : '弟弟'}的課本</h2>
          </div>
          ${lessons.map(lesson => `
            <article class="textbook-lesson">
              <div class="textbook-lesson-head">
                <span class="lesson-no">第 ${lesson.lesson || ''} 課</span>
                <h2>${escapeHTML(lesson.title)}</h2>
                <p>${escapeHTML(lesson.blurb || '')}</p>
              </div>
              <div class="textbook-text">${lesson.paragraphs.map(p => `<p>${escapeHTML(p)}</p>`).join('')}</div>
              <div class="textbook-vocab-head"><span>本文生字詞</span><span>${lesson.vocab.length} 個</span></div>
              <div class="textbook-vocab-grid">
                ${lesson.vocab.map(item => `
                  <div class="textbook-word">
                    <div class="textbook-word-top">
                      <strong>${escapeHTML(item.word)}</strong>
                      <span class="word-mini-actions">
                        <button class="vocab-speak" type="button" data-word="${escapeHTML(item.word)}" title="聽粵音" aria-label="聽${escapeHTML(item.word)}的粵音">${ICON_SPEAKER}</button>
                        <button class="word-trace-mini" type="button" data-trace-word="${escapeHTML(item.word)}" title="描紅這個詞語">描</button>
                      </span>
                    </div>
                    <span class="jyutping">${escapeHTML(item.jyutping || '')}</span>
                    <p>${escapeHTML(item.meaning || '')}</p>
                  </div>
                `).join('')}
              </div>
              <div class="textbook-actions">
                <button class="btn btn-primary btn-small" type="button" data-open-textbook-lesson="${lesson.id}">打開閱讀版</button>
                <button class="btn btn-quiet btn-small" type="button" data-open-textbook-practice="${lesson.id}">做單元練習</button>
                <button class="btn btn-quiet btn-small" type="button" data-trace-lesson="${lesson.id}">描紅本課詞語</button>
              </div>
            </article>
          `).join('')}
          <div class="textbook-trace-all">
            <div>
              <strong>${gradeLabel(unit.grade)} 全部詞語描紅</strong>
              <p>包括本單元課文詞語及原有 ${gradeLabel(unit.grade)} 詞語，共 ${gradeWords.length} 個。</p>
            </div>
            <button class="btn btn-primary btn-small" type="button" data-trace-grade="${unit.grade}">開始 ${gradeWords.length} 個詞語描紅</button>
          </div>
          ${poems.length ? `
            <div class="textbook-poems">
              <h3>${gradeLabel(unit.grade)} 古詩 · ${poems.length} 首</h3>
              <div class="textbook-poem-list">${poems.map(poem => `<span>${escapeHTML(poem.title)}</span>`).join('')}</div>
              <button class="btn btn-primary btn-small" type="button" data-study-poems="${unit.grade}">去背誦、默寫、描字</button>
            </div>
          ` : ''}
        </section>`;
    });
    html += '<p class="textbook-source">教材按家長提供之 P4 第六單元、P2 第四單元課本及古詩補充教材整理；課文、詞語、練習及課本注釋版權屬原出版社。</p>';
    wrap.innerHTML = html;
  }

  function openTextbookLesson(lessonId, practice = false) {
    const article = ARTICLE_MAP.get(lessonId);
    if (!article) return;
    loadArticle(article, { silent: true });
    setView('read');
    requestAnimationFrame(() => {
      const target = practice ? document.querySelector('#unit-practice-card') : document.querySelector('.article-card');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* ---------------------------------------------------------
     P2 English spelling
     --------------------------------------------------------- */
  function englishPacks() {
    return DATA.englishPacks || [];
  }

  function currentEnglishPack() {
    const packs = englishPacks();
    return packs.find(pack => pack.id === state.englishPackId)
      || packs.find(pack => pack.grade === currentProfile().grade)
      || packs[0]
      || null;
  }

  function englishWordById(id) {
    return (currentEnglishPack()?.words || []).find(item => item.id === id);
  }

  function speakEnglishTTS(text) {
    if (!synth) {
      showToast('此瀏覽器未能提供英文語音，建議使用 Chrome 或 Safari。');
      return;
    }
    try { synth.cancel(); } catch (err) { /* ignore */ }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-GB';
    utter.rate = 0.82;
    const voice = synth.getVoices().find(v => /^en[-_]GB/i.test(v.lang)) || synth.getVoices().find(v => /^en[-_]/i.test(v.lang));
    if (voice) utter.voice = voice;
    synth.speak(utter);
  }

  function speakEnglishWord(id) {
    const item = englishWordById(id);
    if (!item) return;
    stopAudio();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    if (playAudio(`assets/audio/english/${item.id}.mp3?v=1`, {
      onerror: () => speakEnglishTTS(item.word),
    })) return;
    speakEnglishTTS(item.word);
  }

  function speakEnglishParagraph() {
    const pack = currentEnglishPack();
    const paragraph = pack?.paragraph;
    if (!paragraph) return;
    stopAudio();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    if (playAudio(`assets/audio/english/${paragraph.audioId}.mp3?v=1`, {
      onerror: () => speakEnglishTTS(paragraph.text),
    })) return;
    speakEnglishTTS(paragraph.text);
  }

  function toggleEnglishParagraph() {
    if (!els.englishParagraphText) return;
    const hidden = els.englishParagraphText.classList.toggle('is-hidden');
    if (els.englishParagraphToggle) els.englishParagraphToggle.textContent = hidden ? '顯示段落' : '遮蓋段落';
  }

  function renderEnglish() {
    if (!els.englishWordList) return;
    const packs = englishPacks();
    const grade = currentProfile().grade;
    const pack = packs.find(item => item.id === state.englishPackId)
      || packs.find(item => item.grade === grade)
      || packs[0];
    if (!pack) {
      els.englishWordList.innerHTML = '<p class="library-empty">暫未找到英文生字。</p>';
      return;
    }
    state.englishPackId = pack.id;
    const words = pack.words || [];
    if (els.englishPackSelect) {
      els.englishPackSelect.innerHTML = packs.map(item => `<option value="${item.id}">${item.grade === 4 ? 'P4' : 'P2'} · ${escapeHTML(item.title)}（${item.words.length}）</option>`).join('');
      els.englishPackSelect.value = pack.id;
    }
    if (els.englishSessionTitle) els.englishSessionTitle.textContent = pack.title;
    if (els.englishSourceLabel) els.englishSourceLabel.textContent = `${pack.title} · ${words.length} 個英文生字：聽讀音，串出正確串法。`;
    els.englishWordList.innerHTML = words.map(item => `
      <div class="english-word-card">
        <strong>${escapeHTML(item.word)}</strong>
        <span>${escapeHTML(item.meaning)}</span>
        <button class="icon-btn english-speak" type="button" data-english-word="${item.id}" title="聽英文讀音" aria-label="聽 ${escapeHTML(item.word)} 的英文讀音">${ICON_SPEAKER}</button>
      </div>
    `).join('');
    if (els.englishParagraph) {
      const paragraph = pack.paragraph;
      els.englishParagraph.hidden = !paragraph;
      if (paragraph) {
        if (els.englishParagraphText) {
          els.englishParagraphText.textContent = paragraph.text;
          els.englishParagraphText.classList.remove('is-hidden');
        }
        if (els.englishParagraphToggle) els.englishParagraphToggle.textContent = '遮蓋段落';
      }
    }
  }

  function resetEnglishSpelling() {
    stopAudio();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    state.english = { words: [], index: 0, score: 0, answered: false };
    document.querySelector('#study-panel-english')?.classList.remove('is-dictating');
    if (els.englishSpellingSession) els.englishSpellingSession.hidden = true;
    if (els.englishSpellingSummary) els.englishSpellingSummary.hidden = true;
    if (els.englishWordList) els.englishWordList.hidden = false;
    if (els.englishSpellingStart) els.englishSpellingStart.hidden = false;
  }

  function startEnglishSpelling() {
    const words = shuffleArray(currentEnglishPack()?.words || []).slice(0, 10);
    if (!words.length) {
      showToast('暫未找到英文生字。');
      return;
    }
    resetEnglishSpelling();
    document.querySelector('#study-panel-english')?.classList.add('is-dictating');
    state.english = { words, index: 0, score: 0, answered: false };
    if (els.englishWordList) els.englishWordList.hidden = true;
    if (els.englishSpellingStart) els.englishSpellingStart.hidden = true;
    if (els.englishSpellingSummary) els.englishSpellingSummary.hidden = true;
    if (els.englishSpellingSession) els.englishSpellingSession.hidden = false;
    renderEnglishSpelling();
  }

  function renderEnglishSpelling() {
    const eng = state.english;
    if (!eng?.words?.length) return;
    if (eng.index >= eng.words.length) {
      finishEnglishSpelling();
      return;
    }
    const item = eng.words[eng.index];
    eng.answered = false;
    if (els.englishSpellingProgress) els.englishSpellingProgress.textContent = `${eng.index + 1} / ${eng.words.length}`;
    if (els.englishSpellingScore) els.englishSpellingScore.textContent = `${eng.score} 分`;
    if (els.englishSpellingMeaning) els.englishSpellingMeaning.textContent = item.meaning;
    if (els.englishSpellingInput) {
      els.englishSpellingInput.value = '';
      els.englishSpellingInput.disabled = false;
      els.englishSpellingInput.focus();
    }
    if (els.englishSpellingFeedback) {
      els.englishSpellingFeedback.hidden = true;
      els.englishSpellingFeedback.textContent = '';
    }
    if (els.englishSpellingNext) els.englishSpellingNext.hidden = true;
    if (els.englishSpellingReveal) els.englishSpellingReveal.hidden = false;
    if (els.englishSpellingCheck) els.englishSpellingCheck.disabled = false;
    els.englishSpellingSession?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function normalizeEnglish(value) {
    return String(value || '').toLowerCase().trim().replace(/\s+/g, ' ');
  }

  function checkEnglishSpelling() {
    const eng = state.english;
    const item = eng?.words?.[eng.index];
    if (!item || eng.answered) return;
    const input = normalizeEnglish(els.englishSpellingInput?.value);
    if (!input) {
      showToast('請先串出英文生字。');
      return;
    }
    const correct = input === normalizeEnglish(item.word);
    if (correct) eng.score += 1;
    eng.answered = true;
    if (els.englishSpellingScore) els.englishSpellingScore.textContent = `${eng.score} 分`;
    if (els.englishSpellingInput) els.englishSpellingInput.disabled = true;
    if (els.englishSpellingCheck) els.englishSpellingCheck.disabled = true;
    if (els.englishSpellingReveal) els.englishSpellingReveal.hidden = true;
    if (els.englishSpellingFeedback) {
      els.englishSpellingFeedback.hidden = false;
      els.englishSpellingFeedback.textContent = correct
        ? `答對了！${item.word} — ${item.meaning}`
        : `正確答案：${item.word} — ${item.meaning}`;
    }
    if (els.englishSpellingNext) els.englishSpellingNext.hidden = false;
  }

  function revealEnglishSpelling() {
    const eng = state.english;
    const item = eng?.words?.[eng.index];
    if (!item || eng.answered) return;
    eng.answered = true;
    if (els.englishSpellingInput) els.englishSpellingInput.disabled = true;
    if (els.englishSpellingCheck) els.englishSpellingCheck.disabled = true;
    if (els.englishSpellingReveal) els.englishSpellingReveal.hidden = true;
    if (els.englishSpellingFeedback) {
      els.englishSpellingFeedback.hidden = false;
      els.englishSpellingFeedback.textContent = `答案：${item.word} — ${item.meaning}`;
    }
    if (els.englishSpellingNext) els.englishSpellingNext.hidden = false;
  }

  function nextEnglishSpelling() {
    const eng = state.english;
    if (!eng?.words?.length) return;
    eng.index += 1;
    renderEnglishSpelling();
  }

  function finishEnglishSpelling() {
    const eng = state.english;
    const total = eng?.words?.length || 0;
    const score = eng?.score || 0;
    if (els.englishSpellingSession) els.englishSpellingSession.hidden = true;
    if (els.englishWordList) els.englishWordList.hidden = true;
    if (els.englishSpellingStart) els.englishSpellingStart.hidden = true;
    if (els.englishSpellingSummary) {
      els.englishSpellingSummary.hidden = false;
      els.englishSpellingSummary.innerHTML = `
        <strong>英文默書完成</strong>
        <p>共 ${total} 題，答對 ${score} 題。${score === total ? '全部正確，spelling 好叻！' : '再默一次，記住容易串錯的字。'}</p>
        <div class="dictation-actions">
          <button class="btn btn-primary btn-small" type="button" data-english-again>再默一次</button>
          <button class="btn btn-quiet btn-small" type="button" data-english-back>返回字詞表</button>
        </div>
      `;
    }
  }

  function exitEnglishSpelling() {
    resetEnglishSpelling();
    renderEnglish();
  }

  /* ---------------------------------------------------------
     curriculum
     --------------------------------------------------------- */
  function renderCurriculum() {
    if (!els.unitGrid) return;
    const info = GRADE_INFO[String(state.grade)] || GRADE_INFO[state.grade];
    if (!info) return;
    const units = info.units || ARTICLES.filter(a => a.grade === state.grade);

    els.curriculumGradeTitle.textContent = info.title || gradeLabel(state.grade);
    els.curriculumUnitCount.textContent = `${units.length} 個單元 · ${gradeChars(state.grade).length} 個生字`;

    els.curriculumSummary.innerHTML = `
      <div class="curriculum-summary-main">
        <span class="stage-chip">${escapeHTML(info.stage || '')} · ${escapeHTML(info.stageRange || '')}</span>
        <h2>${escapeHTML(info.title || gradeLabel(state.grade))}</h2>
        <p>${escapeHTML(info.summary || '')}</p>
      </div>
      <div class="curriculum-summary-block">
        <span class="info-label">年級重點</span>
        <p>${escapeHTML(info.focus || '')}</p>
      </div>
      <div class="curriculum-summary-block">
        <span class="info-label">學習里程碑</span>
        <ul class="curriculum-milestones">
          ${(info.milestones || []).map(item => `<li>${escapeHTML(item)}</li>`).join('')}
        </ul>
      </div>
    `;

    els.domainStrip.innerHTML = DOMAINS.map(domain => `
      <div class="domain-pill">
        <span class="domain-short">${escapeHTML(domain.short || '')}</span>
        <div><strong>${escapeHTML(domain.name)}</strong><small>${escapeHTML(domain.desc)}</small></div>
      </div>
    `).join('');

    els.unitGrid.innerHTML = units.map(unit => `
      <article class="unit-card">
        <div class="unit-card-top">
          <span class="unit-badge">${escapeHTML(unit.unitLabel || '')}</span>
          <span class="domain-tag">${escapeHTML(unit.domain || '')}</span>
        </div>
        <h3>${escapeHTML(unit.title)}</h3>
        <p class="unit-theme">${escapeHTML(unit.theme || '')} · ${escapeHTML(unit.genre || '')}</p>
        <p class="unit-focus">學習重點：${escapeHTML(unit.focus || '')}</p>
        <div class="unit-meta">
          <span>${unit.targetChars?.length || 5} 個生字</span>
          <span>約 ${unit.minutes || 1} 分鐘</span>
          <span>${unit.charCount || 0} 字</span>
        </div>
        <div class="unit-actions">
          <button class="btn btn-primary btn-small" type="button" data-unit-article="${unit.id}">閱讀文章</button>
          <button class="btn btn-quiet btn-small" type="button" data-unit-char="${unit.targetChars?.[0] || ''}">練生字</button>
        </div>
      </article>
    `).join('');

    if (els.curriculumSourceList) {
      els.curriculumSourceList.innerHTML = SOURCES.map(source => `
        <li><a href="${escapeHTML(source.url)}" target="_blank" rel="noreferrer">${escapeHTML(source.name)}</a></li>
      `).join('');
    }
  }

  /* ---------------------------------------------------------
     home
     --------------------------------------------------------- */
  function renderHome() {
    if (!state.homeChar || state.homeChar.grade !== state.grade) {
      state.homeChar = pickHomeChar(state.grade);
    }
    if (!state.homeArticle || state.homeArticle.grade !== state.grade) {
      state.homeArticle = recommendArticle(state.grade, { semester: 0 });
    }
    const char = state.homeChar;
    const article = state.homeArticle;
    if (!char || !article) return;

    const heroCharCount = $('#hero-char-count');
    const heroArticleCount = $('#hero-article-count');
    const heroUnitCount = $('#hero-unit-count');
    if (heroCharCount) heroCharCount.textContent = String(DATA.meta.characterCount);
    if (heroArticleCount) heroArticleCount.textContent = String(DATA.meta.articleCount);
    if (heroUnitCount) heroUnitCount.textContent = String(DATA.meta.unitCount);

    els.homeCharGlyph.textContent = char.char;
    els.homeCharGrade.textContent = `${gradeLabel(char.grade)} · ${semesterLabel(char.semester)}`;
    els.homeCharWord.textContent = char.words[0] || char.char;
    els.homeCharJyutping.textContent = char.jyutping;
    els.homeCharMeaning.textContent = char.meaning;

    els.homeArticleGrade.textContent = gradeLabel(article.grade);
    els.homeArticleTitle.textContent = article.title;
    els.homeArticleBlurb.textContent = article.blurb;
    els.homeArticleTags.innerHTML = displayTags(article).slice(0, 3).map(tag => `<span class="tag">${escapeHTML(tag)}</span>`).join('');
    const done = progress.articles[article.id];
    els.homeArticleMeta.textContent = `${article.unitLabel || ''} · 約 ${article.minutes} 分鐘 · 3 條問題 · ${article.charCount} 字${done?.completed ? ' · 已完成' : ''}`;
  }

  /* ---------------------------------------------------------
     character library & practice
     --------------------------------------------------------- */
  function renderCharGrid() {
    const query = (els.charSearch?.value || '').trim().toLowerCase();
    let list;
    if (query) {
      list = CHARS.filter(c =>
        c.char.includes(query) ||
        c.words.some(w => w.includes(query)) ||
        c.jyutping.toLowerCase().includes(query)
      );
    } else {
      list = gradeChars(state.grade);
    }

    els.charCount.textContent = practiceCountLabel(list.length);
    els.charPanelHint.textContent = query
      ? `搜尋結果 · 共 ${list.length} 個生字`
      : `${gradeLabel(state.grade)} · 每個年級 20 個生字`;

    if (!list.length) {
      els.charGrid.innerHTML = '<p class="progress-empty" style="grid-column:1/-1;padding:18px 2px">找不到相關生字，試試其他字詞。</p>';
      return;
    }

    if (!state.selectedChar || !list.some(c => c.char === state.selectedChar.char)) {
      state.selectedChar = list[0];
      updatePracticePanel(state.selectedChar);
      resetDrawing();
    }

    els.charGrid.innerHTML = list.map(c => `
      <button class="char-card${c.char === state.selectedChar.char ? ' is-active' : ''}" type="button"
              data-char="${c.char}" aria-label="${c.char}，${c.jyutping}">
        <span class="cc-char">${c.char}</span>
        <span class="cc-jp">${c.jyutping}</span>
        ${query ? `<span class="cc-grade">${gradeLabel(c.grade)}</span>` : ''}
      </button>
    `).join('');
    updateCharGridActive();
    requestAnimationFrame(resizeCanvas);
  }

  function updateCharGridActive() {
    $$('.char-card').forEach(card => {
      card.classList.toggle('is-active', Boolean(state.selectedChar) && card.dataset.char === state.selectedChar.char);
    });
  }

  function selectChar(input, options = {}) {
    const char = typeof input === 'string' ? CHAR_MAP.get(input) : input;
    if (!char) return;
    state.selectedChar = char;
    if (!options.skipSave) {
      progress.lastChar = char.char;
      saveProgress();
    }
    state.guideVisible = true;
    updatePracticePanel(char);
    resetDrawing();
    updateCharGridActive();
    requestAnimationFrame(resizeCanvas);
    if (options.scroll && window.innerWidth < 900) {
      $('.practice-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function updatePracticePanel(char) {
    if (!char) return;
    els.practiceGrade.textContent = gradeLabel(char.grade);
    els.practiceUnit.textContent = `${semesterLabel(char.semester)} · 第${char.unit}單元`;
    els.practiceChar.textContent = char.char;
    const speakButton = $('#speak-char');
    if (speakButton) speakButton.title = `聽讀音：${char.words[0] || char.char}，${char.char}`;
    const alt = char.alt && char.alt[0]
      ? `<span class="alt-reading">另讀 ${char.alt[0].reading}（${char.alt[0].label}）</span>`
      : '';
    els.practiceJyutping.innerHTML = `${char.jyutping}${alt}`;
    els.charMeaning.textContent = char.meaning;
    els.charWords.innerHTML = char.words.map(word =>
      `<button class="word-chip" type="button" data-word="${escapeHTML(word)}" title="聽詞語">${escapeHTML(word)}</button>`
    ).join('');
    const sentence = sentenceForChar(char.char);
    els.charSentence.textContent = sentence ? `「${sentence}」` : '—';
    els.traceGuide.textContent = char.char;
    els.canvas.setAttribute('aria-label', `在田字格上描寫「${char.char}」`);
    els.practicedBadge.hidden = !progress.practiced[char.char];
    const toggle = $('#toggle-guide');
    if (toggle) {
      toggle.textContent = '隱藏範字';
      toggle.setAttribute('aria-pressed', 'true');
    }
    if (els.traceGuide) els.traceGuide.classList.remove('is-hidden');
  }

  /* ---------------------------------------------------------
     tracing canvas
     --------------------------------------------------------- */
  const canvas = els.canvas;
  const ctx = canvas ? canvas.getContext('2d') : null;

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.canvasW = rect.width;
    state.canvasH = rect.height;
    state.canvasDpr = dpr;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    if (els.traceGuide) {
      els.traceGuide.style.fontSize = `${Math.round(rect.width * 0.76)}px`;
    }
    drawStrokes();
  }

  function drawStrokes() {
    if (!canvas || !ctx || !state.canvasW) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(state.canvasDpr, 0, 0, state.canvasDpr, 0, 0);
    const w = state.canvasW;
    const h = state.canvasH;
    state.strokes.forEach(stroke => {
      if (!stroke.points || !stroke.points.length) return;
      ctx.beginPath();
      ctx.lineWidth = stroke.size;
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        ctx.arc(p.x * w, p.y * h, stroke.size / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      stroke.points.forEach((point, index) => {
        const x = point.x * w;
        const y = point.y * h;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  }

  function resetDrawing() {
    state.strokes = [];
    state.currentStroke = null;
    drawStrokes();
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function strokePixelLength(stroke) {
    if (!stroke || stroke.points.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < stroke.points.length; i += 1) {
      const dx = (stroke.points[i].x - stroke.points[i - 1].x) * state.canvasW;
      const dy = (stroke.points[i].y - stroke.points[i - 1].y) * state.canvasH;
      total += Math.sqrt(dx * dx + dy * dy);
    }
    return total;
  }

  function finishStroke() {
    if (!state.currentStroke) return;
    const stroke = state.currentStroke;
    state.currentStroke = null;
    drawStrokes();
    if (strokePixelLength(stroke) > 5 && state.selectedChar) {
      markPracticed(state.selectedChar.char);
    }
  }

  if (canvas) {
    canvas.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      }
      const point = pointerPosition(event);
      state.currentStroke = {
        color: state.penColor,
        size: state.penSize,
        points: [point],
      };
      state.strokes.push(state.currentStroke);
      drawStrokes();
    });

    canvas.addEventListener('pointermove', event => {
      if (!state.currentStroke) return;
      event.preventDefault();
      const point = pointerPosition(event);
      const points = state.currentStroke.points;
      const last = points[points.length - 1];
      const dx = (point.x - last.x) * state.canvasW;
      const dy = (point.y - last.y) * state.canvasH;
      if (Math.sqrt(dx * dx + dy * dy) < 1.2) return;
      points.push(point);
      drawStrokes();
    });

    const end = event => {
      if (!state.currentStroke) return;
      event.preventDefault();
      finishStroke();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', event => {
      if (state.currentStroke && event.buttons === 0) finishStroke();
    });
  }

  /* ---------------------------------------------------------
     article reading
     --------------------------------------------------------- */
  function renderArticleBody(article) {
    const targets = new Set(article.targetChars);
    els.articleBody.innerHTML = '';
    state.sentenceTexts = [];
    state.sentenceEls = [];

    article.paragraphs.forEach(paragraph => {
      const p = document.createElement('p');
      const lines = String(paragraph).split('\n');
      lines.forEach((line, lineIndex) => {
        splitSentences(line).forEach(sentence => {
          const span = document.createElement('span');
          span.className = 'sentence';
          const html = Array.from(sentence).map(ch => (
            targets.has(ch)
              ? `<button class="key-char" type="button" data-char="${ch}" aria-label="生字 ${ch}，點擊聽粵音">${ch}</button>`
              : escapeHTML(ch)
          )).join('');
          span.innerHTML = html;
          p.appendChild(span);
          state.sentenceTexts.push(sentence);
          state.sentenceEls.push(span);
        });
        if (lineIndex < lines.length - 1) p.appendChild(document.createElement('br'));
      });
      els.articleBody.appendChild(p);
    });
  }

  function renderQuiz(article) {
    state.quizAnswers = {};
    state.quizScore = 0;
    els.quizResult.hidden = true;
    els.quizResult.innerHTML = '';
    els.quizProgress.textContent = `0 / ${article.questions.length}`;
    els.quizList.innerHTML = article.questions.map((question, qIndex) => `
      <div class="question" data-question="${qIndex}">
        <div class="question-title"><span class="question-no">${qIndex + 1}</span><span>${escapeHTML(question.q)}</span></div>
        <div class="options">
          ${question.options.map((option, oIndex) => `
            <button class="option" type="button" data-q="${qIndex}" data-opt="${oIndex}">
              <span class="opt-mark">${'ABC'[oIndex]}</span><span>${escapeHTML(option)}</span>
            </button>
          `).join('')}
        </div>
        <p class="explanation" hidden>${escapeHTML(question.explain)}</p>
      </div>
    `).join('');
  }

  function renderKeyChars(article) {
    const targetChars = article.targetChars || [];
    els.articleKeyChars.innerHTML = targetChars.map(ch => {
      const data = CHAR_MAP.get(ch);
      return `<button class="key-char-chip" type="button" data-char="${ch}" aria-label="生字 ${ch}，${data ? data.jyutping : ''}，點擊看解釋">
        <span class="kc-top"><b>${ch}</b><small>${data ? data.jyutping : ''}</small></span>
        <em>${data ? escapeHTML(data.meaning) : ''}</em>
      </button>`;
    }).join('');
  }

  function renderUnitPractice(article) {
    if (!els.unitPracticeCard) return;
    const exercises = article.unitExercises || [];
    if (!exercises.length) {
      els.unitPracticeCard.hidden = true;
      els.unitPracticeBody.innerHTML = '';
      return;
    }
    els.unitPracticeCard.hidden = false;
    state.unitPractice = { articleId: article.id, answers: {}, total: exercises.length };
    if (els.unitPracticeProgress) els.unitPracticeProgress.textContent = `0 / ${exercises.length}`;
    if (els.unitPracticeIntro) els.unitPracticeIntro.textContent = '做完選擇題，即刻對答案。';
    els.unitPracticeBody.innerHTML = exercises.map((item, qIndex) => `
      <div class="unit-question" data-unit-q="${qIndex}">
        <p><b>${qIndex + 1}.</b> ${escapeHTML(item.q)}</p>
        <div class="unit-options">
          ${item.options.map((option, oIndex) => `
            <button class="option unit-option" type="button" data-unit-opt="${oIndex}">
              <span class="opt-mark">${'ABCD'[oIndex]}</span><span>${escapeHTML(option)}</span>
            </button>
          `).join('')}
        </div>
        <p class="explanation" hidden>${escapeHTML(item.explain || '')}</p>
      </div>
    `).join('');
  }

  function answerUnitQuestion(qIndex, oIndex) {
    const article = state.selectedArticle;
    const item = article?.unitExercises?.[qIndex];
    if (!item || state.unitPractice.answers[qIndex] !== undefined) return;
    state.unitPractice.answers[qIndex] = oIndex;
    const card = $(`.unit-question[data-unit-q="${qIndex}"]`);
    if (!card) return;
    $$('.unit-option', card).forEach((button, index) => {
      button.disabled = true;
      if (index === item.answer) button.classList.add('is-correct');
      if (index === oIndex && oIndex !== item.answer) button.classList.add('is-wrong');
    });
    const explanation = $('.explanation', card);
    if (explanation) explanation.hidden = false;
    const answered = Object.keys(state.unitPractice.answers).length;
    if (els.unitPracticeProgress) els.unitPracticeProgress.textContent = `${answered} / ${state.unitPractice.total}`;
    if (answered === state.unitPractice.total) {
      const score = article.unitExercises.reduce((sum, exercise, index) => (
        sum + (state.unitPractice.answers[index] === exercise.answer ? 1 : 0)
      ), 0);
      if (els.unitPracticeIntro) els.unitPracticeIntro.textContent = `全部完成：答對 ${score} / ${state.unitPractice.total} 題。`;
    }
  }

  function renderVocab(article) {
    if (!els.articleVocab) return;
    els.articleVocab.innerHTML = (article.vocab || []).map(item => `
      <div class="vocab-card">
        <div class="vocab-top">
          <strong>${escapeHTML(item.word)}</strong>
          <button class="vocab-speak" type="button" data-word="${escapeHTML(item.word)}" aria-label="聽${escapeHTML(item.word)}的粵音" title="聽粵音">${ICON_SPEAKER}</button>
        </div>
        <span class="jyutping">${escapeHTML(item.jyutping || '')}</span>
        <p>${escapeHTML(item.meaning || '')}</p>
      </div>
    `).join('');
  }

  function renderLanguageTask(article) {
    const task = article.languageTask;
    if (!task || !els.languageTaskQuestion) return;
    state.languageAnswer = null;
    els.languageTaskType.textContent = task.type || '語文任務';
    els.languageTaskQuestion.textContent = task.question || '';
    els.languageTaskFeedback.hidden = true;
    els.languageTaskFeedback.textContent = task.explain || '';
    els.languageTaskOptions.innerHTML = (task.options || []).map((option, index) => `
      <button class="lt-option" type="button" data-lt-opt="${index}">
        <span class="opt-mark">${'ABC'[index]}</span><span>${escapeHTML(option)}</span>
      </button>
    `).join('');
  }

  function renderPrompt(article) {
    if (!els.promptDraft) return;
    state.promptArticleId = article.id;
    els.promptType.textContent = article.prompt?.type || '說一說';
    els.promptText.textContent = article.prompt?.text || '';
    let saved = '';
    try { saved = localStorage.getItem(promptKey(article.id)) || ''; } catch (err) { /* ignore */ }
    els.promptDraft.value = saved;
    els.promptDraft.placeholder = article.prompt?.type === '寫一寫'
      ? '在這裏寫下你的想法…'
      : '可以先寫下關鍵詞或筆記，再試着說出來…';
    els.promptStatus.textContent = saved ? '已儲存' : '';
  }

  function savePromptDraft(silent = false) {
    if (!state.promptArticleId || !els.promptDraft) return;
    const value = els.promptDraft.value;
    try {
      if (value.trim()) {
        localStorage.setItem(promptKey(state.promptArticleId), value);
        els.promptStatus.textContent = '已儲存';
      } else {
        localStorage.removeItem(promptKey(state.promptArticleId));
        els.promptStatus.textContent = '';
      }
      if (!silent) showToast('已儲存你的想法。');
    } catch (err) {
      if (!silent) showToast('未能儲存，請檢查瀏覽器設定。');
    }
  }

  function answerLanguageTask(index) {
    const article = state.selectedArticle;
    const task = article?.languageTask;
    if (!task || state.languageAnswer !== null) return;
    state.languageAnswer = index;
    const correct = Number(task.answer);
    els.languageTaskOptions.querySelectorAll('.lt-option').forEach((button, buttonIndex) => {
      button.disabled = true;
      if (buttonIndex === correct) button.classList.add('is-correct');
      if (buttonIndex === index && index !== correct) button.classList.add('is-wrong');
    });
    els.languageTaskFeedback.hidden = false;
    if (index === correct) showToast('答對了！');
  }

  function renderShelf(article) {
    const list = ARTICLES.filter(a => a.grade === article.grade && (!state.semester || a.semester === state.semester));
    els.shelfNote.textContent = `${gradeLabel(article.grade)} · ${state.semester ? semesterLabel(state.semester) + ' · ' : ''}${list.length} 篇`;
    els.articleShelf.innerHTML = list.map(item => {
      const done = progress.articles[item.id];
      const isCurrent = item.id === article.id;
      return `<button class="shelf-card${isCurrent ? ' is-current' : ''}" type="button" data-article="${item.id}">
        <div class="shelf-card-top">
          <span class="unit-badge">${escapeHTML(item.unitLabel || '')}</span>
          ${done?.completed
            ? `<span class="shelf-state">${done.bestScore}/${done.total}</span>`
            : '<span class="shelf-state unread">未讀</span>'}
        </div>
        <h4>${escapeHTML(item.title)}</h4>
        <p>${escapeHTML(item.blurb)}</p>
      </button>`;
    }).join('');
  }

  function loadArticle(article, options = {}) {
    if (!article) return;
    if (state.promptArticleId && els.promptDraft) savePromptDraft(true);
    state.selectedArticle = article;
    progress.lastArticle = article.id;
    saveProgress();
    stopReading();

    els.articleGrade.textContent = gradeLabel(article.grade);
    els.articleUnit.textContent = article.unitLabel || unitLabel(article);
    els.articleTags.innerHTML = displayTags(article).map(tag => `<span class="tag">${escapeHTML(tag)}</span>`).join('');
    els.articleLength.textContent = `約 ${article.minutes} 分鐘 · ${article.charCount} 字`;
    const done = progress.articles[article.id];
    els.articleDone.hidden = !done?.completed;
    if (done?.completed) {
      els.articleDone.textContent = `已完成 · 最佳 ${done.bestScore}/${done.total}`;
    }
    els.articleTitle.textContent = article.title;
    els.articleBlurb.textContent = article.blurb;

    renderArticleBody(article);
    renderVocab(article);
    renderKeyChars(article);
    const keyFooter = els.articleKeyChars?.closest('.article-footer');
    if (keyFooter) keyFooter.hidden = !(article.targetChars && article.targetChars.length);
    renderUnitPractice(article);
    renderLanguageTask(article);
    renderPrompt(article);
    renderQuiz(article);
    renderShelf(article);

    if (options.scroll && !options.silent) {
      $('.article-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function answerQuestion(qIndex, oIndex) {
    const article = state.selectedArticle;
    if (!article || state.quizAnswers[qIndex] !== undefined) return;
    const question = article.questions[qIndex];
    if (!question) return;
    state.quizAnswers[qIndex] = oIndex;

    const card = $(`.question[data-question="${qIndex}"]`);
    if (card) {
      $$('.option', card).forEach((button, index) => {
        button.disabled = true;
        if (index === question.answer) button.classList.add('is-correct');
        if (index === oIndex && oIndex !== question.answer) button.classList.add('is-wrong');
      });
      const explanation = $('.explanation', card);
      if (explanation) explanation.hidden = false;
    }

    const answered = Object.keys(state.quizAnswers).length;
    els.quizProgress.textContent = `${answered} / ${article.questions.length}`;

    if (answered === article.questions.length) {
      finishQuiz(article);
    }
  }

  function finishQuiz(article) {
    const total = article.questions.length;
    const score = article.questions.reduce((sum, question, index) => (
      sum + (state.quizAnswers[index] === question.answer ? 1 : 0)
    ), 0);
    state.quizScore = score;
    recordArticle(article, score, total);

    const stars = '★'.repeat(score) + '☆'.repeat(total - score);
    const messages = [
      { title: '不要緊，萬事起頭難。', note: '先聽一次全文，再慢慢讀一遍，然後再試。' },
      { title: '已經明白一部分了。', note: '再讀一次文章，留意答錯的地方。' },
      { title: '讀得不錯！', note: '只差一點點，再讀一次就可以全對。' },
      { title: '讀得非常仔細！', note: '全部答對，繼續保持這份細心。' },
    ];
    const message = score === total ? messages[3] : messages[Math.min(score, 2)];
    els.quizResult.hidden = false;
    els.quizResult.innerHTML = `
      <div class="result-stars" aria-label="答對 ${score} 題，共 ${total} 題">${stars}</div>
      <strong>${message.title}</strong>
      <small>答對 ${score} / ${total} 題。${message.note}</small>
    `;
    const done = progress.articles[article.id];
    els.articleDone.hidden = false;
    els.articleDone.textContent = `已完成 · 最佳 ${done.bestScore}/${done.total}`;
    renderShelf(article);
    updateProgressUI();
  }

  /* ---------------------------------------------------------
     read-aloud
     --------------------------------------------------------- */
  function setReadAloud(active) {
    if (!els.readAloud) return;
    els.readAloud.innerHTML = active
      ? `${ICON_STOP} 停止朗讀`
      : `${ICON_SPEAKER} 聽全文`;
    els.readAloud.classList.toggle('is-reading', active);
    els.readAloudHint.textContent = active
      ? '朗讀中…點一下可停止。'
      : '點文章中的生字，也可以聽粵音。';
  }

  function startReading() {
    if (!state.sentenceTexts.length) return;
    stopReading();
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    state.reading = { index: 0, active: true };
    setReadAloud(true);
    speakSentence(0);
  }

  function highlightSentence(index) {
    $$('.sentence.is-speaking').forEach(el => el.classList.remove('is-speaking'));
    state.sentenceEls[index]?.classList.add('is-speaking');
  }

  function speakSentenceTTS(index) {
    if (!state.reading?.active) return;
    const texts = state.sentenceTexts;
    if (index >= texts.length) {
      stopReading(true);
      return;
    }
    if (!isSpeakable(texts[index])) {
      setTimeout(() => speakSentence(index + 1), 0);
      return;
    }
    if (!synth) {
      showToast('語音檔未能播放，請重新整理再試。');
      stopReading();
      return;
    }
    highlightSentence(index);
    const utter = new SpeechSynthesisUtterance(texts[index]);
    utter.lang = 'zh-HK';
    utter.rate = 0.9;
    utter.pitch = 1;
    utter.volume = 1;
    const voice = pickVoice();
    if (voice) utter.voice = voice;
    utter.onend = () => {
      if (state.reading?.active) {
        setTimeout(() => speakSentence(index + 1), 120);
      }
    };
    utter.onerror = event => {
      if (event.error === 'canceled' || event.error === 'interrupted') return;
      showToast('朗讀中斷，請再試一次。');
      stopReading();
    };
    state.reading.utterance = utter;
    try { synth.speak(utter); } catch (err) { stopReading(); }
  }

  function speakSentence(index) {
    if (!state.reading?.active) return;
    const texts = state.sentenceTexts;
    if (index >= texts.length) {
      stopReading(true);
      return;
    }
    if (!isSpeakable(texts[index])) {
      setTimeout(() => speakSentence(index + 1), 0);
      return;
    }
    highlightSentence(index);
    const article = state.selectedArticle;
    if (article && playAudio(sentenceAudioPath(article.id, index), {
      onend: () => {
        if (!state.reading?.active) return;
        setTimeout(() => speakSentence(index + 1), 140);
      },
      onerror: () => speakSentenceTTS(index),
    })) return;
    speakSentenceTTS(index);
  }

  function stopReading(completed = false) {
    if (state.reading) state.reading.active = false;
    if (synth) {
      try { synth.cancel(); } catch (err) { /* ignore */ }
    }
    stopAudio();
    $$('.sentence.is-speaking').forEach(el => el.classList.remove('is-speaking'));
    state.reading = null;
    setReadAloud(false);
    if (completed) showToast('朗讀完成，試試回答問題。');
  }

  /* ---------------------------------------------------------
     drawer
     --------------------------------------------------------- */
  function openDrawer(char, options = {}) {
    const data = CHAR_MAP.get(char);
    if (!data) return;
    state.drawerChar = data;
    state.drawerSentence = options.sentence || sentenceForChar(char);

    els.drawerGrade.textContent = gradeLabel(data.grade);
    els.drawerChar.textContent = data.char;
    const alt = data.alt && data.alt[0]
      ? `<span class="alt-reading">另讀 ${data.alt[0].reading}（${data.alt[0].label}）</span>`
      : '';
    els.drawerJyutping.innerHTML = `${data.jyutping}${alt}`;
    els.drawerMeaning.textContent = data.meaning;
    els.drawerWords.innerHTML = data.words.map(word =>
      `<button class="word-chip" type="button" data-word="${escapeHTML(word)}" title="聽詞語">${escapeHTML(word)}</button>`
    ).join('');
    els.drawerSentence.textContent = state.drawerSentence ? `「${state.drawerSentence}」` : '—';
    const drawerSpeak = $('#drawer-speak');
    if (drawerSpeak) drawerSpeak.title = `聽讀音：${data.words[0] || data.char}，${data.char}`;

    els.drawer.classList.add('is-open');
    els.drawer.setAttribute('aria-hidden', 'false');
    els.drawerBackdrop.hidden = false;
    syncBodyScroll();
    if (options.speak !== false) speakChar(data.char);
    setTimeout(() => $('#drawer-close')?.focus({ preventScroll: true }), 80);
  }

  function closeDrawer() {
    if (!els.drawer) return;
    els.drawer.classList.remove('is-open');
    els.drawer.setAttribute('aria-hidden', 'true');
    if (els.drawerBackdrop) els.drawerBackdrop.hidden = true;
    state.drawerChar = null;
    syncBodyScroll();
  }

  /* ---------------------------------------------------------
     modals
     --------------------------------------------------------- */
  function anyModalOpen() {
    return $$('.modal').some(modal => !modal.hidden);
  }

  function syncBodyScroll() {
    const drawerOpen = els.drawer?.classList.contains('is-open');
    document.body.classList.toggle('no-scroll', Boolean(drawerOpen) || anyModalOpen());
  }

  function openModal(modal) {
    if (!modal) return;
    modal.hidden = false;
    syncBodyScroll();
    setTimeout(() => $('.modal-close', modal)?.focus({ preventScroll: true }), 80);
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.hidden = true;
    syncBodyScroll();
    if (modal.id === 'stroke-modal') cleanupStrokeWriter();
  }

  function cleanupStrokeWriter() {
    state.strokeWriter = null;
    state.strokeChar = null;
    if (els.strokeTarget) els.strokeTarget.innerHTML = '';
  }

  function openStrokeModal() {
    const char = state.selectedChar;
    if (!char) return;
    if (!window.HanziWriter) {
      showToast('筆順資料未能載入，請重新整理再試。');
      return;
    }
    closeDrawer();
    state.strokeChar = char.char;
    els.strokeChar.textContent = char.char;
    els.strokeJyutping.textContent = char.jyutping;
    els.strokeNote.textContent = '正在載入筆順…';
    els.strokeTarget.innerHTML = '';
    openModal(els.strokeModal);

    try {
      const targetWidth = Math.max(180, Math.min(300, Math.round(els.strokeTarget.getBoundingClientRect().width || 300)));
      state.strokeWriter = window.HanziWriter.create(els.strokeTarget, char.char, {
        width: targetWidth,
        height: targetWidth,
        padding: 22,
        showOutline: true,
        outlineColor: '#e7d8c7',
        strokeColor: '#b23a34',
        radicalColor: '#b23a34',
        strokeAnimationSpeed: 0.9,
        delayBetweenStrokes: 220,
        charDataLoader: (character, onComplete, onError) => {
          fetch(`assets/strokes/${encodeURIComponent(character)}.json`)
            .then(response => {
              if (!response.ok) throw new Error('no stroke data');
              return response.json();
            })
            .then(onComplete)
            .catch(onError);
        },
      });
      els.strokeNote.textContent = '跟住動畫，一筆一筆寫。';
      setTimeout(() => {
        if (state.strokeWriter) state.strokeWriter.animateCharacter();
      }, 350);
    } catch (err) {
      els.strokeNote.textContent = '這個字暫時沒有筆順資料。';
    }
  }

  function replayStrokes() {
    if (!state.strokeWriter) return;
    state.strokeWriter.animateCharacter();
  }

  function renderProgressModal() {
    const practiced = CHARS.filter(c => progress.practiced[c.char])
      .sort((a, b) => a.grade - b.grade || a.char.localeCompare(b.char, 'zh-Hant'));
    const completed = ARTICLES.filter(a => progress.articles[a.id]?.completed)
      .sort((a, b) => a.grade - b.grade);
    const avg = completed.length
      ? Math.round(completed.reduce((sum, a) => sum + progress.articles[a.id].bestScore / progress.articles[a.id].total, 0) / completed.length * 100)
      : null;

    els.progressSummary.innerHTML = `
      <span class="progress-chip"><strong>${practiced.length}</strong> 已練生字</span>
      <span class="progress-chip"><strong>${completed.length}</strong> 完成文章</span>
      <span class="progress-chip"><strong>${avg === null ? '—' : `${avg}%`}</strong> 閱讀平均分</span>
    `;

    els.progressCharList.innerHTML = practiced.length
      ? practiced.map(c => `<button class="progress-char" type="button" data-progress-char="${c.char}" title="再練${c.char}">
          <b>${c.char}</b><small>${c.jyutping}</small>
        </button>`).join('')
      : '<p class="progress-empty">還未開始練習。去「生字描紅」寫第一個字吧。</p>';

    els.progressArticleList.innerHTML = completed.length
      ? completed.map(a => {
          const record = progress.articles[a.id];
          return `<button class="progress-article" type="button" data-progress-article="${a.id}">
            <span>${escapeHTML(a.title)}</span>
            <small>${gradeLabel(a.grade)} · ${record.bestScore}/${record.total}</small>
          </button>`;
        }).join('')
      : '<p class="progress-empty">還未完成文章。去「閱讀理解」讀一篇吧。</p>';
  }

  function openProgressModal() {
    closeDrawer();
    renderProgressModal();
    openModal(els.progressModal);
  }

  function resetProgress() {
    if (!window.confirm('確定要清除所有學習記錄嗎？此動作不能復原。')) return;
    progress = defaultProgress();
    progress.grade = state.grade;
    progress.semester = state.semester;
    saveProgress();
    try {
      Object.keys(localStorage)
        .filter(key => key.startsWith('zili-prompt-'))
        .forEach(key => localStorage.removeItem(key));
    } catch (err) { /* ignore */ }
    if (els.promptDraft) els.promptDraft.value = '';
    state.promptArticleId = null;
    updateProgressUI();
    renderProgressModal();
    renderHome();
    if (state.selectedArticle) loadArticle(state.selectedArticle, { silent: true });
    closeModal(els.progressModal);
    showToast('學習記錄已清除。');
  }

  /* ---------------------------------------------------------
     article navigation
     --------------------------------------------------------- */
  function pickAnotherArticle() {
    const current = state.selectedArticle;
    const next = current
      ? recommendArticle(state.grade, { excludeId: current.id, random: true })
      : recommendArticle(state.grade, { random: true });
    if (!next) return;
    loadArticle(next);
    showToast(`已按 ${gradeLabel(state.grade)} 程度配對：〈${next.title}〉`);
  }

  function setSemester(value) {
    const semester = [0, 1, 2].includes(Number(value)) ? Number(value) : 0;
    state.semester = semester;
    progress.semester = semester;
    saveProgress();
    renderSemesterTabs();
    const current = state.selectedArticle;
    if (current && current.grade === state.grade && (!semester || current.semester === semester)) {
      renderShelf(current);
    } else {
      const next = recommendArticle(state.grade, { semester });
      if (next) loadArticle(next, { silent: true });
    }
    showToast(`已顯示${semester ? semesterLabel(semester) : '全學年'}文章`);
  }

  /* ---------------------------------------------------------
     init render
     --------------------------------------------------------- */
  function init() {
    if (![0, 1, 2].includes(Number(progress.semester))) progress.semester = 0;
    state.semester = Number(progress.semester);
    renderGradeTabs();

    state.homeChar = pickHomeChar(state.grade);
    state.homeArticle = recommendArticle(state.grade, { semester: 0 });

    let initialChar = CHAR_MAP.get(progress.lastChar);
    if (!initialChar || initialChar.grade !== state.grade) initialChar = firstCharOfGrade(state.grade);
    state.selectedChar = initialChar;
    if (progress.lastChar !== initialChar.char) {
      progress.lastChar = initialChar.char;
      saveProgress();
    }

    let initialArticle = ARTICLE_MAP.get(progress.lastArticle);
    if (!initialArticle || initialArticle.grade !== state.grade || (state.semester && initialArticle.semester !== state.semester)) {
      initialArticle = recommendArticle(state.grade, { semester: state.semester });
    }
    state.selectedArticle = initialArticle;

    renderHome();
    renderCharGrid();
    updatePracticePanel(state.selectedChar);
    resetDrawing();
    loadArticle(state.selectedArticle, { silent: true });
    renderCurriculum();
    renderStudy();
    updateProgressUI();

    const hash = location.hash.replace('#', '');
    setView(['home', 'write', 'read', 'curriculum', 'study'].includes(hash) ? hash : 'home', { initial: true });

    requestAnimationFrame(() => {
      resizeCanvas();
    });
  }

  /* ---------------------------------------------------------
     events
     --------------------------------------------------------- */
  document.addEventListener('click', event => {
    const nav = event.target.closest('[data-nav]');
    if (nav) {
      event.preventDefault();
      setView(nav.dataset.nav);
      return;
    }

    const go = event.target.closest('[data-go]');
    if (go) {
      event.preventDefault();
      setView(go.dataset.go);
      return;
    }

    const open = event.target.closest('[data-open]');
    if (open) {
      event.preventDefault();
      if (open.dataset.open === 'progress') openProgressModal();
      return;
    }

    const grade = event.target.closest('.grade-tab');
    if (grade) {
      setGrade(Number(grade.dataset.grade));
      return;
    }

    const semester = event.target.closest('.semester-tab');
    if (semester) {
      setSemester(Number(semester.dataset.semester));
      return;
    }

    const charCard = event.target.closest('.char-card');
    if (charCard) {
      selectChar(charCard.dataset.char, { scroll: true });
      speakChar(charCard.dataset.char);
      return;
    }

    const unitArticle = event.target.closest('[data-unit-article]');
    if (unitArticle) {
      const article = ARTICLE_MAP.get(unitArticle.dataset.unitArticle);
      if (article) {
        loadArticle(article);
        setView('read');
      }
      return;
    }

    const unitChar = event.target.closest('[data-unit-char]');
    if (unitChar) {
      const char = CHAR_MAP.get(unitChar.dataset.unitChar);
      if (char) {
        if (char.grade !== state.grade) setGrade(char.grade);
        selectChar(char);
        setView('write');
      }
      return;
    }

    const ltOption = event.target.closest('.lt-option');
    if (ltOption) {
      answerLanguageTask(Number(ltOption.dataset.ltOpt));
      return;
    }

    const keyChar = event.target.closest('.key-char');
    if (keyChar) {
      const sentence = keyChar.closest('.sentence')?.textContent?.trim() || '';
      openDrawer(keyChar.dataset.char, { sentence });
      return;
    }

    const keyChip = event.target.closest('.key-char-chip');
    if (keyChip) {
      openDrawer(keyChip.dataset.char);
      return;
    }

    const word = event.target.closest('[data-word]');
    if (word) {
      speakWord(word.dataset.word);
      return;
    }

    const shelf = event.target.closest('.shelf-card');
    if (shelf) {
      const article = ARTICLE_MAP.get(shelf.dataset.article);
      if (article) {
        loadArticle(article, { scroll: true });
        showToast(`已載入〈${article.title}〉`);
      }
      return;
    }

    const option = event.target.closest('.option');
    if (option) {
      answerQuestion(Number(option.dataset.q), Number(option.dataset.opt));
      return;
    }

    const progressChar = event.target.closest('[data-progress-char]');
    if (progressChar) {
      const char = CHAR_MAP.get(progressChar.dataset.progressChar);
      if (char) {
        closeModal(els.progressModal);
        if (char.grade !== state.grade) setGrade(char.grade);
        selectChar(char);
        setView('write');
      }
      return;
    }

    const progressArticle = event.target.closest('[data-progress-article]');
    if (progressArticle) {
      const article = ARTICLE_MAP.get(progressArticle.dataset.progressArticle);
      if (article) {
        closeModal(els.progressModal);
        if (article.grade !== state.grade) setGrade(article.grade);
        loadArticle(article);
        setView('read');
      }
      return;
    }

    const close = event.target.closest('[data-close-modal]');
    if (close) {
      closeModal($(`#${close.dataset.closeModal}-modal`));
      return;
    }
  });

  els.charSearch?.addEventListener('input', debounce(() => renderCharGrid(), 140));

  $('#home-char-write')?.addEventListener('click', () => {
    if (state.homeChar) selectChar(state.homeChar);
    setView('write');
  });
  $('#home-char-speak')?.addEventListener('click', () => {
    if (state.homeChar) speakChar(state.homeChar.char);
  });
  $('#home-article-read')?.addEventListener('click', () => {
    if (state.homeArticle) loadArticle(state.homeArticle);
    setView('read');
  });
  $('#home-article-shuffle')?.addEventListener('click', () => {
    const next = recommendArticle(state.grade, { semester: 0, excludeId: state.homeArticle?.id, random: true });
    if (next) {
      state.homeArticle = next;
      renderHome();
      showToast(`換咗一篇：〈${next.title}〉`);
    }
  });

  $('#speak-char')?.addEventListener('click', () => {
    if (state.selectedChar) speakChar(state.selectedChar.char);
  });
  $('#next-char')?.addEventListener('click', () => {
    const list = gradeChars(state.grade);
    const index = list.findIndex(c => c.char === state.selectedChar?.char);
    const next = list[(index + 1) % list.length];
    if (next) selectChar(next, { scroll: true });
  });
  $('#open-strokes')?.addEventListener('click', openStrokeModal);
  $('#play-strokes')?.addEventListener('click', replayStrokes);

  $('#undo-stroke')?.addEventListener('click', () => {
    state.strokes.pop();
    state.currentStroke = null;
    drawStrokes();
  });
  $('#clear-strokes')?.addEventListener('click', () => {
    resetDrawing();
    showToast('已清除，可以再試。');
  });
  $('#toggle-guide')?.addEventListener('click', () => {
    state.guideVisible = !state.guideVisible;
    els.traceGuide.classList.toggle('is-hidden', !state.guideVisible);
    const button = $('#toggle-guide');
    button.textContent = state.guideVisible ? '隱藏範字' : '顯示範字';
    button.setAttribute('aria-pressed', String(state.guideVisible));
  });

  document.addEventListener('click', event => {
    const color = event.target.closest('.color-dot');
    if (color) {
      state.penColor = color.dataset.color;
      $$('.color-dot').forEach(dot => dot.classList.toggle('is-active', dot === color));
    }
    const size = event.target.closest('.size-dot');
    if (size) {
      state.penSize = Number(size.dataset.size);
      $$('.size-dot').forEach(dot => dot.classList.toggle('is-active', dot === size));
    }
  });

  $('#save-prompt')?.addEventListener('click', () => savePromptDraft(false));
  els.promptDraft?.addEventListener('input', debounce(() => savePromptDraft(true), 450));

  $('#auto-article')?.addEventListener('click', pickAnotherArticle);
  $('#shuffle-article')?.addEventListener('click', pickAnotherArticle);
  $('#next-article')?.addEventListener('click', pickAnotherArticle);
  $('#retry-quiz')?.addEventListener('click', () => {
    if (state.selectedArticle) {
      renderQuiz(state.selectedArticle);
      showToast('已重置題目，再試一次。');
    }
  });
  $('#read-aloud')?.addEventListener('click', () => {
    if (state.reading?.active) stopReading();
    else startReading();
  });

  $('#drawer-close')?.addEventListener('click', closeDrawer);
  els.drawerBackdrop?.addEventListener('click', closeDrawer);
  $('#drawer-speak')?.addEventListener('click', () => {
    if (state.drawerChar) speakChar(state.drawerChar.char);
  });
  $('#drawer-practice')?.addEventListener('click', () => {
    const char = state.drawerChar;
    if (!char) return;
    closeDrawer();
    if (char.grade !== state.grade) setGrade(char.grade);
    selectChar(char);
    setView('write');
  });

  $('#reset-progress')?.addEventListener('click', resetProgress);
  $('#sound-toggle')?.addEventListener('click', testSpeech);

  /* ---------------------------------------------------------
     my learning events
     --------------------------------------------------------- */
  document.addEventListener('click', event => {
    const studyJump = event.target.closest('[data-study-jump]');
    if (studyJump) {
      event.preventDefault();
      setView('study');
      setStudyTab(studyJump.dataset.studyJump);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const openLesson = event.target.closest('[data-open-textbook-lesson]');
    if (openLesson) {
      event.preventDefault();
      openTextbookLesson(openLesson.dataset.openTextbookLesson, false);
      return;
    }

    const openPractice = event.target.closest('[data-open-textbook-practice]');
    if (openPractice) {
      event.preventDefault();
      openTextbookLesson(openPractice.dataset.openTextbookPractice, true);
      return;
    }

    const traceWord = event.target.closest('[data-trace-word]');
    if (traceWord) {
      event.preventDefault();
      const word = traceWord.dataset.traceWord;
      const item = gradeVocab(2).find(entry => entry.word === word) || { word };
      openWordTrace([item], false);
      return;
    }

    const traceLesson = event.target.closest('[data-trace-lesson]');
    if (traceLesson) {
      event.preventDefault();
      const article = ARTICLE_MAP.get(traceLesson.dataset.traceLesson);
      if (article?.vocab?.length) openWordTrace(article.vocab, true);
      return;
    }

    const traceGrade = event.target.closest('[data-trace-grade]');
    if (traceGrade) {
      event.preventDefault();
      const grade = Number(traceGrade.dataset.traceGrade);
      openWordTrace(gradeVocab(grade), true);
      return;
    }

    const studyPoems = event.target.closest('[data-study-poems]');
    if (studyPoems) {
      event.preventDefault();
      const grade = Number(studyPoems.dataset.studyPoems);
      setProfile(grade === 4 ? 'p4' : 'p2');
      setStudyTab('recite');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (event.target.closest('[data-trace-p2-words]')) {
      event.preventDefault();
      openWordTrace(gradeVocab(2), true);
      return;
    }

    const englishWord = event.target.closest('[data-english-word]');
    if (englishWord) {
      event.preventDefault();
      speakEnglishWord(englishWord.dataset.englishWord);
      return;
    }
    if (event.target.closest('[data-english-again]')) {
      startEnglishSpelling();
      return;
    }
    if (event.target.closest('[data-english-back]')) {
      exitEnglishSpelling();
      return;
    }

    const profile = event.target.closest('[data-profile]');
    if (profile) {
      setProfile(profile.dataset.profile);
      return;
    }

    const studyTab = event.target.closest('[data-study-tab]');
    if (studyTab) {
      setStudyTab(studyTab.dataset.studyTab);
      return;
    }

    const studyGo = event.target.closest('[data-study-go]');
    if (studyGo) {
      setStudyTab(studyGo.dataset.studyGo);
      return;
    }

    const deleteWord = event.target.closest('[data-delete-word]');
    if (deleteWord) {
      event.preventDefault();
      removeWord(deleteWord.dataset.deleteWord);
      return;
    }

    const deletePoem = event.target.closest('[data-delete-poem]');
    if (deletePoem) {
      event.preventDefault();
      removePoem(deletePoem.dataset.deletePoem);
      return;
    }

    const deleteLibraryPoem = event.target.closest('[data-delete-library-poem]');
    if (deleteLibraryPoem) {
      event.preventDefault();
      removePoem(deleteLibraryPoem.dataset.deleteLibraryPoem);
      return;
    }

    const poemDictate = event.target.closest('[data-poem-dictate]');
    if (poemDictate) {
      event.preventDefault();
      startPoemDictation(poemDictate.dataset.poemDictate);
      return;
    }

    const poemTrace = event.target.closest('[data-poem-trace]');
    if (poemTrace) {
      event.preventDefault();
      startPoemTrace(poemTrace.dataset.poemTrace);
      return;
    }

    const poemCard = event.target.closest('[data-poem-card]');
    if (poemCard) {
      openPoem(poemCard.dataset.poemCard);
      return;
    }

    const poemLine = event.target.closest('[data-poem-line]');
    if (poemLine) {
      const index = Number(poemLine.dataset.poemLine);
      if (state.recite?.hidden && !state.recite.revealed.has(index)) {
        state.recite.revealed.add(index);
        renderPoemReader();
      } else {
        playPoemLineAt(index);
      }
      return;
    }

    if (event.target.closest('[data-dictation-again]')) {
      startDictation();
      return;
    }
    if (event.target.closest('[data-dictation-back]')) {
      if (els.dictationSummary) els.dictationSummary.hidden = true;
      setStudyTab('library');
      return;
    }
    if (event.target.closest('[data-poem-dictation-again]')) {
      if (state.poemDictation?.poem?.id) startPoemDictation(state.poemDictation.poem.id);
      return;
    }
    if (event.target.closest('[data-poem-dictation-back]')) {
      exitPoemDictation();
      return;
    }
    if (event.target.closest('[data-practice-again]')) {
      startPractice();
      return;
    }
    if (event.target.closest('[data-practice-back]')) {
      if (els.practiceSummary) els.practiceSummary.hidden = true;
      setStudyTab('library');
      return;
    }

    const practiceOption = event.target.closest('[data-practice-opt]');
    if (practiceOption) {
      answerPractice(Number(practiceOption.dataset.practiceOpt));
      return;
    }

    const unitOption = event.target.closest('[data-unit-opt]');
    if (unitOption) {
      const question = unitOption.closest('[data-unit-q]');
      if (question) answerUnitQuestion(Number(question.dataset.unitQ), Number(unitOption.dataset.unitOpt));
      return;
    }
  });

  els.wordImportForm?.addEventListener('submit', event => {
    event.preventDefault();
    importWords();
  });
  els.poemImportForm?.addEventListener('submit', event => {
    event.preventDefault();
    importPoem();
  });
  els.wordFile?.addEventListener('change', event => {
    readFileIntoTextarea(event.target.files?.[0], els.wordImportText, els.wordImportStatus);
    event.target.value = '';
  });
  els.poemFile?.addEventListener('change', event => {
    readFileIntoTextarea(event.target.files?.[0], els.poemLinesInput, els.poemImportStatus);
    event.target.value = '';
  });
  els.libraryJsonFile?.addEventListener('change', event => {
    importLibraryJson(event.target.files?.[0]);
    event.target.value = '';
  });
  els.dictationSource?.addEventListener('change', updateStudySourceLabels);
  els.practiceSource?.addEventListener('change', updateStudySourceLabels);
  els.dictationStart?.addEventListener('click', startDictation);
  els.dictationPlay?.addEventListener('click', () => {
    const item = state.dictation?.items?.[state.dictation.index];
    if (item) speakWord(item.word, { custom: item.source === 'custom' });
  });
  els.dictationClear?.addEventListener('click', clearDictation);
  els.dictationReveal?.addEventListener('click', revealDictation);
  els.dictationCorrect?.addEventListener('click', () => markDictation(true));
  els.dictationRetry?.addEventListener('click', retryDictation);
  els.practiceStart?.addEventListener('click', startPractice);
  els.practiceNext?.addEventListener('click', nextPractice);
  els.practiceTraceStart?.addEventListener('click', startPracticeTrace);
  els.practiceTracePlay?.addEventListener('click', speakPracticeTraceWord);
  els.practiceTraceGuideBtn?.addEventListener('click', togglePracticeTraceGuide);
  els.practiceTraceClear?.addEventListener('click', clearPracticeTraceStrokes);
  els.practiceTraceNext?.addEventListener('click', nextPracticeTrace);
  els.practiceTraceBack?.addEventListener('click', exitPracticeTrace);
  els.englishSpellingStart?.addEventListener('click', startEnglishSpelling);
  els.englishExit?.addEventListener('click', exitEnglishSpelling);
  els.englishPackSelect?.addEventListener('change', event => {
    state.englishPackId = event.target.value;
    resetEnglishSpelling();
    renderEnglish();
  });
  els.englishParagraphPlay?.addEventListener('click', speakEnglishParagraph);
  els.englishParagraphToggle?.addEventListener('click', toggleEnglishParagraph);
  els.englishSpellingPlay?.addEventListener('click', () => {
    const item = state.english?.words?.[state.english.index];
    if (item) speakEnglishWord(item.id);
  });
  els.englishSpellingCheck?.addEventListener('click', checkEnglishSpelling);
  els.englishSpellingReveal?.addEventListener('click', revealEnglishSpelling);
  els.englishSpellingNext?.addEventListener('click', nextEnglishSpelling);
  els.englishSpellingInput?.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!state.english?.answered) checkEnglishSpelling();
      else nextEnglishSpelling();
    }
  });

  if (els.practiceTraceCanvas) {
    els.practiceTraceCanvas.addEventListener('pointerdown', event => {
      const t = state.practiceTrace;
      if (!t?.words?.length || t.index >= t.words.length) return;
      event.preventDefault();
      els.practiceTraceCanvas.setPointerCapture?.(event.pointerId);
      const point = practiceTracePoint(event);
      t.currentStroke = { points: [point], color: '#2f2720', size: 5 };
      t.strokes.push(t.currentStroke);
      drawPracticeTraceStrokes();
    });
    els.practiceTraceCanvas.addEventListener('pointermove', event => {
      const t = state.practiceTrace;
      if (!t?.currentStroke) return;
      event.preventDefault();
      t.currentStroke.points.push(practiceTracePoint(event));
      drawPracticeTraceStrokes();
    });
    const endStroke = event => {
      if (!state.practiceTrace?.currentStroke) return;
      state.practiceTrace.currentStroke = null;
      try { els.practiceTraceCanvas.releasePointerCapture?.(event.pointerId); } catch (err) { /* ignore */ }
    };
    els.practiceTraceCanvas.addEventListener('pointerup', endStroke);
    els.practiceTraceCanvas.addEventListener('pointercancel', endStroke);
    els.practiceTraceCanvas.addEventListener('pointerleave', endStroke);
  }
  els.poemPlay?.addEventListener('click', playPoemFull);
  els.poemLinesPlay?.addEventListener('click', playPoemLines);
  els.poemReciteToggle?.addEventListener('click', togglePoemRecite);
  els.poemShowAll?.addEventListener('click', showAllPoem);
  els.reciteBack?.addEventListener('click', closePoem);
  els.poemRecord?.addEventListener('click', togglePoemRecording);
  els.poemRecordPlay?.addEventListener('click', playPoemRecording);
  els.poemDictate?.addEventListener('click', () => {
    if (state.recite?.poem?.id) startPoemDictation(state.recite.poem.id);
  });
  els.poemTraceBtn?.addEventListener('click', () => {
    if (state.recite?.poem?.id) startPoemTrace(state.recite.poem.id);
  });
  els.poemTracePlay?.addEventListener('click', playPoemFull);
  els.poemTraceGuideBtn?.addEventListener('click', togglePoemTraceGuide);
  els.poemTraceClear?.addEventListener('click', clearPoemTraceStrokes);
  els.poemTraceBack?.addEventListener('click', exitPoemTrace);

  if (els.poemTraceCanvas) {
    els.poemTraceCanvas.addEventListener('pointerdown', event => {
      const d = state.poemTrace;
      if (!d?.poem) return;
      event.preventDefault();
      els.poemTraceCanvas.setPointerCapture?.(event.pointerId);
      const point = poemTracePoint(event);
      d.currentStroke = { points: [point], color: '#2f2720', size: 5 };
      d.strokes.push(d.currentStroke);
      drawPoemTraceStrokes();
    });
    els.poemTraceCanvas.addEventListener('pointermove', event => {
      const d = state.poemTrace;
      if (!d?.currentStroke) return;
      event.preventDefault();
      d.currentStroke.points.push(poemTracePoint(event));
      drawPoemTraceStrokes();
    });
    const endStroke = event => {
      if (!state.poemTrace?.currentStroke) return;
      state.poemTrace.currentStroke = null;
      try { els.poemTraceCanvas.releasePointerCapture?.(event.pointerId); } catch (err) { /* ignore */ }
    };
    els.poemTraceCanvas.addEventListener('pointerup', endStroke);
    els.poemTraceCanvas.addEventListener('pointercancel', endStroke);
    els.poemTraceCanvas.addEventListener('pointerleave', endStroke);
  }
  els.poemDictationPlay?.addEventListener('click', speakPoemDictationLine);
  els.poemDictationHintBtn?.addEventListener('click', showPoemDictationHint);
  els.poemDictationClear?.addEventListener('click', clearPoemDictationStrokes);
  els.poemDictationReveal?.addEventListener('click', revealPoemDictation);
  els.poemDictationCorrect?.addEventListener('click', () => markPoemDictation(true));
  els.poemDictationRetry?.addEventListener('click', retryPoemDictation);
  els.poemDictationBack?.addEventListener('click', exitPoemDictation);

  if (els.poemDictationCanvas) {
    els.poemDictationCanvas.addEventListener('pointerdown', event => {
      const d = state.poemDictation;
      if (!d?.lines?.length || d.index >= d.lines.length) return;
      event.preventDefault();
      els.poemDictationCanvas.setPointerCapture?.(event.pointerId);
      const point = poemDictationPoint(event);
      d.currentStroke = { points: [point], color: '#2f2720', size: 5 };
      d.strokes.push(d.currentStroke);
      drawPoemDictationStrokes();
    });
    els.poemDictationCanvas.addEventListener('pointermove', event => {
      const d = state.poemDictation;
      if (!d?.currentStroke) return;
      event.preventDefault();
      d.currentStroke.points.push(poemDictationPoint(event));
      drawPoemDictationStrokes();
    });
    const endStroke = event => {
      if (!state.poemDictation?.currentStroke) return;
      state.poemDictation.currentStroke = null;
      try { els.poemDictationCanvas.releasePointerCapture?.(event.pointerId); } catch (err) { /* ignore */ }
    };
    els.poemDictationCanvas.addEventListener('pointerup', endStroke);
    els.poemDictationCanvas.addEventListener('pointercancel', endStroke);
    els.poemDictationCanvas.addEventListener('pointerleave', endStroke);
  }

  /* dictation handwriting pad */
  if (els.dictationCanvas) {
    els.dictationCanvas.addEventListener('pointerdown', event => {
      const session = state.dictation;
      if (!session?.items?.length || session.index >= session.items.length) return;
      event.preventDefault();
      els.dictationCanvas.setPointerCapture?.(event.pointerId);
      const point = dictationPoint(event);
      session.currentStroke = { points: [point], color: '#2f2720', size: 5 };
      session.strokes.push(session.currentStroke);
      drawDictationStrokes();
    });
    els.dictationCanvas.addEventListener('pointermove', event => {
      const session = state.dictation;
      if (!session?.currentStroke) return;
      event.preventDefault();
      session.currentStroke.points.push(dictationPoint(event));
      drawDictationStrokes();
    });
    const endStroke = event => {
      if (!state.dictation?.currentStroke) return;
      state.dictation.currentStroke = null;
      try { els.dictationCanvas.releasePointerCapture?.(event.pointerId); } catch (err) { /* ignore */ }
    };
    els.dictationCanvas.addEventListener('pointerup', endStroke);
    els.dictationCanvas.addEventListener('pointercancel', endStroke);
    els.dictationCanvas.addEventListener('pointerleave', endStroke);
  }

  document.addEventListener('keydown', event => {
    const poemCard = event.target.closest?.('[data-poem-card]');
    if (poemCard && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openPoem(poemCard.dataset.poemCard);
      return;
    }
    if (event.key !== 'Escape') return;
    const openModals = $$('.modal').filter(modal => !modal.hidden);
    if (openModals.length) {
      closeModal(openModals[openModals.length - 1]);
      return;
    }
    if (els.drawer?.classList.contains('is-open')) closeDrawer();
  });

  window.addEventListener('hashchange', () => {
    const hash = location.hash.replace('#', '');
    if (['home', 'write', 'read', 'curriculum', 'study'].includes(hash) && hash !== state.view) setView(hash);
  });

  window.addEventListener('resize', debounce(() => { resizeCanvas(); resizeDictationCanvas(); resizePoemDictationCanvas(); resizePoemTraceCanvas(); resizePracticeTraceCanvas(); }, 120));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (state.promptArticleId) savePromptDraft(true);
      stopReading();
      stopPoemAudio();
      if (state.recite?.recorder) resetPoemRecording();
      resetPoemDictation();
      resetPoemTrace();
      resetPracticeTrace();
      resetEnglishSpelling();
      if (synth) {
        try { synth.cancel(); } catch (err) { /* ignore */ }
      }
    }
  });

  /* expose for light debugging / automated checks */
  window.__ZILI__ = {
    state, progress, chars: CHARS, articles: ARTICLES,
    setView, setGrade, selectChar, loadArticle, speakChar, speakWord,
    recommendArticle, pickHomeChar,
  };

  init();
})();
