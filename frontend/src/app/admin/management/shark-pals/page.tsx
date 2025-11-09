import { SharkPalsManagement } from '@/components/admin/SharkPalsManagement';
import { AdminLayout } from '@/components/admin/AdminLayout';

export default function SharkPalsManagementPage() {
  return (
    <AdminLayout title="Shark PALS Management">
      <SharkPalsManagement />
    </AdminLayout>
  );
}
