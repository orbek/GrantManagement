import { AdvisementInteractionLog } from '@/components/admin/AdvisementInteractionLog';
import { AdminLayout } from '@/components/admin/AdminLayout';

export default function AdvisementLogPage() {
  return (
    <AdminLayout title="Advisement Interaction Log">
      <AdvisementInteractionLog />
    </AdminLayout>
  );
}
