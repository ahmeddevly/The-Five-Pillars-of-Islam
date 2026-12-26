(function () {
  'use strict';

  var player = document.getElementById('player');
  var pillarsEl = document.getElementById('pillars');
  var langBtn = document.getElementById('langSwitch');
  var statusEl = document.getElementById('status');

  var SPEEDS = [0.75, 1, 1.25];
  var AR_DIGITS = ['١', '٢', '٣', '٤', '٥'];
  var STORE_KEY = 'fivePillars.v1';
  var WORD_GAP_MS = 150;

  var TEXT = {
    ar: {
      title: 'أركان الإسلام الخمسة',
      subtitle: 'تعلّم الكلمات كلمةً كلمة',
      langCurrent: 'العربية',
      langNext: 'English',
      hint: 'اضغط على أي كلمة لتسمعها',
      play: 'اسمع الجملة كلمة كلمة',
      stop: 'إيقاف',
      natural: 'اسمع الجملة متصلة',
      naturalStop: 'إيقاف التسجيل',
      speed: 'السرعة',
      playTitle: 'اسمع اسم الركن',
      rtlCue: '',
      switchTo: 'Switch to English',
      docTitle: 'أركان الإسلام الخمسة · The Five Pillars of Islam',
      audioError: 'تعذّر تشغيل هذا الملف الصوتي.'
    },
    en: {
      title: 'The Five Pillars of Islam',
      subtitle: 'Learn every word, word by word',
      langCurrent: 'English',
      langNext: 'العربية',
      hint: 'Tap any word to hear it',
      play: 'Play word by word',
      stop: 'Stop',
      natural: 'Hear it as connected speech',
      naturalStop: 'Stop the recording',
      speed: 'Speed',
      playTitle: 'Play the pillar name',
      rtlCue: 'Arabic reads right to left',
      switchTo: 'التبديل إلى العربية',
      docTitle: 'The Five Pillars of Islam · أركان الإسلام الخمسة',
      audioError: 'This audio file could not be played.'
    }
  };

  var state = { lang: 'ar', speed: 1 };

  /* One playback at a time:
     'clip'     — a single word or a pillar title
     'sentence' — the pillar's word clips in order, each word highlighted as its clip starts
     'natural'  — the whole sentence recording, played straight through */
  var playback = {
    mode: null,
    sourceEl: null,
    wordEl: null,
    toggleEl: null,
    seq: null,
    timer: null
  };

  var preloaded = {};

  function t(key) {
    return TEXT[state.lang][key];
  }

  function esc(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toURL(path) {
    return new URL(path, document.baseURI).href;
  }

  function wordPath(word) {
    return 'audio/words/' + word[0] + '.mp3';
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (err) {
      /* storage can be unavailable when opened from disk */
    }
  }

  function load() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      if (saved.lang === 'ar' || saved.lang === 'en') state.lang = saved.lang;
      if (SPEEDS.indexOf(saved.speed) !== -1) state.speed = saved.speed;
    } catch (err) {
      /* keep defaults */
    }
  }

  function icon(name) {
    if (name === 'play') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5z"/></svg>';
    }
    if (name === 'arrow') {
      return '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>';
    }
    if (name === 'stop') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h3.5L13 19V5L7.5 9H4z"/><path d="M16.5 9.2a4 4 0 0 1 0 5.6"/></svg>';
  }

  /* ---------- markup ---------- */

  function speedGroup() {
    var buttons = SPEEDS.map(function (speed) {
      return '<button class="speed__btn" type="button" data-speed="' + speed + '" aria-pressed="' +
        (speed === state.speed ? 'true' : 'false') + '">' + speed + '</button>';
    }).join('');
    return '<div class="speed" role="group" aria-label="' + esc(t('speed')) + '">' +
      '<span class="speed__label">' + esc(t('speed')) + '</span>' + buttons + '</div>';
  }

  function wordButton(word) {
    return '<button class="word" type="button" lang="ar" dir="rtl" data-audio="' + esc(wordPath(word)) +
      '" aria-label="' + esc(word[0] + ' — ' + word[1]) + '">' +
      '<span class="word__ar">' + word[0] + '</span>' +
      '<span class="word__tr" lang="en">' + esc(word[1]) + '</span>' +
      '<span class="word__en" lang="en">' + esc(word[2]) + '</span>' +
      '</button>';
  }

  function card(pillar, index) {
    var isAr = state.lang === 'ar';
    var heading = isAr ? pillar.title_ar : pillar.title_en;
    var sub = isAr ? pillar.title_tr : pillar.title_ar + ' · ' + pillar.title_tr;
    var title = esc(pillar.title_ar);

    return '<article class="pillar" lang="' + (isAr ? 'ar' : 'en') + '" dir="' + (isAr ? 'rtl' : 'ltr') + '">' +
      '<header class="pillar__head">' +
        '<span class="pillar__num" aria-hidden="true">' + (isAr ? AR_DIGITS[index] : String(index + 1)) + '</span>' +
        '<div class="pillar__titles">' +
          '<h2 class="pillar__title">' +
            '<button class="titlebtn" type="button" data-audio="' + esc('audio/titles/' + pillar.title_bare + '.mp3') +
              '" aria-label="' + esc(t('playTitle') + ': ' + pillar.title_ar) + '">' +
              icon('speaker') + '<span>' + esc(heading) + '</span>' +
            '</button>' +
          '</h2>' +
          '<p class="pillar__sub">' + esc(sub) + '</p>' +
        '</div>' +
      '</header>' +
      '<p class="pillar__gloss" lang="en" dir="ltr">' + esc(pillar.gloss_en) + '</p>' +
      '<div class="sentence" lang="ar" dir="rtl">' + pillar.words.map(wordButton).join('') + '</div>' +
      '<div class="controls">' +
        '<button class="play" type="button" data-pillar="' + title + '"' +
          ' data-label-off="play" data-label-on="stop"' +
          ' aria-label="' + esc(t('play') + ': ' + pillar.title_ar) + '">' +
          '<span class="play__icon" data-icon>' + icon('play') + '</span>' +
          '<span class="play__label" data-label>' + esc(t('play')) + '</span>' +
        '</button>' +
        '<button class="natural" type="button" data-pillar="' + title + '"' +
          ' data-audio="' + esc('audio/sentences/' + pillar.title_bare + '.mp3') + '"' +
          ' data-label-off="natural" data-label-on="naturalStop"' +
          ' aria-label="' + esc(t('natural') + ': ' + pillar.title_ar) + '">' +
          '<span data-label>' + esc(t('natural')) + '</span>' +
        '</button>' +
        '<span class="rtl-cue">' + icon('arrow') + '<span>' + esc(t('rtlCue')) + '</span></span>' +
        speedGroup() +
      '</div>' +
    '</article>';
  }

  function render() {
    var isAr = state.lang === 'ar';
    document.documentElement.lang = state.lang;
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    document.body.classList.toggle('is-en', !isAr);
    document.title = t('docTitle');

    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (node) {
      var value = TEXT[state.lang][node.getAttribute('data-i18n')];
      if (value) node.textContent = value;
    });
    langBtn.setAttribute('aria-label', t('switchTo'));
    statusEl.textContent = '';

    pillarsEl.innerHTML = PILLARS.map(card).join('');
  }

  /* ---------- playing state ---------- */

  function paint(el, on) {
    if (!el) return;
    el.classList.toggle('is-playing', on);
    if (el.classList.contains('word')) {
      if (on) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    }
    var key = el.getAttribute(on ? 'data-label-on' : 'data-label-off');
    if (!key) return;
    var label = t(key);
    var labelSlot = el.querySelector('[data-label]');
    if (labelSlot) labelSlot.textContent = label;
    var iconSlot = el.querySelector('[data-icon]');
    if (iconSlot) iconSlot.innerHTML = icon(on ? 'stop' : 'play');
    if (el.hasAttribute('data-pillar')) el.setAttribute('aria-label', label + ': ' + el.getAttribute('data-pillar'));
  }

  function clearTimer() {
    if (!playback.timer) return;
    clearTimeout(playback.timer);
    playback.timer = null;
  }

  function reset() {
    clearTimer();
    paint(playback.wordEl, false);
    paint(playback.toggleEl, false);
    paint(playback.sourceEl, false);
    playback.mode = null;
    playback.sourceEl = null;
    playback.wordEl = null;
    playback.toggleEl = null;
    playback.seq = null;
    if (!player.paused) player.pause();
    player.currentTime = 0;
  }

  function stopPlayback() {
    reset();
    statusEl.textContent = '';
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* Keep the word being read in view on a phone without nudging the page when it already is. */
  function revealWord(el) {
    var box = el.getBoundingClientRect();
    var viewHeight = window.innerHeight || document.documentElement.clientHeight;
    if (box.top < 16 || box.bottom > viewHeight - 16) {
      el.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }

  function highlightWord(el) {
    if (playback.wordEl === el) return;
    paint(playback.wordEl, false);
    playback.wordEl = el;
    if (!el) return;
    paint(el, true);
    revealWord(el);
  }

  function preload(path) {
    if (preloaded[path]) return;
    var clip = new Audio();
    clip.preload = 'auto';
    clip.src = toURL(path);
    preloaded[path] = clip;
  }

  function playClip(path) {
    player.src = toURL(path);
    player.playbackRate = state.speed;
    var started = player.play();
    if (started && typeof started.catch === 'function') {
      started.catch(function (err) {
        if (err && err.name === 'AbortError') return;
        stopPlayback();
        statusEl.textContent = t('audioError');
      });
    }
  }

  /* ---------- the three ways to play ---------- */

  /* Every way of playing starts the same way: clear what was playing first. */
  function begin(mode) {
    reset();
    statusEl.textContent = '';
    playback.mode = mode;
  }

  function startClip(el, path) {
    begin('clip');
    playback.sourceEl = el;
    paint(el, true);
    if (el.classList.contains('word')) {
      playback.wordEl = el;
      revealWord(el);
    }
    playClip(path);
  }

  function sentenceItems(button) {
    var pillar = button.closest('.pillar');
    if (!pillar) return [];
    return Array.prototype.map.call(pillar.querySelectorAll('.word'), function (el) {
      return { el: el, path: el.getAttribute('data-audio') };
    });
  }

  function nextWord() {
    var seq = playback.seq;
    if (!seq) return;
    if (seq.index >= seq.items.length) {
      stopPlayback();
      return;
    }
    var item = seq.items[seq.index];
    seq.index += 1;
    highlightWord(item.el);
    playClip(item.path);
  }

  function startSentence(button) {
    var items = sentenceItems(button);
    if (!items.length) return;
    begin('sentence');
    playback.toggleEl = button;
    playback.seq = { items: items, index: 0 };
    paint(button, true);
    items.forEach(function (item) { preload(item.path); });
    nextWord();
  }

  function startRecording(button) {
    begin('natural');
    playback.toggleEl = button;
    paint(button, true);
    preload(button.getAttribute('data-audio'));
    playClip(button.getAttribute('data-audio'));
  }

  function handleClip(el) {
    if (playback.mode === 'clip' && playback.sourceEl === el && !player.paused) {
      stopPlayback();
      return;
    }
    startClip(el, el.getAttribute('data-audio'));
  }

  function handleSentence(button) {
    if (playback.mode === 'sentence' && playback.toggleEl === button) {
      stopPlayback();
      return;
    }
    startSentence(button);
  }

  function handleRecording(button) {
    if (playback.mode === 'natural' && playback.toggleEl === button) {
      stopPlayback();
      return;
    }
    startRecording(button);
  }

  function setSpeed(speed) {
    state.speed = speed;
    player.playbackRate = speed;
    Array.prototype.forEach.call(pillarsEl.querySelectorAll('.speed__btn'), function (button) {
      button.setAttribute('aria-pressed', String(Number(button.getAttribute('data-speed')) === speed));
    });
    save();
  }

  /* ---------- wiring ---------- */

  pillarsEl.addEventListener('click', function (event) {
    var word = event.target.closest('.word');
    if (word) {
      handleClip(word);
      return;
    }
    var title = event.target.closest('.titlebtn');
    if (title) {
      handleClip(title);
      return;
    }
    var playBtn = event.target.closest('.play');
    if (playBtn) {
      handleSentence(playBtn);
      return;
    }
    var naturalBtn = event.target.closest('.natural');
    if (naturalBtn) {
      handleRecording(naturalBtn);
      return;
    }
    var speedBtn = event.target.closest('.speed__btn');
    if (speedBtn) setSpeed(Number(speedBtn.getAttribute('data-speed')));
  });

  player.addEventListener('ended', function () {
    if (playback.mode === 'sentence') {
      highlightWord(null);
      clearTimer();
      playback.timer = setTimeout(function () {
        playback.timer = null;
        nextWord();
      }, WORD_GAP_MS);
      return;
    }
    stopPlayback();
  });

  langBtn.addEventListener('click', function () {
    stopPlayback();
    state.lang = state.lang === 'ar' ? 'en' : 'ar';
    save();
    render();
  });

  load();
  render();
})();
