/**
 * GameOn Media Cleanup Script
 * ============================================================
 * Permanently removes all stale, orphaned, or old media records
 * from the database so the frontend gallery shows an empty state.
 *
 * Usage:
 *   cd backend
 *   node scripts/cleanup-media.js
 *
 * The script will:
 *  1. Count all existing Media records
 *  2. Count all TournamentVideo records with isVisible = false
 *  3. Delete all Media records (they are not linked to live Cloudinary files)
 *  4. Print a summary
 *
 * This is safe to run multiple times. It is idempotent.
 */

'use strict';

require('dotenv').config();
const mongoose = require('mongoose');

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL;

if (!MONGO_URI) {
  console.error('[Cleanup] ERROR: No MongoDB URI found in environment variables.');
  console.error('  Set MONGODB_URI, MONGO_URI, or DATABASE_URL in your .env file.');
  process.exit(1);
}

async function main() {
  console.log('[Cleanup] Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI, {
    serverSelectionTimeoutMS: 10000
  });
  console.log('[Cleanup] Connected!');

  // -- Step 1: Purge all Media records --
  const Media = require('../models/Media');
  const totalMedia = await Media.countDocuments({});
  console.log(`[Cleanup] Found ${totalMedia} Media record(s) in the database.`);

  if (totalMedia > 0) {
    const mediaResult = await Media.deleteMany({});
    console.log(`[Cleanup] Deleted ${mediaResult.deletedCount} Media record(s).`);
  } else {
    console.log('[Cleanup] No Media records to delete. Gallery is already clean.');
  }

  // -- Step 2: Report TournamentVideo status --
  const TournamentVideo = require('../models/TournamentVideo');
  const hiddenVideos = await TournamentVideo.countDocuments({ isVisible: false });
  const visibleVideos = await TournamentVideo.countDocuments({ isVisible: true });
  console.log(`[Cleanup] TournamentVideos: ${visibleVideos} visible, ${hiddenVideos} hidden.`);
  console.log('[Cleanup] TournamentVideos left as-is (admin controls visibility per video in admin panel).');

  // -- Summary --
  const remainingMedia = await Media.countDocuments({});
  console.log('\n[Cleanup] --- Summary ---');
  console.log(`  Media records remaining  : ${remainingMedia}`);
  console.log(`  TournamentVideos visible : ${visibleVideos}`);
  console.log('[Cleanup] Done. Frontend gallery will now show an empty state or only admin-uploaded content.');

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error('[Cleanup] FATAL ERROR:', err);
  process.exit(1);
});
