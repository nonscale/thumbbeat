/**
 * ThumbBeat 앱 컨트롤러
 * - 멀티터치(pointerId) 독립 좌/우 엄지 패드 + 햅틱 피드백
 * - 키보드 단축키(F/Space: 왼손, J/Enter: 오른손)
 * - 스테이지 완주 결과 리포트 + 표시/손 모드 + LocalStorage 저장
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

    this.engine = new RhythmEngine(this.audio, {
      onStateChange: (state, stats) => this.handleEngineState(state, stats),
      onCountIn: (count) => this.renderCountIn(count),
      onPatternChange: (pattern, beatInPat, preset, absBeat, totalBeats) =>
        this.handlePatternChange(pattern, beatInPat, preset, absBeat, totalBeats),
      onPhase: (phase, sliceIdx, pattern, absBeat, totalBeats) =>
        this.handlePhase(phase, sliceIdx, pattern, absBeat, totalBeats),
      onJudge: (payload) => this.handleJudge(payload)
    });

    this.cacheElements();
    this.applySavedSettings();
    this.buildPatternStrip();
    this.bindEvents();
    this.renderFocusPattern(this.activePattern, -1, 0);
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

      perfectCount: document.getElementById('perfectCount'),
      goodCount: document.getElementById('goodCount'),
      missCount: document.getElementById('missCount'),
      accuracyRate: document.getElementById('accuracyRate'),
      footerProgress: document.getElementById('footerProgress'),
      offsetReadout: document.getElementById('offsetReadout'),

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
      const ms = Number(e.target.value);
      this.engine.setCalibration(ms);
      this.el.calValueLabel.textContent = `${ms} ms`;
      this.saveState({ calibrationMs: ms });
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
      this.updateStatsUI(stats);
    } else {
      this.el.playToggleBtn.textContent = '시작';
      this.renderCountIn(0);
      this.renderFocusPattern(this.activePattern, -1, 0);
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

  handlePatternChange(pattern, _beatInPat, _preset, absBeat, totalBeats) {
    this.activePattern = pattern;
    const beatDots = this.el.leftBeatCounter.querySelectorAll('.b-dot');
    const b4 = ((absBeat % 4) + 4) % 4;
    beatDots.forEach((d, idx) => d.classList.toggle('active', idx === b4));
    this.updateProgressUI(absBeat + 1, totalBeats);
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

  handlePhase(phase, sliceIdx, pattern) {
    if (pattern.id !== this.activePattern.id) {
      this.activePattern = pattern;
    }
    this.activeSlice = sliceIdx;
    this.el.mainPieContainer.innerHTML = createPieDiagramSVG(pattern, {
      size: 164,
      activeSlice: sliceIdx,
      showNeedle: this.engine.isRunning,
      needlePhase: phase
    });

    const chips = this.el.countStrip.querySelectorAll('.count-chip');
    chips.forEach((c, idx) => c.classList.toggle('active', idx === sliceIdx));

    const pills = this.el.syllableStrip.querySelectorAll('.syllable-pill');
    pills.forEach((p, idx) => p.classList.toggle('active', idx === sliceIdx));

    const tapDots = this.el.rightTapDots.querySelectorAll('.t-dot');
    tapDots.forEach((d, idx) => d.classList.toggle('active', idx === sliceIdx));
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

    const badge = hand === 'left' ? this.el.leftJudgeBadge : this.el.rightJudgeBadge;
    badge.textContent = result;
    badge.className = `judge-badge show ${result.toLowerCase()}`;
    clearTimeout(badge._timer);
    badge._timer = setTimeout(() => {
      badge.classList.remove('show');
    }, 280);

    if (offsetMs !== null) {
      const sign = offsetMs > 0 ? `+${offsetMs}` : `${offsetMs}`;
      const hint = Math.abs(offsetMs) <= 15 ? '정확' : offsetMs < 0 ? '빠름' : '느림';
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
