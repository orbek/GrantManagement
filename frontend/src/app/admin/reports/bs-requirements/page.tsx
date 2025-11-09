'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { BSRequirementsReport } from '@/components/admin/BSRequirementsReport';

export default function BSRequirementsReportPage() {
  return (
    <AdminLayout title="BS Requirements Report">
      <BSRequirementsReport />
    </AdminLayout>
  );
}
