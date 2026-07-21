import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Trophy, Users, Clock, Ticket, Play, CheckCircle, Lock, Edit3, Zap } from 'lucide-react';
import { useTournamentParticipation } from '../../hooks/useTournamentParticipation';
import { getAssetUrl } from '../../config';

const TournamentCard = ({ tournament, isAuthenticated, onRequireAuth }) => {
  const { hasJoined } = useTournamentParticipation(tournament?._id);

  const getStatus = () => {
    const s = tournament?.status?.toLowerCase();
    if (s === 'live' || s === 'ongoing')
      return { label: 'LIVE', color: 'bg-red-500 text-white', icon: <Zap className="w-3 h-3" /> };
    if (s === 'upcoming' || s === 'registration')
      return { label: 'UPCOMING', color: 'bg-yellow-400 text-black', icon: <Clock className="w-3 h-3" /> };
    if (s === 'completed' || s === 'finished')
      return { label: 'COMPLETED', color: 'bg-green-500 text-white', icon: <CheckCircle className="w-3 h-3" /> };
    return { label: (tournament?.status || 'UNKNOWN').toUpperCase(), color: 'bg-gray-500 text-white', icon: null };
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'TBD';
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  };

  const getGameIcon = (game) => {
    const icons = { bgmi: '🔫', valorant: '⚡', chess: '♟️', freefire: '🔥', codm: '💥', 'cod mobile': '💥' };
    return icons[game?.toLowerCase()] || '🎮';
  };

  const participantCount = tournament?.currentParticipants ?? tournament?.participants?.length ?? 0;
  const maxParticipants = tournament?.maxParticipants ?? 0;
  const progressPct = maxParticipants > 0 ? Math.min(100, Math.round((participantCount / maxParticipants) * 100)) : 0;
  const thumbnailUrl = tournament?.thumbnail || tournament?.poster || tournament?.posterUrl || tournament?.image || null;
  const { label: statusLabel, color: statusColor, icon: statusIcon } = getStatus();
  const isCompleted = tournament?.status === 'completed' || tournament?.status === 'finished';
  const isLive = tournament?.status === 'live' || tournament?.status === 'ongoing';
  const startDate = tournament?.startDate || tournament?.startTime;
  const progressColor = progressPct >= 80 ? '#ef4444' : progressPct >= 50 ? '#f59e0b' : '#22c55e';

  const renderActionButton = () => {
    if (isCompleted) {
      return (
        <Link
          href={`/tournaments/${tournament._id}/result`}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white font-bold text-xs transition-colors min-h-[44px] whitespace-nowrap"
        >
          <Trophy className="w-3.5 h-3.5" />
          VIEW RESULTS
        </Link>
      );
    }
    if (!isAuthenticated) {
      return (
        <button
          onClick={() => onRequireAuth && onRequireAuth('login')}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-colors min-h-[44px] whitespace-nowrap"
        >
          <Lock className="w-3.5 h-3.5" />
          LOGIN TO JOIN
        </button>
      );
    }
    if (hasJoined) {
      return (
        <Link
          href={`/tournaments/${tournament._id}/room-lobby`}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white font-bold text-xs transition-colors min-h-[44px] whitespace-nowrap"
        >
          <Edit3 className="w-3.5 h-3.5" />
          EDIT SLOT
        </Link>
      );
    }
    return (
      <Link
        href={`/tournaments/${tournament._id}`}
        className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl font-bold text-xs transition-colors min-h-[44px] whitespace-nowrap ${isLive ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
      >
        {isLive ? <><Play className="w-3.5 h-3.5" /> JOIN LIVE</> : <><Trophy className="w-3.5 h-3.5" /> REGISTER</>}
      </Link>
    );
  };

  return (
    <Link href={`/tournaments/${tournament._id}`}>
      <motion.div
        whileHover={{ scale: 1.015, y: -3 }}
        whileTap={{ scale: 0.98 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="relative rounded-2xl overflow-hidden cursor-pointer select-none h-full"
        style={{ background: '#12131a', border: '1px solid rgba(255,255,255,0.07)' }}
      >
        {/* Banner / Thumbnail 16:9 */}
        <div
          className="relative w-full overflow-hidden"
          style={{ aspectRatio: '16/9', background: 'linear-gradient(135deg,#1a1040 0%,#0d1a2e 60%,#0f172a 100%)' }}
        >
          {thumbnailUrl && (
            <img
              src={getAssetUrl(thumbnailUrl)}
              alt={tournament?.title || tournament?.name || 'Tournament'}
              className="absolute inset-0 w-full h-full object-cover"
              loading="lazy"
              onError={(e) => {
                e.target.style.display = 'none';
                const fb = e.target.parentElement?.querySelector('.tc-fallback');
                if (fb) fb.style.display = 'flex';
              }}
            />
          )}
          <div
            className="tc-fallback absolute inset-0 items-center justify-center"
            style={{ display: thumbnailUrl ? 'none' : 'flex' }}
          >
            <span className="text-6xl opacity-50">{getGameIcon(tournament?.game)}</span>
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#12131a] via-transparent to-transparent opacity-60 pointer-events-none" />
          {/* Game badge top-left */}
          <div className="absolute top-3 left-3 z-10">
            <span className="px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-sm text-white text-xs font-bold uppercase tracking-wide border border-white/10">
              {tournament?.game || 'GAME'}
            </span>
          </div>
          {/* Status badge top-right */}
          <div className="absolute top-3 right-3 z-10">
            <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${statusColor}`}>
              {statusIcon}
              {statusLabel}
            </span>
          </div>
        </div>

        {/* Card Body */}
        <div className="px-4 pt-3 pb-4">
          <h3 className="text-white font-bold text-base leading-snug line-clamp-1 mb-1">
            {tournament?.title || tournament?.name || 'Unnamed Tournament'}
          </h3>
          <div className="flex items-center gap-1.5 text-white/50 text-xs mb-3">
            <Clock className="w-3 h-3 flex-shrink-0" />
            <span>{formatDate(startDate)}</span>
          </div>

          {/* 4-col Stats Grid */}
          <div className="grid grid-cols-4 divide-x divide-white/10 border border-white/10 rounded-xl mb-3 overflow-hidden">
            <div className="flex flex-col items-center py-2.5 px-1 gap-1">
              <Trophy className="w-3.5 h-3.5 text-yellow-400" />
              <span className="text-white/40 text-[9px] uppercase tracking-wide text-center leading-none">Prize</span>
              <span className="text-white font-bold text-[11px] text-center">&#x20B9;{(tournament?.prizePool || 0).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex flex-col items-center py-2.5 px-1 gap-1">
              <Users className="w-3.5 h-3.5 text-blue-400" />
              <span className="text-white/40 text-[9px] uppercase tracking-wide text-center leading-none">Players</span>
              <span className="text-white font-bold text-[11px] text-center">{participantCount}/{maxParticipants || '\u221e'}</span>
            </div>
            <div className="flex flex-col items-center py-2.5 px-1 gap-1">
              <Ticket className="w-3.5 h-3.5 text-purple-400" />
              <span className="text-white/40 text-[9px] uppercase tracking-wide text-center leading-none">Entry</span>
              <span className="text-white font-bold text-[11px] text-center">&#x20B9;{(tournament?.entryFee || 0).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex flex-col items-center py-2.5 px-1 gap-1">
              <Clock className="w-3.5 h-3.5 text-green-400" />
              <span className="text-white/40 text-[9px] uppercase tracking-wide text-center leading-none">Start</span>
              <span className="text-white font-bold text-[10px] text-center leading-tight">{formatDate(startDate)}</span>
            </div>
          </div>

          {/* Progress Bar + Action Button */}
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex justify-between text-white/40 text-[9px] mb-1 uppercase tracking-wide">
                <span>Registration Progress</span>
                <span>{progressPct}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 1, delay: 0.3, ease: 'easeOut' }}
                  className="h-full rounded-full"
                  style={{ background: progressColor }}
                />
              </div>
            </div>
            <div onClick={(e) => e.preventDefault()}>
              {renderActionButton()}
            </div>
          </div>
        </div>
      </motion.div>
    </Link>
  );
};

export default TournamentCard;