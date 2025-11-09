'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { TutoringSessionReport } from '@/components/admin/TutoringSessionReport';

export default function TutoringSessionReportPage() {
  return (
    <AdminLayout title="Tutoring Session Report">
      <TutoringSessionReport />
    </AdminLayout>
  );
}
