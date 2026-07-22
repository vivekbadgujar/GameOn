import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { motion } from 'framer-motion';
import {
  Trophy,
  Clock,
  Users,
  Target,
  CheckCircle,
  AlertCircle,
  Eye,
  Copy,
  Check,
  Edit,
  Lock
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import config from '../../config';

const TournamentSlots = () => {
  const router = useRouter();
  const { user } = useAuth();
  const { lastMessage } = useSocket();
  const [joinedTournaments, setJoinedTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedCredentials, setCopiedCredentials] = useState({});

  useEffect(() => {
    if (user) {
      fetchJoinedTournaments();
    }
  }, [user]);

  // Real-time socket updates
  useEffect(() => {
    if (!lastMessage) return;

    const messageType = lastMessage.type || lastMessage;
    const messageData = lastMessage.data || lastMessage;

    if (messageType === 'tournamentJoined') {
      fetchJoinedTournaments();
    } else if (messageType === 'tournamentUpdated') {
      // Update the specific tournament with fresh data from socket
      setJoinedTournaments((prev) =>
        prev.map((t) => {
          if (t._id === (messageData._id || messageData.tournamentId)) {
            // Merge updated roomDetails from socket payload
            const updatedRoomDetails = messageData.roomDetails || t.roomDetails;
            return { ...t, ...messageData, roomDetails: updatedRoomDetails };
          }
          return t;
        })
      );
    } else if (messageType === 'roomCredentialsReleased') {
      // Immediately update room details when admin releases credentials
      const { tournamentId, roomCredentials } = messageData;
      setJoinedTournaments((prev) =>
        prev.map((t) => {
          if (t._id === tournamentId) {
            return {
              ...t,
              roomDetails: {
                ...t.roomDetails,
                roomId: roomCredentials.roomId,
                password: roomCredentials.password,
                credentialsReleased: true
              }
            };
          }
          return t;
        })
      );
    }
  }, [lastMessage]);

  /**
   * Fetch the user's active (non-completed) tournaments.
   *
   * Uses the dedicated /api/tournaments/my-tournaments endpoint which:
   *   - Only returns tournaments where the user is a participant
   *   - Only returns statuses: upcoming | registration_open | registration_closed | live
   *   - Never returns completed / cancelled / archived tournaments
   *
   * Room ID and Password are read DIRECTLY from the database via this endpoint.
   * No caching, no fallback values, no auto-generation.
   */
  const fetchJoinedTournaments = async () => {
    try {
      setLoading(true);
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : '';
      const response = await fetch(`${config.API_BASE_URL}/tournaments/my-tournaments`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!response.ok) {
        console.error('Failed to fetch my-tournaments:', response.status);
        setJoinedTournaments([]);
        return;
      }

      const data = await response.json();
      const tournaments = data.data || [];

      if (!Array.isArray(tournaments)) {
        setJoinedTournaments([]);
        return;
      }

      // The backend already filters to active statuses only (upcoming, registration_open,
      // registration_closed, live). No client-side filtering needed.
      setJoinedTournaments(tournaments);
    } catch (error) {
      console.error('Error fetching joined tournaments:', error);
      setJoinedTournaments([]);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async (text, tournamentId, type) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCredentials((prev) => ({
        ...prev,
        [`${tournamentId}_${type}`]: true
      }));
      setTimeout(() => {
        setCopiedCredentials((prev) => ({
          ...prev,
          [`${tournamentId}_${type}`]: false
        }));
      }, 2000);
    } catch (_) {}
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'live':
        return 'bg-red-500 text-white animate-pulse';
      case 'upcoming':
        return 'bg-yellow-500 text-black';
      case 'registration_open':
        return 'bg-green-500 text-white';
      case 'registration_closed':
        return 'bg-orange-500 text-white';
      default:
        return 'bg-gray-500 text-white';
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'TBD';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleEditSlot = (tournament) => {
    router.push(`/tournaments/${tournament._id}?editSlot=1`);
  };

  const canEditSlot = (tournament) => {
    const allowedStatuses = ['upcoming', 'live', 'registration_open', 'registration_closed'];
    return allowedStatuses.includes(tournament.status?.toLowerCase());
  };

  /**
   * Determines whether admin-set Room ID / Password should be shown.
   *
   * Rules:
   *   - If admin has NOT entered Room ID and Password: show placeholder message.
   *   - If admin HAS entered Room ID and Password: always show them immediately.
   *
   * We intentionally do NOT use credentialsReleased as a gate here because
   * the admin may save credentials without clicking "Release". The admin-entered
   * values in the database are the single source of truth.
   */
  const getRoomCredentialsDisplay = (tournament) => {
    const roomDetails = tournament.roomDetails || {};
    const roomId = roomDetails.roomId?.trim() || '';
    const password = roomDetails.password?.trim() || '';
    const hasCredentials = !!(roomId && password);

    return { roomId, password, hasCredentials };
  };

  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="glass-card p-6 animate-pulse">
            <div className="h-4 bg-white/10 rounded w-3/4 mb-4" />
            <div className="h-3 bg-white/10 rounded w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  if (joinedTournaments.length === 0) {
    return (
      <div className="glass-card p-8 text-center">
        <Trophy className="w-16 h-16 text-white/40 mx-auto mb-4" />
        <h3 className="text-xl font-bold text-white mb-2">No Active Tournaments</h3>
        <p className="text-white/60">You have no upcoming or active tournaments. Join one to see your slot here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-white">My Tournaments</h2>
        <span className="text-white/60">{joinedTournaments.length} active</span>
      </div>

      <div className="space-y-4">
        {joinedTournaments.map((tournament, index) => {
          const { roomId, password, hasCredentials } = getRoomCredentialsDisplay(tournament);

          return (
            <motion.div
              key={tournament._id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="glass-card p-6 hover:bg-white/10 transition-all duration-300"
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
                <div className="flex-1">
                  <div className="flex items-center space-x-3 mb-3">
                    <h3 className="text-xl font-bold text-white">
                      {tournament.title || tournament.name}
                    </h3>
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(tournament.status)}`}>
                      {tournament.status?.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <div className="flex items-center space-x-2">
                      <Clock className="w-4 h-4 text-blue-400" />
                      <span className="text-white/80 text-sm">
                        {formatDate(tournament.startDate || tournament.scheduledAt)}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Users className="w-4 h-4 text-green-400" />
                      <span className="text-white/80 text-sm">
                        {tournament.currentParticipants || 0}/{tournament.maxParticipants}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Trophy className="w-4 h-4 text-yellow-400" />
                      <span className="text-white/80 text-sm">
                        <span className="currency-symbol font-sans mr-0.5">{'\u20B9'}</span>{(tournament.prizePool || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Target className="w-4 h-4 text-purple-400" />
                      <span className="text-white/80 text-sm capitalize">
                        {tournament.game}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lg:ml-6 min-w-[200px] space-y-3">
                  {tournament.userSlot && (
                    <div className="glass-card p-3 bg-green-500/10 border-green-500/20 ring-1 ring-green-500/30">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-white/90 text-sm font-medium">Your Slot</span>
                        <CheckCircle className="w-4 h-4 text-green-400" />
                      </div>
                      <div className="text-xl font-bold text-green-400 flex items-center">
                        #{tournament.userSlot}
                        <span className="ml-2 text-xs bg-green-500/20 px-2 py-1 rounded-full text-green-300">
                          Assigned
                        </span>
                      </div>
                    </div>
                  )}

                  {canEditSlot(tournament) && (
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleEditSlot(tournament)}
                      className="w-full glass-card-hover p-3 bg-blue-500/10 border-blue-500/20 hover:bg-blue-500/20 transition-all duration-300 group"
                    >
                      <div className="flex items-center justify-center space-x-2">
                        <Edit className="w-4 h-4 text-blue-400 group-hover:text-blue-300" />
                        <span className="text-blue-400 group-hover:text-blue-300 font-medium text-sm">
                          Edit Slot
                        </span>
                      </div>
                    </motion.button>
                  )}
                </div>
              </div>

              {/* Room Credentials Section */}
              <div className="mt-6 pt-6 border-t border-white/10">
                {hasCredentials ? (
                  /* Admin has entered Room ID and Password — show them directly */
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                  >
                    <div className="flex items-center space-x-2 mb-4">
                      <Eye className="w-5 h-5 text-green-400" />
                      <h4 className="text-lg font-semibold text-white">Room Credentials</h4>
                      <span className="text-green-400 text-sm bg-green-500/20 px-2 py-1 rounded-full">
                        Available
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="glass-card p-4 bg-blue-500/10 border-blue-500/20">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-white font-medium">Room ID</span>
                          <button
                            onClick={() => copyToClipboard(roomId, tournament._id, 'roomId')}
                            className="flex items-center space-x-1 text-blue-400 hover:text-blue-300 transition-colors"
                          >
                            {copiedCredentials[`${tournament._id}_roomId`] ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            <span className="text-sm">Copy</span>
                          </button>
                        </div>
                        <div className="font-mono text-blue-400 bg-black/20 p-2 rounded text-center text-lg font-bold">
                          {roomId}
                        </div>
                      </div>

                      <div className="glass-card p-4 bg-purple-500/10 border-purple-500/20">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-white font-medium">Password</span>
                          <button
                            onClick={() => copyToClipboard(password, tournament._id, 'password')}
                            className="flex items-center space-x-1 text-purple-400 hover:text-purple-300 transition-colors"
                          >
                            {copiedCredentials[`${tournament._id}_password`] ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            <span className="text-sm">Copy</span>
                          </button>
                        </div>
                        <div className="font-mono text-purple-400 bg-black/20 p-2 rounded text-center text-lg font-bold">
                          {password}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
                      <div className="flex items-center space-x-2">
                        <AlertCircle className="w-4 h-4 text-yellow-400" />
                        <span className="text-yellow-400 text-sm font-medium">
                          Join the room 15 minutes before the tournament starts
                        </span>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  /* Admin has NOT entered Room ID/Password yet — show placeholder */
                  <div className="text-center py-2">
                    <div className="flex items-center justify-center space-x-2 mb-3">
                      <Lock className="w-5 h-5 text-white/40" />
                      <h4 className="text-base font-semibold text-white/60">Room Credentials</h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="glass-card p-4 bg-white/5 border-white/10">
                        <div className="text-white/50 text-sm font-medium mb-1">Room ID</div>
                        <div className="text-white/40 text-sm italic">
                          Will be available 30 minutes before the tournament.
                        </div>
                      </div>
                      <div className="glass-card p-4 bg-white/5 border-white/10">
                        <div className="text-white/50 text-sm font-medium mb-1">Room Password</div>
                        <div className="text-white/40 text-sm italic">
                          Will be available 30 minutes before the tournament.
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

export default TournamentSlots;
