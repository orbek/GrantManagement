import { EventManagement } from '@/components/admin/EventManagement';
import { AdminLayout } from '@/components/admin/AdminLayout';

export default function EventManagementPage() {
  return (
    <AdminLayout title="Event Management">
      <EventManagement />
    </AdminLayout>
  );
}
