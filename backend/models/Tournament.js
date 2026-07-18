/**
 * Tournament Model for GameOn Platform
 */

const mongoose = require('mongoose');

const TournamentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    maxlength: 50
  },
  description: {
    type: String,
    maxlength: 500
  },
  thumbnail: {
    type: String,
    default: ''
  },
  qrCode: {
    type: String,
    default: ''
  },
  media: [{
    type: String
  }],
  upiId: {
    type: String,
    default: ''
  },
  game: {
    type: String,
    required: true
  },
  map: {
    type: String,
    default: 'TBD'
  },
  tournamentType: {
    type: String,
    enum: ['solo', 'duo', 'squad'],
    default: 'squad'
  },
  entryFee: {
    type: Number,
    required: true
  },
  prizePool: {
    type: Number,
    required: true
  },
  maxParticipants: {
    type: Number,
    default: 100
  },
  currentParticipants: {
    type: Number,
    default: 0
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date
  },
  roomDetails: {
    roomId: String,
    password: String,
    credentialsReleased: { type: Boolean, default: false },
    manualRelease: { type: Boolean, default: false },
    releaseTime: Date // When credentials should be auto-released
  },
  status: {
    type: String,
    enum: ['draft', 'upcoming', 'registration_open', 'registration_closed', 'live', 'completed', 'archived', 'cancelled'],
    default: 'draft'
  },
  // Scheduling mode — 'fixed_date' (default) or 'full_lobby' (starts after lobby fills)
  schedulingMode: {
    type: String,
    enum: ['fixed_date', 'full_lobby'],
    default: 'fixed_date'
  },
  // Full Lobby scheduling configuration
  lobbyConfig: {
    totalTeams: { type: Number, default: 25 },
    playersPerTeam: { type: Number, default: 4 },
    minPlayersPerTeam: { type: Number, default: 1 }, // minimum per team to count as "ready"
    autoScheduleAfterHours: { type: Number, default: 24 }, // hours after lobby completion to schedule
    autoNotify: { type: Boolean, default: true },
    lobbyCompleted: { type: Boolean, default: false },
    lobbyCompletedAt: { type: Date },
    teamsReady: { type: Number, default: 0 }, // cached count of teams meeting minimum
    scheduledMatchDate: { type: Date }, // set when admin generates the match date
    matchScheduledAt: { type: Date },   // timestamp when admin clicked "Generate"
    adminNotified: { type: Boolean, default: false } // whether admin was notified of lobby completion
  },
  isVisible: {
    type: Boolean,
    default: true
  },
  isPublic: {
    type: Boolean,
    default: true
  },
  // Settings toggles from TournamentForm
  allowSpectators: {
    type: Boolean,
    default: true
  },
  requireScreenshots: {
    type: Boolean,
    default: true
  },
  autoStart: {
    type: Boolean,
    default: false
  },
  // Slot Lock configuration — backend is the single source of truth
  slotLock: {
    enabled: { type: Boolean, default: false },
    mode: {
      type: String,
      enum: ['manual', 'automatic'],
      default: 'manual'
    },
    // For automatic mode: lock X minutes before tournament start
    autoLockMinutes: {
      type: Number,
      enum: [5, 10, 15, 30],
      default: 10
    }
  },
  terms: {
    type: String,
    default: ''
  },
  // Prize distribution from TournamentForm
  prizeDistribution: [{
    position: { type: Number },
    percentage: { type: Number },
    amount: { type: Number }
  }],
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin'
  },
  participants: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    joinedAt: { type: Date, default: Date.now },
    slotNumber: { type: Number, default: 0 },
    teamNumber: { type: Number },
    kills: { type: Number, default: 0 },
    rank: { type: Number },
    paymentData: { type: mongoose.Schema.Types.Mixed },
    paymentStatus: { 
      type: String, 
      enum: ['pending', 'completed', 'failed'], 
      default: 'pending' 
    },
    paymentId: { type: String },
    hasEditedSlot: { type: Boolean, default: false },
    slotUpdatedAt: { type: Date }
  }],
  winners: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    position: { type: Number },
    prize: { type: Number },
    kills: { type: Number },
    rank: { type: Number }
  }],
  screenshots: [{
    participant: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    url: String,
    verified: { type: Boolean, default: false }
  }],
  rules: {
    type: [String],
    default: [
      'No cheating or use of hacks',
      'Respect all players and moderators'
    ]
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for better performance
TournamentSchema.index({ status: 1 });
TournamentSchema.index({ startDate: 1 });
TournamentSchema.index({ game: 1, status: 1 });
TournamentSchema.index({ 'participants.user': 1 });

// Pre-save middleware for timestamps
TournamentSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Cascade delete RoomSlots when a tournament is deleted
TournamentSchema.pre('findOneAndDelete', async function(next) {
  try {
    const docToUpdate = await this.model.findOne(this.getQuery());
    if (docToUpdate) {
      await mongoose.model('RoomSlot').deleteMany({ tournament: docToUpdate._id });
    }
    next();
  } catch (error) {
    next(error);
  }
});

// Instance method to check if user has joined
TournamentSchema.methods.hasUserJoined = function(userId) {
  return this.participants.some(p => p.user.toString() === userId.toString());
};

// Instance method to get user participation
TournamentSchema.methods.getUserParticipation = function(userId) {
  return this.participants.find(p => p.user.toString() === userId.toString());
};

module.exports = mongoose.model('Tournament', TournamentSchema);
