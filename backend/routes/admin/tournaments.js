/**
 * Admin Tournament Management Routes
 * Handles tournament creation, editing, deletion, and management
 */

const express = require('express');
const multer = require('multer');
const { validationResult } = require('express-validator');
const Tournament = require('../../models/Tournament');
const User = require('../../models/User');
const Admin = require('../../models/Admin');
const Transaction = require('../../models/Transaction');
const { authenticateAdmin, requirePermission, auditLog } = require('../../middleware/adminAuth');
const { validateTournament, validateRoomDetails, validateWinnerDistribution } = require('../../middleware/tournamentValidation');
const { uploadImage } = require('../../config/cloudinary');
const router = express.Router();
const isServerless = !!process.env.VERCEL || !!process.env.AWS_LAMBDA_FUNCTION_NAME;

// Cloudinary-only storage - no local files
// Reads env vars lazily at call-time so Render-injected vars are always current
const CLOUDINARY_PLACEHOLDERS = new Set([
  'your-cloud-name', 'your-api-key', 'your-api-secret',
  'your_cloudinary_cloud_name', 'your_cloudinary_api_key', 'your_cloudinary_api_secret',
]);

const hasCloudinaryConfig = () => {
  return true; // We now use a guaranteed fallback config in cloudinary.js
};

// Log Cloudinary env-var status at startup for diagnostics
console.log('[Admin/Tournaments] Cloudinary configuration is guaranteed via fallback credentials');

// Memory storage for multer - files go directly to Cloudinary
const memoryStorage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|webp/;
  const extname = allowedTypes.test(require('path').extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);

  if (extname && mimetype) {
    return cb(null, true);
  }

  cb(new Error('Only JPG, PNG, or WEBP images are allowed'));
};

const paymentQrUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter
});

const thumbnailUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter
});

// Upload image directly to Cloudinary
const uploadToCloudinary = async (file, folder) => {
  if (!hasCloudinaryConfig()) {
    throw new Error('Cloudinary is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET environment variables.');
  }

  try {
    console.log(`Uploading to Cloudinary folder: ${folder}`);
    console.log('File details:', {
      originalname: file.originalname,
      mimetype: file.mimetype,
      size: file.size
    });

    const result = await uploadImage(file, folder);
    console.log('Cloudinary upload successful:', result.url);
    return result.url;
  } catch (error) {
    console.error('Cloudinary upload failed:', error);
    throw new Error(`Failed to upload image to Cloudinary: ${error.message}`);
  }
};

// Cloudinary status diagnostic route - no authentication required
router.get('/cloudinary-status', (req, res) => {
  const name = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const key = (process.env.CLOUDINARY_API_KEY || '').trim();
  const secret = (process.env.CLOUDINARY_API_SECRET || '').trim();
  const configured = hasCloudinaryConfig();

  res.json({
    success: true,
    cloudinary: {
      configured,
      CLOUDINARY_CLOUD_NAME: name ? `"${name}"` : 'MISSING',
      CLOUDINARY_API_KEY: key ? `set (${key.length} chars)` : 'MISSING',
      CLOUDINARY_API_SECRET: secret ? 'set' : 'MISSING',
      isPlaceholder: {
        cloud_name: CLOUDINARY_PLACEHOLDERS.has(name),
        api_key: CLOUDINARY_PLACEHOLDERS.has(key),
        api_secret: CLOUDINARY_PLACEHOLDERS.has(secret),
      },
    },
    node_env: process.env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// Debug route - no authentication required (must be before middleware)
router.get('/debug', async (req, res) => {
  try {
    console.log('Debug route - No auth required');
    
    const tournaments = await Tournament.find({})
      .sort({ startDate: -1 })
      .lean();

    console.log('Debug route - Found tournaments:', tournaments.length);
    
    res.json({
      success: true,
      data: tournaments,
      tournaments: tournaments,
      total: tournaments.length,
      message: 'Debug tournaments fetched successfully'
    });
  } catch (error) {
    console.error('Debug route error:', error);
    res.status(500).json({
      success: false,
      message: 'Debug route failed',
      error: error.message
    });
  }
});

// Middleware to protect all admin tournament routes
router.use(authenticateAdmin);

router.post(
  '/payment-qr-upload',
  requirePermission('tournaments_manage'),
  auditLog('upload_tournament_payment_qr'),
  (req, res, next) => {
    paymentQrUpload.single('upiQrImage')(req, res, (error) => {
      if (error) {
        return res.status(400).json({
          success: false,
          message: error.message || 'QR upload failed'
        });
      }

      next();
    });
  },
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'UPI QR image is required'
      });
    }

    try {
      console.log('QR upload - File info:', {
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size
      });
      
      const url = await uploadToCloudinary(req.file, 'gameon/tournaments/payment_qr');
      
      console.log('QR upload - Generated Cloudinary URL:', url);
      
      return res.json({
        success: true,
        message: 'UPI QR image uploaded successfully to Cloudinary',
        data: { url }
      });
    } catch (error) {
      console.error('UPI QR upload error:', error);
      // Return the real error so the admin can see exactly what went wrong
      // (e.g. Cloudinary auth failure, missing env vars, etc.)
      return res.status(503).json({
        success: false,
        message: error.message || 'Failed to upload UPI QR image',
        cloudinaryConfigured: hasCloudinaryConfig(),
        hint: !hasCloudinaryConfig()
          ? 'Cloudinary env vars (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are missing or contain placeholder values. Set them in your Render dashboard.'
          : 'Cloudinary credentials appear to be set but upload failed. Check server logs for the Cloudinary API error.'
      });
    }
  }
);

router.post(
  '/thumbnail-upload',
  requirePermission('tournaments_manage'),
  auditLog('upload_tournament_thumbnail'),
  (req, res, next) => {
    thumbnailUpload.single('thumbnail')(req, res, (error) => {
      if (error) {
        return res.status(400).json({ success: false, message: error.message || 'Thumbnail upload failed' });
      }
      next();
    });
  },
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Thumbnail image is required' });
    }
    try {
      console.log('Thumbnail upload - File info:', {
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size
      });
      
      const url = await uploadToCloudinary(req.file, 'gameon/tournaments/thumbnails');
      
      console.log('Thumbnail upload - Generated Cloudinary URL:', url);
      
      return res.json({
        success: true,
        message: 'Thumbnail image uploaded successfully to Cloudinary',
        data: { url }
      });
    } catch (error) {
      console.error('Thumbnail upload error:', error);
      // Return the real error so the admin can see exactly what went wrong
      return res.status(503).json({
        success: false,
        message: error.message || 'Failed to upload thumbnail image',
        cloudinaryConfigured: hasCloudinaryConfig(),
        hint: !hasCloudinaryConfig()
          ? 'Cloudinary env vars (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are missing or contain placeholder values. Set them in your Render dashboard.'
          : 'Cloudinary credentials appear to be set but upload failed. Check server logs for the Cloudinary API error.'
      });
    }
  }
);

// Get all tournaments with filtering and pagination
router.get('/', 
  requirePermission('tournaments_manage'),
  async (req, res) => {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;

      // Build filter object
      const filter = {};
      if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
      if (req.query.game && req.query.game !== 'all') filter.game = req.query.game;
      if (req.query.type && req.query.type !== 'all') filter.tournamentType = req.query.type;
      
      // For admin panel, show all tournaments including hidden ones
      // Don't filter by isVisible or isPublic
      if (req.query.startDate) {
        filter.startDate = {
          $gte: new Date(req.query.startDate),
          $lt: new Date(new Date(req.query.startDate).setDate(new Date(req.query.startDate).getDate() + 1))
        };
      }

      console.log('Admin tournaments route - Query params:', req.query);
      console.log('Admin tournaments route - Filter:', filter);

      // Get total count for pagination
      const total = await Tournament.countDocuments(filter);

      // Get tournaments with populated fields
      const tournaments = await Tournament.find(filter)
        .sort({ startDate: -1 })
        .skip(skip)
        .limit(limit)
        .populate('participants.user', 'username displayName gameProfile.bgmiId')
        .populate('winners.user', 'username displayName')
        .lean();

      // Add statistics for each tournament
      const tournamentsWithStats = tournaments.map(tournament => ({
        ...tournament,
        stats: {
          fillRate: (tournament.currentParticipants / tournament.maxParticipants) * 100,
          totalPrize: tournament.winners.reduce((sum, w) => sum + (w.prize || 0), 0),
          averageKills: tournament.participants.reduce((sum, p) => sum + p.kills, 0) / tournament.currentParticipants || 0
        }
      }));

      console.log('Admin tournaments found:', tournamentsWithStats.length);
      console.log('Sample tournament:', tournamentsWithStats[0] ? {
        id: tournamentsWithStats[0]._id,
        title: tournamentsWithStats[0].title,
        status: tournamentsWithStats[0].status,
        isVisible: tournamentsWithStats[0].isVisible,
        isPublic: tournamentsWithStats[0].isPublic
      } : 'No tournaments');
      console.log('Filter used:', filter);
      console.log('Total count:', total);

      res.json({
        success: true,
        data: tournamentsWithStats,
        tournaments: tournamentsWithStats, // Ensure this field is present
        totalPages: Math.ceil(total / limit),
        currentPage: page,
        total,
        message: 'Tournaments fetched successfully'
      });
    } catch (error) {
      console.error('Error fetching tournaments:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch tournaments',
        error: error.message
      });
    }
  }
);

// Get tournament statistics
router.get('/stats', 
  requirePermission('tournaments_manage'),
  async (req, res) => {
    try {
      const timeRange = req.query.range || '30d'; // Default to last 30 days
      const now = new Date();
      let startDate;

      switch(timeRange) {
        case '7d':
          startDate = new Date(now.setDate(now.getDate() - 7));
          break;
        case '30d':
          startDate = new Date(now.setDate(now.getDate() - 30));
          break;
        case '90d':
          startDate = new Date(now.setDate(now.getDate() - 90));
          break;
        default:
          startDate = new Date(now.setDate(now.getDate() - 30));
      }

      const stats = await Tournament.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate }
          }
        },
        {
          $group: {
            _id: null,
            totalTournaments: { $sum: 1 },
            totalParticipants: { $sum: '$currentParticipants' },
            totalPrizePool: { $sum: '$prizePool' },
            averageParticipants: { $avg: '$currentParticipants' },
            completedTournaments: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
            },
            cancelledTournaments: {
              $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] }
            }
          }
        }
      ]);

      // Get tournament type distribution
      const typeDistribution = await Tournament.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate }
          }
        },
        {
          $group: {
            _id: '$tournamentType',
            count: { $sum: 1 }
          }
        }
      ]);

      res.json({
        success: true,
        data: {
          overview: stats[0] || {
            totalTournaments: 0,
            totalParticipants: 0,
            totalPrizePool: 0,
            averageParticipants: 0,
            completedTournaments: 0,
            cancelledTournaments: 0
          },
          typeDistribution: typeDistribution.reduce((acc, type) => {
            acc[type._id] = type.count;
            return acc;
          }, {})
        }
      });
    } catch (error) {
      console.error('Error fetching tournament stats:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch tournament statistics',
        error: error.message
      });
    }
  }
);

// Get single tournament details with extended information
router.get('/:id', 
  requirePermission('tournaments_manage'),
  async (req, res) => {
    try {
      const tournament = await Tournament.findById(req.params.id)
        .populate('participants.user', 'username displayName gameProfile email')
        .populate('winners.user', 'username displayName gameProfile')
        .lean();

      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }

      // Get related transactions
      const transactions = await Transaction.find({
        tournamentId: tournament._id
      }).populate('user', 'username displayName');

      // Calculate tournament statistics (guard against division-by-zero → NaN)
      const participantCount = tournament.currentParticipants || 0;
      const maxParticipants = tournament.maxParticipants || 1;
      const totalKills = tournament.participants.reduce((sum, p) => sum + (p.kills || 0), 0);
      const stats = {
        fillRate: maxParticipants > 0 ? Math.min(100, (participantCount / maxParticipants) * 100) : 0,
        totalPrize: tournament.winners.reduce((sum, w) => sum + (w.prize || 0), 0),
        averageKills: participantCount > 0 ? (totalKills / participantCount) : 0,
        totalTransactions: transactions.length,
        totalRevenue: participantCount * (tournament.entryFee || 0)
      };

      res.json({
        success: true,
        data: {
          ...tournament,
          stats,
          transactions
        }
      });
    } catch (error) {
      console.error('Error fetching tournament details:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch tournament details',
        error: error.message
      });
    }
  }
);

// Create new tournament
router.post('/', 
  requirePermission('tournaments_manage'),
  validateTournament,
  auditLog('create_tournament'),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: errors.array()
        });
      }

      // Create tournament with proper field mapping
      const tournamentData = {
        title: req.body.title && req.body.title.trim() ? req.body.title.trim() : 'Untitled Tournament',
        description: req.body.description && req.body.description.trim() ? req.body.description.trim() : 'Tournament description not provided',
        game: req.body.game || 'BGMI',
        map: req.body.map || 'TBD',
        tournamentType: req.body.tournamentType || 'squad',
        entryFee: parseInt(req.body.entryFee) || 0,
        prizePool: parseInt(req.body.prizePool) || 0,
        maxParticipants: parseInt(req.body.maxParticipants) || 16,
        currentParticipants: 0,
        startDate: req.body.startDate ? new Date(req.body.startDate) : new Date(Date.now() + 24 * 60 * 60 * 1000),
        endDate: req.body.endDate ? new Date(req.body.endDate) : new Date(Date.now() + 26 * 60 * 60 * 1000),
        rules: Array.isArray(req.body.rules) ? req.body.rules.filter(rule => rule && rule.trim()) : ['No cheating allowed', 'Follow fair play guidelines'],
        status: req.body.status || 'upcoming',
        roomDetails: req.body.roomDetails || {},
        createdBy: req.admin._id,
        participants: [],
        winners: [],
        isVisible: req.body.isVisible !== undefined ? req.body.isVisible : true,
        isPublic: req.body.isPublic !== undefined ? req.body.isPublic : true,
        // Fix image field mapping - prioritize the correct field names
        thumbnail: req.body.thumbnail || req.body.poster || req.body.posterUrl || req.body.image || '',
        qrCode: req.body.qrCode || req.body.upiQrImage || req.body.upi_qr_image || '',
        media: req.body.media || [],
        upiId: typeof req.body.upiId === 'string' ? req.body.upiId.trim() : (req.body.upi_id || ''),
        // Scheduling mode fields
        schedulingMode: req.body.schedulingMode || 'fixed_date',
        lobbyConfig: req.body.lobbyConfig ? {
          totalTeams: parseInt(req.body.lobbyConfig.totalTeams) || 25,
          playersPerTeam: parseInt(req.body.lobbyConfig.playersPerTeam) || 4,
          minPlayersPerTeam: parseInt(req.body.lobbyConfig.minPlayersPerTeam) || 1,
          autoScheduleAfterHours: parseInt(req.body.lobbyConfig.autoScheduleAfterHours) || 24,
          autoNotify: req.body.lobbyConfig.autoNotify !== false,
          lobbyCompleted: false,
          teamsReady: 0,
          adminNotified: false
        } : undefined
      };

      // For full_lobby mode, override maxParticipants to match totalTeams * playersPerTeam
      if (tournamentData.schedulingMode === 'full_lobby' && tournamentData.lobbyConfig) {
        tournamentData.maxParticipants = tournamentData.lobbyConfig.totalTeams * tournamentData.lobbyConfig.playersPerTeam;
        // full_lobby tournaments start as registration_open immediately
        tournamentData.status = 'registration_open';
      }

      // Debug logging for image fields
      console.log('Tournament Creation - Image Fields Debug:');
      console.log('req.body.thumbnail:', req.body.thumbnail);
      console.log('req.body.qrCode:', req.body.qrCode);
      console.log('req.body.poster:', req.body.poster);
      console.log('req.body.upiQrImage:', req.body.upiQrImage);
      console.log('Final tournamentData.thumbnail:', tournamentData.thumbnail);
      console.log('Final tournamentData.qrCode:', tournamentData.qrCode);

      console.log('Creating tournament with data:', JSON.stringify(tournamentData, null, 2));
      
      const tournament = new Tournament(tournamentData);
      await tournament.save();

      console.log('Tournament saved to database:', tournament._id);

      // Update admin stats
      await Admin.updateOne({ _id: req.admin._id }, { $inc: { totalTournamentsCreated: 1 } });

      // Emit Socket.IO events for real-time updates
      const io = req.app.get('io');
      if (io) {
        console.log('Emitting socket events for tournament creation');
        console.log('Emitting tournamentAdded', tournament._id);
        // Emit to all clients with structured data
        io.emit('tournamentAdded', {
          type: 'tournamentAdded',
          data: tournament
        });
        // Emit specifically to admin clients
        io.emit('adminUpdate', {
          type: 'tournamentAdded',
          data: tournament
        });
      } else {
        console.warn('Socket.IO not available for real-time updates');
      }

      // Populate the tournament with admin details for response
      await tournament.populate('createdBy', 'name username');
      
      console.log('Sending tournament response:', {
        id: tournament._id,
        title: tournament.title,
        status: tournament.status,
        isVisible: tournament.isVisible,
        isPublic: tournament.isPublic
      });

      res.status(201).json({
        success: true,
        message: 'Tournament created successfully',
        data: tournament
      });
    } catch (error) {
      console.error('Error creating tournament:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create tournament',
        error: error.message
      });
    }
  }
);

// Update tournament
router.put('/:id', 
  requirePermission('tournaments_manage'),
  validateTournament,
  auditLog('update_tournament'),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: errors.array()
        });
      }

      const tournamentId = req.params.id;
      const updates = req.body;
      
      // Prevent updating certain fields directly
      delete updates.participants;
      delete updates.winners;
      delete updates.createdBy;
      delete updates.currentParticipants;
      
      const tournament = await Tournament.findById(tournamentId);
      
      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }

      // Check if tournament can be updated
      if (['completed', 'cancelled'].includes(tournament.status)) {
        return res.status(400).json({
          success: false,
          message: 'Cannot update completed or cancelled tournament'
        });
      }

      // If tournament is live, only allow updating certain fields
      if (tournament.status === 'live') {
        const allowedUpdates = ['endDate', 'rules', 'roomDetails', 'upiId', 'qrCode', 'thumbnail', 'media', 'lobbyConfig', 'schedulingMode'];
        Object.keys(updates).forEach(key => {
          if (!allowedUpdates.includes(key)) {
            delete updates[key];
          }
        });
      }

      if (typeof updates.upiId === 'string') {
        updates.upiId = updates.upiId.trim();
      }

      if (updates.upi_id && !updates.upiId) {
        updates.upiId = updates.upi_id;
      }

      if (updates.upiQrImage) updates.qrCode = updates.upiQrImage;
      if (updates.upi_qr_image) updates.qrCode = updates.upi_qr_image;
      if (updates.poster) updates.thumbnail = updates.poster;
      if (updates.posterUrl) updates.thumbnail = updates.posterUrl;

      delete updates.upi_id;
      delete updates.upi_qr_image;
      delete updates.upiQrImage;
      delete updates.poster;
      delete updates.posterUrl;

      // Preserve existing image fields if empty strings are sent
      // (don't overwrite existing images with empty values)
      if (!updates.thumbnail && tournament.thumbnail) {
        delete updates.thumbnail;
      }
      if (!updates.qrCode && tournament.qrCode) {
        delete updates.qrCode;
      }
      if (!updates.media && tournament.media) {
        delete updates.media;
      }

      // FIX: When roomDetails are provided with a roomId and password, automatically
      // mark credentialsReleased = true so the frontend always shows them.
      if (updates.roomDetails) {
        const incomingRoom = updates.roomDetails;
        const roomId = typeof incomingRoom.roomId === 'string' ? incomingRoom.roomId.trim() : '';
        const password = typeof incomingRoom.password === 'string' ? incomingRoom.password.trim() : '';

        // Preserve existing values if new ones are empty
        updates.roomDetails = {
          roomId: roomId || tournament.roomDetails?.roomId || '',
          password: password || tournament.roomDetails?.password || '',
          manualRelease: incomingRoom.manualRelease ?? tournament.roomDetails?.manualRelease ?? false,
          releaseTime: incomingRoom.releaseTime ?? tournament.roomDetails?.releaseTime ?? null,
          // credentialsReleased is true whenever both roomId and password exist
          credentialsReleased: !!(roomId || tournament.roomDetails?.roomId) && !!(password || tournament.roomDetails?.password)
        };
      }

      // Handle lobbyConfig update — merge with existing to preserve computed state
      if (updates.lobbyConfig) {
        const incoming = updates.lobbyConfig;
        updates.lobbyConfig = {
          ...(tournament.lobbyConfig?.toObject ? tournament.lobbyConfig.toObject() : tournament.lobbyConfig || {}),
          totalTeams: incoming.totalTeams !== undefined ? parseInt(incoming.totalTeams) : tournament.lobbyConfig?.totalTeams,
          playersPerTeam: incoming.playersPerTeam !== undefined ? parseInt(incoming.playersPerTeam) : tournament.lobbyConfig?.playersPerTeam,
          minPlayersPerTeam: incoming.minPlayersPerTeam !== undefined ? parseInt(incoming.minPlayersPerTeam) : tournament.lobbyConfig?.minPlayersPerTeam,
          autoScheduleAfterHours: incoming.autoScheduleAfterHours !== undefined ? parseInt(incoming.autoScheduleAfterHours) : tournament.lobbyConfig?.autoScheduleAfterHours,
          autoNotify: incoming.autoNotify !== undefined ? incoming.autoNotify : tournament.lobbyConfig?.autoNotify
        };
        // Update maxParticipants to match teams × playersPerTeam for full_lobby
        if (tournament.schedulingMode === 'full_lobby' || updates.schedulingMode === 'full_lobby') {
          updates.maxParticipants = updates.lobbyConfig.totalTeams * updates.lobbyConfig.playersPerTeam;
        }
      }

      Object.assign(tournament, updates);
      await tournament.save();

      // Emit Socket.IO events for real-time updates — broadcast full tournament so
      // connected clients (frontend) instantly receive updated Room ID & Password
      const io = req.app.get('io');
      if (io) {
        console.log('Emitting socket events for tournament update');
        const tournamentObj = tournament.toObject ? tournament.toObject() : tournament;
        // Emit to room-specific channel first (participants)
        io.to(`tournament_${tournament._id}`).emit('tournamentUpdated', {
          type: 'tournamentUpdated',
          data: tournamentObj
        });
        // Broadcast to all clients
        io.emit('tournamentUpdated', {
          type: 'tournamentUpdated',
          data: tournamentObj
        });
        // Emit specifically to admin clients
        io.emit('adminUpdate', {
          type: 'tournamentUpdated',
          data: tournamentObj
        });
        // If roomDetails changed, also emit roomCredentialsUpdated event
        if (updates.roomDetails && tournamentObj.roomDetails?.credentialsReleased) {
          io.emit('roomCredentialsReleased', {
            tournamentId: tournament._id.toString(),
            roomCredentials: {
              roomId: tournamentObj.roomDetails.roomId,
              password: tournamentObj.roomDetails.password
            },
            message: 'Room credentials updated by admin!'
          });
          io.to(`tournament_${tournament._id}`).emit('roomCredentialsReleased', {
            tournamentId: tournament._id.toString(),
            roomCredentials: {
              roomId: tournamentObj.roomDetails.roomId,
              password: tournamentObj.roomDetails.password
            },
            message: 'Room credentials updated by admin!'
          });
        }
      }
      
      res.json({
        success: true,
        message: 'Tournament updated successfully',
        data: tournament
      });
    } catch (error) {
      console.error('Error updating tournament:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update tournament',
        error: error.message
      });
    }
  }
);

// Delete tournament
router.delete('/:id', 
  requirePermission('tournaments_manage'),
  auditLog('delete_tournament'),
  async (req, res) => {
    try {
      const tournamentId = req.params.id;
      const tournament = await Tournament.findById(tournamentId);
      
      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }
      
      // Check if tournament can be deleted
      if (tournament.status === 'live') {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete a live tournament. Please complete or cancel it first.'
        });
      }

      // For completed tournaments, allow deletion with all data
      if (tournament.status === 'completed') {
        // Delete related transactions
        await Transaction.deleteMany({ tournamentId: tournamentId });
        
        // Delete the tournament with all participant data
        await Tournament.findByIdAndDelete(tournamentId);
        
        // Emit Socket.IO event for completed tournament deletion
        const io = req.app.get('io');
        if (io) {
          io.emit('tournamentDeleted', {
            tournamentId,
            type: 'completed_deletion',
            message: 'Completed tournament permanently deleted'
          });
        }
        
        return res.json({
          success: true,
          message: 'Tournament and all associated data deleted permanently'
        });
      }

      // For other statuses, check participant count
      if (tournament.currentParticipants > 0 && tournament.status !== 'cancelled') {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete tournament with participants. Complete or cancel it first.'
        });
      }
      
      await Tournament.findByIdAndDelete(tournamentId);

      // Emit Socket.IO event
      req.app.get('io').emit('tournamentDeleted', tournamentId);
      
      res.json({
        success: true,
        message: 'Tournament deleted successfully'
      });
    } catch (error) {
      console.error('Error deleting tournament:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to delete tournament',
        error: error.message
      });
    }
  }
);

// Set room details
router.post('/:id/set-room', 
  requirePermission('tournaments_manage'),
  validateRoomDetails,
  auditLog('set_tournament_room'),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: errors.array()
        });
      }
      
      const tournamentId = req.params.id;
      const { roomId, password } = req.body;
      
      const tournament = await Tournament.findById(tournamentId);
      
      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }
      
      // Check if tournament can have room details set
      if (!['upcoming', 'live'].includes(tournament.status)) {
        return res.status(400).json({
          success: false,
          message: 'Can only set room details for upcoming or live tournaments'
        });
      }
      
      // Update room details with release timing
      tournament.roomDetails = { 
        roomId, 
        password,
        releasedAt: new Date(),
        autoReleaseTime: new Date(new Date(tournament.startDate).getTime() - 30 * 60 * 1000) // 30 minutes before start
      };
      
      // If tournament is upcoming and has participants, set it to live
      if (tournament.status === 'upcoming' && tournament.currentParticipants > 0) {
        tournament.status = 'live';
      }
      
      await tournament.save();

      // Emit Socket.IO event for room credentials release
      const io = req.app.get('io');
      if (io) {
        io.emit('roomCredentialsReleased', {
          tournamentId,
          roomCredentials: tournament.roomDetails,
          message: 'Room credentials are now available!'
        });
        // Also emit tournamentUpdated so admin list auto-refreshes
        io.emit('tournamentUpdated', {
          type: 'tournamentUpdated',
          data: tournament
        });
      }

      // Automatically trigger Push Notifications for participants when Room details are released
      const pushNotificationService = req.app.get('pushNotificationService');
      if (pushNotificationService && tournament.participants && tournament.participants.length > 0) {
        const userIds = tournament.participants.map(p => p.user);
        pushNotificationService.sendTournamentNotification(
          tournamentId,
          userIds,
          'room_credentials_released',
          {
            tournamentTitle: tournament.title,
            roomId,
            password
          }
        );
      }
      
      res.json({
        success: true,
        message: 'Room details set successfully',
        data: {
          roomId,
          password,
          status: tournament.status
        }
      });
    } catch (error) {
      console.error('Error setting room details:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to set room details',
        error: error.message
      });
    }
  }
);

// Distribute rewards
router.post('/:id/distribute-rewards', 
  requirePermission('tournaments_manage'),
  validateWinnerDistribution,
  auditLog('distribute_tournament_rewards'),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: errors.array()
        });
      }

      const tournamentId = req.params.id;
      const { winners, isAutomatic } = req.body;
      
      const tournament = await Tournament.findById(tournamentId)
        .populate('participants.user');
      
      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }
      
      // Check if tournament is ready for reward distribution
      if (tournament.status !== 'live') {
        return res.status(400).json({
          success: false,
          message: 'Tournament must be live before distributing rewards'
        });
      }
      
      // Check if rewards already distributed
      if (tournament.winners && tournament.winners.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Rewards have already been distributed for this tournament'
        });
      }
      
      // Process winners and distribute rewards
      let updatedWinners = [];
      const transactions = [];
      
      if (isAutomatic) {
        // Sort participants by kills and rank for automatic distribution
        const sortedParticipants = [...tournament.participants].sort((a, b) => {
          if (a.kills === b.kills) {
            return a.rank - b.rank;
          }
          return b.kills - a.kills;
        });

        const prizeDistribution = calculatePrizeDistribution(
          tournament.prizePool,
          tournament.tournamentType
        );
        
        // Assign prizes to top players
        for (let i = 0; i < prizeDistribution.length && i < sortedParticipants.length; i++) {
          const participant = sortedParticipants[i];
          const prize = prizeDistribution[i];
          
          updatedWinners.push({
            user: participant.user._id,
            position: i + 1,
            prize,
            kills: participant.kills,
            rank: participant.rank
          });
          
          // Create transaction record
          transactions.push({
            user: participant.user._id,
            transactionId: Transaction.generateTransactionId(),
            amount: prize,
            type: 'tournament_prize',
            description: `Prize for ${tournament.title} (Position: ${i + 1}, Kills: ${participant.kills})`,
            status: 'completed',
            tournamentId: tournament._id
          });

          // Update user stats
          await User.findByIdAndUpdate(participant.user._id, {
            $inc: {
              'stats.totalEarnings': prize,
              'stats.tournamentsWon': 1,
              'wallet.balance': prize
            }
          });
        }
      } else {
        // Manual distribution
        if (!winners || winners.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Winners data is required for manual distribution'
          });
        }
        
        // Validate total prize amount
        const totalPrize = winners.reduce((sum, w) => sum + w.prize, 0);
        if (totalPrize > tournament.prizePool) {
          return res.status(400).json({
            success: false,
            message: 'Total distributed prize cannot exceed prize pool'
          });
        }
        
        // Process each winner
        for (const winner of winners) {
          const participant = tournament.participants.find(
            p => p.user._id.toString() === winner.userId
          );
          
          if (!participant) {
            return res.status(400).json({
              success: false,
              message: `User ${winner.userId} did not participate in this tournament`
            });
          }
          
          updatedWinners.push({
            user: winner.userId,
            position: winner.position,
            prize: winner.prize,
            kills: participant.kills,
            rank: participant.rank
          });
          
          // Create transaction record
          transactions.push({
            user: winner.userId,
            transactionId: Transaction.generateTransactionId(),
            amount: winner.prize,
            type: 'tournament_prize',
            description: `Prize for ${tournament.title} (Position: ${winner.position}, Kills: ${participant.kills})`,
            status: 'completed',
            tournamentId: tournament._id
          });

          // Update user stats
          await User.findByIdAndUpdate(winner.userId, {
            $inc: {
              'stats.totalEarnings': winner.prize,
              'stats.tournamentsWon': 1,
              'wallet.balance': winner.prize
            }
          });
        }
      }
      
      // Update tournament
      tournament.winners = updatedWinners;
      tournament.status = 'completed';
      tournament.endDate = new Date();
      await tournament.save();
      
      // Create transactions
      await Transaction.insertMany(transactions);
      
      res.json({
        success: true,
        message: 'Tournament rewards distributed successfully',
        data: {
          winners: updatedWinners,
          totalDistributed: updatedWinners.reduce((sum, w) => sum + w.prize, 0),
          transactions: transactions.length
        }
      });
    } catch (error) {
      console.error('Error distributing rewards:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to distribute rewards',
        error: error.message
      });
    }
  }
);

// Cancel tournament
router.post('/:id/cancel',
  requirePermission('tournaments_manage'),
  auditLog('cancel_tournament'),
  async (req, res) => {
    try {
      const tournamentId = req.params.id;
      const tournament = await Tournament.findById(tournamentId)
        .populate('participants.user');
      
      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }
      
      // Check if tournament can be cancelled
      if (!['upcoming', 'live'].includes(tournament.status)) {
        return res.status(400).json({
          success: false,
          message: 'Can only cancel upcoming or live tournaments'
        });
      }
      
      // Process refunds if tournament has participants
      const refundTransactions = [];
      if (tournament.currentParticipants > 0) {
        for (const participant of tournament.participants) {
          refundTransactions.push({
            user: participant.user._id,
            amount: tournament.entryFee,
            type: 'tournament_refund',
            description: `Refund for cancelled tournament: ${tournament.title}`,
            status: 'completed',
            tournamentId: tournament._id
          });

          // Update user wallet
          await User.findByIdAndUpdate(participant.user._id, {
            $inc: { 'wallet.balance': tournament.entryFee }
          });
        }
        
        // Create refund transactions
        await Transaction.insertMany(refundTransactions);
      }
      
      // Update tournament status
      tournament.status = 'cancelled';
      tournament.endDate = new Date();
      await tournament.save();
      
      res.json({
        success: true,
        message: 'Tournament cancelled successfully',
        data: {
          refundsProcessed: refundTransactions.length,
          totalRefunded: refundTransactions.length * tournament.entryFee
        }
      });
    } catch (error) {
      console.error('Error cancelling tournament:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to cancel tournament',
        error: error.message
      });
    }
  }
);

// Helper function to calculate prize distribution
function calculatePrizeDistribution(prizePool, tournamentType) {
  let distribution;
  
  switch (tournamentType) {
    case 'solo':
      distribution = [0.5, 0.3, 0.15, 0.05]; // 50%, 30%, 15%, 5%
      break;
    case 'duo':
      distribution = [0.6, 0.3, 0.1]; // 60%, 30%, 10%
      break;
    case 'squad':
      distribution = [0.7, 0.3]; // 70%, 30%
      break;
    default:
      distribution = [0.5, 0.3, 0.2]; // Default distribution
  }

  return distribution.map((ratio) => Math.floor(prizePool * ratio));
}

// Update tournament status
router.patch('/:id/status',
  requirePermission('tournaments_manage'),
  auditLog('update_tournament_status'),
  async (req, res) => {
    try {
      const tournamentId = req.params.id;
      const { status } = req.body;

      const validStatuses = ['upcoming', 'live', 'completed', 'cancelled'];
      if (!status || !validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
        });
      }

      const tournament = await Tournament.findById(tournamentId);
      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }

      const oldStatus = tournament.status;
      tournament.status = status;

      if (status === 'completed' && !tournament.endDate) {
        tournament.endDate = new Date();
      }

      await tournament.save();

      // Emit Socket.IO event for real-time updates
      const io = req.app.get('io');
      if (io) {
        io.emit('tournamentStatusUpdated', {
          tournamentId,
          oldStatus,
          newStatus: status,
          tournament
        });
        io.emit('tournamentUpdated', {
          type: 'tournamentUpdated',
          data: tournament
        });
      }

      res.json({
        success: true,
        message: `Tournament status updated to ${status}`,
        data: tournament
      });
    } catch (error) {
      console.error('Error updating tournament status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update tournament status',
        error: error.message
      });
    }
  }
);

// Post tournament results (winners)
router.post('/:id/results',
  requirePermission('tournaments_manage'),
  auditLog('post_tournament_results'),
  async (req, res) => {
    try {
      const tournamentId = req.params.id;
      const { winners } = req.body;

      if (!winners || !Array.isArray(winners) || winners.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Winners array is required'
        });
      }

      const tournament = await Tournament.findById(tournamentId)
        .populate('participants.user', 'username displayName gameProfile');

      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }

      if (tournament.status !== 'completed') {
        return res.status(400).json({
          success: false,
          message: 'Tournament must be completed before posting results'
        });
      }

      // Map winners to the schema format
      const tournamentWinners = winners.map(w => ({
        user: w.participantId,
        position: w.position,
        prize: 0,
        kills: 0,
        rank: w.position
      }));

      // Calculate prize amounts from prize distribution if available
      const prizeDistribution = tournament.prizeDistribution || [];
      tournamentWinners.forEach(winner => {
        const dist = prizeDistribution.find(d => d.position === winner.position);
        if (dist) {
          winner.prize = dist.amount || Math.floor((tournament.prizePool * (dist.percentage || 0)) / 100);
        }
      });

      // Create transactions and update user stats
      const transactions = [];

      for (const winner of tournamentWinners) {
        if (winner.prize > 0) {
          // Create transaction record
          transactions.push({
            user: winner.user,
            transactionId: Transaction.generateTransactionId(),
            amount: winner.prize,
            type: 'tournament_prize',
            description: `Prize for ${tournament.title} (Position: ${winner.position})`,
            status: 'completed',
            tournamentId: tournament._id
          });

          // Update user stats
          await User.findByIdAndUpdate(winner.user, {
            $inc: {
              'stats.totalEarnings': winner.prize,
              'stats.tournamentsWon': 1,
              'wallet.balance': winner.prize
            }
          });
        }
      }

      tournament.winners = tournamentWinners;
      await tournament.save();

      // Save transactions
      if (transactions.length > 0) {
        await Transaction.insertMany(transactions);
      }

      // Emit Socket.IO event
      const io = req.app.get('io');
      if (io) {
        io.emit('tournamentUpdated', {
          type: 'tournamentUpdated',
          data: tournament
        });
      }

      res.json({
        success: true,
        message: 'Tournament results posted successfully',
        data: {
          winners: tournamentWinners
        }
      });
    } catch (error) {
      console.error('Error posting tournament results:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to post tournament results',
        error: error.message
      });
    }
  }
);

// Get tournament participants (for admin results + management screens)
router.get('/:id/participants',
  requirePermission('tournaments_manage'),
  async (req, res) => {
    try {
      const tournamentId = req.params.id;

      const tournament = await Tournament.findById(tournamentId)
        .populate('participants.user', 'username displayName gameProfile.bgmiName gameProfile.bgmiId avatar')
        .lean();

      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }

      const participants = (tournament.participants || []).map((p) => {
        const user = p.user || {};
        return {
          id: user._id,
          name: user.gameProfile?.bgmiName || user.displayName || user.username || 'Player',
          username: user.username,
          bgmiName: user.gameProfile?.bgmiName,
          joinedAt: p.joinedAt,
          slotNumber: p.slotNumber,
          teamNumber: p.teamNumber
        };
      });

      res.json({
        success: true,
        data: participants
      });
    } catch (error) {
      console.error('Error fetching tournament participants:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch tournament participants',
        error: error.message
      });
    }
  }
);

// Export tournaments
router.get('/export', 
  requirePermission('tournaments_manage'),
  auditLog('export_tournaments'),
  async (req, res) => {
    try {
      const { format = 'csv', status, game, startDate, endDate } = req.query;
      
      // Build filter
      const filter = {};
      if (status) filter.status = status;
      if (game) filter.game = game;
      if (startDate || endDate) {
        filter.startDate = {};
        if (startDate) filter.startDate.$gte = new Date(startDate);
        if (endDate) filter.startDate.$lte = new Date(endDate);
      }

      // Get tournaments
      const tournaments = await Tournament.find(filter)
        .populate('participants.user', 'username email gameProfile.bgmiId')
        .populate('winners.user', 'username email')
        .lean();

      // Transform data for export
      const exportData = tournaments.map(tournament => ({
        id: tournament._id,
        title: tournament.title,
        game: tournament.game,
        status: tournament.status,
        tournamentType: tournament.tournamentType,
        maxParticipants: tournament.maxParticipants,
        currentParticipants: tournament.currentParticipants,
        entryFee: tournament.entryFee,
        prizePool: tournament.prizePool,
        startDate: tournament.startDate,
        endDate: tournament.endDate,
        createdAt: tournament.createdAt,
        fillRate: Math.round((tournament.currentParticipants / tournament.maxParticipants) * 100),
        totalPrize: tournament.winners.reduce((sum, w) => sum + (w.prize || 0), 0),
        participantsList: tournament.participants.map(p => p.user.username).join(', '),
        winnersList: tournament.winners.map(w => `${w.user.username} (${w.position})`).join(', ')
      }));

      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename=tournaments_${new Date().toISOString().split('T')[0]}.json`);
        return res.json(exportData);
      }

      // CSV format
      const csv = require('csv-writer').createObjectCsvWriter;
      const path = require('path');
      const fs = require('fs');
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `tournaments_${timestamp}.csv`;
      const filepath = path.join(__dirname, '../../exports', filename);
      
      // Ensure exports directory exists
      const exportDir = path.dirname(filepath);
      if (!fs.existsSync(exportDir)) {
        fs.mkdirSync(exportDir, { recursive: true });
      }

      const csvWriter = csv({
        path: filepath,
        header: [
          { id: 'id', title: 'ID' },
          { id: 'title', title: 'Title' },
          { id: 'game', title: 'Game' },
          { id: 'status', title: 'Status' },
          { id: 'tournamentType', title: 'Type' },
          { id: 'maxParticipants', title: 'Max Participants' },
          { id: 'currentParticipants', title: 'Current Participants' },
          { id: 'fillRate', title: 'Fill Rate (%)' },
          { id: 'entryFee', title: 'Entry Fee' },
          { id: 'prizePool', title: 'Prize Pool' },
          { id: 'totalPrize', title: 'Total Prize Distributed' },
          { id: 'startDate', title: 'Start Date' },
          { id: 'endDate', title: 'End Date' },
          { id: 'createdAt', title: 'Created At' },
          { id: 'participantsList', title: 'Participants' },
          { id: 'winnersList', title: 'Winners' }
        ]
      });

      await csvWriter.writeRecords(exportData);

      // Send file
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
      
      const fileStream = fs.createReadStream(filepath);
      fileStream.pipe(res);
      
      // Clean up file after sending
      fileStream.on('end', () => {
        fs.unlink(filepath, (err) => {
          if (err) console.error('Error deleting temp file:', err);
        });
      });

    } catch (error) {
      console.error('Error exporting tournaments:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to export tournaments',
        error: error.message
      });
    }
  }
);

// Add video to tournament
router.post('/:id/video',
  requirePermission('tournaments_manage'),
  auditLog('add_tournament_video'),
  async (req, res) => {
    try {
      const tournamentId = req.params.id;
      const { title, description, youtubeUrl, category, tags, isVisible, displayOrder } = req.body;

      // Validate tournament exists
      const tournament = await Tournament.findById(tournamentId);
      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }

      // Import TournamentVideo model
      const TournamentVideo = require('../../models/TournamentVideo');

      // Extract YouTube ID
      const youtubeId = TournamentVideo.extractYouTubeId(youtubeUrl);
      if (!youtubeId) {
        return res.status(400).json({
          success: false,
          message: 'Invalid YouTube URL. Please use a valid YouTube URL format.'
        });
      }

      // Create video
      const video = new TournamentVideo({
        title,
        description,
        youtubeUrl,
        youtubeId,
        tournament: tournamentId,
        game: tournament.game,
        category: category || 'highlights',
        tags: tags || [],
        isVisible: isVisible !== undefined ? isVisible : false,
        displayOrder: displayOrder || 0,
        createdBy: req.admin._id
      });

      await video.save();

      // Emit Socket.IO events for real-time updates
      const io = req.app.get('io');
      if (io) {
        console.log('Emitting videoAdded event for tournament:', tournamentId);
        // Emit to all clients
        io.emit('videoAdded', {
          type: 'videoAdded',
          data: video
        });
        // Emit specifically to admin clients
        io.emit('adminUpdate', {
          type: 'videoAdded',
          data: video
        });
      }

      // Populate the response
      await video.populate('tournament', 'title game');
      await video.populate('createdBy', 'name');

      res.json({
        success: true,
        message: 'Video added to tournament successfully',
        data: video
      });
    } catch (error) {
      console.error('Error adding video to tournament:', error);
      
      // Handle validation errors
      if (error.name === 'ValidationError') {
        const validationErrors = Object.values(error.errors).map(err => err.message);
        return res.status(400).json({
          success: false,
          message: 'Validation failed: ' + validationErrors.join(', ')
        });
      }
      
      res.status(500).json({
        success: false,
        message: 'Failed to add video to tournament',
        error: error.message
      });
    }
  }
);

// Generate match date for a Full Lobby tournament (called by admin after lobby is complete)
router.post('/:id/generate-match-date',
  requirePermission('tournaments_manage'),
  auditLog('generate_match_date'),
  async (req, res) => {
    try {
      const tournamentId = req.params.id;
      const tournament = await Tournament.findById(tournamentId).populate('participants.user', 'username email');

      if (!tournament) {
        return res.status(404).json({ success: false, message: 'Tournament not found' });
      }

      if (tournament.schedulingMode !== 'full_lobby') {
        return res.status(400).json({ success: false, message: 'This endpoint is only for Full Lobby tournaments.' });
      }

      // Admin can pass a custom date, otherwise default to next day at 18:00 IST
      let scheduledMatchDate;
      if (req.body.scheduledMatchDate) {
        scheduledMatchDate = new Date(req.body.scheduledMatchDate);
      } else {
        // Default: tomorrow at 6:00 PM (18:00) IST = 12:30 UTC
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setUTCHours(12, 30, 0, 0); // 18:00 IST = 12:30 UTC
        scheduledMatchDate = tomorrow;
      }

      // Update lobbyConfig and startDate
      tournament.lobbyConfig = {
        ...(tournament.lobbyConfig?.toObject ? tournament.lobbyConfig.toObject() : tournament.lobbyConfig || {}),
        scheduledMatchDate,
        matchScheduledAt: new Date()
      };
      tournament.startDate = scheduledMatchDate;
      tournament.status = 'upcoming'; // Move to upcoming now that date is set

      await tournament.save();

      // Emit socket events for real-time frontend update
      const io = req.app.get('io');
      if (io) {
        const tournamentObj = tournament.toObject ? tournament.toObject() : tournament;
        io.emit('tournamentUpdated', { type: 'tournamentUpdated', data: tournamentObj });
        io.to(`tournament_${tournamentId}`).emit('tournamentUpdated', { type: 'tournamentUpdated', data: tournamentObj });
        // Special event for match scheduling
        io.emit('matchDateScheduled', {
          tournamentId,
          tournamentTitle: tournament.title,
          scheduledMatchDate,
          message: `Match for "${tournament.title}" has been scheduled for ${scheduledMatchDate.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`
        });
        io.to(`tournament_${tournamentId}`).emit('matchDateScheduled', {
          tournamentId,
          tournamentTitle: tournament.title,
          scheduledMatchDate,
          message: `Match for "${tournament.title}" has been scheduled for ${scheduledMatchDate.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`
        });
      }

      // Create in-app notifications for all participants
      if (tournament.lobbyConfig?.autoNotify !== false) {
        const Notification = (() => { try { return require('../../models/Notification'); } catch { return null; } })();
        if (Notification) {
          const participantUserIds = (tournament.participants || []).map(p => p.user?._id || p.user).filter(Boolean);
          const notifications = participantUserIds.map(userId => ({
            user: userId,
            type: 'tournament_scheduled',
            title: '🗓 Match Scheduled!',
            message: `Your tournament "${tournament.title}" has been scheduled! Match starts on ${scheduledMatchDate.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}.`,
            data: { tournamentId, scheduledMatchDate },
            read: false
          }));
          try {
            await Notification.insertMany(notifications, { ordered: false });
          } catch (notifErr) {
            console.warn('Could not create notifications:', notifErr.message);
          }
        }
      }

      res.json({
        success: true,
        message: 'Match date generated and players notified',
        data: {
          tournamentId,
          scheduledMatchDate,
          matchScheduledAt: tournament.lobbyConfig.matchScheduledAt
        }
      });
    } catch (error) {
      console.error('Error generating match date:', error);
      res.status(500).json({ success: false, message: 'Failed to generate match date', error: error.message });
    }
  }
);

// Release room credentials — Admin MUST have set Room ID and Password via the edit form first.
// This endpoint NEVER auto-generates credentials. The Admin Panel is the sole source of truth.
router.post('/:id/release-credentials',
  requirePermission('tournaments_manage'),
  auditLog('release_room_credentials'),
  async (req, res) => {
    try {
      const tournamentId = req.params.id;

      const tournament = await Tournament.findById(tournamentId);
      if (!tournament) {
        return res.status(404).json({
          success: false,
          message: 'Tournament not found'
        });
      }

      // Only use admin-set credentials — NEVER auto-generate random values
      const existingRoomId = tournament.roomDetails?.roomId?.trim();
      const existingPassword = tournament.roomDetails?.password?.trim();

      if (!existingRoomId || !existingPassword) {
        return res.status(400).json({
          success: false,
          message: 'Room ID and Password must be set in the tournament edit form before releasing credentials. Auto-generation is disabled.'
        });
      }

      const roomCredentials = {
        roomId: existingRoomId,
        password: existingPassword,
        credentialsReleased: true,
        releasedAt: new Date(),
        releasedBy: req.admin._id
      };

      tournament.roomDetails = roomCredentials;
      await tournament.save();

      // Emit Socket.IO events for real-time updates
      const io = req.app.get('io');
      if (io) {
        console.log('Emitting room credentials released event for tournament:', tournamentId);
        // Emit to tournament participants
        io.emit('roomCredentialsReleased', {
          type: 'roomCredentialsReleased',
          tournamentId: tournamentId,
          roomCredentials: {
            roomId: roomCredentials.roomId,
            password: roomCredentials.password,
            releasedAt: roomCredentials.releasedAt
          }
        });
        io.to(`tournament_${tournamentId}`).emit('roomCredentialsReleased', {
          type: 'roomCredentialsReleased',
          tournamentId: tournamentId,
          roomCredentials: {
            roomId: roomCredentials.roomId,
            password: roomCredentials.password,
            releasedAt: roomCredentials.releasedAt
          }
        });
        // Emit to admin clients
        io.emit('adminUpdate', {
          type: 'roomCredentialsReleased',
          data: tournament
        });
      }

      res.json({
        success: true,
        message: 'Room credentials released successfully',
        data: {
          tournamentId: tournamentId,
          roomCredentials: roomCredentials
        }
      });
    } catch (error) {
      console.error('Error releasing room credentials:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to release room credentials',
        error: error.message
      });
    }
  }
);

// Update tournament status
module.exports = router;