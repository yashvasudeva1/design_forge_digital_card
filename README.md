<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy the Design Forge card

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/239fa577-7047-43db-8611-62943bf86ee0

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Copy [.env.example](.env.example) to `.env` and add the Google Wallet issuer ID and
   service-account credentials there. The `.env` file is ignored by Git and must never be
   exposed to the browser or committed. For a deployment, set the same values as encrypted
   environment variables in the hosting provider.
3. Run the app:
   `npm run dev`
