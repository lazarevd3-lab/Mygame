/* ==========================================================================
   Своя Игра Online 3.0 Studio — Application Logic
   ========================================================================== */
(() => {
  'use strict';

  // ---------------- DOM HELPERS ----------------
  const $ = (id) => document.getElementById(id);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const cleanForFb = (val) => JSON.parse(JSON.stringify(val, (_, v) => (v === undefined ? null : v)));

  let toastTimer = null;
  function toast(msg, ms = 3200) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  function safeSetLS(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { /* ignore quota */ }
  }
  function safeGetLS(k, fallback = '') {
    try { const v = localStorage.getItem(k); return v === null ? fallback : v; } catch { return fallback; }
  }

  // ---------------- STORAGE KEYS ----------------
  const LS = {
    fbOverride: 'svoya_fb_override_v3_1', // JSON string or "__LOCAL__"
    storageCfg: 'svoya_storage_cfg_v3',
    packs: 'svoya_packs_v3',
    activePackId: 'svoya_active_pack_id_v3',
    tamadaEnabled: 'svoya_tamada_enabled_v3',
    voiceEnabled: 'svoya_voice_enabled_v3',
    tamadaKey: 'tamada_api_key',
    tamadaModel: 'tamada_model',
    tamadaPersona: 'tamada_persona',
    tamadaGuests: 'tamada_guests',
    tamadaRate: 'tamada_rate',
    tamadaPitch: 'tamada_pitch',
    playerSession: 'svoya_player_session_v3',
    hostRoom: 'svoya_host_room_v3'
  };

  // ---------------- INDEXED DB (MEDIA BLOBS) ----------------
  const MediaDB = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) return reject(new Error('IndexedDB недоступна'));
        const req = indexedDB.open('svoya_media_db_v3', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('files')) {
            db.createObjectStore('files', { keyPath: 'id' });
          }
        };
        req.onsuccess = () => { this.db = req.result; resolve(this.db); };
        req.onerror = () => reject(req.error || new Error('Ошибка IndexedDB'));
      });
    },
    async put(file, forcedId = null) {
      const db = await this.open();
      const id = forcedId || uid('media');
      const rec = {
        id,
        blob: file,
        name: file.name || `${id}`,
        type: file.type || 'application/octet-stream',
        size: file.size || 0
      };
      return new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put(rec);
        tx.oncomplete = () => resolve(rec);
        tx.onerror = () => reject(tx.error);
      });
    },
    async get(id) {
      if (!id) return null;
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readonly');
        const req = tx.objectStore('files').get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    },
    async remove(id) {
      if (!id) return;
      const db = await this.open();
      return new Promise((resolve) => {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  };

  // ---------------- DEFAULT STARTER PACK ----------------
  function createDefaultPack() {
    return {
      id: 'pack_default_30',
      title: 'Вечеринка — Старт 3.0',
      description: 'Готовый стартовый набор: 2 раунда, примеры Кота в мешке, Аукциона и Блица.',
      updatedAt: 0,
      rounds: [
        {
          id: 'r1',
          title: 'Раунд 1',
          categories: [
            {
              id: 'c_cinema',
              title: 'КИНО 🎬',
              questions: [
                { id: 'q_c1', points: 100, type: 'normal', noPenalty: false, timerSec: 25, text: 'Как называется корабль, на котором Джек Воробей плавал большую часть серии «Пираты Карибского моря»?', answer: 'Чёрная жемчужина', altAnswers: 'Black Pearl', hint: 'Она очень тёмного цвета и носит название драгоценности.', note: 'Можно засчитывать просто «Жемчужина».', karaoke: '', media: null, answerMedia: null },
                { id: 'q_c2', points: 200, type: 'normal', noPenalty: false, timerSec: 25, text: 'Какой цвет таблетки выбрал Нео в фильме «Матрица»?', answer: 'Красную', altAnswers: 'Красный', hint: 'Именно она показывает, насколько глубока кроличья нора.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_c3', points: 300, type: 'cat', noPenalty: false, timerSec: 30, text: 'Кот в мешке! Назовите город, в котором происходят основные события «Брата 2» в США.', answer: 'Чикаго', altAnswers: '', hint: '«Город ветров» на берегу озера Мичиган.', note: 'Передай этот вопрос любому сопернику!', karaoke: '', media: null, answerMedia: null },
                { id: 'q_c4', points: 400, type: 'normal', noPenalty: false, timerSec: 30, text: 'Кто написал саундтрек к фильмам «Интерстеллар», «Начало» и «Дюна»?', answer: 'Ханс Циммер', altAnswers: 'Hans Zimmer', hint: 'Немецкий композитор, мастер эпических «брааам»-аккордов.', note: '', karaoke: '', media: null, answerMedia: null }
              ]
            },
            {
              id: 'c_music',
              title: 'МУЗЫКА 🎵',
              questions: [
                { id: 'q_m1', points: 100, type: 'normal', noPenalty: false, timerSec: 25, text: 'Какая британская группа выпустила легендарный хит «Bohemian Rhapsody»?', answer: 'Queen', altAnswers: 'Квин', hint: 'Вокалист — Фредди Меркьюри.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_m2', points: 200, type: 'normal', noPenalty: false, timerSec: 25, text: 'Сколько струн у стандартной классической акустической гитары?', answer: '6', altAnswers: 'Шесть', hint: 'На 2 больше, чем у бас-гитары.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_m3', points: 300, type: 'normal', noPenalty: false, timerSec: 30, text: 'Какой трек стал главным вирусным мемом 2000-х про «Never gonna give you up»?', answer: 'Rick Astley — Never Gonna Give You Up (рикролл)', altAnswers: 'Рикролл, Рик Эстли', hint: 'Интернет-розыгрыш со скрытой ссылкой.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_m4', points: 400, type: 'auction', noPenalty: false, timerSec: 30, text: 'Аукцион! В каком году вышел первый студийный альбом группы Linkin Park «Hybrid Theory»?', answer: '2000', altAnswers: 'В 2000 году', hint: 'Ровно на границе нового тысячелетия.', note: 'Дайте игрокам сделать ставку до открытия вопроса!', karaoke: '', media: null, answerMedia: null }
              ]
            },
            {
              id: 'c_games',
              title: 'ИГРЫ 🎮',
              questions: [
                { id: 'q_g1', points: 100, type: 'normal', noPenalty: false, timerSec: 25, text: 'Как зовут главного героя серии игр «Ведьмак»?', answer: 'Геральт из Ривии', altAnswers: 'Геральт', hint: 'Белый Волк, охотник на чудовищ.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_g2', points: 200, type: 'normal', noPenalty: false, timerSec: 25, text: 'В какой игре нужно строить мир из кубов и остерегаться зелёного взрывающегося Крипера?', answer: 'Minecraft', altAnswers: 'Майнкрафт', hint: 'Самая продаваемая игра в мире.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_g3', points: 300, type: 'normal', noPenalty: false, timerSec: 25, text: 'Какой вымышленный город стал местом действия GTA: San Andreas и GTA V?', answer: 'Лос-Сантос', altAnswers: 'Los Santos', hint: 'Пародия на Лос-Анджелес.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_g4', points: 400, type: 'normal', noPenalty: false, timerSec: 30, text: 'Какой карточный рогалик 2024 года превратил покерные комбинации в гигантские множители и джокеры?', answer: 'Balatro', altAnswers: 'Балатро', hint: 'Название происходит от латинского слова «шут».', note: '', karaoke: '', media: null, answerMedia: null }
              ]
            },
            {
              id: 'c_memes',
              title: 'МЕМЫ 🖼',
              questions: [
                { id: 'q_mm1', points: 100, type: 'normal', noPenalty: false, timerSec: 20, text: 'Какой породы собака стала лицом мема Doge и криптовалюты Dogecoin?', answer: 'Сиба-ину', altAnswers: 'Шиба-ину, Shiba Inu', hint: 'Японская охотничья порода, похожая на лисичку.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_mm2', points: 200, type: 'normal', noPenalty: false, timerSec: 20, text: 'Закончите классическую фразу кота из мема: «Наташа, вставай, мы всё…»', answer: 'Уронили', altAnswers: 'Мы всё уронили, честно', hint: 'Особенно в 6 утра на кухне.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_mm3', points: 300, type: 'normal', noPenalty: false, timerSec: 25, text: 'Как называется знаменитый мем с двумя женщинами и белым котом за столом с салатом?', answer: 'Женщина кричит на кота (Smudge the Cat)', altAnswers: 'Кот за столом, Smudge', hint: 'Обиженная мордочка кота стала иконой реакций.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_mm4', points: 400, type: 'blitz', noPenalty: true, timerSec: 15, text: 'БЛИЦ! За 15 секунд назови 3 любых известных фильма с Леонардо Ди Каприо.', answer: 'Например: Титаник, Начало, Выживший, Волк с Уолл-стрит, Остров проклятых', altAnswers: '', hint: 'Достаточно любых трёх реальных фильмов.', note: 'Решай сам на скорость и харизму!', karaoke: '', media: null, answerMedia: null }
              ]
            }
          ]
        },
        {
          id: 'r2',
          title: 'Раунд 2 (Финал)',
          categories: [
            {
              id: 'c_party',
              title: 'ЗАСТОЛЬНАЯ 🥂',
              questions: [
                { id: 'q_p1', points: 200, type: 'normal', noPenalty: false, timerSec: 25, text: 'Из какой страны родом традиция наряжать рождественскую ель и подавать шампанское под куранты?', answer: 'Традиция ёлки — Германия', altAnswers: 'Германия', hint: 'Именно оттуда она распространилась по Европе в XVI–XVII веках.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_p2', points: 400, type: 'normal', noPenalty: false, timerSec: 25, text: 'Какой главный ингредиент отличает настоящий салат «Цезарь» от простого салата с курицей?', answer: 'Соус с анчоусами и пармезаном', altAnswers: 'Анчоусы, вустерский соус, ромэн, сухарики', hint: 'Секрет кроется в заправке, а не в помидорах черри.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_p3', points: 600, type: 'auction', noPenalty: false, timerSec: 30, text: 'Аукцион! Сколько секунд в одних сутках?', answer: '86 400', altAnswers: '86400', hint: '24 × 60 × 60.', note: 'Дайте игрокам посчитать в уме без телефонов!', karaoke: '', media: null, answerMedia: null }
              ]
            },
            {
              id: 'c_logic',
              title: 'ЛОГИКА 🧠',
              questions: [
                { id: 'q_l1', points: 200, type: 'normal', noPenalty: false, timerSec: 25, text: 'Что можно держать в левой руке, но никогда нельзя держать в правой?', answer: 'Свой правый локоть (или правую кисть)', altAnswers: 'Правый локоть, правая рука', hint: 'Попробуй прямо сейчас физически.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_l2', points: 400, type: 'cat', noPenalty: false, timerSec: 25, text: 'Кот в мешке! На какой вопрос нельзя честно ответить словом «да»?', answer: '«Ты спишь?» / «Ты мёртв?»', altAnswers: 'Ты спишь', hint: 'Сам факт ответа опровергает его.', note: '', karaoke: '', media: null, answerMedia: null },
                { id: 'q_l3', points: 600, type: 'blitz', noPenalty: true, timerSec: 15, text: 'БЛИЦ! Что тяжелее: килограмм свинца или килограмм пуха?', answer: 'Одинаково — оба весят 1 кг', altAnswers: 'Одинаково, равны', hint: 'Не ведитесь на объём!', note: '', karaoke: '', media: null, answerMedia: null }
              ]
            }
          ]
        }
      ]
    };
  }

  function createEmptyPack(title = 'Новый пак') {
    return {
      id: uid('pack'),
      title,
      description: '',
      updatedAt: Date.now(),
      rounds: [
        {
          id: uid('rnd'),
          title: 'Раунд 1',
          categories: [
            {
              id: uid('cat'),
              title: 'Новая тема',
              questions: [
                { id: uid('q'), points: 100, type: 'normal', noPenalty: false, timerSec: 25, text: 'Текст первого вопроса', answer: 'Ответ', altAnswers: '', hint: '', note: '', karaoke: '', media: null, answerMedia: null },
                { id: uid('q'), points: 200, type: 'normal', noPenalty: false, timerSec: 25, text: 'Текст второго вопроса', answer: 'Ответ', altAnswers: '', hint: '', note: '', karaoke: '', media: null, answerMedia: null }
              ]
            }
          ]
        }
      ]
    };
  }

  // ---------------- PACK STORAGE ----------------
  function loadLocalPacks() {
    try {
      const raw = safeGetLS(LS.packs);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length) return arr;
      }
    } catch { /* ignore */ }
    const def = [createDefaultPack()];
    saveLocalPacks(def);
    return def;
  }

  function saveLocalPacks(packs) {
    safeSetLS(LS.packs, JSON.stringify(packs));
  }

  // ---------------- CONFIG & FIREBASE ----------------
  function getRootConfig() {
    return window.SVOYA_CONFIG || window.SVOYA_DEFAULT_CONFIG || {};
  }

  function getDefaultFirebaseCfg() {
    return getRootConfig().firebase || null;
  }

  function getActiveFirebaseCfg() {
    const raw = safeGetLS(LS.fbOverride);
    if (raw === '__LOCAL__') return null;
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.apiKey && parsed.databaseURL) return parsed;
      } catch { /* ignore broken override */ }
    }
    return getDefaultFirebaseCfg();
  }

  function getStorageCfg() {
    const root = getRootConfig();
    const base = {
      backend: root.storage?.backend || root.storageBackend || 'auto',
      supabaseUrl: root.storage?.supabaseUrl || root.supabase?.url || '',
      supabaseAnonKey: root.storage?.supabaseAnonKey || root.supabase?.anonKey || '',
      supabaseBucket: root.storage?.supabaseBucket || root.supabase?.bucket || 'svoya-media'
    };
    try {
      const saved = JSON.parse(safeGetLS(LS.storageCfg, '{}'));
      return {
        backend: saved.backend || base.backend,
        supabaseUrl: saved.supabaseUrl || base.supabaseUrl,
        supabaseAnonKey: saved.supabaseAnonKey || base.supabaseAnonKey,
        supabaseBucket: saved.supabaseBucket || base.supabaseBucket
      };
    } catch { return { ...base }; }
  }

  // ---------------- STATE ----------------
  const state = {
    view: 'home', // home | host | tv | player | join
    packs: loadLocalPacks(),
    activePackId: safeGetLS(LS.activePackId) || '',
    // Firebase
    fbApp: null,
    db: null,
    auth: null,
    fbStorage: null,
    user: null,
    onlineMode: false,
    connected: false,
    fbError: '',
    userPacksRef: null,
    userPacksUnsub: null,
    userPacksSyncedUid: null,
    cloudSyncText: '',
    isSyncingCloud: false,
    recentlyDeletedIds: new Set(),
    // Local sync channel
    bc: ('BroadcastChannel' in window) ? new BroadcastChannel('svoya_igra_30') : null,
    // Active room
    roomCode: '',
    room: null,
    roomRef: null,
    roomUnsub: null,
    roundIndex: 0,
    // Player identity
    playerId: '',
    playerName: '',
    // TV state
    tvUnlocked: false,
    _lastTvTamadaSeq: 0,
    _lastTvQrCode: '',
    lastMediaCmdSeq: 0,
    lastHostMediaKey: '',
    lastTvMediaKey: '',
    lastTvAnsMediaKey: '',
    hostObjectUrls: [],
    tvObjectUrls: [],
    tvAnsObjectUrls: [],
    // Timer loop
    timerInterval: null,
    // Editor state
    edPack: null,
    edRoundIdx: 0,
    edSelected: null, // { rIdx, cIdx, qIdx }
    edPreviewBlind: true,
    edPreviewHint: false,
    edPreviewAns: false,
    libTab: 'local'
  };

  if (!state.packs.some((p) => p.id === state.activePackId)) {
    state.activePackId = state.packs[0].id;
    safeSetLS(LS.activePackId, state.activePackId);
  }

  function getActivePack() {
    return state.packs.find((p) => p.id === state.activePackId) || state.packs[0];
  }

  // ---------------- AI TAMADA ----------------
  const Tamada = {
    voices: [],
    loadVoices() {
      if (!('speechSynthesis' in window)) return;
      const list = window.speechSynthesis.getVoices() || [];
      this.voices = list;
    },
    getCfg() {
      const root = getRootConfig();
      const defTamada = root.defaults?.tamadaEnabled ?? root.ai?.tamadaEnabled ?? true;
      const defVoice = root.defaults?.voiceEnabled ?? root.ai?.voiceEnabled ?? false;
      return {
        enabled: safeGetLS(LS.tamadaEnabled, String(defTamada)) !== 'false',
        voiceEnabled: safeGetLS(LS.voiceEnabled, String(defVoice)) === 'true',
        apiKey: safeGetLS(LS.tamadaKey, ''),
        model: safeGetLS(LS.tamadaModel, ''),
        persona: safeGetLS(LS.tamadaPersona, 'Ты весёлый, слегка дерзкий ведущий домашней вечеринки «Своя Игра». Отвечай живо на русском, строго 1–2 коротких предложения, без длинных вступлений.'),
        guests: safeGetLS(LS.tamadaGuests, ''),
        rate: parseFloat(safeGetLS(LS.tamadaRate, '1.08')) || 1.08,
        pitch: parseFloat(safeGetLS(LS.tamadaPitch, '1.0')) || 1.0
      };
    },
    fallback: {
      welcome: [
        'Всем привет! Телефоны наготове — сейчас проверим, у кого реакция быстрее всех.',
        'Добро пожаловать в студию! Сканируйте QR-код, пока соперники не разобрали лёгкие очки.'
      ],
      openQuestion: [
        'Внимание на экран! {category} за {points}. Погнали!',
        'Открываем лот: {category}, цена вопроса — {points} очков.'
      ],
      buzz: [
        'Опа! {name} вдарил по кнопке быстрее молнии!',
        '{name} на связи! Не тормозим, выдавай версию.'
      ],
      correct: [
        'Красота, {name}! Плюс {points} в копилку.',
        'В точку! {name} уверенно забирает {points} очков.',
        'Аплодисменты! {name} знал это ещё до начала вопроса.'
      ],
      wrong: [
        'Мимо, {name}! Зато смело. {penaltyText}',
        'Не туда, {name}. Ничего, отыграешься на следующем раунде!'
      ],
      cat: [
        'Мяу! Кот в мешке! Передавайте этот сюрприз «любимому» сопернику.',
        'Котик выскочил из мешка — кому сегодня повезёт?'
      ],
      auction: [
        'Аукцион! Самое время рискнуть и поставить красиво.',
        'Ставки сделаны — у кого крепче нервы?'
      ],
      blitz: [
        'БЛИЦ! Включаем турбо-режим, времени совсем чуть-чуть!',
        'Скорость решает всё — погнали в блиц!'
      ],
      timerEnd: [
        'Время вышло! Кто не успел — тот просто отдыхал красиво.',
        'Дзынь! Таймер на нуле, ведущий выносит вердикт.'
      ],
      joke: [
        'Напоминаю правила: кто спорит с ведущим, тому следующий вопрос про квантовую физику.',
        'Если ответ не знаешь — главное отвечай уверенно и с загадочной улыбкой.',
        'Мои датчики фиксируют острый дефицит очков у некоторых участников — пора отыгрываться!'
      ]
    },
    pickFallback(event, data = {}) {
      const list = this.fallback[event] || this.fallback.joke;
      const tpl = list[Math.floor(Math.random() * list.length)];
      return tpl.replace(/\{(\w+)\}/g, (_, k) => String(data[k] ?? ''));
    },
    async generate(event, data = {}) {
      const cfg = this.getCfg();
      if (!cfg.apiKey || !cfg.model) {
        return this.pickFallback(event, data);
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
        const sys = cfg.guests ? `${cfg.persona}\nКонтекст о компании: ${cfg.guests}` : cfg.persona;
        const res = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sys }] },
            contents: [{ parts: [{ text: `Событие игры: ${event}. Данные: ${JSON.stringify(data)}. Выдай одну короткую смешную реплику.` }] }],
            generationConfig: { temperature: 0.9, maxOutputTokens: 120 }
          })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        return text || this.pickFallback(event, data);
      } catch {
        return this.pickFallback(event, data);
      } finally {
        clearTimeout(timer);
      }
    },
    speak(text, forceVoice = false) {
      const cfg = this.getCfg();
      if (!text) return;
      if (!forceVoice && !cfg.voiceEnabled) return;
      if (!('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        if (!this.voices.length) this.loadVoices();
        const ruVoice = this.voices.find((v) => (v.lang || '').toLowerCase().startsWith('ru'));
        if (ruVoice) utter.voice = ruVoice;
        utter.lang = 'ru-RU';
        utter.rate = cfg.rate;
        utter.pitch = cfg.pitch;
        window.speechSynthesis.speak(utter);
      } catch { /* ignore */ }
    },
    async react(event, data = {}, opts = {}) {
      const cfg = this.getCfg();
      if (!cfg.enabled && !opts.force) return '';
      const line = await this.generate(event, data);
      if (state.roomCode) {
        await updateRoom({ tamadaText: line, tamadaSeq: Date.now() });
      }
      if ($('hostTamadaText')) $('hostTamadaText').textContent = `«${line}»`;
      if ($('tvTamadaText')) $('tvTamadaText').textContent = line;
      if (opts.speakLocal !== false) this.speak(line, !!opts.forceVoice);
      return line;
    }
  };
  if ('speechSynthesis' in window) {
    Tamada.loadVoices();
    window.speechSynthesis.onvoiceschanged = () => Tamada.loadVoices();
  }

  // ---------------- CONNECTION BADGE ----------------
  function setConnectionBadge(mode, text) {
    const el = $('connectionBadge');
    if (!el) return;
    el.classList.remove('online', 'error');
    if (mode === 'online') el.classList.add('online');
    if (mode === 'error') el.classList.add('error');
    el.innerHTML = `<i></i> ${esc(text)}`;
  }

  function updateStorageBadge() {
    const cfg = getStorageCfg();
    const el = $('storageBadge');
    if (!el) return;
    const hasSb = cfg.supabaseUrl && cfg.supabaseAnonKey;
    if (cfg.backend === 'supabase' && hasSb) el.textContent = '☁ Supabase';
    else if (cfg.backend === 'firebase' && state.fbStorage) el.textContent = '🔥 FB Storage';
    else if (cfg.backend === 'auto' && hasSb) el.textContent = '☁ Supabase';
    else el.textContent = '💾 Локально';
  }

  // ---------------- INIT FIREBASE ----------------
  function initFirebase() {
    const fbCfg = getActiveFirebaseCfg();
    if (!fbCfg || !fbCfg.apiKey || !fbCfg.databaseURL) {
      state.onlineMode = false;
      state.connected = false;
      state.db = null;
      state.auth = null;
      state.fbStorage = null;
      setConnectionBadge('demo', 'Демо-режим');
      updateStorageBadge();
      updateAuthUI();
      return;
    }
    if (typeof firebase === 'undefined') {
      state.onlineMode = false;
      state.connected = false;
      state.fbError = 'Firebase SDK не загрузился';
      setConnectionBadge('error', 'Нет Firebase SDK');
      toast('Не удалось загрузить Firebase SDK. Проверь интернет или блокировщик рекламы.');
      return;
    }
    try {
      if (firebase.apps && firebase.apps.length) {
        state.fbApp = firebase.app();
      } else {
        state.fbApp = firebase.initializeApp(fbCfg);
      }
      state.db = firebase.database();
      state.auth = typeof firebase.auth === 'function' ? firebase.auth() : null;
      state.fbStorage = typeof firebase.storage === 'function' ? firebase.storage() : null;
      state.onlineMode = true;
      setConnectionBadge('demo', 'Подключение…');

      state.db.ref('.info/connected').on('value', (snap) => {
        state.connected = snap.val() === true;
        if (state.connected) {
          setConnectionBadge('online', 'Онлайн');
        } else if (state.onlineMode && !state.fbError) {
          setConnectionBadge('demo', 'Переподключение…');
        }
      });

      if (state.auth) {
        state.auth.onAuthStateChanged((user) => {
          const prevUid = state.user?.uid || null;
          state.user = user || null;
          if (state.user) {
            updateAuthUI();
            if (state.user.uid !== prevUid || state.userPacksSyncedUid !== state.user.uid) {
              syncUserPacksWithCloud(state.user);
            }
          } else {
            unsubscribeUserPacks();
            state.userPacksSyncedUid = null;
            state.cloudSyncText = '';
            updateAuthUI();
          }
        });
      }
    } catch (e) {
      state.onlineMode = false;
      state.fbError = e.message || 'Ошибка инициализации';
      setConnectionBadge('error', 'Ошибка Firebase');
      toast(`Ошибка Firebase: ${state.fbError}`);
    }
    updateStorageBadge();
    updateAuthUI();
  }

  function updateAuthUI() {
    const card = $('authStatusCard');
    const logoutBtn = $('authLogoutBtn');
    if (!card) return;
    if (!state.onlineMode) {
      card.textContent = 'Статус: локальный режим (Firebase отключён).';
      logoutBtn?.classList.add('hidden');
    } else if (state.user) {
      const syncNote = state.cloudSyncText ? ` · ${state.cloudSyncText}` : '';
      card.textContent = `Вход выполнен: ${state.user.email || state.user.uid}${syncNote}`;
      logoutBtn?.classList.remove('hidden');
    } else {
      card.textContent = 'Статус: Firebase онлайн. Вход нужен только для личных облачных паков (комнаты работают и без него).';
      logoutBtn?.classList.add('hidden');
    }
  }

  // ---------------- ROOM SYNC (FIREBASE + LOCAL FALLBACK) ----------------
  function localRoomKey(code) { return `svoya_local_room_${code}`; }

  async function writeRoomFull(code, data) {
    const payload = cleanForFb(data);
    if (state.onlineMode && state.db) {
      try {
        await state.db.ref(`rooms/${code}`).set(payload);
        return true;
      } catch (e) {
        handleFbError(e);
        return false;
      }
    }
    safeSetLS(localRoomKey(code), JSON.stringify(payload));
    state.bc?.postMessage({ type: 'room', code, data: payload });
    state.room = payload;
    onRoomUpdated(payload);
    return true;
  }

  async function updateRoom(patch) {
    if (!state.roomCode) return false;
    const clean = cleanForFb(patch);
    if (state.onlineMode && state.db) {
      try {
        await state.db.ref(`rooms/${state.roomCode}`).update(clean);
        return true;
      } catch (e) {
        handleFbError(e);
        return false;
      }
    }
    const cur = state.room ? clone(state.room) : {};
    Object.entries(clean).forEach(([path, val]) => {
      const parts = path.split('/');
      let target = cur;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!target[parts[i]] || typeof target[parts[i]] !== 'object') target[parts[i]] = {};
        target = target[parts[i]];
      }
      if (val === null) delete target[parts[parts.length - 1]];
      else target[parts[parts.length - 1]] = val;
    });
    safeSetLS(localRoomKey(state.roomCode), JSON.stringify(cur));
    state.bc?.postMessage({ type: 'room', code: state.roomCode, data: cur });
    state.room = cur;
    onRoomUpdated(cur);
    return true;
  }

  async function readRoomOnce(code) {
    if (state.onlineMode && state.db) {
      try {
        const snap = await state.db.ref(`rooms/${code}`).once('value');
        return snap.exists() ? snap.val() : null;
      } catch (e) {
        handleFbError(e);
        return null;
      }
    }
    try {
      const raw = safeGetLS(localRoomKey(code));
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function subscribeRoom(code) {
    unsubscribeRoom();
    state.roomCode = code;
    if (state.onlineMode && state.db) {
      const ref = state.db.ref(`rooms/${code}`);
      state.roomRef = ref;
      const handler = (snap) => {
        const val = snap.val();
        state.room = val;
        onRoomUpdated(val);
      };
      const errHandler = (err) => handleFbError(err);
      ref.on('value', handler, errHandler);
      state.roomUnsub = () => ref.off('value', handler);
    } else {
      const local = readLocalSync(code);
      state.room = local;
      onRoomUpdated(local);
    }
  }

  function readLocalSync(code) {
    try {
      const raw = safeGetLS(localRoomKey(code));
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function unsubscribeRoom() {
    if (state.roomUnsub) {
      try { state.roomUnsub(); } catch { /* ignore */ }
      state.roomUnsub = null;
    }
    state.roomRef = null;
  }

  function handleFbError(err) {
    const msg = String(err?.message || err?.code || err || '');
    console.error('Firebase error:', err);
    if (msg.toUpperCase().includes('PERMISSION_DENIED')) {
      state.fbError = 'PERMISSION_DENIED';
      setConnectionBadge('error', 'Нет доступа к БД');
      toast('Firebase отклонил доступ (PERMISSION_DENIED). Открой Realtime Database → Rules и опубликуй firebase.rules.json!', 6000);
    } else {
      toast(`Ошибка Firebase: ${msg}`, 4500);
    }
  }

  if (state.bc) {
    state.bc.onmessage = (ev) => {
      if (!state.onlineMode && ev.data?.type === 'room' && ev.data.code === state.roomCode) {
        state.room = ev.data.data;
        onRoomUpdated(state.room);
      }
    };
  }
  window.addEventListener('storage', (ev) => {
    if (!state.onlineMode && state.roomCode && ev.key === localRoomKey(state.roomCode)) {
      state.room = readLocalSync(state.roomCode);
      onRoomUpdated(state.room);
    }
  });

  // ---------------- URL HELPERS & QR ----------------
  function getBaseUrl() {
    return `${window.location.origin}${window.location.pathname}`;
  }
  function getPlayerUrl(code) {
    return `${getBaseUrl()}?role=play&room=${encodeURIComponent(code)}`;
  }
  function getTVUrl(code) {
    return `${getBaseUrl()}?role=tv&room=${encodeURIComponent(code)}`;
  }

  function renderQR(containerId, url, size = 148) {
    const el = $(containerId);
    if (!el) return;
    el.innerHTML = '';
    if (typeof QRCode === 'undefined') {
      const fb = $(`${containerId}Fallback`);
      if (fb) fb.style.display = 'block';
      return;
    }
    try {
      new QRCode(el, {
        text: url,
        width: size,
        height: size,
        colorDark: '#0b1222',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M
      });
    } catch { /* ignore */ }
  }

  function copyText(text, label = 'Ссылка скопирована!') {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(label)).catch(() => fallbackCopy(text, label));
    } else fallbackCopy(text, label);
  }
  function fallbackCopy(text, label) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(label); } catch { toast(text); }
    ta.remove();
  }

  // ---------------- VIEW SWITCHER ----------------
  function showView(name) {
    state.view = name;
    document.body.classList.toggle('mode-tv', name === 'tv');
    document.body.classList.toggle('mode-player', name === 'player');
    ['Home', 'Host', 'TV', 'Player', 'Join'].forEach((v) => {
      const el = $(`view${v}`);
      if (el) el.classList.toggle('hidden', v.toLowerCase() !== name);
    });
    if (name === 'home') {
      updateHomeLabels();
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function updateHomeLabels() {
    const p = getActivePack();
    let rounds = p.rounds.length;
    let qCount = 0;
    let mCount = 0;
    p.rounds.forEach((r) => (r.categories || []).forEach((c) => (c.questions || []).forEach((q) => {
      qCount++;
      if (q.media) mCount++;
      if (q.answerMedia) mCount++;
    })));
    if ($('homeActivePackLabel')) {
      $('homeActivePackLabel').textContent = `Активный пак: ${p.title} (${rounds} раунд., ${qCount} заданий, медиафайлов: ${mCount})`;
    }
  }

  // ---------------- PACK SANITIZE FOR ROOM ----------------
  function packForRoom(pack) {
    return cleanForFb({
      id: pack.id,
      title: pack.title,
      description: pack.description || '',
      updatedAt: Number(pack.updatedAt) || 0,
      rounds: (pack.rounds || []).map((r) => ({
        id: r.id,
        title: r.title,
        categories: (r.categories || []).map((c) => ({
          id: c.id,
          title: c.title,
          questions: (c.questions || []).map((q) => ({
            id: q.id,
            points: Number(q.points) || 100,
            type: q.type || 'normal',
            noPenalty: !!q.noPenalty,
            timerSec: Number(q.timerSec) || 0,
            text: q.text || '',
            answer: q.answer || '',
            altAnswers: q.altAnswers || '',
            hint: q.hint || '',
            note: q.note || '',
            karaoke: q.karaoke || '',
            media: q.media ? {
              id: q.media.id || null,
              url: q.media.url || '',
              kind: q.media.kind || 'image',
              name: q.media.name || '',
              startSec: Number(q.media.startSec) || 0,
              endSec: Number(q.media.endSec) || 0,
              blind: !!q.media.blind,
              autoPause: q.media.autoPause !== false
            } : null,
            answerMedia: q.answerMedia ? {
              id: q.answerMedia.id || null,
              url: q.answerMedia.url || '',
              kind: q.answerMedia.kind || 'image',
              name: q.answerMedia.name || ''
            } : null
          }))
        }))
      }))
    });
  }

  // ---------------- CREATE / END ROOM ----------------
  function generateRoomCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  async function createRoom() {
    const code = generateRoomCode();
    const pack = getActivePack();
    const room = {
      code,
      createdAt: Date.now(),
      roundIndex: 0,
      pack: packForRoom(pack),
      usedQuestions: {},
      players: {},
      activeQuestion: null,
      buzzer: null,
      blockedPlayers: {},
      tamadaText: 'Добро пожаловать! Сканируйте QR-код и занимайте места за столом.',
      tamadaSeq: Date.now(),
      mediaCmd: null,
      timer: null
    };
    const ok = await writeRoomFull(code, room);
    if (!ok) return;
    safeSetLS(LS.hostRoom, code);
    subscribeRoom(code);
    showView('host');
    renderHostStatic(code);
    Tamada.react('welcome', {}, { speakLocal: false });
    toast(`Комната ${code} создана!`);
  }

  function renderHostStatic(code) {
    $('hostRoomCode').textContent = code;
    $('hostInviteCode').textContent = code;
    renderQR('hostQr', getPlayerUrl(code), 152);
  }

  async function endRoom() {
    if (!confirm('Завершить текущую комнату?')) return;
    if (state.roomCode && state.onlineMode && state.db) {
      try { await state.db.ref(`rooms/${state.roomCode}`).remove(); } catch { /* ignore */ }
    }
    unsubscribeRoom();
    state.roomCode = '';
    state.room = null;
    stopLocalTimer();
    safeSetLS(LS.hostRoom, '');
    showView('home');
    toast('Комната завершена');
  }

  // ---------------- JOIN ROOM (PLAYER) ----------------
  async function joinRoomAsPlayer(codeInput, nameInput) {
    const code = String(codeInput || '').replace(/\D/g, '').slice(0, 6);
    const name = String(nameInput || '').trim().slice(0, 24);
    if (code.length < 4) return toast('Введи корректный код комнаты (6 цифр).');
    if (!name) return toast('Введи своё имя!');

    const room = await readRoomOnce(code);
    if (!room) {
      if (!state.onlineMode) {
        return toast('Сейчас включён демо-режим (локально). Подключи Firebase в настройках!');
      }
      return toast(`Комната ${code} не найдена. Проверь код!`);
    }

    const playerId = uid('p');
    const playerObj = { id: playerId, name, score: 0, isBot: false, joinedAt: Date.now() };
    if (state.onlineMode && state.db) {
      try {
        await state.db.ref(`rooms/${code}/players/${playerId}`).set(playerObj);
      } catch (e) {
        handleFbError(e);
        return;
      }
    } else {
      room.players = room.players || {};
      room.players[playerId] = playerObj;
      await writeRoomFull(code, room);
    }

    state.playerId = playerId;
    state.playerName = name;
    safeSetLS(LS.playerSession, JSON.stringify({ code, playerId, name }));
    subscribeRoom(code);
    showView('player');
    $('playerRoomCode').textContent = code;
    $('playerDisplayName').textContent = name;
    $('playerAvatar').textContent = name.charAt(0).toUpperCase();
    toast(`Ты в игре, ${name}!`);
  }

  async function leavePlayerRoom() {
    if (state.roomCode && state.playerId && state.onlineMode && state.db) {
      try { await state.db.ref(`rooms/${state.roomCode}/players/${state.playerId}`).remove(); } catch { /* ignore */ }
    }
    unsubscribeRoom();
    state.roomCode = '';
    state.room = null;
    state.playerId = '';
    safeSetLS(LS.playerSession, '');
    showView('home');
  }

  // ---------------- ROOM UPDATES DISPATCHER ----------------
  function onRoomUpdated(room) {
    if (!room) {
      if (state.view === 'player') {
        toast('Ведущий завершил игру.');
        leavePlayerRoom();
      }
      return;
    }
    if (state.view === 'host') renderHost(room);
    else if (state.view === 'tv') renderTV(room);
    else if (state.view === 'player') renderPlayer(room);
  }

  // ---------------- MEDIA RESOLUTION ----------------
  async function resolveMediaSrc(media, urlPool) {
    if (!media) return '';
    if (media.url && /^https?:\/\//i.test(media.url)) return media.url;
    if (media.url && media.url.startsWith('data:')) return media.url;
    if (media.id) {
      try {
        const rec = await MediaDB.get(media.id);
        if (rec && rec.blob) {
          const objUrl = URL.createObjectURL(rec.blob);
          urlPool.push(objUrl);
          return objUrl;
        }
      } catch { /* ignore */ }
    }
    return '';
  }

  function clearObjectUrls(pool) {
    while (pool.length) {
      try { URL.revokeObjectURL(pool.pop()); } catch { /* ignore */ }
    }
  }

  function createMediaEl(media, src, opts = {}) {
    if (!media || !src) return null;
    const startSec = Number(media.startSec) || 0;
    const endSec = Number(media.endSec) || 0;

    if (media.kind === 'image') {
      const img = document.createElement('img');
      img.src = src;
      img.alt = media.name || 'Медиа';
      return img;
    }
    const el = document.createElement(media.kind === 'video' ? 'video' : 'audio');
    el.src = src;
    el.controls = !!opts.controls;
    el.playsInline = true;
    el.preload = 'auto';
    if (opts.muted) el.muted = true;
    el.addEventListener('loadedmetadata', () => {
      if (startSec > 0 && startSec < el.duration) {
        try { el.currentTime = startSec; } catch { /* ignore */ }
      }
    });
    if (endSec > startSec) {
      el.addEventListener('timeupdate', () => {
        if (el.currentTime >= endSec) {
          el.pause();
        }
      });
    }
    return el;
  }

  // ---------------- SPECIAL TYPE LABELS ----------------
  function specialLabel(type) {
    if (type === 'cat') return { text: 'КОТ В МЕШКЕ', cls: 'cat' };
    if (type === 'auction') return { text: 'АУКЦИОН', cls: 'auction' };
    if (type === 'blitz') return { text: 'БЛИЦ', cls: 'blitz' };
    return null;
  }

  // ---------------- HOST RENDER ----------------
  function renderHost(room) {
    const pack = room.pack || getActivePack();
    const rounds = pack.rounds || [];
    const rIdx = Math.min(Number(room.roundIndex) || 0, Math.max(0, rounds.length - 1));
    const round = rounds[rIdx];
    const used = room.usedQuestions || {};
    const active = room.activeQuestion;
    const players = Object.values(room.players || {}).sort((a, b) => (b.score || 0) - (a.score || 0));

    $('hostPackSubtitle').textContent = `Пак: ${pack.title} · Раундов: ${rounds.length}. ТВ обновляется автоматически.`;
    $('hostTamadaText').textContent = `«${room.tamadaText || 'Добро пожаловать!'}»`;

    // Round tabs
    const rTabs = $('hostRoundTabs');
    rTabs.innerHTML = '';
    rounds.forEach((r, idx) => {
      const btn = document.createElement('button');
      btn.className = `round-tab${idx === rIdx ? ' active' : ''}`;
      btn.textContent = r.title || `Раунд ${idx + 1}`;
      btn.onclick = () => updateRoom({ roundIndex: idx });
      rTabs.appendChild(btn);
    });

    // Board
    const board = $('hostBoard');
    board.innerHTML = '';
    if (round) {
      (round.categories || []).forEach((cat) => {
        const row = document.createElement('div');
        row.className = 'board-row';
        const catEl = document.createElement('div');
        catEl.className = 'board-cat';
        catEl.textContent = cat.title;
        row.appendChild(catEl);

        const cells = document.createElement('div');
        cells.className = 'board-cells';
        (cat.questions || []).forEach((q) => {
          const isUsed = !!used[q.id];
          const isCur = active && active.questionId === q.id;
          const b = document.createElement('button');
          b.className = `board-cell${isUsed ? ' used' : ''}${isCur ? ' current' : ''}`;
          const badges = [];
          if (q.media) badges.push(q.media.kind === 'video' ? '🎬' : q.media.kind === 'audio' ? '🎵' : '🖼');
          if (q.type === 'cat') badges.push('🐱');
          if (q.type === 'auction') badges.push('💰');
          if (q.type === 'blitz') badges.push('⚡');
          b.innerHTML = `${esc(q.points)}${badges.length ? `<span class="cell-badges">${badges.join('')}</span>` : ''}`;
          b.onclick = () => openQuestion(rIdx, cat, q);
          cells.appendChild(b);
        });
        row.appendChild(cells);
        board.appendChild(row);
      });
    }

    // Players side list
    $('playerCount').textContent = String(players.length);
    const pList = $('hostPlayers');
    if (!players.length) {
      pList.innerHTML = '<div class="muted-empty">Пока никто не подключился</div>';
    } else {
      pList.innerHTML = '';
      players.forEach((p) => {
        const row = document.createElement('div');
        const isWin = room.buzzer && room.buzzer.playerId === p.id;
        row.className = `player-row${isWin ? ' winner' : ''}`;
        row.innerHTML = `
          <div class="player-dot">${esc((p.name || '?').charAt(0).toUpperCase())}</div>
          <div style="min-width:0">
            <div class="player-row-name">${esc(p.name)}${p.isBot ? ' 🤖' : ''}</div>
            <div class="player-row-score">${esc(p.score || 0)} очк.</div>
          </div>
          <div class="player-row-actions">
            <button class="tiny-btn" data-act="minus" title="-100">−</button>
            <button class="tiny-btn" data-act="plus" title="+100">+</button>
            <button class="tiny-btn del" data-act="kick" title="Удалить">×</button>
          </div>
        `;
        row.querySelector('[data-act="minus"]').onclick = () => adjustPlayerScore(p.id, -100);
        row.querySelector('[data-act="plus"]').onclick = () => adjustPlayerScore(p.id, 100);
        row.querySelector('[data-act="kick"]').onclick = () => kickPlayer(p.id);
        pList.appendChild(row);
      });
    }

    // Active question panel
    const emptyEl = $('hostEmptyState');
    const bodyEl = $('hostQuestionBody');
    if (!active) {
      emptyEl.classList.remove('hidden');
      bodyEl.classList.add('hidden');
      state.lastHostMediaKey = '';
      stopLocalTimer();
      return;
    }

    emptyEl.classList.add('hidden');
    bodyEl.classList.remove('hidden');

    $('hostQTag').textContent = active.categoryTitle || 'ТЕМА';
    $('hostQPoints').textContent = String(active.effectivePoints ?? active.points ?? 0);
    const sp = specialLabel(active.type);
    const spEl = $('hostQSpecial');
    if (sp) {
      spEl.className = `special-badge ${sp.cls}`;
      spEl.textContent = sp.text;
    } else spEl.className = 'special-badge hidden';
    $('hostQNoPenalty').classList.toggle('hidden', !active.noPenalty);
    $('hostQText').textContent = active.text || '';

    if (active.note) {
      $('hostQNote').textContent = `Заметка ведущему: ${active.note}`;
      $('hostQNote').classList.remove('hidden');
    } else $('hostQNote').classList.add('hidden');

    if (active.hint) {
      $('hostQHint').textContent = `Подсказка${active.hintShown ? ' (показана на ТВ)' : ' (скрыта)'}: ${active.hint}`;
      $('hostQHint').classList.remove('hidden');
    } else $('hostQHint').classList.add('hidden');

    if (active.karaoke) {
      $('hostKaraokeLyrics').textContent = active.karaoke;
      $('hostKaraokeLyrics').classList.remove('hidden');
    } else $('hostKaraokeLyrics').classList.add('hidden');

    // Host media (stable container — never re-mounted on buzz!)
    const hMediaKey = active.media ? `${active.questionId}:${active.media.id || ''}:${active.media.url || ''}` : '';
    if (hMediaKey !== state.lastHostMediaKey) {
      state.lastHostMediaKey = hMediaKey;
      clearObjectUrls(state.hostObjectUrls);
      const mBox = $('hostQuestionMedia');
      mBox.innerHTML = '';
      if (active.media) {
        mBox.classList.remove('hidden');
        resolveMediaSrc(active.media, state.hostObjectUrls).then((src) => {
          if (state.lastHostMediaKey !== hMediaKey) return;
          if (!src) {
            mBox.innerHTML = '<small style="color:#9aa8c4">Медиафайл хранится локально на другом устройстве или ссылка пуста.</small>';
            return;
          }
          const el = createMediaEl(active.media, src, { controls: true, muted: false });
          if (el) mBox.appendChild(el);
        });
      } else {
        mBox.classList.add('hidden');
      }
    }

    // Remote media controls
    const hasPlayableMedia = active.media && (active.media.kind === 'audio' || active.media.kind === 'video');
    $('hostMediaControls').classList.toggle('hidden', !hasPlayableMedia);
    if (active.media && active.media.kind === 'video' && active.media.blind) {
      $('mcToggleVideoBtn').classList.remove('hidden');
      $('mcToggleVideoBtn').textContent = active.videoRevealed ? '🙈 Скрыть видео' : '👁 Показать видео';
    } else {
      $('mcToggleVideoBtn').classList.add('hidden');
    }

    // Timer UI
    syncTimerUI(room.timer);

    // Cat / Auction controls
    $('hostCatBox').classList.toggle('hidden', active.type !== 'cat');
    $('hostAuctionBox').classList.toggle('hidden', active.type !== 'auction');
    if (active.type === 'cat') {
      const sel = $('hostCatPlayerSelect');
      const prev = sel.value;
      sel.innerHTML = players.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
      if (prev && players.some((p) => p.id === prev)) sel.value = prev;
    }
    if (active.type === 'auction') {
      const sel = $('hostAuctionPlayerSelect');
      const prev = sel.value;
      sel.innerHTML = players.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
      if (prev && players.some((p) => p.id === prev)) sel.value = prev;
      if (!document.activeElement || document.activeElement.id !== 'hostStakeInput') {
        $('hostStakeInput').value = String(active.effectivePoints ?? active.points ?? 100);
      }
    }

    $('hostQAnswer').textContent = `Ответ: ${active.answer || ''}`;
    if (active.altAnswers) {
      $('hostQAlt').textContent = `Также засчитывать: ${active.altAnswers}`;
      $('hostQAlt').classList.remove('hidden');
    } else $('hostQAlt').classList.add('hidden');

    // Winner banner
    const winEl = $('hostQWinner');
    const buzz = room.buzzer;
    if (buzz) {
      winEl.textContent = `🔔 Отвечает: ${buzz.name}`;
      winEl.classList.remove('hidden');
    } else if (active.assignedPlayerName) {
      winEl.textContent = `🎯 Вопрос назначен игроку: ${active.assignedPlayerName}`;
      winEl.classList.remove('hidden');
    } else {
      winEl.classList.add('hidden');
    }

    // Host action buttons
    const ctrl = $('hostControls');
    ctrl.innerHTML = '';
    const mkBtn = (label, cls, fn) => {
      const b = document.createElement('button');
      b.className = `btn ${cls} btn-small`;
      b.textContent = label;
      b.onclick = fn;
      return b;
    };

    const responderId = buzz?.playerId || active.assignedPlayerId || null;
    if (responderId) {
      const pts = Number(active.effectivePoints ?? active.points) || 0;
      ctrl.appendChild(mkBtn(`✓ Верно (+${pts})`, 'btn-success', () => judgeAnswer(responderId, true)));
      ctrl.appendChild(mkBtn(active.noPenalty ? '✕ Неверно (без −)' : `✕ Неверно (−${pts})`, 'btn-danger', () => judgeAnswer(responderId, false)));
      ctrl.appendChild(mkBtn('↺ Сбросить кнопку', 'btn-secondary', () => updateRoom({ buzzer: null })));
    }
    if (active.hint && !active.hintShown) {
      ctrl.appendChild(mkBtn('💡 Показать подсказку', 'btn-secondary', () => updateRoom({ 'activeQuestion/hintShown': true })));
    }
    ctrl.appendChild(mkBtn(active.answerShown ? 'Скрыть ответ на ТВ' : '👁 Показать ответ на ТВ', 'btn-primary', () => {
      updateRoom({ 'activeQuestion/answerShown': !active.answerShown });
    }));
    ctrl.appendChild(mkBtn('Закрыть вопрос', 'btn-quiet', closeQuestion));

    if (players.length && !responderId) {
      const grid = document.createElement('div');
      grid.className = 'host-award-grid';
      const pts = Number(active.effectivePoints ?? active.points) || 0;
      players.forEach((p) => {
        grid.appendChild(mkBtn(`+ ${p.name} (${pts})`, 'btn-quiet', () => judgeAnswer(p.id, true)));
      });
      ctrl.appendChild(grid);
    }
  }

  async function openQuestion(rIdx, cat, q) {
    const active = {
      roundIndex: rIdx,
      categoryTitle: cat.title,
      questionId: q.id,
      points: Number(q.points) || 100,
      effectivePoints: Number(q.points) || 100,
      type: q.type || 'normal',
      noPenalty: !!q.noPenalty,
      timerSec: Number(q.timerSec) || 0,
      text: q.text || '',
      answer: q.answer || '',
      altAnswers: q.altAnswers || '',
      hint: q.hint || '',
      hintShown: false,
      note: q.note || '',
      karaoke: q.karaoke || '',
      media: q.media || null,
      answerMedia: q.answerMedia || null,
      videoRevealed: false,
      answerShown: false,
      assignedPlayerId: null,
      assignedPlayerName: null,
      openedAt: Date.now()
    };
    await updateRoom({
      activeQuestion: active,
      buzzer: null,
      blockedPlayers: {},
      mediaCmd: null,
      timer: null
    });
    if (q.type === 'cat') Tamada.react('cat');
    else if (q.type === 'auction') Tamada.react('auction');
    else if (q.type === 'blitz') Tamada.react('blitz');
    else Tamada.react('openQuestion', { category: cat.title, points: active.points });
  }

  async function judgeAnswer(playerId, isCorrect) {
    const room = state.room;
    if (!room || !room.activeQuestion) return;
    const active = room.activeQuestion;
    const p = room.players?.[playerId];
    if (!p) return;
    const pts = Number(active.effectivePoints ?? active.points) || 0;

    if (isCorrect) {
      const nextScore = (Number(p.score) || 0) + pts;
      await updateRoom({
        [`players/${playerId}/score`]: nextScore,
        [`usedQuestions/${active.questionId}`]: true,
        'activeQuestion/answerShown': true,
        buzzer: null,
        timer: null
      });
      Tamada.react('correct', { name: p.name, points: pts, score: nextScore, answer: active.answer });
    } else {
      const penalty = active.noPenalty ? 0 : pts;
      const nextScore = (Number(p.score) || 0) - penalty;
      const penaltyText = penalty > 0 ? `Минус ${penalty} очков.` : 'Но сегодня без штрафа!';
      await updateRoom({
        [`players/${playerId}/score`]: nextScore,
        [`blockedPlayers/${playerId}`]: true,
        buzzer: null
      });
      Tamada.react('wrong', { name: p.name, points: pts, penaltyText, score: nextScore });
    }
  }

  async function closeQuestion() {
    const active = state.room?.activeQuestion;
    const patch = { activeQuestion: null, buzzer: null, blockedPlayers: {}, timer: null, mediaCmd: null };
    if (active) patch[`usedQuestions/${active.questionId}`] = true;
    await updateRoom(patch);
  }

  async function adjustPlayerScore(playerId, delta) {
    const cur = Number(state.room?.players?.[playerId]?.score) || 0;
    await updateRoom({ [`players/${playerId}/score`]: cur + delta });
  }

  async function kickPlayer(playerId) {
    if (state.onlineMode && state.db && state.roomCode) {
      try { await state.db.ref(`rooms/${state.roomCode}/players/${playerId}`).remove(); } catch (e) { handleFbError(e); }
    } else if (state.room?.players) {
      delete state.room.players[playerId];
      await writeRoomFull(state.roomCode, state.room);
    }
  }

  async function addBot() {
    const botNames = ['Алекс-бот', 'Роберт', 'Макс-ИИ', 'Вика-бот', 'Джонни'];
    const count = Object.keys(state.room?.players || {}).length;
    const name = botNames[count % botNames.length];
    const id = uid('bot');
    const bot = { id, name, score: 0, isBot: true, joinedAt: Date.now() };
    await updateRoom({ [`players/${id}`]: bot });
  }

  // ---------------- TIMER ----------------
  function stopLocalTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function syncTimerUI(timer) {
    stopLocalTimer();
    const hStart = $('hostTimerStartBtn');
    const hStop = $('hostTimerStopBtn');
    const hLabel = $('hostTimerLabel');
    const tvTrack = $('tvTimerTrack');
    const tvFill = $('tvTimerFill');
    const tvNum = $('tvTimerNum');
    const pTrack = $('playerTimerTrack');
    const pFill = $('playerTimerFill');

    if (!timer || !timer.endsAt || !timer.durationSec) {
      if (hStart) hStart.classList.remove('hidden');
      if (hStop) hStop.classList.add('hidden');
      if (hLabel) hLabel.textContent = '⏱ Таймер';
      if (tvTrack) tvTrack.classList.add('hidden');
      if (tvNum) tvNum.classList.add('hidden');
      if (pTrack) pTrack.classList.add('hidden');
      return;
    }

    if (hStart) hStart.classList.add('hidden');
    if (hStop) hStop.classList.remove('hidden');
    if (tvTrack) tvTrack.classList.remove('hidden');
    if (tvNum) tvNum.classList.remove('hidden');
    if (pTrack) pTrack.classList.remove('hidden');

    let warned = false;
    const tick = () => {
      const remMs = Math.max(0, timer.endsAt - Date.now());
      const pct = Math.max(0, Math.min(100, (remMs / (timer.durationSec * 1000)) * 100));
      const sec = Math.ceil(remMs / 1000);
      if (hLabel) hLabel.textContent = `⏱ ${sec} сек.`;
      if (tvNum) tvNum.textContent = String(sec);
      if (tvFill) tvFill.style.width = `${pct}%`;
      if (pFill) pFill.style.width = `${pct}%`;
      if (remMs === 0) {
        stopLocalTimer();
        if (!warned && state.view === 'host') {
          warned = true;
          Tamada.react('timerEnd');
        }
      }
    };
    tick();
    state.timerInterval = setInterval(tick, 150);
  }

  // ---------------- TV RENDER ----------------
  function renderTV(room) {
    const pack = room.pack || getActivePack();
    const rounds = pack.rounds || [];
    const rIdx = Math.min(Number(room.roundIndex) || 0, Math.max(0, rounds.length - 1));
    const round = rounds[rIdx];
    const used = room.usedQuestions || {};
    const players = Object.values(room.players || {}).sort((a, b) => (b.score || 0) - (a.score || 0));

    $('tvRoundTitle').textContent = (round?.title || `РАУНД ${rIdx + 1}`).toUpperCase();
    $('tvRoomCode').textContent = state.roomCode;
    $('tvInviteCode').textContent = state.roomCode;
    $('tvPackTitle').textContent = (pack.title || 'ИГРОВОЕ ПОЛЕ').toUpperCase();
    $('tvPlayerTotal').textContent = `${players.length} ИГРОКОВ`;
    $('tvTamadaText').textContent = room.tamadaText || 'Добро пожаловать! Игра скоро начнётся.';
    $('tvStatus').textContent = room.activeQuestion ? 'ИДЁТ ВОПРОС' : (players.length ? 'ГОТОВЫ К ИГРЕ' : 'ОЖИДАНИЕ ИГРОКОВ');

    // Speak new tamada line on TV if voice enabled & TV unlocked
    if (room.tamadaSeq && room.tamadaSeq !== state._lastTvTamadaSeq) {
      state._lastTvTamadaSeq = room.tamadaSeq;
      if (state.tvUnlocked && Tamada.getCfg().voiceEnabled) {
        Tamada.speak(room.tamadaText, true);
      }
    }

    // QR once per room code
    if (state._lastTvQrCode !== state.roomCode) {
      state._lastTvQrCode = state.roomCode;
      renderQR('tvQr', getPlayerUrl(state.roomCode), 134);
    }

    // Board
    const board = $('tvBoard');
    board.innerHTML = '';
    if (round) {
      (round.categories || []).forEach((cat) => {
        const row = document.createElement('div');
        row.className = 'board-row';
        const catEl = document.createElement('div');
        catEl.className = 'board-cat';
        catEl.textContent = cat.title;
        row.appendChild(catEl);
        const cells = document.createElement('div');
        cells.className = 'board-cells';
        (cat.questions || []).forEach((q) => {
          const d = document.createElement('div');
          d.className = `board-cell${used[q.id] ? ' used' : ''}`;
          d.textContent = used[q.id] ? '' : String(q.points);
          cells.appendChild(d);
        });
        row.appendChild(cells);
        board.appendChild(row);
      });
    }

    // Players
    const pWrap = $('tvPlayers');
    if (!players.length) {
      pWrap.innerHTML = '<span class="tv-waiting">Ждём игроков…</span>';
    } else {
      pWrap.innerHTML = players.map((p) => {
        const isWin = room.buzzer && room.buzzer.playerId === p.id;
        return `<div class="tv-player-item${isWin ? ' winner' : ''}"><span>${esc(p.name)}</span><b>${esc(p.score || 0)}</b></div>`;
      }).join('');
    }

    // Question overlay
    const overlay = $('tvQuestionOverlay');
    const active = room.activeQuestion;
    if (!active) {
      overlay.classList.add('hidden');
      stopTVMedia();
      state.lastTvMediaKey = '';
      state.lastTvAnsMediaKey = '';
      syncTimerUI(null);
      return;
    }
    overlay.classList.remove('hidden');
    $('tvQuestionCategory').textContent = active.categoryTitle || 'ТЕМА';
    $('tvQuestionPoints').textContent = String(active.effectivePoints ?? active.points ?? 0);
    const sp = specialLabel(active.type);
    const spEl = $('tvQuestionSpecial');
    if (sp) {
      spEl.className = `special-badge tv ${sp.cls}`;
      spEl.textContent = sp.text;
    } else spEl.className = 'special-badge tv hidden';
    $('tvQuestionText').textContent = active.text || '';

    const hintEl = $('tvHintBanner');
    if (active.hint && active.hintShown) {
      hintEl.textContent = `💡 Подсказка: ${active.hint}`;
      hintEl.classList.remove('hidden');
    } else hintEl.classList.add('hidden');

    const karEl = $('tvKaraokeLyrics');
    if (active.karaoke) {
      karEl.textContent = active.karaoke;
      karEl.classList.remove('hidden');
    } else karEl.classList.add('hidden');

    // TV media (stable mount!)
    const mKey = active.media ? `${active.questionId}:${active.media.id || ''}:${active.media.url || ''}` : '';
    const isBlind = !!(active.media && active.media.kind === 'video' && active.media.blind && !active.videoRevealed);
    $('tvBlindCover').classList.toggle('hidden', !isBlind);
    $('tvMusicViz').classList.toggle('hidden', !(active.media && active.media.kind === 'audio'));

    if (mKey !== state.lastTvMediaKey) {
      state.lastTvMediaKey = mKey;
      clearObjectUrls(state.tvObjectUrls);
      const box = $('tvQuestionMedia');
      box.innerHTML = '';
      if (active.media) {
        box.classList.remove('hidden');
        resolveMediaSrc(active.media, state.tvObjectUrls).then((src) => {
          if (state.lastTvMediaKey !== mKey || !src) return;
          const el = createMediaEl(active.media, src, { controls: false, muted: false });
          if (el) {
            el.id = 'tvActiveMediaEl';
            box.appendChild(el);
          }
        });
      } else box.classList.add('hidden');
    }
    const mediaEl = $('tvActiveMediaEl');
    if (mediaEl && active.media && active.media.kind === 'video') {
      mediaEl.style.opacity = isBlind ? '0' : '1';
      mediaEl.style.position = isBlind ? 'absolute' : 'static';
      mediaEl.style.pointerEvents = isBlind ? 'none' : 'auto';
    }

    // Remote media command
    if (room.mediaCmd && room.mediaCmd.seq && room.mediaCmd.seq !== state.lastMediaCmdSeq && mediaEl && typeof mediaEl.play === 'function') {
      state.lastMediaCmdSeq = room.mediaCmd.seq;
      if (room.mediaCmd.action === 'play') mediaEl.play().catch(() => {});
      else if (room.mediaCmd.action === 'pause') mediaEl.pause();
      else if (room.mediaCmd.action === 'restart') {
        mediaEl.currentTime = Number(active.media?.startSec) || 0;
        mediaEl.play().catch(() => {});
      }
    }

    // Answer & answer media
    const ansEl = $('tvQuestionAnswer');
    if (active.answerShown) {
      ansEl.textContent = `Ответ: ${active.answer || ''}`;
      ansEl.classList.remove('hidden');
    } else ansEl.classList.add('hidden');

    const aKey = active.answerShown && active.answerMedia ? `${active.questionId}:ans:${active.answerMedia.id || ''}:${active.answerMedia.url || ''}` : '';
    if (aKey !== state.lastTvAnsMediaKey) {
      state.lastTvAnsMediaKey = aKey;
      clearObjectUrls(state.tvAnsObjectUrls);
      const aBox = $('tvAnswerMedia');
      aBox.innerHTML = '';
      if (aKey) {
        aBox.classList.remove('hidden');
        resolveMediaSrc(active.answerMedia, state.tvAnsObjectUrls).then((src) => {
          if (state.lastTvAnsMediaKey !== aKey || !src) return;
          const el = createMediaEl(active.answerMedia, src, { controls: false });
          if (el) aBox.appendChild(el);
        });
      } else aBox.classList.add('hidden');
    }

    // Winner status
    const winEl = $('tvQuestionWinner');
    if (room.buzzer) winEl.textContent = `ОТВЕЧАЕТ: ${room.buzzer.name}`;
    else if (active.assignedPlayerName) winEl.textContent = `ОТВЕЧАЕТ: ${active.assignedPlayerName}`;
    else if (active.answerShown) winEl.textContent = 'ВОПРОС ЗАКРЫТ';
    else winEl.textContent = 'ОТВЕЧАЙТЕ С ТЕЛЕФОНА';

    syncTimerUI(room.timer);
  }

  function stopTVMedia() {
    const el = $('tvActiveMediaEl');
    if (el && typeof el.pause === 'function') { try { el.pause(); } catch { /* ignore */ } }
    clearObjectUrls(state.tvObjectUrls);
    clearObjectUrls(state.tvAnsObjectUrls);
    $('tvQuestionMedia').innerHTML = '';
    $('tvAnswerMedia').innerHTML = '';
  }

  // ---------------- PLAYER RENDER & BUZZER ----------------
  function renderPlayer(room) {
    const me = room.players?.[state.playerId];
    if (me) {
      $('playerScore').textContent = String(me.score || 0);
      $('playerDisplayName').textContent = me.name || state.playerName;
    }
    const active = room.activeQuestion;
    const waitEl = $('playerWaitState');
    const qEl = $('playerQuestionState');
    if (!active) {
      waitEl.classList.remove('hidden');
      qEl.classList.add('hidden');
      syncTimerUI(null);
      return;
    }
    waitEl.classList.add('hidden');
    qEl.classList.remove('hidden');

    $('playerQCat').textContent = active.categoryTitle || 'ТЕМА';
    $('playerQPoints').textContent = String(active.effectivePoints ?? active.points ?? 0);
    const sp = specialLabel(active.type);
    const spEl = $('playerQSpecial');
    if (sp) {
      spEl.className = `special-badge player ${sp.cls}`;
      spEl.textContent = sp.text;
    } else spEl.className = 'special-badge player hidden';
    $('playerQText').textContent = active.text || '';

    const hintEl = $('playerQHint');
    if (active.hint && active.hintShown) {
      hintEl.textContent = `💡 ${active.hint}`;
      hintEl.classList.remove('hidden');
    } else hintEl.classList.add('hidden');

    const btn = $('playerBuzzerBtn');
    const status = $('playerStatusText');
    const help = $('playerBuzzerHelp');
    const blocked = !!(room.blockedPlayers && room.blockedPlayers[state.playerId]);
    const buzz = room.buzzer;

    btn.classList.remove('won');
    if (active.answerShown) {
      btn.disabled = true;
      btn.textContent = 'СТОП';
      status.textContent = `Ответ: ${active.answer || ''}`;
      help.textContent = 'ВОПРОС ЗАВЕРШЁН';
    } else if (buzz && buzz.playerId === state.playerId) {
      btn.disabled = true;
      btn.classList.add('won');
      btn.textContent = 'ТЫ!';
      status.textContent = 'Твоя очередь — отвечай вслух!';
      help.textContent = 'ТЫ БЫЛ БЫСТРЕЕ ВСЕХ';
    } else if (buzz) {
      btn.disabled = true;
      btn.textContent = 'ЗАНЯТО';
      status.textContent = `Отвечает ${buzz.name}`;
      help.textContent = 'ЖДИ РЕШЕНИЯ ВЕДУЩЕГО';
    } else if (active.assignedPlayerId && active.assignedPlayerId !== state.playerId) {
      btn.disabled = true;
      btn.textContent = 'ЖДИ';
      status.textContent = `Вопрос достался игроку: ${active.assignedPlayerName || 'соперник'}`;
      help.textContent = 'ОТВЕЧАЕТ ДРУГОЙ ИГРОК';
    } else if (active.assignedPlayerId && active.assignedPlayerId === state.playerId) {
      btn.disabled = true;
      btn.classList.add('won');
      btn.textContent = 'ТЫ!';
      status.textContent = 'Это твой вопрос — отвечай вслух!';
      help.textContent = active.type === 'cat' ? 'КОТ В МЕШКЕ ДЛЯ ТЕБЯ' : 'ТВОЯ СТАВКА ИГРАЕТ';
    } else if (blocked) {
      btn.disabled = true;
      btn.textContent = 'ПАС';
      status.textContent = 'Ты уже отвечал на этот вопрос';
      help.textContent = 'ЖДИ СЛЕДУЮЩЕГО ВОПРОСА';
    } else {
      btn.disabled = false;
      btn.textContent = 'ЖАТЬ!';
      status.textContent = '';
      help.textContent = 'НАЖМИ, КОГДА БУДЕШЬ ГОТОВ ОТВЕЧАТЬ';
    }
    syncTimerUI(room.timer);
  }

  async function pressBuzzer() {
    const room = state.room;
    if (!room || !room.activeQuestion || !state.playerId) return;
    if (room.buzzer || room.activeQuestion.answerShown || room.blockedPlayers?.[state.playerId]) return;
    if (room.activeQuestion.assignedPlayerId && room.activeQuestion.assignedPlayerId !== state.playerId) return;
    if (navigator.vibrate) try { navigator.vibrate(60); } catch { /* ignore */ }

    const payload = { playerId: state.playerId, name: state.playerName, at: Date.now() };
    let won = false;
    if (state.onlineMode && state.db) {
      try {
        const res = await state.db.ref(`rooms/${state.roomCode}/buzzer`).transaction((cur) => {
          if (cur !== null && cur !== undefined) return undefined; // already claimed
          return payload;
        });
        won = !!res.committed;
      } catch (e) {
        handleFbError(e);
        return;
      }
    } else {
      await updateRoom({ buzzer: payload });
      won = true;
    }

    if (won) {
      if (room.activeQuestion.media && room.activeQuestion.media.autoPause !== false) {
        await updateRoom({ mediaCmd: { action: 'pause', seq: Date.now() } });
      }
      if (Tamada.getCfg().enabled) {
        const line = Tamada.pickFallback('buzz', { name: state.playerName });
        await updateRoom({ tamadaText: line, tamadaSeq: Date.now() });
      }
    }
  }

  // ---------------- CLOUD PACKS SYNC ----------------
  function toArray(val) {
    if (Array.isArray(val)) return val.filter(Boolean);
    if (val && typeof val === 'object') return Object.values(val).filter(Boolean);
    return [];
  }

  function isUntouchedDefaultPack(pack) {
    return !!pack && pack.id === 'pack_default_30' && !(Number(pack.updatedAt) > 0);
  }

  function normalizePack(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const rounds = toArray(raw.rounds).map((r) => ({
      ...r,
      id: r.id || uid('rnd'),
      title: r.title || 'Раунд',
      categories: toArray(r.categories).map((c) => ({
        ...c,
        id: c.id || uid('cat'),
        title: c.title || 'Тема',
        questions: toArray(c.questions).map((q) => ({
          ...q,
          id: q.id || uid('q'),
          points: Number(q.points) || 100,
          type: q.type || 'normal',
          noPenalty: !!q.noPenalty,
          timerSec: Number(q.timerSec) || 0,
          text: q.text || '',
          answer: q.answer || '',
          altAnswers: q.altAnswers || '',
          hint: q.hint || '',
          note: q.note || '',
          karaoke: q.karaoke || '',
          media: q.media || null,
          answerMedia: q.answerMedia || null
        }))
      }))
    }));
    return {
      ...raw,
      id: raw.id || uid('pack'),
      title: raw.title || 'Без названия',
      description: raw.description || '',
      updatedAt: Number(raw.updatedAt) || 0,
      rounds
    };
  }

  function countLocalOnlyMedia(pack) {
    let count = 0;
    toArray(pack?.rounds).forEach((r) => toArray(r.categories).forEach((c) => toArray(c.questions).forEach((q) => {
      if (q.media && q.media.id && !q.media.url) count++;
      if (q.answerMedia && q.answerMedia.id && !q.answerMedia.url) count++;
    })));
    return count;
  }

  function markPackRecentlyDeleted(packId) {
    if (!packId) return;
    state.recentlyDeletedIds.add(packId);
    setTimeout(() => state.recentlyDeletedIds.delete(packId), 15000);
  }

  function getActiveUser() {
    return state.user || state.auth?.currentUser || null;
  }

  async function savePackToCloud(pack, opts = {}) {
    const user = getActiveUser();
    if (!state.onlineMode || !state.db || !user || !pack || !pack.id) return false;
    try {
      const copy = clone(pack);
      if (!opts.keepUpdatedAt) copy.updatedAt = Number(copy.updatedAt) || Date.now();
      await state.db.ref(`userPacks/${user.uid}/${copy.id}`).set(packForRoom(copy));
      if (!opts.silent) toast('Пак сохранён в облако!');
      return true;
    } catch (e) {
      handleFbError(e);
      return false;
    }
  }

  async function deletePackFromCloud(packId) {
    const user = getActiveUser();
    if (!state.onlineMode || !state.db || !user || !packId) return false;
    try {
      await state.db.ref(`userPacks/${user.uid}/${packId}`).remove();
      return true;
    } catch (e) {
      handleFbError(e);
      return false;
    }
  }

  function unsubscribeUserPacks() {
    if (state.userPacksUnsub) {
      try { state.userPacksUnsub(); } catch { /* ignore */ }
      state.userPacksUnsub = null;
    }
    state.userPacksRef = null;
  }

  function chooseBestActivePackId(wasUntouchedDefault) {
    if (!state.packs.length) return '';
    const exists = state.packs.some((p) => p.id === state.activePackId);
    if (exists && !wasUntouchedDefault) return state.activePackId;
    const candidates = state.packs.filter((p) => !isUntouchedDefaultPack(p));
    if (candidates.length) {
      candidates.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      return candidates[0].id;
    }
    return state.packs[0].id;
  }

  function applyCloudPacksSnapshot(cloudObj) {
    const cloudList = Object.values(cloudObj || {})
      .map(normalizePack)
      .filter((p) => p && !state.recentlyDeletedIds.has(p.id));
    state.cloudSyncText = `☁ в облаке: ${cloudList.length}`;
    updateAuthUI();

    const activeBefore = state.packs.find((p) => p.id === state.activePackId);
    const wasUntouchedDefault = isUntouchedDefaultPack(activeBefore);
    let changed = false;

    cloudList.forEach((cp) => {
      const idx = state.packs.findIndex((p) => p.id === cp.id);
      if (idx === -1) {
        state.packs.unshift(cp);
        changed = true;
      } else {
        const lp = state.packs[idx];
        const cloudTs = Number(cp.updatedAt) || 0;
        const localTs = Number(lp.updatedAt) || 0;
        if (cloudTs > localTs || (isUntouchedDefaultPack(lp) && !isUntouchedDefaultPack(cp))) {
          state.packs[idx] = cp;
          changed = true;
        }
      }
    });

    if (changed) {
      state.activePackId = chooseBestActivePackId(wasUntouchedDefault);
      safeSetLS(LS.activePackId, state.activePackId);
      saveLocalPacks(state.packs);
      updateHomeLabels();
      const libOpen = $('libraryModal') && !$('libraryModal').classList.contains('hidden');
      if (libOpen && state.libTab === 'local') renderLibraryLocal();
    }
  }

  function subscribeUserPacks(uidStr) {
    unsubscribeUserPacks();
    if (!state.onlineMode || !state.db || !uidStr) return;
    const ref = state.db.ref(`userPacks/${uidStr}`);
    state.userPacksRef = ref;
    const handler = (snap) => {
      const user = getActiveUser();
      if (!user || user.uid !== uidStr) return;
      applyCloudPacksSnapshot(snap.val() || {});
    };
    const errHandler = (err) => console.warn('userPacks sync error:', err);
    ref.on('value', handler, errHandler);
    state.userPacksUnsub = () => ref.off('value', handler);
  }

  async function syncUserPacksWithCloud(userObj) {
    const user = userObj || getActiveUser();
    if (!state.onlineMode || !state.db || !user || state.isSyncingCloud) return;
    const uidStr = user.uid;
    state.isSyncingCloud = true;
    state.cloudSyncText = 'синхронизация…';
    updateAuthUI();

    try {
      const snap = await state.db.ref(`userPacks/${uidStr}`).once('value');
      if (getActiveUser()?.uid !== uidStr) return;

      const cloudObj = snap.val() || {};
      const cloudMap = new Map();
      Object.values(cloudObj).forEach((raw) => {
        const np = normalizePack(raw);
        if (np && !state.recentlyDeletedIds.has(np.id)) cloudMap.set(np.id, np);
      });

      const activeBefore = state.packs.find((p) => p.id === state.activePackId);
      const wasUntouchedDefault = isUntouchedDefaultPack(activeBefore);

      let downloaded = 0;
      let updatedLocal = 0;
      const toUpload = [];

      // Pull cloud packs into local (or queue newer local version for upload)
      cloudMap.forEach((cp, id) => {
        const idx = state.packs.findIndex((p) => p.id === id);
        if (idx === -1) {
          state.packs.unshift(cp);
          downloaded++;
        } else {
          const lp = state.packs[idx];
          const cloudTs = Number(cp.updatedAt) || 0;
          const localTs = Number(lp.updatedAt) || 0;
          if (cloudTs > localTs || (isUntouchedDefaultPack(lp) && !isUntouchedDefaultPack(cp))) {
            state.packs[idx] = cp;
            updatedLocal++;
          } else if (localTs > cloudTs && !isUntouchedDefaultPack(lp)) {
            toUpload.push(lp);
          }
        }
      });

      // Push local-only non-default packs up to cloud
      state.packs.forEach((lp) => {
        if (!cloudMap.has(lp.id) && !isUntouchedDefaultPack(lp) && !state.recentlyDeletedIds.has(lp.id)) {
          toUpload.push(lp);
        }
      });

      if (downloaded || updatedLocal || wasUntouchedDefault) {
        state.activePackId = chooseBestActivePackId(wasUntouchedDefault);
        safeSetLS(LS.activePackId, state.activePackId);
        saveLocalPacks(state.packs);
      }

      let uploaded = 0;
      for (const lp of toUpload) {
        const ok = await savePackToCloud(lp, { silent: true, keepUpdatedAt: true });
        if (ok) {
          uploaded++;
          cloudMap.set(lp.id, lp);
        }
      }

      state.userPacksSyncedUid = uidStr;
      state.cloudSyncText = `☁ в облаке: ${cloudMap.size}`;
      updateAuthUI();
      updateHomeLabels();

      const libOpen = $('libraryModal') && !$('libraryModal').classList.contains('hidden');
      if (libOpen) {
        if (state.libTab === 'local') renderLibraryLocal();
        else if (state.libTab === 'cloud') renderLibraryCloud();
      }

      if (downloaded || updatedLocal || uploaded) {
        const parts = [];
        if (downloaded + updatedLocal > 0) parts.push(`загружено: ${downloaded + updatedLocal}`);
        if (uploaded > 0) parts.push(`отправлено: ${uploaded}`);
        toast(`☁ Облако синхронизировано (${parts.join(', ')})`, 4000);
      }

      subscribeUserPacks(uidStr);
    } catch (e) {
      handleFbError(e);
      state.cloudSyncText = 'ошибка синхронизации';
      updateAuthUI();
    } finally {
      state.isSyncingCloud = false;
    }
  }

  // ---------------- PACK LIBRARY ----------------
  function openLibrary() {
    $('libraryModal').classList.remove('hidden');
    const user = getActiveUser();
    if (state.onlineMode && state.db && user && !state.userPacksRef && !state.isSyncingCloud) {
      syncUserPacksWithCloud(user);
    }
    switchLibTab(state.libTab || 'local');
  }

  function switchLibTab(tab) {
    state.libTab = tab;
    $$('#libraryModal [data-lib-tab]').forEach((b) => b.classList.toggle('active', b.dataset.libTab === tab));
    $('sharedCodeBar').classList.toggle('hidden', tab !== 'shared');
    if (tab === 'local') renderLibraryLocal();
    else if (tab === 'cloud') renderLibraryCloud();
    else renderLibrarySharedHint();
  }

  function packStats(pack) {
    let q = 0; let m = 0;
    (pack.rounds || []).forEach((r) => (r.categories || []).forEach((c) => (c.questions || []).forEach((x) => {
      q++; if (x.media) m++; if (x.answerMedia) m++;
    })));
    return { rounds: (pack.rounds || []).length, questions: q, media: m };
  }

  function renderLibraryLocal() {
    const wrap = $('libraryList');
    wrap.innerHTML = '';
    state.packs.forEach((pack) => {
      const st = packStats(pack);
      const isAct = pack.id === state.activePackId;
      const item = document.createElement('div');
      item.className = `lib-item${isAct ? ' active' : ''}`;
      item.innerHTML = `
        <div class="lib-item-main">
          <b>${esc(pack.title)}${isAct ? ' · Активный' : ''}</b>
          <small>${st.rounds} раунд. · ${st.questions} заданий · медиа: ${st.media}</small>
        </div>
        <div class="lib-item-actions">
          <button class="btn btn-primary btn-small" data-act="use">Выбрать</button>
          <button class="btn btn-secondary btn-small" data-act="edit">✎ Редактор</button>
          <button class="btn btn-secondary btn-small" data-act="share">☁ Поделиться</button>
          <button class="btn btn-quiet btn-small" data-act="dup">Копия</button>
          <button class="btn btn-ghost btn-small" data-act="del">🗑</button>
        </div>
      `;
      item.querySelector('[data-act="use"]').onclick = () => selectActivePack(pack.id);
      item.querySelector('[data-act="edit"]').onclick = () => { $('libraryModal').classList.add('hidden'); openEditor(pack); };
      item.querySelector('[data-act="share"]').onclick = () => sharePackToCloud(pack);
      item.querySelector('[data-act="dup"]').onclick = async () => {
        const copy = clone(pack);
        copy.id = uid('pack');
        copy.title = `${pack.title} (копия)`;
        copy.updatedAt = Date.now();
        state.packs.unshift(copy);
        saveLocalPacks(state.packs);
        if (state.onlineMode && state.db && getActiveUser()) {
          await savePackToCloud(copy, { silent: true, keepUpdatedAt: true });
        }
        renderLibraryLocal();
        toast('Пак продублирован');
      };
      item.querySelector('[data-act="del"]').onclick = async () => {
        if (state.packs.length <= 1) return toast('Нельзя удалить последний пак.');
        if (!confirm(`Удалить пак «${pack.title}»?`)) return;
        markPackRecentlyDeleted(pack.id);
        state.packs = state.packs.filter((p) => p.id !== pack.id);
        if (state.activePackId === pack.id) state.activePackId = state.packs[0].id;
        safeSetLS(LS.activePackId, state.activePackId);
        saveLocalPacks(state.packs);
        if (state.onlineMode && state.db && getActiveUser()) {
          await deletePackFromCloud(pack.id);
        }
        renderLibraryLocal();
        updateHomeLabels();
      };
      wrap.appendChild(item);
    });
  }

  async function selectActivePack(packId) {
    state.activePackId = packId;
    safeSetLS(LS.activePackId, packId);
    const pack = getActivePack();
    if (state.roomCode && state.view === 'host') {
      await updateRoom({ pack: packForRoom(pack), usedQuestions: {}, activeQuestion: null, buzzer: null, roundIndex: 0 });
    }
    updateHomeLabels();
    renderLibraryLocal();
    toast(`Выбран пак: ${pack.title}`);
  }

  async function renderLibraryCloud() {
    const wrap = $('libraryList');
    if (!state.onlineMode || !state.db) {
      wrap.innerHTML = '<div class="muted-empty">Подключи Firebase в Настройках, чтобы пользоваться облачными паками.</div>';
      return;
    }
    if (!state.user) {
      wrap.innerHTML = '<div class="muted-empty">Войди по Email + паролю (Настройки → Аккаунт), чтобы видеть свои облачные паки.</div>';
      return;
    }
    wrap.innerHTML = '<div class="muted-empty">Загрузка из облака…</div>';
    try {
      const snap = await state.db.ref(`userPacks/${state.user.uid}`).once('value');
      const data = snap.val() || {};
      const list = Object.values(data)
        .map(normalizePack)
        .filter(Boolean)
        .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      state.cloudSyncText = `☁ в облаке: ${list.length}`;
      updateAuthUI();
      if (!list.length) {
        wrap.innerHTML = '<div class="muted-empty">В твоём облаке пока нет паков. Сохрани любой пак в редакторе — он загрузится сюда автоматически.</div>';
        return;
      }
      wrap.innerHTML = '';
      list.forEach((pack) => {
        const st = packStats(pack);
        const item = document.createElement('div');
        item.className = 'lib-item';
        item.innerHTML = `
          <div class="lib-item-main"><b>${esc(pack.title)}</b><small>${st.rounds} раунд. · ${st.questions} заданий · медиа: ${st.media}</small></div>
          <div class="lib-item-actions">
            <button class="btn btn-primary btn-small" data-act="load">Скачать себе</button>
            <button class="btn btn-ghost btn-small" data-act="del">🗑</button>
          </div>
        `;
        item.querySelector('[data-act="load"]').onclick = () => {
          upsertLocalPack(clone(pack), { keepUpdatedAt: true });
          toast(`Пак «${pack.title}» выбран и обновлён локально!`);
        };
        item.querySelector('[data-act="del"]').onclick = async () => {
          if (!confirm(`Удалить пак «${pack.title}» из облака?`)) return;
          markPackRecentlyDeleted(pack.id);
          const ok = await deletePackFromCloud(pack.id);
          if (ok) {
            if (state.packs.length > 1 && state.packs.some((p) => p.id === pack.id)) {
              state.packs = state.packs.filter((p) => p.id !== pack.id);
              if (state.activePackId === pack.id) state.activePackId = state.packs[0].id;
              safeSetLS(LS.activePackId, state.activePackId);
              saveLocalPacks(state.packs);
              updateHomeLabels();
            }
            toast(`Пак «${pack.title}» удалён из облака.`);
            renderLibraryCloud();
          }
        };
        wrap.appendChild(item);
      });
    } catch (e) {
      handleFbError(e);
      wrap.innerHTML = '<div class="muted-empty">Не удалось загрузить облачные паки.</div>';
    }
  }

  function renderLibrarySharedHint() {
    $('libraryList').innerHTML = '<div class="muted-empty">Введи 6-символьный код общего пака сверху и нажми «Найти».</div>';
  }

  async function sharePackToCloud(pack) {
    if (!state.onlineMode || !state.db) return toast('Firebase не подключён.');
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    try {
      await state.db.ref(`sharedPacks/${code}`).set(packForRoom(pack));
      copyText(code, `Код общего пака скопирован: ${code}`);
    } catch (e) { handleFbError(e); }
  }

  async function loadSharedPack() {
    const code = ($('sharedPackCodeInput').value || '').trim().toUpperCase();
    if (!code) return toast('Введи код пака.');
    if (!state.onlineMode || !state.db) return toast('Firebase не подключён.');
    try {
      const snap = await state.db.ref(`sharedPacks/${code}`).once('value');
      if (!snap.exists()) return toast('Пак с таким кодом не найден.');
      const pack = normalizePack(snap.val());
      if (!pack) return toast('Пак повреждён или имеет неверный формат.');
      pack.id = uid('pack');
      upsertLocalPack(pack);
      if (state.onlineMode && state.db && getActiveUser()) {
        await savePackToCloud(pack, { silent: true, keepUpdatedAt: true });
      }
      switchLibTab('local');
      toast(`Загружен пак «${pack.title}»!`);
    } catch (e) { handleFbError(e); }
  }

  function upsertLocalPack(pack, opts = {}) {
    if (!pack) return;
    const idx = state.packs.findIndex((p) => p.id === pack.id);
    if (!opts.keepUpdatedAt) pack.updatedAt = Date.now();
    if (idx >= 0) state.packs[idx] = pack;
    else state.packs.unshift(pack);
    if (opts.activate !== false) {
      state.activePackId = pack.id;
      safeSetLS(LS.activePackId, pack.id);
    }
    saveLocalPacks(state.packs);
    updateHomeLabels();
  }

  // ---------------- MEDIA UPLOAD ----------------
  function detectKindFromUrlOrName(str, fallback = 'image') {
    const clean = String(str || '').split(/[?#]/)[0].toLowerCase();
    if (/\.(mp4|webm|mov|m4v|mkv|ogv)$/.test(clean)) return 'video';
    if (/\.(mp3|wav|ogg|m4a|aac|flac|opus)$/.test(clean)) return 'audio';
    if (/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/.test(clean)) return 'image';
    return fallback;
  }

  async function uploadMediaFile(file) {
    const cfg = getStorageCfg();
    const kind = file.type.startsWith('video/')
      ? 'video'
      : file.type.startsWith('audio/')
        ? 'audio'
        : file.type.startsWith('image/')
          ? 'image'
          : detectKindFromUrlOrName(file.name, 'image');
    const wantSb = (cfg.backend === 'supabase' || cfg.backend === 'auto') && cfg.supabaseUrl && cfg.supabaseAnonKey;
    if (wantSb) {
      try {
        const rawExt = file.name && file.name.includes('.') ? file.name.split('.').pop() : 'bin';
        const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
        const path = `${uid('f')}.${ext}`;
        const bucket = cfg.supabaseBucket || 'svoya-media';
        const base = cfg.supabaseUrl.replace(/\/$/, '');
        const res = await fetch(`${base}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeURIComponent(path)}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.supabaseAnonKey}`,
            apikey: cfg.supabaseAnonKey,
            'x-upsert': 'true',
            'Content-Type': file.type || 'application/octet-stream'
          },
          body: file
        });
        if (!res.ok) {
          const detail = (await res.text().catch(() => '')).slice(0, 140);
          throw new Error(`Supabase HTTP ${res.status}${detail ? ': ' + detail : ''}`);
        }
        const url = `${base}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodeURIComponent(path)}`;
        return { id: null, url, kind, name: file.name, startSec: 0, endSec: 0, blind: false, autoPause: true };
      } catch (e) {
        toast(`Supabase ошибка, сохраняю локально: ${e.message}`, 5500);
      }
    }
    if (cfg.backend === 'firebase' && state.fbStorage) {
      try {
        const path = `svoya/${uid('f')}_${file.name.replace(/[^\w.-]+/g, '_')}`;
        const ref = state.fbStorage.ref().child(path);
        await ref.put(file);
        const url = await ref.getDownloadURL();
        return { id: null, url, kind, name: file.name, startSec: 0, endSec: 0, blind: false, autoPause: true };
      } catch (e) {
        toast(`Firebase Storage недоступен, сохраняю локально: ${e.message}`);
      }
    }
    const rec = await MediaDB.put(file);
    return { id: rec.id, url: '', kind, name: file.name, startSec: 0, endSec: 0, blind: false, autoPause: true };
  }

  // ---------------- ZIP / JSON EXPORT & IMPORT ----------------
  async function exportPackZip(pack) {
    if (typeof JSZip === 'undefined') return toast('JSZip не загрузился — используй JSON экспорт.');
    const zip = new JSZip();
    const copy = clone(pack);
    const mediaFolder = zip.folder('media');
    const seen = new Set();

    async function packOne(m) {
      if (!m || !m.id || seen.has(m.id)) return;
      seen.add(m.id);
      const rec = await MediaDB.get(m.id);
      if (rec && rec.blob) {
        const ext = (rec.name || '').split('.').pop() || 'bin';
        const fn = `${m.id}.${ext}`;
        mediaFolder.file(fn, rec.blob);
        m._zipFile = `media/${fn}`;
        m._mime = rec.type || 'application/octet-stream';
      }
    }

    for (const r of (copy.rounds || [])) {
      for (const c of (r.categories || [])) {
        for (const q of (c.questions || [])) {
          await packOne(q.media);
          await packOne(q.answerMedia);
        }
      }
    }
    zip.file('pack.json', JSON.stringify(copy, null, 2));
    toast('Упаковываю архив…');
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, `${safeFilename(pack.title)}.svoya.zip`);
    toast('Пак экспортирован в .svoya.zip!');
  }

  function exportPackJson(pack) {
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${safeFilename(pack.title)}.json`);
  }

  function safeFilename(s) {
    return String(s || 'pack').replace(/[^\wа-яА-ЯёЁ-]+/g, '_').slice(0, 48) || 'pack';
  }

  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  async function importPackFile(file) {
    if (!file) return;
    try {
      let pack;
      if (file.name.toLowerCase().endsWith('.zip')) {
        if (typeof JSZip === 'undefined') return toast('JSZip недоступен');
        const zip = await JSZip.loadAsync(file);
        const pf = zip.file('pack.json');
        if (!pf) return toast('В архиве не найден pack.json');
        pack = JSON.parse(await pf.async('text'));

        async function unpackOne(m) {
          if (!m || !m._zipFile) return;
          const entry = zip.file(m._zipFile);
          if (!entry) return;
          const buf = await entry.async('blob');
          const typed = new File([buf], m.name || m._zipFile.split('/').pop(), { type: m._mime || 'application/octet-stream' });
          const id = m.id || uid('media');
          await MediaDB.put(typed, id);
          m.id = id;
          delete m._zipFile;
          delete m._mime;
        }
        for (const r of (pack.rounds || [])) {
          for (const c of (r.categories || [])) {
            for (const q of (c.questions || [])) {
              await unpackOne(q.media);
              await unpackOne(q.answerMedia);
            }
          }
        }
      } else {
        pack = JSON.parse(await file.text());
      }
      if (!pack || !Array.isArray(pack.rounds)) return toast('Неверный формат пака');
      pack = normalizePack(pack);
      pack.id = uid('pack');
      upsertLocalPack(pack);
      if (state.onlineMode && state.db && getActiveUser()) {
        await savePackToCloud(pack, { silent: true, keepUpdatedAt: true });
      }
      if (!$('editorModal').classList.contains('hidden')) openEditor(pack);
      else renderLibraryLocal();
      const localMediaCnt = countLocalOnlyMedia(pack);
      toast(`Импортирован пак: ${pack.title}${localMediaCnt ? ` (локальных медиа: ${localMediaCnt})` : ''}`);
    } catch (e) {
      toast(`Ошибка импорта: ${e.message}`);
    }
  }

  // ---------------- DEEP STUDIO EDITOR ----------------
  function openEditor(pack) {
    state.edPack = clone(pack || getActivePack());
    state.edRoundIdx = 0;
    state.edSelected = null;
    if (state.edPack.rounds?.[0]?.categories?.[0]?.questions?.[0]) {
      state.edSelected = { rIdx: 0, cIdx: 0, qIdx: 0 };
    }
    $('edPackTitle').value = state.edPack.title || '';
    $('edPackDesc').value = state.edPack.description || '';
    $('editorModal').classList.remove('hidden');
    renderEditor();
  }

  function renderEditor() {
    const p = state.edPack;
    if (!p) return;
    if (state.edRoundIdx >= p.rounds.length) state.edRoundIdx = Math.max(0, p.rounds.length - 1);

    // Stats
    const st = packStats(p);
    $('edPackStats').textContent = `${st.rounds} раунд. · ${st.questions} заданий · медиа: ${st.media}`;

    // Round tabs
    const rTabs = $('edRoundTabs');
    rTabs.innerHTML = '';
    p.rounds.forEach((r, idx) => {
      const btn = document.createElement('button');
      btn.className = `round-tab${idx === state.edRoundIdx ? ' active' : ''}`;
      btn.textContent = r.title || `Раунд ${idx + 1}`;
      btn.onclick = () => {
        state.edRoundIdx = idx;
        state.edSelected = r.categories?.[0]?.questions?.[0] ? { rIdx: idx, cIdx: 0, qIdx: 0 } : null;
        renderEditor();
      };
      rTabs.appendChild(btn);
    });

    // Tree
    const tree = $('edTree');
    tree.innerHTML = '';
    const round = p.rounds[state.edRoundIdx];
    if (round) {
      (round.categories || []).forEach((cat, cIdx) => {
        const grp = document.createElement('div');
        grp.className = 'ed-cat-group';
        const head = document.createElement('div');
        head.className = 'ed-cat-head';
        head.innerHTML = `
          <b title="${esc(cat.title)}">${esc(cat.title)}</b>
          <div style="display:flex;gap:4px">
            <button class="tiny-btn" data-act="ren" title="Переименовать">✎</button>
            <button class="tiny-btn" data-act="addq" title="Добавить вопрос">+</button>
            <button class="tiny-btn del" data-act="del" title="Удалить тему">×</button>
          </div>
        `;
        head.querySelector('[data-act="ren"]').onclick = () => {
          const val = prompt('Название темы:', cat.title);
          if (val && val.trim()) { cat.title = val.trim(); renderEditor(); }
        };
        head.querySelector('[data-act="addq"]').onclick = () => {
          const lastPts = cat.questions?.length ? Number(cat.questions[cat.questions.length - 1].points) || 0 : 0;
          const step = (state.edRoundIdx + 1) * 100;
          cat.questions = cat.questions || [];
          cat.questions.push({
            id: uid('q'), points: lastPts + step, type: 'normal', noPenalty: false, timerSec: 25,
            text: 'Новый вопрос', answer: 'Ответ', altAnswers: '', hint: '', note: '', karaoke: '', media: null, answerMedia: null
          });
          state.edSelected = { rIdx: state.edRoundIdx, cIdx, qIdx: cat.questions.length - 1 };
          renderEditor();
        };
        head.querySelector('[data-act="del"]').onclick = () => {
          if (!confirm(`Удалить тему «${cat.title}»?`)) return;
          round.categories.splice(cIdx, 1);
          state.edSelected = null;
          renderEditor();
        };
        grp.appendChild(head);

        const qList = document.createElement('div');
        qList.className = 'ed-q-list';
        (cat.questions || []).forEach((q, qIdx) => {
          const btn = document.createElement('button');
          const sel = state.edSelected && state.edSelected.rIdx === state.edRoundIdx && state.edSelected.cIdx === cIdx && state.edSelected.qIdx === qIdx;
          btn.className = `ed-q-item${sel ? ' active' : ''}`;
          btn.innerHTML = `<span class="ed-q-pts">${esc(q.points)}</span><span>${esc(q.text || '(пусто)')}</span>`;
          btn.onclick = () => { state.edSelected = { rIdx: state.edRoundIdx, cIdx, qIdx }; renderEditor(); };
          qList.appendChild(btn);
        });
        grp.appendChild(qList);
        tree.appendChild(grp);
      });
    }

    renderInspector();
  }

  function getSelectedQuestion() {
    const s = state.edSelected;
    if (!s) return null;
    const cat = state.edPack?.rounds?.[s.rIdx]?.categories?.[s.cIdx];
    const q = cat?.questions?.[s.qIdx];
    return q ? { round: state.edPack.rounds[s.rIdx], cat, q, ...s } : null;
  }

  function renderInspector() {
    const box = $('edInspector');
    const info = getSelectedQuestion();
    if (!info) {
      box.innerHTML = '<div class="empty-state"><span class="empty-orb">✎</span><b>Выбери задание слева</b><small>Или добавь тему и вопрос.</small></div>';
      return;
    }
    const { cat, q, cIdx, qIdx } = info;
    const m = q.media;
    const am = q.answerMedia;

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span class="section-kicker" style="margin:0">ТЕМА: ${esc(cat.title)}</span>
        <div style="display:flex;gap:6px">
          <button class="btn btn-quiet btn-small" id="inspDupBtn">Копировать вопрос</button>
          <button class="btn btn-ghost btn-small" id="inspDelBtn">Удалить вопрос</button>
        </div>
      </div>

      <div class="insp-grid-3">
        <div class="insp-field"><label>Очки</label><input id="inspPoints" type="number" step="50" class="text-input" value="${esc(q.points)}" /></div>
        <div class="insp-field"><label>Тип задания</label>
          <select id="inspType" class="text-input">
            <option value="normal" ${q.type === 'normal' ? 'selected' : ''}>Обычный</option>
            <option value="cat" ${q.type === 'cat' ? 'selected' : ''}>Кот в мешке</option>
            <option value="auction" ${q.type === 'auction' ? 'selected' : ''}>Аукцион</option>
            <option value="blitz" ${q.type === 'blitz' ? 'selected' : ''}>Блиц</option>
          </select>
        </div>
        <div class="insp-field"><label>Таймер (сек., 0=выкл)</label><input id="inspTimer" type="number" min="0" max="300" class="text-input" value="${esc(q.timerSec || 0)}" /></div>
      </div>

      <label class="checkbox-row" style="margin:2px 0"><input type="checkbox" id="inspNoPenalty" ${q.noPenalty ? 'checked' : ''} /> Без штрафа (не списывать очки при неверном ответе)</label>

      <div class="insp-field"><label>Текст вопроса</label><textarea id="inspText" class="text-input" rows="3">${esc(q.text || '')}</textarea></div>

      <div class="insp-grid">
        <div class="insp-field"><label>Правильный ответ</label><input id="inspAnswer" class="text-input" value="${esc(q.answer || '')}" /></div>
        <div class="insp-field"><label>Доп. варианты ответа</label><input id="inspAlt" class="text-input" value="${esc(q.altAnswers || '')}" placeholder="через запятую" /></div>
      </div>

      <div class="insp-grid">
        <div class="insp-field"><label>Подсказка (показывается по кнопке)</label><input id="inspHint" class="text-input" value="${esc(q.hint || '')}" /></div>
        <div class="insp-field"><label>Заметка ведущему (только на пульте)</label><input id="inspNote" class="text-input" value="${esc(q.note || '')}" /></div>
      </div>

      <div class="insp-field"><label>Текст караоке / строки песни (необязательно)</label><textarea id="inspKaraoke" class="text-input" rows="2">${esc(q.karaoke || '')}</textarea></div>

      <div class="insp-field">
        <label>Медиа к вопросу (картинка / аудио / видео)</label>
        <div class="dropzone" id="inspDrop">Перетащи файл сюда или нажми, чтобы выбрать (MP4, MP3, PNG, JPG)<input id="inspFile" type="file" accept="image/*,audio/*,video/*" hidden /></div>
        <div class="insp-grid" style="margin-top:8px">
          <input id="inspMediaUrl" class="text-input" placeholder="Или прямая ссылка https://..." value="${esc(m?.url || '')}" />
          <select id="inspMediaKind" class="text-input">
            <option value="image" ${m?.kind === 'image' ? 'selected' : ''}>Картинка</option>
            <option value="audio" ${m?.kind === 'audio' ? 'selected' : ''}>Аудио</option>
            <option value="video" ${m?.kind === 'video' ? 'selected' : ''}>Видео</option>
          </select>
        </div>
        <div class="insp-grid-3" style="margin-top:8px">
          <div class="insp-field"><label>Старт (сек)</label><input id="inspStart" type="number" min="0" step="1" class="text-input" value="${esc(m?.startSec || 0)}" /></div>
          <div class="insp-field"><label>Конец (сек, 0=весь)</label><input id="inspEnd" type="number" min="0" step="1" class="text-input" value="${esc(m?.endSec || 0)}" /></div>
          <div class="insp-field" style="display:flex;align-items:flex-end;gap:6px"><button class="btn btn-quiet btn-small btn-full" id="inspClearMediaBtn">Убрать медиа</button></div>
        </div>
        <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:6px">
          <label class="checkbox-row" style="margin:0"><input type="checkbox" id="inspBlind" ${m?.blind ? 'checked' : ''} /> «Только звук» (скрыть видео до команды ведущего)</label>
          <label class="checkbox-row" style="margin:0"><input type="checkbox" id="inspAutoPause" ${m?.autoPause !== false ? 'checked' : ''} /> Автопауза при нажатии кнопки</label>
        </div>
        <div class="insp-media-preview" id="inspMediaPreview"></div>
      </div>

      <div class="insp-field">
        <label>Медиа к ответу (необязательно)</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="inspAnsUrl" class="text-input" style="flex:1" placeholder="Ссылка https://... на картинку/видео ответа" value="${esc(am?.url || '')}" />
          <button class="btn btn-secondary btn-small" id="inspAnsPickBtn">📁 Файл</button>
          <button class="btn btn-quiet btn-small" id="inspAnsClearBtn">Убрать</button>
          <input id="inspAnsFile" type="file" accept="image/*,audio/*,video/*" hidden />
        </div>
        <small style="color:#9aa8c4">${am?.name ? `Прикреплено: ${esc(am.name)}` : 'Нет файла ответа'}</small>
      </div>
    `;

    // Bind fields
    $('inspPoints').oninput = (e) => { q.points = Number(e.target.value) || 0; renderTreePts(); };
    $('inspType').onchange = (e) => { q.type = e.target.value; };
    $('inspTimer').oninput = (e) => { q.timerSec = Number(e.target.value) || 0; };
    $('inspNoPenalty').onchange = (e) => { q.noPenalty = e.target.checked; };
    $('inspText').oninput = (e) => { q.text = e.target.value; renderTreePts(); };
    $('inspAnswer').oninput = (e) => { q.answer = e.target.value; };
    $('inspAlt').oninput = (e) => { q.altAnswers = e.target.value; };
    $('inspHint').oninput = (e) => { q.hint = e.target.value; };
    $('inspNote').oninput = (e) => { q.note = e.target.value; };
    $('inspKaraoke').oninput = (e) => { q.karaoke = e.target.value; };

    function ensureMedia() {
      if (!q.media) q.media = { id: null, url: '', kind: $('inspMediaKind').value || 'image', name: '', startSec: 0, endSec: 0, blind: false, autoPause: true };
      return q.media;
    }
    $('inspMediaUrl').oninput = (e) => {
      const val = e.target.value.trim();
      if (!val && !q.media?.id) { q.media = null; renderInspPreview(null); return; }
      ensureMedia().url = val;
      if (val) {
        q.media.name = val.split(/[?#]/)[0].split('/').pop().slice(0, 40);
        const guessed = detectKindFromUrlOrName(val, '');
        if (guessed) {
          q.media.kind = guessed;
          $('inspMediaKind').value = guessed;
        }
      }
      renderInspPreview(q.media);
    };
    $('inspMediaKind').onchange = (e) => { ensureMedia().kind = e.target.value; renderInspPreview(q.media); };
    $('inspStart').oninput = (e) => { ensureMedia().startSec = Number(e.target.value) || 0; };
    $('inspEnd').oninput = (e) => { ensureMedia().endSec = Number(e.target.value) || 0; };
    $('inspBlind').onchange = (e) => { ensureMedia().blind = e.target.checked; };
    $('inspAutoPause').onchange = (e) => { ensureMedia().autoPause = e.target.checked; };
    $('inspClearMediaBtn').onclick = () => { q.media = null; renderInspector(); };

    const dz = $('inspDrop');
    const fi = $('inspFile');
    dz.onclick = () => fi.click();
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('drag'); };
    dz.ondragleave = () => dz.classList.remove('drag');
    dz.ondrop = async (e) => {
      e.preventDefault();
      dz.classList.remove('drag');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      toast('Сохраняю медиафайл…');
      q.media = await uploadMediaFile(file);
      toast('Медиа прикреплено!');
      renderInspector();
    };
    fi.onchange = async () => {
      const file = fi.files?.[0];
      if (!file) return;
      toast('Сохраняю медиафайл…');
      q.media = await uploadMediaFile(file);
      toast('Медиа прикреплено!');
      renderInspector();
    };

    $('inspAnsUrl').oninput = (e) => {
      const v = e.target.value.trim();
      if (!v && !q.answerMedia?.id) { q.answerMedia = null; return; }
      q.answerMedia = q.answerMedia || { id: null, url: '', kind: 'image', name: '' };
      q.answerMedia.url = v;
      q.answerMedia.name = v.split(/[?#]/)[0].split('/').pop().slice(0, 40);
      const guessed = detectKindFromUrlOrName(v, '');
      if (guessed) q.answerMedia.kind = guessed;
    };
    $('inspAnsPickBtn').onclick = () => $('inspAnsFile').click();
    $('inspAnsFile').onchange = async () => {
      const file = $('inspAnsFile').files?.[0];
      if (!file) return;
      q.answerMedia = await uploadMediaFile(file);
      toast('Медиа ответа прикреплено!');
      renderInspector();
    };
    $('inspAnsClearBtn').onclick = () => { q.answerMedia = null; renderInspector(); };

    $('inspDupBtn').onclick = () => {
      const dup = clone(q);
      dup.id = uid('q');
      cat.questions.splice(qIdx + 1, 0, dup);
      state.edSelected = { rIdx: state.edRoundIdx, cIdx, qIdx: qIdx + 1 };
      renderEditor();
    };
    $('inspDelBtn').onclick = () => {
      if (!confirm('Удалить этот вопрос?')) return;
      cat.questions.splice(qIdx, 1);
      state.edSelected = null;
      renderEditor();
    };

    renderInspPreview(q.media);
  }

  function renderTreePts() {
    // Update selected tree row text live without rebuilding inspector focus
    const activeBtn = document.querySelector('#edTree .ed-q-item.active');
    const info = getSelectedQuestion();
    if (activeBtn && info) {
      activeBtn.innerHTML = `<span class="ed-q-pts">${esc(info.q.points)}</span><span>${esc(info.q.text || '(пусто)')}</span>`;
    }
  }

  const _inspUrls = [];
  async function renderInspPreview(media) {
    const box = $('inspMediaPreview');
    if (!box) return;
    clearObjectUrls(_inspUrls);
    box.innerHTML = '';
    if (!media) return;
    const src = await resolveMediaSrc(media, _inspUrls);
    if (!src) return;
    const el = createMediaEl(media, src, { controls: true });
    if (el) box.appendChild(el);
  }

  function validateEditorPack() {
    const p = state.edPack;
    if (!p) return;
    const issues = [];
    (p.rounds || []).forEach((r, rIdx) => {
      if (!r.categories?.length) issues.push(`Раунд «${r.title}»: нет тем`);
      (r.categories || []).forEach((c) => {
        if (!c.questions?.length) issues.push(`Тема «${c.title}» (раунд ${rIdx + 1}): нет вопросов`);
        (c.questions || []).forEach((q) => {
          if (!String(q.text || '').trim()) issues.push(`${c.title} / ${q.points}: пустой текст вопроса`);
          if (!String(q.answer || '').trim()) issues.push(`${c.title} / ${q.points}: пустой ответ`);
        });
      });
    });
    if (!issues.length) toast('✓ Пак полностью проверен — ошибок не найдено!', 3500);
    else alert(`Найдены замечания (${issues.length}):\n\n• ` + issues.slice(0, 15).join('\n• '));
  }

  // ---------------- TV PREVIEW MODAL ----------------
  async function renderPreviewModal() {
    const info = getSelectedQuestion();
    if (!info) return toast('Сначала выбери вопрос слева.');
    const q = info.q;
    $('previewModal').classList.remove('hidden');
    const stage = $('previewTvStage');
    stage.innerHTML = `
      <div class="tv-question-meta"><span>${esc(info.cat.title)}</span><b>${esc(q.points)}</b></div>
      <div class="tv-question-text" style="font-size:28px">${esc(q.text)}</div>
    `;
    if (q.hint && state.edPreviewHint) {
      const h = document.createElement('div');
      h.className = 'tv-hint-banner';
      h.style.fontSize = '16px';
      h.textContent = `💡 Подсказка: ${q.hint}`;
      stage.appendChild(h);
    }
    if (q.media) {
      if (q.media.kind === 'video' && q.media.blind && state.edPreviewBlind) {
        const b = document.createElement('div');
        b.className = 'tv-blind-cover';
        b.innerHTML = '<div class="blind-icon">🎧</div><b>СЛУШАЙТЕ ВНИМАТЕЛЬНО</b><small>Видео скрыто до команды ведущего</small>';
        stage.appendChild(b);
      } else {
        const src = await resolveMediaSrc(q.media, _inspUrls);
        if (src) {
          const el = createMediaEl(q.media, src, { controls: true });
          if (el) stage.appendChild(el);
        }
      }
    }
    if (state.edPreviewAns) {
      const a = document.createElement('div');
      a.className = 'tv-question-answer';
      a.style.fontSize = '22px';
      a.textContent = `Ответ: ${q.answer}`;
      stage.appendChild(a);
    }
  }

  // ---------------- SETTINGS MODAL ----------------
  function openSettings(tab = 'account') {
    const rawFb = safeGetLS(LS.fbOverride);
    const fbObj = rawFb && rawFb !== '__LOCAL__' ? rawFb : JSON.stringify(getDefaultFirebaseCfg() || {}, null, 2);
    $('firebaseConfigInput').value = fbObj;

    const st = getStorageCfg();
    $('storageBackendSelect').value = st.backend || 'auto';
    $('sbUrlInput').value = st.supabaseUrl || '';
    $('sbKeyInput').value = st.supabaseAnonKey || '';
    $('sbBucketInput').value = st.supabaseBucket || 'svoya-media';

    const ai = Tamada.getCfg();
    $('cfgTamadaDefault').checked = ai.enabled;
    $('cfgVoiceDefault').checked = ai.voiceEnabled;
    $('cfgTamadaApiKey').value = ai.apiKey;
    $('cfgTamadaModel').value = ai.model;
    $('cfgTamadaPersona').value = ai.persona;
    $('cfgTamadaGuests').value = ai.guests;
    $('cfgTamadaRate').value = String(ai.rate);
    $('cfgRateVal').textContent = ai.rate.toFixed(2);
    $('cfgTamadaPitch').value = String(ai.pitch);
    $('cfgPitchVal').textContent = ai.pitch.toFixed(2);

    updateAuthUI();
    $('settingsModal').classList.remove('hidden');
    $$('#settingsModal [data-set-tab]').forEach((b) => b.classList.toggle('active', b.dataset.setTab === tab));
    $$('#settingsModal [data-set-pane]').forEach((p) => p.classList.toggle('hidden', p.dataset.setPane !== tab));
  }

  // ---------------- WIRE EVENTS ----------------
  function bindEvents() {
    // Modal close buttons
    $$('[data-close]').forEach((btn) => {
      btn.onclick = () => $(btn.dataset.close)?.classList.add('hidden');
    });
    $$('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => { if (e.target === bg) bg.classList.add('hidden'); });
    });

    // Topbar
    $('homeBrand').onclick = (e) => { e.preventDefault(); showView('home'); };
    $('playerHome').onclick = (e) => { e.preventDefault(); showView('home'); };
    $('libraryTopBtn').onclick = openLibrary;
    $('settingsOpen').onclick = () => openSettings('account');

    // Home
    $('createRoomBtn').onclick = createRoom;
    $('homeEditPackBtn').onclick = () => openEditor(getActivePack());
    $('homeLibraryBtn').onclick = openLibrary;
    $('joinRoomScroll').onclick = () => $('joinStrip').scrollIntoView({ behavior: 'smooth' });
    $('homeJoinBtn').onclick = () => joinRoomAsPlayer($('homeJoinCode').value, $('homeJoinName').value);

    // Join view
    $('joinSubmitBtn').onclick = () => joinRoomAsPlayer($('joinCode').value, $('joinName').value);
    $('joinBackBtn').onclick = () => showView('home');

    // Host
    $('hostLibraryBtn').onclick = openLibrary;
    $('editPackBtn').onclick = () => openEditor(state.room?.pack ? clone(state.room.pack) : getActivePack());
    $('openTVBtn').onclick = () => window.open(getTVUrl(state.roomCode), '_blank');
    $('endRoomBtn').onclick = endRoom;
    $('copyInviteBtn').onclick = () => copyText(getPlayerUrl(state.roomCode), 'Ссылка игрока скопирована!');
    $('copyTVBtn').onclick = () => copyText(getTVUrl(state.roomCode), 'Ссылка ТВ скопирована!');
    $('addBotBtn').onclick = addBot;

    $('tamadaEnabled').checked = Tamada.getCfg().enabled;
    $('voiceEnabled').checked = Tamada.getCfg().voiceEnabled;
    $('tamadaEnabled').onchange = (e) => safeSetLS(LS.tamadaEnabled, String(e.target.checked));
    $('voiceEnabled').onchange = (e) => safeSetLS(LS.voiceEnabled, String(e.target.checked));
    $('testTamadaBtn').onclick = () => Tamada.react('joke', {}, { force: true });

    // Host media remote
    $('mcPlayBtn').onclick = () => updateRoom({ mediaCmd: { action: 'play', seq: Date.now() } });
    $('mcPauseBtn').onclick = () => updateRoom({ mediaCmd: { action: 'pause', seq: Date.now() } });
    $('mcRestartBtn').onclick = () => updateRoom({ mediaCmd: { action: 'restart', seq: Date.now() } });
    $('mcToggleVideoBtn').onclick = () => {
      const cur = !!state.room?.activeQuestion?.videoRevealed;
      updateRoom({ 'activeQuestion/videoRevealed': !cur });
    };

    // Host timer
    $('hostTimerStartBtn').onclick = () => {
      const sec = Number(state.room?.activeQuestion?.timerSec) || 30;
      updateRoom({ timer: { durationSec: sec, endsAt: Date.now() + sec * 1000 } });
    };
    $('hostTimerStopBtn').onclick = () => updateRoom({ timer: null });

    // Cat / Auction assign
    $('hostCatAssignBtn').onclick = () => {
      const pid = $('hostCatPlayerSelect').value;
      const p = state.room?.players?.[pid];
      if (!p) return toast('Нет игроков.');
      updateRoom({ 'activeQuestion/assignedPlayerId': pid, 'activeQuestion/assignedPlayerName': p.name, buzzer: null });
      toast(`Кот передан игроку ${p.name}!`);
    };
    $('hostAuctionApplyBtn').onclick = () => {
      const stake = Math.max(0, Number($('hostStakeInput').value) || 0);
      const pid = $('hostAuctionPlayerSelect').value;
      const p = state.room?.players?.[pid];
      const patch = { 'activeQuestion/effectivePoints': stake };
      if (p) {
        patch['activeQuestion/assignedPlayerId'] = pid;
        patch['activeQuestion/assignedPlayerName'] = p.name;
      }
      updateRoom(patch);
      toast(`Ставка задана: ${stake}`);
    };

    // TV unlock
    $('tvUnlockBtn').onclick = () => {
      state.tvUnlocked = true;
      $('tvUnlockOverlay').classList.add('hidden');
      Tamada.loadVoices();
      const el = $('tvActiveMediaEl');
      if (el && typeof el.play === 'function') { el.play().then(() => el.pause()).catch(() => {}); }
      toast('Звук на ТВ разблокирован!');
    };

    // Player
    $('playerBuzzerBtn').onclick = pressBuzzer;
    $('leavePlayerBtn').onclick = leavePlayerRoom;

    // Library tabs & actions
    $$('#libraryModal [data-lib-tab]').forEach((b) => b.onclick = () => switchLibTab(b.dataset.libTab));
    $('libNewPackBtn').onclick = () => {
      const np = createEmptyPack('Мой новый пак');
      upsertLocalPack(np);
      if (state.onlineMode && state.db && getActiveUser()) {
        savePackToCloud(np, { silent: true, keepUpdatedAt: true });
      }
      $('libraryModal').classList.add('hidden');
      openEditor(np);
    };
    $('libImportZipBtn').onclick = () => $('libImportInput').click();
    $('libImportInput').onchange = () => { importPackFile($('libImportInput').files?.[0]); $('libImportInput').value = ''; };
    $('sharedPackLoadBtn').onclick = loadSharedPack;

    // Editor actions
    $('edPackTitle').oninput = (e) => { if (state.edPack) state.edPack.title = e.target.value; };
    $('edPackDesc').oninput = (e) => { if (state.edPack) state.edPack.description = e.target.value; };
    $('edValidateBtn').onclick = validateEditorPack;
    $('edPreviewTvBtn').onclick = () => {
      state.edPreviewBlind = true; state.edPreviewHint = false; state.edPreviewAns = false;
      renderPreviewModal();
    };
    $('pvToggleBlindBtn').onclick = () => { state.edPreviewBlind = !state.edPreviewBlind; renderPreviewModal(); };
    $('pvToggleHintBtn').onclick = () => { state.edPreviewHint = !state.edPreviewHint; renderPreviewModal(); };
    $('pvToggleAnswerBtn').onclick = () => { state.edPreviewAns = !state.edPreviewAns; renderPreviewModal(); };

    $('edExportZipBtn').onclick = () => state.edPack && exportPackZip(state.edPack);
    $('edExportJsonBtn').onclick = () => state.edPack && exportPackJson(state.edPack);
    $('edImportBtn').onclick = () => $('packFileInput').click();
    $('packFileInput').onchange = () => { importPackFile($('packFileInput').files?.[0]); $('packFileInput').value = ''; };

    $('edSaveCloudBtn').onclick = async () => {
      if (!state.onlineMode || !state.db) return toast('Подключи Firebase.');
      const user = getActiveUser();
      if (!user) return toast('Сначала войди в аккаунт (Настройки → Аккаунт).');
      if (!state.edPack) return;
      if ($('edPackTitle')) state.edPack.title = $('edPackTitle').value;
      if ($('edPackDesc')) state.edPack.description = $('edPackDesc').value;
      const packToSave = clone(state.edPack);
      packToSave.updatedAt = Date.now();
      state.edPack.updatedAt = packToSave.updatedAt;
      upsertLocalPack(packToSave, { keepUpdatedAt: true });
      const ok = await savePackToCloud(packToSave, { silent: true, keepUpdatedAt: true });
      if (ok) {
        const localMediaCnt = countLocalOnlyMedia(packToSave);
        toast(localMediaCnt
          ? `Пак сохранён в облако! Но ${localMediaCnt} медиа хранятся только на этом устройстве.`
          : 'Пак сохранён локально и в облако!');
      }
    };

    $('savePackBtn').onclick = async () => {
      if (!state.edPack) return;
      if ($('edPackTitle')) state.edPack.title = $('edPackTitle').value;
      if ($('edPackDesc')) state.edPack.description = $('edPackDesc').value;
      const packToSave = clone(state.edPack);
      packToSave.updatedAt = Date.now();
      state.edPack.updatedAt = packToSave.updatedAt;
      upsertLocalPack(packToSave, { keepUpdatedAt: true });

      const user = getActiveUser();
      let cloudAttempted = false;
      let cloudOk = false;
      if (state.onlineMode && state.db && user) {
        cloudAttempted = true;
        cloudOk = await savePackToCloud(packToSave, { silent: true, keepUpdatedAt: true });
      }
      if (state.roomCode && state.view === 'host') {
        await updateRoom({ pack: packForRoom(packToSave) });
      }

      if (cloudAttempted && cloudOk) {
        const localMediaCnt = countLocalOnlyMedia(packToSave);
        toast(localMediaCnt
          ? `Пак сохранён и отправлен в облако! (${localMediaCnt} медиа — только локально, загрузи через Supabase для ТВ)`
          : 'Пак сохранён локально и в облаке!', localMediaCnt ? 5000 : 3200);
      } else if (cloudAttempted && !cloudOk) {
        toast('Пак сохранён локально, но в облако не отправился — проверь консоль F12.', 5000);
      } else {
        toast('Пак сохранён локально! (Войди в аккаунт для синхронизации в облако)');
      }
      $('editorModal').classList.add('hidden');
    };

    $('edAddRoundBtn').onclick = () => {
      const n = state.edPack.rounds.length + 1;
      state.edPack.rounds.push({ id: uid('rnd'), title: `Раунд ${n}`, categories: [] });
      state.edRoundIdx = n - 1;
      state.edSelected = null;
      renderEditor();
    };
    $('edRenameRoundBtn').onclick = () => {
      const r = state.edPack.rounds[state.edRoundIdx];
      if (!r) return;
      const val = prompt('Название раунда:', r.title);
      if (val && val.trim()) { r.title = val.trim(); renderEditor(); }
    };
    $('edDelRoundBtn').onclick = () => {
      if (state.edPack.rounds.length <= 1) return toast('Нельзя удалить единственный раунд.');
      if (!confirm('Удалить текущий раунд?')) return;
      state.edPack.rounds.splice(state.edRoundIdx, 1);
      state.edRoundIdx = Math.max(0, state.edRoundIdx - 1);
      state.edSelected = null;
      renderEditor();
    };
    $('edScalePreset').onchange = (e) => {
      const base = Number(e.target.value);
      if (!base) return;
      const r = state.edPack.rounds[state.edRoundIdx];
      (r?.categories || []).forEach((c) => (c.questions || []).forEach((q, idx) => { q.points = base * (idx + 1); }));
      e.target.value = '';
      renderEditor();
      toast('Очки пересчитаны!');
    };
    $('addCategoryBtn').onclick = () => {
      const r = state.edPack.rounds[state.edRoundIdx];
      if (!r) return;
      const title = prompt('Название новой темы:', 'Новая тема');
      if (!title || !title.trim()) return;
      r.categories = r.categories || [];
      r.categories.push({
        id: uid('cat'),
        title: title.trim(),
        questions: [
          { id: uid('q'), points: (state.edRoundIdx + 1) * 100, type: 'normal', noPenalty: false, timerSec: 25, text: 'Текст вопроса', answer: 'Ответ', altAnswers: '', hint: '', note: '', karaoke: '', media: null, answerMedia: null }
        ]
      });
      state.edSelected = { rIdx: state.edRoundIdx, cIdx: r.categories.length - 1, qIdx: 0 };
      renderEditor();
    };

    // Settings tabs
    $$('#settingsModal [data-set-tab]').forEach((btn) => {
      btn.onclick = () => {
        const t = btn.dataset.setTab;
        $$('#settingsModal [data-set-tab]').forEach((b) => b.classList.toggle('active', b === btn));
        $$('#settingsModal [data-set-pane]').forEach((p) => p.classList.toggle('hidden', p.dataset.setPane !== t));
      };
    });

    // Account
    $('authLoginBtn').onclick = async () => {
      if (!state.auth) return toast('Firebase Auth не подключён.');
      try {
        const cred = await state.auth.signInWithEmailAndPassword($('authEmailInput').value.trim(), $('authPassInput').value);
        toast('Вход выполнен!');
        if (cred?.user && state.userPacksSyncedUid !== cred.user.uid && !state.isSyncingCloud) {
          syncUserPacksWithCloud(cred.user);
        }
      } catch (e) { toast(`Ошибка входа: ${e.message}`); }
    };
    $('authRegisterBtn').onclick = async () => {
      if (!state.auth) return toast('Firebase Auth не подключён.');
      try {
        const cred = await state.auth.createUserWithEmailAndPassword($('authEmailInput').value.trim(), $('authPassInput').value);
        toast('Аккаунт создан!');
        if (cred?.user && state.userPacksSyncedUid !== cred.user.uid && !state.isSyncingCloud) {
          syncUserPacksWithCloud(cred.user);
        }
      } catch (e) { toast(`Ошибка регистрации: ${e.message}`); }
    };
    $('authLogoutBtn').onclick = async () => {
      if (!state.auth) return;
      unsubscribeUserPacks();
      state.userPacksSyncedUid = null;
      state.cloudSyncText = '';
      await state.auth.signOut();
      updateAuthUI();
      toast('Вышли из аккаунта');
    };

    // Firebase settings
    $('saveFirebaseBtn').onclick = () => {
      try {
        const obj = JSON.parse($('firebaseConfigInput').value);
        if (!obj.apiKey || !obj.databaseURL) return toast('Нужны поля apiKey и databaseURL!');
        safeSetLS(LS.fbOverride, JSON.stringify(obj));
        toast('Конфиг сохранён. Перезагружаю…');
        setTimeout(() => location.reload(), 600);
      } catch { toast('Некорректный JSON конфига.'); }
    };
    $('resetConfigBtn').onclick = () => {
      safeSetLS(LS.fbOverride, '');
      toast('Сброшено к config.js. Перезагружаю…');
      setTimeout(() => location.reload(), 600);
    };
    $('clearFirebaseBtn').onclick = () => {
      safeSetLS(LS.fbOverride, '__LOCAL__');
      toast('Включён локальный демо-режим. Перезагружаю…');
      setTimeout(() => location.reload(), 600);
    };

    // Storage settings
    $('saveStorageBtn').onclick = () => {
      const cfg = {
        backend: $('storageBackendSelect').value,
        supabaseUrl: $('sbUrlInput').value.trim(),
        supabaseAnonKey: $('sbKeyInput').value.trim(),
        supabaseBucket: $('sbBucketInput').value.trim() || 'svoya-media'
      };
      safeSetLS(LS.storageCfg, JSON.stringify(cfg));
      updateStorageBadge();
      toast('Настройки хранилища сохранены!');
    };

    // AI Tamada settings
    $('cfgTamadaRate').oninput = (e) => { $('cfgRateVal').textContent = parseFloat(e.target.value).toFixed(2); };
    $('cfgTamadaPitch').oninput = (e) => { $('cfgPitchVal').textContent = parseFloat(e.target.value).toFixed(2); };
    $('saveAiBtn').onclick = () => {
      safeSetLS(LS.tamadaEnabled, String($('cfgTamadaDefault').checked));
      safeSetLS(LS.voiceEnabled, String($('cfgVoiceDefault').checked));
      safeSetLS(LS.tamadaKey, $('cfgTamadaApiKey').value.trim());
      safeSetLS(LS.tamadaModel, $('cfgTamadaModel').value.trim());
      safeSetLS(LS.tamadaPersona, $('cfgTamadaPersona').value.trim());
      safeSetLS(LS.tamadaGuests, $('cfgTamadaGuests').value.trim());
      safeSetLS(LS.tamadaRate, $('cfgTamadaRate').value);
      safeSetLS(LS.tamadaPitch, $('cfgTamadaPitch').value);
      $('tamadaEnabled').checked = $('cfgTamadaDefault').checked;
      $('voiceEnabled').checked = $('cfgVoiceDefault').checked;
      toast('Настройки ИИ-тамады сохранены локально!');
    };
    $('testAiSettingsBtn').onclick = async () => {
      safeSetLS(LS.tamadaKey, $('cfgTamadaApiKey').value.trim());
      safeSetLS(LS.tamadaModel, $('cfgTamadaModel').value.trim());
      safeSetLS(LS.tamadaPersona, $('cfgTamadaPersona').value.trim());
      safeSetLS(LS.tamadaGuests, $('cfgTamadaGuests').value.trim());
      safeSetLS(LS.tamadaRate, $('cfgTamadaRate').value);
      safeSetLS(LS.tamadaPitch, $('cfgTamadaPitch').value);
      const line = await Tamada.react('joke', {}, { force: true, forceVoice: true });
      toast(line, 4500);
    };
  }

  // ---------------- ROUTING ----------------
  function parseRoute() {
    const qs = new URLSearchParams(window.location.search);
    const rawHash = (window.location.hash || '').replace(/^#/, '');
    const [hashPath, hashQuery] = rawHash.split('?');
    const hs = new URLSearchParams(hashQuery || '');
    const role = (qs.get('role') || hashPath || '').toLowerCase();
    const room = (qs.get('room') || hs.get('room') || '').replace(/\D/g, '').slice(0, 6);
    return { role, room };
  }

  async function boot() {
    initFirebase();
    bindEvents();
    updateHomeLabels();

    const { role, room } = parseRoute();
    if (role === 'admin' || role === 'editor') {
      showView('home');
      openEditor(getActivePack());
      return;
    }
    if (role === 'tv' && room) {
      subscribeRoom(room);
      showView('tv');
      return;
    }
    if (role === 'host' && room) {
      subscribeRoom(room);
      showView('host');
      renderHostStatic(room);
      return;
    }
    if (role === 'play' || role === 'join') {
      // Try restoring existing player session for the same room
      try {
        const sess = JSON.parse(safeGetLS(LS.playerSession, 'null'));
        if (sess && sess.code === room && sess.playerId) {
          state.playerId = sess.playerId;
          state.playerName = sess.name;
          subscribeRoom(room);
          showView('player');
          $('playerRoomCode').textContent = room;
          $('playerDisplayName').textContent = sess.name;
          $('playerAvatar').textContent = (sess.name || '?').charAt(0).toUpperCase();
          return;
        }
      } catch { /* ignore */ }
      if (room) $('joinCode').value = room;
      showView('join');
      return;
    }
    showView('home');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
