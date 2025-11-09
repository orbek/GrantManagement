'use client';

import { UserManagement } from '@/components/admin/UserManagement';
import { AdminLayout } from '@/components/admin/AdminLayout';

export default function UserManagementPage() {
  return (
    <AdminLayout title="User Management">
      <UserManagement />
    </AdminLayout>
  );
}
