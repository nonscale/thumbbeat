/**
 * ThumbBeat 앱 컨트롤러
 * - 멀티터치(pointerId) 독립 좌/우 엄지 패드 + 햅틱 피드백
 * - 다가오는 노트 타임라인 레인(Canvas) + 다음 패턴 예고 + 원터치 싱크 측정
 */

import { RHYTHM_PATTERNS, STAGE_PRESETS } from './patterns.js';
import { RhythmAudio } from './audio.js';
import { createPieDiagramSVG, createNoteNotationSVG } from './notation.js';
import { RhythmEngine } from './engine.js';

const STORAGE_KEY = 'thumbbeat-save-v1';

const DISPLAY_MODES = [
  { id: 'both', label: '음표+과일' },
  { id: 'notes', label: '음표만' },
  { id: 'fruit', label: '과일만' }
];

const HAND_MODES = [
  { id: 'dual', label: '양엄지' },
  { id: 'rightOnly', label: '오른엄지' },
  { id: 'demo', label: '자동시연' }
];

class ThumbBeatApp {
  constructor() {
    this.audio = new RhythmAudio();
    this.saved = this.loadState();

    this.displayMode = this.saved.displayMode || 'both';
    this.hapticEnabled = this.saved.haptic !== undefined ? this.saved.haptic : true;
    this.activePattern = RHYTHM_PATTERNS[this.saved.selectedPatternIndex || 0];
    this.activeSlice = -1;
    this.leftPointers = new Set();
    this.rightPointers = new Set();

    this.hitPulses = []; // 타임라인 히트 링 이펙트
    this.syncSession = null;

    this.engine = new RhythmEngine(this.audio, {
      onStateChange: (state, stats) => this.handleEngineState(state, stats),
      onCountIn: (count) => this.renderCountIn(count),
      onPatternChange: (pattern, beatInPat, preset, absBeat, totalBeats, nextPat) =>
        this.handlePatternChange(pattern, beatInPat, preset, absBeat, totalBeats, nextPat),
      onPhase: (phase, sliceIdx, pattern, exactBeat, totalBeats, notes) =>
        this.handlePhase(phase, sliceIdx, pattern, exactBeat, totalBeats, notes),
      onJudge: (payload) => this.handleJudge(payload)
    });

    this.cacheElements();
    this.applySavedSettings();
    this.buildPatternStrip();
    this.bindEvents();
    this.renderFocusPattern(this.activePattern, -1, 0);
    this.drawRhythmLane(0, []);
    this.registerServiceWorker();
  }

  cacheElements() {
    this.el = {
      rotatePrompt: document.getElementById('rotatePrompt'),
      dismissRotateBtn: document.getElementById('dismissRotateBtn'),
      stageSelect: document.getElementById('stageSelect'),
      bpmDownBtn: document.getElementById('bpmDownBtn'),
      bpmUpBtn: document.getElementById('bpmUpBtn'),
      bpmValue: document.getElementById('bpmValue'),
      comboValue: document.getElementById('comboValue'),
      scoreValue: document.getElementById('scoreValue'),
      displayModeBtn: document.getElementById('displayModeBtn'),
      handModeBtn: document.getElementById('handModeBtn'),
      syncBtn: document.getElementById('syncBtn'),
      settingsBtn: document.getElementById('settingsBtn'),
      fullscreenBtn: document.getElementById('fullscreenBtn'),
      playToggleBtn: document.getElementById('playToggleBtn'),

      leftPad: document.getElementById('leftPad'),
      rightPad: document.getElementById('rightPad'),
      leftJudgeBadge: document.getElementById('leftJudgeBadge'),
      rightJudgeBadge: document.getElementById('rightJudgeBadge'),
      leftBeatCounter: document.getElementById('leftBeatCounter'),
      rightTapDots: document.getElementById('rightTapDots'),
      rightPadFruit: document.getElementById('rightPadFruit'),
      rightPadSubLabel: document.getElementById('rightPadSubLabel'),

      patternStrip: document.getElementById('patternStrip'),
      stageProgressFill: document.getElementById('stageProgressFill'),
      stageProgressText: document.getElementById('stageProgressText'),
      countInOverlay: document.getElementById('countInOverlay'),
      nextPatternBadge: document.getElementById('nextPatternBadge'),
      patternIndexTag: document.getElementById('patternIndexTag'),
      patternNameText: document.getElementById('patternNameText'),
      mainPieContainer: document.getElementById('mainPieContainer'),
      noteBlock: document.getElementById('noteBlock'),
      mainNoteContainer: document.getElementById('mainNoteContainer'),
      countStrip: document.getElementById('countStrip'),
      fruitBlock: document.getElementById('fruitBlock'),
      fruitEmoji: document.getElementById('fruitEmoji'),
      fruitName: document.getElementById('fruitName'),
      syllableStrip: document.getElementById('syllableStrip'),
      patternTip: document.getElementById('patternTip'),
      rhythmLane: document.getElementById('rhythmLane'),

      perfectCount: document.getElementById('perfectCount'),
      goodCount: document.getElementById('goodCount'),
      missCount: document.getElementById('missCount'),
      accuracyRate: document.getElementById('accuracyRate'),
      footerProgress: document.getElementById('footerProgress'),
      offsetReadout: document.getElementById('offsetReadout'),

      syncModal: document.getElementById('syncModal'),
      closeSyncBtn: document.getElementById('closeSyncBtn'),
      syncStatusText: document.getElementById('syncStatusText'),
      syncTapArea: document.getElementById('syncTapArea'),

      settingsModal: document.getElementById('settingsModal'),
      closeSettingsBtn: document.getElementById('closeSettingsBtn'),
      modalHandMode: document.getElementById('modalHandMode'),
      modalDisplayMode: document.getElementById('modalDisplayMode'),
      calibrationSlider: document.getElementById('calibrationSlider'),
      calValueLabel: document.getElementById('calValueLabel'),
      metronomeToggle: document.getElementById('metronomeToggle'),
      guideToggle: document.getElementById('guideToggle'),
      hapticToggle: document.getElementById('hapticToggle'),
      themeToggle: document.getElementById('themeToggle'),
      bestScoreValue: document.getElementById('bestScoreValue'),
      bestComboValue: document.getElementById('bestComboValue'),

      resultModal: document.getElementById('resultModal'),
      closeResultBtn: document.getElementById('closeResultBtn'),
      resultGrade: document.getElementById('resultGrade'),
      resultStageName: document.getElementById('resultStageName'),
      resultScore: document.getElementById('resultScore'),
      resultNewRecord: document.getElementById('resultNewRecord'),
      resultAccuracy: document.getElementById('resultAccuracy'),
      resultMaxCombo: document.getElementById('resultMaxCombo'),
      resultAvgOffset: document.getElementById('resultAvgOffset'),
      resultBreakdown: document.getElementById('resultBreakdown'),
      retryStageBtn: document.getElementById('retryStageBtn'),
      nextSpeedBtn: document.getElementById('nextSpeedBtn')
    };
  }

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  saveState(partial = {}) {
    this.saved = { ...this.saved, ...partial };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saved));
    } catch {
      // ignore storage errors
    }
  }

  applySavedSettings() {
    let bpm = this.saved.bpm || 56;
    if ((this.saved.balanceVersion || 1) < 2) {
      bpm = 56;
      this.saveState({ bpm, balanceVersion: 2 });
    }
    const rawStage = this.saved.stageId || 'basic7';
    const stageId = STAGE_PRESETS[rawStage] ? rawStage : 'basic7';
    const patIdx = this.saved.selectedPatternIndex || 0;
    const handMode = this.saved.handMode || 'dual';
    const calibrationMs = this.saved.calibrationMs || 0;
    const metronome = this.saved.metronome !== undefined ? this.saved.metronome : true;
    const guide = Boolean(this.saved.guide);
    const theme = this.saved.theme || 'paper';

    this.engine.setBpm(bpm);
    this.engine.setStage(stageId, patIdx);
    this.engine.setHandMode(handMode);
    this.engine.setCalibration(calibrationMs);
    this.engine.setGuideEnabled(guide);
    this.audio.setMetronome(metronome);

    this.el.bpmValue.textContent = bpm;
    this.el.stageSelect.value = stageId;
    this.el.modalHandMode.value = handMode;
    this.el.modalDisplayMode.value = this.displayMode;
    this.el.calibrationSlider.value = calibrationMs;
    this.el.calValueLabel.textContent = `${calibrationMs} ms`;
    this.el.syncStatusText.textContent = `현재 보정값: ${calibrationMs} ms`;
    this.el.metronomeToggle.checked = metronome;
    this.el.guideToggle.checked = guide;
    this.el.hapticToggle.checked = this.hapticEnabled;
    this.el.themeToggle.checked = theme === 'ink';
    document.body.setAttribute('data-theme', theme);

    this.el.bestScoreValue.textContent = this.saved.bestScore || 0;
    this.el.bestComboValue.textContent = this.saved.bestCombo || 0;

    this.syncDisplayModeUI();
    this.syncHandModeUI();
    this.updateProgressUI(0, this.engine.getTotalStageBeats());
  }

  buildPatternStrip() {
    this.el.patternStrip.innerHTML = RHYTHM_PATTERNS.map((pat, idx) => `
      <button type="button"
              class="mini-pattern-card ${idx === (this.saved.selectedPatternIndex || 0) ? 'active' : ''}"
              data-pattern-idx="${idx}"
              title="${pat.name} (${pat.fruit.name})">
        <span class="mini-fruit">${pat.fruit.emoji}</span>
        ${createPieDiagramSVG(pat, { size: 32 })}
        ${createNoteNotationSVG(pat, { width: 52, height: 24 })}
      </button>
    `).join('');
  }

  bindEvents() {
    this.el.dismissRotateBtn.addEventListener('click', () => {
      this.el.rotatePrompt.classList.add('dismissed');
    });

    this.el.playToggleBtn.addEventListener('click', () => {
      if (this.engine.isRunning) {
        this.engine.stop();
      } else {
        this.el.resultModal.classList.add('hidden');
        this.engine.start();
      }
    });

    this.el.stageSelect.addEventListener('change', (e) => {
      const stageId = e.target.value;
      this.engine.setStage(stageId, this.activePattern.index - 1);
      this.saveState({ stageId });
      this.updateProgressUI(0, this.engine.getTotalStageBeats());
      if (this.engine.isRunning) this.engine.start();
      else {
        const pat = this.engine.getCurrentPattern(0);
        this.renderFocusPattern(pat, -1, 0);
      }
    });

    const changeBpm = (delta) => {
      const next = Math.max(30, Math.min(160, this.engine.bpm + delta));
      this.engine.setBpm(next);
      this.el.bpmValue.textContent = next;
      this.saveState({ bpm: next });
      if (this.engine.isRunning) this.engine.start();
    };
    this.el.bpmDownBtn.addEventListener('click', () => changeBpm(-4));
    this.el.bpmUpBtn.addEventListener('click', () => changeBpm(4));

    this.el.displayModeBtn.addEventListener('click', () => {
      const idx = DISPLAY_MODES.findIndex((m) => m.id === this.displayMode);
      this.displayMode = DISPLAY_MODES[(idx + 1) % DISPLAY_MODES.length].id;
      this.el.modalDisplayMode.value = this.displayMode;
      this.saveState({ displayMode: this.displayMode });
      this.syncDisplayModeUI();
    });

    this.el.handModeBtn.addEventListener('click', () => {
      const idx = HAND_MODES.findIndex((m) => m.id === this.engine.handMode);
      const next = HAND_MODES[(idx + 1) % HAND_MODES.length].id;
      this.setHandMode(next);
    });

    this.el.patternStrip.addEventListener('click', (e) => {
      const card = e.target.closest('.mini-pattern-card');
      if (!card) return;
      const patIdx = Number(card.dataset.patternIdx);
      this.el.stageSelect.value = 'freeLoop';
      this.engine.setStage('freeLoop', patIdx);
      this.saveState({ stageId: 'freeLoop', selectedPatternIndex: patIdx });
      this.updateProgressUI(0, Infinity);
      this.renderFocusPattern(RHYTHM_PATTERNS[patIdx], -1, 0);
      if (this.engine.isRunning) this.engine.start();
    });

    this.bindPadPointer(this.el.leftPad, 'left', this.leftPointers);
    this.bindPadPointer(this.el.rightPad, 'right', this.rightPointers);

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyF' || e.code === 'Space') {
        e.preventDefault();
        this.triggerPad('left', true);
      } else if (e.code === 'KeyJ' || e.code === 'Enter') {
        e.preventDefault();
        this.triggerPad('right', true);
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyF' || e.code === 'Space') {
        this.el.leftPad.classList.remove('pressed');
      } else if (e.code === 'KeyJ' || e.code === 'Enter') {
        this.el.rightPad.classList.remove('pressed');
      }
    });

    window.addEventListener('resize', () => {
      if (!this.engine.isRunning) this.drawRhythmLane(0, []);
    });

    // 싱크 모달
    this.el.syncBtn.addEventListener('click', () => {
      if (this.engine.isRunning) this.engine.stop();
      this.resetSyncModal();
      this.el.syncModal.classList.remove('hidden');
    });
    this.el.closeSyncBtn.addEventListener('click', () => {
      this.el.syncModal.classList.add('hidden');
      this.syncSession = null;
    });
    this.el.syncTapArea.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.handleSyncTap();
    });

    // 설정 모달
    this.el.settingsBtn.addEventListener('click', () => {
      this.el.settingsModal.classList.remove('hidden');
    });
    this.el.closeSettingsBtn.addEventListener('click', () => {
      this.el.settingsModal.classList.add('hidden');
    });
    this.el.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.el.settingsModal) {
        this.el.settingsModal.classList.add('hidden');
      }
    });

    this.el.modalHandMode.addEventListener('change', (e) => this.setHandMode(e.target.value));
    this.el.modalDisplayMode.addEventListener('change', (e) => {
      this.displayMode = e.target.value;
      this.saveState({ displayMode: this.displayMode });
      this.syncDisplayModeUI();
    });
    this.el.calibrationSlider.addEventListener('input', (e) => {
      this.applyCalibrationValue(Number(e.target.value));
    });
    this.el.metronomeToggle.addEventListener('change', (e) => {
      this.audio.setMetronome(e.target.checked);
      this.saveState({ metronome: e.target.checked });
    });
    this.el.guideToggle.addEventListener('change', (e) => {
      this.engine.setGuideEnabled(e.target.checked);
      this.saveState({ guide: e.target.checked });
    });
    this.el.hapticToggle.addEventListener('change', (e) => {
      this.hapticEnabled = e.target.checked;
      this.saveState({ haptic: this.hapticEnabled });
    });
    this.el.themeToggle.addEventListener('change', (e) => {
      const theme = e.target.checked ? 'ink' : 'paper';
      document.body.setAttribute('data-theme', theme);
      this.saveState({ theme });
      if (!this.engine.isRunning) this.drawRhythmLane(0, []);
    });

    // 결과 모달
    this.el.closeResultBtn.addEventListener('click', () => {
      this.el.resultModal.classList.add('hidden');
    });
    this.el.retryStageBtn.addEventListener('click', () => {
      this.el.resultModal.classList.add('hidden');
      this.engine.start();
    });
    this.el.nextSpeedBtn.addEventListener('click', () => {
      this.el.resultModal.classList.add('hidden');
      changeBpm(8);
      if (!this.engine.isRunning) this.engine.start();
    });

    this.el.fullscreenBtn.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
          if (screen.orientation?.lock) {
            screen.orientation.lock('landscape').catch(() => {});
          }
        } else {
          await document.exitFullscreen();
        }
      } catch {
        // 일부 모바일 브라우저 미지원 시 무시
      }
    });
  }

  applyCalibrationValue(ms) {
    const clamped = Math.max(-180, Math.min(180, Math.round(ms / 5) * 5));
    this.engine.setCalibration(clamped);
    this.el.calibrationSlider.value = clamped;
    this.el.calValueLabel.textContent = `${clamped} ms`;
    this.el.syncStatusText.textContent = `현재 보정값: ${clamped} ms`;
    this.saveState({ calibrationMs: clamped });
  }

  resetSyncModal() {
    this.syncSession = null;
    this.el.syncStatusText.textContent = `현재 보정값: ${this.engine.calibrationMs} ms`;
    this.el.syncTapArea.textContent = '여기를 1번 눌러 싱크 측정 시작';
  }

  async handleSyncTap() {
    await this.audio.init();
    const now = this.audio.currentTime;

    if (!this.syncSession) {
      const interval = 1.0; // 60 BPM
      const base = now + 0.35;
      const targets = [];
      for (let i = 0; i < 6; i++) {
        const t = base + i * interval;
        this.audio.playMetronomeClick(t, i === 0);
        targets.push(t);
      }
      this.syncSession = { targets, offsets: [], active: true };
      this.el.syncTapArea.textContent = '소리("똑, 똑, 똑, 똑")에 맞춰 4번 탭하세요!';
      this.el.syncStatusText.textContent = '측정 중 (0 / 4)';
      return;
    }

    this.audio.playRightTap(true);
    const heardNow = now - this.audio.outputLatency;
    // 가장 가까운 타겟 비트(1~5번 클릭)와 오차 계산
    let bestDiff = Infinity;
    for (const t of this.syncSession.targets) {
      const d = heardNow - t;
      if (Math.abs(d) < Math.abs(bestDiff)) bestDiff = d;
    }
    if (Math.abs(bestDiff) < 0.35) {
      this.syncSession.offsets.push(bestDiff * 1000);
    }

    const cnt = this.syncSession.offsets.length;
    this.el.syncStatusText.textContent = `측정 중 (${cnt} / 4)`;

    if (cnt >= 4) {
      const avg = this.syncSession.offsets.reduce((a, b) => a + b, 0) / cnt;
      this.applyCalibrationValue(avg);
      this.el.syncStatusText.textContent = `완료! 자동 보정값: ${this.engine.calibrationMs} ms`;
      this.el.syncTapArea.textContent = '다시 측정하려면 누르세요';
      this.syncSession = null;
    }
  }

  bindPadPointer(padEl, hand, pointerSet) {
    padEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pointerSet.add(e.pointerId);
      if (padEl.setPointerCapture) {
        try { padEl.setPointerCapture(e.pointerId); } catch {}
      }
      this.triggerPad(hand, true);
    });

    const release = (e) => {
      pointerSet.delete(e.pointerId);
      if (pointerSet.size === 0) {
        padEl.classList.remove('pressed');
      }
    };
    padEl.addEventListener('pointerup', release);
    padEl.addEventListener('pointercancel', release);
  }

  triggerPad(hand, visualHold = false) {
    const padEl = hand === 'left' ? this.el.leftPad : this.el.rightPad;
    padEl.classList.add('pressed');
    if (this.hapticEnabled && navigator.vibrate) {
      navigator.vibrate(hand === 'left' ? 10 : 7);
    }
    if (!visualHold) {
      setTimeout(() => padEl.classList.remove('pressed'), 90);
    }
    this.engine.handleTap(hand);
  }

  setHandMode(mode) {
    this.engine.setHandMode(mode);
    this.el.modalHandMode.value = mode;
    this.saveState({ handMode: mode });
    this.syncHandModeUI();
    if (this.engine.isRunning) this.engine.start();
  }

  syncHandModeUI() {
    const info = HAND_MODES.find((m) => m.id === this.engine.handMode) || HAND_MODES[0];
    this.el.handModeBtn.textContent = info.label;
    this.el.leftPad.classList.toggle('disabled-pad', this.engine.handMode === 'rightOnly');
  }

  syncDisplayModeUI() {
    const info = DISPLAY_MODES.find((m) => m.id === this.displayMode) || DISPLAY_MODES[0];
    this.el.displayModeBtn.textContent = info.label;
    this.el.noteBlock.classList.toggle('hidden', this.displayMode === 'fruit');
    this.el.fruitBlock.classList.toggle('hidden', this.displayMode === 'notes');
  }

  handleEngineState(state, stats) {
    if (state === 'running') {
      this.el.playToggleBtn.textContent = '정지';
      this.hitPulses = [];
      this.updateStatsUI(stats);
    } else {
      this.el.playToggleBtn.textContent = '시작';
      this.renderCountIn(0);
      this.el.nextPatternBadge.classList.add('hidden');
      this.renderFocusPattern(this.activePattern, -1, 0);
      this.drawRhythmLane(0, []);
      const isNewRecord = this.persistRecords(stats);
      if (state === 'completed') {
        this.updateProgressUI(this.engine.getTotalStageBeats(), this.engine.getTotalStageBeats());
        this.showResultModal(stats, isNewRecord);
      }
    }
  }

  showResultModal(stats, isNewRecord) {
    const preset = STAGE_PRESETS[this.engine.stageId] || STAGE_PRESETS.basic7;
    const judged = stats.perfect + stats.good + stats.miss;
    const acc = judged === 0 ? 100 : Math.round(((stats.perfect + stats.good * 0.65) / judged) * 100);
    const grade = acc >= 92 ? 'S' : acc >= 80 ? 'A' : acc >= 65 ? 'B' : 'C';
    const avgOffset = stats.offsetCount > 0 ? Math.round(stats.offsetSumMs / stats.offsetCount) : 0;

    this.el.resultGrade.textContent = grade;
    this.el.resultStageName.textContent = `${preset.title} · ${this.engine.bpm} BPM`;
    this.el.resultScore.textContent = stats.score.toLocaleString();
    this.el.resultNewRecord.classList.toggle('hidden', !isNewRecord);
    this.el.resultAccuracy.textContent = `${acc}%`;
    this.el.resultMaxCombo.textContent = stats.maxCombo;
    this.el.resultAvgOffset.textContent = `${avgOffset} ms`;
    this.el.resultBreakdown.textContent = `${stats.perfect} / ${stats.good} / ${stats.miss}`;
    this.el.resultModal.classList.remove('hidden');
  }

  renderCountIn(count) {
    if (count > 0) {
      this.el.countInOverlay.textContent = count;
      this.el.countInOverlay.classList.remove('hidden');
    } else {
      this.el.countInOverlay.classList.add('hidden');
    }
  }

  handlePatternChange(pattern, beatInPat, preset, absBeat, totalBeats, nextPat) {
    this.activePattern = pattern;
    const beatDots = this.el.leftBeatCounter.querySelectorAll('.b-dot');
    const b4 = ((absBeat % 4) + 4) % 4;
    beatDots.forEach((d, idx) => d.classList.toggle('active', idx === b4));
    this.updateProgressUI(absBeat + 1, totalBeats);

    // 다음 패턴이 다르면 2박 전부터 예고 배지 표시
    const remainingInPat = preset.beatsPerPattern - beatInPat;
    if (nextPat && nextPat.id !== pattern.id && remainingInPat <= 2) {
      this.el.nextPatternBadge.textContent = `다음: ${nextPat.fruit.emoji} ${nextPat.fruit.name}`;
      this.el.nextPatternBadge.classList.remove('hidden');
    } else {
      this.el.nextPatternBadge.classList.add('hidden');
    }

    this.renderFocusPattern(pattern, 0, 0);
  }

  updateProgressUI(currentBeat, totalBeats) {
    if (!Number.isFinite(totalBeats)) {
      this.el.stageProgressFill.style.width = '100%';
      this.el.stageProgressText.textContent = '무한 반복';
      this.el.footerProgress.textContent = '무한 반복';
      return;
    }
    const clamped = Math.max(0, Math.min(totalBeats, currentBeat));
    const pct = Math.round((clamped / totalBeats) * 100);
    this.el.stageProgressFill.style.width = `${pct}%`;
    const label = `${clamped} / ${totalBeats}박`;
    this.el.stageProgressText.textContent = label;
    this.el.footerProgress.textContent = label;
  }

  handlePhase(phase, sliceIdx, pattern, exactBeat, _totalBeats, notes) {
    if (pattern.id !== this.activePattern.id) {
      this.activePattern = pattern;
    }
    this.activeSlice = sliceIdx;
    this.el.mainPieContainer.innerHTML = createPieDiagramSVG(pattern, {
      size: 164,
      activeSlice: sliceIdx,
      showNeedle: this.engine.isRunning && exactBeat >= 0,
      needlePhase: Math.max(0, phase)
    });

    const chips = this.el.countStrip.querySelectorAll('.count-chip');
    chips.forEach((c, idx) => c.classList.toggle('active', idx === sliceIdx));

    const pills = this.el.syllableStrip.querySelectorAll('.syllable-pill');
    pills.forEach((p, idx) => p.classList.toggle('active', idx === sliceIdx));

    const tapDots = this.el.rightTapDots.querySelectorAll('.t-dot');
    tapDots.forEach((d, idx) => d.classList.toggle('active', idx === sliceIdx));

    this.drawRhythmLane(exactBeat, notes);
  }

  /**
   * 다가오는 노트 가로 타임라인 렌더링 (상단: 오른엄지 코발트, 하단: 왼엄지 골드)
   */
  drawRhythmLane(exactBeat, notes) {
    const canvas = this.el.rhythmLane;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    const cw = rect.width;
    const ch = rect.height;
    ctx.clearRect(0, 0, cw, ch);

    const isDark = document.body.getAttribute('data-theme') === 'ink';
    const colLine = isDark ? '#2E3540' : '#D5D1C7';
    const colCobalt = isDark ? '#6F93C2' : '#1D3557';
    const colGold = isDark ? '#C2A476' : '#9A7B4F';
    const colTextOnAccent = '#FFFFFF';
    const colMuted = isDark ? '#98A0AB' : '#5B626C';

    const hitX = Math.round(cw * 0.16);
    const rightTrackY = Math.round(ch * 0.34);
    const leftTrackY = Math.round(ch * 0.72);
    const visibleBeats = 2.1;
    const pxPerBeat = (cw - hitX - 24) / visibleBeats;

    // 트랙 수평선
    ctx.strokeStyle = colLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(10, rightTrackY);
    ctx.lineTo(cw - 10, rightTrackY);
    ctx.moveTo(10, leftTrackY);
    ctx.lineTo(cw - 10, leftTrackY);
    ctx.stroke();

    // 좌측 L / R 라벨
    ctx.font = '700 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colCobalt;
    ctx.fillText('R', 8, rightTrackY);
    ctx.fillStyle = colGold;
    ctx.fillText('L', 8, leftTrackY);

    // 박자 눈금선 (미래 0, 1, 2박)
    const startBeatGrid = Math.max(0, Math.floor(exactBeat));
    for (let b = startBeatGrid; b <= startBeatGrid + 3; b++) {
      const x = hitX + (b - exactBeat) * pxPerBeat;
      if (x < hitX - 10 || x > cw) continue;
      ctx.strokeStyle = colLine;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x, ch - 6);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 타격 기준선 (Hit Line)
    ctx.strokeStyle = colCobalt;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hitX, 5);
    ctx.lineTo(hitX, ch - 5);
    ctx.stroke();

    ctx.fillStyle = colCobalt;
    ctx.beginPath();
    ctx.arc(hitX, rightTrackY, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = colGold;
    ctx.beginPath();
    ctx.arc(hitX, leftTrackY, 5, 0, Math.PI * 2);
    ctx.stroke();

    // 히트 링 이펙트
    const nowPerf = performance.now();
    this.hitPulses = this.hitPulses.filter((p) => nowPerf - p.t < 240);
    for (const p of this.hitPulses) {
      const prog = (nowPerf - p.t) / 240;
      const py = p.hand === 'left' ? leftTrackY : rightTrackY;
      ctx.strokeStyle = p.hand === 'left' ? colGold : colCobalt;
      ctx.globalAlpha = 1 - prog;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hitX, py, 6 + prog * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (!this.engine.isRunning) {
      ctx.fillStyle = colMuted;
      ctx.font = '600 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('시작을 누르면 박자 노트가 오른쪽에서 다가옵니다', cw * 0.56, ch * 0.52);
      ctx.restore();
      return;
    }

    // 다가오는 노트 그리기
    for (const note of notes) {
      if (note.judged) continue;
      const deltaBeat = note.exactBeat - exactBeat;
      if (deltaBeat < -0.25 || deltaBeat > visibleBeats + 0.15) continue;

      const x = hitX + deltaBeat * pxPerBeat;
      if (note.hand === 'left') {
        ctx.fillStyle = colGold;
        ctx.beginPath();
        ctx.arc(x, leftTrackY, 8.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const label = note.label || '♪';
        const pillW = Math.max(22, label.length * 10 + 10);
        const pillH = 20;
        const rx = x - pillW / 2;
        const ry = rightTrackY - pillH / 2;
        const rad = 9;
        ctx.fillStyle = colCobalt;
        ctx.beginPath();
        ctx.moveTo(rx + rad, ry);
        ctx.lineTo(rx + pillW - rad, ry);
        ctx.quadraticCurveTo(rx + pillW, ry, rx + pillW, ry + rad);
        ctx.lineTo(rx + pillW, ry + pillH - rad);
        ctx.quadraticCurveTo(rx + pillW, ry + pillH, rx + pillW - rad, ry + pillH);
        ctx.lineTo(rx + rad, ry + pillH);
        ctx.quadraticCurveTo(rx, ry + pillH, rx, ry + pillH - rad);
        ctx.lineTo(rx, ry + rad);
        ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = colTextOnAccent;
        ctx.font = '700 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, rightTrackY + 0.5);
      }
    }

    ctx.restore();
  }

  renderFocusPattern(pattern, activeSlice = -1, phase = 0) {
    this.activePattern = pattern;

    const cards = this.el.patternStrip.querySelectorAll('.mini-pattern-card');
    cards.forEach((c, idx) => c.classList.toggle('active', idx === pattern.index - 1));

    this.el.patternIndexTag.textContent = `0${pattern.index} / 0${RHYTHM_PATTERNS.length}`;
    this.el.patternNameText.textContent = pattern.name;
    this.el.patternTip.textContent = pattern.tip;

    this.el.mainPieContainer.innerHTML = createPieDiagramSVG(pattern, {
      size: 164,
      activeSlice,
      showNeedle: this.engine.isRunning,
      needlePhase: phase
    });
    this.el.mainNoteContainer.innerHTML = createNoteNotationSVG(pattern, {
      width: 144,
      height: 62,
      activeNote: activeSlice
    });

    this.el.countStrip.innerHTML = pattern.countLabels
      .map((lbl, idx) => `<span class="count-chip ${idx === activeSlice ? 'active' : ''}">${lbl}</span>`)
      .join('');

    this.el.fruitEmoji.textContent = pattern.fruit.emoji;
    this.el.fruitName.textContent = `${pattern.fruit.name} (${pattern.fruit.english})`;
    this.el.syllableStrip.innerHTML = pattern.fruit.syllables
      .map((s, idx) => `<span class="syllable-pill ${idx === activeSlice ? 'active' : ''}">${s}</span>`)
      .join('');

    this.el.rightPadFruit.textContent = pattern.fruit.emoji;
    this.el.rightPadSubLabel.textContent = `${pattern.offsets.length}회 (${pattern.shortName})`;
    this.el.rightTapDots.innerHTML = pattern.offsets
      .map((_, idx) => `<i class="t-dot ${idx === activeSlice ? 'active' : ''}"></i>`)
      .join('');
  }

  handleJudge({ hand, result, offsetMs, stats }) {
    this.updateStatsUI(stats);
    this.persistRecords(stats);

    if (result === 'PERFECT' || result === 'GOOD') {
      this.hitPulses.push({ hand, t: performance.now() });
    }

    const badge = hand === 'left' ? this.el.leftJudgeBadge : this.el.rightJudgeBadge;
    badge.textContent = result === 'EARLY' ? '조금 빠름' : result;
    badge.className = `judge-badge show ${result.toLowerCase()}`;
    clearTimeout(badge._timer);
    badge._timer = setTimeout(() => {
      badge.classList.remove('show');
    }, 280);

    if (offsetMs !== null) {
      const sign = offsetMs > 0 ? `+${offsetMs}` : `${offsetMs}`;
      const hint = Math.abs(offsetMs) <= 20 ? '정확' : offsetMs < 0 ? '빠름' : '느림';
      this.el.offsetReadout.textContent = `오차: ${sign} ms (${hint})`;
    }
  }

  updateStatsUI(stats) {
    this.el.comboValue.textContent = stats.combo;
    this.el.scoreValue.textContent = stats.score.toLocaleString();
    this.el.perfectCount.textContent = stats.perfect;
    this.el.goodCount.textContent = stats.good;
    this.el.missCount.textContent = stats.miss;

    const judged = stats.perfect + stats.good + stats.miss;
    const acc = judged === 0 ? 100 : Math.round(((stats.perfect + stats.good * 0.65) / judged) * 100);
    this.el.accuracyRate.textContent = `${acc}%`;
  }

  persistRecords(stats) {
    let changed = false;
    let isNewScore = false;
    const next = {};
    if ((stats.score || 0) > (this.saved.bestScore || 0)) {
      next.bestScore = stats.score;
      this.el.bestScoreValue.textContent = stats.score;
      changed = true;
      isNewScore = true;
    }
    if ((stats.maxCombo || 0) > (this.saved.bestCombo || 0)) {
      next.bestCombo = stats.maxCombo;
      this.el.bestComboValue.textContent = stats.maxCombo;
      changed = true;
    }
    if (changed) this.saveState(next);
    return isNewScore;
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__thumbBeatApp = new ThumbBeatApp();
});
