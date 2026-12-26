# ThumbBeat (엄지박자 · 리듬파이)

스마트폰 가로모드에서 **왼엄지로 정박(1박)**을 유지하고, **오른엄지로 박자 쪼개기(음표 + 원형 분할 + 과일 음절)**를 훈련하는 듀얼 엄지 리듬 게임입니다.

## 주요 기능
- **가로모드 듀얼 엄지 조작**: 멀티터치(`pointerId`) 분리 인식으로 양엄지 동시 타격 지원
- **3단 표시 전환**: `음표 + 과일` / `음표만` / `과일만`
- **3가지 모드**: 기본 7분할 코스(28박), 과일 리듬 챌린지(24박), 자유 집중 연습(8종 패턴)
- **정밀 타이밍 엔진**: `AudioContext` 기반 스케줄링, ±ms 오차 피드백, 터치 오프셋 보정(-120~+120ms), 완주 등급(`S/A/B/C`) 리포트
- **PWA & 스토어 패키징 대응**: 오프라인 캐시(`sw.js`) + Capacitor(`capacitor.config.json`) 구성

## 1. GitHub Pages로 핸드폰 테스트하기
1. 이 저장소를 GitHub(`main` 또는 `master` 브랜치)에 푸시합니다.
2. GitHub 저장소 **Settings → Pages → Source**에서 **GitHub Actions**를 선택합니다.
3. `.github/workflows/pages.yml`이 자동 배포를 완료하면 생성되는 `https://<유저명>.github.io/<저장소명>/` 주소로 스마트폰 브라우저에서 접속합니다.
4. 스마트폰에서 **홈 화면에 추가**하면 가로모드 전체화면 앱처럼 테스트할 수 있습니다.

## 2. PC 로컬 테스트
```powershell
powershell -ExecutionPolicy Bypass -File ".\serve.ps1" -Port 8088
```

## 3. App Store / Google Play 빌드 (Capacitor)
```bash
npm install
npx cap add android
npx cap add ios     # macOS Xcode 환경 필요
npx cap sync
npx cap open android
npx cap open ios
```
