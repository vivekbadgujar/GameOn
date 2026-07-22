import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  CardActions,
  Typography,
  IconButton,
  Tooltip,
  Grid,
  Chip,
  useTheme,
  alpha,
  CircularProgress
} from '@mui/material';
import {
  ViewCarousel as SlotIcon,
  CalendarToday,
  Groups,
  EmojiEvents,
  Edit as EditIcon
} from '@mui/icons-material';
import dayjs from 'dayjs';
import relative from 'dayjs/plugin/relativeTime';
import SlotEditModal from './SlotEditModal';
import BGMIRoomLobby from './BGMIRoomLobby';
import TournamentResults from './TournamentResults';

dayjs.extend(relative);

const MyTournaments = ({ user, showSuccess, showError, showInfo }) => {
  const theme = useTheme();
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [slotEditModal, setSlotEditModal] = useState({
    open: false,
    tournamentId: null
  });
  const [bgmiLobby, setBgmiLobby] = useState({
    open: false,
    tournament: null
  });
  const [resultsModal, setResultsModal] = useState({
    open: false,
    tournament: null
  });

  useEffect(() => {
    fetchMyTournaments();
  }, [user]);

  const fetchMyTournaments = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/tournaments/my-tournaments', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      
      if (!response.ok) throw new Error('Failed to fetch tournaments');
      
      const data = await response.json();
      setTournaments(data.data || data.tournaments || []);
    } catch (error) {
      console.error('Error fetching tournaments:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'upcoming':
        return theme.palette.info.main;
      case 'registration_open':
        return theme.palette.warning.main;
      case 'registration_closed':
        return theme.palette.warning.dark;
      case 'live':
        return theme.palette.error.main;
      default:
        return theme.palette.grey[500];
    }
  };

  const handleEditSlot = (tournament) => {
    setSlotEditModal({
      open: true,
      tournamentId: tournament._id
    });
  };

  const handleCloseSlotEdit = () => {
    setSlotEditModal({
      open: false,
      tournamentId: null
    });
  };

  const handleCloseBgmiLobby = () => {
    setBgmiLobby({
      open: false,
      tournament: null
    });
    // Refresh tournaments to get updated slot info
    fetchMyTournaments();
  };

  const handleOpenFullLobby = (tournament) => {
    setBgmiLobby({
      open: true,
      tournament
    });
  };

  const handleViewResults = (tournament) => {
    setResultsModal({
      open: true,
      tournament
    });
  };

  const handleCloseResults = () => {
    setResultsModal({
      open: false,
      tournament: null
    });
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" my={4}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournaments.length) {
    return (
      <Box textAlign="center" my={4}>
        <Typography color="text.secondary">
          You haven't joined any tournaments yet.
        </Typography>
      </Box>
    );
  }

  return (
    <Grid container spacing={3}>
      {tournaments.map((tournament) => (
        <Grid item xs={12} sm={6} md={4} key={tournament._id}>
          <Card 
            sx={{ 
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              position: 'relative',
              '&:hover': {
                boxShadow: 6,
                transform: 'translateY(-2px)',
                transition: 'all 0.2s ease-in-out'
              }
            }}
          >
            <Box 
              position="absolute" 
              top={12} 
              right={12}
              zIndex={1}
            >
              <Chip
                label={tournament.status}
                size="small"
                sx={{
                  bgcolor: alpha(getStatusColor(tournament.status), 0.1),
                  color: getStatusColor(tournament.status),
                  fontWeight: 'bold'
                }}
              />
            </Box>

            <CardContent sx={{ flexGrow: 1, p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
              <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }} gutterBottom>
                {tournament.title}
              </Typography>

              {/* Completed tournament rank — filtered out server-side; kept for safety */}

              <Box display="flex" gap={1.5} mb={1.5} flexWrap="wrap">
                <Box display="flex" alignItems="center" gap={0.5}>
                  <CalendarToday sx={{ fontSize: { xs: 16, sm: 20 } }} color="action" />
                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                    {dayjs(tournament.startDate).format('MMM D, h:mm A')}
                  </Typography>
                </Box>
                <Box display="flex" alignItems="center" gap={0.5}>
                  <Groups sx={{ fontSize: { xs: 18, sm: 22 } }} color="action" />
                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                    {tournament.currentParticipants}/{tournament.maxParticipants}
                  </Typography>
                </Box>
                <Box display="flex" alignItems="center" gap={0.5}>
                  <EmojiEvents sx={{ fontSize: { xs: 18, sm: 22 } }} color="action" />
                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                    <span className="currency-symbol font-sans mr-0.5">{'\u20B9'}</span>{(tournament.prizePool || 0).toLocaleString('en-IN')}
                  </Typography>
                </Box>
              </Box>

              {/* Slot Information */}
              {tournament.userSlot && (
                <Box 
                  sx={{ 
                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                    borderRadius: 1,
                    p: { xs: 1, sm: 1.5 },
                    mb: 1
                  }}
                >
                  <Typography variant="body2" color="primary" fontWeight="bold" sx={{ fontSize: { xs: '0.8rem', sm: '0.875rem' } }}>
                    Your Slot: #{tournament.userSlot}
                  </Typography>
                  {tournament.teamNumber && (
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: { xs: '0.7rem', sm: '0.75rem' } }}>
                      Team {tournament.teamNumber}
                    </Typography>
                  )}
                </Box>
              )}

              {/* Room Credentials — show admin-entered values, or placeholder if not yet set */}
              {(() => {
                const rawRoom = tournament.roomDetails || {};
                const roomId = rawRoom.roomId?.trim() || '';
                const password = rawRoom.password?.trim() || '';
                const hasCredentials = !!(roomId && password);

                if (hasCredentials) {
                  return (
                    <Box
                      sx={{
                        bgcolor: alpha(theme.palette.success.main, 0.1),
                        borderRadius: 1,
                        p: { xs: 1, sm: 1.5 },
                        mb: 1
                      }}
                    >
                      <Typography variant="body2" color="success.main" fontWeight="bold" sx={{ fontSize: { xs: '0.8rem', sm: '0.875rem' } }}>
                        Room ID: {roomId}
                      </Typography>
                      <Typography variant="body2" color="success.main" sx={{ fontSize: { xs: '0.8rem', sm: '0.875rem' } }}>
                        Password: {password}
                      </Typography>
                    </Box>
                  );
                }

                return (
                  <Box
                    sx={{
                      bgcolor: alpha(theme.palette.grey[500], 0.08),
                      borderRadius: 1,
                      p: { xs: 1, sm: 1.5 },
                      mb: 1
                    }}
                  >
                    <Typography variant="body2" color="text.secondary" fontStyle="italic" sx={{ fontSize: { xs: '0.7rem', sm: '0.75rem' } }}>
                      Room ID: Will be available 30 minutes before the tournament.
                    </Typography>
                    <Typography variant="body2" color="text.secondary" fontStyle="italic" sx={{ fontSize: { xs: '0.7rem', sm: '0.75rem' } }}>
                      Room Password: Will be available 30 minutes before the tournament.
                    </Typography>
                  </Box>
                );
              })()}
            </CardContent>

            <CardActions sx={{ justifyContent: 'space-between', p: { xs: 1.5, sm: 2 }, pt: { xs: 0, sm: 0 } }}>
              <Box>
                <Chip
                  label={tournament.status.toUpperCase()}
                  size="small"
                  variant="outlined"
                  sx={{
                    color: getStatusColor(tournament.status),
                    borderColor: getStatusColor(tournament.status),
                    fontWeight: 'bold'
                  }}
                />
              </Box>
              
              <Box display="flex" gap={1}>
                {/* Show lobby & slot-edit for all active tournament statuses */}
                {['upcoming', 'registration_open', 'registration_closed', 'live'].includes(tournament.status?.toLowerCase()) && (
                  <>
                    <Tooltip title="Edit Slot Position">
                      <IconButton 
                        color="primary"
                        size="small"
                        onClick={() => handleEditSlot(tournament)}
                        sx={{
                          bgcolor: alpha(theme.palette.primary.main, 0.1),
                          '&:hover': {
                            bgcolor: alpha(theme.palette.primary.main, 0.2)
                          }
                        }}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Room Lobby">
                      <IconButton 
                        color="secondary"
                        size="small"
                        onClick={() => handleOpenFullLobby(tournament)}
                        sx={{
                          bgcolor: alpha(theme.palette.secondary.main, 0.1),
                          '&:hover': {
                            bgcolor: alpha(theme.palette.secondary.main, 0.2)
                          }
                        }}
                      >
                        <SlotIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </>
                )}
              </Box>
            </CardActions>
          </Card>
        </Grid>
      ))}
      
      {/* Slot Edit Modal */}
      <SlotEditModal
        open={slotEditModal.open}
        onClose={handleCloseSlotEdit}
        tournamentId={slotEditModal.tournamentId}
        user={user}
        showSuccess={showSuccess}
        showError={showError}
        showInfo={showInfo}
      />

      {/* BGMI Room Lobby */}
      {bgmiLobby.open && bgmiLobby.tournament && (
        <BGMIRoomLobby
          tournament={bgmiLobby.tournament}
          onClose={handleCloseBgmiLobby}
        />
      )}

      {/* Tournament Results Modal */}
      <TournamentResults
        tournament={resultsModal.tournament}
        open={resultsModal.open}
        onClose={handleCloseResults}
      />
    </Grid>
  );
};

export default MyTournaments;
