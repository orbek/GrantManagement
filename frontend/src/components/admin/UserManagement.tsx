'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  Grid,
  Tabs,
  Tab,
  Checkbox,
  FormGroup,
  FormControlLabel,
  OutlinedInput,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  Refresh as RefreshIcon,
  PersonAdd as PersonAddIcon,
  Security as SecurityIcon,
} from '@mui/icons-material';
import { DataGrid, GridRenderCellParams } from '@mui/x-data-grid';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/services/api/adminApi';
import type { User, Role, PagePermission } from '@/services/api/adminApi';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`user-management-tabpanel-${index}`}
      aria-labelledby={`user-management-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export function UserManagement() {
  const [tabValue, setTabValue] = useState(0);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedRoleForPermissions, setSelectedRoleForPermissions] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const queryClient = useQueryClient();

  // Fetch users
  const { data: users = [], isLoading: usersLoading, refetch: refetchUsers } = useQuery({
    queryKey: ['adminUsers'],
    queryFn: () => adminApi.getUsers(),
  });

  // Fetch all roles
  const { data: allRoles = [], isLoading: rolesLoading } = useQuery({
    queryKey: ['allRoles'],
    queryFn: () => adminApi.getRoles(),
  });

  // Fetch all permissions
  const { data: allPermissions = [], isLoading: permissionsLoading } = useQuery({
    queryKey: ['allPermissions'],
    queryFn: () => adminApi.getAllPermissions(),
  });

  // Fetch role permissions when a role is selected
  const { data: rolePermissions = [], refetch: refetchRolePermissions } = useQuery({
    queryKey: ['rolePermissions', selectedRoleForPermissions],
    queryFn: () => adminApi.getRolePermissions(selectedRoleForPermissions!),
    enabled: selectedRoleForPermissions !== null,
  });

  // Update user mutation
  const updateUserMutation = useMutation({
    mutationFn: ({ userId, userData }: { userId: string; userData: Partial<User> }) =>
      adminApi.updateUser(userId, userData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      setEditDialogOpen(false);
      setSelectedUser(null);
      setSuccess('✅ User updated successfully!');
      setTimeout(() => setSuccess(null), 3000);
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to update user');
    },
  });

  // Update user roles mutation
  const updateUserRolesMutation = useMutation({
    mutationFn: ({ userId, roleIds, updatedBy }: { userId: string; roleIds: number[]; updatedBy: string }) =>
      adminApi.updateUserRoles(userId, roleIds, updatedBy),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      setRoleDialogOpen(false);
      setSelectedUser(null);
      setSuccess('✅ User roles updated successfully!');
      setTimeout(() => setSuccess(null), 3000);
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to update user roles');
    },
  });

  // Update role permissions mutation
  const updateRolePermissionsMutation = useMutation({
    mutationFn: ({ roleId, permissionIds, updatedBy }: { roleId: number; permissionIds: number[]; updatedBy: string }) =>
      adminApi.updateRolePermissions(roleId, permissionIds, updatedBy),
    onSuccess: () => {
      refetchRolePermissions();
      setSuccess('✅ Role permissions updated successfully!');
      setTimeout(() => setSuccess(null), 3000);
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to update role permissions');
    },
  });

  // Delete user mutation
  const deleteUserMutation = useMutation({
    mutationFn: (userId: string) => adminApi.deleteUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      setDeleteDialogOpen(false);
      setSelectedUser(null);
      setSuccess('✅ User deleted successfully!');
      setTimeout(() => setSuccess(null), 3000);
    },
    onError: (error) => {
      setError(error instanceof Error ? error.message : 'Failed to delete user');
    },
  });

  const handleEditUser = (user: any) => {
    setSelectedUser(user);
    setEditDialogOpen(true);
  };

  const handleEditUserRoles = (user: any) => {
    setSelectedUser(user);
    setRoleDialogOpen(true);
  };

  const handleDeleteUser = (user: any) => {
    setSelectedUser(user);
    setDeleteDialogOpen(true);
  };

  const handleUpdateUser = (userData: Partial<User>) => {
    if (selectedUser) {
      updateUserMutation.mutate({ userId: selectedUser.id, userData });
    }
  };

  const handleConfirmDelete = () => {
    if (selectedUser) {
      deleteUserMutation.mutate(selectedUser.id);
    }
  };

  const getStatusColor = (status: string) => {
    return status === 'active' ? 'success' : 'error';
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'Super Admin': return 'error';
      case 'Admin': return 'warning';
      case 'Tutor Manager': return 'info';
      case 'Event Manager': return 'secondary';
      default: return 'default';
    }
  };

  // Transform users data for DataGrid
  const transformedUsers = Array.isArray(users) ? users.map((user: any, index: number) => {
    // Extract roles from the user data
    let userRoles: Role[] = [];
    if (user.roles && Array.isArray(user.roles)) {
      userRoles = user.roles;
    } else if (user.permissions && Array.isArray(user.permissions) && user.permissions.length > 0) {
      // Fallback to permissions array if available
      const uniqueRoles = new Map();
      user.permissions.forEach((perm: any) => {
        if (perm.role_name && perm.role_id) {
          uniqueRoles.set(perm.role_id, {
            role_id: perm.role_id,
            role_name: perm.role_name,
          });
        }
      });
      userRoles = Array.from(uniqueRoles.values());
    }

    return {
      id: String(user.user_id || user.id || user.ID || user.UserID || `temp-${index}`),
      name: user.full_name || user.name || user.Name || user.username || user.UserName || 'N/A',
      email: user.email || user.Email || 'N/A',
      roles: userRoles,
      roleNames: userRoles.map(r => r.role_name).join(', ') || 'No roles assigned',
      status: user.is_active ? 'active' : (user.is_active === false ? 'inactive' : (user.status || user.Status || 'active')),
      lastLogin: user.last_login || user.LastLogin || user.last_login_at || user.LastLoginAt || null,
      rawUser: user,
    };
  }) : [];

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography
          variant="h4"
          component="h1"
          sx={{
            background: 'linear-gradient(45deg, #1e3a5f, #2c5082)',
            backgroundClip: 'text',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            fontWeight: 700,
          }}
        >
          👤 User Management
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => {
              refetchUsers();
              if (selectedRoleForPermissions !== null) {
                refetchRolePermissions();
              }
            }}
            disabled={usersLoading}
          >
            Refresh
          </Button>
        </Box>
      </Box>

      {/* Alerts */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess(null)}>
          {success}
        </Alert>
      )}

      {/* Tabs */}
      <Paper sx={{ mb: 2 }}>
        <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)} aria-label="user management tabs">
          <Tab icon={<PersonAddIcon />} label="Users" iconPosition="start" />
          <Tab icon={<SecurityIcon />} label="Roles & Permissions" iconPosition="start" />
        </Tabs>
      </Paper>

      {/* Tab 1: Users */}
      <TabPanel value={tabValue} index={0}>
        {usersLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : !users || users.length === 0 ? (
          <Alert severity="info">
            No users found. The user management system may not have any registered users yet.
          </Alert>
        ) : (
          <Paper sx={{ height: 600, width: '100%' }}>
            <DataGrid
              rows={transformedUsers}
              columns={[
                { field: 'name', headerName: 'Name', width: 200, filterable: true },
                { field: 'email', headerName: 'Email', width: 250, filterable: true },
                {
                  field: 'roleNames',
                  headerName: 'Roles',
                  width: 250,
                  filterable: true,
                  renderCell: (params: GridRenderCellParams) => {
                    const roles = params.row.roles as Role[];
                    if (!roles || roles.length === 0) {
                      return <Chip label="No roles" size="small" color="default" />;
                    }
                    return (
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', py: 0.5 }}>
                        {roles.map((role: Role) => (
                          <Chip
                            key={role.role_id}
                            label={role.role_name}
                            color={getRoleColor(role.role_name) as any}
                            size="small"
                          />
                        ))}
                      </Box>
                    );
                  },
                },
                {
                  field: 'status',
                  headerName: 'Status',
                  width: 130,
                  filterable: true,
                  renderCell: (params: GridRenderCellParams) => (
                    <Chip
                      label={params.value}
                      color={getStatusColor(params.value) as any}
                      size="small"
                    />
                  ),
                },
                {
                  field: 'lastLogin',
                  headerName: 'Last Login',
                  width: 150,
                  filterable: true,
                  valueFormatter: (value) =>
                    value ? new Date(value).toLocaleDateString() : 'Never',
                },
                {
                  field: 'actions',
                  headerName: 'Actions',
                  width: 180,
                  sortable: false,
                  filterable: false,
                  renderCell: (params: GridRenderCellParams) => (
                    <Box>
                      <IconButton
                        size="small"
                        onClick={() => handleEditUserRoles(params.row.rawUser)}
                        color="primary"
                        title="Assign Roles"
                      >
                        <SecurityIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => handleEditUser(params.row.rawUser)}
                        color="primary"
                        title="Edit User"
                      >
                        <EditIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => handleDeleteUser(params.row.rawUser)}
                        color="error"
                        title="Delete User"
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Box>
                  ),
                },
              ]}
              checkboxSelection
              pageSizeOptions={[10, 25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 25 } },
              }}
              sx={{
                '& .MuiDataGrid-cell:focus': { outline: 'none' },
                '& .MuiDataGrid-row:hover': { backgroundColor: 'action.hover' },
                '& .MuiDataGrid-cell': {
                  display: 'flex',
                  alignItems: 'center',
                },
              }}
            />
          </Paper>
        )}
      </TabPanel>

      {/* Tab 2: Roles & Permissions */}
      <TabPanel value={tabValue} index={1}>
        <RolesPermissionsTab
          roles={allRoles}
          permissions={allPermissions}
          selectedRoleId={selectedRoleForPermissions}
          onRoleSelect={setSelectedRoleForPermissions}
          rolePermissions={rolePermissions}
          onUpdatePermissions={(roleId, permissionIds) => {
            updateRolePermissionsMutation.mutate({
              roleId,
              permissionIds,
              updatedBy: 'admin', // TODO: Get from session
            });
          }}
          loading={rolesLoading || permissionsLoading}
        />
      </TabPanel>

      {/* Edit User Dialog */}
      <Dialog open={editDialogOpen} onClose={() => setEditDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Edit User</DialogTitle>
        <DialogContent>
          <UserEditForm
            user={selectedUser}
            allRoles={allRoles}
            onSave={handleUpdateUser}
            onSaveRoles={(userId, roleIds) => {
              updateUserRolesMutation.mutate({
                userId,
                roleIds,
                updatedBy: 'admin', // TODO: Get from session
              });
            }}
            onCancel={() => setEditDialogOpen(false)}
            loading={updateUserMutation.isPending || updateUserRolesMutation.isPending}
          />
        </DialogContent>
      </Dialog>

      {/* Assign Roles Dialog */}
      <Dialog open={roleDialogOpen} onClose={() => setRoleDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Assign Roles to User</DialogTitle>
        <DialogContent>
          <AssignRolesForm
            user={selectedUser}
            allRoles={allRoles}
            onSave={(userId, roleIds) => {
              updateUserRolesMutation.mutate({
                userId,
                roleIds,
                updatedBy: 'admin', // TODO: Get from session
              });
            }}
            onCancel={() => setRoleDialogOpen(false)}
            loading={updateUserRolesMutation.isPending}
          />
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete user "{selectedUser?.name || selectedUser?.full_name}"? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={deleteUserMutation.isPending}
          >
            {deleteUserMutation.isPending ? <CircularProgress size={20} /> : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

// User Edit Form Component
interface UserEditFormProps {
  user: any | null;
  allRoles: Role[];
  onSave: (userData: Partial<User>) => void;
  onSaveRoles: (userId: string, roleIds: number[]) => void;
  onCancel: () => void;
  loading: boolean;
}

function UserEditForm({ user, allRoles, onSave, onSaveRoles, onCancel, loading }: UserEditFormProps) {
  const [formData, setFormData] = useState({
    name: user?.full_name || user?.name || '',
    email: user?.email || '',
    status: user?.is_active !== undefined ? (user.is_active ? 'active' : 'inactive') : (user?.status || 'active'),
  });

  const currentRoleIds = user?.roles?.map((r: Role) => r.role_id) || [];
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>(currentRoleIds);

  const handleToggleRole = (roleId: number) => {
    setSelectedRoleIds(prev =>
      prev.includes(roleId)
        ? prev.filter(id => id !== roleId)
        : [...prev, roleId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Save user details
    onSave(formData);

    // Save roles
    const userId = user?.user_id || user?.id;
    if (userId) {
      onSaveRoles(String(userId), selectedRoleIds);
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ pt: 1 }}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            label="Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            disabled={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            label="Email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            required
            disabled={loading}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormControl fullWidth required>
            <InputLabel>Status</InputLabel>
            <Select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              label="Status"
              disabled={loading}
            >
              <MenuItem value="active">Active</MenuItem>
              <MenuItem value="inactive">Inactive</MenuItem>
            </Select>
          </FormControl>
        </Grid>

        {/* Roles Section */}
        <Grid size={{ xs: 12 }}>
          <Typography variant="subtitle1" sx={{ mt: 2, mb: 1, fontWeight: 500 }}>
            User Roles
          </Typography>
          <FormGroup>
            {allRoles.map((role) => (
              <FormControlLabel
                key={role.role_id}
                control={
                  <Checkbox
                    checked={selectedRoleIds.includes(role.role_id)}
                    onChange={() => handleToggleRole(role.role_id)}
                    disabled={loading}
                  />
                }
                label={
                  <Box>
                    <Typography variant="body2">{role.role_name}</Typography>
                    {role.description && (
                      <Typography variant="caption" color="text.secondary">
                        {role.description}
                      </Typography>
                    )}
                  </Box>
                }
              />
            ))}
          </FormGroup>
        </Grid>
      </Grid>
      <DialogActions sx={{ mt: 3 }}>
        <Button onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={loading || !formData.name || !formData.email}
        >
          {loading ? <CircularProgress size={20} /> : 'Save'}
        </Button>
      </DialogActions>
    </Box>
  );
}

// Assign Roles Form Component
interface AssignRolesFormProps {
  user: any | null;
  allRoles: Role[];
  onSave: (userId: string, roleIds: number[]) => void;
  onCancel: () => void;
  loading: boolean;
}

function AssignRolesForm({ user, allRoles, onSave, onCancel, loading }: AssignRolesFormProps) {
  // Get current role IDs from user
  const currentRoleIds = user?.roles?.map((r: Role) => r.role_id) || [];
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>(currentRoleIds);

  const handleToggleRole = (roleId: number) => {
    setSelectedRoleIds(prev =>
      prev.includes(roleId)
        ? prev.filter(id => id !== roleId)
        : [...prev, roleId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const userId = user?.user_id || user?.id;
    if (userId) {
      onSave(String(userId), selectedRoleIds);
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ pt: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        User: <strong>{user?.full_name || user?.name}</strong> ({user?.email})
      </Typography>
      <FormGroup>
        {allRoles.map((role) => (
          <FormControlLabel
            key={role.role_id}
            control={
              <Checkbox
                checked={selectedRoleIds.includes(role.role_id)}
                onChange={() => handleToggleRole(role.role_id)}
                disabled={loading}
              />
            }
            label={
              <Box>
                <Typography variant="body1">{role.role_name}</Typography>
                {role.description && (
                  <Typography variant="caption" color="text.secondary">
                    {role.description}
                  </Typography>
                )}
              </Box>
            }
          />
        ))}
      </FormGroup>
      <DialogActions sx={{ mt: 3 }}>
        <Button onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={loading}
        >
          {loading ? <CircularProgress size={20} /> : 'Save Roles'}
        </Button>
      </DialogActions>
    </Box>
  );
}

// Roles & Permissions Tab Component
interface RolesPermissionsTabProps {
  roles: Role[];
  permissions: PagePermission[];
  selectedRoleId: number | null;
  onRoleSelect: (roleId: number | null) => void;
  rolePermissions: PagePermission[];
  onUpdatePermissions: (roleId: number, permissionIds: number[]) => void;
  loading: boolean;
}

function RolesPermissionsTab({
  roles,
  permissions,
  selectedRoleId,
  onRoleSelect,
  rolePermissions,
  onUpdatePermissions,
  loading,
}: RolesPermissionsTabProps) {
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<number[]>([]);

  const handleTogglePermission = (permissionId: number) => {
    setSelectedPermissionIds(prev =>
      prev.includes(permissionId)
        ? prev.filter(id => id !== permissionId)
        : [...prev, permissionId]
    );
  };

  const handleSavePermissions = () => {
    if (selectedRoleId !== null) {
      onUpdatePermissions(selectedRoleId, selectedPermissionIds);
    }
  };

  // Sync selected permissions when rolePermissions changes
  useEffect(() => {
    if (rolePermissions) {
      setSelectedPermissionIds(rolePermissions.map(p => p.permission_id));
    }
  }, [rolePermissions]);

  return (
    <Grid container spacing={3}>
      {/* Left side: Role List */}
      <Grid size={{ xs: 12, md: 4 }}>
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom>
            Roles
          </Typography>
          {loading ? (
            <CircularProgress />
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {roles.map((role) => (
                <Button
                  key={role.role_id}
                  variant={selectedRoleId === role.role_id ? 'contained' : 'outlined'}
                  onClick={() => onRoleSelect(role.role_id)}
                  fullWidth
                  sx={{ justifyContent: 'flex-start', textAlign: 'left' }}
                >
                  <Box>
                    <Typography variant="body1">{role.role_name}</Typography>
                    {role.description && (
                      <Typography variant="caption" sx={{ display: 'block', opacity: 0.7 }}>
                        {role.description}
                      </Typography>
                    )}
                  </Box>
                </Button>
              ))}
            </Box>
          )}
        </Paper>
      </Grid>

      {/* Right side: Permissions Matrix */}
      <Grid size={{ xs: 12, md: 8 }}>
        <Paper sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">
              {selectedRoleId !== null
                ? `Permissions for ${roles.find(r => r.role_id === selectedRoleId)?.role_name}`
                : 'Select a role to manage permissions'}
            </Typography>
            {selectedRoleId !== null && (
              <Button variant="contained" onClick={handleSavePermissions}>
                Save Permissions
              </Button>
            )}
          </Box>

          {selectedRoleId === null ? (
            <Alert severity="info">
              Select a role from the left to view and manage its permissions.
            </Alert>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">Enabled</TableCell>
                    <TableCell>Page</TableCell>
                    <TableCell>Description</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {permissions.map((permission) => (
                    <TableRow key={permission.permission_id} hover>
                      <TableCell padding="checkbox">
                        <Checkbox
                          checked={selectedPermissionIds.includes(permission.permission_id)}
                          onChange={() => handleTogglePermission(permission.permission_id)}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={500}>
                          {permission.page_title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {permission.page_name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {permission.description || 'No description'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      </Grid>
    </Grid>
  );
}
