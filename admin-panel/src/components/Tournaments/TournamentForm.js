import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Alert,
  LinearProgress,
  InputAdornment,
  FormHelperText,
  Switch,
  FormControlLabel,
  Divider,
  IconButton,
  Tooltip
} from '@mui/material';
import {
  Save,
  Cancel,
  CloudUpload,
  Delete,
  Add,
  Remove,
  Schedule,
  EmojiEvents,
  Payment,
  People
} from '@mui/icons-material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { tournamentAPI, mediaAPI } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { getAssetUrl } from '../../utils/urlUtils';
import dayjs from 'dayjs';

const TournamentForm = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const { showTournamentSuccess, showTournamentError } = useNotification();
  const isEditing = Boolean(id);

  // File inputs reference
  const posterInputRef = useRef();
  const qrInputRef = useRef();

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    game: '',
    map: '',
    tournamentType: 'squad',
    entryFee: '100',
    prizePool: '1000',
    maxParticipants: '16',
    startDate: dayjs().add(1, 'day'),
    endDate: dayjs().add(1, 'day').add(2, 'hour'),
    rules: [
      'No cheating or use of hacks',
      'Respect all players and moderators'
    ],
    terms: '',
    isPublic: true,
    allowSpectators: true,
    requireScreenshots: true,
    autoStart: false,
    upiId: '',
    qrCode: '',
    thumbnail: '',
    media: [],
    prizeDistribution: [
      { position: 1, percentage: 50, amount: 0 },
      { position: 2, percentage: 30, amount: 0 },
      { position: 3, percentage: 20, amount: 0 }
    ],
    roomId: '',
    roomPassword: '',
    manualRelease: false,
    // Scheduling mode
    schedulingMode: 'fixed_date',
    lobbyTotalTeams: '25',
    lobbyPlayersPerTeam: '4',
    lobbyMinPlayersPerTeam: '1',
    lobbyAutoScheduleHours: '24',
    lobbyAutoNotify: true,
    // Slot Lock configuration
    slotLockEnabled: false,
    slotLockMode: 'manual',
    slotLockAutoMinutes: 10
  });

  const [errors, setErrors] = useState({});
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [imageError, setImageError] = useState('');
  const [upiQrFile, setUpiQrFile] = useState(null);
  const [upiQrPreview, setUpiQrPreview] = useState('');
  const [upiQrError, setUpiQrError] = useState('');

  // Fetch tournament data if editing
  const { data: tournament, isLoading: isLoadingTournament } = useQuery({
    queryKey: ['tournament', id],
    queryFn: () => tournamentAPI.getById(id),
    enabled: isEditing && !!id,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  // Create/Update mutation
  const mutation = useMutation({
    mutationFn: async (data) => {
      console.log('Submitting tournament data:', data);
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Request timeout')), 30000);
      });
      const apiPromise = isEditing ? tournamentAPI.update(id, data) : tournamentAPI.create(data);
      return Promise.race([apiPromise, timeoutPromise]);
    },
    onSuccess: (response) => {
      console.log('Tournament created/updated successfully:', response);
      const tournamentName = formData.title || 'Tournament';
      const action = isEditing ? 'update' : 'create';
      showTournamentSuccess(action, tournamentName);
      // Single invalidation is sufficient — avoid hammering the API
      queryClient.invalidateQueries({ queryKey: ['tournaments'] });
      queryClient.invalidateQueries({ queryKey: ['admin-tournaments'] });
      setTimeout(() => { navigate('/tournaments'); }, 1500);
    },
    onError: (error) => {
      console.error('Tournament creation/update failed:', error);
      const action = isEditing ? 'update' : 'create';
      const errorMessage = error.response?.data?.message || error.message || 'Unknown error occurred';
      showTournamentError(action, errorMessage);
      if (error.message === 'Request timeout') {
        console.error('Request timed out after 30 seconds');
      }
    },
  });

  // Populate form when editing an existing tournament
  useEffect(() => {
    if (tournament?.data && isEditing) {
      // Backend returns { success: true, tournament: {...} }
      // tournamentAPI.getById wraps axios response, so tournament.data = API response body
      const data = tournament.data?.tournament || tournament.data?.data || tournament.data;
      setFormData({
        title: data.title || '',
        description: data.description || '',
        game: data.game || '',
        map: data.map || '',
        tournamentType: data.tournamentType || 'squad',
        entryFee: data.entryFee ?? '',
        prizePool: data.prizePool ?? '',
        maxParticipants: data.maxParticipants ?? '',
        startDate: data.startDate ? dayjs(data.startDate) : dayjs(),
        endDate: data.endDate ? dayjs(data.endDate) : dayjs().add(2, 'hour'),
        rules: data.rules || ['No cheating or use of hacks', 'Respect all players and moderators'],
        terms: data.terms || '',
        // Preserve isVisible from DB — don't hardcode to true
        isPublic: data.isPublic ?? true,
        allowSpectators: data.allowSpectators ?? true,
        requireScreenshots: data.requireScreenshots ?? true,
        autoStart: data.autoStart ?? false,
        upiId: data.upiId || '',
        qrCode: data.qrCode || data.upiQrImage || '',
        thumbnail: data.thumbnail || data.poster || data.posterUrl || '',
        media: data.media || [],
        prizeDistribution: data.prizeDistribution?.length
          ? data.prizeDistribution
          : [{ position: 1, percentage: 50, amount: 0 }, { position: 2, percentage: 30, amount: 0 }, { position: 3, percentage: 20, amount: 0 }],
        roomId: data.roomDetails?.roomId || '',
        roomPassword: data.roomDetails?.password || '',
        manualRelease: data.roomDetails?.manualRelease || false,
        // Scheduling mode
        schedulingMode: data.schedulingMode || 'fixed_date',
        lobbyTotalTeams: data.lobbyConfig?.totalTeams?.toString() || '25',
        lobbyPlayersPerTeam: data.lobbyConfig?.playersPerTeam?.toString() || '4',
        lobbyMinPlayersPerTeam: data.lobbyConfig?.minPlayersPerTeam?.toString() || '1',
        lobbyAutoScheduleHours: data.lobbyConfig?.autoScheduleAfterHours?.toString() || '24',
        lobbyAutoNotify: data.lobbyConfig?.autoNotify !== false,
        // Slot Lock
        slotLockEnabled: data.slotLock?.enabled ?? false,
        slotLockMode: data.slotLock?.mode || 'manual',
        slotLockAutoMinutes: data.slotLock?.autoLockMinutes || 10,
        _isVisible: data.isVisible ?? true  // store for submit
      });

      const existingPoster = data.thumbnail || data.poster || data.posterUrl || '';
      if (existingPoster) setImagePreview(getAssetUrl(existingPoster));

      const existingQr = data.qrCode || data.upiQrImage || '';
      if (existingQr) setUpiQrPreview(getAssetUrl(existingQr));
    }
  }, [tournament, isEditing]);

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handlePrizeDistributionChange = (index, field, value) => {
    const newDistribution = [...formData.prizeDistribution];
    newDistribution[index] = { ...newDistribution[index], [field]: value };
    if (field === 'percentage') {
      const totalPrizePool = parseFloat(formData.prizePool) || 0;
      newDistribution[index].amount = (totalPrizePool * value) / 100;
    }
    setFormData(prev => ({ ...prev, prizeDistribution: newDistribution }));
  };

  const addPrizePosition = () => {
    const newPosition = formData.prizeDistribution.length + 1;
    setFormData(prev => ({
      ...prev,
      prizeDistribution: [
        ...prev.prizeDistribution,
        { position: newPosition, percentage: 0, amount: 0 }
      ]
    }));
  };

  const removePrizePosition = (index) => {
    if (formData.prizeDistribution.length > 1) {
      const newDistribution = formData.prizeDistribution.filter((_, i) => i !== index);
      newDistribution.forEach((item, i) => {
        item.position = i + 1;
      });
      setFormData(prev => ({ ...prev, prizeDistribution: newDistribution }));
    }
  };

  const validateImageFile = (file) => {
    if (!file) return '';
    const MAX_FILE_SIZE = 5 * 1024 * 1024;
    const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!ALLOWED_TYPES.includes(file.type)) {
      return 'Invalid file type. Please upload JPEG, PNG, or WebP images only.';
    }
    if (file.size > MAX_FILE_SIZE) {
      return `File size exceeds 5MB limit. Your file is ${(file.size / (1024 * 1024)).toFixed(2)}MB.`;
    }
    return '';
  };

  const loadPreview = (file, onLoad) => {
    const reader = new FileReader();
    reader.onload = (e) => onLoad(e.target.result);
    reader.readAsDataURL(file);
  };

  const handleImageChange = (event) => {
    const file = event.target.files[0];
    if (!file) {
      setImageError('');
      return;
    }
    const validationError = validateImageFile(file);
    if (validationError) {
      setImageError(validationError);
      setImageFile(null);
      setImagePreview('');
      return;
    }
    setImageError('');
    setImageFile(file);
    loadPreview(file, setImagePreview);
  };

  const handleUpiQrChange = (event) => {
    const file = event.target.files[0];
    if (!file) {
      setUpiQrError('');
      return;
    }
    const validationError = validateImageFile(file);
    if (validationError) {
      setUpiQrError(validationError);
      setUpiQrFile(null);
      setUpiQrPreview('');
      return;
    }
    setUpiQrError('');
    setUpiQrFile(file);
    loadPreview(file, setUpiQrPreview);
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.title.trim()) newErrors.title = 'Title is required';
    if (!formData.description.trim()) newErrors.description = 'Description is required';
    if (!formData.game) newErrors.game = 'Game is required';
    if (!formData.map) newErrors.map = 'Map is required';

    const entryFeeValue = Number(formData.entryFee);
    if (formData.entryFee === '' || formData.entryFee === null || Number.isNaN(entryFeeValue) || entryFeeValue < 0) {
      newErrors.entryFee = 'Valid entry fee is required';
    }
    if (!formData.prizePool || formData.prizePool <= 0) {
      newErrors.prizePool = 'Valid prize pool is required';
    }

    // For full_lobby mode: validate lobby config fields; startDate is optional
    if (formData.schedulingMode === 'full_lobby') {
      const teams = parseInt(formData.lobbyTotalTeams);
      const players = parseInt(formData.lobbyPlayersPerTeam);
      const minPlayers = parseInt(formData.lobbyMinPlayersPerTeam);
      if (!teams || teams < 2) newErrors.lobbyTotalTeams = 'At least 2 teams required';
      if (!players || players < 1) newErrors.lobbyPlayersPerTeam = 'At least 1 player per team required';
      if (!minPlayers || minPlayers < 1) newErrors.lobbyMinPlayersPerTeam = 'Minimum 1 player per team required';
      if (minPlayers > players) newErrors.lobbyMinPlayersPerTeam = 'Min players cannot exceed players per team';
    } else {
      // Fixed date mode
      if (!formData.maxParticipants || formData.maxParticipants < 2) {
        newErrors.maxParticipants = 'Minimum 2 participants required';
      }
      if (!formData.startDate) newErrors.startDate = 'Start date is required';
      if (!formData.endDate) newErrors.endDate = 'End date is required';
      if (formData.startDate && formData.endDate && formData.startDate.isAfter(formData.endDate)) {
        newErrors.endDate = 'End date must be after start date';
      }
      if (!isEditing && formData.startDate && formData.startDate.isBefore(dayjs())) {
        newErrors.startDate = 'Start date must be in the future';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isAuthenticated) {
      alert('Please log in to create a tournament');
      return;
    }

    if (!validateForm()) return;

    setImageError('');
    setUpiQrError('');

    // Build submit payload — preserve existing poster/upiQrImage when no new file uploaded
    const submitData = {
      title: formData.title.trim(),
      description: formData.description.trim(),
      game: formData.game,
      map: formData.map,
      tournamentType: formData.tournamentType,
      entryFee: parseFloat(formData.entryFee),
      prizePool: parseFloat(formData.prizePool),
      rules: Array.isArray(formData.rules) ? formData.rules.filter(rule => rule.trim()) : [],
      terms: formData.terms || '',
      status: isEditing ? undefined : (formData.schedulingMode === 'full_lobby' ? 'registration_open' : 'upcoming'),
      isVisible: formData._isVisible ?? true,
      isPublic: formData.isPublic,
      allowSpectators: formData.allowSpectators,
      requireScreenshots: formData.requireScreenshots,
      autoStart: formData.autoStart,
      upiId: formData.upiId.trim(),
      media: formData.media || [],
      prizeDistribution: formData.prizeDistribution || [],
      roomDetails: {
        roomId: formData.roomId.trim(),
        password: formData.roomPassword.trim(),
        manualRelease: formData.manualRelease,
        releaseTime: formData.manualRelease
          ? null
          : (formData.schedulingMode === 'fixed_date' && formData.startDate?.isAfter(dayjs())
            ? new Date(formData.startDate.valueOf() - 30 * 60 * 1000).toISOString()
            : null)
      },
      // Scheduling mode
      schedulingMode: formData.schedulingMode,
      // Slot Lock
      slotLock: {
        enabled: formData.slotLockEnabled,
        mode: formData.slotLockMode,
        autoLockMinutes: formData.slotLockAutoMinutes
      }
    };

    // Add schedule-specific fields
    if (formData.schedulingMode === 'full_lobby') {
      const totalTeams = parseInt(formData.lobbyTotalTeams);
      const playersPerTeam = parseInt(formData.lobbyPlayersPerTeam);
      submitData.maxParticipants = totalTeams * playersPerTeam;
      submitData.lobbyConfig = {
        totalTeams,
        playersPerTeam,
        minPlayersPerTeam: parseInt(formData.lobbyMinPlayersPerTeam) || 1,
        autoScheduleAfterHours: parseInt(formData.lobbyAutoScheduleHours) || 24,
        autoNotify: formData.lobbyAutoNotify
      };
      // For full_lobby, startDate is TBD — set a far future placeholder
      submitData.startDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      submitData.endDate = new Date(Date.now() + 366 * 24 * 60 * 60 * 1000).toISOString();
    } else {
      submitData.maxParticipants = parseInt(formData.maxParticipants);
      submitData.startDate = formData.startDate.toISOString();
      submitData.endDate = formData.endDate.toISOString();
    }
    // Remove undefined keys
    Object.keys(submitData).forEach(k => submitData[k] === undefined && delete submitData[k]);

    // Only include image fields if they have a value — prevents overwriting existing DB values with empty strings
    if (formData.qrCode) submitData.qrCode = formData.qrCode;
    if (formData.thumbnail) submitData.thumbnail = formData.thumbnail;

    // Handle poster/thumbnail upload if user selected a new image
    if (imageFile) {
      try {
        const uploadResponse = await tournamentAPI.uploadThumbnail(imageFile);
        const uploadUrl = uploadResponse.data?.data?.url || uploadResponse.data?.url || '';
        if (uploadUrl) {
          submitData.thumbnail = uploadUrl;
        } else {
          setImageError('Thumbnail upload succeeded but no image URL was returned.');
          return;
        }
      } catch (uploadError) {
        console.error('Image upload failed:', uploadError);
        setImageError(uploadError.response?.data?.message || 'Failed to upload tournament image');
        return;
      }
    }

    // Handle UPI QR upload if user selected a new QR image
    if (upiQrFile) {
      try {
        const uploadResponse = await tournamentAPI.uploadPaymentQr(upiQrFile);
        const uploadUrl = uploadResponse.data?.data?.url || uploadResponse.data?.url || '';
        if (uploadUrl) {
          submitData.qrCode = uploadUrl;
        } else {
          setUpiQrError('UPI QR upload succeeded but no image URL was returned.');
          return;
        }
      } catch (uploadError) {
        console.error('UPI QR upload failed:', uploadError);
        setUpiQrError(uploadError.response?.data?.message || 'Failed to upload UPI QR image');
        return;
      }
    }

    console.log('Calling mutation.mutate with data:', submitData);
    mutation.mutate(submitData);
  };

  const games = ['PUBG', 'BGMI', 'Free Fire', 'COD', 'Valorant', 'CS:GO', 'Others'];
  const maps = {
    'PUBG': ['Erangel', 'Miramar', 'Sanhok', 'Vikendi'],
    'BGMI': ['Erangel', 'Miramar', 'Sanhok', 'Vikendi'],
    'Free Fire': ['Bermuda', 'Purgatory', 'Kalahari', 'Alpine'],
    'COD': ['Verdansk', 'Rebirth Island', 'Caldera', 'Ashika Island'],
    'Valorant': ['Ascent', 'Bind', 'Haven', 'Split', 'Icebox', 'Breeze', 'Fracture', 'Pearl'],
    'CS:GO': ['Dust 2', 'Mirage', 'Inferno', 'Overpass', 'Nuke', 'Ancient', 'Anubis'],
    'Others': ['Custom Map']
  };

  if (isEditing && isLoadingTournament) {
    return <LinearProgress />;
  }

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h4" component="h1" fontWeight="bold" gutterBottom>
            {isEditing ? 'Edit Tournament' : 'Create Tournament'}
          </Typography>
          <Typography variant="body1" color="text.secondary">
            {isEditing ? 'Update tournament details and settings' : 'Set up a new tournament with all required information'}
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<Cancel />}
          onClick={() => navigate('/tournaments')}
        >
          Cancel
        </Button>
      </Box>

      {mutation.error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          <Typography variant="body1" fontWeight="bold">
            {mutation.error.response?.data?.message || 'Failed to save tournament'}
          </Typography>
          {mutation.error.response?.data?.errors && (
            <Box sx={{ mt: 1 }}>
              {mutation.error.response.data.errors.map((error, index) => (
                <Typography key={index} variant="body2" color="error">
                  • {error.msg}
                </Typography>
              ))}
            </Box>
          )}
        </Alert>
      )}

      {mutation.isLoading && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="body1">
            Creating tournament... Please wait.
          </Typography>
        </Alert>
      )}

      <form onSubmit={handleSubmit}>
        <Grid container spacing={3}>
          {/* Basic Information */}
          <Grid item xs={12} lg={8}>
            <Card>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Basic Information
                </Typography>
                
                <Grid container spacing={2}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Tournament Title"
                      value={formData.title}
                      onChange={(e) => handleChange('title', e.target.value)}
                      error={!!errors.title}
                      helperText={errors.title}
                      required
                    />
                  </Grid>
                  
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Description"
                      value={formData.description}
                      onChange={(e) => handleChange('description', e.target.value)}
                      error={!!errors.description}
                      helperText={errors.description}
                      multiline
                      rows={4}
                      required
                    />
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <FormControl fullWidth error={!!errors.game} required>
                      <InputLabel>Game</InputLabel>
                      <Select
                        value={formData.game}
                        label="Game"
                        onChange={(e) => handleChange('game', e.target.value)}
                      >
                        {games.map((game) => (
                          <MenuItem key={game} value={game}>{game}</MenuItem>
                        ))}
                      </Select>
                      {errors.game && <FormHelperText>{errors.game}</FormHelperText>}
                    </FormControl>
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <FormControl fullWidth error={!!errors.map} required>
                      <InputLabel>Map</InputLabel>
                      <Select
                        value={formData.map}
                        label="Map"
                        onChange={(e) => handleChange('map', e.target.value)}
                        disabled={!formData.game}
                      >
                        {formData.game && maps[formData.game]?.map((map) => (
                          <MenuItem key={map} value={map}>{map}</MenuItem>
                        ))}
                      </Select>
                      {errors.map && <FormHelperText>{errors.map}</FormHelperText>}
                    </FormControl>
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <FormControl fullWidth>
                      <InputLabel>Tournament Type</InputLabel>
                      <Select
                        value={formData.tournamentType}
                        label="Tournament Type"
                        onChange={(e) => handleChange('tournamentType', e.target.value)}
                      >
                        <MenuItem value="solo">Solo</MenuItem>
                        <MenuItem value="duo">Duo</MenuItem>
                        <MenuItem value="squad">Squad</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      label="Entry Fee (₹)"
                      type="number"
                      value={formData.entryFee}
                      onChange={(e) => handleChange('entryFee', e.target.value)}
                      error={!!errors.entryFee}
                      helperText={errors.entryFee || '₹0 = Free Tournament'}
                      InputProps={{
                        startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                      }}
                      required
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>

            {/* Scheduling Mode */}
            <Card sx={{ mt: 3 }}>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Scheduling Mode
                </Typography>
                <FormControl component="fieldset" sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                    <Box
                      onClick={() => handleChange('schedulingMode', 'fixed_date')}
                      sx={{
                        flex: 1, minWidth: 200, p: 2, border: 2, borderRadius: 2, cursor: 'pointer',
                        borderColor: formData.schedulingMode === 'fixed_date' ? 'primary.main' : 'divider',
                        bgcolor: formData.schedulingMode === 'fixed_date' ? 'primary.50' : 'transparent',
                        transition: 'all 0.2s'
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                        <Schedule color={formData.schedulingMode === 'fixed_date' ? 'primary' : 'disabled'} />
                        <Typography fontWeight="bold" color={formData.schedulingMode === 'fixed_date' ? 'primary.main' : 'text.primary'}>
                          Fixed Date
                        </Typography>
                      </Box>
                      <Typography variant="body2" color="text.secondary">
                        Traditional scheduling — set a fixed start date and time.
                      </Typography>
                    </Box>
                    <Box
                      onClick={() => handleChange('schedulingMode', 'full_lobby')}
                      sx={{
                        flex: 1, minWidth: 200, p: 2, border: 2, borderRadius: 2, cursor: 'pointer',
                        borderColor: formData.schedulingMode === 'full_lobby' ? 'warning.main' : 'divider',
                        bgcolor: formData.schedulingMode === 'full_lobby' ? 'warning.50' : 'transparent',
                        transition: 'all 0.2s'
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                        <People color={formData.schedulingMode === 'full_lobby' ? 'warning' : 'disabled'} />
                        <Typography fontWeight="bold" color={formData.schedulingMode === 'full_lobby' ? 'warning.dark' : 'text.primary'}>
                          Full Lobby
                        </Typography>
                      </Box>
                      <Typography variant="body2" color="text.secondary">
                        Start when teams are ready — no fixed date. You generate the match date once the lobby fills.
                      </Typography>
                    </Box>
                  </Box>
                </FormControl>

                {/* Fixed Date fields */}
                {formData.schedulingMode === 'fixed_date' && (
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <DateTimePicker
                        label="Start Date & Time"
                        value={formData.startDate}
                        onChange={(value) => handleChange('startDate', value)}
                        slotProps={{
                          textField: {
                            fullWidth: true,
                            error: !!errors.startDate,
                            helperText: errors.startDate,
                            required: true
                          }
                        }}
                      />
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <DateTimePicker
                        label="End Date & Time"
                        value={formData.endDate}
                        onChange={(value) => handleChange('endDate', value)}
                        slotProps={{
                          textField: {
                            fullWidth: true,
                            error: !!errors.endDate,
                            helperText: errors.endDate,
                            required: true
                          }
                        }}
                      />
                    </Grid>
                  </Grid>
                )}

                {/* Full Lobby fields */}
                {formData.schedulingMode === 'full_lobby' && (
                  <Box>
                    <Alert severity="info" sx={{ mb: 2 }}>
                      Tournament opens for registration immediately. You generate the match date from the Admin Panel once all teams are ready.
                    </Alert>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6} md={3}>
                        <TextField
                          fullWidth
                          label="Total Teams"
                          type="number"
                          value={formData.lobbyTotalTeams}
                          onChange={(e) => handleChange('lobbyTotalTeams', e.target.value)}
                          error={!!errors.lobbyTotalTeams}
                          helperText={errors.lobbyTotalTeams || 'e.g. 25'}
                          inputProps={{ min: 2, max: 500 }}
                          required
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={3}>
                        <TextField
                          fullWidth
                          label="Players Per Team"
                          type="number"
                          value={formData.lobbyPlayersPerTeam}
                          onChange={(e) => handleChange('lobbyPlayersPerTeam', e.target.value)}
                          error={!!errors.lobbyPlayersPerTeam}
                          helperText={errors.lobbyPlayersPerTeam || 'e.g. 4 for squad'}
                          inputProps={{ min: 1, max: 20 }}
                          required
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={3}>
                        <TextField
                          fullWidth
                          label="Min Players Per Team"
                          type="number"
                          value={formData.lobbyMinPlayersPerTeam}
                          onChange={(e) => handleChange('lobbyMinPlayersPerTeam', e.target.value)}
                          error={!!errors.lobbyMinPlayersPerTeam}
                          helperText={errors.lobbyMinPlayersPerTeam || 'Min needed to count team as ready'}
                          inputProps={{ min: 1 }}
                          required
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={3}>
                        <TextField
                          fullWidth
                          label="Auto-schedule After (hours)"
                          type="number"
                          value={formData.lobbyAutoScheduleHours}
                          onChange={(e) => handleChange('lobbyAutoScheduleHours', e.target.value)}
                          helperText="After lobby fills, match defaults to next day 6 PM"
                          inputProps={{ min: 1, max: 168 }}
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
                          <FormControlLabel
                            control={
                              <Switch
                                checked={formData.lobbyAutoNotify}
                                onChange={(e) => handleChange('lobbyAutoNotify', e.target.checked)}
                                color="primary"
                              />
                            }
                            label="Notify participants when match date is generated"
                          />
                          <Chip
                            label={`Total Slots: ${(parseInt(formData.lobbyTotalTeams) || 0) * (parseInt(formData.lobbyPlayersPerTeam) || 0)}`}
                            color="primary"
                            variant="outlined"
                          />
                        </Box>
                      </Grid>
                    </Grid>
                  </Box>
                )}
              </CardContent>
            </Card>

            {/* Prize Distribution */}
            <Card sx={{ mt: 3 }}>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Typography variant="h6" fontWeight="bold">
                    Prize Distribution
                  </Typography>
                  <Button
                    startIcon={<Add />}
                    onClick={addPrizePosition}
                    size="small"
                  >
                    Add Position
                  </Button>
                </Box>
                
                <Grid container spacing={2}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Total Prize Pool (₹)"
                      type="number"
                      value={formData.prizePool}
                      onChange={(e) => handleChange('prizePool', e.target.value)}
                      error={!!errors.prizePool}
                      helperText={errors.prizePool}
                      InputProps={{
                        startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                      }}
                      required
                    />
                  </Grid>
                  
                  {formData.prizeDistribution.map((prize, index) => (
                    <Grid item xs={12} key={index}>
                      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                        <Chip label={`${prize.position}${prize.position === 1 ? 'st' : prize.position === 2 ? 'nd' : prize.position === 3 ? 'rd' : 'th'}`} />
                        <TextField
                          label="Percentage"
                          type="number"
                          value={prize.percentage}
                          onChange={(e) => handlePrizeDistributionChange(index, 'percentage', parseFloat(e.target.value))}
                          sx={{ width: 120 }}
                          InputProps={{
                            endAdornment: <InputAdornment position="end">%</InputAdornment>,
                          }}
                        />
                        <TextField
                          label="Amount"
                          type="number"
                          value={prize.amount.toFixed(0)}
                          disabled
                          sx={{ width: 150 }}
                          InputProps={{
                            startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                          }}
                        />
                        {formData.prizeDistribution.length > 1 && (
                          <IconButton
                            onClick={() => removePrizePosition(index)}
                            color="error"
                            size="small"
                          >
                            <Remove />
                          </IconButton>
                        )}
                      </Box>
                    </Grid>
                  ))}
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {/* Sidebar */}
          <Grid item xs={12} lg={4}>
            {/* Participants */}
            <Card>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Participants
                </Typography>
                
                <Grid container spacing={2}>
                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      label="Max Participants"
                      type="number"
                      value={formData.maxParticipants}
                      onChange={(e) => handleChange('maxParticipants', e.target.value)}
                      error={!!errors.maxParticipants}
                      helperText={errors.maxParticipants}
                      required
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>

            {/* Settings */}
            <Card sx={{ mt: 3 }}>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Settings
                </Typography>
                
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.isPublic}
                      onChange={(e) => handleChange('isPublic', e.target.checked)}
                    />
                  }
                  label="Public Tournament"
                />
                
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.allowSpectators}
                      onChange={(e) => handleChange('allowSpectators', e.target.checked)}
                    />
                  }
                  label="Allow Spectators"
                />
                
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.requireScreenshots}
                      onChange={(e) => handleChange('requireScreenshots', e.target.checked)}
                    />
                  }
                  label="Require Screenshots"
                />
                
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.autoStart}
                      onChange={(e) => handleChange('autoStart', e.target.checked)}
                    />
                  }
                  label="Auto Start"
                />
              </CardContent>
            </Card>

            {/* Slot Lock Settings */}
            <Card sx={{ mt: 3 }}>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Slot Lock Settings
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Control when players can no longer move between slots. Backend is the single source of truth.
                </Typography>

                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.slotLockEnabled}
                      onChange={(e) => handleChange('slotLockEnabled', e.target.checked)}
                    />
                  }
                  label="Enable Slot Lock"
                />

                {formData.slotLockEnabled && (
                  <Box sx={{ mt: 2 }}>
                    <FormControl fullWidth sx={{ mb: 2 }}>
                      <InputLabel>Lock Mode</InputLabel>
                      <Select
                        value={formData.slotLockMode}
                        label="Lock Mode"
                        onChange={(e) => handleChange('slotLockMode', e.target.value)}
                      >
                        <MenuItem value="manual">Manual — Admin locks/unlocks anytime</MenuItem>
                        <MenuItem value="automatic">Automatic — Lock X minutes before start</MenuItem>
                      </Select>
                    </FormControl>

                    {formData.slotLockMode === 'automatic' && (
                      <FormControl fullWidth>
                        <InputLabel>Lock Before Start</InputLabel>
                        <Select
                          value={formData.slotLockAutoMinutes}
                          label="Lock Before Start"
                          onChange={(e) => handleChange('slotLockAutoMinutes', Number(e.target.value))}
                        >
                          <MenuItem value={30}>30 minutes before start</MenuItem>
                          <MenuItem value={15}>15 minutes before start</MenuItem>
                          <MenuItem value={10}>10 minutes before start</MenuItem>
                          <MenuItem value={5}>5 minutes before start</MenuItem>
                        </Select>
                        <FormHelperText>
                          Slots will automatically lock {formData.slotLockAutoMinutes} min before tournament start
                        </FormHelperText>
                      </FormControl>
                    )}

                    {formData.slotLockMode === 'manual' && (
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                        You can manually lock or unlock slots anytime from the tournament room management panel.
                      </Typography>
                    )}
                  </Box>
                )}
              </CardContent>
            </Card>

            {/* Room Credentials */}
            <Card sx={{ mt: 3 }}>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Room Credentials
                </Typography>
                
                <Grid container spacing={2}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Room ID"
                      value={formData.roomId}
                      onChange={(e) => handleChange('roomId', e.target.value)}
                      placeholder="Enter room ID"
                      helperText="Room ID for tournament match"
                    />
                  </Grid>
                  
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Room Password"
                      value={formData.roomPassword}
                      onChange={(e) => handleChange('roomPassword', e.target.value)}
                      placeholder="Enter room password"
                      helperText="Password for tournament room"
                    />
                  </Grid>
                  
                  <Grid item xs={12}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={formData.manualRelease}
                          onChange={(e) => handleChange('manualRelease', e.target.checked)}
                        />
                      }
                      label="Manual Release Override"
                    />
                    <Typography variant="caption" color="text.secondary" display="block">
                      When enabled, credentials won't auto-release 30 minutes before start
                    </Typography>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>

            {/* Payment Settings */}
            <Card sx={{ mt: 3 }}>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Payment Settings
                </Typography>

                <Grid container spacing={2}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="UPI ID"
                      value={formData.upiId}
                      onChange={(e) => handleChange('upiId', e.target.value)}
                      placeholder="gameon@upi"
                      helperText="Shown on the manual payment page"
                    />
                  </Grid>

                  <Grid item xs={12}>
                    <input
                      accept="image/*"
                      style={{ display: 'none' }}
                      id="upi-qr-image"
                      type="file"
                      onChange={handleUpiQrChange}
                    />
                    <label htmlFor="upi-qr-image">
                      <Button
                        variant="outlined"
                        component="span"
                        startIcon={<Payment />}
                        fullWidth
                      >
                        {upiQrPreview ? 'Change UPI QR Code' : 'Upload UPI QR Code'}
                      </Button>
                    </label>
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                      Stored in Cloudinary and shown to players during join payment.
                    </Typography>
                    {upiQrError && (
                      <FormHelperText error sx={{ mt: 1 }}>
                        {upiQrError}
                      </FormHelperText>
                    )}
                  </Grid>

                  {upiQrPreview && (
                    <Grid item xs={12}>
                      <Box sx={{ mt: 1, textAlign: 'center' }}>
                        <img
                          src={upiQrPreview}
                          alt="UPI QR"
                          style={{
                            width: '100%',
                            maxHeight: 240,
                            objectFit: 'contain',
                            borderRadius: 8,
                            background: '#111827',
                            padding: 12
                          }}
                        />
                      </Box>
                    </Grid>
                  )}
                </Grid>
              </CardContent>
            </Card>

            {/* Tournament Image */}
            <Card sx={{ mt: 3 }}>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Tournament Image
                </Typography>
                
                <input
                  accept="image/*"
                  style={{ display: 'none' }}
                  id="tournament-image"
                  type="file"
                  onChange={handleImageChange}
                />
                <label htmlFor="tournament-image">
                  <Button
                    variant="outlined"
                    component="span"
                    startIcon={<CloudUpload />}
                    fullWidth
                  >
                    {imagePreview ? 'Change Image' : 'Upload Image'}
                  </Button>
                </label>
                
                {imageError && (
                  <FormHelperText error sx={{ mt: 1 }}>
                    {imageError}
                  </FormHelperText>
                )}

                {imagePreview && (
                  <Box sx={{ mt: 2, textAlign: 'center' }}>
                    <img
                      src={imagePreview}
                      alt="Tournament"
                      style={{
                        width: '100%',
                        maxHeight: 200,
                        objectFit: 'cover',
                        borderRadius: 8
                      }}
                    />
                  </Box>
                )}
              </CardContent>
            </Card>
          </Grid>

          {/* Rules and Terms */}
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Rules & Terms
                </Typography>
                
                <Grid container spacing={2}>
                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      label="Tournament Rules"
                      value={Array.isArray(formData.rules) ? formData.rules.join('\n') : formData.rules}
                      onChange={(e) => handleChange('rules', e.target.value.split('\n').filter(rule => rule.trim()))}
                      multiline
                      rows={6}
                      placeholder="Enter tournament rules (one per line)..."
                    />
                  </Grid>
                  
                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      label="Terms & Conditions"
                      value={formData.terms}
                      onChange={(e) => handleChange('terms', e.target.value)}
                      multiline
                      rows={6}
                      placeholder="Enter terms and conditions..."
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Submit Button */}
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 3 }}>
          <Button
            variant="outlined"
            onClick={() => navigate('/tournaments')}
          >
            Cancel
          </Button>
          
          <Button
            type="submit"
            variant="contained"
            startIcon={<Save />}
            disabled={mutation.isLoading}
            sx={{
              background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
              '&:hover': {
                background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
              },
            }}
          >
            {mutation.isLoading ? 'Saving...' : (isEditing ? 'Update Tournament' : 'Create Tournament')}
          </Button>
        </Box>
      </form>
    </Box>
  );
};

export default TournamentForm;
