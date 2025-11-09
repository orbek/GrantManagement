import { AwarenessCampaignsManagement } from '@/components/admin/AwarenessCampaignsManagement';
import { AdminLayout } from '@/components/admin/AdminLayout';

export default function AwarenessCampaignsPage() {
  return (
    <AdminLayout title="Awareness Campaigns">
      <AwarenessCampaignsManagement />
    </AdminLayout>
  );
}
