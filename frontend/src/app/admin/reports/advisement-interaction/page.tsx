'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdvisementInteractionReport } from '@/components/admin/AdvisementInteractionReport';

export default function AdvisementInteractionReportPage() {
  return (
    <AdminLayout title="Advisement Interaction Report">
      <AdvisementInteractionReport />
    </AdminLayout>
  );
}
