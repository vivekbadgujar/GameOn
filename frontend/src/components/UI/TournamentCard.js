import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { 
  Trophy, 
  Users, 
  Clock, 
  Target,
  Play,
  CheckCircle,
  AlertCircle,
  Lock,
  Settings
} from 'lucide-react';
import { useTournamentParticipation } from '../../hooks/useTournamentParticipation';
import { getAssetUrl } from '../../config';


const TournamentCard = ({ tournament, isAuthenticated, onRequireAuth }) => {
  // Use the participation hook to check if user has joined
  const {
    hasJoined,
    paymentStatus
  } = useTournamentParticipation(tournament?._id);
  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'live':
      case 'ongoing':
        return 'bg-red-500 text-white animate-pulse';
      case 'upcoming':
      case 'registration':
        return 'bg-yellow-500 text-black';
      case 'completed':
      case 'finished':
        return 'bg-green-500 text-white';
      default:
        return 'bg-gray-500 text-white';
    }
  };

  const getStatusIcon = (status) => {
    switch (status?.toLowerCase()) {
      case 'live':
      case 'ongoing':
        return <Play className="w-3 h-3" />;
      case 'upcoming':
      case 'registration':
        return <Clock className="w-3 h-3" />;
      case 'completed':
      case 'finished':
        return <CheckCircle className="w-3 h-3" />;
      default:
        return <AlertCircle className="w-3 h-3" />;
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'TBD';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getGameIcon = (game) => {
    const gameIcons = {
      'bgmi': '≡ƒö½',
      'valorant': 'ΓÜí',
      'chess': 'ΓÖƒ∩╕Å',
      'freefire': '≡ƒöÑ',
      'codm': '≡ƒÆÑ',
      'cod mobile': '≡ƒÆÑ'
    };
    return gameIcons[game?.toLowerCase()] || '≡ƒÄ«';
  };



  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4 }}
      whileHover={{ scale: 1.02, y: -5 }}
      whileTap={{ scale: 0.98 }}
      className="tournament-card glow-card group page-transition h-full"
    >
      {/* Status Badge */}
      <div className="absolute top-4 right-4 z-10">
        <div className={`flex items-center space-x-1 px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(tournament.status)}`}>
          {getStatusIcon(tournament.status)}
          <span className="capitalize">{tournament.status || 'Unknown'}</span>
        </div>
      </div>

      {/* Tournament Image/Game Icon */}
      <div className="relative h-44 sm:h-48 bg-gradient-to-br from-blue-600 via-purple-600 to-cyan-500 rounded-t-2xl overflow-hidden">
        {tournament.thumbnail || tournament.poster || tournament.posterUrl || tournament.image ? (
          <>
            <img 
              src={getAssetUrl(tournament.thumbnail || tournament.poster || tournament.posterUrl || tournament.image)} 
              alt={tournament.title || tournament.name || 'Tournament'}
              className="w-full h-full object-cover"
              loading="lazy"
              onError={(e) => {
                console.error('Image load error:', {
                  src: e.target.src,
                  tournamentId: tournament._id,
                  thumbnail: tournament.thumbnail,
                  poster: tournament.poster,
                  posterUrl: tournament.posterUrl,
                  image: tournament.image
                });
                e.target.style.display = 'none';
                // Show fallback content
                const fallbackDiv = e.target.parentElement.querySelector('.fallback-content');
                if (fallbackDiv) {
                  fallbackDiv.style.display = 'flex';
                }
              }}
              onLoad={(e) => {
                console.log('Image loaded successfully:', e.target.src);
              }}
            />
            <div className="absolute inset-0 bg-black/30" />
            {/* Fallback content - shown on error */}
            <div className="absolute inset-0 flex items-center justify-center fallback-content" style={{ display: 'none' }}>
              <div className="text-6xl opacity-80">
                {getGameIcon(tournament.game)}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="absolute inset-0 bg-black/20" />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-6xl opacity-80">
                {getGameIcon(tournament.game)}
              </div>
            </div>
          </>
        )}
        <div className="absolute bottom-4 left-4">
          <div className="bg-black/50 backdrop-blur-sm px-3 py-1 rounded-full">
            <span className="text-white text-sm font-semibold">
              {tournament.game || 'Unknown Game'}
            </span>
          </div>
        </div>
      </div>

      {/* Tournament Info */}
      <div className="flex flex-col p-4 sm:p-6">
        <h3 className="text-lg sm:text-xl font-bold text-white mb-2 line-clamp-2 group-hover:text-blue-400 transition-colors duration-300">
          {tournament.title || tournament.name || 'Unnamed Tournament'}
        </h3>
        
        <p className="text-white/60 text-sm mb-4 line-clamp-2">
          {tournament.description || 'No description available'}
        </p>

        {/* Tournament Stats */}
        <div className="space-y-3 mb-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center space-x-2">
              <Trophy className="w-4 h-4 text-yellow-400" />
              <span className="text-white/80 text-sm">Prize Pool</span>
            </div>
            <span className="text-green-400 font-bold">
              Γé╣{(tournament.prizePool || 0).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center space-x-2">
              <Users className="w-4 h-4 text-blue-400" />
              <span className="text-white/80 text-sm">Participants</span>
            </div>
            <span className="text-white font-semibold">
              {tournament.participants?.length || 0}/{tournament.maxParticipants || 'N/A'}
            </span>
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center space-x-2">
              <Target className="w-4 h-4 text-purple-400" />
              <span className="text-white/80 text-sm">Entry Fee</span>
            </div>
            <span className="text-white font-semibold">
              Γé╣{(tournament.entryFee || 0).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center space-x-2">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span className="text-white/80 text-sm">Start Time</span>
            </div>
            <span className="max-w-[9rem] text-right text-white font-semibold text-sm">
              {tournament.schedulingMode === 'full_lobby' ? 'Starts after lobby fills' : formatDate(tournament.startDate || tournament.startTime)}
            </span>
          </div>
        </div>

        {/* Progress Bar ΓÇö lobby progress for full_lobby, standard for others */}
        {tournament.schedulingMode === 'full_lobby' && tournament.lobbyProgress ? (
          <div className="mb-6">
            <div className="flex justify-between text-sm text-white/60 mb-1">
              <span>Lobby Progress</span>
              <span>{tournament.lobbyProgress.teamsReady} / {tournament.lobbyProgress.totalTeams} Teams Ready</span>
            </div>
            <div className="w-full bg-white/10 rounded-full h-2 mb-2">
              <motion.div
                initial={{ width: 0 }}
                animate={{ 
                  width: `${Math.min(100, (tournament.lobbyProgress.teamsReady / tournament.lobbyProgress.totalTeams) * 100)}%` 
                }}
                transition={{ duration: 1, delay: 0.5 }}
                className={`h-2 rounded-full ${tournament.lobbyProgress.isComplete ? 'bg-green-400' : 'bg-gradient-to-r from-orange-500 to-yellow-400'}`}
              />
            </div>
            {tournament.lobbyProgress.scheduledMatchDate ? (
              <p className="text-green-400 text-xs">
                ≡ƒùô Match scheduled: {new Date(tournament.lobbyProgress.scheduledMatchDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            ) : (
              <p className="text-white/50 text-xs">
                {tournament.lobbyProgress.isComplete 
                  ? 'Γ£à Lobby full! Match date being generated...'
                  : 'Match scheduled within 24h after all teams are ready.'}
              </p>
            )}
          </div>
        ) : tournament.maxParticipants ? (
          <div className="mb-6">
            <div className="flex justify-between text-sm text-white/60 mb-2">
              <span>Registration Progress</span>
              <span>
                {Math.round(((tournament.participants?.length || 0) / tournament.maxParticipants) * 100)}%
              </span>
            </div>
            <div className="w-full bg-white/10 rounded-full h-2">
              <motion.div
                initial={{ width: 0 }}
                animate={{ 
                  width: `${((tournament.participants?.length || 0) / tournament.maxParticipants) * 100}%` 
                }}
                transition={{ duration: 1, delay: 0.5 }}
                className="bg-gradient-to-r from-blue-500 to-cyan-400 h-2 rounded-full"
              />
            </div>
          </div>
        ) : null}

        {/* Action Button */}
        <div className="mt-auto">
        {/* COMPLETED: always show View Results, regardless of registration status */}
        {tournament.status === 'completed' || tournament.status === 'finished' ? (
          <Link
            href={`/tournaments/${tournament._id}/result`}
            className="w-full btn-primary flex items-center justify-center space-x-2"
          >
            <Trophy className="w-4 h-4" />
            <span>View Results</span>
          </Link>
        ) : isAuthenticated ? (
          hasJoined ? (
            <div className="space-y-2">
              <div className="w-full bg-green-500/20 border border-green-500/30 rounded-xl py-3 px-4 text-center">
                <div className="flex items-center justify-center space-x-2 text-green-400 font-semibold">
                  <CheckCircle className="w-4 h-4" />
                  <span>Already Registered</span>
                </div>
              </div>
              {['upcoming', 'active', 'registration_open', 'registration_closed', 'live'].includes(tournament.status?.toLowerCase()) && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <Link
                    href={`/tournaments/${tournament._id}/room-lobby`}
                    className="flex-1 min-h-[44px] bg-blue-500/20 border border-blue-500/30 rounded-xl py-3 px-3 text-center hover:bg-blue-500/30 transition-all duration-300"
                  >
                    <div className="flex items-center justify-center space-x-2 text-blue-400 font-semibold text-sm">
                      <Settings className="w-4 h-4" />
                      <span>Edit Slot</span>
                    </div>
                  </Link>
                  <Link
                    href={`/tournaments/${tournament._id}`}
                    className="flex min-h-[44px] items-center justify-center bg-purple-500/20 border border-purple-500/30 rounded-xl py-3 px-3 hover:bg-purple-500/30 transition-all duration-300"
                    title="View Details"
                  >
                    <Trophy className="w-4 h-4 text-purple-400" />
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <Link
              href={`/tournaments/${tournament._id}`}
              className="w-full btn-primary flex items-center justify-center space-x-2"
            >
              {tournament.status === 'live' || tournament.status === 'ongoing' ? (
                <>
                  <Play className="w-4 h-4" />
                  <span>Join Live</span>
                </>
              ) : (
                <>
                  <Trophy className="w-4 h-4" />
                  <span>Register Now</span>
                </>
              )}
            </Link>
          )
        ) : (
          <button
            onClick={() => onRequireAuth && onRequireAuth('login')}
            className="w-full btn-primary flex items-center justify-center space-x-2"
          >
            <Lock className="w-4 h-4" />
            <span>Login to Join</span>
          </button>
        )}
        </div>
      </div>

      {/* Hover Effect Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-2xl pointer-events-none" />
    </motion.div>
  );
};

export default TournamentCard;
