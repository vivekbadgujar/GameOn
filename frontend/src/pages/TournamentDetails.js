import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { motion } from 'framer-motion';
import { 
  Trophy, 
  Users, 
  Clock, 
  Target,
  Play,
  CheckCircle,
  AlertCircle,
  ArrowLeft,
  Share2,
  Heart,
  MapPin,
  Award,
  Zap,
  Star,
  Edit3 as EditIcon,
  Grid3X3 as SlotIcon
} from 'lucide-react';
import { getTournamentById, joinTournament } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { useTournamentParticipation } from '../hooks/useTournamentParticipation';
import LoadingSpinner from '../components/UI/LoadingSpinner';
import SlotEditModal from '../components/Tournament/SlotEditModal';
import TournamentChat from '../components/Chat/TournamentChat';
import { getAssetUrl } from '../config';

const TournamentDetails = () => {
  const router = useRouter();
  const { id } = router.query;
  const { user } = useAuth();
  const { lastMessage } = useSocket();
  const [tournament, setTournament] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  const [slotEditModal, setSlotEditModal] = useState(false);
  const [notifications, setNotifications] = useState({ success: '', error: '', info: '' });
  const [chatVisible, setChatVisible] = useState(false);
  const [countdown, setCountdown] = useState('');

  // Use the participation hook for better duplicate prevention
  const {
    hasJoined,
    participationDetails,
    paymentStatus,
    canJoin,
    joinButtonState
  } = useTournamentParticipation(id);

  useEffect(() => {
    fetchTournamentDetails();
  }, [id]);

  // Countdown timer
  useEffect(() => {
    if (!tournament?.startDate && !tournament?.startTime) return;
    const target = new Date(tournament.startDate || tournament.startTime).getTime();
    const tick = () => {
      const diff = target - Date.now();
      if (diff <= 0) { setCountdown('Tournament Started'); return; }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setCountdown(`${d > 0 ? d + 'd ' : ''}${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [tournament?.startDate, tournament?.startTime]);

  useEffect(() => {
    if (!router.isReady || router.query.editSlot !== '1') {
      return;
    }

    if (hasJoined && paymentStatus === 'completed') {
      setSlotEditModal(true);
    }
  }, [router.isReady, router.query.editSlot, hasJoined, paymentStatus]);

  // Notification helpers
  const showSuccess = (message) => {
    setNotifications(prev => ({ ...prev, success: message, error: '', info: '' }));
    setTimeout(() => setNotifications(prev => ({ ...prev, success: '' })), 3000);
  };

  const showError = (message) => {
    setNotifications(prev => ({ ...prev, error: message, success: '', info: '' }));
    setTimeout(() => setNotifications(prev => ({ ...prev, error: '' })), 5000);
  };

  const showInfo = (message) => {
    setNotifications(prev => ({ ...prev, info: message, success: '', error: '' }));
    setTimeout(() => setNotifications(prev => ({ ...prev, info: '' })), 3000);
  };

  // Slot edit handlers
  const handleOpenSlotEdit = () => {
    setSlotEditModal(true);
  };

  const handleCloseSlotEdit = () => {
    setSlotEditModal(false);
    if (router.query.editSlot) {
      router.replace(`/tournaments/${id}`, undefined, { shallow: true });
    }
  };

  const handleOpenFullLobby = () => {
    // Guard: Check tournament ID exists and is valid
    if (!id || typeof id !== 'string' || id.trim() === '') {
      showError('Invalid tournament ID. Cannot open room lobby.');
      return;
    }
    
    // Guard: Check tournament data exists
    if (!tournament || typeof tournament !== 'object') {
      showError('Tournament data is missing. Please try refreshing the page.');
      return;
    }
    
    router.push(`/tournaments/${id}/room-lobby`);
  };

  // Real-time updates via socket
  useEffect(() => {
    if (!lastMessage) return;
    
    console.log('TournamentDetails: Received socket message:', lastMessage);
    
    // Handle both old and new message formats
    const messageType = lastMessage.type || lastMessage;
    const messageData = lastMessage.data || lastMessage;
    
    // Normalize IDs to strings for comparison (messageData._id can be ObjectId or string)
    const messageIdStr = messageData?._id?.toString ? messageData._id.toString() : String(messageData?._id || '');
    const currentIdStr = String(id || '');

    if (messageType === 'tournamentUpdated' && messageIdStr === currentIdStr) {
      console.log('TournamentDetails: Processing tournamentUpdated event for current tournament');
      // Fully re-fetch to guarantee we have the latest roomDetails from DB
      fetchTournamentDetails();
    } else if (messageType === 'roomCredentialsReleased' && 
               (messageData.tournamentId === id || messageData.tournamentId === currentIdStr)) {
      console.log('TournamentDetails: Room credentials released/updated — refreshing');
      // Immediately update state with the new room credentials
      if (messageData.roomCredentials) {
        setTournament(prev => prev ? {
          ...prev,
          roomDetails: {
            ...(prev.roomDetails || {}),
            ...messageData.roomCredentials,
            credentialsReleased: true
          }
        } : prev);
      }
      // Also do a full refresh to ensure DB state
      fetchTournamentDetails();
    } else if (messageType === 'tournamentJoined' && messageData.tournamentId === id) {
      console.log('TournamentDetails: Processing tournamentJoined event for current tournament');
      // Refresh tournament data to show updated participant count
      fetchTournamentDetails();
    }
  }, [lastMessage, id]);

  const fetchTournamentDetails = async () => {
    if (!id) {
      setError('Invalid tournament ID. Please try again.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(''); // Clear previous errors
      const data = await getTournamentById(id);
      
      // Guard: Check if tournament data exists
      if (!data || typeof data !== 'object') {
        setError('Tournament data is invalid. Please try refreshing the page.');
        setTournament(null);
        setLoading(false);
        return;
      }
      
      setTournament(data);
    } catch (error) {
      console.error('Error fetching tournament details:', error);
      
      // Handle different types of errors
      if (error.response?.status === 401) {
        const errorMessage = error.response?.data?.message;
        if (errorMessage === 'Token has expired') {
          setError('Your session has expired. Please login again to view this tournament.');
        } else {
          setError('Authentication required. Please login to view this tournament.');
        }
      } else if (error.response?.status === 404) {
        setError('Tournament not found or has been removed.');
      } else if (error.message?.includes('Tournament data not found')) {
        setError('Tournament data could not be loaded. Please try again.');
      } else {
        setError('Failed to load tournament details. Please try again.');
      }
      
      setTournament(null);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinTournament = async () => {
    // Guard: Check user is logged in
    if (!user) {
      showError('Please login to register for tournaments.');
      return;
    }

    // Guard: Check tournament ID exists and is valid
    if (!id || typeof id !== 'string' || id.trim() === '') {
      showError('Invalid tournament ID. Please try refreshing the page.');
      return;
    }

    // Guard: Check tournament data exists and has required fields
    if (!tournament || typeof tournament !== 'object') {
      showError('Tournament data is missing. Please try refreshing the page.');
      return;
    }

    // if the tournament requires payment (entry fee > 0) redirect to manual payment
    if (tournament.entryFee && tournament.entryFee > 0) {
      router.push(`/manual-payment?tournamentId=${id}`);
      return;
    }

    // for free tournaments, allow direct joining
    try {
      setJoining(true);
      setError('');
      await joinTournament(id);
      
      showSuccess('Successfully joined tournament!');
      await fetchTournamentDetails();
    } catch (error) {
      console.error('Error joining tournament:', error);
      
      if (error.response?.status === 401) {
        const errorMessage = error.response?.data?.message;
        if (errorMessage === 'Token has expired') {
          showError('Your session has expired. Please login again.');
          setTimeout(() => router.push('/login'), 2000);
        } else {
          showError('Authentication required. Please login again.');
          setTimeout(() => router.push('/login'), 2000);
        }
      } else if (error.response?.status === 404) {
        showError('Tournament not found or has been removed.');
      } else if (error.response?.status === 400) {
        const errorMessage = error.response?.data?.message || error.response?.data?.error;
        showError(errorMessage || 'Unable to join tournament. Please try again.');
      } else {
        showError('Failed to join tournament. Please try again.');
      }
    } finally {
      setJoining(false);
    }
  };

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
        return <Play className="w-4 h-4" />;
      case 'upcoming':
      case 'registration':
        return <Clock className="w-4 h-4" />;
      case 'completed':
      case 'finished':
        return <CheckCircle className="w-4 h-4" />;
      default:
        return <AlertCircle className="w-4 h-4" />;
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'TBD';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getGameIcon = (game) => {
    const gameIcons = {
      'bgmi': '🔫',
      'valorant': '⚡',
      'chess': '♟️',
      'freefire': '🔥',
      'codm': '💥',
      'cod mobile': '💥'
    };
    return gameIcons[game?.toLowerCase()] || '🎮';
  };

  const tournamentRules = Array.isArray(tournament?.rules)
    ? tournament.rules
    : (typeof tournament?.rules === 'string'
        ? tournament.rules
            .split('\n')
            .map((r) => r.trim())
            .filter(Boolean)
        : []);

  const isUserJoined = () => {
    if (!tournament?.participants || !user?._id) return false;
    
    return tournament.participants.some(p => {
      // Handle different participant data structures
      const participantUserId = p.user?._id || p.user || p.userId || p._id;
      const currentUserId = user._id;
      
      // Convert to strings for comparison to handle ObjectId vs string
      const participantIdStr = participantUserId?.toString();
      const currentUserIdStr = currentUserId?.toString();
      
      return participantIdStr === currentUserIdStr;
    });
  };

  const canJoinTournament = () => {
    if (!tournament) return false;
    if (isUserJoined()) return false;
    if (paymentStatus === 'pending') return false;
    if (tournament.status === 'completed' || tournament.status === 'finished') return false;
    if (tournament.participants?.length >= tournament.maxParticipants) return false;
    return true;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error || !tournament) {
    return (
      <div className="min-h-screen pt-20 pb-8">
        <div className="container-custom">
          <div className="glass-card p-12 text-center">
            <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-6" />
            <h2 className="text-2xl font-bold text-white mb-4">
              {error?.includes('session has expired') ? 'Session Expired' : 'Tournament Not Found'}
            </h2>
            <p className="text-white/60 mb-6">
              {error || 'The tournament you\'re looking for doesn\'t exist or has been removed.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              {error?.includes('session has expired') || error?.includes('Authentication required') ? (
                <button
                  onClick={() => router.push('/login')}
                  className="btn-primary"
                >
                  Login Again
                </button>
              ) : (
                <button
                  onClick={() => router.push('/tournaments')}
                  className="btn-primary"
                >
                  Browse Tournaments
                </button>
              )}
              <button
                onClick={() => window.location.reload()}
                className="btn-secondary"
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-20 pb-8">
      <div className="container-custom">
        {/* Back Button */}
        <motion.button
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          onClick={() => router.back()}
          className="flex items-center space-x-2 text-white/60 hover:text-white mb-6 transition-colors duration-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Tournaments</span>
        </motion.button>

        {/* Notifications */}
        {notifications.success && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="glass-card p-4 mb-6 bg-green-500/20 border border-green-500/30"
          >
            <div className="flex items-center space-x-3">
              <CheckCircle className="w-5 h-5 text-green-400" />
              <span className="text-green-100">{notifications.success}</span>
            </div>
          </motion.div>
        )}

        {notifications.error && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="glass-card p-4 mb-6 bg-red-500/20 border border-red-500/30"
          >
            <div className="flex items-center space-x-3">
              <AlertCircle className="w-5 h-5 text-red-400" />
              <span className="text-red-100">{notifications.error}</span>
            </div>
          </motion.div>
        )}

        {notifications.info && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="glass-card p-4 mb-6 bg-blue-500/20 border border-blue-500/30"
          >
            <div className="flex items-center space-x-3">
              <AlertCircle className="w-5 h-5 text-blue-400" />
              <span className="text-blue-100">{notifications.info}</span>
            </div>
          </motion.div>
        )}

        {/* Tournament Header – banner + info card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-8"
        >
          {/* 16:9 Banner */}
          {(() => {
            const thumb = tournament.thumbnail || tournament.poster || tournament.posterUrl || tournament.image;
            return (
              <div
                className="relative w-full rounded-2xl overflow-hidden mb-0"
                style={{ aspectRatio: '16/9', background: 'linear-gradient(135deg,#1a1040 0%,#0d1a2e 60%,#0f172a 100%)' }}
              >
                {thumb ? (
                  <img
                    src={getAssetUrl(thumb)}
                    alt={tournament.name || tournament.title || 'Tournament'}
                    className="absolute inset-0 w-full h-full object-cover"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-8xl opacity-30">🎮</span>
                  </div>
                )}
                {/* Bottom gradient */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0f172a] via-transparent to-transparent opacity-80 pointer-events-none" />
                {/* Status badge */}
                <div className="absolute top-4 right-4 z-10">
                  <div className={`flex items-center space-x-2 px-3 py-1.5 rounded-full text-sm font-bold ${getStatusColor(tournament.status)}`}>
                    {getStatusIcon(tournament.status)}
                    <span className="capitalize">{tournament.status || 'Unknown'}</span>
                  </div>
                </div>
                {/* Game badge */}
                <div className="absolute top-4 left-4 z-10">
                  <span className="px-3 py-1.5 rounded-lg bg-black/70 backdrop-blur-sm text-white text-sm font-bold uppercase border border-white/10">
                    {tournament.game || 'GAME'}
                  </span>
                </div>
                {/* Countdown overlay at bottom */}
                {countdown && !['completed','finished'].includes(tournament.status?.toLowerCase()) && (
                  <div className="absolute bottom-4 left-4 right-4 z-10 flex justify-between items-end">
                    <div>
                      <p className="text-white/60 text-xs uppercase tracking-wider mb-0.5">Starts In</p>
                      <p className="text-white text-2xl font-bold font-mono tracking-widest drop-shadow">{countdown}</p>
                    </div>
                    {tournament.tournamentType && (
                      <span className="px-3 py-1 rounded-lg bg-purple-600/80 backdrop-blur-sm text-white text-xs font-bold uppercase">
                        {tournament.tournamentType}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Info card below banner */}
          <div className="glass-card p-6 relative overflow-hidden" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
            <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-blue-500/10 to-transparent rounded-full -translate-y-32 translate-x-32" />

            <div className="relative z-10">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between mb-6">
                <div className="flex-1">
                  <div className="flex items-center space-x-3 mb-3">
                    <div className="text-3xl">{(() => {
                      const icons = { bgmi: '🔫', valorant: '⚡', chess: '♟️', freefire: '🔥', codm: '💥', 'cod mobile': '💥' };
                      return icons[tournament.game?.toLowerCase()] || '🎮';
                    })()}</div>
                    <div>
                      <p className="text-white/60 text-sm capitalize">{tournament.game || 'Unknown Game'}</p>
                      {tournament.tournamentType && (
                        <p className="text-purple-400 text-xs font-semibold uppercase">{tournament.tournamentType}</p>
                      )}
                    </div>
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-bold text-white mb-3">
                    {tournament.name || tournament.title || 'Unnamed Tournament'}
                  </h1>

                  <p className="text-white/70 text-sm leading-relaxed mb-5 max-w-2xl">
                    {tournament.description || 'No description available for this tournament.'}
                  </p>

                  {/* Quick Stats */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="text-center bg-white/5 rounded-xl p-3">
                      <div className="text-xl font-bold text-green-400"><span className="currency-symbol font-sans mr-0.5">{'\u20B9'}</span>{(tournament.prizePool || 0).toLocaleString('en-IN')}</div>
                      <div className="text-white/50 text-xs mt-0.5">Prize Pool</div>
                    </div>
                    <div className="text-center bg-white/5 rounded-xl p-3">
                      <div className="text-xl font-bold text-blue-400">
                        {tournament.participants?.length || 0}/{tournament.maxParticipants || 'N/A'}
                      </div>
                      <div className="text-white/50 text-xs mt-0.5">Players</div>
                    </div>
                    <div className="text-center bg-white/5 rounded-xl p-3">
                      <div className="text-xl font-bold text-purple-400"><span className="currency-symbol font-sans mr-0.5">{'\u20B9'}</span>{(tournament.entryFee || 0).toLocaleString('en-IN')}</div>
                      <div className="text-white/50 text-xs mt-0.5">Entry Fee</div>
                    </div>
                    <div className="text-center bg-white/5 rounded-xl p-3">
                      <div className="text-xl font-bold text-cyan-400">{tournament.format || 'Standard'}</div>
                      <div className="text-white/50 text-xs mt-0.5">Format</div>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col space-y-3 mt-6 lg:mt-0 lg:ml-8 min-w-[160px]">
                  {canJoinTournament() ? (
                    <button
                      onClick={handleJoinTournament}
                      disabled={joining}
                      className="btn-primary flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {joining ? <LoadingSpinner size="sm" color="white" /> : <><Trophy className="w-4 h-4" /><span>Join Tournament</span></>}
                    </button>
                  ) : hasJoined ? (
                    <div className="space-y-3">
                      <div className="btn-secondary flex items-center justify-center space-x-2 cursor-default">
                        <CheckCircle className="w-4 h-4 text-green-400" />
                        <span>Already Joined</span>
                      </div>
                      {paymentStatus === 'completed' && ['upcoming', 'active', 'registration', 'live'].includes(tournament.status?.toLowerCase()) && (
                        <div className="flex space-x-2">
                          <button onClick={handleOpenSlotEdit} className="btn-primary flex items-center justify-center space-x-2 flex-1">
                            <EditIcon className="w-4 h-4" /><span>Edit Slot</span>
                          </button>
                          <button onClick={handleOpenFullLobby} className="btn-ghost p-3" title="Open Full Room Lobby">
                            <SlotIcon className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      {paymentStatus === 'pending' && (
                        <div className="btn-ghost cursor-default opacity-75 text-yellow-400">
                          <span>Payment Pending</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="btn-ghost cursor-default opacity-50"><span>Registration Closed</span></div>
                  )}
                  <div className="flex space-x-2">
                    <button className="btn-ghost p-3"><Share2 className="w-4 h-4" /></button>
                    <button className="btn-ghost p-3"><Heart className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>

              {/* Room Credentials */}
              {hasJoined && tournament.roomDetails?.credentialsReleased && (
                <div className="mt-4 p-4 rounded-xl bg-green-500/10 border border-green-500/20">
                  <h4 className="text-green-400 font-bold text-sm mb-2 uppercase tracking-wide">🔑 Room Credentials</h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-white/50 text-xs mb-1">Room ID</p>
                      <p className="text-white font-bold font-mono">{tournament.roomDetails?.roomId || '—'}</p>
                    </div>
                    <div>
                      <p className="text-white/50 text-xs mb-1">Password</p>
                      <p className="text-white font-bold font-mono">{tournament.roomDetails?.password || '—'}</p>
                    </div>
                  </div>
                </div>
              )}
              {hasJoined && !tournament.roomDetails?.credentialsReleased && (
                <div className="mt-4 p-3 rounded-xl bg-yellow-500/10 border border-yellow-500/20">
                  <p className="text-yellow-400 text-sm">🕐 Room ID & Password will be available 30 minutes before the tournament.</p>
                </div>
              )}

              {/* Progress Bar */}
              {tournament.maxParticipants && (
                <div className="mt-5">
                  <div className="flex justify-between text-sm text-white/60 mb-2">
                    <span>Registration Progress</span>
                    <span>{Math.round(((tournament.participants?.length || 0) / tournament.maxParticipants) * 100)}% Full</span>
                  </div>
                  <div className="w-full bg-white/10 rounded-full h-2">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${((tournament.participants?.length || 0) / tournament.maxParticipants) * 100}%` }}
                      transition={{ duration: 1, delay: 0.5 }}
                      className="bg-gradient-to-r from-blue-500 to-cyan-400 h-2 rounded-full"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-8">
            {/* Tournament Details */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="glass-card p-6"
            >
              <h2 className="text-2xl font-bold text-white mb-6">Tournament Details</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="flex items-center space-x-3">
                    <Clock className="w-5 h-5 text-blue-400" />
                    <div>
                      <p className="text-white font-semibold">Start Time</p>
                      <p className="text-white/60 text-sm">{formatDate(tournament.startTime)}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <Clock className="w-5 h-5 text-purple-400" />
                    <div>
                      <p className="text-white font-semibold">Duration</p>
                      <p className="text-white/60 text-sm">{tournament.duration || 'TBD'}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <MapPin className="w-5 h-5 text-green-400" />
                    <div>
                      <p className="text-white font-semibold">Platform</p>
                      <p className="text-white/60 text-sm">{tournament.platform || 'Online'}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center space-x-3">
                    <Target className="w-5 h-5 text-red-400" />
                    <div>
                      <p className="text-white font-semibold">Game Mode</p>
                      <p className="text-white/60 text-sm">{tournament.gameMode || 'Standard'}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <Award className="w-5 h-5 text-yellow-400" />
                    <div>
                      <p className="text-white font-semibold">Skill Level</p>
                      <p className="text-white/60 text-sm">{tournament.skillLevel || 'All Levels'}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <Zap className="w-5 h-5 text-cyan-400" />
                    <div>
                      <p className="text-white font-semibold">Region</p>
                      <p className="text-white/60 text-sm">{tournament.region || 'Global'}</p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Rules & Regulations */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="glass-card p-6"
            >
              <h2 className="text-2xl font-bold text-white mb-6">Rules & Regulations</h2>
              
              <div className="space-y-4 text-white/80">
                {tournamentRules.length > 0 ? (
                  tournamentRules.map((rule, index) => (
                    <div key={index} className="flex items-start space-x-3">
                      <div className="w-6 h-6 bg-blue-500/20 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-blue-400 text-sm font-bold">{index + 1}</span>
                      </div>
                      <p>{rule}</p>
                    </div>
                  ))
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-start space-x-3">
                      <div className="w-6 h-6 bg-blue-500/20 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-blue-400 text-sm font-bold">1</span>
                      </div>
                      <p>All participants must follow fair play guidelines</p>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="w-6 h-6 bg-blue-500/20 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-blue-400 text-sm font-bold">2</span>
                      </div>
                      <p>No cheating, hacking, or use of unauthorized software</p>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="w-6 h-6 bg-blue-500/20 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-blue-400 text-sm font-bold">3</span>
                      </div>
                      <p>Participants must join the tournament lobby 15 minutes before start time</p>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="w-6 h-6 bg-blue-500/20 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-blue-400 text-sm font-bold">4</span>
                      </div>
                      <p>Disputes will be resolved by tournament moderators</p>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>

          {/* Sidebar */}
          <div className="space-y-8">
            {/* Prize Distribution */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="glass-card p-6"
            >
              <h3 className="text-xl font-bold text-white mb-6">Prize Distribution</h3>
              
              <div className="space-y-3">
                {tournament.prizeDistribution && tournament.prizeDistribution.length > 0 ? (
                  tournament.prizeDistribution.map((prize, index) => (
                    <div key={index} className="flex items-center justify-between p-3 bg-white/5 rounded-xl">
                      <div className="flex items-center space-x-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          index === 0 ? 'bg-yellow-500/20 text-yellow-400' :
                          index === 1 ? 'bg-gray-300/20 text-gray-300' :
                          index === 2 ? 'bg-amber-600/20 text-amber-600' :
                          'bg-blue-500/20 text-blue-400'
                        }`}>
                          {index < 3 ? <Trophy className="w-4 h-4" /> : <Star className="w-4 h-4" />}
                        </div>
                        <span className="text-white font-semibold">
                          {index === 0 ? '1st Place' :
                           index === 1 ? '2nd Place' :
                           index === 2 ? '3rd Place' :
                           `${index + 1}th Place`}
                        </span>
                      </div>
                      <span className="text-green-400 font-bold">
                        <span className="currency-symbol font-sans mr-0.5">{'\u20B9'}</span>{prize.amount?.toLocaleString('en-IN') || '0'}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 bg-white/5 rounded-xl">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-yellow-500/20 rounded-full flex items-center justify-center">
                          <Trophy className="w-4 h-4 text-yellow-400" />
                        </div>
                        <span className="text-white font-semibold">1st Place</span>
                      </div>
                      <span className="text-green-400 font-bold">
                        <span className="currency-symbol font-sans mr-0.5">{'\u20B9'}</span>{Math.floor((tournament.prizePool || 0) * 0.5).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-white/5 rounded-xl">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-gray-300/20 rounded-full flex items-center justify-center">
                          <Trophy className="w-4 h-4 text-gray-300" />
                        </div>
                        <span className="text-white font-semibold">2nd Place</span>
                      </div>
                      <span className="text-green-400 font-bold">
                        <span className="currency-symbol font-sans mr-0.5">{'\u20B9'}</span>{Math.floor((tournament.prizePool || 0) * 0.3).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-white/5 rounded-xl">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-amber-600/20 rounded-full flex items-center justify-center">
                          <Trophy className="w-4 h-4 text-amber-600" />
                        </div>
                        <span className="text-white font-semibold">3rd Place</span>
                      </div>
                      <span className="text-green-400 font-bold">
                        <span className="currency-symbol font-sans mr-0.5">{'\u20B9'}</span>{Math.floor((tournament.prizePool || 0) * 0.2).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>

            {/* Participants */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="glass-card p-6"
            >
              <h3 className="text-xl font-bold text-white mb-6">
                Participants ({tournament.participants?.length || 0})
              </h3>
              
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {tournament.participants && tournament.participants.length > 0 ? (
                  tournament.participants.map((participant, index) => (
                    <div key={participant._id || index} className="flex items-center space-x-3 p-2 bg-white/5 rounded-lg">
                      <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full flex items-center justify-center">
                        <span className="text-white font-bold text-sm">
                          {participant.username?.charAt(0).toUpperCase() || 'U'}
                        </span>
                      </div>
                      <div className="flex-1">
                        <p className="text-white font-medium">
                          {participant.username || `Player ${index + 1}`}
                        </p>
                        <p className="text-white/60 text-xs">
                          Joined {new Date(participant.joinedAt || Date.now()).toLocaleDateString()}
                        </p>
                      </div>
                      {participant._id === user?._id && (
                        <div className="text-green-400 text-xs font-semibold">You</div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8">
                    <Users className="w-12 h-12 text-white/40 mx-auto mb-4" />
                    <p className="text-white/60">No participants yet</p>
                    <p className="text-white/40 text-sm">Be the first to join!</p>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 bg-red-500/20 border border-red-500/30 rounded-xl p-4"
          >
            <p className="text-red-400 text-center">{error}</p>
          </motion.div>
        )}

        {/* Notifications */}
        {notifications.success && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="fixed top-20 right-4 bg-green-500/20 border border-green-500/30 rounded-xl p-4 z-50"
          >
            <p className="text-green-400">{notifications.success}</p>
          </motion.div>
        )}
        
        {notifications.error && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="fixed top-20 right-4 bg-red-500/20 border border-red-500/30 rounded-xl p-4 z-50"
          >
            <p className="text-red-400">{notifications.error}</p>
          </motion.div>
        )}
        
        {notifications.info && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="fixed top-20 right-4 bg-blue-500/20 border border-blue-500/30 rounded-xl p-4 z-50"
          >
            <p className="text-blue-400">{notifications.info}</p>
          </motion.div>
        )}
      </div>

      {/* Slot Edit Modal */}
      <SlotEditModal
        open={slotEditModal}
        onClose={handleCloseSlotEdit}
        tournamentId={id}
        user={user}
        showSuccess={showSuccess}
        showError={showError}
        showInfo={showInfo}
      />

      {/* Tournament Chat - Only show for participants */}
      {hasJoined && tournament && (
        <TournamentChat
          tournamentId={id}
          isVisible={chatVisible}
          onToggle={() => setChatVisible(!chatVisible)}
          participantCount={tournament.currentParticipants}
        />
      )}
    </div>
  );
};

export default TournamentDetails;

// Prevent static generation - force server-side rendering
export async function getServerSideProps() {
  return {
    props: {}, // Will be passed to the page component as props
  };
}
