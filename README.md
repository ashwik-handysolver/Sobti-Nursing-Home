<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/cbe9a290-9b8e-41d1-92de-9c6e3d79320c

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Copy [.env.example](.env.example) to `.env.local` and set `ASSEMBLYAI_API_KEY` and `GEMINI_API_KEY`.
   AssemblyAI turns each recording into a transcript, which the app shows straight away; Gemini
   then analyses the transcript, trying the models in `GEMINI_MODELS` in order (see `.env.example`).
3. Run the app:
   `npm run dev`

## Google Drive import

Recordings dropped into one shared Google Drive folder are offered to everyone signed in, in a
"New recording ready to import" popup (checked when the app opens, every 2 minutes, and when the tab
regains focus). Whoever presses **Import** owns the recording. The server copies the file into Supabase
storage and transcribes it; the analysis then runs in the background. When it finishes, the recording is
filed under the patient with the same phone number, or a new patient is created. The number comes from the
file name first (for example `Call_+91 98765 43210_20261216.m4a`), then from the conversation if the full
number was said. If neither has one, the recording asks "Which patient is this?".

Setup, once:

1. In [Google Cloud Console](https://console.cloud.google.com/), pick or create a project and enable the
   **Google Drive API**.
2. **IAM & Admin → Service Accounts → Create service account** (no roles needed). Open it, then
   **Keys → Add key → Create new key → JSON**, which downloads a key file.
3. Share the Drive folder with the service account's email (`…@….iam.gserviceaccount.com`) as **Viewer**.
4. Set `GOOGLE_SERVICE_ACCOUNT_JSON` (the key file's contents, or base64 of them) and
   `GOOGLE_DRIVE_FOLDER_ID` (the end of the folder's link) in `.env.local` and in Vercel.
5. Run [supabase/drive_imports.sql](supabase/drive_imports.sql) in the Supabase SQL Editor.

## Festive effects

Which festival is on comes from the shared [Festival API](https://github.com/ashwik-handysolver/festival-api);
how it looks comes from the [@handysolver/festive](https://www.npmjs.com/package/@handysolver/festive) package. If the API cannot be reached, nothing festive shows.

- **Change a date:** edit the Festival API's calendar. This app does not need redeploying.
- **Preview:** add `?festival=christmas` to the address and reload, or use the sidebar's Preview picker
  under `npm run dev`. Also `diwali`, `dussehra`, `new-year`, `republic-day`, `independence-day`, `holi`.
- **Turn it off:** the "Festive effects" switch in the sidebar.
- **Add a kind of festival:** add it to the API, then give it a design in the package.
  One without a design is ignored.
