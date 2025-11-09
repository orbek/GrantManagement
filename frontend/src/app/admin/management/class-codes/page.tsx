import { ClassCodeManagement } from '@/components/admin/ClassCodeManagement';
import { AdminLayout } from '@/components/admin/AdminLayout';

export default function ClassCodeManagementPage() {
  return (
    <AdminLayout title="Class Code Management">
      <ClassCodeManagement />
    </AdminLayout>
  );
}
