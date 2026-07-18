/**
 * Tournament Validation Middleware
 * Handles validation for tournament operations
 */

const { body, param } = require('express-validator');

// Validation for creating/updating tournaments
const validateTournament = [
  body('title')
    .trim()
    .notEmpty().withMessage('Title is required')
    .isLength({ min: 3, max: 100 }).withMessage('Title must be between 3 and 100 characters'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 1000 }).withMessage('Description cannot exceed 1000 characters'),
  
  body('game')
    .trim()
    .notEmpty().withMessage('Game is required'),
  
  body('tournamentType')
    .isIn(['solo', 'duo', 'squad']).withMessage('Invalid tournament type'),
  
  body('entryFee')
    .isNumeric().withMessage('Entry fee must be a number')
    .custom(value => Number(value) >= 0).withMessage('Entry fee cannot be negative'),
  
  body('prizePool')
    .isNumeric().withMessage('Prize pool must be a number')
    .custom(value => value > 0).withMessage('Prize pool must be greater than 0'),
  
  body('maxParticipants')
    .isInt({ min: 2, max: 10000 }).withMessage('Participants must be between 2 and 10000'),
  
  // startDate is optional for full_lobby mode
  body('startDate')
    .optional()
    .isISO8601().withMessage('Invalid start date format')
    .custom((value, { req }) => {
      // Only enforce future-date check for creation (POST) with fixed_date mode.
      if (req.method === 'PUT' || req.method === 'PATCH') return true;
      if (req.body.schedulingMode === 'full_lobby') return true;
      const startDate = new Date(value);
      const now = new Date();
      return startDate > now;
    }).withMessage('Start date must be in the future'),
  
  body('endDate')
    .optional()
    .isISO8601().withMessage('Invalid end date format')
    .custom((value, { req }) => {
      if (!req.body.startDate) return true; // no startDate = full_lobby mode, skip validation
      const endDate = new Date(value);
      const startDate = new Date(req.body.startDate);
      return endDate > startDate;
    }).withMessage('End date must be after start date'),
  
  body('rules')
    .optional()
    .isArray().withMessage('Rules must be an array')
    .custom(value => value.every(rule => typeof rule === 'string' && rule.length <= 200))
    .withMessage('Each rule must be a string of max 200 characters'),

  body('upiId')
    .optional()
    .trim()
    .isLength({ max: 100 }).withMessage('UPI ID cannot exceed 100 characters'),

  body('thumbnail')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Thumbnail URL cannot exceed 500 characters'),

  body('qrCode')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('QR code URL cannot exceed 500 characters'),

  // Scheduling mode fields
  body('schedulingMode')
    .optional()
    .isIn(['fixed_date', 'full_lobby']).withMessage('schedulingMode must be fixed_date or full_lobby'),

  body('lobbyConfig.totalTeams')
    .optional()
    .isInt({ min: 2, max: 500 }).withMessage('Total teams must be between 2 and 500'),

  body('lobbyConfig.playersPerTeam')
    .optional()
    .isInt({ min: 1, max: 20 }).withMessage('Players per team must be between 1 and 20'),

  body('lobbyConfig.minPlayersPerTeam')
    .optional()
    .isInt({ min: 1 }).withMessage('Minimum players per team must be at least 1'),

  // Legacy field aliases — still accepted but silently ignored
  body('upiQrImage').optional(),
  body('poster').optional(),
  body('posterUrl').optional()
];

// Validation for room details
const validateRoomDetails = [
  body('roomId')
    .trim()
    .notEmpty().withMessage('Room ID is required'),
  
  body('password')
    .trim()
    .notEmpty().withMessage('Room password is required')
];

// Validation for winner distribution
const validateWinnerDistribution = [
  body('winners')
    .optional()
    .isArray().withMessage('Winners must be an array')
    .custom((value, { req }) => {
      if (!value && !req.body.isAutomatic) {
        throw new Error('Winners array is required for manual distribution');
      }
      if (value) {
        const totalPrize = value.reduce((sum, winner) => sum + (winner.prize || 0), 0);
        const tournament = req.tournament;
        if (totalPrize > tournament.prizePool) {
          throw new Error('Total distributed prize cannot exceed prize pool');
        }
      }
      return true;
    }),
  
  body('winners.*.userId')
    .optional()
    .isMongoId().withMessage('Invalid user ID'),
  
  body('winners.*.position')
    .optional()
    .isInt({ min: 1 }).withMessage('Position must be a positive integer'),
  
  body('winners.*.prize')
    .optional()
    .isNumeric().withMessage('Prize must be a number')
    .custom(value => value > 0).withMessage('Prize must be greater than 0'),
  
  body('isAutomatic')
    .isBoolean().withMessage('isAutomatic must be a boolean')
];

module.exports = {
  validateTournament,
  validateRoomDetails,
  validateWinnerDistribution
};
