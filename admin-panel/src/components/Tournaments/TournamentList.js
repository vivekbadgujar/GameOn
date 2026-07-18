import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Grid,
  Chip,
  IconButton,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Tabs,
  Tab,
  Badge,
  Tooltip,
  CircularProgress,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select
} from '@mui/material';
import {
  Add,
  MoreVert,
  Edit,
  Delete,
  Visibility,
  PlayArrow,
  Stop,
  CheckCircle,
  Schedule,
  EmojiEvents,
  Cancel,
  Search,
  FilterList,
  Refresh
} from '@mui/icons-material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { useSocket } from '../../contexts/SocketContext';
import { tournamentAPI } from '../../services/api';
import dayjs from 'dayjs';

const TournamentList = () => {
  const navigate = useNavigate();
  const { admin } = useAuth();
  const { showSuccess, showError } = useNotification();
  const { socket, isConnected, syncMode } = useSocket();
  const queryClient = useQueryClient();

  const canCompleteTournament = (tournament) => {
    return Boolean(
      tournament &&
      tournament.status !== 'completed' &&
      tournament.status !== 'cancelled'
    );
  };

  // State management
  const [activeTab, setActiveTab] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [gameFilter, setGameFilter] = useState('all');
  const [anchorEl, setAnchorEl] = useState(null);
  const [selectedTournament, setSelectedTournament] = useState(null);
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [statusDialog, setStatusDialog] = useState(false);
  const [newStatus, setNewStatus] = useState('');

  // Fetch tournaments
  const { data: tournamentsData, isLoading, refetch } = useQuery({
    queryKey: ['admin-tournaments', searchTerm, gameFilter],
    queryFn: async () => {
      const params = {
        page: 1,
        limit: 100, // Increased limit to get more tournaments
        status: 'all', // Get all tournaments and filter on frontend
        search: searchTerm,
        game: gameFilter
      };

      console.log('TournamentList: Fetching tournaments with params:', params);
      const response = await tournamentAPI.getAll(params);
      console.log('TournamentList: API response:', response);
      console.log('TournamentList: Tournaments data:', response.data);
      return response.data;
    },
    refetchInterval: 30000 // Refresh every 30 seconds
  });

  // Live sync with socket events
  useEffect(() => {
    const handleTournamentUpdate = () => {
      refetch();
    };

    window.addEventListener('tournamentUpdated', handleTournamentUpdate);
    window.addEventListener('tournamentDeleted', handleTournamentUpdate);
    window.addEventListener('tournamentAdded', handleTournamentUpdate);
    window.addEventListener('tournamentStatusUpdated', handleTournamentUpdate);
    window.addEventListener('roomCredentialsReleased', handleTournamentUpdate);

    return () => {
      window.removeEventListener('tournamentUpdated', handleTournamentUpdate);
      window.removeEventListener('tournamentDeleted', handleTournamentUpdate);
      window.removeEventListener('tournamentAdded', handleTournamentUpdate);
      window.removeEventListener('tournamentStatusUpdated', handleTournamentUpdate);
      window.removeEventListener('roomCredentialsReleased', handleTournamentUpdate);
    };
  }, [refetch]);

  // Get status array for current tab
  const getStatusesForTab = (tabIndex) => {
    switch (tabIndex) {
      case 0: return ['upcoming', 'registration_open', 'registration_closed', 'active']; // Active
      case 1: return ['live', 'ongoing'];     // Live
      case 2: return ['completed', 'finished']; // Completed
      case 3: return ['cancelled']; // Cancelled
      default: return []; // all
    }
  };

  // Get tab counts
  const getTabCounts = () => {
    // Try multiple possible data structures
    const tournaments = tournamentsData?.tournaments || 
                       tournamentsData?.data?.tournaments || 
                       tournamentsData?.data || 
                       [];
    
    // Normalize missing status to 'active' as requested
    const normalizedTournaments = tournaments.map(t => ({
      ...t,
      status: t.status || 'active'
    }));

    return {
      upcoming: normalizedTournaments.filter(t => ['upcoming', 'registration_open', 'registration_closed', 'active'].includes(t.status)).length,
      live: normalizedTournaments.filter(t => ['live', 'ongoing'].includes(t.status)).length,
      completed: normalizedTournaments.filter(t => ['completed', 'finished'].includes(t.status)).length,
      cancelled: normalizedTournaments.filter(t => ['cancelled'].includes(t.status)).length
    };
  };

  // Handle menu actions
  const handleMenuOpen = (event, tournament) => {
    setAnchorEl(event.currentTarget);
    setSelectedTournament(tournament);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setSelectedTournament(null);
  };

  // Handle tournament status change
  const handleStatusChange = async (tournament, status) => {
    try {
      console.log('Updating tournament status:', tournament._id, status);
      console.log('Tournament details:', { title: tournament.title, currentStatus: tournament.status });
      
      const response = await tournamentAPI.updateStatus(tournament._id, status);
      console.log('Status update response:', response.data);
      
      if (response.data.success) {
        const message = status === 'completed' 
          ? 'Tournament marked as completed successfully' 
          : status === 'upcoming' 
            ? 'Tournament reactivated successfully'
            : `Tournament status updated to ${status} successfully`;
        
        showSuccess(message);
        refetch();
        handleMenuClose();
      } else {
        throw new Error(response.data.message || 'Failed to update tournament status');
      }

    } catch (error) {
      console.error('Error updating tournament status:', error);
      console.error('Error details:', {
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        message: error.message
      });
      
      let errorMessage = 'Failed to update tournament status';
      
      if (error.response?.status === 401) {
        errorMessage = 'Authentication failed. Please log in again.';
      } else if (error.response?.status === 403) {
        errorMessage = 'You do not have permission to update tournament status.';
      } else if (error.response?.status === 404) {
        errorMessage = 'Tournament not found.';
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      showError(errorMessage);
    }
  };

  // Handle tournament deletion
  const handleDeleteTournament = async () => {
    try {
      console.log('Deleting tournament:', selectedTournament._id);
      const response = await tournamentAPI.delete(selectedTournament._id);
      
      if (response.data.success) {
        showSuccess('Tournament deleted successfully');
        setDeleteDialog(false);
        refetch();
        handleMenuClose();
      } else {
        throw new Error(response.data.message || 'Failed to delete tournament');
      }

    } catch (error) {
      console.error('Error deleting tournament:', error);
      showError(error.response?.data?.message || error.message || 'Failed to delete tournament');
    }
  };

  // Get status color and icon
  const getStatusDisplay = (status) => {
    switch (status) {
      case 'upcoming':
      case 'registration_open':
      case 'registration_closed':
      case 'active':
        return { color: 'success', icon: <Schedule />, label: 'Active' };
      case 'live':
      case 'ongoing':
        return { color: 'warning', icon: <PlayArrow />, label: 'Live' };
      case 'completed':
      case 'finished':
        return { color: 'info', icon: <EmojiEvents />, label: 'Completed' };
      case 'cancelled':
        return { color: 'error', icon: <Cancel />, label: 'Cancelled' };
      default:
        return { color: 'default', icon: <Schedule />, label: 'Unknown' };
    }
  };

  // Filter tournaments
  const allTournaments = tournamentsData?.tournaments || 
                         tournamentsData?.data?.tournaments || 
                         tournamentsData?.data || 
                         [];
  
  // Normalize missing status to active
  const normalizedTournaments = allTournaments.map(t => ({
    ...t,
    status: t.status || 'active'
  }));
  
  console.log('TournamentList: All tournaments for filtering:', normalizedTournaments.length);
  
  const filteredTournaments = normalizedTournaments
    .filter(tournament => {
      const matchesSearch = !searchTerm || 
        tournament.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        tournament.game?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const tabStatuses = getStatusesForTab(activeTab);
      const matchesStatus = tabStatuses.length === 0 || tabStatuses.includes(tournament.status);
      
      const matchesGame = gameFilter === 'all' || tournament.game === gameFilter;
      
      return matchesSearch && matchesStatus && matchesGame;
    });
  
  console.log('TournamentList: Filtered tournaments:', filteredTournaments.length);

  const tabCounts = getTabCounts();

  return (
    <Box>
      {/* Header */}
      <Box display="flex" flexDirection={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} gap={2} mb={3}>
        <Typography variant="h4" component="h1">
          Tournament Management
        </Typography>
        <Box display="flex" flexWrap="wrap" alignItems="center" gap={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <Box
              sx={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: isConnected ? 'success.main' : (syncMode === 'polling' ? 'warning.main' : 'error.main')
              }}
            />
            <Typography variant="caption">
              {isConnected ? 'Live Sync' : (syncMode === 'polling' ? 'Polling Refresh' : 'Disconnected')}
            </Typography>
          </Box>
          <Button
            variant="outlined"
            startIcon={<Refresh />}
            onClick={() => refetch()}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => navigate('/tournaments/create')}
          >
            Create Tournament
          </Button>
        </Box>
      </Box>

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={4}>
              <TextField
                fullWidth
                placeholder="Search tournaments..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search />
                    </InputAdornment>
                  )
                }}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Game</InputLabel>
                <Select
                  value={gameFilter}
                  onChange={(e) => setGameFilter(e.target.value)}
                  label="Game"
                >
                  <MenuItem value="all">All Games</MenuItem>
                  <MenuItem value="BGMI">BGMI</MenuItem>
                  <MenuItem value="Free Fire">Free Fire</MenuItem>
                  <MenuItem value="COD Mobile">COD Mobile</MenuItem>
                  <MenuItem value="Valorant">Valorant</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Status Tabs */}
      <Card sx={{ mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={(e, newValue) => setActiveTab(newValue)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
        >
          <Tab
            label={
              <Badge badgeContent={tabCounts.upcoming} color="success">
                Active
              </Badge>
            }
            icon={<Schedule />}
          />
          <Tab
            label={
              <Badge badgeContent={tabCounts.live} color="warning">
                Live
              </Badge>
            }
            icon={<PlayArrow />}
          />
          <Tab
            label={
              <Badge badgeContent={tabCounts.completed} color="info">
                Completed
              </Badge>
            }
            icon={<EmojiEvents />}
          />
          <Tab
            label={
              <Badge badgeContent={tabCounts.cancelled} color="error">
                Cancelled
              </Badge>
            }
            icon={<Cancel />}
          />
        </Tabs>
      </Card>

      {/* Tournament Grid */}
      {isLoading ? (
        <Box display="flex" justifyContent="center" py={4}>
          <CircularProgress />
        </Box>
      ) : (
        <Grid container spacing={3}>
          {filteredTournaments.map((tournament) => {
            const statusDisplay = getStatusDisplay(tournament.status);
            
            return (
              <Grid item xs={12} sm={6} md={4} key={tournament._id}>
                <Card 
                  sx={{ 
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    position: 'relative'
                  }}
                >
                  <CardContent sx={{ flexGrow: 1 }}>
                    {/* Tournament Header */}
                    <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={2}>
                      <Typography variant="h6" component="h2" noWrap>
                        {tournament.title}
                      </Typography>
                      <IconButton
                        size="small"
                        onClick={(e) => handleMenuOpen(e, tournament)}
                      >
                        <MoreVert />
                      </IconButton>
                    </Box>

                    {/* Status and Game */}
                    <Box display="flex" gap={1} mb={2}>
                      <Chip
                        icon={statusDisplay.icon}
                        label={statusDisplay.label}
                        color={statusDisplay.color}
                        size="small"
                      />
                      <Chip
                        label={tournament.game}
                        variant="outlined"
                        size="small"
                      />
                    </Box>

                    {/* Tournament Info */}
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      {dayjs(tournament.startDate).format('MMM DD, YYYY HH:mm')}
                    </Typography>
                    
                    <Typography variant="body2" gutterBottom>
                      Entry Fee: ₹{tournament.entryFee}
                    </Typography>
                    
                    <Typography variant="body2" gutterBottom>
                      Participants: {tournament.currentParticipants}/{tournament.maxParticipants}
                    </Typography>

                    <Typography variant="body2" color="text.secondary">
                      Prize Pool: ₹{tournament.prizePool}
                    </Typography>
                  </CardContent>

                  {/* Action Buttons */}
                  <Box p={2} pt={0}>
                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={<Visibility />}
                      onClick={() => navigate(`/tournaments/${tournament._id}`)}
                    >
                      View Details
                    </Button>
                  </Box>
                </Card>
              </Grid>
            );
          })}

          {filteredTournaments.length === 0 && (
            <Grid item xs={12}>
              <Box textAlign="center" py={4}>
                <Typography variant="h6" color="text.secondary">
                  No tournaments found
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {searchTerm || gameFilter !== 'all' 
                    ? 'Try adjusting your filters' 
                    : 'Create your first tournament to get started'
                  }
                </Typography>
              </Box>
            </Grid>
          )}
        </Grid>
      )}

      {/* Action Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
      >
        <MenuItem onClick={() => navigate(`/tournaments/${selectedTournament?._id}`)}>
          <Visibility sx={{ mr: 1 }} />
          View Details
        </MenuItem>
        
        <MenuItem onClick={() => navigate(`/tournaments/${selectedTournament?._id}/edit`)}>
          <Edit sx={{ mr: 1 }} />
          Edit Tournament
        </MenuItem>

        {canCompleteTournament(selectedTournament) && (
          <MenuItem onClick={() => handleStatusChange(selectedTournament, 'completed')}>
            <CheckCircle sx={{ mr: 1 }} color="success" />
            Mark Complete
          </MenuItem>
        )}

        {selectedTournament?.status === 'completed' && (
          <MenuItem onClick={() => navigate(`/tournaments/${selectedTournament._id}?tab=results`)}>
            <EmojiEvents sx={{ mr: 1 }} color="primary" />
            Manage Results
          </MenuItem>
        )}

        {selectedTournament?.status === 'completed' && (
          <MenuItem onClick={() => handleStatusChange(selectedTournament, 'upcoming')}>
            <PlayArrow sx={{ mr: 1 }} color="primary" />
            Reactivate
          </MenuItem>
        )}

        {selectedTournament?.status === 'completed' && (
          <MenuItem 
            onClick={() => setDeleteDialog(true)}
            sx={{ color: 'error.main' }}
          >
            <Delete sx={{ mr: 1 }} />
            Delete Permanently
          </MenuItem>
        )}
      </Menu>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialog} onClose={() => setDeleteDialog(false)}>
        <DialogTitle color="error.main">
          Delete Tournament Permanently
        </DialogTitle>
        <DialogContent>
          <Typography gutterBottom>
            Are you sure you want to permanently delete "{selectedTournament?.title}"?
          </Typography>
          <Alert severity="error" sx={{ mt: 2 }}>
            <strong>This action cannot be undone!</strong>
            <br />
            This will permanently delete:
            <ul>
              <li>All participant registrations</li>
              <li>Payment transaction records</li>
              <li>Tournament results and statistics</li>
              <li>All associated media and files</li>
            </ul>
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialog(false)}>
            Cancel
          </Button>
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

export default TournamentList;
