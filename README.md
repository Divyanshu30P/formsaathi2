# FormSaathi

Independent, local-first form assistant for a hackathon. All samples are fictional. Only the person using a destination website can submit a form.

## Run the production build offline

Extract the entire ZIP. In the FormSaathi directory, use Node.js 22.12+ or 24 and run

```sh
node scripts/serve.mjs
```

Open **http://127.0.0.1:4173/** in a recent desktop Chromium browser. Keep the terminal running. The server binds only to that computer and serves files from `dist/`. It has no API, telemetry or upload route. No npm install, account, model download or internet connection is needed for the prebuilt version. Opening index.html directly will prevent the workers from loading.

The first model load includes a large tokenizer and a quantized model. Wait for **Local AI ready** before scanning to include embeddings. Scans during loading use rules. Rescan after the status changes. If model assets are unavailable, the app displays **Rules only**.

## 90-second demo

| Time | Action |
| --- | --- |
| 0–12 s | Choose **Try fictional profile**. Open **Master profile** to show Asha’s reusable details, then close. |
| 12–25 s | Shuffle the scholarship form and change labels. Type a manual answer. Scan and point out the preserved answer, Hindi DOB and separate family roles. |
| 25–45 s | Select high-confidence matches. Inspect the phone conversion and check it separately. Review the resized passport image and the unchanged résumé. Approve each individually. |
| 45–58 s | Fill approved. Show the verified counts. Inspect the missing percentage. It stays empty without an official rule. Edit a filled answer, then undo. |
| 58–75 s | Import HTML and choose **Try unseen sample**. Scan. Expand an unfamiliar question to show evidence, cosine and margin. The constellation is unknown. |
| 75–90 s | Expand that field and add a fictional custom fact. Choose its path, approve, select **Remember here**, then fill. Inspect **Mappings**. No submission is performed. |

For a repeatable encrypted-storage demo, exit the fictional session, create a private profile with fictional facts, save a mapping, export a backup from Settings and reload. Unlock again and import the same markup. Demo changes disappear on exit. A private vault persists independently.

## Build from source

The source is included alongside the production build. Use Node 22.12+ or 24, npm and curl. The setup stage needs the npm registry and the pinned public model repository. The web app has no runtime dependency on either.

```sh
npm ci --ignore-scripts
npm run assets
npm run dev
```

For a release and tests, stop the dev server first.

```sh
npm run build
npm test
npx playwright install chromium
npm run e2e
npm run extension
node tests/isolated.mjs
node tests/extension.mjs
```

The web tests run against the production build. The isolated-world test runs the real compiled content script at a second loopback origin. The full Chrome integration test needs a machine capable of starting persistent Chromium with extensions. It creates a temporary test copy with loopback-only permission to simulate the toolbar gesture, then removes it. The released manifest has no host permissions.

The lockfile pins package contents. The asset script verifies SHA-256 digests of config.json, tokenizer.json, tokenizer_config.json and onnx/model_quantized.onnx from Xenova/paraphrase-multilingual-MiniLM-L12-v2 at revision 2c4055b12046f11709e9df2c122e59ffbdc2f900. It copies ONNX Runtime Web's JSEP loader and WASM from the installed package. To rebuild without downloading model assets, copy the included dist/models and dist/ort directories into public before building. Building with no assets produces a rules-only site. Use the same browser origin for each session. Changing the port or hostname creates a separate IndexedDB store.

## Architecture and privacy

- React, strict TypeScript, Vite and Tailwind drive the dashboard. React Hook Form and Zod handle editing. The versioned decrypted profile uses a person object plus rows identified by UUID for contacts, addresses, qualifications, links and custom facts. Blank facts are allowed.
- Dexie stores a versioned encrypted envelope in IndexedDB. AES-256-GCM uses fresh 96-bit IVs for the JSON record and each binary file, with version and record identifier authenticated. PBKDF2-HMAC-SHA-256 uses a random 128-bit vault salt and 600,000 iterations. The derived key is nonextractable and stays in memory. Imported backups must pass schema and authentication checks for all records before the single replacement write.
- Use a strong passphrase. There is no recovery service. Losing the passphrase, clearing browser storage or losing access to the origin can remove access permanently. Retain a separate encrypted backup. Use one editor tab at a time. Lock explicitly or allow five minutes of inactivity. The profile is decrypted while unlocked. A compromised browser, malicious scripts or someone using that session could read it. Memory clearing is best effort. Already downloaded files and released live answers remain outside the vault.
- The scanner uses ephemeral DOM references, accessible names, nearby hints, section/legend context, control types, options, constraints and occupancy. The practice observer debounces changes by 250 ms. A parse5 worker reconstructs HTML into new controls. Input limits are 512 KiB, 48 levels, about 8,000 nodes, 200 controls and 500 options per control. The worker times out instead of running imported markup. Do not paste secrets into labels. Labels and user-defined descriptions may themselves be sensitive.
- Ranking only receives descriptors, concept metadata and path mappings. It never reads the profile's answers. The local worker only receives unresolved label/context strings and compatible concept descriptions. Transformers.js uses WASM, quantized weights, normalized mean pooling and in-memory concept caching by model and schema. The runtime disables remote model loads. Pattern checking runs in a separate short-lived validation worker.
- Exact scoped choices, autocomplete and vocabulary lead. Incompatible types, subjects and scales are eliminated. Other candidates combine nonnegative cosine × 0.70, token overlap × 0.20 and compatible context × 0.10, with competing lexical and metadata scores. Small function words are removed only for overlap. Scores rank matches and are not probabilities. Below 0.60 the app asks. High confidence needs at least 0.85 and a 0.15 margin. Fuzzy labels, close ties, conflicts, derived results, document attachments and manual changes require individual review. A remembered rule stores the chosen path with the context, never the answer. It is saved after a successful approved fill.
- Names, strict calendar dates, Indian telephone formats and option matching are handled locally. Supply an official percentage or explicitly approve a per-qualification multiplier and offset. The optional inverse needs its own approval. Decimal.js rounds derived values half up to two decimal places. No default academic conversion factor is assumed.
- Document preparation checks extension, MIME and header. Images are decoded locally with orientation handling. The canvas preserves proportions and uses white padding when appropriate. Bounded JPEG quality and size attempts stop on failure. Verify legibility yourself. Supported PDFs retain their bytes. Oversized PDFs need a smaller original. Basic format checks do not establish the authenticity or safety of a file.
- The verified fraction counts retained new non-file fills among empty eligible fields first observed during the session, including unknowns. Attachments are separate. Estimated savings use eight seconds per non-file fill plus thirty per attachment, less elapsed review time, floored at zero. The manual trial timer is independent. Verification establishes browser retention only.

## Optional Chrome adapter

From an extracted release run `node scripts/unpack-extension.mjs` once. From source run `npm run build` followed by `npm run extension`. In Chrome open chrome://extensions, enable Developer mode, select **Load unpacked** and choose **extension-build**. For a safe rehearsal run `node scripts/serve.mjs`, open http://127.0.0.1:4173/samples/unseen.html and invoke the toolbar action.

The action uses activeTab and scripting for the current top document. A trusted extension tab claims the destination through a one-time background handshake and shows its origin. The extension has its own vault. Transfer data only through explicit encrypted backup and restore. The isolated adapter receives approved answers and prepared files only after destination confirmation. It checks the same tab, document, origin, address, fingerprint, visibility and occupancy. Rescan manually after dynamic changes. Undo is available for two minutes while the adapter remains in the same document. Destination scripts can read or upload data immediately. Undo cannot revoke it. No programmatic submission, agreement click or navigation to the next page is implemented.

## Scope and limitations

- The website never operates on other tabs. Import is an inert local reconstruction. External CSS, hidden-by-stylesheet logic, defaults, scripts, remote options and server validation are not reproduced. Unknown fields can be completed manually or skipped. Complex widgets, closed shadow trees, embedded frames and conditional paths that require external scripts remain manual.
- The vocabulary and safety filters are conservative heuristics. Review every release, especially unfamiliar languages, repetitions, ambiguous roles, nonstandard document requirements and sensitive fields. Exact institution rules and true guardian relationships must come from you. Original file upload is limited to 12 MB each. Image processing is bounded. There is no OCR, PDF recompression, signature processing or guarantee of portal acceptance.
- A site may reject synthetic events or file assignments. Use the prepared download for manual attachment. The optional adapter currently uses explicit rescans, handles up to 200 top-document controls and does not provide the entire practice analytics view. See TEST-RESULTS.md for the verified boundary.

