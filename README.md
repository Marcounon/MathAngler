# MathAngler

An underwater Android game for practicing multiplication tables. You are an
angler fish: answer the question to eat the fish before it gets away — or
before something nastier gets *you*.

## How it plays

- **Pick your tables** – choose any mix of the 1–12 times tables on the menu.
- **Pick a speed** – Easy (8s), Medium (5s), Hard (3.5s) or Extra Hard (2.5s)
  per question; harder speeds multiply your points.
- **Pick how to answer** – multiple choice (tap one of four bubbles) or type
  the answer on a number pad (+1 second and 1.5x points).
- **Beat the timer** – a creature swims at you carrying a question.
  Tap the right answer bubble to lunge and eat it.
- **Faster = more points and more growth** – quick answers score up to 4x a
  slow one, build a streak multiplier, and make your angler grow faster
  (Tiny Fry → Little Lurker → … → LEVIATHAN) as you dive into darker water.
- **Too slow or wrong** – friendly fish dart away and you shrink a little;
  jellyfish, pufferfish and sharks attack and cost you a heart.
- **Boss fights** – every 10th creature is a Giant Squid that takes several
  correct answers to defeat.
- Missed facts come back a couple of questions later, and the game-over
  screen lists the facts to keep practicing.

## Project layout

| Path | What |
| --- | --- |
| `app/src/main/assets/` | The game itself (HTML5 canvas, no external assets – all art and sound are generated in code) |
| `app/src/main/java/.../MainActivity.kt` | Full-screen WebView host |
| `.github/workflows/build.yml` | Builds a debug APK on every push |

## Building

Open the project in Android Studio and press Run, or from a terminal:

```
./gradlew assembleDebug
```

The APK lands in `app/build/outputs/apk/debug/`. A dive is won by getting 20 answers right; winners can record their name and
score on a top-10 board stored on the device.

Each push also builds an APK
in GitHub Actions (download it from the run's **Artifacts**).

For quick iteration you can open `app/src/main/assets/index.html` directly in
a desktop browser (keys 1–4 pick an answer).
