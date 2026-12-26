# Deployment

Import this folder into Vercel as a Vite project. The included vercel.json runs the existing asset download script and builds the site. Set Node.js 22 or newer. The build needs network access to npm and Hugging Face. If the model download fails, use build command npm run build for rules-only mode. No local server is required.

Enter the deployed HTTPS URL in the extension review tab and save it to link to the website. Alternatively set VITE_APP_URL before building the extension. In a build environment run npm ci, npm run assets, npm run build, then npm run extension. Load the resulting extension-build folder using Load unpacked in Chrome or Edge developer mode. The website deployment alone does not install the extension.

The existing adapter and website keep separate local vaults. Use the existing encrypted backup and restore flow to move a profile manually. Account login, automatic cross-device sync and a shared cloud vault are not implemented. No server receives profile values for local matching. Local file preparation is provided by the existing Documents workflow. Site forms require explicit review and submission by the user.

The Upcoming forms section reads public/forms-feed.json from the deployed site every 15 minutes while the page is open. Add entries with title, url, genre and optional deadline. Supported genres are Scholarships, Jobs, Admissions, Exams and Other. The initial feed is empty. Publishing or updating this file supplies the feed; automatic discovery of external sources and background alerts are not implemented.

The source is provided as a workspace copy. Original Desktop files were left unchanged because that folder is outside the writable workspace.
