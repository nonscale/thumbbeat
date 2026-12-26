/**
 * AudioContext 시계 동기화 리듬 판정 엔진
 * - 왼엄지(정박) + 오른엄지(박자 쪼개기) 듀얼 판정 / 오른엄지 단독 / 자동 시연 지원
 * - 유한 스테이지(basic7, fruitChallenge) 완주 판정 및 결과 산출 포함
 */

import { RHYTHM_PATTERNS, STAGE_PRESETS } from './patterns.js';

export const JUDGE_WINDOWS = {
  PERFECT: 0.055, // ±55ms
  GOOD: 0.115     // ±115ms
};

export class RhythmEngine {
  constructor(audio, callbacks = {}) {
    this.audio = audio;
    this.callbacks = callbacks;

    this.bpm = 56;
    this.calibrationMs = 0;
    this.handMode = 'dual'; // 'dual' | 'rightOnly' | 'demo'
    this.stageId = 'basic7';
    this.selectedPatternIndex = 0;
    this.guideEnabled = false;

    this.isRunning = false;
    this.rafId = null;

    this.startAudioTime = 0;
    this.lastScheduledBeat = -1;
    this.currentBeatIndex = -4;

    this.notes = [];
    this.stats = this.createEmptyStats();
  }

  createEmptyStats() {
    return {
      score: 0,
      combo: 0,
      maxCombo: 0,
      perfect: 0,
      good: 0,
      miss: 0,
      totalNotes: 0,
      lastOffsetMs: null,
      offsetSumMs: 0,
      offsetCount: 0
    };
  }

  get beatDuration() {
    return 60 / this.bpm;
  }

  getTotalStageBeats() {
    const preset = STAGE_PRESETS[this.stageId] || STAGE_PRESETS.basic7;
    if (preset.loop || this.stageId === 'freeLoop') return Infinity;
    return preset.sequence.length * preset.beatsPerPattern;
  }

  setBpm(bpm) {
    this.bpm = Math.max(30, Math.min(160, Number(bpm) || 56));
  }

  setCalibration(ms) {
    this.calibrationMs = Math.max(-150, Math.min(150, Number(ms) || 0));
  }

  setHandMode(mode) {
    this.handMode = mode;
  }

  setGuideEnabled(enabled) {
    this.guideEnabled = Boolean(enabled);
  }

  setStage(stageId, patternIndex = 0) {
    this.stageId = STAGE_PRESETS[stageId] ? stageId : 'basic7';
    this.selectedPatternIndex = patternIndex;
  }

  getCurrentPattern(beatIndex = null) {
    const preset = STAGE_PRESETS[this.stageId] || STAGE_PRESETS.basic7;
    if (this.stageId === 'freeLoop') {
      return RHYTHM_PATTERNS[this.selectedPatternIndex] || RHYTHM_PATTERNS[0];
    }
    const b = beatIndex !== null ? Math.max(0, beatIndex) : Math.max(0, this.currentBeatIndex);
    const seqIdx = Math.min(
      preset.sequence.length - 1,
      Math.floor(b / preset.beatsPerPattern)
    );
    const patIdx = preset.sequence[seqIdx];
    return RHYTHM_PATTERNS[patIdx] || RHYTHM_PATTERNS[0];
  }

  async start() {
    await this.audio.init();
    this.stop(false);

    this.isRunning = true;
    this.stats = this.createEmptyStats();
    this.notes = [];

    const now = this.audio.currentTime;
    this.startAudioTime = now + 0.18 + 4 * this.beatDuration;
    this.lastScheduledBeat = -5;
    this.currentBeatIndex = -4;

    this.callbacks.onStateChange?.('running', this.stats);
    this.callbacks.onPatternChange?.(
      this.getCurrentPattern(0),
      0,
      STAGE_PRESETS[this.stageId],
      0,
      this.getTotalStageBeats()
    );

    const tick = () => {
      if (!this.isRunning) return;
      this.update();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(notify = true, reason = 'stopped') {
    this.isRunning = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (notify) {
      this.callbacks.onStateChange?.(reason, { ...this.stats });
    }
  }

  update() {
    const now = this.audio.currentTime;
    const bd = this.beatDuration;
    const relTime = now - this.startAudioTime;
    const totalBeats = this.getTotalStageBeats();

    const lookaheadBeat = Math.floor((relTime + 0.25) / bd);
    while (this.lastScheduledBeat < lookaheadBeat) {
      this.lastScheduledBeat++;
      if (this.lastScheduledBeat < totalBeats) {
        this.scheduleBeat(this.lastScheduledBeat);
      }
    }

    const exactBeat = relTime / bd;
    const activeBeat = Math.floor(exactBeat);
    const phase = exactBeat - activeBeat;

    if (activeBeat !== this.currentBeatIndex) {
      this.currentBeatIndex = activeBeat;
      if (activeBeat < 0) {
        this.callbacks.onCountIn?.(Math.abs(activeBeat));
      } else if (activeBeat < totalBeats) {
        this.callbacks.onCountIn?.(0);
        const pat = this.getCurrentPattern(activeBeat);
        const preset = STAGE_PRESETS[this.stageId];
        const beatInPat = activeBeat % preset.beatsPerPattern;
        this.callbacks.onPatternChange?.(pat, beatInPat, preset, activeBeat, totalBeats);
      }
    }

    if (activeBeat >= 0 && activeBeat < totalBeats) {
      const pat = this.getCurrentPattern(activeBeat);
      let sliceIdx = 0;
      for (let i = 0; i < pat.offsets.length; i++) {
        if (phase >= pat.offsets[i]) sliceIdx = i;
      }
      this.callbacks.onPhase?.(phase, sliceIdx, pat, activeBeat, totalBeats);
    } else if (activeBeat < 0) {
      this.callbacks.onPhase?.(0, -1, this.getCurrentPattern(0), 0, totalBeats);
    }

    const judgeNow = now - this.calibrationMs / 1000;
    for (const note of this.notes) {
      if (!note.judged && judgeNow - note.targetTime > JUDGE_WINDOWS.GOOD) {
        note.judged = true;
        note.result = 'MISS';
        if (this.handMode !== 'demo') {
          this.applyJudgment(note.hand, 'MISS', null, note);
        }
      }
    }

    // 유한 스테이지 완료 확인 (마지막 박자 + 판정 유예시간 경과 후 종료)
    if (Number.isFinite(totalBeats)) {
      const stageEndTime = this.startAudioTime + totalBeats * bd + JUDGE_WINDOWS.GOOD + 0.15;
      if (now >= stageEndTime) {
        this.stop(true, 'completed');
        return;
      }
    }

    if (this.notes.length > 160) {
      this.notes = this.notes.filter((n) => !n.judged || now - n.targetTime < 2);
    }
  }

  scheduleBeat(beatIdx) {
    const bd = this.beatDuration;
    const beatTime = this.startAudioTime + beatIdx * bd;

    if (beatIdx < 0) {
      this.audio.playMetronomeClick(beatTime, beatIdx === -4);
      return;
    }

    const pat = this.getCurrentPattern(beatIdx);
    const isDownbeat = beatIdx % 4 === 0;
    this.audio.playMetronomeClick(beatTime, isDownbeat);

    if (this.handMode === 'demo') {
      this.audio.playLeftBeat(beatTime);
      pat.offsets.forEach((off, idx) => {
        this.audio.playRightTap(idx === 0, beatTime + off * bd);
      });
      return;
    }

    if (this.handMode === 'dual') {
      this.notes.push({
        id: `L-${beatIdx}`,
        hand: 'left',
        beatIdx,
        sliceIdx: 0,
        targetTime: beatTime,
        judged: false,
        result: null
      });
      this.stats.totalNotes++;
    } else if (this.handMode === 'rightOnly') {
      this.audio.playLeftBeat(beatTime);
    }

    pat.offsets.forEach((off, idx) => {
      const targetTime = beatTime + off * bd;
      if (this.guideEnabled) {
        this.audio.playGuideSubdivision(targetTime, idx === 0);
      }
      this.notes.push({
        id: `R-${beatIdx}-${idx}`,
        hand: 'right',
        beatIdx,
        sliceIdx: idx,
        targetTime,
        judged: false,
        result: null
      });
      this.stats.totalNotes++;
    });
  }

  handleTap(hand) {
    this.audio.init();
    const now = this.audio.currentTime;

    if (!this.isRunning || this.handMode === 'demo') {
      if (hand === 'left') this.audio.playLeftBeat();
      else this.audio.playRightTap(true);
      return null;
    }

    if (hand === 'left' && this.handMode === 'rightOnly') {
      this.audio.playLeftBeat();
      return null;
    }

    const calibratedNow = now - this.calibrationMs / 1000;

    let bestNote = null;
    let bestAbsDiff = Infinity;
    let signedDiff = 0;

    for (const note of this.notes) {
      if (note.judged || note.hand !== hand) continue;
      const diff = calibratedNow - note.targetTime;
      const absDiff = Math.abs(diff);
      if (absDiff < bestAbsDiff) {
        bestAbsDiff = absDiff;
        signedDiff = diff;
        bestNote = note;
      }
    }

    if (!bestNote || bestAbsDiff > JUDGE_WINDOWS.GOOD) {
      if (hand === 'left') this.audio.playLeftBeat();
      else this.audio.playRightTap(false);
      if (this.currentBeatIndex < 0) return null;
      this.applyJudgment(hand, 'MISS', null, null);
      return { hand, result: 'MISS', offsetMs: null };
    }

    bestNote.judged = true;
    const result = bestAbsDiff <= JUDGE_WINDOWS.PERFECT ? 'PERFECT' : 'GOOD';
    bestNote.result = result;

    if (hand === 'left') {
      this.audio.playLeftBeat();
    } else {
      this.audio.playRightTap(bestNote.sliceIdx === 0);
    }

    const offsetMs = Math.round(signedDiff * 1000);
    this.applyJudgment(hand, result, offsetMs, bestNote);
    return { hand, result, offsetMs, note: bestNote };
  }

  applyJudgment(hand, result, offsetMs, note) {
    if (result === 'PERFECT') {
      this.stats.perfect++;
      this.stats.combo++;
      this.stats.score += 100 + Math.min(50, this.stats.combo * 2);
    } else if (result === 'GOOD') {
      this.stats.good++;
      this.stats.combo++;
      this.stats.score += 60 + Math.min(25, this.stats.combo);
    } else {
      this.stats.miss++;
      this.stats.combo = 0;
      if (!note) {
        this.audio.playMiss();
      }
    }

    if (this.stats.combo > this.stats.maxCombo) {
      this.stats.maxCombo = this.stats.combo;
    }
    if (offsetMs !== null) {
      this.stats.lastOffsetMs = offsetMs;
      this.stats.offsetSumMs += Math.abs(offsetMs);
      this.stats.offsetCount++;
    }

    this.callbacks.onJudge?.({
      hand,
      result,
      offsetMs,
      note,
      stats: { ...this.stats }
    });
  }
}
