import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Grid,
  Chip,
  Divider,
  Tab,
  Tabs,
  IconButton,
  Tooltip,
  Alert,
  LinearProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Container,
  CircularProgress
} from '@mui/material';
import {
  ArrowBack,
  Edit,
  Delete,
  Share,
  Download,
  People,
  EmojiEvents,
  Schedule,
  AttachMoney,
  Visibility,
  Settings,
  Cancel,
  SportsMma,
  CheckCircle,
  PlayArrow,
  Stop
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { tournamentAPI } from '../../services/api';
import { getAssetUrl } from '../../utils/urlUtils';
import dayjs from 'dayjs';
import TournamentParticipants from './TournamentParticipants';
import BGMIRoomLayout from './BGMIRoomLayout';
import ModernParticipationTable from './ModernParticipationTable';
import RoomCredentialsManager from './RoomCredentialsManager';
import TournamentResults from './TournamentResults';

const TournamentDetails = () => {
  const { id: tournamentId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { admin } = useAuth();
  const { showSuccess, showError } = useNotification();

  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(location.search);
    const tabName = params.get('tab');
    switch (tabName) {
      case 'participants': return 1;
      case 'results': return 2;
      case 'setup': return 3;
      default: return 0;
    }
  });
  const [statusDialog, setStatusDialog] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [deleteDialog, setDeleteDialog] = useState(false);

  // Check if this is a valid tournament ID (not 'create' or other route)
  const isValidTournamentId = tournamentId && tournamentId !== 'create' && tournamentId.length === 24;

  // Redirect if trying to access create page
  useEffect(() => {
    if (tournamentId === 'create') {
      navigate('/tournaments/create');
      return;
    }
  }, [tournamentId, navigate]);

  // Fetch tournament details
  const { data: tournament, isLoading, error } = useQuery({
    queryKey: ['tournament-details', tournamentId],
    queryFn: async () => {
      try {
        const response = await tournamentAPI.getById(tournamentId);
        return response.data;
      } catch (error) {
        console.error('Error fetching tournament:', error);
        throw new Error('Failed to fetch tournament details');
      }
    },
    enabled: isValidTournamentId // Only run query if we have a valid tournament ID
  });

  // Fetch participant stats
  const { data: participantStats } = useQuery({
    queryKey: ['tournament-participant-stats', tournamentId],
    queryFn: async () => {
      try {
        const response = await tournamentAPI.getParticipants(tournamentId);
        return response.data;
      } catch (error) {
        console.error('Error fetching participant stats:', error);
        throw new Error('Failed to fetch participant stats');
      }
    },
    enabled: isValidTournamentId, // Only run query if we have a valid tournament ID
    refetchInterval: 10000 // Refresh every 10 seconds
  });

  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
    const tabNames = ['layout', 'participants', 'results', 'setup'];
    navigate(`/tournaments/${tournamentId}?tab=${tabNames[newValue]}`, { replace: true });
  };

  // Show loading state
  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress size={60} />
      </Box>
    );
  }

  // Show error state for invalid tournament ID
  if (!isValidTournamentId) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Alert severity="error">
          Invalid tournament ID. Please check the URL and try again.
        </Alert>
        <Box mt={2}>
          <Button variant="contained" onClick={() => navigate('/tournaments')}>
            Back to Tournaments
          </Button>
        </Box>
      </Container>
    );
  }

  // Show error state for API errors
  if (error) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Alert severity="error">
          {error.message || 'Failed to load tournament details'}
        </Alert>
        <Box mt={2}>
          <Button variant="contained" onClick={() => navigate('/tournaments')}>
            Back to Tournaments
          </Button>
        </Box>
      </Container>
    );
  }

  // Show loading state if tournament data is not yet available
  if (!tournament) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress size={60} />
      </Box>
    );
  }

  // Handle tournament status update
  const handleStatusUpdate = async () => {
    try {
      await tournamentAPI.updateStatus(tournamentId, newStatus);
      showSuccess(`Tournament ${newStatus === 'completed' ? 'completed' : 'activated'} successfully`);
      setStatusDialog(false);
      // Refetch tournament data
      window.location.reload();
    } catch (error) {
      showError(error.message || 'Failed to update tournament status');
    }
  };

  // Handle tournament deletion
  const handleDeleteTournament = async () => {
    try {
      await tournamentAPI.delete(tournamentId);
      showSuccess('Tournament deleted successfully');
      setDeleteDialog(false);
      navigate('/tournaments');

    } catch (error) {
      showError(error.message || 'Failed to delete tournament');
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'upcoming': return 'primary';
      case 'live': return 'success';
      case 'completed': return 'default';
      case 'cancelled': return 'error';
      default: return 'default';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'upcoming': return <Schedule />;
      case 'live': return <Visibility />;
      case 'completed': return <EmojiEvents />;
      case 'cancelled': return <Cancel />;
      default: return <Schedule />;
    }
  };

  if (isLoading) {
    return (
      <Box p={3}>
        <LinearProgress />
        <Typography variant="h6" sx={{ mt: 2 }}>
          Loading tournament details...
        </Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        Failed to load tournament details: {error.message}
      </Alert>
    );
  }

  const tournamentData = tournament?.data;
  const stats = participantStats?.data;
  const tournamentImage = getAssetUrl(
    tournamentData?.thumbnail || tournamentData?.poster || tournamentData?.posterUrl || ''
  ) || '/placeholder-tournament.jpg';

  const canCompleteTournament = Boolean(
    tournamentData &&
    tournamentData.status !== 'completed' &&
    tournamentData.status !== 'cancelled' &&
    (
      tournamentData.status === 'live' ||
      (tournamentData.startDate && new Date(tournamentData.startDate).getTime() <= Date.now())
    )
  );

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', gap: 2 }}>
        <IconButton onClick={() => navigate('/tournaments')}>
          <ArrowBack />
        </IconButton>
        <Typography variant="h4" component="h1" sx={{ flexGrow: 1 }}>
          {tournamentData?.title}
        </Typography>

        {/* Tournament Status Buttons */}
        {tournamentData?.schedulingMode === 'full_lobby' && tournamentData?.lobbyConfig?.lobbyCompleted && !tournamentData?.lobbyConfig?.scheduledMatchDate && (
          <Button
            variant="contained"
            color="warning"
            startIcon={<Schedule />}
            onClick={async () => {
              try {
                // By default, backend sets it to next day 6 PM
                await tournamentAPI.generateMatchDate(tournamentId, {});
                showSuccess('Match date generated successfully. Participants have been notified.');
                window.location.reload();
              } catch (error) {
                showError(error.response?.data?.message || 'Failed to generate match date');
              }
            }}
          >
            Generate Match Date
          </Button>
        )}
        {canCompleteTournament && (
          <Button
            variant="contained"
            color="success"
            startIcon={<CheckCircle />}
            onClick={() => {
              setNewStatus('completed');
              setStatusDialog(true);
            }}
          >
            Complete Tournament
          </Button>
        )}
        
        {tournamentData?.status === 'completed' && (
          <>
            <Button
              variant="contained"
              color="primary"
              startIcon={<PlayArrow />}
              onClick={() => {
                setNewStatus('upcoming');
                setStatusDialog(true);
              }}
            >
              Reactivate Tournament
            </Button>
            <Button
              variant="contained"
              color="error"
              startIcon={<Delete />}
              onClick={() => setDeleteDialog(true)}
            >
              Delete Tournament
            </Button>
          </>
        )}

        <Button
          variant="outlined"
          startIcon={<Edit />}
          onClick={() => navigate(`/tournaments/${tournamentId}/edit`)}
        >
          Edit Tournament
        </Button>
      </Box>

      {/* Tournament Overview */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={3}>
            {/* Basic Info */}
            <Grid item xs={12} md={8}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                <Chip
                  icon={getStatusIcon(tournamentData?.status)}
                  label={tournamentData?.status?.toUpperCase()}
                  color={getStatusColor(tournamentData?.status)}
                  variant="outlined"
                />
                <Chip
                  label={tournamentData?.game}
                  color="primary"
                  variant="outlined"
                />
                <Chip
                  label={tournamentData?.tournamentType?.toUpperCase()}
                  color="secondary"
                  variant="outlined"
                />
              </Box>

              <Typography variant="body1" color="text.secondary" paragraph>
                {tournamentData?.description}
              </Typography>

              <Grid container spacing={2}>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="h6" color="primary">
                      ₹{tournamentData?.entryFee}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Entry Fee
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="h6" color="success.main">
                      ₹{tournamentData?.prizePool}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Prize Pool
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="h6">
                      {stats?.total || 0}/{tournamentData?.maxParticipants}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Participants
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="h6" color={tournamentData?.schedulingMode === 'full_lobby' && !tournamentData?.lobbyConfig?.scheduledMatchDate ? 'warning.main' : 'text.primary'}>
                      {tournamentData?.schedulingMode === 'full_lobby'
                        ? (tournamentData?.lobbyConfig?.scheduledMatchDate
                            ? dayjs(tournamentData.lobbyConfig.scheduledMatchDate).format('DD/MM HH:mm')
                            : 'TBD (Lobby)')
                        : dayjs(tournamentData?.startDate).format('DD/MM')}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {tournamentData?.schedulingMode === 'full_lobby' ? 'Match Date' : 'Start Date'}
                    </Typography>
                  </Box>
                </Grid>
              </Grid>
            </Grid>

            {/* Tournament Image */}
            <Grid item xs={12} md={4}>
              <Box
                sx={{
                  width: '100%',
                  height: 200,
                  backgroundImage: `url(${tournamentImage})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  borderRadius: 2,
                  border: 1,
                  borderColor: 'divider'
                }}
              />
            </Grid>
          </Grid>

          {/* Participant Stats */}
          {stats && (
            <Box sx={{ mt: 3, pt: 3, borderTop: 1, borderColor: 'divider' }}>
              <Typography variant="h6" gutterBottom>
                Participant Statistics
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center', p: 2, bgcolor: 'success.light', borderRadius: 1 }}>
                    <Typography variant="h5" color="success.dark">
                      {stats.confirmed}
                    </Typography>
                    <Typography variant="caption">
                      Confirmed
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center', p: 2, bgcolor: 'warning.light', borderRadius: 1 }}>
                    <Typography variant="h5" color="warning.dark">
                      {stats.waiting}
                    </Typography>
                    <Typography variant="caption">
                      Waiting
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center', p: 2, bgcolor: 'error.light', borderRadius: 1 }}>
                    <Typography variant="h5" color="error.dark">
                      {stats.kicked}
                    </Typography>
                    <Typography variant="caption">
                      Kicked
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center', p: 2, bgcolor: 'info.light', borderRadius: 1 }}>
                    <Typography variant="h5" color="info.dark">
                      {stats.recentJoins}
                    </Typography>
                    <Typography variant="caption">
                      Recent Joins
                    </Typography>
                  </Box>
                </Grid>
              </Grid>
            </Box>
          )}
        </CardContent>
      </Card>

      {/* Tabs */}
      <Card>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs 
            value={activeTab} 
            onChange={handleTabChange}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
          >
            <Tab 
              label="BGMI Room Layout" 
              icon={<SportsMma />} 
              iconPosition="start"
            />
            <Tab 
              label="Participants List" 
              icon={<People />} 
              iconPosition="start"
            />
            <Tab 
              label="Results" 
              icon={<EmojiEvents />} 
              iconPosition="start"
            />
            <Tab 
              label="Room Setup" 
              icon={<Settings />} 
              iconPosition="start"
            />
          </Tabs>
        </Box>

        {/* Tab Content */}
        <Box sx={{ minHeight: 600 }}>
          {activeTab === 0 && (
            <BGMIRoomLayout 
              tournament={tournament}
              onRefresh={() => {
                // Refetch tournament data
                window.location.reload();
              }}
            />
          )}

          {activeTab === 1 && (
            <ModernParticipationTable 
              tournamentId={tournamentId}
            />
          )}
          
          {activeTab === 2 && (
            <Box p={3}>
              <Typography variant="h6" gutterBottom>
                Tournament Results
              </Typography>

              {tournamentData?.status === 'completed' ? (
                <TournamentResults
                  tournamentId={tournamentId}
                  embedded
                  onSuccess={() => window.location.reload()}
                />
              ) : (
                <Alert severity="info">
                  Results will be available after the tournament is completed.
                </Alert>
              )}
            </Box>
          )}
          
          {activeTab === 3 && (
            <Box p={3}>
              <RoomCredentialsManager 
                tournament={tournamentData}
                onUpdate={() => {
                  // Refetch tournament data
                  window.location.reload();
                }}
              />
            </Box>
          )}
        </Box>
      </Card>

      {/* Status Update Dialog */}
      <Dialog open={statusDialog} onClose={() => setStatusDialog(false)}>
        <DialogTitle>
          {newStatus === 'completed' ? 'Complete Tournament' : 'Reactivate Tournament'}
        </DialogTitle>
        <DialogContent>
          <Typography>
            {newStatus === 'completed' 
              ? 'Are you sure you want to mark this tournament as completed? This will move it to the completed section.'
              : 'Are you sure you want to reactivate this tournament? This will move it back to the active tournaments list.'
            }
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStatusDialog(false)}>Cancel</Button>
          <Button 
            onClick={handleStatusUpdate} 
            color={newStatus === 'completed' ? 'success' : 'primary'}
            variant="contained"
          >
            {newStatus === 'completed' ? 'Complete Tournament' : 'Reactivate Tournament'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Tournament Dialog */}
      <Dialog open={deleteDialog} onClose={() => setDeleteDialog(false)}>
        <DialogTitle color="error.main">
          Delete Tournament
        </DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to permanently delete this tournament? 
            This action cannot be undone and will remove all participant data, 
            payment records, and tournament history.
          </Typography>
          <Alert severity="warning" sx={{ mt: 2 }}>
            <strong>Warning:</strong> This will permanently delete:
            <ul>
              <li>All participant registrations</li>
              <li>Payment transaction records</li>
              <li>Tournament results and statistics</li>
              <li>All associated media and files</li>
            </ul>
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialog(false)}>Cancel</Button>
          <Button 
            onClick={handleDeleteTournament} 
            color="error"
            variant="contained"
          >
            Delete Permanently
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TournamentDetails;
