/**
 * ThumbBeat 리듬 패턴 및 과일 음절 연상 데이터 정의
 * - 보편적 7종 박자 분할 + 셋잇단음표(3연음)
 */

export const RHYTHM_PATTERNS = [
  {
    id: 'quarter',
    index: 1,
    name: '4분음표 (정박)',
    shortName: '1박',
    countLabels: ['1'],
    offsets: [0],
    durations: [1],
    noteType: 'quarter',
    fruit: {
      name: '배',
      syllables: ['배'],
      emoji: '🍐',
      english: 'Pear'
    },
    difficulty: 1,
    tip: '왼엄지와 오른엄지가 동시에 딱 1번 만납니다.'
  },
  {
    id: 'eighths',
    index: 2,
    name: '8분음표 2개',
    shortName: '2분할',
    countLabels: ['1', '&'],
    offsets: [0, 0.5],
    durations: [0.5, 0.5],
    noteType: 'eighths',
    fruit: {
      name: '사과',
      syllables: ['사', '과'],
      emoji: '🍎',
      english: 'Ap-ple'
    },
    difficulty: 1,
    tip: '1박을 반으로 균등하게 나누어 2번 칩니다.'
  },
  {
    id: 'sixteenths',
    index: 3,
    name: '16분음표 4개',
    shortName: '4분할',
    countLabels: ['1', 'e', '&', 'a'],
    offsets: [0, 0.25, 0.5, 0.75],
    durations: [0.25, 0.25, 0.25, 0.25],
    noteType: 'sixteenths',
    fruit: {
      name: '파인애플',
      syllables: ['파', '인', '애', '플'],
      emoji: '🍍',
      english: 'Wa-ter-mel-on'
    },
    difficulty: 2,
    tip: '1박 안에 빠르고 고르게 4번을 채워 넣습니다.'
  },
  {
    id: 'dotted-eighth-sixteenth',
    index: 4,
    name: '점8분 + 16분음표',
    shortName: '3/4 + 1/4',
    countLabels: ['1', 'a'],
    offsets: [0, 0.75],
    durations: [0.75, 0.25],
    noteType: 'dotted8_16',
    fruit: {
      name: '망고',
      syllables: ['망—', '고'],
      emoji: '🥭',
      english: 'Man—go'
    },
    difficulty: 2,
    tip: '길게 끌다가 마지막 16분음표 타이밍(a)에 톡 칩니다.'
  },
  {
    id: 'syncopation-16-8-16',
    index: 5,
    name: '16분 + 8분 + 16분',
    shortName: '당김음',
    countLabels: ['1', 'e', 'a'],
    offsets: [0, 0.25, 0.75],
    durations: [0.25, 0.5, 0.25],
    noteType: 'sync_16_8_16',
    fruit: {
      name: '토마토',
      syllables: ['토', '마—', '토'],
      emoji: '🍅',
      english: 'To-ma—to'
    },
    difficulty: 3,
    tip: '첫 음 직후 바로 치고, 가운데를 비운 뒤 끝박(a)에 마무리합니다.'
  },
  {
    id: 'eighth-two-sixteenths',
    index: 6,
    name: '8분 + 16분 2개',
    shortName: '1/2 + 1/4 + 1/4',
    countLabels: ['1', '&', 'a'],
    offsets: [0, 0.5, 0.75],
    durations: [0.5, 0.25, 0.25],
    noteType: 'eighth_two16',
    fruit: {
      name: '복숭아',
      syllables: ['복—', '숭', '아'],
      emoji: '🍑',
      english: 'Peach—es!'
    },
    difficulty: 2,
    tip: '첫 타격 후 반 박자를 쉬고, 후반에 2번 빠르게 칩니다.'
  },
  {
    id: 'two-sixteenths-eighth',
    index: 7,
    name: '16분 2개 + 8분',
    shortName: '1/4 + 1/4 + 1/2',
    countLabels: ['1', 'e', '&'],
    offsets: [0, 0.25, 0.5],
    durations: [0.25, 0.25, 0.5],
    noteType: 'two16_eighth',
    fruit: {
      name: '딸기잼',
      syllables: ['딸', '기', '잼—'],
      emoji: '🍓',
      english: 'Straw-ber-ry'
    },
    difficulty: 2,
    tip: '초반에 빠르게 2번 치고, 세 번째 음(&)을 반 박자 유지합니다.'
  },
  {
    id: 'triplet',
    index: 8,
    name: '셋잇단음표 (3연음)',
    shortName: '3연음',
    countLabels: ['1', 'trip', 'let'],
    offsets: [0, 1 / 3, 2 / 3],
    durations: [1 / 3, 1 / 3, 1 / 3],
    noteType: 'triplet',
    fruit: {
      name: '바나나',
      syllables: ['바', '나', '나'],
      emoji: '🍌',
      english: 'Ba-na-na'
    },
    difficulty: 3,
    tip: '1박을 정확히 3등분하여 둥글게 굴려 칩니다.'
  }
];

export const STAGE_PRESETS = {
  basic7: {
    id: 'basic7',
    title: '기본 7분할 코스',
    subtitle: '전반 2마디 집중 + 후반 연속 돌파 (84박)',
    beatsPerPattern: 4,
    loop: false,
    sequence: [
      0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
      0, 1, 2, 3, 4, 5, 6
    ]
  },
  fruitChallenge: {
    id: 'fruitChallenge',
    title: '과일 리듬 챌린지',
    subtitle: '과일 음절과 음표를 읽으며 8종 콤보 도전 (80박)',
    beatsPerPattern: 4,
    loop: false,
    sequence: [
      0, 1, 0, 1, 3, 1, 5, 6, 2, 7,
      4, 3, 5, 6, 2, 4, 7, 2, 4, 7
    ]
  },
  freeLoop: {
    id: 'freeLoop',
    title: '자유 집중 연습',
    subtitle: '원하는 패턴을 선택해 무한 반복 연습',
    beatsPerPattern: 9999,
    loop: true,
    sequence: [0]
  }
};

export function getPatternById(id) {
  return RHYTHM_PATTERNS.find((p) => p.id === id) || RHYTHM_PATTERNS[0];
}
