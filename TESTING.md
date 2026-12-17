# Testing Zero Q

Two ways: by hand with a real AI key (about 15 minutes), and the automated tests.

## By hand

You need Chrome on a laptop, a Google account, and 5 or more photos of yourself. A couple of group photos make it a better test.

### 1. Get a Gemini API key

1. Open aistudio.google.com/apikey and sign in.
2. Click **Create API key** and copy it (it starts with `AIza`).
3. Turn on billing for that project. On the free tier Google may use what you send, including your photos, to improve its models, and try-on does not work at all.

### 2. Install

Firefox and Safari: see the browser table in [README.md](README.md#install). These steps use Chrome.

1. Unzip the Zero Q zip into a folder you will keep (Chrome loads it from there). Or from the repo: `npm install && npm run build`, then use `apps/extension/dist`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder. A Zero Q tab opens.
4. Pin Zero Q: the puzzle icon in the toolbar, then the pin next to Zero Q.

Updating later: replace the folder contents and click the reload arrow on the Zero Q card.

### 3. Setup

1. **Set up Zero Q**, paste the key, **Continue**.
2. Add your photos: drop them, choose them, or press **Google Photos** and tap them there.
3. Watch a group photo: everyone else dims, your whole body is outlined and named "You", then the photo is cut down to you.
4. Tap **You** on a photo. The whole photo opens with exactly what was taken lit up. If it chose the wrong person, tap your own face.
5. **Continue**, choose what you usually spend, **Read my photos**.
6. Check what Zero Q understood:
   - Do "You usually wear" and the style name sound like you?
   - Are the colours ones you wear well?
   - Are the pieces under "Found in your photos" really yours, each cut from the right part of the photo?

### 4. Ask about a piece

1. Open a product page on a brand's store and press the Zero Q pill, or right-click any clothing photo and choose **Rate this for me**, or press `Alt+Shift+X` and click a photo.
2. Check the answer:
   - Things you would buy score 75 or more (Buy it); things you would never wear score under 55 (Skip it).
   - The reasons mention your colours and taste, not general praise.
   - "Wear it with what you own" shows real pieces from your wardrobe, including ones from your photos.

If everything scores 70 to 85, it is being polite. That is worth reporting.

### 5. Find it for me

1. From Searched, press **Find it for me**. Type "black tee under 800", or set piece, colour and price.
2. It reads the stores you have asked about and ends on one pick, with its reasons and what to wear it with.
3. **Change**, clear everything, and press **Surprise me**.

### 6. Wardrobe and Me

1. Wardrobe opens with your head-to-toe photos. Tap one to see the pieces found in it.
2. The **+** beside the title adds more clothes, one piece per photo.
3. Your photo, top right, opens Me: the same understanding as at the end of setup, what Zero Q has learned since, and Settings.

### When something breaks

- Nothing on a page: reload the page once after installing. Pages that were open before the install do not have Zero Q.
- No right-click option: it only shows on images. Some sites draw products as backgrounds; use `Alt+Shift+X`.
- Errors are shown in plain words in the panel. A screenshot of the panel and the site address is enough to report one.

### Costs (rough)

Reading your photos is one request, a cent or two. Each answer is well under a cent on Gemini Flash. Each try-on is a few cents. Prices change; check ai.google.dev/pricing.

## Automated

```bash
npm test               # unit tests: detection, faces and body, matching, scoring, briefs, memory
npm run typecheck
npm run test:browser   # the built extension in Chromium, light and dark
```

The browser tests (`e2e/`) load the real extension and need no key and no network beyond the first run:

- `setup.e2e.mjs` goes through setup with three solo photos and one group photo. It checks the whole-body highlight, the crop, what Zero Q understood, the pieces cut into the wardrobe, and your photos in Wardrobe and Me.
- `panel.e2e.mjs` opens a product page on a small made-up store served from your computer, asks "Should I buy this?", checks the pairing with pieces from your photos, runs Find it for me and Surprise me, and runs the axe accessibility checker on every screen.

The AI is replaced by fixed answers (`e2e/mock-ai.mjs`). The photos of people are the sample photos from the Human library; they are fetched into `e2e/.photos` on first run and are not part of the repo. Screenshots land in `e2e/out`.

First time: `npx playwright install chromium`.
