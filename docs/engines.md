# The engines

Zero Q is a handful of small engines. Each does one job. Some run by themselves; the rest wait until you ask.

| Engine | What it does | Starts | Runs where | Code |
| --- | --- | --- | --- | --- |
| Detect | Notices that a page is a product page and reads its name, price, photos, sizes and reviews from what the store publishes | By itself, on every page you open | In the page | `packages/core/src/detect.ts`, `apps/extension/src/content.ts` |
| Vision | Finds every face and every whole person in a photo of you, and for one person their shoulders, hips, knees and ankles | By itself, when you add a photo in setup | On your device, in a worker. Nothing is sent anywhere | `apps/extension/src/vision-worker.ts`, `lib/vision.ts` |
| Identity | Works out which face is yours across your photos, from one or two photos of just you (or one tap) | By itself, as photos are read | On your device | `packages/core/src/faces.ts` |
| Body | Decides which whole person your face belongs to, lights that body up so you can check it, cuts the photo to it, and finds where your top, bottom and shoes are | By itself, once Identity is sure | On your device | `packages/core/src/body.ts`, `ui/screens/Setup.tsx` |
| Style | Reads your photos once and writes down what it understood: what you usually wear, your colours, what you go for, what suits you, and each piece you are wearing | When you press "Read my photos" | Your AI provider (Gemini or Claude), with your key | `apps/extension/src/lib/profile.ts` |
| Wardrobe from photos | Cuts each piece the Style engine saw out of your photo and saves it as a wardrobe piece | By itself, right after Style | On your device | `apps/extension/src/lib/looks.ts` |
| Matching | For any piece, finds what you own that goes with it, and anything you own that is nearly the same | By itself, on every answer, pick and wardrobe row | On your device | `packages/core/src/match.ts`, `outfit.ts` |
| Scoring | Turns the AI's facts about a piece (colour, cut, your likes) into a score from 0 to 100 with a fixed formula, then Buy it, Sleep on it or Skip it | On a product page by itself; anywhere else when you right-click a photo or press Alt+Shift+X | Facts from your AI provider, the score on your device | `packages/core/src/score.ts`, `lib/profile.ts` |
| Find | Looks through the stores you visit for what you asked for (or for anything, with "Surprise me"), scores the best few and ends on one pick | When you press Find | Reads store pages from your browser; scores with your AI provider | `packages/core/src/brief.ts`, `lib/find.ts`, `lib/catalog.ts` |
| Memory | Keeps a log of what you rated, bought and said about scores, and builds a taste memory from it that goes into later answers | By itself, in the background | On your device | `packages/core/src/memory.ts`, `lib/events.ts` |
| Try-on | Shows a piece on your own photo | When you press Try on | Your try-on provider | `apps/extension/src/lib/vto.ts` |
| Sync | Copies your data to a folder you chose, or to your own Google Drive (encrypted) | By itself, once you turn it on in Settings | Your computer or your Drive | `lib/folder.ts`, `lib/sync.ts` |

## How one answer is made

1. Detect sees a product page and tells the side panel.
2. Scoring asks your AI provider for facts about the piece, with your profile (from Style), your wardrobe and your taste memory in the request.
3. Matching finds the pieces you own that go with it, including the ones cut from your photos, and anything you own that is nearly the same.
4. The formula gives the score. The panel shows the answer, the reasons, and "Wear it with what you own".

## What stays on your device

Vision, Identity and Body run inside the browser with models that ship in the extension (face models from face-api, person and pose models from Human). Face measurements are held in memory while you add photos and are never saved. Only the Style, Scoring, Find and Try-on engines send anything out, and only to the provider whose key you entered.
